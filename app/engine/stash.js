'use strict';
/*
 * Liest ein Truhenfach aus einem Bild: Was liegt wo, und wie viel davon? Hier wird nur gerechnet, das Bild macht ../stashwork.js.
 *
 * Spezialfaecher (Waehrung, Essenzen, Runen ...): Jede Sache hat dort ihren festen Platz, der Platz verraet also den Namen.
 * Normale Faecher: Das Raster wird gesucht, und jedes Bild mit den bekannten Bildern verglichen.
 * Verfahren und Vorlagen stammen aus PoEden Overlay (mirodrigom) und poe2pricer (saxe78), beide MIT, siehe FREMDE-INHALTE.md.
 *
 * Alle Masse gelten fuer ein Bild mit 1440 Pixeln Hoehe. Andere Groessen werden vorher umgerechnet (scaled).
 */
const zlib = require('zlib'), fs = require('fs');
const TALL = 1440, SMALL = 4, TILES = 5, FOLDER = 47, PAD = { x: 298, y: 55 }, WIDE = 2560, WIDEST = 3456; // PAD: mit Controller liegt das Fach woanders
const bytes = s => Uint8Array.from(Buffer.from(s, 'base64'));

class Pixels {
  /** data: Farben in der Reihenfolge step je Bildpunkt; order: wo Rot, Gruen und Blau stehen. full: Breite des ganzen Spielbilds, falls nur der linke Teil da ist. */
  constructor(data, width, height, { step = 3, order = [0, 1, 2], full = width } = {}) {
    const n = width * height, rgb = this.rgb = new Uint8Array(n * 3), light = this.light = new Float32Array(n), [r, g, b] = order;
    for (let i = 0, a = 0, t = 0; i < n; i++, a += step, t += 3) { const x = rgb[t] = data[a + r], y = rgb[t + 1] = data[a + g], z = rgb[t + 2] = data[a + b]; light[i] = 0.3 * x + 0.59 * y + 0.11 * z; }
    this.width = width; this.height = height; this.full = full;
  }
  has(x, y, w, h) { return x >= 0 && y >= 0 && x + w <= this.width && y + h <= this.height; }
}
/** Anteil jedes Bildpunkts an den Feldern, in die eine Strecke geteilt wird. */
function parts(from, size, count) {
  const step = size / count, out = [];
  for (let i = 0; i < count; i++) { const a = from + i * step, b = a + step, l = []; for (let p = Math.floor(a); p < b; p++) { const c = Math.min(b, p + 1) - Math.max(a, p); if (c > 1e-9) l.push([p, c / step]); } out.push(l); }
  return out;
}
/** Ein Stueck des Bildes verkleinert oder vergroessert, als Farben. */
function shrink(px, x, y, w, h, cols, rows) {
  const out = new Float32Array(cols * rows * 3), xs = parts(x, w, cols), ys = parts(y, h, rows), { rgb, width } = px;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const t = (r * cols + c) * 3; for (const [py, wy] of ys[r]) for (const [qx, wx] of xs[c]) { const f = (py * width + qx) * 3, k = wx * wy; out[t] += rgb[f] * k; out[t + 1] += rgb[f + 1] * k; out[t + 2] += rgb[f + 2] * k; } }
  return out;
}
/** Das Bild auf 1440 Pixel Hoehe bringen. */
function scaled(px) {
  if (px.height === TALL) return px;
  const k = TALL / px.height, w = Math.round(px.width * k), f = shrink(px, 0, 0, px.width, px.height, w, TALL);
  return new Pixels(Uint8ClampedArray.from(f), w, TALL, { full: Math.round(px.full * k) });
}
/** Farbe, die das Spiel hinter ein Item legt: blau, rot wenn du es nicht tragen kannst, gruen unter der Maus. */
const ground = (r, g, b) => (b > r * 1.3 + 4 && b > g * 1.15 + 3) || (r > b * 1.3 + 4 && r > g * 1.3 + 4) || (g > b * 1.3 + 4 && g > r * 1.3 + 4);
/** Liegt hier etwas? Ein leerer Platz zeigt nur eine graue Zeichnung auf Schwarz. */
function filled(px, x, y, w, h, red = true) {
  const l = Math.floor(x + 5), t = Math.floor(y + 5), W = w - 10, H = h - 10, R = 6, bright = new Uint32Array(256); let ring = 0, hit = 0, all = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = ((t + j) * px.width + l + i) * 3, r = px.rgb[a], g = px.rgb[a + 1], b = px.rgb[a + 2]; bright[Math.max(r, g, b)]++; all++;
    if (i >= R && i < W - R && j >= R && j < H - R) continue;
    ring++; if (ground(r, g, b) && (red || r < Math.max(g, b))) hit++;
  }
  const part = hit / ring; if (part >= 0.25) return true; if (part < 0.05) return false;
  let n = 0, v = 255; for (; v > 0; v--) { n += bright[v]; if (n > all / 20) break; } return v >= 122;
}
/** Wie aehnlich sind sich zwei Zahlenreihen? Von -1 bis 1, egal wie hell das Bild ist. */
function alike(n, a, b) { let sa = 0, sb = 0, aa = 0, bb = 0, ab = 0; for (let i = 0; i < n; i++) { const p = a(i), t = b(i); sa += p; sb += t; aa += p * p; bb += t * t; ab += p * t; } const v = (aa - sa * sa / n) * (bb - sb * sb / n); return v > 0 ? (ab - sa * sb / n) / Math.sqrt(v) : 0; }

