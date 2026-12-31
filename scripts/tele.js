// Prépare le programme TV du soir des chaînes de la TNT (source : xmltvfr.fr, 1 Mo compressé, trop lourd pour l'iPad).
// Écrit tele/soiree.json : pour chaque soir disponible, les programmes de chaque chaîne entre 20 h 50 et 1 h.
// Seules les adresses des images sont gardées, jamais les images. Lancé trois fois par jour par GitHub Actions.
'use strict';
var fs = require('fs'), zlib = require('zlib');

var SOURCE = 'https://xmltvfr.fr/xmltv/xmltv_tnt.xml.gz';
var FICHIER = 'tele/soiree.json';
var DEBUT = 20 * 60 + 50, FIN = 25 * 60;   // en minutes depuis minuit ; 25 h = 1 h du matin
var DUREE_MIN = 20, MAX_PAR_CHAINE = 4, SOIRS = 3;

var NOMS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decoder(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (tout, n) {
    if (n.charAt(0) !== '#') { return NOMS[n.toLowerCase()] || tout; }
    var c = /^#x/i.test(n) ? parseInt(n.substr(2), 16) : parseInt(n.substr(1), 10);
    return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : '';
  }).replace(/\s+/g, ' ').trim();
}
function champ(x, nom) { var m = new RegExp('<' + nom + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + nom + '>').exec(x); return m ? decoder(m[1]) : ''; }
function attribut(x, nom) { var m = new RegExp('\\s' + nom + '="([^"]*)"').exec(x); return m ? decoder(m[1]) : ''; }
function couper(s, n) { return s.length <= n ? s : s.substr(0, n).replace(/\s+\S*$/, '') + '…'; }
function instant(s) {
  var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d) ([+-])(\d\d)(\d\d)$/.exec(s);
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - (m[7] === '-' ? -1 : 1) * (+m[8] * 60 + +m[9]) * 60000 : NaN;
}
var HEURE_PARIS = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// { soir: 'AAAA-MM-JJ', min } ; entre minuit et 5 h on compte dans la soirée de la veille
function aParis(t) {
  var p = {}; HEURE_PARIS.formatToParts(new Date(t)).forEach(function (x) { p[x.type] = x.value; });
  var min = +p.hour * 60 + +p.minute, j = Date.UTC(+p.year, p.month - 1, +p.day);
  if (min < 300) { min += 1440; j -= 864e5; }
  return { soir: new Date(j).toISOString().substr(0, 10), min: min };
}
function heure(min) { var h = Math.floor(min / 60) % 24, m = min % 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
function image(x) { var u = /<icon\s[^>]*>/.exec(x); u = u ? attribut(u[0], 'src').replace(/^http:/, 'https:') : ''; return /^https:\/\/[^\s"'<>\\]+$/.test(u) ? u : ''; }

function extraire(xml, maintenant) {
  var ids = [], noms = {}, soirs = {}, vus = {}, m, re;
  re = /<channel\s[^>]*>[\s\S]*?<\/channel>/g;
  while ((m = re.exec(xml))) { var id = attribut(m[0], 'id'); ids.push(id); noms[id] = champ(m[0], 'display-name').replace(/:$/, ''); }
  var premier = aParis(maintenant).soir;
  re = /<programme\s[^>]*>[\s\S]*?<\/programme>/g;
  while ((m = re.exec(xml))) {
    var x = m[0], tete = x.substr(0, x.indexOf('>') + 1), a = instant(attribut(tete, 'start')), b = instant(attribut(tete, 'stop')), c = attribut(tete, 'channel');
    if (isNaN(a) || isNaN(b) || !noms[c]) { continue; }
    var q = aParis(a), duree = Math.round((b - a) / 60000);
    if (q.soir < premier || q.min < DEBUT || q.min >= FIN || duree < DUREE_MIN) { continue; }
    var cle = q.soir + c + q.min; if (vus[cle]) { continue; } vus[cle] = 1;
    var s = soirs[q.soir] = soirs[q.soir] || {};
    (s[c] = s[c] || []).push({ min: q.min, h: heure(q.min), n: duree, t: champ(x, 'title').replace(/\s\*\d{4}$/, ''), s: champ(x, 'sub-title'), c: champ(x, 'category'), d: couper(champ(x, 'desc'), 240), i: image(x) });
  }
  return Object.keys(soirs).sort().slice(0, SOIRS).map(function (j) {
    return { jour: j, chaines: ids.filter(function (c) { return soirs[j][c]; }).map(function (c) {
      var l = soirs[j][c].sort(function (a, b) { return a.min - b.min; }).slice(0, MAX_PAR_CHAINE);
      l.forEach(function (p) { delete p.min; ['s', 'c', 'd', 'i'].forEach(function (k) { if (!p[k]) { delete p[k]; } }); });
      return { nom: noms[c], prog: l };
    }) };
  });
}

async function principal() {
  var r = await fetch(SOURCE, { headers: { 'User-Agent': 'Mozilla/5.0 (ecran-ipad)' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) { throw new Error('HTTP ' + r.status); }
  var brut = Buffer.from(await r.arrayBuffer());
  if (brut[0] === 0x1f && brut[1] === 0x8b) { brut = zlib.gunzipSync(brut); }
  var soirs = extraire(brut.toString('utf8'), Date.now());
  // un fichier vide ou tronqué ne doit pas remplacer un bon programme
  if (!soirs.length || soirs[0].chaines.length < 10) { throw new Error('programme incomplet'); }
  fs.mkdirSync('tele', { recursive: true });
  fs.writeFileSync(FICHIER, JSON.stringify({ soirs: soirs }) + '\n');
  console.log(soirs.map(function (s) { return s.jour + ' : ' + s.chaines.length + ' chaînes'; }).join(', '));
}
if (require.main === module) { principal().catch(function (e) { console.error(e.message); process.exit(1); }); }
module.exports = { extraire: extraire, champ: champ, attribut: attribut, instant: instant, couper: couper };
