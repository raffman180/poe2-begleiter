'use strict';
/*
 * Berater: Welcher Skill passt zu welcher Klasse, welcher Build passt zum Spieler,
 * und welche Kombinationen sind neu und trotzdem sinnvoll?
 * Grundlage: vorab gerechnete Werte aus dem Skilltree (data/fit.json), Attribute und Aszendenzen.
 */
const { mainSkills, traits, partners, weaponsFor, DEF_NAME, TYPES } = require('./generator');
const { CLASS_DE } = require('./items');

// Was foerdert eine Aszendenz? any = hilft jedem Build, der Rest gilt nur fuer passende Skills.
// Danach zwei Texte: wenn der Skill genau passt, und der allgemeine Nutzen.
const ASC = {
  Witch1: [{ any: 0.4, minion: 0.45, fire: 0.35, spell: 0.2 }, 'Höllenhunde, mehr Wille und Dämonengestalt helfen Dienern, Feuer und Zaubern.', 'Höllenhunde, mehr Wille und eine Dämonengestalt, die jeden Schaden erhöht.'],
  Witch2: [{ any: 0.05, spell: 0.4, phys: 0.2 }, 'Zauber treffen öfter kritisch und heilen dich, kosten aber Leben. Schwer zu spielen.'],
  Witch3: [{ any: 0.35, spell: 0.35, chaos: 0.3 }, 'Dein Leben sinkt nicht, solange du Energieschild hast. Verfluchte Gegner explodieren.', 'Dein Leben sinkt nicht, solange du Energieschild hast.'],
  Ranger1: [{ any: 0.15, projectile: 0.7, bow: 0.15 }, 'Du schießt immer ein Geschoss mehr und wirst beim Angreifen schneller.', 'Du wirst mit jedem Angriff schneller, und ein Phantom greift mit an.'],
  Ranger3: [{ any: 0.35, poison: 0.55, bow: 0.1 }, 'Gegner können doppelt so viele Gifte tragen, und nichts bremst dich mehr.', 'Nichts bremst dich mehr, auch nicht beim Angreifen im Laufen.'],
  Duelist1: [{ any: 0.2, melee: 0.4, sword: 0.35, attack: 0.1 }, 'Ein zusätzliches Waffenset und Kampfstile machen Nahkampf mit Waffen stärker.', 'Du bekommst ein zusätzliches Waffenset und Tricks aus der Jugend.'],
  Duelist2: [{ any: 0.35, melee: 0.35, shield: 0.25, sword: 0.1 }, 'Ein Knappe kämpft mit, dazu Banner und Schutz beim Blocken.', 'Ein Knappe kämpft mit, dazu Banner, die dich stärken.'],
  Shadow1: [{ any: 0.25, dagger: 0.5, melee: 0.15, poison: 0.2 }, 'Mehr Schaden gegen seltene Gegner und Bosse, dazu Tarnung.'],
  Shadow2: [{ any: 0.2, trap: 0.8 }, 'Fallen haben eine Ladung mehr, laden schneller nach und lösen Pfeilfallen aus.', 'Alle Skills mit Abklingzeit haben eine Ladung mehr und laden schneller.'],
  Warrior1: [{ any: 0.3, slam: 0.7, mace: 0.1 }, 'Hiebe lösen Nachbeben aus, kleine Passivpunkte wirken stärker.', 'Kleine Passivpunkte wirken stärker, und du hast mehr Leben.'],
  Warrior2: [{ any: 0.3, totem: 0.6, shield: 0.6, warcry: 0.4, slam: 0.25, mace: 0.1 }, 'Ein Totem mehr, starkes Blocken und Kriegsschreie ohne Abklingzeit.', 'Deine Treffer zerbrechen Rüstung, und du hältst viel aus.'],
  Warrior3: [{ any: 0.4, fire: 0.25, melee: 0.25 }, 'Deine Körperrüstung bekommt starke Boni, Widerstände werden leicht.'],
  Sorceress1: [{ any: 0.1, spell: 0.4, lightning: 0.4, cold: 0.25, fire: 0.1 }, 'Zauber werden schneller, Gegner werden doppelt geschockt.', 'Arkane Woge ist immer an: schneller zaubern, mehr Mana.'],
  Sorceress2: [{ any: 0.3, spell: 0.45 }, 'Zauber wiederholen sich, Gegner in deiner Nähe werden langsam.', 'Gegner in deiner Nähe werden langsam, und du steckst 30 % weniger Schaden ein.'],
  Sorceress3: [{ any: 0.35, minion: 0.35, spell: 0.3 }, 'Dschinns kämpfen auf Befehl für dich, dein Energieschild lädt schneller.', 'Dschinns kämpfen auf Befehl für dich, dein Energieschild lädt schneller.'],
  Huntress1: [{ any: 0.15, attack: 0.35, spear: 0.2, melee: 0.1, phys: 0.15, ele: 0.1, projectile: 0.1 }, 'Mehr Schaden gegen starke Gegner und mehr kritische Treffer mit Angriffen.'],
  Huntress2: [{ any: 0.3, companion: 0.6, attack: 0.25, spear: 0.1 }, 'Ein Tiergefährte und Hirsche kämpfen für dich.', 'Ein Tiergefährte und Hirsche kämpfen für dich.'],
  Huntress3: [{ any: 0.5, phys: 0.2, attack: 0.1 }, 'Ein dritter Ring und stärkerer Schmuck machen jeden Build besser.'],
  Mercenary1: [{ any: 0.25, totem: 0.5, crossbow: 0.3, projectile: 0.3 }, 'Geschosse nageln Gegner fest, Geschütze feuern schneller, Stärkungen kosten halb so viel Wille.', 'Dauerhafte Stärkungen kosten nur halb so viel Wille, Gegner lassen sich leichter festnageln.'],
  Mercenary2: [{ any: 0.45, attack: 0.2, crossbow: 0.1 }, 'Angeschlagene Gegner sterben sofort, manche explodieren.'],
  Mercenary3: [{ any: 0.7, ele: 0.05 }, 'Alle Skills bekommen zusätzliche Stufen. Das hilft jedem Build.'],
  Monk1: [{ any: 0.2, staff: 0.45, melee: 0.3 }, 'Kombos bauen sich schneller auf, Schläge kommen mehrfach.', 'Dein Faustkampf-Training bringt extra Fassungen für Runen und mehr Schutz.'],
  Monk2: [{ any: 0.25, cold: 0.35, lightning: 0.35, staff: 0.2, melee: 0.1, fire: 0.1 }, 'Zusätzlicher Kälte- und Blitzschaden auf alles, dazu mehr Wille.', 'Mehr Wille für dauerhafte Stärkungen, dazu etwas zusätzlicher Elementarschaden.'],
  Monk3: [{ any: 0.3, chaos: 0.65, spell: 0.05 }, 'Flammen aus dem Riss verstärken deinen Chaosschaden stark.', 'Flammen aus dem Riss geben dir zusätzlichen Chaosschaden und Schutz.'],
  Druid1: [{ any: 0.35, plant: 0.45, spell: 0.2, totem: 0.3 }, 'Gegner treffen dich schwächer, deine kritischen Treffer werden sicher.', 'Gegner treffen dich schwächer, und deine kritischen Treffer werden sicher.'],
  Druid2: [{ any: 0.3, shapeshift: 0.55, ele: 0.15, spell: 0.1 }, 'Rausch baut sich von allein auf. Ideal für Tiergestalten.', 'Zusätzlicher Elementarschaden, und du passt dich an gegnerische Elemente an.'],
};
// Nuetzlich, aber allein kein Hauptangriff
const HELPER = new Set(['Detonate', 'Pain Offering', 'Bone Offering', 'Soul Offering', 'Sacrifice', 'Grim Feast', 'Rhoa Mount', 'Mana Tempest', 'Charged Staff', 'Killing Palm', 'Tempest Bell', 'Frozen Locus', 'Frost Wall', 'Bone Cage',
  'Profane Ritual', 'Cull The Weak', 'Echoing Strikes', 'Mantra of Destruction', 'Flash Grenade', 'Haemorrhage', 'Duplicity', 'Shadow Extraction', "Gladiator's Prowess", 'Blade Conduit', 'Eclipse', 'Nightmare', 'Spearfield', 'Living Bomb',
  'Flame Wall', 'Thunderstorm', 'Orb of Storms', 'Lightning Warp', 'Lightning Conduit', 'Hexblast', 'Skeletal Cleric', 'Skeletal Storm Mage', 'Dark Effigy', 'Snap', 'Tame Beast', 'Elemental Sundering', 'Shattering Palm', 'Siphoning Strike', 'Staggering Palm',
  'Vine Arrow', 'Lightning Rod', 'Electrocuting Arrow', 'Primal Strikes', 'Armour Breaker', 'Shock and Awe', 'Soul Extraction', 'Contagion', 'Raging Spirits', 'Ravenous Swarm', 'Blade of Night', 'Rake', 'Resonating Shield', 'Fire Trap', 'Slicing Winds', 'Sandblast', 'Ice-Tipped Arrows', 'Devour', 'Lunar Assault', 'Viper\'s Bite']);
