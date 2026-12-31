'use strict';
const P = document.getElementById('p');
let cur = null, bye = null;
/** Die Bilder der Waehrungen gleich laden, damit sie mit der Karte da sind und nicht erst danach erscheinen. */
let ready = null; const preload = () => { ready ??= ['chaos', 'ex', 'div'].map(k => { const i = new Image(); i.src = `../data/${k}.webp`; i.decode().catch(() => {}); return i; }); };
/** Hoehe und die Flaeche, die Klicks annimmt. Die Karte wird gezeigt, sobald das hier ankommt. */
const tell = () => { const b = P.getBoundingClientRect(); window.app.size(b.height + 8, [[b.left, b.top, b.width, b.height]], cur?.look.nr); };
/** Erst zeichnen, dann melden. Zeichnet Windows gerade nicht, kommt die Meldung trotzdem. Was eine neuere Karte ueberholt hat, meldet sich nicht mehr. */
let turn = 0;
const soon = () => { const n = ++turn, go = () => { if (n === turn) { turn++; tell(); } }; requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 250); };
function draw(r) {
  clearTimeout(bye); // sonst schliesst eine alte Meldung die neue Karte
  cur = r; turn++;
  if (!r) { P.innerHTML = ''; return; } // zu: leer warten, damit beim naechsten Mal nie kurz das alte Item erscheint
  const v = r.look, room = v.maxH; PICS = v.pics !== false; if (PICS) preload();
  document.documentElement.dataset.theme = v.theme || 'cold';
  P.style.zoom = v.scale || 1;
  const acts = r.kind === 'gear' && !r.unid && v.tab !== 'compare' ? '' : wearButtons(r);
  P.innerHTML = itemCard(r, { tab: v.tab, tune: v.tune, close: true }) + `<div class="ic">${r.nolive ? '<div class="sec q1">Dafür gibt es keine Live-Suche.</div>' : ''}<div class="acts" ${acts ? '' : 'hidden'}>${acts}</div></div>`;
  // Zu hoch fuer den Bildschirm? Dann faellt zuerst das Unwichtigste weg, nie die Werte des Items
  for (let l = 1; l <= 3 && P.getBoundingClientRect().height + 24 > room; l++) for (const e of P.querySelectorAll(`[data-o="${l}"]`)) e.hidden = true;
  const high = P.getBoundingClientRect().height + 24; if (high > room) P.style.zoom = (v.scale || 1) * Math.max(0.7, room / high); // reicht das nicht, wird die Karte etwas kleiner
  soon();
}
window.app.on('item', draw);
/** Der Preis kommt nach. Nur diese Zeile aendert sich, damit kein Knopf unter der Maus verrutscht, solange die Hoehe gleich bleibt. */
window.app.on('price', ({ nr, price }) => { const e = P.querySelector('[data-price]'); if (!cur || cur.nr !== nr || !e) return; cur.price = price; e.innerHTML = priceText(price); tell(); });
/** Auch die Schaetzung kommt nach. */
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a === 'close') window.app.call('hideCard');
  if (!cur) return;
  const d = e.target.closest('button')?.dataset || {};
  if (d.ct) { draw({ ...cur, look: { ...cur.look, tab: d.ct } }); window.app.call('settings', { cardTab: d.ct }); return; }
  if (a === 'tune') { const tune = !cur.look.tune; draw({ ...cur, look: { ...cur.look, tune } }); window.app.call('settings', { cardTune: tune }); return; }
  if (d.pick || d.mode) { const m = cur.market, r = await window.app.call('tune', cur.text, d.mode ? { mode: d.mode, flip: [] } : { mode: m.mode, pick: d.pick }); if (cur?.text === r.text) draw({ ...cur, market: r.market }); return; }
  const vs = e.target.closest('[data-vs]')?.dataset.vs;
  if (vs) return draw({ ...cur, versus: cur.sets[vs] });
  const wear = e.target.closest('[data-wear]')?.dataset.wear;
  const acts = P.querySelector('.acts'), say = (html, ms) => { if (!cur) return; acts.innerHTML = html; acts.hidden = false; tell(); clearTimeout(bye); bye = setTimeout(() => window.app.call('hideCard'), ms); };
  if (wear) {
    const s = await window.app.call('equip', cur.text, wear), l = cur?.slots.find(x => x.key === s)?.label;
    say(s ? `<span class="q3">Gespeichert${cur?.slots.length > 1 ? ` als ${esc(l)}` : ''}. Ab jetzt vergleiche ich damit.</span><button class="btn q" data-a="undo">Rückgängig</button>` : '<span class="q1">Das ließ sich nicht speichern.</span>', s ? 5000 : 1500);
  }
  if (a === 'price' && !await window.app.call('price', cur.text)) say('<span class="q1">Dafür gibt es keine Suche.</span>', 1800);
  if (a === 'undo') { await window.app.call('undoEquip'); say('<span class="q3">Zurückgenommen. Es ist wieder wie vorher.</span>', 1800); }
  if (a === 'unequip') { const n = await window.app.call('unequip', cur.slotKey); say(`<span class="q3">Entfernt.${n ? ` Gespeichert ist dort wieder: ${esc(n)}.` : ''}</span>`, 2500); }
});
