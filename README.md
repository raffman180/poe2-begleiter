# PoE2 Begleiter

Ein deutsches Overlay für **Path of Exile 2**. Es zeigt dir im Spiel, welchen Passivpunkt und welchen Skill du als Nächstes nimmst, bewertet deine Items und schätzt ihren Preis. Gemacht für alle, die gerade erst anfangen.

*English: A German-language companion overlay for Path of Exile 2 (Windows). It shows your next passive point and skills, rates items and estimates their price. The interface is German only. It reads German and English item texts.*

![Overlay und Item-Karten](bilder/im-spiel.png)

## Was es kann
- **Skilltree Punkt für Punkt:** 54 fertige Builds für alle zehn Klassen, dazu ein Build-Finder und ein Baukasten für eigene Builds. Gesetzte Punkte erkennt das Programm von allein.
- **Items bewerten mit F6:** eine Note von S bis E, jeder Wert mit seinem Level und ein Vergleich mit dem, was du trägst.
- **Preise in Chaossphären:** eine Schätzung für seltene Items, die nur auf deinem PC rechnet. Dazu Richtwerte von poe.ninja für Währung, Runen, Gemmen und einzigartige Items.
- **Truhe und Inventar mit F5:** schreibt Preise auf deine Sachen und rechnet die Summe aus. Einzigartige Items erkennt es am Bild, seltene zählen nach F6 mit.
- **Live-Angebote mit F10:** öffnet die offizielle Handelsseite mit fertiger Suche.
- **Kampagne:** erinnert dich im richtigen Gebiet an dauerhafte Belohnungen.
- **Auch ohne Build:** Dann bewertet es nur deine Items, und du entscheidest alles selbst.

![Die App](bilder/app.png)

## Installieren
Du brauchst Windows 10 oder 11. PoE2 muss im randlosen Fenster laufen, nicht im echten Vollbild.

**Einfach:** Lade unter „Releases“ die ZIP-Datei herunter, pack sie aus und starte `PoE2 Begleiter.exe`. Das Programm ist nicht signiert, deshalb warnt Windows beim ersten Start vielleicht.

**Aus dem Quelltext:** Du brauchst [Node.js](https://nodejs.org).

```
npm install
npm start
```

Danach führt dich das Programm durch vier kurze Fragen. Alles Weitere steht in der [Anleitung](ANLEITUNG.md).

## Tasten
| Taste | Was passiert |
|---|---|
| F5 | Zeigen, was Truhe und Inventar wert sind |
| F6 | Item unter der Maus bewerten |
| F7 | Punkt als gesetzt abhaken |
| F8 | Overlay ein und aus |
| F9 | App öffnen und schließen |
| F10 | Live-Angebote zum Item |

Alle Tasten lassen sich ändern. Bis auf F9 gelten sie nur im Spiel und in den Fenstern des Programms.

## Was das Programm im Spiel tut, und was nicht
- Es liest keinen Spielspeicher, ändert keine Spieldateien und spielt nichts automatisch.
- F6 löst genau ein Strg+C aus und liest die Zwischenablage höchstens einmal. Das lässt sich auf „Von Hand“ umstellen.
- Mit deiner Zustimmung liest es die Logdatei des Spiels: Stufe, Gebiet und Passivpunkte. Chat wird übersprungen.
- Die Handelsseite wird nur angezeigt. Das Programm fragt dort nichts ab und klickt nichts.
- Verschickt wird nichts über dich. Für die Preislisten gehen nur Liga und Warengruppe an poe.ninja, und das lässt sich abschalten.
- Beim ersten Start holt es einmal 4 MB Bilder zum Erkennen deiner Items von GitHub, aus dem Projekt [PoEden Overlay](https://github.com/mirodrigom/poeden-overlay).
- F5 macht ein einziges Bild vom Spielfenster, liest es auf deinem PC und verwirft es.

Es ist nicht von Grinding Gear Games geprüft oder freigegeben. Du benutzt es auf eigene Verantwortung.

## Etwas klappt nicht?
Schreib unter „Issues“, was du gemacht hast und was passiert ist. Hilfreich ist der Inhalt des Fehler-Protokolls (Einstellungen, ganz unten, „Anzeigen“). Darin stehen nur Zeit, Stelle und Fehlermeldung.

## Mitbauen
- `npm test` startet alle Tests. Sie laufen unsichtbar und fassen das Spiel nicht an.
- `npm run paket` baut die ZIP-Datei zum Herunterladen.
- Die Bilder zum Erkennen (F5) liegen nicht in diesem Projekt, denn sie gehören Grinding Gear Games. `npm start` holt sie beim ersten Mal nach `daten/vorlagen`. Ohne sie überspringt `npm test` die passenden Tests.

Stand der Daten: PoE2 1.0, Dezember 2026. Nach großen Patches können Punkte und Werte abweichen.

## Lizenz
Der eigene Code steht unter der [MIT-Lizenz](LICENSE). Woher Daten und Bilder kommen und was dafür gilt, steht in [FREMDE-INHALTE.md](FREMDE-INHALTE.md).

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