const KIND_OF = { trap: 'trap', totem: 'trap', dagger: 'melee', melee: 'melee', bow: 'ranged', crossbow: 'ranged', spear: 'ranged', minion: 'minion', spell: 'spell' };
const KINDS = { melee: 'Nahkampf', ranged: 'Bogen, Armbrust, Speer', spell: 'Zauber', minion: 'Diener', trap: 'Fallen und Geschütze' };
const KIND_ONE = { melee: 'Nahkampf', ranged: 'Fernkampf', spell: 'Zauber', minion: 'Diener', trap: 'Fallen und Geschütze' };
const WANTS = { easy: 'Einfach', safe: 'Selten sterben', boss: 'Bosse', clear: 'Gruppen' };
const TIER_V = { S: 20, A: 15, B: 9, C: 3, D: -6 };
const ATTR = ['Stärke', 'Geschick', 'Intelligenz'];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

class Advisor {
  constructor(core, fit) {
    this.core = core; this.fit = fit; this.tree = core.tree;
    this.skills = mainSkills(core.data.gems).map(g => ({ g, n: g.n, l: g.l, type: traits(g).type, kind: this.kindOf(g), helper: HELPER.has(g.n), facts: this.facts(g) }));
    this.by = new Map(this.skills.map(s => [s.n, s]));
    this.classes = core.data.tree.classes.map(c => ({ ...c, asc: c.asc.filter(a => ASC[a.id]) }));
  }
  kindOf(g) { const t = traits(g); return t.trap || t.totem ? 'trap' : t.minion && !t.spell ? 'minion' : t.melee || t.shapeshift ? 'melee' : t.spell && !t.attack ? 'spell' : t.projectile ? 'ranged' : 'melee'; }
  facts(g) {
    const t = traits(g), w = g.w || '';
    const own = !t.minion || t.spell; // Diener machen ihren eigenen Schaden, Boni fuer dich helfen ihnen nicht
    return new Set([(own || t.type === 'fire') && t.type, own && t.ele && 'ele', t.type === 'chaos' && t.attack && 'poison', ...['minion', 'companion', 'trap', 'totem', 'melee', 'projectile', 'spell', 'attack', 'shapeshift', 'slam', 'warcry', 'plant'].filter(k => t[k]),
      /Bow(,|$)/.test(w) && !/Cross/.test(w) && 'bow', /Crossbow/.test(w) && 'crossbow', /Spear/.test(w) && 'spear', /Quarterstaff/.test(w) && 'staff', /Sword/.test(w) && 'sword', /Dagger/.test(w) && 'dagger', /Mace/.test(w) && 'mace', /Armoured Shield/.test(w) && 'shield'].filter(Boolean));
  }
  cls(n) { return this.classes.find(c => c.n === n); }