// ------------------------------------------------------------------ Spezialfaecher
/** Nur die Einzelheiten behalten, egal wie das Licht drumherum ist. */
function details(v, w) {
  const h = v.length / w, R = 6, k = Array.from({ length: 13 }, (_, i) => Math.exp(-((i - R) ** 2) / 8)), sum = k.reduce((a, b) => a + b), m = (i, n) => (i < 0 ? -i : i >= n ? 2 * n - 2 - i : i);
  const blur = (f, x) => { const o = new Float32Array(f.length); for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { let s = 0; for (let d = -R; d <= R; d++) s += f[x ? r * w + m(c + d, w) : m(r + d, h) * w + c] * k[d + R]; o[r * w + c] = s / sum; } return o; };
  const b = blur(blur(v, true), false); return v.map((x, i) => x - b[i]);
}
const tile = (values, at, slot) => ({ slot, at: Uint32Array.from(at), values: Float32Array.from(at, i => values[i]) });
/** Durchschnitt der Kacheln, die am besten passen. Der Rest darf verdeckt sein. */
function fits(values, tiles) { if (!tiles.length) return 0; const s = tiles.map(t => alike(t.at.length, i => values[t.at[i]], i => t.values[i])).sort((a, b) => b - a), n = Math.ceil(s.length * 0.4); return s.slice(0, n).reduce((a, b) => a + b) / n; }

function loadTabs(raw) {
  const [X, Y, W, H] = raw.area, cols = W / SMALL, rows = Math.floor(H / SMALL);
  return raw.tabs.map(({ kind, picture, masks, buttons, slots }) => {
    const v = details(Float32Array.from(bytes(picture)), cols), M = 12, hide = [...masks, ...slots.map(([x, y, w, h]) => [x - w / 2 - M, y - h / 2 - M, w + M * 2, h + M * 2])];
    const back = (c, r) => { const x = X + (c + 0.5) * SMALL, y = Y + (r + 0.5) * SMALL; return !hide.some(([l, t, w, h]) => x >= l && x < l + w && y >= t && y < t + h); };
    const cut = use => { const out = []; for (let r = 0; r < TILES; r++) for (let c = 0; c < TILES; c++) { const at = []; for (let y = Math.floor(r * rows / TILES); y < Math.floor((r + 1) * rows / TILES); y++) for (let x = Math.floor(c * cols / TILES); x < Math.floor((c + 1) * cols / TILES); x++) if (use(x, y)) at.push(y * cols + x); if (at.length >= 30) out.push(tile(v, at)); } return out; };
    const slotTiles = slots.flatMap(([x, y, w, h, name, hidden], i) => { if (name === null || hidden) return []; const e = (a, s) => [a + 6, a + s - 6].map(q => Math.round(q / SMALL)), [l, r] = e(x - w / 2 - X, w), [t, b] = e(y - h / 2 - Y, h), at = []; for (let q = Math.max(0, t); q < Math.min(rows, b); q++) for (let p = l; p < r; p++) at.push(q * cols + p); return at.length < 30 ? [] : [tile(v, at, i)]; });
    return { kind, buttons, slots, tiles: cut(back), full: cut(() => true), slotTiles };
  });
}
/** Welches Spezialfach ist offen? { tab, dx, dy, unseen } oder null. */
function findTab(T, px) {
  const [X, Y, W, H] = T.area, cols = W / SMALL, rows = Math.floor(H / SMALL), bars = Math.max(0, (px.full - WIDEST) / 2), wider = px.full - bars * 2 - WIDE;
  const glow = ([x, y, w, h], dx, dy) => { if (!px.has(x + dx, y + dy, w, h)) return 0; const c = shrink(px, x + dx, y + dy, w, h, 1, 1); return c[0] - c[2]; };
  let best = null; const bySlots = [];
  for (const [ax, dy] of [[0, 0], [0, FOLDER], [PAD.x + (wider >= 0 ? wider / 2 : 5), PAD.y]]) {
    const dx = Math.round(ax + bars); if (!px.has(X + dx, Y + dy, W, H)) continue;
    const c = shrink(px, X + dx, Y + dy, W, H, cols, rows), grey = new Float32Array(cols * rows); for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * c[i * 3] + 0.587 * c[i * 3 + 1] + 0.114 * c[i * 3 + 2];
    const values = details(grey, cols);
    for (const tab of T.tabs) {
      bySlots.push({ tab, dx, dy, values, score: fits(values, tab.slotTiles) });
      let score = fits(values, tab.tiles); if (score < 0.75) continue;
      if (tab.buttons) { // mehrere Seiten im selben Fach: Die offene leuchtet orange
        const on = glow(tab.buttons.active, dx, dy), other = Math.max(...tab.buttons.others.map(b => glow(b, dx, dy)));
        if (on - other < 25) { if (Math.max(on, other) >= 70) continue; score = fits(values, tab.full); if (score < 0.6) continue; }
      }
      if (score > (best?.score ?? 0)) best = { tab, dx, dy, values, score };
    }
  }
  if (!best) { const [a, b] = bySlots.sort((p, q) => q.score - p.score); if (a && a.score >= 0.6 && a.score - b.score >= 0.15) best = a; } // der Spieler hat einen anderen Hintergrund fuer die Truhe
  return best && { tab: best.tab, dx: best.dx, dy: best.dy, score: best.score, unseen: new Set(best.tab.slotTiles.filter(t => fits(best.values, [t]) < 0.3).map(t => t.slot)) };
}
function readTab(S, px, { tab, dx, dy, unseen }) {
  const used = tab.slots.map(([x, y, w, h, name, hidden], slot) => ({ slot, name, hidden, box: [Math.round(x) + dx - w / 2, Math.round(y) + dy - h / 2, w, h] })).filter(s => px.has(...s.box) && filled(px, ...s.box, !s.hidden));
  const counts = readCounts(S, px, used.map(s => s.box));
  const seen = used.map((s, i) => ({ ...s, count: counts[i].count })).filter(s => (s.count ?? 0) > 1 || !unseen.has(s.slot)), covered = [...unseen].filter(u => !seen.some(s => s.slot === u));
  return { kind: tab.kind, hidden: covered.length >= 3, items: seen.map(s => ({ name: s.name ?? nameAt(S, px, s.box), count: s.count, box: s.box })) };
}

