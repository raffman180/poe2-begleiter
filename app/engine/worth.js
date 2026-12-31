'use strict';
/*
 * Wirkungs-Modell: Wie viel staerker macht dich ein Wert?
 *
 * Jeder Wert wird in Prozent umgerechnet, getrennt nach
 *   d  mehr Schaden (0.10 = 10 %)
 *   s  mehr Ueberleben in Prozent (Leben, Widerstaende, Verteidigung)
 *   u  Nutzen in vergleichbaren Punkten (Tempo, Wille, Mana, Seltenheit)
 *
 * Die Zahlen kommen aus den Spieldaten (Path of Building fuer PoE2 1.0):
 * 12 Leben je Stufe, 2 Leben je Staerke, Schaden je Fertigkeitsstufe,
 * Schaden der Monster, Grundwerte aller Waffen und Ruestungen.
 */

const lerp = (tab, x) => {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [a, p] = tab[i - 1], [b, q] = tab[i]; return p + (q - p) * (x - a) / (b - a); }
  return tab[tab.length - 1][1];
};
// "Erhoehter Schaden" in Prozent, den man auf dieser Stufe aus dem Skilltree schon hat. Je mehr, desto weniger bringt noch mehr davon.
const INC = {
  attack: [[1, 5], [10, 25], [20, 55], [30, 125], [45, 200], [60, 265], [80, 340], [95, 390]],
  spell: [[1, 5], [10, 28], [20, 90], [30, 135], [45, 175], [60, 215], [80, 290], [95, 335]],
  minion: [[1, 5], [10, 20], [20, 35], [30, 70], [45, 90], [60, 120], [80, 190], [95, 250]],
};
// Schaden, den eine zusaetzliche Fertigkeitsstufe bringt (Mitte ueber alle Skills, nach Charakterstufe)
const GROW = {
  attack: [[1, 0.1], [6, 0.092], [18, 0.074], [31, 0.055], [90, 0.052]],
  spell: [[1, 0.32], [6, 0.3], [18, 0.215], [31, 0.175], [46, 0.162], [64, 0.149], [78, 0.145], [90, 0.141]],
  minion: [[1, 0.36], [6, 0.35], [18, 0.235], [31, 0.187], [46, 0.161], [64, 0.145], [78, 0.135], [90, 0.127]],
};
// So viel mehr als die nackte Grundwaffe macht eine uebliche getragene Waffe (Mitte der gewuerfelten seltenen Waffen)
const WORN = [[1, 1.1], [10, 1.4], [20, 1.6], [40, 2], [60, 2.3], [80, 3]];
const SHARE = { phys: 0.42, fire: 0.16, cold: 0.13, light: 0.17, chaos: 0.12 }; // woher der Schaden der Gegner kommt
const PHYS_TAKEN = 0.8, CAP = 75;
const TYPE = { Physical: 'phys', Fire: 'fire', Cold: 'cold', Lightning: 'lightning', Chaos: 'chaos' };
const ELE = new Set(['fire', 'cold', 'lightning', 'elemental']);
const RES = { Fire: 'fire', Cold: 'cold', Lightning: 'light', Chaos: 'chaosres' };
const LOCAL = new Set(['physp', 'flatw', 'aspd', 'critw']); // steckt bei Waffen schon in Schaden, Tempo und Krit
const WEAPON_WORDS = [['Bow', /Bows?\b/, ['Bow']], ['Crossbow', /Crossbows?/, ['Crossbow']], ['Dagger', /Daggers?/, ['Dagger']], ['Mace', /Maces?/, ['One Hand Mace', 'Two Hand Mace']], ['Quarterstaff', /Quarterstaves|Quarterstaff/, ['Quarterstaff']],
  ['Spear', /Spears?/, ['Spear']], ['Sword', /Swords?/, ['One Hand Sword', 'Two Hand Sword']], ['Axe', /Axes?/, ['One Hand Axe', 'Two Hand Axe']], ['Claw', /Claws?/, ['Claw']], ['Flail', /Flails?/, ['Flail']], ['Trap', /Traps?|Hazards?/, ['Trap']]];

