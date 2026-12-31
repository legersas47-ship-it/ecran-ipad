/* Nouvel An 2027. Tout ce qui est ici s'efface de lui-même le 1er janvier 2027 à 15 h : l'accueil d'origine revient sans rechargement.
   ES5 / iOS 12. S'appuie sur les fonctions de index.html ($, el, vider, toast, lsGet, montrer, Spotify…). */
(function () {
'use strict';
var FIN = new Date(2027, 0, 1, 15).getTime(), MINUIT = new Date(2027, 0, 1).getTime();
var UTC0 = Date.UTC(2027, 0, 1), H = 3600000, J = 24 * H;
var DEBUT_SOIREE = new Date(2026, 11, 31, 21).getTime(), FIN_SON = new Date(2027, 0, 1, 5, 45).getTime();
function ici() { return new Date().getTime(); }
if (ici() >= FIN) { return; }

var racine = document.documentElement, minuteries = [], poses = [], espace = lsGet('fete-theme', '') === 'espace';
function tousLes(ms, fn) { minuteries.push(setInterval(fn, ms)); }
function poser(parent, e, avant) { parent.insertBefore(e, avant || null); poses.push(e); return e; }
function html(cls, id, code) { var e = el('div', cls); if (id) { e.id = id; } e.innerHTML = code; return e; }
function hasard(l) { return l[Math.floor(Math.random() * l.length)]; }
function duree(ms) { var m = Math.max(0, Math.ceil(ms / 60000)), h = Math.floor(m / 60); return h ? h + ' h' + (m % 60 ? ' ' + pad(m % 60) : '') : m + ' min'; }
function horaire(ms) { var d = new Date(ms); return d.getHours() + ' h' + (d.getMinutes() ? ' ' + pad(d.getMinutes()) : ''); }

/* ---------- Feux d'artifice ---------- */
var OR = ['#ffd27a', '#ff9a4a', '#fff1cf', '#ff6f61', '#ffc04d'], GLACE = ['#a8f4ff', '#58bcff', '#ffffff', '#b08cff', '#ff7ac8'];
function Feux(toile, l, h) {
  toile.width = l; toile.height = h; var c = toile.getContext('2d'), p = [], tourne = false, avant = 0, arrete = false;
  function eclater(x, y, force) {
    var pal = espace ? GLACE : OR, k = hasard(pal), k2 = hasard(pal), n = p.length > 320 ? 14 : 46, i, a, v;
    for (i = 0; i < n; i++) { a = i / n * 6.283 + Math.random() * 0.14; v = force * (i % 3 ? 1 : 0.55) * (0.88 + Math.random() * 0.2); p.push({ x: x, y: y, u: Math.cos(a) * v, w: Math.sin(a) * v, k: i % 3 ? k : k2, t: 0, d: 1.1 + Math.random() * 0.7 }); }
  }
  function image() {
    if (arrete) { return; }
    var t = ici(), dt = Math.min(0.05, (t - avant) / 1000), i, q, reste = []; avant = t;
    c.globalCompositeOperation = 'destination-out'; c.globalAlpha = 1; c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(0, 0, l, h); c.globalCompositeOperation = 'lighter';
    for (i = 0; i < p.length; i++) {
      q = p[i]; q.t += dt;
      if (q.but !== undefined) { q.y -= q.w * dt; c.globalAlpha = 0.9; c.fillStyle = '#ffe9c0'; c.fillRect(q.x - 1, q.y, 2.5, 7); if (q.y <= q.but) { eclater(q.x, q.y, q.f); } else { reste.push(q); } continue; }
      if (q.t > q.d) { continue; }
      q.u *= 0.965; q.w = q.w * 0.965 + 42 * dt; q.x += q.u * dt; q.y += q.w * dt;
      c.globalAlpha = Math.max(0, 1 - q.t / q.d); c.fillStyle = q.k; c.fillRect(q.x - 1.3, q.y - 1.3, 2.7, 2.7); reste.push(q);
    }
    p = reste;
    if (p.length) { window.requestAnimationFrame(image); } else { tourne = false; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, l, h); }
  }
  this.lancer = function (x, y, force) { p.push({ x: x, y: h, but: y, w: h * 1.25, f: force || h * 0.42, t: 0 }); if (!tourne) { tourne = true; avant = ici(); window.requestAnimationFrame(image); } };
  this.salve = function (n) { var moi = this, i, un = function () { moi.lancer(l * (0.12 + Math.random() * 0.76), h * (0.12 + Math.random() * 0.34)); }; for (i = 0; i < n; i++) { setTimeout(un, i * 420 + Math.random() * 200); } };
  this.fermer = function () { arrete = true; };
}

/* ---------- Musique : playlists Spotify publiques, lancées sur l'appareil déjà choisi ---------- */
function spotify(uri, nom) {
  fermerDJ(); // pas deux musiques à la fois
  montrer('spotify');
  if (!spJeton()) { toast('Relie d’abord Spotify'); return; }
  var lancer2 = function () { toast(nom); spJouer({ context_uri: uri }); };
  spApi('GET', 'player', null, function (d) {
    spLu = d; spQuand = ici(); spEtat = 'ok';
    spApi('GET', 'player/devices', null, function (r) { spAppareils = r && r.devices || []; dessinerSpotify(); lancer2(); }, spErreur);
  }, spErreur);
}
var P = 'spotify:playlist:';
// de, à : heures où l'ambiance est mise en avant
var AMBIANCES = [
  ['🥐', 'Réveil funky', 'Funk & Soul Classics', P + '37i9dQZF1DWWvhKV4FBciw', 6, 12],
  ['🕺', 'Après-midi groovy', 'Groovy House Mix', P + '37i9dQZF1EIhhg1t6pEGxs', 12, 16],
  ['🥁', 'Mise en jambes', 'Massive Drum & Bass', P + '37i9dQZF1DX5wDmLW735Yd', 16, 18],
  ['🥂', 'Apéro', 'Apéro !', P + '37i9dQZF1DWZk2SPZ3bugX', 18, 20],
  ['🍽️', 'Dîner', 'Dîner entre amis', P + '37i9dQZF1DX915ogFalrko', 20, 21],
  ['🎉', 'Réveillon', 'Réveillon 2027', P + '2IK9k9hcnIV6IWvbkZC0ov', 21, 3],
  ['🛋️', 'Atterrissage', 'Un dimanche au calme', P + '6saTS6WVlhk84ZleBoGwvM', 3, 6]
];
var GENRES = [
  ['Tech house', P + '37i9dQZF1EIdYGLEcJ1MOg', 128, '#7fe3ff'], ['Bounce', P + '7en7TrXwMEWeDeSFKt6CsX', 150, '#58a6ff'], ['Trance', P + '37i9dQZF1DXbtYAdenGE9U', 138, '#6b7dff'],
  ['Hard trance', P + '37i9dQZF1EIeQvoRLAWmfq', 145, '#9a6bff'], ['Hard techno', P + '37i9dQZF1DWXCzcvFxzeno', 155, '#d05cff'], ['Frenchcore', P + '37i9dQZF1EIh2LoMooAkWI', 200, '#ff4fa0']
];
// nom, compte SoundCloud, artiste Spotify : liens pris sur leurs pages d'artiste Shotgun
var DJS = [['DJ Koyla', 'dj_koyla', '6RDYyQIHkcXKkipUYZgXxl'], ['Wolverave', 'wolverave', '52tkAziCrKk8awyPXo7TnD'], ['Enola', 'user-710705829'], ['Mastercore', 'mastercore', '43zRgdhsz07pgVLxX0tHKI'],
  ['Bertrance', 'bertrancemusic', '6hKbHd1Tg0vbXVbnA4icLi'], ['Egredouce', 'egredouce'], ['Trance Armstrong', 'antoine-le-berre-1']];

/* ---------- Le tour du monde de minuit ---------- */
// [décalage en minutes, lieu avec sa préposition, bonne année dans la langue]
var VILLES = [
  [840, 'à Kiritimati, aux Kiribati', '🇰🇮', 'Bonne année'], [825, 'aux îles Chatham', '🇳🇿', 'Happy New Year'], [780, 'à Auckland', '🇳🇿', 'Happy New Year'], [720, 'aux Fidji', '🇫🇯', 'Happy New Year'],
  [660, 'à Sydney et Nouméa', '🇦🇺', 'Happy New Year'], [630, 'à Adélaïde', '🇦🇺', 'Happy New Year'], [600, 'à Brisbane', '🇦🇺', 'Happy New Year'], [570, 'à Darwin', '🇦🇺', 'Happy New Year'],
  [540, 'à Tokyo et Séoul', '🇯🇵', 'あけましておめでとう'], [480, 'à Pékin et Singapour', '🇨🇳', '新年快乐'], [420, 'à Bangkok et Hanoï', '🇹🇭', 'สวัสดีปีใหม่'], [390, 'à Rangoun', '🇲🇲', 'Happy New Year'],
  [360, 'à Dacca', '🇧🇩', 'শুভ নববর্ষ'], [345, 'à Katmandou', '🇳🇵', 'Happy New Year'], [330, 'à New Delhi', '🇮🇳', 'नया साल मुबारक'], [300, 'à Karachi', '🇵🇰', 'نیا سال مبارک'], [270, 'à Kaboul', '🇦🇫', 'سال نو مبارک'],
  [240, 'à Dubaï', '🇦🇪', 'سنة سعيدة'], [210, 'à Téhéran', '🇮🇷', 'سال نو مبارک'], [180, 'à Istanbul', '🇹🇷', 'Mutlu yıllar'], [120, 'au Caire et à Athènes', '🇪🇬', 'سنة سعيدة'], [60, 'à Bordeaux', '🇫🇷', 'Bonne année'],
  [0, 'à Londres et Dakar', '🇬🇧', 'Happy New Year'], [-60, 'aux Açores', '🇵🇹', 'Feliz Ano Novo'], [-120, 'au Groenland', '🇬🇱', 'Ukiortaami pilluaritsi'], [-180, 'à Rio', '🇧🇷', 'Feliz Ano Novo'], [-210, 'à Terre-Neuve', '🇨🇦', 'Happy New Year'],
  [-240, 'en Guadeloupe', '🇬🇵', 'Bòn ané'], [-300, 'à New York', '🇺🇸', 'Happy New Year'], [-360, 'à Mexico', '🇲🇽', 'Feliz año nuevo'], [-420, 'à Denver', '🇺🇸', 'Happy New Year'], [-480, 'à Los Angeles', '🇺🇸', 'Happy New Year'],
  [-540, 'à Anchorage', '🇺🇸', 'Happy New Year'], [-570, 'aux Marquises', '🇵🇫', 'Bonne année'], [-600, 'à Hawaï', '🇺🇸', 'Hauʻoli Makahiki Hou'], [-660, 'à Pago Pago', '🇦🇸', 'Happy New Year']
];
function passage(dec) { return UTC0 - dec * 60000; }
function nbPasses(t) { var n = 0; while (n < VILLES.length && passage(VILLES[n][0]) <= t) { n++; } return n; }

/* ---------- Boîte à surprises ---------- */
var CARTES = {
  'Prédiction 2027': ['Tu vas retrouver un objet perdu depuis des mois. Dans une poche.', 'Une chanson détestée en janvier sera ta préférée en juin.', 'Un inconnu te fera rire plus fort qu’un ami.', 'Tu diras « jamais de la vie » à une chose que tu feras en avril.', 'Un dimanche raté deviendra le meilleur souvenir du mois.', 'Quelqu’un te citera sans savoir que ça vient de toi.', 'Tu iras quelque part où ton téléphone ne capte pas, et ce sera parfait.', 'Un plan annulé te sauvera la mise.'],
  'Résolution': ['Répondre aux messages avant qu’ils aient un anniversaire.', 'Apprendre un plat, un seul, mais à la perfection.', 'Dire oui une fois par mois à quelque chose d’absurde.', 'Appeler au lieu d’écrire, au moins une fois par semaine.', 'Finir ce qui est commencé. Sauf les mauvais films.', 'Courir une fois sans regarder sa montre.', 'Voir plus de levers de soleil, côté réveil plutôt que côté retour.'],
  'Défi': ['Danse trente secondes comme si personne n’avait de téléphone.', 'Parle comme un commandant de bord jusqu’à la prochaine chanson.', 'Fais un compliment sincère à la personne à ta gauche.', 'Imite un invité. Les autres devinent.', 'Annonce le prochain morceau comme un animateur de fête foraine.', 'Raconte ton année en trois mots.', 'La personne la plus jeune choisit les deux prochains titres.', 'Invente un pas de danse. Tout le monde doit le faire.', 'Fais deviner un film uniquement avec des bruitages.'],
  'Question': ['Quel moment de 2026 garderais-tu en bouteille ?', 'Qui, ici, tiendrait le plus longtemps sur une île déserte ?', 'Quelle chanson résume ton année ?', 'Quelle peur as-tu perdue cette année ?', 'Ton meilleur fou rire de 2026 ?', 'Qu’est-ce que tu laisses en 2026, pour de bon ?', 'Si 2027 avait un titre de film, lequel ?', 'Quelle décision de 2026 referais-tu les yeux fermés ?'],
  'On lève son verre': ['À ceux qui sont là, et à ceux qui sont en retard.', 'Aux plans qui ont raté et aux soirées qui en sont nées.', 'À 2026, qui a fait ce qu’elle a pu.', 'À la personne qui conduira, ou qui a pensé à la navette.', 'Aux amitiés qui n’ont pas besoin de nouvelles pour en rester.']
};
var paquet = [];
function tirerCarte() {
  var k, z = $('f-carte');
  if (!paquet.length) { for (k in CARTES) { if (CARTES.hasOwnProperty(k)) { CARTES[k].forEach(function (x) { paquet.push([k, x]); }); } } paquet.sort(function () { return Math.random() - 0.5; }); }
  k = paquet.pop(); vider(z); z.appendChild(el('small', null, k[0])); z.appendChild(el('p', null, k[1]));
  z.className = 'carte-s'; void z.offsetWidth; z.className = 'carte-s tire';
}

/* ---------- Construction ---------- */
function dessinerVille() { // la Garonne : pont de pierre, Saint-Michel, Pey-Berland, Grosse Cloche, Cité du Vin
  var s = '<svg class="c-ville" viewBox="0 0 700 140" preserveAspectRatio="none"><g class="bati">', x = 0, i, l, h, v = '', g = 7;
  var r = function () { g = (g * 16807) % 2147483647; return g / 2147483647; };
  while (x < 700) { l = 16 + r() * 24; h = 18 + r() * 20; s += '<path d="M' + x + ' 104v-' + h + 'l' + l / 2 + ' -7l' + l / 2 + ' 7v' + h + 'z"/>'; for (i = 0; i < 4; i++) { if (r() > 0.45) { v += '<rect x="' + (x + 3 + i % 2 * l / 2) + '" y="' + (104 - h + 5 + (i > 1 ? 10 : 0)) + '" width="2.4" height="4"/>'; } } x += l; }
  s += '<path d="M438 104V48l5-6 6-42 6 42 5 6v56z"/>'; // flèche Saint-Michel
  s += '<path d="M330 104V44h4v-8l3 8h12l3-8v8h4v60zM338 44l5-18 5 18z"/>'; // tour Pey-Berland
  s += '<path d="M352 104V66h34v-12l4-10 4 10v12h30v38z"/>'; // cathédrale
  s += '<path d="M536 104V58l8-16 8 16h12l8-16 8 16v46h-14V74a8 8 0 0 0-16 0v30z"/>'; // Grosse Cloche
  s += '<path d="M632 104c-12-14-10-32 2-44 8-10 6-22 20-30 12 6 10 16 16 24 10 14 14 34 4 50z"/>'; // Cité du Vin
  s += '</g><path class="eau" d="M0 103h700v37H0z"/><g class="bati">';
  s += '<path d="M0 98h330v6H0z"/>'; for (i = 0; i < 11; i++) { x = i * 30; s += '<path fill-rule="evenodd" d="M' + x + ' 103h30v17h-30zM' + (x + 4) + ' 120v-4a11 11 0 0 1 22 0v4z"/>'; }
  s += '</g><g class="vitres">' + v; for (i = 0; i < 11; i++) { s += '<circle cx="' + (15 + i * 30) + '" cy="93" r="1.8"/>'; } s += '</g><g class="reflet">';
  for (i = 0; i < 26; i++) { s += '<rect x="' + r() * 690 + '" y="' + (108 + r() * 28) + '" width="' + (6 + r() * 22) + '" height="1.1"/>'; }
  return s + '</g></svg>';
}
var decor, feuxCiel, ciel, monde, esp;
function construire() {
  var i, x, s, o, t, c, k, g, grille = document.querySelector('.grille');
  /* décor de fond */
  decor = el('div', 'f-decor'); s = '<path d="M0 6'; o = '';
  for (i = 0; i < 6; i++) { s += 'Q' + (i * 200 + 100) + ' 40 ' + ((i + 1) * 200) + ' 6'; for (t = 1; t < 6; t++) { x = t / 6; o += '<circle cx="' + (i * 200 + x * 200) + '" cy="' + (6 + 34 * 2 * x * (1 - x) + 5) + '" r="4.2" fill="' + OR[(i * 5 + t) % 5] + '" style="-webkit-animation-delay:-' + (i * 7 + t * 5) % 9 * 0.6 + 's;animation-delay:-' + (i * 7 + t * 5) % 9 * 0.6 + 's"/>'; } }
  decor.innerHTML = '<svg id="f-guirlande" viewBox="0 0 1200 58" preserveAspectRatio="xMidYMin slice">' + s + '"/>' + o + '</svg>';
  for (i = 0; i < 12; i++) { x = el('i', 'f-or'); t = 2 + i % 3; x.style.width = x.style.height = t + 'px'; x.style.left = (i * 37 % 100) + '%'; x.style.webkitAnimationDelay = x.style.animationDelay = '-' + (i * 5.3 % 18) + 's'; decor.appendChild(x); }
  [70, 26].forEach(function (n, q) {
    c = el('canvas', 'e-etoiles' + (q ? ' b' : '')); c.width = 1100; c.height = 800; g = c.getContext('2d');
    for (k = 0; k < n; k++) { g.globalAlpha = 0.35 + Math.random() * 0.6; g.fillStyle = hasard(['#fff', '#bfe9ff', '#fff', '#ffe9c0']); g.beginPath(); g.arc(Math.random() * 1100, Math.random() * 800, (q ? 1.1 : 0.6) + Math.random() * 0.8, 0, 6.3); g.fill(); } decor.appendChild(c);
  });
  [['4%', '6%', 0], ['46%', '-3%', -5]].forEach(function (p) { x = el('i', 'e-filante'); x.style.left = p[0]; x.style.top = p[1]; x.style.webkitAnimationDelay = x.style.animationDelay = p[2] + 's'; decor.appendChild(x); });
  poser(document.body, decor, document.body.firstChild);
  /* bouton de thème */
  x = el('button'); x.id = 'f-theme'; x.type = 'button'; x.title = 'Thème Space Castle';
  x.innerHTML = '<svg class="aller" viewBox="0 0 40 40"><path d="M9 26V15L13 6l4 9v3h10v-4l3.500-6L34 14v12z" fill="#dff6ff"/><path d="M6 26h31l-9 10-6 2-7-3z" fill="#58bcff"/><g fill="#ffc04d"><path d="M12 18h2.500v4H12zM19.500 20.500H22V26h-2.500zM24.500 20.500H27V24h-2.500z"/></g></svg>' +
    '<svg class="retour" viewBox="0 0 40 40" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7h12l-1 9a5 5 0 0 1-10 0zM18 21v11M13 33h10M29 8l2-3M31 14h4M29 19l3 2"/></svg>';
  x.onclick = function () { changer(!espace); }; poser(document.querySelector('.entete'), x);
  /* ciel et compte à rebours */
  ciel = el('section', 'tuile'); ciel.id = 'f-ciel';
  ciel.innerHTML = '<div class="c-fond"></div>' + dessinerVille() + '<div class="c-ombre"></div><canvas></canvas><div class="c-txt"><div class="l" id="f-l"></div><div class="n" id="f-n"></div><div class="p" id="f-p"></div></div>' +
    '<div class="c-an">202<div class="d"><span class="six">6</span><span class="sept"><i>7</i></span><b></b></div></div><div class="c-met" id="f-met"></div><button class="c-rep" type="button">Répéter le minuit</button>';
  poser(grille, ciel);
  ciel.querySelector('.c-rep').onclick = function (e) { e.stopPropagation(); ouvrirMinuit(ici() + 10500, true); };
  ciel.onclick = function (e) { var r = ciel.getBoundingClientRect(); if (feuxCiel) { feuxCiel.lancer(e.clientX - r.left, Math.min(r.height * 0.7, e.clientY - r.top)); } };
  /* tour du monde */
  monde = el('section', 'tuile'); monde.id = 'f-monde'; monde.innerHTML = '<div class="t-tete">Le tour du monde de minuit<span class="droite" id="f-nb"></span></div><canvas></canvas><div class="m-pied"><b id="f-suiv"></b><span id="f-deja"></span></div>'; poser(grille, monde);
  /* boîte à surprises */
  x = el('section', 'tuile'); x.id = 'f-boite'; x.innerHTML = '<div class="t-tete"><span class="ico">🎁</span>Boîte à surprises</div><div class="carte-s" id="f-carte"></div><div class="bas">Touche pour tirer une carte</div>'; x.onclick = tirerCarte; poser(grille, x); tirerCarte();
  /* bande-son */
  x = el('section', 'tuile'); x.id = 'f-son'; x.appendChild(html('nom', null, 'Bande-son<small>sur Spotify</small>'));
  AMBIANCES.forEach(function (a) { var b = el('button', null, a[0] + ' ' + a[1]); b.type = 'button'; b.appendChild(el('small', null, a[2])); b.onclick = function () { spotify(a[3], a[1]); }; x.appendChild(b); }); poser(grille, x);
  construireEspace();
}
/* navettes : heures de l'organisateur, relevées le 31/12/2026 */
function h(j, hh, mm) { return new Date(2026, 11, 31 + j, hh, mm).getTime(); }
var ALLER = [h(0, 20, 15), h(0, 21, 0), h(0, 21, 45), h(0, 22, 30), h(0, 23, 15), h(1, 0, 0), h(1, 1, 30)], RETOUR = [h(1, 2, 15), h(1, 3, 0), h(1, 4, 30), h(1, 6, 0)];
var AFAIRE = ['Billet et navette réservée', 'Pièce d’identité', 'Téléphone chargé', 'Veste chaude pour le retour', 'Bouchons d’oreilles', 'Manger avant de partir', 'Rien à boire dans la navette'];
function construireEspace() {
  var x, z;
  esp = el('div'); esp.id = 'f-esp';
  x = el('div', 'e-scene'); x.innerHTML = '<div class="e-chateau"></div><div class="e-titre">SPACE<br>CASTLE 2</div><div class="e-dates">31/12 &#9656; 21H-6H</div>';
  z = el('div', 'e-noms');
  DJS.forEach(function (d, i) { var b = el('button', null, d[0].toUpperCase()); b.type = 'button'; b.style.webkitAnimationDelay = b.style.animationDelay = i * 1.2 + 's'; b.appendChild(el('i', null, '♫')); b.onclick = function () { ouvrirDJ(d, b); }; z.appendChild(b); }); x.appendChild(z);
  x.appendChild(html('e-cpt', null, '<small id="e-l"></small><b id="e-n"></b>'));
  z = el('button', 'e-hub', 'Visuel plein écran'); z.type = 'button'; z.onclick = ouvrirHublot; x.appendChild(z); x.querySelector('.e-chateau').onclick = ouvrirHublot; esp.appendChild(x);
  x = el('section', 'tuile e-nav'); x.innerHTML = '<div class="t-tete"><span class="ico">🚌</span>Navettes</div><div class="e-gros" id="e-proch"></div><div class="e-hor" id="e-hor"></div><div class="e-pied">Quinconces, allées de Bristol. Réservation obligatoire, être là 5 min avant.</div>'; esp.appendChild(x);
  x = el('section', 'tuile e-prep'); x.innerHTML = '<div class="t-tete">Avant d’embarquer<span class="droite" id="e-reste"></span></div><div class="cases" id="e-cases"></div>'; esp.appendChild(x);
  x = el('section', 'tuile e-tra');
  GENRES.forEach(function (g) { var b = el('button'), i = el('i'); b.type = 'button'; i.style.background = g[3]; b.appendChild(i); b.appendChild(document.createTextNode(g[0])); b.onclick = function () { spotify(g[1], g[0]); }; x.appendChild(b); }); esp.appendChild(x);
  poser($('v-accueil'), esp); dessinerCases();
}
// Lecteur SoundCloud de l'artiste à la place du château ; le bouton du bas ouvre sa page si le lecteur ne marche pas sur l'iPad
function ouvrirDJ(d, bouton) {
  var scene = esp.querySelector('.e-scene'), x = el('div', 'tuile e-dj'), c = document.createElement('iframe'), b, page = 'https://soundcloud.com/' + d[1];
  fermerDJ(); spSilence(); bouton.className = 'choisi';
  x.appendChild(el('div', 't-tete', d[0]));
  c.title = 'SoundCloud de ' + d[0]; c.setAttribute('allow', 'autoplay'); c.src = 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(page) + '&color=%2335b4ff&auto_play=false&hide_related=true&show_comments=false&show_reposts=false&visual=false'; x.appendChild(c);
  b = el('a', 'e-lien', 'Ouvrir SoundCloud'); b.href = page; b.target = '_blank'; b.rel = 'noopener'; x.appendChild(b);
  if (d[2]) { b = el('button', 'e-lien', 'Spotify'); b.type = 'button'; b.onclick = function () { fermerDJ(); spotify('spotify:artist:' + d[2], d[0]); }; x.appendChild(b); }
  b = el('button', 'e-ferme', '✕'); b.type = 'button'; b.title = 'Fermer'; b.onclick = fermerDJ; x.appendChild(b); scene.appendChild(x);
}
function fermerDJ() { var x = esp.querySelector('.e-dj'), b = esp.querySelector('.e-noms .choisi'); if (x) { x.parentNode.removeChild(x); } if (b) { b.className = ''; } }
function dessinerCases() {
  var z = $('e-cases'), f = lsGet('fete-liste', {}) || {}, n = 0; vider(z);
  AFAIRE.forEach(function (t, k) { var b = el('button', 'case' + (f[k] ? ' ok' : '')); b.type = 'button'; b.appendChild(el('i', null, f[k] ? '✓' : '')); b.appendChild(document.createTextNode(t)); if (!f[k]) { n++; } b.onclick = function () { f[k] = !f[k]; lsSet('fete-liste', f); dessinerCases(); }; z.appendChild(b); });
  $('e-reste').textContent = n ? 'reste ' + n : 'prêt !';
}

/* ---------- Mise à jour ---------- */
var momentVu = '', mondeVu = -1, deja = nbPasses(ici()), meteo = null, navVu = '';
function moment(t) { var d = new Date(t), m = d.getHours() * 60 + d.getMinutes(); return m < 480 ? 'nuit' : m < 560 ? 'aube' : m < 975 ? 'jour' : m < 1065 ? 'dore' : 'nuit'; }
function phrase(t) {
  var hh = new Date(t).getHours();
  if (t >= MINUIT) { return hh < 6 ? 'La fête continue. Pense à boire de l’eau.' : hh < 11 ? 'Tout doux. L’année est neuve, rien ne presse.' : 'Premier jour. L’écran redevient normal à 15 h.'; }
  if (hh < 6) { return 'Dernière nuit de 2026. Dors, demain sera long.'; }
  if (hh < 11) { return 'Dernier matin de l’année. Un café et on commence.'; }
  if (hh < 14) { return 'Dernier midi de 2026. Le Pacifique a déjà trinqué.'; }
  if (t < h(0, 17, 30)) { return 'Dernier après-midi. Une sieste serait une décision brillante.'; }
  if (hh < 20) { return 'Le dernier soleil de 2026 est couché. On se prépare.'; }
  if (hh < 23) { return 'Le château t’attend. Vérifie l’heure de ta navette.'; }
  return 'Dernière heure de 2026. Trouve quelqu’un à embrasser.';
}
function ecrireTemps(z, ms) { // les secondes seules changent le plus souvent
  var s = Math.max(0, Math.ceil(ms / 1000)), a = Math.floor(s / 3600), b = Math.floor(s / 60) % 60;
  z.innerHTML = a + '<small>h</small>' + pad(b) + '<small>min</small>' + pad(s % 60) + '<small>s</small>';
}
function battre() {
  var t = ici(), m, n, i, p;
  if (t >= FIN) { finir(); return; }
  if (!plein && t >= MINUIT - 60000 && t < MINUIT + 1000) { ouvrirMinuit(MINUIT, false); }
  n = nbPasses(t); if (n > deja) { deja = n; if (VILLES[n - 1][0] !== 60) { annoncer(VILLES[n - 1]); } }
  if (!visible('v-accueil')) { return; }
  if (espace) { majEspace(t); return; }
  m = moment(t); if (m !== momentVu) { momentVu = m; ciel.className = 'tuile ' + m; }
  $('f-l').textContent = t < MINUIT ? '2027 arrive dans' : 'Bonne année Simon';
  if (t < MINUIT) { ecrireTemps($('f-n'), MINUIT - t); } else if ($('f-n').textContent !== 'On y est.') { $('f-n').textContent = 'On y est.'; }
  p = phrase(t); if ($('f-p').textContent !== p) { $('f-p').textContent = p; }
  /* le 6 devient 7 au fil de la journée */
  p = Math.max(0, Math.min(1, 1 - (MINUIT - t) / J)); i = Math.round(16 + p * 82); m = ciel.querySelector('.c-an .d');
  if (m.getAttribute('data-p') !== String(i)) { m.setAttribute('data-p', i); if (t >= MINUIT) { i = 114; } m.children[0].style.height = (114 - i) + 'px'; m.children[1].style.height = i + 'px'; m.children[2].style.bottom = i + 'px'; m.children[2].style.display = i === 114 ? 'none' : ''; }
  if (mondeVu !== Math.floor(t / 30000)) { mondeVu = Math.floor(t / 30000); dessinerMonde(t, n); majSon(t); }
}
function dessinerMonde(t, n) {
  var c = monde.querySelector('canvas'), l = monde.clientWidth - 28, ht = monde.clientHeight - 42 - 56, K = window.FETE_CARTE, g, pas, r, k, q, x, y, dx, dy, i; if (l < 50 || ht < 40 || !K) { return; }
  pas = Math.min(l / K.c, ht / K.r); c.width = l * 2; c.height = ht * 2; c.style.width = l + 'px'; c.style.height = ht + 'px';
  g = c.getContext('2d'); g.scale(2, 2); dx = (l - pas * K.c) / 2; dy = (ht - pas * K.r) / 2;
  var suivant = n < VILLES.length ? VILLES[n][0] : 9999;
  for (r = 0; r < K.r; r++) { for (k = 0; k < K.l[r].length; k++) {
    q = K.l[r].charCodeAt(k); if (q === 46) { continue; } i = K.f[q > 96 ? q - 71 : q - 65];
    x = dx + (k + 0.5) * pas; y = dy + (r + 0.5) * pas; g.fillStyle = passage(i) <= t ? '#ffc75a' : i === suivant ? '#ff7a3c' : 'rgba(205,165,135,0.34)';
    g.beginPath(); g.arc(x, y, pas * (passage(i) <= t || i === suivant ? 0.43 : 0.32), 0, 6.3); g.fill();
  } }
  x = dx + (180 - 0.58) / 360 * K.c * pas; y = dy + (78 - 44.84) / 134 * K.r * pas; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 5, 0, 6.3); g.stroke(); // Bordeaux
  $('f-nb').textContent = n + ' minuits sur ' + VILLES.length;
  if (n < VILLES.length) { q = passage(VILLES[n][0]); $('f-suiv').textContent = VILLES[n][2] + ' 2027 ' + VILLES[n][1] + ' dans ' + duree(q - t); } else { $('f-suiv').textContent = 'Toute la planète est en 2027'; }
  $('f-deja').textContent = n ? 'Dernier passage : ' + VILLES[n - 1][1].replace(/^(à|aux|au|en) /, '').replace(/^\w/, function (a) { return a.toUpperCase(); }) + ', à ' + horaire(passage(VILLES[n - 1][0])) : 'Premier passage à ' + horaire(passage(VILLES[0][0])) + ', heure de Bordeaux';
}
function majSon(t) { var hh = new Date(t).getHours(), b = $('f-son').getElementsByTagName('button'); AMBIANCES.forEach(function (a, i) { b[i].className = entre(hh, a[4], a[5]) ? 'ici' : ''; }); }
function majEspace(t) {
  var z = $('e-n'), p, i, clef, v, bloc;
  if (t < DEBUT_SOIREE) { $('e-l').textContent = 'Ouverture des portes dans'; p = DEBUT_SOIREE - t; } else if (t < FIN_SON) { $('e-l').textContent = 'En vol. Fin de la musique dans'; p = FIN_SON - t; } else { $('e-l').textContent = 'Atterrissage réussi'; p = 0; }
  if (p) { i = Math.ceil(p / 1000); z.textContent = pad(Math.floor(i / 3600)) + ':' + pad(Math.floor(i / 60) % 60) + ':' + pad(i % 60); } else { z.textContent = 'HELLO 2027'; }
  clef = String(Math.floor(t / 60000)); if (clef === navVu) { return; } navVu = clef;
  v = ALLER.concat(RETOUR).filter(function (q) { return q > t; })[0]; bloc = $('e-proch'); vider(bloc);
  if (v) { bloc.appendChild(el('b', null, hhmm(new Date(v)))); bloc.appendChild(document.createTextNode((ALLER.indexOf(v) >= 0 ? 'aller, ' : 'retour, ') + 'dans ' + duree(v - t))); } else { bloc.appendChild(el('b', null, 'Terminé')); }
  bloc = $('e-hor'); vider(bloc);
  [['Aller', ALLER], ['Retour (deux bus à 4 h 30 et 6 h)', RETOUR]].forEach(function (s) { bloc.appendChild(el('em', null, s[0])); s[1].forEach(function (q) { bloc.appendChild(el('span', q === v ? 'ici' : q <= t ? 'passe' : '', hhmm(new Date(q)))); }); });
}
function chargerNuit() {
  getJSON('https://api.open-meteo.com/v1/forecast?latitude=' + VILLE.lat + '&longitude=' + VILLE.lon + '&hourly=temperature_2m,precipitation_probability,weather_code&timezone=Europe%2FParis&start_date=2026-12-31&end_date=2027-01-01', function (m) {
    var o = m.hourly, z = $('f-met'), un = function (i, nom) { if (!o || typeof o.temperature_2m[i] !== 'number' || new Date(2026, 11, 31, i).getTime() < ici() - H) { return; } var s = el('span'), p = o.precipitation_probability[i]; s.appendChild(el('b', null, nom)); s.appendChild(document.createTextNode(Math.round(o.temperature_2m[i]) + '° ' + codeMeteo(o.weather_code[i])[0].toLowerCase() + (p >= 35 ? ', pluie ' + p + ' %' : ''))); z.appendChild(s); };
    if (!z) { return; } vider(z); if (ici() < MINUIT + 7 * H) { un(21, '21 h'); un(24, 'Minuit'); un(30, '6 h'); } else { un(36, 'Midi'); un(39, '15 h'); }
  });
}
function annoncer(v) {
  if (plein || veille || document.hidden) { return; }
  var a = $('f-annonce'); vider(a); a.appendChild(el('b', null, v[2] + ' ' + v[3] + ' !')); a.appendChild(document.createTextNode('Il est minuit ' + v[1])); a.className = 'la'; setTimeout(function () { a.className = ''; }, 14000);
  if (visible('v-accueil') && !espace && feuxCiel) { feuxCiel.salve(7); }
}

