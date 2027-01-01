'use strict';
/*
 * Ordnet einem Item seinen Preis zu. Hier wird nur gerechnet, geladen wird in ../pricefeed.js.
 *
 * Feste Preise gibt es fuer alles, was immer gleich ist: Waehrung, Runen, Essenzen, Omen, rohe Gemmen
 * und einzigartige Items. Seltene Items sind Einzelstuecke, dafuer gibt es nur die Suche (market.js).
 */
const FRESH = 10 * 60e3;       // oefter nachfragen bringt nichts: So lange haelt die Quelle ihre Antwort selbst fest
const REV = 2;                 // Aufbau der gespeicherten Listen. Seit 2 mit dem Verlauf der letzten 7 Tage
const FEW = 10, THIN = 1;      // so wenige Angebote / so wenig Handel (in Goettlichen Sphaeren): unsicher

const UNIQUE = {
  Belt: 'UniqueAccessories', Ring: 'UniqueAccessories', Amulet: 'UniqueAccessories', Jewel: 'UniqueJewels', Flask: 'UniqueFlasks', Charm: 'UniqueCharms',
};
/** Bezeichnung der Liste, in der ein einzigartiges Item dieser Klasse steht. */
const uniqueList = (items, cls) => UNIQUE[cls] || (items.isWeapon(cls) || ['Wand', 'Staff', 'Sceptre'].includes(cls) ? 'UniqueWeapons' : 'UniqueArmours');
const clean = s => String(s || '').toLowerCase().trim();

class Prices {
  constructor(items, wares) {
    this.items = items; this.wares = new Map();
    for (const [en, de, type] of wares) for (const n of [de, en]) if (!this.wares.has(clean(n))) this.wares.set(clean(n), { en, de, type });
  }

  /** Die Frage nach dem Preis einer erkannten Sache: Stapelbares oder einzigartiges Item. null: kein fester Preis. */
  asked(name, unique) {
    if (!unique) { const w = this.wares.get(clean(name)); return w ? { list: 'exchange', type: w.type, name: w.en, de: w.de, count: 1 } : null; }
    const u = this.items.unique.get(clean(name)), base = u && this.items.byName.get(clean(u.base)); return base ? { list: 'stash', type: uniqueList(this.items, base.c || base.cls), name: u.en, de: u.de, any: true, corrupted: false, count: 1 } : null; // am Bild ist nicht zu sehen, welche Basis es ist und ob es verderbt ist
  }
  /**
   * Was ist ein Fach oder das Inventar wert? place kommt aus stash.js, dataOf({ list, type }) gibt die geladene Liste oder null.
   * extra: Preise aus der Item-Pruefung, [{ cell, name, ask } oder { cell, name, div, est }]. chaos: so viele Chaossphaeren gibt es fuer eine Goettliche.
   * state je Platz: ok, load (Liste fehlt noch), none (kein Preis bekannt), count (Anzahl nicht lesbar), name (nicht erkannt), gear (noch nicht geprueft).
   */
  hoard(place, dataOf, extra = [], chaos = null) {
    const priced = (o, ask, count) => {
      if (!ask) return { ...o, state: 'none' };
      const d = dataOf(ask), name = ask.de || o.name; if (!d) return { ...o, name, state: d === null ? 'load' : 'none' };
      const p = this.answer({ ...ask, count: 1 }, d); if (p.state !== 'ok' || !(p.chaos > 0)) return { ...o, name, state: 'none' };
      return count === null ? { ...o, name, state: 'count' } : { ...o, name, state: 'ok', chaos: p.chaos * count, div: p.div * count, est: ask.list === 'stash' && p.unsure };
    };
    const known = (o, e) => (e.div > 0 && chaos > 0 ? { ...o, name: e.name, count: 1, state: 'ok', chaos: e.div * chaos, div: e.div, est: !!e.est } : priced({ ...o, name: e.name, count: e.ask?.count || 1 }, e.ask, e.ask?.count || 1));
    const has = (g, cell) => { const c = cell % 12 - g.cell % 12, r = Math.floor(cell / 12) - Math.floor(g.cell / 12); return c >= 0 && r >= 0 && c < g.w && r < g.h; };
    const items = place.items.map(i => { const o = { box: i.box, count: i.count, key: i.name, name: i.name }, e = i.cell !== undefined && extra.find(x => x.cell === i.cell); return e ? known({ ...o, key: e.name }, e) : i.name ? priced(o, this.asked(i.name), i.count) : { ...o, state: 'name' }; });
    for (const g of place.gear || []) { const o = { box: g.box, count: 1, key: g.unique ? g.name : `${place.kind}${g.cell}`, name: g.name || null, gear: true }, e = extra.find(x => has(g, x.cell)); items.push(e ? known(o, e) : g.unique ? (g.name ? priced(o, this.asked(g.name, true), 1) : { ...o, state: 'name' }) : { ...o, state: 'gear' }); }
    const by = new Map(); for (const i of items) if (i.chaos) { const b = by.get(i.key) || { key: i.key, name: i.name, count: 0, chaos: 0, est: false }; b.count += i.count; b.chaos += i.chaos; b.est ||= i.est; by.set(i.key, b); }
    const sum = k => items.reduce((a, i) => a + (i[k] || 0), 0), n = s => items.filter(i => i.state === s).length;
    return { kind: place.kind, area: place.area, hidden: place.hidden, items, chaos: sum('chaos'), div: sum('div'), est: items.some(i => i.est), best: [...by.values()].sort((a, b) => b.chaos - a.chaos), load: n('load'), none: n('none'), unread: n('count') + n('name'), gear: n('gear') };
  }
  /** Welche Preislisten braucht man dafuer? [{ list, type }] */
  types(places) { const all = places.flatMap(p => [...p.items.map(i => i.name && this.asked(i.name)), ...(p.gear || []).map(g => g.name && this.asked(g.name, true)), ...(p.extra || []).map(e => e.ask)]).filter(Boolean); return [...new Map(all.map(({ list, type }) => [list + type, { list, type }])).values()]; }

