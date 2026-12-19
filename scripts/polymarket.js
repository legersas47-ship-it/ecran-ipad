// Récupère les cotes Polymarket des matchs NBA et Ligue des champions affichés par le tableau de bord
// et les écrit dans polymarket.json (lu par index.html). Lancé toutes les 30 min par GitHub Actions.
// Polymarket n'autorise pas les appels depuis un navigateur : on passe donc par ce script côté serveur.
'use strict';
var fs = require('fs');

var GAMMA = 'https://gamma-api.polymarket.com';
var ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
var SORTIE = 'polymarket.json';
var FRAICHEUR_MAX = 5 * 3600000; // on réécrit le fichier au moins toutes les 5 h même si rien ne change

function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

async function jget(url, essais) {
  essais = essais || 3;
  var derniere;
  for (var i = 0; i < essais; i++) {
    try {
      var r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (ecran-ipad)', 'Accept': 'application/json' } });
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return await r.json();
    } catch (e) { derniere = e; await pause(1500 * (i + 1)); }
  }
  throw new Error(url + ' : ' + derniere.message);
}

/* ---------- noms d'équipes ---------- */
var STOP = ['fc', 'cf', 'afc', 'sc', 'ac', 'as', 'sk', 'fk', 'the', 'de', 'club', 'calcio', 'bk', 'if', 'nk', 'ssc', 'rc', 'sv', 'fb', 'ud', 'cd'];
var ALIAS = { internazionale: 'inter', milano: 'milan', munchen: 'munich', munich: 'munich', man: 'manchester', psg: 'paris', atletico: 'atletico', koln: 'cologne', '76ers': 'sixers' };
function normaliser(s) {
  return String(s || '').toLowerCase()
    .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ł/g, 'l').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
function jetons(s) {
  var t = normaliser(s).split(' '), out = [];
  for (var i = 0; i < t.length; i++) { if (t[i] && STOP.indexOf(t[i]) < 0) { out.push(ALIAS[t[i]] || t[i]); } }
  return out;
}
function ressemblance(a, b) {
  var A = jetons(a), B = jetons(b);
  if (!A.length || !B.length) { return 0; }
  var n = 0; for (var i = 0; i < A.length; i++) { if (B.indexOf(A[i]) >= 0) { n++; } }
  return n / Math.min(A.length, B.length);
}
function meilleur(etiquette, noms) {
  var m = 0; for (var i = 0; i < noms.length; i++) { var s = ressemblance(etiquette, noms[i]); if (s > m) { m = s; } }
  return m;
}

/* ---------- Polymarket ---------- */
function tableau(v) {
  if (Array.isArray(v)) { return v; }
  if (typeof v === 'string') { try { var j = JSON.parse(v); return Array.isArray(j) ? j : []; } catch (e) { return []; } }
  return [];
}
// Renvoie [{ etiquette, prob }] pour les marchés « vainqueur du match » d'un évènement Polymarket.
function lireEvenement(ev) {
  var marches = ev.markets || [], i, k, res = [];
  var typé = marches.some(function (m) { return m.sportsMarketType; });
  for (i = 0; i < marches.length; i++) {
    var m = marches[i];
    if (typé && m.sportsMarketType !== 'moneyline') { continue; }
    var sorties = tableau(m.outcomes), prix = tableau(m.outcomePrices).map(Number);
    if (sorties.length < 2 || prix.length !== sorties.length) { continue; }
    if (/^yes$/i.test(sorties[0])) { res.push({ etiquette: m.groupItemTitle || m.question || '', prob: prix[0] }); }
    else { for (k = 0; k < sorties.length; k++) { res.push({ etiquette: sorties[k], prob: prix[k] }); } }
    if (!typé) { break; }
  }
  return res;
}
async function evenementsTag(tag) {
  var tout = [];
  for (var p = 0; p < 10; p++) {
    var page = await jget(GAMMA + '/events?tag_slug=' + tag + '&active=true&closed=false&limit=100&offset=' + (p * 100));
    if (!Array.isArray(page)) { break; }
    tout = tout.concat(page);
    if (page.length < 100) { break; }
  }
  return tout;
}
function dateDuSlug(slug) { var m = /(\d{4}-\d{2}-\d{2})$/.exec(slug || ''); return m ? m[1] : null; }

/* ---------- ESPN (mêmes matchs que la page) ---------- */
function p2(n) { return (n < 10 ? '0' : '') + n; }
function jourUS(d) { var u = new Date(d.getTime() - 6 * 3600000); return '' + u.getUTCFullYear() + p2(u.getUTCMonth() + 1) + p2(u.getUTCDate()); }
function isoJour(d, decalageH) { var u = new Date(d.getTime() + (decalageH || 0) * 3600000); return u.getUTCFullYear() + '-' + p2(u.getUTCMonth() + 1) + '-' + p2(u.getUTCDate()); }
function lireESPN(ev, lig) {
  var c = ev.competitions && ev.competitions[0]; if (!c) { return null; }
  var h = null, a = null;
  c.competitors.forEach(function (x) { if (x.homeAway === 'home') { h = x; } else { a = x; } });
  if (!h || !a) { return null; }
  return { id: lig + '-' + ev.id, lig: lig, date: new Date(ev.date), etat: c.status.type.state,
    dom: [h.team.displayName, h.team.shortDisplayName, h.team.location].filter(Boolean),
    ext: [a.team.displayName, a.team.shortDisplayName, a.team.location].filter(Boolean) };
}
async function matchsESPN() {
  var maintenant = new Date(), out = [], i;
  for (i = 0; i < 4; i++) {
    var r = await jget(ESPN + 'basketball/nba/scoreboard?dates=' + jourUS(new Date(maintenant.getTime() + i * 86400000)));
    (r.events || []).forEach(function (ev) { var m = lireESPN(ev, 'nba'); if (m) { out.push(m); } });
  }
  for (i = 0; i < 42; i++) {
    var j = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + i);
    if (j.getDay() !== 2 && j.getDay() !== 3) { continue; }
    try {
      var u = await jget(ESPN + 'soccer/uefa.champions/scoreboard?dates=' + j.getFullYear() + p2(j.getMonth() + 1) + p2(j.getDate()), 2);
      (u.events || []).forEach(function (ev) { var m = lireESPN(ev, 'ucl'); if (m) { out.push(m); } });
    } catch (e) { console.log('ESPN UCL ignoré : ' + e.message); }
  }
  return out;
}

