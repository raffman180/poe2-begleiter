'use strict';
/*
 * Wie gut passt ein Skill zu einer Klasse und zu einer Aszendenz?
 * Wird einmal vorab fuer alle Skills gerechnet (node tools/build_fit.js -> app/data/fit.json).
 */
const { generate } = require('./generator');
const POINTS = 80; // so viele Punkte hat man etwa am Ende der Kampagne

/** Aszendenzen, zu denen es Knoten in den Spieldaten gibt */
const ascWithNodes = (tree, cls) => tree.cls(cls).asc.filter(a => Object.values(tree.nodes).some(n => n.a === a.id && n.t === 'n'));

/** Rohwerte eines Skills. Verteidigung bleibt draussen, sie ist ueberall gleich gut zu haben. */
function rawFit(tree, gems, skill, classes, cache = new Map()) {
  const c = {}, a = {};
  for (const cls of classes) {
    const b = generate(tree, gems, { cls: cls.n, asc: cls.asc[0].id, skill }), w = { ...b.w, def: { ...b.w.def } };
    const key = cls.n + JSON.stringify(w);
    if (!cache.has(key)) {
      const only = { ...w, def: Object.fromEntries(Object.entries(w.def).filter(([k]) => ['aspd', 'cspd', 'cdr', 'crit', 'critdmg'].includes(k))) };
      const order = tree.plan({ cls: cls.n, weights: w, points: POINTS, taken: [] }).order;
      const asc = {};
      for (const x of ascWithNodes(tree, cls.n)) asc[x.id] = Object.keys(tree.nodes).map(Number).filter(id => tree.nodes[id].a === x.id && tree.nodes[id].t === 'n' && !tree.nodes[id].l && !tree.nodes[id].gr)
        .map(id => Math.max(0, tree.scoreNode(id, null, only))).sort((p, q) => q - p).slice(0, 4).reduce((s, v, i) => s + v * (1 - i * 0.15), 0);
      cache.set(key, { tree: order.reduce((s, id) => s + Math.max(0, tree.scoreNode(id, tree.cls(cls.n), only)), 0), asc });
    }
    const r = cache.get(key); c[cls.n] = r.tree; Object.assign(a, r.asc);
  }
  return { c, a };
}
/** Auf 0 bis 100 bringen: 100 = beste Klasse / beste Aszendenz fuer diesen Skill */
function norm({ c, a }) {
  const f = o => { const m = Math.max(...Object.values(o)) || 1; return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v / m * 100)])); };
  return { c: f(c), a: f(a) };
}
module.exports = { rawFit, norm, ascWithNodes, POINTS };
