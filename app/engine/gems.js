'use strict';
/*
 * Passt eine Unterstuetzungs-Gemme zu einem Skill? Gleiche Regeln wie im Spiel:
 * Jede Unterstuetzung verlangt bestimmte Skill-Eigenschaften und schliesst andere aus.
 */
function match(expr, types) {
  const st = [];
  for (const t of expr) {
    if (t === 'OR') { const b = st.pop(), a = st.pop(); st.push(a || b); }
    else if (t === 'AND') { const b = st.pop(), a = st.pop(); st.push(a && b); }
    else if (t === 'NOT') st.push(!st.pop());
    else st.push(types.has(t));
  }
  return st.some(Boolean);
}

function canSupport(sup, act) {
  if (!sup || !act || sup.k !== 'u' || act.k === 'u') return false;
  const rq = (sup.rq && sup.rq[0]) || [];
  return (act.st || []).some(list => {
    const types = new Set(list);
    if (sup.ex.length && match(sup.ex, types)) return false;
    return !rq.length || match(rq, types);
  });
}

/** Zwei Unterstuetzungen derselben Familie duerfen nicht in einem Skill stecken. */
const clash = (a, b) => (a.f || []).some(f => (b.f || []).includes(f));

module.exports = { canSupport, clash, match };
