'use strict';
const { desktopCapturer, app, BrowserWindow, ipcMain, globalShortcut, clipboard, screen, shell, Tray, Menu, nativeImage, dialog, net, powerMonitor } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker } = require('worker_threads');
const { near, sameShare } = require('./engine/stash');
const { Core } = require('./core');
const native = require('./native');
const { grab, copied, cardSpot, oncePerPress } = require('./copy');
const { LogWatcher, findLog } = require('./engine/log');
const { writeBuild } = require('./engine/export');
const { OWN_SITE, IN_WINDOW, leagueOf } = require('./engine/market');
const { PriceFeed, loader } = require('./pricefeed'), { Loot, lootLoader, SIZE } = require('./loot');
const { ErrorLog } = require('./errors');

const ROOT = path.join(__dirname, '..');
const PART = (process.argv.find(a => a.startsWith('--selbsttest')) || '').split('=')[1] || 'alles';
const TEST = process.argv.some(a => a.startsWith('--selbsttest')); // unsichtbar, ohne Tasten, ohne echte Daten
const DATA = TEST ? path.join(app.getPath('temp'), 'poe2-begleiter-test', PART)  : app.isPackaged ? path.join(app.getPath('appData'), 'PoE2 Begleiter') : path.join(ROOT, 'daten'); // fertiges Paket: eigener Ordner, damit eine neue Version nichts loescht
const STATE = path.join(DATA, 'einstellungen.json');
fs.mkdirSync(DATA, { recursive: true });
const ERRORS = path.join(DATA, 'fehler.txt'), errors = new ErrorLog(ERRORS, app.getVersion());
// Ein Fehler darf weder still verschwinden noch ein Fenster von Windows ueber das Spiel legen. Im Test ist er sofort das Ende.
for (const k of ['uncaughtException', 'unhandledRejection']) process.on(k, e => { if (TEST) { console.log('FEHLER ' + (e?.stack || e)); app.exit(1); } else errors.note('Programm', e); });
app.setPath('userData', path.join(DATA, 'electron'));
// Sofort auf und zu: kein Einblenden (Windows braucht dafuer sonst 0,2 Sekunden), und versteckte Fenster bleiben wach
for (const [k, v] of [['wm-window-animations-disabled'], ['disable-renderer-backgrounding'], ['disable-features', 'CalculateNativeWinOcclusion']]) app.commandLine.appendSwitch(k, v);
if (!TEST && !app.requestSingleInstanceLock()) app.exit(0);

let core, main, over, card, trade = null, tradeAt = null, tradeOn = false, tradeNr = 0, tradeT = null, feed, tray, watcher = null, timer = null, saveT = null, saving = false, cardT = null, keysFailed = [];
const oops = (where, text) => e => { errors.note(where, e); toast(`${text}: ${e.message}`); };
const loot = new Loot({ dir: path.join(TEST ? path.join(ROOT, 'daten') : DATA, 'vorlagen'), load: TEST ? async () => { throw new Error('Im Test wird nichts geladen'); } : lootLoader(net, app.getVersion()) }); // Bilder zum Erkennen von Truhe und Inventar
/** Bilder der Waehrungen: true (liegen in app/data), { chaos, ex, div } aus den Bildern zum Erkennen, oder false, solange beide fehlen. Dann stehen nur die Namen da. */
const COINS = ['chaos', 'ex', 'div']; let coinDir = path.join(__dirname, 'data'); const coinPics = () => { if (COINS.every(k => fs.existsSync(path.join(coinDir, k + '.webp')))) return true; try { return Object.fromEntries(COINS.map(k => [k, `data:image/png;base64,${fs.readFileSync(path.join(loot.dir, k + '.png')).toString('base64')}`])); } catch { return false; } };
let PICS = coinPics();
const PLANNER = () => path.join(app.getPath('documents'), 'My Games', 'Path of Exile 2', 'BuildPlanner');

// ------------------------------------------------------------------ Speichern
function readState() {
  for (const f of [STATE, STATE + '.alt']) try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* naechste Datei */ }
  return null;
}
function writeState() {
  clearTimeout(saveT); saveT = null;
  const tmp = STATE + '.neu';
  fs.writeFileSync(tmp, JSON.stringify(core.state));
  if (fs.existsSync(STATE)) fs.copyFileSync(STATE, STATE + '.alt'); // letzte gute Fassung behalten
  fs.renameSync(tmp, STATE);
}
/** Speichern nebenbei: Eine langsame Festplatte haelt so weder Tasten noch Fenster auf. */
async function writeLater() {
  if (saving) { save(); return; }
  saving = true; saveT = null; const tmp = STATE + '.neu2';
  try { await fs.promises.writeFile(tmp, JSON.stringify(core.state)); await fs.promises.copyFile(STATE, STATE + '.alt').catch(() => {}); await fs.promises.rename(tmp, STATE); }
  catch (e) { errors.note('Speichern', e); saveT = setTimeout(() => { try { writeState(); } catch { /* beim naechsten Mal */ } }, 1000); }
  finally { saving = false; }
}
const save = () => { clearTimeout(saveT); saveT = setTimeout(writeLater, 400); };

// ------------------------------------------------------------------ Fenster
const web = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false };
const SHIFT = TEST ? -9000 : 0; // im Test liegt alles weit neben dem Bildschirm
function guard(w) { // nur eigene Dateien, Links gehen in den normalen Browser
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', e => e.preventDefault());
}
/** Fehler eines Fensters aufschreiben. Stuerzt es ab oder haengt es, wird es neu geladen, statt bis zum Neustart tot zu bleiben. */
function watch(w, name) {
  const c = w.webContents; let last = 0;
  c.on('console-message', e => { if (e.level === 'error') errors.note(name, `${e.message} (${path.basename(e.sourceId || '')}:${e.lineNumber})`); });
  c.on('render-process-gone', (_, d) => {
    if (app.quitting || d.reason === 'clean-exit') return;
    errors.note(name, 'Fenster abgestürzt: ' + d.reason); if (w === card && isOn(card)) hideCard();
    setTimeout(() => { if (!w.isDestroyed()) c.reload(); }, Date.now() - last > 10000 ? 50 : 10000); last = Date.now(); // stuerzt es immer wieder ab, dann mit Pause
  });
  w.on('unresponsive', () => { errors.note(name, 'Fenster reagiert nicht'); c.forcefullyCrashRenderer(); });
  c.on('did-finish-load', () => { goFirst(); if (w === card && cardAt && lastCard) sendCard(lastCard); }); // Taste schon gedrueckt, bevor die Karte bereit war
}
function createMain() {
  const a = screen.getPrimaryDisplay().workAreaSize;
  main = new BrowserWindow({ width: Math.min(1360, a.width - 60), height: Math.min(900, a.height - 60), minWidth: 980, minHeight: 640, show: false, ...(TEST ? { x: SHIFT, y: 60, skipTaskbar: true } : {}), backgroundColor: '#12151a', title: 'PoE2 Begleiter', icon: path.join(__dirname, 'ui', 'icon.png'), autoHideMenuBar: true, webPreferences: web });
  main.removeMenu(); guard(main); watch(main, 'App'); native.noFade(main);
  main.loadFile(path.join(__dirname, 'ui', 'index.html'));
  main.on('close', e => { if (!app.quitting && !TEST) { e.preventDefault(); main.hide(); } });
  if (!TEST) main.once('ready-to-show', () => main.show());
}
function openMain(tab) { if (TEST) main.showInactive(); else { if (main.isMinimized()) main.restore(); main.show(); main.focus(); } if (tab) main.webContents.send('go', tab); }
/*
 * Overlay und Karte werden nie versteckt: Sie warten fertig gezeichnet neben dem Bildschirm.
 * Auf und zu ist nur ein Verschieben und klappt deshalb auch dann sofort, wenn der PC voll ausgelastet ist.
 */
const PARK = -12000, spots = new Map(), zones = new Map(); // wo ein Fenster gerade steht; welche Flaechen Klicks annehmen
const isOn = w => spots.has(w);
function sit(w, x, y) {
  spots.set(w, { x: Math.round(x), y: Math.round(y), hot: false });
  w.setPosition(Math.round(x) + SHIFT, Math.round(y)); w.moveTop();
  mouseT ??= setInterval(watchMouse, 30);
}
function park(w) {
  if (spots.delete(w)) w.setIgnoreMouseEvents(true);
  if (w === over) { dragFrom = null; clearInterval(dragT); }
  w.setPosition(PARK, PARK); if (!spots.size) { clearInterval(mouseT); mouseT = null; }
}
/** Fester Platz fuer den Inhalt. Aendert sich der Inhalt, muss Windows das Fenster nicht neu anlegen. */
function fit(w, width, height) {
  const b = w.getBounds(), W = Math.round(width * core.state.settings.scale), H = Math.round(height);
  if (Math.abs(b.width - W) > 1 || Math.abs(b.height - H) > 1) w.setBounds({ x: b.x, y: b.y, width: W, height: H });
}
let cursor = () => screen.getCursorScreenPoint(), mouseT = null, dragFrom = null, dragT = null;
/** Nur solange etwas offen ist: Liegt die Maus auf einem Knopf, nimmt das Fenster Klicks an, sonst gehen sie ins Spiel.
 *  Frueher lief dafuer jede Mausbewegung des ganzen PCs durch dieses Programm. */
