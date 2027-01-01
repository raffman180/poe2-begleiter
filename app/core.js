'use strict';
/*
 * Bindeglied zwischen Rechenkern und Oberflaeche. Kein Electron hier drin,
 * damit sich alles automatisch testen laesst.
 */
const path = require('path');
const { Tree } = require('./engine/tree');
const { BUILDS, SKILL_INFO: INFO, SRC } = require('./engine/builds');
const { MORE, TIER, MORE_INFO } = require('./engine/more');
/** Eigene Baum-Plaene des Spielers. Die Datei gehoert nur ihm und liegt nicht auf GitHub, fehlt sie also, ist das in Ordnung. */
const MEIN = (() => { try { return require('./engine/mein').MEIN; } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return []; } })();
const { generate, fromSpec, mainSkills, DEF_NAME, TYPES } = require('./engine/generator');
const { Advisor } = require('./engine/advisor');
const { Items, CLASS_DE, CURRENCY, slotOf } = require('./engine/items');
const { KEYSTONES, BASICS, explain } = require('./engine/guide');
const { baseHit } = require('./engine/worth');
const { Market, LEAGUES } = require('./engine/market');
const { Prices } = require('./engine/prices');
const { Estimator } = require('./engine/estimate');
const { Sell } = require('./engine/sell');
const { canSupport } = require('./engine/gems');
const C = require('./engine/campaign');
const { toBuildFile, toOwnFile } = require('./engine/export');
const { PointLog } = require('./engine/pointlog');

const SKILL_INFO = { ...MORE_INFO, ...INFO };
// Diese Texte sagen, welche Rolle der Skill in einem Build hat. Ohne Build gilt das nicht.
const PLAIN_INFO = {
  'Toxic Growth': 'Giftblasen unter dem Ziel. Lässt sich mehrfach setzen.', 'Poisonburst Arrow': 'Pfeil mit Giftexplosion, gut gegen Gruppen.', 'Vine Arrow': 'Ranke, die Gegner festhält und Gift weiterträgt.',
  'Null Trap': 'Falle für Gruppen.', 'Freezing Trap': 'Friert Gegner ein. Eingefrorene Gegner sind wehrlos.', 'Concussive Trap': 'Falle mit hohem Schaden. Trifft eingefrorene Gegner besonders hart.',
  'Charged Slash': 'Angriff zum Aufladen, trifft ganze Gruppen.', 'Essence Drain': 'Chaosschaden über Zeit, heilt dich nebenbei.', 'Ice Shot': 'Kältepfeil mit Splittern, gut gegen Gruppen.',
  Snipe: 'Gezielter Schuss, besonders stark auf eingefrorene Gegner.', 'Rolling Slam': 'Zwei Schläge mit Vorwärtsbewegung, gut gegen Gruppen.', 'Frost Wall': 'Eiswand. Andere Zauber lassen sie explodieren.', 'Thrashing Vines': 'Peitschende Ranken, gut gegen einzelne Gegner.',
};
/** Beschreibung aus dem kopierten Text: der erste Abschnitt, der aus ganzen Saetzen besteht. */
const gemText = raw => (raw || '').split(/\r?\n-{4,}\r?\n/).slice(1).map(s => s.trim().replace(/\s*\r?\n\s*/g, ' ')).find(s => /[.!]$/.test(s) && !/^(Stufe|Level|Erfordert|Requires)\b/.test(s)) || null;
const load = n => require(path.join(__dirname, 'data', n + '.json'));
const EMPTY = () => ({ v: 1, active: null, chars: {}, custom: [], settings: {} });
const DEFAULT_SETTINGS = {
  keys: { check: 'F6', stash: 'F5', done: 'F7', overlay: 'F8', app: 'F9', live: 'F10' }, copy: 'auto', onlyInGame: true, overlayOn: true, compact: false,
  opacity: 0.94, scale: 1, pos: null, logOk: null, autoPts: true, logFile: null, welcomed: false, league: LEAGUES[0], prices: true, est: true, tradeIn: 'overlay', cardTab: 'price', cardTune: false,
};
const SLOT_DE = { weapon: 'Waffe', offhand: 'Zweite Hand', weapon2: 'Waffe (Set 2)', offhand2: 'Zweite Hand (Set 2)', helm: 'Helm', body: 'Körperrüstung', gloves: 'Handschuhe', boots: 'Stiefel', belt: 'Gürtel', amulet: 'Amulett', ring: 'Ring 1', ring2: 'Ring 2' };

// Einhandwaffen, von denen man zwei tragen kann, und Waffen, die beide Haende brauchen
const DUAL = new Set(['Dagger', 'Claw', 'One Hand Sword', 'One Hand Axe', 'One Hand Mace']);
const SET2 = new Set(['weapon2', 'offhand2']); // zweites Waffenset
const TWO_HANDS = new Set(['Trap', 'Talisman', 'Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace', 'Bow', 'Crossbow', 'Staff', 'Quarterstaff']);
const PTS = b => +(b.t.match(/\+(\d+)/) || [0, 2])[1]; // Passivpunkte einer Belohnung
const NEW_CHAR = name => ({ name, cls: null, level: 1, quest: 0, build: null, taken: [], route: null, bonus: {}, gear: {}, deaths: 0 });

