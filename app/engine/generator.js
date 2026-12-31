'use strict';
/*
 * Build-Generator: baut aus Klasse + Lieblingsskill einen kompletten Build
 * (Gewichte fuer den Skilltree, Aszendenz, Skills, Unterstuetzungen, Ausruestung).
 * Die Regeln leiten sich aus den Eigenschaften der Gemmen ab.
 */
const { DEF, ASC_META } = require('./builds');
const { CLASS_DE } = require('./items');
const { canSupport, clash } = require('./gems');

const TYPES = { cold: 'Kälte', fire: 'Feuer', lightning: 'Blitz', chaos: 'Chaos', phys: 'Physisch' };
const DMG_WORD = { cold: 'Kälteschaden', fire: 'Feuerschaden', lightning: 'Blitzschaden', chaos: 'Chaosschaden', phys: 'physischer Schaden' };
const ATTR_DEF = {
  Strength: 'ARM', Dexterity: 'EVA', Intelligence: 'ES',
  'Strength,Dexterity': 'ARM_EVA', 'Dexterity,Intelligence': 'EV_ES', 'Strength,Intelligence': 'ARM_ES',
};
const DEFENCE = {
  ...DEF,
  ARM_EVA: { life: 1.2, arm: 0.6, eva: 0.6, hybrid: 0.9, es: 0, esr: 0, deflect: 0.5, regen: 0.6 },
  ARM_ES: { life: 1, arm: 0.6, es: 0.6, hybrid: 0.9, esr: 0.3, eva: 0, deflect: 0, regen: 0.4 },
};
const DEF_GEAR = { ARM: { arm: 1, eva: 0, es: 0 }, EVA: { arm: 0, eva: 0.9, es: 0.1 }, ES: { arm: 0, eva: 0, es: 1 }, EV_ES: { arm: 0, eva: 0.6, es: 0.6 }, ARM_EVA: { arm: 0.6, eva: 0.6, es: 0 }, ARM_ES: { arm: 0.6, eva: 0, es: 0.6 } };
const DEF_ARMOUR = { ARM: ['str'], EVA: ['dex'], ES: ['int'], EV_ES: ['dex', 'int'], ARM_EVA: ['str', 'dex'], ARM_ES: ['str', 'int'] };
const DEF_NAME = { ARM: 'Rüstung', EVA: 'Ausweichen', ES: 'Energieschild', EV_ES: 'Ausweichen und Energieschild', ARM_EVA: 'Rüstung und Ausweichen', ARM_ES: 'Rüstung und Energieschild' };

const WEAPON_TOPIC = {
  Bow: { bow: 1, quiver: 0.6 }, Crossbow: { crossbow: 1, twohand: 0.4 }, Quarterstaff: { staff: 1, twohand: 0.3 }, Dagger: { dagger: 1, dual: 0.8 },
  Spear: { spear: 1 }, Talisman: { talisman: 1 }, 'Two Hand Mace': { mace: 1, twohand: 0.8 }, 'One Hand Mace': { mace: 1 },
  'Two Hand Sword': { sword: 1, twohand: 0.7 }, 'One Hand Sword': { sword: 1 }, Trap: { trap: 1 },
};

