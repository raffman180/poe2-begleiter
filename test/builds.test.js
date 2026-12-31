'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Core } = require('../app/core');
const { canSupport, clash } = require('../app/engine/gems');
const { SKILL_INFO } = require('../app/engine/builds');
const { mainSkills } = require('../app/engine/generator');
const core = new Core(null), BUILDS = [...core.builds.values()], T = core.tree, G = new Map(core.data.gems.map(g => [g.n, g]));

test('Es gibt fuer jede spielbare Klasse einen fertigen Build', () => {
  for (const c of core.data.tree.classes) assert.ok(BUILDS.filter(b => b.cls === c.n).length >= 3, c.n);
  assert.ok(BUILDS.length >= 50); assert.equal(new Set(BUILDS.map(b => b.name)).size, BUILDS.length, 'Name doppelt');
  for (const c of core.data.tree.classes) for (const a of c.asc) if (Object.values(T.nodes).some(n => n.a === a.id && n.t === 'n')) assert.ok(BUILDS.some(b => b.asc === a.id), 'Aszendenz ohne Build: ' + a.d);
});
for (const b of BUILDS) test('Build ' + b.id, () => {
  const p = core.plan(b, []);
  assert.equal(p.order.length, 123); assert.equal(new Set(p.order).size, 123);
  const v = T.validate(b.cls, p.order); assert.ok(v.ok, JSON.stringify(v));
  const asc = core.ascPlan(b); assert.ok(asc.length >= 6 && asc.length <= 8, 'Aszendenz ' + asc.length);
  assert.ok(asc.every(id => T.nodes[id].a === b.asc));
  assert.equal(b.phases.at(-1).to, 100);
  for (const ph of b.phases) for (const [n, sup] of ph.s) {
    const g = G.get(n); assert.ok(g, 'Skill fehlt: ' + n); assert.ok(sup.length <= 5, n + ' hat zu viele Unterstuetzungen'); assert.equal(new Set(sup).size, sup.length);
    for (const s of sup) {
      const x = G.get(s); assert.ok(x, 'Unterstuetzung fehlt: ' + s);
      if (x.k !== 'u') { assert.equal(n, 'Blasphemy'); continue; } // Meta-Gemme: hier steckt der Fluch drin
      if (n !== 'Blasphemy') assert.ok(canSupport(x, g), `${s} passt nicht zu ${n}`);
      for (const o of sup) if (o !== s && G.get(o).k === 'u') assert.ok(!clash(x, G.get(o)), `${s} und ${o} schliessen sich aus`);
    }
  }
  assert.ok((b.own ? b.tier === null : /^[SABCD]$/.test(b.tier)) && b.mains.every(n => G.has(n)) && [b.ease, b.boss, b.clear, b.safe].every(x => x >= 1 && x <= 5)); let from = 1;
  for (const ph of b.phases) { assert.ok(ph.s.some(([n]) => G.get(n).k !== 'u' && G.get(n).l <= from), `Kein nutzbarer Skill ab Stufe ${from}`); for (const [n] of ph.s) assert.ok(G.get(n).l <= ph.to, `${n} kommt erst spaeter`); from = ph.to + 1; }
  const info = core.buildInfo(b, true), all = JSON.stringify(info);
  assert.ok(!/\{[A-Z]|undefined|NaN/.test(all), 'Platzhalter uebrig');
  assert.ok(info.play.length && info.tips.length && info.gear.length >= 5 && (b.own || info.src.length) && info.src.every(s => /^https:/.test(s[1])));
});
test('Route bleibt klickbar, egal wo die eigenen Punkte liegen', () => {
  for (const [a, b] of [['shadow-dagger', 'shadow-trapper'], ['shadow-trapper', 'shadow-dagger']]) for (const n of [5, 21, 60]) {
    const own = core.plan(core.builds.get(a), []).order.slice(0, n), p = core.plan(core.builds.get(b), own);
    assert.deepEqual(p.order.slice(0, n), own); assert.equal(p.order.length, 123); assert.ok(T.validate('Shadow', p.order).ok);
  }
});
test('Eigener Plan: feste Reihenfolge gilt, auch nach Umwegen und im neu geladenen Stand', () => {
  for (const b of BUILDS.filter(x => x.own)) {
    assert.deepEqual(core.plan(b, []).order.slice(0, b.fix.length), b.fix); assert.ok(!core.stock.includes(b) && !core.advisor.ready().includes(b));
    const c = new Core(null); c.ensureChar('A', { cls: b.cls, level: 70, quest: 22 }); c.state.active = 'A'; c.setTaken([...b.fix.slice(0, 89)].reverse()); c.setBuild(b.id);
    assert.deepEqual(c.overlay().next.map(n => n.id), b.fix.slice(89, 92)); c.takeNext(); assert.equal(c.overlay().next[0].id, b.fix[90]); assert.equal(c.respec().drop.length, 0);
    c.setTaken([...c.char().taken, b.fix[90], b.fix[91]]); assert.equal(c.overlay().next[0].id, b.fix[92]);
    const extra = [...T.adj.get(b.fix[0])].find(i => T.usable(i) && !b.fix.includes(i)); if (extra) { c.setTaken([...c.char().taken, extra]); assert.equal(c.overlay().next[0].id, b.fix[92]); }
    const d = new Core(JSON.parse(JSON.stringify(c.state))); assert.equal(d.overlay().next[0].id, b.fix[92]); assert.ok(T.validate(b.cls, d.route()).ok); assert.equal(d.route().length, 123);
  }
});
test('Erklaerungen gibt es fuer alle Knoten mit Wirkung', () => {
  const miss = Object.keys(T.nodes).filter(id => { const n = T.nodes[id]; return ['s', 'n', 'k'].includes(n.t) && !n.a && !core.node(+id, null, 'Shadow').why; });
  assert.equal(miss.length, 0, `${miss.length} ohne Erklaerung`);
  const say = (re, w) => { for (const id in T.nodes) { const n = T.nodes[id]; if (['s', 'n'].includes(n.t) && !n.a && n.e.length === 1 && re.test(n.e[0])) assert.match(core.node(+id).why, w, n.e[0]); } };
  say(/^Minions have .*maximum Life/, /Diener/); say(/^\d+% increased maximum Energy Shield$/, /Energieschild/); say(/Penetrates/, /ignoriert/); say(/Damage taken Recouped as Life$/, /zurück/); say(/^\d+% increased Attack Speed$/, /schneller an/);
  for (const n in SKILL_INFO) assert.ok(G.has(n), 'Skill unbekannt: ' + n);
});
test('Nachteile werden nicht als Vorteil erklaert', () => {
  for (const b of [null, ...BUILDS]) for (const id in T.nodes) { const n = T.nodes[id]; if (!['s', 'n'].includes(n.t) || n.a || !n.e.some(l => /reduced .*Duration/.test(l)) || n.e.some(l => /increased .*Duration/i.test(l))) continue; assert.notEqual(core.node(+id, b, 'Witch').why, 'Effekte halten länger.', n.d + ' ' + n.e); }
});
test('Eigener Build: Stichprobe ueber alle Klassen', () => {
  const sk = mainSkills(core.data.gems); let i = 0;
  for (const c of core.data.tree.classes) for (const def of [undefined, 'ES']) {
    const s = sk[(i++ * 37) % sk.length], b = core.addCustom({ cls: c.n, asc: c.asc[i % c.asc.length].id, skill: s.n, def, focus: ['balanced', 'boss', 'clear', 'safe'][i % 4] });
    const p = core.plan(b, []); assert.equal(p.order.length, 123); assert.ok(T.validate(c.n, p.order).ok); assert.ok(b.phases.some(x => x.s.some(y => y[0] === s.n)), s.n);
    for (const ph of b.phases) for (const [n, sup] of ph.s) for (const x of sup) if (G.get(x).k === 'u') assert.ok(canSupport(G.get(x), G.get(n)) || n === 'Blasphemy', `${x} / ${n}`);
    core.removeCustom(b.id);
  }
});
test('Eigener Plan im Spiel: alles sofort sichtbar, Reihenfolge am Punkt, eine Datei', () => {
  const { fileName } = require('../app/engine/export');
  for (const b of BUILDS.filter(x => x.own)) {
    assert.equal(b.fix.length, 123); assert.ok(T.validate(b.cls, b.fix).ok); const c = new Core(null); c.ensureChar('A', { cls: b.cls, level: 69, quest: 22, taken: b.fix.slice(0, 89) }); c.state.active = 'A';
    const d = c.exportBuild(b.id).data, t = d.passives.filter(p => p.additional_text); assert.equal(fileName(b), b.name + '.build'); assert.equal(d.passives.length, 131); assert.equal(t.length, 34);
    assert.ok(d.passives.every(p => p.level_interval[0] === 1 && p.level_interval[1] === 100)); assert.equal(t[0].additional_text, 'Nr. 1: mit Stufe 69'); assert.equal(t[31].additional_text, 'Nr. 32: mit Stufe 100'); assert.match(t[32].additional_text, /zuletzt/);
  }
});
test('Export passt zum offiziellen .build-Format', () => {
  const ids = new Set(Object.values(T.nodes).map(n => n.s));
  for (const b of BUILDS) {
    const d = core.exportBuild(b.id).data; assert.match(d.ascendancy, /^[A-Z][a-z]+\d$/);
    assert.ok(d.passives.length >= 129); for (const p of d.passives) { assert.ok(ids.has(p.id)); assert.ok(p.level_interval[0] >= 1 && p.level_interval[0] <= p.level_interval[1] && p.level_interval[1] <= 100); }
    const sup = new Set(core.data.gems.filter(g => g.k === 'u').map(g => g.id));
    for (const s of d.skills) { assert.ok(s.id && s.level_interval[0] <= s.level_interval[1]); for (const x of s.support_skills) assert.ok(sup.has(x.id), x.id); }
  }
});
