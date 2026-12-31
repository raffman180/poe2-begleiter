'use strict';
/* Bewertung: stimmt die Rechnung, ist sie fair, und passt die gespeicherte Tabelle noch zum Programm? */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { Core } = require('../app/core'), { gradeOf } = require('../app/engine/items'), { goodValue } = require('../app/engine/worth'), S = require('./samples'), { row, classes, GRID } = require('../tools/build_norm');
const core = new Core(null), I = core.items, stock = core.stock, card = new Function(fs.readFileSync(path.join(__dirname, '../app/ui/itemcard.js'), 'utf8') + "; const f = itemCard; return (r, o) => (o ? f(r, o) : f(r) + f(r, { tab: 'compare' }));")();
const make = (id, level) => { const c = new Core(null); c.ensureChar('T', { cls: core.builds.get('shadow-dagger').cls, level, quest: 4 }); c.state.active = 'T'; c.char().level = level; if (id) c.setBuild(id); return c; };
const score = (it, L) => I.score(I.best(it, L, stock).v, I.wide(it.cls, L));
const gear = (kind, base, mods, o = {}) => `Gegenstandsklasse: ${kind}\nSeltenheit: Selten\n${o.name || 'Probe'}\n${base}\n--------\n${o.props ? o.props + '\n--------\n' : ''}Erfordert: Stufe ${o.req || 1}\n--------\nGegenstandsstufe: ${o.ilvl || 60}\n--------\n${mods.join('\n')}`;
const ring = (mods, name) => gear('Ringe', 'Eisenring', mods, { name });