// Unterstuetzungs-Familien: [Stufen, Bedingung, Wert]
const SUPPORTS = [
  [['Rearm I', 'Rearm II'], g => g.trap, 9],
  [['Fist of War I', 'Fist of War II', 'Fist of War III'], g => g.slam, 9],
  [['Aftershock I', 'Aftershock II'], g => g.slam, 7],
  [['Feeding Frenzy I', 'Feeding Frenzy II'], g => g.minion, 9],
  [['Loyalty'], g => g.companion, 7],
  [['Minion Mastery'], g => g.minion, 7],
  [['Brutality I', 'Brutality II'], g => g.type === 'phys' && !g.minion, 9],
  [['Elemental Armament I', 'Elemental Armament II'], g => g.attack && g.ele, 9],
  [['Controlled Destruction'], g => g.spell && !g.dot, 8],
  [['Swift Affliction I', 'Swift Affliction II'], g => g.dot, 9],
  [['Unleash'], g => g.spell && g.repeatable, 7],
  [['Rapid Attacks I', 'Rapid Attacks II'], g => g.attack && !g.trap && !g.slam, 8],
  [['Rapid Casting I', 'Rapid Casting II'], g => g.spell && !g.dot, 6],
  [['Concentrated Area'], (g, o) => g.area && o.focus !== 'clear', 7],
  [['Magnified Area I', 'Magnified Area II'], (g, o) => g.area && o.focus === 'clear', 8],
  [['Ice Bite I', 'Ice Bite II'], g => g.type === 'cold', 7],
  [['Cold Attunement'], g => g.type === 'cold' && g.attack, 6],
  [['Fire Attunement'], g => g.type === 'fire' && g.attack, 6.5],
  [['Lightning Attunement'], g => g.type === 'lightning' && g.attack, 6.5],
  [['Chaos Attunement'], g => g.type === 'chaos' && g.attack, 6.5],
  [['Innervate'], g => g.type === 'lightning', 5.5],
  [['Deadly Poison I', 'Deadly Poison II'], g => g.type === 'chaos' && g.attack, 6],
  [['Fork'], (g, o) => g.projectile && o.focus !== 'boss', 5.5],
  [['Chain I', 'Chain II'], (g, o) => g.projectile && g.spell && o.focus !== 'boss', 5.5],
  [['Close Combat I', 'Close Combat II'], g => g.melee, 5],
  [['Elemental Focus'], g => g.ele && !g.freeze, 6.2],
  [['Heft'], g => g.type === 'phys', 5],
  [['Considered Casting'], g => g.spell, 5],
  [['Prolonged Duration I', 'Prolonged Duration II'], g => g.duration, 2],
];

// Hilfs-Skills je Schadensart: [Name, Wert, nur fuer]
const HELPERS = {
  cold: [['Frost Bomb', 9], ['Herald of Ice', 8, 'attack'], ['Freezing Mark', 8], ['Elemental Weakness', 6], ['Thunderstorm', 4]],
  fire: [['Frost Bomb', 5], ['Herald of Ash', 8, 'attack'], ['Elemental Weakness', 8], ['Raging Spirits', 6, 'spell'], ['Infernal Cry', 5, 'melee']],
  lightning: [['Orb of Storms', 7], ['Herald of Thunder', 8, 'attack'], ['Voltaic Mark', 8], ['Elemental Weakness', 7], ['Thunderstorm', 5]],
  chaos: [['Contagion', 8], ['Despair', 8], ['Herald of Plague', 7, 'attack'], ['Withering Presence', 6], ['Dark Effigy', 5]],
  phys: [['Vulnerability', 7], ['Intimidate', 7, 'melee'], ['Herald of Blood', 6, 'attack'], ['Attrition', 5], ['Frost Bomb', 2]],
};
HELPERS.minion = [['Skeletal Sniper', 8], ['Unearth', 7], ['Pain Offering', 7], ['Raise Zombie', 5], ['Despair', 6], ['Skeletal Cleric', 5]];
const MOVES = { Mace: ['Leap Slam'], Dagger: ['Shroud'], Sword: ['Rending Dash'], Bow: ['Escape Shot'], Spear: ['Disengage'] };

