'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { Core } = require('../app/core');
const { LogWatcher, parseLine, steamDirs } = require('../app/engine/log');
const C = require('../app/engine/campaign');
const { KEYSTONES } = require('../app/engine/guide');
const T = '2026/12/24 12:00:00 123456 abc [INFO Client 1234] : ';
const lines = [T + 'Tester (Schatten) hat Stufe 2 erreicht.', T + 'Du hast 2 passive Fertigkeitspunkte erhalten.', '2026/12/24 12:00:01 1 a [DEBUG Client 1] Generating level 17 area "G2_10_1" with seed 1', T + 'Tester (Schatten) hat Stufe 3 erreicht.'];

test('Logzeilen: Stufe, Gebiet, Punkte; Chat wird ignoriert', () => {
  assert.deepEqual(lines.map(l => parseLine(l)?.type), ['level', 'points', 'area', 'level']);
  for (const p of ['#', '@From ', '%', '$', '&']) assert.equal(parseLine(`2026/12/24 12:00:00 1 a [INFO Client 1] ${p}Boeser: Tester (Schatten) hat Stufe 99 erreicht.`), null, p);
});
test('Log live: erst Bestand, dann nur neue, auch geteilte Zeilen', async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'poe2b-')), 'Client.txt'); fs.writeFileSync(f, lines.join('\r\n') + '\r\n');
  const w = new LogWatcher(f), ev = []; w.on('event', e => ev.push(e)); const j = await w.start(0);
  assert.equal(j.chars.Tester.level, 3); assert.equal(j.chars.Tester.points, 2); assert.equal(j.areaId, 'G2_10_1'); assert.equal(ev.length, 0);
  const add = Buffer.from(T + 'Tester (Mönch) hat Stufe 4 erreicht.\r\n'), cut = add.indexOf(Buffer.from('ö')) + 1; // mitten im Umlaut
  fs.appendFileSync(f, add.subarray(0, cut)); await w.read(true); assert.equal(ev.length, 0); fs.appendFileSync(f, add.subarray(cut)); await w.read(true);
  assert.equal(ev.length, 1); assert.equal(ev[0].level, 4); assert.equal(ev[0].cls, 'Mönch'); fs.rmSync(path.dirname(f), { recursive: true });
});
test('Log: angehalten, bevor es fertig gelesen ist, meldet es sich nicht mehr', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2b-')), f = path.join(d, 'Client.txt'); fs.writeFileSync(f, lines.join('\r\n') + '\r\n');
  const w = new LogWatcher(f); let n = 0; w.on('ready', () => n++); const p = w.start(5); w.stop(); await p; assert.equal(n, 0); assert.equal(w.timer, null); fs.rmSync(d, { recursive: true });
});
test('Spiel in einem anderen Steam-Ordner wird gefunden', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2b-')), f = path.join(d, 'libraryfolders.vdf'); fs.writeFileSync(f, '"libraryfolders"\n{\n "0"\n {\n  "path"\t\t"C:\\\\Steam"\n }\n "1"\n {\n  "path"\t\t"G:\\\\Meine Spiele"\n }\n}');
  assert.deepEqual(steamDirs(f), ['C:\\Steam\\steamapps\\common\\Path of Exile 2', 'G:\\Meine Spiele\\steamapps\\common\\Path of Exile 2']); assert.deepEqual(steamDirs(path.join(d, 'fehlt')), []); fs.rmSync(d, { recursive: true });
});
test('Alle Punkte zurueckgenommen: auch die App steht wieder bei null', () => {
  const c = new Core(null), al = (id, on = true) => ({ type: 'alloc', on, key: c.tree.nodes[id].s }), order = c.plan(c.builds.get('shadow-trapper'), []).order.slice(0, 6), flow = [];
  for (let i = 0; i < 6; i++) flow.push({ type: 'level', name: 'A', cls: 'Schatten', level: i + 2 }, al(order[i])); c.ensureChar('A', { cls: 'Shadow', level: 7 }); c.state.active = 'A'; c.setLog(flow); assert.ok(c.syncPoints()); assert.equal(c.char().taken.length, 6);
  for (const id of order.slice().reverse()) { c.log.feed(al(id, false)); c.syncPoints(); } assert.equal(c.char().taken.length, 0); assert.equal(c.points().open, 6); assert.ok(c.synced.has('A'));
});
test('Atlas-Punkte schalten die automatische Erkennung nicht ab: der Fehler vom 31.12.', () => {
  const c = new Core(null), order = c.plan(c.builds.get('shadow-trapper'), []).order.slice(0, 3), flow = []; for (let i = 0; i < 3; i++) flow.push({ type: 'level', name: 'A', cls: 'Schatten', level: i + 2 }, { type: 'alloc', on: true, key: c.tree.nodes[order[i]].s });
  const atlas = parseLine('2026/12/31 12:00:00 1 a [DEBUG Client 1] Successfully allocated passive skill id: AtlasIncursionSmall8, name: Probe'); assert.equal(atlas.key, 'AtlasIncursionSmall8'); flow.push(atlas);
  c.ensureChar('A', { cls: 'Shadow', level: 4 }); c.state.active = 'A'; c.setLog(flow); assert.ok(c.syncPoints()); assert.equal(c.char().taken.length, 3); c.log.feed({ type: 'alloc', on: true, key: 'gibtsnicht' }); assert.ok(!c.syncPoints(), 'andere Luecken zaehlen weiter');
});
test('Kampagne: 24 Punkte, alle Gebiete bekannt', () => {
  assert.equal(C.BONUS.filter(b => b.kind === 'points').reduce((s, b) => s + (b.n || +(b.t.match(/\+(\d+)/) || [0, 0])[1]), 0), 24);
  for (const b of C.BONUS) assert.ok(C.AREAS[b.area], b.id + ' ' + b.area); assert.equal(new Set(C.BONUS.map(b => b.id)).size, C.BONUS.length);
  let l = 0; for (let i = 1; i <= 123; i++) { const x = C.levelForPoint(i); assert.ok(x >= l && x <= 100); l = x; }
});
test('Alle Schluesselknoten sind erklaert', () => { const c = new Core(null); for (const id in c.tree.nodes) { const n = c.tree.nodes[id]; if (n.t === 'k' && !n.a) assert.ok(KEYSTONES[id]?.length === 3, n.d); } });
test('Ablauf: setzen, zurueck, Stufe, Belohnung, Umskillen, Speichern', () => {
  const c = new Core(null); assert.equal(c.overlay().ready, false); c.ensureChar('A', { cls: 'Shadow', level: 18, quest: 4 }); c.state.active = 'A'; c.setBuild('shadow-trapper');
  assert.deepEqual([c.points().total, c.points().open], [21, 21]); const first = c.overlay().next[0].id; c.takeNext(); assert.equal(c.char().taken[0], first); c.undoTake(); assert.equal(c.char().taken.length, 0);
  for (let i = 0; i < 130; i++) c.takeNext(); assert.equal(c.char().taken.length, 123); assert.equal(c.overlay().next.length, 0); assert.equal(c.overlay().mini, null);
  c.setTaken(c.plan(c.builds.get('shadow-dagger'), []).order.slice(0, 40)); const r = c.respec(); assert.equal(r.keep.length + r.drop.length, 40); assert.ok(r.drop.length > 0 && c.tree.validate('Shadow', r.keep).ok);
  c.setZone('G2_8', 28); const h = c.overlay().here; assert.ok(h.length); c.char().bonus[h[0].id] = true; assert.equal(c.overlay().here.length, h.length - 1);
  const d = new Core(JSON.parse(JSON.stringify(c.state))); assert.deepEqual(d.view().route, c.view().route); assert.equal(d.char().level, 18);
});
test('Unbekannte Gebiete stoeren nicht', () => {
  const c = new Core(null); c.ensureChar('A', { cls: 'Shadow', level: 19, quest: 4 }); c.state.active = 'A'; c.setBuild('shadow-trapper');
  for (const z of ['Conquerors_Caravan', 'HideoutXY', '', null, undefined]) { c.setZone(z, 20); const o = c.overlay(); assert.equal(o.here.length, 0); assert.equal(o.act, 2); assert.ok(o.next.length); }
});
test('Kaputte oder alte Einstellungen stuerzen nicht ab', () => {
  for (const s of [{}, { chars: {} }, { settings: {} }, { active: 'weg', chars: {} }, { chars: { A: { name: 'A', cls: 'Shadow', level: 5, build: 'gibtsnicht' } }, active: 'A' }]) { const c = new Core(s); assert.equal(c.overlay().ready, false); c.view(); }
});
test('Quest-Punkte aus dem Log haken die passenden Belohnungen ab', () => {
  const c = new Core(null), pts = C.BONUS.filter(b => b.kind === 'points'); c.ensureChar('A', { cls: 'Shadow', level: 18, quest: 4 }); c.state.active = 'A';
  c.syncBonus(); assert.deepEqual(Object.keys(c.char().bonus), pts.slice(0, 2).map(b => b.id)); c.syncBonus(); assert.equal(Object.keys(c.char().bonus).length, 2);
  c.setZone(pts[3].area); c.char().quest = 6; c.syncBonus(); assert.ok(c.char().bonus[pts[3].id]); assert.ok(!c.char().bonus[pts[2].id]);
  const d = new Core(null); d.ensureChar('B', { cls: 'Monk', level: 90, quest: 24 }); d.syncBonus(d.state.chars.B); assert.equal(Object.keys(d.state.chars.B.bonus).length, pts.length);
});
// ---------------------------------------------------------------- Gesetzte Punkte aus der Logdatei
const up = (n, l, cls = 'Schatten') => `${T}${n} (${cls}) hat Stufe ${l} erreicht.`, quest = T + 'Du hast 2 passive Fertigkeitspunkte erhalten.';
const setz = (c, id, un = '') => `2026/12/24 12:00:00 1 a [DEBUG Client 1] Successfully ${un}allocated passive skill id: ${c.tree.nodes[id].s}, name: ${c.tree.nodes[id].d}`;
const flow = l => l.map(parseLine).filter(Boolean);
function held(level = 18, quests = 0) { const c = new Core(null); c.ensureChar('A', { cls: 'Shadow', level, quest: quests }); c.state.active = 'A'; c.setBuild('shadow-dagger'); return c; }
test('Logzeilen: gesetzt und zurueckgenommen, Waffenset zaehlt nicht extra, Chat kann nichts vortaeuschen', () => {
  const c = held(), id = c.route()[0], l = setz(c, id); assert.deepEqual([parseLine(l).type, parseLine(l).on, parseLine(l).key], ['alloc', true, c.tree.nodes[id].s]); assert.equal(parseLine(setz(c, id, 'un')).on, false);
  assert.equal(parseLine(T + 'Du hast 2 passive Fertigkeitspunkte für das Waffenset erhalten.'), null); assert.equal(parseLine(T + 'Du hast 1 passiven Fertigkeitspunkt erhalten.').n, 1); assert.equal(parseLine(T + 'You have received 2 Passive Skill Points.').n, 2);
  for (const p of ['#', '@From ', '%', '$', '&', ': ']) assert.notEqual(parseLine(`2026/12/24 12:00:00 1 a [INFO Client 1] ${p}Boeser: ] Successfully allocated passive skill id: ${c.tree.nodes[id].s}, name: x`)?.type, 'alloc', p);
});
test('Punkte aus dem Log: genau wie im Spiel, trotz Mitspieler, Quest, Attributwechsel und Ruecknahme', () => {
  for (const friend of ['Waldläuferin', 'Schatten']) {
    const c = held(3, 0), r = c.plan(c.builds.get('shadow-dagger'), []).order, L = []; let n = 0; c.char().taken = r.slice(0, 5); // von Hand verzaehlt
    for (let l = 2; l <= 14; l++) { L.push(up('A', l), setz(c, r[n++])); if (l % 3 === 0) L.push(up('Freund', l, friend)); if (l === 10) L.push(quest, setz(c, r[n++]), setz(c, r[n++])); }
    L.push(setz(c, r[n - 1]), setz(c, r[n - 1], 'un'), setz(c, r[n - 1])); const asc = Object.keys(c.tree.nodes).find(i => c.tree.nodes[i].a === 'Shadow1' && c.tree.nodes[i].t === 'n'); L.push(setz(c, asc));
    c.setLog(flow(L)); assert.equal(c.syncPoints(), true, friend); assert.equal(n, 15); assert.deepEqual([...c.char().taken].sort(), r.slice(0, 15).sort(), friend); assert.deepEqual([c.char().level, c.char().quest], [14, 2]);
    assert.deepEqual(c.points(), { total: 15, spent: 15, open: 0 }); assert.equal(c.view().char.sync, true); assert.equal(c.overlay().sync, true);
    c.log.feed(parseLine(up('A', 15))); c.syncPoints(); assert.equal(c.points().open, 1); const next = c.overlay().next[0].id; c.log.feed(parseLine(setz(c, next))); c.syncPoints(); assert.equal(c.points().open, 0); assert.ok(c.char().taken.includes(next));
    c.state.settings.autoPts = false; assert.equal(c.syncPoints(), false); assert.equal(c.overlay().sync, false); // abgeschaltet: wieder von Hand
  }
});
test('Log mit Luecke: nichts ueberschreiben', () => {
  const c = held(12, 2), r = [...c.route()]; c.setTaken(r.slice(0, 8)); const was = [...c.char().taken];
  c.setLog(flow([up('A', 9), setz(c, r[7]), up('A', 12)])); assert.equal(c.syncPoints(), false); assert.deepEqual(c.char().taken, was);
  c.setLog(flow([up('A', 2), setz(c, r[40])])); assert.equal(c.syncPoints(), false); assert.deepEqual(c.char().taken, was); c.setLog(null); assert.equal(c.syncPoints(), false);
});
test('Zweiter Charakter derselben Klasse und neuer Charakter mit altem Namen', () => {
  const c = held(4), r = c.plan(c.builds.get('shadow-dagger'), []).order; c.ensureChar('B', { cls: 'Shadow', level: 3 });
  const a = [up('A', 2), setz(c, r[0]), up('A', 3), setz(c, r[1]), up('A', 4), setz(c, r[2])], b = [up('B', 2), setz(c, r[0]), up('B', 3), setz(c, r[1])];
  c.setLog(flow([...a, ...b])); c.syncPoints(); c.syncPoints(c.state.chars.B); assert.equal(c.char().taken.length, 3); assert.equal(c.state.chars.B.taken.length, 2);
  c.setLog(flow([...a, up('A', 2), setz(c, r[0])])); assert.equal(c.log.chars.A.taken.length, 1);
});
test('Belohnung abhaken zaehlt ohne Log die Punkte mit, mit Log wartet sie auf das Spiel', () => {
  const pts = C.BONUS.filter(b => b.kind === 'points').map(b => b.id), c = held(21, 4); c.syncBonus(); assert.equal(c.points().total, 24);
  c.setBonus(pts[2], true); assert.equal(c.points().total, 26); c.setBonus(pts[2], false); assert.equal(c.points().total, 24);
  const d = held(21, 4); d.setBonus(pts[0], true); d.setBonus(pts[1], true); assert.equal(d.char().quest, 4); // Zahl stand schon da
  const other = C.BONUS.find(b => b.kind !== 'points').id; d.setBonus(other, true); assert.equal(d.char().quest, 4); assert.equal(d.char().bonus[other], true);
  const e = held(3, 0), r = e.plan(e.builds.get('shadow-dagger'), []).order; e.setLog(flow([up('A', 2), setz(e, r[0]), quest, setz(e, r[1]), setz(e, r[2])])); e.char().bonus = { [pts[0]]: true, [pts[1]]: true }; e.syncPoints();
  e.setBonus(pts[1], true); assert.equal(e.char().quest, 2); assert.deepEqual(e.campaign().list.filter(b => b.wait).map(b => b.id), [pts[1]]);
});
test('Umskillen: Verbindungswege zu passenden Punkten bleiben', () => {
  const c = held(40, 10);
  for (const from of ['shadow-trapper', 'shadow-dagger']) for (const to of [...c.builds.values()].filter(b => b.cls === 'Shadow')) {
    c.char().taken = []; c.setBuild(from); c.setTaken(c.plan(c.builds.get(from), []).order.slice(0, 45)); c.setBuild(to.id); const r = c.respec(), ideal = new Set(c.plan(to, []).order);
    assert.ok(c.tree.validate('Shadow', r.keep).ok, to.id); assert.equal(r.keep.length + r.drop.length, 45); assert.ok(r.drop.every(x => !ideal.has(x.id)), to.id); if (from === to.id) assert.equal(r.drop.length, 0);
  }
});
