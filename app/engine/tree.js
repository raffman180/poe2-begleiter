'use strict';
/*
 * Skilltree-Rechenkern.
 *
 * Jeder Knoten bekommt aus seinen (englischen) Werten eine Punktzahl, die zum
 * Build passt. Danach waechst die Route vom Klassenstart aus: Es wird immer der
 * Weg genommen, der pro ausgegebenem Punkt am meisten bringt. Dadurch ist die
 * Reihenfolge automatisch eine sinnvolle Level-Reihenfolge und immer verbunden.
 */

// Welche Wert-Kategorie steckt in einer Zeile? Erste passende Regel gewinnt.
// [Regex, Kategorie, Wert pro 1 Einheit]
const RULES = [
  [/^\+?(\d+) to any Attribute/, 'attr', 0.2],
  [/^\+?(\d+) to (Strength|Dexterity|Intelligence)( and|$)/, 'attr', 0.2],
  [/(\d+)% increased (Strength|Dexterity|Intelligence|Attributes)/, 'attr', 1],

  // Verteidigung
  [/(\d+)% increased maximum Life/, 'life', 4],
  [/^\+(\d+) to maximum Life/, 'life', 0.12],
  [/(\d+)% increased Life Regeneration|Regenerate ([\d.]+)% of (maximum )?Life/, 'regen', 0.5],
  [/(\d+)% increased Life Recovery from Flasks/, 'flask', 0.35],
  [/(\d+)% increased maximum Energy Shield/, 'es', 0.55],
  [/Energy Shield Recharge/, 'esr', 0.45],
  [/(\d+)% increased (Global )?(Armour, Evasion|Evasion Rating and|Armour and Evasion|Armour and Energy|Armour and maximum)/, 'hybrid', 0.55],
  [/(\d+)% increased Evasion Rating/, 'eva', 0.5],
  [/(\d+)% increased (Global )?Armour( |$)/, 'arm', 0.5],
  [/Deflect/, 'deflect', 0.5],
  [/(\d+)% increased Block chance|to maximum Block|Block chance/, 'block', 0.7],
  [/\+(\d+)% to (all |all maximum )?(Maximum )?Elemental Resistances?|\+(\d+)% to (Maximum )?(Fire|Cold|Lightning|Chaos) Resistance/i, 'res', 0.7],
  [/Slowing Potency of Debuffs on You/, 'slowres', 0.12],
  [/Stun Threshold|Ailment Threshold/, 'threshold', 0.22],
  [/(\d+)% of Damage taken Recouped|Recouped as/, 'recoup', 0.7],
  [/(\d+)% less|(\d+)% of Damage.*taken from Mana/, 'dr', 1],
  [/Leech/, 'leech', 0.5],
  [/Runic Ward/, 'ward', 0.4],

  // Komfort und Ressourcen
  [/(\d+)% increased Movement Speed/, 'move', 2.6],
  [/(\d+)% increased maximum Mana/, 'mana', 1],
  [/(\d+)% increased Mana Regeneration/, 'manareg', 0.4],
  [/Mana Cost Efficiency|Cost Efficiency|reduced (Mana )?Cost/, 'manareg', 0.45],
  [/increased Cooldown Recovery|Cooldown use/, 'cdr', 0.9],
  [/Reservation Efficiency|increased Spirit|to Spirit/, 'spirit', 0.9],
  [/Charm/, 'charm', 0.18],
  [/Flask/, 'flask', 0.15],
  [/Light Radius|Rarity of Items/, 'none', 0],
  [/Weapon Swap Speed/, 'swap', 0.1],

  // Geschwindigkeit, krit
  [/(\d+)% increased Attack Speed|(\d+)% increased Skill Speed|increased Attack and Cast Speed/, 'aspd', 1.6],
  [/(\d+)% increased Cast Speed/, 'cspd', 1.6],
  [/Critical Hit Chance/, 'crit', 0.5],
  [/Critical Damage Bonus|Critical Weakness/, 'critdmg', 0.45],
  [/Accuracy/, 'acc', 0.35],
  [/Penetrates? (\d+)%/, 'pen', 0.9],
  [/Exposure/, 'expo', 0.35],
];

