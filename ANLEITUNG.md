# PoE2 Begleiter: Kurzanleitung

Zeigt dir im Spiel, welchen Passivpunkt und welchen Skill du als Nächstes nimmst, und bewertet deine Funde.

## Starten
1. Doppelklick auf **PoE2 Begleiter**.
2. Vier kurze Fragen beantworten: Logdatei lesen, Charakter, Build, schon gesetzte Punkte.
3. Ins Spiel wechseln. Das Overlay erscheint links oben.

PoE2 darf dafür nicht im echten Vollbild laufen. Stell im Spiel unter „Grafik“ das randlose Fenster ein.

## Tasten im Spiel
| Taste | Was passiert |
|---|---|
| **F5** | Zeigen, was Truhe und Inventar wert sind, noch einmal drücken schließt es |
| **F6** | Item unter der Maus bewerten, noch einmal drücken schließt die Karte |
| **F7** | Punkt gesetzt, nächsten zeigen |
| **F8** | Overlay ein oder aus |
| **F9** | Große App öffnen oder schließen |
| **F10** | Live-Preise zum Item unter der Maus öffnen, noch einmal drücken schließt sie |

Ist die Karte offen und du drückst F6 auf einem anderen Item, siehst du gleich dieses. Alle Tasten änderst du unter „Einstellungen“. Liegt eine Taste schon auf etwas anderem, tauschen beide. F5, F6, F7, F8 und F10 gelten nur im Spiel und in den Fenstern des Begleiters, in anderen Programmen bleiben sie frei. F9 geht überall. F6 und F10 klappen auch, während du Alt gedrückt hältst. Das Overlay verschiebst du an der Kopfzeile.

## Was sind Truhe und Inventar wert?
Öffne im Spiel deine Truhe, dein Inventar oder beides, nimm die Maus von den Sachen weg und drücke **F5**. Auf jeder Sache steht dann ihr Preis in Chaossphären, auch auf einzigartigen Items. Was weniger als eine Chaossphäre wert ist, steht in Erhabenen Sphären. Die drei wertvollsten sind golden. Daneben siehst du die Summe, was am meisten wert ist, und alle Fächer, die du seit dem Start gelesen hast, zusammengezählt.

- **Seltene Items:** Auf ihnen steht „F6“, denn am Bild sieht man ihre Werte nicht. Halte die Maus darauf und drücke **F6**: Der geschätzte Preis kommt auf das Item und in die Summe. Er bleibt dort bis zum Beenden des Begleiters, solange das Item liegen bleibt.
- **Beim ersten Start** holt das Programm einmal die Bilder, an denen es deine Sachen erkennt (4 MB). Danach sind sie fest da, auch ohne Internet.
- **Weiteres Fach:** Fach öffnen und noch einmal F5. Dasselbe Fach zählt nicht doppelt, leere Fächer zählen nicht mit. „Von vorn zählen“ vergisst die alten.
- **Schließen:** F5, das X, Esc oder einfach loslaufen. Klickst du ins Spiel, verschwinden nur die Preise auf den Sachen, denn danach liegt dort vielleicht etwas anderes.
- **Was geht:** die Spezialfächer für Währung, Essenzen, Runen und so weiter, normale Fächer und das Inventar. Das große Fach mit 24 mal 24 Feldern geht nicht, die Zahlen darin sind zu klein.
- **Zeichen:** „~“ heißt: geschätzt oder wenig gehandelt. Bei einzigartigen Items gilt der übliche Preis, gute Werte oder „verderbt“ erkennt das Bild nicht. Für eins davon genauer: Maus darauf und F6. Ein „?“ heißt: nicht sicher erkannt. Ein „–“ heißt: kein Preis bekannt. Rohe Gemmen sehen auf jeder Stufe gleich aus, deshalb steht auch dort in normalen Fächern „?“.
- **Falsch erkannt?** Der Link unten speichert das gerade gelesene Bild im Ordner `daten` als `truhe-bild.png`. So lässt sich der Fehler finden. Sonst wird kein Bild gespeichert.

Die Preise sind Richtwerte von poe.ninja, dieselben wie auf der Item-Karte.

