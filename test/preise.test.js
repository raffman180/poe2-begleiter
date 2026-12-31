'use strict';
// Preise auf der Karte: richtige Zuordnung, sparsames Laden, verstaendlicher Text. Ohne Internet.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { Core } = require('../app/core'), { slim, REV } = require('../app/engine/prices'), { PriceFeed, HOST } = require('../app/pricefeed'), { IN_WINDOW } = require('../app/engine/market'), S = require('./samples');
const core = new Core(null), P = core.prices, ask = t => P.ask(core.items.parse(t)), text = new Function(fs.readFileSync(path.join(__dirname, '../app/ui/itemcard.js'), 'utf8') + '; return priceText;')();
const plain = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
// Aufgebaut wie die echten Antworten, mit erfundenen Zahlen
const C = { rates: { exalted: 300, chaos: 15 }, primary: 'divine', secondary: 'chaos' };
const CUR = { core: C, items: [{ id: 'ex', name: 'Exalted Orb' }, { id: 'div', name: 'Divine Orb' }, { id: 'tra', name: 'Orb of Transmutation' }], lines: [{ id: 'ex', primaryValue: 1 / 300, volumePrimaryValue: 9000 }, { id: 'div', primaryValue: 1, volumePrimaryValue: 9000 }, { id: 'tra', primaryValue: 0.0004, volumePrimaryValue: 0.2 }] };
const UNI = { core: C, lines: [{ name: 'Headhunter', baseType: 'Heavy Belt', primaryValue: 50, listingCount: 900, corrupted: false }, { name: 'Headhunter', baseType: 'Heavy Belt', primaryValue: 20, listingCount: 4, corrupted: true }, { name: 'Headhunter', baseType: 'Wide Belt', primaryValue: 1, listingCount: 5000, corrupted: false }] };
const cur = (n, extra = '') => `Gegenstandsklasse: Stapelbare Währung\nSeltenheit: Währung\n${n}\n--------\n${extra}Text`;
const belt = (end = '') => `Item Class: Belts\nRarity: Unique\nHeadhunter\nHeavy Belt\n--------\nItem Level: 80\n--------\n+50 to maximum Life${end}`;