// Themen: kommt eins davon in der Zeile vor, zaehlt der Build-Schwerpunkt.
const TOPICS = {
  trap: /\bTraps?\b|Hazard|Detonat/i,
  impale: /Impale/i,
  shade: /\bShades?\b|Darkness|Stealth|Ambush/i,
  dagger: /Dagger/i, claw: /Claw/i,
  bow: /\bBows?\b|Arrow/i, quiver: /Quiver/i,
  crossbow: /Crossbow|Reload|\bBolt/i, grenade: /Grenade/i,
  spear: /Spear/i, staff: /Quarterstaff|Quarterstaves/i,
  sword: /\bSwords?\b|Stance/i, axe: /\bAxes?\b/i,
  mace: /\bMaces?\b/i, slam: /\bSlam|Aftershock|Fissure/i,
  flail: /Flail/i, shield: /Shield Skill|with Shields|Active Block|Raised|holding a Shield|Shield Bash/i,
  talisman: /Talisman|Shapeshift|Wolf|Bear|Wyvern/i,
  warcry: /Warcr/i, totem: /Totem/i, banner: /Banner|Glory/i, rage: /\bRage\b/i,
  minion: /Minion|Offering|Undead|Skeletal/i, companion: /Companion|Beast/i,
  curse: /Curse|Hex\b/i, mark: /\bMarks?\b|Marked/i, herald: /Herald/i,
  plant: /Plant|Vine|Thorn/i, remnant: /Remnant|Infusion/i,
  poison: /Poison/i, bleed: /Bleed|Aggravat|Rupture/i, ignite: /Ignite|Flammab|Burning/i,
  shock: /Shock|Electrocut/i, freeze: /Freeze|Frozen|Chill|Freez/i,
  dot: /Damage over Time|Decay|Withered/i, stun: /Stun|Daze|Heavy/i, pin: /\bPin|Immobilis/i,
  armourbreak: /Break|Armour Broken|Fully Broken/i,
  area: /Area of Effect|Area Damage|Attack Area/i,
  duration: /Duration/i, charge: /Charges?\b/i, empower: /Empower/i,
  fire: /\bFire\b/i, cold: /\bCold\b/i, lightning: /\bLightning\b/i,
  chaos: /\bChaos\b/i, phys: /\bPhysical\b/i, elemental: /\bElemental\b/i,
  projectile: /Projectile|Pierc|Fork|Chain/i, melee: /\bMelee\b|\bStrikes?\b/i,
  spell: /\bSpells?\b|\bCast\b/i, attack: /\bAttacks?\b/i,
  twohand: /Two Handed|Two-Handed/i, dual: /Dual Wield/i, onehand: /One Handed|One-Handed/i,
  unarmed: /Unarmed/i,
};

// Bedingungen: wie oft gilt der Bonus wirklich? (Faktor, per w.cond ueberschreibbar)
const CONDITIONS = [
  ['minionstat', /^(Your )?(Minions?|Companions?|Totems?|Shades?|Offerings?|Allies|Undead)\b.*\b(have|deal|gain|take|Regenerate|are|Revive)\b|Allies in your Presence|Presence Area/i, 0],
  ['surrounded', /Surrounded/i, 0.2],
  ['lowlife', /on Low (Life|Mana|Energy Shield)|no Life Flask uses/i, 0.15],
  ['critcond', /dealt a (Critical|Crit)|Critical Hits? Recently|when you.*Critical/i, 0],
  ['sprint', /Sprint/i, 0.15],
  ['roll', /Dodge Roll/i, 0.25],
  ['meta', /Meta Skill|Triggered a Skill|Invocat|Energy Generat/i, 0],
  ['combo', /Combo\b/i, 0],
  ['channel', /Channelling/i, 0],
  ['boosted', /Ancestral|Boosted/i, 0],
  ['blind', /Blind/i, 0.15],
  ['lifecost', /cost Life|Life Cost/i, 0],
  ['parry', /Parr(y|ied)/i, 0],
  ['lightradius', /Light Radius/i, 0],
  ['fulllife', /on Full Life/i, 0.45],
  ['recent', /Recently|if you.?ve|if you have/i, 0.6],
  ['rarecond', /against (Rare|Unique|Rare and Unique)/i, 0.6],
];

