'use strict';
const $ = (s, r = document) => r.querySelector(s);
const call = window.app.call;
const M = $('#main'), NAV = $('#nav'), MOD = $('#modal'), TOAST = $('#toast');
const PAGES = [['weg', 'Mein Weg'], ['builds', 'Builds'], ['tree', 'Skilltree'], ['items', 'Items bewerten'], ['wissen', 'Grundlagen'], ['settings', 'Einstellungen']];
let B, V, TREE, page = 'weg', tp = null, tT = null;
const ui = { cls: null, build: null, info: null, tab: 'list', sub: false, f: { cls: '', kind: '', type: '', wants: [], early: false }, n: { cls: '', wild: false, seen: [] }, act: null, item: null, treeBuild: null, treeQ: '', edit: false, phase: null };

const toast = t => { TOAST.textContent = t; TOAST.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => TOAST.classList.remove('on'), 2800); };
const num = n => Number(n).toLocaleString('de-DE');
const go = p => { page = p; ui.edit = false; stopCapture(); render(true); };
const pips = (l, n) => `<div><span>${l}</span><div class="pips" role="img" aria-label="${n} von 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div></div>`;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

function nav() {
  const c = V.char;
  const bad = (V.keysFailed || []).map(a => V.settings.keys[a]);
  const h = `<div class="brand">PoE2 Begleiter</div>${PAGES.map(([k, t]) => `<button data-go="${k}" ${k === page ? 'aria-current="page"' : ''}>${t}</button>`).join('')}
    <div class="who">${c ? `<b>${esc(c.name)}</b>${esc(c.clsDe || '')} · Stufe ${c.level}` : 'Noch kein Charakter'}</div>
    ${bad.length ? `<button class="busy" data-go="settings">${esc(bad.join(', '))} ${bad.length > 1 ? 'gehören' : 'gehört'} gerade einem anderen Programm. Hier ändern</button>` : ''}
    <div class="legal">This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</div>`;
  if (h !== ui.navHtml) NAV.innerHTML = ui.navHtml = h;
}