// ------------------------------------------------------------------ Anzahl oben links am Platz
const SIZES = [1, 0.96, 0.92], DIGITS = 5; // das Spiel rundet die Schriftgroesse je nach Aufloesung
function drawGlyphs({ scale, height, left, glyphs }, size) {
  return glyphs.map(({ width, advance, alpha }) => {
    const v = bytes(alpha), at = (x, y) => (x >= 0 && y >= 0 && x < width && y < height ? v[y * width + x] / 255 : 0), cols = Math.ceil((width - left) / scale) + 1;
    const shapes = Array.from({ length: scale }, (_, phase) => {
      const light = new Map(); for (let y = -2; y < height / scale + 2; y++) for (let x = -3; x < cols + 2; x++) { let s = 0; for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) s += at(Math.floor((x * scale + i - phase + 0.5) / size) + left, Math.floor((y * scale + j + 0.5) / size)); light.set(`${x},${y}`, [x, y, s / scale ** 2]); }
      const near = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((light.get(`${x + i},${y + j}`)?.[2] ?? 0) > 0.5) return true; return false; }; // die Ziffer und ihr schwarzer Rand
      const p = [...light.values()].filter(([x, y]) => near(x, y)); return { n: p.length, x: Int16Array.from(p, q => q[0]), y: Int16Array.from(p, q => q[1]), v: Float32Array.from(p, q => q[2]), ...sums(p.map(q => q[2])) };
    });
    return { advance: advance / scale * size, shapes };
  });
}
const sums = v => { const sb = v.reduce((a, b) => a + b, 0), bb = v.reduce((a, b) => a + b * b, 0); return { sb, spread: bb - sb * sb / v.length }; };
function shapeScore(px, s, left, top, contrast) {
  let a = 0, aa = 0, ab = 0; const { light, width, height } = px, { n, x, y, v } = s;
  for (let i = 0; i < n; i++) { const X = left + x[i], Y = top + y[i]; if (X < 0 || Y < 0 || X >= width || Y >= height) return 0; const p = light[Y * width + X]; a += p; aa += p * p; ab += p * v[i]; }
  const both = ab - a * s.sb / n; return both / s.spread < contrast ? 0 : both / Math.sqrt(s.spread * (aa - a * a / n));
}
/** Die Ziffer, die ab x am besten passt. */
function findDigit(px, list, x, space, y, contrast = 25) {
  const best = { digit: 0, score: 0, x }, P = list[0].shapes.length, top = Math.round(y);
  for (let k = 0; k <= space * P; k++) { const q = Math.round(x * P) + k, left = Math.floor(q / P); for (let d = 0; d < list.length; d++) { const s = shapeScore(px, list[d].shapes[q - left * P], left, top, contrast); if (s > best.score) { best.digit = d; best.score = s; best.x = q / P; } } }
  return best;
}
/** { count, total }. count null: nicht sicher lesbar. total 0: Hier steht keine Zahl. */
function readCount(px, digits, [X, Y]) {
  let best = { text: '', total: 0, cut: false };
  for (let dy = -5; dy <= 0; dy++) {
    let text = '', total = 0, end = 0, next = findDigit(px, digits, X + 1, 7, Y + dy);
    while (next.score >= 0.65 && text.length < DIGITS) { text += next.digit; total += next.score; end = next.x + digits[next.digit].advance; next = findDigit(px, digits, end - 1, 2, Y + dy); }
    if (total > best.total) best = { text, total, cut: findDigit(px, digits, end - 2, 4, Y + dy, 60).score >= 0.55 }; // koennte noch eine (fast weisse) Ziffer folgen, gilt die Zahl nicht
  }
  return { count: best.text && !best.cut && best.text[0] !== '0' ? +best.text : null, total: best.total };
}
/** Alle Zahlen eines Fachs sind gleich gross: erst an ein paar Plaetzen die Groesse finden, dann den Rest lesen. */
function readCounts(S, px, boxes) {
  const few = boxes.slice(0, 10), sum = l => l.reduce((a, b) => a + b.total, 0), tries = S.digits.map(d => few.map(b => readCount(px, d, b))), i = tries.reduce((m, t, k) => (sum(t) > sum(tries[m]) ? k : m), 0);
  return [...tries[i], ...boxes.slice(10).map(b => readCount(px, S.digits[i], b))];
}

