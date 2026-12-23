/* Écrire à Claude : dessin au doigt, dépôt en ligne, réponses relues toutes les 20 s (ES5 / iOS 12)
   Dépôt textdb.dev, clés dérivées d'un code propre à l'iPad (jamais dans le dépôt GitHub) :
     ecran-dessin-<code>-d<N>  {n, le, image}         un dessin (JPEG en data URL)
     ecran-dessin-<code>-etat  {dernier, le}          numéro du dernier dessin envoyé
     ecran-dessin-<code>-rep   {reponses: [{n, texte}]}  écrit par Claude */
(function () {
  'use strict';
  var BASE = 'https://textdb.dev/api/data/ecran-dessin-', PAPIER = '#fbf5ea', GARDES = 20;
  var $ = function (i) { return document.getElementById(i); };
  var toile = $('toile'), g = toile.getContext('2d'), L = 0, H = 0;
  var traits = [], trait = null, doigt = null, couleur = '#2a2320', gomme = false, envoi = false;

  function lire(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } }
  function garder(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  // Code au hasard, sans lettres ambiguës, créé une seule fois
  var code = lire('dessin-code', '');
  if (!code) {
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789', alea = new Uint8Array(12), i;
    window.crypto.getRandomValues(alea);
    for (i = 0; i < 12; i++) { code += abc.charAt(alea[i] % abc.length); }
    garder('dessin-code', code);
  }
  var fil = lire('dessin-fil', []); // [{n, le, mini, texte}]
  var suivant = lire('dessin-suivant', 1);

  /* --- Dessin --- */
  function tracer(c, t) {
    var p = t.p, k;
    c.strokeStyle = c.fillStyle = t.c; c.lineWidth = t.l; c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    if (p.length === 1) { c.arc(p[0][0], p[0][1], t.l / 2, 0, 7); c.fill(); return; }
    c.moveTo(p[0][0], p[0][1]);
    for (k = 1; k < p.length - 1; k++) { c.quadraticCurveTo(p[k][0], p[k][1], (p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2); }
    c.lineTo(p[k][0], p[k][1]); c.stroke();
  }
  function redessiner() {
    var k; g.fillStyle = PAPIER; g.fillRect(0, 0, L, H);
    for (k = 0; k < traits.length; k++) { tracer(g, traits[k]); }
    boutons();
  }
  function boutons() {
    $('invite').style.display = traits.length ? 'none' : '';
    $('envoyer').disabled = envoi || !traits.length;
    $('gomme').className = gomme ? 'outil actif' : 'outil';
    var e = document.querySelectorAll('.encre'), k;
    for (k = 0; k < e.length; k++) { e[k].className = !gomme && e[k].getAttribute('data-c') === couleur ? 'encre actif' : 'encre'; }
  }
  function taille() {
    var r = toile.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    L = r.width; H = r.height; toile.width = Math.round(L * d); toile.height = Math.round(H * d);
    g.setTransform(d, 0, 0, d, 0, 0); redessiner();
  }
  function point(e) { var r = toile.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10]; }
  function debut(e) {
    if (envoi) { return; }
    trait = { c: gomme ? PAPIER : couleur, l: gomme ? 34 : 4, p: [point(e)] };
    traits.push(trait); tracer(g, trait); boutons();
  }
  function suite(e) {
    if (!trait) { return; }
    var p = point(e), q = trait.p, n;
    q.push(p); n = q.length;
    // Seule la fin du trait est redessinée
    tracer(g, { c: trait.c, l: trait.l, p: q.slice(Math.max(0, n - 4)) });
  }
  function fin() { if (trait) { trait = null; redessiner(); } }
  function leDoigt(liste) { for (var k = 0; k < liste.length; k++) { if (liste[k].identifier === doigt) { return liste[k]; } } return null; }
  var actif = { passive: false };
  toile.addEventListener('touchstart', function (e) { e.preventDefault(); if (doigt === null) { doigt = e.changedTouches[0].identifier; debut(e.changedTouches[0]); } }, actif);
  toile.addEventListener('touchmove', function (e) { e.preventDefault(); var t = leDoigt(e.changedTouches); if (t) { suite(t); } }, actif);
  function lever(e) { if (leDoigt(e.changedTouches)) { doigt = null; fin(); } }
  toile.addEventListener('touchend', lever); toile.addEventListener('touchcancel', lever);
  toile.addEventListener('mousedown', debut); window.addEventListener('mousemove', suite); window.addEventListener('mouseup', fin);

  [].forEach.call(document.querySelectorAll('.encre'), function (b) { b.onclick = function () { couleur = b.getAttribute('data-c'); gomme = false; boutons(); }; });
  $('gomme').onclick = function () { gomme = !gomme; boutons(); };
  $('annuler').onclick = function () { if (!envoi) { traits.pop(); redessiner(); } };
  $('effacer').onclick = function () { if (!envoi) { traits = []; redessiner(); } };
  $('retour').onclick = function () { window.location.href = '../'; };

  /* Image envoyée : cadrée sur les traits, 1400 px au plus */
  function image(cote, qualite) {
    var x0 = L, y0 = H, x1 = 0, y1 = 0, c = document.createElement('canvas'), k, e;
    traits.forEach(function (t) {
      if (t.c === PAPIER) { return; }
      t.p.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    });
    if (x1 < x0) { return null; }
    x0 -= 24; y0 -= 24; x1 += 24; y1 += 24;
    e = Math.min(2, cote / Math.max(x1 - x0, y1 - y0));
    c.width = Math.round((x1 - x0) * e); c.height = Math.round((y1 - y0) * e);
    k = c.getContext('2d'); k.fillStyle = PAPIER; k.fillRect(0, 0, c.width, c.height);
    k.setTransform(e, 0, 0, e, -x0 * e, -y0 * e);
    traits.forEach(function (t) { tracer(k, t); });
    return c.toDataURL('image/jpeg', qualite);
  }

  /* --- Échanges --- */
  function dire(t, erreur) { $('etat').textContent = t || 'Code de cet iPad : ' + code; $('etat').className = erreur ? 'erreur' : ''; }
  function requete(methode, cle, corps, ok, ko) {
    var x = new XMLHttpRequest();
    x.open(methode, BASE + code + '-' + cle + (methode === 'GET' ? '?_=' + Date.now() : '')); x.timeout = 30000;
    if (corps) { x.setRequestHeader('Content-Type', 'text/plain'); }
    x.onload = function () { if (x.status >= 200 && x.status < 300) { ok(x.responseText); } else { ko(); } };
    x.onerror = x.ontimeout = ko; x.send(corps || null);
  }
  $('envoyer').onclick = function () {
    var img = image(1400, 0.75), mini, n = suivant, le = Date.now();
    if (envoi) { return; }
    if (!img) { dire('La page est vide.', true); return; }
    mini = image(300, 0.6); envoi = true; boutons(); dire('Envoi…');
    // Le dessin reste sur la page tant que l'envoi n'est pas confirmé
    var rate = function () { envoi = false; boutons(); dire('Envoi impossible, réessaie. Ton dessin est toujours là.', true); };
    requete('POST', 'd' + n, JSON.stringify({ n: n, le: le, image: img }), function () {
      requete('POST', 'etat', JSON.stringify({ dernier: n, le: le }), function () {
        suivant = n + 1; garder('dessin-suivant', suivant);
        fil.push({ n: n, le: le, mini: mini, texte: '' }); fil = fil.slice(-GARDES); garder('dessin-fil', fil);
        envoi = false; traits = []; redessiner(); afficher(); dire('');
      }, rate);
    }, rate);
  };
  function heure(t) { var d = new Date(t), m = d.getMinutes(); return d.getDate() + '/' + (d.getMonth() + 1) + ' à ' + d.getHours() + ' h ' + (m < 10 ? '0' : '') + m; }
  function afficher() {
    var z = $('fil'), k, b, i, p, s; z.innerHTML = '';
    if (!fil.length) { p = document.createElement('div'); p.className = 'rien'; p.textContent = 'Tes dessins et mes réponses s’afficheront ici.'; z.appendChild(p); }
    for (k = 0; k < fil.length; k++) {
      b = document.createElement('div'); b.className = 'echange';
      i = document.createElement('img'); i.src = fil[k].mini; i.alt = 'Dessin ' + fil[k].n; b.appendChild(i);
      if (fil[k].texte) { p = document.createElement('p'); p.textContent = fil[k].texte; b.appendChild(p); }
      s = document.createElement('small'); s.textContent = heure(fil[k].le) + (fil[k].texte ? '' : ' · en attente de réponse'); b.appendChild(s);
      z.appendChild(b);
    }
    z.scrollTop = z.scrollHeight;
  }
  function relever() {
    if (document.hidden || envoi || !fil.some(function (f) { return !f.texte; })) { return; }
    requete('GET', 'rep', null, function (t) {
      var d = null, neuf = false; try { d = JSON.parse(t); } catch (e) {}
      if (!d || !d.reponses) { return; }
      d.reponses.forEach(function (r) { fil.forEach(function (f) { if (f.n === r.n && !f.texte && r.texte) { f.texte = String(r.texte); neuf = true; } }); });
      if (neuf) { garder('dessin-fil', fil); afficher(); }
    }, function () {});
  }
  window.addEventListener('resize', taille);
  document.addEventListener('visibilitychange', relever);
  setInterval(relever, 20000);
  taille(); afficher(); dire(''); relever();
})();
