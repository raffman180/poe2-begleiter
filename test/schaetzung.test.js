'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { Core } = require('../app/core'), { Estimator, pattern, split } = require('../app/engine/estimate'), S = require('./samples'), probes = require('./preis-proben.json');
const core = new Core(null), I = core.items, E = core.estimator, mods = require('../app/data/mods.json'), stats = require('../app/data/stats.json'), info = E.load();
const val = (it, k = E.slot(it)) => { const { x, lost } = E.features(it, k), S = info.slots[k], o = {}; S.f.forEach((f, i) => { if (x[i]) o[f] = Math.round(x[i] * 100) / 100; }); return { o, lost }; };

test('Das Programm rechnet genau wie das Training', () => {
  assert.ok(probes.length >= 80, String(probes.length)); let n = 0;
  for (const { slot, x, model, found, out } of probes) {
    const S = E.block(slot);
    const v = E.vector(S, new Map(Object.entries(x).filter(([k]) => k[0] !== '~'))); for (const k of Object.keys(x).filter(k => k[0] === '~')) assert.ok(Math.abs(v[S.ix.get(k)] - x[k]) < 0.02, `${slot} ${k}`);
    S.tree.forEach((m, i) => { const r = E.run(m, v); assert.ok(Math.abs(r - model[i]) < 2e-3, `${slot}: ${r} statt ${model[i]}`); });
    const p = E.prices(S, v); assert.equal(p.found.length, found.length, slot); p.found.forEach((r, i) => assert.ok(Math.abs(r - found[i]) < 1e-3, `${slot}: Angebot ${i} ${r} statt ${found[i]}`)); p.out.forEach((r, i) => assert.ok(Math.abs(r - out[i]) < 2e-3, `${slot}: Preis ${i} ${r} statt ${out[i]}`)); n++;
  }
  assert.ok(n >= 80, String(n));
});
test('Gemessene Genauigkeit an Angeboten, die das Modell nie gesehen hat', () => {
  assert.ok(info.count > 600000); assert.match(info.date, /^20\d\d-\d\d-\d\d$/); assert.ok(info.rate > 50 && info.chaos > 1, 'Kurse vom Sammeltag'); assert.deepEqual(E.rates(), { ex: info.rate, chaos: info.chaos });
  const t = info.test; assert.ok(t.trade < 2.2 && t.typ < 3 && t.near > 0.36 && t.over < 0.17 && t.pair5 > 0.88, JSON.stringify(t)); // 1.16 mit demselben Massstab: trade 4.9, typ 3.5, near 0.30, over 0.55
  for (const [k, s] of Object.entries(info.slots)) { assert.ok(s.test.pair5 >= 0.7 && s.test.over < 0.45, `${k} ${JSON.stringify(s.test)}`); assert.ok(s.f.length < 254 && s.m.length === 3); assert.ok(s.o.n <= s.o.of && s.o.n > 100, k); }
});
test('Ein Preis, der verkauft: nahe am billigen Ende, nie ueber einem mindestens gleich guten', () => {
  const [under, above, mid] = info.test.sale; assert.ok(under > 0.7, `${under} der aehnlichen Angebote sind teurer`); assert.ok(above < 0.18 && above < 0.55 * mid, `Gleichgutes war billiger: ${above}, bei der Mitte ${mid}`);
  for (const { slot, x } of probes) for (const k of [1, 0.9, 1.3]) { const S = E.block(slot), v = E.vector(S, new Map(Object.entries(x).filter(([f]) => f[0] !== '~'))), R = E.rates(), p = E.prices(S, v, { ex: R.ex * k, chaos: R.chaos / k }); assert.ok(p.sale <= p.out[1] + 1e-9 && p.sale <= (p.found[0] ?? Infinity) + 1e-9 && p.sale > -8, slot); }
});
test('Eingebaute Suche: gefunden wird nur, was in allem Wichtigen mindestens so gut ist, das billigste zuerst', () => {
  for (const { slot, x } of probes) {
    const S = E.block(slot), v = E.vector(S, new Map(Object.entries(x).filter(([k]) => k[0] !== '~'))), got = E.cheap(S, v), all = E.cheap(S, v, Infinity); assert.deepEqual(got, all.slice(0, 10)); assert.ok(got.every((p, i) => !i || p >= got[i - 1]), slot);
    const need = S.o.use.map((c, j) => ({ j, i: S.c.at[c], c })).filter(n => v[n.i] > 0 && (S.f[n.i] === 'dps_total' || E.effect(S, n.c, v[n.i]) >= info.seen)), { price, count, col, code } = S.pool, slow = []; // dieselbe Suche noch einmal, einfach und langsam
    for (let i = 0, e = 0; i < price.length; i++) { const has = new Map(); for (const end = e + count[i]; e < end; e++) has.set(col[e], S.lev[col[e]][code[e] - 1]); if (need.every(n => (has.get(n.j) || 0) >= info.near * v[n.i])) slow.push(price[i] / 5000 - 7); }
    assert.deepEqual(all, slow, slot);
  }
});
test('Besser ist so gut wie nie billiger: Mehr von einem guten Wert senkt den Preis selten und dann nur wenig', () => {
  const falls = []; let n = 0; for (const { slot, x } of probes) { // Ganz streng erzwungen wurden die Preise in der Messung ungenauer (trade 1.7 -> 2.0)
    const S = E.block(slot), base = new Map(Object.entries(x).filter(([k]) => k[0] !== '~')), a = E.prices(S, E.vector(S, base)).out;
    for (const [f, v] of base) { if (/^-#|reduced|forgemark|modifiers? allowed/.test(f)) continue; const m = new Map(base); m.set(f, v * 1.3 + 1); if (/^dps_(?!total)/.test(f)) m.set('dps_total', (m.get('dps_total') || 0) + m.get(f) - v); E.prices(S, E.vector(S, m)).out.forEach((b, i) => { n++; if (b < a[i] - 1e-6) falls.push(Math.exp(b - a[i])); }); }
  }
  assert.ok(n > 2000, String(n)); assert.ok(falls.length < 0.06 * n, `${falls.length} von ${n}`); assert.ok(falls.filter(q => q < 0.9).length < 0.01 * n, `${falls.filter(q => q < 0.9).length} fallen um mehr als 10 %`); assert.ok(Math.min(...falls) > 0.55, `schlimmstens auf ${Math.min(...falls)}`);
});
test('Muster wie in den Handelsdaten', () => {
  assert.deepEqual(pattern('+45 to maximum Life'), { key: '# to maximum life', value: 45, low: 45, high: 45 }); assert.equal(pattern('Adds 10 to 20 Fire damage to Attacks').value, 15); assert.equal(pattern('Cannot be Frozen').value, 1);
  assert.deepEqual(split('+10 to Strength and Dexterity'), ['+10 to Strength', '+10 to Dexterity']); assert.deepEqual(split('+12% to Fire and Chaos Resistances'), ['+12% to Fire Resistance', '+12% to Chaos Resistance']); assert.equal(split('+5 to Strength').length, 1);
});
test('Werte vom Item landen richtig im Modell', () => {
  const it = I.parse(S.boots), { o, lost } = val(it); assert.deepEqual(lost, []); assert.ok(o['#% increased movement speed'] > 0, JSON.stringify(o)); assert.ok(o['~mods'] > 0);
  for (const k of ['realDagger', 'goodTrap', 'unusableTrap', 'realBow', 'englishBow', 'boots', 'ringAdvanced']) {
    const a = I.parse(S[k]); if (!E.slot(a)) { console.log('  keine Tabelle:', k, a.cls, a.rarity); continue; } const r = val(a); if (r.lost.length) console.log('  nicht eingerechnet', k, r.lost);
    if (a.dps && !a.mods.some(m => m.type === 'rune') && !a.props.quality) assert.ok(Math.abs(r.o.dps_total - a.dps.total) < 0.02, k); if (a.props.crit) assert.equal(r.o.crit_chance, a.props.crit);
    const g = E.guess(a); assert.ok(g.div > 0 && g.div < 5000 && g.div <= (g.better[0] ?? Infinity) + 1e-9, k); assert.ok(g.makes.length <= 4 && g.better.length <= 3);
  }
});
test('Qualitaet und Runen aendern die Schaetzung nicht', () => {
  const base = I.bases.find(b => b.c === 'Boots' && b.a?.[1] && !b.a[0] && !b.a[2] && b.l > 60), make = (q, ev, rune) => I.parse(`Item Class: Boots\nRarity: Rare\nX\n${base.n}\n--------\n${q ? `Quality: +${q}%\n` : ''}Evasion Rating: ${ev}\n--------\nItem Level: 80\n--------\n${rune ? '20% increased Armour, Evasion and Energy Shield (rune)\n--------\n' : ''}50% increased Evasion Rating\n+80 to maximum Life`);
  const v = base.a[1], a = val(make(0, Math.round(v * 1.5))).o, b = val(make(20, Math.round(v * 1.5 * 1.2))).o, c = val(make(20, Math.round(v * 1.7 * 1.2), true)).o; for (const x of [b, c]) { assert.ok(Math.abs(x.ev_norm - a.ev_norm) < 1.5, `${x.ev_norm} ${a.ev_norm}`); delete x.ev_norm; } delete a.ev_norm; assert.deepEqual(b, a); assert.deepEqual(c, a);
});
test('Mehr von einem guten Wert macht Items im Mittel teurer', () => {
  for (const [slot, f, add] of [['Ring', '~res', 30], ['Belt', '# to maximum life', 60], ['Boots', '#% increased movement speed', 15], ['Dagger', 'dps_total', 120], ['Bow', 'dps_total', 150], ['Amulet', '# to level of all melee skills', 2], ['Body Armour', '# to maximum life', 80]]) {
    const S = info.slots[slot]; if (f !== '~res' && !S.ix.has(f)) { console.log('  fehlt:', slot, f); continue; } let up = 0, n = 0;
    for (const p of probes.filter(p => p.slot === slot)) { const m = new Map(Object.entries(p.x).filter(([k]) => k[0] !== '~')), a = E.run(E.block(slot).tree[1], E.vector(S, m)); if (f === '~res') m.set('#% to cold resistance', (m.get('#% to cold resistance') || 0) + add); else { m.set(f, (m.get(f) || 0) + add); if (f === 'dps_total') m.set('dps_physical', (m.get('dps_physical') || 0) + add); } up += E.run(S.tree[1], E.vector(S, m)) - a; n++; }
    assert.ok(up / n > 0, `${slot} ${f}: ${up / n}`);
  }
});
test('Fast alle Werte, die auf seltenen Items wuerfeln, kennt das Modell', () => {
  const de = new Map(), miss = {}; let n = 0, ok = 0; for (const s of stats) if (!s.L) de.set(I.wordKey(s), [...(de.get(I.wordKey(s)) || []), s.m]);
  for (const cls of ['Ring', 'Belt', 'Amulet', 'Boots', 'Gloves', 'Helmet', 'Body Armour', 'Bow', 'Dagger', 'Trap', 'Quarterstaff', 'Wand', 'Quiver']) for (const b of I.bases.filter(b => b.c === cls && b.l >= 40).slice(0, 12)) for (const m of mods) {
    if (!I.allowed(m, new Set(b.t), cls)) continue; const lines = m.s.map(x => x.replace(/\(-?[\d.]+-(-?[\d.]+)\)/g, '$1')).map(line => { const shape = line.replace(/[+-]?\d+(\.\d+)?/g, '#').toLowerCase(), st = stats.find(s => s.L && s.m.replace(/\+#/g, '#').toLowerCase() === shape), G = st && de.get(I.wordKey(st)); let i = 0; const nums = line.match(/[+-]?\d+(?:\.\d+)?/g) || []; return G ? G[0].replace(/\+?#/g, () => nums[i++]) : line; });
    const key = `${cls}|${m.s.join('|').replace(/[\d.()-]+/g, '#')}`; if (key in miss) continue; const it = { raw: '', cls, base: b, kind: 'gear', rarity: 'rare', flags: {}, props: {}, mods: [] }; I.modLines(lines, it); it.mods.forEach(x => { x.type = 'prefix'; }); const l = it.mods.length ? E.features(it, cls).lost : lines; n++; miss[key] = l.length; if (!l.length) ok++;
  }
  const bad = Object.keys(miss).filter(k => miss[k]); if (process.env.ZEIG) console.log(bad.join('\n')); console.log(`  ${ok} von ${n} erkannt`); assert.ok(n > 200 && ok / n > 0.9, `${ok} von ${n}`);
});
const make = (cls, b, lines, props = '') => core.checkItem(`Item Class: ${cls}\nRarity: Rare\nX\n${b.n}\n--------\n${props ? `${props}\n--------\n` : ''}Item Level: 82\n--------\n${lines.join('\n')}`), best = c => I.bases.filter(b => b.c === c && !/not_for_sale/.test(b.t)).sort((a, b) => b.l - a.l)[0];
test('Schwache Items sind fast nichts wert, starke viel', () => {
  const ring = I.bases.find(b => b.n === 'Ruby Ring') || best('Ring'), low = make('Rings', ring, ['+5 to Strength', '10% increased Light Radius']).est, good = make('Rings', ring, ['+120 to maximum Life', '+40% to Fire Resistance', '+40% to Cold Resistance', '+40% to Lightning Resistance', '40% increased Rarity of Items found', '+150 to maximum Mana']).est;
  assert.ok(low.div * low.rates.ex < 5, `schwacher Ring ${low.div * low.rates.ex} ex`); assert.equal(low.better.length, 3, 'bessere gibt es genug'); assert.ok(good.div > 1, `starker Ring ${good.div} div`); assert.ok(good.makes.length > 0);
  const bow = core.checkItem(S.realBow).est; assert.ok(bow.div * bow.rates.ex < 5, `Bogen mit 59 Schaden pro Sekunde: ${bow.div * bow.rates.ex} ex`);
});
test('Was den Preis macht: die richtigen Zeilen, das staerkste zuerst', () => {
  const b = I.bases.filter(b => b.c === 'Boots' && b.a?.[1] && !b.a[0] && !b.a[2]).sort((p, q) => q.l - p.l)[0], r = make('Boots', b, ['+12 to Strength', '35% increased Movement Speed', '+110 to maximum Life', '10% increased Light Radius', '+40% to Cold Resistance'], `Evasion Rating: ${b.a[1]}`), g = r.est, line = t => r.all.rows.findIndex(x => x.text.includes(t));
  assert.equal(g.makes[0].line, line('Movement Speed'), JSON.stringify(g.makes)); assert.ok(g.makes.some(m => m.line === line('maximum Life'))); assert.ok(!g.makes.some(m => m.line === line('Light Radius') || m.line === '~def'), 'Lichtradius und nackte Basis zaehlen nicht'); assert.ok(g.makes.every((m, i, a) => m.by >= 1.3 && (!i || a[i - 1].by >= m.by)));
  const t = E.guess(I.parse(S.goodTrap)); assert.deepEqual(t.makes.map(m => m.line), ['~dps'], 'Attribute auf Waffen werden nicht genannt');
});
test('Gewuerfelte Items: Die meisten sind fast nichts wert, wie im Spiel', () => {
  const T = { fire: 'Fire', cold: 'Cold', light: 'Lightning', chaos: 'Chaos' }, prep = it => { // aus Zahlen wieder ein Item mit Text machen
    const mods = it.mods.map(m => ({ ...m, type: m.type === 'implicit' ? 'implicit' : 'prefix', text: m.ref, en: m.ref.replace(/#/g, m.value) })), props = { ...it.props }; if (it.dps) { const ph = it.dps.phys / props.aps; props.phys = [ph, ph]; for (const k in T) { const v = mods.filter(m => m.cat === 'flatw' && m.ref.includes(T[k])).reduce((a, m) => a + m.value, 0); if (v) props[k] = [v, v]; } } return { ...it, raw: '', mods, props }; };
  for (const cls of ['Amulet', 'Belt', 'Boots', 'Gloves', 'Helmet', 'Body Armour', 'Quiver', 'Wand', 'Bow', 'Dagger', 'Trap', 'Spear', 'Crossbow']) {
    const v = I.sample(cls, 64, 200).map(x => E.guess(prep(x)).div * info.rate).sort((a, b) => a - b); if (process.env.ZEIG) console.log(cls, [20, 100, 150, 180, 198].map(i => Math.round(v[i])).join(' ')); assert.ok(v[100] < 30, `${cls}: das mittlere ${v[100]} ex`); assert.ok(v[198] > 3 * v[100], `${cls}: gute sind viel teurer`);
  }
});
test('Was es nicht gibt, wird nicht geschaetzt', () => {
  for (const k of ['uniqueTalisman', 'unid', 'currency', 'gem']) assert.equal(core.checkItem(S[k]).est, undefined, k); assert.deepEqual(core.checkItem(S.weakTrap).est, { none: 'rare' }); assert.ok(core.checkItem(S.goodTrap).est.div > 0);
  core.state.settings.est = false; assert.equal(core.checkItem(S.goodTrap).est, undefined, 'ausgeschaltet'); core.state.settings.est = true;
  const axe = I.bases.find(b => b.c === 'Two Hand Axe'), t = `Item Class: Two Hand Axes\nRarity: Rare\nX\n${axe.n}\n--------\nPhysical Damage: 50-90\nCritical Hit Chance: 5.00%\nAttacks per Second: 1.20\n--------\nItem Level: 80\n--------\n+80 to Strength`; assert.deepEqual(core.checkItem(t).est, { none: 'data' }); for (const w of info.weak) assert.ok(!info.slots[w]);
  const old = core.estimator; core.estimator = new Estimator('Z:/gibt/es/nicht'); assert.deepEqual(core.checkItem(S.goodTrap).est, { none: 'data' }); assert.ok(core.checkItem(S.goodTrap).ok, 'ohne Datei geht der Rest weiter'); core.estimator = old;
});
test('Neben jedem Preis steht das Bild der richtigen Waehrung', () => {
  const { pics, estText } = ui('pics, estText'), img = h => [...h.matchAll(/<img class="coin" src="\.\.\/data\/(\w+)\.webp"/g)].map(m => m[1]), ok = { div: 4, better: [], makes: [], wide: false, lost: [], date: new Date().toISOString().slice(0, 10), league: 'A', rates: { ex: 400, chaos: 20 } };
  assert.deepEqual(img(estText(ok)), ['chaos', 'div']); assert.deepEqual(img(estText({ ...ok, div: 0.02 })), ['ex']); assert.deepEqual(img(estText({ ...ok, div: 0.5 })), ['chaos']); assert.equal(pics('<svg></svg>'), '<svg></svg>'); assert.deepEqual(img(pics('3 Königliche')), []);
  for (const k of ['chaos', 'ex', 'div']) { const f = path.join(__dirname, `../app/data/${k}.webp`); if (!fs.existsSync(f)) continue; const b = fs.readFileSync(f); // auf GitHub fehlen die Bilder
    assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWEBP', k); assert.ok(b.length < 20000, k); }
});
test('Schnell genug fuer die Taste', () => {
  const it = I.parse(S.goodTrap); E.guess(it); const t = process.hrtime.bigint(); for (let i = 0; i < 200; i++) E.guess(it); const ms = Number(process.hrtime.bigint() - t) / 2e8; assert.ok(ms < 3, `${ms} ms`);
});
const ui = names => new Function(fs.readFileSync(path.join(__dirname, '../app/ui/itemcard.js'), 'utf8') + `; return { ${names} };`)(), plain = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
test('Karte: ein einziger Preis, in einer Waehrung, die man eingeben kann, und einfache Worte', () => {
  const { estText } = ui('estText'), text = x => plain(estText(x)), d = new Date(Date.now() - 864e5), day = d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const ok = { div: 0.5, better: [0.5, 0.6, 0.6], makes: [], wide: false, lost: [], date: d.toISOString().slice(0, 10), league: 'A', rates: { ex: 400, chaos: 20 } };
  assert.equal(text(ok), `Stell es ein für geschätzt 10 Chaossphären Gleich gute oder bessere gab es am ${day} schon für 10 Chaossphären.`);
  assert.equal(text({ ...ok, div: 4, better: [], wide: true }), `Stell es ein für geschätzt 80 Chaossphären 4 Göttliche Am ${day} war kein Angebot so gut, der Preis ist unsicher.`);
  const low = { ...ok, div: 0.0125, better: [0.0125, 0.02, 0.02] }; assert.equal(text(low), `Stell es ein für geschätzt 5 Erhabene Sphären Gleich gute oder bessere gab es am ${day} schon für 5 Erhabene Sphären.`, 'billig: auch hier steht, woran man es sieht');
  const least = { ...ok, div: 0.0025, better: [0.0025, 0.0025, 0.0025] }; assert.equal(text(least), `Stell es ein für geschätzt 1 Erhabene Sphäre Verkaufen lohnt sich kaum. Gleich gute oder bessere gab es am ${day} schon für 1 Erhabene Sphäre.`); assert.match(text({ ...least, div: 0.0001 }), /geschätzt 1 Erhabene Sphäre/, 'weniger kann man nicht verlangen');
  for (const x of [ok, low, least]) assert.doesNotMatch(text({ ...x, wide: true }), /Schnell weg|Geduld|Sicherheit|unter 1/); assert.match(text({ ...ok, wide: true }), /Solche Items werden sehr verschieden teuer angeboten, der Preis ist unsicher\.$/);
  for (const g of ['S', 'A']) assert.match(plain(estText(low, g)), new RegExp(`Stark zum Tragen, aber am ${day} gab es gleich gute oder bessere schon für 5 Erhabene Sphären\\.$`), 'gute Note und kleiner Preis sind kein Widerspruch'); assert.doesNotMatch(plain(estText(low, 'B')) + plain(estText(ok, 'S')), /Stark zum Tragen/);
  const ask = (n, unit, div, below, e = low) => text({ ...e, asked: { n, unit, div, below } }).match(/Eingestellt für .*$/)[0]; assert.equal(ask(1, 'chaos', 0.05, 39), 'Eingestellt für 1 Chaossphäre: zu teuer, 39 mindestens so gute waren billiger.'); assert.equal(ask(1, 'chaos', 0.05, 1), 'Eingestellt für 1 Chaossphäre: zu teuer, 1 mindestens so gutes war billiger.'); assert.equal(ask(1, 'chaos', 0.05, 0), 'Eingestellt für 1 Chaossphäre: wahrscheinlich zu teuer.');
  assert.equal(ask(6, 'ex', 0.015, 3), 'Eingestellt für 6 Erhabene Sphären: passt.'); assert.equal(ask(2, 'chaos', 0.1, 0, ok), 'Eingestellt für 2 Chaossphären: günstig.');
  assert.match(text({ ...ok, better: [0.7, 0.8, 0.9] }), new RegExp(`Am ${day} wärst du damit der Billigste gewesen: Gleich gute oder bessere kosteten mindestens 14 Chaossphären\\.$`)); assert.match(text({ ...ok, better: [0.7] }), new RegExp(`Nur ein Angebot vom ${day} war so gut, der Preis ist unsicher\\.$`)); assert.match(text({ ...ok, better: [0.7, 0.8] }), /Nur 2 Angebote vom .* waren so gut, der/);
  assert.match(text({ ...ok, date: '2025-01-05' }), / am 5\. Januar schon für .* Die Angebote sind vom 5\. Januar und schon alt\./); assert.match(text({ ...ok, other: true, lost: ['a', 'b', 'c'] }), / Die Preise sind aus der Liga A\. .* Nicht eingerechnet: a; b und mehr\.$/); assert.doesNotMatch(estText({ ...ok, lost: ['<img>'], league: '<img>', other: true }), /<img>/);
});
test('Schon eingestellt: zaehlt, wie viele mindestens so gute billiger waren', () => {
  const g = (t, R) => E.guess(I.parse(S.shopSword.replace('~b/o 1 chaos', t)), R), one = g('~b/o 1 chaos'), R = E.rates(); assert.ok(Math.abs(one.asked.div - 1 / R.chaos) < 1e-9); assert.ok(one.asked.below >= 3 && one.asked.div > one.div * 5, JSON.stringify(one));
  const n = ['~b/o 1 exalted', '~b/o 10 exalted', '~b/o 1 chaos', '~b/o 1 divine'].map(t => g(t).asked.below); assert.deepEqual(n, [...n].sort((a, b) => a - b), 'teurer eingestellt, mehr billigere'); assert.equal(E.guess(I.parse(S.goodTrap)).asked, null); assert.deepEqual(g('~b/o 1 chaos').lost, []);
  const t = process.hrtime.bigint(), it = I.parse(S.shopSword); for (let i = 0; i < 100; i++) E.guess(it); const ms = Number(process.hrtime.bigint() - t) / 1e8; assert.ok(ms < 8, `${ms} ms`);
});
test('Kurse aendern sich: Angebote behalten den Preis in ihrer Waehrung', () => {
  const then = E.rates(), now = { ex: then.ex * 0.92, chaos: then.chaos * 0.76 }, t = E.today(now), same = E.today(then), is = (a, b, why) => assert.ok(Math.abs(a / b - 1) < 1e-9, `${why}: ${a} statt ${b}`); // so weit ging es am 30.12. an einem Tag
  for (const n of [1, 3, 10, 25, 34]) is(Math.exp(t.offer(Math.log(n / then.chaos))) * now.chaos, n, `${n} Chaossphaeren bleiben`); for (const n of [1, 5, 50, 150]) is(Math.exp(t.offer(Math.log(n / then.ex))) * now.ex, n, `${n} Erhabene bleiben`); for (const n of [1, 2, 7, 400]) is(Math.exp(t.offer(Math.log(n))), n, `${n} Goettliche bleiben`);
  for (let p = -6; p < 7; p += 0.37) { assert.equal(same.model(p), p); assert.equal(same.offer(p), p); }
  const at = c => (Math.exp(t.model(Math.log(c / then.chaos))) * now.chaos) / c; assert.ok(at(10) > 0.88 && at(10) < 1.03, `um 10 Chaossphaeren wird meist in Chaos eingestellt: ${at(10)}`); is(at(200), 0.76, 'teure Items stehen in Goettlichen da');
  for (const ex of [0.2, 0.6, 1, 1.7, 6]) for (const chaos of [0.2, 0.6, 1, 1.7, 6]) { const u = E.today({ ex: then.ex * ex, chaos: then.chaos * chaos }); let last = -Infinity; for (let p = -8; p < 8; p += 0.01) { const q = u.model(p); assert.ok(q > last, `Teurer bleibt teurer: ${p} bei ${ex}/${chaos}`); assert.ok(Math.abs(q - p) <= Math.LN2 + 1e-9); last = q; } }
  let whole = 0, all = 0; for (const k of ['Ring', 'Boots', 'Dagger', 'Trap']) for (const c of E.block(k).pool.price) { const v = Math.exp(c / 5000 - 7); all++; if ([v, v * then.chaos, v * then.ex].some(q => q > 0.99 && Math.abs(q - Math.round(q)) < 1.5e-4 * q)) whole++; } assert.ok(whole > 0.99 * all, `${whole} von ${all} Angeboten in erkannter Waehrung`);
  for (const { slot, x } of probes) { const S = E.block(slot), v = E.vector(S, new Map(Object.entries(x).filter(([k]) => k[0] !== '~'))), r = E.prices(S, v, now), [a, b, c] = r.out; assert.ok(a <= b && b <= c, slot); assert.ok(r.found.every((p, i) => !i || p >= r.found[i - 1])); if (r.found.length > 2) assert.ok(b <= r.found[2] + 1e-9, slot); }
  const g = E.guess(I.parse(S.boots), now); assert.deepEqual(g.rates, now); assert.deepEqual(E.guess(I.parse(S.boots)).rates, then);
});
test('Zahlen wie auf dem Markt: glatt geschaetzt, genau bei echten Preisen', () => {
  const { tidy, inWords } = ui('tidy, inWords'), R = { ex: 350, chaos: 14 };
  assert.deepEqual([0.8, 1.4, 1.6, 9.4, 11.2, 13.4, 17, 22, 44, 47, 63, 118, 137, 460, 1234].map(x => tidy(x)), [1, 1, 2, 9, 12, 12, 15, 20, 40, 50, 60, 120, 150, 500, 1200]); assert.deepEqual([0.96, 1.44, 9.96, 11.2, 1234.4].map(x => tidy(x, true)), [1, 1.4, 10, 11, 1234]);
  let last = 0; for (let x = 0.5; x < 5000; x *= 1.01) { const n = tidy(x); assert.ok(n >= last, `${x}: ${n} nach ${last}`); if (x > 1) assert.ok(Math.abs(Math.log(n / x)) < 0.42, `${x} -> ${n}`); last = n; }
  assert.equal(inWords(1, R), '15 Chaossphären'); assert.equal(inWords(1, R, true), '14 Chaossphären'); assert.equal(inWords(1 / 14, R, true), '1 Chaossphäre'); assert.equal(inWords(0.02, R), '7 Erhabene Sphären'); assert.equal(inWords(0.001, R), 'weniger als 1 Erhabene Sphäre');
});
test('Ganze Karte: Preis steht ganz oben, die Werte, die ihn machen, sind golden', () => {
  const { itemCard } = ui('itemCard'), ring = make('Rings', I.bases.find(b => b.n === 'Ruby Ring'), ['+118 to maximum Life', '+41% to Cold Resistance', '+38% to Lightning Resistance', '10% increased Light Radius']), h = itemCard({ ...ring, keys: { live: 'F10' } }), low = itemCard(core.checkItem(S.boots));
  assert.ok(h.indexOf('Stell es ein für') > 0 && h.indexOf('Stell es ein für') < h.indexOf('class="sec mods') && h.indexOf('class="sec mods') < h.indexOf('Angebote suchen')); assert.match(h, /class="mod pay"[^>]*><span><b>\+118<\/b> to maximum Life<\/span><em class="by" title="Macht das Item etwa [\d,]+-mal so teuer">×[\d,]+<\/em>/); assert.match(plain(h), /×2 heißt: Dieser Wert macht das Item 2-mal so teuer/); assert.doesNotMatch(h, /pay[^>]*>(?:<i[^>]*><\/i>)?<span><b>10%<\/b> increased Light/);
  assert.match(plain(low), /\d Erhabene Sphäre/); assert.doesNotMatch(low, /class="mod pay"|heißt:/, 'Billiges Item: nichts wird hervorgehoben'); for (const x of [h, low]) assert.doesNotMatch(x, /undefined|NaN|Infinity/);
});