  ascFit(id, s) { const t = ASC[id]?.[0]; return t ? clamp(Object.entries(t).reduce((v, [k, x]) => v + (k === 'any' || s.facts.has(k) ? x : 0), 0)) : 0; }
  ascText(id, s) { const [t, own, any] = ASC[id]; return any && !Object.keys(t).some(k => k !== 'any' && t[k] >= 0.2 && s.facts.has(k)) ? any : own; }
  /** 1 = die Klasse bringt alle noetigen Attribute mit */
  attrFit(cls, s) { const a = this.cls(cls).attr, sum = s.g.r.reduce((x, y) => x + y, 0) || 1; return s.g.r.reduce((v, r, i) => v + r / sum * (a[i] >= 15 ? 1 : a[i] >= 11 ? 0.92 : 0.3), 0); }
  treeFit(cls, s) { return clamp(((this.fit[s.n]?.c[cls] ?? 50) - 55) / 42); }
  score(cls, asc, s) { return Math.round(100 * (0.36 * this.treeFit(cls, s) + 0.34 * this.ascFit(asc, s) + 0.3 * this.attrFit(cls, s))); }
  grade(v) { return v >= 80 ? 'sehr gut' : v >= 66 ? 'gut' : v >= 50 ? 'geht' : 'schwierig'; }
  bestAsc(cls, s) { return this.cls(cls).asc.map(a => ({ id: a.id, d: a.d, v: this.score(cls, a.id, s) })).sort((a, b) => b.v - a.v); }
  /** Fertige Builds mit derselben Klasse, in denen der Skill eine Hauptrolle spielt */
  known(cls, n) { return this.ready().filter(b => b.cls === cls && b.mains.includes(n)); }
  ready() { return [...this.core.builds.values()].filter(b => !b.custom && !b.own); }

