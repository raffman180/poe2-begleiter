'use strict';
/*
 * Rechnet aus, fuer wie viel man ein Item einstellen kann: aus den Angeboten aehnlicher Items, die gerade laufen.
 *
 * Die Angebote kommen immer vom Spieler: Er kopiert die Handelsseite selbst (Strg+A, Strg+C) oder tippt die Preise ein.
 * Das Programm fragt die Handelsseite nicht ab und liest sie nicht aus, das verbieten die Regeln von GGG.
 * Von der kopierten Seite bleiben nur Anzahl und Preise uebrig, keine Namen von Verkaeufern.
 */
const EX = 'Exalted Orb', DIV = 'Divine Orb', CHAOS = 'Chaos Orb';
const WORDS = { [EX]: ['Erhabene Sphäre', 'Erhabene Sphären'], [DIV]: ['Göttliche Sphäre', 'Göttliche Sphären'], [CHAOS]: ['Chaossphäre', 'Chaossphären'] };
const UNITS = { ex: EX, div: DIV, chaos: CHAOS };
const SHORT = { exalted: EX, exalts: EX, exalt: EX, exa: EX, ex: EX, e: EX, divines: DIV, divine: DIV, div: DIV, d: DIV, chaos: CHAOS, c: CHAOS };
const NEAR = 1.4, ROUND = 0.15; // so eng beieinander gelten Preise als derselbe Marktpreis / so viel darf das Runden aendern
const MAX_TEXT = 600000;        // eine lange Trefferliste hat etwa 100000 Zeichen
const NUM = '\\d{1,3}(?:[.,]\\d{3})+|\\d+(?:[.,]\\d+)?';
const clean = s => s.toLowerCase().replace(/\s+/g, ' ').trim(), quote = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
/** "1.500" und "1,500" sind Tausender, "1.5" und "1,5" ein Komma. */
const number = s => (/^\d{1,3}([.,]\d{3})+$/.test(s) ? +s.replace(/[.,]/g, '') : +s.replace(',', '.'));
const mid = a => (a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2);
const isItem = t => /^\s*(Gegenstandsklasse|Seltenheit|Item Class|Rarity): /.test(t);

class Sell {
  constructor(wares) {
    this.names = new Map(); this.de = new Map();
    for (const [en, de, type] of wares) if (type === 'Currency') { this.de.set(en, de); for (const n of [en, de]) this.names.set(clean(n), en); }
    const all = [...this.names.keys()].sort((a, b) => b.length - a.length).map(quote).join('|');
    this.price = new RegExp(`(?<![\\d.,])(${NUM})\\s*([×✕x])?\\s*(${all})n?(?!\\p{L})`, 'giu');
  }

  /** Alle Preise aus der kopierten Handelsseite: [{ n, cur }]. Leer, wenn es keine ist. */
  offers(text) {
    const t = String(text || '').slice(0, MAX_TEXT); if (!t || isItem(t)) return [];
    const hit = [...t.matchAll(this.price)].map(m => ({ n: number(m[1]), x: !!m[2], cur: this.names.get(clean(m[3])) })).filter(o => o.n > 0 && o.cur);
    const sure = hit.filter(o => o.x); // so schreibt die Seite ihre Preise: 5×Erhabene Sphäre
    return (sure.length ? sure : hit).map(({ n, cur }) => ({ n, cur }));
  }
  /** Von Hand getippt: "5, 6, 8" in einer Waehrung oder "5 ex, 1 div". Ein Komma trennt hier immer. */
  typed(text, unit) {
    const t = String(text || '').trim(); if (!t || t.length > 300) return [];
    const out = []; let rest = t.replace(/(\d{1,3}(?:\.\d{3})+|\d+(?:\.\d+)?)\s*([a-z]+)?/gi, (_, n, w) => { const cur = w ? SHORT[w.toLowerCase()] : UNITS[unit] || EX; if (cur) out.push({ n: number(n), cur }); return cur ? '' : '?'; });
    return /[^\s,;/+-]/.test(rest) ? [] : out.filter(o => o.n > 0 && o.n < 1e6).slice(0, 100);
  }

  /** Wechselkurse in Erhabenen Sphaeren, aus der Preisliste fuer Waehrung. */
  rates(data) {
    const r = new Map([[EX, 1]]); if (!data?.lines || !(data.ex > 0)) return r;
    for (const l of data.lines) if (l.v > 0) r.set(l.n, l.v * data.ex);
    r.set(EX, 1); r.set(DIV, data.ex); if (data.chaos > 0) r.set(CHAOS, data.ex / data.chaos);
    return r;
  }
  /** Kurse braucht es nur, wenn verschiedene Waehrungen dabei sind. */
  mixed(offers) { return new Set(offers.map(o => o.cur)).size > 1; }

