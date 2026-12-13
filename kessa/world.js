// NYM · monde témoin « Les dunes de Kessa » : affiche de science-fiction rétro.
// Compatible iOS 12 (iPad mini 2) : ni « ?. », ni « ?? », ni champs de classe, ni Pointer Events.
(function () {
  'use strict';

  var W = 1024, H = 768, TAU = Math.PI * 2;
  var C = {
    night: '#14233f', cream: '#f8e9c4', coral: '#ee6c4d', mustard: '#f2b134', teal: '#1f6f78',
    aqua: '#5cc8bd', rose: '#c2486a', plum: '#4c1d52', ink: '#1c1236', sand: '#f6b15a'
  };

  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d', { alpha: false });
  var view = { s: 1, x: 0, y: 0, dpr: 1 };
  var layers = {};

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(cur, goal, rate, dt) { return cur + (goal - cur) * (1 - Math.exp(-rate * dt)); }
  function dist(ax, ay, bx, by) { return Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by)); }

  // ───── outils de dessin ─────
  function circle(g, x, y, r, color) {
    g.fillStyle = color; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fill();
  }
  function oval(g, x, y, rx, ry, color, rot) {
    g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); g.fill();
  }
  function poly(g, pts, color) {
    g.fillStyle = color; g.beginPath(); g.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath(); g.fill();
  }
  function line(g, pts, color, w) {
    g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.stroke();
  }
  function ridge(g, fn, color) {
    g.fillStyle = color; g.beginPath(); g.moveTo(-200, H + 200);
    for (var x = -200; x <= W + 200; x += 8) g.lineTo(x, fn(x));
    g.lineTo(W + 200, H + 200); g.closePath(); g.fill();
  }
  function ridgeLine(g, fn, off, color, w) {
    var pts = [];
    for (var x = -200; x <= W + 200; x += 8) pts.push(x, fn(x) + off);
    line(g, pts, color, w);
  }

  // ───── le monde du jour : il change à 5 h, puis évolue au fil des heures ─────
  var EMBED = /[?&]embed=1/.test(window.location.search);
  var RETOUR = /[?&]retour=1/.test(window.location.search);
  function param(n) { var m = new RegExp('[?&]' + n + '=(-?[0-9.]+)').exec(window.location.search); return m ? parseFloat(m[1]) : null; }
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
  function clockNow() {
    var d = new Date(), h = param('h');
    var hour = h !== null ? h : d.getHours() + d.getMinutes() / 60;
    var day = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000 - 5 * 3600000) / 86400000);
    return { hour: hour, real: day, day: day + (param('j') || 0), done: mod(hour - 5, 24) / 24 };
  }
  var born = clockNow().real;
  try {
    var kept = parseInt(window.localStorage.getItem('kessa-born'), 10);
    if (kept) born = kept; else window.localStorage.setItem('kessa-born', String(born));
  } catch (e) {}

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
  // les Veilleurs sortent de 20 h à 8 h 30, pour être encore là au réveil
  function watchAt(h) { return h >= 12 ? clamp((h - 19.5) / 1.5, 0, 1) : clamp((9 - h) / 1, 0, 1); }

  // sols : [mesa, face éclairée, horizon, dune, rayure, liseré, premier plan, liseré, rayure 1, rayure 2]
  var TINTS = [
    ['#a8405f', '#d8705f', '#b84d62', '#8f2f5a', '#7d2754', '#ee6c4d', '#4c1d52', '#c2486a', '#5d2663', '#3d1646'],
    ['#2d6a72', '#4f9c93', '#3b7f80', '#1f5563', '#19495a', '#5cc8bd', '#132f4a', '#3f8f96', '#1a3f5a', '#0e2540'],
    ['#a85a2c', '#d98a3d', '#bd6c34', '#8f4128', '#7c3524', '#f2b134', '#4f2030', '#c0602f', '#62283a', '#3a1626'],
    ['#5b4590', '#8468b4', '#6c529c', '#48316f', '#3d2961', '#b58ae0', '#2a1a4a', '#7d5ab5', '#35215c', '#1d1038']
  ];
  var STYLES = ['mesas', 'pics', 'domes', 'aiguilles'];
  var SHELLS = [['#1f6f78', '#5cc8bd', '#14505c'], ['#c9503f', '#f59a6c', '#8f3530'], ['#c98a1e', '#f8d266', '#8f6013'], ['#6b4b9a', '#b59ae0', '#46306b']];
  var SHELL_FOR = [0, 1, 3, 2]; // une carapace qui tranche avec la couleur du sol
  var WHALES = [['#ee6c4d', '#c9503f'], ['#f2b134', '#c98a1e'], ['#5cc8bd', '#2f8f88'], ['#f08fb0', '#c2486a']];
  var PLANETS = [['#ee6c4d', '#c2486a', '#f2b134'], ['#5cc8bd', '#1f6f78', '#f8e9c4'], ['#b58ae0', '#6b4b9a', '#ee6c4d'], ['#f2b134', '#c9503f', '#f8e9c4']];

  // ───── la frise : tout est calé sur l'horloge ─────
  // Rien ne « démarre » : chaque position se calcule à partir de l'heure qu'il est.
  var EPOCH = Date.UTC(2026, 0, 1) / 1000;
  function nowT() { return Date.now() / 1000 - EPOCH + (param('j') || 0) * 86400 + (param('t') || 0); }
  var T = nowT();
  var SPEED = { far: 4, mid: 10, near: 18, front: 28 }; // pixels par seconde : la parallaxe
  function off(name) { return T * SPEED[name]; }
  function hash(a, b) { return rng(Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663)); }

  function farY(x) { return 468 + Math.sin(x * 0.006 + 1) * 10; }
  function midY(x) { return 528 + Math.sin(x * 0.0057 + 2.2) * 22 + Math.sin(x * 0.014) * 7 + Math.sin(x * 0.0021) * 10; }
  function nearY(x) { return 634 + Math.sin(x * 0.0048 + 0.3) * 24 + Math.sin(x * 0.013 + 1) * 6 + Math.sin(x * 0.0017) * 8; }
  function midG(sx) { return midY(sx + off('mid')); }
  function nearG(sx) { return nearY(sx + off('near')); }

  var world = null;
  function makeWorld(day) {
    var R = rng(Math.imul(day, 2654435761)), age = Math.max(0, day - born);
    function between(a, b) { return a + R() * (b - a); }
    var t = mod(day, 4);
    var w = {
      day: day, age: age, tint: TINTS[t], whale: WHALES[mod(day + 1 + (t === 2 ? 1 : 0), 4)], planet: PLANETS[mod(day + 2, 4)],
      px: between(560, 820), py: between(125, 190), pr: between(58, 108), ring: R() < 0.7,
      grow: 0.85 + Math.min(age * 0.03, 0.45), flockN: 4 + Math.floor(R() * 4),
      roulisN: Math.min(10, 4 + Math.floor(R() * 3) + Math.floor(age / 2)) // des petits naissent avec les jours
    };
    w.far = [];
    for (var f = 0, nf = 3 + Math.floor(R() * 2); f < nf; f++) {
      w.far.push({ x: between(0, W + 400), s: between(0.26, 0.46), dir: R() < 0.5 ? -1 : 1, speed: between(13, 24), t: R() * 9 });
    }
    return w;
  }

  // ───── les plans qui défilent, peints par tranches ─────
  var grain = (function () {
    var n = document.createElement('canvas'); n.width = n.height = 192;
    var g = n.getContext('2d'), d = g.createImageData(192, 192);
    for (var i = 0; i < d.data.length; i += 4) {
      var v = Math.random() < 0.5 ? 0 : 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.random() * 26;
    }
    g.putImageData(d, 0, 0); return n;
  })();

  var TW = 512;
  var BANDS = { far: [170, 590], mid: [300, 800], near: [570, 800], front: [560, 800] };
  var tiles = { far: {}, mid: {}, near: {}, front: {} };
  var visX0 = 0, visX1 = W;

  function finish(g, c, shade) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop'; // grain et nuit ne touchent que la peinture
    if (shade) { g.fillStyle = 'rgba(11,18,48,' + shade + ')'; g.fillRect(0, 0, c.width, c.height); }
    g.fillStyle = g.createPattern(grain, 'repeat'); g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over';
  }
  function dune(g, x0, fn, color) {
    g.fillStyle = color; g.beginPath(); g.moveTo(-8, 820);
    for (var x = -8; x <= TW + 16; x += 8) g.lineTo(x, fn(x0 + x));
    g.lineTo(TW + 16, 820); g.closePath(); g.fill();
  }
  function duneLine(g, x0, fn, dy, color, w) {
    var pts = [];
    for (var x = -16; x <= TW + 24; x += 8) pts.push(x, fn(x0 + x) + dy);
    line(g, pts, color, w);
  }
  // parcourt les éléments d'un plan qui touchent la tranche, toujours dans le même ordre
  function along(x0, step, margin, fn) {
    for (var s = Math.floor((x0 - margin) / step), e = Math.floor((x0 + TW + margin) / step); s <= e; s++) fn(s);
  }

  function mountain(g, x, y, w, h, style) {
    var T0 = world.tint, i;
    if (style === 0) { // mesas
      poly(g, [x - w, y, x - w * 0.72, y - h * 0.34, x - w * 0.6, y - h * 0.36, x - w * 0.48, y - h,
        x + w * 0.42, y - h, x + w * 0.55, y - h * 0.5, x + w * 0.7, y - h * 0.46, x + w, y], T0[0]);
      poly(g, [x + w * 0.05, y - h, x + w * 0.42, y - h, x + w * 0.55, y - h * 0.5, x + w * 0.7, y - h * 0.46, x + w, y, x + w * 0.3, y], T0[1]);
      for (i = 1; i < 4; i++) line(g, [x - w * 0.45, y - h + i * h * 0.17, x + w * 0.35, y - h + i * h * 0.17], T0[4], 3);
    } else if (style === 1) { // pics enneigés
      poly(g, [x - w, y, x - w * 0.12, y - h * 1.12, x + w, y], T0[0]);
      poly(g, [x - w * 0.12, y - h * 1.12, x + w, y, x + w * 0.2, y], T0[1]);
      poly(g, [x - w * 0.37, y - h * 0.82, x - w * 0.12, y - h * 1.12, x + w * 0.2, y - h * 0.8, x - w * 0.02, y - h * 0.87], C.cream);
    } else if (style === 2) { // dômes
      g.fillStyle = T0[0]; g.beginPath(); g.ellipse(x, y, w, h, 0, Math.PI, TAU); g.fill();
      g.fillStyle = T0[1]; g.beginPath(); g.ellipse(x, y, w, h, 0, Math.PI * 1.5, TAU); g.lineTo(x, y); g.fill();
      for (i = 1; i < 4; i++) { g.strokeStyle = T0[4]; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, w * (1 - i * 0.22), h * (1 - i * 0.22), 0, Math.PI, TAU); g.stroke(); }
    } else { // aiguilles
      [[-0.55, 0.7, 0.3], [0.05, 1.2, 0.34], [0.58, 0.55, 0.28]].forEach(function (a) {
        var cx = x + a[0] * w, hh = h * a[1], ww = w * a[2];
        poly(g, [cx - ww, y, cx - ww * 0.35, y - hh, cx + ww * 0.3, y - hh * 0.96, cx + ww, y], T0[0]);
        poly(g, [cx + ww * 0.3, y - hh * 0.96, cx + ww, y, cx + ww * 0.1, y], T0[1]);
        circle(g, cx - ww * 0.02, y - hh, ww * 0.42, T0[1]);
      });
    }
  }

  // un élément du plan moyen : le genre change d'une région à l'autre
  function midItem(s) {
    var r = hash(2, s), wx = s * 120 + r() * 80;
    return { wx: wx, on: r() < 0.7, kind: mod(Math.floor(wx / 1200) + world.day, 4), h: (40 + r() * 90) * world.grow, v: r() };
  }

  var PAINT = {
    far: function (g, x0) {
      along(x0, 210, 320, function (s) {
        var r = hash(1, s), wx = s * 210 + r() * 140, x = wx - x0, y = farY(wx) + 16;
        if (r() < 0.12) { // arche de pierre
          g.strokeStyle = world.tint[0]; g.lineWidth = 34; g.beginPath(); g.ellipse(x, y, 74, 108, 0, Math.PI, TAU); g.stroke();
          g.strokeStyle = world.tint[1]; g.lineWidth = 9; g.beginPath(); g.ellipse(x, y, 86, 120, 0, Math.PI * 1.5, TAU); g.stroke();
        } else mountain(g, x, y, 55 + r() * 80, 55 + r() * 175, mod(Math.floor(wx / 1300) + world.day, 4));
      });
      dune(g, x0, farY, world.tint[2]);
    },
    mid: function (g, x0) {
      along(x0, 120, 140, function (s) {
        var m = midItem(s);
        if (!m.on) return;
        var x = m.wx - x0, y = midY(m.wx) + 14, h = m.h, w = h * 0.17, i;
        if (m.kind === 0) { // cristaux
          poly(g, [x - w, y, x - w * 0.8, y - h * 0.78, x, y - h, x, y], C.aqua);
          poly(g, [x, y, x, y - h, x + w * 0.8, y - h * 0.78, x + w, y], C.teal);
        } else if (m.kind === 1) { // champignons
          line(g, [x, y, x + (m.v - 0.5) * 22, y - h], C.ink, 8);
          var cx = x + (m.v - 0.5) * 22;
          g.fillStyle = m.v < 0.5 ? C.coral : C.mustard; g.beginPath(); g.ellipse(cx, y - h, h * 0.42, h * 0.3, 0, Math.PI, TAU); g.fill();
          for (i = -1; i <= 1; i++) circle(g, cx + i * h * 0.2, y - h - h * 0.13 + Math.abs(i) * 4, 4, C.cream);
        } else if (m.kind === 2) { // ossements
          for (i = 0; i < 3; i++) {
            g.strokeStyle = C.cream; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath();
            g.ellipse(x + i * 22, y, h * 0.3, h * (0.85 - i * 0.14), 0, Math.PI, Math.PI * 1.75); g.stroke();
          }
        } else { // arbres à bulles
          line(g, [x, y, x - 4, y - h * 0.6, x + 8, y - h], C.ink, 6);
          circle(g, x + 8, y - h, h * 0.24, C.teal); circle(g, x - 14, y - h * 0.72, h * 0.16, C.aqua);
          circle(g, x + 2, y - h - 5, h * 0.09, C.cream);
        }
      });
      dune(g, x0, midY, world.tint[3]);
      duneLine(g, x0, midY, 2, world.tint[5], 5);
      duneLine(g, x0, midY, 34, world.tint[4], 14);
      duneLine(g, x0, midY, 70, world.tint[4], 6);
    },
    near: function (g, x0) {
      dune(g, x0, nearY, world.tint[6]);
      duneLine(g, x0, nearY, 2, world.tint[7], 5);
      duneLine(g, x0, nearY, 30, world.tint[8], 12);
      duneLine(g, x0, nearY, 62, world.tint[9], 16);
      along(x0, 85, 60, function (s) { // cailloux et touffes : ils donnent le mouvement
        var r = hash(3, s), wx = s * 85 + r() * 60, x = wx - x0, y = nearY(wx) + 24 + r() * 80;
        if (r() < 0.5) { oval(g, x, y, 8 + r() * 18, 5 + r() * 7, world.tint[9]); oval(g, x - 3, y - 3, 5, 3, world.tint[7]); }
        else for (var i = -2; i <= 2; i++) line(g, [x, y, x + i * 6, y - 12 - r() * 14], world.tint[7], 3);
      });
    },
    front: function (g, x0) {
      function low(wx) { return 762 + Math.sin(wx * 0.011) * 12 + Math.sin(wx * 0.0043) * 10; }
      along(x0, 170, 170, function (s) {
        var r = hash(4, s);
        if (r() > 0.65) return;
        var wx = s * 170 + r() * 110, x = wx - x0, y = low(wx) + 8, kind = mod(Math.floor(wx / 900) + world.day, 3), i;
        if (kind === 0) { // grandes feuilles
          [-2.4, -2.0, -1.57, -1.15, -0.75].forEach(function (a, n) {
            var len = 75 + r() * 80;
            g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = C.ink; g.beginPath(); g.moveTo(0, 0);
            g.quadraticCurveTo(len * 0.45, -len * 0.2, len, 0); g.quadraticCurveTo(len * 0.45, len * 0.2, 0, 0); g.fill(); g.restore();
          });
        } else if (kind === 1) { // cactus tubes
          for (i = 0; i < 4; i++) {
            var h = 45 + r() * 100, cx = x + i * 24 - 36;
            line(g, [cx, y, cx, y - h], C.ink, 18); circle(g, cx, y - h, 5, C.coral);
          }
        } else { // bulbes
          for (i = 0; i < 3; i++) {
            var hb = 55 + r() * 80, bx = x + i * 34 - 34;
            line(g, [x, y, bx, y - hb], C.ink, 5); circle(g, bx, y - hb, 12 + r() * 9, C.ink); circle(g, bx - 4, y - hb - 4, 4, C.aqua);
          }
        }
      });
      dune(g, x0, low, C.ink);
    }
  };
  var SHADE = { far: 0.36, mid: 0.34, near: 0.3, front: 0 };

  function drawLayer(name) {
    var k = view.dpr * view.s, b = BANDS[name], o = off(name), set = tiles[name];
    var first = Math.floor((visX0 + o) / TW), last = Math.floor((visX1 + o) / TW), i, key;
    for (i = first; i <= last; i++) {
      var c = set[i];
      if (!c) {
        c = set[i] = document.createElement('canvas');
        c.width = Math.ceil((TW + 2) * k); c.height = Math.ceil((b[1] - b[0]) * k);
        var g = c.getContext('2d');
        g.setTransform(k, 0, 0, k, 0, -b[0] * k);
        PAINT[name](g, i * TW);
        finish(g, c, world.sky.night * SHADE[name]);
      }
      ctx.drawImage(c, i * TW - o, b[0], c.width / k, c.height / k);
    }
    for (key in set) if (+key < first || +key > last + 1) { set[key].width = set[key].height = 0; delete set[key]; } // iOS : on libère vite
  }
  function clearTiles() {
    ['far', 'mid', 'near', 'front'].forEach(function (n) {
      for (var key in tiles[n]) { tiles[n][key].width = tiles[n][key].height = 0; }
      tiles[n] = {};
    });
  }

  function paintSky(g) {
    var sky = world.sky, tops = [-200, 110, 185, 250, 305, 350, 395, 438];
    sky.bands.forEach(function (color, i) {
      ridge(g, function (x) { return tops[i] + Math.sin(x * 0.007 + i * 1.7 + world.day) * (i ? 9 : 0); }, color);
    });
    var r = rng(world.day + 11);
    g.globalAlpha = 0.15 + sky.night * 0.85;
    for (var i = 0; i < 52; i++) {
      var x = r() * W, y = r() * 230, s = 2 + r() * 5;
      poly(g, [x, y - s, x + s * 0.22, y - s * 0.22, x + s, y, x + s * 0.22, y + s * 0.22,
        x, y + s, x - s * 0.22, y + s * 0.22, x - s, y, x - s * 0.22, y - s * 0.22], C.cream);
    }
    g.globalAlpha = 1;
    // le soleil suit l'heure
    var p = (world.hour - 6) / 14;
    if (p > -0.03 && p < 1.03) {
      var sx = 110 + p * 800, sy = 450 - Math.sin(clamp(p, 0, 1) * Math.PI) * 235;
      [[112, 'rgba(248,233,196,0.16)'], [90, 'rgba(248,233,196,0.28)'], [66, C.cream]].forEach(function (a) { circle(g, sx, sy, a[0], a[1]); });
      if (sy > 350) {
        g.save(); g.beginPath(); g.arc(sx, sy, 66, 0, TAU); g.clip();
        for (var k = 0; k < 5; k++) { g.fillStyle = sky.bands[k % 2 ? 6 : 7]; g.fillRect(sx - 70, sy - 16 + k * 13, 140, 2 + k * 1.4); }
        g.restore();
      }
    }
    // la géante du jour
    var px = world.px + Math.sin(T / 700) * 60, py = world.py, pr = world.pr, col = world.planet;
    function ring(front) {
      if (!world.ring) return;
      g.save(); g.translate(px, py); g.rotate(-0.32); g.scale(pr / 96, pr / 96);
      [[176, 30, col[2], 13], [152, 25, C.cream, 4]].forEach(function (a) {
        g.strokeStyle = a[2]; g.lineWidth = a[3]; g.beginPath();
        g.ellipse(0, 0, a[0], a[1], 0, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke();
      });
      g.restore();
    }
    ring(false);
    g.save(); g.beginPath(); g.arc(px, py, pr, 0, TAU); g.clip();
    g.fillStyle = col[0]; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    g.translate(px, py); g.rotate(-0.32);
    [[-0.73, 0.19, col[1]], [-0.35, 0.09, C.cream], [-0.08, 0.27, col[1]], [0.38, 0.12, col[2]], [0.65, 0.25, col[1]]].forEach(function (b) {
      g.fillStyle = b[2]; g.fillRect(-pr * 1.3, b[0] * pr, pr * 2.6, b[1] * pr);
    });
    g.rotate(0.32);
    g.fillStyle = 'rgba(28,18,54,0.42)';
    g.beginPath(); g.arc(0, 0, pr, -0.55 * Math.PI, 0.62 * Math.PI);
    g.bezierCurveTo(pr * 0.35, pr * 0.55, pr * 0.45, -pr * 0.5, pr * -0.156, -pr * 0.988); g.fill();
    g.restore();
    ring(true);
    var mx = mod(T * 0.25, 760) + 200;
    circle(g, mx, 84, 20, C.aqua); circle(g, mx + 8, 79, 17, C.cream); circle(g, mx + 13, 76, 15, sky.bands[0]);
  }

  // ───── son : quelques notes synthétisées, après le premier toucher ─────
  var audio = null;
  function unlock() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audio) audio = new AC();
    if (audio.state === 'suspended') audio.resume();
  }
  function note(freq, dur, type, vol, slide, delay) {
    if (!audio) return;
    var t = audio.currentTime + (delay || 0), o = audio.createOscillator(), a = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.08, dur * 0.25));
    a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(a); a.connect(audio.destination); o.start(t); o.stop(t + dur + 0.05);
  }

  // ───── particules : sable et étincelles ─────
  var parts = [];
  function burst(x, y, n, color, speed, up, size, grav) {
    for (var i = 0; i < n && parts.length < 220; i++) {
      var a = rand(0, TAU), v = rand(0.2, 1) * speed;
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, r: rand(0.4, 1) * size,
        life: rand(0.6, 1.4), t: 0, c: color, g: grav });
    }
  }
  function drawParts(g, dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.t >= p.life) { parts.splice(i, 1); continue; }
      circle(g, p.x, p.y, p.r * (1 - p.t / p.life), p.c);
    }
  }

  // ───── colosse 1 : la Marcheuse-jardin, une nouvelle à chaque passage ─────
  var walker = { calm: 0, look: 0, headY: 250 };
  function walkerState() {
    var v = 48, span = W + 760, u = T * v, pass = Math.floor(u / span), pos = u - pass * span;
    var r = hash(21, pass), dir = r() < 0.5 ? -1 : 1;
    return {
      x: dir > 0 ? pos - 330 : W + 330 - pos, dir: dir, t: T, shell: SHELLS[mod(pass, 4)],
      garden: Math.min(5, 2 + Math.floor(r() * 3) + Math.floor(world.age / 5)),
      walk: T * (v + dir * SPEED.mid) // les pieds suivent le sol qui défile
    };
  }
  function walkerTouched() {
    walker.calm = 5;
    [98, 147, 196].forEach(function (f, i) { note(f, 2.6, 'triangle', 0.16, 1.06, i * 0.45); });
    burst(walkerState().x, 300, 26, C.cream, 90, 40, 4, 30);
  }
  function walkerHit(x, y) {
    var k = walkerState();
    return dist(x, y, k.x, 325) < 125 || dist(x, y, k.x + k.dir * 155, walker.headY) < 60;
  }

  function leg(g, hipX, hipY, footX, footY, color, w) {
    var mx = (hipX + footX) / 2, my = (hipY + footY) / 2;
    var d = dist(hipX, hipY, footX, footY), L = 135;
    var bend = d < L * 2 ? Math.sqrt(L * L - d * d / 4) : 0;
    var nx = (footY - hipY) / (d || 1), ny = -(footX - hipX) / (d || 1);
    var kx = mx + nx * bend * 0.62, ky = my + ny * bend * 0.62;
    line(g, [hipX, hipY, kx, ky], color, w);
    line(g, [kx, ky, footX, footY - 6], color, w * 0.66);
    circle(g, kx, ky, w * 0.56, color);
    oval(g, footX, footY - 4, w * 0.95, w * 0.42, color);
  }

  function drawWalker(g, dt) {
    var k = walkerState();
    k.calm = Math.max(0, walker.calm - dt); walker.calm = k.calm;
    walker.look = ease(walker.look, k.calm > 0 ? 1 : 0, 2.5, dt); k.look = walker.look;
    var stride = 120, bob = Math.sin(k.walk / stride * TAU * 2) * 4 + Math.sin(k.t * 1.1) * 3;
    var by = 320 + bob;
    function foot(hipOff, phase) {
      var c = (k.walk / stride + phase) % 1, half = stride * 0.375, fx, lift = 0;
      if (c < 0.75) fx = half - (c / 0.75) * half * 2;
      else { var s = (c - 0.75) / 0.25; fx = -half + s * half * 2; lift = Math.sin(s * Math.PI) * 34; }
      var x = hipOff + fx;
      return { x: x, y: midG(k.x + x * k.dir) + 12 - lift };
    }

    g.save();
    g.translate(k.x, 0);
    g.scale(k.dir, 1); // dessinée tournée vers la droite
    // pattes du fond
    var f;
    f = foot(-92, 0.5); leg(g, -62, by + 22, f.x, f.y - 8, k.shell[2], 17);
    f = foot(58, 0.0); leg(g, 56, by + 22, f.x, f.y - 8, k.shell[2], 17);
    // queue
    g.strokeStyle = k.shell[0]; g.lineCap = 'round';
    var tx = -112, ty = by + 6, i;
    for (i = 0; i < 12; i++) {
      var nx = tx - 13, ny = ty + 3 + Math.sin(k.t * 1.3 - i * 0.45) * 3 - i * 0.55;
      line(g, [tx, ty, nx, ny], k.shell[0], 24 - i * 1.8); tx = nx; ty = ny;
    }
    circle(g, tx, ty, 9, C.mustard);
    // cou et tête
    var hx = 162 + k.look * 6, hy = by - 92 + k.look * 46 + Math.sin(k.t * 0.9) * 6;
    walker.headY = hy;
    g.strokeStyle = k.shell[0]; g.lineWidth = 30; g.beginPath(); g.moveTo(98, by + 4);
    g.quadraticCurveTo(160, by + 4, hx, hy); g.stroke();
    oval(g, hx + 12, hy, 36, 25, k.shell[0], 0.18 * (1 - k.look));
    line(g, [hx - 6, hy - 18, hx - 30, hy - 52], C.mustard, 5);
    line(g, [hx + 8, hy - 20, hx + 2, hy - 58], C.mustard, 5);
    circle(g, hx - 30, hy - 52, 7, C.coral); circle(g, hx + 2, hy - 58, 7, C.coral);
    var blink = (k.t % 5.3) > 5.15 ? 0.12 : 1;
    oval(g, hx + 20, hy - 3, 13, 13 * blink, C.cream);
    oval(g, hx + 23, hy - 3 + k.look * 2, 6, 7 * blink, C.ink);
    line(g, [hx + 28, hy + 13, hx + 44, hy + 9], C.ink, 3);
    // jardin porté sur le dos, derrière le dôme
    [[-66, 92, 26], [-14, 128, 36], [46, 100, 29], [-40, 66, 19], [22, 70, 18]].slice(0, k.garden).forEach(function (s, n) {
      var sway = Math.sin(k.t * 0.8 + n * 2) * 5, top = by - 50 - s[1];
      line(g, [s[0], by - 40, s[0] + sway, top], C.ink, 7);
      g.fillStyle = n === 1 ? C.coral : C.mustard;
      g.beginPath(); g.ellipse(s[0] + sway, top, s[2], s[2] * 0.62, 0, Math.PI, TAU); g.fill();
      for (var j = -2; j <= 2; j++) {
        var lx = s[0] + sway + j * s[2] * 0.4, ly = top + 13 + (j & 1) * 9 + Math.sin(k.t * 2 + j + n) * 2;
        line(g, [lx, top, lx, ly], C.ink, 1.5);
        var on = (k.look > 0.3 && Math.sin(k.t * 6 + j + n * 2) > -0.3) || world.sky.night > 0.5;
        if (on) circle(g, lx, ly, 9, 'rgba(248,233,196,0.3)');
        circle(g, lx, ly, on ? 5 : 3.5, on ? C.cream : C.aqua);
      }
    });
    // dôme rayé
    g.save();
    g.beginPath(); g.moveTo(-128, by + 24);
    g.bezierCurveTo(-118, by - 90, 92, by - 108, 124, by + 14);
    g.quadraticCurveTo(10, by + 68, -128, by + 24); g.closePath();
    g.fillStyle = k.shell[0]; g.fill(); g.clip();
    g.strokeStyle = k.shell[1]; g.lineWidth = 11;
    for (i = 0; i < 4; i++) { g.beginPath(); g.ellipse(-10, by + 40, 48 + i * 30, 34 + i * 24, 0, Math.PI, TAU); g.stroke(); }
    g.fillStyle = C.cream; g.fillRect(-140, by + 20, 280, 9);
    g.fillStyle = C.coral; g.fillRect(-140, by + 29, 280, 50);
    g.restore();
    // pattes de devant
    f = foot(-66, 0.25); leg(g, -82, by + 34, f.x, f.y + 4, k.shell[0], 22);
    f = foot(92, 0.75); leg(g, 80, by + 34, f.x, f.y + 4, k.shell[0], 22);
    g.restore();
  }

  // ───── colosse 2 : le Fouisseur, baleine des sables ─────
  var whale = { dir: 1, x: 0, t: 0 }, manual = null, splashed = '';
  function breach(x, dir) {
    if (manual && T - manual.t0 < 7.5) return;
    manual = { t0: T, dir: dir, x: clamp(x - dir * 210, dir > 0 ? 40 : 480, dir > 0 ? W - 480 : W - 40) };
    note(70, 2.8, 'sine', 0.34, 2.1); note(105, 2.4, 'triangle', 0.1, 1.8, 0.3);
  }
  function whaleAt(p) {
    var x = whale.x + whale.dir * 440 * p;
    return { x: x, y: 700 - Math.sin(clamp(p, -0.3, 1.3) * Math.PI) * 330 };
  }
  function drawWhale(g) {
    var cycle = 27, n = Math.floor(T / cycle), r = hash(31, n), start = r() * 18, id, p;
    if (manual && T - manual.t0 < 7.4) { whale.dir = manual.dir; whale.x = manual.x; whale.t = T - manual.t0; id = 'm' + manual.t0; }
    else {
      whale.t = T - n * cycle - start; whale.dir = r() < 0.5 ? -1 : 1;
      whale.x = whale.dir > 0 ? 40 + r() * 500 : 480 + r() * 500; id = 'c' + n;
    }
    p = whale.t / 5.2;
    if (p < 0 || p > 1.42) return;
    var N = 18, i;
    for (i = N; i >= 0; i--) { // de la queue vers la tête
      var q = p - i * 0.021;
      var a = whaleAt(q), b = whaleAt(q + 0.012);
      var ang = Math.atan2(b.y - a.y, b.x - a.x);
      var r = i < 4 ? 40 + i * 3 : 52 - (i - 3) * 2.9;
      g.save(); g.translate(a.x, a.y); g.rotate(ang);
      if (whale.dir < 0) g.scale(1, -1);
      if (i === N) poly(g, [6, 0, -46, -44, -26, -2, -46, 40], world.whale[0]);
      if (i === 6) poly(g, [14, 20, -52, 98, -22, 18], world.whale[1]);
      if (i === 9) poly(g, [12, -20, -34, -72, -24, -14], world.whale[1]);
      circle(g, 0, 0, r, world.whale[0]);
      g.fillStyle = C.cream; g.beginPath(); g.arc(0, 0, r, 0.22 * Math.PI, 0.78 * Math.PI); g.fill();
      if (i % 3 === 1 && i < 16) circle(g, 0, -r * 0.55, 5, C.mustard);
      if (i === 0) {
        circle(g, 10, -10, 13, C.cream); circle(g, 14, -10, 7, C.ink); circle(g, 16, -13, 2.4, C.cream);
        line(g, [40, 10, 12, 22, -10, 18], C.ink, 4);
        for (var w = 0; w < 3; w++) {
          line(g, [30 - w * 7, 24 + w * 2, 52 - w * 14, 50 + w * 6 + Math.sin(whale.t * 5 + w) * 5], C.mustard, 3);
        }
      }
      g.restore();
    }
    // gerbes de sable à l'entrée et à la sortie
    var head = whaleAt(p), under = head.y > nearG(head.x), tag = id + (under && p > 0.5 ? 'b' : 'a');
    if (splashed !== tag && (p > 0.5 ? under : !under)) { splashed = tag; burst(head.x, nearG(head.x), 65, world.whale[0], 210, 200, 9, 420); }
  }

  // ───── les Roulis : ils trottent sur la dune, au rythme de l'horloge ─────
  var roulis = [];
  function scare(x, y) {
    var any = false;
    roulis.forEach(function (c) {
      var cy = nearG(c.x) + c.off - c.r - c.h;
      var d = dist(x, y, c.x, cy);
      if (d < c.r + 16) { c.vy = 430; c.jump = Math.max(c.jump, 1); c.spin = TAU; any = true; note(rand(620, 900), 0.22, 'square', 0.05, 1.7); }
      else if (d < 165) { c.push += (c.x < x ? -1 : 1) * 260; c.fear = 1.6; any = true; }
    });
    if (any) note(440, 0.18, 'triangle', 0.08, 0.6);
    return any;
  }

  function drawRoulis(g, dt) {
    var held = finger.down && finger.age > 0.6;
    roulis.forEach(function (c, i) {
      c.fear = Math.max(0, c.fear - dt);
      var u = T * c.hz + c.phase, n = Math.floor(u), f = u - n, move = clamp(f / 0.45, 0, 1);
      var home = mod(c.base + c.dir * c.hop * (n + move) - off('near'), W + 120) - 60;
      var want = held ? clamp(finger.x + (i - roulis.length / 2) * 40, 40, W - 40) - home : 0; // le doigt posé les attire
      c.push += ((want - c.dx) * 3 - c.push * 3.2) * dt; c.dx += c.push * dt;
      if (c.jump > 0) {
        c.vy -= 900 * dt; c.jump += c.vy * dt;
        if (c.spin > 0) c.spin = Math.max(0, c.spin - dt * 9);
        if (c.jump <= 0) { c.jump = 0; c.spin = 0; }
      }
      c.x = home + c.dx; c.t = T + c.phase;
      var hopping = f < 0.45 ? Math.sin(f / 0.45 * Math.PI) : 0;
      c.h = c.jump + hopping * c.hop * 0.45;
      var rise = f < 0.45 ? Math.cos(f / 0.45 * Math.PI) * 300 : 0;
      var vy = c.jump > 0 ? c.vy : rise;
      var ground = nearG(c.x) + c.off, r = c.r;
      var squash = c.h <= 0 ? 1 + Math.sin(c.t * 3) * 0.04 : 1 - clamp(vy / 2200, -0.14, 0.14);
      var cy = ground - r * squash - c.h - 6;
      oval(g, c.x, ground + 2, r * (1 - clamp(c.h / 260, 0, 0.6)), 4, 'rgba(28,18,54,0.45)');
      // regard : vers le doigt s'il est posé
      var lx = finger.down ? clamp((finger.x - c.x) / 120, -1, 1) : Math.sin(c.t * 0.7) * 0.8 * c.dir;
      var ly = finger.down ? clamp((finger.y - cy) / 120, -1, 1) : 0.1;
      c.ex = ease(c.ex, lx, 8, dt); c.ey = ease(c.ey, ly, 8, dt);
      g.save(); g.translate(c.x, cy); g.rotate(c.spin * c.dir);
      line(g, [-r * 0.4, r * 0.7 * squash, -r * 0.5, r * squash + 6], C.ink, 5);
      line(g, [r * 0.4, r * 0.7 * squash, r * 0.5, r * squash + 6], C.ink, 5);
      var wob = Math.sin(c.t * 4) * 4 - (c.fear ? c.dir * 9 : 0);
      line(g, [0, -r * squash, wob * 0.5, -r * squash - 12, wob, -r * squash - 18], C.ink, 3);
      circle(g, wob, -r * squash - 20, 5, c.c);
      oval(g, 0, 0, r / squash, r * squash, c.c);
      var blink = (c.t % 3.7) > 3.56 ? 0.1 : 1, er = r * 0.52 * (c.fear ? 1.14 : 1);
      oval(g, 0, -r * 0.1, er, er * blink, c.c === C.cream ? '#ffffff' : C.cream);
      oval(g, c.ex * er * 0.4, -r * 0.1 + c.ey * er * 0.35, er * 0.48, er * 0.48 * blink, C.ink);
      if (blink === 1) circle(g, c.ex * er * 0.4 + 2, -r * 0.1 + c.ey * er * 0.35 - 2, 2, C.cream);
      g.restore();
    });
  }

  // ───── les Voiliers : un vol différent à chaque passage ─────
  var flock = [];
  for (var v0 = 0; v0 < 10; v0++) flock.push({ x: -200, y: 0, px: 0, py: 0, vx: 0, vy: 0, flash: 0, p: null });

  function populate() {
    var colors = [C.mustard, C.aqua, C.cream, C.coral];
    roulis = [];
    for (var i = 0; i < world.roulisN; i++) {
      var r = hash(41, world.day * 16 + i), baby = i >= 6;
      roulis.push({ base: (i + r() * 0.8) * (W + 120) / world.roulisN, dir: r() < 0.6 ? 1 : -1, hz: 0.4 + r() * 0.4, hop: 40 + r() * 40,
        phase: r() * 9, r: baby ? 10 + r() * 3 : 15 + r() * 9, c: colors[(i + mod(world.day, 4)) % 4], off: 10 + r() * 28,
        x: 0, h: 0, jump: 0, vy: 0, dx: 0, push: 0, fear: 0, spin: 0, ex: 0, ey: 0, t: 0 });
    }
  }

  function startle(x, y) {
    var any = false;
    flock.forEach(function (f) {
      if (dist(x, y, f.x, f.y) < 110) {
        f.vx = Math.min(f.vx + 130, 140);
        f.vy = clamp(f.vy + (f.y >= y ? 170 : -170), -200, 200);
        f.flash = 2.4; any = true;
      }
    });
    if (any) { note(880, 0.5, 'sine', 0.09, 1.5); note(1320, 0.6, 'sine', 0.06, 1.3, 0.1); }
    return any;
  }

  function drawFlock(g, dt) {
    var span = W + 620, u = T * 52, pass = Math.floor(u / span), bx = u - pass * span - 280;
    var r = hash(51, pass), count = world.flockN + Math.floor(r() * 4), top = 195 + r() * 100;
    var col = [C.cream, C.mustard, C.aqua, C.coral][mod(pass, 4)];
    flock.slice(0, Math.min(10, count)).forEach(function (f, i) {
      var q = hash(52, pass * 16 + i), ox = i * 42 + q() * 24 - 12, oy = q() * 68 - 34;
      f.s = 0.55 + q() * 0.5;
      if (f.p === null) f.p = q() * 6 + T * 2.6 % TAU;
      f.vx += (-1.44 * f.px - 2.4 * f.vx) * dt; f.vy += (-1.44 * f.py - 2.4 * f.vy) * dt; // ressort amorti
      f.px += f.vx * dt; f.py += f.vy * dt;
      f.flash = Math.max(0, f.flash - dt);
      var hurry = f.flash / 2.4;
      f.p += dt * (2.6 + hurry * 9);
      if (hurry > 0.4 && Math.random() < dt * 9) burst(f.x - 24 * f.s, f.y, 1, C.cream, 12, 0, 4, 0);
      f.x = bx - ox + 140 + f.px;
      f.y = top + oy + Math.sin(T * 0.5 + i * 0.7) * 30 + f.py;
      var flap = Math.sin(f.p), s = f.s;
      g.save(); g.translate(f.x, f.y); g.rotate(Math.atan2(f.vy, 34 + f.vx) * 0.6); g.scale(s, s);
      g.fillStyle = col; g.beginPath(); g.moveTo(30, 0);
      g.quadraticCurveTo(6, -10, -22, -26 - flap * 20); g.quadraticCurveTo(-8, -4, -20, 0);
      g.quadraticCurveTo(-8, 4, -22, 18 + flap * 16); g.quadraticCurveTo(6, 10, 30, 0); g.fill();
      line(g, [-18, 0, -40, 3 + flap * 4, -58, -2 - flap * 5], col, 2.5);
      circle(g, 18, -2, 3, C.ink);
      g.restore();
    });
  }

  // ───── fleurs-paraboles du premier plan : elles se ferment au toucher ─────
  var bloomState = {};
  function bloomsInView() {
    var o = off('front'), out = [];
    for (var s = Math.floor((visX0 - 60 + o) / 230), e = Math.floor((visX1 + 60 + o) / 230); s <= e; s++) {
      var r = hash(6, s), wx = s * 230 + r() * 170;
      if (r() < 0.75) out.push({ id: s, x: wx - o, y: 750, h: 44 + r() * 70, c: [C.coral, C.mustard, C.aqua][Math.floor(r() * 3)] });
    }
    return out;
  }
  function touchPlants(x, y) {
    var any = false;
    bloomsInView().forEach(function (b) {
      if (dist(x, y, b.x, b.y - b.h) < 42) {
        bloomState[b.id] = { shut: 3.5, open: 1 }; any = true;
        burst(b.x, b.y - b.h, 16, b.c, 80, 60, 5, 40); note(rand(300, 420), 0.5, 'triangle', 0.1, 0.7);
      }
    });
    var wx = x + off('mid');
    for (var s = Math.floor(wx / 120) - 1; s <= Math.floor(wx / 120) + 1; s++) {
      var m = midItem(s), base = midY(m.wx) + 14;
      if (m.on && Math.abs(wx - m.wx) < 30 && y > base - m.h - 20 && y < base) {
        any = true; burst(x, base - m.h, 14, C.cream, 100, 20, 4, 10);
        note([523, 659, 784, 880, 1047, 1175][mod(s, 6)], 1.8, 'sine', 0.14);
      }
    }
    return any;
  }
  function drawBlooms(g, dt) {
    bloomsInView().forEach(function (b) {
      var st = bloomState[b.id], open = 1;
      if (st) {
        st.shut -= dt; st.open = ease(st.open, st.shut > 0 ? 0.12 : 1, st.shut > 0 ? 9 : 1.6, dt); open = st.open;
        if (st.shut < -4) delete bloomState[b.id];
      }
      var sway = Math.sin(T * 1.1 + b.id) * 6, x = b.x + sway, y = b.y - b.h;
      g.strokeStyle = C.ink; g.lineWidth = 6; g.beginPath(); g.moveTo(b.x, b.y + 30);
      g.quadraticCurveTo(b.x - sway, b.y - b.h * 0.5, x, y); g.stroke();
      var rx = 30 * open + 4, ry = 16 + (1 - open) * 12;
      oval(g, x, y, rx, ry, b.c);
      oval(g, x, y - 3 * open, rx * 0.62, ry * 0.5 * open, C.ink);
      circle(g, x, y - 4 - 10 * open, 5 * open, C.cream);
    });
  }

  // ───── silhouettes de Marcheuses au loin ─────
  function drawFarWalkers(g, dt) {
    var haze = mix(world.sky.bands[6], world.tint[0], 0.55);
    world.far.forEach(function (f) {
      var t = T + f.t, x = mod(f.x + f.dir * f.speed * T, W + 400) - 200;
      g.save(); g.translate(x, farY(x + off('far')) + 6); g.scale(f.s * f.dir, f.s);
      [-70, -38, 42, 74].forEach(function (hip, i) {
        var a = t * (f.speed / 7) + i * Math.PI / 2, fx = hip + Math.sin(a) * 30, lift = Math.max(0, Math.cos(a)) * 20;
        line(g, [hip, -150, (hip + fx) / 2 - 24, -82, fx, -lift], haze, 13);
      });
      g.fillStyle = haze; g.beginPath(); g.ellipse(0, -150, 104, 70, 0, Math.PI, TAU); g.fill();
      oval(g, 0, -150, 104, 24, haze);
      line(g, [88, -156, 128, -170, 142, -232], haze, 24);
      oval(g, 154, -236, 28, 19, haze);
      line(g, [-96, -150, -150, -132, -186, -140], haze, 11);
      line(g, [-30, -205, -34, -262], haze, 7); line(g, [30, -208, 36, -246], haze, 7);
      oval(g, -34, -264, 27, 14, haze); oval(g, 36, -248, 21, 11, haze);
      g.restore();
    });
  }

  // ───── le Dormeur de pierre : une fausse montagne qui passe avec le paysage ─────
  var sleeper = { x: -999, y: 0, touched: -99 };
  function findSleeper() {
    var o = off('mid');
    for (var s = Math.floor((o - 200) / 1700); s <= Math.floor((o + W + 200) / 1700); s++) {
      var x = s * 1700 + 500 + hash(7, s)() * 600 - o;
      if (x > -180 && x < W + 180) return x;
    }
    return null;
  }
  function wakeSleeper() {
    sleeper.touched = T;
    note(52, 3, 'sine', 0.34, 1.5); note(78, 2.4, 'triangle', 0.1, 1.2, 0.5);
    burst(sleeper.x, midG(sleeper.x), 30, world.tint[1], 120, 90, 8, 300);
  }
  function sleeperHit(x, y) {
    return findSleeper() !== null && Math.abs(x - sleeper.x) < 85 && y > sleeper.y - 140 && y < sleeper.y + 6;
  }
  function lifted(t, len) { return clamp(Math.min(t, len - t) / 2.5, 0, 1); }
  function drawSleeper(g) {
    var x = findSleeper();
    if (x === null) return;
    var rise = Math.max(lifted(mod(T, 41), 14), lifted(T - sleeper.touched, 10));
    var W0 = world.tint, base = midG(x) + 16, y = base - rise * 92 + Math.sin(T * 0.7) * 2;
    sleeper.x = x; sleeper.y = y;
    if (rise > 0.03) {
      [-58, 58].forEach(function (d, i) {
        var step = Math.sin(T * 3 + i * Math.PI) * 6 * rise;
        line(g, [x + d * 0.8, y - 16, x + d * 1.35, (y + base) / 2 - 8, x + d * 1.15 + step, base + 8], W0[0], 24);
      });
    }
    var shade = world.sky.night * 0.3;
    poly(g, [x - 90, y, x - 70, y - 46, x - 56, y - 50, x - 46, y - 128, x + 36, y - 134, x + 52, y - 70, x + 68, y - 62, x + 90, y], W0[0]);
    poly(g, [x + 8, y - 132, x + 36, y - 134, x + 52, y - 70, x + 68, y - 62, x + 90, y, x + 30, y], W0[1]);
    if (shade > 0.02) poly(g, [x - 90, y, x - 70, y - 46, x - 46, y - 128, x + 36, y - 134, x + 52, y - 70, x + 90, y], 'rgba(11,18,48,' + shade + ')');
    [[-32, 26], [-8, 40], [16, 22]].forEach(function (c) {
      poly(g, [x + c[0] - 8, y - 128, x + c[0], y - 128 - c[1], x + c[0] + 8, y - 130], C.aqua);
    });
    var open = clamp((rise - 0.12) * 1.6, 0, 1), ey = y - 88;
    if (open <= 0.02) line(g, [x - 30, ey, x - 8, ey + 5, x + 14, ey], W0[4], 4);
    else {
      oval(g, x - 8, ey, 24, 17 * open, C.cream);
      var lx = finger.down ? clamp((finger.x - x) / 90, -1, 1) : Math.sin(T * 0.8);
      oval(g, x - 8 + lx * 9, ey + 1, 9, 12 * open, C.ink);
    }
  }

  // ───── les Veilleurs : la nuit et au petit matin ─────
  var bows = {};
  function watchersInView() {
    var o = off('mid'), out = [];
    for (var s = Math.floor((o - 100) / 390), e = Math.floor((o + W + 100) / 390); s <= e; s++) {
      var r = hash(8, s), wx = s * 390 + r() * 220;
      out.push({ id: s, x: wx - o, h: 130 + r() * 75, p: r() * 6, hx: 0, hy: 0 });
    }
    return out;
  }
  var seen = [];
  function drawWatchers(g, dt, t) {
    var a = world.watch;
    if (a <= 0.01) return;
    seen = watchersInView();
    seen.forEach(function (v) {
      var i = mod(v.id, 3);
      v.bow = bows[v.id] = ease(bows[v.id] || 0, 0, 0.6, dt);
      var base = midG(v.x) + 34, sway = Math.sin(t * 0.6 + v.p) * 14;
      var hx = v.x + sway, hy = base - v.h * a + v.bow * 70 + Math.sin(t * 1.3 + v.p) * 5;
      [-30, 4, 34].forEach(function (d) {
        line(g, [hx, hy + 14, v.x + d * 1.3 + sway * 0.3, hy + (base - hy) * 0.55, v.x + d, base], C.ink, 5);
      });
      v.hx = hx; v.hy = hy;
      circle(g, hx, hy, 46, 'rgba(248,233,196,' + 0.1 * a + ')');
      oval(g, hx, hy, 19, 26, C.ink);
      var blink = ((t + i * 1.7) % 6.1) > 5.95 ? 0.1 : 1;
      oval(g, hx, hy - 3, 11, 11 * blink, C.cream); oval(g, hx, hy - 3, 4, 7 * blink, C.teal);
      for (var j = -1; j <= 1; j++) {
        var lx = hx + j * 12 + Math.sin(t * 1.8 + j + v.p) * 5, ly = hy + 52 + Math.abs(j) * -8;
        line(g, [hx + j * 9, hy + 20, lx, ly], C.ink, 2);
        circle(g, lx, ly, 9, 'rgba(92,200,189,' + 0.25 * a + ')'); circle(g, lx, ly, 3.5, C.aqua);
      }
    });
  }
  function touchWatchers(x, y) {
    if (world.watch < 0.5) return false;
    return seen.some(function (v) {
      if (dist(x, y, v.hx, v.hy) > 40) return false;
      var i = mod(v.id, 3);
      bows[v.id] = 1; note([392, 494, 587][i], 2, 'sine', 0.14, 1.02); burst(v.hx, v.hy, 14, C.aqua, 80, 20, 4, 8);
      return true;
    });
  }

  // ───── l'heure et le nom : seulement au toucher, puis ils s'effacent ─────
  var info = { age: 99 };
  function drawInfo(g, dt) {
    info.age += dt;
    var a = info.age < 0.4 ? info.age / 0.4 : info.age < 4 ? 1 : 1 - (info.age - 4) / 1.2;
    if (a <= 0 || EMBED) return;
    var d = new Date(), time = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    g.globalAlpha = clamp(a, 0, 1) * 0.9;
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    [['rgba(11,18,48,0.55)', 1.5], [C.cream, 0]].forEach(function (p) {
      g.fillStyle = p[0];
      g.font = '300 34px "Avenir Next", Futura, sans-serif'; g.fillText(time, 34 + p[1], 58 + p[1]);
      g.font = '600 12px Futura, "Trebuchet MS", sans-serif'; g.fillText('K  E  S  S  A', 36 + p[1], 80 + p[1]);
    });
    g.globalAlpha = 1;
  }

  // ───── toucher ─────
  var finger = { down: false, x: 0, y: 0, age: 0 };
  function toWorld(e) {
    return { x: (e.clientX - view.x) / view.s, y: (e.clientY - view.y) / view.s };
  }
  function press(x, y) {
    finger.down = true; finger.x = x; finger.y = y; finger.age = 0;
    unlock();
    // toucher l'heure visible ramène au tableau de bord
    if (RETOUR && info.age > 0.3 && info.age < 4.8 && x < 200 && y < 110) { window.location.href = '../'; return; }
    info.age = info.age > 0.4 && info.age < 4 ? 0.4 : 0;
    if (touchPlants(x, y)) return;
    if (scare(x, y)) return;
    if (startle(x, y)) return;
    if (touchWatchers(x, y)) return;
    if (walkerHit(x, y)) { walkerTouched(); return; }
    if (sleeperHit(x, y)) { wakeSleeper(); return; }
    if (y > midG(x) - 10) {
      burst(x, y, 22, C.rose, 110, 110, 7, 380);
      breach(x, x < W / 2 ? 1 : -1);
    } else {
      burst(x, y, 12, C.cream, 90, 0, 4, 0);
      note([392, 440, 523, 587][(x / 256) & 3], 1.2, 'sine', 0.08);
    }
  }
  function move(x, y) { if (finger.down) { finger.x = x; finger.y = y; } }
  function release() { finger.down = false; }

  canvas.addEventListener('touchstart', function (e) { e.preventDefault(); var p = toWorld(e.changedTouches[0]); press(p.x, p.y); }, { passive: false });
  canvas.addEventListener('touchmove', function (e) { e.preventDefault(); var p = toWorld(e.changedTouches[0]); move(p.x, p.y); }, { passive: false });
  canvas.addEventListener('touchend', function (e) { e.preventDefault(); unlock(); release(); }, { passive: false });
  canvas.addEventListener('touchcancel', release);
  canvas.addEventListener('mousedown', function (e) { var p = toWorld(e); press(p.x, p.y); });
  canvas.addEventListener('mousemove', function (e) { var p = toWorld(e); move(p.x, p.y); });
  window.addEventListener('mouseup', release);

  // ───── boucle ─────
  var veil = 0, lit = -1;
  function rebuild() {
    var c = clockNow();
    T = nowT();
    if (!world || c.day !== world.day) { veil = world ? 1 : 0; world = makeWorld(c.day); populate(); lit = -1; }
    world.hour = c.hour; world.sky = skyAt(c.hour); world.watch = watchAt(c.hour);
    var n = Math.round(world.sky.night * 12);
    if (n !== lit) { lit = n; clearTiles(); }
    var sky = layers.sky || (layers.sky = document.createElement('canvas'));
    sky.width = canvas.width; sky.height = canvas.height;
    var g = sky.getContext('2d');
    g.setTransform(view.dpr * view.s, 0, 0, view.dpr * view.s, view.dpr * view.x, view.dpr * view.y);
    paintSky(g); finish(g, sky, 0);
  }
  function resize() {
    var cw = window.innerWidth, ch = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 1.5); // l'A7 n'a qu'1 Go de mémoire
    view.s = Math.max(cw / W, ch / H);
    view.x = (cw - W * view.s) / 2;
    view.y = (ch - H * view.s) / 2;
    visX0 = -view.x / view.s; visX1 = (cw - view.x) / view.s;
    canvas.width = Math.round(cw * view.dpr);
    canvas.height = Math.round(ch * view.dpr);
    clearTiles();
    rebuild();
  }

  var last = 0;
  function frame(now) {
    window.requestAnimationFrame(frame);
    if (now - last < (EMBED ? 48 : 31)) return; // 30 images par seconde, 20 dans l'aperçu
    var dt = Math.min(0.08, (now - last) / 1000 || 0.033);
    last = now; T = nowT();
    if (finger.down) finger.age += dt;
    var k = view.dpr * view.s;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layers.sky, 0, 0);
    ctx.setTransform(k, 0, 0, k, view.dpr * view.x, view.dpr * view.y);
    drawFarWalkers(ctx);
    drawFlock(ctx, dt);
    drawLayer('far');
    drawSleeper(ctx);
    drawWalker(ctx, dt);
    drawLayer('mid');
    drawWatchers(ctx, dt, T);
    drawWhale(ctx);
    drawLayer('near');
    drawRoulis(ctx, dt);
    drawParts(ctx, dt);
    drawLayer('front');
    drawBlooms(ctx, dt);
    drawInfo(ctx, dt);
    if (veil > 0) { ctx.globalAlpha = veil; ctx.fillStyle = C.night; ctx.fillRect(-200, -200, W + 400, H + 400); ctx.globalAlpha = 1; veil -= dt * 0.8; }
  }

  var pending = 0;
  window.addEventListener('resize', function () { clearTimeout(pending); pending = setTimeout(resize, 150); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) rebuild(); });
  setInterval(rebuild, 60 * 1000); // la lumière évolue
  resize();
  window.requestAnimationFrame(frame);
})();
