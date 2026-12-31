'use strict';
/*
 * Liest die Logdatei des Spiels (nur lesen, nie schreiben).
 * Ausgewertet werden ausschliesslich: Stufenaufstieg, Gebietswechsel,
 * erhaltene und gesetzte Passivpunkte und Tode. Chat wird ignoriert und nie gespeichert.
 */
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { StringDecoder } = require('string_decoder');

const RE = {
  chat: /\] [@#$%&]/,
  lvDe: /\] : (\S+) \((.+?)\) hat Stufe (\d+) erreicht\.?/, lvEn: /\] : (\S+) \((.+?)\) is now level (\d+)/,
  area: /Generating level (\d+) area "([A-Za-z0-9_]+)"/,
  points: /\] : (?:Du hast|You have received) (\d+|einen|an?) (?:passiven? Fertigkeitspunkte? erhalten|Passive Skill Points?)\.?$/i,
  alloc: /^[^\]]*\] Successfully (un)?allocated passive skill id: ([^\s,]+), name: /,
  deadDe: /\] : (\S+) wurde getötet\.?$/, deadEn: /\] : (\S+) has been slain\.?$/,
  time: /^(\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d)/,
};

function parseLine(line) {
  if (line.length > 600 || RE.chat.test(line)) return null;
  let m;
  const time = (line.match(RE.time) || [])[1] || null;
  if ((m = line.match(RE.lvDe) || line.match(RE.lvEn))) return { type: 'level', name: m[1], cls: m[2], level: +m[3], time };
  if ((m = line.match(RE.area))) return { type: 'area', id: m[2], level: +m[1], time };
  if ((m = line.match(RE.points))) return { type: 'points', n: +m[1] || 1, time };
  if ((m = line.match(RE.alloc))) return { type: 'alloc', on: !m[1], key: m[2], time };
  if ((m = line.match(RE.deadDe) || line.match(RE.deadEn))) return { type: 'death', name: m[1], time };
  return null;
}

/** Fasst Ereignisse zu Charakteren zusammen. Punkte zaehlen fuer den zuletzt aktiven eigenen Charakter. */
class Journal {
  constructor() { this.chars = {}; this.areaId = null; this.areaLevel = 0; this.last = null; this.pending = 0; this.flow = []; }
  feed(ev) {
    if (!ev) return null;
    if (['level', 'points', 'alloc'].includes(ev.type)) this.flow.push(ev); // in dieser Reihenfolge fuer pointlog.js
    if (ev.type === 'level') {
      const c = this.chars[ev.name] = this.chars[ev.name] || { name: ev.name, cls: ev.cls, level: 0, ups: 0, points: 0, deaths: 0, time: null };
      if (!/^\w+$/.test(ev.cls) || ev.cls) c.cls = ev.cls;
      c.level = ev.level; c.ups++; c.time = ev.time; this.last = ev.name;
    } else if (ev.type === 'area') { this.areaId = ev.id; this.areaLevel = ev.level; }
    else if (ev.type === 'points') { if (this.last) this.chars[this.last].points += ev.n; }
    else if (ev.type === 'death') { if (this.chars[ev.name]) this.chars[ev.name].deaths++; }
    return ev;
  }
}

class LogWatcher extends EventEmitter {
  constructor(file) { super(); this.file = file; this.pos = 0; this.rest = ''; this.journal = new Journal(); this.timer = null; this.dec = new StringDecoder('utf8'); this.busy = false; this.off = false; }

  /** Einmal alles lesen, danach nur noch neue Zeilen. */
  async start(interval = 1500) {
    await this.read(false); if (this.off) return this.journal; // inzwischen schon durch eine andere Datei ersetzt
    this.emit('ready', this.journal);
    if (interval) this.timer = setInterval(() => this.read(true).catch(() => {}), interval);
    return this.journal;
  }
  stop() { this.off = true; clearInterval(this.timer); this.timer = null; }

  async read(live) {
    if (this.busy) return;
    this.busy = true;
    try {
      const st = await fs.promises.stat(this.file);
      if (st.size < this.pos) { this.pos = 0; this.rest = ''; this.dec = new StringDecoder('utf8'); } // Datei wurde neu angelegt
      if (st.size === this.pos) return;
      const stream = fs.createReadStream(this.file, { start: this.pos, end: st.size - 1, highWaterMark: 1 << 20 });
      for await (const chunk of stream) {
        this.pos += chunk.length;
        const parts = (this.rest + this.dec.write(chunk)).split('\n');
        this.rest = parts.pop();
        for (const l of parts) {
          const ev = this.journal.feed(parseLine(l.trimEnd()));
          if (ev && live && !this.off) this.emit('event', ev);
        }
      }
    } finally { this.busy = false; }
  }
}

const GUESSES = [
  'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2', 'C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2',
  'C:\\Program Files\\Epic Games\\PathOfExile2', 'D:\\SteamLibrary\\steamapps\\common\\Path of Exile 2', 'E:\\SteamLibrary\\steamapps\\common\\Path of Exile 2',
];
/** Steam schreibt in eine eigene Datei, in welchen Ordnern Spiele liegen. */
function steamDirs(file = 'C:\\Program Files (x86)\\Steam\\steamapps\\libraryfolders.vdf') {
  try { return [...fs.readFileSync(file, 'utf8').matchAll(/"path"\s+"([^"]+)"/g)].map(m => path.join(m[1].replace(/\\\\/g, '\\'), 'steamapps', 'common', 'Path of Exile 2')); } catch { return []; }
}
const findLog = () => [...GUESSES, ...steamDirs()].map(g => path.join(g, 'logs', 'Client.txt')).find(f => fs.existsSync(f)) || null;

module.exports = { LogWatcher, Journal, parseLine, findLog, steamDirs };