// Diese Themen sind an Ausruestung/Mechanik gebunden: ohne Fokus darauf wertlos.
const HARD = new Set(['trap', 'impale', 'shade', 'dagger', 'claw', 'bow', 'quiver', 'crossbow', 'grenade', 'spear',
  'staff', 'sword', 'axe', 'mace', 'slam', 'flail', 'shield', 'talisman', 'warcry', 'totem', 'banner', 'rage', 'minion',
  'companion', 'curse', 'mark', 'herald', 'plant', 'remnant', 'poison', 'bleed', 'ignite', 'shock', 'freeze', 'dot',
  'spell', 'attack', 'projectile', 'melee', 'fire', 'cold', 'lightning', 'chaos', 'phys', 'elemental', 'twohand', 'dual',
  'onehand', 'unarmed', 'pin', 'armourbreak', 'charge', 'empower', 'stun']);

// Nachteile, die man als Anfaenger nicht aus Versehen nehmen soll.
const BAD = /(\d+)% (reduced|less) (maximum Life|maximum Mana|Attack Speed|Cast Speed|Movement Speed|Damage\b|Skill Speed|Evasion|Armour|maximum Energy Shield)|Deal no|cannot |Lose \d|Take \d+% (increased|more)/i;

const DEFAULT_DEF = {
  life: 1, regen: 0.5, flask: 0.5, es: 0.2, esr: 0.1, hybrid: 0.4, eva: 0.2, arm: 0.2, deflect: 0.2, block: 0,
  res: 1, slowres: 0.4, threshold: 0.4, recoup: 0.5, dr: 0.6, leech: 0.4, ward: 0.2, move: 1, mana: 0.35, manareg: 0.5,
  cdr: 0.4, spirit: 0.6, charm: 0.3, attr: 0.6, aspd: 0, cspd: 0, crit: 0, critdmg: 0, acc: 0.2, pen: 0.4, expo: 0.3, swap: 0, none: 0,
};

const SHARED_CAT = new Set(['aspd', 'cspd', 'crit', 'critdmg', 'acc', 'pen', 'expo', 'cdr']);

function topicsOf(line) {
  const out = [];
  for (const k in TOPICS) if (TOPICS[k].test(line)) out.push(k);
  return out;
}

