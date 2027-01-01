'use strict';
// Startet alle Tests gleichzeitig: npm test
const { spawn } = require('child_process');
const path = require('path');
const root = path.join(__dirname, '..'), exe = require('electron');
const jobs = [['Logik', process.execPath, ['--test', 'test/builds.test.js', 'test/items.test.js', 'test/note.test.js', 'test/ablauf.test.js', 'test/kopieren.test.js', 'test/berater.test.js', 'test/markt.test.js', 'test/preise.test.js', 'test/verkauf.test.js', 'test/schaetzung.test.js', 'test/fehler.test.js', 'test/truhe.test.js']], ...['start', 'seiten', 'builds', 'overlay', 'technik', 'tempo', 'stoerung', 'truhe'].map(p => ['Oberfläche ' + p, exe, ['.', '--selbsttest=' + p]])];
Promise.all(jobs.map(([n, c, a]) => new Promise(done => {
  const t0 = Date.now(), p = spawn(c, a, { cwd: root, windowsHide: true }); let o = '';
  const stop = setTimeout(() => { o += '\nABGEBROCHEN: länger als 60 Sekunden'; p.kill(); }, 60000);
  p.stdout.on('data', d => { o += d; }); p.stderr.on('data', d => { o += d; });
  p.on('close', code => { clearTimeout(stop); console.log(`\n=== ${n}: ${code === 0 ? 'OK' : 'FEHLER'} (${((Date.now() - t0) / 1000).toFixed(1)} s)\n${o.trim()}`); done(code === 0); });
}))).then(r => process.exit(r.every(Boolean) ? 0 : 1));