## Die Item-Karte
Nach F6 stehen oben die drei Antworten: **wie gut** (Note), **wie viel wert** (Preis) und **was tun** („Für dich“). Darunter kommen die Einzelheiten in zwei Ansichten. Die Karte merkt sich, welche du zuletzt offen hattest. Zu geht sie mit F6 oder dem X oben rechts.

- **Werte**: alle Werte, sortiert nach **Präfix** und **Suffix** wie im Item-Text des Spiels. Rechts steht das **Level** des Werts, Level 1 ist das beste. Es ist dieselbe Zahl, die das Spiel in der ausführlichen Ansicht zeigt. Der kleine Balken daneben zeigt, wie nah das am besten Level ist: voll ist das beste. Golden steht dabei, um wie viel ein Wert den Preis hebt: „×2“ heißt, er macht das Item 2-mal so teuer. Darunter steht der Knopf „Angebote suchen“.
- **Vergleich**: das Item neben dem, was du trägst. In der Tabelle steht nur, was sich unterscheidet, Gleiches steht in einer Zeile darunter. Dazu Tipps und die Knöpfe zum Speichern. Trägst du dort noch nichts, heißt sie „Mehr dazu“.

**Suche anpassen:** Der kleine Knopf mit den Reglern neben „Angebote suchen“ zeigt vor den Werten Haken. Ein Haken heißt: Danach wird gesucht. Klick ihn an oder ab, noch ein Klick auf die Regler räumt alles wieder weg. In der App sind die Haken immer zu sehen. Werte ohne Haken-Feld stecken schon in „Schaden pro Sekunde“ oder in der Verteidigung, oder die Suche kennt sie nicht. „Ähnlich“ sucht die drei wichtigsten Werte bis 10 % niedriger, „Genau“ mehr Werte in voller Höhe, „Breit“ nur zwei Werte bis 25 % niedriger. „Breit“ findet am meisten.

## Was die Noten bedeuten
Die große Note vergleicht das Item mit allen seltenen Items derselben Art, die auf deiner Stufe möglich sind, egal für welchen Build:

- **S**: die besten 3 %
- **A**: die besten 12 %
- **B**: gut, besser als etwa zwei von drei
- **C**: Durchschnitt
- **D, E**: schwach für deine Stufe

So wird gerechnet: Jeder Wert wird umgerechnet in „so viel mehr Schaden“, „so viel mehr Überleben“ oder Nutzen wie Tempo und Wille. Zauberschaden auf einem Zauberstab zählt also viel, Lichtradius fast nichts. Das Ergebnis wird mit 1.500 gewürfelten Items je Art und Stufe verglichen. Wie oft das Spiel welchen Wert fallen lässt, ist nicht öffentlich. Deshalb ist jeder Wert beim Würfeln gleich wahrscheinlich, und die Prozente sind Schätzungen.

Sondereffekte von einzigartigen Items und Verkaufspreise stecken nicht in der Note (siehe „Preise“). Die Karte sagt dir, wenn so ein Effekt fehlt.

## Vergleich mit deiner Ausrüstung
In der Ansicht „Vergleich“ stellt die Karte jeden Fund neben das, was du trägst. Grün ist immer der bessere Wert. Unter „Präfix“ und „Suffix“ steht bei jedem Wert klein das Level, auch bei dem, was du trägst. Level 1 ist das beste, in englischen Guides heißt es T1. „Level 6 + 6“ heißt: Zwei Werte auf dem Item zählen zusammen. Bei Waffen und Ringen siehst du beide Plätze. Unter „Für dich“ steht, wie viel Prozent Schaden und Überleben du etwa gewinnst oder verlierst. Sind sechs deiner acht Rüstungs- und Schmuckteile gespeichert, rechnet das Programm mit deinen echten Widerständen: Was dir fehlt, zählt viel, was über 75 % liegt, fast nichts. Das Ziel auf der Karte liegt über 75 %, weil das Spiel dir mit jedem Akt etwa 10 % abzieht. „Erst verbessern, dann ist es besser“ heißt: Mit gleicher Qualität wäre das neue Item vorn. Kannst du ein Item erst später tragen, steht dabei, ob es sich aufzuheben lohnt. Ist es eine andere Waffenart als deine, sagt die Karte das statt „Aufheben“: Dann kommt es darauf an, ob deine Skills damit gehen.