  /** Einschaetzung fuer "Selber bauen": passt das zusammen, und was waere besser? */
  advise(o) {
    const s = this.by.get(o.skill), c = this.cls(o.cls); if (!s || !c) return null;
    const ranked = this.bestAsc(c.n, s), asc = ranked.find(a => a.id === o.asc) || ranked[0], v = asc.v, why = [], add = (ok, t) => why.push([ok, t]);
    const tf = this.treeFit(c.n, s), low = s.g.r.map((r, i) => (r >= 50 && c.attr[i] < 11 ? ATTR[i] : null)).filter(Boolean), l = s.l;
    add(tf >= 0.8 ? 1 : tf >= 0.45 ? 0 : -1, tf >= 0.8 ? `Im Skilltree liegen viele passende Punkte nah am Start (${c.d}).` : tf >= 0.45 ? 'Die passenden Punkte im Skilltree erreichst du, der Weg ist etwas länger.' : 'Die passenden Punkte liegen weit weg von deinem Start.');
    if (low.length) add(-1, `Der Skill braucht viel ${low.join(' und ')}. Davon hat diese Klasse wenig: Du musst es über Ausrüstung holen.`); else add(1, `Die nötigen Attribute (${s.g.r.map((r, i) => r >= 50 && ATTR[i]).filter(Boolean).join(' und ')}) bringt die Klasse mit.`);
    const af = this.ascFit(asc.id, s); add(af >= 0.7 ? 1 : af >= 0.45 ? 0 : -1, `${asc.d}: ${this.ascText(asc.id, s)}${af < 0.45 ? ' Für diesen Skill bringt das wenig.' : ''}`);
    add(l <= 14 ? 1 : l <= 31 ? 0 : -1, l === 1 ? 'Den Skill gibt es von Anfang an.' : l <= 14 ? `Den Skill bekommst du früh, ab Stufe ${l}.` : `Den Skill gibt es erst ab Stufe ${l}. Bis dahin spielst du mit einem anderen.`);
    if (s.helper) add(-1, 'Das ist eher ein Hilfs-Skill. Als einziger Angriff macht er wenig Schaden.');
    const p = partners(s.n, this.core.data.gems, weaponsFor(s.g, this.attrNames(c)))[0]; if (p) add(1, `Dazu passt ${this.core.de(p[0])}: ${p[1]}`);
    const known = this.known(c.n, s.n).map(b => ({ id: b.id, name: b.name, tier: b.tier }));
    const score = Math.max(5, v - (s.helper ? 18 : 0)), better = this.classes.filter(x => x.n !== c.n).map(x => ({ cls: x.n, d: x.d, asc: this.bestAsc(x.n, s)[0] })).filter(x => x.asc.v >= ranked[0].v + 10).sort((a, b) => b.asc.v - a.asc.v)[0] || null;
    return { score, grade: this.grade(score), why, known, asc: asc.id, betterAsc: ranked[0].v >= asc.v + 8 ? ranked[0] : null, betterCls: better && { cls: better.cls, d: better.d, asc: better.asc.id, ascDe: better.asc.d },
      weapon: weaponsFor(s.g, this.attrNames(c)).main.map(x => CLASS_DE[x] || x).join(' oder '), def: DEF_NAME[this.naturalDef(c)] };
  }
  attrNames(c) { return ['Strength', 'Dexterity', 'Intelligence'].filter((_, k) => c.attr[k] >= 11); }
  naturalDef(c) { return { Strength: 'ARM', Dexterity: 'EVA', Intelligence: 'ES', 'Strength,Dexterity': 'ARM_EVA', 'Dexterity,Intelligence': 'EV_ES', 'Strength,Intelligence': 'ARM_ES' }[this.attrNames(c).join()] || 'EV_ES'; }

