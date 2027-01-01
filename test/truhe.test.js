'use strict';
// Truhe und Inventar: erkennen, zaehlen, zusammenrechnen. Die Bilder werden hier gemalt, ohne Spiel und ohne Internet.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const S = require('../app/engine/stash'), B = require('./truhenbild'), { Core } = require('../app/core'), { slim } = require('../app/engine/prices'), P = new Core(null).prices;
const skip = B.there ? false : 'Bilder zum Erkennen fehlen noch (npm start holt sie)'; let T = null; const load = () => (T ??= S.load(...B.files)), read = (c, full) => S.read(load(), c instanceof S.Pixels ? c : B.pixels(c, full)), by = p => Object.fromEntries(p.items.map(i => [i.name, i.count]));
const CUR = { core: { rates: { exalted: 300, chaos: 15 }, primary: 'divine', secondary: 'chaos' }, items: [{ id: 'e', name: 'Exalted Orb' }, { id: 'd', name: 'Divine Orb' }], lines: [{ id: 'e', primaryValue: 1 / 300, volumePrimaryValue: 9 }, { id: 'd', primaryValue: 1, volumePrimaryValue: 9 }] };

test('Alle Spezialfaecher: richtiges Fach, richtige Zahl, nichts erfunden', { skip }, () => {
  const rnd = B.dice(11); for (const t of B.raw().tabs) {
    const want = {}; for (const s of t.slots) if (s[4] && !s[5] && rnd() < 0.5) want[s[4]] = 1 + Math.floor(rnd() * 900);
    const r = read(B.rough(B.tab(t.kind, want, { dy: rnd() < 0.5 ? 47 : 0 }), 2, { noise: 3 })); assert.equal(r.length, 1, t.kind); assert.equal(r[0].kind, t.kind);
    const got = by(r[0]); let miss = 0; for (const [n, c] of Object.entries(got)) { if (c === null) miss++; else assert.equal(c, want[n], `${t.kind}: ${n}`); } for (const n of Object.keys(want)) if (!(n in got)) miss++; assert.ok(miss <= 2, `${t.kind}: ${miss} nicht gelesen`);
  }
});
test('Haeufige Waehrung wird in Fach und Inventar sicher erkannt, auch Groessere und Perfekte', { skip }, () => {
  const n = ['Exalted Orb', 'Greater Exalted Orb', 'Perfect Exalted Orb', 'Chaos Orb', 'Greater Chaos Orb', 'Perfect Chaos Orb', 'Regal Orb', 'Greater Regal Orb', 'Perfect Regal Orb', 'Divine Orb', 'Vaal Orb', 'Orb of Alchemy', 'Orb of Annulment', 'Orb of Augmentation', 'Orb of Transmutation', 'Scroll of Wisdom', "Artificer's Orb", 'Orb of Chance', 'Mirror of Kalandra'];
  const items = n.map((x, i) => [i % 12, Math.floor(i / 12), x, 30 + i]), want = Object.fromEntries(items.map(i => [i[2], i[3]]));
  for (const noise of [0, 3, 5]) { const r = read(B.rough(B.bag(items, { on: B.whole(B.grid(items)) }), 9, { noise })); assert.deepEqual(r.map(p => p.kind), ['grid', 'bag']); for (const p of r) assert.deepEqual(by(p), want, `${p.kind}, Rauschen ${noise}`); }
});
test('Inventar: andere Aufloesung, schmaler und breiter Bildschirm', { skip }, () => {
  const items = [[0, 0, 'Divine Orb', 7], [11, 4, 'Chaos Orb', 20], [4, 1, null, 0, 2, 3]];
  for (const full of [1920, 2560, 3440]) { const r = read(B.bag(items, { full }), full); assert.deepEqual(r.map(p => p.kind), ['bag'], String(full)); assert.deepEqual(by(r[0]), { 'Divine Orb': 7, 'Chaos Orb': 20 }, String(full)); assert.deepEqual(r[0].gear.map(g => [g.cell, g.w, g.h, !!g.unique]), [[16, 2, 3, false]]); const b = r[0].items[0].box; assert.ok(Math.abs(b[0] * 1440 - (full - 864.3)) < 3 && Math.abs(b[1] * 1440 - 784.2) < 3, 'Platz stimmt'); }
  const r = read(B.resized(B.bag(items), 1080, 1920)); assert.deepEqual(by(r[0]), { 'Divine Orb': 7, 'Chaos Orb': 20 });
});
test('Ohne Truhe wird nichts behauptet', { skip }, () => {
  const c = B.whole({ data: Buffer.alloc(4 * 1440 * 3), w: 4 }), rnd = B.dice(3); assert.equal(S.dark(B.pixels(c)), true); for (let i = 0; i < c.data.length; i++) c.data[i] = 70 + 60 * Math.sin(i / 3000) + rnd() * 30; assert.equal(S.dark(B.pixels(c)), false); assert.deepEqual(read(c), []);
  assert.deepEqual(read(B.grid([[3, 3, 'Divine Orb', 0]], { cell: S.CELL / 2, lines: 24 })).map(p => [p.kind, p.items.length]), [['quad', 0]]);
});
test('Einzigartige Items: am Bild erkannt, mit Name, Platz und Groesse, Seltenes bleibt selten', { skip }, () => {
  const rnd = B.dice(21), list = [...B.pics().uniques].sort(() => rnd() - 0.5).slice(0, 90); let ok = 0, all = 0;
  for (const items of B.packed(list)) { const r = read(B.rough(B.grid(items), 5, { noise: 3 })); assert.equal(r.length, 1); for (const g of r[0].gear) if (g.unique && g.name) { const i = items.find(x => x[1] * 12 + x[0] === g.cell); assert.equal(g.name, i?.[2]); assert.deepEqual([g.w, g.h], [i[4], i[5]]); ok++; } all += items.length; }
  assert.ok(ok / all > 0.95, `${ok} von ${all}`);
  const mixed = read(B.grid([[0, 0, "Pariah's Embrace", 0, 2, 3], [2, 0, null, 0, 2, 3], [4, 0, null, 0, 2, 2], [6, 0, 'Divine Orb', 4], [7, 0, null, 0, 1, 1]]))[0]; assert.deepEqual(mixed.gear.map(g => [g.name || 'selten', g.cell, g.w, g.h]).sort((a, b) => a[1] - b[1]), [["Pariah's Embrace", 0, 2, 3], ['selten', 2, 2, 3], ['selten', 4, 2, 2], ['selten', 7, 1, 1]]); assert.deepEqual(by(mixed), { 'Divine Orb': 4 });
});
test('Ein Fach wird an seinem Inhalt wiedererkannt', { skip }, () => {
  const a = [[0, 0, "Pariah's Embrace", 0, 2, 3], [2, 0, 'Legionstride', 0, 2, 2], [5, 5, null, 0, 2, 3], [9, 9, 'Divine Orb', 4]], b = [[0, 0, 'Wulfsbane', 0, 2, 4], [2, 0, 'Soul Mantle', 0, 2, 3], [9, 9, 'Chaos Orb', 4]], print = (l, s) => new Map(read(B.rough(B.grid(l), s, { noise: 3 }))[0].cells);
  assert.ok(S.sameShare(print(a, 1), print(a, 2)) > 0.95); assert.ok(S.sameShare(print(a, 1), print([...a, [11, 11, 'Vaal Orb', 1]], 2)) > 0.8); assert.ok(S.sameShare(print(a, 1), print(b, 2)) < 0.4); assert.equal(S.sameShare(new Map(), new Map()), 0);
});
test('Wert von Ausruestung: einzigartig mit Liste, selten erst nach der Item-Taste', () => {
  const b = [0, 0, 0.05, 0.05], U = { core: CUR.core, lines: [{ name: 'Legionstride', baseType: 'Rough Greaves', primaryValue: 2, listingCount: 90, corrupted: false }, { name: 'Legionstride', baseType: 'Rough Greaves', primaryValue: 9, listingCount: 900, corrupted: true }, { name: 'Wulfsbane', baseType: 'Painted Tower Shield', primaryValue: 1, listingCount: 2, corrupted: false }] };
  const place = { kind: 'grid', area: b, items: [{ cell: 40, name: null, count: 3, box: b }], gear: [{ cell: 0, w: 2, h: 2, box: b, unique: true, name: 'Legionstride' }, { cell: 2, w: 2, h: 4, box: b, unique: true, name: 'Wulfsbane' }, { cell: 5, w: 2, h: 3, box: b }, { cell: 8, w: 2, h: 3, box: b }, { cell: 100, w: 1, h: 1, box: b, unique: true, name: null }] };
  const data = a => ({ ...(a.list === 'stash' ? slim(U, 'stash') : slim(CUR, 'exchange')), seen: 1 }), h = P.hoard(place, data, [], 15); assert.deepEqual(h.items.map(i => i.state), ['name', 'ok', 'ok', 'gear', 'gear', 'name']); assert.equal(h.chaos, 45); assert.equal(h.gear, 2); assert.deepEqual(h.items.slice(1, 3).map(i => [i.name, i.est]), [['Schritt der Legion', false], ['Wolfsfluch', true]]);
  const e = [{ cell: 18, name: 'Probe', div: 4, est: true }, { cell: 40, name: 'Divine Orb', ask: { list: 'exchange', type: 'Currency', name: 'Divine Orb', count: 3 }, div: 0 }], k = P.hoard(place, data, e, 15); assert.deepEqual([k.chaos, k.gear, k.unread], [45 + 60 + 45, 1, 1]); assert.ok(k.est && k.best[0].chaos === 60 && k.best[0].name === 'Probe');
  assert.deepEqual(P.types([{ ...place, extra: e }]).map(t => t.type).sort(), ['Currency', 'UniqueArmours']); assert.equal(P.asked('Gibt es nicht', true), null); assert.equal(P.hoard(place, () => null, e, 15).load, 3);
});
test('Wert: Summe, Rangliste, und was fehlt, steht dabei', () => {
  const b = [0, 0, 0.05, 0.05], place = { kind: 'bag', area: b, hidden: false, gear: [{ cell: 0, w: 1, h: 1, box: b }, { cell: 1, w: 1, h: 1, box: b }], items: [['Divine Orb', 2], ['Exalted Orb', 40], ['Divine Orb', 1], ['Exalted Orb', null], [null, 3], ['Gibt es nicht', 1]].map(([name, count]) => ({ name, count, box: b })) };
  const h = P.hoard(place, a => (a.type === 'Currency' ? { ...slim(CUR, 'exchange'), seen: 1 } : null)); assert.ok(Math.abs(h.chaos - (45 + 2)) < 1e-6 && Math.abs(h.div - (3 + 40 / 300)) < 1e-6); assert.deepEqual(h.best.map(x => [x.name, x.count]), [['Göttliche Sphäre', 3], ['Erhabene Sphäre', 40]]);
  assert.deepEqual([h.load, h.none, h.unread, h.gear], [0, 1, 2, 2]); assert.deepEqual(h.items.map(i => i.state), ['ok', 'ok', 'ok', 'count', 'name', 'none', 'gear', 'gear']);
  assert.equal(P.hoard(place, () => null).load, 4); assert.equal(P.hoard(place, () => undefined).chaos, 0); assert.deepEqual(P.types([place]), [{ list: 'exchange', type: 'Currency' }]);
});
test('Nur ein Bild je Druck, und die Bilder aus dem Spiel werden nicht mitverteilt', () => {
  const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), pic = src('app/picture.js'), work = src('app/stashwork.js'), main = src('app/main.js');
  assert.ok(!/setInterval|setTimeout|SendInput|keybd|mouse_event|writeFile/.test(pic + work), 'kein Dauerbetrieb, keine Eingaben, nichts auf die Platte'); assert.equal(main.match(/askReader\(ask\)/g).length, 1); assert.equal(main.match(/await other\(/g).length, 1); assert.equal(main.match(/getSources/g).length, 1); assert.equal(main.match(/\bpicture\.take\b/g), null); assert.equal(work.match(/picture\.take\(/g).length, 1);
  assert.match(src('.gitignore'), /^\/daten\/$/m); assert.doesNotMatch(src('tools/paket.js'), /vorlagen|'daten/); assert.deepEqual(fs.readdirSync(path.join(__dirname, '../app/data')).filter(f => /truhe|items\.json|windows\.json|vorlagen/.test(f)), []);
});
test('Bilder zum Erkennen holen: nur der feste Stand, nur mit richtiger Pruefsumme, nur einmal', async () => {
  const { Loot, lootLoader, HOST, FILES } = require('../app/loot'), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'poe2-loot-')), asked = []; assert.match(HOST, /^https:\/\/raw\.githubusercontent\.com\/mirodrigom\/poeden-overlay\/[0-9a-f]{40}\/main\/data\/$/); assert.ok(FILES.every(f => /^[0-9a-f]{64}$/.test(f.sha)));
  try {
    const l = new Loot({ dir: path.join(dir, 'vorlagen'), load: async u => { asked.push(u); return { status: 200, data: Buffer.from('falsch') }; } }), leer = () => assert.ok(!fs.existsSync(l.dir)); const bad = await l.get(); assert.equal(bad.why, 'weg'); assert.match(bad.error, /Prüfsumme/); leer();
    l.load = async () => { throw new Error('kein Netz'); }; assert.deepEqual(await l.get(), { why: 'net' }); l.load = async () => ({ status: 404, data: null }); assert.deepEqual(await l.get(), { why: 'weg' }); l.load = async () => ({ status: 503, data: null }); assert.deepEqual(await l.get(), { why: 'net' }); leer(); assert.equal(l.files(), null);
    await assert.rejects(lootLoader({ fetch: () => assert.fail('darf nicht laden') }, '1')('https://raw.githubusercontent.com/andere/datei'), /Fremde Adresse/);
    if (B.there) { asked.length = 0; l.load = async u => { asked.push(u); return { status: 200, data: fs.readFileSync(path.join(path.dirname(B.files[0]), path.basename(u))) }; }; const [a, b] = await Promise.all([l.get(), l.get()]); assert.ok(a.ok && b.ok); assert.deepEqual(asked, FILES.map(f => HOST + f.name)); assert.equal(l.files().length, 2); assert.deepEqual(fs.readdirSync(l.dir).sort(), ['items.json.gz', 'windows.json.gz']); assert.ok((await l.get()).ok); assert.equal(asked.length, 2, 'danach nie wieder'); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
