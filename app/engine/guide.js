'use strict';
/* Einfache Erklaerungen: Was bringt mir dieser Knoten? Dazu die Grundlagen-Seite. */
const { scoreLine } = require('./tree');

// Alle Schluesselknoten in einfachen Worten. [Erklaerung, fuer wen, Anfaenger-Urteil]
const KEYSTONES = {
  52: ['Zu viel geheiltes Leben füllt dein Energieschild. Dafür lädt das Schild nicht mehr von allein.', 'Builds mit sehr viel Lebensregeneration', 'nein'],
  9085: ['Blutungen wirken nur 1 Sekunde, dafür mit voller Wucht.', 'Blutungs-Builds, die ständig zuschlagen', 'später'],
  11230: ['Automatische Zauber lösen fest alle 2 Sekunden aus.', 'Beschwörer-Mechaniken', 'nein'],
  14540: ['Du wirst nicht mehr leicht betäubt. Sprinten ist dafür schwächer.', 'Langsame Nahkämpfer', 'später'],
  14793: ['Du tauschst deinen gesamten Wille gegen einen Schadenspuffer. Herolde und Auren gehen damit nicht mehr.', 'Spezielle Builds ohne Auren', 'nein'],
  16498: ['Schutz vor Betäubung kommt aus Mana statt aus Energieschild.', 'Builds mit sehr viel Mana', 'nein'],
  18684: ['Fast dein ganzer Schaden wird zu Feuer. Alles andere verursacht nichts mehr.', 'Reine Feuer-Builds', 'später'],
  19288: ['Du weichst seltener ganz aus, lenkst Treffer aber öfter um und nimmst dann weniger Schaden.', 'Builds mit viel Ausweichwert', 'später'],
  25100: ['Keine Phiolen mehr, dafür heilen Fläschchen deutlich stärker.', 'Spieler, die Fläschchen oft nutzen', 'später'],
  25520: ['Tauscht die Arten deiner Ladungen gegeneinander aus.', 'Ladungs-Spezialisten', 'nein'],
  28492: ['Dein ganzer Ausweichwert wird zu Rüstung.', 'Rüstungs-Builds mit Ausweich-Ausrüstung', 'später'],
  32349: ['Du trägst Zweihandwaffen in einer Hand, brauchst aber dreimal so viele Attribute.', 'Krieger mit sehr viel Stärke', 'später'],
  33255: ['Deine Begleiter trinken deine Lebensfläschchen, wenn sie fast tot sind.', 'Begleiter-Builds', 'später'],
  33369: ['Lebensraub ist viel stärker, aber alle anderen Heilungen fallen weg.', 'Schnelle Angreifer mit viel Lebensraub', 'nein'],
  33404: ['Dein Leben lädt sich auf wie sonst das Energieschild. Fläschchen heilen nur halb.', 'Lebens-Builds, die Pausen im Kampf haben', 'später'],
  33420: ['Granaten gehen mit jeder Waffe, kosten aber Manafläschchen.', 'Granaten ohne Armbrust', 'nein'],
  33979: ['Deine Ladungen bekommen deine Verbündeten, nicht du.', 'Unterstützer in der Gruppe', 'nein'],
  34497: ['Kurzer Schaden über Zeit tut weniger weh, neuer dafür erst einmal mehr.', 'Spezielle Verteidigung gegen Gift und Feuer', 'nein'],
  37484: ['Du hältst doppelt so viel Rausch, aber der Rausch selbst gibt keinen Schaden.', 'Skills, die Rausch verbrauchen', 'nein'],
  39935: ['Dein Amulett wirkt auf deine Diener statt auf dich.', 'Diener-Builds', 'später'],
  41861: ['Du darfst zwei verschiedene Begleiter gleichzeitig haben.', 'Begleiter-Builds, dort ein Pflichtknoten', 'ja'],
  42680: ['Deine Feuerzauber machen Chaosschaden statt Feuerschaden.', 'Feuer-Hexen mit Chaos-Schwerpunkt', 'später'],
  44017: ['Du triffst fast immer, aber nie kritisch.', 'Langsame Waffen, wenn du oft danebenschlägst', 'ja'],
  45202: ['Doppelt so viele Totems, die aber deinen Wille belegen.', 'Totem-Builds', 'später'],
  45918: ['Schaden geht zuerst auf dein Mana, dann auf dein Leben. Mana kommt dafür langsamer zurück.', 'Zauberer mit viel Mana', 'später'],
  46742: ['Vertauscht, welche Elementar-Reste du erzeugst.', 'Zauberer mit mehreren Elementen', 'nein'],
  47759: ['Du kannst zwei Flüche gleichzeitig nutzen. Sie brauchen länger, bis sie wirken.', 'Fluch-Builds wie der Lich', 'später'],
  49363: ['Sturm- und Pflanzenzauber: viel mehr Schaden, halbe Kosten, aber kurze Dauer.', 'Pflanzen-Druiden, dort sehr stark', 'ja'],
  49547: ['Verhinderter Schaden füllt dein Energieschild, es lädt aber nicht mehr von allein.', 'Rüstung und Energieschild zusammen', 'nein'],
  51749: ['Kein Mana mehr: Alle Skills kosten Leben.', 'Builds mit viel Leben und guter Heilung', 'später'],
  55048: ['Mehr Schaden, wenn du fast tot getroffen wirst. Kritische Treffer gegen dich tun sehr weh.', 'Riskante Low-Life-Builds', 'nein'],
  55208: ['Du trägst Bogen und Zauberstab zusammen.', 'Zauber-Bogenschützen', 'nein'],
  56349: ['Du hast nur 1 Leben, bist aber immun gegen Chaosschaden und Blutung. Dein Schutz ist nur noch das Energieschild.', 'Energieschild-Builds im Endgame, erst ab sehr viel Schild', 'nein'],
  56605: ['Rollen weicht nicht mehr aus, dafür nimmst du währenddessen 30 % weniger Schaden.', 'Sehr robuste Charaktere', 'nein'],
  57513: ['Dein ganzes Energieschild wird zu Mana, alle Skills kosten doppelt.', 'Mana-Builds', 'nein'],
  59451: ['Verkümmerung verstärkt auch Chaos-Treffer, dafür kein Schaden über Zeit mehr.', 'Chaos-Builds mit Treffern', 'nein'],
  61942: ['Du trägst Talisman und Zepter zusammen, aber hast nur halben Wille.', 'Gestaltwandler mit Dienern', 'nein'],
  64601: ['Du kämpfst mit leeren Händen wie mit einem Kampfstab.', 'Mönche ohne Waffe', 'später'],
};

