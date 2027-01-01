'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Core, slotOf } = require('../app/core');
const S = require('./samples');
const make = (build = 'shadow-trapper', level = 18) => { const c = new Core(null), b = c.builds.get(build); c.ensureChar('T', { cls: b.cls, level, quest: 4 }); c.state.active = 'T'; c.setBuild(build); return c; };
const core = make();

test('Waffe fuer den Build: stark gegen schwach', () => {
  const g = core.checkItem(S.goodTrap), w = core.checkItem(S.weakTrap);
  assert.ok('SA'.includes(g.grade), g.grade); assert.ok('DE'.includes(w.grade), w.grade); assert.ok(g.score - w.score > 40);
  assert.ok(Math.abs(g.dps.total - (41.5 + 8.5) * 1.89) < 1, String(g.dps.total));
});
test('Stiefel ohne Bewegungstempo sind schlechter', () => { const a = core.checkItem(S.boots), b = core.checkItem(S.bootsNoMs); assert.ok(a.score > b.score + 40); assert.ok(b.bad.concat(b.tips).some(x => /Bewegung/.test(x))); });
test('Erweitertes Format, englischer Client und Verderbtes', () => {
  const r = core.checkItem(S.ringAdvanced); assert.equal(r.slotKey, 'ring'); assert.equal(r.affix.count, 3); assert.equal(r.affix.prefix, 1);
  assert.equal(core.checkItem(S.englishBow).dps.total > 15, true);
  const a = core.checkItem(S.corrupted); assert.equal(a.slotKey, 'amulet'); assert.equal(a.base, 'Lapisamulett'); assert.ok(!a.tips.some(t => /Sphäre fügt/.test(t)), 'Verderbtes laesst sich nicht mehr veraendern');
});
test('Falsche Waffe wird nicht empfohlen', () => { const r = core.checkItem(S.englishBow); assert.equal(r.fits.ok, false); assert.ok(!/^Anziehen/.test(r.verdict), r.verdict); });
test('Unidentifiziert, Waehrung, Gemme, Unsinn', () => {
  assert.equal(core.checkItem(S.unid).unid, true); assert.equal(core.checkItem(S.currency).kind, 'other'); assert.ok(core.checkItem(S.currency).info.length > 10);
  const g = core.checkItem(S.gem); assert.equal(g.kind, 'gem'); assert.equal(g.gem.now, true);
  for (const x of ['', 'Hallo', 'a\n--------\nb', null, undefined, 'x'.repeat(50000), '--------\n'.repeat(500)]) assert.equal(core.checkItem(x).ok, false);
});
test('Vergleich mit dem getragenen Item', () => {
  const c = make(); c.equip(S.goodTrap); const r = c.checkItem(S.weakTrap); assert.ok(r.compare.delta < 0); assert.ok(r.versus.rows.length); assert.ok(!/^Anziehen/.test(r.verdict));
  const c2 = make(); c2.equip(S.weakTrap); const u = c2.checkItem(S.goodTrap); assert.ok(u.compare.delta > 0); assert.match(u.verdict, /^Anziehen|besser/i); assert.equal(c2.checkItem(S.weakTrap).equippedNow, true);
});
test('Windows-Zeilenenden machen keinen Unterschied', () => { for (const k of Object.keys(S)) assert.equal(core.checkItem(S[k].replace(/\n/g, '\r\n')).score, core.checkItem(S[k]).score, k); });
test('Jeder Build bewertet jede Probe ohne Fehler', () => { let c = null; for (const id of core.builds.keys()) { for (const l of [1, 18, 60, 100]) { if (!c) c = make(id, l); else { c.setBuild(id); c.char().level = l; } assert.equal(c.char().build, id); for (const k in S) { const r = c.checkItem(S[k]); if (r.score !== undefined && r.score !== null) assert.ok(r.score >= 0 && r.score <= 100, `${id} ${k} ${r.score}`); assert.ok(!/undefined|NaN/.test(JSON.stringify(r)), `${id} ${k}`); } } } });
const second = S.realDagger.replace(S.realDagger.split('\n')[2], 'Zweitklinge');
test('Zweiter Dolch: freier Platz zuerst, dann beide waehlbar, tauschen statt verdoppeln', () => {
  const c = make('shadow-dagger', 20), g = () => c.char().gear;
  assert.deepEqual(c.checkItem(S.realDagger).slots.map(s => [s.key, s.label]), [['weapon', 'Set 1: Waffe 1'], ['offhand', 'Set 1: Waffe 2'], ['weapon2', 'Set 2: Waffe 1'], ['offhand2', 'Set 2: Waffe 2']]); assert.equal(c.checkItem(S.realDagger).slotKey, 'weapon');
  assert.equal(c.equip(S.realDagger, 'weapon'), 'weapon'); const r = c.checkItem(second); assert.equal(r.slotKey, 'offhand'); assert.equal(r.compare, undefined); assert.ok(r.tips.some(t => /noch frei/.test(t)));
  assert.equal(c.equip(second, 'offhand'), 'offhand'); assert.deepEqual([g().weapon, g().offhand], [S.realDagger, second].map(t => c.items.parse(t).raw));
  const w = c.checkItem(second); assert.equal(w.equippedNow, true); assert.equal(w.slotKey, 'offhand'); assert.equal(c.checkItem(S.realDagger).slotKey, 'weapon');
  c.equip(second, 'weapon'); assert.deepEqual([g().weapon, g().offhand], [second, S.realDagger].map(t => c.items.parse(t).raw));
  assert.deepEqual(c.gear().filter(x => x.name).map(x => x.label), ['Set 1: Waffe 1', 'Set 1: Waffe 2']);
  delete g().offhand; c.equip(second, 'offhand'); assert.equal(g().weapon, undefined); assert.ok(g().offhand); // nur verschoben
});
test('Schwaecherer Platz wird verglichen, auch bei Ringen', () => {
  const c = make('shadow-dagger', 20), weak = S.realDagger.replace(S.realDagger.split('\n')[2], 'Schwach').replace(/(\d+)-(\d+)( \(augmented\))?(?=\s*$)/m, '1-2'), third = S.realDagger.replace(S.realDagger.split('\n')[2], 'Dritter');
  c.equip(S.realDagger, 'weapon'); c.equip(weak, 'offhand'); const s = n => c.gear().find(x => x.slot === n).score; assert.ok(s('offhand') < s('weapon'), `${s('offhand')} ${s('weapon')}`);
  const r = c.checkItem(third); assert.equal(r.slotKey, 'offhand'); assert.equal(r.compare.old.name, 'Schwach'); assert.ok(r.compare.delta > 0);
  const ring2 = S.ringAdvanced.replace(S.ringAdvanced.split('\n')[2], 'Anderer Ring'); assert.equal(c.equip(S.ringAdvanced, 'ring'), 'ring'); assert.equal(c.checkItem(ring2).slotKey, 'ring2'); c.equip(ring2); assert.ok(c.char().gear.ring && c.char().gear.ring2); assert.equal(c.checkItem(ring2).equippedNow, true);
});
test('Falle ist zweihaendig, ihr Dolch liegt in Set 2, Juwel ohne Platz', () => {
  const t = make('shadow-trapper', 20); t.equip(S.goodTrap); const d = t.checkItem(S.realDagger); assert.equal(d.slotKey, 'weapon2'); assert.equal(d.fits.ok, true); assert.equal(t.equip(S.goodTrap, 'offhand'), false); t.equip(S.realDagger); assert.ok(t.char().gear.weapon && t.char().gear.weapon2 && !t.char().gear.offhand);
  const k = make('shadow-dagger', 20); k.char().gear.weapon = S.englishBow; assert.equal(k.checkItem(S.realDagger).slotKey, 'weapon');
  for (const b of t.builds.values()) for (const cls of [...b.weapon, ...(b.offhand || []), ...(b.set2 || [])]) { const keys = t.slotsFor({ slot: slotOf(cls), cls }); assert.ok([2, 4].includes(keys.length), b.id + ' ' + cls); if ((b.offhand || []).includes(cls)) assert.ok(keys.includes('offhand'), b.id + ' ' + cls); if (b.weapon.includes('Trap')) assert.deepEqual([b.set2, b.offhand.includes('Dagger')], [['Dagger'], false], b.id); }
  assert.deepEqual(t.slotsFor({ slot: 'jewel', cls: 'Jewel' }), []);
});
test('Karte zeigt, ab wann man das Item tragen kann, und die Gegenstandsstufe', () => {
  const card = new Function(require('fs').readFileSync(require('path').join(__dirname, '../app/ui/itemcard.js'), 'utf8') + "; const f = itemCard; return (r, o) => (o ? f(r, o) : f(r) + f(r, { tab: 'compare' }));")(), c = make('shadow-dagger', 21);
  const r = c.checkItem(S.realBow); assert.deepEqual([r.req, r.ilvl, r.level], [22, 28, 21]);
  const h = card(r), sub = h.match(/<span class="sub dots">(.*?)<\/div>/s)[1]; assert.match(sub, /<i>Kompositbogen<\/i> <i>Bogen<\/i> <i class="late">Erfordert Stufe 22 \(du bist 21\)<\/i>/); assert.match(h.replace(/<[^>]+>/g, ' '), /Gegenstandsstufe\s+28/);
  c.char().level = 22; assert.match(card(c.checkItem(S.realBow)), /Erfordert Stufe 22</); assert.ok(!/undefined|null/.test(card(c.checkItem(S.englishBow))));
});
const card = new Function(require('fs').readFileSync(require('path').join(__dirname, '../app/ui/itemcard.js'), 'utf8') + "; const f = itemCard; return (r, o) => (o ? f(r, o) : f(r) + f(r, { tab: 'compare' }));")();
test('Allgemeine Note: haengt nur am Item und an der Stufe, nie am Build', () => {
  const c = make('shadow-dagger', 22), all = {}; for (const k in S) { const r = c.checkItem(S[k]); if (r.kind === 'gear') all[k] = [r.all.grade, r.all.score]; }
  for (const id of ['shadow-trapper', 'titan-slam', ...[...c.builds.keys()].filter((_, i) => i % 9 === 0)]) { if (!c.builds.has(id)) continue; c.setBuild(id); for (const k in all) { const r = c.checkItem(S[k]); assert.deepEqual([r.all.grade, r.all.score], all[k], id + ' ' + k); const h = card(r); assert.ok(!/Nicht für deinen Build|passt nicht zu/.test(h), id + ' ' + k); assert.ok(!/undefined|NaN|null/.test(h), id + ' ' + k); } }
  c.setBuild('shadow-dagger'); assert.ok('SAB'.includes(all.realBow[0])); assert.ok('DE'.includes(all.weakTrap[0])); assert.ok('SAB'.includes(all.goodTrap[0])); assert.ok(all.boots[1] > all.bootsNoMs[1] + 40);
  const r = c.checkItem(S.realBow); assert.equal(r.compare, undefined); assert.match(card(r), /(Gute|Starke) Waffe/); assert.match(card(r), /Dein Build spielt mit: Dolch/); assert.ok(!/Für dich/.test(card(r)));
  c.char().build = null; const n = c.checkItem(S.realBow); assert.equal(n.all.grade, all.realBow[0]); assert.match(card(n), /Ohne Build bewertet/);
});
test('Karte zeigt jeden Wert des Items, aber nicht die Geschichte', () => {
  const c = make('shadow-dagger', 22), r = c.checkItem(S.uniqueTalisman), h = card(r);
  const read = h.replace(/<[^>]+>/g, ''); for (const x of ['21 bis 36', '11.00%', '1.38', 'Stufe 5 Blutiges Gelage', '76% erhöhter physischer Schaden', '10% erhöhte Angriffsgeschwindigkeit', '+7 zu Stärke', 'Blutung zuzufügen', 'Je 5 Wut', 'Erfordert Stufe 5']) assert.ok(read.includes(x), x);
  assert.ok(!/Geschichte/.test(h)); assert.equal(r.all.rows.length, 5); assert.ok(!/augmented|\(fire\)|\(lightning\)/.test(h + card(c.checkItem(S.realBow)))); assert.match(card(c.checkItem(S.realBow)), /10 bis 13 Feuer, 2 bis 23 Blitz/);
  assert.ok(r.all.tips.some(t => /^Auf Stufe 5 ist das eine .*Waffe \(Note [SAB]\)/.test(t)), r.all.tips.join('|'));
  for (const k in S) { const x = c.checkItem(S[k]); if (x.kind === 'gear' && !x.unid) { const it = c.items.parse(S[k]); for (const m of it.mods) assert.ok(x.all.rows.some(y => y.text === m.text), k + ' ' + m.text); } }
});
test('Jede Waffenart bekommt eine allgemeine Note, auch ohne passenden Build', () => {
  const c = make('shadow-dagger', 30); for (const cls of new Set(c.items.bases.filter(b => slotOf(b.c)).map(b => b.c))) {
    const b = c.items.bases.filter(x => x.c === cls && x.l <= 30).pop(); if (!b) continue; const T = `Gegenstandsklasse: X\nSeltenheit: Normal\n${b.d}\n--------\n${b.w ? `Physischer Schaden: ${b.w[0]}-${b.w[1]}\nAngriffe pro Sekunde: ${b.w[2]}\n--------\n` : ''}Gegenstandsstufe: 30`;
    const r = c.checkItem(T); assert.equal(r.kind, 'gear', cls); assert.ok('SABCDE'.includes(r.all.grade), cls + ' ' + r.all.grade); }
});
test('Vergleich: neues Item neben dem getragenen, mit allen Werten', () => {
  const c = make('shadow-dagger', 22), row = (r, k) => r.versus.rows.find(x => x.k === k);
  assert.equal(c.checkItem(S.realDagger).versus, null, 'nichts gespeichert, nichts zu vergleichen');
  c.equip(S.realDagger, 'weapon'); assert.equal(c.checkItem(S.realDagger).versus, null, 'nicht mit sich selbst');
  const two = S.realDagger.replace(S.realDagger.split('\n')[2], 'Zweitklinge').replace('23-57', '13-37'); c.equip(two, 'offhand');
  for (const k of ['uniqueTalisman', 'realBow']) { // auch Waffen, die der Build nicht nutzt
    const r = c.checkItem(S[k]), d = row(r, 'Schaden pro Sekunde'); assert.deepEqual(r.versus.cols.map(x => x.slot), ['weapon', 'offhand']); assert.equal(d.s[1], '95'); assert.deepEqual(d.best, [false, true, false]); assert.equal(d.s.length, 3);
    const h = card(r); assert.match(h, /Vergleich mit dem, was du trägst/); assert.match(h, /Waffe 1/); assert.match(h, /Waffe 2/); assert.ok(!/undefined|NaN|null/.test(h)); for (const x of ['Schaden pro Sekunde</td>', 'Kritische Trefferchance', 'Angriffe pro Sekunde', 'Physischer Schaden<']) assert.equal(h.split(x).length, 2, `${x} genau einmal`); }
  const r = c.checkItem(S.uniqueTalisman); assert.equal(row(r, 'Physischer Schaden %'), undefined); assert.equal(row(r, 'Angriffstempo'), undefined, 'steckt schon in Angriffe pro Sekunde'); assert.deepEqual(row(r, 'Stärke').s, ['7', '–', '–']);
  c.char().build = null; assert.equal(c.checkItem(S.uniqueTalisman).versus.cols.length, 2, 'auch ohne Build'); assert.equal(c.checkItem(S.unid).versus, null);
});
test('Vergleich: Widerstaende aufgeteilt, Unterschied und verlorene Effekte', () => {
  const T = (n, rar, m) => `Gegenstandsklasse: Ringe\nSeltenheit: ${rar}\n${n}\nEisenring\n--------\nGegenstandsstufe: 20\n--------\n${m.join('\n')}`;
  const c = make('shadow-dagger', 22), effect = '25% Chance, Gegner bei Treffer für 4 Sekunden einzuschüchtern'; c.equip(T('Alt', 'Einzigartig', ['+20% zu Feuerwiderstand', '+30 zu maximalem Leben', effect]), 'ring');
  const r = c.checkItem(T('Neu', 'Selten', ['+9% zu allen Elementarwiderständen', '+30 zu maximalem Leben', '+1 zur Stufe aller Fallen-Fertigkeiten'])), row = k => r.versus.rows.find(x => x.k === k);
  assert.deepEqual([row('Feuerwiderstand').s, row('Feuerwiderstand').d, row('Feuerwiderstand').best], [['9%', '20%'], -11, [false, true]]); assert.equal(row('Kältewiderstand').d, 9); assert.deepEqual([row('Leben').d, row('Leben').best], [0, [false, false]]); assert.deepEqual(row('Stufe aller Fallen-Fertigkeiten').s, ['1', '–']);
  assert.deepEqual(r.versus.lost, [[effect]]); const h = card(r); assert.match(h, /Nur auf deinem:/); assert.match(h, /−11%/); assert.match(h, /\+9%/); assert.match(h, /Gleich: [^<]*Kritische|Gleich: /); assert.doesNotMatch(h, />=</, 'gleiche Werte stehen in einer Zeile, nicht in der Tabelle');
  for (const k in S) { const x = make('shadow-dagger', 22); if (!x.items.parse(S[k])?.slot) continue; for (const j in S) { if (!x.items.parse(S[j])?.slot) continue; x.char().gear = {}; x.char().gear[x.items.parse(S[k]).slot] = S[k]; const y = x.checkItem(S[j]); assert.ok(!/undefined|NaN|null|\[object/.test(card(y)), k + ' ' + j); } }
});
test('Item, das man gerade nicht benutzen kann, wird trotzdem ganz gelesen', () => {
  const c = make('shadow-dagger', 22), lines = S.unusableTrap.split('\n'), plain = [...lines.slice(0, 2), ...lines.slice(4)].join('\n'), r = c.checkItem(S.unusableTrap), p = c.checkItem(plain);
  assert.deepEqual([r.kind, r.name, r.base, r.clsDe, r.req], ['gear', 'Adler-Werkzeug', 'Urnenfalle', 'Falle', 16]); assert.deepEqual([r.all.grade, r.all.score, r.all.rows.length], [p.all.grade, p.all.score, 7]); assert.deepEqual([r.nouse, p.nouse], [true, false]);
  const h = card(r).replace(/<[^>]+>/g, ''); for (const x of ['Schrapnellfalle', 'Stufe 7 Giftausstoß', '25 bis 43', '10% vergrößerter Lichtradius', 'gerade nicht benutzen', 'Stufe 16, 19 Ges, 19 Int']) assert.ok(h.includes(x), x); assert.ok(!/unmet/.test(h)); assert.match(card(p), /Erfordert/);
  for (const n of ['You cannot use this item. Its stats will be ignored', 'Ihr könnt diesen Gegenstand nicht benutzen']) assert.equal(c.checkItem(S.unusableTrap.replace(lines[2], n)).name, 'Adler-Werkzeug', n);
  for (const k in S) if (k !== 'unusableTrap') { const l = S[k].split('\n'), a = c.checkItem([...l.slice(0, 2), lines[2], '--------', ...l.slice(2)].join('\n')), b = c.checkItem(S[k]); assert.deepEqual([a.name, a.kind, a.score], [b.name, b.kind, b.score], k); }
});
test('Zweites Waffenset: jede Waffe laesst sich speichern und wird mit dem richtigen Set verglichen', () => {
  const c = make('shadow-dagger', 22), g = () => c.char().gear, trap = S.goodTrap, neu = S.unusableTrap; c.equip(S.realDagger); c.equip(second);
  assert.deepEqual(Object.keys(g()), ['weapon', 'offhand']); const a = c.checkItem(trap); assert.deepEqual(a.slots.map(s => [s.key, s.set, s.short]), [['weapon', 1, 'Waffe'], ['weapon2', 2, 'Waffe']]); assert.equal(a.slotKey, 'weapon2'); assert.equal(a.versus.set, 1, 'Set 2 ist leer, also gegen Set 1'); assert.equal(a.sets, null);
  const w = new Function(require('fs').readFileSync(require('path').join(__dirname, '../app/ui/itemcard.js'), 'utf8') + '; return wearButtons;')(); assert.match(w(a), /data-wear="weapon2"/); assert.match(w(a), /Set 2/);
  assert.equal(c.equip(trap), 'weapon2'); assert.ok(g().weapon && g().offhand && g().weapon2); assert.equal(c.checkItem(trap).equippedNow, true); assert.match(card(c.checkItem(trap)), /Gespeichert als getragen:<\/b> Set 2: Waffe/); assert.match(w(c.checkItem(trap)), /Trage ich nicht/);
  const r = c.checkItem(neu); assert.equal(r.versus.set, 2); assert.deepEqual(r.versus.cols.map(x => x.name), [c.items.parse(trap).name]); assert.deepEqual(r.sets.map(x => [x.set, x.cols.length]), [[1, 2], [2, 1]]); assert.equal(r.also.where, 'dein Set 2'); assert.ok(r.also.verdict);
  const h = card(r); assert.match(h, /Für dein Set 2:/); assert.match(h, /data-vs="0"/); assert.match(card({ ...r, versus: r.sets[0] }), /Waffe 2/); assert.ok(!/undefined|NaN|null|\[object/.test(h));
  const d = c.checkItem(S.realDagger.replace(S.realDagger.split('\n')[2], 'Dritter')); assert.equal(d.versus.set, 1); assert.ok(['weapon', 'offhand'].includes(d.slotKey));
  assert.equal(c.equip(S.realDagger, 'offhand2'), 'offhand2'); assert.equal(g().weapon, undefined, 'verschoben, nicht verdoppelt'); assert.equal(c.equip(S.realBow, 'weapon'), 'weapon'); assert.equal(c.equip(S.realDagger, 'weapon'), 'weapon'); assert.equal(g().offhand2, undefined, 'Bogen passt nicht in die zweite Hand');
  assert.deepEqual(c.gear().slice(0, 4).map(x => x.slot), ['weapon', 'offhand', 'weapon2', 'offhand2']); assert.equal(c.gear().find(x => x.slot === 'weapon2').label, 'Set 2: Waffe');
});
test('Gespeicherte Falle in Set 1 wird mit der Falle in Set 2 verglichen und umgekehrt', () => {
  const c = make('shadow-dagger', 26); c.equip(S.goodTrap, 'weapon'); c.equip(S.unusableTrap, 'weapon2'); c.char().gear.offhand = S.realDagger; // so gespeichert von Versionen vor 1.22.1
  const a = c.checkItem(S.goodTrap), b = c.checkItem(S.unusableTrap); assert.equal(a.equippedNow, true); assert.equal(a.versus.set, 2); assert.deepEqual(a.versus.cols.map(x => x.name), ['Adler-Werkzeug']); assert.equal(b.versus.set, 1); assert.equal(b.versus.cols.length, 2);
  const h = card(a); assert.match(h, /Vergleich mit dem anderen/); assert.match(h, /Waffenset 2/); assert.match(h, /<th>Dieses<\/th><th>Anderes<\/th>/); assert.ok(!/undefined|NaN|null/.test(h + card(b)));
  const r = make('shadow-dagger', 26), ring2 = S.ringAdvanced.replace(S.ringAdvanced.split('\n')[2], 'Anderer Ring'); r.equip(S.ringAdvanced, 'ring'); assert.equal(r.checkItem(S.ringAdvanced).versus, null); r.equip(ring2, 'ring2'); assert.deepEqual(r.checkItem(S.ringAdvanced).versus.cols.map(x => x.name), ['Anderer Ring']);
});
test('Verlangter Preis beim Haendler ist kein Wert vom Item', () => {
  const c = make('shadow-dagger', 71), P = x => c.items.parse(x), bare = S.shopSword.replace(/\n-+\nHinweis.*$/, ''), a = P(S.shopSword), b = P(bare); assert.deepEqual(a.mods, b.mods); assert.equal(a.mods.filter(m => !m.ref).length, 0);
  assert.deepEqual(a.asked, { n: 1, unit: 'chaos' }); assert.equal(b.asked, undefined); const ask = t => P(`${bare}\n--------\n${t}`).asked;
  assert.deepEqual([ask('Note: ~price 1/2 divine'), ask('Hinweis: ~b/o 2,5 exalted'), ask('Hinweis: ~price 7 exa')], [{ n: 0.5, unit: 'div' }, { n: 2.5, unit: 'ex' }, { n: 7, unit: 'ex' }]);
  for (const t of ['Hinweis: ~b/o 3 alch', 'Hinweis: nur tauschen 5', 'Hinweis: ~b/o 0 chaos', 'Hinweis: ~b/o 1/0 chaos']) { assert.equal(ask(t), null, t); assert.equal(P(`${bare}\n--------\n${t}`).mods.length, b.mods.length, t); }
  const g = t => c.items.general(P(t), 71, c.stock), x = g(S.shopSword), y = g(bare); assert.deepEqual([x.score, x.tips, x.affix], [y.score, y.tips, y.affix]); assert.ok(!x.tips.some(t => /kenne ich nicht/.test(t))); assert.equal(Math.round(x.dps.total), 330);
});
test('Vergleich: was sinken soll, heisst "Verringerte", und mehr davon ist besser', () => {
  const V = (a, b) => { const c = make('shadow-dagger', 71), I = c.items; return I.versus(I.parse(a), [I.parse(b)]); }, name = t => t.replace('Widersacher-Durst', 'Anderes'), less = name(S.shopSword).replace('35% verringerte Attributanforderungen', '20% verringerte Attributanforderungen'), more = name(S.shopSword).replace('35% verringerte', '20% erhöhte');
  const row = v => v.rows.filter(x => /ttributanforderungen/.test(x.k)).map(x => [x.k, ...x.s, x.d]); assert.deepEqual(row(V(S.shopSword, less)), [['Verringerte Attributanforderungen', '35%', '20%', 15]]); assert.deepEqual(row(V(S.shopSword, more)), [['Verringerte Attributanforderungen', '35%', '-20%', 55]]); assert.deepEqual(row(V(S.shopSword, S.realDagger)), [['Verringerte Attributanforderungen', '35%', '–', 35]]);
  const plus = name(S.shopSword).replace('\n--------\nHinweis', '\nMit dieser Waffe verursachte Aufspießungen sind elektrisiert\n--------\nHinweis'), c = make('shadow-dagger', 71), I = c.items; if (!I.parse(plus).mods.some(m => /elektrisiert/.test(m.text))) return; // Satz nicht in der Liste
  const say = ['Mit dieser Waffe verursachte Aufspießungen sind elektrisiert (Suffix, Level 1)']; assert.deepEqual(V(plus, S.shopSword).gain, say); assert.deepEqual(V(S.shopSword, plus).gain, []); assert.deepEqual(V(S.shopSword, plus).lost, [say]);
  c.setFree(); c.equip(S.shopSword, 'weapon'); assert.match(card(c.checkItem(plus)), /Nur auf dem neuen:<\/span> Mit dieser Waffe/);
});
test('Vergleich: Praefix, Suffix und Level stehen bei beiden Items', () => {
  const c = make('shadow-dagger', 71), other = S.shopSword.replace('Widersacher-Durst', 'Anderes').replace(/\n-+\nHinweis.*$/, '').replace('22(20-22)% erhöhte', '9(8-10)% erhöhte').replace('"des Könnens" (Level: 2)', '"der Eile" (Level: 7)').replace(/\{ Präfix-Modifikator "Lodernder".*\n.*\n/, ''); c.setFree(); c.equip(other, 'weapon');
  const r = c.checkItem(S.shopSword), at = k => { const x = r.versus.rows.find(y => y.k === k && y.side); return x && [x.side, ...x.s, ...x.lv.map(l => l?.join('+') || null)]; };
  assert.deepEqual(at('Angriffsgeschwindigkeit'), ['suffix', '22%', '9%', '2', '7']); assert.deepEqual(at('Erhöhter physischer Schaden'), ['prefix', '70%', '70%', '6+6', '6+6']); assert.deepEqual(at('Feuerschaden'), ['prefix', '33 bis 47', '–', '5', null]); assert.deepEqual(at('Treffgenauigkeit').slice(0, 1), ['prefix']);
  assert.ok(r.versus.rows.filter(x => /^(Schaden pro Sekunde|davon|Angriffe pro)/.test(x.k)).every(x => !x.side && x.lv.every(l => !l)), 'Gesamtwerte haben kein Level'); const h = card(r); assert.match(h, /class="gh"><td colspan="4">Präfix<[^]*class="gh"><td colspan="4">Suffix</); assert.match(h, /22%<small class="hi">Level 2<\/small><\/td><td class="num ">9%<small>Level 7<\/small>/); assert.doesNotMatch(h, /undefined|NaN|null/);
  const b = make('shadow-dagger', 20); b.equip(S.boots); const v = b.checkItem(S.boots.replace(S.boots.split('\n')[2], 'Neue')).versus; assert.ok(v.rows.some(x => x.side === 'prefix') && v.rows.some(x => x.side === 'suffix'), 'auch aus einfachem Text ohne Kopfzeilen');
});
test('Rat fuer Items, die man erst spaeter tragen kann, sagt auch, ob sie besser sind', () => {
  const c = make('shadow-dagger', 71), I = c.items, it = { ...I.parse(S.shopSword) }, d = (delta, later = null, special = false) => I.advice(it, 69, 71, { delta, later, special });
  assert.deepEqual([d(10), d(4), d(-5, 9), d(0), d(-20)], ['Aufheben: ab Stufe 73 klar besser als deins', 'Aufheben: ab Stufe 73 etwas besser als deins', 'Aufheben: ab Stufe 73, erst verbessern, dann ist es besser', 'Ab Stufe 73 nur etwa gleich gut wie deins', 'Behalte dein altes, auch ab Stufe 73']); assert.match(d(10, null, true), /ohne Sondereffekte gerechnet/);
  assert.deepEqual([69, 40, 10].map(s => I.advice(it, s, 71)), ['Aufheben: ab Stufe 73 tragbar', 'Geht als Übergang, aber erst ab Stufe 73', 'Nicht aufheben: erst ab Stufe 73 tragbar und dann schwach']); assert.equal(I.advice(it, 69, 73), 'Anziehen');
  c.setFree(); c.equip(S.shopSword, 'weapon'); const weak = S.shopSword.replace('Widersacher-Durst', 'Schwach').replace('138-323', '90-210').replace('46(40-49)%', '5%'); assert.match(c.checkItem(weak).verdict, /^Behalte dein altes, auch ab Stufe 73/);
});
test('Zweihandwaffe nimmt beide Haende: die andere Waffe weicht und kommt wieder', () => {
  const c = make('shadow-dagger', 71), g = () => { const { weapon = null, offhand = null } = c.char().gear; return [weapon, offhand]; }, [a, b, two] = [S.lateDagger, S.lateDagger2, S.shopSword]; c.equip(a, 'weapon'); c.equip(b, 'offhand'); assert.deepEqual(g(), [a, b]);
  c.equip(two, 'weapon'); assert.deepEqual(g(), [two, null]); assert.equal(c.checkItem(S.shopSword.replace('Widersacher-Durst', 'Neu')).versus.cols.length, 1, 'verglichen wird nur noch mit dem Schwert'); assert.equal(c.unequip('weapon'), 'Tortur-Biss'); assert.deepEqual(g(), [a, b], 'beide Dolche sind wieder da');
  c.equip(two, 'weapon'); c.undoEquip(); assert.deepEqual(g(), [a, b]); c.equip(two, 'weapon'); c.equip(b, 'offhand'); assert.deepEqual(g(), [null, b], 'Dolch in die zweite Hand: das Schwert weicht'); c.equip(a, 'weapon'); assert.deepEqual(g(), [a, b]);
  c.equip(two, 'weapon'); c.equip(two, 'weapon2'); assert.deepEqual([...g(), c.char().gear.weapon2], [a, b, two], 'ins andere Set verschoben: Set 1 ist wie vorher');
  const giant = Object.keys(c.tree.nodes).find(id => c.tree.nodes[id].n === "Giant's Blood"); assert.ok(giant); c.char().gear = { weapon: a, offhand: b }; c.char().taken = [+giant]; c.equip(two, 'weapon'); assert.deepEqual(g(), [two, b], 'mit "Blut des Riesen" geht beides'); c.char().taken = [];
  const quiver = c.items.bases.find(x => x.c === 'Quiver' && x.l < 60), pf = `Gegenstandsklasse: Köcher\nSeltenheit: Selten\nTestköcher\n${quiver.d}\n--------\nGegenstandsstufe: 70\n--------\n+50 zu maximalem Leben`; c.char().gear = { offhand: pf }; c.equip(S.realBow, 'weapon'); assert.deepEqual(g(), [S.realBow, pf], 'Bogen und Koecher gehoeren zusammen'); c.equip(two, 'weapon'); assert.deepEqual(g(), [two, null]);
});
test('Falsch gespeichert: rueckgaengig, nicht getragen, ins andere Set verschieben', () => {
  const c = make('shadow-dagger', 26), g = () => c.char().gear, start = () => { c.char().gear = { weapon: S.realDagger, offhand: second, weapon2: S.unusableTrap }; c.char().before = {}; };
  start(); c.equip(S.goodTrap, 'weapon'); assert.equal(c.undoEquip(), true); assert.deepEqual(g(), { weapon: S.realDagger, offhand: second, weapon2: S.unusableTrap }); assert.equal(c.undoEquip(), false, 'nur einmal');
  c.equip(S.goodTrap, 'weapon'); c.equip(S.boots); assert.equal(c.unequip('weapon'), c.items.parse(S.realDagger).name); assert.equal(g().weapon, S.realDagger, 'der Dolch ist wieder da'); assert.equal(c.unequip('weapon'), null); assert.equal(g().weapon, undefined);
  start(); c.equip(S.goodTrap, 'weapon'); c.equip(S.goodTrap, 'weapon2'); assert.deepEqual([g().weapon, g().offhand, g().weapon2], [S.realDagger, second, S.goodTrap], 'verschoben, Dolch zurueck, nichts vertauscht'); assert.equal(c.unequip('weapon2'), 'Adler-Werkzeug');
  start(); c.equip(second, 'weapon'); assert.deepEqual([g().weapon, g().offhand], [second, S.realDagger]); c.undoEquip(); assert.deepEqual([g().weapon, g().offhand], [S.realDagger, second], 'auch ein Tausch laesst sich zuruecknehmen');
});
test('Ohne Build spielen: Note, Vergleich, Rat und Speichern gehen, Punkte und Ausruestung bleiben', () => {
  const buttons = new Function(require('fs').readFileSync(require('path').join(__dirname, '../app/ui/itemcard.js'), 'utf8') + '; return wearButtons;')();
  const c = make('shadow-dagger', 22), g = () => c.char().gear; c.equip(S.realDagger); c.setTaken(c.route().slice(0, 8)); const taken = [...c.char().taken], before = {}; for (const k in S) before[k] = c.checkItem(S[k]).all;
  c.setFree(); assert.deepEqual([c.char().build, c.char().free, c.char().last], [null, true, 'shadow-dagger']); assert.deepEqual(c.char().taken, taken); assert.equal(g().weapon, S.realDagger);
  for (const k in S) { const r = c.checkItem(S[k]), h = card(r); assert.deepEqual(r.all, before[k], `${k}: allgemeine Note bleibt gleich`); assert.ok(!/undefined|NaN|null|\[object|[Bb]uild/.test(h), `${k}: ${h.match(/.{30}(undefined|NaN|null|[Bb]uild).{20}/)?.[0]}`); if (r.kind === 'gear' && !r.unid) { assert.ok(r.verdict, k); assert.match(h, /Für dich:|Gespeichert als getragen/); assert.match(buttons(r), /data-wear/); } }
  const weak = S.realDagger.replace(S.realDagger.split('\n')[2], 'Schwach').replace('23-57', '4-9').replace('1-19', '1-2'); assert.equal(c.checkItem(weak).slotKey, 'offhand'); c.equip(weak); const third = S.realDagger.replace(S.realDagger.split('\n')[2], 'Dritter'), t = c.checkItem(third);
  assert.deepEqual([t.slotKey, t.compare.old.name, t.verdict], ['offhand', 'Schwach', 'Anziehen, klar besser']); assert.equal(c.checkItem(weak).equippedNow, true); assert.match(c.checkItem(S.uniqueTalisman).verdict, /^Andere Waffenart als deine \(Dolch\)/);
  c.char().level = 10; assert.match(c.checkItem(S.realBow).verdict, /^Andere Waffenart als deine \(Dolch\), braucht beide Hände, erst ab Stufe 22 tragbar\. Lohnt sich nur/, 'kein "Aufheben" fuer eine Waffe, die er nicht spielt'); c.char().level = 22;
  const o = c.overlay(); assert.deepEqual([o.ready, o.free, o.next.length], [true, true, 0]); assert.ok(Array.isArray(o.here) && Array.isArray(o.missed)); assert.equal(c.takeNext(), null); assert.deepEqual(c.route(), []); assert.ok(c.view().gear.find(x => x.slot === 'weapon').grade); assert.equal(typeof c.view().gear.find(x => x.slot === 'offhand').score, 'number');
  c.setBuild(c.char().last); assert.equal(c.char().free, false); assert.equal(c.overlay().free, undefined); assert.ok(c.overlay().next.length); assert.deepEqual([...c.char().taken].sort(), taken.sort());
  const n = make('shadow-dagger', 5); n.char().build = null; n.char().free = false; assert.equal(n.overlay().ready, false, 'noch nichts gewaehlt ist nicht dasselbe wie ohne Build');
});
test('Skill-Karte ohne Build nennt keine Rolle im Build, unbekannte Gemmen zeigen den Text aus dem Spiel', () => {
  const c = make('shadow-dagger', 22), gem = n => c.checkItem(`Gegenstandsklasse: Fertigkeitengemmen\nSeltenheit: Gemme\n${n}\n--------\nZauber, Wirkungsbereich\nStufe: 5\n--------\nErfordert: Stufe 6, 12 Ges.\n--------\nEin Satz aus dem Spiel.\nNoch einer.\n--------\nFügt 5 Schaden hinzu`), gems = [...c.gem.values()];
  c.setFree(); let own = 0;
  for (const g of gems) { const r = gem(g.d); if (r.kind !== 'gem' || !r.gem) continue; assert.doesNotMatch(r.gem.info, /[Dd]ein (Haupt|Boss|Gruppen|Auslöser|Schaden|Gift)|das ist (dein|Boss)|Ersetzt die|beim Leveln/, g.n); if (r.gem.info === 'Ein Satz aus dem Spiel. Noch einer.') own++; assert.doesNotMatch(card(r), /undefined|null|[Bb]uild/); }
  assert.ok(own > 500, `${own} Gemmen mit Spieltext`); c.setBuild('shadow-trapper'); assert.match(gem('Erschütternde Falle').gem.info, /^Dein Hauptschaden/);
});
test('Karte sagt nichts doppelt, Preisfeld nur, wo es eine Suche gibt', () => {
  const c = make('shadow-dagger', 18), low = c.checkItem(S.weakTrap), html = k => card(c.checkItem(S[k]));
  assert.doesNotMatch(html('boots'), /hoher Wurf/); assert.match(html('boots'), /Stell es ein für/); assert.match(html('weakTrap'), /Noch kein Preis/); assert.match(html('uniqueTalisman'), /Angebote suchen/);
  assert.ok(!'SAB'.includes(low.all.grade)); for (const k of ['unid', 'currency', 'gem']) assert.doesNotMatch(html(k), /Noch kein Preis|Angebote suchen/, k);
  for (const k of Object.keys(S)) assert.doesNotMatch(html(k), /Spitzenwert|bringt wenig|>stark<|>mittel<|>niedrig<|\bP\d\b|\bS\d\b/, `${k}: nur Woerter aus dem Spiel`);
  for (const k of Object.keys(S)) { const a = c.checkItem(S[k]).all; for (const n of a?.named || []) assert.ok(a.rows.some(r => n.startsWith(r.label || n)), `${k}: ${n} steht in der Liste`); }
});
test('Amulett: richtige Woerter, ein Wert aus Praefix und Suffix, und wer davon schlechter wird', () => {
  const I = core.items, v = I.versus(I.parse(S.lifeAmulet), [I.parse(S.trapAmulet)]), k = v.rows.map(r => r.k); assert.ok(k.includes('Energieschild') && k.includes('Leben'), k.join()); assert.ok(!k.some(x => /^Maximale[mn] /.test(x)), k.join());
  const r = v.rows.find(x => x.k === 'Seltenheit gefundener Gegenstände'); assert.equal(r.side, 'both'); assert.deepEqual(r.lv, [null, [1, 1]]);
  const c = new Core(null); c.ensureChar('A', { cls: 'Shadow', level: 72 }); c.state.active = 'A'; const gear = c.char().gear, say = () => c.checkItem(S.lifeAmulet); gear.weapon = S.realDagger; gear.amulet = S.trapAmulet;
  const one = say(); assert.match(one.verdict, /besser/i); assert.ok(!one.compare.why.notes.some(x => /Waffenset 2/.test(x)), 'nur Dolche: kein Hinweis');
  gear.weapon2 = S.goodTrap; c.char().last = 'shadow-dagger'; const two = say(); assert.match(two.compare.why.notes[0], /^Mit Falle \(Waffenset 2\) wird dein Schaden kleiner: etwa −\d+\s%\.$/); assert.equal(two.verdict, 'Besser mit Dolch, schlechter mit Falle'); delete c.char().last; const three = say(); assert.equal(three.verdict, two.verdict); assert.ok(three.compare.dmg >= 0 && three.compare.delta >= 3, 'die Zahlen gelten fuer den Dolch, nicht fuer die Mischung');
  gear.weapon = S.goodTrap; gear.weapon2 = null; assert.doesNotMatch(JSON.stringify(say()), /Waffenset 2\)/);
});
