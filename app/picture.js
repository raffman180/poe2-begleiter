'use strict';
/*
 * Macht genau EIN Bild vom Spielfenster, wenn du selbst die Taste drueckst. Mehr kann dieses Modul nicht.
 * Das Bild bleibt im Arbeitsspeicher und wird nach dem Lesen verworfen.
 */
let g = null;
try {
  const koffi = require('koffi'), u = koffi.load('user32.dll'), d = koffi.load('gdi32.dll'), h = 'uintptr_t';
  g = {
    GetDC: u.func(`${h} __stdcall GetDC(${h} w)`), ReleaseDC: u.func(`int __stdcall ReleaseDC(${h} w, ${h} dc)`),
    CreateCompatibleDC: d.func(`${h} __stdcall CreateCompatibleDC(${h} dc)`), DeleteDC: d.func(`int __stdcall DeleteDC(${h} dc)`),
    CreateCompatibleBitmap: d.func(`${h} __stdcall CreateCompatibleBitmap(${h} dc, int w, int h)`), SelectObject: d.func(`${h} __stdcall SelectObject(${h} dc, ${h} o)`), DeleteObject: d.func(`int __stdcall DeleteObject(${h} o)`),
    BitBlt: d.func(`int __stdcall BitBlt(${h} to, int x, int y, int w, int h, ${h} from, int fx, int fy, uint32 how)`),
    GetDIBits: d.func(`int __stdcall GetDIBits(${h} dc, ${h} b, uint32 first, uint32 lines, void* bits, void* info, uint32 use)`),
  };
} catch (e) { module.exports.error = e.message; }

/** Bildpunkte eines Bereichs (echte Bildschirmpunkte), vier Werte je Punkt: Blau, Gruen, Rot, leer. null, wenn Windows nichts hergibt. */
function take({ x, y, width, height }) {
  if (!g || !(width > 0 && height > 0 && width * height < 4e7)) return null;
  const screen = g.GetDC(0), mem = g.CreateCompatibleDC(screen), bmp = g.CreateCompatibleBitmap(screen, width, height), data = Buffer.allocUnsafeSlow(width * height * 4), head = Buffer.alloc(40); let ok = false;
  try {
    const old = g.SelectObject(mem, bmp); ok = g.BitBlt(mem, 0, 0, width, height, screen, x, y, 0x00CC0020) !== 0; g.SelectObject(mem, old);
    head.writeUInt32LE(40, 0); head.writeInt32LE(width, 4); head.writeInt32LE(-height, 8); head.writeUInt16LE(1, 12); head.writeUInt16LE(32, 14); // Zeilen von oben nach unten
    ok = ok && g.GetDIBits(mem, bmp, 0, height, data, head, 0) === height;
  } finally { g.DeleteObject(bmp); g.DeleteDC(mem); g.ReleaseDC(0, screen); }
  return ok ? { data, width, height } : null;
}
module.exports = { ...module.exports, take, available: !!g };
