'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { ErrorLog } = require('../app/errors');
const root = path.join(__dirname, '..'), neu = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2b-')); return { d, f: path.join(d, 'fehler.txt'), weg: () => fs.rmSync(d, { recursive: true }) }; };

test('Protokoll: Stelle, Fassung und Meldung, aber keine Ordner des Spielers', () => {
  const { f, weg } = neu(), l = new ErrorLog(f, '1.2.3', root); assert.ok(l.note('Karte', new Error(`Datei ${path.join(os.homedir(), 'geheim')} fehlt, ${encodeURI(root.replace(/\\/g, '/'))}/app`)));
  const t = fs.readFileSync(f, 'utf8'); assert.match(t, /^\d{4}-\d\d-\d\dT[^ ]+ \[1\.2\.3\] Karte: Error: Datei ~/); assert.match(t, /at .*fehler\.test\.js/); assert.ok(!t.includes(os.homedir()) && !t.includes(os.homedir().replace(/\\/g, '/')) && !t.includes(root)); weg();
});
test('Protokoll: derselbe Fehler nur einmal, die Datei bleibt klein', () => {
  const { f, weg } = neu(), l = new ErrorLog(f, '1'); assert.ok(l.note('A', 'x')); assert.ok(!l.note('A', 'x')); assert.ok(l.note('B', 'x'));
  for (let i = 0; i < 500; i++) l.note('C' + i, 'y'); assert.ok(fs.readFileSync(f, 'utf8').split('\n').length < 70); fs.writeFileSync(f, 'alt\r\n'.repeat(12000)); new ErrorLog(f, '2').note('D', 'neu'); const t = fs.readFileSync(f, 'utf8'); assert.ok(t.length < 41000); assert.match(t, /D: neu/); assert.match(t, /^alt\r\n/); weg();
});
test('Protokoll: geht das Schreiben nicht, stoert es nicht', () => { const l = new ErrorLog(path.join(os.tmpdir(), 'gibt', 'es', 'nicht.txt')); assert.equal(l.note('A', new Error('x')), false); for (const x of [null, undefined, '', 5, {}]) l.note('A', x); });
