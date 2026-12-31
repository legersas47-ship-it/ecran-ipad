// Prépare les programmes en cours de l'onglet Télé : tele/encours.json, 36 heures par chaîne.
// Les guides complets pèsent jusqu'à 160 Mo une fois ouverts, beaucoup trop pour l'iPad : on ne garde que nos chaînes.
// Lancé par GitHub Actions avec scripts/tele.js ; ne retélécharge rien si le fichier a moins de 10 heures.
'use strict';
var fs = require('fs'), zlib = require('zlib'), outils = require('./tele.js');

var FICHIER = 'tele/encours.json', HEURES = 36, AGE_MIN = 10 * 3600000;
var EPG = 'https://epgshare01.online/epgshare01/epg_ripper_';
// adresse du guide, puis { nom dans CHAINES (index.html) : identifiant de la chaîne dans le guide }
var GUIDES = [
  ['https://xmltvfr.fr/xmltv/xmltv.xml.gz', {
    'Arte': 'Arte.fr', 'France 24': 'France24.fr', 'franceinfo': 'FranceInfo.fr', 'Euronews': 'Euronews.fr', 'TV5MONDE Info': 'TV5MondeInfo.fr',
    'L\'Équipe': 'LEquipe21.fr', 'RMC Découverte': 'RMCDecouverte.fr', 'RMC Story': 'Numero23.fr', 'RMC Life': 'Cherie25.fr',
    'Sony One Action': 'SonyOneHitsAction.fr', 'Sony One Comédie': 'SonyOneHitsComedy.fr', 'Sony One Favoris': 'SonyOneFavoris.fr'
  }],
  [EPG + 'RAKUTEN1.xml.gz', {
    'Un Village Français': 'FR:.Un.Village.Français.be', 'Les Routes du Paradis': 'FR:.Les.Routes.du.Paradis.be', 'Z Nation': 'FR:.Z.Nation.be', 'FilmRise Séries': 'FR:.FilmRise.Séries.be',
    'Blacklist': 'FR:.The.Blacklist.be', 'Ciné Western': 'FR:.Ciné.Western.be', 'Ciné Nanar': 'FR:.Ciné.Nanar.be', 'ScreamIN': 'FR:.ScreamIN.be', 'MyTime Movies': 'FR:.MyTime.Movie.Network.be',
    'Fréquence Novelas': 'FR:.Fréquence.Novelas.be', 'Top Gear': 'FR:.Top.Gear.be', 'Nature Time': 'FR:.Nature.Time.be', 'Les Secrets de nos régions': 'FR:.Les.Secrets.de.Nos.Régions.be',
    'Travelxp': 'FR:.Travelxp.be', 'Homicide': 'FR:.Homicide,.La.chaine.du.fait.divers.be', 'Enquêtes de Choc': 'FR:.Enquêtes.de.Choc.be', 'FIFA+': 'FR:.FIFA+.be',
    'Mr Bean animé': 'FR:.Mr..Bean.be', 'Le Meilleur d\'Arthur': 'FR:.Le.Meilleur.d`Arthur.be', 'INA Ardivision': 'FR:.Ardivision.be', 'Qui veut gagner des millions': 'FR:.Qui.Veut.Gagner.des.Millions?.be',
    'Motus': 'FR:.Motus.La.Chaîne.be', 'Beyblade': 'FR:.Beyblade.be', 'Wasabi': 'FR:.Wasabi.be', 'Mr Bean': 'UK:.Mr..Bean.-.Live.Action.be', 'The Graham Norton Show': 'UK:.Graham.Norton.be',
    'Bloomberg Originals': 'UK:.Bloomberg.Originals.be'
  }],
  [EPG + 'UK1.xml.gz', { 'GREAT! movies': 'GREAT!.movies.uk', 'GREAT! romance': 'GREAT!.romance.uk', 'GB News': 'GB.News.HD.uk', 'Al Jazeera': 'Al.Jazeera.HD.uk', 'Bloomberg': 'Bloomberg.HD.uk' }],
  [EPG + 'US2.xml.gz', { 'Charge!': 'CHARGE!.us2', 'Comet': 'Comet.us2', 'PBS Create': 'Create.us2' }],
  [EPG + 'ES1.xml.gz', {
    'La 2': 'La.2.es', 'Canal Sur Andalucía': 'Canal.Sur.Andalucía.es', 'Televisión Canaria': 'TelevisiónCanaria.es', 'ETB 2': 'ETB2.ON.es',
    'Squirrel': 'Squirrel.es', 'Squirrel 2': 'Squirrel.2.es', 'Bom Cine': 'BOM.Cine.es'
  }],
  [EPG + 'DELUXEMUSIC1.xml.gz', { 'Deluxe Dance': 'Deluxe.Dance.de', 'Deluxe Rap': 'Deluxe.Rap.de' }]
];