/** quiet: Nur neue Daten, der Spieler hat nichts getan. Sieht die Seite danach gleich aus, bleibt sie unberuehrt stehen. */
function render(fresh, quiet) {
  const info = V.builds.find(b => b.id === (page === 'builds' ? ui.build : V.buildId)) || V.builds.find(b => b.id === V.buildId);
  document.documentElement.dataset.theme = info?.theme || 'cold';
  nav();
  if (page !== 'tree' && tp) { tp.destroy(); tp = null; }
  M.classList.toggle('full', page === 'tree'); M.classList.toggle('split', page === 'builds' && ui.tab === 'list');
  if (page === 'tree') { ui.html = null; if (fresh || !tp) treePage(); else treeUpdate(); return; }
  const y = M.scrollTop, ly = $('.list')?.scrollTop || 0, dy = $('.bd')?.scrollTop || 0, same = ui.shown === ui.build; ui.shown = ui.build;
  const html = { weg: wegPage, builds: buildsPage, items: itemsPage, wissen: wissenPage, settings: settingsPage }[page]();
  if (quiet && html === ui.html) return;
  const open = !fresh && !!$('details[open]'); M.innerHTML = ui.html = html; if (open && $('details')) $('details').open = true;
  M.scrollTop = fresh ? 0 : y; if ($('.list')) { $('.list').scrollTop = fresh ? 0 : ly; $('.bd').scrollTop = fresh || !same ? 0 : dy; if (fresh) $('.list [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); }
  if (fresh) M.focus({ preventScroll: true });
  const cv = $('#mini'); if (cv) TreeDraw.mini(cv, V.overlay.mini, window.ICONS);
}

// ------------------------------------------------------------------ Mein Weg
const skillRow = x => `<li class="${x.locked ? 'lock' : ''}"><div><b>${esc(x.d)}</b>${x.locked ? `<span class="at">ab Stufe ${x.at}</span>` : ''}${x.spirit ? '<span class="tag">dauerhaft an, braucht Wille</span>' : ''}</div>
  ${x.info ? `<span class="soft">${esc(x.info)}</span>` : ''}${x.sup.length ? `<div class="chips">${x.sup.map(s => `<span class="chip ${s.locked ? 'l' : ''}" ${s.locked ? `title="etwa ab Stufe ${s.at}"` : ''}>${esc(s.d ?? s)}</span>`).join('')}</div>` : ''}</li>`;

const slotBtn = g => `<button class="slot" data-slot="${g.slot}"><span class="grade g-${g.grade || 'x'}">${g.grade || '?'}</span><div><small>${esc(g.label)}</small><span class="n r-${g.rarity}">${esc(g.name)}</span></div></button>`;
const levelBox = (c, p) => `${c.sync ? `<p class="soft">Stufe <b class="num">${c.level}</b> · <b class="num">${p.spent}</b> von <b class="num">${p.total}</b> Punkten gesetzt, davon <b class="num">${c.quest}</b> aus Quests<br><span class="sm">Direkt aus dem Spiel gelesen</span></p>` : `<div class="row"><span class="soft">Stufe</span>${stepper('level', c.level)}<span class="soft">Punkte aus Quests</span>${stepper('quest', c.quest || 0, 2)}</div>`}`;
const bonusBox = (act, list) => `<section><h2>Dauerhafte Belohnungen</h2><div class="tabs">${[1, 2, 3, 4, 5, 6].map(a => `<button data-act="${a}" aria-pressed="${a === act}">Akt ${a}</button>`).join('')}</div>
     <ul class="bon">${list.map(b => `<li class="${b.done && !b.wait ? 'done' : ''}"><label><input type="checkbox" data-bonus="${b.id}" ${b.done ? 'checked' : ''}><span><b class="${b.here ? 'here' : ''}">${esc(b.t)}</b> <span class="soft">${esc(b.zone)}${b.here ? ' (hier bist du gerade)' : ''}</span><br><span class="soft sm">${esc(b.how)}</span>${b.wait ? '<br><span class="sm" style="color:var(--gold)">Das Spiel hat diese Punkte noch nicht gemeldet. Hast du das Buch schon benutzt?</span>' : ''}</span></label></li>`).join('')}</ul></section>`;

/** Ohne Build: keine Route und keine Skill-Vorgaben, dafuer die eigene Ausruestung und die Belohnungen. */
const LOOT = [['Waffe', 'Schaden pro Sekunde zuerst. Zauberst du? Dann Zauberschaden und Stufe der Zauber.'], ['Stiefel', 'Bewegungsgeschwindigkeit zuerst, dann Leben und Widerstände'], ['Körper, Helm, Handschuhe', 'Leben, Widerstände, hohe Verteidigung'], ['Ringe, Amulett, Gürtel', 'Leben, Widerstände und Attribute, die dir fehlen'], ['Widerstände', 'Feuer, Kälte und Blitz nicht vernachlässigen. Mehr als 75 % zählen normalerweise nicht.']];
function freePage(c, o) {
  const z = o.zone, act = ui.act || o.act, list = V.campaign.list.filter(b => b.act === act), last = V.builds.find(b => b.id === c.last), key = esc(V.settings.keys.check);
  const worn = V.gear.filter(g => g.name && g.grade), weak = worn.filter(g => !'SA'.includes(g.grade)).sort((a, b) => a.score - b.score).slice(0, 4);
  return `<div class="top"><div><h1>Ohne Build</h1><p class="soft">${esc(c.clsDe || '')}${z ? ` · ${z.town ? 'Stadt' : 'Gebiet'}: ${esc(z.de)}` : ''}</p></div>${levelBox(c, o.points)}</div>
  <div class="box"><p>Du entscheidest selbst über Punkte und Skills. Maus auf ein Item, dann <kbd>${key}</kbd>: Die Karte zeigt, wie gut es allgemein ist und ob es besser ist als deins.</p>
   <div class="row" style="margin-top:12px"><button class="btn" data-go="items">Items bewerten</button><button class="btn q" data-a="mytree">Skilltree ansehen</button>${last ? `<button class="btn q" data-a="lastbuild">Zurück zu ${esc(last.name)}</button>` : ''}<button class="btn ${last ? 't' : 'q'}" data-go="builds">Build auswählen</button></div></div>
  <div class="cols"><section><h2>Das lohnt sich zu ersetzen</h2>${weak.length ? `<p class="soft sm">Deine schwächsten Teile, das schlechteste zuerst.</p><div class="slots">${weak.map(slotBtn).join('')}</div>` : `<p class="soft">${worn.length ? 'Alles, was du gespeichert hast, ist stark für deine Stufe.' : `Drück <kbd>${key}</kbd> auf deine getragenen Items und speichere sie. Dann siehst du hier deine schwächsten Teile.`}</p>`}</section>
   <div style="display:grid;gap:30px;align-content:start">${bonusBox(act, list)}<section><h2>Darauf achtest du beim Looten</h2><dl class="g">${LOOT.map(([a, t]) => `<div><dt>${a}</dt><dd>${t}</dd></div>`).join('')}</dl></section></div></div>`;
}

function wegPage() {
  const c = V.char, o = V.overlay;
  if (!c || !o.ready) return `<h1>Mein Weg</h1><p class="soft" style="margin:10px 0 18px">Wähle zuerst einen Build. Danach zeigt dir diese Seite und das Overlay im Spiel jeden Schritt.</p><div class="row"><button class="btn" data-go="builds">Build auswählen</button><button class="btn q" data-a="free">Ohne Build spielen</button></div><p class="soft sm" style="margin-top:12px">Ohne Build entscheidest du alles selbst. Items bewerten und vergleichen geht trotzdem.</p>`;
  if (o.free) return freePage(c, o);
  const p = o.points, n = o.next[0], z = o.zone, act = ui.act || o.act, list = V.campaign.list.filter(b => b.act === act);
  return `<div class="top"><div><h1>${esc(o.build)}</h1><p class="soft">${esc(c.clsDe)} · ${z ? `${z.town ? 'Stadt' : 'Gebiet'}: ${esc(z.de)}` : 'Für dieses Gebiet gibt es keine Hinweise'}</p></div>
    ${levelBox(c, o.points)}</div>
  <div class="next"><canvas id="mini"></canvas><div class="txt">${n ? `
    <div class="row between"><span class="soft">${p.open ? 'Jetzt setzen' : 'Als Nächstes'}</span><span class="chip">${p.open ? `${plural(p.open, 'Punkt', 'Punkte')} frei` : `Punkt ${n.nr} von ${V.route.length}`}</span></div>
    <div class="big">${esc(n.d)}</div><div class="st">${n.g.slice(0, 5).map(esc).join('<br>')}</div>${n.why ? `<p class="soft">${esc(n.why)}</p>` : ''}
    <div class="row">${c.sync ? '' : `<button class="btn" data-a="take">Gesetzt</button><button class="btn q" data-a="undo" ${p.spent ? '' : 'disabled'}>Zurück</button>`}<button class="btn t" data-a="showtree">Im Baum zeigen</button></div>
    <ol class="que">${o.next.slice(1, 5).map(x => `<li><b class="num">${x.nr}</b><span class="${x.t === 'n' || x.t === 'k' ? 'ntb' : ''}">${esc(x.d)}</span></li>`).join('')}${o.goal && !o.next.slice(0, 5).some(x => x.id === o.goal.id) ? `<li><b class="num">${p.spent + o.goal.in}</b><span class="ntb">${esc(o.goal.d)}</span></li>` : ''}</ol>` : '<div class="big">Alle Punkte verteilt</div><p class="soft">Die Route ist komplett.</p>'}</div></div>
  ${p.spent > p.total ? `<p style="margin-top:12px" class="dn">Du hast ${p.spent} Punkte eingetragen, laut Stufe und Quests wären es ${p.total}. Prüfe oben die beiden Zahlen.</p>` : ''}
  ${ui.resp?.drop.length ? `<details class="box" style="margin-top:16px"><summary><b>${plural(ui.resp.drop.length, 'Punkt passt', 'Punkte passen')} nicht zu diesem Build</b> <span class="soft">Umskillen lohnt sich, ist aber kein Muss.</span></summary><p class="soft" style="margin:10px 0">Nimm sie beim Verhüllten in der Stadt zurück, von außen nach innen. Das kostet etwas Gold. Danach setzt du die Punkte neu nach Route.${c.sync ? ' Die App merkt das von allein.' : ''}</p><div class="chips" style="margin-bottom:12px">${ui.resp.drop.map(x => `<span class="chip">${esc(x.d)}</span>`).join('')}</div>${c.sync ? '' : '<button class="btn q s" data-a="respec">Habe ich zurückgenommen</button>'}</details>` : ''}
  <div class="cols"><section><h2>Deine Skills für Stufe ${o.skills.from} bis ${o.skills.to}</h2><ul class="sk">${o.skills.now.map(skillRow).join('')}</ul>
    ${o.skills.nextNew.length ? `<p class="soft" style="margin-top:12px">Ab Stufe ${o.skills.nextAt} kommt dazu: ${o.skills.nextNew.map(esc).join(', ')}.</p>` : ''}</section>
   <div style="display:grid;gap:30px;align-content:start">${bonusBox(act, list)}
   <section><h2>Darauf achtest du beim Looten</h2><dl class="g">${ui.gear ? ui.gear.map(([a, t]) => `<div><dt>${esc(a)}</dt><dd>${esc(t)}</dd></div>`).join('') : ''}</dl>${o.weapon.next ? `<p class="soft" style="margin-top:10px">Deine beste Waffen-Basis ist gerade ${esc(o.weapon.best)}. Ab Stufe ${o.weapon.nextAt} kommt ${esc(o.weapon.next)}.</p>` : ''}</section></div></div>`;
}
const stepper = (k, v, s = 1) => `<span class="step"><button data-step="${k}" data-d="${-s}" aria-label="weniger">−</button><b class="num">${v}</b><button data-step="${k}" data-d="${s}" aria-label="mehr">+</button></span>`;

// ------------------------------------------------------------------ Builds
const TABS = [['list', 'Fertige Builds'], ['find', 'Build-Finder'], ['new', 'Neue Ideen'], ['own', 'Selber bauen']];
const tierTag = t => (t ? `<i class="tier g-${t}" title="Platz auf der Rangliste, S ist am besten">${t}</i>` : '<i class="tier g-x" title="Berechnet, steht auf keiner Rangliste">?</i>');
const gradeTag = g => `<span class="fit f-${g.split(' ').pop()}">passt ${g}</span>`.replace('passt geht', 'geht').replace('passt schwierig', 'schwierig');
const chips = (name, list, cur) => `<div class="tabs" role="group">${list.map(([k, d]) => `<button data-${name}="${k}" aria-pressed="${Array.isArray(cur) ? cur.includes(k) : cur === k}">${esc(d)}</button>`).join('')}</div>`;
const clsList = any => [['', any], ...B.classes.map(c => [c.n, c.d])];
const rank = b => (b.own ? -20 : b.custom ? -10 : 0) + (b.start ? 0 : 5) + 'SABCD'.indexOf(b.tier || 'D');
const buildsOf = cls => V.builds.filter(b => !b.temp && (!cls || b.cls === cls)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'de'));

function buildsPage() {
  const head = `<div><div class="top bt"><h1>Builds</h1><div class="seg">${TABS.map(([k, d]) => `<button data-tab="${k}" aria-pressed="${k === ui.tab}">${d}</button>`).join('')}</div></div>
  <div class="row freebar">${V.char?.free ? '<span><b>Du spielst gerade ohne Build.</b> <span class="soft">Wähle einen, wenn du doch eine Route möchtest.</span></span>' : '<span class="soft">Lieber selbst herausfinden, was gut ist?</span><button class="btn q s" data-a="free">Ohne Build spielen</button>'}</div></div>`;
  if (ui.tab !== 'list' && ui.sub && ui.info) return `${head}<button class="btn t" data-a="subback">‹ Zurück</button><div style="max-width:900px;margin-top:8px">${detail(ui.info)}</div>`;
  if (ui.tab === 'find') return head + finderPage(); if (ui.tab === 'new') return head + ideasPage(); if (ui.tab === 'own') return head + genForm();
  const cls = ui.cls ?? (V.char?.cls || ''), list = buildsOf(cls);
  return `${head}<div>${chips('cls', clsList('Alle'), cls)}<p class="soft sm" style="margin-bottom:12px">Buchstabe: Platz auf der Rangliste vom 22.12.2026, S ist am besten. Gute Einsteiger-Builds stehen oben.</p></div>
  <div class="bl"><div class="list">${list.map(b => `<button data-build="${b.id}" aria-pressed="${b.id === ui.build}">${tierTag(b.tier)}<div><b>${esc(b.name)}</b><span>${esc(b.clsDe)} · ${esc(b.style)}</span>${b.id === V.buildId ? '<em>Spielst du gerade</em>' : b.own ? '<em>Dein eigener Plan</em>' : b.custom ? '<em>Selbst gebaut</em>' : b.start ? '<em>Guter Einstieg</em>' : ''}</div></button>`).join('')}</div>
  <div class="bd">${ui.info ? detail(ui.info) : '<p class="soft">Wähle links einen Build aus.</p>'}</div></div>`;
}
const buildRow = b => `<button class="idea" data-open="${b.id}">${tierTag(b.tier)}<div><b>${esc(b.name)}</b><span>${esc(b.clsDe)} · ${esc(b.style)}</span><p>${esc(b.short)}</p>${b.why.length ? `<em>${esc(b.why.join(', ').replace(/^./, x => x.toUpperCase()))}</em>` : ''}</div></button>`;
const ideaRow = (x, i, from) => `<button class="idea" data-idea="${from}:${i}"><div><b>${esc(x.name)}</b><span>${esc(x.clsDe)} · ${esc(x.kindDe)} · ${esc(x.typeDe)} · ${x.at === 1 ? 'von Anfang an' : `ab Stufe ${x.at}`}</span>${gradeTag(x.grade)}<ul>${x.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>${x.known ? `<em>Dazu gibt es schon einen fertigen Build: ${esc(x.known.name)}</em>` : ''}</div></button>`;

function finderPage() {
  const f = ui.f, r = ui.fr;
  return `<div class="find"><section class="qs"><h2>Was willst du spielen?</h2>
    <div><h3>Klasse</h3>${chips('fcls', clsList('Egal'), f.cls)}</div><div><h3>Wie willst du kämpfen?</h3>${chips('fkind', [['', 'Egal'], ...Object.entries(B.kinds)], f.kind)}</div>
    <div><h3>Welcher Schaden?</h3>${chips('ftype', [['', 'Egal'], ...Object.entries(B.types)], f.type)}</div><div><h3>Was ist dir wichtig? <span class="soft sm">Mehrere möglich</span></h3>${chips('fwant', Object.entries(B.wants), f.wants)}</div>
    <label class="ck"><input type="checkbox" data-fearly ${f.early ? 'checked' : ''}><span>Der Hauptskill soll früh kommen, bis Stufe 22</span></label></section>
  <section>${r ? `<h2>${r.total ? `${plural(r.total, 'fertiger Build passt', 'fertige Builds passen')}` : 'Kein fertiger Build passt genau'}</h2>${r.total ? `<p class="soft sm" style="margin-bottom:10px">${r.total > r.ready.length ? `Die besten ${r.ready.length} zuerst.` : 'Der beste steht oben.'}</p>` : '<p class="soft" style="margin-bottom:10px">Nimm eine Antwort zurück oder schau dir die berechneten Vorschläge an.</p>'}<div class="ideas one">${r.ready.map(buildRow).join('')}</div>
    ${r.ideas.length ? `<h2 style="margin-top:26px">${r.loose ? `Am nächsten dran, ${esc(r.loose)}` : 'Oder etwas Neues'}</h2><p class="soft sm" style="margin-bottom:10px">Vom Programm berechnet und nicht im Spiel erprobt.</p><div class="ideas one">${r.ideas.map((x, i) => ideaRow(x, i, 'fr')).join('')}</div>` : ''}` : ''}</section></div>`;
}
function ideasPage() {
  const n = ui.n, l = ui.nl || [];
  return `<p class="soft" style="margin-bottom:14px">Kombinationen aus Klasse und Skill, die es unter den fertigen Builds nicht gibt. Das Programm prüft Skilltree, Attribute und Aszendenz. Im Spiel erprobt sind sie nicht.</p>
  ${chips('ncls', clsList('Alle Klassen'), n.cls)}<div class="row between" style="margin:4px 0 16px">${chips('nwild', [['0', 'Passt sicher'], ['1', 'Ruhig verrückt']], n.wild ? '1' : '0')}<button class="btn" data-a="roll">Neue Ideen würfeln</button></div>
  <div class="ideas">${l.map((x, i) => ideaRow(x, i, 'nl')).join('') || '<p class="soft">Hier ist nichts mehr übrig. Wähle eine andere Klasse.</p>'}</div>`;
}
function adviceBox(a, form) {
  if (!a) return '';
  return `<div class="box adv"><div class="row between"><h2 style="margin:0">Passt das zusammen?</h2>${gradeTag(a.grade)}</div><ul class="chk">${a.why.map(([k, t]) => `<li class="${k > 0 ? 'ok' : k < 0 ? 'no' : 'so'}">${esc(t)}</li>`).join('')}</ul>
  ${form ? `<p class="soft sm">Waffe: ${esc(a.weapon)}. Natürlicher Schutz: ${esc(a.def)}.</p>${a.betterAsc ? `<button class="btn q s" data-a="useasc">Besser passt ${esc(a.betterAsc.d)}</button> ` : ''}${a.betterCls ? `<button class="btn q s" data-a="usecls">Klasse wechseln: ${esc(a.betterCls.d)}, ${esc(a.betterCls.ascDe)}</button>` : ''}${a.known.length ? `<p class="sm">Den gibt es schon fertig: ${a.known.map(k => `<a href="#" data-open="${k.id}">${esc(k.name)}</a>`).join(', ')}</p>` : ''}` : ''}</div>`;
}
function detail(b) {
  const lv = V.char?.level || 1, ph = b.phases[ui.phase ?? Math.max(0, b.phases.findIndex(p => lv <= p.to))] || b.phases[0], active = b.id === V.buildId, other = V.char?.cls && V.char.cls !== b.cls;
  return `<div class="det"><div><h1>${esc(b.name)}</h1><p class="soft" style="margin-top:6px">${esc(b.clsDe)}, Aszendenz ${esc(b.ascDe)} · ${esc(b.style)}${b.tier ? ` · Rangliste: ${b.tier}` : ''}</p><p style="margin-top:9px;font-size:1.08rem">${esc(b.short)}</p></div>
  <div class="rt">${pips('Einfach', 6 - b.ease)}${pips('Bosse', b.boss)}${pips('Gruppen', b.clear)}${pips('Überleben', b.safe)}</div>
  <div class="row"><button class="btn" data-a="play" ${active ? 'disabled' : ''}>${active ? 'Aktiver Build' : 'Diesen Build spielen'}</button>${b.temp ? '<button class="btn q" data-a="keep">In meine Liste</button>' : ''}<button class="btn q" data-a="buildtree">Route im Skilltree</button>${B.planner ? '<button class="btn q" data-a="export">In den Build-Planer von PoE2 kopieren</button>' : ''}${b.custom && !b.temp ? '<button class="btn t" data-a="delbuild">Löschen</button>' : ''}</div>
  ${other && !active ? `<p class="soft sm">Dein Charakter ist ${esc(V.char.clsDe)}. Für diesen Build brauchst du einen neuen Charakter der Klasse ${esc(b.clsDe)}.</p>` : ''}
  ${b.advice ? adviceBox(b.advice) : ''}
  <section><h2>So spielst du ihn</h2><ol class="play">${b.play.map(x => `<li>${esc(x)}</li>`).join('')}</ol></section>
  <section><h2>Skills nach Stufe</h2><div class="tabs">${b.phases.map((p, i) => `<button data-phase="${i}" aria-pressed="${p === ph}">${p.from} bis ${p.to}</button>`).join('')}</div><ul class="sk">${ph.s.map(x => skillRow({ ...x, locked: x.at > ph.from })).join('')}</ul></section>
  <section><h2>Die wichtigsten Passivpunkte der Reihe nach</h2><table class="nt"><thead><tr><th>etwa Stufe</th><th>Knoten</th><th>Was er bringt</th></tr></thead><tbody>${b.notables.map(n => `<tr><td class="num">${n.at}</td><td><b>${esc(n.d)}</b></td><td>${esc(n.g.slice(0, 2).join(', '))}</td></tr>`).join('')}</tbody></table></section>
  ${b.ascNodes.length ? `<section><h2>Aszendenz ${esc(b.ascDe)}</h2><ol class="play">${b.ascNodes.map(n => `<li><b>${esc(n.d)}</b> <span class="soft">${esc(n.g.slice(0, 2).join(', '))}</span></li>`).join('')}</ol>${b.ascNodes.length < 4 ? '<p class="soft" style="margin-top:8px">Die restlichen Aszendenzpunkte sind frei. Nimm, was dir gefällt.</p>' : ''}</section>` : ''}
  <section><h2>Ausrüstung</h2><dl class="g">${b.gear.map(([a, t]) => `<div><dt>${esc(a)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl></section>
  <section><h2>Tipps</h2><table class="nt">${b.tips.map(([l, t]) => `<tr><td>ab Stufe ${l}</td><td>${esc(t)}</td></tr>`).join('')}</table><p class="soft" style="margin-top:12px">${esc(b.end)}</p></section>
  ${b.src.length ? `<p class="dim sm">Grundlage: ${b.src.map(([n, u]) => `<a href="#" data-url="${esc(u)}">${esc(n)}</a>`).join(', ')}. Reihenfolge der Punkte berechnet dieses Programm.</p>` : ''}</div>`;
}
const FITS = [['sehr gut', 'Passt sehr gut'], ['gut', 'Passt gut'], ['geht', 'Geht'], ['helfer', 'Nur zur Unterstützung'], ['schwierig', 'Schwierig']];
function genForm() {
  const g = ui.g, c = B.classes.find(x => x.n === g.cls), fit = ui.gd?.fit || {};
  const q = (g.q || '').toLowerCase(), sk = B.skills.filter(s => (!g.kind || s.kind === g.kind) && (!q || (s.d + ' ' + s.n + ' ' + B.types[s.type]).toLowerCase().includes(q)));
  const opt = s => `<option value="${esc(s.n)}" ${s.n === g.skill ? 'selected' : ''}>${esc(s.d)} (${B.types[s.type]}, ab Stufe ${s.l})</option>`;
  return `<div class="own"><div class="gen"><p class="soft">Such dir Klasse und Lieblingsskill aus. Das Programm sagt dir, ob das zusammenpasst, und berechnet dann alle 123 Passivpunkte, Unterstützungen, Aszendenz und Ausrüstung.</p>
    <div class="two"><label class="f">Klasse<select data-g="cls">${B.classes.map(x => `<option value="${x.n}" ${x.n === g.cls ? 'selected' : ''}>${esc(x.d)}</option>`).join('')}</select></label>
    <label class="f">Aszendenz<select data-g="asc">${c.asc.map(a => `<option value="${a.id}" ${a.id === g.asc ? 'selected' : ''}>${esc(a.d)}</option>`).join('')}</select></label></div>
    <p class="soft sm" style="margin-top:-8px">${esc(B.ascInfo[g.asc] || '')}</p>
    <div>${chips('gkind', [['', 'Alle'], ...Object.entries(B.kinds)], g.kind || '')}<label class="f">Hauptskill<input type="search" data-g="q" placeholder="Suchen, zum Beispiel Falle, Pfeil oder Blitz" value="${esc(g.q || '')}"></label></div>
    <select data-g="skill" size="10" aria-label="Hauptskill">${FITS.map(([k, d]) => { const l = sk.filter(s => fit[s.n] === k); return l.length ? `<optgroup label="${d}">${l.map(opt).join('')}</optgroup>` : ''; }).join('')}</select>
    <div class="two"><label class="f">Verteidigung<select data-g="def"><option value="">Passend zur Klasse</option>${Object.entries(B.defs).map(([k, d]) => `<option value="${k}" ${k === g.def ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label>
    <label class="f">Schwerpunkt<select data-g="focus">${[['balanced', 'Ausgewogen'], ['safe', 'Selten sterben'], ['boss', 'Starke Bosskämpfe'], ['clear', 'Schnell durch Gruppen']].map(([k, d]) => `<option value="${k}" ${k === g.focus ? 'selected' : ''}>${d}</option>`).join('')}</select></label></div>
    <div><button class="btn" data-a="dogen" ${g.skill ? '' : 'disabled'}>Build berechnen</button></div></div>
  <div class="side">${g.skill ? adviceBox(ui.gd?.adv, true) : ''}<section><h2>Das passt zu: ${esc(c.d)}</h2><p class="soft sm" style="margin-bottom:10px">Ein Klick übernimmt Skill und Aszendenz.</p><div class="ideas one">${(ui.gd?.rec || []).map((x, i) => ideaRow(x, i, 'rec')).join('') || '<p class="soft">In dieser Art passt nichts gut zu dieser Klasse.</p>'}</div></section></div></div>`;
}
/** Empfehlungen, Einschaetzung und Sortierung fuer das Formular holen */
async function genLoad() {
  const g = ui.g = ui.g || { cls: V.char?.cls || 'Shadow', asc: null, skill: null, def: '', focus: 'balanced', kind: '' }, c = B.classes.find(x => x.n === g.cls); if (!c.asc.some(a => a.id === g.asc)) g.asc = c.asc[0].id;
  const [rec, adv, fit] = await Promise.all([call('recommend', { cls: g.cls, kind: g.kind || undefined }), g.skill ? call('advise', g) : null, call('skillFit', g.cls)]);
  ui.gd = { rec, adv, fit };
}
const findLoad = async () => { const f = ui.f; ui.fr = await call('finder', { cls: f.cls || undefined, kind: f.kind || undefined, type: f.type || undefined, wants: f.wants, early: f.early }); };
const rollIdeas = async more => { const n = ui.n; if (!more) n.seen = []; const ask = () => call('ideas', { cls: n.cls || undefined, wild: n.wild, seen: n.seen }); let l = await ask(); if (!l.length && n.seen.length) { n.seen = []; l = await ask(); } n.seen.push(...l.map(x => x.key)); ui.nl = l; };
async function openTab(t) { ui.tab = t; ui.sub = false; if (t === 'own') await genLoad(); if (t === 'find' && !ui.fr) await findLoad(); if (t === 'new' && !ui.nl) await rollIdeas(); if (t === 'list' && (!ui.info || ui.info.temp)) await pick(buildsOf(ui.cls ?? (V.char?.cls || ''))[0]?.id); render(true); }
async function openIdea(x) { const b = await call('preview', { cls: x.cls, asc: x.asc, skill: x.skill, focus: x.focus }); V = await call('view'); ui.build = b.id; ui.phase = null; ui.info = b; ui.sub = true; ui.back = M.scrollTop; render(true); }
async function pick(id) { ui.build = id; ui.phase = null; ui.info = id ? await call('build', id) : null; }

// ------------------------------------------------------------------ Items
/** Verkaufspreis: Angebote oeffnen, dann die Preise kopieren oder eintippen. */
function sellBox(r) {
  const own = V.settings.tradeIn !== 'browser', u = ui.unit || 'chaos', opt = (v, t) => `<option value="${v}" ${u === v ? 'selected' : ''}>${t}</option>`;
  return `<div class="box sellbox"><h2>Für wie viel verkaufen?</h2><ol class="st"><li>Klick oben auf „Angebote suchen“. <span class="soft sm">${r.market.none ? '' : priceNote(r.market)}</span></li>
   <li>Klick auf eine leere Stelle der Seite, dann <kbd>Strg</kbd> <kbd>A</kbd> und <kbd>Strg</kbd> <kbd>C</kbd>. ${own ? 'Der Preis erscheint von selbst.' : 'Füge den Text unten ein.'}</li>
   <li><label for="offers">${own ? 'Oder tipp hier die Preise der billigsten Angebote ein:' : 'Oder tipp nur die Preise der billigsten Angebote ein:'}</label><div class="sellin"><textarea id="offers" rows="2" placeholder="Zum Beispiel: 5, 6, 8">${esc(ui.offers || '')}</textarea><div class="row"><select id="unit" aria-label="Währung">${opt('chaos', 'Chaossphären')}${opt('ex', 'Erhabene')}${opt('div', 'Göttliche')}</select><button class="btn" data-a="sell">Ausrechnen</button></div></div></li></ol></div>`;
}
function itemsPage() {
  const k = V.settings.keys;
  return `<h1>Items bewerten</h1><p class="soft" style="margin:8px 0 20px">Im Spiel: Maus auf ein Item, dann <kbd>${esc(k.check)}</kbd>. Die große Note sagt, wie gut das Item allgemein auf deiner Stufe ist, egal für welchen Build. Hier kannst du auch einen kopierten Item-Text einfügen. Mit <kbd>${esc(k.stash)}</kbd> siehst du bei offener Truhe oder offenem Inventar, was alles darin wert ist.</p>
  <div class="it"><section><label class="f">Item-Text<textarea id="itx" rows="9" placeholder="Im Spiel Strg+C auf einem Item drücken und hier einfügen">${esc(ui.itemText || '')}</textarea></label><div class="row" style="margin-top:10px"><button class="btn" data-a="rate">Bewerten</button><button class="btn q" data-a="paste">Aus der Zwischenablage</button></div>
  <h2 style="margin-top:32px">Deine Ausrüstung</h2><p class="soft sm">Prüfe ein Item und speichere es als „Trage ich jetzt“. Danach siehst du bei jedem Fund, ob er besser ist.</p>
  <div class="slots">${V.gear.map(g => (g.name ? slotBtn(g) : `<div class="slot e"><div>${esc(g.label)}<small>noch nichts gespeichert</small></div></div>`)).join('')}</div></section>
  <section><div class="res">${ui.item ? itemCard(ui.item, { full: true, tune: true }) : '<div class="ic"><div class="sec soft" style="border:0">Hier erscheint die Bewertung.</div></div>'}</div>
  ${ui.item && wearButtons(ui.item) ? `<div class="row wear" style="margin-top:12px">${wearButtons(ui.item)}</div>` : ''}
  ${ui.item?.market ? sellBox(ui.item) : ''}
  <p class="dim sm" style="margin-top:14px">S: die besten 3 % für deine Stufe. A: die besten 12 %. B: gut. C: Durchschnitt. D und E: schwach. „Für dich“ sagt, ob du es anziehen sollst. Preise stecken nicht in der Note.</p></section></div>`;
}

// ------------------------------------------------------------------ Grundlagen
function wissenPage() {
  const ks = Object.keys(TREE.nodes).filter(i => TREE.nodes[i].t === 'k' && !TREE.nodes[i].a).map(Number).sort((a, b) => TREE.nodes[a].d.localeCompare(TREE.nodes[b].d, 'de'));
  if (!ui.ks) { Promise.all(ks.map(i => call('node', i, null))).then(r => { ui.ks = r; if (page === 'wissen') render(); }); }
  return `<h1>Grundlagen</h1><div class="bas">${B.basics.map(x => `<section><h2>${esc(x.t)}</h2><ul>${x.p.map(p => `<li>${esc(p)}</li>`).join('')}</ul></section>`).join('')}</div>
  <h2 style="margin-top:14px">Alle ${ks.length} Schlüsselknoten einfach erklärt</h2><p class="soft" style="margin-bottom:10px">Schlüsselknoten ändern Spielregeln. „Ja“ heißt: für den passenden Build auch am Anfang gut.</p>
  <table class="nt"><thead><tr><th>Name</th><th>Was passiert</th><th>Für wen</th><th>Für Anfänger</th></tr></thead><tbody>${(ui.ks || []).map(n => `<tr><td><button class="btn t s" style="padding:0" data-node="${n.id}">${esc(n.d)}</button></td><td>${esc(n.why)}</td><td class="soft">${esc(n.forWho || '')}</td><td class="v-${n.beginner}">${{ ja: 'Ja', später: 'Später', nein: 'Eher nicht' }[n.beginner] || ''}</td></tr>`).join('')}</tbody></table>`;
}

// ------------------------------------------------------------------ Einstellungen
function settingsPage() {
  const s = V.settings, bad = V.keysFailed || [];
  const sw = (k, t, d) => `<label class="ln"><span><b>${t}</b><br><span class="soft sm">${d}</span></span><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}></label>`;
  const key = (k, t) => `<div class="ln"><span><b>${t}</b>${bad.includes(k) ? '<br><span class="dn sm">Diese Taste ist schon belegt. Wähle eine andere.</span>' : ''}</span><button class="keyb ${cap?.k === k ? 'on' : ''}" data-key="${k}">${cap?.k === k ? 'Taste drücken' : esc(s.keys[k] || 'keine')}</button></div>`;
  return `<h1>Einstellungen</h1><div class="set"><section><h2>Charakter</h2><div class="ln"><span><b>Aktiver Charakter</b><br><span class="soft sm">Kommt aus der Logdatei. Fehlt er, lege ihn von Hand an.</span></span><select data-char>${V.chars.map(c => `<option value="${esc(c.name)}" ${c.name === V.active ? 'selected' : ''}>${esc(c.name)} (${esc(c.clsDe || '?')} ${c.level})</option>`).join('') || '<option>keiner</option>'}</select></div>
    <div class="ln"><span><b>Build</b><br><span class="soft sm">${V.char?.free ? 'Du spielst ohne Build. Items werden allgemein bewertet.' : esc(V.builds.find(b => b.id === V.buildId)?.name || 'noch keiner')}</span></span>${V.char?.free ? '<button class="btn q s" data-go="builds">Build auswählen</button>' : '<button class="btn q s" data-a="free">Ohne Build spielen</button>'}</div>
    <div class="ln"><span><b>Schon gesetzte Punkte</b><br><span class="soft sm">Wenn deine Punkte im Spiel anders liegen als hier.</span></span><button class="btn q s" data-a="editpts" ${V.buildId || V.char?.free ? '' : 'disabled'}>Punkte eintragen</button></div>
    <div class="ln"><span><b>Von Hand anlegen</b></span><span class="row" style="flex-wrap:nowrap"><input type="text" id="cn" placeholder="Name" maxlength="30" style="width:150px"><button class="btn q s" data-a="addchar">Anlegen</button></span></div></section>
  <section><h2>Tasten</h2>${key('check', 'Item prüfen')}${key('stash', 'Truhe und Inventar bewerten')}${key('live', 'Live-Preise zum Item öffnen')}${key('done', 'Punkt als gesetzt abhaken')}${key('overlay', 'Overlay ein und aus')}${key('app', 'Diese App öffnen')}<p class="soft sm" style="margin-top:8px">Zum Ändern anklicken und die neue Taste drücken. Esc bricht ab. Die Tasten gelten nur im Spiel und in diesem Fenster, damit sie in anderen Programmen frei bleiben. Nur „Diese App öffnen“ geht überall.</p></section>
  <section><h2>Overlay</h2>${sw('overlayOn', 'Overlay anzeigen', 'Lässt sich im Spiel jederzeit mit der Taste umschalten.')}${sw('onlyInGame', 'Nur im Spiel zeigen', 'Blendet das Overlay aus, sobald ein anderes Fenster vorn ist.')}${sw('compact', 'Kleine Ansicht', 'Zeigt nur den nächsten Punkt und Belohnungen im Gebiet.')}
    <label class="ln"><b>Größe</b><input type="range" min="0.8" max="1.6" step="0.05" value="${s.scale}" data-range="scale"></label><label class="ln"><b>Deckkraft</b><input type="range" min="0.55" max="1" step="0.05" value="${s.opacity}" data-range="opacity"></label>
    <div class="ln"><span><b>Position</b><br><span class="soft sm">Im Spiel an der Kopfzeile ziehen.</span></span><button class="btn q s" data-a="resetpos">Zurücksetzen</button></div></section>
  <section><h2>Preise</h2><div class="ln"><span><b>Deine Liga</b><br><span class="soft sm">Jede Liga hat eigene Preise. Du siehst sie im Spiel bei der Charakterauswahl.</span></span><select data-league>${[...new Set([...B.leagues, s.league])].map(l => `<option ${l === s.league && !ui.league ? 'selected' : ''}>${esc(l)}</option>`).join('')}<option value="" ${ui.league ? 'selected' : ''}>Andere Liga</option></select></div>
    ${ui.league ? '<div class="ln"><span><b>Name der Liga</b><br><span class="soft sm">Genau so, wie er auf der Handelsseite steht.</span></span><span class="row" style="flex-wrap:nowrap"><input type="text" id="lg" maxlength="60" style="width:180px"><button class="btn q s" data-a="league">Speichern</button></span></div>' : ''}
    ${sw('est', 'Seltene Items schätzen', 'Rechnet auf deinem PC aus, wofür gleich gute Items angeboten wurden. Nichts wird verschickt.')}${sw('prices', 'Preise auf der Karte zeigen', 'Für Währung, Runen, rohe Gemmen und einzigartige Items. Richtwerte von poe.ninja, dort etwa stündlich neu. Verschickt werden nur Liga und Warengruppe. Für Truhe und Inventar holt das Programm dazu einmal 4 MB Bilder von GitHub.')}
    <div class="ln"><span><b>Live-Preise öffnen</b><br><span class="soft sm">Zeigt, wofür ähnliche Items gerade angeboten werden, auf der offiziellen Handelsseite. Lädt sie im Overlay nicht, nimm den Browser.</span></span><select data-tradein><option value="overlay" ${s.tradeIn === 'browser' ? '' : 'selected'}>Im Overlay</option><option value="browser" ${s.tradeIn === 'browser' ? 'selected' : ''}>Im Browser</option></select></div></section>
  <section><h2>Daten und Regeln</h2>${sw('logOk', 'Logdatei des Spiels lesen', 'Erkennt Stufe, Gebiet, Quest-Punkte und gesetzte Passivpunkte. Chat wird übersprungen, nichts verlässt deinen PC.')}${sw('autoPts', 'Gesetzte Punkte automatisch übernehmen', 'Aus der Logdatei. Aus: Du hakst jeden Punkt selbst ab.')}
    <div class="ln"><span><b>Item kopieren</b><br><span class="soft sm">Automatisch: Deine Taste löst genau ein Strg+C im Spiel aus. Von Hand: Du drückst erst Strg+C, dann die Taste.</span></span><select data-copy><option value="auto" ${s.copy === 'auto' ? 'selected' : ''}>Automatisch</option><option value="manual" ${s.copy === 'manual' ? 'selected' : ''}>Von Hand</option></select></div>
    <div class="ln"><span><b>Logdatei</b><br><span class="soft sm">${esc(s.logFile || 'nicht gefunden')}</span></span><button class="btn q s" data-a="picklog">Ändern</button></div>
    <p class="soft sm" style="margin-top:12px">Dieses Programm liest keinen Spielspeicher, ändert keine Spieldateien und spielt nichts automatisch. Es ist nicht von Grinding Gear Games geprüft oder freigegeben. Die Regeln für Zusatzprogramme können sich ändern.</p>
    <div class="ln"><span><b>Fehler-Protokoll</b><br><span class="soft sm">Klappt etwas nicht, steht der Grund oft in dieser Datei. Sie bleibt auf deinem PC. Version ${esc(B.version)}</span></span><button class="btn q s" data-a="errors">Anzeigen</button></div>
    <div class="ln"><span><b>Programm beenden</b><br><span class="soft sm">Das Fenster zu schließen reicht nicht: Dann läuft das Overlay weiter, Symbol unten rechts neben der Uhr.</span></span><button class="btn q s" data-a="quit">Beenden</button></div></section></div>`;
}

// ------------------------------------------------------------------ Skilltree
function treeOpts() {
  const id = ui.treeBuild || V.buildId || null, mine = id === (V.buildId || null), b = V.builds.find(x => x.id === id);
  return { id, mine, cls: b?.cls || V.char?.cls || 'Shadow', route: mine ? V.route : ui.treeRoute || [], taken: mine ? [...(V.char?.taken || [])] : [] };
}
function treePage() {
  tp?.destroy();
  M.innerHTML = `<div class="treep"><div class="cv"><canvas></canvas><div id="bann"></div><div class="hud"><button class="btn q s" data-a="zin" aria-label="Näher">+</button><button class="btn q s" data-a="zout" aria-label="Weiter weg">−</button><button class="btn q s" data-a="zroute">Ganze Route</button><button class="btn q s" data-a="znext">Nächster Punkt</button></div></div>
  <aside><label class="f">Build<select data-treeb>${V.buildId ? '' : '<option value="">Ohne Build, nur meine Punkte</option>'}${B.classes.map(c => { const l = V.builds.filter(b => b.cls === c.n); return l.length ? `<optgroup label="${esc(c.d)}">${l.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>
  <label class="f">Suche<input type="search" id="tq" placeholder="Leben, Falle, Einfrieren …" value="${esc(ui.treeQ)}"></label><div class="hits" id="hits"></div><div class="nd" id="nd"></div>
  <div class="leg"><span><i style="color:var(--gold)"></i>hast du schon</span><span id="legr"><i style="color:var(--ak)"></i>kommt noch, mit Nummer</span><span><i style="color:var(--good)"></i>Suchtreffer</span></div>${V.char?.sync ? '<span class="soft sm">Deine Punkte kommen direkt aus dem Spiel.</span>' : '<button class="btn q s" data-a="editpts">Meine Punkte eintragen</button>'}</aside></div>`;
  const o = treeOpts();
  tp = new TreePage(M, TREE, { ...o, onHover: id => { if (id !== null) nodeInfo(id); else if (tp.sel) nodeInfo(tp.sel); }, onSelect: nodeInfo, onEdit: bann });
  tp.edit = ui.edit; $('[data-treeb]').value = o.id || ''; bann(); treeHud();
  const mine = tp; requestAnimationFrame(() => { if (tp !== mine) return; if (ui.focus) { tp.sel = ui.focus; tp.focus([ui.focus], 1500); nodeInfo(ui.focus); ui.focus = null; } else tp.focus(o.route.length ? (ui.edit ? o.route.slice(0, 40) : o.route) : o.taken.length ? o.taken : [tp.cls().start], o.route.length || o.taken.length ? 500 : 4500); if (ui.treeQ) doSearch(); });
}
function treeUpdate() { if (tp.edit) return; const o = treeOpts(); tp.set(o); treeHud(); }
/** Ohne Route gibt es keinen naechsten Punkt. */
function treeHud() { const r = tp.o.route.length > 0; $('[data-a=znext]').hidden = $('#legr').hidden = !r; $('[data-a=zroute]').textContent = r ? 'Ganze Route' : 'Meine Punkte'; }
function bann() {
  const e = $('#bann'); if (!e) return;
  const p = V.char?.points;
  e.className = tp?.edit ? 'bann' : ''; e.innerHTML = tp?.edit ? `<span><b>Klicke die Punkte an, die du im Spiel schon hast.</b> <span class="soft">Der Weg dorthin füllt sich von allein, ein zweiter Klick entfernt. <span class="num">${tp.o.taken.length} von ${p?.total ?? '?'}</span></span></span><span class="row" style="flex-wrap:nowrap"><button class="btn q s" data-a="clearpts">Leeren</button><button class="btn s" data-a="savepts">Fertig</button></span>` : '';
}
let ndT = 0;
async function nodeInfo(id) {
  const t = ++ndT, o = treeOpts(), n = await call('node', id, o.id), e = $('#nd'); if (t !== ndT || !e) return;
  const nr = tp.nr.get(id);
  e.innerHTML = `<h3>${esc(n.d)}</h3><span class="soft sm">${{ k: 'Schlüsselknoten', n: 'Bedeutender Knoten', s: 'Kleiner Knoten', a: 'Attribut', j: 'Juwelen-Fassung' }[n.t] || ''}${tp.own.has(id) ? ' · hast du schon' : nr ? ` · Punkt ${nr} deiner Route` : ''}</span><ul>${n.g.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${n.why ? `<p>${esc(n.why)}</p>` : ''}${n.forWho ? `<p class="soft">Für: ${esc(n.forWho)}</p>` : ''}`;
}
function doSearch() {
  const r = tp.search(ui.treeQ), e = $('#hits');
  e.innerHTML = ui.treeQ.trim().length < 2 ? '' : r.length ? `<span class="soft sm">${plural(r.length, 'Treffer', 'Treffer')}</span>${r.slice(0, 60).map(id => { const n = tp.view(id); return `<button data-hit="${id}">${esc(n.d)}<small>${esc((n.g?.length ? n.g : n.e).slice(0, 2).join(', '))}</small></button>`; }).join('')}` : '<span class="soft">Nichts gefunden. Versuch ein kürzeres Wort.</span>';
}

// ------------------------------------------------------------------ Start-Dialog
let step = 0;
function welcome() {
  const s = V.settings, c = V.char, el = MOD; el.hidden = false;
  const cls = c?.cls, own = buildsOf(cls), sel = ui.wb ?? (c?.free ? '' : (own.find(b => !b.own) || own[0])?.id);
  const S = [
    `<h1>Willkommen in Wraeclast</h1><p>Dieses Programm zeigt dir im Spiel, welchen Passivpunkt und welchen Skill du als Nächstes nimmst, und bewertet deine Funde.</p>
     <p class="soft">Damit es deine Stufe und dein Gebiet kennt, liest es die Logdatei von PoE2. Chat wird übersprungen und nichts wird verschickt.</p>
     <label class="opt"><input type="radio" name="log" value="1" checked><span><b>Logdatei lesen</b><small>Empfohlen. Stufe, Gebiet, Quest-Punkte und gesetzte Punkte kommen von allein.</small></span></label>
     <label class="opt"><input type="radio" name="log" value="0"><span><b>Nicht lesen</b><small>Du stellst Stufe und Punkte selbst ein.</small></span></label>
     <div class="row" style="justify-content:flex-end"><button class="btn" data-w="log">Weiter</button></div>`,
    `<h1>Wer spielt?</h1>${V.chars.length ? `<p>Diese Charaktere stehen in deiner Logdatei. Mitspieler können auch dabei sein.</p>${V.chars.slice().sort((a, b) => b.level - a.level).map(x => `<label class="opt"><input type="radio" name="ch" value="${esc(x.name)}" ${x.name === V.active ? 'checked' : ''}><span><b>${esc(x.name)}</b><small>${esc(x.clsDe || '')}, Stufe ${x.level}</small></span></label>`).join('')}` : `<p>Ich habe keinen Charakter gefunden. Trag ihn kurz ein.</p><div class="row"><label class="f">Name<input type="text" id="wn" maxlength="30"></label><label class="f">Klasse<select id="wc">${B.classes.map(x => `<option value="${x.n}">${esc(x.d)}</option>`).join('')}</select></label><label class="f">Stufe<input type="number" id="wl" min="1" max="100" value="1" style="width:90px"></label></div>`}
     <div class="row between"><button class="btn t" data-w="back">Zurück</button><button class="btn" data-w="char">Weiter</button></div>`,
    `<h1>Welcher Build?</h1><p class="soft">${cls ? `Fertige Builds für ${esc(c.clsDe)}. ` : ''}Du kannst später jederzeit wechseln oder einen eigenen bauen.</p>${own.map(b => `<label class="opt"><input type="radio" name="bu" value="${b.id}" ${b.id === sel ? 'checked' : ''}><span><b>${esc(b.name)}</b> <span class="soft">${esc(b.style)}</span>${b.start ? ' <span class="fit f-gut">Guter Einstieg</span>' : ''}<small>${esc(b.short)}</small></span></label>`).join('')}<label class="opt"><input type="radio" name="bu" value="" ${sel === '' ? 'checked' : ''}><span><b>Ohne Build</b> <span class="soft">Ich finde selbst heraus, was gut ist</span><small>Keine Route und keine Skill-Vorgaben. Items bewerten und vergleichen geht trotzdem.</small></span></label>
     <div class="row between"><button class="btn t" data-w="back">Zurück</button><button class="btn" data-w="build">Weiter</button></div>`,
    `<h1>Hast du schon Punkte verteilt?</h1><p>Mit Stufe ${c?.level || 1} hast du etwa ${c?.points.total || 0} Passivpunkte. Damit die Route stimmt, muss ich wissen, wo sie liegen.</p>
     <label class="opt"><input type="radio" name="pt" value="edit" ${c?.points.total ? 'checked' : ''}><span><b>Ja, ich trage sie im Baum ein</b><small>Du klickst deine bedeutenden Knoten an, der Weg füllt sich selbst. Danach geht die Route von dort weiter.</small></span></label>
     <label class="opt"><input type="radio" name="pt" value="none" ${c?.points.total ? '' : 'checked'}><span><b>Nein, ich fange an oder verteile neu</b><small>Umskillen kostet Gold beim Verhüllten in der Stadt.</small></span></label>
     <div class="row between"><button class="btn t" data-w="back">Zurück</button><button class="btn" data-w="pts">Los geht's</button></div>`,
  ];
  el.innerHTML = `<div class="dlg" role="dialog" aria-modal="true">${S[step]}</div>`;
  el.querySelector('input:checked, .btn')?.focus(); void s;
}
async function wizard(a) {
  const val = n => MOD.querySelector(`input[name=${n}]:checked`)?.value;
  if (a === 'back') step = Math.max(0, step - 1);
  if (a === 'log') { await call('settings', { logOk: val('log') === '1' }); await call('logReady'); step = 1; } // eine grosse Logdatei braucht einen Moment
  if (a === 'char') { if (V.chars.length) await call('char', val('ch')); else await call('char', $('#wn').value.trim() || 'Mein Charakter', { cls: $('#wc').value, level: $('#wl').value }); step = 2; }
  if (a === 'build') { ui.wb = val('bu'); if (ui.wb) await call('setBuild', ui.wb); else await call('setFree'); step = 3; await refresh(); if (V.char?.sync || !ui.wb) { await call('settings', { welcomed: true }); MOD.hidden = true; await refresh(); go('weg'); return; } }
  if (a === 'pts') { const v = val('pt'); if (v === 'none') await call('setTaken', []); await call('settings', { welcomed: true }); MOD.hidden = true; await refresh(); if (v === 'edit') { ui.treeBuild = null; page = 'tree'; ui.edit = true; render(true); } else go('weg'); return; }
  await refresh(); welcome();
}

// ------------------------------------------------------------------ Ereignisse
async function refresh() { V = await call('view'); PICS = V.pics; await gearFor(); }
async function gearFor() {
  const k = V.buildId && V.char ? V.buildId + V.char.taken.join() : null; if (k !== ui.respKey) { ui.resp = k ? await call('respec') : null; ui.respKey = k; }
  if (V.buildId && ui.gearId !== V.buildId) { ui.gear = (await call('build', V.buildId)).gear; ui.gearId = V.buildId; }
}
const act = {
  take: () => call('takeNext'), undo: () => call('undoTake'), showtree: () => { ui.treeBuild = null; ui.focus = V.overlay.next[0]?.id; go('tree'); },
  respec: async () => { await call('respecDone'); toast('Gemerkt. Die Route ist neu berechnet.'); },
  quit: () => call('quit'), errors: async () => { if (!await call('errors')) toast('Bisher wurde kein Fehler aufgeschrieben.'); },
  roll: async () => { await rollIdeas(true); render(); }, subback: () => { ui.sub = false; const y = ui.back || 0; render(true); M.scrollTop = y; },
  keep: async () => { const b = await call('generate', ui.info.opts); V = await call('view'); await pick(b.id); render(); toast('Gespeichert. Du findest ihn unter „Fertige Builds“ ganz oben.'); },
  useasc: async () => { ui.g.asc = ui.gd.adv.betterAsc.id; await genLoad(); render(); }, usecls: async () => { const x = ui.gd.adv.betterCls; ui.g.cls = x.cls; ui.g.asc = x.asc; await genLoad(); render(); },
  dogen: async () => { const b = await call('generate', { cls: ui.g.cls, asc: ui.g.asc, skill: ui.g.skill, def: ui.g.def || undefined, focus: ui.g.focus }); V = await call('view'); ui.cls = b.cls; await pick(b.id); ui.sub = true; ui.back = 0; render(true); toast('Build berechnet'); },
  play: async () => {
    const b = ui.info; if (V.char?.cls && V.char.cls !== b.cls) { const n = V.chars.find(c => c.cls === b.cls); await call('char', n ? n.name : `Neuer ${b.clsDe}`, n ? null : { cls: b.cls, level: 1 }); }
    await call('setBuild', b.id); ui.gearId = null; await refresh(); go('weg'); toast(`Aktiv: ${b.name}`);
  },
  free: async () => { await call('setFree'); ui.gearId = null; ui.treeBuild = null; if (ui.item?.text) ui.item = await call('check', ui.item.text); await refresh(); go('weg'); toast('Du spielst jetzt ohne Build'); },
  lastbuild: async () => { await call('setBuild', V.char.last); ui.gearId = null; await refresh(); await pick(V.buildId); go('weg'); toast(`Aktiv: ${V.overlay.build}`); },
  league: async () => { const v = $('#lg').value.trim(); if (!v) return; const r = await call('settings', { league: v }); ui.league = false; await refresh(); render(); toast(r.settings.league === v ? `Liga gespeichert: ${v}` : 'Diesen Namen kann ich nicht verwenden.'); },
  mytree: () => { ui.treeBuild = null; go('tree'); },
  buildtree: () => { ui.treeBuild = ui.info.id; ui.treeRoute = ui.info.order; go('tree'); },
  export: async () => { const r = await call('exportBuild', ui.info.id); toast(r.ok ? 'Gespeichert. Im Spiel: P drücken, dann oben links das Planer-Symbol.' : `Ging nicht: ${r.why || ''}`); },
  delbuild: async () => { await call('removeBuild', ui.info.id); ui.info = null; ui.build = null; ui.sub = false; V = await call('view'); render(true); },
  rate: async () => { ui.offers = ''; ui.itemText = $('#itx').value; ui.item = await call('check', ui.itemText); render(); }, paste: async () => { ui.item = await call('paste'); ui.itemText = ui.item.text || ui.itemText; render(); },
  sell: async () => {
    ui.unit = $('#unit').value; const v = $('#offers').value, s = await call('sell', ui.item.text, v, ui.unit); ui.offers = v.length > 300 ? '' : v;
    if (s) { ui.item = { ...ui.item, sell: s }; TOAST.classList.remove('on'); } render(); if (s) $('.res .sell')?.scrollIntoView({ block: 'nearest' }); else toast('Darin stehen keine Preise. Schreib zum Beispiel: 5, 6, 8');
  },
  price: async () => { toast(await call('price', ui.item.text) ? 'Handelsseite geöffnet' : 'Dafür gibt es keine Suche.'); },
  unequip: async () => { const n = await call('unequip', ui.item.slotKey); toast(n ? `Gespeichert ist dort wieder: ${n}` : 'Nicht mehr als getragen gespeichert'); ui.item = await call('check', ui.item.text); V = await call('view'); render(); },
  zin: () => tp.zoomBy(1.35), zout: () => tp.zoomBy(1 / 1.35), zroute: () => tp.focus(tp.o.route.length ? tp.o.route : tp.o.taken.length ? tp.o.taken : [tp.cls().start], 500), znext: () => { const n = tp.o.route[tp.o.taken.length]; if (n) { tp.sel = n; tp.focus([n], 1300); nodeInfo(n); } },
  editpts: () => { ui.treeBuild = null; page = 'tree'; ui.edit = true; render(true); }, clearpts: () => { tp.o.taken = []; tp.set({}); bann(); },
  savepts: async () => { const n = tp.o.taken; ui.edit = false; tp.edit = false; await call('setTaken', n); await refresh(); toast(V.char?.free ? 'Gespeichert.' : 'Gespeichert. Die Route geht jetzt von hier weiter.'); go('weg'); },
  addchar: async () => { const n = $('#cn').value.trim(); if (n) { await call('char', n); await refresh(); go('builds'); } }, resetpos: () => call('settings', { pos: null }), picklog: () => call('pickLog'),
};
document.addEventListener('click', e => { clicked(e).catch(x => { console.error(x); toast('Da ist etwas schiefgegangen. Versuch es noch einmal.'); }); });
async function clicked(e) {
  const t = e.target.closest('button, a'); if (!t) return; const d = t.dataset; if (cap && !d.key) stopCapture(true);
  if (d.url) { e.preventDefault(); call('open', d.url); } else if (d.w) wizard(d.w); else if (d.go) go(d.go);
  else if (d.a) { try { await act[d.a](); } catch (x) { toast('Fehler: ' + x.message); } }
  else if (d.step) call('char', V.char.name, { [d.step]: (V.char[d.step] || 0) + +d.d }); else if (d.act) { ui.act = +d.act; render(); }
  else if (d.tab) await openTab(d.tab); else if (d.open) { e.preventDefault(); ui.back = M.scrollTop; await pick(d.open); ui.sub = true; render(true); }
  else if (d.idea) { const [k, i] = d.idea.split(':'), x = { fr: ui.fr?.ideas, nl: ui.nl, rec: ui.gd?.rec }[k][+i]; if (k !== 'rec') await openIdea(x); else { ui.g.asc = x.asc; ui.g.skill = x.skill; ui.g.q = ''; await genLoad(); render(true); } }
  else if ('fcls' in d || 'fkind' in d || 'ftype' in d || d.fwant) { const f = ui.f; if (d.fwant) f.wants = f.wants.includes(d.fwant) ? f.wants.filter(x => x !== d.fwant) : [...f.wants, d.fwant]; else for (const k of ['cls', 'kind', 'type']) if ('f' + k in d) f[k] = d['f' + k]; await findLoad(); render(); }
  else if ('ncls' in d || d.nwild) { if (d.nwild) ui.n.wild = d.nwild === '1'; else ui.n.cls = d.ncls; await rollIdeas(); render(); }
  else if ('gkind' in d) { ui.g.kind = d.gkind; await genLoad(); render(); }
  else if ('cls' in d) { ui.cls = d.cls; const f = buildsOf(d.cls)[0]; if (ui.info && d.cls && ui.info.cls !== d.cls) await pick(f?.id); render(); }
  else if (d.build) { await pick(d.build); render(); } else if (d.phase) { ui.phase = +d.phase; render(); }
  else if (d.slot) { const g = V.gear.find(x => x.slot === d.slot), fresh = page !== 'items'; ui.itemText = g.text; ui.item = await call('check', g.text); page = 'items'; render(fresh); }
  else if (d.pick || d.mode) { ui.item.market = (await call('tune', ui.item.text, d.mode ? { mode: d.mode, flip: [] } : { mode: ui.item.market.mode, pick: d.pick })).market; render(); }
  else if (d.vs) { ui.item.versus = ui.item.sets[d.vs]; render(); }
  else if (d.wear) { const s = await call('equip', ui.item.text, d.wear); ui.item = await call('check', ui.item.text); V = await call('view'); render(); toast(s ? `Als getragen gespeichert: ${V.gear.find(x => x.slot === s).label}` : 'Das ließ sich nicht speichern'); }
  else if (d.hit) { const id = +d.hit; tp.sel = id; tp.focus([id], 1300); nodeInfo(id); } else if (d.node) { ui.focus = +d.node; go('tree'); }
  else if (d.key) capture(d.key);
}
document.addEventListener('change', async e => {
  const d = e.target.dataset;
  if (d.bonus) call('bonus', d.bonus, e.target.checked); else if (d.set) call('settings', { [d.set]: e.target.checked }); else if ('copy' in d) call('settings', { copy: e.target.value });
  else if ('tradein' in d) call('settings', { tradeIn: e.target.value });
  else if ('league' in d) { ui.league = !e.target.value; if (e.target.value) await call('settings', { league: e.target.value }); await refresh(); render(); }
  else if ('char' in d) { await call('char', e.target.value); ui.gearId = null; await refresh(); render(); } else if ('treeb' in d && !e.target.value) { ui.treeBuild = null; tp.set(treeOpts()); treeHud(); act.zroute(); } else if ('treeb' in d) { const b = await call('build', e.target.value); if (!b || !tp) return; ui.treeBuild = b.id; ui.treeRoute = b.order; const o = treeOpts(); tp.set(o); treeHud(); tp.focus(o.route, 500); }
  else if (d.g && d.g !== 'q') { ui.g[d.g] = e.target.value; const y = $('[data-g=skill]').scrollTop; await genLoad(); render(); $('[data-g=skill]').scrollTop = d.g === 'cls' ? 0 : y; }
  else if ('fearly' in d) { ui.f.early = e.target.checked; await findLoad(); render(); }
});
document.addEventListener('input', e => {
  const d = e.target.dataset;
  if (d.range) call('settings', { [d.range]: +e.target.value }); if (e.target.id === 'tq') { ui.treeQ = e.target.value; doSearch(); }
  if (d.g === 'q') { ui.g.q = e.target.value; render(); const i = $('[data-g=q]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
});
/** Neue Taste einstellen. Solange gehoeren F6 bis F10 nicht dem Programm, sonst kaeme der Druck hier nie an. */
let cap = null;
function stopCapture(draw) { if (!cap) return; window.removeEventListener('keydown', cap.h, true); cap = null; call('keysPause', false); if (draw) render(); }
function capture(k) {
  stopCapture();
  const h = async e => {
    e.preventDefault(); e.stopPropagation(); if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
    window.removeEventListener('keydown', h, true); cap = null;
    if (e.key !== 'Escape') { const c = e.code.replace(/^Key|^Digit/, '').replace(/^Numpad(\d)$/, 'num$1'), m = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean); if (!/^(F\d+|[A-Z0-9]|num\d|Insert|Home|End|PageUp|PageDown)$/.test(c) || (!m.length && !/^F\d+$/.test(c))) toast('Bitte eine F-Taste nehmen, oder Strg, Alt oder Umschalt mit Buchstabe oder Zahl.'); else V = await call('settings', { keys: { [k]: [...m, c].join('+') } }); }
    await call('keysPause', false); render();
  };
  cap = { k, h }; call('keysPause', true); window.addEventListener('keydown', h, true); render();
}
// Solange eine Maustaste gedrueckt ist, wird nicht neu gezeichnet. Sonst waere der Knopf beim Loslassen weg und der Klick verloren.
let dragging = false, held = 0, waiting = false; const free = () => { if (!held) return; held = 0; setTimeout(() => { if (waiting && !held) { waiting = false; update(); } }); };
document.addEventListener('pointerdown', e => { held = Date.now(); dragging = e.target.matches('input[type=range]'); }, true); document.addEventListener('pointerup', () => { free(); if (dragging) { dragging = false; render(); } }, true); document.addEventListener('pointercancel', () => { dragging = false; free(); }, true);
window.app.on('view', v => { V = v; if (B) update(); });
async function update() { await gearFor(); if (!MOD.hidden || dragging) return; if (held && Date.now() - held < 1500) { if (!waiting) setTimeout(() => { if (waiting) { waiting = false; held = 0; update(); } }, 1600); waiting = true; return; } const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'checkbox' && page !== 'weg') { nav(); return; } render(false, true); }
window.app.on('item', r => { if (r.kind === 'sell') { if (!r.text) { const p = r.sell.parts.list; toast(`Verkaufspreis: ${r.rates?.chaos > 0 && p.ex ? inWords(p.ex / r.rates.ex, r.rates, true) : r.sell.list}`); return; } call('check', r.text).then(x => { ui.item = x; ui.itemText = x.text; if (page === 'items') render(); }); return; } if (r.text !== ui.item?.text) ui.offers = ''; ui.item = r; ui.itemText = r.text || ''; if (page === 'items') render(); });
window.app.on('price', ({ nr, price }) => { if (ui.item?.nr !== nr) return; ui.item.price = price; const e = $('.res [data-price]'); if (page === 'items' && e) e.innerHTML = priceText(price); });
window.app.on('toast', toast); window.app.on('go', p => { if (MOD.hidden) go(p); });

(async () => {
  [B, V, TREE] = await Promise.all([call('boot'), call('view'), call('tree')]);
  await refresh(); await pick(V.buildId || V.builds.find(b => b.cls === V.char?.cls)?.id || V.builds[0].id);
  render(true); if (!V.settings.welcomed) welcome();
  document.body.dataset.ready = '1';
})();
