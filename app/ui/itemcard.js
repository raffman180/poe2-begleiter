'use strict';
/* Item-Ergebnis als HTML. Wird von der Karte im Spiel und von der App benutzt. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const deNum = (n, d = 0) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: d });
/** Zahlen im Satz hervorheben: Danach sucht das Auge zuerst. */
const nums = s => String(s ?? '').split(/([+−-]?\d[\d.,]*(?:\s?%)?)/).map((x, i) => (i % 2 ? `<b>${esc(x)}</b>` : esc(x))).join('');
const SVG = { close: '<path d="M4 4l8 8M12 4l-8 8"/>', tune: '<path d="M2 5h7M13 5h1M2 11h1M7 11h7"/><circle cx="11" cy="5" r="2"/><circle cx="5" cy="11" r="2"/>' };
const icon = k => `<svg viewBox="0 0 16 16" aria-hidden="true">${SVG[k]}</svg>`;
/** Kopf der Karte: Note oder Zeichen, Name, rechts oben das Kreuz. key: Taste, die auch schliesst. */
const head = (mark, body, o = {}) => `<div class="ic-top">${mark}<div>${body}</div>${o.close ? `<button class="ib x" data-a="close" aria-label="Schließen" title="Schließen">${o.key ? `<kbd>${esc(o.key)}</kbd>` : ''}${icon('close')}</button>` : ''}</div>`;
const mark = (g, sign, title) => `<span class="grade g-${g}"${title ? ` title="${title}"` : ''}>${sign}</span>`;

/** Knoepfe zum Speichern. Zwei moegliche Plaetze (Waffen, Ringe) bekommen je einen, Waffen dazu in beiden Waffensets. */
function wearButtons(r) {
  if (!r?.ok || r.kind !== 'gear' || r.unid || !r.slots?.length) return '';
  const cmp = r.compare || r.also, weak = 'DE'.includes(r.fits?.ok === false ? r.all?.grade : r.grade) || (cmp && cmp.delta <= 0) || r.req > r.level || /^Andere/.test(r.verdict || ''), hands = r.slots.some(s => s.set === 2);
  const btn = (s, text, q) => `<button class="btn ${q ? 'q' : ''}" data-wear="${s.key}">${esc(text)}</button>`;
  // Bei Waffen steht das Set immer mit auf dem Knopf. Hat ein Set nur einen Platz, reicht "Set 1".
  const name = s => (!hands ? s.label : r.slots.filter(x => x.set === s.set).length > 1 ? s.label : `Set ${s.set}`);
  const pick = (list, quiet) => list.map(s => btn(s, name(s), quiet || s.key !== r.slotKey)).join('');
  if (r.equippedNow) {
    const rest = r.slots.filter(s => s.key !== r.slotKey);
    return `<button class="btn q" data-a="unequip">Trage ich nicht</button>${rest.length ? `<span class="why line">Woanders angelegt? Verschieben nach:</span>${pick(rest, true)}` : ''}`;
  }
  return r.slots.length > 1 ? `<span class="why line">Hast du es angezogen? Dann merken als:</span>${pick(r.slots, weak)}` : btn(r.slots[0], 'Trage ich jetzt', weak);
}

const wants = m => esc([m.what, ...m.on].filter(Boolean).join(', ')).replace(/ %/g, '&nbsp;%'); // Zahl und Prozent bleiben in einer Zeile
const priceNote = m => `Gesucht wird in „${esc(m.league)}“ nach ${wants(m)}.`;

