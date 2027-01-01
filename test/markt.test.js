'use strict';
// Suche auf der offiziellen Handelsseite: stimmt die Adresse, die bei "Live-Preise" aufgeht?
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { Core } = require('../app/core'), { LEAGUES, CATEGORY, OWN_SITE, MAX_URL, leagueOf, least } = require('../app/engine/market'), S = require('./samples'), { classes } = require('../tools/build_norm');
const core = new Core(null), I = core.items; core.ensureChar('T', { cls: 'Shadow', level: 59, quest: 4 }); core.state.active = 'T';
const trade = require('../app/data/trade.json'), known = new Set(Object.values(trade).flat().map(([h]) => 'explicit.stat_' + h));
const find = (it, level = 59) => { const r = core.search(typeof it === 'string' ? I.parse(it) : it, level); return r && { ...r, body: JSON.parse(new URL(r.url).searchParams.get('q')) }; };
const text = (kind, base, mods, o = {}) => `Gegenstandsklasse: ${kind}\nSeltenheit: ${o.rarity || 'Selten'}\nProbe\n${base}\n--------\n${o.props ? o.props + '\n--------\n' : ''}Gegenstandsstufe: ${o.ilvl || 70}\n--------\n${mods.join('\n')}${o.end ? '\n--------\n' + o.end : ''}`;
const stats = b => b.query.stats[0].filters, live = b => stats(b).filter(f => !f.disabled), by = (b, id) => stats(b).find(f => f.id === id);

