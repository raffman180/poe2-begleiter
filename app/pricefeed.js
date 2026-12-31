'use strict';
/*
 * Laedt Preislisten von poe.ninja. Sonst geht nichts im Programm selbst ins Internet.
 *
 * Benutzt werden nur die Listen, die poe.ninja fuer andere Programme freigibt (https://poe.ninja/docs/api).
 * Sparsam nach deren Regeln: eine Liste erst, wenn der Spieler ein passendes Item prueft, dann hoechstens alle
 * 10 Minuten und nur mit der Frage "Hat sich etwas geaendert?". Neue Preise gibt es dort etwa stuendlich, echte
 * Live-Angebote zeigt nur die Handelsseite (openTrade in main.js). Verschickt werden nur Liga und Warengruppe, nie etwas ueber das Item, den Charakter oder den Spieler.
 */
const fs = require('fs'), path = require('path');
const { slim, FRESH, REV } = require('./engine/prices');

const HOST = 'https://poe.ninja/poe2/api/economy/';
const PATHS = { exchange: 'exchange/current/overview', stash: 'stash/current/item/overview' };
const PAUSE = 5 * 60e3, OLD = 24 * 60 * 60e3; // nach einem Fehler warten / so lange duerfen alte Preise noch gezeigt werden

class PriceFeed {
  /** load(url, headers) -> { status, etag, json } */
  constructor({ dir, load, now = Date.now }) { this.dir = dir; this.load = load; this.now = now; this.mem = new Map(); this.busy = new Map(); this.wait = new Map(); }

  key(ask, league) { return `${league}-${ask.type}`.replace(/[^\p{L}\p{N}-]+/gu, '_'); }
  file(key) { return path.join(this.dir, key + '.json'); }
  /** Zuletzt geladene Liste, auch vom letzten Programmstart. */
  stored(key) {
    if (!this.mem.has(key)) { let d = null; try { d = JSON.parse(fs.readFileSync(this.file(key), 'utf8')); if (!Array.isArray(d.lines) || !(d.time > 0)) d = null; } catch { /* noch keine da */ } this.mem.set(key, d); }
    return this.mem.get(key);
  }
  /** Sofort verfuegbar, ohne zu laden? */
  ready(ask, league) { const d = this.stored(this.key(ask, league)); return d && this.now() - d.seen < FRESH ? d : null; }

  /** Nicht mehr ganz frisch, aber gut genug, um sie zu zeigen, bis die neue da ist. */
  last(ask, league) { const d = this.stored(this.key(ask, league)); return d && this.now() - d.seen < OLD ? d : null; }

  /** Liste holen. Gibt { data } oder { why: 'league' | 'net' } zurueck und wirft nie. */
  async get(ask, league) {
    const ready = this.ready(ask, league); if (ready) return { data: ready };
    const key = this.key(ask, league);
    if (!this.busy.has(key)) this.busy.set(key, this.fetch(key, ask, league).finally(() => this.busy.delete(key)));
    return this.busy.get(key);
  }
  async fetch(key, ask, league) {
    const old = this.stored(key), usable = () => { const d = this.last(ask, league); return d && { data: d }; };
    const stop = this.wait.get(key); if (stop && this.now() < stop.until) return usable() || { why: stop.why };
    const fail = why => { this.wait.set(key, { until: this.now() + PAUSE, why }); return usable() || { why }; };
    try {
      const r = await this.load(`${HOST}${PATHS[ask.list]}?league=${encodeURIComponent(league)}&type=${encodeURIComponent(ask.type)}`, old?.etag && old.rev === REV ? { 'If-None-Match': old.etag } : {});
      if (r.status === 304 && old) { old.seen = this.now(); this.keep(key, old); return { data: old }; }
      if (r.status === 404) return fail('league');
      const s = r.status === 200 && slim(r.json, ask.list); if (!s) return fail('net');
      const data = { ...s, etag: r.etag || null, time: this.now(), seen: this.now() };
      this.wait.delete(key); this.keep(key, data); return { data };
    } catch { return fail('net'); }
  }
  keep(key, data) { this.mem.set(key, data); try { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(this.file(key), JSON.stringify(data)); } catch { /* dann eben nur im Speicher */ } }
}

/** Laden mit den Mitteln von Electron: ohne Cookies, mit Zeitgrenze, nur von der einen Adresse. */
const loader = (net, version) => async (url, headers) => {
  if (!url.startsWith(HOST)) throw new Error('Fremde Adresse');
  const r = await net.fetch(url, { headers: { ...headers, Accept: 'application/json', 'User-Agent': `PoE2-Begleiter/${version} (fan-made overlay)` }, credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000) });
  return { status: r.status, etag: r.headers.get('etag'), json: r.status === 200 ? await r.json() : null };
};

module.exports = { PriceFeed, loader, HOST };
