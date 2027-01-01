'use strict';
/*
 * Liest den Item-Text, den das Spiel bei Strg+C in die Zwischenablage legt
 * (deutsch oder englisch), und bewertet ihn fuer den gewaehlten Build.
 *
 * Zwei Noten: allgemein (general: so gut wie fuer den Build, dem das Item am
 * meisten bringt) und fuer den eigenen Build (rate).
 *
 * Bewertung in Kurzform:
 *   1. worth.js rechnet jeden Wert in Wirkung um (mehr Schaden, mehr Ueberleben, Nutzen).
 *   2. Diese Wirkung wird mit vielen zufaellig gewuerfelten seltenen Items derselben
 *      Art und Stufe verglichen (norm.json). Die Note sagt also: So gut ist das Item
 *      im Vergleich zu dem, was auf deiner Stufe fallen kann.
 */

const { Worth, goodValue, baseHit, RUNE, CAP } = require('./worth');

const L = {
  cls: /^(Gegenstandsklasse|Item Class): (.*)$/,
  rar: /^(Seltenheit|Rarity): (.*)$/,
  ilvl: /^(Gegenstandsstufe|Item Level): (\d+)/,
  req: /^(Erfordert|Requires|Anforderungen|Requirements):?/,
  qual: /^(Qualität|Quality)[^:]*: \+?(\d+)%/,
  sockets: /^(Fassungen|Sockets): (.*)$/,
  phys: /^(Physischer Schaden|Physical Damage): (.*)$/,
  ele: /^(Elementarschaden|Elemental Damage): (.*)$/,
  fire: /^(Feuerschaden|Fire Damage): (.*)$/,
  cold: /^(Kälteschaden|Cold Damage): (.*)$/,
  light: /^(Blitzschaden|Lightning Damage): (.*)$/,
  chaos: /^(Chaosschaden|Chaos Damage): (.*)$/,
  crit: /^(Kritische Trefferchance|Critical Hit Chance): ([\d.,]+)%/,
  aps: /^(Angriffe pro Sekunde|Attacks per Second): ([\d.,]+)/,
  arm: /^(Rüstung|Armour): ([\d.,]+)/,
  eva: /^(Ausweichwert|Evasion Rating|Evasion): ([\d.,]+)/,
  es: /^(Energieschild|Energy Shield): ([\d.,]+)/,
  ward: /^(Runenschutz|Runic Ward): ([\d.,]+)/,
  block: /^(Blockchance|Block chance|Block Chance): ([\d.,]+)%/,
  spirit: /^(Wille|Spirit): ([\d.,]+)/,
  reload: /^(Nachladezeit|Reload Time): ([\d.,]+)/,
  grants: /^(Gewährt Fertigkeit|Grants Skill): (.*)$/,
  gemLevel: /^(Stufe|Level): (\d+)/,
  stack: /^(Stapelgröße|Stack Size): /,
  note: /^(Hinweis|Note): (.*)$/,
};
const RARITY = {
  Normal: 'normal', Magisch: 'magic', Magic: 'magic', Selten: 'rare', Rare: 'rare', Einzigartig: 'unique', Unique: 'unique',
  Gemme: 'gem', Gem: 'gem', Währung: 'currency', Currency: 'currency', Quest: 'quest',
};
const NOUSE = /^(Du kannst diesen Gegenstand nicht|Ihr könnt diesen Gegenstand nicht|You cannot use this item)/;
const FLAGS = { corrupted: /^(Verderbt|Corrupted|Doppelt verderbt|Twice Corrupted)$/, mirrored: /^(Gespiegelt|Mirrored)$/, unid: /^(Nicht identifiziert|Unidentified)$/ };
const SUFFIX_TAG = /\s*\((implicit|rune|enchant|crafted|desecrated|fractured|mutated|augmented|implizit|Rune|gefertigt|verzaubert|[a-z]+)\)$/;

const num = s => {
  s = s.trim();
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return +s.replace(/[.,]/g, '');
  return parseFloat(s.replace(',', '.'));
};
const range = s => {
  let lo = 0, hi = 0;
  for (const m of s.matchAll(/([\d.,]*\d)\s*[-–]\s*([\d.,]*\d)/g)) { lo += num(m[1]); hi += num(m[2]); }
  return [lo, hi];
};

/** Verlangter Preis aus "~b/o 1 chaos" oder "~price 1/2 divine": { n, unit }. null bei anderem Text oder anderer Waehrung. */
const askedOf = s => {
  const m = s.match(/^~(?:b\/o|price) (\d+(?:[.,]\d+)?)(?:\/(\d+(?:[.,]\d+)?))? ([a-z-]+)/i), unit = m && { chaos: 'chaos', exalted: 'ex', exa: 'ex', ex: 'ex', divine: 'div', div: 'div' }[m[3].toLowerCase()], n = m && num(m[1]) / (m[2] ? num(m[2]) : 1);
  return unit && n > 0 && isFinite(n) ? { n, unit } : null;
};

const WEAPONS = new Set(['Trap', 'Dagger', 'Claw', 'Bow', 'Crossbow', 'Spear', 'Flail', 'Quarterstaff', 'Talisman', 'One Hand Mace',
  'Two Hand Mace', 'One Hand Sword', 'Two Hand Sword', 'One Hand Axe', 'Two Hand Axe']);
const CASTER = new Set(['Wand', 'Staff', 'Sceptre', 'Focus']);
const ARMOURS = new Set(['Body Armour', 'Helmet', 'Gloves', 'Boots', 'Buckler', 'Targe', 'Crest Shield', 'Tower Shield', 'Focus']);
const SHIELDS = new Set(['Buckler', 'Targe', 'Crest Shield', 'Tower Shield']);

const CLASS_DE = {
  Trap: 'Falle', Dagger: 'Dolch', Claw: 'Klaue', Bow: 'Bogen', Crossbow: 'Armbrust', Spear: 'Speer', Flail: 'Flegel',
  Quarterstaff: 'Kampfstab', Talisman: 'Talisman', 'One Hand Mace': 'Einhandstreitkolben', 'Two Hand Mace': 'Zweihandstreitkolben',
  'One Hand Sword': 'Einhandschwert', 'Two Hand Sword': 'Zweihandschwert', 'One Hand Axe': 'Einhandaxt', 'Two Hand Axe': 'Zweihandaxt',
  Wand: 'Zauberstab', Staff: 'Stab', Sceptre: 'Zepter', Focus: 'Fokus', Quiver: 'Köcher', 'Body Armour': 'Körperrüstung',
  Helmet: 'Helm', Gloves: 'Handschuhe', Boots: 'Stiefel', Buckler: 'Faustschild', Targe: 'Rundschild', 'Crest Shield': 'Wappenschild',
  'Tower Shield': 'Turmschild', Belt: 'Gürtel', Ring: 'Ring', Amulet: 'Amulett', Jewel: 'Juwel', Flask: 'Fläschchen', Charm: 'Phiole',
};
const SLOT = {
  'Body Armour': 'body', Helmet: 'helm', Gloves: 'gloves', Boots: 'boots', Belt: 'belt', Ring: 'ring', Amulet: 'amulet',
  Quiver: 'offhand', Focus: 'offhand', Buckler: 'offhand', Targe: 'offhand', 'Crest Shield': 'offhand', 'Tower Shield': 'offhand',
  Jewel: 'jewel', Flask: 'flask', Charm: 'charm',
};
const slotOf = cls => SLOT[cls] || (WEAPONS.has(cls) || CASTER.has(cls) ? 'weapon' : null);

