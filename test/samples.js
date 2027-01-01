'use strict';
// Nachgebaute Item-Texte im Format des deutschen Clients (Strg+C) plus eine englische Probe.
const klinge = (name, phys, ele, mods) => `Gegenstandsklasse: Dolche\nSeltenheit: Selten\n${name}\nEinfacher Dolch\n--------\nPhysischer Schaden: ${phys} (augmented)\n${ele}\nKritische Trefferchance: 15.00%\nAngriffe pro Sekunde: 1.70 (augmented)\n--------\nErfordert: Stufe 68, 90 Ges, 60 Int\n--------\nGegenstandsstufe: 72\n--------\n${mods.join('\n')}`;
module.exports = {
  // Echter Text aus dem deutschen Client (Patch 1.0)
  realDagger: `Gegenstandsklasse: Dolche
Seltenheit: Selten
Entrückungs-Kapper
Einfacher Dolch
--------
Qualität: +20% (augmented)
Physischer Schaden: 23-57 (augmented)
Blitzschaden: 1-19 (lightning)
Kritische Trefferchance: 15.00%
Angriffe pro Sekunde: 1.90
--------
Erfordert: Stufe 12, 15 Ges , 11 Int
--------
Gegenstandsstufe: 16
--------
{ Präfix-Modifikator "Polierter" (Level: 7) — Schaden, Physisch, Angriff }
Fügt 6(6-9) bis 15(11-16) physischen Schaden hinzu
{ Präfix-Modifikator "Gezackter" (Level: 7) — Schaden, Physisch, Angriff }
63(50-64)% erhöhter physischer Schaden
{ Präfix-Modifikator "Surrender" (Level: 9) — Schaden, Elementar, Blitz, Angriff }
Fügt 1 bis 19(13-19) Blitzschaden hinzu
{ Suffix-Modifikator "des Erfolgs" (Level: 8) — Leben }
Erhaltet 6(4-6) Leben pro getötetem Gegner
{ Suffix-Modifikator "des Studenten" (Level: 7) — Attribut }
+10(9-12) zu Intelligenz
{ Suffix-Modifikator "der Verjüngung" (Level: 4) — Leben, Angriff }
Gewährt 2 Leben pro getroffenem Gegner`,
  goodTrap: `Gegenstandsklasse: Fallen
Seltenheit: Selten
Grausame Pein
Urnenfalle
--------
Physischer Schaden: 31-52 (augmented)
Kälteschaden: 6-11 (augmented)
Kritische Trefferchance: 10,00%
Angriffe pro Sekunde: 1,89 (augmented)
--------
Erfordert: Stufe 16, 19 Ges, 19 Int
--------
Fassungen: S S
--------
Gegenstandsstufe: 18
--------
Gewährt Fertigkeit: Schrapnellfalle
--------
62% erhöhter physischer Schaden
Fügt 6 bis 11 physischen Schaden hinzu
Fügt 6 bis 11 Kälteschaden hinzu
8% erhöhte Angriffsgeschwindigkeit
+1 zur Stufe aller Fallen-Fertigkeiten
+9 zu Geschick`,
  weakTrap: `Gegenstandsklasse: Fallen
Seltenheit: Magisch
Tonfalle des Lichts
--------
Physischer Schaden: 8-14
Kritische Trefferchance: 10,00%
Angriffe pro Sekunde: 1,75
--------
Erfordert: Stufe 5, 9 Ges, 9 Int
--------
Gegenstandsstufe: 6
--------
5% vergrößerter Lichtradius`,
  boots: `Gegenstandsklasse: Stiefel
Seltenheit: Selten
Sturmpfad
Robuste Beinschienen
--------
Rüstung: 22
--------
Gegenstandsstufe: 16
--------
15% erhöhte Bewegungsgeschwindigkeit
+34 zu maximalem Leben
+14% zu Feuerwiderstand
+11% zu Kältewiderstand`,
  bootsNoMs: `Gegenstandsklasse: Stiefel
Seltenheit: Selten
Trübe Schritte
Robuste Beinschienen
--------
Rüstung: 22
--------
Gegenstandsstufe: 16
--------
5% vergrößerter Lichtradius
+6 zu Stärke`,
  ringAdvanced: `Gegenstandsklasse: Ringe
Seltenheit: Selten
Rabenkreis
Eisenring
--------
Gegenstandsstufe: 17
--------
{ Impliziter Modifikator — Schaden, Physisch, Angriff }
Fügt Angriffen 1(1-1) bis 4(4-4) physischen Schaden hinzu (implicit)
--------
{ Präfix-Modifikator „Gesund“ (Level: 9) — Leben }
+27(20-29) zu maximalem Leben
{ Suffix-Modifikator „des Polarbären“ (Level: 7) — Elementar, Kälte, Widerstand }
+13(11-15)% zu Kältewiderstand
{ Suffix-Modifikator „der Schlange“ (Level: 8) — Attribut }
+7(5-8) zu Geschick`,
  realBow: `Gegenstandsklasse: Bögen
Seltenheit: Selten
Sol-Sperrfeuer
Kompositbogen
--------
Physischer Schaden: 19-31
Elementarschaden: 10-13 (fire), 2-23 (lightning)
Kritische Trefferchance: 5.00%
Angriffe pro Sekunde: 1.20
--------
Erfordert: Stufe 22 (unmet), 41 (unmet) Ges
--------
Gegenstandsstufe: 28
--------
Fügt 10 bis 13 Feuerschaden hinzu
Fügt 2 bis 23 Blitzschaden hinzu
+78 zu Treffgenauigkeit
+12% zu Bonus für kritische Treffer`,
  uniqueTalisman: `Gegenstandsklasse: Talismane
Seltenheit: Einzigartig
Boshafte Knospe
Nessel-Talisman
--------
Physischer Schaden: 21-36 (augmented)
Kritische Trefferchance: 11.00%
Angriffe pro Sekunde: 1.38 (augmented)
--------
Erfordert: Stufe 5, 9 Stä, 8 Int
--------
Gegenstandsstufe: 24
--------
Gewährt Fertigkeit: Stufe 5 Blutiges Gelage
--------
76% erhöhter physischer Schaden
10% erhöhte Angriffsgeschwindigkeit
+7 zu Stärke
50% Chance, bei Treffer Blutung zuzufügen
Je 5 Wut gewähren zusätzlich, dass 5% des erlittenen Schadens als Leben zurückgewonnen werden
--------
Erste Zeile der Geschichte,
zweite Zeile der Geschichte,
dritte Zeile der Geschichte.`,
  unusableTrap: `Gegenstandsklasse: Fallen
Seltenheit: Selten
Du kannst diesen Gegenstand nicht benutzen. Seine Eigenschaften werden ignoriert.
--------
Adler-Werkzeug
Urnenfalle
--------
Physischer Schaden: 25-43 (augmented)
Blitzschaden: 1-19 (lightning)
Kritische Trefferchance: 10.00%
Angriffe pro Sekunde: 1.75
--------
Erfordert: Stufe 16, 19 (unmet) Ges, 19 Int
--------
Gegenstandsstufe: 20
--------
Gewährt Fertigkeit: Schrapnellfalle
--------
Gewährt Fertigkeit: Stufe 7 Giftausstoß
--------
66% erhöhter physischer Schaden
Fügt 2 bis 6 physischen Schaden hinzu
Fügt 1 bis 19 Blitzschaden hinzu
+32 zu Treffgenauigkeit
+6 zu Intelligenz
Gewährt 2 Leben pro getroffenem Gegner
10% vergrößerter Lichtradius`,
  englishBow: `Item Class: Bows
Rarity: Rare
Doom Fletch
Crude Bow
--------
Physical Damage: 12-22 (augmented)
Critical Hit Chance: 5.00%
Attacks per Second: 1.20
--------
Item Level: 9
--------
40% increased Physical Damage
Adds 2 to 4 Physical Damage
+12 to Dexterity`,
  unid: `Gegenstandsklasse: Ringe
Seltenheit: Selten
Eisenring
--------
Gegenstandsstufe: 17
--------
Nicht identifiziert`,
  currency: `Gegenstandsklasse: Stapelbare Währung
Seltenheit: Währung
Erhabene Sphäre
--------
Stapelgröße: 3/20
--------
Erweitert einen seltenen Gegenstand um einen neuen zufälligen Modifikator`,
  gem: `Gegenstandsklasse: Fertigkeitengemmen
Seltenheit: Gemme
Erschütternde Falle
--------
Hinterhalt, Falle, Wirkungsbereich
Stufe: 5
--------
Wirft eine Falle.`,
  // Zwei Dolche, wie man sie auf Stufe 71 traegt
  lateDagger: klinge('Tortur-Biss', '80-162', 'Kälteschaden: 8-16 (cold)', ['{ Präfix-Modifikator "Grausamer" (Level: 4) — Schaden, Physisch, Angriff }', '120(110-134)% erhöhter physischer Schaden', '{ Präfix-Modifikator "Kalter" (Level: 7) — Schaden, Elementar, Kälte, Angriff }', 'Fügt 8 bis 16 Kälteschaden hinzu', '{ Präfix-Modifikator "Genauer" (Level: 5) — Angriff }', '+128 zu Treffgenauigkeit', '{ Suffix-Modifikator "des Kampfes" (Level: 2) }', '+3 zur Stufe aller Nahkampf-Fertigkeiten', '{ Suffix-Modifikator "des Stoßes" (Level: 1) }', 'Bewirkt 66% erhöhten Betäubungsaufbau', '{ Suffix-Modifikator "des Durstes" (Level: 4) — Mana }', 'Erhaltet 18 Mana pro getötetem Gegner']),
  lateDagger2: klinge('Rache-Schnitter', '18-40', 'Blitzschaden: 20-299 (lightning)', ['{ Präfix-Modifikator "Blitzender" (Level: 1) — Schaden, Elementar, Blitz, Angriff }', 'Fügt 20 bis 299 Blitzschaden hinzu', '{ Suffix-Modifikator "der Wut" (Level: 5) — Schaden, Kritisch }', '+16% Bonus für kritische Treffer', '{ Suffix-Modifikator "des Erfolgs" (Level: 3) — Leben }', 'Erhaltet 41 Leben pro getötetem Gegner', '{ Suffix-Modifikator "des Trinkens" (Level: 2) — Mana }', 'Raubt 7.68% des physischen Schadens als Mana']),
  // Liegt beim eigenen Haendler: ganz unten steht der verlangte Preis
  /** Zwei Amulette: das eine hilft Dolchen, das andere Fallen. Seltenheit steht einmal als Praefix und einmal als Suffix darauf. */
  lifeAmulet: 'Gegenstandsklasse: Amulette\nSeltenheit: Selten\nTest-Spange\nJadeamulett\n--------\nErfordert: Stufe 48\n--------\nGegenstandsstufe: 66\n--------\n+14 zu Geschick (implicit)\n--------\n+45 zu maximalem Energieschild\n+114 zu maximalem Leben\n6% erhöhtes maximales Leben\n+1 zur Stufe aller Projektil-Fertigkeiten\n+8% zu allen Elementarwiderständen\n+17% zu Blitzwiderstand\n--------\nHinweis: ~b/o 8 chaos',
  trapAmulet: 'Gegenstandsklasse: Amulette\nSeltenheit: Selten\nTest-Skarabäus\nGoldamulett\n--------\nErfordert: Stufe 48\n--------\nGegenstandsstufe: 66\n--------\n19% erhöhte Seltenheit gefundener Gegenstände (implicit)\n--------\n40% erhöhte Rüstung\n40% erhöhter Ausweichwert\n+3 zur Stufe aller Fallen-Fertigkeiten\n+21 zu Intelligenz\n19% erhöhte Seltenheit gefundener Gegenstände\n18% erhöhte Seltenheit gefundener Gegenstände',
  shopSword: `Gegenstandsklasse: Zweihandschwerter
Seltenheit: Selten
Widersacher-Durst
Großschwert
--------
Physischer Schaden: 138-323 (augmented)
Feuerschaden: 33-47 (fire)
Kritische Trefferchance: 7.50%
Angriffe pro Sekunde: 1.22 (augmented)
--------
Erfordert: Stufe 73, 74 Str, 26 Ges
--------
Gegenstandsstufe: 73
--------
{ Präfix-Modifikator "Gezackter" (Level: 6) — Schaden, Physisch, Angriff }
46(40-49)% erhöhter physischer Schaden
{ Präfix-Modifikator "des Gesellen" (Level: 6) — Schaden, Physisch, Angriff }
24(20-24)% erhöhter physischer Schaden
+28(21-46) zu Treffgenauigkeit
{ Präfix-Modifikator "Lodernder" (Level: 5) — Schaden, Elementar, Feuer, Angriff }
Fügt 33(29-37) bis 47(45-56) Feuerschaden hinzu
{ Suffix-Modifikator "des Könnens" (Level: 2) — Angriff, Geschwindigkeit }
22(20-22)% erhöhte Angriffsgeschwindigkeit
{ Suffix-Modifikator "des Stoßes" (Level: 3) }
Bewirkt 47(41-50)% erhöhten Betäubungsaufbau
{ Suffix-Modifikator "des Talentierten" (Level: 1) }
35% verringerte Attributanforderungen
--------
Hinweis: ~b/o 1 chaos`,
  corrupted: `Gegenstandsklasse: Amulette
Seltenheit: Selten
Pesttalisman
Lapisamulett
--------
Gegenstandsstufe: 40
--------
+61 zu maximalem Leben
+21 zu Intelligenz
-7% zu Feuerwiderstand
--------
Verderbt`,
};