/** Diese Werte sind gut, wenn sie sinken. */
const LOWER = /Charges used|Charges per use|Attribute Requirements|uration (of [\w ]+ )?on you|Poison Duration on|Slowing Potency|Movement Speed Penalty|[Dd]amage taken\b(?!.*Recouped)|Mana Cost\b(?! Efficiency)/i;
/** "10% reduced X" ist dasselbe wie "-10% increased X". Liefert den Wert so, dass positiv immer gut ist. */
const goodValue = (ref, v) => { const x = /\b(reduced|less|slower)\b/.test(ref || '') ? -v : v; return LOWER.test(ref || '') ? -x : x; };

class Worth {
  constructor(items) { this.items = items; this.cache = new Map(); }

  memo(key, f) {
    if (this.cache.has(key)) return this.cache.get(key);
    if (this.cache.size > 4000) this.cache.clear();
    const v = f(); this.cache.set(key, v); return v;
  }

  /** Beste normale Grundwerte je Platz auf dieser Stufe. */
  defTotal(kind, level) {
    return this.memo(`d${kind}${level}`, () => {
      const ix = { arm: 0, eva: 1, es: 2 }[kind]; let sum = 0;
      for (const c of ['Body Armour', 'Helmet', 'Gloves', 'Boots']) {
        let best = 0; for (const b of this.items.bases) if (b.c === c && b.a && b.l <= level && !RUNE(b)) best = Math.max(best, b.a[ix]);
        sum += best;
      }
      return Math.max(kind === 'es' ? 12 : 30, sum * 1.6);
    });
  }
  /** Staerkste normale Grundwaffe dieser Art. */
  weaponBase(cls, level) {
    return this.memo(`w${cls}${level}`, () => {
      let top = 0, base = null;
      for (const b of this.items.bases) if (b.c === cls && b.w && b.l <= level && !RUNE(b)) { const v = baseHit(b) * b.w[2] * (1 + b.w[3] / 100); if (v > top) { top = v; base = b; } }
      return base || this.items.bases.find(b => b.c === cls && b.w) || null;
    });
  }

  /**
   * Ausgangslage: ein typischer Charakter dieser Stufe mit diesem Build.
   * me (optional) sind die echten Werte des Charakters (siehe Core.me) und ersetzen die typischen.
   */
  base(level, build, me = null) {
    const L = Math.max(1, Math.min(level, 90)), g = build.gear;
    const make = () => {
      const minion = (g.minion || 0) >= 0.6, type = minion ? 'minion' : g.type, late = Math.min(1, L / 60), crit = g.crit || 0;
      const incLife = 0.002 * L, flat = 16 + 12 * L + 2 * (8 + 0.45 * L) + 2 * L + 0.06 * L * L;
      const es = this.defTotal('es', L) * (1 + (g.es || 0) * 1.6 * late) * (g.es || 0);
      const w = this.weaponBase((build.weapon || [])[0], L), hit = w?.w ? baseHit(w) * lerp(WORN, L) : 6 + L * 0.9;
      const wc = w?.w ? w.w[3] : 9;
      return { L, type, minion, attack: g.type === 'attack', g, build, incLife, flat, pool: flat * (1 + incLife) + es, es, incEs: (g.es || 0) * 1.6 * late,
        inc: lerp(INC[type], L) / 100, as: 0.03 + 0.17 * late, grow: lerp(GROW[type], L), hit, crit0: (g.type === 'attack' ? wc : 9) / 100, incCrit: 0.2 + 1.5 * crit * late, cb: 1 + 0.6 * crit * late,
        mana: 34 + 4 * L + 0.02 * L * L + 1.5 * L, acc: 40 + 10 * L, res: null, r0: L < 30 ? 0.35 : L < 60 ? 0.45 : 0.55, need: 10 + 0.35 * L };
    };
    const key = `b${L}|${build.id}`, B = build.id ? this.memo(key, make) : make();
    if (!me) return B;
    const o = { ...B }; if (B.attack) for (const k of ['hit', 'crit0']) if (me[k]) o[k] = me[k];
    if (me.life) { o.flat = me.life; o.incLife = me.incLife || 0; o.pool = Math.max(B.pool * 0.6, o.flat * (1 + o.incLife) + (me.es || 0)); }
    if (me.res) o.res = me.res;
    return o;
  }