/* ---------- Plein écran ---------- */
var plein = null;
function ouvrirPlein(id) { var e = el('div', 'f-plein'); if (id) { e.id = id; } document.body.appendChild(e); plein = { e: e, vif: true }; return plein; }
function fermerPlein() { if (!plein) { return; } var p = plein; plein = null; p.vif = false; if (p.fin) { p.fin(); } document.body.removeChild(p.e); noterAppui(); }

function ouvrirMinuit(cible, essai) { // compte à rebours, puis feu d'artifice
  fermerPlein(); if (veille) { noterAppui(); majVeille(); }
  var p = ouvrirPlein('f-minuit'), e = p.e, vu = -1, feux, h1, h2, apres = false, avant = ici();
  e.innerHTML = '<canvas></canvas><div class="sur"></div><div class="num"></div><div class="fin"></div><button class="f-x" type="button">✕</button>';
  feux = new Feux(e.querySelector('canvas'), window.innerWidth, window.innerHeight); e.querySelector('.f-x').onclick = fermerPlein;
  e.addEventListener('click', function (v) { if (v.target.className !== 'f-x' && apres) { feux.lancer(v.clientX, v.clientY); } }, false);
  p.fin = function () { clearInterval(h1); clearInterval(h2); feux.fermer(); };
  var pas = function () {
    var r = Math.ceil((cible - ici()) / 1000), n = e.querySelector('.num');
    if (apres) { return; }
    if (r > 0) { if (r !== vu) { vu = r; n.textContent = r; n.className = 'num'; void n.offsetWidth; n.className = 'num bat'; e.querySelector('.sur').textContent = essai ? 'Répétition générale' : r > 10 ? 'Dernière minute de 2026' : 'Tous ensemble'; } return; }
    apres = true; avant = ici(); e.className = 'f-plein an'; n.className = 'num bat'; n.textContent = '2027'; e.querySelector('.sur').textContent = ''; e.querySelector('.fin').textContent = essai ? 'Ce sera encore mieux à minuit.' : 'Bonne année Simon !';
    feux.salve(8); h2 = setInterval(function () { var s = (ici() - avant) / 1000; if (s > (essai ? 12 : 300)) { fermerPlein(); } else { feux.salve(essai || s < 90 ? 3 : 1); } }, 1900);
  };
  h1 = setInterval(pas, 100); pas();
}