  /** Wonach muss man fuer dieses Item sehen? null, wenn es keinen festen Preis haben kann. */
  ask(it) {
    if (!it) return null;
    if (it.rarity === 'unique' && it.kind === 'gear') {
      if (it.flags.unid || !it.unique) return null;
      return { list: 'stash', type: uniqueList(this.items, it.cls), name: it.unique.en, base: it.base.n, corrupted: !!it.flags.corrupted, count: 1 };
    }
    if (it.kind === 'gear') return null;
    const level = it.reqLevel || +(it.raw.match(/^(?:Gegenstandsstufe|Item Level): (\d+)/m) || [])[1], w = this.wares.get(clean(it.name)) || this.wares.get(clean(`${it.name} (Stufe ${level})`)) || this.wares.get(clean(`${it.name} (Level ${level})`));
    if (!w) return null;
    const stack = (it.raw.match(/^(?:Stapelgröße|Stack Size): ([\d.,]+)/m) || [])[1];
    return { list: 'exchange', type: w.type, name: w.en, count: Math.max(1, Math.min(1e6, +(stack || '1').replace(/[.,]/g, '') || 1)) };
  }

  /** Preis aus einer geladenen Liste. money: die Waehrungsliste, damit auch der Verlauf in Chaossphaeren stimmt. */
  answer(ask, data, money = data) {
    if (!data?.lines) return { state: 'none' };
    let hit;
    if (ask.list === 'stash') {
      const all = data.lines.filter(l => l.n === ask.name), base = ask.any ? all : all.filter(l => l.b === ask.base), same = base.filter(l => l.c === ask.corrupted);
      hit = (same.length ? same : base).sort((a, b) => b.q - a.q)[0];
    } else hit = data.lines.find(l => l.n === ask.name);
    if (!hit || !(hit.v > 0) || !(data.ex > 0)) return { state: 'none' };
    const unsure = ask.list === 'stash' ? hit.q < FEW : hit.q < THIN;
    return { state: 'ok', ex: hit.v * data.ex, div: hit.v, chaos: data.chaos > 0 ? hit.v * data.chaos : null, count: ask.count, unsure, unique: ask.list === 'stash', time: data.seen, trend: unsure ? null : trend(hit, money) };
  }
}

/**
 * Wie sich der Preis in 7 Tagen veraendert hat: { pct, line, unit } oder null. Die Quelle misst in ihrer Leitwaehrung.
 * Der Preis steht auf der Karte in Chaossphaeren, also wird auch der Verlauf darauf umgerechnet. Nur die Chaossphaere selbst zaehlt in Goettlichen.
 */
function trend(hit, money) {
  const of = n => money?.lines?.find(l => l.n === n)?.t, self = hit.n === 'Chaos Orb', a = hit.t, b = of(self ? 'Divine Orb' : 'Chaos Orb'); if (!a || !b || a.length !== b.length) return null;
  const line = [1, ...a.map((x, i) => (1 + x / 100) / (1 + b[i] / 100))]; return { pct: Math.round((line.at(-1) - 1) * 100), line, unit: self ? 'div' : 'chaos' };
}
/** Tageswerte in Prozent gegen den Anfang. Nur, wenn alles da ist. */
const days = t => (Array.isArray(t?.data) && t.data.length > 1 && t.data.every(x => Number.isFinite(x) && x > -100) ? t.data : undefined);

/** Aus der grossen Antwort bleibt nur, was gebraucht wird. null, wenn sie nicht passt. */
function slim(j, list) {
  const r = j?.core?.rates; if (!Array.isArray(j?.lines) || !r) return null;
  // Alles in Goettliche Sphaeren umrechnen, auch wenn die Quelle einmal eine andere Leitwaehrung nimmt
  const inDiv = j.core.primary === 'divine' ? 1 : +r.divine, ex = j.core.primary === 'exalted' ? 1 : +r.exalted, chaos = j.core.primary === 'chaos' ? 1 : +r.chaos;
  if (!(inDiv > 0) || !(ex > 0)) return null;
  const name = new Map((j.items || []).map(i => [i.id, i.name]));
  return { rev: REV, ex: ex / inDiv, chaos: chaos > 0 ? chaos / inDiv : 0, lines: j.lines.map(l => (list === 'stash' ? { n: l.name, b: l.baseType, c: !!l.corrupted, v: +l.primaryValue * inDiv, q: +l.listingCount || 0, t: days(l.sparkLine) } : { n: name.get(l.id), v: +l.primaryValue * inDiv, q: (+l.volumePrimaryValue || 0) * inDiv, t: l.id === j.core.primary && days(l.sparkline) ? l.sparkline.data.map(() => 0) : days(l.sparkline) })).filter(l => l.n && l.v > 0) };
}

module.exports = { Prices, slim, FRESH, REV };