  /** Karte fuer Listen: eine Kombination mit Begruendung */
  card(cls, asc, s, focus = 'balanced') {
    const c = this.cls(cls), v = this.score(cls, asc, s), a = c.asc.find(x => x.id === asc), p = partners(s.n, this.core.data.gems, weaponsFor(s.g, this.attrNames(c)))[0], k = this.known(cls, s.n)[0], why = [];
    why.push(`${a.d}: ${this.ascText(asc, s)}`); if (p) why.push(`Dazu ${this.core.de(p[0])}: ${p[1]}`);
    return { cls, clsDe: c.d, asc, ascDe: a.d, skill: s.n, skillDe: s.g.d, type: s.type, typeDe: TYPES[s.type], kind: s.kind, kindDe: KIND_ONE[s.kind], at: s.l, score: v, grade: this.grade(v), focus, name: `${a.d}: ${s.g.d}`, why, known: k ? { id: k.id, name: k.name, tier: k.tier } : null };
  }
  /** Bestmoeglicher Wert je Skill fuer eine Klasse, zum Sortieren der Auswahlliste */
  skillFit(cls) { return this.cls(cls) ? Object.fromEntries(this.skills.map(s => { const v = this.bestAsc(cls, s)[0].v; return [s.n, s.helper ? 'helfer' : this.grade(v)]; })) : {}; }
  match(s, { kind, type }) { return (!kind || s.kind === kind) && (!type || s.type === type); }
  /** Beste Skills fuer eine Klasse. Frueh verfuegbare zuerst, gemischt nach Art. */
  recommend({ cls, kind, type, count = 9 }) {
    const c = this.cls(cls); if (!c) return [];
    const all = this.skills.filter(s => !s.helper && this.match(s, { kind, type })).map(s => { const a = this.bestAsc(c.n, s)[0]; return { s, a, v: a.v - Math.max(0, s.l - 22) * 0.3 + Math.max(0, ...this.known(c.n, s.n).map(b => ({ S: 10, A: 10, B: 7 })[b.tier] || 2)) }; }).filter(x => x.a.v >= 60).sort((x, y) => y.v - x.v || x.s.l - y.s.l);
    const out = [], seen = {};
    for (const x of all) { const k = x.s.kind + x.s.type; if (!kind && !type && (seen[k] || 0) >= 2) continue; seen[k] = (seen[k] || 0) + 1; out.push(this.card(c.n, x.a.id, x.s)); if (out.length === count) break; }
    return out;
  }
  /** Neue Kombinationen, die es unter den fertigen Builds nicht gibt. rnd kann fuer Tests vorgegeben werden. */
  ideas({ cls, kind, type, wild = false, count = 6, seen = [], focus = 'balanced', early = false } = {}, rnd = Math.random) {
    const old = new Set(seen), pool = [];
    for (const c of this.classes) if (!cls || c.n === cls) for (const s of this.skills) {
      if (s.helper || !this.match(s, { kind, type }) || (early && s.l > 22) || this.known(c.n, s.n).length) continue;
      const usual = this.attrFit(c.n, s) >= 0.9;
      for (const a of this.bestAsc(c.n, s).slice(0, 2)) { const id = c.n + a.id + s.n; if (!old.has(id) && a.v >= (wild ? 48 : 72) && (wild || this.ascFit(a.id, s) >= 0.45) && usual !== wild) pool.push({ id, c, a, s, w: Math.pow(clamp((a.v - 40) / 60), 2) + 0.02 }); }
    }
    const out = [], used = {};
    while (pool.length && out.length < count) {
      const eff = pool.map(x => x.w / (1 + 6 * (used['s' + x.s.n] || 0) + (cls ? 0 : 2.5) * (used['c' + x.c.n] || 0) + 1.5 * (used['k' + x.s.kind + x.s.type] || 0) + (used['a' + x.a.id] || 0)));
      let r = rnd() * eff.reduce((p, q) => p + q, 0), i = 0; while (i < pool.length - 1 && (r -= eff[i]) > 0) i++;
      const [x] = pool.splice(i, 1); for (const k of ['s' + x.s.n, 'c' + x.c.n, 'k' + x.s.kind + x.s.type, 'a' + x.a.id]) used[k] = (used[k] || 0) + 1;
      out.push({ ...this.card(x.c.n, x.a.id, x.s, focus), key: x.id, wild });
    }
    return out;
  }