function ouvrirHublot() { // voyage dans les étoiles au tempo choisi ; le château grossit sur le temps, sans flash
  fermerPlein();
  var p = ouvrirPlein(), e = p.e, L = window.innerWidth, Ht = window.innerHeight, et = [], i, g, bpm = 138, dep = ici(), ch, mot, touche = ici(), taps = [], tour = 0, motVu = -1, bas, choix = 2, dernier = 0;
  e.innerHTML = '<canvas></canvas><div class="h-ch"></div><div class="h-mot"></div><div class="h-bas"></div><button class="f-x" type="button">✕</button>';
  g = e.querySelector('canvas'); g.width = L; g.height = Ht; g = g.getContext('2d'); ch = e.querySelector('.h-ch'); mot = e.querySelector('.h-mot'); bas = e.querySelector('.h-bas');
  for (i = 0; i < 150; i++) { et.push({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }); }
  var boutons = function () { vider(bas); GENRES.forEach(function (q, k) { var b = el('button', choix === k ? 'on' : '', q[0]); b.type = 'button'; b.onclick = function () { choix = k; bpm = q[2]; dep = ici(); boutons(); }; bas.appendChild(b); });
    var t = el('button', choix < 0 ? 'on' : '', choix < 0 ? Math.round(bpm) + ' BPM' : 'Taper le tempo'); t.type = 'button'; t.onclick = function () { var m = ici(); if (taps.length && m - taps[taps.length - 1] > 2000) { taps = []; } taps.push(m); taps = taps.slice(-8); if (taps.length > 3) { bpm = Math.max(60, Math.min(220, 60000 * (taps.length - 1) / (m - taps[0]))); dep = m; choix = -1; boutons(); } }; bas.appendChild(t); };
  boutons(); e.querySelector('.f-x').onclick = fermerPlein;
  e.addEventListener('touchstart', function () { touche = ici(); }, true); e.addEventListener('click', function () { touche = ici(); }, true);
  var textes = DJS.map(function (d) { return d[0].toUpperCase(); }).concat(['SPACE CASTLE 2', 'BONNE ANNÉE']);
  var image = function () {
    if (!p.vif) { return; } window.requestAnimationFrame(image);
    var t = ici(), dt = Math.min(0.06, (t - dernier) / 1000), s, a, b, x, y, x2, y2, temps, f, n; if (t - dernier < 30) { return; } dernier = t;
    temps = (t - dep) / 60000 * bpm / (bpm > 150 ? 2 : 1); f = Math.pow(1 - temps % 1, 2.2); n = Math.floor(temps); // au-delà de 150, un temps sur deux
    g.fillStyle = '#02040f'; g.fillRect(0, 0, L, Ht); tour += dt * 0.05; a = Math.cos(tour); b = Math.sin(tour);
    for (i = 0; i < et.length; i++) { s = et[i]; var z0 = s.z; s.z -= dt * (0.13 + f * 0.3); if (s.z < 0.03) { s.z = 1; s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; continue; }
      x = (s.x * a - s.y * b); y = (s.x * b + s.y * a); x2 = L / 2 + x / z0 * L * 0.35; y2 = Ht / 2 + y / z0 * L * 0.35; x = L / 2 + x / s.z * L * 0.35; y = Ht / 2 + y / s.z * L * 0.35;
      g.strokeStyle = i % 5 ? '#9fdcff' : i % 2 ? '#ff9ad8' : '#ffe2a0'; g.globalAlpha = Math.min(1, 1.15 - s.z); g.lineWidth = 0.6 + (1 - s.z) * 2.2; g.beginPath(); g.moveTo(x2 + (x2 - x) * 1.5, y2 + (y2 - y) * 1.5); g.lineTo(x, y); g.stroke(); }
    g.globalAlpha = 1; x = 'translate3d(0,' + (Math.sin(t / 1900) * 12).toFixed(1) + 'px,0) rotate(' + (Math.sin(t / 2700) * 2).toFixed(2) + 'deg) scale(' + (1 + f * 0.055).toFixed(3) + ')'; ch.style.webkitTransform = x; ch.style.transform = x;
    n = Math.floor((t - p.debut) / 5000); if (n !== motVu) { motVu = n; mot.style.opacity = 0; setTimeout(function () { mot.textContent = textes[n % textes.length]; mot.style.opacity = 1; }, 600); }
    x = t - touche > 6000 ? 'f-plein seul' : 'f-plein'; if (e.className !== x) { e.className = x; }
  };
  p.debut = ici(); image();
}

