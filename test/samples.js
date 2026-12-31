'use strict';
// Nachgebaute Item-Texte im Format des deutschen Clients (Strg+C) plus eine englische Probe.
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