// [Muster im englischen Text, einfache Erklaerung]
const EXPLAIN = [
  // Erst die Faelle, in denen es nicht um dich selbst geht oder eine Bedingung gilt
  [/Minion/, 'Stärkt deine Diener.'], [/Companion/, 'Stärkt deine Begleiter oder dich, solange einer bei dir ist.'], [/Offering/, 'Opfergaben stärken deine Diener. Hier halten sie mehr aus oder wirken stärker.'], [/Totem/, 'Stärkt deine Totems.'],
  [/^Allies/, 'Stärkt Verbündete in deiner Nähe, auch deine Diener.'], [/Hits against you have/, 'Kritische Treffer gegen dich tun weniger weh.'], [/^Take -|less Damage taken|reduced Damage taken|taken from .* before you/, 'Du nimmst weniger Schaden.'],
  [/^(Immune|Unaffected|Cannot be)|You are (Immune|Unaffected)|reduced .*\bon you\b|Remove .* on you/i, 'Schlechte Effekte wie Brand, Gift, Kälte oder Flüche treffen dich weniger hart.'], [/Broken Armour/, 'Gegner mit zerbrochener Rüstung nehmen noch mehr Schaden.'], [/Armour Break|Break .*Armour/, 'Zerstört Rüstung, danach trifft physischer Schaden härter.'],
  [/of Armour also applies/, 'Deine Rüstung schützt dich dann auch gegen Feuer, Kälte oder Blitz.'], [/Penetrat/, 'Dein Elementarschaden ignoriert einen Teil der Widerstände.'], [/as Extra|Adds \d+ to \d+/i, 'Zusätzlicher Schaden obendrauf. Solche Punkte sind fast immer stark.'], [/Splash Damage/, 'Deine Schläge treffen auch Gegner daneben.'],
  [/Damage.* per /, 'Mehr Schaden, je mehr du vom genannten Wert hast.'], [/increased .*Damage.* against /i, 'Mehr Schaden, aber nur gegen Gegner, auf die der Text zutrifft.'], [/increased .*Damage.* (if|while|for each|during) /i, 'Mehr Schaden, solange die Bedingung im Text erfüllt ist.'],
  [/additional Projectile/, 'Du verschießt öfter ein Geschoss mehr.'], [/Presence Area/, 'Deine Auren und deine Präsenz reichen weiter.'], [/Charm/, 'Deine Phiolen wirken besser.'], [/Leech Mana|Mana Leech/, 'Deine Treffer geben dir Mana zurück.'], [/Recouped as Energy Shield/, 'Ein Teil des erlittenen Schadens kommt als Energieschild zurück.'],
  [/explode/i, 'Getötete Gegner können explodieren und ihre Nachbarn treffen.'], [/Regenerate .*maximum Life|Recover .*maximum Life/, 'Du bekommst Leben zurück.'], [/Enemy .*Resistance/, 'Die Widerstände der Gegner zählen weniger.'], [/^Enemies Blinded/, 'Geblendete Gegner schlagen öfter daneben.'],
  [/Hazard/, 'Stärkt Gefahren, also Dinge am Boden, die auslösen, wenn Gegner sie berühren.'],
  [/Level of all .*Trap/, 'Alle deine Fallen werden eine Stufe stärker.'], [/Traps?\b.*Cooldown|Trap Limit|maximum Traps/, 'Du kannst mehr Fallen in kürzerer Zeit werfen.'],
  [/\bTraps?\b/, 'Macht deine Fallen besser.'], [/Freeze Buildup|Frozen/, 'Gegner frieren schneller ein oder nehmen gefroren mehr Schaden.'],
  [/maximum Life\b/, 'Mehr Leben: Du hältst mehr aus.'], [/maximum Energy Shield/, 'Mehr Energieschild: ein zweiter Lebensbalken, der sich von allein auflädt.'],
  [/Energy Shield Recharge/, 'Dein Energieschild lädt sich schneller wieder auf.'], [/Armour.*Evasion|Evasion.*Energy Shield|Armour.*Energy Shield/, 'Stärkt zwei Verteidigungen auf einmal.'],
  [/Evasion Rating/, 'Du weichst öfter aus.'], [/increased Armour/, 'Du nimmst weniger körperlichen Schaden.'], [/Deflect/, 'Du lenkst Treffer öfter um und nimmst dann weniger Schaden.'],
  [/Movement Speed/, 'Du läufst schneller. Das ist die beste Verteidigung.'], [/Cooldown Recovery/, 'Deine Skills mit Abklingzeit sind schneller wieder bereit.'],
  [/Life Regeneration|Regenerate .* Life/, 'Dein Leben füllt sich ständig langsam auf.'], [/Leech/, 'Deine Treffer heilen dich.'], [/Life Flask|Flask/, 'Deine Fläschchen helfen dir mehr.'],
  [/Mana Regeneration|maximum Mana|Mana Cost/, 'Du hast seltener zu wenig Mana.'], [/Resistance/, 'Weniger Schaden durch Elemente oder Chaos.'],
  [/any Attribute/, 'Wähle das Attribut, das dir für deine nächste Waffe oder Gemme fehlt.'], [/Strength|Dexterity|Intelligence|Attributes/, 'Attribute brauchst du, um Ausrüstung und Gemmen zu benutzen.'],
  [/Stun Threshold|Ailment Threshold/, 'Du wirst seltener betäubt oder eingefroren.'], [/Slowing Potency/, 'Du wirst weniger stark verlangsamt.'], [/Block/, 'Du blockst öfter.'],
  [/Critical Hit Chance/, 'Du triffst öfter kritisch.'], [/Critical Damage/, 'Kritische Treffer tun mehr weh.'], [/Attack and Cast Speed|Skill Speed/, 'Alle Aktionen gehen schneller.'],
  [/Attack Speed/, 'Du greifst schneller an.'], [/Cast Speed/, 'Du zauberst schneller.'], [/Penetrat/, 'Dein Elementarschaden ignoriert einen Teil der Widerstände.'], [/Accuracy/, 'Du triffst zuverlässiger.'],
  [/Impale/, 'Aufspießen: Ein Teil des Schadens trifft beim nächsten Schlag noch einmal.'], [/Poison/, 'Stärkt dein Gift.'], [/Bleed/, 'Stärkt deine Blutungen.'], [/Ignite|Flammab/, 'Gegner brennen öfter oder stärker.'],
  [/Shock/, 'Geschockte Gegner nehmen mehr Schaden.'], [/Chill/, 'Gegner werden langsamer.'], [/Minion/, 'Stärkt deine Diener.'], [/Companion/, 'Stärkt deine Begleiter.'], [/Totem/, 'Stärkt deine Totems.'],
  [/Warcr/, 'Stärkt deine Kriegsschreie.'], [/Curse/, 'Stärkt deine Flüche.'], [/Mark/, 'Stärkt deine Male auf starken Gegnern.'], [/Herald/, 'Stärkt deine Herolde.'], [/Stealth|Darkness|Shade|Ambush/, 'Stärkt Angriffe aus der Tarnung.'],
  [/Area of Effect/, 'Deine Skills treffen einen größeren Bereich.'], [/reduced (?!.*Movement).*Duration/, 'Effekte enden früher. Gut für Skills, die erst am Ende zünden.'], [/Duration/, 'Effekte halten länger.'], [/Stun Buildup|Heavy Stun|Daze/, 'Du betäubst Gegner schneller.'], [/Pin|Immobilis/, 'Du hältst Gegner leichter fest.'],
  [/Spirit|Reservation/, 'Mehr Platz für dauerhafte Skills wie Herolde.'], [/Charge/, 'Du sammelst oder nutzt Ladungen besser.'], [/Rage/, 'Mehr Rausch, also mehr Angriffsschaden.'], [/Break/, 'Zerstört Rüstung, danach trifft physischer Schaden härter.'],
  // seltenere Effekte
  [/Recouped as Life/, 'Ein Teil des erlittenen Schadens kommt als Leben zurück.'], [/Recouped as Mana/, 'Ein Teil des erlittenen Schadens kommt als Mana zurück.'], [/(less|reduced) .*Damage taken|Damage taken .*(before|from)|take .*less Damage|taken as/i, 'Du nimmst weniger Schaden.'], [/Broken Armour/, 'Gegner mit zerbrochener Rüstung nehmen noch mehr Schaden.'], [/Ballista/, 'Stärkt deine Ballisten.'],
  [/Avoid being Stunned/, 'Du wirst seltener betäubt.'], [/Demons|Undead/, 'Mehr Schaden, aber nur gegen diese Gegnerart.'], [/as Extra|Adds \d+ to \d+/, 'Zusätzlicher Schaden obendrauf, der sich mit allem anderen multipliziert.'], [/Energy Shield per/, 'Deine Rüstungsteile geben dir zusätzlich Energieschild.'],
  [/Exposure/, 'Anfälligkeit senkt den Elementarwiderstand der Gegner. Dieser Punkt verstärkt sie.'], [/Blind/, 'Geblendete Gegner schlagen öfter daneben.'], [/Recoup/, 'Ein Teil des erlittenen Schadens kommt als Leben zurück.'],
  [/Damaging Ailments deal/, 'Gift, Blutung und Brand machen ihren Schaden in kürzerer Zeit.'], [/non-damaging Ailments/i, 'Schock, Kälte und Einfrieren wirken stärker.'], [/Damaging Ailments/, 'Gift, Blutung und Brand machen mehr Schaden.'], [/Ailment/, 'Deine Treffer lösen öfter oder stärker Effekte aus, zum Beispiel Schock, Brand oder Gift.'],
  [/Arcane Surge/, 'Arkane Woge: Du zauberst kurz schneller und bekommst mehr Mana zurück.'], [/Archon/, 'Archon ist eine starke Stärkung auf Zeit. Hier hält oder wirkt sie besser.'], [/Quiver/, 'Dein Köcher gibt dir mehr von seinen Werten.'],
  [/Fissure/, 'Du erzeugst mehr Spalten im Boden, die Schaden machen.'], [/Aftershock/, 'Deine Hiebe lösen öfter ein Nachbeben aus und treffen dann zweimal.'], [/Jagged Ground/, 'Zerklüfteter Boden bremst Gegner und macht ihnen mehr zu schaffen.'], [/Thorns/, 'Dornen: Gegner verletzen sich, wenn sie dich treffen.'],
  [/Remnant/, 'Überreste sind Kugeln, die dich beim Aufsammeln stärken. Hier bekommst du mehr davon oder sammelst leichter ein.'], [/Infusion/, 'Infusionen verstärken deine Elementarzauber. Hier hast du mehr davon oder sie halten länger.'], [/Parr(y|ied)/, 'Parieren wehrt einen Schlag ab und schwächt den Gegner. Hier klappt das besser.'],
  [/Withered|Wither/, 'Verkümmerung: Gegner nehmen mehr Chaosschaden.'], [/Decay|Blight|Desecrat|Volatil|Incision/, 'Stärkt einen Effekt, der Gegner nach und nach schwächt.'], [/Electrocut/, 'Elektrisierte Gegner können kurz nichts tun. Das geht hier schneller.'], [/Puppet Master|Command Skill/, 'Befehle an deine Diener machen sie kurz stärker.'],
  [/Reload|Ammunition|Bolt/, 'Deine Armbrust schießt flüssiger oder lädt schneller nach.'], [/Pierce/, 'Deine Geschosse fliegen durch Gegner hindurch und treffen die dahinter.'], [/Chain/, 'Deine Treffer springen auf weitere Gegner über.'], [/Fork/, 'Deine Geschosse teilen sich nach einem Treffer.'],
  [/Energy (for|per)|increased Energy|Energy\b.*Trigger|Invocat|Trigger|Meta Skills/, 'Auslöser-Skills sammeln schneller Energie und zünden öfter.'], [/Glory/, 'Du sammelst schneller Ruhm für Banner und große Skills.'], [/Banner/, 'Deine Banner wirken besser.'], [/Aura/, 'Deine Auren wirken stärker.'], [/Fragment|Ice Crystal/, 'Deine Eiskristalle und Fragmente explodieren passender oder öfter.'],
  [/Combo/, 'Du baust schneller Kombos für starke Schläge auf.'], [/Melee Strike Range|Strike Range/, 'Deine Schläge reichen ein Stück weiter.'], [/Onslaught/, 'Ansturm: Du bewegst dich und handelst kurz schneller.'], [/Equipped Focus/, 'Dein Fokus in der zweiten Hand gibt mehr Schutz.'], [/Debuffs on you expire/, 'Schlechte Effekte auf dir verschwinden schneller.'],
  [/Debuffs you inflict|Slow/, 'Gegner werden stärker gebremst.'], [/Buffs? on you/, 'Gute Effekte auf dir halten länger.'], [/Seal/, 'Siegel-Skills laden sich schneller auf und lösen dann mehrfach aus.'], [/Offering/, 'Opfergaben stärken deine Diener. Hier halten sie mehr aus oder wirken stärker.'], [/Corpse/, 'Du kannst Leichen öfter für Skills nutzen.'],
  [/Intimidat/, 'Eingeschüchterte Gegner nehmen mehr Schaden von deinen Angriffen.'], [/Plants?\b|Overgrow/, 'Deine Pflanzen wachsen schneller und werden stärker.'], [/Hinder/, 'Gelähmte Gegner laufen langsamer.'], [/Shapeshift/, 'Bringt etwas, wenn du dich in ein Tier verwandelst.'],
  [/Life Recovery|Recover.*Life|Life per|Gain \d+ Life/, 'Du bekommst mehr Leben zurück.'], [/Mana Recovery|Mana per/, 'Du bekommst mehr Mana zurück.'], [/Light Radius/, 'Du siehst weiter. Der zweite Wert ist hier der wichtige.'], [/Grenade/, 'Deine Granaten zünden schneller, öfter oder doppelt.'], [/Freeze Threshold/, 'Du wirst seltener eingefroren.'],
  [/Culling|Cull/, 'Gegner mit wenig Leben sterben sofort. Diese Grenze steigt hier.'], [/Stun Recovery|Light Stunned|be Stunned/, 'Betäubungen stören dich weniger.'], [/Corrupted Blood/, 'Verderbtes Blut schadet dir weniger.'], [/Attribute Requirements/, 'Ausrüstung und Gemmen brauchen weniger Attribute.'], [/avoid Death|Avoid/i, 'Eine kleine Chance, einem tödlichen Treffer zu entgehen.'],
  [/Embedded|Buried|Blades?\b/, 'Mehr Klingen stecken im Boden oder Gegner, die du später nutzt.'], [/Skill Slot/, 'Du kannst zwei Skills mehr ausrüsten.'], [/Level of all (\w+) Skills/, 'Alle Skills dieser Art werden eine Stufe stärker.'], [/Champion|Gladiator|Arena|Stance/, 'Belohnt den Wechsel zwischen den Haltungen des Duellanten.'],
  [/Sand Dis[ck]|Sand/, 'Verbessert deine Sand-Skills.'], [/Cascad|Echo|Repeat/, 'Deine Skills lösen öfter ein zweites Mal aus.'], [/Orb Skills|Limit/, 'Du kannst mehr davon gleichzeitig aktiv haben.'], [/Satiat|Satiety|Satiation|Bloody Ground|Blood/, 'Belohnt den Kampf auf blutigem Boden.'], [/Cost Efficiency/, 'Deine Skills kosten weniger.'],
  [/Armour against|to Armour|Item Armour|Defend with/, 'Deine Rüstung schützt dich besser.'], 
  [/Projectile/, 'Deine Geschosse werden besser.'], [/Spell Damage/, 'Deine Zauber machen mehr Schaden.'], [/Attack Damage/, 'Deine Angriffe machen mehr Schaden.'], [/Elemental Damage|Fire Damage|Cold Damage|Lightning Damage/, 'Mehr Elementarschaden.'],
  [/Chaos Damage/, 'Mehr Chaosschaden.'], [/Physical Damage/, 'Mehr körperlicher Schaden.'], [/Damage/, 'Mehr Schaden.'], [/Charm/, 'Deine Phiolen wirken besser.'], [/Presence/, 'Deine Aura reicht weiter.'],
  [/Thaumaturgical Dynamism/, 'Gibt dir eine besondere Fähigkeit. Lies den Text im Spiel genau.'], [/Magnitude|Effect/, 'Verstärkt einen Effekt, den deine Skills auslösen. Nur nützlich, wenn dein Build ihn benutzt.'],
];