  /**
   * Der Vorschlag. Angebote sind Wuensche, keine Verkaeufe: Gekauft wird zuerst das Guenstige. Deshalb zaehlt, wo mehrere
   * Angebote dicht beieinander anfangen. Einzelne Lockpreise darunter und Mondpreise darueber aendern daran nichts.
   */
  suggest(offers, data) {
    if (!offers?.length) return null;
    let rates = this.rates(data), use = offers.filter(o => rates.has(o.cur));
    if (rates.size === 1 && offers.some(o => o.cur !== EX)) { // Kurse unbekannt: nur die haeufigste Waehrung zaehlt
      const by = new Map(); for (const o of offers) by.set(o.cur, (by.get(o.cur) || 0) + 1);
      const top = [...by].sort((a, b) => b[1] - a[1])[0][0]; use = offers.filter(o => o.cur === top); rates = new Map([[top, 1]]);
    }
    if (!use.length) return null;
    const all = use.map(o => ({ cur: o.cur, v: o.n * rates.get(o.cur) })).sort((a, b) => a.v - b.v), v = all.map(o => o.v), n = v.length;
    const need = n >= 8 ? 3 : n >= 4 ? 2 : 1, last = Math.ceil(n / 3); let start = 0;
    for (let i = 0; i < last; i++) if (v.filter(x => x >= v[i] && x <= v[i] * NEAR).length >= need) { start = i; break; }
    const near = all.slice(start, start + 5), first = near.map(o => o.v), list = mid(first), rest = mid(v.slice(start));
    const quick = Math.min(first[0], list * 0.9), wait = Math.min(list * 1.8, Math.max(list * 1.2, rest));
    // Vorgeschlagen wird die Waehrung, in der auch die Nachbarn einstellen, solange es dort glatt aufgeht
    const votes = c => near.filter(o => o.cur === c).length, order = [...rates.keys()].filter(c => WORDS[c] || rates.size === 1).sort((a, b) => votes(b) - votes(a) || (b === DIV) - (a === DIV) || (b === EX) - (a === EX));
    const smooth = (x, c) => { const y = x / rates.get(c); return y >= 0.95 && Math.abs(Math.round(y) - y) / y <= ROUND; };
    const show = (x, c0) => {
      const cur = [c0, ...order].find(c => c && smooth(x, c)) || order.filter(c => x >= 0.95 * rates.get(c)).sort((a, b) => rates.get(a) - rates.get(b))[0];
      return cur ? { n: Math.round(x / rates.get(cur)), cur } : { n: 1, cur: order.slice().sort((a, b) => rates.get(a) - rates.get(b))[0], less: true };
    };
    const a = show(list), b = show(quick, a.cur), c = show(wait, a.cur), say = p => this.words(p), part = (p, v) => ({ ex: !rates.has(EX) ? null : p.less ? v : p.n * rates.get(p.cur), n: p.less ? '< 1' : p.n.toLocaleString('de-DE'), unit: (WORDS[p.cur] || [this.de.get(p.cur) || p.cur])[p.n === 1 ? 0 : 1] || this.de.get(p.cur) || p.cur });
    const wide = first.at(-1) / first[0], unsure = n < 5 ? 'few' : wide > 3 ? 'wide' : null;
    return { parts: { list: part(a, list), quick: b.less || say(b) === say(a) ? null : part(b, quick), wait: say(c) === say(a) ? null : part(c, wait) }, // ex: derselbe Preis in Erhabenen, wenn der Kurs bekannt ist
       trust: unsure ? 'gering' : n >= 8 && wide <= 1.6 ? 'hoch' : 'mittel', list: say(a), quick: b.less || say(b) === say(a) ? null : say(b), wait: say(c) === say(a) ? null : say(c), count: n, skipped: start, ignored: offers.length - n, unsure };
  }

  /** Preis in Worten. */
  words({ n, cur, less }) { const [one, many] = WORDS[cur] || [this.de.get(cur) || cur, this.de.get(cur) || cur]; return less ? `weniger als 1 ${one}` : `${n.toLocaleString('de-DE')} ${n === 1 ? one : many}`; }
}

module.exports = { Sell, isItem };
