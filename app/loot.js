'use strict';
/*
 * Holt die Bilder, an denen das Programm Items in Truhe und Inventar erkennt. Sie gehoeren Grinding Gear Games und
 * duerfen nicht mit dem Programm verteilt werden. Deshalb holt sie sich jeder PC einmal selbst aus dem offenen Projekt
 * PoEden Overlay (siehe FREMDE-INHALTE.md) und behaelt sie. Danach geht hier nichts mehr ins Internet.
 *
 * Geladen wird genau ein fester Stand, und nur mit der richtigen Pruefsumme wird er gespeichert. Es sind reine Daten.
 */
const fs = require('fs'), path = require('path'), { createHash } = require('crypto');
const HOST = 'https://raw.githubusercontent.com/mirodrigom/poeden-overlay/048037460f1fdfca98518f1cc7e9f8b572b38ba6/main/data/';
const FILES = [
  { name: 'windows.json.gz', sha: '904634b593bb8e7df67556e629c74303665fdef651ca2caad8958c20af041ca6' },
  { name: 'items.json.gz', sha: 'cf2d4e2e247129642c1097489ebb8066b29f2e2d55115b08328941700815a78f' }];
const SIZE = 4; // MB, fuer die Meldung

class Loot {
  /** load(url) -> { status, data } */
  constructor({ dir, load }) { this.dir = dir; this.load = load; this.busy = null; }
  /** Die beiden Dateien, oder null, solange eine fehlt. */
  files() { const l = FILES.map(f => path.join(this.dir, f.name)); return l.every(f => fs.existsSync(f)) ? l : null; }
  /** Holen, falls sie fehlen. { ok } oder { why: 'net' | 'weg' | 'platte' }, wirft nie. */
  get() { return this.busy ??= this.fetch().finally(() => { this.busy = null; }); }
  async fetch() {
    if (this.files()) return { ok: true };
    const all = [];
    try {
      for (const f of FILES) {
        const r = await this.load(HOST + f.name); if (r.status !== 200) return { why: r.status === 404 ? 'weg' : 'net' };
        if (createHash('sha256').update(r.data).digest('hex') !== f.sha) return { why: 'weg', error: `${f.name}: falsche Prüfsumme` }; all.push(r.data);
      }
    } catch { return { why: 'net' }; }
    try { // erst ganz schreiben, dann umbenennen: Eine halbe Datei gibt es so nie
      fs.mkdirSync(this.dir, { recursive: true }); FILES.forEach((f, i) => { const to = path.join(this.dir, f.name); fs.writeFileSync(to + '.neu', all[i]); fs.renameSync(to + '.neu', to); });
    } catch (e) { return { why: 'platte', error: e }; }
    return { ok: true };
  }
}
/** Laden mit den Mitteln von Electron: ohne Cookies, mit Zeitgrenze, nur von der einen Adresse. */
const lootLoader = (net, version) => async url => {
  if (!url.startsWith(HOST)) throw new Error('Fremde Adresse');
  const r = await net.fetch(url, { headers: { 'User-Agent': `PoE2-Begleiter/${version} (fan-made overlay)` }, credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(60000) });
  return { status: r.status, data: r.status === 200 ? Buffer.from(await r.arrayBuffer()) : null };
};
module.exports = { Loot, lootLoader, HOST, FILES, SIZE };