class Core {
  constructor(state) {
    this.data = { tree: load('tree'), gems: load('gems') };
    this.tree = new Tree(this.data.tree);
    this.gem = new Map(this.data.gems.map(g => [g.n, g]));
    this.items = new Items({ bases: load('bases'), uniques: load('uniques'), mods: load('mods'), stats: load('stats'), gems: this.data.gems, norm: load('norm') });
    this.market = new Market(this.items, load('trade')); this.prices = new Prices(this.items, load('wares')); this.sell = new Sell(load('wares')); this.estimator = new Estimator(); this.estimator.gem = d => this.items.gemBy.get(d.toLowerCase())?.n;
    this.state = { ...EMPTY(), ...(state || {}) };
    this.state.settings = { ...DEFAULT_SETTINGS, ...(this.state.settings || {}), keys: { ...DEFAULT_SETTINGS.keys, ...(this.state.settings?.keys || {}) } };
    // Aeltere oder halb gespeicherte Staende auffuellen, damit nichts abstuerzt
    this.state.chars = this.state.chars && typeof this.state.chars === 'object' ? this.state.chars : {}; this.state.custom = Array.isArray(this.state.custom) ? this.state.custom : [];
    for (const [name, c] of Object.entries(this.state.chars)) {
      if (!c || typeof c !== 'object') { delete this.state.chars[name]; continue; }
      const f = NEW_CHAR(name); for (const k in f) if (c[k] === undefined || (f[k] !== null && typeof c[k] !== typeof f[k]) || (Array.isArray(f[k]) && !Array.isArray(c[k]))) c[k] = f[k];
      c.taken = c.taken.filter(id => this.tree.nodes[id]);
    }
    if (!this.state.chars[this.state.active]) this.state.active = Object.keys(this.state.chars)[0] || null;
    this.builds = new Map(BUILDS.map(b => [b.id, { ...b, tier: TIER[b.id][0], kind: TIER[b.id][2], mains: TIER[b.id][3] }]));
    for (const s of MORE) this.builds.set(s.id, fromSpec(this.tree, this.data.gems, s));
    for (const s of MEIN) this.builds.set(s.id, { ...fromSpec(this.tree, this.data.gems, s), own: true, fix: s.fix, src: [] });
    for (const o of this.state.custom) try { this.addCustom(o, false); } catch { /* alter Eintrag passt nicht mehr */ }
    this.zone = null; this.zoneLevel = 0;
    this.stock = [...this.builds.values()].filter(b => !b.custom && !b.own); // fertige Builds als Massstab fuer die allgemeine Note
    this.advisor = new Advisor(this, load('fit'));
    this.plans = new Map();
    this.log = null; this.synced = new Set(); // Charaktere, deren Punkte aus der Logdatei kommen
  }

