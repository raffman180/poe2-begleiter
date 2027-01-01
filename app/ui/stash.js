'use strict';
/* Zeichnet die Preise auf die Plaetze und daneben die Summe. Gerechnet wird in main.js und engine/prices.js. */
const P = document.getElementById('p'), T = document.getElementById('tags'); let D = null;
/** Ein Preis in Chaossphaeren. Was weniger als eine wert ist, steht in Erhabenen, wie auf der Item-Karte: "<0,1" wuerde niemandem helfen. [Zahl, Waehrung] */
const price = v => (v >= 0.95 || !(D.rate > 0) ? [short(v), 'chaos'] : [short(v * D.rate), 'ex']);
const coin = (v, est) => { const [n, k] = price(v); return `${est ? '~' : ''}${n}<span class="u">${pic(k) || (k === 'ex' ? ' Erh.' : '')}</span>`; };
const words = v => { const k = price(v)[1]; return coins(k === 'ex' ? v * D.rate : v, k, true); };
/** Kurze Zahl fuer einen Platz: "<0,1", "3,4", "1.250". */
const short = v => (v < 0.1 ? '<0,1' : v < 9.95 ? deNum(Math.round(v * 10) / 10, 1) : deNum(Math.round(v), 0));
const WHY = { load: ['…', 'Preis wird geladen'], none: ['–', 'kein Preis bekannt'], gear: ['', 'noch nicht geprüft'], count: ['?', 'Anzahl nicht lesbar'], name: ['?', 'nicht erkannt'] };
const row = (n, v, c = '') => `<dt class="${c}">${n}</dt><dd class="${c}">${v}</dd>`;
function tags() {
  if (!D.tags) { T.innerHTML = ''; return; }
  T.innerHTML = D.places.flatMap(p => p.items.map(i => {
    const [x, y, W, h] = i.box.map(v => v * D.H), w = Math.min(W, p.area[2] * D.H / 12 || W, 90), at = `left:${(x + W - w + 2).toFixed(1)}px;top:${(y + h - 19).toFixed(1)}px;width:${(w - 4).toFixed(1)}px`; // bei grossen Items unten rechts in der Ecke
    if (i.state !== 'ok') return `<div class="tag no" style="${at}">${i.state === 'gear' ? esc(D.check || '–') : WHY[i.state][0]}</div>`;
    const [t] = price(i.chaos); return `<div class="tag${i.top ? ' top' : i.chaos < 0.95 ? ' low' : ''}${t.length + !!i.est > 5 ? ' long' : ''}" style="${at}">${coin(i.chaos, i.est)}</div>`;
  })).join('');
}
function panel() {
  const key = D.key ? `<kbd>${esc(D.key)}</kbd>` : '', head = `<div class="head"><b>${esc(D.title)}</b>${key}<button class="ib" data-a="close" aria-label="Schließen"><svg viewBox="0 0 16 16"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg></button></div>`;
  if (D.msg) { P.innerHTML = `${head}<section><p>${esc(D.msg)}</p>${D.keep ? '<p class="row"><button class="btn q" data-a="keep">Bild speichern</button></p><p class="why">Damit lässt sich nachsehen, warum es nicht klappt. Das Bild bleibt auf deinem PC.</p>' : ''}</section>`; return; }
  const sum = D.sum, all = k => D.places.reduce((a, p) => a + p[k], 0), load = all('load'), none = all('none'), unread = all('unread'), gear = all('gear'), n = (x, one, many) => (x === 1 ? `1 ${one}` : `${x} ${many}`), notes = [], low = v => v * (D.rate || 1) < 0.95;
  const big = sum.chaos > 0 && !low(sum.chaos) ? (([a, ...b]) => `${esc(a)}<small>${pic(price(sum.chaos)[1])}${esc(b.join(' '))}</small>`)(words(sum.chaos).split(' ')) : `<small class="lone">${sum.chaos > 0 ? 'unter 1 Erhabene Sphäre' : load ? 'Preise laden …' : gear ? 'Noch kein Preis' : 'Nichts mit Preis'}</small>`;
  if (gear) notes.push(`<p>Bei ${gear === 1 ? 'einer Sache' : `${gear} Sachen`} steht <kbd>${esc(D.check)}</kbd>: Der Preis fehlt noch. Halte die Maus darauf und drücke ${esc(D.check)}, dann zählt er hier mit.</p>`);
  if (D.places.some(p => p.hidden)) notes.push(`<p class="warn">Ein Teil ist verdeckt. Nimm die Maus von den Sachen weg und drücke ${esc(D.key)} noch einmal.</p>`);
  if (D.places.some(p => p.kind === 'quad')) notes.push('<p class="warn">Das große Fach mit 24 mal 24 Feldern kann ich nicht lesen. Die Zahlen darin sind zu klein.</p>');
  if (D.places.some(p => p.est)) notes.push('<p class="why">„~“ heißt: geschätzt oder wenig gehandelt.</p>');
  if (pic('ex') && [...D.places.flatMap(p => p.items), ...D.all].some(i => i.chaos > 0 && i.chaos < 0.95)) notes.push(`<p class="why">${pic('ex')}Erhabene Sphäre, für alles unter 1 Chaossphäre.</p>`);
  if (unread) notes.push(`<p class="why">${n(unread, 'Sache', 'Sachen')} mit „?“ konnte ich nicht sicher lesen. ${unread === 1 ? 'Sie fehlt' : 'Sie fehlen'} in der Summe.</p>`);
  if (none) notes.push(`<p class="why">Für ${n(none, 'Sache', 'Sachen')} mit „–“ ist kein Preis bekannt.</p>`);
  const many = D.all.length > 1, cut = D.all.filter(a => a.chaos < 0.95).length > 2, good = D.all.filter(a => !cut || a.chaos >= 0.95), rest = D.all.length - good.length, best = D.best;
  P.innerHTML = `${head}<section><h2>${esc(D.places.filter(p => p.kind !== 'quad').map(p => p.title).join(' und ') || 'Truhe')}${load && sum.chaos ? '<em>Preise laden …</em>' : ''}</h2><div class="big">${big}</div>${sum.div >= 0.95 ? `<div class="alt">${pics(` ${coins(sum.div, 'div', true)}`)}</div>` : ''}</section>
    ${notes.length && gear ? `<section>${notes.shift()}</section>` : ''}
    ${best.length ? `<section><h2>Am meisten wert</h2><dl>${best.map((b, i) => row(`${b.count > 1 ? `<i>${deNum(b.count, 0)}×</i> ` : ''}${esc(b.name)}`, coin(b.chaos, b.est), i < 3 && b.chaos >= 1 ? 'gold' : '')).join('')}</dl></section>` : ''}
    ${many ? `<section><h2>Alle gelesenen Fächer<button class="lk" data-a="reset">Von vorn zählen</button></h2><dl>${good.map(a => row(esc(a.title), a.chaos > 0 ? coin(a.chaos) : '0')).join('')}${rest ? row(good.length ? n(rest, 'weiteres', 'weitere') : n(rest, 'Fach', 'Fächer'), `je unter 1<span class="u">${pic('chaos')}</span>`) : ''}${row('Zusammen', esc(words(D.total.chaos)), 'sum')}</dl>${D.total.div >= 0.95 ? `<div class="alt" style="text-align:right">${esc(coins(D.total.div, 'div', true))}</div>` : ''}</section>` : ''}
    ${notes.length ? `<section>${notes.join('')}</section>` : ''}
    <div class="foot"><span>${D.age === null ? 'Preise: poe.ninja' : `poe.ninja, ${D.age < 2 ? 'gerade eben' : D.age < 90 ? `vor ${D.age} Min.` : `vor ${Math.round(D.age / 60)} Std.`}`}</span><button class="lk" data-a="keep">Falsch erkannt?</button></div>`;
}
function place() { // die Tafel steht neben der Truhe, oder links vom Inventar
  const left = D.places.find(p => p.kind !== 'bag'), bag = D.places.find(p => p.kind === 'bag'), w = 300 * D.scale, gap = 26 * D.H / 1440 + 14;
  let x = left ? (left.area[0] + left.area[2]) * D.H + gap : bag ? bag.area[0] * D.H - w - gap : D.W * 0.5 - w / 2; if (bag) x = Math.min(x, bag.area[0] * D.H - w - 12);
  P.style.zoom = D.scale; P.style.left = `${Math.max(8, x) / D.scale}px`; P.style.top = `${D.H * 0.1 / D.scale}px`; P.style.maxHeight = `${D.H * 0.86 / D.scale}px`;
}
function tell() { const r = P.getBoundingClientRect(); window.app.size(r.height, [[r.left, r.top, r.width, r.height]], D.nr); }
window.app.on('stash', d => {
  if (!d) { D = null; T.innerHTML = P.innerHTML = ''; return; }
  D = d; PICS = D.pics !== false; document.documentElement.dataset.theme = D.theme; tags(); panel(); place();
  requestAnimationFrame(() => { if (D === d) tell(); });
});
addEventListener('click', e => {
  const b = e.target.closest('[data-a]'), a = b?.dataset.a; if (!a || !D) return;
  if (a === 'close') window.app.call('stashClose'); else if (a === 'reset') window.app.call('stashReset');
  else if (a === 'keep') window.app.call('stashPicture').then(f => {
    if (!D) return; const s = document.createElement('section'), t = document.createElement('p'); t.className = 'why';
    t.textContent = f ? `Gespeichert: ${f}. Das Bild zeigt dein ganzes Spielfenster. Gib es nur weiter, wenn du das willst.` : 'Das Bild ist nicht mehr da. Drücke die Taste noch einmal.';
    s.append(t); b.closest('section, .foot').after(s); b.remove(); tell();
  });
});
