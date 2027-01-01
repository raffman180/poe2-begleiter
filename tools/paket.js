'use strict';
/*
 * Baut das fertige Paket zum Herunterladen: npm run paket [ziel-ordner]
 * Heraus kommt ein Ordner und eine ZIP-Datei, die ohne Node.js laufen: auspacken, "PoE2 Begleiter.exe" starten.
 * Hinein kommt nur, was auch auf GitHub liegt. Eigene Daten, eigene Plaene und die Bilder der Waehrungen bleiben draussen.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), { version } = require('../package.json'), name = `PoE2-Begleiter-${version}`;
const to = path.resolve(process.argv[2] || path.join(root, 'fertig')), out = path.join(to, name), app = path.join(out, 'resources', 'app'), zip = path.join(to, name + '-Windows.zip');
const PRIVATE = ['app/engine/mein.js', 'app/data/chaos.webp', 'app/data/ex.webp', 'app/data/div.webp', 'app/data/truhe.json.gz', 'app/data/truhe-bilder.json.gz'].map(f => path.join(root, f));

fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(zip, { force: true }); fs.mkdirSync(app, { recursive: true });
// require('electron') laedt Electron, falls es nach "npm install" noch fehlt
const dist = path.dirname(require('electron')), rel = f => path.relative(dist, f).replace(/\\/g, '/');
fs.cpSync(dist, out, { recursive: true, filter: f => !/^locales\/(?!de\.pak|en-US\.pak)/.test(rel(f)) && rel(f) !== 'resources/default_app.asar' });
fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'PoE2 Begleiter.exe'));
fs.cpSync(path.join(root, 'app'), path.join(app, 'app'), { recursive: true, filter: f => !PRIVATE.includes(f) });
for (const f of ['ANLEITUNG.md', 'LICENSE', 'FREMDE-INHALTE.md']) { fs.copyFileSync(path.join(root, f), path.join(app, f)); fs.copyFileSync(path.join(root, f), path.join(out, f === 'LICENSE' ? 'LICENSE-PoE2-Begleiter.txt' : f)); }
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'poe2-begleiter', productName: 'PoE2 Begleiter', version, main: 'app/main.js', dependencies: { koffi: '*' } }, null, 2));
const k = path.join(root, 'node_modules', 'koffi'), keep = /^(|index\.js|indirect\.js|package\.json|LICENSE\.txt|lib(\/.*)?|build|build\/koffi|build\/koffi\/win32_x64(\/.*)?)$/;
fs.cpSync(k, path.join(app, 'node_modules', 'koffi'), { recursive: true, filter: f => keep.test(path.relative(k, f).replace(/\\/g, '/')) });
execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, '-C', to, name], { stdio: 'inherit' });
console.log(`${zip}\n${(fs.statSync(zip).size / 1e6).toFixed(0)} MB`);
