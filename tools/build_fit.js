'use strict';
// Rechnet app/data/fit.json neu: node tools/build_fit.js   (vier Prozesse, unter einer Minute)
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const fs = require('fs'), path = require('path');
const { Core } = require('../app/core'), { rawFit, norm } = require('../app/engine/fit'), { mainSkills } = require('../app/engine/generator');
const N = 4, core = new Core(null), names = mainSkills(core.data.gems).map(g => g.n).sort();
if (isMainThread) {
  Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: i }); w.on('message', ok); w.on('error', no); }))).then(r => {
    const all = Object.assign({}, ...r), out = Object.fromEntries(names.map(n => [n, all[n]]));
    fs.writeFileSync(path.join(__dirname, '../app/data/fit.json'), JSON.stringify(out)); console.log(names.length, 'Skills berechnet');
  });
} else {
  const out = {}, cache = new Map();
  names.forEach((n, i) => { if (i % N === workerData) out[n] = norm(rawFit(core.tree, core.data.gems, n, core.data.tree.classes, cache)); });
  parentPort.postMessage(out);
}