/** Gegenueberstellung mit dem getragenen Item. Gruen ist immer der bessere Wert. */
function versusHtml(v, sets) {
  if (!v?.rows.length) return '';
  const two = v.cols.length > 1, short = c => c.label, g = x => `<b class="g-${esc(x)}">${esc(x)}</b>`;
  const names = v.cols.map(c => `<div class="nm">${two ? `<span class="q1">${short(c)}:</span> ` : ''}<span class="r-${esc(c.rarity)}">${esc(c.name)}</span></div>`).join('');
  // Was gleich ist, steht in einer Zeile darunter. In der Tabelle bleibt, worauf es ankommt.
  const same = two ? [] : v.rows.filter(x => !x.d), rows = v.rows.filter(x => !same.includes(x)), grades = two || v.grade !== v.cols[0].grade;
  const lev = l => (l ? `<small${Math.max(...l) <= 2 ? ' class="hi"' : ''}>Level ${l.join(' + ')}</small>` : ''); // steckt ein Wert in zweien, stehen beide Level da
  const diff = x => (two ? '' : `<td class="num ${x.d > 0 ? 'up' : 'dn'}">${x.d > 0 ? '+' : '−'}${deNum(Math.abs(x.d), 2)}${x.u || ''}</td>`);
  return `<div class="sec vs"><div class="wl"><b>Vergleich mit ${v.self ? 'dem anderen' : 'dem'}, was du trägst</b>${!sets && v.set ? `<span class="q1">Waffenset ${v.set}</span>` : ''}</div>${sets ? `<div class="tabs">${sets.map((x, n) => `<button class="btn q ${x.set === v.set ? 'on' : ''}" data-vs="${n}">Waffenset ${x.set}</button>`).join('')}</div>` : ''}${names}${grades || rows.length ? `<table><tr><th></th><th>${v.self ? 'Dieses' : 'Neu'}</th>${v.cols.map(c => `<th>${two ? short(c) : v.self ? 'Anderes' : 'Deins'}</th>`).join('')}${two ? '' : '<th></th>'}</tr>
    ${grades ? `<tr><td>Note</td><td>${g(v.grade)}</td>${v.cols.map(c => `<td>${g(c.grade)}</td>`).join('')}${two ? '' : '<td></td>'}</tr>` : ''}
    ${[[null, ''], ['prefix', 'Präfix'], ['suffix', 'Suffix']].map(([side, name]) => { const list = rows.filter(x => (x.side || null) === side); return list.length ? `${name ? `<tr class="gh"><td colspan="${v.cols.length + (two ? 2 : 3)}">${name}</td></tr>` : ''}${list.map(x => `<tr><td>${esc(x.k)}</td>${x.s.map((y, n) => `<td class="num ${two && x.best[n] ? 'up' : y === '–' ? 'q1' : ''}">${esc(y)}${lev(x.lv?.[n])}</td>`).join('')}${diff(x)}</tr>`).join('')}` : ''; }).join('')}</table>` : ''}
    ${same.length ? `<div class="q1 lost">Gleich: ${[...(grades ? [] : ['Note']), ...same.map(x => x.k)].map(esc).join(', ')}.</div>` : ''}
    ${v.gain?.length ? `<div class="lost"><span class="up">Nur auf ${v.self ? 'diesem' : 'dem neuen'}:</span> ${v.gain.map(esc).join('. ')}</div>` : ''}${v.cols.map((c, n) => (v.lost[n].length ? `<div class="lost"><span class="dn">Nur auf ${two ? short(c) : 'deinem'}:</span> ${v.lost[n].map(esc).join('. ')}</div>` : '')).join('')}${v.goal ? `<div class="q1 lost">Gut für Stufe ${v.level} sind ${deNum(v.goal)} Schaden pro Sekunde.</div>` : ''}</div>`;
}

/** Was sich gegenueber dem getragenen Item aendert, in einer Zeile, dazu fehlende oder verlorene Widerstaende. */
const changeHtml = w => (w ? `${w.line ? `<div class="chg">${esc(w.line)}</div>` : ''}${w.notes.map(n => `<div class="chg q1">${esc(n)}</div>`).join('')}` : '');

/* Preise stehen immer in Chaossphaeren. Kleine Betraege stehen dazu in Erhabenen, grosse in Goettlichen Sphaeren.
   Gerechnet wird in Goettlichen Sphaeren (div). Kurse R: { ex, chaos } = so viele gibt es davon fuer eine Goettliche. */
const COIN = { chaos: ['Chaossphäre', 'Chaossphären'], ex: ['Erhabene Sphäre', 'Erhabene Sphären'], div: ['Göttliche Sphäre', 'Göttliche Sphären'] };
/** Bild der Waehrung (../data). Der Name steht immer daneben, deshalb kein Ersatztext. */
let PICS = true; // oder { chaos, ex, div } mit eigenen Bildern. false: Sie fehlen, dann bleiben die Namen allein stehen
const coinSrc = k => PICS[k] || `../data/${k}.webp`;
const pic = k => !PICS ? '' : `<img class="coin" src="${coinSrc(k)}" alt="" width="108" height="108" decoding="sync" draggable="false">`;
/** Setzt vor den Namen einer Waehrung ihr Bild. */
const pics = h => h.replace(/ (Chaos|Erhabene|Göttliche)/g, (x, n) => ` ${pic(n === 'Chaos' ? 'chaos' : n === 'Erhabene' ? 'ex' : 'div')}${n}`);
const SMOOTH = [1, 1.2, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10];
/** Marktpreise und echte Angebote (exact) mit einer Stelle mehr. Geschaetztes bekommt glatte Zahlen, wie Verkaeufer sie nehmen. */
function tidy(x, exact) {
  if (x < 10) return exact ? Math.round(x * 10) / 10 : Math.max(1, Math.round(x)); if (exact) return Math.round(x);
  const z = 10 ** Math.floor(Math.log10(x)); return Math.round(z * SMOOTH.reduce((a, b) => (Math.abs(b - x / z) < Math.abs(a - x / z) ? b : a)));
}
const coins = (x, unit, exact) => { const n = tidy(x, exact); return `${deNum(n, 1)} ${COIN[unit][n === 1 ? 0 : 1]}`; };
/** Weniger als eine Chaossphaere wert? */
const small = (div, R, exact) => div * R.chaos < (exact ? 0.95 : 0.75);
/** Ein Preis im Satz. */
const inWords = (div, R, exact) => (!small(div, R, exact) ? coins(div * R.chaos, 'chaos', exact) : div * R.ex >= 0.95 ? coins(div * R.ex, 'ex', exact) : 'weniger als 1 Erhabene Sphäre');
/** Kurz fuer die zweite Waehrung neben dem Preis: "8 Erhabene", "4,3 Göttliche". */
const brief = (x, unit, exact) => `${deNum(tidy(x, exact), 1)} ${unit === 'ex' ? 'Erhabene' : 'Göttliche'}`;
/** Der Preis noch einmal in der Waehrung, in der man ihn im Kopf hat: Kleines in Erhabenen, Grosses in Goettlichen. */
const second = (div, R, exact) => (small(div, R, exact) ? (div * R.ex >= 0.95 || !exact ? brief(Math.max(1, div * R.ex), 'ex', exact) : 'unter 1 Erhabene') : div >= 0.95 ? brief(div, 'div', exact || div < 10) : '');
/**
 * Der Preis-Baustein, ueberall gleich: links Name und grosse Zahl, rechts Sicherheit oder Verlauf und die zweite Waehrung,
 * darunter die Spanne. low und high in Goettlichen, der Punkt zeigt, wo der Preis dazwischen liegt. exact: echte Preise, sonst glatte Zahlen.
 */
