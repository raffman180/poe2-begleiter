'use strict';
// Verkaufspreis: Preise aus der kopierten Handelsseite lesen und einen Vorschlag ausrechnen
const test = require('node:test'), assert = require('node:assert/strict');
const { Core } = require('../app/core'), { isItem } = require('../app/engine/sell'), S = require('./samples');
const core = new Core(null), sell = core.sell, ex = (...n) => n.map(x => ({ n: x, cur: 'Exalted Orb' })), div = (...n) => n.map(x => ({ n: x, cur: 'Divine Orb' }));
const DATA = { ex: 300, chaos: 30, lines: [{ n: 'Divine Orb', v: 1 }, { n: 'Regal Orb', v: 1 / 600 }, { n: 'Chaos Orb', v: 1 / 30 }] };
/** So sieht eine kopierte Trefferliste aus. Alle Namen und Werte sind erfunden. */
const page = (prices, de = true) => `Path of Exile\nHandel\nGegenstände suchen\nErhabene Sphäre Äquivalent\nMin\nMax\n${prices.length} passende Ergebnisse\n` + prices.map((p, i) => `Probe Ring ${i}\nEisenring\n${de ? 'Gegenstandsstufe' : 'Item Level'}: 7${i}\n+8${i} zu maximalem Leben\n+3${i}% zu Feuerwiderstand\n${de ? 'Genauer Preis' : 'Exact Price'}:\n${p}\nVerkäufer${i}#1234\nvor 5 Stunden\n`).join('');

