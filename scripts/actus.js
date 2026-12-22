// Prépare les actualités que l'iPad ne peut pas lire lui-même (ces sites refusent les appels depuis un navigateur) :
//  - The Conversation : articles complets, sous licence Creative Commons BY-ND (texte non modifié, auteurs, lien et compteur) ;
//  - Bordeaux (France 3, Rue89) : titre, résumé et photo seulement, jamais le texte de l'article.
// Écrit actus/liste.json et un fichier actus/<numéro>.json par article complet. Lancé toutes les heures par GitHub Actions.
// franceinfo est lu directement par index.html ; ici on repère seulement ses pages sans texte (vidéos), pour ne pas les proposer.
'use strict';
var fs = require('fs');

var DOSSIER = 'actus/';
var IDEES = 'https://theconversation.com/fr/articles.atom';
var LOCAL = [
  ['France 3', 'https://france3-regions.franceinfo.fr/nouvelle-aquitaine/gironde/bordeaux/rss', 8],
  ['Rue89 Bordeaux', 'https://rue89bordeaux.com/feed/', 6]
];
var FRANCEINFO = ['https://www.franceinfo.fr/titres.rss', 'https://www.franceinfo.fr/sports.rss'];
var MAX_IDEES = 12;       // une sélection : The Conversation interdit de reprendre tout son site
var LOCAL_JOURS = 14;
// Photos de The Conversation : seulement celles dont le crédit annonce une licence libre
var PHOTO_LIBRE = /CC[ -]BY|CC0|domaine public|public domain|Unsplash|Pexels|Pixabay/i;
var BALISES = /^(p|a|em|strong|i|b|h2|h3|h4|ul|ol|li|blockquote|figure|figcaption|img|hr|br|sup|sub|span)$/;

async function lire(url) {
  var derniere;
  for (var i = 0; i < 3; i++) {
    try {
      var r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (ecran-ipad)' }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return await r.text();
    } catch (e) { derniere = e; await new Promise(function (ok) { setTimeout(ok, 1500 * (i + 1)); }); }
  }
  throw new Error(url + ' : ' + derniere.message);
}

