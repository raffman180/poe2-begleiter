'use strict';
const P = document.getElementById('p'), T = document.getElementById('toast');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icon = d => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
let tT = null, moving = false, last = null, seen = '', held = 0, later = null;

/** Solange du auf einen Knopf drueckst, wird nicht neu gezeichnet. Sonst waere der Knopf beim Loslassen weg und der Klick verloren. */
function show(o) {
  if (held && Date.now() - held < 1500) { if (!later) setTimeout(() => { if (later) { held = 0; show(later); } }, 1600); later = o; return; }
  const now = JSON.stringify(o); held = 0; later = null; if (now === seen) return done(); // nichts Neues: alles bleibt stehen
  seen = now; last = o; draw(o);
}
const release = () => { if (!held) return; setTimeout(() => { held = 0; if (later) show(later); }); };

function draw(o) {
  document.documentElement.dataset.theme = o.theme || 'cold';
  document.documentElement.style.setProperty('--alpha', o.opacity ?? 0.94);
  P.style.zoom = o.scale || 1;
  const k = o.keys || {};
  const head = `<header class="head" data-drag><b>${esc(o.build || 'PoE2 Begleiter')}</b><span class="num">${o.char ? `Stufe ${o.char.level}` : ''}</span>
    <button class="ib" data-a="compact" title="${o.compact ? 'Mehr zeigen' : 'Klein machen'}" aria-label="${o.compact ? 'Mehr zeigen' : 'Klein machen'}">${icon(o.compact ? 'M4 6.5l4 4 4-4' : 'M4 10l4-4 4 4')}</button><button class="ib" data-a="app" title="App öffnen" aria-label="App öffnen">${icon('M9 3h4v4M13 3L7.5 8.5M11.5 9.5v3a.8.8 0 0 1-.8.8H3.8a.8.8 0 0 1-.8-.8V5.3a.8.8 0 0 1 .8-.8h3')}</button></header>`;
  if (!o.ready) { P.innerHTML = head + `<section>Öffne die App mit <kbd>${esc(k.app)}</kbd> und wähle einen Build.</section>`; return done(); }
  const n = o.next[0], p = o.points;
  let h = head + (o.free ? '' : '<section>');
  if (o.free) { // ohne Build: keine Route, nur freie Punkte und Belohnungen
    if (o.sync && p.open) h += `<section><h2><span>${p.open === 1 ? 'Ein Punkt frei' : `${p.open} Punkte frei`}</span></h2><div class="why">Setz sie, wie du magst.</div></section>`;
    else if (!o.compact && !o.here.length && !o.missed.length) h += `<section class="why">Maus auf ein Item, dann <kbd>${esc(k.check)}</kbd>: So siehst du, wie gut es ist.</section>`;
  } else if (n) {
    h += `<h2><span>${p.open ? 'Jetzt setzen' : 'Als Nächstes'}</span><em class="num">${p.open ? `${p.open} ${p.open === 1 ? 'Punkt' : 'Punkte'} frei` : `Punkt ${n.nr}`}</em></h2>`;
    if (!o.compact) h += '<canvas id="m"></canvas>';
    h += `<div class="now">${esc(n.d)}</div><div class="stat">${n.g.slice(0, 3).map(esc).join('<br>')}</div>${n.why && !o.compact ? `<div class="why" data-o="3">${esc(n.why)}</div>` : ''}`;
    if (o.goal && o.goal.id !== n.id) h += `<div class="goal">Ziel in ${o.goal.in} Punkten: <b>${esc(o.goal.d)}</b></div>`;
    h += o.sync ? '<div class="why">Gesetzte Punkte erkennt das Overlay von allein.</div>' : `<div class="row"><button class="btn" data-a="take">Gesetzt <kbd>${esc(k.done)}</kbd></button>${p.spent ? '<button class="btn q" data-a="undo">Zurück</button>' : ''}</div>`;
  } else h += '<h2>Alle Punkte verteilt</h2>';
  if (!o.free) h += '</section>';
  if (o.here.length) h += `<section class="bon"><h2>Hier holen</h2><ul>${o.here.map(b => `<li><button data-a="bonus" data-id="${b.id}" title="Erledigt" aria-label="Erledigt: ${esc(b.t)}"></button><div><b>${esc(b.t)}</b><br><span>${esc(b.how)}</span></div></li>`).join('')}</ul></section>`;
  if (!o.compact && !o.free) {
    const s = o.skills, act = s.now.filter(x => !x.locked), lock = s.now.filter(x => x.locked).slice(0, 3), top = act.slice(0, 3), rest = act.slice(3);
    h += `<section class="sk" data-o="4"><h2>Deine Skills<em class="num">Stufe ${s.from} bis ${s.to}</em></h2><ul>${top.map(x => `<li><b>${esc(x.d)}</b><span class="sup" data-o="3">${x.sup.filter(y => !y.locked).map(y => esc(y.d)).join(', ')}</span></li>`).join('')}</ul>
      ${rest.length ? `<div class="more"><span>Dazu</span> ${rest.map(x => esc(x.d)).join(', ')}</div>` : ''}${lock.length ? `<div class="more" data-o="2"><span>Bald</span> ${lock.map(x => `${esc(x.d)} (ab ${x.at})`).join(', ')}</div>` : ''}</section>`;
    const w = o.weapon;
    if (o.tip || w?.next) h += `<section class="why" data-o="2">${esc(o.tip || '')}${w?.next ? `<div data-o="1">Nächste Waffen-Basis: <span class="stat">${esc(w.next)}</span> ab Stufe ${w.nextAt}.</div>` : ''}</section>`;
  }
  if (!o.compact) {
    if (o.missed.length && !o.here.length) h += `<section class="bon" data-o="1"><h2>Noch offene Belohnungen</h2><ul>${o.missed.slice(0, 2).map(b => `<li><button data-a="bonus" data-id="${b.id}" title="Erledigt" aria-label="Erledigt: ${esc(b.t)}"></button><div><b>${esc(b.t)}</b> <span>${esc(b.zone)}</span></div></li>`).join('')}</ul></section>`;
  }
  h += `<div class="foot"><span><kbd>${esc(k.check)}</kbd> Item</span><span><kbd>${esc(k.live)}</kbd> Live-Preise</span><span><kbd>${esc(k.overlay)}</kbd> aus</span><span><kbd>${esc(k.app)}</kbd> App</span></div>`;
  P.innerHTML = h;
  // Passt das Overlay nicht auf den Bildschirm, faellt zuerst das Unwichtigste weg
  for (let lvl = 0; lvl <= 4; lvl++) {
    for (const e of P.querySelectorAll('[data-o]')) e.hidden = +e.dataset.o <= lvl;
    P.classList.toggle('small', lvl >= 2);
    if (!o.maxH || P.getBoundingClientRect().height + 8 <= o.maxH) break;
  }
  const m = document.getElementById('m');
  if (m) TreeDraw.mini(m, o.mini, window.ICONS);
  done();
}
// Klicks gehen ins Spiel durch, ausser auf diesen Flaechen: Knoepfe und Kopfzeile
const done = () => window.app.size(P.getBoundingClientRect().height + 8, [...P.querySelectorAll('button, [data-drag]')].map(e => e.getBoundingClientRect()).filter(b => b.width).map(b => [b.left, b.top, b.width, b.height]));

window.app.on('overlay', show);
window.app.on('toast', t => { T.textContent = t; T.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => T.classList.remove('on'), 2600); });
document.addEventListener('mousemove', e => { if (!e.buttons) release(); if (moving && !e.buttons) { moving = false; window.app.drag('end'); } });
document.addEventListener('mousedown', e => { if (e.target.closest('button')) held = Date.now(); if (e.target.closest('[data-drag]') && !e.target.closest('button')) { moving = true; window.app.drag('start'); } });
document.addEventListener('mouseup', () => { release(); if (moving) { moving = false; window.app.drag('end'); } });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'take') window.app.call('takeNext'); else if (a === 'undo') window.app.call('undoTake'); else if (a === 'app') window.app.call('showApp');
  else if (a === 'bonus') window.app.call('bonus', b.dataset.id, true); else if (a === 'compact') window.app.call('settings', { compact: !last.compact });
});
window.app.call('overlay').then(show);