/* ---------- Thème et fin ---------- */
function changer(v) { espace = v; fermerDJ(); lsSet('fete-theme', v ? 'espace' : ''); racine.className = v ? 'fete espace' : 'fete'; momentVu = navVu = ''; mondeVu = -1; montrer('accueil'); battre(); }
function finir() {
  fermerPlein(); minuteries.forEach(clearInterval); racine.className = '';
  poses.forEach(function (e) { if (e.parentNode) { e.parentNode.removeChild(e); } });
  window.fete = null; try { localStorage.removeItem('fete-theme'); localStorage.removeItem('fete-liste'); } catch (e) {}
  majActus(); afficherResultat(true); afficherProchain(); chargerAgenda(); reprendre();
}
window.fete = {
  // la veille ne s'installe ni pendant la soirée, ni pendant un plein écran
  eveille: function () { var t = ici(); return !!plein || (t > h(0, 18, 0) && t < h(1, 6, 0) && (espace || enLecture || t < h(1, 1, 0))); },
  occupe: function () { return !!plein || enLecture || espace; }
};
racine.className = espace ? 'fete espace' : 'fete';
construire();
var annonce = el('div'); annonce.id = 'f-annonce'; poser(document.body, annonce);
var toileCiel = ciel.querySelector('canvas'); feuxCiel = new Feux(toileCiel, Math.max(300, ciel.clientWidth || 640), Math.max(150, ciel.clientHeight || 270));
battre(); chargerNuit(); chargerAgenda();
tousLes(1000, battre); tousLes(30 * 60000, chargerNuit);
tousLes(45000, function () { if (!espace && !plein && visible('v-accueil') && moment(ici()) === 'nuit') { feuxCiel.salve(2); } }); // la nuit, quelques fusées de temps en temps
}());
