// Récupère les paris « loufoques » de Polymarket (pop culture, célébrités, Noël, OVNI, YouTube, GTA VI…)
// et les écrit dans loufoques.json, lu par index.html pour des paris fictifs.
// Lancé toutes les 30 min par GitHub Actions : Polymarket refuse les appels depuis un navigateur
// (et le site est bloqué en France), on passe donc par ce script côté serveur.
// Le fichier garde aussi le résultat des marchés terminés pour régler les paris en cours sur l'iPad.
'use strict';
var fs = require('fs');

var GAMMA = 'https://gamma-api.polymarket.com';
var SORTIE = 'loufoques.json';

/* ---------- réglages ---------- */
// Du plus précis au plus large : le premier thème qui trouve un évènement lui donne sa catégorie
var TAGS = ['christmas', 'aliens', 'youtube', 'mrbeast', 'gta-vi', 'taylor-swift', 'religion', 'space', 'celebrities', 'box-office', 'pop-culture'];
var CATEGORIE = { 'pop-culture': 'Pop culture', celebrities: 'People', christmas: 'Noël', aliens: 'OVNI', religion: 'Religion', youtube: 'YouTube', mrbeast: 'YouTube', 'gta-vi': 'Jeux vidéo', 'taylor-swift': 'People', space: 'Espace', 'box-office': 'Cinéma' };
// Sujets sérieux qu'on ne veut pas dans les paris drôles
var EXCLURE = /presiden|election|senate|governor|primary|nominee|ipo|market cap|s&p|merger|stock|shares|fed |interest rate|recession|war|ceasefire|invade|killed|death toll|died|dies|assassin|nominations?\b/i;
var JOURS_MAX = 200;        // on ne garde que les marchés qui se terminent dans les 200 prochains jours
var VOLUME_MIN = 5000;      // en dollars, pour écarter les marchés confidentiels
var MAX_EVENEMENTS = 40;
var MAX_OPTIONS = 6;        // pour un évènement à plusieurs réponses (tranches, noms…)
var PROB_MIN = 0.03, PROB_MAX = 0.97;
var GARDE_RESULTAT = 60 * 86400000;   // durée de conservation d'un résultat
var ABANDON_SUIVI = 120 * 86400000;   // on arrête de surveiller un marché non résolu après sa date de fin + 120 j

function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
async function jget(url, essais) {
  essais = essais || 3;
  var derniere;
  for (var i = 0; i < essais; i++) {
    try {
      var r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (ecran-ipad)', 'Accept': 'application/json', 'Accept-Encoding': 'gzip' } });
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return await r.json();
    } catch (e) { derniere = e; await pause(1500 * (i + 1)); }
  }
  throw new Error(url + ' : ' + derniere.message);
}
function tableau(v) {
  if (Array.isArray(v)) { return v; }
  if (typeof v === 'string') { try { var j = JSON.parse(v); return Array.isArray(j) ? j : []; } catch (e) { return []; } }
  return [];
}
function arrondi(p) { return Math.round(p * 1000) / 1000; }

// Probabilité du « Oui » d'un marché Oui/Non ouvert, ou null
function probOui(m) {
  if (!m || m.closed || m.active === false || m.acceptingOrders === false) { return null; }
  var s = tableau(m.outcomes), p = tableau(m.outcomePrices).map(Number);
  if (s.length !== 2 || p.length !== 2 || !/^yes$/i.test(s[0]) || !/^no$/i.test(s[1])) { return null; }
  if (!(p[0] >= PROB_MIN && p[0] <= PROB_MAX)) { return null; }
  return arrondi(p[0]);
}
// Résultat d'un marché terminé : 'Y', 'N' ou null s'il n'est pas encore tranché
function resultat(m) {
  if (!m || !m.closed) { return null; }
  var s = tableau(m.outcomes), p = tableau(m.outcomePrices).map(Number);
  if (s.length !== 2 || p.length !== 2) { return null; }
  if (p[0] >= 0.99 && p[1] <= 0.01) { return 'Y'; }
  if (p[1] >= 0.99 && p[0] <= 0.01) { return 'N'; }
  return null;
}

