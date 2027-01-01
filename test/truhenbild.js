'use strict';
/* Malt Truhenfaecher fuer die Tests. Hintergrund, Ziffern und Item-Bilder kommen aus denselben Vorlagen wie im Spiel. */
const path = require('path'), { Pixels, unpack, looksOf, CELL, LINES } = require('../app/engine/stash');
const DATA = path.join(__dirname, '..', 'daten', 'vorlagen'), W = 1250, H = 1440, bytes = s => Buffer.from(s, 'base64');
const files = [path.join(DATA, 'windows.json.gz'), path.join(DATA, 'items.json.gz')], there = files.every(f => require('fs').existsSync(f)); // das Programm holt sie beim ersten Start, vorher fehlen sie
let raw = null, pics = null; const get = () => { raw ??= unpack(files[0]); pics ??= looksOf(files[1]); return raw; };
/** Immer dieselbe Zufallsfolge, damit ein Fehler wiederkommt. */
function dice(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2 ** 32; }; }
const canvas = (w = W) => ({ data: Buffer.alloc(w * H * 3), w });
const put = ({ data, w }, x, y, r, g, b) => { if (x < 0 || y < 0 || x >= w || y >= H) return; const i = (y * w + x) * 3; data[i] = r; data[i + 1] = g; data[i + 2] = b; };
function number(c, text, left, top, size = 1, set = 'digits') {
  const { height, left: margin, glyphs, scale: q } = get()[set], scale = q / size, all = []; let start = left * scale;
  for (const d of String(text)) {
    const { width, advance, alpha } = glyphs[+d], v = bytes(alpha), light = new Map();
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const k = `${Math.floor((start + x - margin) / scale)},${top + Math.floor(y / scale)}`; light.set(k, (light.get(k) ?? 0) + v[y * width + x] / scale ** 2); }
    for (const [k, s] of light) if (s >= 20) all.push([...k.split(',').map(Number), Math.min(255, s)]);
    start += advance;
  }
  for (const [x, y, s] of all) if (s > 127) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) put(c, x + i, y + j, 0, 0, 0); // schwarzer Rand
  for (const [x, y, s] of all) put(c, x, y, s, s * 0.97, s * 0.9);
}
/** Ein Item auf blauem Grund. Mit name das echte Bild, sonst nur ein Fleck. */
function item(c, x0, y0, w, h, name, back = [8, 9, 42]) {
  get(); const i = name ? pics.items.find(x => x[0] === name) || pics.uniques.find(x => x[0] === name) : null, p = i && bytes(pics.pictures[i[1]]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let col = back; const edge = Math.min(x, y, w - 1 - x, h - 1 - y) < 2;
    if (edge) col = [70, 62, 44];
    else if (p) { // weich vergroessert
      const fx = Math.max(0, Math.min(22.99, (x + 0.5) / w * 24 - 0.5)), fy = Math.max(0, Math.min(46.99, (y + 0.5) / h * 48 - 0.5)), u = Math.floor(fx), v = Math.floor(fy), a = fx - u, b = fy - v, q = n => { const g = (i, j) => p[((v + j) * 24 + u + i) * 4 + n]; return (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b; }, o = q(3) / 255; col = [0, 1, 2].map(n => q(n) + back[n] * (1 - o)); }
    else if (x > w * 0.36 && x < w * 0.78 && y > h * 0.36 && y < h * 0.78) col = [200, 180, 90];
    put(c, x0 + x, y0 + y, ...col.map(v => Math.min(255, v)));
  }
  const twins = p && pics.items.some(x => x[1] === i[1] && x[0].startsWith('Perfect ') && x[0] !== name) || /^Perfect .*Orb/.test(name || ''); // gleiche Bilder unterscheidet nur "II" oder "III"
  if (twins && /^(Greater|Perfect) /.test(name)) number(c, name.startsWith('Perfect') ? 1 : 0, Math.round(x0 + w * 0.6), Math.round(y0 + h * 0.57), 1, 'marks');
}
/** Spezialfach. counts: { Name: Anzahl }, other: Der Spieler hat einen anderen Hintergrund gewaehlt. */
function tab(kind, counts, { dx = 0, dy = 0, size = 1, other = false, real = false, width = W } = {}) {
  const c = canvas(width); c.data.fill(14); const t = get().tabs.find(x => x.kind === kind), [L, T, w, h] = raw.area, pic = bytes(t.picture), cols = w / 4;
  for (let y = 0; y < Math.floor(h / 4) * 4; y++) for (let x = 0; x < w; x++) {
    const slot = other && t.slots.some(([sx, sy, sw, sh]) => Math.abs(L + x - sx) < sw / 2 + 4 && Math.abs(T + y - sy) < sh / 2 + 4);
    const g = other && !slot ? 60 + 50 * Math.sin(x / 9 + Math.sin(y / 13) * 3) * Math.cos(y / 7) : pic[Math.floor(y / 4) * cols + Math.floor(x / 4)]; put(c, L + dx + x, T + dy + y, g, g, g);
  }
  if (t.buttons) { const light = ([x, y, w2, h2], r) => { for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) put(c, x + dx + i, y + dy + j, r, r * 0.6, 20); }; light(t.buttons.active, 200); for (const o of t.buttons.others) light(o, 30); }
  for (const [x, y, w2, h2, name] of t.slots) if (name && name in counts) { const a = Math.round(x) + dx - w2 / 2, b = Math.round(y) + dy - h2 / 2; item(c, a, b, w2, h2, real ? name : null); number(c, counts[name], a + 4, b - 3, size); }
  return c;
}
/** Normales Fach. items: [Spalte, Reihe, Name, Anzahl] oder [Spalte, Reihe, null, 0, Breite, Hoehe] fuer Ausruestung. on: auf ein Bild, das es schon gibt. */
function grid(items, { x = 22.5, y = 168.3, cell = CELL, lines = LINES, rows = lines, width = W, line = 34, on } = {}) {
  const c = on || canvas(width), rnd = dice(7), at = (o, k) => Math.round(o + k * cell);
  for (let j = Math.round(y) - 60; j < Math.min(H, y + rows * cell + 90); j++) for (let i = Math.round(x) - 22; i < x + lines * cell + 20; i++) { const v = 14 + rnd() * 10; put(c, i, j, v, v * 0.95, v * 0.8); }
  for (let r = 0; r < rows; r++) for (let k = 0; k < lines; k++) for (let j = at(y, r); j < at(y, r + 1); j++) for (let i = at(x, k); i < at(x, k + 1); i++) { const e = i - at(x, k) < 1 || j - at(y, r) < 1 || at(x, k + 1) - i < 2 || at(y, r + 1) - j < 2, v = e ? line : 6; put(c, i, j, v, v * 0.95, v * 0.8); }
  for (const [k, r, name, n, w = 1, h = 1] of items) { item(c, at(x, k), at(y, r), at(x, k + w) - at(x, k), at(y, r + h) - at(y, r), name);
    for (let j = at(y, r); j < at(y, r + h); j++) for (let i = at(x, k); i < at(x, k + w); i++) { let on = false; for (let q = 1; q < w; q++) if (i === at(x, k + q)) on = true; for (let q = 1; q < h; q++) if (j === at(y, r + q)) on = true; const a = (j * c.w + i) * 3; if (on && Math.max(c.data[a], c.data[a + 1], c.data[a + 2]) < 50) put(c, i, j, 42, 40, 50); } // hinter grossen Items laufen die Linien weiter
    if (n) number(c, n, at(x, k) + 4, at(y, r) - 3); }
  return c;
}
/** Viele einzigartige Items dicht an dicht: gibt Listen fuer grid() zurueck, jede ein volles Fach. */
function packed(list, rows = LINES) {
  const out = []; let used, now; const next = () => { used = new Set(); now = []; out.push(now); }; next();
  for (const [name, , w, h] of list) for (let tries = 0; tries < 2; tries++) { let at = null; for (let r = 0; r + h <= rows && !at; r++) for (let c = 0; c + w <= LINES && !at; c++) { let ok = true; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (used.has((r + y) * LINES + c + x)) ok = false; if (ok) at = [c, r]; }
    if (!at) { next(); continue; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) used.add((at[1] + y) * LINES + at[0] + x); now.push([...at, name, 0, w, h]); break; }
  return out;
}
/** Das Inventar rechts auf einem ganzen Bild. */
const bag = (items, { on, full = 2560, y = 784.2, ...o } = {}) => grid(items, { x: full - 864.3, y, rows: 5, on: on || canvas(full), ...o });
const whole = (c, full = 2560) => { const o = canvas(full); for (let y = 0; y < H; y++) c.data.copy(o.data, y * full * 3, y * c.w * 3, (y + 1) * c.w * 3); return o; };
/** Helligkeit und Rauschen wie bei einem echten Bild. */
function rough(c, seed, { noise = 6, light = 1 } = {}) { const r = dice(seed); for (let i = 0; i < c.data.length; i++) c.data[i] = Math.max(0, Math.min(255, c.data[i] * light + (r() - 0.5) * 2 * noise)); return c; }
const pixels = (c, full = 2560) => new Pixels(c.data, c.w, H, { full });
/** Dasselbe Bild auf einem anderen Bildschirm, z.B. 1080 Pixel hoch. */
function resized(c, tall, full) {
  const k = tall / H, w = Math.round(c.w * k), d = Buffer.alloc(w * tall * 3);
  for (let y = 0; y < tall; y++) for (let x = 0; x < w; x++) for (let n = 0; n < 3; n++) { const fx = (x + 0.5) / k - 0.5, fy = (y + 0.5) / k - 0.5, x0 = Math.max(0, Math.floor(fx)), y0 = Math.max(0, Math.floor(fy)), a = Math.max(0, fx - x0), b = Math.max(0, fy - y0), x1 = Math.min(c.w - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), p = (i, j) => c.data[(j * c.w + i) * 3 + n]; d[(y * w + x) * 3 + n] = (p(x0, y0) * (1 - a) + p(x1, y0) * a) * (1 - b) + (p(x0, y1) * (1 - a) + p(x1, y1) * a) * b; }
  return new Pixels(d, w, tall, { full });
}
module.exports = { files, there, tab, grid, packed, bag, whole, rough, pixels, resized, dice, raw: () => get(), pics: () => { get(); return pics; } };