Speicherst du eine Waffe für beide Hände, verschwindet die zweite Waffe aus diesem Set. Mit „Trage ich nicht“ kommt sie wieder. Waffen kannst du auch für dein zweites Waffenset speichern, dann schaltest du auf der Karte zwischen „Waffenset 1“ und „Waffenset 2“ um.
Damit das stimmt, muss das Programm deine Ausrüstung kennen: Ziehst du etwas Neues an, drücke F6 darauf, wechsle auf „Vergleich“ oder „Mehr dazu“ und klick unten auf „Trage ich jetzt“ oder auf den Platz. Diese Knöpfe speichern, zum Vergleichen brauchst du sie nicht. Verklickt? „Rückgängig“ oder später „Trage ich nicht“ holt das alte Item zurück.

## Preise
Preise stehen in **Chaossphären**. Ist etwas weniger als eine wert, steht der Preis in Erhabenen Sphären da. So kannst du die Zahl genau so beim Händler eingeben. Bei großen Beträgen steht rechts daneben, wie viele Göttliche es sind. Vor dem Namen siehst du das Bild der Währung wie in deinem Inventar. Die Kurse kommen von poe.ninja.

**Für wie viel kannst du dein Item verkaufen?** Am schnellsten geht es mit F6, siehe „Preisschätzung“. Den genauen Preis von jetzt bekommst du so:
1. Maus auf das Item, dann **F10**. Die Handelsseite geht mit fertiger Suche nach den Werten deines Items auf. Daneben steht eine Karte mit diesen Schritten.
2. Warte, bis Angebote zu sehen sind. Klick auf eine leere Stelle der Seite, dann **Strg+A** und **Strg+C**.
3. Unter „Stell es ein für“ steht dein Preis. Prüfst du das Item später mit F6, steht der Preis wieder da, bis du das Programm beendest.

So wird gerechnet: Es zählt, wo mehrere Angebote dicht beieinander anfangen. Du bekommst den Preis des ersten davon oder etwas weniger, denn gekauft wird zuerst das Billigste. Einzelne auffällig billige zählen nicht, sehr teure ändern nichts. Verschiedene Währungen werden umgerechnet. Angebote sind Wünsche von Verkäufern, keine echten Verkäufe, deshalb bleibt es eine Schätzung. Bei weniger als fünf Angeboten steht dabei, dass der Preis unsicher ist.

Klappt das Kopieren nicht, oder nutzt du lieber die Preisprüfung im Spiel? Öffne unter „Items bewerten“ das Item und tipp die Preise der billigsten Angebote ein, zum Beispiel „5, 6, 8“. Öffnest du die Handelsseite im Browser, kopierst du dort und drückst danach F6.

**Preisschätzung für seltene Items:** Nach F6 steht sofort oben auf der Karte, für wie viel du das Item einstellen kannst. Du musst nichts einrichten, brauchst kein Konto, und nichts wird verschickt.

- **Stell es ein für** (große Zahl): Ein einziger Preis, und zwar einer, zu dem es verkauft werden soll. Etwa drei von vier ähnlichen Angeboten sind teurer. Er liegt nie über einem gespeicherten Angebot, das mindestens so gut ist.
- **Der Preis ist unsicher:** Steht das dabei, gab es kaum gleich gute Items, oder sie wurden sehr verschieden teuer angeboten. Dann lohnt sich F10.
- **Verkaufen lohnt sich kaum:** Gleich gute gibt es schon für 1 Erhabene Sphäre, weniger kann man kaum verlangen.
- **Goldene Zahl, zum Beispiel ×3:** So viel macht dieser Wert aus. Ohne ihn wäre das Item nur ein Drittel wert.
- **Gleich gute oder bessere gab es am …:** So viel hat das billigste Angebot gekostet, das in allem Wichtigen mindestens so gut war. Kostete es deutlich mehr als dein Preis, steht da, dass du der Billigste gewesen wärst.
- **Stark zum Tragen, aber …:** Note und Preis sind zwei verschiedene Dinge. Die Note vergleicht mit dem, was auf dieser Stufe fallen kann. Der Preis richtet sich danach, was andere gerade verkaufen. Gibt es viele gleich gute, ist auch ein starkes Item billig.
- **Eingestellt für …:** Liegt das Item schon beim Händler, steht hier der verlangte Preis und ob er passt, günstig oder zu teuer ist.