function watchMouse() {
  const p = cursor();
  for (const [w, s] of spots) {
    if (w === over && dragFrom) continue;
    const on = (zones.get(w) || []).some(([x, y, b, h]) => inside(p, { x: s.x + x, y: s.y + y, width: b, height: h }));
    if (on !== s.hot) { s.hot = on; w.setIgnoreMouseEvents(!on); if (!on) w.webContents.sendInputEvent({ type: 'mouseLeave', x: 0, y: 0 }); }
    if (on && w === card) cardTimer();
    if (w === hoard) watchHoard(on);
  }
}
function createOverlay() {
  const common = { x: PARK, y: PARK, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, skipTaskbar: true, focusable: false, show: false, hasShadow: false, fullscreenable: false, webPreferences: web };
  over = new BrowserWindow({ ...common, width: 348, height: 640, title: 'PoE2 Begleiter Overlay' });
  card = new BrowserWindow({ ...common, width: 372, height: 560, title: 'PoE2 Begleiter Item' });
  for (const w of [over, card]) { w.setAlwaysOnTop(true, 'screen-saver'); w.setIgnoreMouseEvents(true); native.noFade(w); guard(w); watch(w, w === over ? 'Overlay' : 'Karte'); }
  over.loadFile(path.join(__dirname, 'ui', 'overlay.html'));
  card.loadFile(path.join(__dirname, 'ui', 'item.html'));
  for (const w of [over, card]) { w.showInactive(); park(w); }
}
/** Das Programm braucht fast keine Rechenzeit. Damit es auch bei voll ausgelastetem PC sofort drankommt, duerfen seine
 *  kurzen Arbeiten vor. Gilt nur fuer die eigenen Fenster, nie fuer die Handelsseite. */
function goFirst() {
  const own = [process.pid, ...[main, over, card, hoard].filter(w => w && !w.isDestroyed()).map(w => w.webContents.getOSProcessId()), ...app.getAppMetrics().filter(p => p.type === 'GPU').map(p => p.pid)];
  for (const p of own) try { if (p) os.setPriority(p, os.constants.priority.PRIORITY_HIGH); } catch { /* dann eben normal */ }
}
/** Einmal alles durchrechnen und zeichnen, solange niemand wartet. Sonst waere der allererste Tastendruck langsamer. */
const DEMO = 'Gegenstandsklasse: Stiefel\nSeltenheit: Selten\nProbe\nRohlederstiefel\n--------\nGegenstandsstufe: 10\n--------\n10% erhöhte Bewegungsgeschwindigkeit\n+20 zu maximalem Leben\n+10% zu Feuerwiderstand';
function warmUp() {
  goFirst(); if (isOn(card) || cardAt) return;
  for (let i = 0; i < 3; i++) { const x = core.checkItem(DEMO); delete x.ask; sendCard(x); }
  setTimeout(() => { if (!isOn(card) && !cardAt) { cardNr++; card.webContents.send('item', null); } }, 300);
}
/** Bildschirm geaendert: Windows holt Fenster von aussen gern zurueck ins Bild. */
function settle() { for (const w of [over, card, hoard]) if (w && !isOn(w)) park(w); if (isOn(over)) place(); hideHoard(); }
const inside = (p, b) => p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
/** Die offizielle Handelsseite in einem eigenen Fenster ueber dem Spiel, dort sind die Angebote live. Ein ganz normales
 *  Browserfenster: Das Programm liest und klickt darin nichts. Kopierst du selbst mit Strg+C, liest es einmal die Zwischenablage. Welche Adresse offen ist, steht oben im Titel.
 *  Es liegt gegenueber der Maus, damit das Inventar frei bleibt, und nimmt dem Spiel die Tasten nicht weg.
 *  Das Fenster wird einmal gebaut und bleibt bereit. Geschlossen zeigt es nur einen eigenen Wartetext, keine Handelsseite. */