test('Widerstaende und Leben werden zusammengezaehlt und etwas niedriger gesucht', () => {
  const r = find(text('Ringe', 'Eisenring', ['+80 zu maximalem Leben', '+30% zu Feuerwiderstand', '+10% zu allen Elementarwiderständen', '+20% zu Chaoswiderstand', '+15 zu Stärke']));
  assert.equal(by(r.body, 'pseudo.pseudo_total_life').value.min, Math.floor((80 + 30) * 0.9)); // 15 Staerke geben 30 Leben, so zaehlt auch die Seite
  assert.equal(by(r.body, 'pseudo.pseudo_total_elemental_resistance').value.min, 54); assert.equal(by(r.body, 'pseudo.pseudo_total_chaos_resistance').value.min, 18);
  assert.equal(by(r.body, 'pseudo.pseudo_total_strength').disabled, true, 'Attribute engen die Suche nicht ein');
  assert.equal(r.body.query.filters.type_filters.filters.category.option, 'accessory.ring'); assert.equal(r.body.sort.price, 'asc'); assert.equal(live(r.body).length, 3);
});
test('Welche Werte an sind, haengt nicht davon ab, wie niedrig der eigene Charakter ist', () => {
  const T = text('Ringe', 'Eisenring', ['+60 zu maximalem Leben', '+30% zu Feuerwiderstand', '+20% zu Kältewiderstand', '+12 zu Stärke']), ids = L => live(find(T, L).body).map(f => f.id).sort();
  for (const L of [1, 20, 59, 82]) assert.deepEqual(ids(L), ['pseudo.pseudo_total_elemental_resistance', 'pseudo.pseudo_total_life'], `Stufe ${L}`);
});
test('Waffen: gesucht wird der Schaden im Ganzen, unwichtige Werte bleiben aus', () => {
  const r = find(S.realDagger), eq = r.body.query.filters.equipment_filters.filters, it = I.parse(S.realDagger);
  assert.ok(eq.dps.min <= it.dps.total && eq.dps.min >= it.dps.total * 0.85, `${eq.dps.min} zu ${it.dps.total}`); assert.equal(live(r.body).length, 0);
  assert.ok(!stats(r.body).some(f => /1509134228|709508406|1335054179/.test(f.id)), 'Waffenschaden steckt schon im Gesamtschaden');
  const light = find(S.unusableTrap), id = 'explicit.stat_' + trade['#% increased Light Radius'][0][0]; assert.equal(by(light.body, id).disabled, true);
  const trap = find(S.goodTrap); assert.deepEqual(live(trap.body).map(f => f.id), ['explicit.stat_' + trade['# to Level of all Trap Skills'][0][0]]); assert.equal(live(trap.body)[0].value.min, 1, 'Stufen bleiben genau');
});
test('Gleicher Text, andere Bedeutung: am Amulett zaehlt der globale Wert, an der Ruestung die Verteidigung', () => {
  const a = find(text('Amulette', I.bases.find(b => b.c === 'Amulet').d, ['30% erhöhte Rüstung', '+40 zu Treffgenauigkeit'])), ids = stats(a.body).map(f => f.id);
  assert.ok(ids.includes('explicit.stat_2866361420'), ids.join()); assert.ok(!ids.includes('explicit.stat_1062208444')); assert.ok(ids.includes('explicit.stat_803737631'));
  const bow = stats(find(S.realBow).body).map(f => f.id); assert.ok(bow.includes('explicit.stat_691932474'), bow.join());
});
test('Einzigartige Items werden mit Namen gesucht, auf Deutsch und auf Englisch', () => {
  const r = find(S.uniqueTalisman), q = r.body.query; assert.equal(new URL(r.url).host, 'de.pathofexile.com'); assert.equal(q.name, I.parse(S.uniqueTalisman).unique.de); assert.equal(q.filters.type_filters.filters.rarity.option, 'unique'); assert.equal(live(r.body).length, 0);
  const en = find('Item Class: Belts\nRarity: Unique\nHeadhunter\nHeavy Belt\n--------\nItem Level: 80\n--------\n+50 to maximum Life'); assert.equal(new URL(en.url).host, 'www.pathofexile.com'); assert.deepEqual([en.body.query.name, en.body.query.type], ['Headhunter', 'Heavy Belt']);
});
test('Ohne sinnvolle Suche gibt es keinen Knopf, verderbte Items schliessen nichts aus', () => {
  for (const k of ['unid', 'currency', 'gem']) { assert.equal(find(S[k]), null, k); assert.equal(core.checkItem(S[k]).market, undefined, k); assert.equal(core.priceUrl(S[k]), null); }
  assert.equal(core.priceUrl('kein Item'), null); assert.equal(find(S.corrupted).body.query.filters.misc_filters, undefined); assert.equal(find(S.boots).body.query.filters.misc_filters.filters.corrupted.option, 'false');
  const white = find(text('Stiefel', I.bases.find(b => b.c === 'Boots' && b.l > 60).d, [], { rarity: 'Normal', ilvl: 80 })); assert.ok(white.body.query.type); assert.equal(white.body.query.filters.type_filters.filters.ilvl.min, 80);
});
test('Liga: Namen werden geprueft, nichts kann die Adresse verbiegen', () => {
  assert.equal(leagueOf('HC Conquerors of Wraeclast'), 'HC Conquerors of Wraeclast'); assert.equal(leagueOf(' Meine Liga (PL12345) '), 'Meine Liga (PL12345)');
  for (const x of ['', '   ', '..', null, 5, 'a/../../b', 'x?q=1', 'x#y', 'a'.repeat(61)]) assert.equal(leagueOf(x), LEAGUES[0], String(x));
  core.state.settings.league = 'Standard'; assert.match(core.priceUrl(S.boots), /^https:\/\/de\.pathofexile\.com\/trade2\/search\/poe2\/Standard\?q=/); core.state.settings.league = LEAGUES[0];
  for (const x of ['https://de.pathofexile.com.evil.de/trade2/search/poe2/x', 'http://www.pathofexile.com/trade2/search/poe2/x', 'https://www.pathofexile.com/api/trade2/search']) assert.ok(!OWN_SITE.test(x), x);
  assert.deepEqual([least(100), least(9), least(3.5), least(30, true)], [90, 9, 3.1, 30]);
});
test('Haken und Suchart: der Spieler bestimmt, wonach gesucht wird', () => {
  const T = text('Ringe', 'Eisenring', ['+80 zu maximalem Leben', '+30% zu Feuerwiderstand', '+10% zu Kältewiderstand', '+15 zu Stärke']), get = tune => { const r = core.search(I.parse(T), 59, tune); return { ...r, body: JSON.parse(new URL(r.url).searchParams.get('q')) }; }, life = 'pseudo.pseudo_total_life', res = 'pseudo.pseudo_total_elemental_resistance';
  const near = get(); assert.equal(near.mode, 'near'); assert.deepEqual(near.picks.filter(p => p.on).map(p => p.key).sort(), ['life', 'res']); assert.deepEqual(near.picks.find(p => p.key === 'res').from, [1, 2], 'beide Widerstaende haengen am selben Haken');
  const off = get({ flip: ['life'] }); assert.equal(by(off.body, life).disabled, true); assert.equal(live(off.body).length, 1); const more = get({ flip: ['str'] }); assert.equal(live(more.body).length, 3); assert.ok(more.on.some(x => /^Stärke ab/.test(x)));
  assert.equal(by(get({ mode: 'exact' }).body, life).value.min, 110); assert.equal(by(near.body, life).value.min, 99); assert.equal(by(get({ mode: 'wide' }).body, life).value.min, 82); assert.equal(by(get({ mode: 'exact' }).body, res).value.min, 40);
  const none = get({ flip: ['life', 'res'] }); assert.equal(none.none, true); assert.equal(core.priceUrl(T, { flip: ['life', 'res'] }), null, 'ohne Haken keine Suche'); assert.equal(get({ mode: '__proto__', flip: ['gibtsnicht'] }).url, near.url);
  const d = core.search(I.parse(S.realDagger), 59), sum = d.picks.find(p => p.key === 'dps'); assert.ok(sum.on && sum.sum && sum.from.length === 3 && sum.value === '95' && !sum.then, JSON.stringify(sum));
  const s = core.search(I.parse(S.shopSword), 73).picks.find(p => p.key === 'dps'); assert.deepEqual([s.value, s.then], ['330', 'mit 20 % Qualität 386'], 'gezeigt wird der Schaden von jetzt, gesucht mit 20 % Qualitaet wie auf der Handelsseite'); assert.match(core.search(I.parse(S.shopSword), 73).what + core.search(I.parse(S.shopSword), 73).on.join(), /Schaden pro Sekunde ab 34\d/);
});
test('Praefix, Suffix und Level: dieselben Zahlen wie im Item-Text des Spiels', () => {
  const plain = S.realDagger.replace(/^\{ .* \}\n/gm, '').replace(/(\d)\([\d.,]+[-–][\d.,]+\)/g, '$1'), a = I.parse(S.realDagger), b = I.affixLevels(I.parse(plain)); assert.doesNotMatch(plain, /Level/);
  assert.deepEqual(b.map(x => [x.side, x.level]), a.mods.map(m => [m.type, m.tier])); assert.ok(b.every(x => x.of >= x.level));
  assert.deepEqual(I.affixLevels(I.parse(S.uniqueTalisman)).filter(Boolean), []); let n = 0, ok = 0;
  for (const cls of classes) for (const it of I.sample(cls, 82, 12)) I.affixLevels({ ...it, rarity: 'rare' }).forEach((x, i) => { if (it.mods[i].type === 'implicit') { assert.equal(x, null); return; } n++; if (x?.level) { ok++; assert.ok(x.level >= 1 && x.level <= x.of && ['prefix', 'suffix'].includes(x.side)); } });
  assert.ok(ok / n > 0.97, `${ok} von ${n}`);
});
test('Gewuerfelte Items: Adresse passt immer, und jedes Item findet sich mit seiner eigenen Suche selbst', () => {
  let n = 0; const pseudo = /^pseudo\.pseudo_(total_(life|mana|elemental_resistance|chaos_resistance|strength|dexterity|intelligence|all_attributes|energy_shield)|increased_(energy_shield|movement_speed))$/;
  for (const cls of classes) for (const level of [20, 59, 82]) for (const it of I.sample(cls, level, 12)) {
    const r = find({ ...it, raw: 'Seltenheit: Selten\n' + n, rarity: 'rare', kind: 'gear' }, level); n++;
    assert.ok(r.url.length <= MAX_URL && OWN_SITE.test(r.url), `${cls} ${r.url.length}`); const f = stats(r.body), eq = r.body.query.filters.equipment_filters?.filters || {};
    for (const x of f) { assert.ok(known.has(x.id) || pseudo.test(x.id), x.id); assert.ok(!x.value || x.value.min > 0, JSON.stringify(x)); }
    assert.equal(new Set(f.map(x => x.id)).size, f.length, 'kein Wert doppelt'); assert.ok(live(r.body).length + (eq.dps ? 1 : 0) <= 3); assert.ok(live(r.body).length + Object.keys(eq).length >= 1 || !f.length, cls);
    if (CATEGORY[cls] && f.length) assert.equal(r.body.query.filters.type_filters.filters.category?.option, CATEGORY[cls]);
    for (const [k, p] of [['ar', 'arm'], ['ev', 'eva'], ['es', 'es']]) if (eq[k]) assert.ok(eq[k].min <= (I.upgraded(it, false) || it).props[p], cls);
    const res = by(r.body, 'pseudo.pseudo_total_chaos_resistance'); if (res) assert.ok(res.value.min <= it.mods.filter(m => /Chaos/.test(m.ref)).reduce((a, m) => a + m.value, 0));
  }
  assert.ok(n > 1000, String(n));
});
test('Ins Internet gehen nur pricefeed.js (Listen von poe.ninja) und loot.js (einmal die Bilder zum Erkennen)', () => {
  const files = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
  assert.equal(require('../app/pricefeed').HOST, 'https://poe.ninja/poe2/api/economy/'); assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../app/main.js'), 'utf8').replace('loader(net,', '').replace('lootLoader(net,', '').replace("r.why === 'net'", '').replace("dialog, net, powerMonitor } = require('electron')", ''), /\bnet\b/);
  for (const f of files(path.join(__dirname, '../app')).filter(f => !/[\\/](pricefeed|loot)\.js$/.test(f))) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|require\(['"](node:)?(https?|net|tls|http2|dgram)['"]\)|\bnet\.request/, f);
});