Nach einem Tag nicht verkauft? Geh 10 bis 20 % runter. Der Preis kommt aus Angeboten, nicht aus echten Verkäufen, und gespeichert sind die vom 30. Dezember.

So wird gerechnet: Grundlage sind rund 785.000 echte Angebote vom 29. und 30. Dezember 2026 (Liga Conquerors of Wraeclast). Etwa zwei von drei davon sind Fantasiepreise: Für weniger Geld gab es mindestens drei bessere Items. Die zählen nicht mit. Aus dem Rest hat der Begleiter gelernt, was welcher Wert kostet, und er sucht bei jedem Item nach, was gleich gute gekostet haben. Hat ein Verkäufer Chaossphären verlangt, bleibt es bei diesem Betrag, auch wenn sich die Kurse ändern.

Geprüft wurde an Angeboten, die er nicht kannte. Bei 15 von 100 Items gab es schon etwas mindestens Gleichgutes, das billiger war. Bis Version 1.22 stand auf der Karte die Mitte aller Angebote, da waren es 32 von 100. Von zwei Items, bei denen eines mindestens fünfmal so teuer ist, erkennt er das teurere in etwa 91 von 100 Fällen.

Perfekt ist das nicht: Verkäufer verlangen für fast gleiche Items sehr Verschiedenes, und die Preise ändern sich im Lauf der Liga. Prüf teure Items vor dem Verkaufen mit F10. Hast du selbst Angebote kopiert, zeigt die Karte deren Preis, der ist genauer. Bei Juwelen ist die Schätzung am unsichersten.

Keine Schätzung gibt es für normale (weiße) und magische (blaue) Items, für Äxte, Klauen und Flegel sowie für das Juwel Zeitverlorener Diamant: Dafür fehlen brauchbare Daten. Nach drei Wochen sagt dir die Karte, dass die Angebote alt sind. Ausschalten kannst du die Schätzung unter „Einstellungen“, „Preise“.

**Fester Preis auf der Karte:** Bei Währung, Runen, Essenzen, rohen Gemmen und einzigartigen Items steht der Preis nach F6 direkt auf der Karte. Das ist ein Richtwert von poe.ninja. Das Programm fragt dort nach, wenn der letzte Stand älter als 10 Minuten ist, neue Preise gibt es dort aber nur etwa stündlich. Ohne Internet zeigt die Karte Preise von bis zu einem Tag davor. „In 7 Tagen −52 %“ mit der kleinen Linie heißt: So hat sich der Preis in Chaossphären in einer Woche verändert. Bei der Chaossphäre selbst wird in Göttlichen gemessen.

**Live-Preis im Spiel:** Path of Exile 2 hat dafür eine eigene Funktion. Halte **Umschalt** und **Alt** und klicke links auf ein Item. Der Markt geht auf und zeigt, wofür ähnliche Items gerade angeboten werden. Das geht in der Stadt und im Versteck. Gibt es keine Treffer, schalte dort schwache Werte aus oder senke sie etwas.

**Live-Preise auf der Handelsseite:** Maus auf ein Item, dann **F10**. Über dem Spiel öffnet sich die offizielle Handelsseite mit fertiger Suche. Nimm das, wenn du nicht in der Stadt bist oder im Spiel nichts Passendes findest. Der Knopf „Angebote suchen“ auf der Karte und unter „Items bewerten“ macht dasselbe.

Zum Schließen drückst du F10 noch einmal oder klickst auf das X. Verschiebst du das Fenster, geht es beim nächsten Mal wieder dort auf. Vielleicht musst du dich auf der Seite einmal anmelden. Das Spiel läuft dabei weiter, also öffne es nur, wenn keine Gegner da sind. Lädt die Seite dort nicht, stelle unter „Einstellungen“, „Preise“ auf „Im Browser“ um.