// Skills, die zusammen mehr koennen als einzeln: Hauptskill -> [Partner, warum]
const BELL = [['Tempest Bell', 'Schläge auf die Glocke treffen alle Gegner drumherum.']], ORB = [['Orb of Storms', 'Deine Zauber laden die Kugel auf, sie schlägt dann ständig ein.']], WALL = [['Flame Wall', 'Geschosse, die durch die Feuerwand fliegen, werden stärker.']];
const ROD = [['Lightning Rod', 'Deine Blitze springen auf die Ruten im Boden über.']], ICE = [['Freezing Trap', 'Gefrorene Gegner laufen nicht aus der Falle.']], RAIN = [['Thunderstorm', 'Regen lässt die Pflanzen stärker wachsen.']];
const PARTNERS = {
  'Lightning Arrow': ROD, 'Shockchain Arrow': ROD, 'Magnetic Salvo': ROD, 'Stormcaller Arrow': ROD, 'Gas Arrow': [['Detonating Arrow', 'Feuer lässt die Gaswolke explodieren.'], ['Toxic Growth', 'Giftblasen für einzelne starke Gegner.']],
  'Poisonburst Arrow': [['Toxic Growth', 'Die Giftexplosion lässt alle Blasen auf einmal platzen.']], 'Toxic Growth': [['Poisonburst Arrow', 'Die Giftexplosion lässt alle Blasen auf einmal platzen.']],
  'Ice Shot': [['Freezing Salvo', 'Friert starke Gegner ein.'], ['Snipe', 'Lässt gefrorene Gegner zerspringen.']], 'Snipe': [['Freezing Salvo', 'Friert ein, der Scharfschuss lässt es zerspringen.']], 'Freezing Salvo': [['Snipe', 'Lässt gefrorene Gegner zerspringen.']],
  'Incendiary Shot': [['Oil Grenade', 'Das Öl brennt und verletzt die ganze Gruppe.'], ['Gas Grenade', 'Feuer zündet das Gas.']], 'Oil Grenade': [['Incendiary Shot', 'Zündet das Öl an.']], 'Gas Grenade': [['Incendiary Shot', 'Feuer zündet das Gas.']], 'Explosive Shot': [['Gas Grenade', 'Feuer zündet das Gas.']], 'Cluster Grenade': [['Oil Grenade', 'Die Explosion zündet das Öl an.']],
  'Permafrost Bolts': [['Fragmentation Rounds', 'Zerschmettern gefrorene Gegner.']], 'Fragmentation Rounds': [['Permafrost Bolts', 'Frieren ein, die Splitter zerschmettern dann alles.']], 'Siege Ballista': [['Rapid Shot', 'Gibt den Geschützen das Feuerkommando.']], 'Artillery Ballista': [['Rapid Shot', 'Gibt den Geschützen das Feuerkommando.']],
  'Ember Fusillade': ORB, Arc: ORB, Spark: WALL, Fireball: WALL, Frostbolt: WALL, 'Frost Darts': WALL, 'Essence Drain': [['Contagion', 'Die Seuche trägt den Schaden von Gegner zu Gegner.']], Entangle: RAIN, 'Thrashing Vines': RAIN,
  'Ice Strike': BELL, 'Whirling Assault': BELL, 'Tempest Flurry': BELL, 'Flicker Strike': BELL, 'Wind Blast': BELL, 'Falling Thunder': BELL, 'Wave of Frost': BELL, 'Glacial Cascade': [['Frozen Locus', 'Friert ein, was dir zu nahe kommt.']],
  'Volcanic Fissure': [['Shockwave Totem', 'Jeder Totemschlag lässt die Lavaspalten ausbrechen.']], 'Shield Wall': [['Infernal Cry', 'Der Kriegsschrei sprengt die Mauern.']], Earthshatter: [['Infernal Cry', 'Der Kriegsschrei lässt die Spitzen platzen.']], 'Forge Hammer': [['Infernal Cry', 'Der Kriegsschrei zerschmettert den Hammer.']],
  'Storm Lance': [['Explosive Spear', 'Die Explosion zündet die Lanzen.']], 'Explosive Spear': [['Storm Lance', 'Die Explosion zündet die Lanzen.']], 'Lightning Spear': [['Storm Lance', 'Zieht Blitze auf einzelne starke Gegner.']], 'Rapid Assault': [['Cull The Weak', 'Gibt Raserei-Ladungen.']],
  'Concussive Trap': ICE, 'Cluster Trap': ICE, 'Null Trap': ICE, 'Poison Trap': ICE, 'Electrocution Trap': ICE, 'Freezing Trap': [['Concussive Trap', 'Sprengt, was du eingefroren hast.']],
  Bonestorm: [['Bone Cage', 'Nagelt Gegner fest, damit alle Knochen treffen.']], Cyclone: [['Perforate', 'Starkes Bluten für einzelne Gegner.']], 'Charged Slash': [['Perforate', 'Starkes Bluten für einzelne Gegner.']], Eviscerate: [['Engage', 'Füllt die Raserei-Ladungen auf.']], 'Walking Calamity': [['Furious Slam', 'Der schwere Schlag für Bosse.']],
};
/** Auch was im zweiten Waffenset liegt, zaehlt: Das Spiel wechselt beim Benutzen von allein. */
const hasWeapon = (wp, k) => [...wp.main, ...wp.off, ...(wp.set2 || [])].includes(k);
function partners(name, gems, wp) {
  const ok = x => x && (!x.w || /^Any/.test(x.w) || x.w.split(/, | & /).some(k => hasWeapon(wp, k)));
  return (PARTNERS[name] || []).filter(([n]) => ok(gems.find(g => g.n === n)));
}