test('Preise von der kopierten Seite, deutsch und englisch, auch mit Umbruch und Tausenderpunkt', () => {
  assert.deepEqual(sell.offers(page(['5×Erhabene Sphäre', '1.500 × Erhabene Sphären', '2×Göttliche Sphäre', '7×Chaossphäre'])), [...ex(5, 1500), ...div(2), { n: 7, cur: 'Chaos Orb' }]);
  assert.deepEqual(sell.offers(page(['5\n×\nExalted Orb', '1,500×Exalted Orb', '1.5×Divine Orb'], false)), [...ex(5, 1500), ...div(1.5)]);
  assert.deepEqual(sell.offers(page(['3×Größere Erhabene Sphäre', '4x Greater Exalted Orb'])), [{ n: 3, cur: 'Greater Exalted Orb' }, { n: 4, cur: 'Greater Exalted Orb' }]);
  assert.deepEqual(sell.offers(page(['5 Erhabene Sphäre', '6 Erhabene Sphären'])), ex(5, 6), 'ohne Malzeichen geht es auch');
});
test('Kein Preis, wo keiner steht: Items, leere Seiten, fremder Text', () => {
  for (const k in S) if (typeof S[k] === 'string') { assert.ok(isItem(S[k]), k); assert.deepEqual(sell.offers(S[k]), [], k); }
  for (const x of ['', null, undefined, 'Hallo', page([]), 'Erhabene Sphäre', '12 Äpfel', '5×Erhabene Sphärentruhe']) assert.deepEqual(sell.offers(x), [], String(x));
  const t0 = Date.now(); sell.offers('1 2 3 Sphäre der '.repeat(40000)); assert.ok(Date.now() - t0 < 1500, 'auch riesiger Text haelt nichts auf');
});
test('Getippte Preise: Komma trennt, Waehrung waehlbar oder dahinter', () => {
  assert.deepEqual(sell.typed('5, 6, 8 12', 'ex'), ex(5, 6, 8, 12)); assert.deepEqual(sell.typed('5,6,8', 'ex'), ex(5, 6, 8)); assert.deepEqual(sell.typed('1; 2', 'div'), div(1, 2));
  assert.deepEqual(sell.typed('200 ex, 1 div, 1.5 div', 'chaos'), [...ex(200), ...div(1, 1.5)]); assert.deepEqual(sell.typed('1.500', 'ex'), ex(1500));
  for (const x of ['', 'abc', '5 Birnen', '0', 'Stufe 5', '5 € 6', '9'.repeat(301)]) assert.deepEqual(sell.typed(x, 'ex'), [], x);
});
test('Vorschlag: wo mehrere Angebote beieinander liegen, nicht beim billigsten Lockpreis', () => {
  const a = sell.suggest(ex(5, 5, 6, 6, 7, 8, 8, 10, 12, 15)); assert.equal(a.list, '6 Erhabene Sphären'); assert.equal(a.quick, '5 Erhabene Sphären'); assert.equal(a.wait, '8 Erhabene Sphären'); assert.deepEqual([a.count, a.skipped, a.unsure], [10, 0, null]);
  const b = sell.suggest(ex(1, 20, 21, 22, 24, 25, 30, 30, 45, 900)); assert.equal(b.skipped, 1); assert.equal(b.list, '22 Erhabene Sphären'); assert.equal(b.quick, '20 Erhabene Sphären');
  assert.equal(sell.suggest(ex(900, 30, 1, 25, 45, 21, 24, 22, 30, 20)).list, b.list, 'Reihenfolge ist egal');
  const c = sell.suggest(ex(1, 1, 1, 1, 1, 1)); assert.deepEqual([c.list, c.quick], ['1 Erhabene Sphäre', null]);
});
test('Wenige oder weit gestreute Angebote werden als unsicher gezeigt', () => {
  assert.equal(sell.suggest(ex(10)).unsure, 'few'); assert.equal(sell.suggest(ex(10)).list, '10 Erhabene Sphären'); assert.equal(sell.suggest(ex(10, 12, 13, 14)).unsure, 'few');
  assert.equal(sell.suggest(ex(5, 6, 40, 80, 200)).unsure, 'wide'); assert.equal(sell.suggest([]), null); assert.equal(sell.suggest(null), null);
});
test('Verschiedene Waehrungen: mit Kurs umgerechnet, ohne Kurs zaehlt die haeufigste', () => {
  const mix = [...ex(280, 300, 310), ...div(1, 1, 1, 1.2, 2)], a = sell.suggest(mix, DATA); assert.equal(a.list, '1 Göttliche Sphäre'); assert.equal(a.count, 8); assert.equal(a.ignored, 0);
  const b = sell.suggest(mix, null); assert.equal(b.list, '1 Göttliche Sphäre'); assert.deepEqual([b.count, b.ignored], [5, 3]);
  assert.equal(sell.suggest(ex(440, 450, 450, 460, 470), DATA).list, '450 Erhabene Sphären', 'nicht auf 2 Göttliche gerundet'); assert.equal(sell.suggest(div(3, 3, 3, 4, 4), null).list, '3 Göttliche Sphären');
  const low = sell.suggest(Array.from({ length: 6 }, () => ({ n: 1, cur: 'Regal Orb' })), DATA); assert.match(low.list, /^weniger als 1 /); assert.ok(sell.mixed(mix) && !sell.mixed(ex(1, 2)));
});
test('Zufaellige Listen: Preise bleiben geordnet und im Bereich der Angebote', () => {
  let z = 7; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647, val = s => +s.match(/\d[\d.]*/)[0].replace(/\./g, '');
  for (let i = 0; i < 3000; i++) {
    const n = 1 + Math.floor(rnd() * 40), l = Array.from({ length: n }, () => Math.max(1, Math.round(10 ** (rnd() * 3)))), r = sell.suggest(ex(...l)), p = val(r.list), s = [...l].sort((a, b) => a - b);
    assert.ok(p >= s[0] * 0.99 && p <= s.at(-1), `${p} aus ${s}`); if (r.quick) assert.ok(val(r.quick) < p); if (r.wait) assert.ok(val(r.wait) > p && val(r.wait) <= p * 2);
    assert.ok(r.skipped < Math.max(1, Math.ceil(n / 3))); assert.equal(r.count, n);
  }
});
test('Auf der Karte steht der Preis in Chaossphaeren, dazu die Waehrung der anderen Angebote', () => {
  const card = new Function(require('fs').readFileSync(require('path').join(__dirname, '../app/ui/itemcard.js'), 'utf8') + '; return sellSec;')(), plain = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), R = { ex: DATA.ex, chaos: DATA.chaos };
  const show = (o, d = { ...DATA }, r = R) => plain(card({ ...sell.suggest(o, d), time: Date.now() }, r)), ch = (...n) => n.map(x => ({ n: x, cur: 'Chaos Orb' }));
  assert.equal(show(div(2, 2, 2.2, 2.4, 2.5, 3, 3, 4, 5)), 'Stell es ein für Sicherheit hoch 60 Chaossphären 2 Göttliche Mit Geduld 90 9 Angebote.');
  assert.equal(show(ex(5, 5, 6, 6, 7, 8, 8, 10, 12, 15)), 'Stell es ein für Sicherheit hoch unter 1 Chaossphäre 6 Erhabene Schnell weg 5 Erhabene Mit Geduld 8 Erhabene 10 Angebote.');
  assert.equal(show(ex(8, 9, 9, 9, 12, 14, 16, 18)), 'Stell es ein für Sicherheit hoch unter 1 Chaossphäre 9 Erhabene Schnell weg 8 Erhabene Mit Geduld 1,1 Chaossphären 8 Angebote.');
  assert.equal(show(ch(7, 7, 8, 8, 9)), 'Stell es ein für Sicherheit mittel 8 Chaossphären Schnell weg 7 Mit Geduld 10 5 Angebote.');
  assert.equal(show(div(3, 3, 3, 4, 4), null), 'Stell es ein für Sicherheit mittel 3 Göttliche Sphären Mit Geduld 4. 5 Angebote.', 'ohne Kurs bleibt die Waehrung der Angebote');
  assert.equal(show(div(3, 3, 3, 4, 4), DATA, null), 'Stell es ein für Sicherheit mittel 3 Göttliche Sphären Mit Geduld 4. 5 Angebote.');
  for (const l of [ex(1), ex(1, 900), [...ex(280, 300, 310), ...div(1, 1, 1, 1.2, 2)], Array.from({ length: 6 }, () => ({ n: 1, cur: 'Regal Orb' }))]) for (const d of [DATA, null]) for (const r of [R, null, undefined]) { const h = card({ ...sell.suggest(l, d), time: Date.now() }, r); assert.doesNotMatch(h, /undefined|NaN|Infinity|null/); }
  const p = sell.suggest(ex(450, 450, 450, 460, 470), DATA).parts; assert.equal(p.list.ex, 450); assert.equal(sell.suggest(div(3, 3, 3), null).parts.list.ex, null, 'ohne Kurs nicht umrechnen');
});
