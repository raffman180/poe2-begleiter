'use strict';
/*
 * Eigene Preisschaetzung fuer seltene Items. Rechnet nur auf diesem PC, ohne Internet und ohne Anmeldung.
 *
 * tools/build_price.py hat aus Hunderttausenden Handelsangeboten gelernt, welche Werte wie viel kosten. Hier wird ein
 * Item in dieselben Zahlen zerlegt, dann passiert zweierlei: Die gelernten Baeume sagen, was solche Items kosten. Und die
 * Suche sieht in den gespeicherten Angeboten nach, was die billigsten kosten, die in allem Wichtigen mindestens so gut sind.
 * Teurer als die ist kein Item wert, denn jeder Kaeufer naehme zuerst das andere. Alles in Goettlichen Sphaeren.
 *
 * Heraus kommt ein einziger Preis, naemlich einer, zu dem es auch verkauft wird. Angebote sind Wuensche, und wer die Mitte davon
 * verlangt, bleibt oft darauf sitzen. Deshalb liegt er nahe am billigen Ende und nie ueber einem, das mindestens so gut ist.
 */
const fs = require('fs'), path = require('path');

const TWO = { 'Body Armour': 2, Staff: 2, Bow: 2, Crossbow: 2, 'Two Hand Mace': 2, 'Two Hand Sword': 2, Trap: 2, Quarterstaff: 2, Spear: 2, Talisman: 2 }; // so viele Fassungen sind normal, sonst eine
const SHIELD = /^(Targe|Crest Shield|Tower Shield)$/, NUM = /\d+(?:\.\d+)?/g, METRE = /\b\d+(?:\.\d+)?\s*(?:-\s*\d+(?:\.\d+)?)?\s*m\b/gi;
const DEF = /^#% increased (?:armour|evasion rating|energy shield|armour and energy shield|armour and evasion|evasion and energy shield|armour, evasion and energy shield)$/;
const FLAT = /^# to (?:armour|evasion rating|maximum energy shield)$/, BLOCK = /^#% increased block chance$/, RUNE_DEF = '#% increased armour, evasion and energy shield';
const HIT = /^(?:#% increased (?:attack speed|physical damage)|#% to critical hit chance|adds # to # (?:chaos|cold|fire|lightning|physical) damage)$/; // steckt schon im Schaden pro Sekunde
const PAIR = [/\bto (strength|dexterity|intelligence) and (strength|dexterity|intelligence)\b/i, /\bto (fire|cold|lightning|chaos) and (fire|cold|lightning|chaos) resistances?\b/i];
const DMG = ['physical', 'fire', 'cold', 'lightning', 'chaos'], NORM = ['ar_norm', 'ev_norm', 'es_norm'], ALL = /^(?:#% to all elemental resistances|# to all attributes)$/;
const ELE = /^#% to (?:fire resistance|cold resistance|lightning resistance|all elemental resistances)$/, ATTR = /^# to (?:strength|dexterity|intelligence|all attributes)$/;
const WIDE = 5; // liegen guenstige und teure Angebote weiter auseinander, traf die Schaetzung in den Tests deutlich seltener
const MAKES = Math.log(1.3); // ab so viel Aufpreis heisst es: Dieser Wert macht den Preis
// Qualitaet auf Ringen und Amuletten verstaerkt nur eine Art Werte. Verglichen wird ohne sie.
const TYPED = [[/leben|life/i, / life|as life/], [/mana/i, / mana|as mana/], [/verteid|defen[cs]e/i, /armour|evasion|energy shield/], [/attribut/i, /to (?:all attributes|dexterity|intelligence|strength)$/], [/feuer|fire/i, /fire|all (?:maximum )?elemental/], [/kälte|cold/i, /cold|all (?:maximum )?elemental/],
  [/blitz|lightning/i, /lightning|all (?:maximum )?elemental/], [/physi/i, /physical/], [/angriff|attack/i, /to attacks$/], [/zauber|caster/i, /cast speed|spell damage/], [/chaos/i, /chaos/], [/tempo|geschwindigkeit|speed/i, /cast speed/]];

/** Ein Wert vom Item als Muster und Zahl, so wie er in den Handelsdaten steht: "+45 to maximum Life" wird "# to maximum life", 45. */
function pattern(text) {
  const s = text.toLowerCase().trim().replace(/^\+\s*/, '').replace(/\s+/g, ' '), hold = []; const bare = s.replace(METRE, x => { hold.push(x); return '\u0001'; });
  const n = (bare.match(NUM) || []).map(Number); let i = 0;
  return { key: bare.replace(NUM, '#').replace(/\u0001/g, () => hold[i++].replace(NUM, '#')), value: n.length ? (n[0] + n[n.length - 1]) / 2 : 1, low: n[0], high: n[n.length - 1] };
}
/** "+10 to Strength and Dexterity" zaehlt als zwei Werte. */
function split(text) {
  for (const re of PAIR) { const m = text.match(re); if (m && m[1].toLowerCase() !== m[2].toLowerCase()) return [m[1], m[2]].map(x => text.replace(re, re === PAIR[0] ? `to ${x}` : `to ${x} Resistance`)); }
  return [text];
}

class Estimator {
  constructor(dir = path.join(__dirname, '..', 'data')) { this.dir = dir; }

  /** Erst beim ersten Item laden: beim Start braucht das niemand. */
  load() {
    if (this.info) return this.info;
    const info = JSON.parse(fs.readFileSync(path.join(this.dir, 'price.json'), 'utf8')); if (fs.statSync(path.join(this.dir, 'price.bin')).size !== info.size) throw new Error('price.bin passt nicht zu price.json');
    for (const S of Object.values(info.slots)) S.ix = new Map(S.f.map((f, i) => [f, i]));
    return (this.info = info);
  }
  /** Baeume und Angebote einer Item-Art. Geladen wird nur, was gerade gebraucht wird. */
  block(key) {
    const S = this.load().slots[key]; if (S.tree) return S;
    const b = Buffer.alloc(S.size), file = fs.openSync(path.join(this.dir, 'price.bin'), 'r'); try { fs.readSync(file, b, 0, S.size, S.pos); } finally { fs.closeSync(file); }
    let at = b.byteOffset; const take = (T, n) => { const x = new T(b.buffer, at, n); at += n * T.BYTES_PER_ELEMENT; return x; }, sum = a => a.reduce((p, q) => p + q, 0), n = S.m.map(m => sum(m.sizes));
    const val = n.map(k => take(Float32Array, k)), lev = take(Float32Array, sum(S.o.lev)), price = take(Uint16Array, S.o.n), feat = n.map(k => take(Uint8Array, k)), jump = n.map(k => take(Uint8Array, k)), [count, col, code] = [S.o.n, S.o.all, S.o.all].map(k => take(Uint8Array, k));
    let from = 0; S.lev = S.o.lev.map(k => lev.subarray(from, (from += k))); S.pool = { price, count, col, code }; S.tree = S.m.map((m, i) => ({ ...m, val: val[i], feat: feat[i], jump: jump[i] })); return S;
  }

  /** Welche Tabelle gilt fuer das Item? null, wenn es keine gibt. */
  slot(it) {
    if (!it || it.kind !== 'gear' || it.rarity !== 'rare' || it.flags.unid || !it.base) return null;
    const k = SHIELD.test(it.cls) ? 'Shield' : it.cls === 'Jewel' ? it.base.n : it.cls; return this.load().slots[k] ? k : null;
  }

  /** Wechselkurse vom Tag der Angebote: so viele Erhabene und Chaossphaeren gab es fuer eine Goettliche. null, wenn die Datei fehlt. */
  rates() { try { const { rate, chaos } = this.load(); return { ex: rate, chaos }; } catch { return null; } }

  /** Zerlegt ein Item in die Zahlen des Modells: { x, lost, from }. from sagt, welcher Wert vom Item wo gelandet ist: { text, line, parts: [[Name, Zahl]] }. */
  features(it, key = this.slot(it)) {
    const S = this.load().slots[key], raw = new Map(), lost = [], from = [], p = it.props, add = (k, v) => raw.set(k, (raw.get(k) || 0) + v);
    const q = 1 + (p.quality || 0) / 100, line = (it.raw.match(/^(?:Qualität|Quality) \((.+?)\)/m) || [])[1], typed = line && TYPED.find(([re]) => re.test(line))?.[1], rune = { pct: 0, def: 0, phys: 0, fire: 0, cold: 0, lightning: 0, chaos: 0 }; let inc = 0;
    it.mods.forEach((m, line) => {
      if (m.type === 'rune') { // Runen kann jeder selbst einsetzen: Sie werden herausgerechnet
        for (const t of m.en ? split(m.en) : []) { const { key: k, value } = pattern(t), d = k.match(/^adds # to # (\w+) damage$/); if (k === '#% increased physical damage') rune.pct += value; else if (d && d[1] in rune) rune[d[1]] += value; else if (k === RUNE_DEF) rune.def += value; }
        return;
      }
      if (!m.en) return lost.push(m.text);
      const parts = [];
      for (const t of split(m.en)) {
        const r = pattern(t); let k = r.key, v = r.value; if (DEF.test(k)) inc = Math.max(inc, v);
        const inside = (S.ix.has('dps_total') && HIT.test(k)) || (S.ix.has('~def') || NORM.some(n => S.ix.has(n))) && (DEF.test(k) || FLAT.test(k)) || (S.ix.has('block_norm') && BLOCK.test(k));
        if (inside) { parts.push([HIT.test(k) ? '~dps' : '~def', v]); continue; }
        if (!S.ix.has(k)) { if (!/ reduced attribute requirements$/.test(k)) lost.push(m.text); continue; }
        if (typed?.test(k)) v /= q; add(k, v); parts.push([k, v]);
      }
      if (parts.length) from.push({ text: m.text, line, parts });
    });
    if (p.aps && S.ix.has('dps_total')) {
      const avg = this.damage(it); let sum = 0;
      for (const d of DMG) { const a = Math.max(0, (d === 'physical' ? avg[d] / (q * (1 + rune.pct / 100)) - rune.phys : avg[d] - rune[d])) * p.aps; raw.set(`dps_${d}`, a); sum += a; }
      raw.set('dps_total', sum);
    }
    if (p.crit) raw.set('crit_chance', p.crit);
    const cut = (1 + inc / 100) / (q * (1 + (inc + rune.def) / 100)); for (const [n, v] of [['ar_norm', p.arm], ['ev_norm', p.eva], ['es_norm', p.es]]) if (v) raw.set(n, v * cut);
    if (p.block) raw.set('block_norm', p.block); if (p.sockets) raw.set('extra_sockets', Math.max(0, p.sockets - (TWO[key] || 1)));
    for (const g of it.grants || []) { // "Stufe 5 Blutiges Gelage"
      const m = g.match(/^(?:Stufe|Level) (\d+) (.+)$/), gem = m && this.gem?.(m[2]); if (!m) continue; raw.set('skill_value', +m[1]); if (gem) raw.set(`level # ${gem.toLowerCase()}`, +m[1]);
    }
    return { x: this.vector(S, raw), lost: [...new Set(lost)], from };
  }

  /** Mittlerer Schaden je Art. Steht beim Elementarschaden keine Art dabei, entscheidet der Zusatzschaden auf dem Item. */
  damage(it) {
    const p = it.props, mid = r => (r ? (r[0] + r[1]) / 2 : 0), out = { physical: mid(p.phys), fire: mid(p.fire), cold: mid(p.cold), lightning: mid(p.light), chaos: mid(p.chaos) };
    const l = (it.raw.match(/^(?:Elementarschaden|Elemental Damage): (.*)$/m) || [])[1]; if (!l) return out;
    const parts = [...l.matchAll(/(\d+)[-–](\d+)[^,]*?(?:\((fire|cold|lightning)\)|(?=,|$))/g)], has = DMG.slice(1, 4).filter(d => it.mods.some(m => m.en && new RegExp(`^adds [\\d.]+ to [\\d.]+ ${d} damage$`, 'i').test(m.en)));
    parts.forEach((m, i) => { const d = m[3] || has[Math.min(i, has.length - 1)] || 'fire'; out[d] += (+m[1] + +m[2]) / 2; }); return out;
  }

  /** Alle Zahlen in der Reihenfolge des Modells. Ganz hinten steht, was die Wertkurven zusammen sagen. */
  vector(S, raw) {
    const x = new Float32Array(S.f.length + 1), g = k => raw.get(k) || 0; let mods = 0;
    S.f.forEach((f, i) => { if (f[0] === '~') return; const v = g(f); x[i] = Math.abs(v) < 0.02 ? 0 : Math.round(v * 100) / 100; if (x[i] && !/^(?:extra_sockets|crit_chance|skill_value|(?:ar|ev|es|block)_norm|dps_.*)$/.test(f)) mods++; });
    const at = k => (S.ix.has(k) ? x[S.ix.get(k)] : 0), put = (k, v) => { if (S.ix.has(k)) x[S.ix.get(k)] = v; }, ele = at('#% to fire resistance') + at('#% to cold resistance') + at('#% to lightning resistance') + 3 * at('#% to all elemental resistances');
    put('~ele', ele); put('~res', ele + at('#% to chaos resistance')); put('~attr', at('# to strength') + at('# to dexterity') + at('# to intelligence') + 3 * at('# to all attributes')); put('~mods', mods); x[S.f.length] = S.c.base + S.c.at.reduce((sum, i, k) => sum + this.effect(S, k, x[i]), 0); return x;
  }

  /** Wertkurve: Um wie viel macht dieser Wert das Item teurer? Als Logarithmus, 0 = gar nicht. */
  effect(S, k, v) { const cut = S.c.cut[k]; let i = 0; while (i < cut.length && cut[i] < v) i++; return S.c.val[k][i]; }

  /** Ein Modell: Summe ueber alle Baeume, Logarithmus des Preises. */
  run({ base, sizes, val, feat, jump }, x) {
    let sum = base, at = 0;
    for (const n of sizes) { let i = at; while (feat[i] !== 255) i += x[feat[i]] <= val[i] ? 1 : jump[i]; sum += val[i]; at += n; }
    return sum;
  }

  /** Die billigsten Angebote, die in allem, was den Preis macht, mindestens so gut sind. Logarithmen der Preise, das billigste zuerst. */
  cheap(S, x, k = 10) {
    const { seen, near } = this.info, { price, count, col, code } = S.pool, min = new Uint8Array(S.o.use.length), out = []; let want = 0;
    for (let j = 0; j < min.length; j++) {
      const c = S.o.use[j], i = S.c.at[c], v = x[i], lev = S.lev[j]; if (!(v > 0) || (S.f[i] !== 'dps_total' && this.effect(S, c, v) < seen)) continue;
      let n = 0; while (n < lev.length && lev[n] < near * v) n++; if (n === lev.length) return out; // so gut war keines
      min[j] = n + 1; want++;
    }
    for (let i = 0, e = 0; i < price.length && out.length < k; i++) { let hit = 0; for (const end = e + count[i]; e < end; e++) if (min[col[e]] && code[e] >= min[col[e]]) hit++; if (hit === want) out.push(price[i] / 5000 - 7); }
    return out;
  }

  /**
   * Rechnet Preise vom Sammeltag auf die Kurse von heute um. Wer 10 Chaossphaeren verlangt hat, verlangt sie auch heute, egal was
   * die Goettliche inzwischen kostet. Es zaehlt also, in welcher Waehrung ein Angebot eingestellt war. Bei einem gespeicherten
   * Angebot sieht man das, weil nur dort eine ganze Zahl herauskommt. Beim Modell zaehlt, was in der Preislage ueblich ist.
   * Hat sich ein Kurs mehr als verdoppelt, haben die Verkaeufer neu gerechnet: Weiter als das geht der Preis nicht mit.
   */
  today(R) {
    const { rate, chaos, coins } = this.info, shift = q => Math.max(-1, Math.min(1, Math.log2(q) || 0)) * Math.LN2, ex = shift(rate / R.ex), ch = shift(chaos / R.chaos);
    const share = (list, t) => { const i = Math.max(0, Math.min(list.length - 2, Math.floor(t))), q = Math.max(0, Math.min(1, t - i)); return list[i] + (list[i + 1] - list[i]) * q; }, whole = q => q > 0.99 && Math.abs(q - Math.round(q)) < 1.5e-4 * q;
    return {
      model: p => { const t = p / Math.LN2 - coins.from; return p + ex * share(coins.ex, t) + ch * share(coins.chaos, t); },
      offer: p => { const v = Math.exp(p); return p + (whole(v) ? 0 : whole(v * chaos) ? ch : whole(v * rate) ? ex : 0); },
    };
  }

  /**
   * Alles als Logarithmus. sale: der Preis zum Einstellen. out: guenstige, mittlere und teure Angebote fuer solche Items, daran sieht man, wie
   * weit sie auseinanderliegen. found: die zehn billigsten, die mindestens so gut sind. R: Kurse von heute.
   */
  prices(S, x, R = this.rates()) {
    const t = this.today(R), found = this.cheap(S, x, 40).map(t.offer).sort((a, b) => a - b).slice(0, 10), m = S.tree.map(T => t.model(this.run(T, x))), [a, v, b] = m.map((p, i) => Math.min(p, found[this.info.rank[i] - 1] ?? Infinity)), low = Math.min(m[0], m[1]);
    return { sale: Math.min(low + this.info.sale * (m[1] - low), found[0] ?? Infinity), out: [Math.min(a, v), v, Math.max(b, v)], found };
  }

  /**
   * null, wenn es fuer das Item keine Daten gibt, sonst { div, better, asked, wide, makes, lost, date, league, rates }.
   * R: Kurse von heute { ex, chaos }, ohne Angabe die vom Sammeltag. div ist der Preis zum Einstellen. wide: Solche Items werden sehr verschieden teuer angeboten, der Preis ist unsicher.
   * better: so viel kosteten die drei billigsten Angebote, die mindestens so gut sind. asked: der Preis, fuer den das Item schon eingestellt ist, und wie viele mindestens so gute billiger waren. makes: die Zeilen vom Item, die den Preis machen.
   */
  guess(it, R = this.rates()) {
    const key = this.slot(it); if (!key) return null;
    const S = this.block(key), { x, lost, from } = this.features(it, key), { sale, out, found } = this.prices(S, x, R), { date, league } = this.info;
    return { div: Math.exp(sale), better: found.slice(0, 3).map(Math.exp), asked: this.asked(it, S, x, R), wide: S.test.near < 0.3 || Math.exp(out[2] - out[0]) >= WIDE, makes: this.makes(it, S, x, from), lost, date, league, rates: R };
  }

  asked({ asked: a }, S, x, R) {
    if (!a) return null;
    const div = a.unit === 'div' ? a.n : a.n / R[a.unit], t = this.today(R); return { ...a, div, below: this.cheap(S, x, Infinity).filter(p => Math.exp(t.offer(p)) < div * 0.99).length };
  }

  /** Welche Werte machen den Preis? [{ line, by }], der staerkste zuerst. Bei Schaden und Verteidigung zaehlt, was ueber die Basis hinausgeht. Attribute auf Waffen bleiben weg, dafuer gibt es zu wenig Angebote. */
  makes(it, S, x, from) {
    const b = it.base, curve = f => S.c.at.indexOf(S.ix.get(f)), at = (f, v) => (curve(f) < 0 ? 0 : this.effect(S, curve(f), v)), get = f => (S.ix.has(f) ? x[S.ix.get(f)] : 0), over = (f, v) => at(f, get(f)) - at(f, v);
    const w = b.w ? ((b.w[0] + b.w[1]) / 2) * b.w[2] : 0, whole = { '~dps': b.w ? over('dps_physical', w) + over('dps_total', w) + over('crit_chance', b.w[3]) + DMG.slice(1).reduce((n, d) => n + over(`dps_${d}`, 0), 0) : 0, '~def': NORM.reduce((n, f, i) => n + over(f, b.a?.[i] || 0), 0) };
    const one = ([k, v]) => { if (b.w && ATTR.test(k)) return 0; const all = curve(k) >= 0 ? k : ELE.test(k) ? '~ele' : ATTR.test(k) ? '~attr' : k, sum = get(all); return sum > 0 ? (at(all, sum) * v * (all !== k && ALL.test(k) ? 3 : 1)) / sum : 0; };
    const list = from.map(f => ({ line: f.line, by: f.parts.reduce((n, p) => n + (whole[p[0]] === undefined ? one(p) : 0), 0) }));
    for (const k in whole) if (from.some(f => f.parts.some(p => p[0] === k))) list.push({ line: k, by: whole[k] });
    return list.filter(t => t.by >= MAKES).sort((p, q) => q.by - p.by).slice(0, 4).map(t => ({ line: t.line, by: Math.round(Math.exp(t.by) * 10) / 10 }));
  }
}
module.exports = { Estimator, pattern, split };
