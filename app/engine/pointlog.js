'use strict';
/*
 * Gesetzte Passivpunkte aus der Logdatei. Das Spiel schreibt jeden gesetzten und
 * zurueckgenommenen Punkt hinein, aber nicht, zu welchem Charakter er gehoert.
 * Das ergibt sich aus dem Baum: Ein Punkt muss an den Punkten des Charakters haengen.
 */
class PointLog {
  constructor(tree, clsFromLog) {
    this.tree = tree; this.clsOf = clsFromLog; this.chars = {}; this.cur = null; this.last = null;
    this.key = new Map(); for (const id in tree.nodes) this.key.set(tree.nodes[id].s, +id);
  }
  free(c) { return c.level - 1 + c.points - c.taken.length; }
  /** 0 = haengt nicht an diesem Charakter. Hoeher = passt besser. */
  match(name, id) {
    const c = this.chars[name], start = c.cls && this.tree.cls(c.cls)?.start;
    if (!start) return 0;
    if (c.taken.includes(id)) return 0.5; // Attribut umgestellt: steht noch einmal im Log
    const near = [...this.tree.adj.get(id)], own = near.some(x => c.taken.includes(x));
    return own || near.includes(start) ? (own ? 2 : 1) * (this.free(c) > 0 ? 1 : 0.2) : 0;
  }
  /** Verarbeitet ein Ereignis und gibt den Namen des betroffenen Charakters zurueck. */
  feed(ev) {
    if (!ev) return null;
    if (ev.type === 'level') {
      const old = this.chars[ev.name];
      // ok = Log von Anfang an dabei. Gleiche oder kleinere Stufe: neuer Charakter mit altem Namen.
      if (!old || ev.level <= old.level) this.chars[ev.name] = { cls: this.clsOf(ev.cls), level: ev.level, points: 0, taken: [], ok: ev.level === 2 };
      else { old.level = ev.level; old.cls = this.clsOf(ev.cls) || old.cls; }
      return (this.last = ev.name);
    }
    if (ev.type === 'points') { const n = this.cur || this.last; if (n) this.chars[n].points += ev.n; return n; }
    if (ev.type !== 'alloc') return null;
    const id = this.key.get(ev.key), names = [...new Set([this.cur, this.last, ...Object.keys(this.chars)])].filter(Boolean);
    // Den Atlas schreibt das Spiel genauso ins Log. Seine Punkte gehoeren nicht zum Skilltree, genau wie die der Aszendenz.
    if (id === undefined ? /atlas/i.test(ev.key) : this.tree.nodes[id].a) return null;
    let best = null, bs = 0;
    if (id !== undefined) for (const n of names) { const s = ev.on ? this.match(n, id) : this.chars[n].taken.includes(id) ? 1 : 0; if (s > bs) { bs = s; best = n; } }
    if (!best) { const n = this.cur || this.last; if (n) this.chars[n].ok = false; return null; } // Luecke im Log: lieber nicht raten
    const c = this.chars[best]; this.cur = best; c.any = true;
    if (!ev.on) c.taken = c.taken.filter(x => x !== id); else if (!c.taken.includes(id)) c.taken.push(id);
    return best;
  }
}
module.exports = { PointLog };
