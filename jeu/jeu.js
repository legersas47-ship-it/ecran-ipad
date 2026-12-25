/* Console Game Boy Advance : mGBA compilé pour iOS 12 (gba.js, gba.wasm) et commandes tactiles. ES5. */
(function () {
  function $(id) { return document.getElementById(id); }
  function voir(id, oui) { var c = $(id).className.replace(/ ?cache/, ''); $(id).className = oui ? c : c + ' cache'; }
  var minuteur = null;
  function info(t) { $('info').textContent = t; voir('info', true); clearTimeout(minuteur); minuteur = setTimeout(function () { voir('info', false); }, 5000); }

  /* ---------------- Stockage sur l'iPad (IndexedDB) ----------------
     jeux : la liste (nom, date) ; donnees : rom:id, sav:id (sauvegarde du jeu), etat:id (reprise instantanée) */
  var base = null;
  function ouvrirBase(ok) {
    var d = indexedDB.open('jeux-gba', 1);
    d.onupgradeneeded = function () { d.result.createObjectStore('jeux', { keyPath: 'id' }); d.result.createObjectStore('donnees'); };
    d.onsuccess = function () { base = d.result; ok(); };
    d.onerror = function () { info('Le stockage de l\'iPad est indisponible.'); };
  }
  // travail(jeux, donnees) prépare les demandes ; fin(erreur) arrive quand tout est écrit
  function ecrireBase(travail, fin) {
    var t = base.transaction(['jeux', 'donnees'], 'readwrite');
    t.oncomplete = function () { if (fin) { fin(null); } };
    t.onabort = function () { if (fin) { fin(t.error || true); } };
    travail(t.objectStore('jeux'), t.objectStore('donnees'));
  }
  function lireDonnees(cles, ok) {
    var t = base.transaction('donnees', 'readonly'), s = t.objectStore('donnees'), r = {};
    cles.forEach(function (c) { var q = s.get(c); q.onsuccess = function () { r[c] = q.result; }; });
    t.oncomplete = function () { ok(r); };
  }
  function lireJeux(ok) {
    var l = [], q = base.transaction('jeux', 'readonly').objectStore('jeux').openCursor();
    q.onsuccess = function () {
      if (q.result) { l.push(q.result.value); q.result['continue'](); return; }
      l.sort(function (a, b) { return b.quand - a.quand; }); ok(l);
    };
  }

  /* ---------------- Copies de secours en ligne ----------------
     À chaque sauvegarde dans le jeu, une copie part sur textdb.dev. Adresse fixe, sans code (choix de Simon) :
     un iPad vidé retrouve la partie tout seul dès que le jeu est remis.
     Trois emplacements, un par jour à tour de rôle : une mauvaise sauvegarde n'écrase pas celles des jours d'avant.
     Seule la sauvegarde part (128 Ko), jamais le jeu. */
  var EN_LIGNE = 'https://textdb.dev/api/data/gba-847279a66174f2fac31f4647-', JOURS = 3;
  function lireLocal(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function noterLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function adresse(cle, place) { return EN_LIGNE + cle + '-' + place; }
  function enTexte(b) { var v = new Uint8Array(b), t = '', i; for (i = 0; i < v.length; i += 8192) { t += String.fromCharCode.apply(null, v.subarray(i, i + 8192)); } return btoa(t); }
  function enOctets(t) { var b = atob(t), v = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) { v[i] = b.charCodeAt(i); } return v.buffer; }
  function vierge(b) { var v = new Uint8Array(b), i; for (i = 0; i < v.length; i++) { if (v[i] !== 255 && v[i] !== 0) { return false; } } return true; }
  var envoi = false;
  function envoyer(s) {   // s : la sauvegarde ; ne fait rien si cette version est déjà en ligne
    if (envoi || !s || !jeu || vierge(s)) { return; }
    var j = jeu, h = String(resume(s)), t = new Date().getTime();
    if (lireLocal('jeux-gba-envoye-' + j.cle) === h) { return; }
    envoi = true;
    fetch(adresse(j.cle, Math.floor(t / 864e5) % JOURS), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ v: 1, quand: t, sav: enTexte(s) }) })
      .then(function (r) { envoi = false; if (r.ok) { noterLocal('jeux-gba-envoye-' + j.cle, h); } })['catch'](function () { envoi = false; });
  }
  // ok(copies, rate) : copies en ligne de ce jeu, la plus récente d'abord ; rate = au moins une lecture a échoué
  function chercherCopies(cle, ok) {
    var reste = JOURS, l = [], rate = false, i, delai = setTimeout(function () { rate = true; reste = 0; ok(l, rate); }, 12000);
    function fini() { if (reste && !--reste) { clearTimeout(delai); l.sort(function (a, b) { return b.quand - a.quand; }); ok(l, rate); } }
    for (i = 0; i < JOURS; i++) {
      fetch(adresse(cle, i) + '?_=' + new Date().getTime(), { cache: 'no-store' }).then(function (r) { if (r.status === 404) { return ''; } if (!r.ok) { throw 0; } return r.text(); })
        .then(function (t) { var c = null; try { c = JSON.parse(t); c.sav = enOctets(c.sav); } catch (e) { c = null; } if (c && c.v === 1) { l.push(c); } fini(); }, function () { rate = true; fini(); });
    }
  }
  function dateCopie(c) { var d = new Date(c.quand); return d.toLocaleDateString('fr-FR') + ' à ' + d.getHours() + ' h ' + ('0' + d.getMinutes()).slice(-2); }
  function montrerCopies(j) {
    var z = $('copies-liste'); voir('copies', true); $('copies-nom').textContent = j.nom; z.textContent = 'Recherche…';
    chercherCopies(j.cle, function (l, rate) {
      z.innerHTML = ''; if (!l.length) { z.textContent = rate ? 'Pas de connexion, réessaie.' : 'Aucune copie en ligne pour ce jeu.'; }
      l.forEach(function (c) {
        var b = document.createElement('button'), nom = 'Copie du ' + dateCopie(c);
        b.type = 'button'; b.className = 'copie'; b.textContent = nom;
        b.onclick = function () {
          if (b.textContent === nom) { b.textContent = 'Remplacer la partie de l\'iPad par cette copie ?'; setTimeout(function () { b.textContent = nom; }, 5000); return; }
          ecrireBase(function (jx, dn) { dn.put(c.sav, 'sav:' + j.id); dn['delete']('etat:' + j.id); }, function (e) { info(e ? 'La copie n\'a pas pu être enregistrée.' : 'Partie récupérée. Lance le jeu et choisis « Continue ».'); if (!e) { voir('copies', false); } });
        };
        z.appendChild(b);
      });
    });
  }
  $('copies-fermer').onclick = function () { voir('copies', false); };

  /* ---------------- Liste des jeux ---------------- */
  function dessinerChoix() {
    lireJeux(function (l) {
      var z = $('jeux'); z.innerHTML = '';
      l.forEach(function (j) {
        var d = document.createElement('div'), b = document.createElement('button'), k = document.createElement('button'), o = document.createElement('button');
        d.className = 'ligne'; b.className = 'nom'; b.type = o.type = 'button'; b.textContent = j.nom; b.onclick = function () { lancer(j); };
        k.type = 'button'; k.className = 'oter'; k.textContent = 'Copies'; k.onclick = function () { montrerCopies(j); };
        o.className = 'oter'; o.textContent = 'Supprimer';
        o.onclick = function () {
          if (o.textContent === 'Supprimer') { o.textContent = 'Jeu et sauvegarde ?'; setTimeout(function () { o.textContent = 'Supprimer'; }, 4000); return; }
          ecrireBase(function (jx, dn) { jx['delete'](j.id); ['rom:', 'sav:', 'etat:'].forEach(function (p) { dn['delete'](p + j.id); }); }, dessinerChoix);
        };
        d.appendChild(b); d.appendChild(k); d.appendChild(o); z.appendChild(d);
      });
    });
  }
  function lireFichier(f, ok) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { info('Fichier illisible.'); }; r.readAsArrayBuffer(f); }
  $('fichier').onchange = function () {
    var f = this.files[0], champ = this; if (!f) { return; }
    if (/\.(sav|srm)$/i.test(f.name)) {
      lireJeux(function (l) {
        var j = l[0]; champ.value = '';
        if (!j) { info('Ajoute d\'abord le jeu, puis sa sauvegarde.'); return; }
        lireFichier(f, function (o) {
          // l'ancienne reprise instantanée ne correspond plus : on repart de la sauvegarde importée
          ecrireBase(function (jx, dn) { dn.put(o, 'sav:' + j.id); dn['delete']('etat:' + j.id); }, function (e) { info(e ? 'La sauvegarde n\'a pas pu être enregistrée.' : 'Sauvegarde ajoutée à « ' + j.nom + ' ».'); });
        });
      });
      return;
    }
    if (!/\.(gba|gbc|gb)$/i.test(f.name) || f.size > 33554432) { champ.value = ''; info('Il faut un fichier .gba, .gbc, .gb ou .sav (pas de .zip).'); return; }
    lireFichier(f, function (o) {
      champ.value = '';
      var j = { cle: (resume(o) >>> 0).toString(36), id: f.name + ':' + f.size, nom: f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' '), quand: new Date().getTime() };
      ecrireBase(function (jx, dn) { jx.put(j); dn.put(o, 'rom:' + j.id); }, function (e) { if (e) { info('Plus assez de place sur l\'iPad pour ce jeu.'); } dessinerChoix(); });
    });
  };

  /* ---------------- Partie ---------------- */
  var m = null, jeu = null, romP = 0, romN = 0, marche = false, vite = false, son = true, lance = false;
  var ctx = $('ecran').getContext('2d'), image = null, masque = 0, clavier = 0;
  function lancer(j) {
    if (lance) { return; }
    lance = true; ouvrirSon(); info('Chargement…');
    lireDonnees(['rom:' + j.id, 'sav:' + j.id, 'etat:' + j.id], function (d) {
      j.cle = (resume(d['rom:' + j.id]) >>> 0).toString(36);
      if (d['sav:' + j.id] || d['etat:' + j.id]) { demarrer(j, d); return; }
      info('Recherche d\'une partie en ligne…');   // rien sur l'iPad : première fois, ou stockage vidé
      chercherCopies(j.cle, function (l, rate) {
        if (rate && !l.length && !sansCopie) { sansCopie = true; lance = false; info('Impossible de vérifier si une partie existe en ligne. Réessaie, ou relance pour jouer sans.'); return; }
        if (l.length) { d['sav:' + j.id] = l[0].sav; }
        demarrer(j, d, l[0]);
      });
    });
  }
  var sansCopie = false;
  function demarrer(j, d, copie) {
    creerGBA().then(function (mod) {
      var rom = new Uint8Array(d['rom:' + j.id]), sav = d['sav:' + j.id], etat = d['etat:' + j.id], sp = 0, p;
      m = mod; jeu = j; romN = rom.length; romP = m._malloc(romN); m.HEAPU8.set(rom, romP);
      if (sav) { sp = m._malloc(sav.byteLength); m.HEAPU8.set(new Uint8Array(sav), sp); }
      if (!m._gba_ouvrir(romP, romN, sp, sav ? sav.byteLength : 0, audio ? audio.sampleRate : 44100)) { throw new Error('jeu'); }
      if (etat && etat.byteLength === m._gba_etat_taille()) { p = m._malloc(etat.byteLength); m.HEAPU8.set(new Uint8Array(etat), p); m._gba_etat_charger(p); m._free(p); }
      $('ecran').width = m._gba_largeur(); $('ecran').height = m._gba_hauteur(); image = ctx.createImageData($('ecran').width, $('ecran').height);
      empreinte = resume(copieSauvegarde()); j.quand = new Date().getTime(); ecrireBase(function (jx) { jx.put(j); });
      voir('m-att', ATTAQUES.connu(m.HEAPU8.subarray(romP, romP + romN)));
      voir('info', false); voir('choix', false); voir('partie', true); placer(); reprendre(); garder();
      if (copie) { info('Partie du ' + dateCopie(copie) + ' retrouvée. Choisis « Continue ».'); }
    })['catch'](function () { lance = false; info('Ce jeu ne démarre pas sur cet appareil.'); });
  }

  /* Le jeu tourne à 59,73 images par seconde. Si l'iPad ne suit pas, on calcule sans dessiner. */
  var IMAGE = 1000 / 59.7275, avant = 0, retard = 0, dernierAppui = 0;
  function tour(t) {
    if (!marche) { return; }
    requestAnimationFrame(tour);
    var fois = vite ? 3 : 1, n, i, px;
    retard += Math.min(t - avant, 100) * fois; avant = t;
    n = Math.floor(retard / IMAGE); if (!n) { return; }
    retard -= n * IMAGE;
    if (n > 4 * fois) { n = 4 * fois; }
    for (i = 0; i < n; i++) { m._gba_image(masque | clavier, i === n - 1 ? 1 : 0); }
    px = m._gba_pixels(); image.data.set(m.HEAPU8.subarray(px, px + image.data.length)); ctx.putImageData(image, 0, 0);
    recevoirSon();
    if (new Date().getTime() - dernierAppui > 5 * 60000) { pause(); info('En pause. Touche l\'écran pour reprendre.'); }
  }
  function reprendre() { dernierAppui = new Date().getTime(); if (marche || !m) { return; } marche = true; avant = performance.now(); retard = 0; if (audio && audio.resume) { audio.resume(); } requestAnimationFrame(tour); }
  function pause() { if (!marche) { return; } marche = false; plein = lu = 0; masque = clavier = 0; montrerTouches(); garder(); }

  /* ---------------- Sauvegardes ---------------- */
  var empreinte = 0;
  function copie(p, n) { return m.HEAPU8.slice(p, p + n).buffer; }
  function copieSauvegarde() { var n = m._gba_sauvegarde(); return n ? copie(m._gba_sauvegarde_ptr(), n) : null; }
  function resume(b) { if (!b) { return 0; } var v = new Uint32Array(b, 0, b.byteLength >> 2), h = 1, i; for (i = 0; i < v.length; i++) { h = (h * 31 + v[i]) | 0; } return h; }
  // La sauvegarde du jeu et la reprise instantanée partent ensemble, pour ne jamais se contredire
  function garder(fin) {
    if (!m) { if (fin) { fin(); } return; }
    var n = m._gba_etat_taille(), p = m._malloc(n), e, s = copieSauvegarde();
    m._gba_etat_lire(p); e = copie(p, n); m._free(p); empreinte = resume(s);
    ecrireBase(function (jx, dn) { dn.put(e, 'etat:' + jeu.id); if (s) { dn.put(s, 'sav:' + jeu.id); } }, function (err) { if (err) { info('Attention : la partie n\'a pas pu être enregistrée sur l\'iPad.'); } else { envoyer(s); } if (fin) { fin(); } });
  }
  setInterval(function () { if (marche && resume(copieSauvegarde()) !== empreinte) { garder(); } }, 3000);
  setInterval(function () { if (marche) { garder(); } }, 30000);

  /* ---------------- Son ---------------- */
  var audio = null, noeud = null, T = 16384, gauche = new Float32Array(T), droite = new Float32Array(T), plein = 0, lu = 0;
  function ouvrirSon() {
    var C = window.AudioContext || window.webkitAudioContext; if (audio || !C) { return; }
    audio = new C(); noeud = audio.createScriptProcessor(2048, 0, 2);
    noeud.onaudioprocess = function (e) {
      var g = e.outputBuffer.getChannelData(0), d = e.outputBuffer.getChannelData(1), i, k;
      for (i = 0; i < g.length; i++) { if (son && marche && lu < plein) { k = lu++ % T; g[i] = gauche[k]; d[i] = droite[k]; } else { g[i] = d[i] = 0; } }
    };
    noeud.connect(audio.destination); if (audio.resume) { audio.resume(); }
  }
  function recevoirSon() {
    var n = m._gba_lire_son(), p = m._gba_son() >> 1, h = m.HEAP16, i, k;
    if (!son || plein - lu > 8192) { if (!son) { plein = lu = 0; } return; }   // trop d'avance (mode accéléré) : on laisse tomber
    for (i = 0; i < n; i++) { k = plein++ % T; gauche[k] = h[p + 2 * i] / 32768; droite[k] = h[p + 2 * i + 1] / 32768; }
  }

  /* ---------------- Commandes tactiles ---------------- */
  var A = 1, B = 2, SELECT = 4, START = 8, DROITE = 16, GAUCHE = 32, HAUT = 64, BAS = 128, R = 256, L = 512, boutons = [], croix = { x: 0, y: 0 };
  [['L', L, 'gachette'], ['R', R, 'gachette'], ['A', A, 'rond'], ['B', B, 'rond'], ['SELECT', SELECT, 'barre'], ['START', START, 'barre'],
    ['▲', HAUT, 'fl'], ['▼', BAS, 'fl'], ['◀', GAUCHE, 'fl'], ['▶', DROITE, 'fl']].forEach(function (b) {
    var d = document.createElement('div'); d.className = 't ' + b[2]; d.textContent = b[0]; $('touches').appendChild(d);
    boutons.push({ d: d, bit: b[1], classe: 't ' + b[2], x: 0, y: 0, l: 0, h: 0, croix: b[2] === 'fl' });
  });
  function poser(bit, x, y) { boutons.forEach(function (b) { if (b.bit === bit) { b.l = b.d.offsetWidth; b.h = b.d.offsetHeight; b.x = x; b.y = y; b.d.style.left = (x - b.l / 2) + 'px'; b.d.style.top = (y - b.h / 2) + 'px'; } }); }
  function placer() {
    var l = $('partie').clientWidth, h = $('partie').clientHeight, e = $('ecran'), f = Math.min((l - 210) / e.width, (h - 210) / e.height), lx, hx, x0;
    f = Math.max(1, Math.floor(f * 2) / 2); lx = e.width * f; hx = e.height * f; x0 = (l - lx) / 2;
    e.style.width = lx + 'px'; e.style.height = hx + 'px'; e.style.left = x0 + 'px'; e.style.top = '10px';
    croix.x = 108; croix.y = h - 104;
    poser(HAUT, croix.x, croix.y - 64); poser(BAS, croix.x, croix.y + 64); poser(GAUCHE, croix.x - 64, croix.y); poser(DROITE, croix.x + 64, croix.y);
    poser(A, l - 62, h - 130); poser(B, l - 172, h - 76);
    poser(L, 58, hx - 30); poser(R, l - 58, hx - 30);
    poser(SELECT, l / 2 - 60, h - 40); poser(START, l / 2 + 60, h - 40);
  }
  function montrerTouches() { var t = masque | clavier; boutons.forEach(function (b) { b.d.className = b.classe + (t & b.bit ? ' on' : ''); }); }
  function toucher(points) {
    var r = $('partie').getBoundingClientRect(), v = 0, i, x, y, dx, dy;
    for (i = 0; i < points.length; i++) {
      x = points[i].clientX - r.left; y = points[i].clientY - r.top; dx = x - croix.x; dy = y - croix.y;
      if (Math.abs(dx) < 125 && Math.abs(dy) < 125) {   // la croix se prend d'un bloc, on peut y faire glisser le pouce
        if (Math.abs(dx) > 14 || Math.abs(dy) > 14) { if (Math.abs(dx) > Math.abs(dy)) { v |= dx > 0 ? DROITE : GAUCHE; } else { v |= dy > 0 ? BAS : HAUT; } }
        continue;
      }
      boutons.forEach(function (b) { if (!b.croix && Math.abs(x - b.x) < b.l / 2 + 8 && Math.abs(y - b.y) < b.h / 2 + 8) { v |= b.bit; } });
    }
    masque = v; montrerTouches();
  }
  function dansMenu(e) { return e.target.nodeType === 1 && $('menu').contains(e.target); }
  ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (t) {
    $('partie').addEventListener(t, function (e) {
      if (dansMenu(e)) { return; }
      e.preventDefault(); if (audio && audio.state !== 'running' && audio.resume) { audio.resume(); }
      reprendre(); toucher(e.touches);
    }, { passive: false });
  });
  var souris = false;
  $('partie').addEventListener('mousedown', function (e) { if (!dansMenu(e)) { souris = true; reprendre(); toucher([e]); } }, false);
  document.addEventListener('mousemove', function (e) { if (souris) { toucher([e]); } }, false);
  document.addEventListener('mouseup', function () { if (souris) { souris = false; toucher([]); } }, false);
  var CODES = { 88: A, 90: B, 87: B, 8: SELECT, 13: START, 39: DROITE, 37: GAUCHE, 38: HAUT, 40: BAS, 83: R, 65: L, 81: L };   // clavier Bluetooth ou PC
  document.addEventListener('keydown', function (e) { if (m && CODES[e.keyCode]) { e.preventDefault(); reprendre(); clavier |= CODES[e.keyCode]; montrerTouches(); } }, false);
  document.addEventListener('keyup', function (e) { if (m && CODES[e.keyCode]) { clavier &= ~CODES[e.keyCode]; montrerTouches(); } }, false);

  /* ---------------- Menu ---------------- */
  function etatMenu() { $('m-son').className = son ? 'actif' : ''; $('m-son').textContent = son ? 'Son activé' : 'Son coupé'; $('m-vite').className = vite ? 'actif' : ''; }
  $('m-son').onclick = function () { son = !son; reprendre(); etatMenu(); };
  $('m-vite').onclick = function () { vite = !vite; reprendre(); etatMenu(); };
  $('m-quitter').onclick = function () { marche = false; garder(function () { window.location.reload(); }); };   // repart d'une mémoire vide
  $('m-att').onclick = function () {
    var r = ATTAQUES.ajouter(m.HEAPU8.subarray(romP, romP + romN), m._gba_mem, m._gba_ecrire);
    reprendre();
    if (r.erreur) { info('Commence ou continue d\'abord une partie, puis réessaie.'); return; }
    info(r.mis ? 'Les ' + r.total + ' CT et CS sont dans ton sac. Sauvegarde dans le jeu pour les garder.' : 'Tu as déjà toutes les CT et CS.');
  };
  window.jeuPause = pause; window.jeuReprendre = function () { if (m) { reprendre(); } };   // appelés par l'accueil au changement d'onglet
  document.addEventListener('visibilitychange', function () { if (document.hidden) { pause(); } }, false);
  window.addEventListener('pagehide', pause, false);
  window.addEventListener('resize', function () { if (m) { placer(); } }, false);
  etatMenu(); ouvrirBase(dessinerChoix);
})();