function makeTrade() {
  trade = new BrowserWindow({ x: PARK, y: PARK, width: 1100, height: 850, show: false, title: 'Live-Preise', icon: path.join(__dirname, 'ui', 'icon.png'), backgroundColor: '#12151a', autoHideMenuBar: true, minimizable: false, skipTaskbar: true,
    webPreferences: { partition: TEST ? 'handel-test' : 'persist:handel', contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, zoomFactor: 0.8 } });
  const c = trade.webContents, w = trade;
  trade.removeMenu(); trade.setAlwaysOnTop(true, 'screen-saver'); native.noFade(trade);
  c.session.setPermissionRequestHandler((_, __, done) => done(false)); c.session.removeAllListeners('will-download'); c.session.on('will-download', e => e.preventDefault());
  const away = (e, u) => { if (!IN_WINDOW.test(u)) { e.preventDefault(); if (/^https:\/\//.test(u)) openUrl(u); } };
  c.on('will-navigate', e => away(e, e.url)); c.on('will-redirect', e => { if (e.isMainFrame) away(e, e.url); });
  c.setWindowOpenHandler(({ url: u }) => { if (IN_WINDOW.test(u)) c.loadURL(u).catch(() => {}); else if (/^https:\/\//.test(u)) openUrl(u); return { action: 'deny' }; });
  trade.on('page-title-updated', e => e.preventDefault()); c.on('did-navigate', tradeTitle); c.on('did-finish-load', () => c.setZoomFactor(0.8));
  c.on('before-input-event', (e, k) => {
    if (k.type !== 'keyDown' || k.isAutoRepeat) return;
    if (k.key === 'Escape') { e.preventDefault(); closeTrade(); }
    else if (k.control && !k.shift && !k.alt && k.key.toLowerCase() === 'c') readOffers().catch(x => toast('Verkaufspreis fehlgeschlagen: ' + x.message));
  });
  for (const e of ['moved', 'resized']) trade.on(e, () => { if (tradeOn) tradeAt = trade.getBounds(); }); // selbst verschoben: dort geht es wieder auf
  c.on('will-prevent-unload', e => e.preventDefault()); // die Seite darf das Schliessen nicht aufhalten
  trade.on('close', e => { if (!app.quitting) { e.preventDefault(); closeTrade(); } });
  trade.on('closed', () => { if (trade === w) { trade = null; tradeOn = false; } });
  c.on('render-process-gone', () => { if (trade === w) trade.destroy(); }); // abgestuerzt: beim naechsten Mal neu bauen
  restTrade();
}
function tradeTitle() {
  const k = core.state.settings.keys.live; let host = ''; try { host = new URL(trade.webContents.getURL()).host; } catch { /* noch leer */ }
  trade.setTitle(`Live-Preise${host ? ': ' + host : ''} (${k ? k + ' oder ' : ''}X schließt). Verkaufspreis: Strg+A, dann Strg+C`);
}
const waitPage = () => trade.webContents.loadFile(path.join(__dirname, 'ui', 'laden.html')).catch(() => {});
/** Neben dem Bildschirm den Wartetext zeichnen, dann verstecken. So blitzen beim Oeffnen nie die Angebote des letzten Items auf. */
function restTrade() {
  const w = trade; w.setPosition(PARK, PARK); w.showInactive(); clearTimeout(tradeT);
  waitPage().then(() => { if (!w.isDestroyed()) w.webContents.navigationHistory.clear(); tradeT = setTimeout(() => { if (!tradeOn && !w.isDestroyed()) w.hide(); }, 250); });
}
function closeTrade() {
  if (!tradeOn) return;
  tradeOn = false; tradeNr++; trade.hide(); // zuerst weg, damit das Spiel sofort wieder die Tasten bekommt
  if (sellOn) hideCard();
  trade.webContents.stop(); restTrade();
}
function openTrade(url) {
  if (!trade || trade.isDestroyed()) makeTrade();
  const nr = ++tradeNr, ready = tradeOn || trade.webContents.isLoading() ? waitPage() : Promise.resolve(); clearTimeout(tradeT);
  if (!tradeOn) {
    const p = cursor(), d = screen.getDisplayNearestPoint(p).workArea, w = Math.min(1180, Math.round(d.width * 0.62)), h = Math.min(900, Math.round(d.height * 0.88));
    const at = tradeAt && inside({ x: tradeAt.x + tradeAt.width / 2, y: tradeAt.y + 20 }, screen.getDisplayMatching(tradeAt).bounds) ? tradeAt : { x: p.x >= d.x + d.width / 2 ? d.x + 8 : d.x + d.width - w - 8, y: d.y + Math.round((d.height - h) / 2), width: w, height: h };
    trade.setBounds({ ...at, x: at.x + SHIFT });
  }
  tradeOn = true; tradeTitle();
  if (TEST || native.gameInFront()) trade.showInactive(); else { trade.show(); trade.focus(); }
  ready.then(() => { if (nr === tradeNr && tradeOn) trade.webContents.loadURL(url).catch(() => {}); }); // laesst sich die Seite nicht laden, zeigt das Fenster das selbst
  return trade;
}
/** Der gespeicherte Platz des Overlays, immer ganz auf einem Bildschirm, den es noch gibt. */
function overSpot() {
  const p = core.state.settings.pos, w = over.getSize()[0]; if (!p) return null;
  const r = screen.getDisplayNearestPoint(p).bounds; return { x: Math.max(r.x, Math.min(p.x, r.x + r.width - w)), y: Math.max(r.y, Math.min(p.y, r.y + r.height - 206)), end: r.y + r.height };
}
function place() {
  const d = screen.getPrimaryDisplay().bounds, p = overSpot() || { x: d.x + 14, y: d.y + Math.round(d.height * 0.13) };
  sit(over, p.x, p.y);
}

// ------------------------------------------------------------------ Anzeige
function push() { // das Overlay zuerst, die grosse App darf einen Moment spaeter rechnen
  if (over && !over.isDestroyed()) { const o = overlayData(); fit(over, 348, o.maxH); over.webContents.send('overlay', o); }
  if (main && !main.isDestroyed()) main.webContents.send('view', { ...core.view(), keysFailed });
}
/** Platz fuers Overlay: links oben, ohne die Lebenskugel unten links zu verdecken. */
function overlayData() {
  const p = overSpot();
  return { ...core.overlay(), maxH: Math.round(p ? Math.max(200, p.end - p.y - 6) : screen.getPrimaryDisplay().bounds.height * 0.64) };
}
const changed = () => { refreshVisibility(); save(); push(); };
/** Viele Zeilen auf einmal in der Logdatei, zum Beispiel beim Umskillen: trotzdem nur einmal neu zeichnen. */
let soonT = null; const changedSoon = () => { soonT ??= setTimeout(() => { soonT = null; changed(); }, 20); };
let tick = 0, away = 0;
function refreshVisibility() {
  if (!over) return;
  const s = core.state.settings, game = native.gameFront();
  const want = s.overlayOn && s.welcomed && (!s.onlyInGame || game || !native.available) && !shooting && !isOn(hoard); // steht sonst auf der Truhe
  if (want !== isOn(over)) { if (want) place(); else park(over); }
  switchKeys(game);
  // Klickst du in die Handelsseite, bleibt die Karte daneben stehen. Der Wechsel dorthin dauert einen Moment.
  away = game || inTrade() ? 0 : away + 1;
  if (!want && s.onlyInGame && isOn(card) && away > (sellOn ? 5 : 0) && !TEST) hideCard();
  if (isOn(hoard) && !game && !TEST && !shooting) hideHoard();
  if (tradeOn) { const up = !native.available || game || trade.isFocused(); if (up !== trade.isAlwaysOnTop()) trade.setAlwaysOnTop(up, 'screen-saver'); } // nicht ueber fremden Programmen kleben
  if (++tick % 20 === 0) for (const w of [over, card, hoard]) if (w && !isOn(w) && w.getPosition()[0] > PARK / 2) park(w);
}
const inTrade = () => tradeOn && !!trade && trade.isFocused(); // der Spieler ist gerade in der Handelsseite
function toast(text) { if (over && isOn(over)) over.webContents.send('toast', text); if (main && main.isVisible()) main.webContents.send('toast', text); }

// ------------------------------------------------------------------ Item pruefen: 1 Tastendruck = 1x lesen
let job = null, readClip = async () => String(await clipboard.readText() ?? ''), cardAt = null, cardFrom = null, cardOk = false;
/** Fehlersuche: nur Zeiten und Laengen, nie der kopierte Text. */
async function note(g, what = 'Item-Taste') {
  const f = path.join(DATA, 'diagnose.txt'), line = `${new Date().toISOString()} ${what}: ${g.state}, ${g.ms} ms, gelesen ${g.tries}x, ${g.text.length} Zeichen\r\n`;
  try { if ((await fs.promises.stat(f).catch(() => ({ size: 0 }))).size > 20000) await fs.promises.writeFile(f, (await fs.promises.readFile(f, 'utf8')).slice(-10000).replace(/^[^\n]*\n/, '')); await fs.promises.appendFile(f, line); } catch { /* unwichtig */ }
}
/**
 * Ein Druck = einmal Strg+C im Spiel und hoechstens einmal lesen. null, solange der letzte Druck noch laeuft.
 * Kam auf den letzten Druck nach 150 ms noch nichts (normal sind 60 bis 90), war kein Item unter der Maus. Dann gilt der neue Druck.
 */
async function readItem(key) {
  if (job) { if (native.clipCount() !== job.count || Date.now() - job.at < 150) return null; job.stop = true; }
  const me = job = { at: Date.now(), count: native.clipCount(), stop: false }, extra = native.modDown();
  try {
    const g = await grab({ native, read: () => readClip(), auto: core.state.settings.copy === 'auto', stop: () => me.stop }); note(g);
    if (me.stop) return null;
    return { ...g, why: g.state === 'keinekopie' ? `Halte die Maus direkt über ein Item und drücke ${key} noch einmal.${extra ? ' Lass dabei Umschalt und Alt los.' : ''}` : g.state === 'leer' ? `Das Kopieren hat diesmal nicht geklappt. Drücke ${key} noch einmal.` : '' };
  } finally { if (job === me) job = null; }
}
/** Das Spiel bekommt gerade keine Tasten, weil zuletzt in die Handelsseite geklickt wurde. Dann kann es auch nichts kopieren. */
function clickFirst(key) {
  if (!inTrade()) return false;
  showCard({ ok: false, why: `Klicke zuerst einmal ins Spiel und drücke dann ${key} noch einmal.` }); return true;
}
/** quiet: Es war schon eine Karte offen. Ohne Item unter der Maus wollte der Druck sie nur schliessen. */
async function checkItem(quiet) {
  const key = core.state.settings.keys.check, game = native.gameInFront(), at = cursor(); if (clickFirst(key)) return;
  const g = await readItem(key); if (!g || quiet && g.state === 'keinekopie') return;
  const r = g.why ? { ok: false, why: g.why } : await takeOffers(g.text) || look(g.text); // auch eine im Browser kopierte Handelsseite
  showCard(r, game); main?.webContents.send('item', r); addPrice(r, at);
}
/** Eigene Taste: Item lesen und gleich die Live-Angebote dazu zeigen. Ohne Item unter der Maus schliesst sie das Fenster. */
async function liveItem() {
  if (tradeOn && (trade.isFocused() || inside(cursor(), trade.getBounds()))) { closeTrade(); return; }
  const key = core.state.settings.keys.live, game = native.gameInFront(); if (clickFirst(key)) return;
  const g = await readItem(key); if (!g || !g.why && showOffers(g.text)) return;
  if (g.state === 'keinekopie' && tradeOn) { closeTrade(); return; }
  const r = g.why ? { ok: false, why: g.why } : { ...look(g.text), nolive: true };
  showCard(r, game); main?.webContents.send('item', r);
}
/** Die Handelsseite mit fertiger Suche oeffnen. false, wenn es fuer das Item keine sinnvolle Suche gibt. */
function showOffers(text) {
  const url = core.priceUrl(text, tuneOf(text)); if (!url || !OWN_SITE.test(url)) return false;
  const inside = core.state.settings.tradeIn !== 'browser'; offerText = text;
  if (inside) openInGame(url); else openUrl(url);
  hideCard(); if (inside) showSell(core.sellCard(text, tuneOf(text))); return true;
}
// ------------------------------------------------------------------ Verkaufspreis
let offerText = null, sellOn = false, reading = false; // zu welchem Item die Angebote gehoeren; Karte neben der Handelsseite offen
const sells = new Map(); // ausgerechnete Preise bis zum Beenden, damit sie beim naechsten Pruefen wieder dastehen
/** Aus Angeboten einen Preis machen. Wechselkurse werden nur geladen, wenn verschiedene Waehrungen dabei sind. */
async function sellPrice(offers, text) {
  const s = core.state.settings, ask = MONEY, league = leagueOf(s.league);
  let data = feed.ready(ask, league) || feed.last(ask, league);
  if (!data && s.prices && core.sell.mixed(offers)) data = (await Promise.race([feed.get(ask, league), new Promise(r => setTimeout(r, 4000))]))?.data;
  data ||= { lines: [], ...rates() };
  const sell = core.sell.suggest(offers, data); if (!sell) return null;
  sell.time = Date.now(); if (text) { sells.delete(text); sells.set(text, sell); if (sells.size > 60) sells.delete(sells.keys().next().value); }
  return sell;
}
/** Hat der Spieler eine Handelsseite kopiert? Dann den Preis dazu ausrechnen, sonst null. Vom Text bleibt nichts gespeichert. */
async function takeOffers(text) {
  const offers = core.sell.offers(text); if (!offers.length) return null;
  const r = core.sellCard(offerText, tuneOf(offerText)), sell = await sellPrice(offers, r.text); return sell && { ...r, sell, rates: rates() };
}
/** Strg+C in der Handelsseite: der Tastendruck des Spielers, danach genau einmal die Zwischenablage lesen. */
async function readOffers() {
  if (reading) return;
  reading = true;
  try {
    const nr = tradeNr, g = await copied({ native, read: () => readClip() }); note(g, 'Angebote');
    if (g.state === 'keinekopie' || !tradeOn || nr !== tradeNr) return; // nichts markiert, oder inzwischen ein anderes Item
    const r = await takeOffers(g.text); if (!tradeOn || nr !== tradeNr) return;
    if (r) { showSell(r); if (r.text) main?.webContents.send('item', look(r.text)); }
    else if (g.text.length > 300) showSell({ ...core.sellCard(offerText, tuneOf(offerText)), none: true }); // ein einzelnes kopiertes Wort ist kein Versuch
  } finally { reading = false; }
}
function showSell(r) { r.rates = rates(); sellOn = true; cardOk = false; clearTimeout(cardT); if (!isOn(card)) cardAt = cursor(); sendCard(r); }
/** Platz neben der Handelsseite, damit kein Angebot verdeckt ist. */
function sellSpot(w, h) {
  const t = trade.getBounds(), x = t.x - SHIFT, d = screen.getDisplayNearestPoint({ x: x + t.width / 2, y: t.y + t.height / 2 }).workArea, left = x - d.x, right = d.x + d.width - x - t.width;
  return { x: Math.min(Math.max(right >= left ? x + t.width + 6 : x - w - 6, d.x), d.x + d.width - w), y: Math.min(Math.max(t.y + 30, d.y + 8), Math.max(d.y + 8, d.y + d.height - h - 8)) };
}
// ------------------------------------------------------------------ Preise
let priceNr = 0;
const tunes = new Map(), keyOf = t => String(t || '').replace(/\r/g, '').trim(), tuneOf = t => tunes.get(keyOf(t)); // was der Spieler zu einem Item an- und abgewaehlt hat
const look = (text, opts) => priced(core.checkItem(text, { ...opts, tune: tuneOf(text) }));
function tune(text, { mode, flip, pick } = {}) {
  const k = keyOf(text), was = tunes.get(k) || {}; let f = Array.isArray(flip) ? flip : was.flip || [];
  if (typeof pick === 'string') f = f.includes(pick) ? f.filter(x => x !== pick) : [...f, pick].slice(-20);
  tunes.delete(k); tunes.set(k, { mode, flip: f }); if (tunes.size > 60) tunes.delete(tunes.keys().next().value);
  return core.checkItem(text, { tune: tunes.get(k) });
}
/** Haengt den Preis an. Ist er nicht mehr frisch, steht erst der letzte da, und der neue kommt als eigene Nachricht nach. */
function priced(r) {
  const s = core.state.settings, ask = r?.ask, sell = r?.text && sells.get(r.text); if (sell) { r.sell = sell; delete r.est; } // mit echten Angeboten ist die Schaetzung ueberfluessig
  if (r?.market) r.rates = rates(); if (r?.est?.div && r.est.league !== leagueOf(s.league)) r.est.other = true; if (!ask) return r;
  if (!s.prices) { delete r.ask; return r; }
  const nr = r.nr = ++priceNr, league = leagueOf(s.league), now = feed.ready(ask, league), old = now || feed.last(ask, league);
  r.price = old ? core.prices.answer(ask, old, feed.stored(feed.key(MONEY, league))) : { state: 'load' }; if (now) return r;
  feed.get(ask, league).then(x => { const price = x.data ? core.prices.answer(ask, x.data, feed.stored(feed.key(MONEY, league))) : { state: x.why, league }; for (const w of [main, card]) if (w && !w.isDestroyed()) w.webContents.send('price', { nr, price }); });
  return r;
}
const MONEY = { list: 'exchange', type: 'Currency' };
/** Wechselkurse fuer die Anzeige in Chaossphaeren. Fuer sie reicht auch eine alte Liste, die neue kommt fuers naechste Item. Ohne Liste gilt der Kurs vom Tag der gespeicherten Angebote. */
function rates() {
  const league = leagueOf(core.state.settings.league), d = feed.stored(feed.key(MONEY, league)); if (core.state.settings.prices && !feed.ready(MONEY, league)) feed.get(MONEY, league).catch(() => {});
  return d?.ex > 0 && d.chaos > 0 ? { ex: d.ex, chaos: d.chaos } : core.estimator.rates();
}
let cardNr = 0, lastCard = null; // jede gezeichnete Karte hat eine Nummer: Meldungen einer frueheren Karte zaehlen nicht mehr
/** Alles, was die Karte zum Zeichnen braucht, in einer Nachricht. */
function sendCard(r, maxH = screen.getDisplayNearestPoint(cursor()).bounds.height) {
  if (card.isDestroyed()) return; // das Programm geht gerade zu
  const s = core.state.settings, nr = ++cardNr; lastCard = r; fit(card, 372, maxH);
  card.webContents.send('item', { ...r, keys: s.keys, look: { nr, pics: PICS, theme: core.overlay().theme, scale: s.scale, maxH, tab: s.cardTab, tune: s.cardTune } });
  if (cardAt) setTimeout(() => { if (cardAt && nr === cardNr) { errors.note('Karte', 'Hat nach 2 Sekunden nichts gezeichnet'); card.webContents.reload(); } }, 2000); // danach kommt sie von allein
}
/** game: War das Spiel beim Tastendruck vorn? Dann springt nie das grosse Fenster auf, auch wenn du inzwischen woanders bist. */
function showCard(r, game = native.gameInFront()) {
  if (core.state.settings.onlyInGame && !TEST && !native.gameInFront() && !inTrade()) { if (!game) openMain('items'); return; }
  cardAt = cursor(); cardOk = !!r.ok; sellOn = false; // gezeigt wird die Karte, sobald sie gezeichnet ist und ihre Hoehe feststeht
  sendCard(r);
}
function revealCard(h) {
  const c = cardAt, w = card.getSize()[0], p = sellOn && tradeOn ? sellSpot(w, h) : cardSpot(c, screen.getDisplayNearestPoint(c).bounds, w, h); cardAt = null; cardFrom = c;
  sit(card, p.x, p.y); cardTimer();
}
const cardTimer = () => { clearTimeout(cardT); if (!(sellOn && tradeOn)) cardT = setTimeout(hideCard, 14000); }; // neben der Handelsseite bleibt sie stehen
function hideCard() { const was = isOn(card) || !!cardAt; clearTimeout(cardT); cardAt = null; sellOn = false; if (!was) return; cardNr++; park(card); card.webContents.send('item', null); }
/** Item-Taste. Ist schon eine Karte offen, verschwindet sie sofort. Hat sich die Maus seitdem nicht bewegt, war genau das gemeint. */
function checkKey() {
  const on = isOn(card), c = cursor(), same = on && cardOk && Math.abs(c.x - cardFrom.x) < 6 && Math.abs(c.y - cardFrom.y) < 6;
  hideCard(); if (same || on && !native.gameInFront()) return null;
  return checkItem(on).catch(failed);
}
/** Etwas ging schief: aufschreiben und auf der Karte sagen, statt einfach nichts zu tun. */
function failed(e) { errors.note('Item prüfen', e); showCard({ ok: false, why: 'Da ist im Programm etwas schiefgegangen. Versuch es noch einmal. Der Fehler steht im Fehler-Protokoll (Einstellungen, ganz unten).' }, true); }

// ------------------------------------------------------------------ Was sind Truhe und Inventar wert?
/*
 * Ein Druck = ein Bild vom Spielfenster. Es wird auf diesem PC gelesen und sofort verworfen. Ans Spiel geht dabei nichts, keine Taste und kein Klick.
 * Die Preise auf den Plaetzen verschwinden beim naechsten Klick, denn danach koennte dort etwas anderes liegen.
 */
/** Der zweite Weg zum Bild, falls Windows auf dem ersten nur Schwarz liefert (kommt je nach Grafikkarte vor). Auch hier: ein Druck, ein Bild. */
let other = async rect => {
  const d = screen.getDisplayMatching(screen.screenToDipRect(null, rect)), o = screen.dipToScreenPoint({ x: d.bounds.x, y: d.bounds.y }), width = Math.round(d.size.width * d.scaleFactor), height = Math.round(d.size.height * d.scaleFactor);
  const s = (await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height } })).find(x => x.display_id === String(d.id)), i = s?.thumbnail.crop({ x: rect.x - o.x, y: rect.y - o.y, width: rect.width, height: rect.height }); if (!i || i.isEmpty()) return null;
  const z = i.getSize(); return { rect, picture: { data: i.toBitmap(), width: z.width, height: z.height } };
};
let hoard = null, reader = null, hoardNr = 0, hoardNow = null, shooting = false, hoardT = null, shot = () => ({ rect: native.gameRect() });
const asks = new Map(), sums = new Map(); let askNr = 0; // offene Fragen an den Lesefaden; gelesene Faecher je Liga, bis zum Beenden
const HOARD = { Orbs: 'Währung', Essence: 'Essenzen', Delirium: 'Delirium', Breach: 'Riss', Ritual: 'Ritual', Abyss: 'Abgrund', Expedition: 'Expedition', Tablets: 'Fragmente', 'Socketable Runen': 'Runen', 'Socketable Runen 2': 'Runen, zweite Seite', 'Socketable Soul Cores': 'Seelenkerne', 'Socketable Idole': 'Götzen', 'Socketable 5': 'Weitere Sockel-Items', grid: 'Normales Fach', bag: 'Inventar', quad: 'Großes Fach' };
function makeHoard() {
  if (hoard) return;
  hoard = new BrowserWindow({ x: PARK, y: PARK, width: 800, height: 600, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, skipTaskbar: true, focusable: false, show: false, hasShadow: false, fullscreenable: false, webPreferences: web, title: 'PoE2 Begleiter Truhe' });
  hoard.setAlwaysOnTop(true, 'screen-saver'); hoard.setIgnoreMouseEvents(true); native.noFade(hoard); guard(hoard); watch(hoard, 'Truhe');
  hoard.loadFile(path.join(__dirname, 'ui', 'stash.html')); hoard.webContents.on('did-finish-load', () => { if (hoardNow) drawHoard(); }); hoard.showInactive(); park(hoard);
}
/** Vorlagen schon laden, damit der erste Druck nicht wartet. */
function warmHoard() { makeHoard(); if (loot.files()) { askReader({ warm: true }); if (!PICS) makeCoins().catch(e => errors.note('Bilder der Währungen', e)); } }
/** Kleine Bilder der Waehrungen neben den Preisen, einmal aus den Bildern zum Erkennen gemacht. */
async function makeCoins() {
  const { coins } = await askReader({ coins: true }); if (!coins) return;
  for (const k of COINS) { const d = Buffer.from(coins[k]); for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255, r = d[i]; d[i] = d[i + 2] * a; d[i + 1] *= a; d[i + 2] = r * a; } fs.writeFileSync(path.join(loot.dir, k + '.png'), nativeImage.createFromBitmap(d, { width: 24, height: 48 }).resize({ width: 48, height: 48, quality: 'best' }).toPNG()); }
  PICS = coinPics(); push();
}
/** Die Bilder zum Erkennen holen, falls sie noch fehlen. Passiert auf jedem PC nur einmal. */
async function getLoot() { const r = await loot.get(); if (r.error) errors.note('Bilder zum Erkennen holen', r.error); if (r.ok) warmHoard(); return r; }
/** Der Druck kam, bevor sie da waren: holen und Bescheid sagen. Gelesen wird erst beim naechsten Druck, denn ein Druck ist ein Bild von jetzt. */
async function firstLoot(rect, k) {
  const on = core.state.settings.prices, now = { rect, places: [], msg: on ? `Einen Moment: Ich hole einmalig die Bilder, an denen ich deine Sachen erkenne (${SIZE} MB). Danach sind sie fest eingebaut.` : NOPRICE, keep: false, tags: false, failed: new Set(), league: leagueOf(core.state.settings.league) };
  makeHoard(); hideHoard(); hoardNow = now; native.pressed(LEAVE); drawHoard(); if (!on) return;
  const r = await getLoot(); if (hoardNow !== now) return;
  now.msg = r.ok ? `Fertig, die Bilder sind jetzt eingebaut. Drücke noch einmal ${k}.` : r.why === 'net' ? `Die Bilder zum Erkennen ließen sich nicht laden. Prüfe dein Internet und drücke dann noch einmal ${k}.` : r.why === 'weg' ? 'Die Bilder zum Erkennen gibt es dort nicht mehr, wo ich sie suche. Schau auf GitHub nach einer neuen Version vom Begleiter.' : 'Die Bilder zum Erkennen ließen sich nicht speichern. Der Fehler steht im Fehler-Protokoll (Einstellungen, ganz unten).'; drawHoard();
}
function askReader(m) {
  if (!reader) {
    const w = reader = new Worker(path.join(__dirname, 'stashwork.js'), { workerData: { files: loot.files() } }), gone = e => { if (reader === w) reader = null; if (e) errors.note('Truhe lesen', e); for (const f of asks.values()) f({ why: 'Fehler' }); asks.clear(); };
    w.on('message', r => { asks.get(r.nr)?.(r); asks.delete(r.nr); }); w.on('error', gone); w.on('exit', () => gone()); w.unref();
  }
  const nr = ++askNr; reader.postMessage({ ...m, nr }); if (m.warm || m.forget) return null;
  return new Promise(ok => { asks.set(nr, ok); setTimeout(() => { if (asks.delete(nr)) ok({ why: 'Fehler', error: 'Das Lesen hat zu lange gedauert' }); }, 8000); });
}
const NOPRICE = 'Die Preise von poe.ninja sind ausgeschaltet. Du kannst sie in den Einstellungen einschalten.';
async function stashKey() {
  if (inTrade()) { trade.webContents.reload(); return; } // dort heisst diese Taste wie im Browser "neu laden"
  if (shooting) return;
  const ask = shot(), k = core.state.settings.keys.stash; if (!ask.rect) { toast(`Öffne im Spiel deine Truhe oder dein Inventar und drücke dann ${k}.`); return; }
  if (!loot.files()) { await firstLoot(ask.rect, k); return; }
  shooting = true;
  try {
    makeHoard(); const was = isOn(hoard) && hoardNow?.tags ? hoardNow.sig : null, wait = [over, card, hoard].some(isOn);
    hideHoard(); hideCard(); if (isOn(over)) park(over);
    if (wait) await new Promise(r => setTimeout(r, 70)); // die eigenen Fenster muessen erst vom Bildschirm sein
    let r = await askReader(ask); if (r.why === 'schwarz' || r.why === 'kein Bild') { const b = await other(ask.rect).catch(() => null); if (b) r = await askReader(b); }
    if (r.error) errors.note('Truhe lesen', r.error); note({ state: r.why || r.places.map(p => `${p.kind} ${p.items.length}+${p.gear.length}`).join(' + ') || 'nichts erkannt', ms: r.ms ?? 0, tries: 1, text: '' }, 'Truhen-Taste');
    const sig = r.places && JSON.stringify(r.places.map(p => [p.kind, p.items.map(i => [i.name, i.count, Math.round(i.box[0] * 200), Math.round(i.box[1] * 200)]), p.gear.map(g => [g.name, g.cell, g.w, g.h])])); if (was && sig === was) return; // noch einmal gedrueckt, nichts hat sich geaendert: zumachen
    const msg = r.why === 'schwarz' || r.why === 'kein Bild' ? 'Windows gibt kein Bild vom Spiel her. Stell im Spiel unter „Grafik“ das randlose Fenster ein.' : r.why ? 'Da ist beim Lesen etwas schiefgegangen. Versuch es noch einmal. Der Fehler steht im Fehler-Protokoll (Einstellungen, ganz unten).' : !r.places.length ? `Hier erkenne ich weder Truhe noch Inventar. Öffne eins davon, nimm die Maus von den Sachen weg und drücke ${k} noch einmal.` : !core.state.settings.prices ? NOPRICE : null;
    hoardNow = { rect: ask.rect, places: msg ? [] : r.places, sig, msg, keep: !r.why && !!r.places && !r.places.length, tags: !msg, failed: new Set(), league: leagueOf(core.state.settings.league) };
    for (const p of hoardNow.places) if (p.kind !== 'quad') { p.mem = remember(hoardNow.league, p); p.extra = p.mem.extra; }
    native.pressed(LEAVE); drawHoard(); if (!msg) loadHoard(hoardNow);
  } finally { shooting = false; }
}
/** Fehlende Preislisten holen, hoechstens drei zugleich. Mit jeder wird die Anzeige vollstaendiger. */
async function loadHoard(now) {
  const todo = [...core.prices.types(now.places), MONEY].filter((a, i, l) => l.findIndex(x => x.type === a.type) === i && !feed.ready(a, now.league));
  await Promise.all([0, 1, 2].map(async () => { for (let a; (a = todo.shift());) { const x = await feed.get(a, now.league); if (!x.data) now.failed.add(a.list + a.type); if (hoardNow === now) drawHoard(); } }));
}
/**
 * Das Gedaechtnis eines Fachs bis zum Beenden: Summe und was du darin mit der Item-Taste geprueft hast. Namen haben normale Faecher
 * auf dem Bild keine, also wird ein Fach daran wiedererkannt, was darin liegt. Leere Faecher merkt sich niemand.
 */
function remember(league, p) {
  const all = sums.get(league) || new Map(), print = new Map(p.cells || []), grid = p.kind === 'grid'; sums.set(league, all); let m = all.get(p.kind);
  if (grid) { const [best, v] = [...all.values()].filter(x => x.grid).map(x => [x, sameShare(x.print, print)]).sort((a, b) => b[1] - a[1])[0] || []; m = v >= 0.6 ? best : null; }
  if (!m) { let n = 1; if (grid) while (all.has('grid' + n)) n++; m = { grid, title: HOARD[p.kind] + (grid && n > 1 ? ` ${n}` : ''), bag: p.kind === 'bag', extra: [], chaos: 0, div: 0 }; if (print.size || !grid && p.kind !== 'bag') all.set(grid ? 'grid' + n : p.kind, m); }
  const same = (c, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = c + y * 12 + x, a = m.print?.get(k), b = print.get(k); if (!a || !b || !near(a, b)) return false; } return true; };
  m.extra = m.extra.filter(e => same(e.at, e.w, e.h)); m.print = print; return m; // liegt dort etwas anderes, gilt der alte Preis nicht mehr
}
/** Item-Taste, waehrend die Preise auf der Truhe stehen: Der Preis kommt auf den Platz unter der Maus und in die Summe. Ob das Fach noch dasselbe ist, ist sicher, denn jeder Klick nimmt die Preise weg. */
function addPrice(r, p) {
  const now = hoardNow; if (!now?.tags || !r?.ok || !r.text || !p) return;
  const q = screen.dipToScreenPoint(p), x = (q.x - now.rect.x) / now.rect.height, y = (q.y - now.rect.y) / now.rect.height, t = now.places.find(({ cells, area: [l, o, w, h] }) => cells && x >= l && y >= o && x < l + w && y < o + h); if (!t) return;
  const size = t.area[2] / 12, cell = Math.floor((y - t.area[1]) / size) * 12 + Math.floor((x - t.area[0]) / size), g = t.gear.find(k => { const c = cell % 12 - k.cell % 12, l = Math.floor(cell / 12) - Math.floor(k.cell / 12); return c >= 0 && l >= 0 && c < k.w && l < k.h; }); if (!g && !t.items.some(i => i.cell === cell)) return;
  const R = rates(), list = r.sell?.parts?.list?.ex, div = list > 0 && R ? list / R.ex : r.est?.div, m = t.mem; m.extra = m.extra.filter(e => e.cell !== cell && e.text !== r.text && !(g && e.at === g.cell));
  m.extra.push({ cell, at: g ? g.cell : cell, w: g?.w || 1, h: g?.h || 1, text: r.text, name: r.name, ask: div > 0 ? null : r.ask || null, div: div > 0 ? div : 0, est: !(list > 0) }); t.extra = m.extra; drawHoard(); hoardTimer(); loadHoard(now);
}
function drawHoard() {
  const now = hoardNow, s = core.state.settings; if (!now || !hoard || hoard.isDestroyed()) return;
  const r = screen.screenToDipRect(null, now.rect), b = { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }, data = a => feed.ready(a, now.league) || feed.last(a, now.league) || (now.failed.has(a.list + a.type) ? undefined : null);
  const places = now.places.map(p => ({ ...core.prices.hoard(p, data, p.extra, rates()?.chaos), title: HOARD[p.kind] || p.kind })), items = places.flatMap(p => p.items);
  const best = [...places.flatMap(p => p.best).reduce((m, x) => { const o = m.get(x.key); m.set(x.key, o ? { ...o, count: o.count + x.count, chaos: o.chaos + x.chaos } : x); return m; }, new Map()).values()].sort((a, c) => c.chaos - a.chaos).slice(0, 6);
  for (const i of items.filter(x => x.chaos >= 1).sort((a, c) => c.chaos - a.chaos).slice(0, 3)) i.top = true;
  places.forEach((p, i) => { const m = now.places[i].mem; if (m && !p.load) Object.assign(m, { chaos: p.chaos, div: p.div, done: true, left: p.gear }); });
  const all = [...(sums.get(now.league)?.values() || [])].filter(a => a.done).sort((a, c) => c.chaos - a.chaos), add = (l, k) => l.reduce((a, x) => a + x[k], 0), times = core.prices.types(now.places).map(t => data(t)?.seen).filter(Boolean);
  now.nr = ++hoardNr; now.at = b; const w = hoard.getBounds(); if (w.width !== b.width || w.height !== b.height) hoard.setBounds({ x: w.x, y: w.y, width: b.width, height: b.height });
  hoard.webContents.send('stash', { nr: now.nr, W: b.width, H: b.height, theme: core.overlay().theme, scale: s.scale, pics: PICS, key: s.keys.stash, check: s.keys.check, title: 'Truhe und Inventar', msg: now.msg, keep: now.keep, tags: now.tags, places, best, sum: { chaos: add(places, 'chaos'), div: add(places, 'div') }, all: all.map(({ title, chaos }) => ({ title, chaos })), total: { chaos: add(all, 'chaos'), div: add(all, 'div') }, rate: (R => (R ? R.ex / R.chaos : 0))(rates()), age: times.length ? Math.round((Date.now() - Math.min(...times)) / 60e3) : null });
}
const LEAVE = [1, 2, 0x1B, 0x20, 0x57, 0x41, 0x53, 0x44]; // Maustasten, Esc, Leertaste, W A S D
/** Solange die Preise stehen: Ein Klick ins Spiel nimmt sie weg, Loslaufen oder Esc schliesst alles. */
let leave = () => [native.pressed(LEAVE.slice(0, 2)), native.pressed(LEAVE.slice(2))];
function watchHoard(hot) {
  const [click, go] = leave(); if (hot) hoardTimer(); if (go) { hideHoard(); return; }
  if (click && !hot && hoardNow?.tags) { hoardNow.tags = false; hoard.webContents.send('stash', null); drawHoard(); hoardTimer(); }
}
function hoardTimer() { clearTimeout(hoardT); hoardT = setTimeout(hideHoard, hoardNow?.tags ? 120000 : 14000); }
function hideHoard() { clearTimeout(hoardT); if (!hoardNow) return; hoardNow = null; hoardNr++; park(hoard); hoard.webContents.send('stash', null); if (reader && !shooting) askReader({ forget: true }); refreshVisibility(); }
function revealHoard(z) { if (!hoardNow) return; zones.set(hoard, z); if (!isOn(hoard)) { sit(hoard, hoardNow.at.x, hoardNow.at.y); hoardTimer(); } }

// ------------------------------------------------------------------ Tastenkuerzel
const ACTIONS = {
  check: checkKey,
  stash: () => stashKey().catch(e => { errors.note('Truhe', e); toast('Die Truhe ließ sich nicht lesen.'); }),
  live: () => liveItem().catch(failed),
  done: () => { if (core.synced.has(core.char()?.name)) { const n = core.overlay().next?.[0]; toast(n ? `Punkte werden automatisch erkannt. Als Nächstes: ${n.d}` : 'Punkte werden automatisch erkannt.'); return; } if (core.char()?.free) { toast('Ohne Build gibt es keine Route.'); return; } const id = core.takeNext(); if (id !== null) { toast(`Gesetzt: ${core.tree.nodes[id].d}`); changed(); } },
  overlay: () => { const s = core.state.settings; s.overlayOn = !s.overlayOn; hideCard(); changed(); },
  app: () => { if (main.isVisible() && (TEST || main.isFocused())) main.hide(); else openMain(); },
};
/*
 * Die Tasten gehoeren diesem Programm nur im Spiel und in seinen eigenen Fenstern. Sonst waeren F6 bis F10 in jedem anderen
 * Programm gesperrt. Ueberall gilt nur die Taste, die diese App oeffnet.
 */
let keysOn = null, keysPaused = false;
function switchKeys(game, force) {
  if (TEST && !force) return;
  const own = !!BrowserWindow.getFocusedWindow(); if (keysPaused && !(main.isFocused() && main.isVisible())) keysPaused = false;
  const want = keysPaused ? 'aus' : game || own || !native.available || !core.state.settings.onlyInGame ? 'alle' : 'app';
  if (want !== keysOn) bindKeys(force, want);
}
const reg = (k, fn) => { try { return globalShortcut.register(k, fn); } catch { return false; } };
function bindKeys(force, want = 'alle') {
  globalShortcut.unregisterAll(); keysOn = want;
  if (TEST && !force) return;
  const keys = Object.entries(core.state.settings.keys).filter(([, k]) => k), bad = [];
  for (const [a, k] of keys) {
    if (want === 'aus' || want === 'app' && a !== 'app') continue;
    const item = a === 'check' || a === 'live' || a === 'stash', fn = item ? oncePerPress(ACTIONS[a], () => native.isDown(k)) : ACTIONS[a];
    if (!reg(k, fn)) { bad.push(a); continue; }
    // Windows meldet F6 nicht, solange Alt, Umschalt oder Strg gedrueckt ist. Im Spiel haelt man Alt aber oft, um mehr zu sehen.
    if (item && /^F\d+$/.test(k)) for (const m of ['Alt', 'Shift', 'Control']) { const x = `${m}+${k}`; if (x !== 'Alt+F4' && !keys.some(([, o]) => o === x)) reg(x, fn); }
  }
  if (want !== 'alle') return;
  const news = bad.join() !== keysFailed.join(); keysFailed = bad;
  if (news && main) main.webContents.send('view', { ...core.view(), keysFailed });
}

// ------------------------------------------------------------------ Logdatei (nur mit Zustimmung)
let logJob = Promise.resolve(); // fertig, sobald die Logdatei einmal ganz gelesen ist
const startLog = () => (logJob = openLog());
async function openLog() {
  watcher?.stop(); watcher = null; core.setLog(null);
  const s = core.state.settings;
  if (!s.logOk || (TEST && !s.logFile)) return;
  const file = s.logFile && fs.existsSync(s.logFile) ? s.logFile : findLog();
  if (!file) return;
  s.logFile = file;
  watcher = new LogWatcher(file);
  watcher.on('ready', j => { // Stand uebernehmen
    core.setLog(j.flow); j.flow = []; const got = l => core.log.chars[l.name]?.points ?? l.points;
    for (const l of Object.values(j.chars)) {
      const cls = core.clsFromLog(l.cls);
      const known = core.state.chars[l.name];
      if (!known) core.ensureChar(l.name, { cls, level: l.level, quest: got(l), deaths: l.deaths, seen: l.time, auto: true });
      else { known.level = Math.max(known.level, l.level); known.quest = Math.max(known.quest || 0, got(l)); known.seen = l.time; if (!known.cls) known.cls = cls; }
    }
    if (!core.state.active) core.state.active = Object.values(j.chars).sort((a, b) => String(b.time).localeCompare(String(a.time)))[0]?.name || null;
    for (const c of Object.values(core.state.chars)) { core.syncBonus(c); core.syncPoints(c); }
    core.setZone(j.areaId, j.areaLevel); changed();
  });
  watcher.on('event', ev => {
    const c = core.char(), who = core.log?.feed(ev), auto = who && core.syncPoints(core.state.chars[who]);
    if (ev.type === 'alloc') { if (!auto || who !== c?.name) return; const n = core.node(core.log.key.get(ev.key), core.builds.get(c.build)); if (n) toast(`${ev.on ? 'Gesetzt' : 'Zurückgenommen'}: ${n.d}`); changedSoon(); return; }
    else if (ev.type === 'level') {
      const own = core.state.chars[ev.name];
      if (own) { own.level = ev.level; own.seen = ev.time; if (own === c) toast(`Stufe ${ev.level}! Neuer Passivpunkt`); }
      else core.ensureChar(ev.name, { cls: core.clsFromLog(ev.cls), level: ev.level, seen: ev.time, auto: true });
    } else if (ev.type === 'area') core.setZone(ev.id, ev.level);
    else if (ev.type === 'points' && c) {
      const known = !auto && core.campaign(c).list.some(b => b.here && b.kind === 'points' && b.done); // schon von Hand abgehakt
      if (!auto && !known) c.quest = (c.quest || 0) + ev.n; core.syncBonus(c); toast(`+${ev.n} Passivpunkte aus einer Quest`); }
    else if (ev.type === 'death' && c && ev.name === c.name) c.deaths = (c.deaths || 0) + 1;
    changedSoon();
  });
  await watcher.start(1500);
}

// ------------------------------------------------------------------ Befehle der Oberflaeche
const synced = () => core.synced.has(core.char()?.name); // Punkte kommen aus dem Spiel, dann nicht von Hand aendern
// Oeffnet eine Seite im Browser des Spielers. Im Test wird nie etwas geoeffnet.
let openUrl = TEST ? () => {} : url => shell.openExternal(url), openInGame = TEST ? () => {} : url => openTrade(url);
const API = {
  boot: () => ({ ...core.boot(), planner: fs.existsSync(PLANNER()), native: native.available, version: app.getVersion() }),
  view: () => ({ ...core.view(), keysFailed, pics: PICS }),
  overlay: () => overlayData(),
  tree: () => core.data.tree,
  build: id => { const b = core.builds.get(id); return b ? core.buildInfo(b, true) : null; },
  node: (id, buildId) => core.node(id, core.builds.get(buildId), core.builds.get(buildId)?.cls || core.char()?.cls || 'Shadow'),
  setBuild: id => { if (!core.char()) { const b = core.builds.get(id); core.ensureChar('Mein Charakter', { cls: b.cls }); core.state.active = 'Mein Charakter'; } core.setBuild(id); changed(); },
  setFree: () => { if (!core.char()) { core.ensureChar('Mein Charakter'); core.state.active = 'Mein Charakter'; } core.setFree(); changed(); },
  preview: o => core.buildInfo(core.preview(o), true),
  advise: o => core.advisor.advise(o || {}),
  recommend: o => core.advisor.recommend(o || {}),
  skillFit: cls => core.advisor.skillFit(cls),
  ideas: o => core.advisor.ideas(o || {}),
  finder: o => core.advisor.finder(o || {}),
  generate: o => { const b = core.addCustom(o); save(); push(); return core.buildInfo(b, true); },
  removeBuild: id => { core.removeCustom(id); changed(); },
  setTaken: ids => { if (!synced()) core.setTaken(ids); changed(); },
  takeNext: () => { if (!synced()) core.takeNext(); changed(); },
  undoTake: () => { if (!synced()) core.undoTake(); changed(); },
  respec: () => core.respec(),
  respecDone: () => { if (!synced()) core.setTaken(core.respec().keep); changed(); },
  char: (name, patch) => {
    if (name && !core.state.chars[name]) core.ensureChar(name);
    if (name) core.state.active = name;
    const c = core.char();
    if (c && patch) for (const k of ['level', 'quest', 'cls']) if (patch[k] !== undefined) c[k] = k === 'cls' ? patch[k] : Math.max(k === 'level' ? 1 : 0, Math.min(k === 'level' ? 100 : 40, Math.round(+patch[k] || 0)));
    changed();
  },
  bonus: (id, on) => { core.setBonus(id, on); changed(); },
  check: (text, opts) => look(text, opts),
  tune: (text, t) => tune(text, t),
  paste: async () => look(await readClip()),
  equip: (text, slot) => { const s = core.equip(text, slot); changed(); return s; },
  unequip: slot => { const n = core.unequip(slot); changed(); return n; },
  undoEquip: () => { const ok = core.undoEquip(); changed(); return ok; },
  settings: patch => {
    const s = core.state.settings, old = JSON.stringify(s.keys), log = s.logOk, auto = s.autoPts;
    for (const k of ['copy', 'onlyInGame', 'overlayOn', 'compact', 'opacity', 'scale', 'logOk', 'autoPts', 'welcomed', 'pos', 'prices', 'est']) if (k in patch) s[k] = patch[k];
    if ('league' in patch) s.league = leagueOf(patch.league);
    if ('cardTab' in patch) s.cardTab = patch.cardTab === 'compare' ? 'compare' : 'price';
    if ('cardTune' in patch) s.cardTune = !!patch.cardTune;
    if ('tradeIn' in patch) s.tradeIn = patch.tradeIn === 'browser' ? 'browser' : 'overlay';
    // Liegt die neue Taste schon auf etwas anderem, tauschen beide. Sonst waere eine von beiden tot.
    for (const [a, k] of Object.entries(patch.keys || {})) if (Object.hasOwn(s.keys, a)) { const b = Object.keys(s.keys).find(x => x !== a && s.keys[x] === k); if (b) s.keys[b] = s.keys[a]; s.keys[a] = k; }
    if (JSON.stringify(s.keys) !== old) bindKeys();
    if (over && isOn(over) && ('pos' in patch || 'scale' in patch)) place();
    if (s.logOk !== log) startLog().catch(oops('Logdatei', 'Logdatei'));
    if (s.autoPts !== auto) for (const c of Object.values(core.state.chars)) core.syncPoints(c);
    changed(); return { ...core.view(), keysFailed };
  },
  pickLog: async () => { const r = await dialog.showOpenDialog(main, { title: 'Client.txt auswählen', filters: [{ name: 'Client.txt', extensions: ['txt'] }], properties: ['openFile'] }); if (!r.canceled) { core.state.settings.logFile = r.filePaths[0]; core.state.settings.logOk = true; await startLog(); changed(); } },
  exportBuild: id => { const e = core.exportBuild(id); if (!e) return { ok: false }; try { return { ok: true, file: path.basename(writeBuild(PLANNER(), e.data, e.build)) }; } catch (x) { return { ok: false, why: x.message }; } },
  // Nur auf Klick oder Tastendruck: zeigt die offizielle Handelsseite mit fertiger Suche. Das Programm selbst fragt dort nichts ab.
  price: text => showOffers(text),
  // Preise, die der Spieler in der App eingetippt oder eingefuegt hat
  sell: async (text, input, unit) => { const o = core.sell.offers(input); return sellPrice(o.length ? o : core.sell.typed(input, unit), core.sellCard(text).text); },
  copy: t => clipboard.writeText(String(t).slice(0, 300)),
  open: url => { if (/^https:\/\/(mobalytics\.gg|www\.pacestat\.com|outputlag\.com|poe\.ninja|poe2db\.tw|www\.pathofexile\.com|github\.com)\//.test(url)) shell.openExternal(url); },
  hideCard: () => hideCard(),
  stashClose: () => hideHoard(),
  stashReset: () => { if (!hoardNow) return; const all = sums.get(hoardNow.league), open = new Set(hoardNow.places.map(p => p.mem)); for (const [k, m] of all || []) if (!open.has(m)) all.delete(k); drawHoard(); },
  // Nur auf Knopfdruck: das letzte Bild aufheben, um einen Erkennungsfehler zu finden. Es bleibt auf diesem PC.
  stashPicture: async () => { const r = reader && await askReader({ keep: true }); if (!r?.data) return null; const f = path.join(DATA, 'truhe-bild.png'); await fs.promises.writeFile(f, nativeImage.createFromBitmap(Buffer.from(r.data), { width: r.width, height: r.height }).toPNG()); return path.join(path.basename(DATA), path.basename(f)); },
  logReady: () => logJob.catch(() => {}),
  keysPause: on => { keysPaused = !!on; switchKeys(native.gameFront()); }, // waehrend du in den Einstellungen eine neue Taste drueckst
  errors: () => { if (!fs.existsSync(ERRORS)) return false; if (!TEST) shell.showItemInFolder(ERRORS); return true; },
  quit: () => { app.quitting = true; app.quit(); },
  showApp: tab => openMain(tab),
};
ipcMain.handle('call', async (e, name, ...args) => { if (!Object.hasOwn(API, name)) throw new Error('Unbekannter Befehl'); try { return await API[name](...args); } catch (x) { errors.note('Befehl ' + name, x); throw x; } });
ipcMain.on('drag', (e, phase) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w !== over) return;
  if (phase !== 'start') { dropOver(); return; }
  clearInterval(dragT);
  const c = cursor(), s = spots.get(over); if (!s) return; dragFrom = { dx: c.x - s.x, dy: c.y - s.y };
  dragT = setInterval(() => {
    const p = cursor(), at = spots.get(over); if (!dragFrom || !at) return;
    if (native.available && !native.mouseDown()) { dropOver(); return; } // losgelassen, ohne dass es im Fenster ankam: sonst klebt das Overlay an der Maus
    at.x = p.x - dragFrom.dx; at.y = p.y - dragFrom.dy; over.setPosition(at.x + SHIFT, at.y);
  }, 16);
});
function dropOver() {
  clearInterval(dragT); const s = dragFrom && spots.get(over); dragFrom = null; if (!s) return;
  core.state.settings.pos = { x: s.x, y: s.y }; place(); save(); push();
}
const high = new Map(); // wie hoch der Inhalt gerade ist
ipcMain.on('size', (e, h, z, nr) => {
  const w = BrowserWindow.fromWebContents(e.sender); if (w === hoard && w) { if (nr === hoardNr && h > 20) revealHoard(Array.isArray(z) ? z : []); return; }
  if ((w !== over && w !== card) || !(h > 20) || w === card && nr !== cardNr) return;
  high.set(w, Math.ceil(h)); zones.set(w, Array.isArray(z) ? z : []);
  if (w === card && cardAt) revealCard(high.get(w));
  else if (w === card && isOn(card)) { // Inhalt geaendert, z.B. anderes Waffenset: Karte bleibt ganz im Bild
    const s = spots.get(card), b = screen.getDisplayNearestPoint(s).bounds, y = Math.max(b.y + 8, Math.min(s.y, b.y + b.height - high.get(w) - 8));
    if (y !== s.y) { s.y = Math.round(y); card.setPosition(s.x + SHIFT, s.y); }
  }
});

function createTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'ui', 'icon.png')).resize({ width: 16, height: 16 }));
  tray.setToolTip('PoE2 Begleiter');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Öffnen', click: () => openMain() }, { label: 'Overlay ein/aus', click: ACTIONS.overlay },
    { type: 'separator' }, { label: 'Beenden', click: () => { app.quitting = true; app.quit(); } }]));
  tray.on('click', () => openMain());
  return tray;
}

