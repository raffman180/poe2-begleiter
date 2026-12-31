'use strict';
/* Zeichnet den Skilltree (gross in der App, klein im Overlay). */
const TreeDraw = (() => {
  const R = { s: 30, a: 26, n: 48, k: 66, j: 44, start: 60, astart: 50 };
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#fff';
  const sprite = new Image(); sprite.src = '../data/skills.webp';
  const ready = sprite.decode().catch(() => {});

  function edge(g, a, b, c) {
    g.beginPath();
    if (c) {
      const r = Math.hypot(a.x - c[0], a.y - c[1]), p = Math.atan2(a.y - c[1], a.x - c[0]), q = Math.atan2(b.y - c[1], b.x - c[0]);
      let d = q - p; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      g.arc(c[0], c[1], r, p, q, d < 0);
    } else { g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); }
    g.stroke();
  }
  function node(g, n, icon, st, col, o = {}) {
    const r = R[n.t] || 30, z = o.z || 1;
    g.save(); g.translate(n.x, n.y);
    g.beginPath();
    if (n.t === 'k') { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }
    else if (n.t === 'j') { g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0); g.closePath(); }
    else g.arc(0, 0, r, 0, 7);
    g.fillStyle = col.fill; g.fill();
    if (icon && sprite.complete && sprite.naturalWidth && z > 0.055 && n.t !== 'j') { g.save(); g.clip(); g.globalAlpha = st ? 1 : o.faint || 0.5; g.drawImage(sprite, icon[0], icon[1], icon[2], icon[3], -r, -r, r * 2, r * 2); g.restore(); }
    g.lineWidth = st ? 9 : 5; g.strokeStyle = st === 1 ? col.gold : st === 2 ? col.ak : st === 3 ? col.good : col.line; g.stroke();
    g.restore();
  }
  const colors = () => ({ fill: css('--bg2'), gold: css('--gold'), ak: css('--ak'), line: css('--line2'), good: css('--good'), dim: css('--line'), text: css('--text'), ink: css('--ak-ink') });

  function fit(cv) {
    const d = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    return { g, w, h };
  }

  /** Ausschnitt mit Weg zum naechsten Ziel */
  async function mini(cv, m, icons) {
    await ready;
    const { g, w, h } = fit(cv);
    if (!m || !w) return;
    // So zoomen, dass alle Schritte in das jeweilige Format passen
    const col = colors(), z = Math.min(w / (m.half * 2), h / (m.high * 2));
    g.translate(w / 2, h / 2); g.scale(z, z); g.translate(-m.cx, -m.cy);
    const on = new Set(m.path);
    for (const pass of [0, 1]) for (const [a, b, c] of m.edges) {
      const A = m.nodes[a], B = m.nodes[b], own = A.s === 1 && B.s === 1, way = !own && !!A.s && !!B.s && (on.has(a) || on.has(b));
      if ((own || way) !== !!pass) continue;
      g.lineWidth = pass ? 13 : 5; g.strokeStyle = own ? col.gold : way ? col.ak : col.dim; g.globalAlpha = pass ? 1 : 0.8; edge(g, A, B, c);
    }
    g.globalAlpha = 1;
    for (const k in m.nodes) node(g, m.nodes[k], icons[m.nodes[k].i], m.nodes[k].s, col, { z, faint: 0.35 });
    const f = m.nodes[m.first];
    if (f) { g.beginPath(); g.arc(f.x, f.y, (R[f.t] || 30) + 24, 0, 7); g.lineWidth = 11; g.strokeStyle = col.text; g.stroke(); }
    m.path.forEach((id, i) => { // Reihenfolge direkt am Knoten
      const n = m.nodes[id]; if (!n) return;
      const s = Math.min(14 / z, 84), r = R[n.t] || 30;
      g.font = `700 ${s}px "Segoe UI"`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const x = n.x + r * 0.95, y = n.y - r * 0.95;
      g.beginPath(); g.arc(x, y, s * 0.72, 0, 7); g.fillStyle = i ? col.ak : col.text; g.fill(); g.fillStyle = col.ink; g.fillText(i + 1, x, y + s * 0.04);
    });
  }
  return { R, edge, node, colors, fit, mini, ready, css };
})();