  typesOf(b) { const t = b.w.topics, l = Object.keys(TYPES).filter(k => (t[k] || 0) >= 0.8); if ((t.poison || 0) >= 0.8 && !l.includes('chaos')) l.push('chaos'); if (!l.length) { const th = this.core.theme(b); l.push(th === 'plant' ? 'phys' : th); } return l; }
  mainLevel(b) { return this.core.gem.get(b.mains[0])?.l || 1; }
  /** Build-Finder: wenige Antworten, sortierte Vorschlaege mit Begruendung */
  finder({ cls, kind, type, wants = [], early = false } = {}) {
    const mine = this.core.char()?.cls, W = new Set(wants);
    const ready = this.ready().filter(b => (!cls || b.cls === cls) && (!kind || KIND_OF[b.kind] === kind) && (!type || this.typesOf(b).includes(type)) && (!early || this.mainLevel(b) <= 22)).map(b => {
      const why = [], l = this.mainLevel(b); let v = 50 + (TIER_V[b.tier] || 0);
      if (b.tier === 'S' || b.tier === 'A') why.push(b.tier === 'S' ? 'Steht auf der Rangliste ganz oben' : 'Steht auf der Rangliste weit oben');
      if (W.has('easy')) { v += (3 - b.ease) * 9; if (b.ease <= 2) why.push(b.ease === 1 ? 'sehr einfach zu spielen' : 'einfach zu spielen'); }
      if (W.has('safe')) { v += (b.safe - 3) * 11; if (b.safe >= 4) why.push('hält viel aus'); }
      if (W.has('boss')) { v += (b.boss - 3) * 9; if (b.boss >= 4) why.push('stark gegen Bosse'); }
      if (W.has('clear')) { v += (b.clear - 3) * 9; if (b.clear >= 4) why.push('räumt Gruppen schnell'); }
      if (!W.size && this.core.starter(b)) { v += 9; why.push('guter erster Build'); }
      if (l <= 6) { v += 2; why.push('von Anfang an spielbar'); } else if (l > 22) why.push(`richtig fertig erst ab Stufe ${l}`);
      if (!cls && b.cls === mine) { v += 5; why.push('geht mit deinem jetzigen Charakter'); }
      return { id: b.id, name: b.name, clsDe: this.core.classDe(b.cls), style: b.style, tier: b.tier, short: this.core.text(b.short), v, why };
    }).sort((a, b) => b.v - a.v);
    const focus = W.has('safe') || W.has('easy') ? 'safe' : W.has('boss') ? 'boss' : W.has('clear') ? 'clear' : 'balanced';
    // Gibt es zu den Antworten gar nichts, wird eine nach der anderen weggelassen
    const base = { cls, kind, type, focus, count: 3, early: early || W.has('easy') }; let ideas = [], loose = null;
    for (const [drop, name] of [[{}, null], [{ early: false }, 'mit späterem Hauptskill'], [{ early: false, type: undefined }, 'mit anderem Schaden'], [{ early: false, kind: undefined }, 'mit anderem Kampfstil'], [{ early: false, kind: undefined, type: undefined }, 'mit anderem Schaden und Kampfstil']]) { ideas = this.ideas({ ...base, ...drop }); loose = name; if (ideas.length) break; }
    return { total: ready.length, ready: ready.slice(0, 6), ideas, loose };
  }
  meta() { return { kinds: KINDS, wants: WANTS, ascInfo: Object.fromEntries(Object.entries(ASC).map(([k, v]) => [k, v[1]])) }; }
}
module.exports = { Advisor, ASC, HELPER, KIND_OF };