/** Ein Satz in einfacher Sprache. Mit Gewichten wird die fuer den Build wichtigste Zeile erklaert. */
function explain(node, weights, id) {
  if (node.t === 'k') return (KEYSTONES[id] || [])[0] || 'Schlüsselknoten: ändert eine Spielregel. Lies ihn genau.';
  if (node.t === 'j') return 'Hier kommt ein Juwel hinein. Hast du keins, überspringe den Punkt erst einmal.';
  const lines = [...(node.e || [])];
  // Erklaert wird der Nutzen: Nachteile zuletzt, davor nach Wichtigkeit fuer den Build
  const bad = l => (/(^|\s)(\d+% (reduced|less|slower)|-\d)/.test(l) && !/on you|Cost|Detonation|Penalty|Slowing|Charges used|Requirements|taken|Curses|loss of Rage|Hits against you|Enemies .* have|by you/i.test(l) ? 1 : 0);
  lines.sort((x, y) => bad(x) - bad(y) || (weights ? scoreLine(y, weights) - scoreLine(x, weights) : 0));
  for (const l of lines) for (const [re, t] of EXPLAIN) if (re.test(l)) return t;
  return '';
}

const BASICS = [
  { t: 'So überlebst du', p: [
    'Stiefel mit Bewegungsgeschwindigkeit sind dein wichtigstes Rüstungsteil. Schnell sein heißt weniger Treffer.',
    'Elementarwiderstände: Ziel ist 75 % für Feuer, Kälte und Blitz bis zum Ende der Kampagne. Jeder Akt zieht dir etwas ab.',
    'Leben auf jedem Rüstungsteil. Verteidigung ohne Leben hilft wenig.',
    'Bosse haben klare Muster. Rolle durch den Angriff, nicht davon weg, und schlage danach zu.',
  ] },
  { t: 'So machst du mehr Schaden', p: [
    'Deine Waffe ist der größte Hebel. Prüfe alle paar Stufen den Händler und heb deine Sphären für Waffen auf.',
    'Jede Unterstützungsgemme auf deinem Hauptangriff zählt mehr als eine auf einem Nebenskill.',
    'Gemmen brauchen Stufen: Ungeschnittene Gemmen mit höherer Stufe zuerst für den Hauptangriff benutzen.',
    'Schaden erhöhen sich gegenseitig: erst Schwächung (Frostbombe, Mal, Fluch), dann der große Treffer.',
  ] },
  { t: 'Was ist ein Item wert?', p: [
    'Live-Preis im Spiel: Halte Umschalt und Alt und klicke links auf das Item. Der Markt zeigt, wofür ähnliche Items gerade angeboten werden. Das geht in der Stadt und im Versteck.',
    'Keine Treffer? Schalte dort schwache Werte aus oder senke sie etwas. Teuer machen ein Item vor allem Leben, Widerstände, Bewegungsgeschwindigkeit und Waffenschaden.',
    'Verkaufspreis ausrechnen: F10 auf dem Item, in der Seite Strg+A und Strg+C drücken. Die Karte daneben zeigt, für wie viel du es einstellen kannst.',
    'Selbst schätzen: Schau auf die fünf billigsten Angebote. Liegen vier davon nah beieinander, ist das der echte Preis.',
    'Währung, Runen und rohe Gemmen: Beim Prüfen zeigt die Karte einen Richtwert. Tauschen kannst du sie direkt im Spiel.',
  ] },
  { t: 'Der Skilltree', p: [
    'Kleine Knoten sind der Weg, bedeutende Knoten sind das Ziel. Schlüsselknoten ändern Regeln und haben immer einen Nachteil.',
    'Bei Attributsknoten wählst du selbst. Nimm, was dir für die nächste Waffe oder Gemme fehlt.',
    'Punkte zurücknehmen kostet nur Gold beim Verhüllten in der Stadt. Ein falscher Klick ist nicht schlimm.',
    'Punkte „für das Waffenset“ gelten nur, wenn die passende Waffe aktiv ist. Zu Beginn setzt du sie einfach bei beiden Sets gleich.',
  ] },
  { t: 'Wille und Dauer-Skills', p: [
    'Wille (Spirit) ist dein Vorrat für Skills, die immer an sind, zum Beispiel Herolde.',
    'Die ersten 30 Wille bekommst du in Akt 1 vom König im Nebel in Freydorn.',
    'Weiteren Wille gibt es in Akt 3 und Akt 5 sowie auf Amuletten und Körperrüstungen.',
  ] },
  { t: 'Sphären richtig nutzen', p: [
    'Normales Item: Umwandlungssphäre macht es magisch, Aufwertungssphäre gibt den zweiten Wert.',
    'Zwei gute Werte? Hoheitliche Sphäre macht es selten. Danach füllen Erhabene Sphären freie Plätze.',
    'Göttliche Sphären und Chaossphären hebst du auf, sie sind Geld wert.',
    'Runen passen in Fassungen und sind ein sicherer Zusatzwert. Ruhig früh einsetzen.',
  ] },
  { t: 'Aszendenz', p: [
    'Die erste Prüfung kommt in Akt 2 (Prüfung der Sekhemas). Bosse und Fallen nehmen dir dort „Ehre“, also: nicht treffen lassen.',
    'Zu schwer? Komm zwei bis drei Stufen später wieder. Die Prüfung läuft nicht weg.',
    'Ab Akt 3 gibt es Punkte auch über die Prüfung des Chaos.',
  ] },
];

module.exports = { KEYSTONES, BASICS, explain };