const isReal = g => g.k !== 'u' && g.T > 0 && g.r.some(x => x);
const damageType = g => ['chaos', 'cold', 'fire', 'lightning'].find(t => g.t.includes(t)) || 'phys';

function traits(g) {
  const has = t => g.t.includes(t), type = damageType(g);
  const spell = has('spell'), attack = has('attack');
  return {
    type, ele: ['cold', 'fire', 'lightning'].includes(type), spell, attack, melee: has('melee') || has('strike'), projectile: has('projectile') || has('ammunition') || has('grenade'),
    area: has('area'), duration: has('duration'), slam: has('slam'), trap: has('trap'), minion: has('minion') || has('companion'), companion: has('companion'),
    totem: has('totem'), warcry: has('warcry'), plant: has('plant'), grenade: has('grenade'), repeatable: has('repeatable'),
    dot: ['Contagion', 'Essence Drain', 'Soul Extraction', 'Entangle'].includes(g.n) && type === 'chaos',
    freeze: type === 'cold', shapeshift: has('shapeshift'),
  };
}

function weaponsFor(g, attr) {
  const w = g.w, str = attr.includes('Strength');
  if (g.t.includes('trap')) return { main: ['Trap'], off: [], set2: ['Dagger'] };
  if (/Armoured Shield/.test(w)) return { main: ['One Hand Mace'], off: ['Tower Shield', 'Crest Shield'] };
  if (/Buckler/.test(w)) return { main: ['Spear', 'One Hand Sword'], off: ['Buckler', 'Targe'] };
  const list = Object.keys(WEAPON_TOPIC).filter(k => w.split(/, | & /).includes(k));
  if (/Dual Swords/.test(w)) list.unshift('One Hand Sword');
  if (list.length) {
    const main = [...new Set(list)].sort((a, b) => /Two/.test(b) - /Two/.test(a));
    const off = main.includes('Bow') ? ['Quiver'] : main.includes('Dagger') ? ['Dagger'] : main.includes('Spear') ? ['Buckler'] : main.includes('One Hand Sword') ? ['One Hand Sword'] : main.includes('One Hand Mace') ? ['Tower Shield'] : [];
    return { main, off };
  }
  if (g.t.includes('attack')) return { main: str ? ['Two Hand Mace', 'Two Hand Sword'] : ['Quarterstaff', 'Bow'], off: str ? [] : ['Quiver'] };
  if (g.t.includes('minion') || g.k === 'p') return { main: ['Sceptre', 'Wand'], off: ['Focus'] };
  return { main: ['Wand', 'Staff'], off: ['Focus'] };
}

/** Alle Skills, die als Hauptangriff taugen. */
function mainSkills(gems) {
  const skip = new Set(['Shroud', 'Frost Bomb', 'Barrage', 'Parry', 'Raise Shield', 'Engage', 'Bloodied Blade', 'Escape Shot', 'Disengage', 'Blink', 'Combat Frenzy', 'Convalescence']);
  return gems.filter(g => isReal(g) && !skip.has(g.n) && !['curse', 'mark', 'warcry', 'herald', 'banner', 'aura', 'meta', 'travel'].some(t => g.t.includes(t))
    && (g.k === 'a' || g.t.includes('minion') || g.t.includes('companion')));
}