// ------------------------------------------------------------------ Bilder vergleichen
const C = 24, R = 48, N = C * R; // so gross sind die Vergleichsbilder
const compared = i => { const x = i % C, y = Math.floor(i / C); return x > 1 && x < 22 && y > 1 && y < 46 && !(x < 8 && y < 15 || x > 15 && y > 31); }; // ohne Rand, Anzahl und Stufenzeichen
function look(rgb) {
  const grey = new Uint8Array(N), colour = new Uint8Array(N * 3), edge = new Uint16Array(N);
  for (let i = 0; i < N; i++) { const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2], s = r + g + b; grey[i] = Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b)); if (s >= 100) { colour[i * 3] = Math.round(r / s * 255); colour[i * 3 + 1] = Math.round(g / s * 255); colour[i * 3 + 2] = Math.round(b / s * 255); } }
  const at = (x, y) => grey[Math.abs(y >= R ? 2 * R - 2 - y : y) * C + Math.abs(x >= C ? 2 * C - 2 - x : x)];
  for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) edge[y * C + x] = Math.abs(at(x + 1, y - 1) - at(x - 1, y - 1) + 2 * (at(x + 1, y) - at(x - 1, y)) + at(x + 1, y + 1) - at(x - 1, y + 1)) + Math.abs(at(x - 1, y + 1) - at(x - 1, y - 1) + 2 * (at(x, y + 1) - at(x, y - 1)) + at(x + 1, y + 1) - at(x + 1, y - 1));
  return { grey, edge, colour };
}
/** Ein Vergleichsbild etwas kleiner oder verschoben: Das Spiel zeichnet nicht alles gleich. */
function shifted(rgba, scale, dx, dy) {
  const rgb = new Float32Array(N * 3), op = new Float32Array(N), L = C * ((1 - scale) / 2 + dx), T = R * ((1 - scale) / 2 + dy);
  for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) { const fx = (x - L) / scale, fy = (y - T) / scale, x0 = Math.floor(fx), y0 = Math.floor(fy), t = y * C + x; for (const [p, q, k] of [[x0, y0, (1 - fx + x0) * (1 - fy + y0)], [x0 + 1, y0, (fx - x0) * (1 - fy + y0)], [x0, y0 + 1, (1 - fx + x0) * (fy - y0)], [x0 + 1, y0 + 1, (fx - x0) * (fy - y0)]]) { if (p < 0 || q < 0 || p >= C || q >= R) continue; const f = (q * C + p) * 4; for (let c = 0; c < 3; c++) rgb[t * 3 + c] += rgba[f + c] * k; op[t] += rgba[f + 3] * k; } }
  return { rgb, op };
}
const BACK = [8, 9, 42]; // das Blau hinter einem Item
const LOOKS = { omen: [[1, 0, 0], [0.96, -0.025, 0], [0.96, -0.025, -0.025], [0.78, 0, 0]], other: [[1, 0, 0], [0.78, 0, 0]] };
/** Einzigartige Items nach ihrer Groesse: [{ w, h, looks }], die groessten zuerst. */
function loadUniques({ uniques = [], pictures }) {
  const by = new Map(); for (const [name, pic, w, h] of uniques) { const k = `${w}x${h}`; if (!by.has(k)) by.set(k, { w, h, items: [] }); by.get(k).items.push([name, pic]); }
  return [...by.values()].map(({ w, h, items }) => ({ w, h, looks: loadLooks({ items, pictures }) })).sort((a, b) => b.w * b.h - a.w * a.h);
}
function loadLooks({ items, pictures }) {
  const groups = new Map(), out = []; for (const [name, pic] of items) { if (!groups.has(pic)) groups.set(pic, []); groups.get(pic).push(name); }
  for (const [pic, names] of groups) { const rgba = bytes(pictures[pic]); for (const [s, dx, dy] of names[0].startsWith('Omen ') ? LOOKS.omen : LOOKS.other) { const { rgb, op } = shifted(rgba, s, dx, dy); out.push({ names, mask: Uint8Array.from(op, (v, i) => (v > 80 && compared(i) ? v : 0)), rgb: Uint8Array.from(rgb, (v, i) => Math.min(255, v + BACK[i % 3] * (1 - op[Math.floor(i / 3)] / 255))), ...look(rgb) }); } }
  return out;
}
function corr(a, b, mask, step = 1) {
  let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
  for (let i = 0; i < N; i += step) { if (!mask[i]) continue; const m = mask[i] / 255, p = a[i], q = b[i]; n += m; sa += p * m; sb += q * m; aa += p * p * m; bb += q * q * m; ab += p * q * m; }
  return n < 8 ? -1 : (ab - sa * sb / n) / Math.sqrt(Math.max(1, (aa - sa * sa / n) * (bb - sb * sb / n)));
}
/** Gleiche Form, andere Farbe: dafuer gibt es Abzug. */
function wrongColour(a, b, mask) {
  let d = 0, n = 0, sat = 0;
  for (let i = 0; i < N; i++) { if (!mask[i]) continue; const k = i * 3, r = a[k], g = a[k + 1], l = a[k + 2]; if (r + g + l < 128 || b[k] + b[k + 1] + b[k + 2] < 128) continue; sat += Math.max(r, g, l) - Math.min(r, g, l); d += Math.abs(r - b[k]) + Math.abs(g - b[k + 1]) + Math.abs(l - b[k + 2]); n++; }
  return n > 12 && sat / n > 25.5 ? 0.45 * d / n / 255 : 0;
}
/**
 * Zwei fast gleiche Bilder, zum Beispiel Essenzen in anderer Farbe: nur dort vergleichen, wo sie sich unterscheiden.
 * 0.5: genau wie a, -0.5: genau wie b, 0: nicht zu entscheiden.
 */