// { chaîne: [[début en minutes depuis 1970, durée en minutes, titre, sous-titre]] }
function extraire(xml, noms, maintenant) {
  var parId = {}, r = {}, re = /<programme\s[^>]*>[\s\S]*?<\/programme>/g, m;
  Object.keys(noms).forEach(function (n) { parId[noms[n]] = n; });
  while ((m = re.exec(xml))) {
    var x = m[0], tete = x.substr(0, x.indexOf('>') + 1), n = parId[outils.attribut(tete, 'channel')];
    if (!n) { continue; }
    var a = outils.instant(outils.attribut(tete, 'start')), b = outils.instant(outils.attribut(tete, 'stop'));
    if (isNaN(a) || isNaN(b) || b <= maintenant || b <= a || a > maintenant + HEURES * 3600000) { continue; }
    var t = outils.couper(outils.champ(x, 'title').replace(/\s\*\d{4}$/, ''), 90), s = outils.couper(outils.champ(x, 'sub-title'), 80);
    if (!t) { continue; }
    var p = [Math.round(a / 60000), Math.round((b - a) / 60000), t];
    if (s && s !== t) { p.push(s); }
    (r[n] = r[n] || []).push(p);
  }
  Object.keys(r).forEach(function (n) {
    r[n] = r[n].sort(function (a, b) { return a[0] - b[0]; }).filter(function (p, i, l) { return !i || p[0] !== l[i - 1][0]; });
  });
  return r;
}

async function lire(adresse) {
  var r = await fetch(adresse, { headers: { 'User-Agent': 'Mozilla/5.0 (ecran-ipad)' }, signal: AbortSignal.timeout(90000) });
  if (!r.ok) { throw new Error('HTTP ' + r.status); }
  var brut = Buffer.from(await r.arrayBuffer());
  return (brut[0] === 0x1f && brut[1] === 0x8b ? zlib.gunzipSync(brut) : brut).toString('utf8');
}

async function principal() {
  var avant = {}, maintenant = Date.now(), chaines = {}, manque = [], reussis = 0;
  try { avant = JSON.parse(fs.readFileSync(FICHIER, 'utf8')); } catch (e) {}
  if (maintenant - (avant.maj || 0) < AGE_MIN && process.argv[2] !== 'force') { console.log('Programmes encore frais, rien à faire'); return; }
  for (var i = 0; i < GUIDES.length; i++) {
    var noms = Object.keys(GUIDES[i][1]), r = {};
    try { r = extraire(await lire(GUIDES[i][0]), GUIDES[i][1], maintenant); reussis++; } catch (e) { console.error(GUIDES[i][0] + ' : ' + e.message); }
    noms.forEach(function (n) {
      // guide en panne : garder ce qui reste valable de la fois d'avant
      var l = r[n] || ((avant.chaines || {})[n] || []).filter(function (p) { return (p[0] + p[1]) * 60000 > maintenant; });
      if (l.length) { chaines[n] = l; } else { manque.push(n); }
    });
  }
  if (!reussis) { throw new Error('aucun guide disponible'); }
  fs.writeFileSync(FICHIER, JSON.stringify({ maj: maintenant, chaines: chaines }) + '\n');
  console.log(Object.keys(chaines).length + ' chaînes' + (manque.length ? ', sans programme : ' + manque.join(', ') : ''));
}
if (require.main === module) { principal().catch(function (e) { console.error(e.message); process.exit(1); }); }
module.exports = { extraire: extraire, GUIDES: GUIDES };