test('Tabelle norm.json passt noch zum Programm (sonst: node tools/build_norm.js)', () => {
  const n = require('../app/data/norm.json'); assert.deepEqual(Object.keys(n), classes);
  for (const c of classes) { assert.equal(n[c].v.length, GRID.length, c); for (const v of n[c].v) for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1], `${c}: Grenzen steigen`); }
  for (const [c, i] of [['Dagger', 12], ['Ring', 6], ['Boots', 5], ['Wand', 14], ['Jewel', 9], ['Flask', 3]]) assert.deepEqual(row(c, GRID[i]), { v: n[c].v[i], ...(n[c].d ? { d: n[c].d[i] } : {}) }, c);
});
test('Ein besserer Wert macht die Note nie schlechter, auch ganz oben', () => {
  let n = 0; for (const c of classes) for (const L of [5, 27, 59, 80]) for (const it of I.sample(c, L, 6)) {
    const a = score(it, L); assert.ok(a >= 0 && a <= 100, `${c} ${a}`); n++;
    it.mods.forEach((m, i) => { const up = it.mods.map((x, j) => (j === i ? { ...x, value: x.value + goodValue(m.ref, 1) * Math.max(1, Math.abs(x.value) * 0.2) } : x)); assert.ok(score(I.build(it.base, up), L) >= a - 1e-9, `${c} Stufe ${L}: ${m.ref}`); });
  }
  assert.ok(n > 700); const lim = I.wide('Dagger', 59); let last = -1; for (let v = 0; v < 900; v += 7) { const x = I.score(v, lim); assert.ok(x > last || v === 0, `Wirkung ${v}`); last = x; } assert.ok(last <= 100);
  for (const x of [2, 18, 40, 68, 90]) { const p = I.rank(x); assert.ok(p > 0 && p < 1); } assert.ok(I.rank(68) > 0.87 && I.rank(68) < 0.89); assert.ok(I.rank(85) > I.rank(68));
});
test('Noten sind sinnvoll verteilt: S ist selten, C ist Durchschnitt', () => {
  for (const c of ['Dagger', 'Ring', 'Body Armour', 'Wand', 'Boots', 'Trap']) { const g = {}; for (const it of I.sample(c, 54, 400)) { const x = gradeOf(Math.round(score(it, 54))); g[x] = (g[x] || 0) + 1; }
    const p = k => (g[k] || 0) / 4; assert.ok(p('S') >= 0.5 && p('S') <= 8, `${c} S ${p('S')} %`); assert.ok(p('A') >= 3 && p('A') <= 17, `${c} A ${p('A')} %`); assert.ok(p('C') >= 20 && p('C') <= 42, `${c} C ${p('C')} %`); assert.ok(p('E') >= 5 && p('E') <= 22, `${c} E ${p('E')} %`); }
});
test('Wichtige Werte zaehlen: Zauberschaden, passende Fertigkeitsstufen, Tempo auf Stiefeln', () => {
  const at = (raw, L = 40) => core.items.general(core.items.parse(raw), L, stock).score, wand = m => gear('Zauberstäbe', 'Knochenzauberstab', m, { name: m.join() });
  const w = I.bases.filter(b => b.c === 'Wand' && b.l <= 30).pop(), wd = m => gear('Zauberstäbe', w.d, m, { name: m.join() }); assert.ok(I.parse(wand(['+5 zu Intelligenz'])));
  const none = at(wd(['+5 zu Intelligenz'])), more = at(wd(['30% mehr Zauberschaden'])), lvl = at(wd(['+2 zur Stufe aller Zauberfertigkeiten'])); assert.ok(I.parse(wd(['30% mehr Zauberschaden'])).mods[0].cat, 'mehr Zauberschaden ist bekannt');
  assert.ok(more > none + 15, `${more} ${none}`); assert.ok(lvl > none + 15, `${lvl} ${none}`);
  const cold = stock.find(b => b.gear.type === 'spell' && b.gear.dmg[0] === 'cold' && !b.gear.minion), B = I.worth.base(40, cold); assert.ok(I.worth.skillFit('# to Level of all Cold Spell Skills', B) === 1); assert.ok(I.worth.skillFit('# to Level of all Fire Spell Skills', B) < 0.5); assert.equal(I.worth.skillFit('# to Level of all Minion Skills', B), 0);
  const A = I.worth.base(40, core.builds.get('shadow-dagger')); assert.equal(I.worth.skillFit('# to Level of all Spell Skills', A), 0);
  const boot = I.bases.filter(b => b.c === 'Boots' && b.l <= 40).pop().d; assert.ok(at(gear('Stiefel', boot, ['30% erhöhte Bewegungsgeschwindigkeit', '+60 zu maximalem Leben'])) > at(gear('Stiefel', boot, ['+60 zu maximalem Leben', '15% vergrößerter Lichtradius'])) + 25);
  const r = core.items.general(core.items.parse(ring(['15% vergrößerter Lichtradius', '+90 zu maximalem Leben'])), 40, stock); assert.deepEqual(r.rows.map(x => x.low), [true, false]); assert.match(card(core.checkItem(ring(['15% vergrößerter Lichtradius', '+90 zu maximalem Leben']))), /Präfix.*maximalem Leben.*Level \d.*Suffix.*Lichtradius/s);
});
test('Schaden und Verteidigung werden wie im Spiel gerechnet, Qualitaet zaehlt fair', () => {
  const b = I.bases.find(x => x.d === 'Phantomkris') || I.bases.find(x => x.n === 'Phantom Kris'), it = I.build(b, [{ ref: '#% increased Physical Damage', cat: 'physp', value: 100, type: 'prefix' }, { ref: 'Adds # to # Fire Damage', cat: 'flatw', value: 10, type: 'prefix' }], 20), phys = (b.w[0] + b.w[1]) / 2 * 2 * 1.2;
  assert.ok(Math.abs(it.dps.phys - phys * b.w[2]) < 1e-9); assert.ok(Math.abs(it.dps.ele - 10 * b.w[2]) < 1e-9);
  const dag = q => { const f = 1 + q / 100, lo = Math.round(b.w[0] * 1.8 * f), hi = Math.round(b.w[1] * 1.8 * f); return gear('Dolche', b.d, ['80% erhöhter physischer Schaden'], { name: `Q${q}`, props: `${q ? `Qualität: +${q}% (augmented)\n` : ''}Physischer Schaden: ${lo}-${hi} (augmented)\nKritische Trefferchance: ${b.w[3]}%\nAngriffe pro Sekunde: ${b.w[2]}` }); };
  const a = I.parse(dag(0)), c = I.parse(dag(20)), up = I.upgraded(a); assert.ok(Math.abs(up.dps.total - c.dps.total) < 0.03 * c.dps.total);
  const d = core.builds.get('shadow-dagger'), x = I.compare(a, c, d, 50); assert.ok(x.delta < -10, 'jetzt schwaecher'); assert.ok(Math.abs(x.later) <= 2, `mit gleicher Qualitaet gleich gut (${x.later})`); assert.ok(I.general(a, 50, stock).tips.some(t => /Mit 20 % Qualität: \d+ statt \d+ pro Sekunde/.test(t)) || I.general(a, 50, stock).score < 45);
  assert.equal(I.compare(a, a, d, 50).delta, 0); assert.equal(I.compare(I.parse(S.realBow), a, d, 50), null, 'Zweihand gegen Einhand sagt nichts');
});
test('Doppelwerte zaehlen als ein Platz, mit und ohne Kopfzeilen', () => {
  const b = I.bases.filter(x => x.c === 'Body Armour' && x.a?.[0] && !x.a[1] && !x.a[2] && x.l <= 50).pop(), two = I.pool(b).find(m => m.cats.length === 2 && m.cats[0].cat === 'defp' && m.cats[1].cat === 'life'); assert.ok(two, 'es gibt Ruestung mit Leben als Doppelwert');
  const l1 = `${Math.round(two.cats[0].hi)}% erhöhte Rüstung`, l2 = `+${Math.round(two.cats[1].hi)} zu maximalem Leben`, n = x => I.countAffixes(I.parse(x), I.rolls(b, 60)).count;
  assert.equal(n(gear('Körperrüstungen', b.d, [l1, l2, '+20% zu Feuerwiderstand'])), 2); assert.equal(n(gear('Körperrüstungen', b.d, ['{ Präfix-Modifikator "A" (Level: 3) — Leben }', l1, l2, '{ Suffix-Modifikator "B" (Level: 5) }', '+20% zu Feuerwiderstand'])), 2);
  assert.equal(n(gear('Körperrüstungen', b.d, ['+20% zu Kältewiderstand', '+20% zu Feuerwiderstand'])), 2);
});
test('Vergleich kennt die eigene Ausruestung: fehlende Widerstaende zaehlen mehr als solche ueber 75 %', () => {
  const T = (kind, cls, mods) => { const b = I.bases.filter(x => x.c === cls && x.l <= 40).pop(); return gear(kind, b.d, mods, { name: cls }); };
  const c = make('shadow-dagger', 45), fill = fire => { c.char().gear = {}; for (const [k, s] of [['Helme', 'Helmet'], ['Handschuhe', 'Gloves'], ['Stiefel', 'Boots'], ['Gürtel', 'Belt'], ['Amulette', 'Amulet'], ['Körperrüstungen', 'Body Armour']]) c.equip(T(k, s, [`+${fire}% zu Feuerwiderstand`, '+40 zu maximalem Leben'])); c.equip(ring(['+30 zu maximalem Leben'], 'Alt'), 'ring'); c.equip(ring(['+31 zu maximalem Leben'], 'Anderer'), 'ring2'); };
  const neu = ring(['+30% zu Feuerwiderstand', '+30 zu maximalem Leben'], 'Neu'); fill(2); const low = c.checkItem(neu); fill(30); const full = c.checkItem(neu);
  assert.ok(low.compare.delta > full.compare.delta + 5, `${low.compare.delta} ${full.compare.delta}`); assert.match(low.verdict, /klar besser/); assert.match(low.compare.why.notes[0], /^Mehr Feuerwiderstand, der fehlt dir: Deine Ausrüstung gibt dann 42 statt 12 %/); assert.match(full.compare.why.notes[0], /^Feuerwiderstand hast du schon genug/);
  const h = card(low); assert.doesNotMatch(h, /zerlegen, das bringt/, 'was besser ist, soll man nicht zerlegen'); assert.match(h, /Überleben etwa \+/); assert.match(h, /der fehlt dir/); const lose = ring(['+20 zu maximalem Leben'], 'Weg'); fill(2); c.equip(neu, 'ring'); c.equip(ring(['+30% zu Feuerwiderstand', '+32 zu maximalem Leben'], 'Dritter'), 'ring2'); const r = c.checkItem(lose); assert.match(r.verdict, /Behalte dein altes/, JSON.stringify(r.compare)); assert.match(r.compare.why.notes[0], /^Weniger Feuerwiderstand: Deine Ausrüstung gibt dann 42 statt 72 %/);
  c.setFree(); c.char().level = 45; const f = c.checkItem(lose); assert.equal(f.verdict, 'Behalte dein altes'); assert.ok(f.compare.why.line); const few = make('shadow-dagger', 45); few.equip(ring(['+30 zu maximalem Leben'], 'Alt'), 'ring'); few.equip(ring(['+31 zu maximalem Leben'], 'B'), 'ring2'); const q = few.checkItem(neu); assert.deepEqual(q.compare.why.notes, [], 'ohne gespeicherte Ausruestung keine Behauptung ueber fehlende Werte'); assert.ok(q.compare.delta > 0);
});
test('Zweite Waffe: der Unterschied gilt fuer beide zusammen', () => {
  const c = make('shadow-dagger', 22), twin = S.realDagger.replace(S.realDagger.split('\n')[2], 'Zwilling'), weak = S.realDagger.replace(S.realDagger.split('\n')[2], 'Schwach').replace('23-57', '4-9').replace('1-19', '1-2'); c.equip(weak, 'weapon'); const alone = c.checkItem(S.realDagger, {}).slotKey; assert.ok(alone);
  const I2 = c.items, d = c.builds.get('shadow-dagger'), a = I2.parse(S.realDagger), w = I2.parse(weak); assert.ok(I2.compare(a, w, d, 22, { other: I2.parse(twin) }).dmg < I2.compare(a, w, d, 22).dmg / 2);
});
test('Einzigartige Items: Hinweis auf Sondereffekte und wie gut die Zahlen gewuerfelt sind', () => {
  const g = I.general(I.parse(S.uniqueTalisman), 5, stock); assert.ok(g.tips.some(t => /Sondereffekt/.test(t))); assert.ok(!g.tips.some(t => /ausgereizt/.test(t)), 'ohne Bereiche im Text keine Aussage');
  const t = S.uniqueTalisman.replace('76% erhöhter', '76(60-80)% erhöhter').replace('+7 zu Stärke', '+7(5-9) zu Stärke'), r = I.general(I.parse(t), 5, stock); assert.ok(r.tips.some(x => /zu 65 % ausgereizt/.test(x)), r.tips.join('|'));
});
test('Gewuerfelte Items gehen als Text durch die ganze Kette und behalten ihre Note', () => {
  const canon = r => r.toLowerCase().replace(/\+#/g, '#'), back = new Map(); for (const s of I.stat.values()) if (!s.n && !back.has(canon(s.r))) back.set(canon(s.r), s); const c = make(null, 40); c.setFree(); let n = 0;
  for (const cls of ['Ring', 'Amulet', 'Belt', 'Wand', 'Quiver', 'Jewel']) for (const it of I.sample(cls, 42, 60)) {
    const mods = it.mods.filter(m => m.type !== 'implicit'), st = mods.map(m => back.get(canon(m.ref))); if (st.some((s, i) => !s || /bis #/.test(s.m) && !/^Fügt/.test(s.m) || mods[i].value < 0)) continue;
    const v = mods.map(m => Math.round(m.value * 100) / 100), T = gear('X', it.base.d, st.map((s, i) => s.m.replace(/#/g, () => v[i])), { name: `Nr ${n}` }), r = c.checkItem(T); n++;
    const want = score({ ...it, mods: mods.map((m, i) => ({ ...m, value: v[i] })) }, 40); assert.equal(r.all.level, 40); assert.ok(Math.abs(r.all.score - want) <= 1.1, `${cls} ${r.all.score} ${want}\n${T}\n${JSON.stringify(mods)}`); assert.ok(!/undefined|NaN|null|Infinity/.test(card(r, { full: true })));
  }
  assert.ok(n > 200, `${n} Items`);
});
test('Schnell genug fuer eine Taste im Spiel', () => {
  const c = make('shadow-dagger', 45); for (const k of ['realDagger', 'boots', 'ringAdvanced']) c.equip(S[k]); let worst = 0; for (const k in S) { const t = process.hrtime.bigint(); c.checkItem(S[k]); worst = Math.max(worst, Number(process.hrtime.bigint() - t) / 1e6); } assert.ok(worst < 400, `${worst.toFixed(0)} ms`);
});
