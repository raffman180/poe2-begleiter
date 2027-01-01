'use strict';
/*
 * Baut aus einem Item die Adresse einer fertigen Suche auf der offiziellen Handelsseite
 * von Path of Exile 2. Das Programm fragt dort selbst nichts ab: Es zeigt nur die Seite,
 * wenn der Spieler auf "Live-Preise" klickt oder die Taste dafuer drueckt, in einem Fenster ueber dem Spiel oder im Browser.
 *
 * Gesucht wird nach dem, was am Item etwas wert ist: Schaden oder Verteidigung im Ganzen,
 * zusammengezaehltes Leben und Widerstaende, dazu die staerksten uebrigen Werte. Hoechstens
 * drei davon sind eingeschaltet, sonst findet die Seite nichts. Der Rest steht ausgeschaltet
 * daneben und laesst sich dort anklicken.
 */
const SITE = { de: 'https://de.pathofexile.com', en: 'https://www.pathofexile.com' };
const LEAGUES = ['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore'];
const OWN_SITE = /^https:\/\/(de|www)\.pathofexile\.com\/trade2\/search\/poe2\//;
// Im Fenster ueber dem Spiel duerfen nur die Handelsseite selbst und die Anmeldung dafuer aufgehen
const IN_WINDOW = /^https:\/\/([a-z0-9-]+\.)*(pathofexile\.com|steamcommunity\.com|steampowered\.com|epicgames\.com)(\/|$)/;
const MAX_URL = 2000; // Windows oeffnet nur Adressen bis 2081 Zeichen
const MAX_ALL = 9;
// Wie eng gesucht wird: so viele Werte hoechstens, so viel vom eigenen Wert mindestens
const MODES = { near: { on: 3, f: 0.9, share: 0.2 }, exact: { on: 6, f: 1, share: 0.1 }, wide: { on: 2, f: 0.75, share: 0.2 } };

