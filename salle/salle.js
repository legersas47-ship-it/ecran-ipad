// Mon salon en 3D : la pièce du plan de l'appart (appart/plan.json), vue à la première personne.
// Rendu en basse définition puis agrandi sans lissage : l'effet « pixels » de l'appart.
// Le volant : l'inclinaison du téléphone (comme une roue) fait tourner la vue.
(function () {
  'use strict';

  var V = 0.1, TAU = Math.PI * 2; // 1 case du plan = 10 cm
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(cur, goal, rate, dt) { return cur + (goal - cur) * (1 - Math.exp(-rate * dt)); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function param(n) { var m = new RegExp('[?&]' + n + '=(-?[0-9.]+)').exec(window.location.search); return m ? parseFloat(m[1]) : null; }
  function $(id) { return document.getElementById(id); }
  function hash(a, b, c) {
    var h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul((c | 0) + 7, -2048144777);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0);
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hex(c) { return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; }
  function mixc(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

  var canvas = $('c'), renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance' });
  } catch (e) {
    $('intro').innerHTML = '<h1>Oups</h1><p>Ce navigateur n\'arrive pas à afficher la 3D.</p>';
    return;
  }
  renderer.setPixelRatio(1);
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(70, 1, 0.05, 60);
  var root = new THREE.Group();
  scene.add(root);

  // ───── matières et textures ─────
  var mats = {};
  function col(c) { return new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255); }
  function mat(c, em) {
    var k = c.join() + '|' + (em || 0);
    if (!mats[k]) {
      mats[k] = new THREE.MeshStandardMaterial({ color: col(c), roughness: 1, metalness: 0,
        emissive: em ? col(c) : new THREE.Color(0, 0, 0), emissiveIntensity: em || 0 });
    }
    return mats[k];
  }
  function canvasTex(w, h, draw, rx, ry) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    if (rx) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
    return t;
  }
  function texMat(tex, em) {
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0,
      emissive: em ? new THREE.Color(1, 1, 1) : new THREE.Color(0, 0, 0), emissiveMap: em ? tex : null, emissiveIntensity: em || 0 });
  }

  // boîte en cases du plan : x, y = plan (cases), z = hauteur ; bornes [début, fin[
  function B(x0, y0, z0, x1, y1, z1, c, em) {
    var m = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) * V, (z1 - z0) * V, (y1 - y0) * V),
      (c instanceof THREE.Material) ? c : mat(c, em));
    m.position.set((x0 + x1) / 2 * V, (z0 + z1) / 2 * V, (y0 + y1) / 2 * V);
    root.add(m);
    return m;
  }
  var leafMats = [new THREE.MeshStandardMaterial({ color: col([40, 110, 60]), roughness: 1, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: col([62, 134, 74]), roughness: 1, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: col([30, 88, 52]), roughness: 1, flatShading: true })];
  function plant(cx, cy, z0, z1, r, seed) {
    var R = rng(seed), i, n = 6;
    B(cx - 0.5, cy - 0.5, z0, cx + 0.5, cy + 0.5, z1 - r * 0.6, [70, 50, 36]);
    for (i = 0; i < n; i++) {
      var a = R() * TAU, d = R() * r * 0.7, s = r * (0.5 + R() * 0.35);
      var m = new THREE.Mesh(new THREE.IcosahedronGeometry(s * V, 0), leafMats[i % 3]);
      m.position.set((cx + Math.cos(a) * d) * V, (z1 - r * 0.5 + (R() - 0.3) * r) * V, (cy + Math.sin(a) * d) * V);
      root.add(m);
    }
  }
  function monstera(cx, cy, z0, seed) {
    var R = rng(seed), i;
    B(cx - 0.4, cy - 0.4, z0, cx + 0.4, cy + 0.4, z0 + 11, [70, 50, 36]);
    for (i = 0; i < 9; i++) {
      var a = i / 9 * TAU + R() * 0.5, up = z0 + 8 + R() * 10, out = 3 + R() * 6;
      var m = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2 * V, 0), leafMats[i % 3]);
      m.scale.set(1, 0.18, 0.75);
      m.position.set((cx + Math.cos(a) * out) * V, up * V, (cy + Math.sin(a) * out) * V);
      m.rotation.y = -a; m.rotation.z = 0.35;
      root.add(m);
    }
  }

  var texFloor = canvasTex(64, 64, function (g) {
    var r, x;
    for (r = 0; r < 8; r++) {
      var off = (r * 21) % 64;
      for (x = -64; x < 64; x += 40) {
        var px = x + off, v = (hash(Math.floor((px + 64) / 40), r, 1) % 5) - 2;
        g.fillStyle = hex([198 + v * 7, 150 + v * 6, 96 + v * 4]);
        g.fillRect(px, r * 8, 39, 7);
        g.fillStyle = 'rgba(120,70,30,0.18)';
        g.fillRect(px + 3 + (v + 2) * 6, r * 8 + 2, 10, 1);
        g.fillStyle = 'rgba(70,40,18,0.3)'; g.fillRect(px + 39, r * 8, 1, 8);
      }
      g.fillStyle = 'rgba(70,40,18,0.28)'; g.fillRect(0, r * 8 + 7, 64, 1);
    }
  }, 3.83, 5);
  var texLow = canvasTex(64, 64, function (g) {
    var r, x;
    for (r = 0; r < 8; r++) {
      for (x = 0; x < 64; x += 32) {
        var v = (hash(x, r, 5) % 5) - 2;
        g.fillStyle = hex([176 + v * 5, 132 + v * 5, 88 + v * 4]); g.fillRect(x, r * 8, 31, 7);
      }
      g.fillStyle = 'rgba(70,40,18,0.5)'; g.fillRect(0, r * 8 + 7, 64, 1);
    }
  }, 3, 3.2);
  var texMarble = canvasTex(32, 32, function (g, w, h) {
    var x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var q = hash(x, y, 3), c = (q % 17 === 0 || (x + y * 2) % 11 === 0 && q % 3 === 0) ? [214, 186, 178] : [138 + (q % 5) * 3, 56 + (q % 4) * 2, 44 + (q % 3) * 2];
      g.fillStyle = hex(c); g.fillRect(x, y, 1, 1);
    }
  });
  var texRug = canvasTex(68, 52, function (g) {
    var Wc = 17, Dc = 13, u, v;
    for (v = 0; v < Dc; v++) for (u = 0; u < Wc; u++) {
      var c;
      if (u === 0 || v === 0 || u === Wc - 1 || v === Dc - 1) c = [220, 200, 160];
      else {
        var k = (Math.abs(u - Wc / 2) + Math.abs(v - Dc / 2)) | 0;
        c = k % 4 === 0 ? [230, 214, 176] : (k % 4 === 2 ? [126, 91, 42] : [180, 130, 60]);
      }
      g.fillStyle = hex(c); g.fillRect(u * 4, v * 4, 4, 4);
    }
  });
  var texPoster = canvasTex(24, 32, function (g) {
    g.fillStyle = '#1f3a5a'; g.fillRect(0, 0, 24, 32);
    g.fillStyle = '#f2b134'; g.beginPath(); g.arc(12, 13, 7, 0, TAU); g.fill();
    g.fillStyle = '#ee6c4d'; g.beginPath(); g.moveTo(0, 32); g.lineTo(0, 22); g.lineTo(9, 15); g.lineTo(18, 25); g.lineTo(24, 20); g.lineTo(24, 32); g.fill();
    g.fillStyle = '#5cc8bd'; g.beginPath(); g.moveTo(0, 32); g.lineTo(0, 27); g.lineTo(7, 23); g.lineTo(15, 30); g.lineTo(24, 26); g.lineTo(24, 32); g.fill();
    g.fillStyle = '#f8e9c4'; g.fillRect(3, 3, 2, 2); g.fillRect(19, 6, 2, 2); g.fillRect(8, 2, 1, 1);
  });

  // ───── la pièce (coordonnées locales : x 0–46, y 0–60 cases ; hauteur sous plafond 27) ─────
  var WALL = [233, 230, 224], BASE = [214, 208, 198], CEIL = [240, 238, 232];
  var HC = 27;
  // sol surélevé de 60 cm, plafond, plinthes
  var floor = new THREE.Mesh(new THREE.PlaneGeometry(46 * V, 60 * V), texMat(texFloor));
  floor.rotation.x = -Math.PI / 2; floor.position.set(2.3, 0, 3.0); root.add(floor);
  B(0, 0, HC, 46, 60, HC + 1, CEIL);
  // murs : fond (cheminée), face (guitare), gauche pleine (cuisine), façade avec la grande fenêtre
  B(46, -2, -7, 48, 62, HC + 1, WALL);
  B(-2, -2, -7, 48, 0, HC + 1, WALL);
  B(-2, -2, -7, 0, 23, HC + 1, WALL);
  B(0, 60, -7, 20, 62, HC + 1, WALL);
  B(34, 60, -7, 48, 62, HC + 1, WALL);
  B(20, 60, -7, 34, 62, 9, WALL);
  B(20, 60, 23, 34, 62, HC + 1, WALL);
  // plinthes
  B(0.0, 0, 0, 46, 0.6, 1, BASE); B(45.4, 0, 0, 46, 60, 1, BASE); B(0, 59.4, 0, 20, 60, 1, BASE); B(34, 59.4, 0, 46, 60, 1, BASE);
  B(0, 0, 0, 0.6, 23, 1, BASE);
  // fenêtre : cadre blanc et croisillon
  var FR = [244, 244, 240];
  B(19.6, 59.2, 8.6, 34.4, 60.6, 9.6, FR); B(19.6, 59.2, 22.6, 34.4, 60.6, 23.6, FR);
  B(19.6, 59.2, 9, 20.6, 60.6, 23, FR); B(33.4, 59.2, 9, 34.4, 60.6, 23, FR);
  B(26.6, 59.4, 9, 27.4, 60.4, 23, FR);
  B(26.6 - 6.4, 59.5, 15.6, 26.6 + 6.4 + 0.8, 60.3, 16.2, FR);

  // dehors : ciel du moment et toits de Bordeaux
  var skyTex = null, skyMesh;
  function paintSky(h, nightF) {
    var SK = { nuit: [[11, 18, 48], [42, 74, 114]], aube: [[42, 35, 88], [253, 213, 142]], jour: [[47, 137, 173], [191, 224, 187]], soir: [[20, 35, 63], [246, 177, 90]] };
    var HR = [[0, 'nuit'], [5.5, 'nuit'], [7.5, 'aube'], [10, 'jour'], [17, 'jour'], [19.5, 'soir'], [22, 'nuit'], [24, 'nuit']], i = 0, hh = mod(h, 24);
    while (hh > HR[i + 1][0]) i++;
    var a = HR[i], b = HR[i + 1], t = (hh - a[0]) / (b[0] - a[0]);
    var top = mixc(SK[a[1]][0], SK[b[1]][0], t), bot = mixc(SK[a[1]][1], SK[b[1]][1], t);
    var c = document.createElement('canvas'); c.width = 160; c.height = 64;
    var g = c.getContext('2d'), y, R = rng(7), x;
    for (y = 0; y < 64; y++) { g.fillStyle = hex(mixc(top, bot, Math.pow(y / 63, 0.8))); g.fillRect(0, y, 160, 1); }
    if (nightF > 0.4) { g.fillStyle = 'rgba(248,233,196,' + (nightF * 0.9) + ')'; for (i = 0; i < 40; i++) g.fillRect(R() * 160 | 0, R() * 34 | 0, 1, 1); }
    var p = (hh - 6) / 14;
    if (p > 0 && p < 1) { g.fillStyle = '#f8e9c4'; g.beginPath(); g.arc(14 + p * 132, 40 - Math.sin(p * Math.PI) * 30, 5, 0, TAU); g.fill(); }
    else { g.fillStyle = '#e8eefc'; g.beginPath(); g.arc(120, 14, 4, 0, TAU); g.fill(); g.fillStyle = hex(top); g.beginPath(); g.arc(122, 13, 3.4, 0, TAU); g.fill(); }
    var roofs = nightF > 0.5 ? [28, 34, 56] : mixc([88, 98, 120], [60, 70, 96], nightF);
    for (x = 0; x < 160; x += 2) {
      var hgt = 8 + (hash(x >> 3, 2, 9) % 12) + ((x >> 4) % 3) * 3;
      g.fillStyle = hex(roofs); g.fillRect(x, 64 - hgt, 2, hgt);
      if (nightF > 0.4 && hash(x, 4, 5) % 7 === 0) { g.fillStyle = '#f2b134'; g.fillRect(x, 64 - hgt + 3 + (hash(x, 1, 1) % 4), 1, 1); }
    }
    var t2 = new THREE.CanvasTexture(c); t2.magFilter = THREE.NearestFilter; t2.minFilter = THREE.NearestFilter;
    if (skyTex) skyTex.dispose();
    skyTex = t2;
    if (skyMesh) { skyMesh.material.map = t2; skyMesh.material.needsUpdate = true; }
    return mixc(top, bot, 0.5);
  }
  skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 10.4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  skyMesh.position.set(2.7, 3.2, 8.6); skyMesh.rotation.y = Math.PI; root.add(skyMesh);

  // ───── le salon ─────
  var BR = [94, 60, 46], BRL = [112, 74, 56], WH = [238, 236, 232], WOODT = [74, 44, 32];
  // canapé d'angle marron
  B(1, 5, 0, 4, 30, 10, BR); B(1, 5, 9, 4, 30, 10, BRL);
  B(4, 7, 0, 11, 28, 4, BR); B(4, 7, 4, 11, 17, 5, BRL); B(4, 18, 4, 11, 28, 5, BRL);
  B(4, 5, 0, 11, 7, 8, BR); B(4, 28, 0, 11, 30, 8, BR);
  B(4, 7, 5, 6, 17, 9, BRL); B(4, 18, 5, 6, 28, 9, BRL);
  B(5.5, 9, 5, 7.5, 14, 9, [196, 104, 52]);
  // méridienne
  B(11, 22, 0, 25, 30, 4, BR); B(11, 22, 4, 25, 28, 5, BRL); B(11, 28, 0, 25, 30, 6, BR);
  // table d'appoint, lampe orange et monstera
  B(1, 1, 0, 5, 5, 6, [120, 84, 54]); B(2.6, 2.6, 6, 3.4, 3.4, 8, [60, 60, 60]);
  var lampShade = B(1, 1, 8, 4.4, 4.4, 11.5, [232, 122, 40], 0.75);
  B(7, 2, 0, 9, 4, 4, [196, 104, 52]); plant(8, 3, 4, 21, 5, 11);
  // table basse
  B(15, 8, 0, 16, 9, 4, [64, 38, 28]); B(21, 8, 0, 22, 9, 4, [64, 38, 28]); B(15, 13, 0, 16, 14, 4, [64, 38, 28]); B(21, 13, 0, 22, 14, 4, [64, 38, 28]);
  B(15, 8, 4, 22, 14, 5, WOODT);
  B(16.2, 9.2, 5, 17.4, 10.4, 7.6, [40, 110, 60]); B(18, 11, 5, 19.4, 12.4, 6.6, [170, 190, 182]); B(19.4, 9.4, 5, 20.2, 10.2, 7, [236, 226, 196]);
  // tapis
  var rug = new THREE.Mesh(new THREE.PlaneGeometry(17 * V, 13 * V), texMat(texRug));
  rug.rotation.x = -Math.PI / 2; rug.position.set((14 + 17 / 2) * V, 0.012, (32 + 13 / 2) * V); root.add(rug);
  // grande table blanche près de la fenêtre, et sa chaise
  B(11, 49, 7, 36, 59, 8, [228, 224, 214]);
  B(11, 49, 0, 12, 50, 7, [200, 196, 188]); B(35, 49, 0, 36, 50, 7, [200, 196, 188]); B(11, 58, 0, 12, 59, 7, [200, 196, 188]); B(35, 58, 0, 36, 59, 7, [200, 196, 188]);
  B(13, 51, 8, 17, 55, 8.3, [190, 60, 50]); B(30, 51, 8, 34, 54, 8.6, [120, 128, 140]);
  B(23, 52, 8, 25, 54, 9.6, [236, 226, 196]);
  B(22, 45, 4, 25, 48, 5, [236, 236, 230]); B(22, 45, 5, 25, 46, 12, [240, 240, 236]);
  B(22, 45, 0, 22.8, 45.8, 4, [220, 220, 214]); B(24.2, 45, 0, 25, 45.8, 4, [220, 220, 214]); B(22, 47.2, 0, 22.8, 48, 4, [220, 220, 214]); B(24.2, 47.2, 0, 25, 48, 4, [220, 220, 214]);
  // cheminée en marbre rouge, miroir et affiche
  var marble = texMat(texMarble);
  B(42, 25, 0, 46, 38, 10, marble);
  B(42.05, 27, 0, 42.3, 36, 7, [30, 22, 20]);
  B(41.8, 26, 7, 42.1, 37, 8, [236, 231, 226]);
  B(41, 24, 10, 46, 39, 11, [150, 64, 50]);
  B(40, 24, 0, 42, 39, 1, [128, 52, 42]);
  B(40, 28, 0.5, 41.4, 33, 1.2, [120, 78, 44]);
  B(44.4, 28, 11, 45.3, 35, 19, [196, 200, 206]); B(44.8, 28.5, 11.5, 45.4, 34.5, 18.5, [150, 166, 178], 0.18);
  B(43, 35.6, 11, 44, 36.6, 14, [236, 228, 200], 0.5);
  var candleSpot = { x: 4.35, y: 1.2, z: 3.6 };
  B(45.8, 26.6, 19.6, 46, 36.4, 28.4, [18, 18, 20]);
  var poster = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.8), texMat(texPoster));
  poster.rotation.y = -Math.PI / 2; poster.position.set(4.575, 2.38, 3.15); root.add(poster);
  // meuble TV noir et télé
  B(41, 4, 0, 46, 20, 8, [44, 33, 30]); B(41, 4, 7.4, 46, 20, 8, [36, 28, 26]);
  B(42, 5, 0, 43, 6, 7, [26, 20, 18]); B(42, 18, 0, 43, 19, 7, [26, 20, 18]);
  B(43, 6.5, 8, 44, 17.5, 15.5, [18, 18, 20]);
  var tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.64), new THREE.MeshBasicMaterial({ color: 0x0c1020 }));
  tvScreen.rotation.y = -Math.PI / 2; tvScreen.position.set(4.295, 1.18, 1.18); root.add(tvScreen);
  B(44, 18.2, 8, 45, 19.4, 11, [36, 30, 30]);
  // petit meuble blanc (plante, lampe, livres, statue)
  B(41, 44, 0, 46, 57, 7, [236, 236, 234]); B(41, 44, 3, 41.2, 57, 3.4, [210, 210, 206]);
  B(41, 44, 7, 46, 57, 8, [208, 184, 144]);
  B(42, 45, 8, 45, 48, 10, [196, 104, 52]); plant(43.5, 46.5, 10, 17, 3, 21);
  B(43, 49.5, 8, 44, 50.5, 9.6, [60, 60, 60]); B(42, 49, 9.6, 45, 52, 12.4, [236, 228, 200], 0.7);
  B(42, 53, 8, 45, 55, 8.8, [190, 50, 46]); B(42, 53, 8.8, 45, 55, 9.5, [70, 70, 160]);
  B(43.4, 55.4, 8, 44.4, 56.4, 11.4, [202, 162, 62]);
  // lampe haute
  B(44, 2, 0, 45, 3, 22, [192, 160, 90]); B(43, 1, 22, 46, 4, 24, [232, 224, 202], 0.7);
  // guitare
  B(34, 2, 1, 36, 5, 7, [70, 34, 20]); B(34.4, 3.2, 1.6, 36, 3.8, 6.4, [214, 140, 40]);
  B(35, 3, 7, 36, 4, 16, [52, 36, 26]); B(35, 3, 16, 36, 4, 18, [30, 24, 20]);

  // ───── en bas, l'entrée (60 cm plus bas) : escalier, rambarde, monstera ─────
  var lowFloor = new THREE.Mesh(new THREE.PlaneGeometry(34 * V, 38 * V), texMat(texLow));
  lowFloor.rotation.x = -Math.PI / 2; lowFloor.position.set(-1.7, -0.6, 4.1); root.add(lowFloor);
  B(-34, 22, HC, 0, 60, HC + 1, CEIL);
  B(-36, 20, -7, -34, 62, HC + 1, WALL);
  B(-36, 20, -7, 0, 22, HC + 1, WALL);
  B(-36, 60, -7, -28, 62, HC + 1, WALL); B(-20, 60, -7, -12, 62, HC + 1, WALL); B(-8, 60, -7, 0, 62, HC + 1, WALL);
  B(-28, 60, -7, -20, 62, 20, [86, 62, 48]); B(-28, 60, 20, -20, 62, HC + 1, WALL);
  B(-12, 60, -7, -8, 62, 12, WALL); B(-12, 60, 12, -8, 62, 22, [150, 190, 214], 0.5); B(-12, 60, 22, -8, 62, HC + 1, WALL);
  B(-36, 20, -6.6, 0, 22, -6, BASE);
  // escalier : 5 marches qui montent vers le salon
  var s;
  for (s = 0; s < 5; s++) {
    var xa = -9 + s * 1.8;
    B(xa, 26, -6, xa + 1.8, 35, -6 + (s + 1) * 1.2, [196, 150, 96]);
  }
  // rambarde le long de l'ouverture
  var yy;
  B(0, 35, 8.6, 0.8, 60, 9.4, [60, 46, 38]);
  for (yy = 36; yy < 60; yy += 4) B(0, yy, 0, 0.6, yy + 0.6, 8.6, [60, 46, 38]);
  B(0, 35, 0, 0.5, 60, 0.9, [60, 46, 38]);
  monstera(-3, 47, -6, 5);
  B(-5, 45, -6, -1, 49, -3, [196, 104, 52]);
  B(-18, 57, -6, -12, 60, 9, [236, 234, 228]);

  // ───── lumières ─────
  var hemi = new THREE.HemisphereLight(0xcfe4ff, 0xe6dccb, 0.6); scene.add(hemi);
  function pl(color, x, y, z, dist, decay) { var l = new THREE.PointLight(color, 1, dist, decay || 1.6); l.position.set(x, y, z); scene.add(l); return l; }
  var Lsun = pl(0xfff0d0, 2.7, 1.8, 5.7, 8, 1.2);
  var Lamp = pl(0xff9a40, 0.28, 1.0, 0.28, 5.5);
  var Lfloor = pl(0xffd9a0, 4.35, 2.3, 0.25, 6.5);
  var Ltv = pl(0x6a90ff, 4.0, 1.15, 1.18, 4.5);
  var Lshelf = pl(0xffe0a8, 4.3, 1.25, 5.05, 4.5);
  var Lcandle = pl(0xffb060, candleSpot.x, 1.2, candleSpot.z, 3);
  var Lhall = pl(0xffe8c0, -1.7, 1.6, 4.1, 6, 1.4);
  scene.background = new THREE.Color(0x0b1230);

  function hourNow() { var h = param('h'), d = new Date(); return h !== null ? h : d.getHours() + d.getMinutes() / 60; }
  function nightAt(h) { h = mod(h, 24); return h < 6 ? 1 : h < 8 ? 1 - (h - 6) / 2 : h < 18 ? 0 : h < 21 ? (h - 18) / 3 : 1; }
  var tvOn = 0;
  function applyTime() {
    var h = hourNow(), n = nightAt(h), day = 1 - n;
    var sky = paintSky(h, n);
    var tint = mixc(sky, [255, 250, 240], 0.55 * day);
    hemi.color.setRGB(tint[0] / 255, tint[1] / 255, tint[2] / 255);
    hemi.intensity = lerp(0.2, 0.72, day);
    Lsun.intensity = lerp(0.0, 0.7, day);
    var evening = 0.35 + 0.65 * n;
    Lamp.intensity = 1.1 * evening; Lfloor.intensity = 1.0 * evening; Lshelf.intensity = 0.6 * evening;
    Lcandle.intensity = 0.35 * (0.5 + n); Lhall.intensity = lerp(0.35, 0.55, n);
    lampShade.material.emissiveIntensity = lerp(0.3, 0.95, n);
    tvOn = n > 0.45 ? 1 : 0;
    Ltv.intensity = 0.0;
  }

  // ───── le volant : l'inclinaison du téléphone ─────
  var steer = { mode: 'attente', ang: 0, raw: 0, ref: 0, flip: 1, cal: 0, cs: 0, cc: 0, got: false, wait: 0, fixed: param('a') };
  var DEAD = 0.1, FULL = 0.8; // 6° de zone morte, plein braquage à 46°
  function wrapA(a) { return a - TAU * Math.round(a / TAU); }
  function onMotion(e) {
    var a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.x === undefined) return;
    steer.got = true;
    if (Math.sqrt(a.x * a.x + a.y * a.y) < 3) return; // téléphone à plat : pas d'angle
    steer.raw = Math.atan2(a.x, a.y);
  }
  var msgTimer = 0;
  function say(text, secs) {
    var m = $('msg'); m.textContent = text; m.className = 'show';
    clearTimeout(msgTimer); msgTimer = setTimeout(function () { m.className = ''; }, (secs || 3) * 1000);
  }
  function recenter() { steer.cal = 1.2; steer.cs = 0; steer.cc = 0; say('Tiens le téléphone droit, comme un volant…', 1.6); }
  function listen() {
    window.addEventListener('devicemotion', onMotion);
    steer.mode = 'tilt'; steer.wait = 3; steer.got = false;
    var s = document.getElementsByClassName('small'), i;
    for (i = 0; i < s.length; i++) s[i].style.display = 'block';
    recenter();
  }
  function noSensor(text) {
    steer.mode = 'edges'; $('hud').className = 'on edges';
    say(text, 5);
  }
  function begin(withSensor) {
    $('intro').style.display = 'none';
    $('hud').className = 'on';
    if (!withSensor) { noSensor('Boutons : ◀ ▶ pour tourner, ▲ ▼ pour avancer et reculer.'); return; }
    var DM = window.DeviceMotionEvent;
    if (DM && typeof DM.requestPermission === 'function') {
      DM.requestPermission().then(function (r) {
        if (r === 'granted') listen(); else noSensor('Capteur refusé : utilise les boutons à l\'écran.');
      }).catch(function () { noSensor('Capteur indisponible : utilise les boutons à l\'écran.'); });
    } else listen();
  }
  $('go').addEventListener('click', function () { begin(true); });
  $('nogo').addEventListener('click', function () { begin(false); });
  $('recenter').addEventListener('click', recenter);
  $('invert').addEventListener('click', function () { steer.flip = -steer.flip; say(steer.flip > 0 ? 'Sens normal' : 'Sens inversé', 1.6); });

  var held = { f: 0, b: 0, l: 0, r: 0 };
  function bindPad(id, key) {
    var el = $(id);
    function on(e) { e.preventDefault(); held[key] = 1; el.classList.add('on'); }
    function off(e) { e.preventDefault(); held[key] = 0; el.classList.remove('on'); }
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('touchcancel', off, { passive: false });
    el.addEventListener('mousedown', on);
    el.addEventListener('mouseup', off);
    el.addEventListener('mouseleave', off);
  }
  bindPad('padF', 'f'); bindPad('padB', 'b'); bindPad('padL', 'l'); bindPad('padR', 'r');
  var KEYS = { ArrowUp: 'f', w: 'f', z: 'f', ArrowDown: 'b', s: 'b', ArrowLeft: 'l', a: 'l', q: 'l', ArrowRight: 'r', d: 'r' };
  window.addEventListener('keydown', function (e) { var k = KEYS[e.key]; if (k) { held[k] = 1; e.preventDefault(); } });
  window.addEventListener('keyup', function (e) { var k = KEYS[e.key]; if (k) held[k] = 0; });
  document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });

  // ───── le joueur et les meubles qu'on ne traverse pas ─────
  var me = { x: 1.5, z: 3.9, yaw: 0, speed: 0, turn: 0, bob: 0 };
  var px = param('x'), pz = param('z'), py = param('yaw');
  if (px !== null) me.x = px; if (pz !== null) me.z = pz; if (py !== null) me.yaw = py * Math.PI / 180;
  var RAD = 0.28;
  var SOLID = [[1, 5, 11, 30], [11, 22, 25, 30], [1, 1, 5, 5], [6.5, 1.5, 9.5, 4.5], [15, 8, 22, 14], [11, 49, 36, 59], [22, 45, 25, 48],
    [40, 24, 46, 39], [41, 4, 46, 20], [41, 44, 46, 57], [43, 1, 46, 4], [34, 2, 36, 5]];
  function blocked(x, z) {
    if (x < RAD || x > 4.6 - RAD || z < RAD || z > 6.0 - RAD) return true;
    var i, b;
    for (i = 0; i < SOLID.length; i++) {
      b = SOLID[i];
      if (x > b[0] * V - RAD && x < b[2] * V + RAD && z > b[1] * V - RAD && z < b[3] * V + RAD) return true;
    }
    return false;
  }

  // ───── affichage ─────
  var cw = 1, ch = 1;
  function resize() {
    cw = window.innerWidth; ch = window.innerHeight;
    var k = Math.max(2, Math.round(Math.min(cw, ch) / 180));
    renderer.setSize(Math.floor(cw / k), Math.floor(ch / k), false);
    camera.aspect = cw / ch;
    camera.fov = camera.aspect < 1 ? 92 : 68;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  resize();
  applyTime();
  setInterval(applyTime, 60 * 1000);

  var wheelEl = $('wheelsvg'), lastDeg = 999;
  function step(dt, now) {
    var turnIn = 0;
    if (steer.fixed !== null) turnIn = steer.fixed * Math.PI / 180;
    else if (steer.mode === 'tilt') {
      if (!steer.got) {
        steer.wait -= dt;
        if (steer.wait < 0) noSensor('Pas de capteur détecté : utilise les boutons à l\'écran.');
      } else if (steer.cal > 0) {
        steer.cal -= dt; steer.cs += Math.sin(steer.raw); steer.cc += Math.cos(steer.raw);
        if (steer.cal <= 0) { steer.ref = Math.atan2(steer.cs, steer.cc); say('Tourne le volant · pouce droit = avancer', 3.5); }
      } else turnIn = -wrapA(steer.raw - steer.ref) * steer.flip;
    }
    steer.ang = ease(steer.ang, clamp(turnIn, -1.2, 1.2), 12, dt);
    var a = Math.abs(steer.ang), curve = a < DEAD ? 0 : Math.pow(clamp((a - DEAD) / (FULL - DEAD), 0, 1), 1.2);
    var turnGoal = (steer.ang < 0 ? -1 : 1) * curve * 2.0 + (held.r - held.l) * 1.5;
    me.turn = ease(me.turn, clamp(turnGoal, -2.3, 2.3), 10, dt);
    me.yaw += me.turn * dt;
    var speedGoal = (held.f - held.b * 0.6) * 1.5;
    me.speed = ease(me.speed, speedGoal, 7, dt);
    var dx = Math.cos(me.yaw) * me.speed * dt, dz = Math.sin(me.yaw) * me.speed * dt;
    if (!blocked(me.x + dx, me.z)) me.x += dx;
    if (!blocked(me.x, me.z + dz)) me.z += dz;
    me.bob += Math.abs(me.speed) * dt * 5.2;
    camera.position.set(me.x, 1.62 + Math.sin(me.bob) * 0.022 * clamp(Math.abs(me.speed), 0, 1), me.z);
    camera.lookAt(me.x + Math.cos(me.yaw), 1.62 + Math.sin(me.bob * 0.5) * 0.008, me.z + Math.sin(me.yaw));
    camera.rotateZ(-me.turn * 0.025);
    // la télé vit le soir
    if (tvOn) {
      var f = 0.55 + 0.25 * Math.sin(now * 0.0021) + 0.12 * Math.sin(now * 0.0071 + 1);
      Ltv.intensity = f * 0.9;
      tvScreen.material.color.setRGB(0.1 + f * 0.35, 0.18 + f * 0.4, 0.45 + f * 0.5);
    } else { Ltv.intensity = 0; tvScreen.material.color.setRGB(0.04, 0.05, 0.08); }
    Lcandle.intensity = (0.2 + 0.15 * Math.sin(now * 0.013) + 0.08 * Math.sin(now * 0.031)) * (0.5 + (1 - nightAt(hourNow()) < 0.5 ? 0.5 : 0));
    var deg = Math.round(steer.ang * 180 / Math.PI * steer.flip * 1);
    if (deg !== lastDeg) { lastDeg = deg; wheelEl.style.transform = 'rotate(' + Math.round(steer.ang * 180 / Math.PI) + 'deg)'; }
  }

  var last = 0;
  function frame(now) {
    window.requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    step(dt, now);
    renderer.render(scene, camera);
  }
  window.requestAnimationFrame(frame);
  window.__salle = { me: me, steer: steer, held: held };
})();
