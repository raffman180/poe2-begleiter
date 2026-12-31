'use strict';
/*
 * Kampagne: dauerhafte Belohnungen je Gebiet und kurze Hinweise.
 * area = interne Gebiets-ID, wie sie in der Logdatei steht.
 * kind: points (Passivpunkte), res, spirit, life, mana, craft, asc, charm, choice
 */
const AREAS = require('../data/areas.json');

const BONUS = [
  { id: 'a1-beira', area: 'G1_2', kind: 'res', t: '+10 % Kältewiderstand', how: 'Beira im Schnee besiegen und den Kopf benutzen.' },
  { id: 'a1-crowbell', area: 'G1_11', kind: 'points', t: '+2 Passivpunkte', how: 'Crowbell besiegen und das Buch benutzen.' },
  { id: 'a1-freythorn', area: 'G1_12', kind: 'spirit', t: '+30 Wille', how: 'Rituale abschließen, dann den König im Nebel besiegen. Danach kannst du deinen ersten Herold anmachen.' },
  { id: 'a1-una', area: 'G1_13_1', kind: 'points', t: '+2 Passivpunkte', how: 'Unas Laute finden und ihr im Lager bringen.' },
  { id: 'a1-renly', area: 'G1_13_2', kind: 'craft', t: 'Zerlege-Werkbank', how: 'Renlys Werkzeuge finden. Danach kannst du Items im Lager zerlegen.' },
  { id: 'a1-candlemass', area: 'G1_15', kind: 'life', t: 'Zusätzliches Leben', how: 'Candlemass, die Lebende Flamme, im Herrenhaus besiegen.' },

  { id: 'a2-kabala', area: 'G2_4_1', kind: 'points', t: '+2 Passivpunkte', how: 'Kabala in Keth besiegen und das Buch benutzen.' },
  { id: 'a2-relics', area: 'G2_6', kind: 'charm', t: '+1 Platz für Phiolen und ein Bonus zur Wahl', how: 'Relikte aus Keth und den Knochengruben zum Altar im Tal der Titanen bringen.' },
  { id: 'a2-sekhema', area: 'G2_13', kind: 'asc', t: 'Erste Aszendenz (2 Punkte)', how: 'Die Prüfung schaffen. Nicht getroffen werden ist wichtiger als Schaden. Ruhig erst mit Stufe 24 bis 26 versuchen.' },
  { id: 'a2-letter', area: 'G2_8', kind: 'points', t: '+2 Passivpunkte', how: 'Den Abschiedsbrief in Deshar finden und Shambrin bringen.' },
  { id: 'a2-spires', area: 'G2_9_2', kind: 'res', t: '+10 % Blitzwiderstand', how: 'Den Garukhan-Schrein in den Spitzen von Deshar anklicken.' },

  { id: 'a3-silverfist', area: 'G3_3', kind: 'points', t: '+2 Passivpunkte', how: 'Silverfist in den Dschungelruinen besiegen.' },
  { id: 'a3-venom', area: 'G3_4', kind: 'choice', t: 'Dauerbonus zur Wahl', how: 'Leichnam in den Giftgrüften finden und den Trank bei Servi abholen.' },
  { id: 'a3-blackjaw', area: 'G3_6_1', kind: 'res', t: '+10 % Feuerwiderstand', how: 'Blackjaw in Jiquanis Machinarium besiegen.' },
  { id: 'a3-chaos', area: 'G3_10_Airlock', kind: 'asc', t: 'Weitere Aszendenz-Punkte', how: 'Die Prüfung des Chaos schaffen. Wähle Nachteile, die dich langsamer machen, statt solche mit mehr Gegnerschaden.' },
  { id: 'a3-ignagduk', area: 'G3_7', kind: 'spirit', t: '+30 Wille', how: 'Ignagduk im Azak-Moor besiegen.' },
  { id: 'a3-mektul', area: 'G3_9', kind: 'craft', t: 'Schmelz-Werkbank', how: 'Mektul im Geschmolzenen Gewölbe besiegen.' },
  { id: 'a3-aggorat', area: 'G3_16', kind: 'points', t: '+2 Passivpunkte', how: 'Das Herz im Blutopfer-Raum der Aggorat benutzen.' },

  { id: 'a4-omniphobia', area: 'G4_2_2', kind: 'points', t: '+2 Passivpunkte', how: 'Omniphobia am Ende der Welt besiegen.' },
  { id: 'a4-yama', area: 'G4_4_2', kind: 'points', t: '+2 Passivpunkte und drei Proben', how: 'Die Prüfungen in den Hallen der Toten machen und Yamas Münze abgeben.' },
  { id: 'a4-navali', area: 'G4_4_1', kind: 'mana', t: '+5 % Mana', how: 'Navali im Auge von Hinekora ansprechen.' },
  { id: 'a4-kin', area: 'G4_1_1', kind: 'res', t: '+10 % Blitzwiderstand', how: 'Nebenziel auf der Insel der Kin abschließen.' },
  { id: 'a4-whakapanu', area: 'G4_3_1', kind: 'choice', t: 'Bonus für die Haifischflosse', how: 'Den großen Hai auf Whakapanu besiegen und die Flosse abgeben.' },
  { id: 'a4-prison', area: 'G4_5_1', kind: 'choice', t: 'Dauerbonus zur Wahl', how: 'Die Göttin der Gerechtigkeit im Aufgegebenen Gefängnis benutzen.' },

  { id: 'a5-cisterns', area: 'G5_3_1', kind: 'life', t: '+5 % Leben', how: 'Nebenziel in den Zisternen abschließen.' },
  { id: 'a5-thrax', area: 'G5_6', kind: 'points', t: '+2 Passivpunkte', how: 'Thrax in der Großen Arena besiegen.' },
  { id: 'a5-crypt', area: 'G5_8_2', kind: 'spirit', t: '+40 Wille', how: 'Den Boss der Pilzbefallenen Krypta besiegen.' },
  { id: 'a5-armando', area: 'G5_4', kind: 'points', t: '+2 Passivpunkte', how: 'Armando im Hort der Unzucht besiegen.' },

  { id: 'a6-oriana', area: 'G6_5', kind: 'points', t: '+2 Passivpunkte', how: 'Orianas Traum abschließen.' },
  { id: 'a6-beast', area: 'G6_6_2', kind: 'points', t: '+2 Passivpunkte', how: 'Die Bestie im Nexus des Albtraums besiegen. Das ist der letzte Boss der Kampagne.' },
];