async function principal() {
  var maintenant = Date.now();
  var ancien = {};
  try { ancien = JSON.parse(fs.readFileSync(SORTIE, 'utf8')); } catch (e) { ancien = {}; }
  var resolus = ancien.resolus || {}, suivis = ancien.suivis || {};

  /* 1. évènements ouverts par thème */
  var vus = {}, evenements = [];
  for (var t = 0; t < TAGS.length; t++) {
    var tag = TAGS[t], page;
    try { page = await jget(GAMMA + '/events?tag_slug=' + tag + '&active=true&closed=false&limit=100&order=volume24hr&ascending=false'); }
    catch (e) { console.log('Thème ignoré (' + tag + ') : ' + e.message); continue; }
    if (!Array.isArray(page)) { continue; }
    for (var i = 0; i < page.length; i++) {
      var ev = page[i];
      if (vus[ev.id]) { continue; }
      var fin = Date.parse(ev.endDate || '');
      if (!fin || fin < maintenant || fin - maintenant > JOURS_MAX * 86400000) { continue; }
      if (Number(ev.volume || 0) < VOLUME_MIN) { continue; }
      if (EXCLURE.test(ev.title || '')) { continue; }
      var options = [];
      (ev.markets || []).forEach(function (m) {
        var p = probOui(m); if (p === null) { return; }
        var mfin = Date.parse(m.endDate || '') || fin;
        if (mfin < maintenant) { return; }
        options.push({ id: String(m.id), q: (ev.markets.length > 1 && m.groupItemTitle) ? m.groupItemTitle : (m.question || ev.title), oui: p, fin: new Date(mfin).toISOString() });
      });
      if (!options.length) { continue; }
      options.sort(function (a, b) { return b.oui - a.oui; });
      options = options.slice(0, MAX_OPTIONS);
      vus[ev.id] = true;
      evenements.push({ id: String(ev.id), titre: ev.title, slug: ev.slug, image: ev.icon || ev.image || '', cat: CATEGORIE[tag] || 'Insolite',
        fin: new Date(fin).toISOString(), vol: Math.round(Number(ev.volume || 0)), multi: (ev.markets || []).length > 1, options: options });
    }
  }
  // Les plus proches de leur dénouement d'abord, en gardant les plus suivis
  evenements.sort(function (a, b) { return b.vol - a.vol; });
  evenements = evenements.slice(0, MAX_EVENEMENTS);
  evenements.sort(function (a, b) { return Date.parse(a.fin) - Date.parse(b.fin); });

  /* 2. marchés à surveiller pour régler les paris */
  var ouverts = {};
  evenements.forEach(function (e) { e.options.forEach(function (o) { ouverts[o.id] = true; suivis[o.id] = o.fin; }); });
  var aVerifier = Object.keys(suivis).filter(function (id) { return !ouverts[id] && !resolus[id]; });
  for (var k = 0; k < aVerifier.length && k < 150; k++) {
    var id = aVerifier[k];
    try {
      var m = await jget(GAMMA + '/markets/' + id, 2), r = resultat(m);
      if (r) { resolus[id] = { r: r, t: maintenant }; delete suivis[id]; }
    } catch (e) { console.log('Marché ' + id + ' non lu : ' + e.message); }
  }
  Object.keys(suivis).forEach(function (id) { if (!ouverts[id] && maintenant - Date.parse(suivis[id]) > ABANDON_SUIVI) { delete suivis[id]; } });
  Object.keys(resolus).forEach(function (id) { if (maintenant - resolus[id].t > GARDE_RESULTAT) { delete resolus[id]; } });

  if (!evenements.length && ancien.paris && ancien.paris.length) {
    console.log('Aucun évènement récupéré : on garde l\'ancien fichier.');
    return;
  }
  var sortie = { maj: maintenant, paris: evenements, resolus: resolus, suivis: suivis };
  fs.writeFileSync(SORTIE, JSON.stringify(sortie));
  console.log(evenements.length + ' évènements, ' + Object.keys(resolus).length + ' résultats, ' + Object.keys(suivis).length + ' marchés suivis.');
}

principal().catch(function (e) { console.error(e); process.exit(1); });