function duel(rgb, a, b) {
  let n = 0, sm = 0, sp = 0, mm = 0, mp = 0; const use = i => a.mask[i] && b.mask[i];
  for (let i = 0; i < N; i++) if (use(i)) for (let c = i * 3; c < i * 3 + 3; c++) { const m = (a.rgb[c] + b.rgb[c]) / 2, p = rgb[c]; n++; sm += m; sp += p; mm += m * m; mp += m * p; }
  if (n < 90) return 0;
  const k = (mp - sm * sp / n) / Math.max(1, mm - sm * sm / n), o = (sp - k * sm) / n; if (!(k > 0.2)) return 0; // Helligkeit des Bildes ausgleichen
  let dd = 0, dp = 0; for (let i = 0; i < N; i++) if (use(i)) for (let c = i * 3; c < i * 3 + 3; c++) { const d = a.rgb[c] - b.rgb[c]; dd += d * d; dp += d * ((rgb[c] - o) / k - (a.rgb[c] + b.rgb[c]) / 2); }
  return dd > n * 12 ? dp / dd : 0;
}
/** Das Item, dem ein Platz am meisten gleicht: { names, score, lead, clear }. clear: Vorsprung im genauen Vergleich mit aehnlichen Bildern. */
function findItem(looks, px, [x, y, w, h], least = -1) {
  const mine = shrink(px, x, y, w, h, C, R), me = look(mine), first = looks.map(l => [corr(me.grey, l.grey, l.mask, 5), l]).sort((a, b) => b[0] - a[0]).slice(0, 40), by = new Map(); if (!(first[0]?.[0] > least)) return null;
  for (const [, l] of first) { const s = 0.7 * corr(me.grey, l.grey, l.mask) + 0.3 * corr(me.edge, l.edge, l.mask) - wrongColour(me.colour, l.colour, l.mask); if (s > (by.get(l.names)?.s ?? 0)) by.set(l.names, { s, l }); }
  const list = [...by.values()].sort((p, q) => q.s - p.s); if (!list.length) return null;
  // Die besten treten einzeln gegeneinander an. Sicher ist nur, wer gegen alle aehnlichen klar gewinnt.
  let a = list[0]; const near = list.filter(c => c.s > a.s - 0.12).slice(0, 8); for (const c of near) if (c !== a && duel(mine, c.l, a.l) > 0) a = c;
  const rest = near.filter(c => c !== a), clear = Math.min(0.5, ...rest.map(c => duel(mine, a.l, c.l))), far = list.find(c => !near.includes(c));
  return { me, look: a.l, names: a.l.names, score: a.s, lead: a.s - (rest.length ? Math.max(...rest.map(c => c.s)) : far?.s ?? 0), clear };
}
const sure = m => !!m && m.score >= 0.45 && m.clear >= 0.25 && (m.score >= 0.65 || m.lead >= 0.12);
function nameAt(S, px, box) { const m = findItem(S.looks, px, box); return sure(m) ? tier(S, px, box, m.names) : null; }
/** Groessere und Perfekte Sphaeren haben dasselbe Bild, unten steht nur "II" oder "III". */
function tier(S, px, [x, y, w, h], names) {
  if (names.length === 1) return names[0];
  const top = names.find(n => n.startsWith('Perfect ')); if (!top) return null;
  const base = top.slice(8), find = contrast => S.marks.map(M => { let m = 0; for (let k = 0.45; k < 0.7; k += 1 / h) m = Math.max(m, findDigit(px, M, x + w * 0.5, w * 0.35, y + h * k, contrast).score); return m; });
  const [two, three] = find(90), best = Math.max(two, three); // die Zeichen sind fast weiss, Flecken im Bild der Sphaere nicht
  if (best >= 0.65) return three > best - 0.12 ? top : `Greater ${base}`; // in jeder "III" steckt auch eine "II"
  return best < 0.55 && Math.max(...find(25)) < 0.65 ? base : null;
}

