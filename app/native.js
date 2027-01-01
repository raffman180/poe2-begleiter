'use strict';
/*
 * Kleine Bruecke zu Windows: Welches Fenster ist vorn? Und genau EIN Strg+C
 * senden, wenn du selbst die Taste drueckst. Dazu schaltet es bei den eigenen
 * Fenstern das langsame Einblenden von Windows ab. Mehr kann dieses Modul nicht:
 * kein Zugriff auf Spielspeicher, keine Spieldateien, keine Schleifen.
 */
let u = null, dwm = null;
try {
  const koffi = require('koffi');
  const lib = koffi.load('user32.dll');
  const KEYBDINPUT = koffi.struct('KEYBDINPUT', { wVk: 'uint16', wScan: 'uint16', dwFlags: 'uint32', time: 'uint32', dwExtraInfo: 'uintptr_t' });
  const PAD = koffi.struct('MOUSEINPUT_PAD', { a: 'int32', b: 'int32', c: 'uint32', d: 'uint32', e: 'uint32', f: 'uintptr_t' });
  const U = koffi.union('INPUT_U', { ki: KEYBDINPUT, mi: PAD });
  const INPUT = koffi.struct('INPUT', { type: 'uint32', u: U });
  u = {
    koffi, INPUT,
    GetForegroundWindow: lib.func('uintptr_t __stdcall GetForegroundWindow()'),
    GetWindowTextW: lib.func('int __stdcall GetWindowTextW(uintptr_t hWnd, _Out_ uint16_t* s, int max)'),
    SendInput: lib.func('uint32 __stdcall SendInput(uint32 n, INPUT* p, int size)'),
    GetClipboardSequenceNumber: lib.func('uint32 __stdcall GetClipboardSequenceNumber()'),
    IsClipboardFormatAvailable: lib.func('int __stdcall IsClipboardFormatAvailable(uint32 format)'),
    GetOpenClipboardWindow: lib.func('void* __stdcall GetOpenClipboardWindow()'),
    GetAsyncKeyState: lib.func('int16 __stdcall GetAsyncKeyState(int vk)'),
    GetClientRect: lib.func('int __stdcall GetClientRect(uintptr_t hWnd, _Out_ int32_t* r)'),
    ClientToScreen: lib.func('int __stdcall ClientToScreen(uintptr_t hWnd, _Inout_ int32_t* p)'),
    GetClassNameW: lib.func('int __stdcall GetClassNameW(uintptr_t hWnd, _Out_ uint16_t* s, int max)'),
  };
  dwm = koffi.load('dwmapi.dll').func('int32 __stdcall DwmSetWindowAttribute(uintptr_t hWnd, uint32 attr, int32* value, uint32 size)');
} catch (e) { u = null; module.exports.error = e.message; }

function foregroundTitle(h = u ? u.GetForegroundWindow() : 0) {
  if (!h) return '';
  return words(u.GetWindowTextW, h);
}
function words(ask, h) { const buf = new Uint16Array(256), n = ask(h, buf, 256); return String.fromCharCode(...buf.subarray(0, n)); }
/** Ist das wirklich das Spiel? Ein Ordner, ein Wiki im Browser oder ein Chat kann genauso heissen. */
const OTHER = /^(Chrome_WidgetWin|Mozilla|CabinetWClass|ExploreWClass|ApplicationFrameWindow|Notepad|IEFrame|ConsoleWindowClass|CASCADIA)/i;
const isGame = (title, cls = '') => (/^POEWindowClass$/i.test(cls) ? /^Path of Exile 2/i : /^Path of Exile 2(?:\s.*GeForce NOW.*)?$/i).test(title.trim()) && !OTHER.test(cls);
function front(h = u ? u.GetForegroundWindow() : 0) {
  const t = foregroundTitle(h);
  return /^Path of Exile 2/i.test(t) && isGame(t, words(u.GetClassNameW, h));
}
const gameInFront = () => front();
/** Dasselbe fuer die haeufige Abfrage: Solange dasselbe Fenster vorn ist, wird der Titel nur einmal pro Sekunde gelesen. */
let lastWin = 0, lastAt = 0, lastGame = false;
function gameFront() {
  const h = u ? u.GetForegroundWindow() : 0, now = Date.now();
  if (h !== lastWin || now - lastAt > 1000) { lastWin = h; lastAt = now; lastGame = front(h); }
  return lastGame;
}
/** Eigenes Fenster ohne Ein- und Ausblenden von Windows: Es ist sofort da und sofort weg. */
function noFade(win) {
  try { return !!dwm && dwm(Number(win.getNativeWindowHandle().readBigUInt64LE()), 3, [1], 4) === 0; } catch { return false; }
}