var NOMS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
function decoder(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (tout, n) {
    if (n.charAt(0) !== '#') { return NOMS[n.toLowerCase()] || tout; }
    var c = /^#x/i.test(n) ? parseInt(n.substr(2), 16) : parseInt(n.substr(1), 10);
    return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : '';
  });
}
function champ(x, nom) { var m = new RegExp('<' + nom + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + nom + '>').exec(x); return m ? m[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '') : ''; }
function champs(x, nom) { return x.match(new RegExp('<' + nom + '[\\s>][\\s\\S]*?</' + nom + '>', 'g')) || []; }
function texte(s) { return decoder(decoder(s).replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim(); }
function couper(s, n) { return s.length <= n ? s : s.substr(0, n).replace(/\s+\S*$/, '') + '…'; }
function attribut(a, nom) { var m = new RegExp('\\s' + nom + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(a); return m ? decoder(m[1] !== undefined ? m[1] : m[2]) : ''; }
function echapper(s) { return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function https(u) { return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; }

// Garde le texte tel quel, mais ne laisse passer que des balises connues et sans attribut dangereux
function nettoyer(h) {
  h = h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1\s*>/gi, '');
  h = h.replace(/<figure[\s\S]*?<\/figure>/gi, function (f) { return /<img/i.test(f) && !PHOTO_LIBRE.test(texte(f)) ? '' : f; });
  return h.split(/(<\/?[a-z][^>]*>)/i).map(function (m, i) {
    if (i % 2 === 0) { return m.replace(/</g, '&lt;'); }
    var t = /^<(\/?)([a-z0-9]+)([^>]*)>$/i.exec(m);
    if (!t) { return ''; }
    var nom = t[2].toLowerCase(), u;
    if (nom === 'iframe' && !t[1]) { u = https(attribut(t[3], 'src')); return u ? '<p><a href="' + echapper(u) + '">Voir le contenu associé</a></p>' : ''; }
    if (!BALISES.test(nom)) { return ''; }
    if (t[1]) { return '</' + nom + '>'; }
    if (nom === 'a') { u = https(attribut(t[3], 'href')); return u ? '<a href="' + echapper(u) + '">' : '<a>'; }
    if (nom === 'img') {
      u = https(attribut(t[3], 'src'));
      if (/^https:\/\/counter\.theconversation\.com\//.test(u)) { return '<img class="compteur" src="' + echapper(u) + '" alt="" width="1" height="1">'; }
      return /^https:\/\/images\.theconversation\.com\//.test(u) ? '<img src="' + echapper(u) + '" alt="">' : '';
    }
    return '<' + nom + '>';
  }).join('');
}

async function idees() {
  var entrees = champs(await lire(IDEES), 'entry').slice(0, MAX_IDEES), liste = [];
  entrees.forEach(function (e) {
    var id = (/article\/(\d+)/.exec(champ(e, 'id')) || [])[1], lien = https(decoder((/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/.exec(e) || [])[1]));
    var html = nettoyer(decoder(champ(e, 'content')));
    // sans compteur de lecture, la licence n'est pas respectée : on n'affiche pas l'article
    if (!id || !lien || texte(html).length < 800 || html.indexOf('class="compteur"') < 0) { return; }
    var photo = (/<img src="([^"]+)"/.exec(html) || [])[1];
    fs.writeFileSync(DOSSIER + id + '.json', JSON.stringify({ html: html }) + '\n');
    liste.push({ id: id, t: texte(champ(e, 'title')), d: couper(texte(champ(e, 'summary')), 320), date: new Date(champ(e, 'published')).toISOString(), l: lien,
      aut: champs(e, 'author').map(function (a) { return texte(champ(a, 'name')); }), img: photo ? decoder(photo) : '' });
  });
  if (!liste.length) { throw new Error('The Conversation : aucun article lisible'); }
  return liste;
}

async function local(source, anciens) {
  var items = champs(await lire(source[1]), 'item'), liste = [], limite = Date.now() - LOCAL_JOURS * 864e5;
  for (var i = 0; i < items.length && liste.length < source[2]; i++) {
    var x = items[i], d = new Date(champ(x, 'pubDate')), lien = https(texte(champ(x, 'link')));
    if (!lien || isNaN(d) || d < limite) { continue; }
    var deja = anciens.filter(function (a) { return a.l === lien; })[0], img = deja && deja.img;
    if (!img) { // le flux n'a que du webp (illisible sur iOS 12) ou rien : on prend l'image de partage de la page
      try { img = https(attribut((/<meta[^>]*property="og:image"[^>]*>/.exec(await lire(lien)) || [''])[0], 'content')); } catch (e) { console.warn(e.message); }
    }
    liste.push({ t: texte(champ(x, 'title')), d: couper(texte(champ(x, 'description')), 420), date: d.toISOString(), l: lien, img: img || '', src: source[0] });
  }
  return liste;
}

// Adresse -> 1 si la page contient un vrai article, 0 sinon (vidéo, page très courte)
async function verifierFranceinfo(avant) {
  var liens = [], sortie = {};
  for (var i = 0; i < FRANCEINFO.length; i++) {
    champs(await lire(FRANCEINFO[i]), 'item').forEach(function (x) {
      var l = texte(champ(x, 'link')).split('#')[0];
      if (l.indexOf('https://www.franceinfo.fr/') === 0 && !/\/(direct-|replay-)/.test(l) && liens.indexOf(l) < 0) { liens.push(l); }
    });
  }
  var suivant = async function () {
    while (liens.length) {
      var l = liens.shift();
      if (avant[l] === 0 || avant[l] === 1) { sortie[l] = avant[l]; continue; }
      try {
        var h = await lire(l), i = h.indexOf('<div class="c-body">');
        sortie[l] = i >= 0 && texte((h.substr(i, 250000).match(/<p>[\s\S]*?<\/p>/g) || []).join(' ')).length >= 250 ? 1 : 0;
      } catch (e) { console.warn(e.message); }
    }
  };
  await Promise.all([suivant(), suivant(), suivant(), suivant()]);
  var trie = {}; Object.keys(sortie).sort().forEach(function (l) { trie[l] = sortie[l]; });
  return trie;
}

async function main() {
  fs.mkdirSync(DOSSIER, { recursive: true });
  var avant = { idees: [], local: [] }, rates = 0;
  try { avant = JSON.parse(fs.readFileSync(DOSSIER + 'liste.json', 'utf8')); } catch (e) {}
  // si une source est en panne, on garde ce qu'elle avait donné la fois précédente
  var sortie = { idees: avant.idees, local: [] };
  try { sortie.idees = await idees(); } catch (e) { rates++; console.warn(e.message); }
  for (var i = 0; i < LOCAL.length; i++) {
    try { sortie.local = sortie.local.concat(await local(LOCAL[i], avant.local)); }
    catch (e) { rates++; console.warn(e.message); sortie.local = sortie.local.concat(avant.local.filter(function (a) { return a.src === LOCAL[i][0]; })); }
  }
  try { sortie.franceinfo = await verifierFranceinfo(avant.franceinfo || {}); } catch (e) { console.warn(e.message); sortie.franceinfo = avant.franceinfo || {}; }
  sortie.local.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  fs.writeFileSync(DOSSIER + 'liste.json', JSON.stringify(sortie, null, 1) + '\n');
  fs.readdirSync(DOSSIER).forEach(function (f) {
    if (/^\d+\.json$/.test(f) && !sortie.idees.some(function (a) { return a.id + '.json' === f; })) { fs.unlinkSync(DOSSIER + f); }
  });
  console.log(sortie.idees.length + ' articles complets, ' + sortie.local.length + ' titres locaux, ' + rates + ' source(s) en panne');
  if (rates > LOCAL.length) { process.exit(1); }
}
main().catch(function (e) { console.error(e); process.exit(1); });