function firstNumber(line) {
  const m = line.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

/** Punktzahl einer einzelnen Wertzeile fuer ein Gewichtsprofil. */
function scoreLine(line, w) {
  const topics = topicsOf(line);
  const focus = w.topics || {};
  let cat = null, unit = 0;
  for (const [re, c, u] of RULES) if (re.test(line)) { cat = c; unit = u; break; }

  // Themenfaktor: Das am schlechtesten passende "harte" Thema entscheidet.
  let factor = 1, hard = 0;
  for (const t of topics) {
    if (!HARD.has(t)) continue;
    // "Attack Damage" + "Projectile" usw.: jedes Thema muss zum Build passen
    const f = focus[t] ?? 0;
    factor = hard ? Math.min(factor, f) : f;
    hard++;
  }
  const n = Math.min(firstNumber(line), 60);
  const neg = BAD.test(line) ? -1 : 1;
  let cond = 1;
  for (const [key, re, f] of CONDITIONS) if (re.test(line)) cond = Math.min(cond, (w.cond && w.cond[key]) ?? f);
  if (cond === 0) return 0;

  if (cat && !SHARED_CAT.has(cat)) {
    const dw = (w.def && w.def[cat] !== undefined) ? w.def[cat] : DEFAULT_DEF[cat] ?? 0;
    // Verteidigung mit unpassendem Thema ("mit einem Bogen" ...) kaum werten
    return neg * unit * (n || 6) * dw * cond * (hard && factor < 0.3 ? 0.35 : 1);
  }
  if (cat) {
    const dw = (w.def && w.def[cat] !== undefined) ? w.def[cat] : DEFAULT_DEF[cat] ?? 0;
    return neg * unit * (n || 6) * dw * cond * (hard ? factor : 1);
  }
  if (/Damage|Magnitude|Effect|Buildup|chance|Duration|Area|Projectile|additional|maximum/i.test(line)) {
    const base = hard ? factor : (w.generic ?? 0.6);
    let u = 0.8;
    if (/Area of Effect/.test(line)) u = 0.7 * (focus.area ?? 0.4) / Math.max(0.01, hard ? 1 : (w.generic ?? 0.6));
    else if (/Duration/.test(line)) u = 0.35;
    else if (/additional|\+1 to/i.test(line)) return neg * 14 * base * cond;
    else if (/Buildup|chance/i.test(line)) u = 0.5;
    return neg * u * (n || 8) * base * cond;
  }
  return neg * 2.5 * (hard ? factor : 0.25) * cond;
}

class Tree {
  constructor(data) {
    this.data = data;
    this.nodes = data.nodes;
    this.adj = new Map();
    for (const id in this.nodes) this.adj.set(+id, new Set());
    for (const id in this.nodes) for (const o of this.nodes[id].o) {
      if (!this.nodes[o]) continue;
      this.adj.get(+id).add(o); this.adj.get(o).add(+id);
    }
  }

  cls(name) { return this.data.classes.find(c => c.n === name); }

  /** Knoten so, wie ihn die Klasse sieht (Klassen haben am Start eigene Varianten). */
  view(id, cls) {
    const base = this.nodes[id];
    const ov = cls && cls.ov[id] && this.data.ov[cls.ov[id]];
    return ov ? { ...base, n: ov.n, d: ov.d, e: ov.e, g: ov.g, i: ov.i, s: base.s } : base;
  }

  usable(id) {
    const n = this.nodes[id];
    return n && !n.a && !n.l && !n.gr && n.t !== 'start' && n.t !== 'astart';
  }

  scoreNode(id, cls, w) {
    const n = this.view(id, cls);
    const phase = (w.expert || []).findIndex(p => p.includes(id));
    const bonus = phase < 0 ? 0 : Math.max(16, 58 - phase * 11);
    if (n.t === 'k') return bonus ? bonus + 12 : 0;
    if (n.t === 'j') return w.jewel ?? 6;
    if (n.t === 'a') return 0.6;
    let s = 0;
    for (const line of n.e) s += scoreLine(line, w);
    if ((w.avoid || []).includes(id)) return -50;
    return bonus ? Math.max(s, 0) + bonus : s;
  }

  /**
   * Berechnet die Route.
   * opts: { cls, weights, points, taken: [ids], fix: [ids] } -> { order:[ids], fixed, disconnected }
   * fix = von Hand geplante Reihenfolge: kommt direkt nach taken, erst danach wird gerechnet.
   */
  plan({ cls: clsName, weights: w, points = 123, taken = [], fix = [] }) {
    const cls = this.cls(clsName);
    const start = cls.start;
    const val = new Map();
    for (const id of this.adj.keys()) if (this.usable(id)) val.set(id, this.scoreNode(id, cls, w));

    const own = new Set([start]);
    const order = [];
    const add = id => { if (!own.has(id)) { own.add(id); order.push(id); } };
    // Bereits verteilte Punkte uebernehmen (nur was wirklich verbunden ist)
    let left = taken.filter(id => this.usable(id));
    for (let moved = true; moved && left.length;) {
      moved = false;
      left = left.filter(id => {
        if ([...this.adj.get(id)].some(o => own.has(o))) { add(id); moved = true; return false; }
        return true;
      });
    }
    const fixed = order.length;
    // Fester Plan: immer der frueheste Punkt, der schon verbunden ist
    const plan = fix.filter(id => this.usable(id) && !own.has(id));
    while (order.length < points) {
      const i = plan.findIndex(id => [...this.adj.get(id)].some(o => own.has(o)));
      if (i < 0) break;
      add(plan.splice(i, 1)[0]);
    }
    const keep = order.length;

    while (order.length < points) {
      const step = this.bestStep(own, val, points - order.length, w, order.length);
      if (!step) break;
      for (const id of step) add(id);
    }
    this.improve(own, order, val, start, keep, points, w);
    return { order: this.reorder(order, start, val, keep), fixed, disconnected: left };
  }

  /** Dijkstra ueber Punktkosten; bewertet jeden erreichbaren Knoten nach Nutzen pro Punkt. */
  bestStep(own, val, budget, w, spent) {
    const maxLen = Math.min(budget, spent < 25 ? 8 : 14);
    const dist = new Map(), gain = new Map(), prev = new Map();
    const buckets = [[]];
    for (const id of own) { dist.set(id, 0); gain.set(id, 0); buckets[0].push(id); }
    for (let d = 0; d < maxLen; d++) {
      const next = new Map();
      for (const a of buckets[d] || []) for (const b of this.adj.get(a)) {
        if (own.has(b) || !val.has(b) || dist.has(b)) continue;
        const g = gain.get(a) + Math.max(val.get(b), -8);
        const cur = next.get(b);
        if (cur === undefined || g > cur.g) next.set(b, { g, a });
      }
      buckets[d + 1] = [];
      for (const [b, { g, a }] of next) { dist.set(b, d + 1); gain.set(b, g); prev.set(b, a); buckets[d + 1].push(b); }
    }
    let best = null, bestRate = 0;
    for (const [id, d] of dist) {
      if (!d) continue;
      const t = this.nodes[id].t;
      if (t === 'a') continue;                 // Attributsknoten sind nur Wegpunkte
      const far = d > 1 ? 1 - 0.012 * d : 1;   // kurze Wege leicht bevorzugen
      const rate = gain.get(id) / d * far;
      if (rate > bestRate) { bestRate = rate; best = id; }
    }
    if (best === null || bestRate < 0.35) return null;
    const path = [];
    for (let c = best; !own.has(c); c = prev.get(c)) path.push(c);
    return path.reverse();
  }

  /** Tauscht schwache Endknoten gegen bessere Alternativen, bis nichts mehr hilft. */
  improve(own, order, val, start, fixed, points, w) {
    for (let round = 0; round < 40; round++) {
      let worst = null, worstRate = Infinity;
      for (let i = fixed; i < order.length; i++) {
        const branch = this.leafBranch(order[i], own, start, order, fixed);
        if (!branch) continue;
        const v = branch.reduce((s, id) => s + val.get(id), 0) / branch.length;
        if (v < worstRate) { worstRate = v; worst = branch; }
      }
      if (!worst) return;
      const without = new Set(own);
      for (const id of worst) without.delete(id);
      const removed = worst.reduce((s, id) => s + val.get(id), 0);
      const add = [];
      while (add.length < worst.length) {
        const st = this.bestStep(without, val, worst.length - add.length, w, 99);
        if (!st) break;
        for (const id of st) { without.add(id); add.push(id); }
      }
      const gained = add.reduce((s, id) => s + val.get(id), 0);
      if (gained <= removed + 0.5) return;
      for (const id of worst) { own.delete(id); order.splice(order.indexOf(id), 1); }
      for (const id of add) { own.add(id); order.push(id); }
    }
  }

  /** Ast ab einem Blatt zurueck bis zur naechsten Verzweigung bzw. zum naechsten starken Knoten. */
  leafBranch(leaf, own, start, order, fixed) {
    const deg = id => [...this.adj.get(id)].filter(o => own.has(o)).length;
    if (deg(leaf) !== 1) return null;
    const fix = new Set(order.slice(0, fixed));
    const out = [leaf];
    let cur = leaf, from = null;
    for (;;) {
      const nx = [...this.adj.get(cur)].find(o => own.has(o) && o !== from);
      if (nx === undefined || nx === start || fix.has(nx) || deg(nx) !== 2 || this.nodes[nx].t === 'n') break;
      out.push(nx); from = cur; cur = nx;
    }
    return out;
  }

  /** Sortiert die fertige Auswahl neu: erst was pro Punkt am meisten bringt, immer verbunden. */
  reorder(order, start, val, fixed) {
    const want = new Set(order.slice(fixed));
    const own = new Set([start, ...order.slice(0, fixed)]);
    const out = order.slice(0, fixed);
    while (want.size) {
      const dist = new Map(), gain = new Map(), prev = new Map(), q = [];
      for (const id of own) { dist.set(id, 0); gain.set(id, 0); q.push(id); }
      let best = null, rate = -Infinity;
      for (let i = 0; i < q.length; i++) {
        const a = q[i];
        for (const b of this.adj.get(a)) {
          if (!want.has(b) || dist.has(b)) continue;
          dist.set(b, dist.get(a) + 1); gain.set(b, gain.get(a) + val.get(b)); prev.set(b, a); q.push(b);
          const r = gain.get(b) / dist.get(b);
          if (this.nodes[b].t !== 'a' && r > rate) { rate = r; best = b; }
        }
      }
      if (best === null) { // nur noch Attributsknoten uebrig
        const rest = [...want].filter(id => dist.has(id));
        if (!rest.length) break;
        best = rest[0];
      }
      const path = [];
      for (let c = best; !own.has(c); c = prev.get(c)) path.push(c);
      for (const id of path.reverse()) { own.add(id); want.delete(id); out.push(id); }
    }
    return out;
  }

  /** Prueft, ob eine Reihenfolge Schritt fuer Schritt im Spiel klickbar ist. */
  validate(clsName, order) {
    const own = new Set([this.cls(clsName).start]);
    for (const [i, id] of order.entries()) {
      if (!this.usable(id)) return { ok: false, at: i, id, why: 'nicht nutzbar' };
      if (own.has(id)) return { ok: false, at: i, id, why: 'doppelt' };
      if (![...this.adj.get(id)].some(o => own.has(o))) return { ok: false, at: i, id, why: 'nicht verbunden' };
      own.add(id);
    }
    return { ok: true };
  }

  /** Aszendenz: kuerzester Weg zu den gewuenschten Bedeutenden in der vorgegebenen Reihenfolge. */
  planAscendancy(ascId, wanted, points = 8) {
    const start = +Object.keys(this.nodes).find(id => this.nodes[id].a === ascId && this.nodes[id].t === 'astart');
    const own = new Set([start]), order = [];
    for (const goal of wanted) {
      const prev = new Map([...own].map(id => [id, null])), q = [...own];
      for (let i = 0; i < q.length && !prev.has(goal); i++) for (const b of this.adj.get(q[i])) {
        if (prev.has(b) || this.nodes[b].a !== ascId || this.nodes[b].l) continue;
        prev.set(b, q[i]); q.push(b);
      }
      if (!prev.has(goal)) continue;
      const path = [];
      for (let c = goal; c !== null && !own.has(c); c = prev.get(c)) path.push(c);
      if (order.length + path.filter(id => !this.nodes[id].gr).length > points) continue; // gr = Gratis-Knoten der Aszendenz
      for (const id of path.reverse()) { own.add(id); if (!this.nodes[id].gr) order.push(id); }
    }
    return order;
  }
}

module.exports = { Tree, scoreLine, topicsOf, DEFAULT_DEF, TOPICS };
