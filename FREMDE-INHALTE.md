# Fremde Inhalte

Die Lizenz in der Datei `LICENSE` gilt nur für den eigenen Code dieses Projekts. Diese Teile stammen von anderen:

## Grinding Gear Games
Path of Exile 2, alle Namen und Texte aus dem Spiel, der Skilltree und seine Bilder (`app/data/tree.json`, `app/data/skills.webp`) gehören Grinding Gear Games. Der Skilltree kommt aus dem Export, den Grinding Gear Games für Entwickler anbietet. Dieses Projekt erhebt darauf keinen Anspruch und nimmt Inhalte auf Wunsch der Rechteinhaber heraus.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

## Daten zu Skills, Items und Werten
Umgeformt mit `tools/build_data.py` aus:

- [Path of Building Community (PoE2)](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2), MIT-Lizenz, Copyright (c) 2016 David Gowor
- [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2), MIT-Lizenz, Copyright (c) 2020 Alexander Drozdov
- Deutsche Spieltexte zum Vergleich mit [poe2db.tw](https://poe2db.tw)

## Truhe und Inventar lesen
Das Erkennen in `app/engine/stash.js` folgt diesen beiden Programmen:

- [PoEden Overlay](https://github.com/mirodrigom/poeden-overlay), MIT-Lizenz, Copyright (c) 2020 Alexander Drozdov, Copyright (c) 2026 Rodrigo Martinez
- [poe2pricer](https://github.com/saxe78/poe2pricer), MIT-Lizenz, Copyright (c) 2026 saxe78

Die Bilder aus dem Spiel, an denen es Items erkennt, gehören Grinding Gear Games und liegen nicht in diesem Projekt. Das Programm holt sie beim ersten Start einmal aus dem Projekt PoEden Overlay auf den eigenen PC (`app/loot.js`).

## Preisschätzung
`app/data/price.json` und `app/data/price.bin` sind ein eigenes Rechenmodell. Gelernt wurde aus Angebotspreisen, die [StashSage](https://github.com/rheinze08/StashSage) veröffentlicht hat, MIT-Lizenz, Copyright (c) 2026 Budodude.

## Programme
[Electron](https://www.electronjs.org) (MIT-Lizenz, Copyright (c) Electron contributors, Copyright (c) 2013-2020 GitHub Inc.) und [koffi](https://koffi.dev) (MIT-Lizenz). Ihre Lizenztexte liegen in den jeweiligen Paketen.

## Text der MIT-Lizenz
Er gilt für alle oben mit „MIT-Lizenz“ genannten Teile, zusammen mit dem dort genannten Copyright:

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
