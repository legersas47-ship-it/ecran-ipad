/* Diaporama des œuvres Garmin — ES5, vieux Safari iPad */
(function () {
  'use strict';
  var TRANS = [['fondu', 'Fondu'], ['zoom', 'Zoom lent'], ['glisse', 'Glissement'], ['iris', 'Iris'], ['melange', 'Mélange']];
  var DUREES = [[8, '8 s'], [20, '20 s'], [60, '1 min'], [300, '5 min']];
  var CADRES = [['entier', 'Entière'], ['plein', 'Plein écran']];
  var NUIT_DEBUT = 1, NUIT_FIN = 7, EVEIL_MINUTES = 5; // comme l'accueil
  var MASQUE_APRES = 4500;

  function $(id) { return document.getElementById(id); }
  function lire(k, d) { try { var v = localStorage.getItem('oeuvres-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function ecrire(k, v) { try { localStorage.setItem('oeuvres-' + k, JSON.stringify(v)); } catch (e) {} }
  function valide(v, liste) { for (var i = 0; i < liste.length; i++) { if (liste[i][0] === v) { return v; } } return liste[0][0]; }

  var parId = {}, i;
  for (i = 0; i < OEUVRES.length; i++) { parId[OEUVRES[i][0]] = OEUVRES[i]; }
  var favoris = lire('favoris', []).filter(function (id) { return !!parId[id]; });
  var MODES = [['tout', 'Tout'], ['video', 'Vidéos'], ['photo', 'Photos']]; // une œuvre est soit une vidéo, soit une photo
  var mode = valide(lire('mode', 'tout'), MODES);
  var seulFav = lire('seul-favoris', false) && nbFav() > 0;
  var enLecture = lire('lecture', true);
  var trans = valide(lire('transition', 'melange'), TRANS);
  var duree = valide(lire('duree', 20), DUREES);
  var cadre = valide(lire('cadre', 'entier'), CADRES);

  /* ---------- ordre de passage ---------- */
  var ordre = melanger(OEUVRES.map(function (o) { return o[0]; }));
  function melanger(t) { for (var k = t.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)), x = t[k]; t[k] = t[j]; t[j] = x; } return t; }
  function estFav(id) { return favoris.indexOf(id) >= 0; }
  function duMode(id) { return mode === 'tout' || (mode === 'video') === !!parId[id][3]; }
  function nbFav() { return favoris.filter(duMode).length; }
  function voisin(id, sens) { // prochaine œuvre visible, en respectant « favoris »
    var n = ordre.length, p = ordre.indexOf(id);
    for (var k = 1; k <= n; k++) { var c = ordre[(p + sens * k + n * 2) % n]; if (duMode(c) && (!seulFav || estFav(c))) { return c; } }
    return id;
  }

  /* ---------- couches ---------- */
  var couches = document.querySelectorAll('.couche'), dessus = 0, courant = null, demande = 0, film = null, attente = 0, enTrans = false, finTrans = 0, minuteur = 0, tour = 0;
  function rgba(h, a) { return 'rgba(' + parseInt(h.substr(1, 2), 16) + ',' + parseInt(h.substr(3, 2), 16) + ',' + parseInt(h.substr(5, 2), 16) + ',' + a + ')'; }
  function placer(c) {
    var W = window.innerWidth, H = window.innerHeight, t = cadre === 'plein' ? Math.max(W, H) : Math.min(W, H), z = c.firstChild;
    if (!z) { return; }
    z.style.width = z.style.height = t + 'px'; z.style.left = Math.round((W - t) / 2) + 'px'; z.style.top = Math.round((H - t) / 2) + 'px';
    // bords fondus dans la couleur de fond, pour ne pas voir le carré
    var b = z.getElementsByTagName('i'), f = c.getAttribute('data-fond'), paysage = W >= H;
    for (var k = 0; k < 2; k++) {
      b[k].style.display = cadre === 'plein' ? 'none' : 'block';
      b[k].style.cssText += paysage ? ';top:0;height:100%;width:7%;left:' + (k ? '93%' : '0') : ';left:0;width:100%;height:7%;top:' + (k ? '93%' : '0');
      b[k].style.background = 'linear-gradient(' + (paysage ? (k ? 'to left' : 'to right') : (k ? 'to top' : 'to bottom')) + ',' + rgba(f, 1) + ',' + rgba(f, 0) + ')';
    }
  }
  function vider(v) { v.oncanplay = v.onerror = v.onended = null; v.pause(); v.removeAttribute('src'); v.load(); } // libère le décodeur
  function nettoyer(c) { // libère la mémoire de l'iPad
    var v = c.getElementsByTagName('video')[0]; if (v) { vider(v); }
    while (c.firstChild) { c.removeChild(c.firstChild); }
  }
  function remplir(c, o, img) {
    nettoyer(c);
    var z = document.createElement('div'); z.className = 'cadre'; z.appendChild(img);
    z.appendChild(document.createElement('i')); z.appendChild(document.createElement('i'));
    c.style.backgroundColor = o[2]; c.setAttribute('data-fond', o[2]); c.appendChild(z); placer(c);
  }
  function poser(e, s) { for (var k in s) { e.style[k] = s[k]; } }
  var NEUTRE = { transition: 'none', opacity: 1, transform: 'none', webkitClipPath: 'none', clipPath: 'none' };

  function animer(entre, sort, nom, sens) {
    var ms = 1800, z = entre.firstChild, W = window.innerWidth, R = Math.ceil(Math.sqrt(W * W + window.innerHeight * window.innerHeight) / 2) + 10;
    poser(entre, NEUTRE); entre.style.zIndex = 2; sort.style.zIndex = 1;
    if (nom === 'zoom') { ms = 2600; poser(entre, { opacity: 0 }); poser(z, { transition: 'none', transform: 'scale(1)' }); }
    else if (nom === 'glisse') { ms = 1300; poser(entre, { transform: 'translate3d(' + sens * W + 'px,0,0)' }); }
    else if (nom === 'iris') { ms = 1700; poser(entre, { webkitClipPath: 'circle(0px at 50% 50%)', clipPath: 'circle(0px at 50% 50%)' }); }
    else { poser(entre, { opacity: 0 }); }
    entre.style.visibility = 'visible';
    entre.offsetWidth; // force le point de départ
    if (nom === 'glisse') {
      var t = 'transform ' + ms + 'ms cubic-bezier(0.65,0,0.2,1)';
      poser(entre, { transition: t, transform: 'translate3d(0,0,0)' });
      poser(sort, { transition: t, transform: 'translate3d(' + (-sens * W) + 'px,0,0)' });
    } else if (nom === 'iris') {
      var r = 'circle(' + R + 'px at 50% 50%)';
      poser(entre, { transition: '-webkit-clip-path ' + ms + 'ms ease-in-out, clip-path ' + ms + 'ms ease-in-out', webkitClipPath: r, clipPath: r });
    } else {
      poser(entre, { transition: 'opacity ' + ms + 'ms ease-in-out', opacity: 1 });
      if (nom === 'zoom') { poser(z, { transition: 'transform ' + Math.min(Math.max(duree, 12), 60) + 's ease-out', transform: 'scale(1.09)' }); }
    }
    return ms;
  }

  function montrer(id, sens, rapide, echecs) {
    if (id === courant && !echecs) { if (film && film.ended && enLecture) { film.currentTime = 0; } armer(); return; }
    var num = ++demande, o = parId[id], estVideo = !!o[3], img = estVideo ? document.createElement('video') : new Image();
    clearTimeout(minuteur); clearTimeout(attente);
    function rate() {
      if (num !== demande) { return; }
      clearTimeout(attente);
      echecs = (echecs || 0) + 1;
      if (echecs < 4) { montrer(voisin(id, sens), sens, rapide, echecs); } else { minuteur = setTimeout(function () { montrer(voisin(id, sens), sens, rapide, 0); }, 15000); }
    }
    function prete() {
      if (num !== demande) { return; }
      clearTimeout(attente); img.oncanplay = null; if (film) { film.pause(); film.onended = null; } film = estVideo ? img : null;
      if (enTrans) { terminer(); }
      var entre = couches[1 - dessus], sort = couches[dessus], premier = courant === null;
      if (!estVideo) { remplir(entre, o, img); }
      courant = id; dessus = 1 - dessus; enTrans = true;
      var nom = trans;
      if (nom === 'melange') { nom = TRANS[tour++ % 4][0]; }
      if (rapide && nom !== 'glisse') { nom = 'fondu'; }
      if (premier || (estVideo && nom === 'zoom')) { nom = 'fondu'; } // une vidéo bouge déjà
      finTrans = setTimeout(terminer, animer(entre, sort, nom, sens) + 60);
      if (film) { film.onended = armer; }
      commandes(); armer();
    }
    img.onerror = rate;
    if (!estVideo) { img.onload = prete; img.src = 'img/' + id + '.jpg'; return; }
    img.muted = true; img.setAttribute('muted', ''); img.setAttribute('playsinline', ''); img.setAttribute('webkit-playsinline', '');
    img.preload = 'auto'; img.oncanplay = prete; img.src = 'video/' + id + '.mp4';
    if (enTrans) { terminer(); }
    remplir(couches[1 - dessus], o, img); img.load(); // iOS ne charge une vidéo que placée dans la page et lancée
    var p = img.play(); if (p && p.catch) { p.catch(function (e) { if (e && e.name === 'NotAllowedError') { prete(); } }); }
    attente = setTimeout(rate, 40000);
  }
  function terminer() {
    clearTimeout(finTrans); enTrans = false;
    var haut = couches[dessus], bas = couches[1 - dessus];
    poser(haut, NEUTRE); bas.style.visibility = 'hidden'; poser(bas, NEUTRE);
    nettoyer(bas);
    var n = courant && voisin(courant, 1);
    if (n && !parId[n][3]) { var p = new Image(); p.src = 'img/' + n + '.jpg'; } // précharge la suivante
  }
  function armer() {
    clearTimeout(minuteur);
    if (film) { // la vidéo va jusqu'au bout, puis l'œuvre achevée reste le temps du rythme choisi
      if (!enLecture) { film.pause(); return; }
      if (!film.ended) {
        var p = film.play(), f = film;
        if (p && p.catch) { p.catch(function (e) { if (f === film && e && e.name === 'NotAllowedError') { enLecture = false; commandes(); visible(true); mot('Touchez lecture pour lancer la vidéo'); } }); }
        return;
      }
    }
    if (enLecture) { minuteur = setTimeout(function () { montrer(voisin(courant, 1), 1); }, duree * 1000); }
  }
  function aller(sens) { montrer(voisin(courant, sens), sens, true); }

  /* ---------- commandes ---------- */
  var masque = 0, eveil = 0;
  function visible(oui) {
    clearTimeout(masque);
    document.body.className = document.body.className.replace(/ ?visible/, '') + (oui ? ' visible' : '');
    if (oui) { masque = setTimeout(function () { visible(false); }, $('panneau').className ? 9000 : MASQUE_APRES); }
    else { $('panneau').className = ''; }
  }
  function commandes() {
    $('lecture').innerHTML = enLecture ? '<svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5.500l10 6.500-10 6.500z"/></svg>';
    $('lecture').setAttribute('aria-label', enLecture ? 'Pause' : 'Lecture');
    $('coeur').className = courant && estFav(courant) ? 'actif' : '';
    $('favoris').className = seulFav ? 'actif' : '';
    $('mode').textContent = MODES.filter(function (m) { return m[0] === mode; })[0][1];
    if (courant) {
      var l = ordre.filter(function (id) { return duMode(id) && (!seulFav || estFav(id)); }), p = l.indexOf(courant);
      $('titre').textContent = parId[courant][1];
      var d = document.createElement('div'); d.textContent = parId[courant][4] || '';
      var s = document.createElement('span'); s.textContent = p >= 0 ? (p + 1) + ' / ' + l.length : ''; $('titre').appendChild(s); $('titre').appendChild(d);
    }
  }
  function mot(t) { var m = $('mot'); m.firstChild.textContent = t; m.style.opacity = 1; clearTimeout(mot.h); mot.h = setTimeout(function () { m.style.opacity = 0; }, 2200); }
  function choix(zone, liste, lireVal, change) {
    function maj() { var b = $(zone).getElementsByTagName('button'); for (var k = 0; k < b.length; k++) { b[k].className = liste[k][0] === lireVal() ? 'actif' : ''; } }
    liste.forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = x[1];
      b.onclick = function () { change(x[0]); maj(); }; $(zone).appendChild(b);
    });
    maj();
  }
  choix('l-trans', TRANS, function () { return trans; }, function (v) { trans = v; ecrire('transition', v); if (voisin(courant, 1) !== courant) { montrer(voisin(courant, 1), 1); } });
  choix('l-duree', DUREES, function () { return duree; }, function (v) { duree = v; ecrire('duree', v); armer(); });
  choix('l-cadre', CADRES, function () { return cadre; }, function (v) { cadre = v; ecrire('cadre', v); placer(couches[0]); placer(couches[1]); });

  $('lecture').onclick = function () { enLecture = !enLecture; ecrire('lecture', enLecture); commandes(); armer(); };
  $('prec').onclick = function () { aller(-1); };
  $('suiv').onclick = function () { aller(1); };
  $('coeur').onclick = function () {
    if (!courant) { return; }
    var p = favoris.indexOf(courant);
    if (p >= 0) { favoris.splice(p, 1); } else { favoris.push(courant); }
    ecrire('favoris', favoris);
    if (!nbFav() && seulFav) { seulFav = false; ecrire('seul-favoris', false); mot('Plus de favoris : toutes les œuvres défilent'); }
    commandes();
  };
  $('favoris').onclick = function () {
    if (!seulFav && !nbFav()) { mot('Touchez d\'abord le cœur sur une œuvre'); return; }
    seulFav = !seulFav; ecrire('seul-favoris', seulFav); commandes();
    if (seulFav && !estFav(courant)) { montrer(voisin(courant, 1), 1, true); }
  };
  $('mode').onclick = function () { // tout, puis vidéos, puis photos ; l'œuvre affichée reste si elle convient
    mode = MODES[(MODES.map(function (m) { return m[0]; }).indexOf(mode) + 1) % 3][0]; ecrire('mode', mode);
    if (seulFav && !nbFav()) { seulFav = false; ecrire('seul-favoris', false); mot('Aucun favori ici : toutes les œuvres défilent'); }
    commandes(); if (!courant) { return; }
    if (!duMode(courant) || (seulFav && !estFav(courant))) { montrer(voisin(courant, 1), 1, true); }
  };
  $('reglages').onclick = function () { $('panneau').className = $('panneau').className ? '' : 'ouvert'; };
  $('retour').onclick = function () { window.location.href = '../'; };

  /* ---------- toucher : un appui montre ou cache, un glissé change d'œuvre ---------- */
  var x0 = 0, y0 = 0, tactile = 0;
  function dansCommande(e) { while (e && e !== document.body) { if (e.tagName === 'BUTTON' || e.id === 'panneau') { return true; } e = e.parentNode; } return false; }
  function appui() { visible(!/visible/.test(document.body.className)); }
  document.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; eveiller(); }, false);
  document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('touchend', function (e) {
    if (dansCommande(e.target)) { return; }
    tactile = new Date().getTime();
    var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { aller(dx < 0 ? 1 : -1); } else if (Math.abs(dx) < 15 && Math.abs(dy) < 15) { appui(); }
  }, false);
  document.addEventListener('click', function (e) {
    if (dansCommande(e.target)) { visible(true); return; } // relance le délai de masquage
    if (new Date().getTime() - tactile > 700) { eveiller(); appui(); }
  }, false);
  document.addEventListener('keydown', function (e) {
    if (e.keyCode === 39) { aller(1); } else if (e.keyCode === 37) { aller(-1); } else if (e.keyCode === 32 && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('lecture').onclick(); }
  }, false);
  window.addEventListener('resize', function () { placer(couches[0]); placer(couches[1]); }, false);

  /* ---------- nuit : même assombrissement que l'accueil ---------- */
  function eveiller() { eveil = new Date().getTime() + EVEIL_MINUTES * 60000; nuit(); }
  function nuit() {
    var h = new Date().getHours(), n = h >= NUIT_DEBUT && h < NUIT_FIN && new Date().getTime() > eveil;
    document.body.className = document.body.className.replace(/ ?nuit/, '') + (n ? ' nuit' : '');
  }
  setInterval(nuit, 30000); nuit();

  commandes();
  document.addEventListener('visibilitychange', function () { if (!document.hidden && film && !film.ended) { armer(); } }, false); // iOS met la vidéo en pause en arrière-plan
  montrer(voisin(ordre[0], 1), 1);
})();
