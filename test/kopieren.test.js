'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { grab, cardSpot, oncePerPress } = require('../app/copy');
const native = require('../app/native');
const { Core } = require('../app/core');
const S = require('./samples');
/** Attrappe: Zeitplan aus [ms nach Strg+C, neuer Inhalt oder null = nur geleert]; busy = so oft ist die Ablage gesperrt */
function fake(plan, busy = 0) {
  const s = { n: 10, text: 'alter Text', sent: 0, reads: 0 };
  return { s, native: { clipCount: () => s.n, clipReady: () => (busy > 0 ? (busy--, false) : s.text !== ''), sendCopy: () => { s.sent++; for (const [t, x] of plan) setTimeout(() => { s.n++; s.text = x ?? ''; }, t); return true; } }, read: async () => { s.reads++; return s.text; }, auto: true };
}
test('Spiel leert zuerst und fuellt dann: der Fehler vom 24.12.', async () => {
  for (const d of [1, 8, 20, 40, 90, 200]) { const f = fake([[30, null], [30 + d, S.realDagger]]), g = await grab(f); assert.equal(g.text, S.realDagger, `Luecke ${d} ms`); assert.equal(f.s.sent, 1); assert.equal(f.s.reads, 1); }
});
test('Drei Schritte, langsames Spiel und gesperrte Ablage', async () => {
  assert.equal((await grab(fake([[20, null], [25, S.boots], [35, S.boots]]))).tries, 1);
  assert.equal((await grab(fake([[650, null], [660, S.boots]]))).state, 'ok');
  const f = fake([[20, S.boots]], 4), g = await grab(f); assert.equal(g.state, 'ok'); assert.equal(f.s.reads, 1);
});
test('Kein Item: alter Inhalt wird nie bewertet, klares Ende', async () => {
  const f = fake([]), g = await grab(f); assert.equal(g.state, 'keinekopie'); assert.equal(f.s.reads, 0);
  const leer = fake([[20, null]]); assert.equal((await grab(leer)).state, 'leer'); assert.equal(leer.s.reads, 0);
  const text = fake([[20, 'Hallo']]); assert.equal((await grab(text)).state, 'keinitem'); assert.equal(text.s.reads, 1);
});
test('Regel von GGG: nie mehr als einmal lesen, auch wenn das Lesen misslingt', async () => {
  const f = fake([[20, S.boots]]); f.read = async () => { f.s.reads++; return ''; }; const g = await grab(f); assert.equal(g.state, 'leer'); assert.equal(f.s.reads, 1);
  const zu = fake([[20, S.boots]], 1e9); assert.equal((await grab(zu)).state, 'leer'); assert.equal(zu.s.reads, 0);
});
test('Taste gehalten zaehlt als ein Druck, nach dem Loslassen geht es wieder', async () => {
  let down = true, n = 0; const wait = ms => new Promise(r => setTimeout(r, ms)), press = oncePerPress(() => { n++; }, () => down, 10);
  for (let i = 0; i < 20; i++) { press(); await wait(8); } assert.equal(n, 1);
  down = false; await wait(40); down = true; press(); press(); assert.equal(n, 2); down = false; await wait(40);
});
test('Jede Taste, die man einstellen kann, ist bekannt', () => {
  const keys = [...Array(24)].map((_, i) => 'F' + (i + 1)).concat([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'], [...Array(10)].map((_, i) => 'num' + i), ['Insert', 'Home', 'End', 'PageUp', 'PageDown']), codes = keys.map(k => native.keyCode('Control+' + k));
  assert.ok(codes.every(c => c > 0)); assert.equal(new Set(codes).size, keys.length); assert.equal(native.keyCode('F6'), 0x75); assert.equal(native.keyCode('Alt+num5'), 0x65); assert.equal(native.keyCode(''), 0);
});
test('Neuer Druck uebernimmt: der alte liest nichts mehr', async () => {
  let stop = false; const f = fake([]); f.stop = () => stop; setTimeout(() => { stop = true; }, 60); const g = await grab(f); assert.equal(g.state, 'abgebrochen'); assert.ok(g.ms < 300); assert.equal(f.s.reads, 0);
});
test('Nur das Spiel ist das Spiel, kein Wiki und kein Ordner gleichen Namens', () => {
  for (const [t, c] of [['Path of Exile 2', 'POEWindowClass'], ['Path of Exile 2', ''], ['Path of Exile 2 on GeForce NOW', 'CEFCLIENT']]) assert.ok(native.isGame(t, c), t);
  for (const [t, c] of [['Path of Exile 2 Wiki - Google Chrome', 'Chrome_WidgetWin_1'], ['Path of Exile 2', 'CabinetWClass'], ['Path of Exile 2 – Mozilla Firefox', 'MozillaWindowClass'], ['Path of Exile 2.txt – Editor', 'Notepad'], ['Path of Exile', 'POEWindowClass'], ['', '']]) assert.ok(!native.isGame(t, c), t + ' ' + c);
});
test('Von Hand: liest einmal und sendet nichts', async () => { const f = fake([]); f.auto = false; f.s.text = S.boots; const g = await grab(f); assert.equal(g.text, S.boots); assert.equal(f.s.sent, 0); assert.equal(f.s.reads, 1); });
test('Karte liegt nie auf dem Item-Text', () => {
  const b = { x: 0, y: 0, width: 2048, height: 1152 }, w = 373; // 2560x1440 bei 125 %
  for (const h of [190, 560]) for (let x = 0; x <= 2048; x += 16) for (const y of [0, 300, 700, 1151]) {
    const p = cardSpot({ x, y }, b, w, h); assert.ok(p.x >= 8 && p.x + w <= 2040 && p.y >= 8 && p.y + h <= 1144, JSON.stringify([x, y, p]));
    const tip = x >= 1024 ? [x - 710, x] : [x, x + 710]; // im Screenshot: 648 breit, bis 60 neben der Maus
    assert.ok(p.x + w <= tip[0] || p.x >= tip[1], `Maus ${x}: Karte ${p.x}`);
  }
  const s = cardSpot({ x: 2500, y: 100 }, { x: 2048, y: 0, width: 1920, height: 1080 }, w, 400); assert.ok(s.x >= 2056);
});
test('Echter Dolch: erkannt, benotet und alle Werte verstanden', () => {
  const c = new Core(null); c.ensureChar('A', { cls: 'Shadow', level: 20, quest: 4 }); c.state.active = 'A'; c.setBuild('shadow-dagger'); const r = c.checkItem(S.realDagger);
  assert.equal(r.ok, true); assert.equal(r.base, 'Einfacher Dolch'); assert.ok('SA'.includes(r.grade)); assert.equal(r.slotKey, 'weapon'); assert.deepEqual([r.affix.prefix, r.affix.suffix], [3, 3]);
  assert.ok(Math.abs(r.dps.total - 95) < 0.6); assert.ok(r.rows.every(x => x.label), JSON.stringify(r.rows.filter(x => !x.label)));
});
