/* Bouton de la lampe de l'entree (ES5, iOS 12).
   Les ordres sont signes avec une cle saisie sur chaque appareil : elle reste dans
   localStorage et n'est jamais dans le code publie. Le relais tourne sur le PC. */
var Prise = (function () {
'use strict';
var SERVEUR = 'https://ntfy.sh';
var DELAI = 12000;                 // attente maximale d'une reponse du PC
var RAFRAICHIR = 30 * 60000;       // ntfy limite le nombre de messages par jour
var VALIDITE = 90;

/* ---------- SHA-256 et HMAC (textes ASCII uniquement) ---------- */
var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
function rot(x, n) { return (x >>> n) | (x << (32 - n)); }
function sha256(o) {               // tableau d'octets -> tableau de 32 octets
  var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  var m = o.slice(), bits = o.length * 8, i, j, w = [], v, t1, t2, s = [];
  m.push(0x80);
  while (m.length % 64 !== 56) { m.push(0); }
  for (i = 7; i >= 0; i--) { m.push(i > 3 ? 0 : (bits >>> (i * 8)) & 255); }
  for (i = 0; i < m.length; i += 64) {
    for (j = 0; j < 64; j++) {
      if (j < 16) { w[j] = (m[i + 4 * j] << 24) | (m[i + 4 * j + 1] << 16) | (m[i + 4 * j + 2] << 8) | m[i + 4 * j + 3]; }
      else { w[j] = (w[j - 16] + (rot(w[j - 15], 7) ^ rot(w[j - 15], 18) ^ (w[j - 15] >>> 3)) + w[j - 7] + (rot(w[j - 2], 17) ^ rot(w[j - 2], 19) ^ (w[j - 2] >>> 10))) | 0; }
    }
    v = H.slice();
    for (j = 0; j < 64; j++) {
      t1 = (v[7] + (rot(v[4], 6) ^ rot(v[4], 11) ^ rot(v[4], 25)) + ((v[4] & v[5]) ^ (~v[4] & v[6])) + K[j] + w[j]) | 0;
      t2 = ((rot(v[0], 2) ^ rot(v[0], 13) ^ rot(v[0], 22)) + ((v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]))) | 0;
      v = [(t1 + t2) | 0, v[0], v[1], v[2], (v[3] + t1) | 0, v[4], v[5], v[6]];
    }
    for (j = 0; j < 8; j++) { H[j] = (H[j] + v[j]) | 0; }
  }
  for (i = 0; i < 8; i++) { s.push((H[i] >>> 24) & 255, (H[i] >>> 16) & 255, (H[i] >>> 8) & 255, H[i] & 255); }
  return s;
}
function octets(t) { var r = [], i; for (i = 0; i < t.length; i++) { r.push(t.charCodeAt(i) & 255); } return r; }
function signer(cle, texte) {
  var k = octets(cle), int_ = [], ext = [], i;
  if (k.length > 64) { k = sha256(k); }
  for (i = 0; i < 64; i++) { int_.push((k[i] || 0) ^ 0x36); ext.push((k[i] || 0) ^ 0x5c); }
  return sha256(ext.concat(sha256(int_.concat(octets(texte))))).map(function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
}

/* ---------- ETAT ---------- */
var etat = { allumee: null };      // null = inconnu : la scene garde alors son comportement simule
var cle = '', flux = null, attente = null, minuteur = null, dernierT = 0, bouton;
try { cle = localStorage.getItem('appart-cle-prise') || ''; } catch (e) {}

function sujet(nom) { return 'ma-' + signer(cle, 'sujet:' + nom).slice(0, 32); }
function afficher(texte) {
  bouton.textContent = texte;
  bouton.className = etat.allumee === true ? 'on' : '';
}
function resume(watts) {
  if (etat.allumee === null) { return 'Entrée : état inconnu'; }
  if (!etat.allumee) { return 'Entrée : éteinte'; }
  return 'Entrée : allumée' + (typeof watts === 'number' && watts >= 0.5 ? ' · ' + Math.round(watts) + ' W' : '');
}
function finAttente() { attente = null; clearTimeout(minuteur); }
function echec(texte) { finAttente(); etat.allumee = null; afficher(texte); }

function recevoir(message) {
  var m, c;
  try {
    m = JSON.parse(message);
    if (signer(cle, 'etat:' + m.d) !== m.s) { return; }
    c = JSON.parse(m.d);
  } catch (e) { return; }
  var reponse = !!attente && c.n === attente;
  if (!reponse && (Math.abs(Date.now() / 1000 - c.t) > VALIDITE || c.t < dernierT)) { return; }
  // pendant l'attente d'un ordre, les autres messages sont ignores
  if (attente && !reponse) { return; }
  dernierT = c.t;
  if (reponse) { finAttente(); }
  if (c.erreur) { echec('Entrée : prise injoignable'); return; }
  etat.allumee = !!c.allumee;
  afficher(resume(c.watts));
}

function envoyer(action) {
  var n = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  var d = JSON.stringify({ a: action, t: Math.floor(Date.now() / 1000), n: n });
  attente = n;
  clearTimeout(minuteur);
  minuteur = setTimeout(function () { echec('Entrée : pas de réponse du PC'); }, DELAI);
  var x = new XMLHttpRequest();
  x.open('POST', SERVEUR + '/' + sujet('ordres'), true);
  x.onload = function () { if (x.status >= 300 && attente === n) { echec(x.status === 429 ? 'Entrée : limite ntfy atteinte' : 'Entrée : envoi refusé'); } };
  x.onerror = function () { if (attente === n) { echec('Entrée : pas de réseau'); } };
  x.send(JSON.stringify({ d: d, s: signer(cle, 'ordre:' + d) }));
}

function fermer() { if (flux) { flux.close(); flux = null; } }
/* ouvre l'ecoute des reponses, puis demande l'etat une fois la connexion etablie */
function connecter() {
  fermer();
  if (!cle) { etat.allumee = null; afficher('Entrée : configurer'); return; }
  afficher('Entrée : …');
  var demande = false;
  flux = new EventSource(SERVEUR + '/' + sujet('etat') + '/sse');
  flux.onopen = function () { if (!demande) { demande = true; envoyer('etat'); } };
  flux.onmessage = function (e) { try { var ev = JSON.parse(e.data); if (ev.event === 'message') { recevoir(ev.message); } } catch (err) {} };
  clearTimeout(minuteur);
  minuteur = setTimeout(function () { echec('Entrée : pas de réseau'); }, DELAI);
}

function configurer() {
  var v = window.prompt('Clé de la prise (affichée par le PC). Laisser vide pour retirer la clé de cet appareil.', '');
  if (v === null) { return; }
  v = v.replace(/\s/g, '').toLowerCase();
  if (v && !/^[a-z2-9]{26}$/.test(v)) { window.alert('Clé non reconnue : elle compte 26 caractères.'); return; }
  cle = v; dernierT = 0; finAttente();
  try { localStorage.setItem('appart-cle-prise', cle); } catch (e) {}
  connecter();
}

function demarrer(el) {
  bouton = el;
  var appui = null, long_ = false;
  // appui court : allumer / eteindre ; appui long (1,5 s) : changer la cle
  function debut() { long_ = false; appui = setTimeout(function () { long_ = true; configurer(); }, 1500); }
  function fin() { clearTimeout(appui); }
  el.addEventListener('touchstart', debut, false);
  el.addEventListener('touchend', fin, false);
  el.addEventListener('touchcancel', fin, false);
  el.addEventListener('mousedown', debut, false);
  el.addEventListener('mouseup', fin, false);
  el.addEventListener('mouseleave', fin, false);
  el.onclick = function () {
    if (long_) { long_ = false; return; }
    if (!cle) { configurer(); return; }
    if (attente) { return; }
    if (etat.allumee === null) { connecter(); return; }   // etat inconnu : on le relit avant d'agir
    var action = etat.allumee ? 'off' : 'on';
    afficher(action === 'on' ? 'Entrée : allumage…' : 'Entrée : extinction…');
    envoyer(action);
  };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { fermer(); finAttente(); }
    else { etat.allumee = null; connecter(); }
  }, false);
  setInterval(function () { if (cle && !attente && !document.hidden) { envoyer('etat'); } }, RAFRAICHIR);
  connecter();
}

return { etat: etat, demarrer: demarrer };
})();
