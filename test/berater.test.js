'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Core } = require('../app/core');
const { mainSkills } = require('../app/engine/generator');
const { rawFit, norm, ascWithNodes } = require('../app/engine/fit');
const { ASC, HELPER, KIND_OF } = require('../app/engine/advisor');
const fit = require('../app/data/fit.json');
const core = new Core(null), A = core.advisor, G = new Map(core.data.gems.map(g => [g.n, g])), CL = core.data.tree.classes;
const dice = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

test('Vorab gerechnete Werte sind vollstaendig und aktuell', () => {
  const names = mainSkills(core.data.gems).map(g => g.n); assert.deepEqual(Object.keys(fit).sort(), names.sort());
  for (const n of names) assert.equal(Object.keys(fit[n].c).length, CL.length);
  for (const n of ['Lightning Arrow', 'Earthquake']) assert.deepEqual(norm(rawFit(core.tree, core.data.gems, n, CL)), fit[n], n + ': bitte node tools/build_fit.js starten');
});
test('Jede Aszendenz mit Knoten ist beschrieben, Hilfs-Skills gibt es wirklich', () => {
  for (const c of CL) assert.deepEqual(ascWithNodes(core.tree, c.n).map(a => a.id), A.cls(c.n).asc.map(a => a.id));
  for (const n of HELPER) assert.ok(A.by.has(n), n); assert.equal(Object.keys(ASC).length, 26);
  for (const b of core.builds.values()) assert.ok(KIND_OF[b.kind], b.id);
});
test('Einschaetzung: Passendes ist gut, Unpassendes schwierig', () => {
  const g = (cls, asc, skill) => A.advise({ cls, asc, skill });
  assert.equal(g('Shadow', 'Shadow2', 'Freezing Trap').grade, 'sehr gut'); assert.equal(g('Ranger', 'Ranger1', 'Lightning Arrow').grade, 'sehr gut'); assert.equal(g('Warrior', 'Warrior1', 'Earthquake').grade, 'sehr gut');
  const bad = g('Warrior', 'Warrior1', 'Spark'); assert.equal(bad.grade, 'schwierig'); assert.ok(bad.betterCls); assert.ok(bad.why.some(w => w[0] < 0 && /Intelligenz/.test(w[1])));
  assert.equal(g('Shadow', 'Shadow1', 'Freezing Trap').betterAsc.id, 'Shadow2'); assert.ok(g('Witch', 'Witch3', 'Contagion').why.some(w => /Hilfs-Skill/.test(w[1])));
  for (const c of CL) for (const s of A.skills) { const a = A.advise({ cls: c.n, skill: s.n }); assert.ok(a.score >= 5 && a.score <= 100 && a.why.length >= 4); assert.ok(!/undefined|NaN|\{/.test(JSON.stringify(a.why)), s.n); }
});
test('Empfehlungen: jede Klasse bekommt genug, das Beste zuerst', () => {
  for (const c of CL) { const r = A.recommend({ cls: c.n }); assert.ok(r.length >= 6, c.n); assert.ok(r[0].score >= 80, c.n + ' ' + r[0].score); assert.ok(r.every(x => x.cls === c.n && !HELPER.has(x.skill))); assert.ok(new Set(r.map(x => x.kind + x.type)).size >= 3, c.n + ' zu einseitig'); }
});
test('Neue Ideen: wirklich neu, ohne Wiederholung und baubar', () => {
  const r = dice(11), seen = [], all = [];
  for (let i = 0; i < 4; i++) { const l = A.ideas({ seen }, r); assert.equal(l.length, 6); assert.ok(new Set(l.map(x => x.cls)).size >= 3); seen.push(...l.map(x => x.key)); all.push(...l); }
  assert.equal(new Set(seen).size, 24); for (const x of all) { assert.ok(!A.known(x.cls, x.skill).length, x.name); assert.ok(['sehr gut', 'gut'].includes(x.grade), x.name); assert.ok(!A.advise(x).why.some(w => /bringt das wenig/.test(w[1])), x.name); }
  for (const x of [...all.slice(0, 6), ...A.ideas({ wild: true, count: 4 }, r)]) {
    const n = core.state.custom.length, b = core.preview(x), i = core.buildInfo(b, true); assert.equal(core.state.custom.length, n, 'Ansehen speichert nichts');
    assert.equal(i.order.length, 123); assert.ok(core.tree.validate(x.cls, i.order).ok); assert.ok(i.temp && i.advice && i.ascNodes.length >= 3, x.name); assert.ok(!/\{[A-Z]|undefined|NaN/.test(JSON.stringify(i)), x.name);
  }
  assert.equal([...core.builds.values()].filter(b => b.temp).length, 1, 'Nur der letzte Vorschlag bleibt im Speicher');
});
test('Vorschlag spielen speichert ihn', () => {
  const k = new Core(null), x = k.advisor.ideas({ cls: 'Shadow' }, dice(3))[0], b = k.preview(x); k.ensureChar('T', { cls: 'Shadow', level: 10 }); k.state.active = 'T'; k.setBuild(b.id);
  assert.equal(k.state.custom.length, 1); assert.ok(!k.builds.get(b.id).temp); const again = new Core(JSON.parse(JSON.stringify(k.state))); assert.ok(again.builds.has(b.id)); assert.equal(again.route().length, 123);
});
test('Build-Finder: alle Antworten zusammen, nur Passendes', () => {
  const kinds = ['', 'melee', 'ranged', 'spell', 'minion', 'trap'], types = ['', 'cold', 'fire', 'lightning', 'chaos', 'phys'];
  for (const cls of ['', ...CL.map(c => c.n)]) for (const kind of kinds) for (const type of types) {
    const f = A.finder({ cls, kind, type, wants: ['easy', 'boss'] }); assert.equal(f.ideas.length > 0, true, `leer: ${cls} ${kind} ${type}`);
    for (const x of f.ready) { const b = core.builds.get(x.id); assert.ok(!cls || b.cls === cls); assert.ok(!kind || KIND_OF[b.kind] === kind); }
    for (const x of f.ideas) { assert.ok(!cls || x.cls === cls); if (f.loose) continue; assert.ok((!cls || x.cls === cls) && (!kind || x.kind === kind) && (!type || x.type === type)); assert.ok(G.get(x.skill).l <= 22); }
  }
  const easy = A.finder({ wants: ['easy', 'safe'] }).ready[0], b = core.builds.get(easy.id); assert.ok(b.ease <= 2 && b.safe >= 4); assert.equal(A.finder({ cls: 'Shadow' }).ready[0].id, 'shadow-trapper');
});