// ------------------------------------------------------------------ Raster: normales Fach und Inventar
const CELL = 70.18, LINES = 12; // zwoelf Felder breit, die Truhe ist auch zwoelf hoch, das Inventar fuenf
const STASH = { rows: 12, x: [8, 48], y: [110, 320], see: [320, 960] }, BAG = { rows: 5, right: true, x: [40, 80], y: [700, 860], see: [800, 1100] }; // wo gesucht wird
/** Das Raster suchen: Seine Linien liegen alle im selben Abstand. { x, y, rows, quad } oder null. */
function findGrid(px, P = STASH) {
  const side = Math.round(Math.max(0, (px.full - WIDEST) / 2)), { light, width, height } = px, span = CELL * LINES, bars = P.right ? px.full - side - 920 : side; if (width < bars + 920 || height < 1200) return null;
  const across = new Float32Array(920), down = new Float32Array(1200);
  for (let x = 2; x < 918; x++) { let s = 0; for (let y = P.see[0]; y < P.see[1]; y += 2) { const i = y * width + bars + x; s += Math.abs(light[i + 1] - light[i - 1]); } across[x] = s * 2 / (P.see[1] - P.see[0]); }
  const best = (e, from, to, cell, lines) => {
    let m = { at: 0, score: 0, hits: 0 };
    for (let a = from; a <= to; a += 0.5) {
      let on = 0, off = 0, hits = 0;
      for (let k = 0; k <= lines; k++) { const p = a + k * cell, l = Math.max(e[Math.round(p) - 1], e[Math.round(p)], e[Math.round(p) + 1]) || 0; let q = 0; for (let j = 1; j < 6; j++) q += e[Math.round(p + (k < lines ? 1 : -1) * cell * (0.2 + j * 0.1))] || 0; q /= 5; on += l; off += q; if (l > q * 1.5 + 0.3) hits++; }
      const score = (on - off) / (lines + 1) / (0.5 + off / (lines + 1)); if (hits >= m.hits && (hits > m.hits || score > m.score)) m = { at: a, score, hits };
    }
    let s = 0, n = 0; for (let k = 0; k <= lines; k++) for (let d = -4; d <= 4; d++) { const v = e[Math.round(m.at + k * cell) + d] || 0; s += v * (Math.round(m.at + k * cell) + d - m.at - k * cell); n += v; } // genau auf die Mitte der Linien
    if (n > 0) m.at += s / n; return m;
  };
  const gx = best(across, ...P.x, CELL, LINES); if (gx.hits < 11) return null;
  for (let y = 2; y < 1198; y++) { let s = 0; for (let x = Math.round(gx.at) + 8; x < gx.at + span - 8; x += 2) { const i = y * width + bars + x; s += Math.abs(light[i + width] - light[i - width]); } down[y] = s / (span / 2); }
  const gy = best(down, ...P.y, CELL, P.rows); if (gy.hits < P.rows) return null; // eine Linie darf verdeckt sein
  // Grosses Raster mit 24 mal 24 Feldern: Dann ist auch jede Zwischenlinie etwa so kraeftig wie die anderen.
  const line = (e, a) => { const l = p => Math.max(e[Math.round(p) - 1], e[Math.round(p)], e[Math.round(p) + 1]); let odd = 0; for (let k = 0; k < LINES; k++) { const p = a + k * CELL; if (l(p + CELL / 2) > 0.5 * (l(p) + l(p + CELL)) / 2 && l(p + CELL / 2) > 1.5 * (e[Math.round(p + CELL / 4)] + e[Math.round(p + CELL * 3 / 4)]) / 2) odd++; } return odd >= 10; };
  return { x: gx.at + bars, y: gy.at, rows: P.rows, quad: P.rows === LINES && line(across, gx.at) && line(down, gy.at) };
}
function readGrid(S, px, grid) {
  const box = (c, r, w = 1, h = 1) => { const x = Math.round(grid.x + c * CELL), y = Math.round(grid.y + r * CELL); return [x, y, Math.round(grid.x + (c + w) * CELL) - x, Math.round(grid.y + (r + h) * CELL) - y]; }, used = [];
  for (let r = 0; r < grid.rows; r++) for (let c = 0; c < LINES; c++) { const b = box(c, r); if (px.has(...b) && filled(px, ...b)) used.push({ cell: r * LINES + c, box: b }); }
  // Stapelbares traegt immer eine Zahl, auch eine 1. Alles andere ist Ausruestung.
  const counts = readCounts(S, px, used.map(u => u.box)), stacks = used.map((u, i) => ({ ...u, ...counts[i] })).filter(u => u.total > 0);
  const items = stacks.map(u => ({ m: findItem(S.looks, px, u.box), u })).filter(({ m, u }) => sure(m) || u.count > 1).map(({ m, u }) => ({ name: sure(m) ? tier(S, px, u.box, m.names) : null, count: u.count, box: u.box, cell: u.cell }));
  const left = new Set(used.map(u => u.cell)); for (const i of items) left.delete(i.cell);
  return { kind: 'grid', hidden: false, items, gear: [...findUniques(S, px, grid.rows, left, box), ...pieces(px, grid.rows, left, box)], cells: used.map(u => [u.cell, small(px, u.box)]) };
}
const cellsOf = (c, r, w, h) => Array.from({ length: w * h }, (_, i) => (r + Math.floor(i / w)) * LINES + c + i % w);
const INNER = new Uint8Array(N).map((_, i) => { const x = i % C, y = Math.floor(i / C); return x > 0 && x < C - 1 && y > 1 && y < R - 2 ? 255 : 0; });
/**
 * Einzigartige Items haben ihr eigenes Bild, deshalb reicht das Bild fuer Namen und Preis. Wo eins anfaengt, zeigt das Spiel nicht:
 * Jede Groesse wird an jeder Stelle probiert, die besten Treffer ohne Ueberschneidung bleiben. Gefundene Felder fallen aus left heraus.
 * Gemessen an einem echten Fach: richtige Treffer gleichen dem ganzen Feld zu 79 % und mehr, falsche hoechstens zu 50 %.
 */
