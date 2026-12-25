/* Ajoute toutes les CT et CS dans le sac d'une partie de Pokémon Emerald Seaglass 3.0 (ES5 / iOS 12).
   Les adresses ne valent que pour cette version : tout est vérifié avant d'écrire, sinon rien n'est touché. */
var ATTAQUES = (function () {
  var NOMS = 0x68a674, PAS = 0x54, PREMIER = 582, CT = 100, CS = 8;   // table des objets : CT01 à CT100, puis CS01 à CS08
  var POCHES = 0x200b0b8, SAUVE1 = 0x30051b8, SAUVE2 = 0x30051bc, CLE = 0xac;
  var QUANTITE = 90;                                                  // une CT s'use ; sous 99 pour pouvoir encore en ramasser
  function lettres(rom, p) { return rom[p] === 0xce && rom[p + 1] === 0xc7 && rom[p + 2] === 0xa1 && rom[p + 3] === 0xa2 && rom[p + 4] === 0xff; }   // « TM01 »
  function connu(rom) {
    var cs = NOMS + CT * PAS;
    return rom.length === 16777216 && lettres(rom, NOMS) && rom[cs] === 0xc2 && rom[cs + 1] === 0xc7 && rom[cs + 3] === 0xa2;   // « HM01 »
  }
  // Certaines CT n'existent pas dans ce jeu : elles n'apprennent aucune attaque
  function liste(rom) {
    var l = [], i, p;
    for (i = 0; i < CT + CS; i++) { p = NOMS + i * PAS - 16; if (rom[p] | rom[p + 1] << 8) { l.push({ id: PREMIER + i, cs: i >= CT }); } }
    return l;
  }
  // lire(adresse) et ecrire(adresse, octet) donnent accès à la mémoire du jeu en marche.
  function ajouter(rom, lire, ecrire) {
    function l16(a) { return lire(a) | lire(a + 1) << 8; }
    function l32(a) { return (l16(a) | l16(a + 2) << 16) >>> 0; }
    function e16(a, v) { ecrire(a, v & 255); ecrire(a + 1, v >> 8 & 255); }
    function dansRam(a) { return a >= 0x2000000 && a < 0x2040000; }
    if (!connu(rom)) { return { erreur: 'jeu' }; }
    var s1 = l32(SAUVE1), s2 = l32(SAUVE2), poche = l32(POCHES + 16), places = l16(POCHES + 20);
    if (!dansRam(s1) || !dansRam(s2) || poche - s1 !== 0x790 || places !== 70 || lire(s2) === 0 || lire(s2) === 255) { return { erreur: 'partie' }; }
    var cle = l16(s2 + CLE), objets = liste(rom), a = {}, i, id, libre = 0, mis = 0, q;
    for (i = 0; i < places; i++) {
      id = l16(poche + i * 4);
      if (id && (id < PREMIER || id >= PREMIER + CT + CS)) { return { erreur: 'partie' }; }
      if (id) { a[id] = poche + i * 4; }
    }
    for (i = 0; i < objets.length; i++) {
      id = objets[i].id; q = objets[i].cs ? 1 : QUANTITE;
      if (!a[id]) {
        while (libre < places && l16(poche + libre * 4)) { libre++; }
        if (libre === places) { break; }
        a[id] = poche + libre * 4; e16(a[id], id); e16(a[id] + 2, q ^ cle); mis++;
      } else if ((l16(a[id] + 2) ^ cle) < q) { e16(a[id] + 2, q ^ cle); mis++; }
    }
    return { mis: mis, total: objets.length };
  }
  return { connu: connu, ajouter: ajouter };
})();
if (typeof module !== 'undefined') { module.exports = ATTAQUES; }