/** Ein einziges Strg+C an das Spiel. Gibt false zurueck, wenn das Spiel nicht vorn ist. */
function sendCopy() {
  if (!u || !gameInFront()) return false;
  const CTRL = 0x11, C = 0x43, UP = 2;
  const key = (wVk, wScan, dwFlags) => ({ type: 1, u: { ki: { wVk, wScan, dwFlags, time: 0, dwExtraInfo: 0 } } });
  const held = (u.GetAsyncKeyState(CTRL) & 0x8000) !== 0;
  const seq = held ? [key(C, 0x2E, 0), key(C, 0x2E, UP)] : [key(CTRL, 0x1D, 0), key(C, 0x2E, 0), key(C, 0x2E, UP), key(CTRL, 0x1D, UP)];
  return u.SendInput(seq.length, seq, u.koffi.sizeof(u.INPUT)) === seq.length;
}

/** Zaehler von Windows: steigt, wenn etwas kopiert wurde. Der Inhalt wird dabei nicht gelesen. */
const clipCount = () => (u ? u.GetClipboardSequenceNumber() : 0);
/** Liegt Text bereit, und haelt kein anderes Programm die Ablage offen? Auch das liest den Inhalt nicht. */
const clipReady = () => !!u && u.IsClipboardFormatAvailable(13) !== 0 && !u.GetOpenClipboardWindow();

/** Windows-Nummer der Haupttaste, z.B. aus "Control+F6". 0 = unbekannt. */
const NAMED = { Space: 0x20, Tab: 0x09, Enter: 0x0D, Return: 0x0D, Backspace: 0x08, Delete: 0x2E, Insert: 0x2D, Home: 0x24, End: 0x23, PageUp: 0x21, PageDown: 0x22, Left: 0x25, Up: 0x26, Right: 0x27, Down: 0x28 };
function keyCode(name) {
  const k = String(name || '').split('+').pop(), f = k.match(/^F(\d{1,2})$/), n = k.match(/^num(\d)$/i);
  return f ? 0x6F + +f[1] : n ? 0x60 + +n[1] : /^[A-Z0-9]$/i.test(k) ? k.toUpperCase().charCodeAt(0) : NAMED[k] || 0;
}
const held = vk => !!u && (u.GetAsyncKeyState(vk) & 0x8000) !== 0;
/** Wurde seit der letzten Frage eine dieser Tasten gedrueckt? Nur ja oder nein. */
const pressed = list => { let hit = false; if (u) for (const vk of list) if (u.GetAsyncKeyState(vk) & 0x8001) hit = true; return hit; };
/** Wo das Spielbild auf dem Bildschirm liegt, in echten Bildpunkten. null, wenn das Spiel nicht vorn ist. */
function gameRect() {
  const h = u ? u.GetForegroundWindow() : 0; if (!h || !front(h)) return null;
  const r = new Int32Array(4), p = new Int32Array(2); if (!u.GetClientRect(h, r) || !u.ClientToScreen(h, p) || r[2] < 800 || r[3] < 600) return null;
  return { x: p[0], y: p[1], width: r[2], height: r[3] };
}
const isDown = name => { const vk = keyCode(name); return vk > 0 && held(vk); };
/** Haelt der Spieler gerade eine Maustaste? Oder Umschalt oder Alt? */
const mouseDown = () => held(1) || held(2);
const modDown = () => held(0x10) || held(0x12);

module.exports = { ...module.exports, available: !!u, clipCount, clipReady, keyCode, isDown, pressed, gameRect, mouseDown, modDown, isGame, foregroundTitle, gameInFront, gameFront, noFade, sendCopy, inputSize: u ? u.koffi.sizeof(u.INPUT) : 0 };