function findUniques(S, px, rows, left, box) {
  const hits = [], out = [];
  for (const cell of left) for (const { w, h, looks } of S.uniques) {
    const c = cell % LINES, r = Math.floor(cell / LINES); if (c + w > LINES || r + h > rows || !cellsOf(c, r, w, h).every(k => left.has(k))) continue;
    const b = box(c, r, w, h), m = findItem(looks, px, b, 0.4); if (!m || m.score < 0.55 || m.clear < 0.3) continue;
    const whole = corr(m.me.grey, m.look.grey, INNER); if (whole >= 0.68) hits.push({ cell, w, h, box: b, name: m.names.length === 1 ? m.names[0] : null, rank: (m.score + whole - 1) * w * h });
  }
  for (const { rank, ...x } of hits.sort((a, b) => b.rank - a.rank)) { const l = cellsOf(x.cell % LINES, Math.floor(x.cell / LINES), x.w, x.h); if (l.every(k => left.has(k))) { l.forEach(k => left.delete(k)); out.push({ ...x, unique: true }); } }
  return out;
}
/** Uebrige Ausruestung in Stuecke teilen: Laeuft das Bild ueber eine Linie des Rasters, gehoeren beide Felder zusammen. */
function pieces(px, rows, left, box) {
  const group = new Map([...left].map(k => [k, k])), root = k => { while (group.get(k) !== k) k = group.get(k); return k; }, rest = new Set(left), out = [];
  const art = (x, y) => { const a = (y * px.width + x) * 3, r = px.rgb[a], g = px.rgb[a + 1], b = px.rgb[a + 2]; return Math.max(r, g, b) > 34 && !(b > r * 1.3 + 4 && b > g * 1.15 + 3 && b < 75) && !(r > b * 2 + 4 && r > g * 2 + 4 && r < 90); };
  const joined = (k, side) => { const [x, y, w, h] = box(k % LINES, Math.floor(k / LINES)); let n = 0; for (let i = 6; i < (side ? w : h) - 6; i++) if (side ? art(x + i, y + h - 4) && art(x + i, y + h + 4) : art(x + w - 4, y + i) && art(x + w + 4, y + i)) n++; return n >= 3; };
  for (const k of left) { if (k % LINES < LINES - 1 && left.has(k + 1) && joined(k, false)) group.set(root(k + 1), root(k)); if (left.has(k + LINES) && joined(k, true)) group.set(root(k + LINES), root(k)); }
  const all = new Map(); for (const k of left) { const q = root(k), c = k % LINES, r = Math.floor(k / LINES), m = all.get(q) || [c, r, c, r]; all.set(q, [Math.min(m[0], c), Math.min(m[1], r), Math.max(m[2], c), Math.max(m[3], r)]); }
  const bare = k => { const [x, y, w, h] = box(k % LINES, Math.floor(k / LINES)); let n = 0; for (let j = 6; j < h - 6; j += 2) for (let i = 6; i < w - 6; i += 2) if (art(x + i, y + j)) n++; return n < 12; };
  for (let [a, b, c, d] of [...all.values()].sort((p, q) => (q[2] - q[0] + 1) * (q[3] - q[1] + 1) - (p[2] - p[0] + 1) * (p[3] - p[1] + 1))) { // die grossen zuerst: Leere Ecken eines Teils sind kein eigenes Teil
    const l = cellsOf(a, b, c - a + 1, d - b + 1).filter(k => left.has(k)); if (!l.some(k => rest.has(k))) continue; l.forEach(k => rest.delete(k));
    for (const [x, y] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) for (;;) { // leere blaue Felder daneben gehoeren noch dazu
      const w = c - a + 1, h = d - b + 1, e = y ? (h < 4 && b + y >= 0 && d + y < rows ? cellsOf(a, y < 0 ? b - 1 : d + 1, w, 1) : []) : w < 2 && a + x >= 0 && c + x < LINES ? cellsOf(x < 0 ? a - 1 : c + 1, b, 1, h) : []; if (!e.length || !e.every(k => rest.has(k) && bare(k))) break;
      e.forEach(k => rest.delete(k)); if (y < 0) b--; else if (y) d++; else if (x < 0) a--; else c++;
    }
    out.push({ cell: b * LINES + a, w: c - a + 1, h: d - b + 1, box: box(a, b, c - a + 1, d - b + 1) });
  }
  return out;
}
/** Ein Feld ganz klein, um ein Fach spaeter wiederzuerkennen. */
const small = (px, b) => { const f = shrink(px, ...b, 8, 8); return Uint8Array.from({ length: 64 }, (_, i) => 0.3 * f[i * 3] + 0.59 * f[i * 3 + 1] + 0.11 * f[i * 3 + 2]); };
/** Liegt auf beiden Feldern dasselbe? */
const near = (a, b) => { let d = 0; for (let i = 0; i < 64; i++) d += Math.abs(a[i] - b[i]); return d / 64 <= 12; };
/** Wie viel von zwei Faechern gleich ist, von 0 bis 1. a und b: Map(Feld, kleines Bild). */
function sameShare(a, b) { let hit = 0; const all = new Set([...a.keys(), ...b.keys()]); for (const [k, v] of a) if (b.has(k) && near(v, b.get(k))) hit++; return all.size ? hit / all.size : 0; }