// Feste Unterstuetzungen fuer Hilfs-Skills
const HELPER_SUPPORT = {
  'Frost Bomb': ['Potent Exposure', 'Magnified Area I'], 'Elemental Weakness': ['Heightened Curse', 'Prolonged Duration I'], Despair: ['Heightened Curse', 'Decaying Hex'],
  Vulnerability: ['Heightened Curse', 'Prolonged Duration I'], 'Freezing Mark': ['Prolonged Duration I', 'Eternal Mark'], 'Voltaic Mark': ['Prolonged Duration I', 'Eternal Mark'],
  'Herald of Ice': ['Magnified Area I', 'Elemental Armament I'], 'Herald of Ash': ['Magnified Area I'], 'Herald of Thunder': ['Magnified Area I'], 'Herald of Blood': ['Magnified Area I'], 'Herald of Plague': ['Magnified Area I'],
  'Orb of Storms': ['Unleash', 'Overabundance I'], Thunderstorm: ['Prolonged Duration I'], Intimidate: ['Tireless'], 'Infernal Cry': ['Tireless'], Contagion: ['Unleash', 'Magnified Area I'], Shroud: ['Conceal'],
};

function fit(names, g, level, opt, count) {
  const out = [];
  for (const n of names) {
    const s = opt.gem(n);
    if (s && s.l <= level && canSupport(s, g) && !out.some(o => clash(s, opt.gem(o)))) out.push(n);
    if (out.length === count) break;
  }
  return out;
}

function pickSupports(g, level, opt, count) {
  const t = traits(g), list = [];
  for (const [names, ok, v] of SUPPORTS) {
    if (!ok(t, opt)) continue;
    const best = names.filter(n => opt.gem(n) && opt.gem(n).l <= level && canSupport(opt.gem(n), g)).pop();
    if (best) list.push([best, v]);
  }
  return fit(list.sort((a, b) => b[1] - a[1]).map(x => x[0]), g, level, opt, count);
}

