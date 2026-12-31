'use strict';
/*
 * Fehler-Protokoll: Geht im Programm etwas schief, steht es in daten/fehler.txt statt nirgends.
 * Aufgeschrieben werden nur Zeit, Fassung, Stelle und Fehlermeldung. Keine Item-Texte, keine Charaktere,
 * und statt der Ordner auf deinem PC steht dort nur "." oder "~". Verschickt wird nichts.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const MAX_FILE = 40000, MAX_RUN = 60, AGAIN = 60000; // Zeichen in der Datei, Eintraege je Programmstart, derselbe Fehler hoechstens einmal pro Minute

class ErrorLog {
  constructor(file, version = '?', root = path.join(__dirname, '..')) {
    this.file = file; this.version = version; this.count = 0; this.seen = new Map();
    const both = p => [p, p.replace(/\\/g, '/'), encodeURI(p.replace(/\\/g, '/'))]; this.hide = [...both(root).map(p => [p, '.']), ...both(os.homedir()).map(p => [p, '~'])];
  }
  clean(s) { let t = String(s ?? ''); for (const [p, x] of this.hide) t = t.split(p).join(x); return t; }
  /** Schreibt den Fehler auf. true, wenn er neu in der Datei steht. */
  note(where, e) {
    try {
      const [first, ...rest] = this.clean(e?.stack || e?.message || e || 'unbekannt').split('\n'), key = where + first, now = Date.now();
      if (this.count >= MAX_RUN || now - (this.seen.get(key) || -AGAIN) < AGAIN) return false;
      this.seen.set(key, now); this.count++;
      const text = `${new Date(now).toISOString()} [${this.version}] ${where}: ${first.slice(0, 300)}\r\n${rest.filter(l => /^\s*at /.test(l)).slice(0, 6).map(l => `    ${l.trim().slice(0, 200)}\r\n`).join('')}`;
      let old = ''; try { old = fs.readFileSync(this.file, 'utf8'); } catch { /* erster Eintrag */ }
      if (old.length + text.length > MAX_FILE) old = old.slice(-MAX_FILE / 2).replace(/^[^\n]*\n/, ''); // das Aelteste faellt weg
      fs.writeFileSync(this.file, old + text);
      return true;
    } catch { return false; } // ein Fehler beim Aufschreiben darf nie selbst stoeren
  }
}
module.exports = { ErrorLog };