// ------------------------------------------------------------------ Alles zusammen
const unpack = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'));
/** Aus der Bilderdatei ([Name, Art, Breite, Hoehe, Bild]) nur das, was hier gebraucht wird: Stapelbares auf einem Feld und einzigartige Items. Seltene haben keinen festen Preis. */
const looksOf = f => { const { items, pictures } = unpack(f); return { items: items.filter(([, kind, w, h]) => kind === 'currency' && w === 1 && h === 1).map(([n, , , , p]) => [n, p]), uniques: items.filter(([n, kind]) => kind === 'unique' && !n.endsWith(' Tablet')).map(([n, , w, h, p]) => [n, p, w, h]), pictures }; };
/** Die Bilder der drei Waehrungen, in denen Preise stehen: je 24 x 48 Punkte RGBA. */
const coins = raw => Object.fromEntries([['chaos', 'Chaos Orb'], ['ex', 'Exalted Orb'], ['div', 'Divine Orb']].map(([k, n]) => [k, bytes(raw.pictures[raw.items.find(i => i[0] === n)[1]])]));
function load(tabsFile, looksFile) {
  const raw = unpack(tabsFile);
  return { area: raw.area, tabs: loadTabs(raw), digits: SIZES.map(s => drawGlyphs(raw.digits, s)), marks: [0, 1].map(i => SIZES.map(s => drawGlyphs(raw.marks, s)[i])), ...pictures(looksOf(looksFile)) };
}
const pictures = raw => ({ looks: loadLooks(raw), uniques: loadUniques(raw), coins: coins(raw) });
/**
 * Ein Bild lesen: links die Truhe, rechts das Inventar. Gibt eine Liste mit 0 bis 2 Teilen zurueck, Plaetze in Anteilen der Bildhoehe.
 * kind: Name des Spezialfachs, "grid" fuer ein normales Fach, "quad" fuer das grosse Raster (dafuer sind die Zahlen zu klein), "bag" fuers Inventar.
 */
function read(S, picture) {
  const px = scaled(picture), part = ([x, y, w, h]) => [x, y, w, h].map(v => v / TALL), out = [];
  const add = (r, area) => out.push({ ...r, area: part(area), items: r.items.map(i => ({ ...i, box: part(i.box) })), gear: (r.gear || []).map(i => ({ ...i, box: part(i.box) })) }), t = findTab(S, px);
  if (t) add(readTab(S, px, t), [S.area[0] + t.dx, S.area[1] + t.dy, S.area[2], S.area[3]]);
  else { const g = findGrid(px); if (g) add(g.quad ? { kind: 'quad', hidden: false, items: [] } : readGrid(S, px, g), [g.x, g.y, CELL * LINES, CELL * LINES]); }
  const b = findGrid(px, BAG); if (b) add({ ...readGrid(S, px, b), kind: 'bag' }, [b.x, b.y, CELL * LINES, CELL * b.rows]);
  return out;
}
/** Ganz schwarz? Dann laeuft das Spiel im echten Vollbild, und Windows gibt kein Bild her. */
function dark({ light }) { let m = 0; for (let i = 0; i < light.length; i += 997) m = Math.max(m, light[i]); return m < 6; }

module.exports = { Pixels, load, read, dark, near, sameShare, BAG, scaled, findTab, findGrid, findItem, sure, unpack, looksOf, CELL, LINES, TALL };
