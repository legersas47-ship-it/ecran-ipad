// NYM · Kessa : le jardin d'astronome.
// Un jardin de nuit qui pousse tout seul : tout est calculé à partir de l'horloge
// (date de plantation + durée), donc il « tourne » même quand l'écran est fermé.
// Compatible iOS 12 (iPad mini 2) : ni « ?. », ni « ?? », ni champs de classe, ni Pointer Events.
(function () {
  'use strict';

  var W = 1024, H = 768, TAU = Math.PI * 2, NB = 18, COLS = 6;
  var C = {
    night: '#14233f', cream: '#f8e9c4', coral: '#ee6c4d', mustard: '#f2b134', teal: '#1f6f78',
    aqua: '#5cc8bd', rose: '#c2486a', plum: '#4c1d52', ink: '#1c1236', sand: '#f6b15a'
  };
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });
  var view = { s: 1, x: 0, y: 0, dpr: 1 };
  var bg = null, bgNight = 0, bgLit = -1, soil = null;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mod(a, n) { return ((a % n) + n) % n; }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mix(a, b, t) {
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), out = 0;
    [16, 8, 0].forEach(function (k) { out |= Math.round(lerp((x >> k) & 255, (y >> k) & 255, t)) << k; });
    return '#' + ('00000' + out.toString(16)).slice(-6);
  }
  function param(n) { var m = new RegExp('[?&]' + n + '=(-?[0-9.]+)').exec(window.location.search); return m ? parseFloat(m[1]) : null; }
  var EMBED = /[?&]embed=1/.test(window.location.search);
  var RETOUR = /[?&]retour=1/.test(window.location.search);
  var DEBUG = param('avance') !== null; // ?avance=minutes : pour tester, rien n'est sauvegardé
  var SKEW = (param('avance') || 0) * 60000;
  function now() { return Date.now() + SKEW; }
  function hourNow() {
    var h = param('h');
    if (h !== null) return h;
    var d = new Date(now());
    return d.getHours() + d.getMinutes() / 60;
  }

  // ───── dessin ─────
  function circle(g, x, y, r, color) { g.fillStyle = color; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fill(); }
  function oval(g, x, y, rx, ry, color, rot) { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot || 0, 0, TAU); g.fill(); }
  function poly(g, pts, color) {
    g.fillStyle = color; g.beginPath(); g.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath(); g.fill();
  }
  function seg(g, x1, y1, x2, y2, color, w) {
    g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  function rrect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    g.lineTo(x + w, y + h - r); g.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    g.lineTo(x + r, y + h); g.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    g.lineTo(x, y + r); g.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5); g.closePath();
  }
  function txt(g, s, x, y, size, color, align, weight) {
    g.font = (weight || 'bold') + ' ' + size + 'px "Avenir Next", Avenir, "Helvetica Neue", Helvetica, Arial, sans-serif';
    g.fillStyle = color; g.textAlign = align || 'left'; g.textBaseline = 'middle';
    g.fillText(s, x, y);
  }
  function ridge(g, fn, color) {
    g.fillStyle = color; g.beginPath(); g.moveTo(-1500, H + 1500);
    for (var x = -1500; x <= W + 1500; x += 16) g.lineTo(x, fn(x));
    g.lineTo(W + 1500, H + 1500); g.closePath(); g.fill();
  }
  function coin(g, x, y, r) { circle(g, x, y, r, C.mustard); circle(g, x, y, r * 0.62, '#f8d266'); circle(g, x, y, r * 0.28, C.mustard); }
  function star4(g, x, y, s, color) {
    poly(g, [x, y - s, x + s * 0.22, y - s * 0.22, x + s, y, x + s * 0.22, y + s * 0.22,
      x, y + s, x - s * 0.22, y + s * 0.22, x - s, y, x - s * 0.22, y - s * 0.22], color);
  }

  // ───── le ciel : l'heure, la vraie lune ─────
  var SKIES = {
    nuit: ['#0b1230', '#101a3e', '#14254c', '#1a3159', '#213d66', '#2a4a72', '#35577c', '#4a5f8a'],
    aube: ['#2a2358', '#4a3170', '#75407c', '#a95080', '#d9687a', '#f28b72', '#f9b178', '#fdd58e'],
    jour: ['#1f6f9a', '#2f89ad', '#47a3b8', '#66bbbd', '#8ed0bd', '#bfe0bb', '#efe9bd', '#fbd98f'],
    soir: ['#14233f', '#17394f', '#1f5a68', '#2f807c', '#74b59a', '#f2d492', '#f6b15a', '#ee7b4d']
  };
  var HOURS = [[0, 'nuit'], [5.5, 'nuit'], [7.5, 'aube'], [10, 'jour'], [17, 'jour'], [19.5, 'soir'], [22, 'nuit'], [24, 'nuit']];
  function skyAt(hour) {
    var h = mod(hour, 24), i = 0;
    while (h > HOURS[i + 1][0]) i++;
    var a = HOURS[i], b = HOURS[i + 1], t = (h - a[0]) / (b[0] - a[0]);
    return {
      bands: SKIES[a[1]].map(function (c, k) { return mix(c, SKIES[b[1]][k], t); }),
      night: (a[1] === 'nuit' ? 1 - t : 0) + (b[1] === 'nuit' ? t : 0)
    };
  }
  var SYNODIC = 29.530588853 * 86400000, NEWMOON = 947182440000;
  function moonPhase() { return mod((now() - NEWMOON) / SYNODIC, 1); }
  var PHASES = ['Nouvelle lune', 'Premier quartier', 'Pleine lune', 'Dernier quartier'];
  function marketIdx() { return Math.floor(mod(moonPhase() + 0.125, 1) * 4) % 4; }
  function marketDays() { return (((marketIdx() + 1) / 4) - mod(moonPhase() + 0.125, 1)) * 29.53; }

  function drawMoon(g, cx, cy, r, p, dark, alpha) {
    g.globalAlpha = alpha;
    circle(g, cx, cy, r + 10, 'rgba(248,233,196,0.10)');
    circle(g, cx, cy, r, dark);
    var k = Math.cos(p * TAU), waxing = p < 0.5;
    g.fillStyle = C.cream; g.beginPath();
    g.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, !waxing);
    g.ellipse(cx, cy, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, waxing ? k > 0 : k < 0);
    g.fill();
    g.globalAlpha = 1;
  }

  // étoiles qui tournent avec le ciel, et la constellation du jardinier
  var STARS = (function () {
    var r = rng(77), out = [];
    for (var i = 0; i < 170; i++) out.push({ a: r() * TAU, d: 40 + r() * 900, s: 1.5 + r() * 3.5 });
    return out;
  })();
  var CONST = (function () {
    var r = rng(2026), out = [], x = 150, y = 120;
    for (var i = 0; i < 24; i++) {
      out.push([x, y]);
      x += 34 + r() * 30; y += (r() - 0.45) * 70;
      if (y < 40) y = 40 + r() * 20; if (y > 250) y = 250 - r() * 20;
      if (x > 640) { x = 150 + r() * 60; y = 70 + r() * 150; }
    }
    return out;
  })();
  function litStars() { return Math.min(CONST.length, Math.floor(S.harvests / 6)); }

  function buildBg() {
    var hour = hourNow(), sky = skyAt(hour), n = sky.night;
    bgNight = n; bgLit = litStars();
    function dk(c) { return mix(c, '#0d1330', n * 0.62); }
    soil = [dk('#3a1646'), dk('#5d2663'), dk('#6d2f6f'), dk('#8f4a88')];
    if (!bg) bg = document.createElement('canvas');
    bg.width = canvas.width; bg.height = canvas.height;
    var g = bg.getContext('2d');
    g.setTransform(view.dpr * view.s, 0, 0, view.dpr * view.s, view.dpr * view.x, view.dpr * view.y);
    var tops = [-1500, 110, 185, 250, 305, 350, 395, 438];
    sky.bands.forEach(function (color, i) {
      ridge(g, function (x) { return tops[i] + Math.sin(x * 0.007 + i * 1.7) * (i ? 9 : 0); }, color);
    });
    // étoiles
    var rot = (now() / 86164000) * TAU, i, st, sx, sy;
    g.globalAlpha = 0.12 + n * 0.88;
    for (i = 0; i < STARS.length; i++) {
      st = STARS[i];
      sx = W / 2 + Math.cos(st.a + rot) * st.d; sy = 380 + Math.sin(st.a + rot) * st.d * 0.7;
      if (sy < 395 && sy > -40 && sx > -40 && sx < W + 40) star4(g, sx, sy, st.s, C.cream);
    }
    g.globalAlpha = 1;
    // constellation : une étoile de plus toutes les 6 récoltes
    var lit = litStars();
    g.globalAlpha = 0.2 + n * 0.8;
    for (i = 1; i < lit; i++) seg(g, CONST[i - 1][0], CONST[i - 1][1], CONST[i][0], CONST[i][1], 'rgba(248,233,196,0.38)', 1.6);
    for (i = 0; i < lit; i++) { circle(g, CONST[i][0], CONST[i][1], 11, 'rgba(248,233,196,0.14)'); star4(g, CONST[i][0], CONST[i][1], 7, C.cream); }
    if (lit < CONST.length) { g.strokeStyle = 'rgba(248,233,196,0.3)'; g.lineWidth = 1.5; g.beginPath(); g.arc(CONST[lit][0], CONST[lit][1], 6, 0, TAU); g.stroke(); }
    g.globalAlpha = 1;
    // le soleil suit l'heure, la lune a sa vraie phase
    var p = (hour - 6) / 14;
    if (p > -0.03 && p < 1.03) {
      var px = 110 + p * 800, py = 450 - Math.sin(clamp(p, 0, 1) * Math.PI) * 235;
      [[96, 'rgba(248,233,196,0.16)'], [76, 'rgba(248,233,196,0.28)'], [56, C.cream]].forEach(function (a) { circle(g, px, py, a[0], a[1]); });
    }
    drawMoon(g, 880, 110, 40, moonPhase(), sky.bands[1], 0.25 + n * 0.75);
    // collines et champ
    ridge(g, function (x) { return 408 + Math.sin(x * 0.006 + 1) * 12; }, dk('#b84d62'));
    ridge(g, function (x) { return 436 + Math.sin(x * 0.0057 + 2.2) * 14 + Math.sin(x * 0.014) * 5; }, dk('#8f2f5a'));
    ridge(g, function (x) { return 462 + Math.sin(x * 0.004 + 0.4) * 6; }, dk('#6a2750'));
    for (var r = 0; r < 3; r++) {
      var sc = 0.78 + r * 0.11, ry = 450 + r * 92;
      oval(g, W / 2, ry + 6 * sc, (390 + r * 40) * sc * 1.25, 46 * sc, dk(r % 2 ? '#7d2754' : '#74234f'));
    }
  }

  // ───── les plantes ─────
  var CROPS = [
    { nom: 'Lumifleur', seed: 3, sell: 6, dur: 20 * 60000, col: C.aqua },
    { nom: 'Perle-pomme', seed: 10, sell: 28, dur: 90 * 60000, col: '#f08fb0' },
    { nom: 'Sablier-vigne', seed: 40, sell: 150, dur: 5 * 3600000, col: C.mustard },
    { nom: 'Arbre-comète', seed: 150, sell: 650, dur: 12 * 3600000, col: C.coral }
  ];
  var UPS = [
    { id: 'serre', nom: 'Serre étoilée', desc: 'Les graines poussent 15 % plus vite', cost: [60, 150, 350, 800] },
    { id: 'panier', nom: 'Panier d\u2019astronome', desc: 'Tout se vend 10 % plus cher', cost: [50, 120, 260, 520, 1000] },
    { id: 'lanterne', nom: 'Lanterne de veille', desc: 'Les fruits mûrs se fanent moins vite', cost: [80, 240, 700] }
  ];

  function freshState() {
    var plots = [], open = [];
    for (var i = 0; i < NB; i++) { plots.push(null); open.push(i >= 12); }
    return { v: 1, coins: 12, plots: plots, open: open, stock: [0, 0, 0, 0], val: [0, 0, 0, 0],
      up: { serre: 0, panier: 0, lanterne: 0 }, harvests: 0 };
  }
  function load() {
    try { var s = JSON.parse(window.localStorage.getItem('kessa-jardin')); if (s && s.v === 1) return s; } catch (e) {}
    return freshState();
  }
  var S = load();
  function save() { if (DEBUG) return; try { window.localStorage.setItem('kessa-jardin', JSON.stringify(S)); } catch (e) {} }

  function progress(pl) { return clamp((now() - pl.t0) / pl.dur, 0, 1); }
  function ripe(pl) { return now() >= pl.t0 + pl.dur; }
  function freshness(pl) {
    var win = Math.max(CROPS[pl.c].dur * 1.5, 3 * 3600000) * (1 + S.up.lanterne);
    return 1 - 0.6 * clamp((now() - pl.t0 - pl.dur) / win, 0, 1);
  }
  function neighbors(i) {
    var r = Math.floor(i / COLS), c = i % COLS, out = [];
    if (c > 0) out.push(i - 1); if (c < COLS - 1) out.push(i + 1);
    if (r > 0) out.push(i - COLS); if (r < 2) out.push(i + COLS);
    return out;
  }
  // voisins : une espèce « compagne » (la suivante ou la précédente du cycle) donne +20 %, la même espèce -10 %
  function synergy(i, c) {
    var m = 1;
    neighbors(i).forEach(function (j) {
      var q = S.plots[j]; if (!q) return;
      var d = mod(q.c - c, 4);
      if (d === 1 || d === 3) m += 0.2; else if (d === 0) m -= 0.1;
    });
    return clamp(m, 0.6, 1.8);
  }
  function mk(c) { return c === marketIdx() ? 1.6 : 1; }
  function pan() { return 1 + 0.1 * S.up.panier; }
  function stockValue() {
    var v = 0; for (var c = 0; c < 4; c++) v += S.val[c] * mk(c) * pan();
    return Math.round(v);
  }
  function openCount() { var n = 0; S.open.forEach(function (o) { if (o) n++; }); return n; }
  function unlockCost() { return Math.round(25 * Math.pow(1.5, openCount() - 6)); }
  function ripeList() { var l = []; for (var i = 0; i < NB; i++) if (S.plots[i] && ripe(S.plots[i])) l.push(i); return l; }

  // ───── plantes à l'écran ─────
  var sel = -1, selPlot = -1, selUntil = 0, panel = false;
  var parts = [], pops = [], toasts = [];
  function burst(x, y, n, color, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, v = speed * (0.4 + Math.random() * 0.6);
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, l: 1, c: color, r: 2 + Math.random() * 3 });
    }
  }
  function pop(s, x, y, color) { pops.push({ s: s, x: x, y: y, t: 0, c: color }); }
  function toast(s) { toasts.push({ s: s, until: Date.now() + 3800 }); if (toasts.length > 2) toasts.shift(); }

  function plotPos(i) {
    var r = Math.floor(i / COLS), c = i % COLS, sc = 0.78 + r * 0.11;
    return { x: W / 2 + (c - 2.5) * (132 + r * 14), y: 450 + r * 92, sc: sc };
  }
  function plant(i, c) {
    var k = CROPS[c];
    if (S.coins < k.seed) { toast('Pas assez de pièces pour cette graine'); return; }
    S.coins -= k.seed;
    S.plots[i] = { c: c, t0: now(), dur: k.dur / (1 + 0.15 * S.up.serre) };
    var p = plotPos(i); burst(p.x, p.y, 10, '#8a5a3a', 90);
    save();
  }
  function harvest(list) {
    if (!list.length) return;
    var vals = list.map(function (i) { return CROPS[S.plots[i].c].sell * synergy(i, S.plots[i].c) * freshness(S.plots[i]); });
    var before = litStars();
    list.forEach(function (i, n) {
      var c = S.plots[i].c, p = plotPos(i);
      S.stock[c]++; S.val[c] += vals[n]; S.plots[i] = null; S.harvests++;
      burst(p.x, p.y - 50 * p.sc, 14, CROPS[c].col, 140);
      pop('+1', p.x, p.y - 70 * p.sc, CROPS[c].col);
    });
    if (litStars() > before) toast('Une nouvelle étoile s\u2019allume dans ta constellation');
    save();
  }
  function sell() {
    var v = stockValue();
    if (!v) { toast('Rien à vendre : récolte d\u2019abord'); return; }
    S.coins += v; S.stock = [0, 0, 0, 0]; S.val = [0, 0, 0, 0];
    pop('+' + v, W - 150, H - 100, C.mustard); burst(W - 150, H - 80, 22, C.mustard, 200);
    save();
  }
  function buyPlot(i) {
    var cost = unlockCost();
    if (S.coins < cost) { toast('Il faut ' + cost + ' pièces pour défricher cette parcelle'); return; }
    S.coins -= cost; S.open[i] = true;
    var p = plotPos(i); burst(p.x, p.y, 16, C.sand, 120);
    save();
  }
  function buyUp(k) {
    var u = UPS[k], lv = S.up[u.id];
    if (lv >= u.cost.length) return;
    if (S.coins < u.cost[lv]) { toast('Pas assez de pièces'); return; }
    S.coins -= u.cost[lv]; S.up[u.id]++; save();
  }

  function wilt(col, fr) { return fr < 1 ? mix(col, '#6b5a6b', 1 - fr) : col; }
  function stem(g, x, y, tx, ty, w, col) {
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (tx - x) * 0.1, y + (ty - y) * 0.6, tx, ty); g.stroke();
  }
  function leaf(g, x, y, len, ang, col) { oval(g, x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.5, len * 0.5, len * 0.22, col, ang); }
  function glow(g, x, y, r, rgb, a) {
    circle(g, x, y, r * 1.9, 'rgba(' + rgb + ',' + (a * 0.35).toFixed(3) + ')');
    circle(g, x, y, r * 1.35, 'rgba(' + rgb + ',' + (a * 0.55).toFixed(3) + ')');
  }

  function drawLumi(g, x, y, sc, p, fr, sway, tm, rp) {
    var h = (14 + 62 * p) * sc, tx = x + sway, ty = y - h, gc = wilt('#2f8f6a', fr), k;
    stem(g, x, y, tx, ty, 3.5 * sc, gc);
    var lf = 24 * sc * Math.min(1, p * 1.5);
    if (p > 0.2) { leaf(g, x + sway * 0.4, y - h * 0.35, lf, -2.6, gc); leaf(g, x + sway * 0.4, y - h * 0.5, lf, -0.5, gc); }
    if (p > 0.6) { leaf(g, x + sway * 0.7, y - h * 0.72, lf * 0.8, -2.4, gc); leaf(g, x + sway * 0.7, y - h * 0.8, lf * 0.8, -0.7, gc); }
    if (p < 0.35) { circle(g, tx, ty, 4 * sc, '#8fd9a8'); return; }
    var open = rp ? 1 : (p - 0.35) / 0.65, len = (6 + 16 * open) * sc;
    for (k = 0; k < 5; k++) leaf(g, tx, ty, len, -Math.PI / 2 + (k - 2) * 0.55 * (0.4 + open * 0.6), wilt(C.aqua, fr));
    circle(g, tx, ty, 4 * sc, C.cream);
    if (rp) {
      var pulse = 1 + Math.sin(tm * 2.2) * 0.08;
      glow(g, tx, ty - 6 * sc, 14 * sc * pulse, '92,200,189', 0.35 * fr);
      circle(g, tx, ty - 6 * sc, 9 * sc * pulse, wilt('#d8fff4', fr)); circle(g, tx, ty - 6 * sc, 5 * sc, '#ffffff');
    }
  }
  function drawPerle(g, x, y, sc, p, fr, sway, tm, rp) {
    var h = (18 + 50 * p) * sc, tx = x + sway, ty = y - h, gc = wilt('#3f8f6a', fr), k;
    stem(g, x, y, tx, ty, 4 * sc, gc);
    var pairs = Math.min(5, Math.floor(p * 5) + 1);
    for (k = 0; k < pairs; k++) {
      var yy = y - h * (0.2 + 0.15 * k), l = (20 + 4 * k) * sc * Math.min(1, p * 2 + 0.3);
      leaf(g, x + sway * (0.2 + 0.15 * k), yy, l, -2.7, gc); leaf(g, x + sway * (0.2 + 0.15 * k), yy - 4 * sc, l, -0.45, gc);
    }
    var ox = [-22, 20, 0], oy = [0.55, 0.42, 1];
    for (k = 0; k < 3; k++) {
      var th = 0.4 + 0.18 * k;
      if (p <= th) continue;
      var f = clamp((p - th) / 0.22, 0, 1), r = (4 + 8 * f) * sc;
      var fx = x + sway * 0.6 + ox[k] * sc, fy = y - h * oy[k] + (k === 2 ? -6 * sc : 8 * sc);
      seg(g, x + sway * 0.5, y - h * (oy[k] + 0.08), fx, fy - r, gc, 2 * sc);
      var col = wilt(mix('#cfe3a0', '#f08fb0', rp ? 1 : clamp(p * 1.1, 0, 1)), fr);
      if (rp) glow(g, fx, fy, r, '240,143,176', 0.3 * fr);
      circle(g, fx, fy, r, col); circle(g, fx - r * 0.3, fy - r * 0.3, r * 0.3, 'rgba(248,233,196,0.85)');
    }
  }
  function drawSablier(g, x, y, sc, p, fr, sway, tm, rp) {
    var H1 = 100 * sc, h = (10 + 88 * p) * sc, gc = wilt('#4aa57a', fr), k, t;
    seg(g, x, y, x + sway * 0.3, y - H1, '#d8c8a0', 3 * sc);
    g.strokeStyle = gc; g.lineWidth = 3 * sc; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y);
    for (t = 0.04; t <= 1.001; t += 0.04) g.lineTo(x + sway * 0.3 * t + Math.sin(t * 11) * 11 * sc, y - t * h);
    g.stroke();
    for (k = 0; k < Math.floor(p * 6); k++) {
      t = 0.15 + k * 0.15; if (t > 1) break;
      leaf(g, x + Math.sin(t * 11) * 11 * sc, y - t * h * Math.min(1, 1), 20 * sc, k % 2 ? -0.5 : -2.64, gc);
    }
    for (k = 0; k < 3; k++) {
      var th = 0.3 + 0.2 * k;
      if (p <= th) continue;
      var f = clamp((p - th) / 0.25, 0, 1), tt = 0.35 + 0.25 * k;
      var vx = x + sway * 0.3 * tt + Math.sin(tt * 11) * 11 * sc, vy = y - tt * h;
      var fx = vx + (k % 2 ? 14 : -14) * sc, fy = vy + 16 * sc, w = (5 + 6 * f) * sc, hh = (8 + 9 * f) * sc;
      seg(g, vx, vy, fx, fy - hh, gc, 1.6 * sc);
      if (rp) glow(g, fx, fy, hh, '242,177,52', 0.3 * fr);
      var col = wilt(rp ? C.mustard : mix('#cfe3a0', C.mustard, f), fr);
      poly(g, [fx - w, fy - hh, fx + w, fy - hh, fx, fy], col); poly(g, [fx, fy, fx - w, fy + hh, fx + w, fy + hh], col);
      poly(g, [fx - w * 0.5, fy + hh, fx + w * 0.5, fy + hh, fx, fy + hh * 0.35], 'rgba(248,233,196,0.9)');
    }
  }
  function drawComete(g, x, y, sc, p, fr, sway, tm, rp) {
    var h = (20 + 105 * p) * sc, w = (5 + 9 * p) * sc, tx = x + sway * 0.5, k;
    poly(g, [x - w, y, x + w, y, tx + w * 0.6, y - h, tx - w * 0.6, y - h], wilt('#6b3a6e', fr));
    if (p > 0.3) { seg(g, tx, y - h * 0.62, tx - 28 * sc * p, y - h * 0.8, '#6b3a6e', 4 * sc); seg(g, tx, y - h * 0.55, tx + 30 * sc * p, y - h * 0.76, '#6b3a6e', 4 * sc); }
    var cx = [[0, 0], [-30, 10], [30, 10], [-14, -22], [16, -20]], n = Math.min(5, 1 + Math.floor(p * 5)), cs = (0.45 + 0.55 * p) * 20 * sc;
    for (k = 0; k < n; k++) circle(g, tx + cx[k][0] * sc * (0.5 + p * 0.5), y - h + cx[k][1] * sc * (0.5 + p * 0.5), cs, wilt(k % 2 ? '#2f8f98' : C.teal, fr));
    for (k = 0; k < n * 2; k++) {
      var tw = 0.5 + 0.5 * Math.sin(tm * 1.7 + k * 2.3);
      circle(g, tx + Math.sin(k * 5.1) * 30 * sc * p, y - h + Math.cos(k * 3.7) * 22 * sc * p, 1.8 * sc, 'rgba(248,233,196,' + (0.3 + tw * 0.6).toFixed(2) + ')');
    }
    var fo = [[-26, 24], [24, 26], [-6, 36], [10, -4]];
    for (k = 0; k < 4; k++) {
      var th = 0.5 + 0.13 * k;
      if (p <= th) continue;
      var f = clamp((p - th) / 0.2, 0, 1), fx = tx + fo[k][0] * sc, fy = y - h + fo[k][1] * sc, r = (3 + 6 * f) * sc;
      if (rp) { glow(g, fx, fy, r, '238,108,77', 0.3 * fr); seg(g, fx, fy, fx - 20 * sc, fy - 12 * sc, 'rgba(248,233,196,0.5)', r * 0.9); }
      circle(g, fx, fy, r, wilt(rp ? C.coral : mix('#cfe3a0', C.mustard, f), fr)); circle(g, fx - r * 0.3, fy - r * 0.3, r * 0.3, C.cream);
    }
  }
  var DRAW = [drawLumi, drawPerle, drawSablier, drawComete];

  function drawPlot(g, i, tm) {
    var P = plotPos(i), sc = P.sc, x = P.x, y = P.y, pl = S.plots[i];
    if (!S.open[i]) {
      oval(g, x, y, 54 * sc, 16 * sc, 'rgba(20,10,40,0.28)');
      rrect(g, x - 7 * sc, y - 6 * sc, 14 * sc, 11 * sc, 2); g.fillStyle = 'rgba(248,233,196,0.5)'; g.fill();
      g.strokeStyle = 'rgba(248,233,196,0.5)'; g.lineWidth = 2.2 * sc; g.beginPath(); g.arc(x, y - 6 * sc, 4.5 * sc, Math.PI, 0); g.stroke();
      txt(g, String(unlockCost()), x + 2, y + 15 * sc, 13 * sc, 'rgba(248,233,196,0.7)', 'center');
      return;
    }
    oval(g, x, y + 3 * sc, 60 * sc, 19 * sc, soil[0]); oval(g, x, y, 56 * sc, 17 * sc, soil[1]);
    oval(g, x, y - 2 * sc, 40 * sc, 11 * sc, soil[2]);
    if (!pl) {
      if (sel >= 0) { g.strokeStyle = 'rgba(248,233,196,' + (0.35 + 0.25 * Math.sin(tm * 3)).toFixed(2) + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 52 * sc, 15 * sc, 0, 0, TAU); g.stroke(); }
      return;
    }
    var p = progress(pl), rp = ripe(pl), fr = rp ? freshness(pl) : 1, sway = Math.sin(tm * 0.9 + i * 1.7) * 3.5 * sc * p;
    if (p < 0.12) oval(g, x, y - 3 * sc, 14 * sc, 6 * sc, soil[3]);
    DRAW[pl.c](g, x, y, sc, p, fr, sway, tm, rp);
    if (rp && fr < 0.999) { g.globalAlpha = 0.9; txt(g, 'se fane', x, y + 22 * sc, 11 * sc, 'rgba(248,233,196,0.75)', 'center'); g.globalAlpha = 1; }
    if (i === selPlot) { g.strokeStyle = C.cream; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 58 * sc, 18 * sc, 0, 0, TAU); g.stroke(); }
  }

  // ───── interface ─────
  var BACK = { x: 14, y: 14, w: 66, h: 44 };
  var UPB = { x: W - 150, y: 14, w: 136, h: 44 };
  var HARV = { x: 566, y: H - 74, w: 180, h: 62 };
  var SELL = { x: W - 270, y: H - 74, w: 250, h: 62 };
  function seedBtn(c) { return { x: 20 + c * 136, y: H - 74, w: 126, h: 62 }; }
  function inR(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
  function button(g, r, bg, alpha) { g.globalAlpha = alpha === undefined ? 1 : alpha; rrect(g, r.x, r.y, r.w, r.h, 14); g.fillStyle = bg; g.fill(); g.globalAlpha = 1; }
  function fmt(ms) {
    var m = Math.max(1, Math.ceil(ms / 60000));
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60); m %= 60;
    if (h >= 24) return Math.floor(h / 24) + ' j ' + (h % 24) + ' h';
    return h + ' h ' + (m < 10 ? '0' : '') + m;
  }
  function pct(v) { return (v >= 0 ? '+' : '') + Math.round(v * 100) + ' %'; }

  function drawHud(g) {
    var tm = now() / 1000, i, c;
    if (EMBED) {
      var nr = ripeList().length;
      button(g, { x: 14, y: 14, w: 230, h: 44 }, 'rgba(20,35,63,0.75)');
      coin(g, 36, 36, 10); txt(g, String(Math.floor(S.coins)), 54, 37, 24, C.cream);
      if (nr) txt(g, nr + ' prête' + (nr > 1 ? 's' : ''), 232, 37, 20, C.aqua, 'right');
      return;
    }
    // haut : retour, marché, pièces, améliorations
    if (RETOUR) { button(g, BACK, 'rgba(20,35,63,0.75)'); seg(g, 56, 36, 34, 36, C.cream, 4); seg(g, 34, 36, 44, 27, C.cream, 4); seg(g, 34, 36, 44, 45, C.cream, 4); }
    var mi = marketIdx(), dj = marketDays(), ms = 'Marché : ' + CROPS[mi].nom + ' ×1,6 · ' + PHASES[mi] + ' (' + (dj < 1 ? 'moins d\u2019un jour' : Math.ceil(dj) + ' j') + ')';
    g.font = 'bold 17px "Avenir Next", Avenir, Helvetica, Arial, sans-serif';
    var mw = g.measureText(ms).width + 32;
    button(g, { x: W / 2 - mw / 2, y: 18, w: mw, h: 36 }, 'rgba(20,35,63,0.75)');
    txt(g, ms, W / 2, 37, 17, C.cream, 'center');
    button(g, UPB, 'rgba(20,35,63,0.8)'); star4(g, UPB.x + 24, UPB.y + 22, 10, C.mustard); txt(g, 'Améliorer', UPB.x + 42, UPB.y + 23, 17, C.cream);
    coin(g, W - 172, 36, 12); txt(g, String(Math.floor(S.coins)), W - 190, 37, 26, C.cream, 'right');
    // bas : graines, récolter, vendre
    for (c = 0; c < 4; c++) {
      var r = seedBtn(c), on = sel === c, can = S.coins >= CROPS[c].seed;
      button(g, r, on ? C.cream : 'rgba(20,35,63,0.85)', can || on ? 1 : 0.55);
      circle(g, r.x + 20, r.y + 22, 9, CROPS[c].col);
      txt(g, CROPS[c].nom, r.x + 34, r.y + 20, 13, on ? C.ink : C.cream);
      coin(g, r.x + 20, r.y + 46, 6); txt(g, String(CROPS[c].seed), r.x + 32, r.y + 47, 16, on ? C.ink : C.sand);
      if (S.stock[c]) txt(g, '×' + S.stock[c], r.x + r.w - 10, r.y + 47, 16, on ? C.teal : C.aqua, 'right');
    }
    var rl = ripeList().length;
    button(g, HARV, rl ? C.teal : 'rgba(20,35,63,0.6)', rl ? 1 : 0.7);
    txt(g, rl ? 'Récolter (' + rl + ')' : 'Rien de mûr', HARV.x + HARV.w / 2, HARV.y + HARV.h / 2 + 1, 19, rl ? C.cream : 'rgba(248,233,196,0.55)', 'center');
    var sv = stockValue();
    button(g, SELL, sv ? C.coral : 'rgba(20,35,63,0.6)', sv ? 1 : 0.7);
    txt(g, 'Vendre', SELL.x + 18, SELL.y + 22, 19, sv ? C.cream : 'rgba(248,233,196,0.55)');
    txt(g, sv ? 'stock ≈ ' + sv : 'stock vide', SELL.x + 18, SELL.y + 46, 15, sv ? C.cream : 'rgba(248,233,196,0.45)', 'left', 'normal');
    if (sv) coin(g, SELL.x + SELL.w - 24, SELL.y + 31, 12);
    // fiche de la plante touchée
    if (selPlot >= 0 && Date.now() < selUntil && S.plots[selPlot]) {
      var pl = S.plots[selPlot], P = plotPos(selPlot), k = CROPS[pl.c], p = progress(pl);
      var cx = clamp(P.x, 140, W - 140), cy = Math.max(70, P.y - 175 * P.sc);
      var sy = synergy(selPlot, pl.c) - 1;
      button(g, { x: cx - 130, y: cy - 6, w: 260, h: 84 }, 'rgba(20,35,63,0.92)');
      txt(g, k.nom, cx, cy + 14, 18, k.col, 'center');
      txt(g, ripe(pl) ? 'Prête' : 'Pousse ' + Math.floor(p * 100) + ' % · prête dans ' + fmt(pl.t0 + pl.dur - now()), cx, cy + 38, 15, C.cream, 'center', 'normal');
      txt(g, 'Voisins ' + pct(sy) + ' · vaut ≈ ' + Math.round(k.sell * (1 + sy) * pan()), cx, cy + 60, 15, sy < 0 ? C.sand : C.aqua, 'center', 'normal');
    }
    // messages
    var t = Date.now(), y = 86;
    toasts.forEach(function (m) {
      if (t > m.until) return;
      g.font = 'bold 17px "Avenir Next", Avenir, Helvetica, Arial, sans-serif';
      var w = g.measureText(m.s).width + 36;
      button(g, { x: W / 2 - w / 2, y: y, w: w, h: 38 }, 'rgba(76,29,82,0.92)');
      txt(g, m.s, W / 2, y + 20, 17, C.cream, 'center'); y += 46;
    });
  }

  function drawPanel(g) {
    g.fillStyle = 'rgba(8,12,30,0.72)'; g.fillRect(-1500, -1500, W + 3000, H + 3000);
    var R = { x: 172, y: 130, w: 680, h: 470 };
    button(g, R, '#1b2950');
    txt(g, 'Améliorations', R.x + 30, R.y + 40, 28, C.cream);
    txt(g, 'Voisinage : chaque espèce a deux compagnes (+20 %) et déteste ses semblables (-10 %).', R.x + 30, R.y + 78, 14, C.sand, 'left', 'normal');
    var cl = { x: R.x + R.w - 64, y: R.y + 14, w: 48, h: 48 };
    seg(g, cl.x + 14, cl.y + 14, cl.x + 34, cl.y + 34, C.cream, 4); seg(g, cl.x + 34, cl.y + 14, cl.x + 14, cl.y + 34, C.cream, 4);
    for (var k = 0; k < UPS.length; k++) {
      var u = UPS[k], lv = S.up[u.id], y = R.y + 110 + k * 114, maxed = lv >= u.cost.length;
      rrect(g, R.x + 20, y, R.w - 40, 98, 14); g.fillStyle = 'rgba(248,233,196,0.07)'; g.fill();
      txt(g, u.nom, R.x + 40, y + 28, 22, C.cream);
      txt(g, u.desc, R.x + 40, y + 58, 16, 'rgba(248,233,196,0.75)', 'left', 'normal');
      for (var q = 0; q < u.cost.length; q++) circle(g, R.x + 48 + q * 22, y + 80, 6, q < lv ? C.mustard : 'rgba(248,233,196,0.2)');
      var b = { x: R.x + R.w - 210, y: y + 22, w: 170, h: 54 }, can = !maxed && S.coins >= u.cost[lv];
      button(g, b, maxed ? 'rgba(248,233,196,0.15)' : can ? C.coral : 'rgba(238,108,77,0.35)');
      if (maxed) txt(g, 'Maximum', b.x + b.w / 2, b.y + 28, 18, C.cream, 'center');
      else { coin(g, b.x + 34, b.y + 28, 11); txt(g, String(u.cost[lv]), b.x + 54, b.y + 29, 22, C.cream); }
    }
  }
  function panelPress(x, y) {
    var R = { x: 172, y: 130, w: 680, h: 470 };
    if (!inR(x, y, R) || inR(x, y, { x: R.x + R.w - 64, y: R.y + 14, w: 48, h: 48 })) { panel = false; return; }
    for (var k = 0; k < UPS.length; k++) {
      var yy = R.y + 110 + k * 114;
      if (inR(x, y, { x: R.x + R.w - 210, y: yy + 22, w: 170, h: 54 })) buyUp(k);
    }
  }

  // ───── toucher ─────
  function press(x, y) {
    if (EMBED) return;
    var i, c;
    if (panel) { panelPress(x, y); return; }
    if (RETOUR && inR(x, y, BACK)) { window.location.href = '../'; return; }
    if (inR(x, y, UPB)) { panel = true; return; }
    for (c = 0; c < 4; c++) if (inR(x, y, seedBtn(c))) { sel = sel === c ? -1 : c; selPlot = -1; return; }
    if (inR(x, y, HARV)) { harvest(ripeList()); return; }
    if (inR(x, y, SELL)) { sell(); return; }
    for (i = NB - 1; i >= 0; i--) {
      var P = plotPos(i);
      if (Math.abs(x - P.x) < 62 * P.sc && y > P.y - 130 * P.sc && y < P.y + 24 * P.sc) {
        var pl = S.plots[i];
        if (!S.open[i]) buyPlot(i);
        else if (!pl) { if (sel >= 0) plant(i, sel); else toast('Choisis une graine en bas, puis touche une parcelle'); }
        else if (ripe(pl)) harvest([i]);
        else { selPlot = i; selUntil = Date.now() + 7000; }
        return;
      }
    }
    selPlot = -1;
  }
  function toWorld(t) { return { x: (t.clientX - view.x) / view.s, y: (t.clientY - view.y) / view.s }; }
  canvas.addEventListener('touchstart', function (e) { e.preventDefault(); var p = toWorld(e.changedTouches[0]); press(p.x, p.y); }, { passive: false });
  canvas.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
  canvas.addEventListener('mousedown', function (e) { var p = toWorld(e); press(p.x, p.y); });

  // ───── boucle ─────
  var shoot = { at: Date.now() + 15000, t: -1, x: 0, y: 0 };
  function resize() {
    var cw = window.innerWidth, ch = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 1.5); // l'A7 n'a qu'1 Go de mémoire
    view.s = Math.min(cw / W, ch / H);
    view.x = (cw - W * view.s) / 2; view.y = (ch - H * view.s) / 2;
    canvas.width = Math.round(cw * view.dpr); canvas.height = Math.round(ch * view.dpr);
    buildBg();
  }
  var last = 0, lastMin = -1;
  function frame(ts) {
    window.requestAnimationFrame(frame);
    if (ts - last < (EMBED ? 100 : 42)) return;
    var dt = Math.min(0.1, (ts - last) / 1000 || 0.04); last = ts;
    var m = Math.floor(Date.now() / 60000);
    if (m !== lastMin || bgLit !== litStars()) { lastMin = m; buildBg(); }
    var tm = now() / 1000, k = view.dpr * view.s, i;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0);
    ctx.setTransform(k, 0, 0, k, view.dpr * view.x, view.dpr * view.y);
    // étoile filante, de temps en temps
    if (Date.now() > shoot.at && shoot.t < 0) { shoot.t = 0; shoot.x = 150 + Math.random() * 600; shoot.y = 30 + Math.random() * 120; }
    if (shoot.t >= 0) {
      shoot.t += dt; var q = shoot.t / 0.9;
      if (q >= 1) { shoot.t = -1; shoot.at = Date.now() + 40000 + Math.random() * 80000; }
      else { var sx = shoot.x + q * 230, sy = shoot.y + q * 110; ctx.globalAlpha = (1 - q) * bgNight; seg(ctx, sx, sy, sx - 70, sy - 34, C.cream, 2.5); ctx.globalAlpha = 1; }
    }
    for (i = 0; i < NB; i++) drawPlot(ctx, i, tm);
    // lucioles
    if (bgNight > 0.3) {
      for (i = 0; i < 14; i++) {
        var fx = 80 + ((i * 71) % 860) + Math.sin(tm * 0.4 + i) * 40, fy = 430 + ((i * 53) % 280) + Math.cos(tm * 0.5 + i * 2) * 25;
        circle(ctx, fx, fy, 2.2, 'rgba(242,177,52,' + (bgNight * (0.4 + 0.5 * Math.sin(tm * 2 + i * 3))).toFixed(2) + ')');
      }
    }
    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt; p.l -= dt * 1.4;
      if (p.l <= 0) { parts.splice(i, 1); continue; }
      ctx.globalAlpha = p.l; circle(ctx, p.x, p.y, p.r, p.c); ctx.globalAlpha = 1;
    }
    for (i = pops.length - 1; i >= 0; i--) {
      var o = pops[i]; o.t += dt;
      if (o.t > 1.4) { pops.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - o.t / 1.4; txt(ctx, o.s, o.x, o.y - o.t * 40, 24, o.c, 'center'); ctx.globalAlpha = 1;
    }
    drawHud(ctx);
    if (panel) drawPanel(ctx);
  }

  var pending = 0;
  window.addEventListener('resize', function () { clearTimeout(pending); pending = setTimeout(resize, 150); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    buildBg();
    var n = ripeList().length;
    if (n && !EMBED) toast(n + ' récolte' + (n > 1 ? 's' : '') + ' t\u2019attend' + (n > 1 ? 'ent' : '') + ' au jardin');
  });
  window.addEventListener('pagehide', save);
  resize();
  (function () {
    var n = ripeList().length;
    if (EMBED) return;
    if (n) toast(n + ' récolte' + (n > 1 ? 's' : '') + ' t\u2019attend' + (n > 1 ? 'ent' : '') + ' au jardin');
    else if (S.harvests === 0 && openCount() === 6 && !S.plots.some(function (p) { return p; })) toast('Choisis une graine en bas, puis touche une parcelle');
  })();
  window.requestAnimationFrame(frame);
})();