// Englische Referenztexte -> Kategorie. Erste passende Regel gewinnt.
const CATS = [
  ['ally', /^Allies in your Presence/], ['minion', /^(Minions|Companions?|Offerings?|Shades) /], ['maxres', /to (all )?Maximum (Fire|Cold|Lightning|Chaos|Elemental) Resistances?$/i],
  ['spellmore', /^#% (more|less) Spell Damage$/], ['esrech', /Energy Shield Recharge/], ['armele', /Armour also applies to Elemental/], ['physred', /additional Physical Damage Reduction/],
  ['recoup', /Recouped as/], ['manatake', /taken from Mana before Life/], ['attrreq', /Attribute Requirements/], ['manaeff', /Cost Efficiency/], ['regenp', /increased Life Regeneration rate/i],
  ['ailres', /uration (of [\w ]+ )?on you|Poison Duration on you|Slowing Potency|Debuffs on you expire/i], ['pen', /^Damage Penetrates/], ['accp', /^#% increased Accuracy Rating/],
  ['life', /^# to maximum Life$/], ['lifep', /^#% increased maximum Life$/], ['regen', /^# Life Regeneration per second$/],
  ['mana', /^# to maximum Mana$/], ['manap', /^#% increased maximum Mana$/], ['manareg', /^#% increased Mana Regeneration Rate$/],
  ['ms', /^#% increased Movement Speed$/], ['spirit', /^# to Spirit$/], ['spirit', /^#% increased Spirit$/],
  ['allres', /^#% to all Elemental Resistances$/], ['fire', /^#% to Fire Resistance$/], ['cold', /^#% to Cold Resistance$/],
  ['light', /^#% to Lightning Resistance$/], ['chaosres', /^#% to Chaos Resistance$/], ['twores', /^#% to (Fire|Cold|Lightning) and (Fire|Cold|Lightning|Chaos) Resistances$/],
  ['allattr', /^# to all Attributes$/], ['str', /^# to Strength$/], ['dex', /^# to Dexterity$/], ['int', /^# to Intelligence$/],
  ['defp', /^#% increased (Armour|Evasion Rating|Evasion|Energy Shield|Armour, Evasion|Armour and|Evasion and)/],
  ['deff', /^# to (Armour|Evasion Rating|maximum Energy Shield)$/],
  ['esp', /^#% increased maximum Energy Shield$/], ['deflect', /Deflect/],
  ['physp', /^#% increased Physical Damage$/], ['flatw', /^Adds # to # (Physical|Fire|Cold|Lightning|Chaos) Damage$/],
  ['flata', /^Adds # to # (Physical|Fire|Cold|Lightning|Chaos) [Dd]amage to Attacks$/],
  ['aspd', /^#% increased Attack Speed$/], ['cspd', /^#% increased Cast Speed$/],
  ['skill', /^# to Level of all .*Skills?$/], ['critw', /^#% to Critical Hit Chance$/], ['crit', /^#% increased Critical Hit Chance( for (Spells|Attacks))?$/],
  ['critdmg', /^#% (increased|to) Critical (Damage Bonus|Spell Damage Bonus)|Critical Damage Bonus$/],
  ['edwa', /^#% increased Elemental Damage with Attacks$/], ['eledmg', /^#% increased Elemental Damage$/],
  ['spelldmg', /^#% increased Spell Damage$/], ['typedmg', /^#% increased (Fire|Cold|Lightning|Chaos|Physical|Spell Physical) Damage$/],
  ['trapdmg', /^#% increased (Trap|Hazard) Damage$/], ['bowdmg', /^#% increased Damage with Bow Skills$/], ['projspd', /Projectile Speed/],
  ['gain', /^Gain #% of (Damage|Physical Damage|Elemental Damage) as Extra/], ['acc', /^# to Accuracy Rating$/],
  ['minion', /^Minions /], ['cdr', /Cooldown Recovery/], ['rarity', /Rarity of Items/], ['leech', /^Leeches?|Leech #/],
  ['block', /Block [Cc]hance/], ['stun', /^# to Stun Threshold/], ['stunp', /Threshold/], ['gainkill', /per Enemy (Killed|Hit)|maximum (Life|Mana) on Kill|when you Kill/i], ['thorns', /Thorns/],
  ['flask', /Flask|Charm/], ['lightradius', /Light Radius/],
  ['buildup', /Buildup|chance to Shock|chance to inflict|Flammability|Break #% increased Armour|Knockback|Blind Effect/], ['ailmag', /Magnitude|Damage over Time Multiplier|Damaging Ailments/], ['debuff', /Curse|Withered|Decay|Exposure|Infusion|Arcane Surge/],
  ['projx', /additional (Projectiles?|bolts?|Fissure)|cause an Aftershock/], ['aoe', /Area of Effect/], ['charge', /(Endurance|Frenzy|Power) Charge|\bRage\b|Glory|Combo|Meta Skills/], ['limit', /^# to (Trap|Shade) Limit$|Cooldown Uses?$/],
  ['dmg', /increased (?!.*\btaken\b).*Damage/],
];
const CAT_DE = {
  life: 'Leben', lifep: 'Leben %', regen: 'Lebensregeneration', mana: 'Mana', manap: 'Mana %', manareg: 'Manaregeneration', ms: 'Bewegungsgeschwindigkeit',
  spirit: 'Wille', allres: 'Alle Elementarwiderstände', fire: 'Feuerwiderstand', cold: 'Kältewiderstand', light: 'Blitzwiderstand',
  chaosres: 'Chaoswiderstand', twores: 'Doppelwiderstand', allattr: 'Alle Attribute', str: 'Stärke', dex: 'Geschick', int: 'Intelligenz',
  defp: 'Verteidigung %', deff: 'Verteidigung', esp: 'Energieschild %', deflect: 'Umlenken', physp: 'Physischer Schaden %', flatw: 'Waffenschaden',
  flata: 'Zusatzschaden bei Angriffen', aspd: 'Angriffsgeschwindigkeit', cspd: 'Zaubergeschwindigkeit', skill: 'Fertigkeitsstufe', critw: 'Kritische Trefferchance der Waffe',
  crit: 'Kritische Trefferchance', critdmg: 'Bonus für kritische Treffer', edwa: 'Elementarschaden', eledmg: 'Elementarschaden', spelldmg: 'Zauberschaden', typedmg: 'Schaden deines Typs',
  trapdmg: 'Fallenschaden', bowdmg: 'Bogenschaden', gain: 'Zusatzschaden', acc: 'Treffgenauigkeit', minion: 'Diener-Werte', cdr: 'Abklingzeit',
  rarity: 'Seltenheit gefundener Gegenstände', leech: 'Lebensraub', block: 'Block', stun: 'Betäubungsschwelle', gainkill: 'Leben/Mana pro Gegner', thorns: 'Dornen', flask: 'Fläschchen',
  base: 'Grundverteidigung', spellmore: 'Mehr Zauberschaden', dmg: 'Schaden', pen: 'Durchdringung', maxres: 'Höchster Widerstand', esrech: 'Energieschild-Aufladung', armele: 'Rüstung gegen Elementarschaden',
  physred: 'Weniger physischer Schaden', recoup: 'Schaden wird zurückgeholt', manatake: 'Schaden geht auf Mana', manaeff: 'Billigere Skills', ally: 'Bonus für Verbündete', projx: 'Zusätzliche Geschosse', regenp: 'Lebensregeneration', accp: 'Treffgenauigkeit',
  ailmag: 'Stärkere Effekte auf Gegnern', ward: 'Runenschutz',
};

// Werte, die auf jedem Item dasselbe bedeuten und deshalb eine kurze Bezeichnung bekommen
const PLAIN = new Set(['life', 'lifep', 'regen', 'mana', 'manap', 'manareg', 'ms', 'fire', 'cold', 'light', 'chaosres', 'str', 'dex', 'int', 'aspd', 'cspd', 'acc', 'spelldmg', 'rarity']);
const ORDER = ['dps', 'dpsphys', 'dpsele', 'dpschaos', 'crit', 'aps', 'arm', 'eva', 'es', 'ward', 'block', 'spirit', 'ms', 'life', 'lifep', 'fire', 'cold', 'light', 'chaosres', 'str', 'dex', 'int'];
/** Aus "+1 zur Stufe aller Fallen-Fertigkeiten" wird "Stufe aller Fallen-Fertigkeiten". low: Der Wert ist gut, wenn er sinkt, dann heisst die Zeile "Verringerte ...". */
const nameOf = (text, value, low) => {
  const n = '[+-]?\\d+(?:[.,]\\d+)?', cut = text.replace(new RegExp(`^(?:(?:Erhaltet|Gewährt|Bewirkt|Regeneriert|Hat|Gain|Grants|Causes|Has) )?${n}%? (?:zur |zu |to |erhöhten )?`), '');
  let s = cut !== text ? cut : text.replace(new RegExp(`${n}(?: (?:bis|to) ${n})?`), 'X');
  if (cut !== text) s = s.replace(/^maximalem (?=Energieschild$|Leben$|Mana$)/, '').replace(/^allen maximalen Elementarwiderständen$/, 'alle maximalen Elementarwiderstände').replace(/^maximale([mrn]) /, (_, e) => `maximale${e === 'm' ? 'r' : ''} `); // "zu maximalem Energieschild"
  if (low) s = s.replace(/^erhöht/, 'verringert').replace(/^increased/, 'reduced'); else if (value < 0) s = s.replace(/^verringert/, 'erhöht').replace(/^reduced/, 'increased');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function catOf(ref) {
  for (const [c, re] of CATS) if (re.test(ref)) return c;
  return null;
}
// Fuer den Vergleich von Texten: "reduced" und "increased" sind derselbe Wert
const canon = ref => (ref || '').toLowerCase().replace(/\breduced\b/, 'increased').replace(/\bless\b/, 'more');
const toRef = s => s.replace(/\(-?[\d.]+--?[\d.]+\)|-?\d+(\.\d+)?/g, '#').replace(/\+#/g, '#');
const maxRoll = s => {
  const v = [];
  for (const m of s.matchAll(/\((-?[\d.]+)-(-?[\d.]+)\)|(-?\d+(?:\.\d+)?)/g)) v.push(m[2] !== undefined ? +m[2] : +m[3]);
  if (!v.length) return 0;
  return / to #|# to /.test(toRef(s)) && v.length >= 2 ? (v[0] + v[1]) / 2 : v[0];
};

/** Kleinster und groesster Wert einer Mod-Zeile: "Adds (4-6) to (7-10)" zaehlt als Mittelwert 5.5 bis 8. */
const spread = s => {
  const v = []; for (const m of s.matchAll(/\((-?[\d.]+)-(-?[\d.]+)\)|(-?\d+(?:\.\d+)?)/g)) v.push(m[2] !== undefined ? [+m[1], +m[2]] : [+m[3], +m[3]]);
  if (!v.length) return [1, 1];
  return / to #|# to /.test(toRef(s)) && v.length >= 2 ? [(v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2] : v[0];
};
const TWO = new Set(['Trap', 'Talisman', 'Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace', 'Bow', 'Crossbow', 'Staff', 'Quarterstaff']); // brauchen beide Haende
const DOMAIN = new Set(['Jewel', 'Flask', 'Charm']); // eigene Wertelisten
// Stufen, fuer die Vergleichs-Items gewuerfelt werden, und welche Note welcher Rang bekommt
const GRID = [1, 4, 8, 12, 16, 20, 25, 30, 36, 42, 48, 54, 60, 66, 72, 78, 82];
const RANKS = [0.02, 0.12, 0.35, 0.65, 0.88, 0.97, 0.999], MARKS = [4, 18, 33, 50, 68, 85, 97];
const gradeOf = n => (n >= 85 ? 'S' : n >= 68 ? 'A' : n >= 50 ? 'B' : n >= 33 ? 'C' : n >= 18 ? 'D' : 'E');
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
/** Immer dieselben "Zufallszahlen", damit eine Note nie schwankt. */
const dice = seed => { let a = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261); return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

class Items {
  constructor({ bases, uniques, mods, stats, gems, norm }) {
    this.bases = bases; this.gems = gems;
    this.byName = new Map();
    for (const b of bases) { this.byName.set(b.d.toLowerCase(), b); if (!this.byName.has(b.n.toLowerCase())) this.byName.set(b.n.toLowerCase(), b); }
    this.names = [...this.byName.keys()].sort((a, b) => b.length - a.length);
    this.unique = new Map();
    for (const [en, de, base] of uniques) { this.unique.set(de.toLowerCase(), { en, de, base }); this.unique.set(en.toLowerCase(), { en, de, base }); }
    this.gemBy = new Map();
    for (const g of gems) { this.gemBy.set(g.d.toLowerCase(), g); if (!this.gemBy.has(g.n.toLowerCase())) this.gemBy.set(g.n.toLowerCase(), g); }
    // Derselbe deutsche Satz kann zu zwei Werten gehoeren (Item und Karte). Dann gewinnt der, den es auf Ausruestung gibt.
    this.stat = new Map(); const gear = new Set(mods.flatMap(m => m.s.map(x => canon(toRef(x))))), real = s => gear.has(canon(toRef(s.r)));
    for (const s of stats) {
      const k = s.m.toLowerCase(), put = x => { const o = this.stat.get(x); if (!o || !real(o) && real(s)) this.stat.set(x, s); };
      put(k); put(k.replace(/\+#/g, '#'));
    }
    // Englischer Wortlaut zu jedem Wert. Gibt es mehrere, gewinnt der, der wirklich auf Items steht.
    this.words = new Map(); const said = new Set(mods.flatMap(m => m.s.map(x => toRef(x).toLowerCase())));
    for (const s of stats) if (s.L) { const k = this.wordKey(s), o = this.words.get(k), on = x => said.has(x.replace(/\+#/g, '#').toLowerCase()); if (!o || !on(o) && on(s.m)) this.words.set(k, s.m.replace(/\+#/g, '#')); }
    this.mods = mods.map(m => ({ ...m, cats: m.s.map(s => { const ref = toRef(s), [lo, hi] = spread(s); return { cat: catOf(ref), ref, key: canon(ref), lo, hi, max: Math.abs(maxRoll(s)) }; }) }));
    this.norm = norm || {}; this.worth = new Worth(this);
    this.cache = new Map(); this.gen = new Map(); this.pools = new Map(); this.samples = new Map(); this.marks = new Map();
  }

  // ---------------------------------------------------------------- Parser

  parse(text) {
    text = String(text || '').replace(/\r/g, '').trim();
    if (!text || text.length > 8000) return null;
    const lines = text.split('\n').map(s => s.trim());
    if (!lines.some(l => L.rar.test(l))) return null;
    const it = { raw: text, props: {}, show: [], mods: [], flags: {}, rarity: 'normal', classText: '', name: '', baseText: '' };
    const secs = text.split(/\n-{4,}\n?/).map(s => s.split('\n').map(x => x.trim()).filter(Boolean)).filter(s => s.length);

    // Kann man das Item gerade nicht benutzen, steht dieser Hinweis in einem eigenen Abschnitt noch vor dem Namen
    if (secs[1] && secs[0].some(l => NOUSE.test(l))) { it.flags.nouse = true; secs.splice(0, 2, [...secs[0], ...secs[1]]); }
    const head = [];
    for (const l of secs[0]) {
      let m;
      if ((m = l.match(L.cls))) it.classText = m[2];
      else if ((m = l.match(L.rar))) it.rarity = RARITY[m[2].trim()] || m[2].trim().toLowerCase();
      else if (!NOUSE.test(l)) head.push(l);
    }
    it.name = head[0] || ''; it.baseText = head[1] || head[0] || '';
    this.findBase(it);

    // Liegt das Item beim eigenen Haendler, steht ganz unten der verlangte Preis: "Hinweis: ~b/o 1 chaos". Das ist kein Wert vom Item
    for (const sec of secs.slice(1)) { const own = sec.filter(l => !L.note.test(l)); if (own.length < sec.length) it.asked = askedOf(sec.find(l => L.note.test(l)).match(L.note)[2]); if (own.length) this.section(own, it); }
    if (it.base) it.cls = it.base.c;
    it.slot = it.cls ? slotOf(it.cls) : null;
    it.kind = it.rarity === 'gem' ? 'gem' : it.base ? 'gear' : it.gem ? 'gem' : 'other';
    this.derive(it);
    return it;
  }

  findBase(it) {
    const clean = s => s.toLowerCase().replace(/ \((hochwertig|superior)\)$/, '').replace(/^superior /, '')
      .replace(/^(außergewöhnliche[rs]?|exceptional) /, '');
    const cands = [it.baseText, it.name].map(clean);
    for (const c of cands) if (this.byName.has(c)) { it.base = this.byName.get(c); break; }
    if (it.rarity === 'unique') { it.unique = this.unique.get(clean(it.name)) || null; if (!it.base && it.unique) it.base = this.byName.get(it.unique.base.toLowerCase()); }
    if (!it.base && it.rarity !== 'currency' && it.rarity !== 'gem') { // magisch: Basis steckt mitten im Namen
      const c = cands[0];
      const hit = this.names.find(n => {
        const i = c.indexOf(n);
        return i >= 0 && (i === 0 || /[\s-]/.test(c[i - 1])) && (i + n.length === c.length || /[\s,]/.test(c[i + n.length]));
      });
      if (hit) it.base = this.byName.get(hit);
    }
    it.gem = this.gemBy.get(cands[1]) || this.gemBy.get(cands[0]) || null;
  }

  section(sec, it) {
    const p = it.props;
    let isProp = false;
    const rest = [];
    for (const l of sec) {
      let m, hit = true;
      if ((m = l.match(L.ilvl))) it.ilvl = +m[2];
      else if (L.req.test(l)) { const r = l.match(/(?:Stufe|Level):? ?(\d+)/); if (r) it.reqLevel = +r[1]; it.inReq = true; const v = l.replace(L.req, '').replace(/ ?\((augmented|unmet|[a-z]+)\)/g, '').replace(/ ,/g, ',').trim(); if (v) it.needs = v; }
      else if ((m = l.match(L.qual))) p.quality = +m[2];
      else if ((m = l.match(L.sockets))) p.sockets = (m[2].match(/S/g) || m[2].trim().split(/\s+/)).length;
      else if ((m = l.match(L.phys))) p.phys = range(m[2]);
      else if ((m = l.match(L.ele))) p.ele = range(m[2]);
      else if ((m = l.match(L.fire))) p.fire = range(m[2]);
      else if ((m = l.match(L.cold))) p.cold = range(m[2]);
      else if ((m = l.match(L.light))) p.light = range(m[2]);
      else if ((m = l.match(L.chaos))) p.chaos = range(m[2]);
      else if ((m = l.match(L.crit))) p.crit = num(m[2]);
      else if ((m = l.match(L.aps))) p.aps = num(m[2]);
      else if ((m = l.match(L.arm))) p.arm = num(m[2]);
      else if ((m = l.match(L.eva))) p.eva = num(m[2]);
      else if ((m = l.match(L.es))) p.es = num(m[2]);
      else if ((m = l.match(L.ward))) p.ward = num(m[2]);
      else if ((m = l.match(L.block))) p.block = num(m[2]);
      else if ((m = l.match(L.spirit))) p.spirit = num(m[2]);
      else if (L.reload.test(l) || L.stack.test(l)) { /* unwichtig */ }
      else if ((m = l.match(L.grants))) (it.grants = it.grants || []).push(m[2]);
      else if ((m = l.match(L.gemLevel))) it.reqLevel = +m[2];
      else if (/^(Stärke|Geschick|Intelligenz|Str|Dex|Int|Strength|Dexterity|Intelligence): \d+/.test(l)) { /* Anforderung */ }
      else if (FLAGS.corrupted.test(l)) it.flags.corrupted = true;
      else if (FLAGS.mirrored.test(l)) it.flags.mirrored = true;
      else if (FLAGS.unid.test(l)) it.flags.unid = true;
      else hit = false;
      if (hit) { isProp = true; this.showLine(l, it); } else rest.push(l);
    }
    if (rest.length && (it.base || it.rarity === 'unique')) this.modLines(rest, it);
    return isProp;
  }

  /** Eigenschaften so merken, wie sie auf dem Item stehen, nur ohne die englischen Zusaetze. */
  showLine(l, it) {
    if (![L.qual, L.phys, L.ele, L.fire, L.cold, L.light, L.chaos, L.crit, L.aps, L.arm, L.eva, L.es, L.ward, L.block, L.spirit, L.reload, L.sockets].some(re => re.test(l))) return;
    const [, k, v] = l.match(/^([^:]+): (.*)$/), t = { fire: 'Feuer', cold: 'Kälte', lightning: 'Blitz', chaos: 'Chaos' };
    const typed = L.ele.test(l); // nur beim Sammelwert "Elementarschaden" muss die Art dabeistehen
    const clean = v.replace(/ ?\((fire|cold|lightning|chaos)\)/g, (_, x) => (typed ? ' ' + t[x] : '')).replace(/ ?\((augmented|unmet|physical|[a-z]+)\)/g, '').replace(/(\d)-(\d)/g, '$1 bis $2').trim();
    it.show.push({ k: k.replace(/ \(.*\)$/, ''), v: L.sockets.test(l) ? String(it.props.sockets) : clean });
  }

  modLines(lines, it) {
    // Einzigartige Items haben unten einen Erzaehltext: eigener Abschnitt nach den Werten, ohne Zahl und ohne bekannten Wert
    if (it.rarity === 'unique' && it.mods.some(m => m.type !== 'implicit') && !lines.some(l => /\d|^\{ /.test(l) || this.matchStat(l))) { it.flavour = lines.join(' '); return; }
    let info = null;
    const rollOf = t => { const r = [...t.matchAll(/(-?\d+(?:[.,]\d+)?)\((-?\d+(?:[.,]\d+)?)[-–](-?\d+(?:[.,]\d+)?)\)/g)].map(m => m.slice(1).map(x => +x.replace(',', '.'))).filter(([, a, b]) => a !== b).map(([v, a, b]) => Math.max(0, Math.min(1, (v - a) / (b - a)))); return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null; };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const h = l.match(/^\{ (.*) \}$/);
      if (h) {
        it.affixes = (it.affixes || 0) + 1;
        info = { nr: it.affixes,
          type: /Präfix|Prefix/.test(h[1]) ? 'prefix' : /Suffix/.test(h[1]) ? 'suffix' : /Impli/.test(h[1]) ? 'implicit' : 'explicit',
          tier: +(h[1].match(/(?:Level|Stufe|Rang|Tier): (\d+)/) || [])[1] || null, title: (h[1].match(/[„"“](.*?)["“”]/) || [])[1] || null,
        };
        continue;
      }
      let best = null;
      for (let n = Math.min(3, lines.length - i); n >= 1; n--) { // auch mehrzeilige Werte
        const part = lines.slice(i, i + n);
        if (part.slice(1).some(x => /^\{ /.test(x))) continue;
        const st = this.matchStat(part.join('\n')) || (n > 1 && this.matchStat(part.join(' ')));
        if (st) { best = { ...st, text: part.map(x => this.cleanLine(x).text).join(' '), n }; break; }
      }
      const c = this.cleanLine(l);
      const type = c.tag ? (/impl/i.test(c.tag) ? 'implicit' : /rune|Rune/.test(c.tag) ? 'rune' : /enchant|verz/i.test(c.tag) ? 'enchant' : info?.type || 'explicit') : info?.type || 'explicit';
      if (best) {
        it.mods.push({ text: best.text, ref: best.ref, cat: catOf(best.ref), value: best.value, type, tier: info?.tier || null, nr: info?.nr || null, roll: rollOf(lines.slice(i, i + best.n).join(' ')), en: best.en, tag: c.tag });
        i += best.n - 1;
      } else if (/\d/.test(l) || it.rarity === 'unique') it.mods.push({ text: c.text, ref: null, cat: null, value: null, type, tier: info?.tier || null, nr: info?.nr || null, roll: rollOf(l) });
    }
  }

  cleanLine(l) {
    let tag = null;
    l = l.replace(/ — (Nicht skalierbarer Wert|Unscalable Value)/, '');
    const m = l.match(SUFFIX_TAG);
    if (m) { tag = m[1]; l = l.replace(SUFFIX_TAG, ''); }
    l = l.replace(/(\d)\((-?[\d.,]+)(?:[-–]-?[\d.,]+)?\)/g, '$1'); // erweiterte Ansicht: 23(20-25)
    return { text: l, tag };
  }

  wordKey(s) { return `${s.r}|${s.n ? 1 : 0}|${s.v ?? ''}`; }
  /** Derselbe Wert auf Englisch, mit den Zahlen vom Item. null, wenn es keinen passenden Wortlaut gibt. */
  english(s, nums, line) {
    let t = this.words.get(this.wordKey(s)); if (!t) return null;
    if (/^# to Level of all .+ Skills$/.test(t) && /^# to Level of all # Skills$/.test(s.r)) { // hier steht der Skill mitten im Satz
      const g = this.gemBy.get((line.match(/^[+-]?\d+ (?:zur stufe aller|to level of all) (.+?)[ -](?:fertigkeiten|skills)$/) || [])[1]); if (!g) return null;
      t = `# to Level of all ${g.n} Skills`;
    }
    if ((t.match(/#/g) || []).length !== nums.length) return null;
    let i = 0; return t.replace(/#/g, () => nums[i++].replace(',', '.'));
  }

  matchStat(raw) {
    const line = raw.split('\n').map(x => this.cleanLine(x).text).join('\n').toLowerCase();
    const re = /[+-]?\d+(?:[.,]\d+)?/g;
    const nums = [...line.matchAll(re)];
    if (nums.length > 6) return null;
    const total = 1 << nums.length;
    for (let mask = 0; mask < total; mask++) { // mask-Bit gesetzt = Zahl bleibt woertlich stehen
      let k = 0; const vals = [], toks = [];
      const key = line.replace(re, x => {
        const keep = mask & (1 << k); k++;
        if (keep) return x;
        toks.push(x); vals.push(num(x.replace('+', '').replace('-', '')) * (x[0] === '-' ? -1 : 1));
        return '#';
      });
      const s = this.stat.get(key);
      if (s) {
        let v = vals.length >= 2 && /# (to|bis) #|#-#/.test(s.r.toLowerCase()) ? (vals[0] + vals[1]) / 2 : vals.length ? vals[0] : s.v ?? 1;
        if (s.n) v = -v;
        return { ref: s.r.replace(/\+#/g, '#'), value: v, hashes: s.h, en: this.english(s, toks, line) };
      }
    }
    return null;
  }

  derive(it) {
    const p = it.props, avg = r => r ? (r[0] + r[1]) / 2 : 0;
    if (p.aps) {
      const ele = avg(p.ele) + avg(p.fire) + avg(p.cold) + avg(p.light);
      it.dps = { phys: avg(p.phys) * p.aps, ele: ele * p.aps, chaos: avg(p.chaos) * p.aps };
      it.dps.total = it.dps.phys + it.dps.ele + it.dps.chaos;
    }
  }

  // ------------------------------------------------------------- Bewertung

  isWeapon(cls) { return WEAPONS.has(cls); }
  isArmour(cls) { return ARMOURS.has(cls); }

  /** Kann der Wert auf einer Basis mit diesen Tags vorkommen? Der erste passende Tag entscheidet. */
  allowed(mod, tags, cls) {
    if ((mod.d || '') !== (DOMAIN.has(cls) ? cls : '')) return false;
    for (const k of mod.k) if (k[0] === '!') { if (tags.has(k.slice(1))) return false; } else if (tags.has(k)) return true;
    return false;
  }
  /** Alle Werte, die auf dieser Basis moeglich sind. */
  pool(base) {
    const key = base.c + '|' + base.t.join();
    if (!this.pools.has(key)) { const tags = new Set(base.t.filter(t => !/^genesis/.test(t))); this.pools.set(key, this.mods.filter(m => this.allowed(m, tags, base.c))); }
    return this.pools.get(key);
  }
  /** Beste erreichbare Wuerfe je Kategorie bis zu dieser Gegenstandsstufe. */
  rolls(base, ilvl) {
    const key = base.c + '|' + base.t.join() + '|' + ilvl;
    if (this.cache.has(key)) return this.cache.get(key);
    const best = {};
    for (const m of this.pool(base)) {
      if (m.l > ilvl) continue;
      for (const c of m.cats) {
        const k = c.cat || c.key, b = best[k] = best[k] || { max: 0, p: m.p, refs: {} };
        b.max = Math.max(b.max, c.max); b.refs[c.key] = Math.max(b.refs[c.key] || 0, c.max);
      }
    }
    if (this.cache.size > 400) this.cache.clear();
    this.cache.set(key, best);
    return best;
  }

  /**
   * Wuerfelt seltene Items dieser Art, wie sie auf dieser Stufe fallen koennen: zufaellige Basis,
   * 4 bis 6 zufaellige Werte aus der echten Liste. Wie oft das Spiel jeden Wert wirklich gibt,
   * ist nicht oeffentlich, deshalb sind alle gleich wahrscheinlich.
   */
  sample(cls, level, n) {
    const key = `${cls}|${level}|${n}`;
    if (this.samples.has(key)) return this.samples.get(key);
    const rnd = dice(key), all = this.bases.filter(b => b.c === cls && !RUNE(b)), can = all.filter(b => b.l <= level), low = Math.min(...all.map(b => b.l));
    let bases = can.filter(b => b.l >= level - 14); if (!bases.length) bases = can.length ? can.filter(b => b.l === Math.max(...can.map(x => x.l))) : all.filter(b => b.l === low);
    const small = cls === 'Flask' || cls === 'Charm', side = small ? 1 : cls === 'Jewel' ? 2 : 3, out = [];
    for (let i = 0; i < n && bases.length; i++) {
      const base = bases[Math.floor(rnd() * bases.length)], pool = this.pool(base).filter(m => m.l <= level + 1), r = rnd(), want = small ? (r < 0.4 ? 1 : 2) : side === 2 ? (r < 0.5 ? 3 : 4) : r < 0.55 ? 4 : r < 0.85 ? 5 : 6;
      const used = new Set(), count = [0, 0], lines = this.implicit(base).map(c => ({ ...c, type: 'implicit' }));
      for (let tries = 0, got = 0; got < want && tries < 60 && pool.length; tries++) {
        const m = pool[Math.floor(rnd() * pool.length)]; if (used.has(m.g) || count[m.p] >= side) continue;
        used.add(m.g); count[m.p]++; got++; for (const c of m.cats) lines.push(c);
      }
      out.push(this.build(base, lines.map(c => ({ ref: c.ref, cat: c.cat, value: c.lo + (c.hi - c.lo) * rnd(), type: c.type || 'explicit' }))));
    }
    if (this.samples.size > 300) this.samples.clear();
    this.samples.set(key, out);
    return out;
  }
  implicit(base) {
    if (!base.imp) Object.defineProperty(base, 'imp', { value: (base.i || '').split('\n').filter(x => x && !/Grants Skill|Modifiers? allowed|\{variant/.test(x) && /\d/.test(x)).map(x => { const ref = toRef(x), [lo, hi] = spread(x); return { ref, cat: catOf(ref), lo, hi }; }) });
    return base.imp;
  }
  /** Rechnet aus Basis und Werten Schaden und Verteidigung aus, genau wie das Spiel. */
  build(base, mods, quality = 0) {
    const sum = f => mods.reduce((a, m) => a + (f(m) ? m.value : 0), 0), q = 1 + quality / 100, it = { cls: base.c, slot: slotOf(base.c), base, mods, props: {}, flags: {}, rarity: 'rare', kind: 'gear' }, P = it.props;
    if (base.w) {
      const flat = t => sum(m => m.cat === 'flatw' && m.ref.includes(t)), aps = base.w[2] * (1 + sum(m => m.cat === 'aspd') / 100);
      const phys = ((base.w[0] + base.w[1]) / 2 + flat('Physical')) * (1 + sum(m => m.cat === 'physp') / 100) * q, ele = flat('Fire') + flat('Cold') + flat('Lightning') + (base.e ? base.e[0] : 0), chaos = flat('Chaos') + (base.e ? base.e[1] : 0);
      P.aps = aps; P.crit = base.w[3] * (1 + sum(m => m.cat === 'crit' && !/Spell|Attack/.test(m.ref)) / 100) + sum(m => m.cat === 'critw'); it.dps = { phys: phys * aps, ele: ele * aps, chaos: chaos * aps, total: (phys + ele + chaos) * aps };
    }
    if (base.a) {
      const pct = 1 + sum(m => m.cat === 'defp') / 100, add = { arm: '# to Armour', eva: '# to Evasion Rating', es: '# to maximum Energy Shield' };
      ['arm', 'eva', 'es'].forEach((k, i) => { if (base.a[i]) P[k] = (base.a[i] + sum(m => m.ref === add[k])) * pct * q; });
    }
    return it;
  }
  /** Dasselbe Item mit 20 % Qualitaet und auf Wunsch ohne Runen. null, wenn sich die Zahlen auf dem Item nicht nachrechnen lassen. */
  upgraded(it, runes = true) {
    if (!it.base || !(it.base.w || it.base.a) || it.flags.unid) return null;
    const known = it.mods.filter(m => m.ref && m.value !== null), now = this.build(it.base, known, it.props.quality || 0), near = (a, b) => Math.abs((a || 0) - (b || 0)) <= Math.max(1.5, 0.02 * (b || 0));
    if (it.dps ? !near(now.dps?.total, it.dps.total) : !['arm', 'eva', 'es'].every(k => near(now.props[k], it.props[k]))) return null;
    const fixed = it.flags.corrupted || it.flags.mirrored, up = this.build(it.base, runes ? known : known.filter(m => m.type !== 'rune'), fixed ? it.props.quality || 0 : Math.max(20, it.props.quality || 0));
    return { ...it, mods: runes ? it.mods : it.mods.filter(m => m.type !== 'rune'), dps: up.dps, props: { ...it.props, ...up.props } };
  }

  /** Gesamtwirkung fuer einen Build. Flaeschchen und Phiolen zaehlen nach Basis und Guete der Wuerfe. */
  value(it, B) {
    if (it.slot !== 'flask' && it.slot !== 'charm') return this.worth.item(it, B);
    const roll = this.rolls(it.base, B.L + 3), parts = it.mods.map(m => { const q = this.quality(m, roll); return { d: 0, s: 0, u: m.type === 'implicit' ? 0 : 6 * (q ?? 0.4) }; });
    const top = Math.max(1, ...this.bases.filter(b => b.c === it.cls && b.s === it.base.s && b.l <= B.L).map(b => b.l)), u = parts.reduce((a, p) => a + p.u, 0) + (it.slot === 'flask' ? 12 * Math.min(1, it.base.l / top) : 0);
    return { v: u, d: 0, s: 0, u, guard: 0, hit: 0, parts, open: 0 };
  }
  /** Wie gut ist der Wurf, gemessen am besten, der auf dieser Stufe moeglich ist? */
  quality(m, roll) {
    const b = m.ref && m.value !== null && roll[m.cat || canon(m.ref)]; if (!b) return null;
    const best = b.refs[canon(m.ref)] || b.max; if (!best) return null;
    return Math.max(-1, Math.min(1.3, Math.abs(m.value) / best * (Math.sign(goodValue(m.ref, m.value)) || 1)));
  }

  /** Grenzen der Noten: Welche Wirkung haben seltene Items dieser Art auf dieser Stufe? */
  limits(values) {
    const v = values.sort((a, b) => a - b), at = p => v[Math.min(v.length - 1, Math.floor(p * v.length))] || 0, out = RANKS.map(at);
    for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + 0.05); // immer steigend
    return out;
  }
  between(level, f) {
    const l = Math.max(GRID[0], Math.min(GRID[GRID.length - 1], level)), i = Math.max(1, GRID.findIndex(x => x >= l)), a = GRID[i - 1], b = GRID[i];
    const x = f(a, i - 1), y = f(b, i); return x && y ? mix(x, y, (l - a) / (b - a)) : x || y;
  }
  /** Note 0 bis 100 aus der Wirkung. Mehr Wirkung ist immer eine hoehere Note, auch ganz oben. */
  score(v, lim) {
    if (!lim) return 50;
    const n = lim.length - 1;
    if (v <= lim[0]) return Math.max(0, lim[0] > 0 ? MARKS[0] * v / lim[0] : 0);
    for (let i = 1; i <= n; i++) if (v <= lim[i]) return MARKS[i - 1] + (MARKS[i] - MARKS[i - 1]) * (v - lim[i - 1]) / (lim[i] - lim[i - 1]);
    return MARKS[n] + (100 - MARKS[n]) * (1 - Math.exp(-(v - lim[n]) / Math.max(5, lim[n] - lim[n - 2])));
  }
  /** Umkehrung: Bei welchem Anteil der Vergleichs-Items liegt eine Note? 0.65 = besser als 65 %. */
  rank(score) {
    if (score <= MARKS[0]) return RANKS[0] * score / MARKS[0];
    for (let i = 1; i < MARKS.length; i++) if (score <= MARKS[i]) return RANKS[i - 1] + (RANKS[i] - RANKS[i - 1]) * (score - MARKS[i - 1]) / (MARKS[i] - MARKS[i - 1]);
    return RANKS[RANKS.length - 1];
  }
  /** Grenzen fuer einen bestimmten Build, bei Bedarf gewuerfelt. */
  own(cls, level, build) {
    const g = build.gear, id = JSON.stringify([g, g.skill?.source, build.weapon, build.attr]);
    return this.between(level, l => {
      const key = `${cls}|${l}|${id}`;
      if (!this.marks.has(key)) { if (this.marks.size > 4000) this.marks.clear(); const B = this.worth.base(l, build); this.marks.set(key, this.limits(this.sample(cls, l, 220).map(x => this.value(x, B).v))); }
      return this.marks.get(key);
    });
  }
  /** Guter und mittlerer Waffenschaden dieser Art auf dieser Stufe. */
  weaponRef(cls, level) { const n = this.norm[cls]; return n?.d ? this.between(level, (l, i) => n.d[i]) : null; }

  /** Bewertet ein Item fuer einen Build. ctx: { build, level, equipped? (Item im gleichen Slot), me? (echte Werte des Charakters) } */
  rate(it, { build, level = 1, equipped = null, me = null }) {
    if (!it) return null;
    if (it.kind !== 'gear' || !it.slot) return { kind: it.kind };
    const cls = it.cls, slot = it.slot, good = [], bad = [], tips = [], out = { kind: 'gear', cls, clsDe: CLASS_DE[cls] || cls, slot, good, bad, tips, rows: [] };
    if (it.flags.unid) { out.unid = true; out.score = null; out.verdict = 'Erst identifizieren'; tips.push('Beim Händler in der Stadt oder mit einer Identifikationsrolle aufdecken, dann nochmal prüfen.'); return out; }
    const l = Math.max(1, Math.min(level, 82)), roll = this.rolls(it.base, l + 3), fits = out.fits = this.fits(it, build), use = fits.ok ? build : { ...build, id: `${build.id}*${cls}`, weapon: [cls] };
    const e = this.value(it, this.worth.base(l, use)), lim = this.own(cls, l, use); out.rows = this.rows(it, e, roll);
    let score = this.score(e.v, lim);
    if (it.dps) { const ref = this.weaponRef(cls, l); out.dps = { ...it.dps, ref: ref ? ref[0] : it.dps.total, mid: ref ? ref[1] : 0 }; }
    out.effect = { v: e.v, d: e.d, s: e.s, u: e.u, open: e.open };
    this.judge(it, out, level);
    if (it.dps && WEAPONS.has(cls)) { const main = build.gear.dmg[0]; if (it.dps.phys < it.dps.ele && main === 'phys') bad.push('Viel Elementarschaden, dein Build will physischen'); if (cls === 'Trap' && it.dps.phys >= it.dps.ele) good.push('Physischer Schaden stärkt alle deine Fallen'); }
    if (!fits.ok) { out.rawScore = Math.round(score); score = Math.min(score, 25) * 0.6; bad.unshift(fits.why); }
    out.score = Math.round(score); out.grade = gradeOf(out.score);
    this.affixes(it, out, roll, slot, level);
    this.verdict(it, out, level, equipped, build, me);
    return out;
  }

  /**
   * Allgemeine Note: Wie gut ist das Item auf dieser Stufe fuer den, dem es am meisten bringt?
   * Dazu wird die Wirkung fuer alle fertigen Builds berechnet, die es tragen koennen, und die groesste zaehlt.
   */
  general(it, level, builds) {
    if (!it || it.kind !== 'gear' || !it.slot) return null;
    const lv = Math.max(level || 1, it.reqLevel || 1), key = lv + '|' + it.raw;
    if (this.gen.has(key)) return this.gen.get(key);
    const weapon = WEAPONS.has(it.cls) || CASTER.has(it.cls) && it.slot === 'weapon', word = (g, w) => `${{ S: 'Sehr stark', A: 'Stark', B: 'Gut', C: 'Mittelmäßig', D: 'Schwach', E: 'Sehr schwach' }[g]}${w ? 'e Waffe' : 'es Item'}`;
    let out;
    if (it.flags.unid) out = { level: lv, score: null, grade: null, verdict: 'Erst identifizieren', good: [], bad: [], tips: ['Beim Händler in der Stadt oder mit einer Identifikationsrolle aufdecken, dann nochmal prüfen.'], dps: null, rows: it.mods.map(m => ({ text: m.text, type: m.type, q: null })) };
    else {
      const l = Math.min(lv, 82), roll = this.rolls(it.base, l + 3), e = this.best(it, l, builds), ref = it.dps && this.weaponRef(it.cls, l), score = Math.round(this.score(e.v, this.wide(it.cls, l)));
      out = { level: lv, score, rank: Math.floor(100 * this.rank(score)), grade: gradeOf(score), good: [], bad: [], tips: [], dps: it.dps ? { ...it.dps, ref: ref ? ref[0] : it.dps.total, mid: ref ? ref[1] : 0 } : null, slot: it.slot, fits: { ok: true }, effect: { v: e.v, d: e.d, s: e.s, u: e.u, open: e.open } };
      out.verdict = word(out.grade, weapon); out.rows = this.rows(it, e, roll);
      this.judge(it, out, lv); this.affixes(it, out, roll, it.slot, lv); this.special(it, out);
      if (score < 33 && it.rarity !== 'normal' && it.rarity !== 'unique') out.tips.push('Nicht gebraucht? In der Stadt zerlegen, das bringt Material für Sphären.');
      if (it.reqLevel && it.reqLevel <= lv - 6) { // aelteres Item: auf seiner eigenen Stufe kann es stark sein
        const then = gradeOf(Math.round(this.score(this.best(it, Math.min(82, it.reqLevel), builds).v, this.wide(it.cls, it.reqLevel))));
        if ('SABCDE'.indexOf(out.grade) - 'SABCDE'.indexOf(then) >= 2) out.tips.unshift(`Auf Stufe ${it.reqLevel} ist das ${weapon ? 'eine' : 'ein'} ${word(then, weapon).replace(/^./, c => c.toLowerCase())} (Note ${then}). Gut für einen neuen Charakter.`);
      }
      out.rows = out.rows.map(r => ({ text: r.text, type: r.type, q: r.q, low: r.low }));
    }
    if (this.gen.size > 80) this.gen.clear();
    this.gen.set(key, out);
    return out;
  }
  wide(cls, level) { const n = this.norm[cls]; return n ? this.between(level, (l, i) => n.v[i]) : null; }
  /** Fuer welche fertigen Builds kommt das Item infrage? Braucht es keiner, zaehlen alle, die aehnlich kaempfen. */
  users(it, builds) {
    const key = 'u' + it.cls + builds.length; if (this.cache.has(key)) return this.cache.get(key);
    let own = builds.filter(b => this.fits(it, b).ok);
    if (!own.length) own = builds.filter(b => (b.gear.type === 'attack') === (WEAPONS.has(it.cls) || it.cls === 'Quiver')).map(b => ({ ...b, id: `${b.id}*${it.cls}`, weapon: WEAPONS.has(it.cls) ? [it.cls] : b.weapon }));
    const seen = new Set(); own = own.filter(b => { const k = JSON.stringify([b.gear, b.gear.skill?.source, b.weapon, b.attr]); return !seen.has(k) && seen.add(k); }); // gleiche Beduerfnisse nur einmal rechnen
    this.cache.set(key, own); return own;
  }
  /** Groesste Wirkung ueber alle Builds. Ob ein einzelner Wert ueberhaupt jemandem viel bringt, steht in "parts". */
  best(it, level, builds) {
    let top = null; const parts = it.mods.map(() => null);
    for (const b of this.users(it, builds)) {
      const e = this.value(it, this.worth.base(level, b)); if (!top || e.v > top.v) top = e;
      e.parts.forEach((p, i) => { if (p) { const x = 100 * p.d + p.s + p.u; if (parts[i] === null || x > parts[i]) parts[i] = x; } });
    }
    return { ...top, most: parts };
  }

  /** Zeilen fuer die Karte: Guete des Wurfs und ob der Wert ueberhaupt etwas bringt. */
  rows(it, e, roll) {
    return it.mods.map((m, i) => {
      const q = this.quality(m, roll), p = e.parts[i], here = p ? 100 * p.d + p.s + p.u : null, pts = e.most && p ? e.most[i] : here, local = m.ref && !p && m.value !== null;
      const t = { Physical: 'physisch', Fire: 'Feuer', Cold: 'Kälte', Lightning: 'Blitz', Chaos: 'Chaos' }[(m.ref || '').match(/^Adds # to # (\w+)/)?.[1]];
      return { text: m.text, type: m.type, tier: m.tier, cat: m.cat, value: m.value, q, pts: pts ?? (local ? 8 * (q ?? 0.5) : 0), low: !local && pts !== null && pts < 0.9 && pts >= 0, label: CAT_DE[m.cat] ? CAT_DE[m.cat] + (t ? ` (${t})` : '') : null };
    });
  }

  fits(it, build) {
    const c = it.cls;
    if (WEAPONS.has(c) || CASTER.has(c) || SHIELDS.has(c) || c === 'Quiver') {
      const main = build.weapon.includes(c), off = (build.offhand || []).includes(c), second = (build.set2 || []).includes(c);
      if (main || off || second) return { ok: true, main, off, second };
      return { ok: false, why: `${CLASS_DE[c] || c} passt nicht zu diesem Build (gesucht: ${build.weapon.map(x => CLASS_DE[x] || x).join(' oder ')})` };
    }
    return { ok: true };
  }

  /** Staerken und Schwaechen in Worten. */
  judge(it, out, level) {
    const has = c => out.rows.some(r => r.cat === c && r.value > 0), res = out.rows.some(r => ['fire', 'cold', 'light', 'chaosres', 'allres', 'twores'].includes(r.cat)), s = it.slot;
    if (it.dps && WEAPONS.has(it.cls)) {
      const { total, ref, mid } = out.dps;
      if (total >= ref * 0.97) out.good.push('Starker Schaden für diese Stufe'); else if (total < mid * 0.85) out.bad.push('Zu wenig Schaden für diese Stufe');
    }
    const local = it.dps && WEAPONS.has(it.cls), names = [];
    for (const r of [...out.rows].sort((a, b) => b.pts - a.pts)) {
      if (names.length >= 3 || r.pts < 3 || !r.label || r.value < 0 || local && ['physp', 'flatw', 'aspd', 'critw'].includes(r.cat)) continue;
      const t = `${r.label}${r.q >= 0.85 ? ' (hoher Wurf)' : ''}`; if (!names.includes(t)) names.push(t);
    }
    out.good.push(...names); out.named = names; // stehen auf der Karte schon in der Liste der Werte
    if (it.base.a && ARMOURS.has(it.cls)) {
      const top = Math.max(1, ...this.bases.filter(b => b.c === it.cls && b.a && b.l <= Math.max(level, it.base.l) && !RUNE(b)).map(b => b.a[0] + b.a[1] + 2.2 * b.a[2])), q = ((it.props.arm || 0) + (it.props.eva || 0) + 2.2 * (it.props.es || 0)) / top;
      if (q >= 1.5) out.good.push('Sehr gute Verteidigung'); else if (q < 0.55) out.bad.push('Schwache Verteidigung');
    }
    if (s === 'boots' && !has('ms')) out.bad.push('Keine Bewegungsgeschwindigkeit: Das ist auf Stiefeln der wichtigste Wert');
    if (['body', 'helm', 'gloves', 'belt', 'boots'].includes(s) && !has('life') && level >= 12) out.bad.push('Kein Leben');
    if (['ring', 'amulet', 'belt', 'body', 'helm', 'gloves', 'boots'].includes(s) && !res && level >= 25) out.bad.push('Keine Widerstände');
  }

  /** Einzigartige Items: Was die Note nicht weiss, und wie gut die Zahlen gewuerfelt sind. */
  special(it, out) {
    if (it.rarity !== 'unique') { // unbekannte Zeilen nicht verschweigen
      const n = it.mods.filter(m => !m.ref).length;
      if (n) out.tips.unshift(`${n === 1 ? 'Eine Zeile auf diesem Item kenne ich nicht, sie zählt' : `${n} Zeilen auf diesem Item kenne ich nicht, sie zählen`} nicht in der Note.`);
      return;
    }
    const n = it.mods.filter(m => m.type !== 'implicit' && (!m.ref || !m.cat || m.value === null)).length + (it.grants?.length || 0), rolls = it.mods.map(m => m.roll).filter(x => x !== null && x !== undefined);
    if (n) out.tips.unshift(`Einzigartiges Item: ${n === 1 ? 'Ein Sondereffekt zählt' : `${n} Sondereffekte zählen`} nicht in der Note. Lies sie selbst und prüfe vor dem Zerlegen den Preis.`);
    else out.tips.unshift('Einzigartiges Item: Prüfe vor dem Zerlegen den Preis.');
    if (rolls.length) out.tips.push(`Die Zahlen auf diesem Item sind zu ${Math.round(100 * rolls.reduce((a, b) => a + b, 0) / rolls.length)} % ausgereizt (100 % wäre der beste Wurf).`);
  }

  /** Wie viele echte Werte (Praefixe und Suffixe) hat das Item? Ein Wert kann zwei Zeilen haben. */
  countAffixes(it, roll) {
    const own = it.mods.filter(m => !['implicit', 'rune', 'enchant'].includes(m.type)), used = { prefix: 0, suffix: 0 }, seen = new Set(); let n = 0;
    for (let i = 0; i < own.length; i++) {
      const m = own[i];
      if (m.nr) { if (seen.has(m.nr)) continue; seen.add(m.nr); n++; if (used[m.type] !== undefined) used[m.type]++; continue; }
      n++; const b = roll[m.cat || canon(m.ref)]; if (b) used[b.p ? 'prefix' : 'suffix']++;
      // Einfacher Text ohne Kopfzeilen: Passen zwei Zeilen genau zu einem Doppelwert, zaehlen sie als einer
      const next = own[i + 1]; if (next && !next.nr && this.pool(it.base).some(x => x.cats.length === 2 && x.cats[0].key === canon(m.ref) && x.cats[1].key === canon(next.ref) && Math.abs(m.value) >= x.cats[0].lo && Math.abs(m.value) <= x.cats[0].hi && Math.abs(next.value) >= x.cats[1].lo && Math.abs(next.value) <= x.cats[1].hi)) i++;
    }
    return { ...used, count: n };
  }

  /** Praefix oder Suffix und das Level jedes Werts, mit denselben Zahlen wie im Spiel: Level 1 ist das beste.
   *  Steht es im kopierten Text, gilt das. Sonst wird nachgesehen, in welchen Bereich der Wert auf dieser Basis faellt. */
  affixLevels(it) {
    const out = it.mods.map(m => (['prefix', 'suffix'].includes(m.type) ? { side: m.type, level: m.tier, of: null } : null)); if (!it.base || it.rarity === 'unique') return out;
    const own = m => m && !['implicit', 'rune', 'enchant'].includes(m.type) && m.ref && m.value !== null, pool = this.pool(it.base), keys = x => x.cats.map(c => c.key).join('|');
    const within = (c, m) => c.key === canon(m.ref) && Math.abs(m.value) >= Math.min(Math.abs(c.lo), Math.abs(c.hi)) - 1e-9 && Math.abs(m.value) <= Math.max(Math.abs(c.lo), Math.abs(c.hi)) + 1e-9;
    const put = (i, x) => { const all = pool.filter(y => y.g === x.g && y.p === x.p && keys(y) === keys(x)).sort((a, b) => b.l - a.l), n = all.indexOf(x) + 1; out[i] = { side: x.p ? 'prefix' : 'suffix', level: out[i]?.level || n, of: all.length }; };
    for (let i = 0; i < it.mods.length; i++) {
      const m = it.mods[i], next = it.mods[i + 1]; if (!own(m)) continue;
      const two = own(next) && (!m.nr || m.nr === next.nr) && pool.find(x => x.cats.length === 2 && within(x.cats[0], m) && within(x.cats[1], next));
      if (two) { put(i, two); put(++i, two); continue; }
      const one = pool.find(x => x.cats.length === 1 && within(x.cats[0], m)); if (one) { put(i, one); continue; }
      if (!out[i]) { const like = pool.find(x => x.cats.some(c => c.key === canon(m.ref))); if (like) out[i] = { side: like.p ? 'prefix' : 'suffix', level: null, of: null }; } // z.B. zwei Werte zusammengezaehlt
    }
    return out;
  }

  /** Freie Plaetze zaehlen und den naechsten sinnvollen Crafting-Schritt nennen. */
  affixes(it, out, roll, slot, level) {
    if (it.rarity === 'unique') return;
    const cap = it.rarity === 'rare' ? (slot === 'jewel' ? 2 : 3) : it.rarity === 'magic' ? 1 : 0, used = this.countAffixes(it, roll), n = used.count;
    out.affix = { prefix: Math.min(used.prefix, cap || used.prefix), suffix: Math.min(used.suffix, cap || used.suffix), cap, count: n };
    if (it.flags.corrupted || it.flags.mirrored) { out.tips.push(it.flags.corrupted ? 'Verderbt: kann nicht mehr verändert werden.' : 'Gespiegelt: kann nicht mehr verändert werden.'); return; }
    if (!out.fits.ok) return;
    const worth = out.score >= 45 || it.rarity === 'normal' || (it.rarity === 'magic' && out.rows.some(r => r.pts >= 6 && (r.q ?? 0) >= 0.7)), small = slot === 'flask' || slot === 'charm';
    if (it.rarity === 'normal' && !small) {
      const top = this.topBase(it, level);
      if (top && it.base.l >= top.l - 6) out.tips.push('Gute Grundlage zum Verbessern: Umwandlungssphäre, dann Aufwertungssphäre benutzen.');
      else if (top) out.tips.push(`Veraltete Basis. Auf deiner Stufe besser: ${top.d} (ab Stufe ${top.l}).`);
    } else if (it.rarity === 'magic') {
      if (n < 2) out.tips.push('Noch ein Platz frei: Eine Aufwertungssphäre gibt einen zweiten Wert.');
      else if (worth && !small) out.tips.push('Beide Werte da. Mit einer Hoheitlichen Sphäre wird das Item selten und bekommt einen dritten.');
    } else if (it.rarity === 'rare') {
      const free = Math.max(0, cap * 2 - n);
      if (free && worth) {
        const side = used.prefix < cap && used.suffix >= cap ? ' (nur noch vorn: Schaden, Leben, Verteidigung)' : used.suffix < cap && used.prefix >= cap ? ' (nur noch hinten: Widerstände, Attribute, Tempo)' : '';
        out.tips.push(`${free} ${free === 1 ? 'Platz' : 'Plätze'} frei${side}: Eine Erhabene Sphäre fügt einen zufälligen Wert hinzu.`);
      }
    }
    if (it.props.sockets && worth && !it.mods.some(m => m.type === 'rune')) out.tips.push('Leere Fassung: Eine passende Rune einsetzen, das ist ein kostenloser Wert.');
    if ((it.props.quality || 0) < 20 && out.score >= 45) {
      const up = this.upgraded(it), r = Math.round;
      if (WEAPONS.has(it.cls) && up && r(up.dps.total) > r(it.dps.total)) out.tips.push(`Schleifsteine erhöhen den Schaden. Mit 20 % Qualität: ${r(up.dps.total)} statt ${r(it.dps.total)} pro Sekunde.`);
      else if (ARMOURS.has(it.cls) && it.cls !== 'Focus' && !it.props.quality) out.tips.push('Plattnerstücke erhöhen die Verteidigung (bis 20 % Qualität).');
    }
  }

  /** Beste Basis derselben Machart (bei Ruestung: gleiche Verteidigungsart). */
  topBase(it, level) {
    const kind = b => (b.a ? b.a.map(x => (x ? 1 : 0)).join('') : ''), val = b => (b.w ? baseHit(b, 0.5) * b.w[2] : b.a ? b.a[0] + b.a[1] + 2.2 * b.a[2] : b.l);
    return this.bases.filter(b => b.c === it.cls && b.l <= Math.max(level, 1) && !RUNE(b) && kind(b) === kind(it.base)).sort((a, b) => val(b) - val(a))[0] || null;
  }

  bestBase(cls, level, build) {
    const g = build.gear; let best = null, bv = -1;
    for (const b of this.bases) {
      if (b.c !== cls || b.l > level || /^(Runemastered|Runeforged)/.test(b.n)) continue;
      const v = b.w ? baseHit(b, g.dmg[0] === 'phys' ? 0.5 : 1) * b.w[2] : b.a ? b.a[0] * (g.arm || 0.01) + b.a[1] * (g.eva || 0.01) + b.a[2] * 2.2 * (g.es || 0.01) : b.l;
      if (v > bv) { bv = v; best = b; }
    }
    return best;
  }

  verdict(it, out, level, equipped, build, me) {
    const later = it.reqLevel && it.reqLevel > level;
    if (equipped && equipped !== it) { const o = this.rate(equipped, { build, level }); out.compare = this.compare(it, equipped, build, level, me); if (out.compare) out.compare.old = { name: equipped.name, score: o.score, grade: o.grade }; else delete out.compare; }
    if (!out.fits.ok) out.verdict = 'Nicht für deinen Build';
    else out.verdict = equipped && equipped !== it && !out.compare ? this.otherKind(it, equipped, level) : this.advice(it, out.score, level, out.compare);
    this.special(it, out);
    if (out.score < 33 && out.fits.ok && it.rarity !== 'normal' && it.rarity !== 'unique' && !later) out.tips.push('Nicht gebraucht? In der Stadt zerlegen, das bringt Material für Sphären.');
  }

  /** Rat in Worten. c = Vergleich mit dem getragenen Item, ohne Vergleich leer. */
  advice(it, score, level, c) {
    const n = it.reqLevel > level ? it.reqLevel : 0; // erst spaeter tragbar
    if (c) {
      const k = c.delta >= 8 ? 0 : c.delta >= 3 ? 1 : c.later >= 8 && c.delta > -12 ? 2 : c.delta > -3 ? 3 : 4;
      const t = n ? [`Aufheben: ab Stufe ${n} klar besser als deins`, `Aufheben: ab Stufe ${n} etwas besser als deins`, `Aufheben: ab Stufe ${n}, erst verbessern, dann ist es besser`, `Ab Stufe ${n} nur etwa gleich gut wie deins`, `Behalte dein altes, auch ab Stufe ${n}`][k]
        : ['Anziehen, klar besser', 'Etwas besser', 'Erst verbessern, dann ist es besser', 'Etwa gleich gut', 'Behalte dein altes'][k];
      return c.special ? `${t} (ohne Sondereffekte gerechnet)` : t;
    }
    if (n) return score >= 50 || it.rarity === 'unique' ? `Aufheben: ab Stufe ${n} tragbar` : score >= 33 ? `Geht als Übergang, aber erst ab Stufe ${n}` : `Nicht aufheben: erst ab Stufe ${n} tragbar und dann schwach`;
    return score >= 68 ? 'Anziehen' : score >= 50 ? 'Gut brauchbar' : score >= 33 ? 'Geht als Übergang' : 'Nur, wenn der Platz leer ist';
  }

  /** Das getragene Item ist von anderer Art (Schild statt Dolch): Zahlen sagen da nichts, das muss man selbst abwaegen. */
  otherKind(it, old, level) {
    const late = it.reqLevel > level ? `, erst ab Stufe ${it.reqLevel} tragbar` : '', de = CLASS_DE[old.cls] || old.cls;
    if (it.slot === 'weapon') return `Andere Waffenart als deine (${de})${TWO.has(it.cls) && !TWO.has(old.cls) ? ', braucht beide Hände' : ''}${late}. Lohnt sich nur, wenn deine Skills damit gehen`;
    return `Andere Art als dein jetziges Item (${de})${late}. Du musst selbst abwägen, was dir wichtiger ist`;
  }

  /**
   * Was aendert sich, wenn man das Item statt des alten traegt? Alles in Prozent.
   * delta = insgesamt staerker, dmg = Schaden, surv = Ueberleben, later = delta mit gleicher Qualitaet und ohne Runen auf beiden.
   * builds = eigener Build oder mehrere passende Spielweisen, dann zaehlt die mittlere.
   */
  compare(it, old, builds, level, me = null) {
    if (!it || !old || it.flags.unid || old.flags.unid || !it.base || !old.base || it.slot !== old.slot || TWO.has(it.cls) !== TWO.has(old.cls)) return null;
    const l = Math.max(1, Math.min(level, 82)), clean = [it, old].map(x => this.upgraded(x, false) || { ...x, mods: x.mods.filter(m => m.type !== 'rune') }), fixed = it.flags.corrupted || it.flags.mirrored, r = Math.round;
    const all = [builds].flat().map(b => {
      const use = this.fits(it, b).ok ? b : { ...b, id: `${b.id}*${it.cls}`, weapon: [it.cls] }, B = this.worth.base(l, use, me), side = me?.other ? this.value(me.other, B).hit : 0; // zweite Waffe schlaegt mit
      const diff = (x, y) => { const a = this.value(x, B), c = this.value(y, B), dmg = 100 * ((a.hit || c.hit ? (a.hit + side) / Math.max(0.01, c.hit + side) : (100 + a.d) / (100 + c.d)) - 1); return { delta: dmg + a.s - c.s + a.u - c.u, dmg, surv: a.s - c.s }; };
      return { ...diff(it, old), later: diff(clean[0], clean[1]).delta };
    }).sort((a, b) => a.delta - b.delta), now = all[Math.floor((all.length - 1) / 2)];
    const special = [it, old].some(x => x.rarity === 'unique' && x.mods.some(m => m.type !== 'implicit' && (!m.ref || !m.cat || m.value === null)));
    return { delta: r(now.delta), dmg: r(now.dmg), surv: r(now.surv), later: fixed ? null : r(now.later), special, why: this.reasons(it, old, now, me) };
  }
  /** Der Unterschied in kurzen Worten. Bei Widerstaenden nur, was sicher ist: die Summe auf der gespeicherten Ausruestung. */
  reasons(it, old, now, me) {
    const s = (n, u = '') => `${n > 0 ? '+' : '−'}${Math.abs(n)}${u}`, line = [], notes = [], sum = (x, c) => x.mods.reduce((a, m) => a + (m.cat === c && m.value !== null ? m.value : 0), 0);
    if (Math.abs(Math.round(now.dmg)) >= 1) line.push(`Schaden etwa ${s(Math.round(now.dmg), ' %')}`);
    if (Math.abs(Math.round(now.surv)) >= 1) line.push(`Überleben etwa ${s(Math.round(now.surv), ' %')}`);
    const ms = sum(it, 'ms') - sum(old, 'ms'); if (ms) line.push(`Tempo ${s(ms, ' %')}`);
    const sp = sum(it, 'spirit') - sum(old, 'spirit'); if (sp && it.slot !== 'weapon') line.push(`Wille ${s(sp)}`);
    if (me?.full) for (const [k, en, de] of [['fire', 'Fire', 'Feuer'], ['cold', 'Cold', 'Kälte'], ['light', 'Lightning', 'Blitz']]) {
      const get = x => sum(x, k) + sum(x, 'allres') + x.mods.reduce((a, m) => a + (m.cat === 'twores' && m.ref.includes(en) ? m.value : 0), 0), a = get(it), b = get(old), was = me.res[k] + b, then = me.res[k] + a, g = n => Math.round(me.gear[k] + n), goal = `Ziel etwa ${Math.round((CAP + me.gear[k] - me.res[k]) / 5) * 5} %`;
      if (a < b && then < 60) notes.push(`Weniger ${de}widerstand: Deine Ausrüstung gibt dann ${g(a)} statt ${g(b)} % (${goal}).`);
      else if (a > b && was < 40) notes.push(`Mehr ${de}widerstand, der fehlt dir: Deine Ausrüstung gibt dann ${g(a)} statt ${g(b)} % (${goal}).`);
      else if (a > b && was >= CAP) notes.push(`${de}widerstand hast du schon genug. Mehr als ${CAP} % zählt im Spiel nicht.`);
    }
    return { line: line.join(', '), notes: notes.slice(0, 2) };
  }

  /**
   * Alle vergleichbaren Werte eines Items. Was schon in Schaden, Tempo, Krit oder Verteidigung
   * des Items steckt, zaehlt nicht doppelt: Diese Zeilen kommen mit "part" dazu, damit man auch ihr Level sieht. Sammelwerte (alle Widerstaende) werden aufgeteilt.
   * side und lv: Praefix oder Suffix und das Level, bei zwei zusammengezaehlten Werten beide (side ist dann 'both', wenn es eins von jedem ist).
   */
  values(it) {
    const rows = new Map(), p = it.props, armour = ARMOURS.has(it.cls), fmt = n => (Math.round(n * 100) / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 });
    const levels = this.affixLevels(it); let at = null; // Level des Werts, der gerade dran ist
    const add = (key, k, v, u = '', o = {}) => {
      const r = rows.get(key) || { k, v: 0, u, lo: 0, hi: 0, lv: [], ...o };
      if (at) { r.side = r.side && at.side && r.side !== at.side ? 'both' : r.side || at.side; if (at.level) r.lv.push(at.level); }
      r.v += v; if (o.range) { r.lo += o.range[0]; r.hi += o.range[1]; }
      r.s = r.range ? `${fmt(r.lo)} bis ${fmt(r.hi)}` : fmt(r.v) + r.u; rows.set(key, r);
    };
    if (it.dps) {
      add('dps', 'Schaden pro Sekunde', Math.round(it.dps.total));
      for (const [k, n] of [['phys', 'davon physisch'], ['ele', 'davon Elementar'], ['chaos', 'davon Chaos']]) if (it.dps[k] >= 0.5) add('dps' + k, n, Math.round(it.dps[k]));
    }
    for (const [k, n, u] of [['crit', 'Kritische Trefferchance', '%'], ['aps', 'Angriffe pro Sekunde'], ['arm', 'Rüstung'], ['eva', 'Ausweichwert'], ['es', 'Energieschild'], ['ward', 'Runenschutz'], ['block', 'Blockchance', '%'], ['spirit', 'Wille']]) if (p[k]) add(k, n, p[k], u);
    const DE = { Physical: 'Physischer Schaden', Fire: 'Feuerschaden', Cold: 'Kälteschaden', Lightning: 'Blitzschaden', Chaos: 'Chaosschaden' }, kind = ref => ref.match(/(Physical|Fire|Cold|Lightning|Chaos)/)[1], ends = m => range(m.text.replace(/ (bis|to) /g, '-'));
    for (const [i, m] of it.mods.entries()) {
      const c = m.cat, ref = m.ref || '', u = /#%/.test(ref) ? '%' : ''; at = levels[i];
      if (it.dps && (['flatw', 'physp', 'aspd', 'critw'].includes(c) || ref === '#% increased Critical Hit Chance') || armour && ['defp', 'deff'].includes(c) || p.block && c === 'block' || p.spirit && c === 'spirit') {
        if (at) { if (c === 'flatw') add('p' + ref, DE[kind(ref)], m.value, '', { range: ends(m), part: true }); else add('p' + ref, c === 'aspd' ? CAT_DE[c] : nameOf(m.text, m.value), m.value, u, { part: true }); }
        continue;
      }
      if (!m.ref || !/#/.test(ref) || !/\d/.test(m.text)) { rows.set('t' + (m.ref || m.text), { k: m.text, v: 1, effect: true, text: m.text, side: at?.side, lv: at?.level ? [at.level] : [] }); continue; }
      const res = c === 'allres' ? ['fire', 'cold', 'light'] : c === 'twores' ? [['Fire', 'fire'], ['Cold', 'cold'], ['Lightning', 'light'], ['Chaos', 'chaosres']].filter(([x]) => ref.includes(x)).map(x => x[1]) : c === 'allattr' ? ['str', 'dex', 'int'] : PLAIN.has(c) ? [c] : null;
      if (res) { for (const x of res) add(x, CAT_DE[x], m.value, u); continue; }
      if (c === 'flata') {
        add(ref, DE[kind(ref)] + ' bei Angriffen', m.value, '', { range: ends(m) }); continue;
      }
      const good = goodValue(ref, m.value), k = nameOf(m.text, m.value, good === -m.value), long = k.length > 46; // in der Tabelle ist mehr immer besser
      add(ref + '|' + k, long ? m.text.replace(/\d+(?:[.,]\d+)?/, 'X') : k, good, u, { effect: long, text: m.text });
    }
    for (const g of it.grants || []) rows.set('g' + g.replace(/^(Stufe|Level) \d+ /, ''), { k: g, v: 1, effect: true, text: `Skill: ${g}` });
    return rows;
  }

  /** Stellt ein Item getragenen gegenueber. Lange Sondereffekte stehen in "lost", wenn nur das getragene sie hat, und in "gain", wenn nur das neue sie hat. */
  versus(it, worn) {
    const cols = [it, ...worn].map(x => this.values(x)), rows = [], lost = worn.map(() => []), gain = [], say = x => x.text + (x.side && x.lv?.length ? ` (${x.side === 'prefix' ? 'Präfix' : 'Suffix'}, Level ${x.lv.join(' + ')})` : '');
    for (const key of new Set(cols.flatMap(c => [...c.keys()]))) {
      const cell = cols.map(c => c.get(key)), any = cell.find(Boolean), rank = ORDER.indexOf(key);
      if (any.effect && !(cell[0]?.s && cell.slice(1).some(Boolean))) { if (!cell[0]) cell.slice(1).forEach((x, i) => x && lost[i].push(say(x))); else if (!cell.slice(1).some(Boolean)) gain.push(say(cell[0])); continue; }
      const v = cell.map(x => Math.round((x?.v || 0) * 100) / 100), top = Math.max(...v);
      rows.push({ k: any.k, s: cell.map(x => x?.s || '–'), best: v.map(x => x === top && v.some(y => y < top)), d: Math.round((v[0] - v[1]) * 100) / 100, u: any.u, side: cell.reduce((a, x) => (a && x?.side && a !== x.side ? 'both' : a || x?.side), null) || null, lv: cell.map(x => x?.lv?.length ? x.lv : null), rank: rank < 0 ? 99 : rank });
    }
    return { rows: rows.sort((a, b) => a.rank - b.rank), lost, gain };
  }
}

// Kurze Erklaerungen fuer Waehrung: Was mache ich als Anfaenger damit?
const CURRENCY = {
  Umwandlungssphäre: 'Macht ein normales Item magisch. Auf gute Waffen-Grundlagen sofort benutzen.',
  Aufwertungssphäre: 'Gibt einem magischen Item den zweiten Wert. Ruhig benutzen.',
  'Hoheitliche Sphäre': 'Macht ein magisches Item selten und fügt einen Wert hinzu. Lohnt bei zwei guten Werten.',
  'Erhabene Sphäre': 'Fügt einem seltenen Item einen Wert hinzu. Beliebtestes Zahlungsmittel. Für deine Waffe lohnt es sich.',
  'Sphäre der Alchemie': 'Macht ein normales Item direkt selten. Gut für eine starke Waffen-Grundlage.',
  Chaossphäre: 'Entfernt einen zufälligen Wert und fügt einen neuen hinzu. Aufheben, sie ist wertvoll beim Handeln.',
  'Göttliche Sphäre': 'Würfelt Zahlenwerte neu aus. Sehr wertvoll: niemals benutzen, sondern handeln!',
  'Sphäre der Annullierung': 'Entfernt einen zufälligen Wert. Für Anfänger: aufheben oder verkaufen.',
  'Sphäre der Möglichkeiten': 'Kann ein normales Item einzigartig machen, zerstört es aber meistens.',
  Handwerkersphäre: 'Fügt einer Waffe oder Rüstung eine Fassung für Runen hinzu. Für deine Waffe benutzen.',
  'Kleine Sphäre des Goldschmieds': 'Gibt einer Fertigkeitengemme den 3. Unterstützungsplatz. Zuerst auf deinen Hauptangriff.',
  'Große Sphäre des Goldschmieds': 'Gibt einer Fertigkeitengemme den 4. Unterstützungsplatz. Nur auf den Hauptangriff.',
  'Perfekte Sphäre des Goldschmieds': 'Gibt einer Fertigkeitengemme den 5. Unterstützungsplatz. Extrem wertvoll.',
  Schleifstein: 'Erhöht die Qualität einer Waffe, also mehr Schaden.',
  Plattnerstück: 'Erhöht die Qualität von Rüstung, also mehr Verteidigung.',
  'Arkanisten-Ätzer': 'Erhöht die Qualität von Zauberstäben, Stäben und Zeptern.',
  'Kugel des Glasbläsers': 'Erhöht die Qualität deiner Fläschchen. Einfach benutzen.',
  'Prisma des Gemmenschneiders': 'Erhöht die Qualität einer Gemme. Auf den Hauptangriff.',
  Identifikationsrolle: 'Deckt ein unbekanntes Item auf. In der Stadt geht das später gratis beim Händler.',
  'Spiegel von Kalandra': 'Das seltenste Item im Spiel. Nicht benutzen, sofort sicher weglegen!',
};

module.exports = { Items, WEAPONS, CASTER, ARMOURS, SHIELDS, CLASS_DE, CAT_DE, CURRENCY, GRID, slotOf, catOf, toRef, gradeOf };