test('Deutsche Namen finden die richtige Liste', () => {
  const e = ask(S.currency); assert.deepEqual([e.list, e.type, e.name, e.count], ['exchange', 'Currency', 'Exalted Orb', 3]);
  assert.equal(ask(cur('Sphäre der Umwandlung')) || ask(cur(core.prices && [...P.wares].find(([k, v]) => v.en === 'Orb of Transmutation')[0])).name, 'Orb of Transmutation');
  assert.equal(ask(cur('Erhabene Sphäre', 'Stapelgröße: 1.234/5.000\n')).count, 1234);
  assert.deepEqual([ask(cur('Ungeschnittene Fertigkeitengemme (Stufe 19)')).name, ask(cur('Ungeschnittene Fertigkeitengemme', 'Stufe: 19\n')).name], ['Uncut Skill Gem (Level 19)', 'Uncut Skill Gem (Level 19)']);
  assert.equal(ask('Gegenstandsklasse: Unterstützungsgemmen\nSeltenheit: Gemme\nAhns Zitadelle\n--------\nUnterstützung').type, 'LineageSupportGems');
  const u = ask(S.uniqueTalisman); assert.equal(u.type, 'UniqueWeapons'); assert.equal(u.name, core.items.parse(S.uniqueTalisman).unique.en); assert.deepEqual([ask(belt()).type, ask(belt()).base, ask(belt()).corrupted, ask(belt('\n--------\nCorrupted')).corrupted], ['UniqueAccessories', 'Heavy Belt', false, true]);
});
test('Seltene, magische und unbekannte Items bekommen keinen erfundenen Preis', () => {
  for (const k of ['realDagger', 'goodTrap', 'weakTrap', 'boots', 'ringAdvanced', 'realBow', 'unid', 'gem', 'corrupted']) { assert.equal(ask(S[k]), null, k); assert.equal(core.checkItem(S[k]).ask, undefined, k); }
  assert.equal(P.ask(null), null); assert.equal(ask(cur('Gibt es nicht')), null); assert.equal(ask(belt('\n--------\nUnidentified')), null);
});
test('Jede einzigartige Item-Art hat ihre Liste', () => {
  const want = { Dagger: 'UniqueWeapons', Wand: 'UniqueWeapons', Sceptre: 'UniqueWeapons', Staff: 'UniqueWeapons', Bow: 'UniqueWeapons', Focus: 'UniqueArmours', Buckler: 'UniqueArmours', Quiver: 'UniqueArmours', Boots: 'UniqueArmours', Ring: 'UniqueAccessories', Jewel: 'UniqueJewels', Flask: 'UniqueFlasks', Charm: 'UniqueCharms' };
  for (const [cls, type] of Object.entries(want)) assert.equal(P.ask({ rarity: 'unique', kind: 'gear', cls, flags: {}, unique: { en: 'X' }, base: { n: 'Y' }, raw: '' }).type, type, cls);
});
test('Preis: richtige Basis, verderbt getrennt, unsicher bei wenig Angeboten', () => {
  const d = { ...slim(UNI, 'stash'), seen: 1 }, a = P.answer(ask(belt()), d), b = P.answer(ask(belt('\n--------\nCorrupted')), d);
  assert.deepEqual([a.div, a.ex, a.unsure], [50, 15000, false]); assert.deepEqual([b.div, b.unsure], [20, true]); assert.equal(P.answer({ ...ask(belt()), base: 'Fine Belt' }, d).state, 'none'); assert.equal(P.answer(ask(belt()), null).state, 'none');
  const x = slim({ core: { primary: 'exalted', rates: { divine: 1 / 300, chaos: 0.05 } }, items: [{ id: 'd', name: 'Divine Orb' }], lines: [{ id: 'd', primaryValue: 300, volumePrimaryValue: 1 }] }, 'exchange'); assert.ok(Math.abs(x.ex - 300) < 1e-6 && Math.abs(x.lines[0].v - 1) < 1e-9, 'andere Leitwaehrung');
  for (const j of [null, {}, { lines: [] }, { core: {}, lines: [] }, { core: C, lines: 'x' }]) assert.equal(slim(j, 'stash'), null);
});
test('Text ist verstaendlich', () => {
  const d = slim(CUR, 'exchange'), t = (n, c = 1) => plain(text(P.answer({ list: 'exchange', name: n, count: c }, d)));
  assert.equal(t('Exalted Orb', 3), 'Preis pro Stück unter 1 Chaossphäre Für 1 Chaossphäre bekommst du etwa 20 Stück.'); assert.equal(t('Divine Orb'), 'Preis 15 Chaossphären 300 Erhabene');
  assert.equal(t('Exalted Orb', 200), 'Preis pro Stück unter 1 Chaossphäre Für 1 Chaossphäre bekommst du etwa 20 Stück. Alle 200 zusammen: etwa 10 Chaossphären.');
  assert.equal(t('Orb of Transmutation', 2), 'Preis pro Stück unter 1 Chaossphäre unter 1 Erhabene Für 1 Chaossphäre bekommst du etwa 167 Stück. Alle 2 zusammen: weniger als 1 Erhabene Sphäre. Wird kaum gehandelt, der Preis ist unsicher.');
  assert.match(plain(text(P.answer(ask(belt()), slim(UNI, 'stash')))), /^Preis 750 Chaossphären 50 Göttliche Mit guten Werten/);
  assert.equal(plain(text({ ...P.answer({ list: 'exchange', name: 'Divine Orb', count: 1 }, d), chaos: null })), 'Preis etwa 1 Göttliche Sphäre', 'ohne Kurs fuer Chaossphaeren');
  for (const s of ['load', 'none', 'net', 'league']) assert.ok(!/undefined|NaN/.test(text({ state: s, league: 'A<img>' })) && !/<img>/.test(text({ state: s, league: 'A<img>' }))); assert.equal(text(undefined), '');
});
test('Verlauf der letzten 7 Tage: in Chaossphaeren, nur wenn alles da ist', () => {
  const T = (total, ...data) => ({ totalChange: total, data }), sp = { div: T(-50, -20, -50), ex: T(-10, 0, -10) }, j = { ...CUR, items: [...CUR.items, { id: 'divine', name: 'Divine Orb' }, { id: 'chaos', name: 'Chaos Orb' }], lines: [...CUR.lines.map(l => ({ ...l, id: l.id === 'div' ? 'divine' : l.id, sparkline: sp[l.id] })), { id: 'chaos', primaryValue: 1 / 15, volumePrimaryValue: 9000, sparkline: T(100, 25, 100) }] };
  const d = slim(j, 'exchange'), a = (n, m) => P.answer({ list: 'exchange', name: n, count: 1 }, d, m); assert.equal(d.rev, REV);
  // Chaos hat sich verdoppelt: Wer in Goettlichen 10 % verliert, verliert in Chaossphaeren 55 %. Die Goettliche selbst: genau die Haelfte
  assert.deepEqual([a('Exalted Orb').trend.pct, a('Divine Orb').trend.pct, a('Chaos Orb').trend.pct, a('Chaos Orb').trend.unit], [-55, -50, 100, 'div']); assert.deepEqual(a('Exalted Orb').trend.line.map(x => +x.toFixed(3)), [1, 0.8, 0.45]);
  assert.equal(a('Orb of Transmutation').trend, null, 'kaum Handel oder kein Verlauf'); assert.equal(P.answer({ list: 'exchange', name: 'Exalted Orb', count: 1 }, slim(CUR, 'exchange')).trend, null);
  const u = slim({ core: C, lines: [{ ...UNI.lines[0], sparkLine: T(20, 5, 20) }, { ...UNI.lines[2], sparkLine: T(20, 5, null) }] }, 'stash'); assert.equal(P.answer(ask(belt()), u, d).trend.pct, -40); assert.equal(P.answer(ask(belt()), u, null).trend, null, 'ohne Waehrungsliste kein Verlauf'); assert.equal(u.lines[1].t, undefined);
  const show = n => text(a(n)), x = show('Exalted Orb'); assert.match(plain(x), /^Preis In 7 Tagen −55 % unter 1 Chaossphäre /); assert.match(x, /<polyline points="2\.0,2\.0 40\.0,/); assert.match(plain(show('Chaos Orb')), /In 7 Tagen \+100 %.* Verlauf in Göttlichen gemessen/); assert.match(plain(text({ ...a('Exalted Orb'), trend: { pct: 0, line: [1, 1, 1], unit: 'chaos' } })), /In 7 Tagen gleich/);
  for (const n of ['Exalted Orb', 'Divine Orb', 'Chaos Orb']) assert.doesNotMatch(show(n), /undefined|NaN|Infinity/);
});
test('Die Karte sagt, wie alt der Preis ist', () => {
  const at = m => plain(text({ state: 'ok', ex: 2, chaos: 0.15, div: 0.01, count: 1, unique: true, unsure: true, time: Date.now() - m * 60e3 - 500 })).replace(/^.*unsicher\. /, '');
  assert.deepEqual([0, 1, 9, 59, 60, 300].map(at), ['gerade', 'vor 1 Minute', 'vor 9 Minuten', 'vor 59 Minuten', 'vor 1 Stunde', 'vor 5 Stunden'].map(x => `Richtwert von poe.ninja, ${x} abgefragt.`));
  assert.match(plain(text({ state: 'ok', ex: 2, div: 0.01, count: 1, time: Date.now() + 9e6 })), /gerade abgefragt/, 'Uhr verstellt');
});
test('Geladen wird sparsam: hoechstens alle 10 Minuten, gleichzeitig nur einmal, nach Fehlern Pause', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-preise-')); let t = 1e12, calls = [], reply = () => ({ status: 200, etag: 'W/a', json: CUR });
  const feed = () => new PriceFeed({ dir, now: () => t, load: async (u, h) => { calls.push([u, h]); return reply(); } }), a = { list: 'exchange', type: 'Currency' }, L = 'Conquerors of Wraeclast', f = feed();
  try {
    assert.equal(f.ready(a, L), null); const r = await Promise.all([f.get(a, L), f.get(a, L), f.get(a, L)]); assert.equal(calls.length, 1); assert.equal(calls[0][0], HOST + 'exchange/current/overview?league=Conquerors%20of%20Wraeclast&type=Currency'); assert.ok(r.every(x => x.data.lines.length === 3));
    assert.equal(f.last(a, 'Andere'), null); t += 9 * 60e3; assert.ok(f.ready(a, L)); await f.get(a, L); assert.equal(calls.length, 1); const g = feed(); await g.get(a, L); assert.equal(calls.length, 1, 'auch nach einem Neustart');
    t += 2 * 60e3; assert.ok(!g.ready(a, L) && g.last(a, L), 'nicht mehr frisch, aber bis zur neuen Antwort zu gebrauchen'); reply = () => ({ status: 304 }); await g.get(a, L); assert.deepEqual(calls[1][1], { 'If-None-Match': 'W/a' }); await g.get(a, L); assert.equal(calls.length, 2, 'unveraendert zaehlt als frisch');
    { const p = path.join(dir, 'Conquerors_of_Wraeclast-Currency.json'), was = fs.readFileSync(p, 'utf8'), n = calls.length, old = JSON.parse(was); delete old.rev; old.time = 0; fs.writeFileSync(p, JSON.stringify(old)); reply = () => ({ status: 200, etag: 'W/a', json: CUR }); await feed().get(a, L); assert.deepEqual(calls[n][1], {}, 'Liste aus einer alten Version wird ganz neu geholt, nicht nur bestaetigt'); calls.length = n; fs.writeFileSync(p, was); }
    t += 61 * 60e3; reply = () => { throw new Error('offline'); }; assert.ok((await g.get(a, L)).data, 'alte Preise helfen weiter'); await g.get(a, L); assert.equal(calls.length, 3, 'nach einem Fehler erst einmal Pause'); t += 25 * 60 * 60e3; assert.equal(g.last(a, L), null); assert.deepEqual(await g.get(a, L), { why: 'net' });
    reply = () => ({ status: 404 }); assert.deepEqual(await g.get(a, 'Falsche Liga'), { why: 'league' }); reply = () => ({ status: 200, json: { kaputt: 1 } }); assert.deepEqual(await g.get({ list: 'stash', type: 'UniqueJewels' }, L), { why: 'net' });
    fs.writeFileSync(path.join(dir, 'Conquerors_of_Wraeclast-Currency.json'), '{kaputt'); assert.equal(feed().ready(a, L), null); assert.ok(!/[\\/:]/.test(feed().key(a, '../../x')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('Im Fenster ueber dem Spiel gehen nur die Handelsseite und die Anmeldung auf', () => {
  for (const u of ['https://de.pathofexile.com/trade2/search/poe2/X?q=1', 'https://www.pathofexile.com/login', 'https://steamcommunity.com/openid/login?x']) assert.ok(IN_WINDOW.test(u), u);
  for (const u of ['http://www.pathofexile.com/', 'https://pathofexile.com.evil.de/', 'https://evilpathofexile.com/', 'https://evil.de/?https://www.pathofexile.com/', 'javascript:1', 'file:///c:/x', 'https://www.pathofexile.com@evil.de/']) assert.ok(!IN_WINDOW.test(u), u);
});