app.on('second-instance', () => { if (main) openMain(); });
app.on('will-quit', () => { globalShortcut.unregisterAll(); reader?.terminate(); watcher?.stop(); clearInterval(timer); if (saveT || saving || soonT) try { writeState(); } catch (e) { errors.note('Speichern', e); } });
app.on('window-all-closed', () => app.quit());
app.whenReady().then(async () => {
  core = new Core(TEST ? null : readState());
  feed = new PriceFeed({ dir: path.join(DATA, 'preise'), load: TEST ? async () => { throw new Error('Im Test wird nichts geladen'); } : loader(net, app.getVersion()) }); core.money = rates; // Kurse von heute fuer die Schaetzung
  createMain(); createOverlay(); goFirst(); for (const ms of [1500, 5000]) setTimeout(TEST ? goFirst : warmUp, ms);
  if (TEST) { require('../test/selftest').run({ app, core, main, over, card, API, push, part: PART, dir: DATA, errors: ERRORS, ACTIONS, createTray, bindKeys, keysFailed: () => keysFailed, startLog, checkItem, liveItem, switchKeys, native, setClip: f => { readClip = f; }, setOpen: f => { openUrl = f; }, setInGame: f => { openInGame = f; }, setCursor: f => { cursor = f; }, feed, openTrade, closeTrade, setShot: f => { shot = f; }, setOther: f => { other = f; }, other, setLeave: f => { leave = f; }, hoard: () => hoard, hoardOn: () => isOn(hoard), hoardNow: () => hoardNow, sums, loot, pics: () => PICS, setPics: (x, d = path.join(__dirname, 'data')) => { PICS = x; coinDir = d; }, tradeOn: () => tradeOn, sendCard, warmUp, showCard, showSell, hideCard, checkKey, isOn, spots, settle, refresh: refreshVisibility, PARK, SHIFT, high: w => high.get(w), maxH: () => overlayData().maxH }); return; }
  createTray(); bindKeys();
  timer = setInterval(refreshVisibility, 100); // nur: ist das Spiel im Vordergrund?
  let sT = null; const again = () => { clearTimeout(sT); sT = setTimeout(() => { settle(); push(); }, 400); };
  for (const e of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(e, again); for (const e of ['resume', 'unlock-screen']) powerMonitor.on(e, again); // auch nach dem Energiesparen
  if (core.state.settings.tradeIn !== 'browser') setTimeout(() => { if (!trade) makeTrade(); }, 4000); // Fenster fuer Live-Preise schon bereitlegen, ohne etwas zu laden
  setTimeout(() => (loot.files() || !core.state.settings.prices ? warmHoard() : getLoot()), 3000);
  startLog().catch(oops('Logdatei', 'Logdatei'));
});
