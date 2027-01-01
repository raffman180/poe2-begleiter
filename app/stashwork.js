'use strict';
/* Liest Truhe und Inventar in einem eigenen Faden, damit Fenster und Tasten nebenbei fluessig bleiben. */
const { parentPort, workerData } = require('worker_threads'), S = require('./engine/stash'), picture = require('./picture');
let T = null, last = null; // das letzte Bild, nur fuer "Falsch erkannt?". Mit dem Schliessen der Anzeige ist es weg
const say = (nr, r, move) => parentPort.postMessage({ nr, ...r }, move);
parentPort.on('message', m => {
  try {
    if (m.forget) { last = null; return; }
    if (m.keep) { const l = last; last = null; if (l && !l.order) for (let i = 3; i < l.data.length; i += 4) l.data[i] = 255; // Windows laesst die Deckkraft leer
      say(m.nr, l ? { data: l.data, width: l.width, height: l.height } : { why: 'weg' }); return; }
    T ??= S.load(...workerData.files); if (m.warm) return; if (m.coins) { say(m.nr, { coins: T.coins }); return; }
    const t = Date.now(), p = m.picture || picture.take(m.rect); if (!p) { say(m.nr, { why: 'kein Bild' }); return; }
    const px = new S.Pixels(p.data, p.width, p.height, p.order ? p : { step: 4, order: [2, 1, 0], full: p.width }), took = Date.now() - t;
    if (S.dark(px)) { say(m.nr, { why: 'schwarz' }); return; }
    last = p; say(m.nr, { places: S.read(T, px), took, ms: Date.now() - t });
  } catch (e) { say(m.nr, { why: 'Fehler', error: String(e?.stack || e) }); }
});