- Eingeschaltet ist, was einen Haken hat (auf der Karte über die Regler zu sehen). Von selbst sind das höchstens drei Dinge: bei Waffen der Schaden im Ganzen, sonst zum Beispiel Leben und Widerstände zusammengezählt. Gesucht wird etwa 10 % unter deinen Werten, damit ähnliche Items dabei sind.
- Der Rest steht ausgeschaltet daneben, du kannst ihn dort anklicken. Zu wenige Treffer? Schalte einen Wert ab.
- Schau auf die fünf billigsten Angebote. Liegen vier davon nah beieinander, ist das der echte Preis. Ein einzelnes sehr billiges ist oft alt oder ein Irrtum.
- Jede Liga hat eigene Preise. Voreingestellt ist „Conquerors of Wraeclast“, ändern kannst du das unter „Einstellungen“, „Preise“. Nach dem Start einer neuen Liga trägst du dort ihren Namen ein.
- Keine Live-Suche gibt es bei Währung, Gemmen und nicht identifizierten seltenen Items.

## Ohne Build spielen
Unter „Builds“, in den Einstellungen und beim ersten Start gibt es „Ohne Build spielen“. Dann schlägt das Programm keine Punkte und keine Skills vor. F6 zeigt weiter, wie gut ein Item allgemein ist und ob es besser ist als deins. „Mein Weg“ zeigt deine schwächsten Teile und offene Belohnungen. Mit „Zurück zu …“ kommt dein letzter Build wieder.

## Builds finden oder selber bauen
Unter „Builds“ gibt es vier Bereiche:
- **Dein eigener Plan**, falls du einen hast (Datei `app/engine/mein.js`): Er steht bei seiner Klasse ganz oben, und seine Punkte sind fest geplant. „In den Build-Planer von PoE2 kopieren“ aktualisiert die Datei im Spiel.
- **Fertige Builds**: 54 Stück für alle zehn Klassen. Der Buchstabe ist der Platz auf der PaceStat-Rangliste vom 22.12.2026, S ist am besten. „Guter Einstieg“ heißt: einfach und nicht zu zerbrechlich.
- **Build-Finder**: Klick an, wie du kämpfen willst und was dir wichtig ist. Rechts stehen sofort die passenden Builds mit Begründung.
- **Neue Ideen**: Kombinationen, die es unter den fertigen Builds nicht gibt. „Neue Ideen würfeln“ zeigt andere, „Ruhig verrückt“ nimmt ungewöhnliche Waffen für eine Klasse.
- **Selber bauen**: Klasse und Skill wählen. Das Programm sagt, ob das zusammenpasst, was besser wäre, und berechnet alles Weitere.

Neue Ideen und eigene Builds sind berechnet und nicht im Spiel erprobt. Ansehen speichert nichts, „In meine Liste“ behält den Build.

## Deine Passivpunkte
Darf das Programm die Logdatei lesen, übernimmt es jeden Punkt, den du im Spiel setzt oder zurücknimmst, nach etwa zwei Sekunden von allein. **F7** und „Gesetzt“ brauchst du dann nicht mehr. Auch Stufe und Quest-Punkte kommen von dort. Fehlt der Anfang der Logdatei, hakst du wie bisher selbst ab. Abschalten: Einstellungen, „Gesetzte Punkte automatisch übernehmen“.

## Zwei Waffen oder zwei Ringe
Prüfst du einen Dolch, ein Einhandschwert oder einen Ring, gibt es für jeden Platz einen Knopf: „Set 1: Waffe 1“ und „Set 1: Waffe 2“ (dasselbe für Set 2) oder „Ring 1“ und „Ring 2“. Der farbige Knopf ist der Vorschlag: zuerst der freie Platz, sonst der mit dem schwächeren Item. Liegt etwas am falschen Platz, hilft „Verschieben nach“.

## Build-Planer im Spiel
Unter „Builds“ gibt es „In den Build-Planer von PoE2 kopieren“. Danach im Spiel **P** drücken und oben links das blaue Symbol wählen. Taucht der Build nicht auf, starte PoE2 neu.