  // ------------------------------------------------------------- Texte
  de(name) { const g = this.gem.get(name); return g ? g.d : name; }
  text(s) { return String(s || '').replace(/\{([^}]+)\}/g, (_, n) => this.de(n)); }
  classDe(cls) { return this.tree.cls(cls)?.d || cls; }
  ascDe(cls, id) { return this.tree.cls(cls)?.asc.find(a => a.id === id)?.d || id; }

  // ------------------------------------------------------------- Charaktere
  char(name = this.state.active) { return name ? this.state.chars[name] || null : null; }
  ensureChar(name, init = {}) {
    const c = this.state.chars[name] = this.state.chars[name] || NEW_CHAR(name);
    Object.assign(c, init);
    return c;
  }
  /** Klassenname aus dem Log ("Schatten", "Monk", "Waldläuferin") zu interner Klasse. */
  clsFromLog(s) { return this.data.tree.classes.find(c => c.d === s || c.n === s || c.asc.some(a => a.d === s || a.n === s))?.n || null; }

  points(c = this.char()) {
    if (!c) return { total: 0, spent: 0, open: 0 };
    const total = Math.max(0, c.level - 1 + (c.quest || 0)), spent = c.taken.length;
    return { total: this.synced.has(c.name) ? Math.max(total, spent) : total, spent, open: Math.max(0, total - spent) };
  }

  // ------------------------------------------------------------- Punkte aus der Logdatei
  /** Neues Protokoll einlesen. flow = Ereignisse in der Reihenfolge der Datei, null = keine Logdatei. */
  setLog(flow) {
    this.synced.clear(); this.log = flow ? new PointLog(this.tree, s => this.clsFromLog(s)) : null;
    if (flow) for (const ev of flow) this.log.feed(ev);
  }
  /** Gesetzte Punkte und Quest-Punkte uebernehmen, wenn das Log fuer diesen Charakter lueckenlos ist. */
  syncPoints(c = this.char()) {
    const p = c && this.log?.chars[c.name];
    if (!p || !this.state.settings.autoPts || !p.ok || !p.any || p.cls !== c.cls) { if (c) this.synced.delete(c.name); return false; }
    this.synced.add(c.name); c.level = Math.max(c.level, p.level); c.quest = p.points;
    if (p.taken.length !== c.taken.length || p.taken.some(id => !c.taken.includes(id))) this.setTaken(p.taken, c);
    this.syncBonus(c);
    return true;
  }
  bonusSum(c) { return C.BONUS.reduce((s, b) => s + (b.kind === 'points' && c.bonus[b.id] ? PTS(b) : 0), 0); }
  /** Belohnung abhaken. Passivpunkte zaehlen mit, solange sie nicht aus der Logdatei kommen. */
  setBonus(id, on, c = this.char()) {
    const b = C.BONUS.find(x => x.id === id);
    if (!c || !b) return;
    const before = this.bonusSum(c); c.bonus[id] = !!on; const after = this.bonusSum(c);
    if (b.kind !== 'points' || this.synced.has(c.name)) return;
    if (on) c.quest = Math.max(c.quest || 0, after); else if ((c.quest || 0) === before) c.quest = after;
  }

  // ------------------------------------------------------------- Builds
  addCustom(o, save = true) {
    const b = generate(this.tree, this.data.gems, o);
    this.builds.set(b.id, b);
    if (save && !this.state.custom.some(x => JSON.stringify(x) === JSON.stringify(b.custom))) this.state.custom.push(b.custom);
    return b;
  }
  /** Build nur ansehen: bleibt ausserhalb der Liste, bis man ihn behaelt oder spielt. */
  preview(o) {
    const b = generate(this.tree, this.data.gems, o), old = this.builds.get(b.id);
    if (old && !old.temp) return old;
    for (const x of [...this.builds.values()]) if (x.temp) this.builds.delete(x.id);
    this.builds.set(b.id, { ...b, temp: true });
    return this.builds.get(b.id);
  }
  removeCustom(id) {
    const b = this.builds.get(id);
    if (!b || !b.custom) return;
    this.builds.delete(id);
    this.state.custom = this.state.custom.filter(o => JSON.stringify(o) !== JSON.stringify(b.custom));
    for (const c of Object.values(this.state.chars)) if (c.build === id) { c.build = null; c.route = null; }
  }

  plan(build, taken = [], points = 123) {
    const key = build.id + '|' + points + '|' + taken.join();
    if (!this.plans.has(key)) {
      if (this.plans.size > 60) this.plans.clear();
      this.plans.set(key, this.tree.plan({ cls: build.cls, weights: build.w, points, taken, fix: build.fix }));
    }
    return this.plans.get(key);
  }
  ascPlan(build) { return this.tree.planAscendancy(build.asc, build.ascOrder); }

  setBuild(id, c = this.char()) {
    let b = this.builds.get(id);
    if (!b || !c) return null;
    if (b.temp) b = this.addCustom(b.custom);
    if (c.cls && b.cls !== c.cls) c.taken = [];
    c.cls = b.cls; c.build = id; c.free = false;
    c.route = this.plan(b, c.taken).order;
    this.syncPoints(c);
    return c;
  }
  /** Ohne Build spielen: keine Route, keine Skill-Vorgaben, Items zaehlen nur allgemein. Punkte und Ausruestung bleiben. */
  setFree(c = this.char()) {
    if (!c) return null;
    if (c.build) c.last = c.build;
    c.build = null; c.route = null; c.free = true;
    this.syncPoints(c);
    return c;
  }
  setTaken(ids, c = this.char()) {
    if (!c) return;
    c.taken = [...new Set(ids)].filter(id => this.tree.usable(id));
    const b = this.builds.get(c.build);
    if (b) { const p = this.plan(b, c.taken); c.route = p.order; c.taken = p.order.slice(0, p.fixed); }
  }
  /** Naechsten Punkt der Route als gesetzt abhaken. */
  takeNext(c = this.char()) {
    const id = this.route(c)[c ? c.taken.length : 0];
    if (id === undefined) return null;
    c.taken.push(id);
    return id;
  }
  undoTake(c = this.char()) { return c && c.taken.length ? c.taken.pop() : null; }
  route(c = this.char()) {
    if (!c || !c.build) return [];
    const b = this.builds.get(c.build);
    if (!b) return [];
    const same = c.route && c.taken.every((id, i) => c.route[i] === id);
    if (!same) c.route = this.plan(b, c.taken).order;
    return c.route;
  }
  /** Welche eigenen Punkte braucht der Build nie? keep bleibt immer mit dem Start verbunden. */
  respec(c = this.char()) {
    const b = c && this.builds.get(c.build);
    if (!b) return null;
    const ideal = new Set(this.plan(b, []).order), start = this.tree.cls(b.cls).start, reach = own => {
      const seen = new Set([start]), q = [start];
      while (q.length) for (const o of this.tree.adj.get(q.pop())) if (own.has(o) && !seen.has(o)) { seen.add(o); q.push(o); }
      seen.delete(start); return seen;
    };
    // Zurueck muss nur, was weder zum Build gehoert noch der Weg zu einem passenden Punkt ist
    let keep = reach(new Set(c.taken)), again = true;
    const good = [...keep].filter(id => ideal.has(id));
    while (again) {
      again = false;
      for (const id of [...keep].reverse()) {
        if (ideal.has(id) || !keep.has(id)) continue;
        const rest = new Set(keep); rest.delete(id); const r = reach(rest);
        if (good.every(g => r.has(g))) { keep = r; again = true; }
      }
    }
    const drop = c.taken.filter(id => !keep.has(id));
    return { keep: c.taken.filter(id => keep.has(id)), drop: drop.map(id => { const n = this.node(id, b); return { id, d: n.d, t: n.t }; }) };
  }

  node(id, build, cls) {
    const c = this.tree.cls(cls || build?.cls);
    const v = this.tree.view(id, c);
    const k = v.t === 'k' ? KEYSTONES[id] : null;
    return { id, t: v.t, d: v.d, g: (v.g && v.g.length ? v.g : v.e) || [], why: explain(v, build?.w, id), forWho: k?.[1], beginner: k?.[2], i: v.i };
  }

  phase(build, level) { return build.phases.find(p => level <= p.to) || build.phases[build.phases.length - 1]; }
  skills(build, level) {
    const i = build.phases.indexOf(this.phase(build, level)), p = build.phases[i], next = build.phases[i + 1];
    const row = ([n, s], lv) => {
      const g = this.gem.get(n);
      return { n, d: this.de(n), info: SKILL_INFO[n] || g?.h || '', at: g?.l || 1, locked: (g?.l || 1) > lv, spirit: g?.k === 'p',
        sup: s.map(x => ({ n: x, d: this.de(x), at: this.gem.get(x)?.l || 1, locked: (this.gem.get(x)?.l || 1) > lv })) };
    };
    const now = p.s.map(x => row(x, level));
    const cur = new Map(p.s.map(([n, s]) => [n, s]));
    const changes = next ? next.s.filter(([n]) => !cur.has(n)).map(([n]) => this.de(n)) : [];
    return { from: i ? build.phases[i - 1].to + 1 : 1, to: p.to, now, nextAt: next ? p.to + 1 : null, nextNew: changes, soon: now.filter(x => x.locked).sort((a, b) => a.at - b.at)[0] || null };
  }

  /** Zusammenfassung eines Builds fuer Listen und Detailseite. */
  buildInfo(b, full) {
    const o = { id: b.id, name: b.name, cls: b.cls, clsDe: this.classDe(b.cls), asc: b.asc, ascDe: this.ascDe(b.cls, b.asc), style: b.style, short: this.text(b.short),
      ease: b.ease, boss: b.boss, clear: b.clear, safe: b.safe, custom: !!b.custom, own: !!b.own, temp: !!b.temp, tier: b.tier || null, kind: b.kind, theme: this.theme(b), start: this.starter(b) };
    if (!full) return o;
    const plan = this.plan(b);
    const asc = this.ascPlan(b);
    return { ...o, play: b.play.map(x => this.text(x)), tips: b.tips.map(([l, t]) => [l, this.text(t)]), end: this.text(b.end), src: (b.src || []).map(k => (Array.isArray(k) ? k : SRC[k])),
      phases: b.phases.map((p, i) => ({ from: i ? b.phases[i - 1].to + 1 : 1, to: p.to, s: p.s.map(([n, s]) => ({ n, d: this.de(n), info: SKILL_INFO[n] || this.gem.get(n)?.h || '', at: this.gem.get(n)?.l || 1, sup: s.map(x => this.de(x)) })) })),
      order: plan.order, notables: plan.order.map((id, i) => [id, i]).filter(([id]) => ['n', 'k'].includes(this.tree.nodes[id].t)).slice(0, 14).map(([id, i]) => ({ ...this.node(id, b), at: C.levelForPoint(i + 1), nr: i + 1 })),
      ascNodes: asc.filter(id => this.tree.nodes[id].t === 'n').map(id => this.node(id, b)), gear: this.gearAdvice(b), opts: b.custom || null, advice: b.custom ? this.advisor.advise(b.custom) : null };
  }
  /** Taugt der Build als erster Charakter? Einfach, nicht zu zerbrechlich und auf den Ranglisten nicht unten. */
  starter(b) { return !b.custom && b.ease <= 2 && b.safe >= 3 && 'SAB'.includes(b.tier); }
  theme(b) { return ({ cold: 'cold', fire: 'fire', lightning: 'lightning', chaos: 'chaos', phys: b.w.topics.plant ? 'plant' : 'phys', elemental: 'cold' })[b.w.topics.companion >= 1 ? 'phys' : b.gear.dmg[0] === 'phys' && (b.w.topics.cold || 0) >= 0.8 ? 'cold' : b.w.topics.poison >= 0.8 ? 'chaos' : b.gear.dmg[0]] || 'phys'; }

  gearAdvice(b) {
    const g = b.gear, w = b.weapon.map(x => CLASS_DE[x] || x).join(' oder ') + (b.set2?.length ? ` (${b.set2.map(x => CLASS_DE[x] || x).join(' oder ')} ins zweite Waffenset)` : ''), def = [g.arm >= 0.5 && 'Rüstung', g.eva >= 0.5 && 'Ausweichwert', g.es >= 0.5 && 'Energieschild'].filter(Boolean).join(' und ') || 'Verteidigung';
    const type = { phys: 'physischer Schaden', cold: 'Kälteschaden', fire: 'Feuerschaden', lightning: 'Blitzschaden', chaos: 'Chaosschaden', elemental: 'Elementarschaden' };
    return [
      ['Waffe', g.type === 'attack' ? `${w}: ${g.dmg[0] === 'phys' ? 'erhöhter physischer Schaden' : 'viel Schaden pro Sekunde'}, zusätzlicher Schaden, Angriffstempo, Fertigkeitsstufe` : g.minion ? `${w}: Stufe aller Kreaturen-Fertigkeiten, Wille` : `${w}: Zauberschaden, Stufe der Zauber, Zaubertempo, ${type[g.dmg[0]]}`],
      ['Stiefel', 'Bewegungsgeschwindigkeit zuerst, dann Leben und Widerstände'],
      ['Körper, Helm, Handschuhe', `Leben, ${def}, Widerstände${g.type === 'attack' ? '. Handschuhe: Angriffstempo und Zusatzschaden' : ''}`],
      ['Ringe', g.type === 'attack' ? 'Zusatzschaden für Angriffe, Leben, Widerstände' : 'Leben, Mana, Widerstände, Zaubertempo'],
      ['Amulett', 'Fertigkeitsstufe, Wille, Leben, Attribute'],
      ['Gürtel', 'Leben, Widerstände'],
    ];
  }

  // ------------------------------------------------------------- Kampagne
  /** Hakt Punkte-Belohnungen ab: erst die im aktuellen Gebiet, sonst der Reihe nach, bis die Zahl aus dem Log erreicht ist. */
  syncBonus(c = this.char()) {
    if (!c) return;
    const all = C.BONUS.filter(b => b.kind === 'points'), n = PTS, have = () => this.bonusSum(c);
    const here = c === this.char() && this.zone ? C.bonusFor(this.zone).filter(b => all.includes(b)) : [];
    for (const b of [...(have() ? here : []), ...all]) { if (have() + n(b) > (c.quest || 0)) break; if (c.bonus[b.id] === undefined) c.bonus[b.id] = true; }
  }
  setZone(id, level) { this.zone = id; this.zoneLevel = level || 0; }
  campaign(c = this.char()) {
    const z = C.area(this.zone), act = z && !z.town ? z.act : z ? z.act : C.actOf(c?.level || 1).a;
    const list = C.BONUS.map(b => ({ ...b, act: C.AREAS[b.area]?.a, zone: C.AREAS[b.area]?.d, done: !!(c && c.bonus[b.id]), here: this.zone ? C.bonusFor(this.zone).includes(b) : false }));
    if (c && this.synced.has(c.name)) { // abgehakt, aber vom Spiel noch nicht gemeldet
      let left = c.quest || 0; for (const b of list) if (b.kind === 'points' && b.done) { if (left >= PTS(b)) left -= PTS(b); else b.wait = true; }
    }
    return { zone: z, act, list };
  }

  // ------------------------------------------------------------- Overlay
  overlay() {
    const c = this.char(), b = c && this.builds.get(c.build);
    const s = this.state.settings;
    const base = { ready: !!b, char: c ? { name: c.name, cls: this.classDe(c.cls), level: c.level } : null, sync: !!c && this.synced.has(c.name), keys: s.keys, compact: s.compact, opacity: s.opacity, scale: s.scale };
    if (!b && !c?.free) return base;
    const pts = this.points(c), camp = this.campaign(c);
    const rewards = { zone: camp.zone, act: camp.act, here: camp.list.filter(x => x.here && !x.done), open: camp.list.filter(x => x.act < camp.act && !x.done && x.kind !== 'craft').length,
      missed: camp.list.filter(x => x.act <= camp.act && !x.done && !x.here && ['points', 'spirit', 'asc'].includes(x.kind)).slice(0, 4) };
    if (!b) return { ...base, ...rewards, ready: true, free: true, theme: 'cold', build: 'Ohne Build', points: pts, next: [], goal: null };
    const route = this.route(c), n = c.taken.length;
    const next = route.slice(n, n + Math.max(3, Math.min(6, pts.open))).map((id, i) => ({ ...this.node(id, b), nr: n + i + 1, now: i < pts.open }));
    // Ziel: naechster bedeutender Knoten, damit man weiss, wohin der Weg fuehrt
    const goalAt = route.findIndex((id, i) => i >= n && ['n', 'k', 'j'].includes(this.tree.nodes[id].t));
    const goal = goalAt >= 0 ? { ...this.node(route[goalAt], b), in: goalAt - n + 1 } : null;
    const sk = this.skills(b, c.level);
    const tips = b.tips.filter(([l]) => l <= c.level), tip = tips[tips.length - 1];
    const weapon = this.weaponHint(b, c);
    return { ...base, theme: this.theme(b), build: b.name, points: pts, next, goal, mini: this.mini(b, route, n, goalAt), skills: sk, ...rewards, tip: tip ? this.text(tip[1]) : null, weapon };
  }

  weaponHint(b, c) {
    const cls = b.weapon[0], best = this.items.bestBase(cls, c.level, b);
    const later = this.items.bases.filter(x => x.c === cls && x.w && x.l > c.level && !/^Rune/.test(x.n) && (!best || !best.w || baseHit(x, b.gear.dmg[0] === 'phys' ? 0.5 : 1) * x.w[2] > baseHit(best, b.gear.dmg[0] === 'phys' ? 0.5 : 1) * best.w[2])).sort((x, y) => x.l - y.l)[0];
    const cur = c.gear.weapon ? this.items.parse(c.gear.weapon) : null;
    const rate = cur ? this.items.rate(cur, { build: b, level: c.level }) : null;
    return { best: best?.d, at: best?.l, next: later?.d, nextAt: later?.l, grade: rate?.grade || null, score: rate?.score ?? null };
  }

  /** Ausschnitt des Baums rund um den naechsten Schritt. */
  mini(b, route, n, goalAt) {
    const cls = this.tree.cls(b.cls), N = this.tree.nodes, id = route[n];
    if (id === undefined) return null;
    const own = new Set([cls.start, ...route.slice(0, n)]), end = goalAt >= 0 ? Math.min(goalAt, n + 9) : n + 3, path = route.slice(n, end + 1);
    const pts = path.map(i => N[i]).concat([...this.tree.adj.get(id)].filter(i => own.has(i)).map(i => N[i]));
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const half = Math.max(620, (Math.max(...xs) - Math.min(...xs)) / 2 + 200), high = Math.max(300, (Math.max(...ys) - Math.min(...ys)) / 2 + 170);
    const rx = Math.max(half, high * 3.2) + 100, ry = Math.max(high, half * 0.9) + 100;
    const seen = {}, edges = [];
    for (const k in N) {
      const p = N[k];
      if (p.a || Math.abs(p.x - cx) > rx || Math.abs(p.y - cy) > ry) continue;
      seen[k] = { x: p.x, y: p.y, t: p.t, i: this.tree.view(+k, cls).i, s: own.has(+k) ? 1 : path.includes(+k) ? 2 : 0 };
    }
    for (const k in seen) for (const o of this.tree.adj.get(+k)) if (seen[o] && +k < o) edges.push([+k, o, (N[k].c && N[k].c[o]) || (N[o].c && N[o].c[k]) || null]);
    return { cx, cy, half, high, nodes: seen, edges, path, first: id };
  }

  // ------------------------------------------------------------- Items
  /** Eigene Preisschaetzung. { none } sagt, warum es keine gibt. */
  guess(it) {
    if (this.state.settings.est === false || it.kind !== 'gear' || it.rarity === 'unique' || it.flags.unid || !it.slot) return null;
    if (it.rarity !== 'rare') return { none: 'rare' };
    try { return this.estimator.guess(it, this.money?.() || undefined) || { none: 'data' }; } catch { return { none: 'data' }; } // fehlt die Datei, geht alles andere weiter
  }
  checkItem(text, opts = {}) {
    const it = this.items.parse(text);
    if (!it) return { ok: false, why: 'Halte die Maus im Spiel direkt über einen Gegenstand.' };
    const c = this.char(), b = opts.build ? this.builds.get(opts.build) : c && this.builds.get(c.build), level = opts.level || c?.level || it.reqLevel || 1;
    const head = { ok: true, name: it.name, base: it.base?.d || it.baseText, rarity: it.rarity, ilvl: it.ilvl || null, req: it.reqLevel || null, text: it.raw }, ask = this.prices.ask(it); if (ask) head.ask = ask;
    const est = this.guess(it); if (est) head.est = est;
    if (it.kind === 'gem') return { ...head, kind: 'gem', noBuild: !b, gem: this.gemAdvice(it.gem, b, level, it.raw) };
    const found = this.search(it, level, opts.tune); if (found) { const { url, off, ...m } = found; head.market = m; }
    if (it.kind !== 'gear') {
      const hit = Object.keys(CURRENCY).find(k => it.name === k || it.name.replace(/^(Größere|Perfekte) /, '') === k);
      return { ...head, kind: 'other', info: hit ? CURRENCY[hit] : /^Ungeschnittene/.test(it.name) ? `Rechtsklick, dann ${b ? 'den Skill oder die Unterstützung deines Builds' : 'einen Skill oder eine Unterstützung'} auswählen. Höhere Stufen zuerst für den Hauptangriff.` : /rune/i.test(it.name) ? 'Rune: In eine Fassung einsetzen. Waffe zuerst, dann Rüstung mit fehlenden Widerständen.' : 'Dafür gibt es keine Bewertung. Bewertet werden Waffen, Rüstung und Schmuck.' };
    }
    Object.assign(head, { all: this.items.general(it, level, this.stock), levels: this.items.affixLevels(it), show: it.show, grants: it.grants || [], needs: it.needs || null, nouse: !!it.flags.nouse });
    const own = c && !opts.build ? c : null, slot = this.pickSlot(it, b, own, level) || it.slot, worn = own?.gear[slot];
    if (own) Object.assign(head, this.versus(it, slot, b, own, level));
    const slots = own ? this.slotsFor(it).map(k => ({ key: k, label: this.slotLabel(k, it.cls, b), set: SET2.has(k) ? 2 : 1, short: this.handLabel(k, it.cls, b), now: own.gear[k] === it.raw })) : [];
    const old = worn && worn !== it.raw ? this.items.parse(worn) : null, equippedNow = !!worn && worn === it.raw;
    if (!b) return { ...head, ...this.plain(it, old, head.all, level, own, slot), kind: 'gear', clsDe: CLASS_DE[it.cls], noBuild: true, free: !!c?.free, slotKey: slot, slots, equippedNow, unid: !!it.flags.unid, level };
    const me = own && old ? this.me(own, slot, b, level) : null, r = this.items.rate(it, { build: b, level, equipped: old, me });
    if (r.fits?.ok === false) {
      delete r.compare; // Bogen gegen Dolch sagt nichts aus
      if (old && old.cls === it.cls) { // diese Waffenart wird getragen, auch wenn der Build sie nicht kennt
        const x = this.items.rate(it, { build: { ...b, id: `${b.id}*${it.cls}`, weapon: [it.cls] }, level, equipped: old, me });
        r.also = { where: SET2.has(slot) ? 'dein Set 2' : 'dich', verdict: x.verdict, delta: x.compare?.delta ?? 0, why: x.compare?.why, old: old.name };
      }
    }
    if (own && !worn && slot === 'offhand' && it.slot === 'weapon' && own.gear.weapon && r.fits?.ok) r.tips.unshift('Der Platz für deine zweite Waffe ist noch frei.');
    const de = l => l.map(x => CLASS_DE[x] || x).join(' oder ');
    return { ...head, ...r, slotKey: slot, slotDe: SLOT_DE[slot] || null, wants: de(b.weapon) + (b.set2?.length ? `, im zweiten Waffenset: ${de(b.set2)}` : ''), slots, equippedNow, level, build: b.name };
  }
  /** Suche auf der offiziellen Handelsseite. Hier entsteht nur die Adresse, abgefragt wird nichts. */
  search(it, level, tune) { return this.market.search(it, { ...tune, level, builds: this.stock, league: this.state.settings.league }); }
  priceUrl(text, tune) { const it = this.items.parse(text), s = it && this.search(it, this.char()?.level || it.reqLevel || 1, tune); return s && !s.none ? s.url : null; }
  /** Kleine Karte zum Verkaufspreis: welches Item und wonach dafuer gesucht wird. Ohne Item bleibt nur der Preis. */
  sellCard(text, tune) {
    const it = text && this.items.parse(text), level = this.char()?.level || it?.reqLevel || 1, found = it && this.search(it, level, tune);
    if (!found) return { ok: true, kind: 'sell', name: 'Dein Item', rarity: 'normal' };
    return { ok: true, kind: 'sell', name: it.name, rarity: it.rarity, base: it.base.d, text: it.raw, market: { league: found.league, what: found.what, on: found.on } };
  }
  /** Rat ohne Build: nur nach der allgemeinen Note, gegen das getragene Item. */
  plain(it, old, all, level, c, slot) {
    if (it.flags.unid || !all) return {};
    const o = old && this.items.general(old, level, this.stock), base = { grade: all.grade, score: all.score };
    if (o && old.cls !== it.cls && it.slot === 'weapon') return { ...base, verdict: this.items.otherKind(it, old, level) };
    let x = o && this.items.compare(it, old, this.styles(it, c), level, this.me(c, slot, null, level)), other = o && !x;
    const weak = x && it.slot !== 'weapon' && this.weaker(it, old, x, c, slot, level); if (weak) x = { ...weak.main, why: { ...weak.main.why, notes: [weak.note, ...weak.main.why.notes].slice(0, 2) } };
    return { ...base, verdict: other ? this.items.otherKind(it, old, level) : weak?.verdict && !(it.reqLevel > level) ? weak.verdict : this.items.advice(it, all.score, level, x), ...(x ? { compare: { ...x, old: { name: old.name, score: o.score, grade: o.grade } } } : {}) };
  }
  /** Traegt er noch eine andere Waffenart (Dolche und im zweiten Set eine Falle), kann das Item der einen nuetzen und der anderen schaden. Dann gilt der Vergleich fuer die erste Waffe (main), und das andere steht dabei. */
  weaker(it, old, x, c, slot, level) {
    const cls = k => { const w = c?.gear[k] && this.items.parse(c.gear[k]); return w?.slot === 'weapon' ? w.cls : null; }, main = cls('weapon') || cls('offhand'), me = this.me(c, slot, null, level);
    for (const k of new Set(['weapon2', 'offhand2'].map(cls))) {
      const list = k && main && k !== main && ![main, cls('offhand')].includes(k) ? this.items.users(it, this.stock).filter(b => b.weapon.includes(k)) : []; if (!list.length) continue;
      const own = this.items.users(it, this.stock).filter(b => b.weapon.includes(main)), a = this.builds.get(c.last)?.weapon.includes(main) || !own.length ? x : this.items.compare(it, old, own, level, me), b = this.items.compare(it, old, list, level, me && { ...me, hit: undefined, crit0: undefined });
      if (b.dmg > -3 || a.dmg - b.dmg < 5) continue;
      return { main: a, note: `Mit ${CLASS_DE[k]} (Waffenset 2) wird dein Schaden kleiner: etwa −${Math.abs(b.dmg)}\u00a0%.`, verdict: a.delta >= 3 && b.delta <= -3 ? `Besser mit ${CLASS_DE[main]}, schlechter mit ${CLASS_DE[k]}` : null };
    }
    return null;
  }
  /** Spielweisen, die zu den getragenen Waffen passen. Damit wird ohne Build verglichen. */
  styles(it, c) {
    const worn = ['weapon', 'offhand', 'weapon2'].map(k => c?.gear[k] && this.items.parse(c.gear[k])).filter(x => x && x.slot === 'weapon'), last = this.builds.get(c?.last);
    const use = (it.slot === 'weapon' ? [it] : worn).map(x => x.cls), hit = b => use.some(k => [...b.weapon, ...(b.offhand || [])].includes(k));
    if (last && !last.custom && hit(last) && this.items.fits(it, last).ok) return [last];
    const list = this.items.users(it, this.stock), own = list.filter(hit);
    return own.length ? own : list;
  }
  /**
   * Was der Charakter ohne das Item an diesem Platz schon hat: Widerstaende, Leben, Waffe.
   * Nur aus gespeicherter Ausruestung, angekreuzten Belohnungen und Skillpunkten. Fehlt davon zu viel, zaehlen uebliche Werte.
   */
  me(c, slot, b, level) {
    if (!c) return null;
    const second = SET2.has(slot), out = { gear: { fire: 0, cold: 0, light: 0, chaosres: 0 } }, body = ['helm', 'body', 'gloves', 'boots', 'belt', 'amulet', 'ring', 'ring2'];
    const at = k => (k !== slot && c.gear[k] ? this.items.parse(c.gear[k]) : null), worn = Object.keys(SLOT_DE).filter(k => SET2.has(k) === second || body.includes(k)).map(at).filter(Boolean);
    const sum = (cats, f = () => true) => worn.reduce((a, x) => a + x.mods.reduce((s, m) => s + (cats.includes(m.cat) && m.value !== null && f(m) ? m.value : 0), 0), 0), EL = { fire: 'Fire', cold: 'Cold', light: 'Lightning', chaosres: 'Chaos' };
    for (const k in EL) out.gear[k] = sum([k]) + (k === 'chaosres' ? 0 : sum(['allres'])) + sum(['twores'], m => m.ref.includes(EL[k]));
    out.full = body.filter(k => k !== slot && c.gear[k]).length >= 6;
    const main = ['weapon', 'offhand'].map(k => at(second ? k + '2' : k)).filter(x => x?.dps && x.slot === 'weapon');
    if (['weapon', 'offhand', 'weapon2', 'offhand2'].includes(slot)) out.other = main[0] || null;
    else if (main.length && main.every(x => x.props.aps)) { out.hit = main.reduce((a, x) => a + x.dps.total / x.props.aps, 0) / main.length; out.crit0 = (main[0].props.crit || 5) / 100; }
    if (!out.full) return out;
    const tree = c.taken.flatMap(id => this.tree.nodes[id]?.e || []), fromTree = re => tree.reduce((a, e) => a + +(e.match(re)?.[1] || 0), 0), attr = this.tree.cls(c.cls)?.attr || [10, 10, 10];
    const act = level >= 65 ? 7 : C.actOf(level).a, bonus = el => C.BONUS.reduce((a, x) => a + (x.kind === 'res' && c.bonus[x.id] && x.t.includes(el) ? +(x.t.match(/\+(\d+)/)?.[1] || 0) : 0), 0), all = fromTree(/^\+(\d+)% to all Elemental Resistances$/);
    out.res = { chaosres: out.gear.chaosres + fromTree(/^\+(\d+)% to Chaos Resistance$/) };
    for (const [k, de] of [['fire', 'Feuer'], ['cold', 'Kälte'], ['light', 'Blitz']]) out.res[k] = out.gear[k] - 10 * Math.min(6, act - 1) + bonus(de) + all + fromTree(new RegExp(`^\\+(\\d+)% to ${EL[k]} Resistance$`));
    const str = attr[0] + sum(['str', 'allattr']) + fromTree(/^\+(\d+) to (?:Strength|all Attributes)$/), L = Math.max(1, level);
    out.life = 16 + 12 * L + 2 * str + sum(['life']); out.incLife = (sum(['lifep']) + fromTree(/^(\d+)% increased maximum Life$/)) / 100;
    out.es = worn.reduce((a, x) => a + (x.props.es || 0), 0) * (1 + (sum(['esp']) + fromTree(/^(\d+)% increased maximum Energy Shield$/)) / 100);
    return out;
  }
  /** Gegenueberstellung mit dem, was gerade getragen wird: beide Haende oder Ringe, bei Waffen je Waffenset. */
  versus(it, slot, b, c, level) {
    if (it.flags.unid || !SLOT_DE[it.slot]) return { versus: null };
    const hands = ['weapon', 'offhand'].includes(it.slot), groups = hands ? [['weapon', 'offhand'], ['weapon2', 'offhand2']] : [this.slotsFor(it)], sets = [];
    groups.forEach((keys, i) => {
      const worn = keys.map(k => ({ k, it: c.gear[k] ? this.items.parse(c.gear[k]) : null })).filter(x => x.it && x.it.slot === it.slot && x.it.raw !== it.raw); // nie mit sich selbst
      if (!worn.length) return;
      const cols = worn.map(x => ({ slot: x.k, label: this.handLabel(x.k, x.it.cls, b), name: x.it.name, rarity: x.it.rarity, grade: this.items.general(x.it, level, this.stock)?.grade || '?' }));
      sets.push({ set: hands ? i + 1 : 0, on: c.gear[slot] === it.raw ? worn.some(x => x.it.cls === it.cls) : keys.includes(slot), cols, ...this.items.versus(it, worn.map(x => x.it)) });
    });
    return { versus: sets.find(x => x.on) || sets[0] || null, sets: sets.length > 1 ? sets : null };
  }
  /** Alle Plaetze, an die das Item im Spiel passt. Waffen gehen in beide Waffensets, egal was der Build empfiehlt. */
  slotsFor(it) {
    if (it.slot === 'ring') return ['ring', 'ring2'];
    if (it.slot === 'offhand') return ['offhand', 'offhand2'];
    if (it.slot !== 'weapon') return SLOT_DE[it.slot] ? [it.slot] : [];
    return DUAL.has(it.cls) ? ['weapon', 'offhand', 'weapon2', 'offhand2'] : ['weapon', 'weapon2'];
  }
  /**
   * Schon getragen? Dann dieser Platz. Sonst zuerst das passende Waffenset: Set 1 fuer die Waffen des Builds,
   * Set 2 fuer alles andere. Darin ein freier Platz, sonst der mit dem schwaecheren Item.
   */
  pickSlot(it, b, c, level = c?.level) {
    const all = this.slotsFor(it), at = k => (c.gear[k] ? this.items.parse(c.gear[k]) : null);
    if (!c || all.length < 2) return all[0] || null;
    const worn = all.find(k => c.gear[k] === it.raw);
    if (worn) return worn;
    let keys = all;
    if (it.slot !== 'ring') {
      const f = b ? this.items.fits(it, b) : { ok: false }, same = all.filter(k => at(k)?.cls === it.cls), first = f.main || f.off;
      // dieselbe Waffenart liegt schon irgendwo: dort bleiben, die freie zweite Hand daneben zaehlt mit
      if (!first && same.length) keys = all.filter(k => same.includes(k) || !c.gear[k] && same.some(x => SET2.has(x) === SET2.has(k) && !TWO_HANDS.has(at(x).cls)));
      else keys = all.filter(k => SET2.has(k) === !(first || !b));
      if (keys.length > 1 && c.gear[keys[0]] && TWO_HANDS.has(at(keys[0])?.cls)) return keys[0]; // daneben passt nichts
    }
    const free = keys.find(k => !c.gear[k]);
    if (free || keys.length < 2) return free || keys[0];
    const s = k => (b && this.items.fits(at(k), b).ok ? this.items.rate(at(k), { build: b, level })?.score : this.items.general(at(k), level, this.stock)?.score) ?? 0;
    return keys.reduce((a, k) => (s(k) < s(a) ? k : a));
  }
  /** Platz innerhalb eines Waffensets. */
  handLabel(slot, cls, b) {
    const two = DUAL.has(cls) || !cls && !SET2.has(slot) && (b?.offhand || []).some(x => slotOf(x) === 'weapon'), k = slot.replace(/^(weapon|offhand)2$/, '$1');
    return two && k === 'weapon' ? 'Waffe 1' : two && k === 'offhand' ? 'Waffe 2' : SLOT_DE[k];
  }
  slotLabel(slot, cls, b) {
    const l = this.handLabel(slot, cls, b);
    return /^(weapon|offhand)/.test(slot) ? `Set ${SET2.has(slot) ? 2 : 1}: ${l}` : l;
  }
  gemAdvice(g, b, level, raw) {
    if (!g) return null;
    const o = { d: g.d, at: g.l, support: g.k === 'u', info: (!b && PLAIN_INFO[g.n]) || SKILL_INFO[g.n] || gemText(raw) || g.h };
    if (!b) return o;
    if (g.k === 'u') {
      const uses = [];
      for (const [n, s] of this.phase(b, level).s) if (s.includes(g.n)) uses.push(this.de(n));
      o.uses = uses;
      o.fits = uses.length ? [] : this.phase(b, level).s.filter(([n]) => canSupport(g, this.gem.get(n))).map(([n]) => this.de(n)).slice(0, 4);
    } else {
      const ph = b.phases.filter(p => p.s.some(([n]) => n === g.n));
      o.inBuild = ph.length > 0; o.now = this.phase(b, level).s.some(([n]) => n === g.n);
      if (ph.length) { const i = b.phases.indexOf(ph[0]); o.from = Math.max(g.l, i ? b.phases[i - 1].to + 1 : 1); }
    }
    return o;
  }
  /** Gehen diese beiden zusammen in ein Waffenset? Neben eine Zweihandwaffe passt nichts, nur zum Bogen ein Koecher. Mit "Blut des Riesen" geht es auch bei Schwert, Axt und Streitkolben. */
  together(a, b, c) {
    const two = [a, b].filter(x => x && TWO_HANDS.has(x.cls)); if (!two.length || [a, b].some(x => x?.cls === 'Quiver') && two[0].cls === 'Bow') return true;
    return two.every(x => /^Two Hand/.test(x.cls)) && c.taken.some(id => (this.tree.nodes[id]?.e || []).some(e => /Two-Handed Axes, Maces and Swords in one hand/i.test(e)));
  }
  /** Die andere Hand im selben Waffenset. */
  partner(s) { return /^weapon/.test(s) ? s.replace('weapon', 'offhand') : /^offhand/.test(s) ? s.replace('offhand', 'weapon') : null; }
  /** Was fuer eine Zweihandwaffe weichen musste, kommt zurueck, wenn wieder Platz ist. */
  handBack(s, c) {
    const o = this.partner(s), was = o && c.before?.[o]; if (!was || c.gear[o] || Object.values(c.gear).includes(was)) return;
    if (c.gear[s] && !this.together(this.items.parse(c.gear[s]), this.items.parse(was), c)) return;
    c.gear[o] = was; delete c.before[o];
  }
  equip(text, slot, c = this.char()) {
    const it = this.items.parse(text);
    if (!c || !it || !it.slot) return false;
    const b = this.builds.get(c.build), keys = this.slotsFor(it), s = slot ? keys.find(k => k === slot) : this.pickSlot(it, b, c);
    if (!s) return false;
    this.lastGear = { c, gear: { ...c.gear }, before: { ...c.before } };
    const from = keys.find(k => k !== s && c.gear[k] === it.raw), old = c.gear[s], pair = from && SET2.has(from) === SET2.has(s), b4 = c.before = c.before || {};
    if (pair) { // andere Hand im selben Set oder anderer Ring: tauschen statt verdoppeln
      const o = old && this.items.parse(old);
      if (o && this.slotsFor(o).includes(from)) c.gear[from] = old; else delete c.gear[from];
    } else {
      if (from) { // lag im falschen Waffenset: dort kommt zurueck, was vorher gespeichert war
        delete c.gear[from];
        if (b4[from] && !Object.values(c.gear).includes(b4[from])) c.gear[from] = b4[from];
        delete b4[from]; this.handBack(from, c);
      }
      if (old && old !== it.raw) b4[s] = old; // fuer "Trage ich nicht"
    }
    c.gear[s] = it.raw;
    const o = this.partner(s); if (o && c.gear[o] && !this.together(it, this.items.parse(c.gear[o]), c)) { b4[o] = c.gear[o]; delete c.gear[o]; }
    return s;
  }
  /** Doch nicht getragen: Platz leeren, oder das zurueckholen, was vorher dort gespeichert war. */
  unequip(slot, c = this.char()) {
    if (!c?.gear[slot]) return null;
    const old = c.before?.[slot]; delete c.gear[slot];
    if (c.before) delete c.before[slot];
    if (!old || Object.values(c.gear).includes(old)) { this.handBack(slot, c); return null; }
    c.gear[slot] = old; this.handBack(slot, c);
    return this.items.parse(old).name;
  }
  /** Letztes Speichern ganz zuruecknehmen, auch wenn dabei getauscht wurde. */
  undoEquip() {
    const u = this.lastGear; this.lastGear = null;
    if (!u || u.c !== this.char()) return false;
    u.c.gear = u.gear; u.c.before = u.before;
    return true;
  }
  gear(c = this.char()) {
    const b = c && this.builds.get(c.build), out = [];
    for (const s in SLOT_DE) {
      const raw = c?.gear[s], it = raw ? this.items.parse(raw) : null, r = it && b ? this.items.rate(it, { build: b, level: c.level }) : null;
      out.push({ slot: s, label: this.slotLabel(s, it?.cls, b), name: it?.name || null, base: it?.base?.d || null, rarity: it?.rarity || null, score: r?.score ?? (it ? this.items.general(it, c.level, this.stock)?.score ?? null : null), grade: it ? this.items.general(it, c.level, this.stock)?.grade || null : null, bad: r?.bad?.[0] || null, text: raw || null });
    }
    return out;
  }

  exportBuild(id) {
    const b = this.builds.get(id);
    if (!b) return null;
    const c = this.char(), own = c && c.build === id;
    if (b.own) { const me = c?.cls === b.cls ? c : null, p = this.plan(b, me?.taken || []); return { build: b, data: toOwnFile({ tree: this.tree, build: b, order: p.order, ascOrder: this.ascPlan(b), have: p.fixed, quest: me?.quest || 0 }) }; }
    return { build: { ...b, short: this.text(b.short) }, data: toBuildFile({ tree: this.tree, gems: this.data.gems, build: { ...b, short: this.text(b.short) }, order: own ? this.route(c) : this.plan(b).order, ascOrder: this.ascPlan(b), texts: SKILL_INFO }) };
  }

  // ------------------------------------------------------------- Startdaten der Oberflaeche
  boot() {
    const cl = this.data.tree.classes.map(c => ({ n: c.n, d: c.d, start: c.start, asc: c.asc.filter(a => this.advisor.cls(c.n).asc.some(x => x.id === a.id)).map(a => ({ id: a.id, d: a.d })) }));
    return { classes: cl, ...this.advisor.meta(), basics: BASICS, leagues: LEAGUES, defs: DEF_NAME, types: TYPES,
      skills: mainSkills(this.data.gems).map(g => ({ n: g.n, d: g.d, l: g.l, w: g.w, type: ['chaos', 'cold', 'fire', 'lightning'].find(t => g.t.includes(t)) || 'phys', r: g.r, kind: this.advisor.by.get(g.n).kind })).sort((a, b) => a.d.localeCompare(b.d, 'de')) };
  }
  view() {
    const c = this.char(), b = c && this.builds.get(c.build);
    return { active: this.state.active, settings: this.state.settings, chars: Object.values(this.state.chars).map(x => ({ name: x.name, cls: x.cls, clsDe: this.classDe(x.cls), level: x.level, build: x.build })),
      char: c ? { ...c, clsDe: this.classDe(c.cls), points: this.points(c), sync: this.synced.has(c.name) } : null, builds: [...this.builds.values()].map(x => this.buildInfo(x)),
      route: c ? this.route(c) : [], overlay: this.overlay(), campaign: this.campaign(c), gear: c ? this.gear(c) : [], buildId: b?.id || null };
  }
}

module.exports = { Core, DEFAULT_SETTINGS, SLOT_DE, slotOf };