function worthHtml({ name, div, R, exact, low, high, right = '', side, notes = [] }) {
  const tiny = small(div, R, exact), n = x => tidy(x * R.chaos, exact), main = tiny ? 'unter 1' : deNum(n(div), 1), one = tiny || n(div) === 1;
  const end = x => (!(x > 0) ? null : !small(x, R, exact) ? deNum(n(x), 1) + (tiny ? ` ${COIN.chaos[n(x) === 1 ? 0 : 1]}` : '') : exact && x * R.ex >= 0.95 ? brief(x * R.ex, 'ex', true) : 'unter 1');
  let a = end(low), b = end(high); if (a === main) a = null; if (b === main) b = null; if (tiny && !exact && a === 'unter 1') a = null;
  const at = a && b ? Math.min(0.92, Math.max(0.08, Math.log(div / low) / Math.log(high / low))) : a ? 1 : 0;
  return `<div class="wl"><span>${name}</span><span>${right}</span></div><div class="wn"><b>${esc(main)}</b><span>${pic('chaos')}${COIN.chaos[one ? 0 : 1]}</span><small>${pics(side ?? second(div, R, exact))}</small></div>
    ${a || b ? `<div class="wr"><i style="--at:${at.toFixed(2)}"></i>${a ? `<span>Schnell weg <b>${a}</b></span>` : '<span></span>'}${b ? `<span>Mit Geduld <b>${b}</b></span>` : ''}</div>` : ''}${notes.length ? `<div class="wt">${notes.join(' ')}</div>` : ''}`;
}
/** Verlauf der letzten 7 Tage als kleine Linie. */
function trendHtml(t) {
  if (!t) return {};
  const lo = Math.min(...t.line), hi = Math.max(...t.line), y = v => (hi - lo < 1e-9 ? 11 : 20 - (18 * (v - lo)) / (hi - lo)), pts = t.line.map((v, i) => `${(2 + (76 * i) / (t.line.length - 1)).toFixed(1)},${y(v).toFixed(1)}`), c = t.pct > 0 ? 'up' : t.pct < 0 ? 'dn' : '';
  return { right: `In 7 Tagen <b class="${c}">${t.pct ? `${t.pct > 0 ? '+' : '−'}${deNum(Math.abs(t.pct))} %` : 'gleich'}</b>`, line: `<svg class="spark ${c}" viewBox="0 0 80 22" aria-hidden="true"><polyline points="${pts.join(' ')}"/><circle cx="78" cy="${y(t.line.at(-1)).toFixed(1)}" r="2"/></svg>` };
}
/** Wann zuletzt nachgefragt wurde. Die Quelle selbst rechnet nur etwa stuendlich neu, deshalb "Richtwert". */
function priceAge(t) {
  if (!(t > 0)) return '';
  const m = Math.floor(Math.max(0, Date.now() - t) / 60e3), h = Math.round(m / 60);
  return `Richtwert von poe.ninja, ${m < 1 ? 'gerade' : m < 60 ? `vor ${m} ${m === 1 ? 'Minute' : 'Minuten'}` : `vor ${h} ${h === 1 ? 'Stunde' : 'Stunden'}`} abgefragt.`;
}
function priceText(p) {
  if (!p) return '';
  if (p.state === 'load') return '<div class="wl"><span>Preis</span></div><div class="wn wait"><b>…</b><span>wird geladen</span></div><div class="wt">&nbsp;<br>&nbsp;</div>'; // so hoch wie der fertige Preis, damit nichts springt
  if (p.state !== 'ok') return `<div class="wt">${p.state === 'league' ? `Für die Liga „${esc(p.league)}“ gibt es keine Preisliste.` : p.state === 'net' ? 'Preis gerade nicht erreichbar.' : 'Dafür ist kein Preis bekannt.'}</div>`;
  const R = { ex: p.ex / p.div, chaos: (p.chaos || 0) / p.div }, n = p.count, c = p.div * R.chaos, low = small(p.div, R, true), notes = [], about = x => (/^weniger/.test(x) ? x : 'etwa ' + x);
  if (!(c > 0)) return `<div class="wl"><span>Preis</span></div><div class="wn"><span>${pics(about(p.div >= 1 ? coins(p.div, 'div', true) : p.ex >= 0.95 ? coins(p.ex, 'ex', true) : 'weniger als 1 Erhabene Sphäre'))}</span></div><div class="wt">${priceAge(p.time)}</div>`; // Kurs unbekannt
  const t = trendHtml(p.trend), one = Math.abs(c - 1) < 0.02 || Math.abs(p.div - 1) < 0.001, self = Math.abs(p.ex - 1) < 0.02, also = self ? '' : one ? brief(p.ex, 'ex', true) : second(p.div, R, true); // Chaossphaere und Goettliche: lieber in Erhabenen
  if (t.line && also) notes.push(`<span>Das sind ${/^unter/.test(also) ? '' : 'etwa '}${also}${p.trend.unit === 'div' ? '. Verlauf in Göttlichen gemessen' : ''}.</span>`);
  if (low && !p.unique) notes.push(`Für 1 Chaossphäre bekommst du etwa ${deNum(tidy(1 / c, true), 1)} Stück.`);
  if (n > 1 && !(self && small(p.div * n, R, true))) notes.push(`Alle ${deNum(n)} zusammen: ${about(inWords(p.div * n, R, true))}.`);
  if (p.unsure) notes.push(p.unique ? 'Es gibt nur wenige Angebote, der Preis ist unsicher.' : 'Wird kaum gehandelt, der Preis ist unsicher.');
  else if (p.unique) notes.push('Mit guten Werten ist es mehr wert.');
  const age = priceAge(p.time); if (age) notes.push(age);
  return worthHtml({ name: n > 1 ? 'Preis pro Stück' : 'Preis', div: p.div, R, exact: true, right: t.right, side: t.line || also, notes });
}
const priceSec = r => (r.price ? `<div class="sec worth pr" data-price>${priceText(r.price)}</div>` : '');