## Wenn etwas nicht klappt
- **Eine Taste tut nichts:** Links unten in der App steht dann in Rot, welche Taste gerade einem anderen Programm gehört, zum Beispiel einem zweiten Overlay. Stell hier oder dort eine andere ein.
- **„Klicke zuerst einmal ins Spiel“:** Du hast zuletzt in die Handelsseite geklickt. Das Spiel bekommt die Taste erst nach einem Klick wieder.
- **Etwas ging schief:** Der Grund steht im Fehler-Protokoll (Einstellungen, ganz unten, „Anzeigen“). Darin stehen nur Zeit, Stelle und Fehlermeldung, keine Items und keine Namen. Es bleibt auf deinem PC.
- Stürzt ein Fenster des Begleiters ab, lädt es sich von allein neu.

## Gut zu wissen
- Fenster schließen beendet das Programm nicht. Beenden: Symbol neben der Uhr, Rechtsklick, „Beenden“.
- Deine Daten liegen nur auf deinem PC, im Ordner `daten` (beim fertigen Paket in `%APPDATA%\PoE2 Begleiter`). Ins Internet geht das Programm von selbst nur für die Preislisten von poe.ninja, höchstens alle 10 Minuten je Warengruppe. Verschickt werden dabei nur Liga und Warengruppe. Dazu kommt einmal der Download der Bilder zum Erkennen von GitHub. Abschalten kannst du das unter „Einstellungen“, „Preise“. Die Preisschätzung für seltene Items rechnet nur auf deinem PC. Die Handelsseite öffnet sich nur, wenn du „Angebote suchen“ anklickst oder F10 drückst. Das Programm liest und klickt darin nichts. Nur wenn du dort selbst Strg+C drückst, liest es einmal die Zwischenablage. Gemerkt wird davon nur der ausgerechnete Preis.
- Das Programm liest keinen Spielspeicher, ändert keine Spieldateien und spielt nichts automatisch. F6 löst genau ein Strg+C aus und liest die Zwischenablage höchstens einmal, auch wenn du die Taste gedrückt hältst. Willst du das nicht, stelle „Item kopieren“ auf „Von Hand“. F5 macht ein einziges Bild vom Spielfenster, liest es auf deinem PC und verwirft es. Ans Spiel geht dabei nichts.
- Es ist nicht von Grinding Gear Games geprüft oder freigegeben. Benutzung auf eigene Verantwortung.
- Stand der Daten: PoE2 1.0, 24.12.2026. Nach großen Patches können Punkte und Werte abweichen.

## Woher die Daten kommen
- Skilltree: offizieller Export von Grinding Gear Games
- Bilder der drei Währungen (`app/data/chaos.webp`, `ex.webp`, `div.webp`): aus dem Spiel, Rechte bei Grinding Gear Games, geladen von poe.ninja. Sie sind nicht Teil der Fassung auf GitHub. Dort macht das Programm kleinere aus den Bildern zum Erkennen
- Preisschätzung: Angebotspreise aus dem Fan-Projekt [StashSage](https://github.com/rheinze08/StashSage) (Version 1.0.8, MIT-Lizenz, Copyright (c) 2026 Budodude). Das Rechenmodell ist ein eigenes, gebaut mit `tools/build_price.py`
- Truhe und Inventar lesen: nach den Fan-Projekten [PoEden Overlay](https://github.com/mirodrigom/poeden-overlay) und [poe2pricer](https://github.com/saxe78/poe2pricer) (beide MIT-Lizenz). Die Bilder aus dem Spiel gehören Grinding Gear Games und dürfen nicht mit dem Programm verteilt werden. Deshalb holt sie sich jeder PC beim ersten Start selbst aus dem Projekt PoEden Overlay und legt sie in den Ordner `vorlagen` zu deinen Daten
- Skills, Items und Werte: Path of Building PoE2 (MIT), Exiled Exchange 2 (MIT), poe2db.tw
- Fertige Builds: Guides und Rangliste von PaceStat, Mobalytics und Outputlag, dazu Statistiken von poe.ninja. Die Links stehen bei jedem Build.
- Die Reihenfolge der Punkte und eigene Builds berechnet dieses Programm. Eigene Builds sind Vorschläge und nicht im Spiel erprobt.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

Für Bastler: `npm test` startet alle Tests.
