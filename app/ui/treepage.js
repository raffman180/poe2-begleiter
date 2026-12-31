'use strict';
/* Grosse Baumansicht: ziehen, zoomen, suchen, eigene Punkte eintragen. */
class TreePage {
  constructor(root, tree, opts) {
    this.t = tree; this.o = opts; this.root = root;
    this.N = tree.nodes; this.cv = root.querySelector('canvas');
    this.z = 0.06; this.x = 0; this.y = 0; this.hover = null; this.sel = null; this.found = new Set(); this.edit = false;
    this.adj = {}; for (const id in this.N) for (const o of this.N[id].o) if (this.N[o]) { (this.adj[id] ??= new Set()).add(o); (this.adj[o] ??= new Set()).add(+id); }
    this.list = Object.keys(this.N).map(Number).filter(id => !this.N[id].a);
    this.edges = []; for (const id of this.list) for (const o of this.adj[id] || []) if (id < o && !this.N[o].a) this.edges.push([id, o, (this.N[id].c && this.N[id].c[o]) || (this.N[o].c && this.N[o].c[id]) || null]);
    this.set(opts); this.bind(); this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(this.cv);
  }
  destroy() { this.ro.disconnect(); }
  cls() { return this.t.classes.find(c => c.n === this.o.cls); }
  view(id) { const c = this.cls(), b = this.N[id], ov = c && c.ov[id] && this.t.ov[c.ov[id]]; return ov ? { ...b, d: ov.d, g: ov.g, e: ov.e, i: ov.i } : b; }
  set(o) {
    Object.assign(this.o, o);
    this.own = new Set([this.cls()?.start, ...(this.o.taken || [])]); this.nr = new Map((this.o.route || []).map((id, i) => [id, i + 1])); this.draw();
  }
  focus(ids, pad = 700) {
    const p = ids.map(i => this.N[i]).filter(Boolean); if (!p.length) return;
    const xs = p.map(n => n.x), ys = p.map(n => n.y), w = this.cv.clientWidth || 800, h = this.cv.clientHeight || 600;
    this.x = (Math.min(...xs) + Math.max(...xs)) / 2; this.y = (Math.min(...ys) + Math.max(...ys)) / 2;
    this.z = Math.min(0.42, Math.max(0.02, Math.min(w / (Math.max(...xs) - Math.min(...xs) + pad * 2), h / (Math.max(...ys) - Math.min(...ys) + pad * 2)))); this.draw();
  }
  state(id) { return this.own.has(id) ? 1 : this.nr.has(id) ? 2 : 0; }
  draw() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); }); }
  paint() {
    const { g, w, h } = TreeDraw.fit(this.cv); if (!w) return;
    const col = TreeDraw.colors(), z = this.z, x0 = this.x - w / 2 / z - 120, x1 = this.x + w / 2 / z + 120, y0 = this.y - h / 2 / z - 120, y1 = this.y + h / 2 / z + 120;
    const vis = n => n.x > x0 && n.x < x1 && n.y > y0 && n.y < y1;
    g.translate(w / 2, h / 2); g.scale(z, z); g.translate(-this.x, -this.y);
    for (const pass of [0, 1]) {
      for (const [a, b, c] of this.edges) {
        const A = this.N[a], B = this.N[b]; if (!vis(A) && !vis(B)) continue;
        const sa = this.state(a), sb = this.state(b), own = sa === 1 && sb === 1, way = !own && sa > 0 && sb > 0;
        if ((own || way) !== !!pass) continue;
        g.lineWidth = pass ? Math.max(13, 2.6 / z) : Math.max(5, 0.9 / z); g.strokeStyle = own ? col.gold : way ? col.ak : col.dim; TreeDraw.edge(g, A, B, c);
      }
    }
    const small = z < 0.05;
    for (const id of this.list) {
      const n = this.N[id]; if (!vis(n)) continue;
      const s = this.state(id), f = this.found.has(id);
      if (small && !s && !f && n.t !== 'n' && n.t !== 'k') { g.fillStyle = col.line; g.fillRect(n.x - 16, n.y - 16, 32, 32); continue; }
      TreeDraw.node(g, n, z > 0.05 ? window.ICONS[this.view(id).i] : null, f ? 3 : s, col, { z, faint: 0.62 });
      if (f || id === this.sel || id === this.hover) { g.beginPath(); g.arc(n.x, n.y, (TreeDraw.R[n.t] || 30) + Math.max(16, 4 / z), 0, 7); g.lineWidth = Math.max(9, 2.6 / z); g.strokeStyle = f ? col.good : col.text; g.stroke(); }
      if (s === 2 && z > 0.11) { const k = this.nr.get(id), r = TreeDraw.R[n.t] || 30, fs = 34; g.font = `700 ${fs}px "Segoe UI"`; const tw = Math.max(44, g.measureText(k).width + 20); g.fillStyle = col.ak; g.beginPath(); g.roundRect(n.x + r * 0.55, n.y - r - 26, tw, 44, 22); g.fill(); g.fillStyle = col.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, n.x + r * 0.55 + tw / 2, n.y - r - 3); }
    }
  }
  at(e) {
    const r = this.cv.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / this.z + this.x, y = (e.clientY - r.top - r.height / 2) / this.z + this.y;
    let best = null, bd = Math.max(75, 13 / this.z);
    for (const id of this.list) { const n = this.N[id], d = Math.hypot(n.x - x, n.y - y); if (d < bd && n.t !== 'start') { bd = d; best = id; } }
    return { id: best, x, y };
  }
  zoomBy(f, e) {
    const b = e ? this.at(e) : { x: this.x, y: this.y }, z = Math.min(0.75, Math.max(0.016, this.z * f)), k = this.z / z;
    this.x = b.x + (this.x - b.x) * k; this.y = b.y + (this.y - b.y) * k; this.z = z; this.draw();
  }
  bind() {
    const c = this.cv; let d = null;
    c.addEventListener('wheel', e => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * 0.0014), e); }, { passive: false });
    c.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, sx: this.x, sy: this.y, m: false }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => {
      if (d) { const dx = e.clientX - d.x, dy = e.clientY - d.y; if (d.m || Math.hypot(dx, dy) > 4) { d.m = true; c.classList.add('pan'); this.x = d.sx - dx / this.z; this.y = d.sy - dy / this.z; this.draw(); } return; }
      const { id } = this.at(e); if (id !== this.hover) { this.hover = id; c.classList.toggle('hit', id !== null); this.o.onHover?.(id); this.draw(); }
    });
    c.addEventListener('pointerup', e => { c.classList.remove('pan'); const m = d?.m; d = null; if (m) return; const { id } = this.at(e); if (id === null) return; this.sel = id; if (this.edit) this.toggle(id); this.o.onSelect?.(id); this.draw(); });
  }
  /** Eigene Punkte: Klick fuellt den kuerzesten Weg bis zum Knoten; zweiter Klick nimmt ihn samt Anhang weg. */
  toggle(id) {
    const start = this.cls().start, n = this.N[id]; if (n.l || n.t === 'start') return;
    const own = new Set(this.own);
    if (own.has(id)) {
      own.delete(id); const keep = new Set([start]), q = [start];
      while (q.length) for (const o of this.adj[q.pop()] || []) if (own.has(o) && !keep.has(o)) { keep.add(o); q.push(o); }
      this.o.taken = this.o.taken.filter(i => keep.has(i));
    } else {
      const prev = new Map([...own].map(i => [i, null])), q = [...own];
      for (let i = 0; i < q.length && !prev.has(id); i++) for (const o of this.adj[q[i]] || []) if (!prev.has(o) && !this.N[o].a && !this.N[o].l && this.N[o].t !== 'start') { prev.set(o, q[i]); q.push(o); }
      if (!prev.has(id)) return;
      const p = []; for (let c = id; c !== null && !own.has(c); c = prev.get(c)) p.push(c);
      this.o.taken = [...this.o.taken, ...p.reverse()];
    }
    this.own = new Set([start, ...this.o.taken]); this.draw(); this.o.onEdit?.(this.o.taken);
  }
  search(q) {
    this.found.clear(); q = q.trim().toLowerCase(); if (q.length < 2) { this.draw(); return []; }
    const out = [];
    for (const id of this.list) { const n = this.view(id); if (n.t === 'a' || n.t === 'start') continue; const t = (n.d + ' ' + n.n + ' ' + (n.g || []).join(' ') + ' ' + n.e.join(' ')).toLowerCase(); if (q.split(/\s+/).every(w => t.includes(w))) { this.found.add(id); out.push(id); } }
    this.draw(); const rank = { k: 0, n: 1, s: 2 };
    return out.sort((a, b) => (rank[this.N[a].t] ?? 3) - (rank[this.N[b].t] ?? 3) || this.view(a).d.localeCompare(this.view(b).d, 'de'));
  }
}
