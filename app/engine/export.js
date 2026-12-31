'use strict';
/*
 * Schreibt eine .build-Datei fuer den Build-Planer, der in PoE2 eingebaut ist.
 * Format: offizielle Doku von Grinding Gear Games (Version 1, experimentell).
 */
const fs = require('fs');
const path = require('path');
const { levelForPoint } = require('./campaign');

const safe = s => String(s).replace(/[{}<>]/g, '');

/** Eigener Plan: im Spiel sofort ganz sichtbar, die Reihenfolge steht am Punkt. have = schon gesetzte Punkte. */
function toOwnFile({ tree, build, order, ascOrder, have = 0, quest = 0 }) {
  const passives = order.map((id, i) => {
    const o = { id: tree.nodes[id].s, level_interval: [1, 100] }, lv = i + 2 - quest;
    if (i >= have) o.additional_text = `Nr. ${i - have + 1}: ${lv <= 100 ? `mit Stufe ${Math.max(lv, 2)}` : 'zuletzt, mit allen Quest-Punkten'}`;
    return o;
  });
  for (const id of ascOrder) passives.push({ id: tree.nodes[id].s, level_interval: [1, 100] });
  return { name: safe(build.name), author: 'PoE2 Begleiter', description: safe(`${build.short} Fahre über einen Punkt: Dort steht, der wievielte er ist.`), ascendancy: build.asc, passives, skills: [] };
}

function toBuildFile({ tree, gems, build, order, ascOrder, texts }) {
  const by = new Map(gems.map(g => [g.n, g]));
  const passives = order.map((id, i) => {
    const n = tree.nodes[id];
    const o = { id: n.s, level_interval: [levelForPoint(i + 1), 100] };
    if (n.t !== 's' && n.t !== 'a') o.additional_text = safe(`Punkt ${i + 1} von ${order.length}`);
    return o;
  });
  const ASC_LV = [24, 24, 40, 40, 60, 60, 70, 70];
  ascOrder.forEach((id, i) => passives.push({ id: tree.nodes[id].s, level_interval: [ASC_LV[i] || 75, 100] }));

  const skills = [];
  let from = 1;
  for (const p of build.phases) {
    for (const [name, sup] of p.s) {
      const g = by.get(name);
      if (!g || !g.id) continue;
      const a = Math.max(from, g.l);
      if (a > p.to) continue;
      const s = { id: g.id, level_interval: [a, p.to] };
      const info = texts && texts[name];
      const all = sup.map(x => by.get(x)).filter(x => x && x.id), inside = all.filter(x => x.k !== 'u'); // z.B. der Fluch in einer Meta-Gemme
      const text = [info, inside.length && `Dazu einsetzen: ${inside.map(x => x.d).join(', ')}.`].filter(Boolean).join(' ');
      if (text) s.additional_text = safe(text);
      s.support_skills = all.filter(x => x.k === 'u').map(x => (x.l > a && x.l <= p.to ? { id: x.id, level_interval: [x.l, p.to] } : { id: x.id }));
      skills.push(s);
    }
    from = p.to + 1;
  }
  return {
    name: safe(build.name), author: 'PoE2 Begleiter', description: safe(`${build.short} Berechnet vom PoE2 Begleiter.`),
    ascendancy: build.asc, passives, skills,
  };
}

const fileName = b => `${b.own ? '' : 'Begleiter - '}${b.name.replace(/[^\p{L}\p{N} -]/gu, '')}.build`;

function writeBuild(dir, data, build) {
  if (!fs.existsSync(dir)) throw new Error(`Ordner nicht gefunden: ${dir}`);
  const f = path.join(dir, fileName(build));
  fs.writeFileSync(f, JSON.stringify(data, null, 1), 'utf8');
  return f;
}

module.exports = { toBuildFile, toOwnFile, writeBuild, fileName };