/* ---------- rapprochement ---------- */
var SEUIL = 0.6;
function ecartJours(jourIso, d) {
  var a = Date.parse(jourIso + 'T12:00:00Z'), b = Date.parse(isoJour(d, 0) + 'T12:00:00Z');
  return Math.abs(a - b) / 86400000;
}
function rapprocher(m, evenements) {
  for (var i = 0; i < evenements.length; i++) {
    var e = evenements[i];
    if (ecartJours(e.jour, m.date) > 1) { continue; }
    var sd = -1, se = -1, ld = null, le = null, ln = null;
    for (var k = 0; k < e.lignes.length; k++) {
      var l = e.lignes[k], et = normaliser(l.etiquette);
      if (/\b(draw|nul|tie)\b/.test(et)) { ln = l; continue; }
      var d = meilleur(l.etiquette, m.dom), x = meilleur(l.etiquette, m.ext);
      if (d >= SEUIL && d > sd && d >= x) { sd = d; ld = l; }
      if (x >= SEUIL && x > se && x > d) { se = x; le = l; }
    }
    if (ld && le && ld !== le) {
      var res = { '1': ld.prob, '2': le.prob, s: e.slug };
      if (ln) { res.N = ln.prob; }
      return res;
    }
  }
  return null;
}
function arrondir(x) { return Math.round(x * 10000) / 10000; }

async function principal() {
  var espn = await matchsESPN();
  console.log('Matchs ESPN : ' + espn.length + ' (' + espn.filter(function (m) { return m.lig === 'nba'; }).length + ' NBA)');

  var brut = await evenementsTag('nba'), ucl = [];
  var tagsUcl = ['ucl', 'champions-league', 'uefa-champions-league'], diagTags = {};
  for (var t = 0; t < tagsUcl.length; t++) {
    try { var lot = await evenementsTag(tagsUcl[t]); diagTags[tagsUcl[t]] = lot.length; ucl = ucl.concat(lot); }
    catch (e) { diagTags[tagsUcl[t]] = 'erreur ' + e.message.slice(-40); console.log('Tag ' + tagsUcl[t] + ' ignoré : ' + e.message); }
  }
  var vus = {}, evenements = [], slugsUcl = [];
  brut.concat(ucl).forEach(function (ev) {
    var slug = ev.slug || '';
    if (/^ucl-/.test(slug) && slugsUcl.length < 12 && slugsUcl.indexOf(slug) < 0) { slugsUcl.push(slug); }
    if (vus[slug] || !/^(nba|ucl)-/.test(slug) || !dateDuSlug(slug)) { return; }
    vus[slug] = 1;
    var lignes = lireEvenement(ev).filter(function (l) { return isFinite(l.prob); });
    if (lignes.length >= 2) { evenements.push({ slug: slug, jour: dateDuSlug(slug), lignes: lignes }); }
  });
  console.log('Évènements Polymarket (matchs) : ' + evenements.length);
  if (!evenements.length) { throw new Error('Aucun évènement de match trouvé côté Polymarket : format changé ?'); }

  var sortie = {}, trouves = 0;
  espn.forEach(function (m) {
    if (m.etat !== 'pre') { return; }
    var r = rapprocher(m, evenements);
    if (r) { sortie[m.id] = { '1': arrondir(r['1']), '2': arrondir(r['2']), s: r.s }; if (r.N !== undefined) { sortie[m.id].N = arrondir(r.N); } trouves++; }
    else if (m.date - new Date() < 3 * 86400000) { console.log('Sans cote Polymarket : ' + m.id + ' ' + m.dom[0] + ' - ' + m.ext[0]); }
  });
  console.log('Matchs avec cote Polymarket : ' + trouves);

  var ancien = null; try { ancien = JSON.parse(fs.readFileSync(SORTIE, 'utf8')); } catch (e) { /* premier passage */ }
  var maintenant = new Date().getTime();
  if (ancien && ancien.matchs && JSON.stringify(ancien.matchs) === JSON.stringify(sortie) && maintenant - ancien.maj < FRAICHEUR_MAX) {
    console.log('Rien de changé, fichier laissé tel quel.'); return;
  }
  var diag = { nbaEvts: brut.length, tags: diagTags, evenements: evenements.length, slugsUcl: slugsUcl };
  fs.writeFileSync(SORTIE, JSON.stringify({ maj: maintenant, matchs: sortie, diag: diag }) + '\n');
  console.log('polymarket.json écrit.');
}

module.exports = { normaliser: normaliser, ressemblance: ressemblance, lireEvenement: lireEvenement, rapprocher: rapprocher, dateDuSlug: dateDuSlug };
if (require.main === module) { principal().catch(function (e) { console.error(e); process.exit(1); }); }
