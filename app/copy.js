'use strict';
/*
 * Holt nach EINEM Tastendruck den Item-Text aus der Zwischenablage.
 * Das Spiel leert die Zwischenablage zuerst und fuellt sie danach. Der Zaehler von
 * Windows steigt dabei mehrmals, deshalb wird gewartet, bis er kurz stillsteht und Text
 * bereitliegt. Beides verraet den Inhalt nicht. Danach wird genau EINMAL gelesen, ohne
 * Wiederholung: Die Regeln von GGG erlauben einmal Lesen pro Tastendruck.
 */
const ITEM = /^(Seltenheit|Rarity): /m;
const pause = ms => new Promise(r => setTimeout(r, ms));

async function grab({ native, read, auto, stop }) {
  const t0 = Date.now(), ms = () => Date.now() - t0, before = native.clipCount();
  if (!auto || !native.sendCopy()) return { text: await read(), state: 'vonhand', tries: 1, ms: ms() };
  return copied({ native, read, before, t0, stop });
}
/** Wartet, bis das Kopierte fertig bereitliegt, und liest es genau einmal. stop: Ein neuer Tastendruck hat uebernommen, dann wird nichts gelesen. */
async function copied({ native, read, before = native.clipCount(), t0 = Date.now(), stop }) {
  const ms = () => Date.now() - t0;
  while (native.clipCount() === before && ms() < 800) { await pause(15); if (stop?.()) return { text: '', state: 'abgebrochen', tries: 0, ms: ms() }; }
  if (native.clipCount() === before) return { text: '', state: 'keinekopie', tries: 0, ms: ms() };
  let last = native.clipCount(), since = Date.now();
  while (ms() < 1600) {
    await pause(15);
    const now = native.clipCount();
    if (now !== last) { last = now; since = Date.now(); continue; }
    if (Date.now() - since < 45 || !native.clipReady()) continue;
    const text = await read(); // die einzige Stelle, die nach Strg+C liest
    return { text, state: ITEM.test(text) ? 'ok' : text ? 'keinitem' : 'leer', tries: 1, ms: ms() };
  }
  return { text: '', state: 'leer', tries: 0, ms: ms() };
}

/** Taste gehalten? Windows meldet sie dann immer wieder. Es zaehlt nur der erste Druck, bis du loslaesst. */
function oncePerPress(fn, isDown, every = 30) {
  let held = false;
  return () => {
    if (held) return;
    held = true;
    const t = setInterval(() => { if (!isDown()) { clearInterval(t); held = false; } }, every);
    return fn();
  };
}

/**
 * Platz fuer die Karte. Der Item-Text von PoE2 steht direkt neben oder ueber dem Item und ist
 * bis zu 2/3 der Bildschirmhoehe breit. Die Karte kommt dahinter, sonst auf die andere Seite der Maus.
 */
function cardSpot(c, b, w, h) {
  const gap = Math.round(b.height * 0.68), min = b.x + 8, max = b.x + b.width - w - 8, right = c.x >= b.x + b.width / 2;
  const spots = right ? [c.x - gap - w, c.x + 90] : [c.x + gap, c.x - 90 - w];
  const x = spots.find(v => v >= min && v <= max) ?? Math.min(Math.max(spots[0], min), max);
  return { x: Math.round(x), y: Math.round(Math.min(Math.max(c.y - h / 2, b.y + 8), Math.max(b.y + 8, b.y + b.height - h - 8))) };
}
module.exports = { grab, copied, cardSpot, oncePerPress };