/** Preis aus echten Angeboten (engine/sell.js): links zum schnellen Verkaufen, rechts zum Versuchen. */
function sellSec(s, R) {
  if (!s) return '';
  const m = Math.floor(Math.max(0, Date.now() - s.time) / 60e3), h = Math.round(m / 60), age = m < 1 ? '' : m < 60 ? `vor ${m} ${m === 1 ? 'Minute' : 'Minuten'}` : `vor ${h} ${h === 1 ? 'Stunde' : 'Stunden'}`;
  const { quick, list, wait } = s.parts, known = R?.chaos > 0 && list.ex, at = p => p && p.ex / R.ex, notes = [`${s.count} ${s.count === 1 ? 'Angebot' : 'Angebote'}${age ? `, ${age}` : ''}.`], right = trust(s.trust);
  if (s.skipped) notes.push(`${s.skipped === 1 ? 'Ein auffällig billiges Angebot zählt' : `${s.skipped} auffällig billige Angebote zählen`} nicht.`);
  if (s.ignored) notes.push(`${s.ignored} in anderer Währung ${s.ignored === 1 ? 'zählt' : 'zählen'} nicht.`);
  if (s.unsure === 'few') notes.push('Es gibt nur wenige Angebote.'); if (s.unsure === 'wide') notes.push('Die Preise liegen weit auseinander.');
  if (!known) return `<div class="wl"><span>Stell es ein für</span><span>${right}</span></div><div class="wn"><b>${esc(list.n)}</b><span>${pics(` ${esc(list.unit)}`)}</span></div><div class="wt">${[quick && `Schnell weg für ${esc(quick.n)}.`, wait && `Mit Geduld ${esc(wait.n)}.`, ...notes].filter(Boolean).join(' ')}</div>`; // ohne Kurs bleibt die Waehrung der Angebote
  return worthHtml({ name: 'Stell es ein für', div: at(list), R, exact: true, low: at(quick), high: at(wait), right, side: COIN.chaos.includes(list.unit) ? undefined : `${esc(list.n)} ${esc(list.unit.split(' ')[0])}`, notes });
}
const trust = t => `Sicherheit <b class="${{ hoch: 'q3', mittel: '', gering: 'dn' }[t]}">${t}</b>`;
/** Eigene Schaetzung (engine/estimate.js): drei Preise und was die billigsten gleich guten Angebote gekostet haben. grade: Note vom Item. Eine gute Note und ein kleiner Preis sind kein Widerspruch, das steht dann dabei. */
const DAY = d => new Date(d + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
function estText(e, grade) {
  const R = e.rates, low = small(e.div, R), b = e.better, day = DAY(e.date), old = (Date.now() - new Date(e.date)) / 864e5 > 21, notes = [], late = b[0] > Math.max(e.div * 1.25, 1.05 / R.ex); // unter einer Erhabenen gibt es keine Preise
  notes.push(b.length > 2 ? low && /^[SA]$/.test(grade) && !late ? `Stark zum Tragen, aber am ${day} gab es gleich gute oder bessere schon für ${inWords(b[0], R, true)}.` : `Gleich gute oder bessere gab es am ${day} ${late ? 'erst' : 'schon'} für ${inWords(b[0], R, true)}.` : b.length ? `Nur ${b.length === 1 ? 'ein Angebot' : '2 Angebote'} vom ${day} ${b.length === 1 ? 'war' : 'waren'} so gut.` : `Am ${day} war kein Angebot so gut.`);
  if (e.asked) { // liegt schon beim Haendler
    const a = e.asked, n = a.below; notes.push(`Eingestellt für ${coins(a.n, a.unit, true)}: ${a.div > e.hi * 1.05 ? (n ? `${deNum(n)} mindestens so ${n === 1 ? 'gutes war' : 'gute waren'} billiger` : 'mehr als geschätzt') : a.div < e.lo * 0.95 ? 'weniger als geschätzt' : 'passt zur Schätzung'}.`);
  }
  if (old) notes.push(`Die Angebote sind vom ${day} und schon alt.`); if (e.other) notes.push(`Die Preise sind aus der Liga ${esc(e.league)}. In deiner Liga können sie anders sein.`);
  if (e.lost.length) notes.push(`Nicht eingerechnet: ${e.lost.slice(0, 2).map(esc).join('; ')}${e.lost.length > 2 ? ' und mehr' : ''}.`);
  return worthHtml({ name: 'Geschätzter Wert', div: e.div, R, low: e.lo, high: e.hi, right: trust(e.wide || old || e.other ? 'gering' : 'mittel'), notes });
}
/** Womit gesucht wird. Waehlbar, wie eng. */
const MODES = [['near', 'Ähnlich', 'Die drei wichtigsten Werte, bis 10 % niedriger'], ['exact', 'Genau', 'Mehr Werte, mindestens so hoch wie auf deinem Item'], ['wide', 'Breit', 'Die zwei wichtigsten Werte, bis 25 % niedriger. Findet am meisten']];
/**
 * Alle Werte vom Item. Praefix, Suffix und Level heissen wie im Item-Text des Spiels. Drei Spalten: Wert, um wie viel er den
 * Preis hebt, Level mit Balken (voll = bestes Level). Haken gibt es nur beim Anpassen der Suche.
 */
const SIDES = [['prefix', 'Präfix'], ['suffix', 'Suffix'], ['implicit', 'Implizit'], ['enchant', 'Verzauberung'], ['rune', 'Rune'], ['explicit', 'Werte']];
function modList(r, tune) {
  const rows = r.all?.rows || [], picks = tune ? r.market?.picks || [] : [], sums = (r.market?.picks || []).filter(p => p.sum), e = r.est?.div && !r.sell && !small(r.est.div, r.est.rates) ? r.est.makes : [], by = k => e.find(x => x.line === k)?.by || 0;
  const row = (text, k, level, p) => {
    const b = by(k), inner = `<span>${text}</span><em class="by"${b ? ` title="Macht das Item ${b > 20 ? 'mehr als 20' : `etwa ${deNum(b, 1)}`}-mal so teuer"` : ''}>${b ? `×${b > 20 ? '20+' : deNum(b, b < 10 ? 1 : 0)}` : ''}</em>${level}`, c = `mod${b ? ' pay' : ''}`;
    return p ? `<button class="${c}" data-pick="${esc(p.key)}" aria-pressed="${p.on}"><i class="tick"></i>${inner}</button>` : `<div class="${c}">${tune ? '<i></i>' : ''}${inner}</div>`;
  };
  const lv = x => { if (!x?.level) return '<em class="lv"></em>'; const of = x.of >= x.level ? x.of : null; return `<em class="lv${x.level <= 2 ? ' hi' : ''}" title="Level ${x.level}${of ? ` von ${of}` : ''}, Level 1 ist das beste">${of ? `<i style="--p:${Math.round((100 * (of - x.level + 1)) / of)}%"></i>` : ''}Level ${x.level}</em>`; };
  const only = rows.every((x, i) => !r.levels?.[i]?.side && !SIDES.some(s => s[0] === x.type && s[0] !== 'explicit')); // z.B. einzigartige Items: keine Gruppen, keine Level
  let h = sums.map(p => row(`${esc(p.label)}${p.then ? ` <small>(${esc(p.then)})</small>` : ''}`, p.key === 'dps' ? '~dps' : '~def', `<em class="sum">${esc(p.value)}</em>`, tune && p)).join('');
  for (const [side, name] of SIDES) {
    const list = rows.map((x, i) => ({ x, i, a: r.levels?.[i] })).filter(({ x, a }) => (a?.side || (SIDES.some(s => s[0] === x.type) ? x.type : 'explicit')) === side); if (!list.length) continue;
    h += `${only ? '' : `<div class="grp">${name}</div>`}${list.map(({ x, i, a }) => row(nums(x.text), i, lv(a), picks.find(p => !p.sum && p.from.includes(i)))).join('')}`;
  }
  return h ? `<div class="sec mods${tune ? ' tune' : ''}${sums.length || r.levels?.some(x => x?.level) ? '' : ' nolv'}">${h}${e.length ? '<div class="hint" data-o="2"><b class="by">×2</b> heißt: Dieser Wert macht das Item 2-mal so teuer.</div>' : ''}</div>` : '';
}
/** Der Preis ganz oben auf der Karte: aus echten Angeboten, geschaetzt oder von poe.ninja (Waehrung, einzigartige). Gibt es keinen, steht da, wie man ihn bekommt. */
function worthSec(r) {
  const none = r.est?.none, box = (c, x, a = '') => `<div class="sec worth ${c}"${a}>${x}</div>`;
  const h = (r.sell ? box('sell', sellSec(r.sell, r.rates)) : r.est?.div ? box('est', estText(r.est, r.all?.grade)) : '') + (r.price ? box('pr', priceText(r.price), ' data-price') : ''); if (h || !r.market) return h;
  const why = none === 'rare' ? 'Geschätzt wird nur bei seltenen Items.' : none ? 'Für diese Art Item gibt es zu wenig Preisdaten für eine Schätzung.' : '';
  return box('open', `<div class="wl"><span>Noch kein Preis</span></div><div class="wt">${why} Such unten ähnliche Angebote. Dort <span class="nb"><kbd>Strg</kbd> <kbd>A</kbd></span> und <span class="nb"><kbd>Strg</kbd> <kbd>C</kbd></span> drücken, dann steht der Preis hier.</div>`);
}
/** Suche nach aehnlichen Angeboten, ganz unten. Wonach gesucht wird, sieht man erst beim Anpassen. */
function findSec(r, tune, fixed) {
  const m = r.market; if (!m) return '';
  const sure = r.sell || ['ok', 'load'].includes(r.price?.state) || r.est?.div && !(r.est.wide || r.est.other); // steht der Preis schon da, tritt der Knopf zurueck
  const can = m.picks.length > 0, modes = can && !m.what ? `<div class="seg3">${MODES.map(([k, n, t]) => `<button data-mode="${k}" aria-pressed="${m.mode === k}" title="${t}">${n}</button>`).join('')}</div>` : '';
  return `<div class="sec offers">${tune ? `${modes}<div class="wt">${m.none ? 'Setz oben mindestens einen Haken.' : `Gesucht: ${wants(m)}`}</div>` : ''}
    <div class="go2"><button class="btn go${sure ? ' q' : ''}" data-a="price" ${m.none ? 'disabled' : `title="Gesucht: ${wants(m)}"`}>Angebote suchen${r.keys?.live ? ` <kbd>${esc(r.keys.live)}</kbd>` : ''}</button>${can && !fixed ? `<button class="btn q" data-a="tune" aria-pressed="${!!tune}" aria-label="Suche anpassen" title="Suche anpassen">${icon('tune')}</button>` : ''}</div></div>`;
}
/** Karte neben der Handelsseite: erst die Schritte, nach dem Kopieren der Preis. */
function sellCard(r, o) {
  const m = r.market, k = x => `<kbd>${x}</kbd>`;
  const steps = `<div class="sec"><ol class="st"><li>Warte, bis Angebote zu sehen sind, und klick auf eine leere Stelle der Seite</li><li>${k('Strg')} ${k('A')} markiert alles</li><li>${k('Strg')} ${k('C')} rechnet deinen Preis aus</li></ol></div>`;
  return `<div class="ic"><div class="ans">${head('', `<strong class="r-${esc(r.rarity)}">${esc(r.name)}</strong><span class="sub">Was ist es wert?</span>`, o)}${r.none ? '<div class="sec dn">In dem kopierten Text stehen keine Preise.</div>' : ''}${r.sell ? `<div class="sec worth sell">${sellSec(r.sell, r.rates)}</div>` : ''}</div>${r.sell ? '' : steps}
    ${m ? `<div class="sec q1">Startsuche: ${wants(m)}</div>` : ''}
    <div class="sec tp"><ul>${r.sell ? '<li>Ist deins besser als die billigsten Angebote? Dann nimm den oberen Preis.</li><li>Nach einem Tag nicht verkauft? Geh 10 bis 20 % runter.</li>' : r.none ? '<li>Klappt es nicht? Tipp die Preise in der App unter „Items bewerten“ ein.</li>' : '<li>Keine Treffer? Senke auf der Seite einen Wert oder schalte ihn aus.</li>'}</ul></div></div>`;
}

function itemCard(r, o = {}) {
  if (!r) return '';
  o = { ...o, key: r.keys?.check && r.ok && r.kind !== 'sell' ? r.keys.check : '' };
  if (!r.ok) return `<div class="ic"><div class="ans">${head(mark('x', '?'), `<strong>Kein Item erkannt</strong><span class="sub">${esc(r.why)}</span>`, o)}</div></div>`;
  if (r.kind === 'sell') return sellCard(r, o);
  const li = a => a.map(x => `<li>${esc(x)}</li>`).join('');
  const title = `<div class="nm r-${esc(r.rarity)}">${esc(r.name)}</div>`;
  if (r.kind === 'gem') {
    const g = r.gem;
    if (!g) return `<div class="ic"><div class="ans">${head(mark('x', '?'), `<strong>Unbekannte Gemme</strong>${title}`, o)}</div></div>`;
    if (r.noBuild) return `<div class="ic"><div class="ans">${head('', `<strong class="r-gem">${esc(r.name)}</strong><span class="sub">${g.support ? 'Unterstützungs-Gemme' : 'Skill'}${g.at > 1 ? ` ab Stufe ${g.at}` : ''}</span>`, o)}${priceSec(r)}</div><div class="sec">${esc(g.info || (g.support ? 'Verstärkt einen Skill, in den du sie einsetzt.' : 'Dafür habe ich noch keine Erklärung.'))}</div></div>`;
    const yes = g.support ? g.uses?.length : g.inBuild, maybe = g.fits?.length;
    const v = g.support ? (g.uses?.length ? `Gehört in: ${g.uses.join(', ')}` : maybe ? `Nicht eingeplant, passt aber technisch in: ${g.fits.join(', ')}` : 'Dein Build nutzt sie gerade nicht.')
      : g.now ? 'Diesen Skill sollst du jetzt benutzen.' : g.inBuild ? `Aufheben: Dein Build nutzt ihn ab Stufe ${g.from}.` : 'Dein Build nutzt diesen Skill nicht.';
    return `<div class="ic"><div class="ans">${head(mark(yes ? 'A' : maybe ? 'C' : 'x', yes ? '✓' : maybe ? '~' : '–'), `<strong>${esc(yes ? 'Passt zu deinem Build' : maybe ? 'Notlösung' : 'Nicht eingeplant')}</strong>${title}`, o)}${priceSec(r)}</div>
      <div class="sec">${esc(v)}</div>${g.info ? `<div class="sec why">${esc(g.info)}</div>` : ''}</div>`;
  }
  if (r.kind === 'other') return `<div class="ic"><div class="ans">${head('', `<strong class="r-${esc(r.rarity)}">${esc(r.name)}</strong>`, o)}${priceSec(r)}</div>${r.info ? `<div class="sec">${esc(r.info)}</div>` : ''}</div>`;
  // Grosse Note = wie gut das Item allgemein ist. Der eigene Build steht nur als Zeile darunter.
  const a = r.all || {}, fit = !r.unid && !!r.verdict && r.fits?.ok !== false, early = r.req && r.level && r.req > r.level, both = o.full || r.unid;
  const sub = [r.base !== r.name && r.base, r.clsDe !== r.base && r.clsDe].filter(Boolean).map(x => `<i>${esc(x)}</i>`)
    .concat(r.req ? `<i class="${early ? 'late' : ''}">Erfordert Stufe ${r.req}${early ? ` (du bist ${r.level})` : ''}</i>` : []).join(' ');
  const top = head(mark(a.grade || 'x', a.grade || '?', a.grade ? `Note ${a.grade}: ${esc(a.verdict)}, ${a.score} von 100` : ''), `<strong class="r-${esc(r.rarity)}">${esc(r.name)}</strong><span class="sub dots"><span>${sub}</span></span>`, o);
  const worth = worthSec(r); let you = r.unid && a.verdict ? `<div class="sec you"><b>${esc(a.verdict)}</b></div>` : '';
  if (r.nouse) you += `<div class="sec dn">Du kannst es gerade nicht benutzen.${r.needs ? ` Du brauchst: ${esc(r.needs)}.` : ''}</div>`;
  if (r.also) you += `<div class="sec you"><b>Für ${esc(r.also.where)}:</b> <span class="${/^Anziehen/.test(r.also.verdict) ? 'yes' : ''}">${esc(r.also.verdict)}</span>${r.also.delta >= 3 && !early ? `, statt ${esc(r.also.old)}` : ''}${changeHtml(r.also.why)}</div>`;
  const at = r.equippedNow && r.slots?.find(s => s.key === r.slotKey);
  if (r.equippedNow) you += `<div class="sec you"><b>Gespeichert als getragen${at && r.slots.length > 1 ? `:</b> ${esc(at.label)}` : '</b>'}</div>`;
  else if (fit) you += `<div class="sec you"><b>Für dich:</b> <span class="${/^Anziehen/.test(r.verdict) ? 'yes' : ''}">${esc(r.verdict)}</span>${r.versus?.cols.length > 1 && r.compare?.delta >= 3 && !early ? `, statt ${esc(r.compare.old.name)}` : ''}${r.grade !== a.grade ? ` <span class="q1">(in deinem Build Note ${r.grade})</span>` : ''}${changeHtml(r.compare?.why)}</div>`;

  // Oben die Antworten: wie gut, wie viel wert, was tun. Darunter zwei Ansichten: die Werte mit der Suche ...
  const tune = o.tune || r.market?.none, price = modList(r, tune) + findSec(r, tune, both), ans = `<div class="ic"><div class="ans">${top}${worth}${you}</div>`;
  if (r.unid) return ans + price + (a.tips?.length ? `<div class="sec tp"><ul>${li(a.tips)}</ul></div>` : '') + '</div>';

  // ... und der Vergleich mit dem Getragenen, dazu Tipps
  let h = o.full && a.rank !== undefined ? `<div class="sec q1">Besser als etwa ${Math.min(99, a.rank)} % aller seltenen Items dieser Art, die auf Stufe ${a.level} möglich sind.</div>` : '';
  // Was schon im Vergleich steht, kommt darunter nicht noch einmal
  const vs = r.versus && a.grade ? versusHtml({ ...r.versus, grade: a.grade, self: r.equippedNow, goal: a.dps?.total ? a.dps.ref : 0, level: a.level }, r.sets) : '', seen = new Set(vs ? r.versus.rows.map(x => x.k) : []), show = (r.show || []).filter(x => !seen.has(x.k));
  h += vs;
  if (!vs && a.dps && a.dps.total) { // Balken: Ziel fuer diese Stufe = 100 %
    h += `<div class="sec" data-o="3"><div class="dps"><span>Schaden pro Sekunde<br><b class="num">${deNum(a.dps.total)}</b></span><span style="text-align:right">Gut für Stufe ${a.level}<br><b class="num">${deNum(a.dps.ref)}</b></span></div><div class="bar"><i style="width:${Math.min(100, a.dps.total / a.dps.ref * 100)}%"></i></div></div>`;
  }
  if (r.needs?.includes(',') && !r.nouse) show.push({ k: 'Erfordert', v: r.needs }); if (r.ilvl) show.push({ k: 'Gegenstandsstufe', v: r.ilvl });
  if (show.length || r.grants?.length) h += `<div class="sec"${vs ? ' data-o="1"' : ''}><table>${show.map(x => `<tr><td class="q1">${esc(x.k)}</td><td class="num">${esc(x.v)}</td></tr>`).join('')}</table>${(r.grants || []).map(g => `<div class="gr"><span class="q1">Gewährt Fertigkeit:</span> ${esc(g)}</div>`).join('')}</div>`;
  const good = (a.good || []).filter(x => !a.named?.includes(x)), bad = a.bad || []; // gute Einzelwerte stehen schon in der Liste
  if (good.length || bad.length) h += `<div class="sec" data-o="2">${good.length ? `<ul class="gd">${li(good)}</ul>` : ''}${bad.length ? `<ul class="bd">${li(bad)}</ul>` : ''}</div>`;
  const keep = r.equippedNow || r.compare?.delta >= 3 || r.also?.delta >= 3; // dann nicht zum Zerlegen raten
  const tips = [...new Set([...(fit ? (r.tips || []).filter(t => /zweite Waffe/.test(t)) : []), ...(a.tips || [])])].filter(t => !keep || !/^Nicht gebraucht/.test(t));
  if (tips.length) h += `<div class="sec tp" data-o="1"><ul>${li(tips)}</ul></div>`;
  if (r.noBuild ? !r.free : !fit && !r.unid) h += `<div class="sec q1">${r.noBuild ? 'Ohne Build bewertet. Mit einem Build steht hier auch, ob es zu dir passt.' : `Dein Build spielt mit: ${esc(r.wants)}`}</div>`;
  if (both || !h) return ans + price + h + '</div>'; // ohne zweite Ansicht braucht es keine Reiter
  const tab = o.tab === 'compare' ? 'compare' : 'price', t = (k, n) => `<button data-ct="${k}" aria-pressed="${tab === k}">${n}</button>`;
  return `${ans}<div class="ct">${t('price', 'Werte')}${t('compare', vs ? 'Vergleich' : 'Mehr dazu')}</div>${tab === 'price' ? price : h}</div>`;
}