const ACTS = [
  { a: 1, d: 'Akt 1', from: 1, end: 15, res: 0 }, { a: 2, d: 'Akt 2', from: 16, end: 31, res: 20 },
  { a: 3, d: 'Akt 3', from: 32, end: 45, res: 40 }, { a: 4, d: 'Akt 4', from: 46, end: 53, res: 60 },
  { a: 5, d: 'Akt 5', from: 54, end: 60, res: 70 }, { a: 6, d: 'Akt 6', from: 61, end: 65, res: 75 },
];

const actOf = level => ACTS.find(x => level <= x.end) || ACTS[5];
const area = id => {
  const a = AREAS[id];
  return a ? { id, en: a.n, de: a.d, level: a.l, act: a.a, town: /_town$/.test(id) } : null;
};
/** G2_3a und G2_3s gehoeren zum selben Gebiet wie G2_3. */
const bonusFor = id => BONUS.filter(b => b.area === id || (id && id.replace(/[a-z]$/, '') === b.area) || (b.id === 'a2-sekhema' && /^Sanctum_/.test(id || '')) || (b.id === 'a3-chaos' && /^G3_10/.test(id || '')));

/** Level, ab dem Punkt Nr. n (1-basiert) ungefaehr verfuegbar ist (inkl. Quest-Punkte). */
const QUEST_AT = [11, 13, 23, 29, 35, 44, 48, 48, 57, 59, 63, 64];
function levelForPoint(n) {
  for (let l = 1; l <= 100; l++) if (l - 1 + QUEST_AT.filter(q => q <= l).length * 2 >= n) return l;
  return 100;
}
const expectedQuestPoints = level => QUEST_AT.filter(q => q < level).length * 2;

module.exports = { AREAS, BONUS, ACTS, actOf, area, bonusFor, levelForPoint, expectedQuestPoints };