function generate(tree, gems, o) {
  const by = new Map(gems.map(g => [g.n, g]));
  const cls = tree.cls(o.cls), g = by.get(o.skill);
  if (!cls || !g) throw new Error('Klasse oder Skill unbekannt');
  const order = ['Strength', 'Dexterity', 'Intelligence'].filter((_, k) => cls.attr[k] >= 11), attrs = order;
  const defKey = o.def && DEFENCE[o.def] ? o.def : ATTR_DEF[order.join()] || 'EV_ES';
  const focus = o.focus || 'balanced';
  const t = traits(g), wp = weaponsFor(g, order), opt = { focus, gem: n => by.get(n) };

  // --- Gewichte fuer den Skilltree
  const topics = { [t.type]: 1 };
  if (t.ele) { topics.elemental = 0.9; topics[{ cold: 'freeze', lightning: 'shock', fire: 'ignite' }[t.type]] = t.type === 'cold' ? 0.7 : 0.55; }
  if (t.attack && !t.ele) topics.phys = Math.max(topics.phys || 0, t.type === 'chaos' ? 0.7 : 1);
  if (t.type === 'chaos') { topics.dot = t.dot ? 1 : 0.5; if (t.attack) topics.poison = 0.9; }
  if (t.type === 'phys' && t.melee) topics.bleed = 0.35;
  for (const k of ['attack', 'spell', 'melee', 'projectile', 'slam', 'trap', 'minion', 'companion', 'totem', 'plant', 'grenade', 'warcry']) if (t[k]) topics[k] = Math.max(topics[k] || 0, 0.95);
  if (t.trap) topics.projectile = 0;
  topics.area = t.area ? (focus === 'clear' ? 0.95 : 0.6) : 0.2;
  if (t.duration) topics.duration = 0.3;
  if (t.slam) { topics.stun = 0.5; topics.warcry = 0.4; topics.armourbreak = 0.4; }
  if (t.minion) { topics.attack = 0.15; topics.spell = 0.15; delete topics.melee; }
  for (const w of wp.main.slice(0, 2)) for (const [k, v] of Object.entries(WEAPON_TOPIC[w] || {})) topics[k] = Math.max(topics[k] || 0, v);
  const def = { ...DEFENCE[defKey] };
  if (t.attack && !t.minion) def.aspd = t.slam ? 0.7 : 1;
  if (t.spell && !t.minion) { def.cspd = 0.95; def.mana = 0.6; def.manareg = 0.6; }
  if (t.trap) def.cdr = 1.3;
  if (focus === 'boss' && !t.minion && !t.dot) { def.crit = 0.5; def.critdmg = 0.4; }
  if (focus === 'clear') def.move = 1.4;
  if (focus === 'safe') for (const k in def) if (['life', 'es', 'esr', 'eva', 'arm', 'hybrid', 'regen', 'deflect'].includes(k)) def[k] *= 1.6;
  const w = { generic: focus === 'safe' ? 0.45 : 0.6, jewel: 5, topics, def, cond: t.minion ? { minionstat: 1 } : {} };

  // --- Aszendenz: beste Bedeutende nach Gewichten, Beliebtheit gibt einen Bonus
  const asc = cls.asc.find(a => a.id === o.asc) || cls.asc[0];
  const meta = ASC_META[asc.id] || [];
  const ascOrder = (index(tree).asc[asc.id] || []).filter(id => tree.nodes[id].t === 'n' && !tree.nodes[id].l && !tree.nodes[id].gr)
    .map(id => ({ id, v: Math.max(0, tree.scoreNode(id, null, w)) + (meta.includes(id) ? 14 - meta.indexOf(id) * 2 : 0) }))
    .sort((a, b) => b.v - a.v).slice(0, 6).map(x => x.id);

  // --- Skills je Phase
  const usable = x => isReal(x) && (!x.w || x.w.split(/, | & /).some(k => hasWeapon(wp, k)) || /^Any/.test(x.w));
  const same = gems.filter(x => x.k === 'a' && usable(x) && x.n !== g.n && !['curse', 'mark', 'warcry', 'travel', 'orb', 'meta'].some(k => x.t.includes(k)));
  const starter = level => same.filter(x => x.l <= level).map(x => {
    const y = traits(x);
    let v = x.t.filter(k => g.t.includes(k)).length + (y.type === t.type ? 3 : 0) + (y.attack === t.attack ? 3 : -6) + (y.trap === t.trap ? 2 : -3) + x.l * 0.05;
    if (x.r.some((r, i) => r && !order.includes(['Strength', 'Dexterity', 'Intelligence'][i]))) v -= 2;
    return { x, v };
  }).sort((a, b) => b.v - a.v)[0]?.x;
  const pair = partners(g.n, gems, wp).map(([n]) => [n, 20]);
  const helpers = level => [...pair, ...(HELPERS[t.minion ? 'minion' : t.type] || []).filter(([n]) => !pair.some(p => p[0] === n))].filter(([n, , only]) => {
    const x = by.get(n);
    return x && x.l <= level && n !== g.n && (!only || t[only]) && (!x.w || usable(x));
  }).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const moveKey = Object.keys(MOVES).find(k => wp.main.some(m => m.includes(k)) || (k === 'Dagger' && hasWeapon(wp, k)));
  const phases = [];
  for (const to of [9, 21, 40, 60, 100]) {
    const from = phases.length ? phases[phases.length - 1].to + 1 : 1;
    const lv = Math.min(to, from + 9), n = to <= 9 ? 2 : to <= 40 ? 3 : 4, s = [];
    const ready = g.l <= to;
    if (ready) s.push([g.n, pickSupports(g, lv, opt, n)]);
    const st = (!ready || g.l > from || to <= 40) && starter(Math.max(from, Math.min(to, g.l)));
    if (st) s.push([st.n, pickSupports(st, lv, opt, Math.min(n, 3))]);
    for (const h of helpers(to).slice(0, to <= 9 ? 2 : 4)) if (!s.some(x => x[0] === h)) s.push([h, HELPER_SUPPORT[h] || by.get(h).k !== 'a' ? fit(HELPER_SUPPORT[h] || [], by.get(h), lv, opt, 2) : pickSupports(by.get(h), lv, opt, 2)]);
    for (const m of MOVES[moveKey] || []) if (by.get(m).l <= to && !s.some(x => x[0] === m)) s.push([m, fit(HELPER_SUPPORT[m] || [], by.get(m), lv, opt, 2)]);
    phases.push({ to, s });
  }

  const dmg = t.ele ? [t.type, 'phys', ...['cold', 'lightning', 'fire'].filter(x => x !== t.type)] : t.type === 'chaos' ? ['chaos', 'phys'] : ['phys', 'fire', 'cold', 'lightning'];
  if (t.spell && t.ele) dmg.splice(1, dmg.length, 'elemental');
  const gearType = t.attack && !t.minion ? 'attack' : 'spell';
  const word = { cold: 'Cold', fire: 'Fire', lightning: 'Lightning', chaos: 'Chaos', phys: 'Physical' }[t.type];
  const skillRe = [word, t.spell && 'Spell', t.attack && 'Attack', t.melee && 'Melee', t.projectile && 'Projectile', t.trap && 'Trap', t.minion && 'Minion'].filter(Boolean).join('|');
  const wild = t.minion ? 4 : t.spell || t.projectile ? 4 : 3;
  return {
    id: 'custom-' + [o.cls, asc.id, o.skill, defKey, focus].join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-'), custom: { ...o, def: defKey, focus, asc: asc.id },
    cls: o.cls, asc: asc.id, name: `${asc.d}: ${g.d}`, style: `${t.melee ? 'Nahkampf' : t.minion ? 'Diener' : 'Fernkampf'} · ${TYPES[t.type]}`,
    ease: 2, boss: focus === 'boss' ? 4 : 3, clear: focus === 'clear' || t.area ? 4 : 3, safe: Math.min(5, wild + (focus === 'safe' ? 1 : 0)),
    short: `Eigener Build rund um {${g.n}}: ${DMG_WORD[t.type]}, geschützt durch ${DEF_NAME[defKey]}.`,
    play: [
      g.l > 1 ? `Bis Stufe ${g.l} spielst du mit {${(starter(Math.max(1, g.l - 1)) || g).n}}, danach übernimmt {${g.n}}.` : `{${g.n}} ist von Anfang an dein Hauptangriff.`,
      `Vor Bossen zuerst {${helpers(40)[0] || g.n}} benutzen, dann {${g.n}}.`,
      `Waffe: ${wp.main.map(x => CLASS_DE[x] || x).join(' oder ')}${wp.set2 ? `, im zweiten Waffenset: ${wp.set2.map(x => CLASS_DE[x] || x).join(' oder ')}` : ''}. Rüstung mit ${DEF_NAME[defKey]}.`,
    ],
    tips: [[1, 'Diesen Build hat das Programm berechnet, kein Profi hat ihn gespielt. Teste ihn und passe an, was sich schlecht anfühlt.']],
    w, ascOrder, weapon: wp.main, offhand: wp.off, set2: wp.set2 || [], armour: DEF_ARMOUR[defKey],
    attr: { str: attrs.includes('Strength') ? 1 : 0.3, dex: attrs.includes('Dexterity') ? 1 : 0.3, int: attrs.includes('Intelligence') ? 1 : 0.3 },
    gear: { type: gearType, dmg, skill: new RegExp(skillRe, 'i'), ...DEF_GEAR[defKey], minion: t.minion ? 1 : 0, crit: focus === 'boss' ? 0.5 : 0.1, spirit: t.minion ? 1.4 : 1 },
    phases, end: 'Unterstützungen sind nach Eigenschaften ausgesucht. Das Spiel zeigt beim Einsetzen, ob eine Gemme passt.', src: [],
  };
}