  /** Wert von x Prozent Widerstand. Mit echten Werten zaehlt nur, was bis 75 % noch fehlt. */
  resist(B, el, x) {
    const sh = SHARE[el === 'chaosres' ? 'chaos' : el], r = el === 'chaosres' ? 0.1 : B.r0, sum = SHARE.phys * PHYS_TAKEN + (SHARE.fire + SHARE.cold + SHARE.light) * (1 - B.r0) + SHARE.chaos * 0.9;
    const one = 100 * sh * 0.01 / sum * (el === 'chaosres' ? 1 : 1.25);
    if (!B.res) return x * one;
    // Je niedriger der eigene Widerstand, desto wichtiger. Ueber 75 % bleibt nur ein kleiner Vorrat fuer den naechsten Akt.
    const at = t => { // Stammfunktion des Werts von 1 % an der Stelle t
      const lo = Math.min(t, CAP), mid = r * 100, k = 0.6; // unter dem Ueblichen mehr wert, darueber weniger
      const f = y => (1 + k * mid / 100) * y - k * y * y / 200; // Ableitung: 1 + k * (mid - y) / 100
      return f(lo) + Math.max(0, t - CAP) * 0.1;
    };
    return (at(B.res[el] + x) - at(B.res[el])) * one;
  }

  /** Passt eine "Stufe aller ...-Fertigkeiten" zum Build? */
  skillFit(ref, B) {
    const g = B.g, what = (ref.match(/^# to Level of (?:all )?(.*?) ?Skills?$/) || [])[1];
    if (what === undefined) return 0;
    const w = what.trim(); if (!w) return 1;
    if (/Minion/.test(w)) return g.minion || 0;
    if (B.minion) return 0;
    const el = (w.match(/Physical|Fire|Cold|Lightning|Chaos/) || [])[0];
    if (/Spell/.test(w) || el) {
      if (B.attack && !g.skill?.test(w)) return 0;
      if (B.attack && /Spell/.test(w)) return 0;
      if (!el) return 1;
      const i = g.dmg.indexOf(TYPE[el]); return i === 0 ? 1 : i > 0 ? 0.35 : 0;
    }
    return B.attack && g.skill?.test(w) ? 1 : 0;
  }
  /** Anteil am eigenen Schaden, den diese Schadensart hat. */
  share(t, B) {
    const d = B.g.dmg, i = d.indexOf(t);
    if (i === 0) return 0.75;
    if (t === 'elemental') return ELE.has(d[0]) ? 0.8 : 0.25;
    if (ELE.has(t) && d[0] === 'elemental') return 0.4;
    return i > 0 ? 0.2 : 0.05;
  }

  /** Wirkung eines Werts. x ist schon so gedreht, dass positiv gut ist. */
  one(cat, ref, x, B, it) {
    const g = B.g, o = { d: 0, s: 0, u: 0 }, p = x / 100, inc = 1 + B.inc, own = !B.minion, spell = own && !B.attack, atk = own && B.attack, need = a => x / B.need * 3 * ((B.build.attr || {})[a] || 0.2);
    ref = ref || '';
    const el = (ref.match(/\b(Physical|Fire|Cold|Lightning|Chaos)\b/) || [])[0], t = TYPE[el];
    const life = 100 * (1 + B.incLife) / B.pool, critC = Math.min(1, B.crit0 * (1 + B.incCrit)), critF = 1 + critC * B.cb;
    switch (cat) {
      case 'life': o.s = x * life * 1.1; break;
      case 'lifep': o.s = p * B.flat / B.pool * 110; break;
      case 'str': o.s = 2 * x * life * 1.1; o.u = need('str'); break;
      case 'dex': o.d = atk ? Math.min(0.02, 5 * x / B.acc * 0.06) : 0; o.u = need('dex'); break;
      case 'int': o.u = need('int') + 200 * x / B.mana * (spell ? 0.12 : 0.05); break;
      case 'allattr': for (const c of ['str', 'dex', 'int']) add(o, this.one(c, ref, x, B, it)); break;
      case 'mana': o.u = 100 * x / B.mana * (atk ? 0.05 : 0.12); break;
      case 'manap': o.u = x * (atk ? 0.05 : 0.12); break;
      case 'manareg': case 'manaeff': o.u = x * (atk ? 0.03 : 0.08); break;
      case 'regen': o.s = x * life * 2.5; break;
      case 'regenp': o.s = x * 0.05; break;
      case 'ms': o.u = x * 0.75; break;
      case 'spirit': o.u = x * 0.35 * (g.spirit || 1); break;
      case 'rarity': o.u = x * 0.18; break;
      case 'fire': case 'cold': case 'light': case 'chaosres': o.s = this.resist(B, cat, x); break;
      case 'allres': for (const c of ['fire', 'cold', 'light']) o.s += this.resist(B, c, x); break;
      case 'twores': for (const k in RES) if (ref.includes(k)) o.s += this.resist(B, RES[k], x); break;
      case 'maxres': o.s = x * (/all/.test(ref) ? 2.4 : 0.8); break;
      case 'defp': case 'deff': case 'esp': { // nur auf Schmuck und Guerteln, sonst steckt es in der Verteidigung
        if (/Equipped/.test(ref)) { o.s = x * 0.08; break; } // nur ein Teil der Verteidigung
        const flat = cat === 'deff', kinds = [['arm', /Armour/], ['eva', /Evasion/], ['es', /Energy Shield/]].filter(([, re]) => re.test(ref));
        for (const [k] of kinds) o.s += flat ? this.guard(k, x, B) : k === 'es' ? p * B.es / B.pool * 100 / (1 + B.incEs) : 26 * p * (g[k] || 0) / 3;
        break;
      }
      case 'ward': o.s = 60 * x / B.pool; break;
      case 'armele': o.s = x * 0.16 * Math.max(0.15, g.arm || 0); break;
      case 'deflect': o.s = x * 0.2 * Math.max(0.15, g.eva || 0); break;
      case 'esrech': o.s = x * 0.08 * (g.es || 0); break;
      case 'physred': o.s = x * 0.7; break;
      case 'block': o.s = x * 0.1; break;
      case 'stun': o.s = 8 * x / B.pool; break;
      case 'stunp': o.s = x * 0.02; break;
      case 'recoup': o.s = x * (/Mana/.test(ref) ? 0.05 : 0.2); break;
      case 'manatake': o.s = x * 0.6; break;
      case 'ailres': o.s = x * 0.03; break;
      case 'thorns': o.u = Math.min(3, x * 0.03); break;
      case 'gainkill': { const mana = /Mana/.test(ref), hit = /Hit/.test(ref); o.s = /%/.test(ref) ? x * 0.6 : x * (hit ? 1.5 : 0.25) * 100 / (mana ? B.mana * 4 : B.pool); break; }
      case 'leech': o.s = atk ? x * (/Mana/.test(ref) ? 0.15 : 0.5) : 0; break;
      // ---- Schaden
      case 'flata': o.d = atk ? x / B.hit * (g.dmg[0] === t ? 1 : g.dmg.includes(t) ? 0.85 : 0.7) : 0; break;
      case 'aspd': o.d = atk ? p / (1 + B.as) : 0; break;
      case 'cspd': o.d = spell ? p / (1 + B.as) : 0; break;
      case 'skill': { const f = this.skillFit(ref, B); o.d = x > 0 ? Math.pow(1 + B.grow, x * f) - 1 : x * f * B.grow; if (B.minion && f) o.s = x * f * 2; break; }
      case 'crit': case 'critw': if (own && !(/Spell/.test(ref) && atk) && !(/Attack/.test(ref) && spell)) o.d = Math.min(1 - critC, cat === 'critw' ? p * (1 + B.incCrit) : B.crit0 * p) * B.cb / critF; break;
      case 'critdmg': if (own && !(/Spell/.test(ref) && atk) && !(/Attack/.test(ref) && spell)) o.d = critC * p / critF; break;
      case 'edwa': o.d = atk ? p * this.share('elemental', B) / inc : 0; break;
      case 'eledmg': o.d = own ? p * this.share('elemental', B) / inc : 0; break;
      case 'spellmore': o.d = spell ? p : 0; break;
      case 'spelldmg': o.d = spell ? p * (el ? this.share(t, B) : 1) / inc : 0; break;
      case 'typedmg': o.d = own ? p * this.share(t, B) / inc : 0; break;
      case 'dmg': o.d = this.general(ref, p, B) / inc; break;
      case 'pen': o.d = own ? p * this.share(t, B) * 0.8 : 0; break;
      case 'trapdmg': o.d = B.build.weapon?.includes('Trap') ? p / inc : 0; break;
      case 'bowdmg': o.d = B.build.weapon?.includes('Bow') ? p / inc : 0; break;
      case 'gain': o.d = own ? p * 0.9 * (/of (Physical|Elemental) Damage/.test(ref) ? this.share(/of Physical/.test(ref) ? 'phys' : 'elemental', B) : 1) : 0; break;
      case 'acc': o.d = atk ? Math.min(0.05, 0.06 * x / B.acc) : 0; break;
      case 'accp': o.d = atk ? Math.min(0.03, p * 0.06) : 0; break;
      case 'ailmag': o.d = own ? p * (g.dmg.includes('chaos') || /Ailment/.test(ref) ? 0.2 : 0.08) : 0; break;
      case 'buildup': o.d = p * 0.05; break;
      case 'debuff': o.d = spell || g.dmg[0] === 'chaos' ? p * 0.12 : p * 0.03; break;
      case 'projx': { // zusaetzliche Geschosse, Risse und Nachbeben: als Zahl oder als Chance
        const who = /Bow/.test(ref) ? +!!B.build.weapon?.includes('Bow') : /Spell/.test(ref) ? +spell : /Fissure|Slam/.test(ref) ? +(atk && !!g.skill?.test('Melee')) : +atk;
        o.d = (/%/.test(ref) ? p * (/Slam/.test(ref) ? 0.6 : 0.35) : 0.12 * Math.max(1, x)) * who; break;
      }
      case 'projspd': o.d = p * 0.05; break;
      case 'cdr': o.d = p * 0.15; break;
      case 'aoe': o.d = p * 0.15; break;
      case 'charge': o.d = p * 0.08; break;
      case 'limit': o.d = 0.06 * x; break;
      case 'minion': {
        const m = g.minion || 0; if (!m) break;
        if (/Command/.test(ref)) o.d = p * 0.25 / inc * m; else if (/Damage/.test(ref) && !/Critical/.test(ref)) o.d = p / inc * m; else if (/Life|Revive|Resist/.test(ref)) o.s = x * 0.2 * m; else if (/Speed/.test(ref)) o.d = p * (/Attack|Cast/.test(ref) ? 0.9 : 0.1) * m; else o.d = p * 0.08 * m;
        break;
      }
      case 'ally': { // Zepter: staerkt Diener und Mitspieler in der Naehe
        const m = Math.max(0.1, g.minion || 0);
        if (/^Allies in your Presence deal # to #/.test(ref)) o.d = x / (1.2 * B.L + 5) * 0.5 * m; else if (/increased Damage/.test(ref)) o.d = p / inc * m; else if (/Attack Speed|Cast Speed/.test(ref)) o.d = p * 0.6 * m; else if (/Critical/.test(ref)) o.d = p * 0.08 * m; else if (/Resist/.test(ref)) o.s = x * 0.12 * m; else o.s = Math.min(2, x * 0.1) * m;
        break;
      }
      case 'flask': o.u = /per Second/i.test(ref) ? x * 8 : /Charm/.test(ref) ? x * 0.03 : /Recover/i.test(ref) ? x * 0.06 : /Slot/.test(ref) ? x * 4 : x * 0.05; break;
      case 'lightradius': break;
      case 'attrreq': o.u = x * 0.02; break;
      default: o.u = Math.max(-1, Math.min(1, /%/.test(ref) ? x * 0.02 : 0.4 * Math.sign(x || 0)));
    }
    return o;
  }

  /** "Erhoehter Schaden" mit Bedingung: mit Dolchen, im Nahkampf, gegen seltene Gegner ... */
  general(ref, p, B) {
    const g = B.g, w = B.build.weapon || [];
    if (B.minion) return 0;
    for (const [, re, list] of WEAPON_WORDS) if (re.test(ref)) return list.some(c => w.includes(c)) ? p : 0;
    if (/Attack Damage|Melee|Projectile/.test(ref) && !B.attack) return /Projectile/.test(ref) ? p * 0.5 : 0;
    if (/Melee/.test(ref)) return g.skill?.test('Melee') ? p : 0;
    if (/Projectile/.test(ref)) return g.skill?.test('Projectile') ? p : p * 0.1;
    if (/Totem|Herald|Banner|Warcr|Empowered|Triggered|Shapeshift|Plant|Fragment|Companion|Parry|Ambush/.test(ref)) return p * 0.2;
    return /\b(if|while|during|against|when|per|with)\b/.test(ref) ? p * 0.5 : p;
  }

  /** Verteidigung aus Ruestung, Ausweichen oder Energieschild. */
  guard(kind, x, B) {
    const total = this.defTotal(kind, B.L), fit = B.g[kind] || 0;
    if (kind === 'es') return Math.max(26 * x / total * fit, 60 * x / B.pool);
    return 26 * x / total * Math.max(0.35, fit);
  }

  /** Schaden einer Waffe inklusive kritischer Treffer. Schadensarten, die der Build kaum verstaerkt, zaehlen etwas weniger. */
  weapon(it, B) {
    if (!it.dps) return 0;
    const g = B.g, main = g.dmg[0], c = Math.min(1, (it.props.crit || 5) / 100 * (1 + B.incCrit)), cb = B.cb + it.mods.reduce((a, m) => a + (m.cat === 'critdmg' ? m.value / 100 : 0), 0);
    const f = main === 'phys' ? [1, 0.8, 0.75] : ELE.has(main) ? [0.85, 1, 0.75] : [0.9, 0.8, 1];
    return (it.dps.phys * f[0] + it.dps.ele * f[1] + it.dps.chaos * f[2]) * (1 + c * cb);
  }
  /** Dasselbe fuer eine gute Grundwaffe dieser Art, als Massstab. */
  weaponTop(cls, B) {
    const ref = this.weaponBase(cls, B.L); return ref ? Math.max(1, baseHit(ref) * ref.w[2] * 1.5 * (1 + ref.w[3] / 100 * (1 + B.incCrit) * B.cb)) : 1;
  }

  /**
   * Gesamtwert eines Items: { v, d, s, u, parts }.
   * Bei Waffen ist d der Waffenschaden mal alle weiteren Schadenswerte, 1 = gute Grundwaffe dieser Stufe.
   */
  item(it, B) {
    const martial = !!it.dps && this.items.isWeapon(it.cls), armour = !!it.base?.a && this.items.isArmour(it.cls), parts = [];
    let mult = 1, s = 0, u = 0, open = 0;
    for (const m of it.mods) {
      if (!m.ref || m.value === null || m.value === undefined) { open++; parts.push(null); continue; }
      const inBase = martial && (LOCAL.has(m.cat) || m.cat === 'critdmg' || m.ref === '#% increased Critical Hit Chance') || armour && ['defp', 'deff'].includes(m.cat) || it.props.block && m.cat === 'block';
      const e = inBase ? null : this.one(m.cat, m.ref, goodValue(m.ref, m.value), B, it);
      if (e) { mult *= Math.max(0.2, 1 + e.d); s += e.s; u += e.u; }
      parts.push(e);
    }
    const P = it.props; let guard = 0;
    if (armour) { for (const k of ['arm', 'eva', 'es']) if (P[k]) guard += this.guard(k, P[k], B); if (P.block) guard += P.block * 0.3; }
    if (P.ward) guard += 60 * P.ward / B.pool;
    s += guard;
    const hit = martial ? this.weapon(it, B) * mult : 0, d = martial ? 100 * hit / this.weaponTop(it.cls, B) : 100 * (mult - 1);
    return { v: d + s + u, d, s, u, guard, hit, parts, open };
  }
}
/** Mittlerer Treffer einer Grundwaffe. other = Gewicht fuer angeborenen Elementar- und Chaosschaden: Qualitaet und "% physischer Schaden" staerken ihn nicht. */
const baseHit = (b, other = 1) => (b.w[0] + b.w[1]) / 2 + (b.e ? (b.e[0] + b.e[1]) * other : 0);
const RUNE = b => /^(Runemastered|Runeforged)/.test(b.n) || b.t.includes('demigods') || b.t.includes('not_for_sale');
const add = (o, e) => { o.d += e.d; o.s += e.s; o.u += e.u; };

module.exports = { Worth, goodValue, lerp, baseHit, RUNE, CAP };