const CATEGORY = {
  Amulet: 'accessory.amulet', Belt: 'accessory.belt', Ring: 'accessory.ring', 'Body Armour': 'armour.chest', Boots: 'armour.boots', Gloves: 'armour.gloves', Helmet: 'armour.helmet',
  Quiver: 'armour.quiver', Focus: 'armour.focus', Buckler: 'armour.buckler', Targe: 'armour.targe', 'Crest Shield': 'armour.crestshield', 'Tower Shield': 'armour.towershield',
  Bow: 'weapon.bow', Crossbow: 'weapon.crossbow', Claw: 'weapon.claw', Dagger: 'weapon.dagger', Flail: 'weapon.flail', Spear: 'weapon.spear', Trap: 'weapon.trap', Talisman: 'weapon.talisman',
  'One Hand Axe': 'weapon.oneaxe', 'One Hand Mace': 'weapon.onemace', 'One Hand Sword': 'weapon.onesword', 'Two Hand Axe': 'weapon.twoaxe', 'Two Hand Mace': 'weapon.twomace', 'Two Hand Sword': 'weapon.twosword',
  Quarterstaff: 'weapon.warstaff', Staff: 'weapon.staff', Wand: 'weapon.wand', Sceptre: 'weapon.sceptre', Jewel: 'jewel',
};
// Werte, die schon im Schaden oder in der Verteidigung des Items stecken
const IN_DPS = new Set(['flatw', 'physp', 'aspd', 'critw']), IN_DEF = new Set(['defp', 'deff']);
const DEF = [['arm', 'ar', 'Rüstung'], ['eva', 'ev', 'Ausweichwert'], ['es', 'es', 'Energieschild'], ['ward', 'ward', 'Runenschutz']];
// Werte, die die Seite selbst zusammenzaehlt, egal woher sie auf dem Item kommen
const TOTAL = {
  life: ['pseudo_total_life', 'Leben'], mana: ['pseudo_total_mana', 'Mana'], res: ['pseudo_total_elemental_resistance', 'Elementarwiderstände zusammen', '%'], chaos: ['pseudo_total_chaos_resistance', 'Chaoswiderstand', '%'],
  str: ['pseudo_total_strength', 'Stärke'], dex: ['pseudo_total_dexterity', 'Geschick'], int: ['pseudo_total_intelligence', 'Intelligenz'], attr: ['pseudo_total_all_attributes', 'Alle Attribute'],
  es: ['pseudo_total_energy_shield', 'Energieschild'], esp: ['pseudo_increased_energy_shield', 'Energieschild', '%'], ms: ['pseudo_increased_movement_speed', 'Bewegungsgeschwindigkeit', '%'],
};
const CHEAP = new Set(['str', 'dex', 'int', 'attr', 'mana']); // zahlt kaum jemand: nur gesucht, wenn sonst nichts da ist
const WANTED = new Set(['life', 'res', 'chaos', 'es', 'esp', 'ms']); // will fast jeder Kaeufer
const canon = ref => ref.toLowerCase().replace(/\+#/g, '#').replace(/\breduced\b/, 'increased').replace(/\bless\b/, 'more');

/** Etwas unter dem eigenen Wert suchen, damit aehnliche Items dabei sind. Kleine Stufen wie +2 bleiben genau. */
const least = (v, exact, f = 0.9) => (exact && f >= 0.9 || (v < 10 && Number.isInteger(v)) ? v : v >= 10 ? Math.floor(v * f) : Math.floor(v * f * 10) / 10);
/** Der Liga-Name kommt aus den Einstellungen und landet in einer Adresse. */
const leagueOf = s => (typeof s === 'string' && s.trim().length <= 60 && /^[\p{L}\p{N} ()'._-]*[\p{L}\p{N}][\p{L}\p{N} ()'._-]*$/u.test(s.trim()) ? s.trim() : LEAGUES[0]);

class Market {
  constructor(items, trade) {
    this.items = items; this.ids = new Map();
    for (const [ref, list] of Object.entries(trade)) { const k = canon(ref), old = this.ids.get(k) || []; this.ids.set(k, [...old, ...list.filter(([h]) => !old.some(o => o[0] === h))]); }
  }

  /** Kennung eines Werts. Gibt es zwei, zaehlt die, die auf dieser Basis wirklich vorkommt. */
  idOf(it, ref) {
    const k = canon(ref), list = this.ids.get(k);
    if (!list?.length) return null;
    if (list.length === 1) return list[0][0];
    const here = new Set(this.items.pool(it.base).filter(m => m.cats.some(c => c.key === k)).flatMap(m => m.h.map(Number))), fit = list.filter(([h]) => here.has(h));
    if (fit.length === 1) return fit[0][0];
    const own = this.items.isWeapon(it.cls) || this.items.isArmour(it.cls);
    return ((fit.length ? fit : list).find(([, local]) => !!local === own) || list[0])[0];
  }

  /** Alles, wonach sich suchen laesst, das Wichtigste zuerst: { key, label, min, u, pts, from, eq | id }. "from" sind die Zeilen des Items, aus denen der Wert kommt.
   * Gerechnet wird mindestens auf der Gegenstandsstufe: Den Preis machen die Kaeufer, nicht der eigene Charakter. */
  wants(it, level, builds, f) {
    const I = this.items, l = Math.min(82, Math.max(level || 1, it.reqLevel || 1, it.ilvl || 1)), rows = I.rows(it, I.best(it, l, builds), I.rolls(it.base, l + 3));
    const out = new Map(), weapon = !!it.dps?.total, armour = I.isArmour(it.cls), up = I.upgraded(it, false), better = up || it; // die Handelsseite rechnet mit 20 % Qualitaet und ohne Runen
    const how = [it.mods.some(m => m.type === 'rune') && 'ohne Runen', !(it.props.quality >= 20) && !it.flags.corrupted && !it.flags.mirrored && 'mit 20 % Qualität'].filter(Boolean).join(' und '), now = (a, b) => (up && Math.round(a) !== Math.round(b) ? { now: a, how } : {});
    let line = null; const dps = [], defs = [];
    const add = (key, o, v, pts, low) => { const e = out.get(key) || { key, from: [], ...o, v: 0, pts: 0, low: true }; if (line !== null && !e.from.includes(line)) e.from.push(line); e.v += v; e.pts += pts; e.low = e.low && low; out.set(key, e); };
    const total = (k, v, pts, low) => add(k, { id: 'pseudo.' + TOTAL[k][0], label: TOTAL[k][1], u: TOTAL[k][2] || '', exact: k === 'ms' }, v, pts, low);
    let str = 0, int = 0, def = 0;
    it.mods.forEach((m, i) => {
      if (m.type === 'rune' || !m.ref || m.value === null || !(m.value > 0)) return; // Runen kann jeder selbst einsetzen
      const { pts, low } = rows[i], c = m.cat, ref = m.ref, v = m.value; line = i;
      if (weapon && (IN_DPS.has(c) || ref === '#% increased Critical Hit Chance')) { if (IN_DPS.has(c) && c !== 'critw') dps.push(i); return; }
      if (armour && IN_DEF.has(c)) { def += pts; defs.push(i); return; }
      if (c === 'life') return total('life', v, pts, low);
      if (c === 'mana') return total('mana', v, pts, low);
      if (c === 'ms') return total('ms', v, pts, low);
      if (c === 'esp') return total('esp', v, pts, low);
      if (ref === '# to maximum Energy Shield') return total('es', v, pts, low);
      if (c === 'allres') return total('res', 3 * v, pts, low);
      if (['fire', 'cold', 'light'].includes(c)) return total('res', v, pts, low);
      if (c === 'chaosres') return total('chaos', v, pts, low);
      if (c === 'twores') { const n = ['Fire', 'Cold', 'Lightning'].filter(x => ref.includes(x)).length; total('res', n * v, pts * n / 2, low); if (n < 2) total('chaos', v, pts / 2, low); return; }
      if (c === 'allattr') { str += v; int += v; return total('attr', v, pts, low); }
      if (['str', 'dex', 'int'].includes(c)) { if (c === 'str') str += v; if (c === 'int') int += v; return total(c, v, pts, low); }
      if (m.type === 'implicit' || m.type === 'enchant') return; // haengt an der Basis, nicht am Wurf
      const id = this.idOf(it, ref); if (!id) return;
      add(ref, { id: 'explicit.stat_' + id, label: m.text, plain: true, flag: !ref.includes('#') }, v, pts, low);
    });
    line = null;
    // Die Seite rechnet Staerke und Intelligenz schon in Leben und Mana um
    if (out.has('life')) out.get('life').v += 2 * str;
    if (out.has('mana')) out.get('mana').v += 2 * int;
    if (weapon) add('dps', { eq: 'dps', label: 'Schaden pro Sekunde', u: '', from: dps, ...now(it.dps.total, better.dps.total) }, better.dps.total, Infinity, false);
    if (def) for (const [k, eq, label] of DEF) if (better.props[k] >= 10) add(k, { eq, label, u: '', def: true, from: defs, ...now(it.props[k] || 0, better.props[k]) }, better.props[k], def, def < 0.9);
    return [...out.values()].map(e => ({ ...e, min: e.flag ? null : least(e.v, e.exact, f) })).sort((a, b) => a.low - b.low || CHEAP.has(a.key) - CHEAP.has(b.key) || b.pts - a.pts);
  }

  /** Fertige Suche fuer ein Item: Adresse und in Worten, wonach gesucht wird. null, wenn es dafuer keine gibt.
   *  mode: wie eng gesucht wird. flip: Werte, die der Spieler selbst an- oder abgewaehlt hat. */
  search(it, { level = 1, builds = [], league, mode = 'near', flip = [] } = {}) {
    if (!it || it.kind !== 'gear' || !it.base) return null;
    const unique = it.rarity === 'unique', unid = !!it.flags.unid;
    if (unid && !unique) return null; // ohne Werte gibt es nichts zu vergleichen
    const de = /^(Gegenstandsklasse|Seltenheit):/m.test(it.raw), name = b => (de ? b.d : b.n), type = {}, query = { status: { option: 'securable' }, stats: [{ type: 'and', filters: [] }], filters: { type_filters: { filters: type } } };
    if (!Object.hasOwn(MODES, mode)) mode = 'near'; const M = MODES[mode]; let on = [], off = [], what, all = [];
    if (unique) {
      type.rarity = { option: 'unique' }; query.type = name(it.base); what = it.unique ? it.unique[de ? 'de' : 'en'] : name(it.base);
      if (it.unique) query.name = what;
      if (!unid) off = all = this.wants(it, level, builds, M.f).filter(w => w.id);
    } else {
      type.rarity = { option: 'nonunique' };
      all = it.rarity === 'normal' ? [] : this.wants(it, level, builds, M.f); const top = all.find(w => w.pts !== Infinity)?.pts || 0;
      if (CATEGORY[it.cls] && all.length) type.category = { option: CATEGORY[it.cls] }; else { query.type = what = name(it.base); if (it.ilvl >= 75) type.ilvl = { min: it.ilvl }; }
      const def = all.filter(w => w.def); // Verteidigung zaehlt als ein Wert, auch wenn sie aus zweien besteht
      for (const w of all) {
        if (on.includes(w) || off.includes(w)) continue;
        const group = w.def ? def : [w], used = new Set(on.map(x => (x.def ? 'def' : x.key))).size;
        (used < M.on && (!on.length || (!w.low && !CHEAP.has(w.key) && (WANTED.has(w.key) || w.pts >= M.share * top))) ? on : off).push(...group);
      }
    }
    if (flip.length) { const now = new Set(on); for (const w of all) if (flip.includes(w.key)) if (!now.delete(w)) now.add(w); on = all.filter(w => now.has(w)); off = all.filter(w => !now.has(w)); }
    const picks = all.map(w => ({ key: w.key, label: w.plain ? null : w.label, value: Math.round(w.now ?? w.v).toLocaleString('de-DE') + (w.u === '%' ? ' %' : ''), ...(w.how ? { then: `${w.how} ${Math.round(w.v).toLocaleString('de-DE')}` } : {}), on: on.includes(w), from: w.from, sum: !!w.eq }));
    off = off.filter(w => w.id).slice(0, Math.max(0, MAX_ALL - on.length)); // Schaden und Verteidigung kennt die Seite nur an oder weg
    if (!it.flags.corrupted) query.filters.misc_filters = { filters: { corrupted: { option: 'false' } } };
    const eq = on.filter(w => w.eq); if (eq.length) query.filters.equipment_filters = { filters: Object.fromEntries(eq.map(w => [w.eq, { min: w.min }])) };
    const stat = (w, disabled) => ({ id: w.id, ...(w.min === null ? {} : { value: { min: w.min } }), ...(disabled ? { disabled: true } : {}) });
    const url = () => { query.stats[0].filters = [...on.filter(w => w.id).map(w => stat(w)), ...off.map(w => stat(w, true))]; return `${SITE[de ? 'de' : 'en']}/trade2/search/poe2/${encodeURIComponent(leagueOf(league))}?q=${encodeURIComponent(JSON.stringify({ query, sort: { price: 'asc' } }))}`; };
    while (url().length > MAX_URL && off.length) off.pop();
    const words = w => (w.plain ? w.label : `${w.label} ab ${w.min.toLocaleString('de-DE')}${w.u ? ' ' + w.u : ''}`);
    return { url: url(), league: leagueOf(league), what: what || null, on: on.map(words), off: off.map(words), picks, mode, none: !on.length && !!all.length && !unique };
  }
}

module.exports = { Market, MODES, LEAGUES, CATEGORY, OWN_SITE, IN_WINDOW, MAX_URL, leagueOf, least };
