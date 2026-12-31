'use strict';
/*
 * Rechnet app/data/norm.json neu: node tools/build_norm.js   (vier Prozesse)
 *
 * Fuer jede Item-Art und jede Stufe aus GRID werden seltene Items gewuerfelt und bewertet.
 * v = Wirkung an den Raengen aus RANKS (daraus wird die Note), d = guter und mittlerer Waffenschaden.
 * Nach jeder Aenderung an worth.js, an den Kategorien, den fertigen Builds oder den Spieldaten neu starten.
 */
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const fs = require('fs'), path = require('path');
const { Core } = require('../app/core'), { GRID, slotOf } = require('../app/engine/items');
const N = 4, COUNT = 1500, core = new Core(null), items = core.items, classes = [...new Set(items.bases.map(b => b.c))].filter(slotOf).sort();
const round = x => Math.round(x * 100) / 100;

/** Eine Zeile der Tabelle. Der Test rechnet damit nach, ob norm.json noch zum Programm passt. */
function row(cls, level) {
  const list = items.sample(cls, level, COUNT), out = { v: items.limits(list.map(x => items.best(x, level, core.stock).v)).map(round) };
  if (list[0]?.dps) { const d = list.map(x => x.dps.total).sort((a, b) => a - b); out.d = [0.88, 0.5].map(p => round(d[Math.floor(p * d.length)])); }
  return out;
}
module.exports = { row, classes, GRID };

if (!isMainThread) {
  const out = {};
  classes.forEach((c, i) => { if (i % N !== workerData) return; const r = GRID.map(l => row(c, l)); out[c] = { v: r.map(x => x.v), ...(r[0].d ? { d: r.map(x => x.d) } : {}) }; });
  parentPort.postMessage(out);
} else if (require.main === module) {
  Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: i }); w.on('message', ok); w.on('error', no); }))).then(r => {
    const all = Object.assign({}, ...r);
    fs.writeFileSync(path.join(__dirname, '../app/data/norm.json'), JSON.stringify(Object.fromEntries(classes.map(c => [c, all[c]])))); console.log(classes.length, 'Item-Arten berechnet');
  });
}