/** "Zenith" -> beste freigeschaltete Stufe der Unterstuetzung fuer dieses Level */
function tier(name, level, gems) {
  const fam = gems.filter(g => g.n === name || (g.k === 'u' && g.n.startsWith(name + ' ') && /^ I{1,3}$/.test(g.n.slice(name.length))));
  return fam.filter(g => g.l <= level).sort((a, b) => a.l - b.l || a.n.length - b.n.length).pop()?.n || null;
}
// Verzeichnis je Baum: Aszendenz-Knoten, Namen und Entfernungen nur einmal suchen
const INDEX = new WeakMap();
function index(tree) {
  if (!INDEX.has(tree.nodes)) {
    const asc = {}, name = new Map(), dist = {};
    for (const k in tree.nodes) { const n = tree.nodes[k], id = +k; if (n.a) { (asc[n.a] = asc[n.a] || []).push(id); const key = n.a + '|' + n.n; if (!name.has(key)) name.set(key, id); } else if (n.t === 'n' && tree.usable(id) && !name.has(n.n)) name.set(n.n, id); }
    INDEX.set(tree.nodes, { asc, name, dist: cls => {
      if (!dist[cls]) { const d = dist[cls] = new Map([[tree.cls(cls).start, 0]]), q = [...d.keys()]; for (const a of q) for (const o of tree.adj.get(a)) if (!d.has(o) && tree.usable(o)) { d.set(o, d.get(a) + 1); q.push(o); } }
      return dist[cls];
    } });
  }
  return INDEX.get(tree.nodes);
}
/** Kurzform aus more.js zu einem vollstaendigen Build. */
function fromSpec(tree, gems, s) {
  const by = new Map(gems.map(g => [g.n, g])), b = generate(tree, gems, { cls: s.cls, asc: s.asc, skill: s.main, def: s.def }), opt = { focus: 'balanced', gem: n => by.get(n) };
  const ix = index(tree), named = (n, asc) => ix.name.get(asc ? asc + '|' + n : n), dist = ix.dist(s.cls);
  const near = (s.p || []).map(n => named(n)).filter(i => i !== undefined && dist.get(i) <= 26).sort((x, y) => dist.get(x) - dist.get(y)), third = Math.ceil(near.length / 3) || 1;
  const w = { ...b.w, ...s.w, topics: s.w?.topics || b.w.topics, def: { ...b.w.def, ...s.w?.def }, cond: { ...b.w.cond, ...s.w?.cond }, expert: [0, 1, 2].map(i => near.slice(i * third, (i + 1) * third)).filter(x => x.length) };
  const phases = [];
  for (const [to, list] of Object.entries(s.k).map(([k, v]) => [+k, v.split(', ')])) {
    const from = phases.length ? phases[phases.length - 1].to + 1 : 1, lv = Math.min(to, from + 9), n = to <= 14 ? 2 : to <= 41 ? 3 : 4;
    phases.push({ to, s: list.map((name, i) => {
      const g = by.get(name); if (!g) throw new Error(`${s.id}: Skill unbekannt: ${name}`);
      if (name === 'Blasphemy') return [name, [s.u[name] || 'Temporal Chains']];
      const own = (s.u[name] || '').split(', ').filter(Boolean).map(x => tier(x, Math.max(lv, Math.min(to, g.l)), gems)).filter(Boolean), more = i < 2 && g.k === 'a' ? pickSupports(g, lv, opt, 5) : HELPER_SUPPORT[name] || [];
      return [name, fit([...new Set([...own, ...more])], g, Math.max(lv, Math.min(to, g.l)), opt, i < 2 ? n : Math.min(n, 3))];
    }) });
  }
  const asc = s.a.map(n => named(n, s.asc)); if (asc.includes(undefined)) throw new Error(`${s.id}: Aszendenz-Knoten unbekannt: ${s.a[asc.indexOf(undefined)]}`);
  const [ease, boss, clear, safe] = s.r;
  return { ...b, id: s.id, custom: undefined, mains: [s.main], name: s.name, style: s.style, kind: s.kind, tier: s.tier, ease, boss, clear, safe, short: s.short, play: s.play, tips: s.tips, end: s.end, w,
    ascOrder: [...new Set([...asc, ...b.ascOrder])], weapon: s.weapon || b.weapon, offhand: s.offhand || b.offhand, set2: s.set2 || b.set2 || [], gear: { ...b.gear, ...s.gear }, phases, src: [['PaceStat (Stand 22.12.2026)', 'https://www.pacestat.com/poe2/builds/' + s.page], 'ninja'] };
}

module.exports = { generate, fromSpec, tier, mainSkills, traits, partners, weaponsFor, DEF_NAME, TYPES };
