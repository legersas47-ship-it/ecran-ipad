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
    nuit: ['#02040c', '#050a1f', '#0a1233', '#14194a', '#231d58', '#3a2a68', '#5b3a78', '#8a4a80'],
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
    var r = rng(77), out = [], tints = ['#f8e9c4', '#cfe2ff', '#ffd9b0', '#ffffff', '#bcd0ff'];
    for (var i = 0; i < 420; i++) {
      var big = r() < 0.035;
      out.push({ a: r() * TAU, d: 30 + r() * 950, s: big ? 3.5 + r() * 2.5 : 0.8 + r() * 1.7, c: tints[Math.floor(r() * 5)], big: big, tw: r() * TAU });
    }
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

  // le fond profond (voie lactée, nébuleuses, galaxie) : peint une seule fois, comme une photo
  var deep = null, DEEPX = 288;
  function buildDeep() {
    deep = document.createElement('canvas'); deep.width = 1600; deep.height = 470;
    var g = deep.getContext('2d'), r = rng(4242), i, t;
    function blob(x, y, rad, rgb, a) {
      var gr = g.createRadialGradient(x + DEEPX, y, 0, x + DEEPX, y, rad);
      gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); gr.addColorStop(0.5, 'rgba(' + rgb + ',' + (a * 0.4).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = gr; g.fillRect(x + DEEPX - rad, y - rad, rad * 2, rad * 2);
    }
    var ax = -250, ay = 470, bx = 1300, by = 10, dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy), nx = -dy / L, ny = dx / L;
    function band(t, off) { return [ax + dx * t + nx * off, ay + dy * t + ny * off + Math.sin(t * 7) * 18]; }
    g.globalCompositeOperation = 'screen';
    for (i = 0; i <= 50; i++) {
      t = i / 50; var c = band(t, 0), w = 1 + Math.sin(t * 5) * 0.2;
      blob(c[0], c[1], 160 * w, '120,110,210', 0.075); blob(c[0], c[1], 95 * w, '200,190,255', 0.09); blob(c[0], c[1], 45 * w, '255,236,215', 0.07);
    }
    blob(band(0.38, 0)[0], band(0.38, 0)[1], 130, '255,185,130', 0.16);
    blob(230, 175, 210, '194,72,106', 0.30); blob(265, 145, 110, '255,140,170', 0.22);
    blob(830, 235, 200, '31,160,170', 0.26); blob(860, 215, 100, '120,230,220', 0.2);
    blob(560, 85, 160, '120,80,220', 0.25); blob(150, 330, 130, '90,120,230', 0.2);
    g.globalCompositeOperation = 'source-over';
    for (i = 0; i < 16; i++) { var d = band(r(), (r() - 0.5) * 70); blob(d[0], d[1], 28 + r() * 45, '2,4,14', 0.34); }
    g.globalCompositeOperation = 'screen';
    for (i = 0; i < 3600; i++) {
      var q = band(r(), (r() + r() + r() - 1.5) * 150);
      g.fillStyle = 'rgba(255,' + (225 + Math.floor(r() * 30)) + ',' + (200 + Math.floor(r() * 55)) + ',' + (0.15 + r() * 0.6).toFixed(2) + ')';
      var sz = r() < 0.06 ? 1.7 : 0.9; g.fillRect(q[0] + DEEPX, q[1], sz, sz);
    }
    // une galaxie spirale lointaine
    g.save(); g.translate(500 + DEEPX, 168); g.rotate(-0.5); g.scale(1, 0.38);
    blob(-DEEPX, 0, 1, '0,0,0', 0);
    var core = g.createRadialGradient(0, 0, 0, 0, 0, 26);
    core.addColorStop(0, 'rgba(255,230,190,0.95)'); core.addColorStop(0.4, 'rgba(255,200,150,0.35)'); core.addColorStop(1, 'rgba(255,200,150,0)');
    g.fillStyle = core; g.fillRect(-30, -30, 60, 60);
    for (var arm = 0; arm < 2; arm++) for (i = 0; i < 320; i++) {
      var th = i * 0.055 + arm * Math.PI, rad = 4 + i * 0.3, sx = Math.cos(th) * rad + (r() - 0.5) * 7, sy = Math.sin(th) * rad + (r() - 0.5) * 7;
      g.fillStyle = 'rgba(' + (i < 120 ? '255,225,190' : '175,205,255') + ',' + (0.75 - i / 480).toFixed(2) + ')'; g.fillRect(sx, sy, 1.6, 1.6);
    }
    g.restore();
    g.globalCompositeOperation = 'source-over';
  }

  function buildBg() {
    var hour = hourNow(), sky = skyAt(hour), n = sky.night, i;
    bgNight = n; bgLit = litStars();
    function dk(c) { return mix(c, '#0d1330', n * 0.62); }
    soil = [dk('#3a1646'), dk('#5d2663'), dk('#6d2f6f'), dk('#8f4a88')];
    if (!deep) buildDeep();
    if (!bg) bg = document.createElement('canvas');
    bg.width = canvas.width; bg.height = canvas.height;
    var g = bg.getContext('2d');
    g.setTransform(view.dpr * view.s, 0, 0, view.dpr * view.s, view.dpr * view.x, view.dpr * view.y);
    var gr = g.createLinearGradient(0, -80, 0, 440);
    for (i = 0; i < 8; i++) gr.addColorStop(i / 7, sky.bands[i]);
    g.fillStyle = gr; g.fillRect(-1500, -1500, W + 3000, 1500 + 480);
    if (n > 0.02) { g.globalAlpha = Math.min(1, n * 1.1); g.drawImage(deep, -DEEPX, 0); g.globalAlpha = 1; }
    // étoiles, avec les plus brillantes en croix comme sur les photos du télescope
    var rot = (now() / 86164000) * TAU, st, sx, sy;
    for (i = 0; i < STARS.length; i++) {
      st = STARS[i];
      sx = W / 2 + Math.cos(st.a + rot) * st.d; sy = 380 + Math.sin(st.a + rot) * st.d * 0.7;
      if (sy > 395 || sy < -40 || sx < -40 || sx > W + 40) continue;
      g.globalAlpha = (0.1 + n * 0.9) * (0.65 + 0.35 * Math.sin(st.tw));
      if (st.big) {
        circle(g, sx, sy, st.s * 3.2, 'rgba(200,215,255,0.12)');
        seg(g, sx - st.s * 5, sy, sx + st.s * 5, sy, 'rgba(248,233,196,0.55)', 1); seg(g, sx, sy - st.s * 5, sx, sy + st.s * 5, 'rgba(248,233,196,0.55)', 1);
        circle(g, sx, sy, st.s * 0.7, '#ffffff');
      } else circle(g, sx, sy, st.s * 0.55, st.c);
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
      var spx = 110 + p * 800, spy = 450 - Math.sin(clamp(p, 0, 1) * Math.PI) * 235;
      [[96, 'rgba(248,233,196,0.16)'], [76, 'rgba(248,233,196,0.28)'], [56, C.cream]].forEach(function (a) { circle(g, spx, spy, a[0], a[1]); });
    }
    drawMoon(g, 880, 110, 40, moonPhase(), sky.bands[1], 0.25 + n * 0.75);
    // la géante à anneaux, comme sur une photo de sonde
    var px = 770, py = 292, pr = 76, col = ['#ee6c4d', '#c2486a', '#f2b134'];
    g.globalAlpha = 0.45 + 0.55 * n;
    function ring(front) {
      g.save(); g.translate(px, py); g.rotate(-0.32); g.scale(pr / 96, pr / 96);
      [[176, 30, col[2], 13], [152, 25, C.cream, 4]].forEach(function (a) {
        g.strokeStyle = a[2]; g.lineWidth = a[3]; g.beginPath();
        g.ellipse(0, 0, a[0], a[1], 0, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke();
      });
      g.restore();
    }
    circle(g, px, py, pr + 14, 'rgba(238,108,77,0.10)');
    ring(false);
    g.save(); g.beginPath(); g.arc(px, py, pr, 0, TAU); g.clip();
    g.fillStyle = col[0]; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    g.translate(px, py); g.rotate(-0.32);
    [[-0.73, 0.19, col[1]], [-0.35, 0.09, C.cream], [-0.08, 0.27, col[1]], [0.38, 0.12, col[2]], [0.65, 0.25, col[1]]].forEach(function (b) {
      g.fillStyle = b[2]; g.fillRect(-pr * 1.3, b[0] * pr, pr * 2.6, b[1] * pr);
    });
    g.rotate(0.32); g.translate(-px, -py);
    var sh = g.createRadialGradient(px - 28, py - 28, 6, px, py, pr);
    sh.addColorStop(0, 'rgba(255,255,255,0.2)'); sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(10,5,30,0.7)');
    g.fillStyle = sh; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    g.restore();
    ring(true);
    g.globalAlpha = 1;
    // voile de l'horizon
    var hz = g.createLinearGradient(0, 290, 0, 440);
    hz.addColorStop(0, 'rgba(190,90,150,0)'); hz.addColorStop(1, 'rgba(225,125,125,' + (0.3 * n).toFixed(3) + ')');
    g.fillStyle = hz; g.fillRect(-1500, 290, W + 3000, 150);
    // collines et champ
    ridge(g, function (x) { return 408 + Math.sin(x * 0.006 + 1) * 12; }, dk('#b84d62'));
    ridge(g, function (x) { return 436 + Math.sin(x * 0.0057 + 2.2) * 14 + Math.sin(x * 0.014) * 5; }, dk('#8f2f5a'));
    ridge(g, function (x) { return 462 + Math.sin(x * 0.004 + 0.4) * 6; }, dk('#6a2750'));
    for (var r = 0; r < 3; r++) {
      var sc = 0.78 + r * 0.11, ry = 450 + r * 92;
      oval(g, W / 2, ry + 6 * sc, (390 + r * 40) * sc * 1.25, 46 * sc, dk(r % 2 ? '#7d2754' : '#74234f'));
    }
    setPad();
  }

  // ───── son : ambiance et bruitages synthétisés (rien à télécharger) ─────
  // iOS n'autorise le son qu'après un toucher : le premier toucher lance l'ambiance.
  var AU = { ctx: null, on: true, master: null, next: 0, nextCk: 0, pad: [] };
  try { if (window.localStorage.getItem('kessa-son') === '0') AU.on = false; } catch (e) {}
  var PENTA = [329.63, 392, 440, 493.88, 587.33, 659.25, 783.99, 880];
  function tone(f, dur, type, vol, delay, slide) {
    if (!AU.ctx || !AU.on) return;
    var c = AU.ctx, o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + (delay || 0);
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(AU.master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function bell(f, v) { tone(f, 3, 'sine', v, 0); tone(f * 2.01, 1.6, 'sine', v * 0.35, 0); }
  function sfx(n) {
    var k;
    if (n === 'plant') { tone(260, 0.14, 'sine', 0.14, 0, 150); tone(520, 0.1, 'sine', 0.05, 0.04, 300); }
    else if (n === 'harvest') [523, 659, 784].forEach(function (f, i) { tone(f, 0.5, 'triangle', 0.1, i * 0.07); });
    else if (n === 'sell') [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.35, 'sine', 0.1, i * 0.06); });
    else if (n === 'buy') { tone(440, 0.2, 'triangle', 0.1, 0); tone(660, 0.3, 'triangle', 0.1, 0.09); }
    else if (n === 'star') [1319, 1760, 2093].forEach(function (f, i) { tone(f, 1.2, 'sine', 0.07, i * 0.1); });
    else if (n === 'tap') tone(520, 0.05, 'sine', 0.05, 0);
  }
  function monsterSfx(m) {
    var k;
    if (m === 0) tone(110, 0.7, 'sawtooth', 0.05, 0, 70);
    else if (m === 1) { tone(700, 0.9, 'sine', 0.07, 0, 1100); tone(706, 0.9, 'sine', 0.05, 0, 1090); }
    else if (m === 2) tone(150, 0.8, 'triangle', 0.1, 0, 320);
    else if (m === 3) for (k = 0; k < 4; k++) tone(900 + k * 60, 0.07, 'square', 0.035, k * 0.11);
    else if (m === 4) { tone(500, 1.4, 'sine', 0.06, 0, 250); tone(750, 1.4, 'sine', 0.04, 0.05, 380); }
    else { tone(55, 1.5, 'sawtooth', 0.09, 0, 38); tone(82, 1.3, 'triangle', 0.07, 0.1, 55); }
  }
  function setPad() {
    if (!AU.ctx) return;
    var n = bgNight, root = n > 0.5 ? 110 : 130.81, ch = n > 0.5 ? [1, 1.5, 2, 2.5] : [1, 1.25, 1.5, 2];
    AU.pad.forEach(function (o, k) { o.frequency.setTargetAtTime(root * ch[k], AU.ctx.currentTime, 4); });
  }
  function startAmbience() {
    var c = AU.ctx, i;
    var buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); // le vent
    for (i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    var wg = c.createGain(); wg.gain.value = 0.06;
    src.connect(bp); bp.connect(wg); wg.connect(AU.master); src.start(0);
    var lfo = c.createOscillator(); lfo.frequency.value = 0.06; var lg = c.createGain(); lg.gain.value = 260;
    lfo.connect(lg); lg.connect(bp.frequency); lfo.start(0);
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.connect(AU.master); // la nappe
    [0, 1, 2, 3].forEach(function (k) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = k % 2 ? 'sine' : 'triangle'; o.detune.value = (k - 1.5) * 6; g.gain.value = 0.035;
      o.connect(g); g.connect(lp); o.start(0); AU.pad.push(o);
    });
    setPad();
  }
  function audioUnlock() {
    if (EMBED) return;
    if (!AU.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { AU.ctx = new AC(); } catch (e) { return; }
      AU.master = AU.ctx.createGain(); AU.master.gain.value = AU.on ? 0.6 : 0; AU.master.connect(AU.ctx.destination);
      startAmbience();
    }
    if (AU.ctx.state === 'suspended' && AU.ctx.resume) AU.ctx.resume();
  }
  function toggleSound() {
    AU.on = !AU.on;
    try { window.localStorage.setItem('kessa-son', AU.on ? '1' : '0'); } catch (e) {}
    if (AU.master) AU.master.gain.setTargetAtTime(AU.on ? 0.6 : 0, AU.ctx.currentTime, 0.1);
    if (AU.on) sfx('tap');
  }
  function audioTick() { // une note de cloche de temps en temps, des grillons la nuit
    if (!AU.ctx || !AU.on || AU.ctx.state !== 'running') return;
    var t = Date.now(), k;
    if (t > AU.next) { bell(PENTA[Math.floor(Math.random() * PENTA.length)], 0.05); AU.next = t + (bgNight > 0.5 ? 3000 + Math.random() * 7000 : 9000 + Math.random() * 14000); }
    if (bgNight > 0.4 && t > AU.nextCk) { for (k = 0; k < 3; k++) tone(4200, 0.05, 'sine', 0.012, k * 0.07); AU.nextCk = t + 1200 + Math.random() * 2200; }
  }

  // ───── les plantes ─────
  var CROPS = [
    { nom: 'Lumifleur', seed: 3, sell: 6, dur: 20 * 60000, col: C.aqua, unl: 0, qb: 50 },
    { nom: 'Perle-pomme', seed: 10, sell: 28, dur: 90 * 60000, col: '#f08fb0', unl: 0, qb: 250 },
    { nom: 'Sablier-vigne', seed: 40, sell: 150, dur: 5 * 3600000, col: C.mustard, unl: 0, qb: 1500 },
    { nom: 'Arbre-comète', seed: 150, sell: 650, dur: 12 * 3600000, col: C.coral, b: C.teal, unl: 0, qb: 8000 },
    { nom: 'Fleur-aurore', seed: 800, sell: 4200, dur: 24 * 3600000, col: '#7ee0a0', unl: 5000, qb: 40000 },
    { nom: 'Cristal-lotus', seed: 4000, sell: 27000, dur: 48 * 3600000, col: '#9ad0ff', unl: 40000, qb: 250000 },
    { nom: 'Banian stellaire', seed: 20000, sell: 180000, dur: 96 * 3600000, col: '#d6a0ff', unl: 300000, qb: 2000000 },
    { nom: 'Cœur de nébuleuse', seed: 120000, sell: 1400000, dur: 168 * 3600000, col: '#ff7aa8', b: '#7a3a9a', unl: 3000000, qb: 15000000 }
  ];
  var NC = CROPS.length, MAXQ = 12;
  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
  function fmtN(n) {
    n = Math.floor(n);
    if (n < 10000) return String(n);
    var u = ['k', 'M', 'B', 'T', 'Qa'], i = -1, v = n;
    while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
    return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : String(Math.floor(v))) + u[i];
  }
  var UPS = [
    { id: 'serre', nom: 'Serre étoilée', desc: 'Les graines poussent 15 % plus vite', cost: [60, 150, 350, 800] },
    { id: 'panier', nom: 'Panier d\u2019astronome', desc: 'Tout se vend 10 % plus cher', cost: [50, 120, 260, 520, 1000] },
    { id: 'lanterne', nom: 'Lanterne de veille', desc: 'Les fruits mûrs se fanent moins vite', cost: [80, 240, 700] }
  ];

  function freshState() {
    var plots = [], open = [];
    for (var i = 0; i < NB; i++) { plots.push(null); open.push(i >= 12); }
    return { v: 1, coins: 12, plots: plots, open: open, stock: zeros(NC), val: zeros(NC),
      up: { serre: 0, panier: 0, lanterne: 0 }, harvests: 0, mon: [0, 0, 0, 0, 0, 0],
      q: zeros(NC), unl: [1, 1, 1, 1, 0, 0, 0, 0], earned: 0, run: 0, stars: 0, rebirths: 0, medals: {} };
  }
  function fix(s) { // chaque nouveauté ajoute ses champs ici : une vieille sauvegarde reste valable
    if (!s.mon) s.mon = [0, 0, 0, 0, 0, 0]; if (!s.ts) s.ts = 0; if (!s.autoUntil) { s.autoFrom = 0; s.autoUntil = 0; }
    while (s.stock.length < NC) s.stock.push(0);
    while (s.val.length < NC) s.val.push(0);
    if (!s.q) s.q = zeros(NC); while (s.q.length < NC) s.q.push(0);
    if (!s.unl) s.unl = [1, 1, 1, 1, 0, 0, 0, 0]; while (s.unl.length < NC) s.unl.push(0);
    if (s.earned === undefined) { s.earned = Math.round((s.coins || 0) + (s.harvests || 0) * 30); s.run = s.earned; s.stars = 0; s.rebirths = 0; s.medals = {}; }
    return s;
  } // la progression d'avant est conservée
  function load() {
    try {
      var s = JSON.parse(window.localStorage.getItem('kessa-jardin'));
      if (s && s.v === 1 && s.plots) return fix(s);
    } catch (e) {}
    return fix(freshState());
  }
  var S = load();

  // ───── synchronisation : une copie en ligne, partagée par Safari, l'icône d'accueil et l'aperçu ─────
  // (sur iOS, chacun a sa propre mémoire locale). On ne perd jamais de progression : la copie la plus
  // avancée gagne (récoltes, parcelles, améliorations, monstres), et à égalité la plus récente.
  var SYNC_URL = 'https://textdb.dev/api/data/kessa-539466668a7e8d405f1a8bbf';
  var sync = { ok: false, need: false, busy: false, timer: 0, tried: false };
  function score(s) {
    var n = (s.harvests || 0), k;
    for (k in s.up) n += 5 * s.up[k];
    s.open.forEach(function (o, i) { if (o && i < 12) n += 3; });
    (s.mon || []).forEach(function (m) { if (m) n += 5; });
    n += (s.stars || 0) * 300 + (s.rebirths || 0) * 500 + (s.unl || []).reduce(function (a, u) { return a + (u ? 8 : 0); }, 0);
    (s.q || []).forEach(function (l) { n += 2 * l; });
    for (k in (s.medals || {})) n += 5;
    return n;
  }
  var snap = '';
  function stamp() { // date la sauvegarde seulement si quelque chose a vraiment changé
    var lt = S.lastT, ts = S.ts; S.lastT = 0; S.ts = 0;
    var j = JSON.stringify(S); S.lastT = lt; S.ts = ts;
    if (j === snap) return false;
    snap = j; S.ts = Date.now(); return true;
  }
  (function () { var ts0 = S.ts; stamp(); S.ts = ts0; })(); // l'état chargé sert de référence
  function save() {
    if (DEBUG) return;
    var changed = stamp();
    try { window.localStorage.setItem('kessa-jardin', JSON.stringify(S)); } catch (e) {}
    if (changed) { sync.need = true; clearTimeout(sync.timer); sync.timer = setTimeout(push, 2500); }
  }
  function backupLocal() { try { window.localStorage.setItem('kessa-jardin-avant', JSON.stringify(S)); } catch (e) {} }
  function exportCode() {
    try { window.prompt('Copie ce code et garde-le : il restaure ton jardin.', window.btoa(unescape(encodeURIComponent(JSON.stringify(S))))); } catch (e) {}
  }
  function importCode() {
    var c = null, r = null;
    try { c = window.prompt('Colle ton code de sauvegarde'); } catch (e) {}
    if (!c) return;
    try { r = JSON.parse(decodeURIComponent(escape(window.atob(c.replace(/\s+/g, ''))))); } catch (e) {}
    if (!r || r.v !== 1 || !r.plots) { toast('Code invalide'); return; }
    backupLocal(); S = fix(r); visitor = null; snap = ''; save(); push(); toast('Jardin restauré');
  }
  function push() {
    if (DEBUG || sync.busy || !window.fetch) return;
    sync.busy = true;
    window.fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(S) })
      .then(function (r) { sync.busy = false; if (!r.ok) throw 0; sync.ok = true; sync.need = false; })
      .catch(function () { sync.busy = false; sync.ok = false; });
  }
  function pull() {
    if (DEBUG || sync.busy || !window.fetch) return;
    sync.busy = true;
    window.fetch(SYNC_URL + '?_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (r.status === 404) return ''; if (!r.ok) throw 0; return r.text(); })
      .then(function (txt) {
        var rem = null;
        sync.busy = false; sync.ok = true;
        try { rem = JSON.parse(txt); } catch (e) {}
        if (!rem || rem.v !== 1 || !rem.plots) { push(); return; } // copie en ligne encore vide
        fix(rem);
        var a = score(S), b = score(rem);
        if (b > a || (b === a && rem.ts > S.ts)) {
          backupLocal(); S = rem; visitor = null; selPlot = -1; snap = ''; stamp(); S.ts = rem.ts;
          try { window.localStorage.setItem('kessa-jardin', JSON.stringify(S)); } catch (e) {}
          toast('Jardin synchronisé');
        } else if (a > b || S.ts > rem.ts) { push(); }
      })
      .catch(function () { sync.busy = false; sync.ok = false; });
  }

  function progress(pl) { return clamp((now() - pl.t0) / pl.dur, 0, 1); }
  function ripe(pl) { return now() >= pl.t0 + pl.dur; }
  function freshness(pl) {
    var win = Math.max(CROPS[pl.c].dur * 1.5, 3 * 3600000) * (1 + S.up.lanterne);
    return 1 - 0.6 * clamp((now() - pl.t0 - pl.dur) / win, 0, 1);
  }
  function neighbors(i) {
    var r = Math.floor(i / COLS), c = i % COLS, out = [];
    function add(rr, cc) { if (rr >= 0 && rr < 3 && cc >= 0 && cc < COLS) out.push(rr * COLS + cc); }
    if (c > 0) out.push(i - 1); if (c < COLS - 1) out.push(i + 1);
    if (r === 1) { add(0, c); add(0, c + 1); add(2, c); add(2, c + 1); } else { add(1, c - 1); add(1, c); }
    return out;
  }
  // voisins : une espèce « compagne » (la suivante ou la précédente du cycle) donne +20 %, la même espèce -10 %
  function synergy(i, c) {
    var m = 1;
    neighbors(i).forEach(function (j) {
      var q = S.plots[j]; if (!q) return;
      var d = mod(q.c % 4 - c % 4, 4);
      if (d === 1 || d === 3) m += 0.2; else if (d === 0) m -= 0.1;
    });
    return clamp(m, 0.6, 1.8);
  }
  function mk(c) { return c % 4 === marketIdx() ? 1.6 : 1; }
  function pan() { return 1 + 0.1 * S.up.panier; }
  function stockValue() {
    var v = 0; for (var c = 0; c < NC; c++) v += S.val[c] * mk(c) * mult();
    return Math.round(v);
  }
  function openCount() { var n = 0; S.open.forEach(function (o) { if (o) n++; }); return n; }
  function unlockCost() { return Math.round(25 * Math.pow(1.5, openCount() - 6)); }
  function ripeList() { var l = []; for (var i = 0; i < NB; i++) if (S.plots[i] && ripe(S.plots[i])) l.push(i); return l; }

  // ───── plantes à l'écran ─────
  var sel = -1, selPlot = -1, selUntil = 0, panel = 0;
  var lastAct = Date.now(), veille = false, lastV = 0; // écran de veille : noir et discret quand on ne touche plus rien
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
    var sp = 132 + r * 14; // en quinconce : la rangée du milieu est décalée d'une demi-parcelle
    return { x: W / 2 + (c - 2.5) * sp + (r === 1 ? 0.25 : -0.25) * sp, y: 450 + r * 92, sc: sc };
  }
  function plant(i, c) {
    var k = CROPS[c];
    if (!S.unl[c]) { toast('Plante à débloquer au laboratoire'); panel = 3; return; }
    if (S.coins < k.seed) { toast('Pas assez de pièces pour cette graine'); return; }
    S.coins -= k.seed;
    S.plots[i] = { c: c, t0: now(), dur: growDur(c) };
    var p = plotPos(i); burst(p.x, p.y, 10, '#8a5a3a', 90);
    sfx('plant'); save();
  }
  function harvest(list) {
    if (!list.length) return;
    var vals = list.map(function (i) { return CROPS[S.plots[i].c].sell * synergy(i, S.plots[i].c) * freshness(S.plots[i]) * (1 + (S.plots[i].y || 0)) * qMult(S.plots[i].c); });
    var before = litStars();
    list.forEach(function (i, n) {
      var c = S.plots[i].c, p = plotPos(i);
      S.stock[c]++; S.val[c] += vals[n]; S.plots[i] = null; S.harvests++;
      burst(p.x, p.y - 50 * p.sc, 14, CROPS[c].col, 140);
      pop('+1', p.x, p.y - 70 * p.sc, CROPS[c].col);
    });
    sfx('harvest');
    if (litStars() > before) sfx('star');
    if (litStars() > before) toast('Une nouvelle étoile s\u2019allume dans ta constellation');
    save();
  }
  function sell() {
    var v = stockValue();
    if (!v) { toast('Rien à vendre : récolte d\u2019abord'); return; }
    S.coins += v; S.earned += v; S.run += v; S.stock = zeros(NC); S.val = zeros(NC); medalsCheck();
    pop('+' + fmtN(v), W - 150, H - 100, C.mustard); burst(W - 150, H - 80, 22, C.mustard, 200); sfx('sell');
    save();
  }
  function buyPlot(i) {
    var cost = unlockCost();
    if (S.coins < cost) { toast('Il faut ' + cost + ' pièces pour défricher cette parcelle'); return; }
    S.coins -= cost; S.open[i] = true;
    var p = plotPos(i); burst(p.x, p.y, 16, C.sand, 120); sfx('buy');
    save();
  }
  function buyUp(k) {
    var u = UPS[k], lv = S.up[u.id];
    if (lv >= u.cost.length) return;
    if (S.coins < u.cost[lv]) { toast('Pas assez de pièces'); return; }
    S.coins -= u.cost[lv]; S.up[u.id]++; sfx('buy'); save();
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
    for (k = 0; k < 5; k++) leaf(g, tx, ty, len, -Math.PI / 2 + (k - 2) * 0.55 * (0.4 + open * 0.6), wilt(PAL.a, fr));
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
      var col = wilt(mix('#cfe3a0', PAL.a, rp ? 1 : clamp(p * 1.1, 0, 1)), fr);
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
      var col = wilt(rp ? PAL.a : mix('#cfe3a0', PAL.a, f), fr);
      poly(g, [fx - w, fy - hh, fx + w, fy - hh, fx, fy], col); poly(g, [fx, fy, fx - w, fy + hh, fx + w, fy + hh], col);
      poly(g, [fx - w * 0.5, fy + hh, fx + w * 0.5, fy + hh, fx, fy + hh * 0.35], 'rgba(248,233,196,0.9)');
    }
  }
  function drawComete(g, x, y, sc, p, fr, sway, tm, rp) {
    var h = (20 + 105 * p) * sc, w = (5 + 9 * p) * sc, tx = x + sway * 0.5, k;
    poly(g, [x - w, y, x + w, y, tx + w * 0.6, y - h, tx - w * 0.6, y - h], wilt('#6b3a6e', fr));
    if (p > 0.3) { seg(g, tx, y - h * 0.62, tx - 28 * sc * p, y - h * 0.8, '#6b3a6e', 4 * sc); seg(g, tx, y - h * 0.55, tx + 30 * sc * p, y - h * 0.76, '#6b3a6e', 4 * sc); }
    var cx = [[0, 0], [-30, 10], [30, 10], [-14, -22], [16, -20]], n = Math.min(5, 1 + Math.floor(p * 5)), cs = (0.45 + 0.55 * p) * 20 * sc;
    for (k = 0; k < n; k++) circle(g, tx + cx[k][0] * sc * (0.5 + p * 0.5), y - h + cx[k][1] * sc * (0.5 + p * 0.5), cs, wilt(k % 2 ? mix(PAL.b, '#ffffff', 0.15) : PAL.b, fr));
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
      circle(g, fx, fy, r, wilt(rp ? PAL.a : mix('#cfe3a0', PAL.a, f), fr)); circle(g, fx - r * 0.3, fy - r * 0.3, r * 0.3, C.cream);
    }
  }
  var DRAW = [drawLumi, drawPerle, drawSablier, drawComete], PAL = { a: C.aqua, b: C.teal };

  function drawPlot(g, i, tm) {
    var P = plotPos(i), sc = P.sc, x = P.x, y = P.y, pl = S.plots[i];
    if (!S.open[i]) {
      oval(g, x, y, 54 * sc, 16 * sc, 'rgba(20,10,40,0.28)');
      if (veille) return;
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
    PAL.a = CROPS[pl.c].col; PAL.b = CROPS[pl.c].b || C.teal;
    DRAW[pl.c % 4](g, x, y, sc, p, fr, sway, tm, rp);
    if (pl.bl && pl.bl.length) pl.bl.forEach(function (b, k) { star4(g, x + (k - (pl.bl.length - 1) / 2) * 15 * sc, y + 21 * sc, 5.5 * sc, MON[b].col); });
    if (rp && fr < 0.999 && !veille) { g.globalAlpha = 0.9; txt(g, 'se fane', x, y + 22 * sc, 11 * sc, 'rgba(248,233,196,0.75)', 'center'); g.globalAlpha = 1; }
    if (i === selPlot) { g.strokeStyle = C.cream; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 58 * sc, 18 * sc, 0, 0, TAU); g.stroke(); }
  }

  // ───── les monstres : visiteurs fertilisants, silhouettes du fond ─────
  var MON = [
    { nom: 'Brouteur des dunes', col: '#7bd88f', col2: '#3f8f6a', sp: 0.20, yd: 0, w: 28, sc: 1, bonus: 15, desc: '-20 % de temps de pousse' },
    { nom: 'Lumiolo', col: '#5cc8bd', col2: '#d8fff4', sp: 0, yd: 0.30, w: 26, sc: 1, bonus: 25, desc: '+30 % de rendement' },
    { nom: 'Gobe-lune', col: '#b58ae0', col2: '#6b4b9a', sp: 0.15, yd: 0.20, w: 20, sc: 0.9, bonus: 40, desc: '-15 % de temps, +20 % de rendement' },
    { nom: 'Moussaillon', col: '#f59a6c', col2: '#c9503f', sp: 0.35, yd: 0, w: 16, sc: 1, bonus: 60, desc: '-35 % de temps de pousse' },
    { nom: 'Spectre d\u2019astre', col: '#f08fb0', col2: '#f8e9c4', sp: 0, yd: 0.80, w: 7, sc: 1, bonus: 150, desc: '+80 % de rendement (rare)' },
    { nom: 'Titan des sables', col: C.mustard, col2: '#c98a1e', sp: 0.50, yd: 0.60, w: 3, sc: 0.62, bonus: 400, desc: '-50 % de temps, +60 % de rendement (très rare)' }
  ];
  // pal = { a : couleur du corps, b : couleur secondaire, e : yeux }
  function drawMonster(g, t, x, y, s, d, tm, pal, walking) {
    var a = pal.a, b = pal.b, e = pal.e, k, bob = walking ? Math.sin(tm * 6) * 1.6 : Math.sin(tm * 2) * 1;
    g.save(); g.translate(x, y); g.scale(d * s, s);
    if (t === 0) {
      for (k = 0; k < 4; k++) seg(g, -16 + k * 10.6, -16 + bob, -16 + k * 10.6 + (walking ? Math.sin(tm * 6 + k * 1.6) * 4 : 0), 0, b, 6);
      oval(g, 0, -30 + bob, 28, 18, a); circle(g, 28, -36 + bob, 12, a);
      poly(g, [22, -45 + bob, 26, -60 + bob, 31, -46 + bob], b); poly(g, [30, -46 + bob, 36, -60 + bob, 38, -44 + bob], b);
      circle(g, 32, -39 + bob, 3.2, e);
    } else if (t === 1) {
      var cy = -62 + Math.sin(tm * 2) * 6;
      for (k = 0; k < 5; k++) {
        g.strokeStyle = a; g.lineWidth = 3; g.lineCap = 'round'; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(-20 + k * 10, cy);
        g.quadraticCurveTo(-20 + k * 10 + Math.sin(tm * 2.4 + k) * 8, cy + 25, -20 + k * 10 + Math.sin(tm * 2 + k * 2) * 6, cy + 54); g.stroke(); g.globalAlpha = 1;
      }
      g.fillStyle = a; g.beginPath(); g.ellipse(0, cy, 26, 22, 0, Math.PI, 0); g.closePath(); g.fill();
      g.globalAlpha = 0.6; circle(g, 0, cy - 6, 11, b); g.globalAlpha = 1;
      circle(g, -8, cy - 4, 2.8, e); circle(g, 8, cy - 4, 2.8, e);
    } else if (t === 2) {
      oval(g, -14, -4, 11, 6, b); oval(g, 14, -4, 11, 6, b);
      circle(g, 0, -38 + bob, 34, a); circle(g, -8, -46 + bob, 24, 'rgba(255,255,255,0.08)');
      circle(g, 9, -42 + bob, 11, e); circle(g, 11, -41 + bob, 5, '#1c1236');
      g.strokeStyle = b; g.lineWidth = 3; g.beginPath(); g.arc(4, -30 + bob, 12, 0.2, 2.6); g.stroke();
    } else if (t === 3) {
      for (k = 0; k < 3; k++) {
        var lx = -10 + k * 10, lz = walking ? Math.sin(tm * 8 + k * 2) * 3 : 0;
        seg(g, lx, -12, lx + 12 + lz, -6, b, 3); seg(g, lx + 12 + lz, -6, lx + 16 + lz, 0, b, 3);
        seg(g, -lx, -12, -lx - 12 - lz, -6, b, 3); seg(g, -lx - 12 - lz, -6, -lx - 16 - lz, 0, b, 3);
      }
      oval(g, 0, -16 + bob, 22, 13, a);
      seg(g, 18, -20, 34, -36 + Math.sin(tm * 3) * 3, b, 4); seg(g, -18, -20, -34, -36 - Math.sin(tm * 3) * 3, b, 4);
      circle(g, 36, -40 + Math.sin(tm * 3) * 3, 8, b); circle(g, -36, -40 - Math.sin(tm * 3) * 3, 8, b);
      seg(g, -7, -26 + bob, -7, -36 + bob, a, 3); seg(g, 7, -26 + bob, 7, -36 + bob, a, 3);
      circle(g, -7, -38 + bob, 4.5, e); circle(g, 7, -38 + bob, 4.5, e);
    } else if (t === 4) {
      var gy = -50 + Math.sin(tm * 1.8) * 5;
      g.globalAlpha = 0.88; g.fillStyle = a; g.beginPath(); g.arc(0, gy, 26, Math.PI, 0);
      g.lineTo(26, gy + 40);
      for (k = 5; k >= -5; k--) g.lineTo(k * 5.2, gy + 40 + Math.sin(tm * 5 + k) * 4 * (k % 2 ? 1 : -1));
      g.closePath(); g.fill(); g.globalAlpha = 1;
      circle(g, 0, gy + 4, 12, 'rgba(255,255,255,0.14)');
      star4(g, -9, gy - 2, 6, e); star4(g, 9, gy - 2, 6, e);
      for (k = 0; k < 4; k++) circle(g, Math.sin(tm + k * 1.7) * 36, gy - 10 + Math.cos(tm * 1.3 + k * 2.1) * 30, 1.8, e);
    } else {
      poly(g, [-28, -84, -12, -84, -12, 0, -28, 0], b); poly(g, [12, -84, 28, -84, 28, 0, 12, 0], b);
      oval(g, 0, -102 + bob, 48, 32, a);
      for (k = 0; k < 3; k++) seg(g, -22 + k * 22, -90 + bob, -22 + k * 22, -78 + bob, b, 5);
      circle(g, 0, -140 + bob, 21, a);
      for (k = 0; k < 5; k++) poly(g, [-20 + k * 10, -156 + bob, -15 + k * 10, -176 + bob, -10 + k * 10, -156 + bob], b);
      circle(g, -8, -142 + bob, 4.5, e); circle(g, 8, -142 + bob, 4.5, e);
    }
    g.restore();
  }
  function monPal(t) { return { a: MON[t].col, b: MON[t].col2, e: C.cream }; }
  // trois silhouettes qui marchent sur les collines du fond, tout est calé sur l'horloge
  var WALKERS = [{ t: 5, sp: 5, off: 0, s: 0.55 }, { t: 0, sp: 8, off: 600, s: 0.8 }, { t: 2, sp: 4, off: 1100, s: 0.85 }];
  function midRidgeY(x) { return 436 + Math.sin(x * 0.0057 + 2.2) * 14 + Math.sin(x * 0.014) * 5; }
  function drawBgMonsters(g, tm) {
    var n = bgNight, pal = { a: mix('#1c1236', '#8f2f5a', 0.28 * (1 - n)), b: mix('#150d2b', '#8f2f5a', 0.2 * (1 - n)), e: n > 0.25 ? '#7ff0e0' : mix('#1c1236', '#8f2f5a', 0.28) };
    WALKERS.forEach(function (w) {
      var x = mod(tm * w.sp + w.off, W + 500) - 250;
      g.globalAlpha = 0.9; drawMonster(g, w.t, x, midRidgeY(x) + 10, w.s, 1, tm * 0.45, pal, true); g.globalAlpha = 1;
    });
  }

  // les visites : tous les 20 minutes, un monstre peut venir fertiliser une plante qui pousse.
  // Le tirage ne dépend que de l'horloge : on rattrape donc les visites manquées à l'ouverture.
  var SLOT = 20 * 60000, MAXBACK = 48 * 3600000, visitor = null;
  function slotVisit(slot) {
    var R = rng(Math.imul(slot, 2654435761) ^ 0x5bd1e995), a = R(), b = R(), c = R(), d = R();
    return { t: (slot + b) * SLOT, a: a, c: c, d: d };
  }
  function pickMon(c) {
    var tot = 0, k; MON.forEach(function (m) { tot += m.w; });
    var x = c * tot;
    for (k = 0; k < MON.length; k++) { x -= MON[k].w; if (x < 0) return k; }
    return 0;
  }
  function nightAt(t) { var d = new Date(t); return skyAt(d.getHours() + d.getMinutes() / 60).night; }
  function resolveVisit(v) {
    if (v.a > 0.35 + 0.4 * nightAt(v.t)) return null; // plus de visites la nuit
    var cand = [], tot = 0, i, k; // les Lumifleurs attirent trois fois plus
    for (i = 0; i < NB; i++) {
      var q = S.plots[i];
      if (q && q.t0 <= v.t && v.t < q.t0 + q.dur) { var w = q.c % 4 === 0 ? 3 : 1; cand.push([i, w]); tot += w; }
    }
    if (!cand.length) return null;
    var x = v.d * tot, idx = cand[cand.length - 1][0];
    for (k = 0; k < cand.length; k++) { x -= cand[k][1]; if (x < 0) { idx = cand[k][0]; break; } }
    var m = pickMon(v.c), pl = S.plots[idx], rem = pl.t0 + pl.dur - v.t;
    if (MON[m].sp) pl.dur = (v.t - pl.t0) + rem * (1 - MON[m].sp);
    pl.y = Math.min(2, (pl.y || 0) + MON[m].yd);
    pl.bl = pl.bl || []; pl.bl.push(m); if (pl.bl.length > 4) pl.bl.shift();
    S.mon[m]++;
    return { mon: m, plot: idx, t: v.t, first: S.mon[m] === 1 };
  }
  // le jardinier de nuit : récolte (-10 %) et replante tout seul pendant la durée achetée, même hors-ligne
  function autoRun(t) {
    if (!S.autoUntil) return 0;
    var end = Math.min(t, S.autoUntil), did = 0, i, guard;
    for (i = 0; i < NB; i++) {
      guard = 0;
      while (S.plots[i] && guard++ < 300) {
        var pl = S.plots[i], at = Math.max(pl.t0 + pl.dur, S.autoFrom);
        if (at > end) break;
        var k = CROPS[pl.c], v = k.sell * synergy(i, pl.c) * (1 + (pl.y || 0)) * qMult(pl.c) * 0.9;
        S.stock[pl.c]++; S.val[pl.c] += v; S.harvests++; did++;
        if (S.coins >= k.seed) { S.coins -= k.seed; S.plots[i] = { c: pl.c, t0: at, dur: growDur(pl.c) }; }
        else S.plots[i] = null;
      }
    }
    if (t >= S.autoUntil) { S.autoFrom = 0; S.autoUntil = 0; did = did || -1; }
    return did;
  }
  function buyAuto(h, cost) {
    var t = now();
    if (Math.max(0, S.autoUntil - t) + h * 3600000 > 24 * 3600000 + 60000) { toast('Réserve du jardinier limitée à 24 h'); return; }
    if (S.coins < cost) { toast('Pas assez de pièces'); return; }
    S.coins -= cost;
    if (S.autoUntil > t) S.autoUntil += h * 3600000; else { S.autoFrom = t; S.autoUntil = t + h * 3600000; }
    autoRun(t); save(); toast('Le jardinier veille pour ' + h + ' h de plus');
  }
  function tick() {
    var t = now(), gap = t - (S.lastT || t);
    if (!S.lastT || S.lastT > t) S.lastT = t;
    if (t - S.lastT > MAXBACK) S.lastT = t - MAXBACK;
    var s0 = Math.floor(S.lastT / SLOT), s1 = Math.floor(t / SLOT), found = [], s;
    for (s = s0; s <= s1; s++) {
      var v = slotVisit(s);
      if (v.t > S.lastT && v.t <= t) { var r = resolveVisit(v); if (r) found.push(r); }
    }
    if (medalsCheck()) save();
    var did = autoRun(t);
    S.lastT = t;
    if (did) {
      if (did > 0 && gap > 120000 && !EMBED) toast('Pendant ton absence, le jardinier a récolté ' + did + ' fois');
      save();
    }
    if (!found.length) return;
    found.forEach(function (r) {
      if (r.first) { S.coins += MON[r.mon].bonus; toast('Nouveau monstre : ' + MON[r.mon].nom + ' (+' + MON[r.mon].bonus + ' pièces)'); }
    });
    var live = found.length === 1 && t - found[0].t < 30000 && !document.hidden && !EMBED;
    if (live) {
      var f = found[0], pl = S.plots[f.plot];
      startVisitor(f);
      if (!f.first) toast(MON[f.mon].nom + ' fertilise ta ' + CROPS[pl.c].nom + ' : ' + MON[f.mon].desc);
    } else if (!EMBED) {
      toast('Pendant ton absence : ' + found.length + ' visite' + (found.length > 1 ? 's' : '') + ' de monstres, regarde tes plantes');
    }
    save();
  }
  function startVisitor(f) {
    var P = plotPos(f.plot), dir = P.x < W / 2 ? 1 : -1;
    monsterSfx(f.mon);
    visitor = { mon: f.mon, plot: f.plot, t: 0, dir: dir, from: dir > 0 ? -90 : W + 90, hit: false };
  }
  function drawVisitor(g, dt, tm) {
    if (!visitor) return;
    var v = visitor, P = plotPos(v.plot), m = MON[v.mon], tx = P.x - v.dir * 66 * P.sc, x, walking = true;
    v.t += dt;
    if (v.t < 2.4) { var q = v.t / 2.4; x = lerp(v.from, tx, q * (2 - q)); }
    else if (v.t < 4.4) {
      x = tx; walking = false;
      if (!v.hit) { v.hit = true; burst(P.x, P.y - 50 * P.sc, 26, m.col, 150); burst(P.x, P.y - 30 * P.sc, 12, C.cream, 90); }
      if (Math.random() < 0.3) burst(P.x + (Math.random() - 0.5) * 60, P.y - 20 - Math.random() * 60, 1, m.col, 40);
    } else if (v.t < 6.8) { var q2 = (v.t - 4.4) / 2.4; x = lerp(tx, v.from, q2 * q2); }
    else { visitor = null; return; }
    drawMonster(g, v.mon, x, P.y + 16 * P.sc, 1.05 * m.sc * P.sc, v.dir, tm, monPal(v.mon), walking);
  }

  // ───── interface ─────
  var BACK = { x: 14, y: 14, w: 66, h: 44 };
  var UPB = { x: W - 150, y: 14, w: 136, h: 44 };
  var BEST = { x: RETOUR ? 94 : 14, y: 14, w: 124, h: 44 };
  var SND = { x: BEST.x + BEST.w + 10, y: 14, w: 44, h: 44 };
  var HARV = { x: 566, y: H - 74, w: 180, h: 62 };
  var SELL = { x: W - 270, y: H - 74, w: 250, h: 62 };
  function seedBtn(c) { return { x: 14 + c * 68, y: H - 74, w: 64, h: 62 }; }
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
    button(g, BEST, 'rgba(20,35,63,0.8)'); circle(g, BEST.x + 22, BEST.y + 22, 9, '#b58ae0'); circle(g, BEST.x + 25, BEST.y + 20, 3, C.cream); txt(g, 'Bestiaire', BEST.x + 40, BEST.y + 23, 16, C.cream);
    button(g, SND, 'rgba(20,35,63,0.8)');
    poly(g, [SND.x + 11, SND.y + 18, SND.x + 17, SND.y + 18, SND.x + 24, SND.y + 12, SND.x + 24, SND.y + 32, SND.x + 17, SND.y + 26, SND.x + 11, SND.y + 26], C.cream);
    if (AU.on) { g.strokeStyle = C.cream; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.arc(SND.x + 25, SND.y + 22, 6, -0.9, 0.9); g.stroke(); g.beginPath(); g.arc(SND.x + 25, SND.y + 22, 11, -0.9, 0.9); g.stroke(); }
    else seg(g, SND.x + 29, SND.y + 15, SND.x + 38, SND.y + 29, C.coral, 3);
    coin(g, W - 172, 36, 12); txt(g, fmtN(S.coins), W - 190, 37, 26, C.cream, 'right');
    var cd = new Date(now());
    txt(g, ('0' + cd.getHours()).slice(-2) + ':' + ('0' + cd.getMinutes()).slice(-2), 20, 112, 28, 'rgba(248,233,196,0.85)', 'left');
    circle(g, W - 18, 72, 4, sync.ok && !sync.need ? C.aqua : 'rgba(248,233,196,0.35)');
    txt(g, sync.ok ? (sync.need ? 'envoi…' : 'synchronisé') : 'hors ligne', W - 28, 72, 12, 'rgba(248,233,196,0.6)', 'right', 'normal');
    if (S.autoUntil > now()) txt(g, 'Jardinier : encore ' + fmt(S.autoUntil - now()), 20, 82, 13, C.aqua);
    // bas : graines, récolter, vendre
    for (c = 0; c < NC; c++) {
      var r = seedBtn(c), on = sel === c, op = S.unl[c], can = S.coins >= CROPS[c].seed, mx = r.x + r.w / 2;
      button(g, r, on ? C.cream : 'rgba(20,35,63,0.85)', op && (can || on) ? 1 : 0.5);
      circle(g, mx, r.y + 18, 10, CROPS[c].col);
      if (!op) { rrect(g, mx - 6, r.y + 32, 12, 10, 2); g.fillStyle = 'rgba(248,233,196,0.7)'; g.fill(); g.strokeStyle = 'rgba(248,233,196,0.7)'; g.lineWidth = 2; g.beginPath(); g.arc(mx, r.y + 32, 4, Math.PI, 0); g.stroke(); }
      else txt(g, fmtN(CROPS[c].seed), mx, r.y + 41, 14, on ? C.ink : C.sand, 'center');
      if (S.stock[c]) txt(g, '×' + S.stock[c], mx, r.y + 56, 12, on ? C.teal : C.aqua, 'center');
    }
    if (sel >= 0) txt(g, CROPS[sel].nom + ' · ' + fmtN(CROPS[sel].seed) + ' pièces la graine', 16, H - 86, 15, C.cream);
    var rl = ripeList().length;
    button(g, HARV, rl ? C.teal : 'rgba(20,35,63,0.6)', rl ? 1 : 0.7);
    txt(g, rl ? 'Récolter (' + rl + ')' : 'Rien de mûr', HARV.x + HARV.w / 2, HARV.y + HARV.h / 2 + 1, 19, rl ? C.cream : 'rgba(248,233,196,0.55)', 'center');
    var sv = stockValue();
    button(g, SELL, sv ? C.coral : 'rgba(20,35,63,0.6)', sv ? 1 : 0.7);
    txt(g, 'Vendre', SELL.x + 18, SELL.y + 22, 19, sv ? C.cream : 'rgba(248,233,196,0.55)');
    txt(g, sv ? 'stock ≈ ' + fmtN(sv) : 'stock vide', SELL.x + 18, SELL.y + 46, 15, sv ? C.cream : 'rgba(248,233,196,0.45)', 'left', 'normal');
    if (sv) coin(g, SELL.x + SELL.w - 24, SELL.y + 31, 12);
    // fiche de la plante touchée
    if (selPlot >= 0 && Date.now() < selUntil && S.plots[selPlot]) {
      var pl = S.plots[selPlot], P = plotPos(selPlot), k = CROPS[pl.c], p = progress(pl);
      var cx = clamp(P.x, 140, W - 140), cy = Math.max(70, P.y - 175 * P.sc);
      var sy = synergy(selPlot, pl.c) - 1;
      button(g, { x: cx - 130, y: cy - 6, w: 260, h: (pl.y || (pl.bl && pl.bl.length)) ? 106 : 84 }, 'rgba(20,35,63,0.92)');
      txt(g, k.nom, cx, cy + 14, 18, k.col, 'center');
      txt(g, ripe(pl) ? 'Prête' : 'Pousse ' + Math.floor(p * 100) + ' % · prête dans ' + fmt(pl.t0 + pl.dur - now()), cx, cy + 38, 15, C.cream, 'center', 'normal');
      txt(g, 'Voisins ' + pct(sy) + ' · vaut ≈ ' + fmtN(k.sell * (1 + sy) * (1 + (pl.y || 0)) * qMult(pl.c) * mult()), cx, cy + 60, 15, sy < 0 ? C.sand : C.aqua, 'center', 'normal');
      if (pl.y || (pl.bl && pl.bl.length)) txt(g, 'Visiteurs : ' + pct(pl.y || 0) + ' de rendement', cx, cy + 82, 15, C.mustard, 'center', 'normal');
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

  function panelRect() { return panel === 2 ? { x: 62, y: 120, w: 900, h: 560 } : panel === 1 ? { x: 172, y: 120, w: 680, h: 610 } : { x: 112, y: 100, w: 800, h: 640 }; }
  function drawBestiary(g, R) {
    txt(g, 'Bestiaire', R.x + 30, R.y + 40, 28, C.cream);
    txt(g, 'Les monstres sont attirés par les plantes qui poussent (les Lumifleurs en attirent 3 fois plus) et les fertilisent. Plus de visites la nuit.', R.x + 30, R.y + 78, 14, C.sand, 'left', 'normal');
    for (var k = 0; k < 6; k++) {
      var cx = R.x + 20 + (k % 3) * 290, cy = R.y + 104 + Math.floor(k / 3) * 220, seen = S.mon[k] > 0, m = MON[k];
      rrect(g, cx, cy, 276, 204, 14); g.fillStyle = 'rgba(248,233,196,0.07)'; g.fill();
      var pal = seen ? monPal(k) : { a: '#0d1330', b: '#0a0f26', e: '#0d1330' };
      drawMonster(g, k, cx + 138, cy + (k === 5 ? 120 : 128), (k === 5 ? 0.62 : 0.95), 1, now() / 1000, pal, false);
      txt(g, seen ? m.nom : '???', cx + 138, cy + 148, 18, seen ? m.col : 'rgba(248,233,196,0.5)', 'center');
      txt(g, seen ? m.desc : 'Pas encore rencontré', cx + 138, cy + 170, 13, 'rgba(248,233,196,0.8)', 'center', 'normal');
      txt(g, seen ? 'vu ' + S.mon[k] + ' fois' : 'prime : ' + m.bonus + ' pièces', cx + 138, cy + 190, 12, C.sand, 'center', 'normal');
    }
  }
  function drawTabs(g, R) {
    [['Jardin', 1], ['Labo', 3], ['Étoiles', 4], ['Bestiaire', 2]].forEach(function (t, i) {
      var b = { x: R.x + i * 150, y: R.y - 52, w: 140, h: 42 }, on = panel === t[1];
      button(g, b, on ? C.cream : 'rgba(27,41,80,0.95)'); txt(g, t[0], b.x + b.w / 2, b.y + 22, 17, on ? C.ink : C.cream, 'center');
    });
  }
  function tabPress(x, y, R) {
    var ids = [1, 3, 4, 2], i;
    for (i = 0; i < 4; i++) if (inR(x, y, { x: R.x + i * 150, y: R.y - 52, w: 140, h: 42 })) { panel = ids[i]; return true; }
    return false;
  }
  function drawLab(g, R) {
    txt(g, 'Laboratoire', R.x + 30, R.y + 34, 26, C.cream);
    txt(g, 'Sélectionne tes graines : chaque niveau ajoute +30 % de valeur. Les plantes rares se débloquent ici.', R.x + 30, R.y + 66, 14, C.sand, 'left', 'normal');
    for (var c = 0; c < NC; c++) {
      var k = CROPS[c], y = R.y + 88 + c * 64, op = S.unl[c];
      rrect(g, R.x + 20, y, R.w - 40, 56, 12); g.fillStyle = 'rgba(248,233,196,0.07)'; g.fill();
      circle(g, R.x + 48, y + 28, 12, op ? k.col : 'rgba(248,233,196,0.25)');
      txt(g, k.nom, R.x + 74, y + 19, 18, op ? C.cream : 'rgba(248,233,196,0.55)');
      txt(g, op ? 'Niv ' + S.q[c] + '/' + MAXQ + ' · vaut ' + fmtN(k.sell * qMult(c)) + ' · pousse ' + fmt(growDur(c)) : 'Plante rare · vaut ' + fmtN(k.sell) + ' · pousse ' + fmt(k.dur), R.x + 74, y + 41, 13, 'rgba(248,233,196,0.7)', 'left', 'normal');
      var b = { x: R.x + R.w - 250, y: y + 7, w: 210, h: 42 }, maxed = op && S.q[c] >= MAXQ, cost = op ? costQ(c) : k.unl, can = !maxed && S.coins >= cost;
      button(g, b, maxed ? 'rgba(248,233,196,0.15)' : can ? (op ? C.coral : C.teal) : 'rgba(238,108,77,0.3)');
      if (maxed) txt(g, 'Maximum', b.x + b.w / 2, b.y + 22, 16, C.cream, 'center');
      else { txt(g, op ? 'Niveau +1' : 'Débloquer', b.x + 14, b.y + 22, 15, C.cream); coin(g, b.x + 128, b.y + 21, 8); txt(g, fmtN(cost), b.x + 140, b.y + 22, 16, C.cream); }
    }
  }
  function drawStars(g, R) {
    txt(g, 'Étoiles et médailles', R.x + 30, R.y + 34, 26, C.cream);
    txt(g, 'Étoiles : ' + S.stars + '  (chacune : +10 % de ventes, plantes 3 % plus rapides)', R.x + 30, R.y + 70, 17, C.mustard, 'left', 'normal');
    txt(g, 'Médailles : ' + medalCount() + '/' + MEDALS.length + '  (+2 % de ventes chacune)', R.x + 30, R.y + 96, 17, C.aqua, 'left', 'normal');
    var gp = starPotential(), nx = Math.round(5000 * (gp + 1) * (gp + 1));
    rrect(g, R.x + 20, R.y + 120, R.w - 40, 92, 14); g.fillStyle = 'rgba(248,233,196,0.07)'; g.fill();
    txt(g, 'Renaissance', R.x + 40, R.y + 146, 22, C.cream);
    txt(g, 'Repars de zéro (plantes, pièces, labo, améliorations),', R.x + 40, R.y + 166, 13, 'rgba(248,233,196,0.75)', 'left', 'normal');
    txt(g, 'en gardant étoiles, médailles et monstres.', R.x + 40, R.y + 184, 13, 'rgba(248,233,196,0.75)', 'left', 'normal');
    txt(g, 'Gagné cette vie : ' + fmtN(S.run) + ' · prochaine étoile à ' + fmtN(nx), R.x + 40, R.y + 204, 13, C.sand, 'left', 'normal');
    var b = { x: R.x + R.w - 240, y: R.y + 144, w: 200, h: 48 };
    button(g, b, gp >= 1 ? C.coral : 'rgba(238,108,77,0.3)');
    txt(g, gp >= 1 ? (Date.now() < rebirthArm ? 'Confirmer (+' + gp + ' ★)' : 'Renaître (+' + gp + ' ★)') : 'Pas encore', b.x + b.w / 2, b.y + 25, 18, C.cream, 'center');
    MEDALS.forEach(function (m, i) {
      var cx = R.x + 20 + (i % 4) * 192, cy = R.y + 232 + Math.floor(i / 4) * 92, got = S.medals[m.id];
      rrect(g, cx, cy, 182, 82, 12); g.fillStyle = got ? 'rgba(242,177,52,0.16)' : 'rgba(248,233,196,0.05)'; g.fill();
      circle(g, cx + 30, cy + 41, 17, got ? C.mustard : 'rgba(248,233,196,0.15)'); if (got) star4(g, cx + 30, cy + 41, 9, C.cream);
      txt(g, m.nom, cx + 58, cy + 30, 14, got ? C.cream : 'rgba(248,233,196,0.5)');
      txt(g, m.d, cx + 58, cy + 54, 12, 'rgba(248,233,196,0.6)', 'left', 'normal');
    });
  }
  function starsPress(x, y, R) {
    if (inR(x, y, { x: R.x + R.w - 240, y: R.y + 144, w: 200, h: 48 })) rebirth();
  }
  function labPress(x, y, R) {
    for (var c = 0; c < NC; c++) if (inR(x, y, { x: R.x + R.w - 250, y: R.y + 88 + c * 64 + 7, w: 210, h: 42 })) labAct(c);
  }
  function drawPanel(g) {
    g.fillStyle = 'rgba(8,12,30,0.72)'; g.fillRect(-1500, -1500, W + 3000, H + 3000);
    var R = panelRect();
    button(g, R, '#1b2950');
    var cl = { x: R.x + R.w - 64, y: R.y + 14, w: 48, h: 48 };
    seg(g, cl.x + 14, cl.y + 14, cl.x + 34, cl.y + 34, C.cream, 4); seg(g, cl.x + 34, cl.y + 14, cl.x + 14, cl.y + 34, C.cream, 4);
    drawTabs(g, R);
    if (panel === 2) { drawBestiary(g, R); return; }
    if (panel === 3) { drawLab(g, R); return; }
    if (panel === 4) { drawStars(g, R); return; }
    txt(g, 'Améliorations', R.x + 30, R.y + 40, 28, C.cream);
    txt(g, 'Voisinage : chaque espèce a deux compagnes (+20 %) et déteste ses semblables (-10 %).', R.x + 30, R.y + 78, 14, C.sand, 'left', 'normal');
    for (var k = 0; k < UPS.length; k++) {
      var u = UPS[k], lv = S.up[u.id], y = R.y + 104 + k * 110, maxed = lv >= u.cost.length;
      rrect(g, R.x + 20, y, R.w - 40, 98, 14); g.fillStyle = 'rgba(248,233,196,0.07)'; g.fill();
      txt(g, u.nom, R.x + 40, y + 28, 22, C.cream);
      txt(g, u.desc, R.x + 40, y + 58, 16, 'rgba(248,233,196,0.75)', 'left', 'normal');
      for (var q = 0; q < u.cost.length; q++) circle(g, R.x + 48 + q * 22, y + 80, 6, q < lv ? C.mustard : 'rgba(248,233,196,0.2)');
      var b = { x: R.x + R.w - 210, y: y + 22, w: 170, h: 54 }, can = !maxed && S.coins >= u.cost[lv];
      button(g, b, maxed ? 'rgba(248,233,196,0.15)' : can ? C.coral : 'rgba(238,108,77,0.35)');
      if (maxed) txt(g, 'Maximum', b.x + b.w / 2, b.y + 28, 18, C.cream, 'center');
      else { coin(g, b.x + 34, b.y + 28, 11); txt(g, fmtN(u.cost[lv]), b.x + 54, b.y + 29, 22, C.cream); }
    }
    var ya = R.y + 104 + 3 * 110;
    rrect(g, R.x + 20, ya, R.w - 40, 98, 14); g.fillStyle = 'rgba(248,233,196,0.07)'; g.fill();
    txt(g, 'Jardinier de nuit', R.x + 40, ya + 28, 22, C.cream);
    txt(g, 'Récolte (-10 %) et replante tout seul, même quand tu dors', R.x + 40, ya + 58, 15, 'rgba(248,233,196,0.75)', 'left', 'normal');
    txt(g, S.autoUntil > now() ? 'Actif : encore ' + fmt(S.autoUntil - now()) : 'Inactif', R.x + 40, ya + 80, 14, S.autoUntil > now() ? C.aqua : C.sand, 'left', 'normal');
    [[8, 200, 340], [24, 500, 180]].forEach(function (o) {
      var b = { x: R.x + R.w - o[2], y: ya + 22, w: 150, h: 54 };
      button(g, b, S.coins >= o[1] ? C.teal : 'rgba(31,111,120,0.4)');
      txt(g, o[0] + ' h', b.x + 16, b.y + 28, 20, C.cream); coin(g, b.x + 88, b.y + 28, 9); txt(g, String(o[1]), b.x + 102, b.y + 29, 19, C.cream);
    });
    [['Exporter', 30], ['Importer', 240]].forEach(function (o) {
      var b = { x: R.x + o[1], y: R.y + R.h - 64, w: 190, h: 44 };
      button(g, b, 'rgba(248,233,196,0.14)'); txt(g, o[0] + ' une sauvegarde', b.x + b.w / 2, b.y + 23, 14, C.cream, 'center');
    });
    txt(g, sync.ok ? 'Copie en ligne à jour' : 'Pas de connexion', R.x + R.w - 30, R.y + R.h - 42, 14, sync.ok ? C.aqua : C.sand, 'right', 'normal');
  }
  function panelPress(x, y) {
    var R = panelRect();
    if (tabPress(x, y, R)) return;
    if (!inR(x, y, R) || inR(x, y, { x: R.x + R.w - 64, y: R.y + 14, w: 48, h: 48 })) { panel = 0; return; }
    if (panel === 2) return;
    if (panel === 3) { labPress(x, y, R); return; }
    if (panel === 4) { starsPress(x, y, R); return; }
    for (var k = 0; k < UPS.length; k++) {
      var yy = R.y + 104 + k * 110;
      if (inR(x, y, { x: R.x + R.w - 210, y: yy + 22, w: 170, h: 54 })) buyUp(k);
    }
    var ya = R.y + 104 + 3 * 110;
    if (inR(x, y, { x: R.x + R.w - 340, y: ya + 22, w: 150, h: 54 })) buyAuto(8, 200);
    if (inR(x, y, { x: R.x + R.w - 180, y: ya + 22, w: 150, h: 54 })) buyAuto(24, 500);
    if (inR(x, y, { x: R.x + 30, y: R.y + R.h - 64, w: 190, h: 44 })) exportCode();
    if (inR(x, y, { x: R.x + 240, y: R.y + R.h - 64, w: 190, h: 44 })) importCode();
  }

  // ───── économie profonde : laboratoire, médailles, renaissance ─────
  var MEDALS = [
    { id: 'h50', nom: 'Récolteur', d: '50 récoltes', f: function () { return S.harvests >= 50; } },
    { id: 'h500', nom: 'Moissonneur', d: '500 récoltes', f: function () { return S.harvests >= 500; } },
    { id: 'h5k', nom: 'Faucheur d\u2019astres', d: '5 000 récoltes', f: function () { return S.harvests >= 5000; } },
    { id: 'h50k', nom: 'Jardinier cosmique', d: '50 000 récoltes', f: function () { return S.harvests >= 50000; } },
    { id: 'e1k', nom: 'Premier magot', d: '1 000 pièces vendues', f: function () { return S.earned >= 1e3; } },
    { id: 'e100k', nom: 'Marchand', d: '100 k vendues', f: function () { return S.earned >= 1e5; } },
    { id: 'e10M', nom: 'Magnat', d: '10 M vendues', f: function () { return S.earned >= 1e7; } },
    { id: 'e1B', nom: 'Empire', d: '1 Md vendues', f: function () { return S.earned >= 1e9; } },
    { id: 'm3', nom: 'Éleveur', d: '3 monstres rencontrés', f: function () { return seenMon() >= 3; } },
    { id: 'm6', nom: 'Bestiaire complet', d: '6 monstres rencontrés', f: function () { return seenMon() >= 6; } },
    { id: 'u6', nom: 'Botaniste', d: '6 plantes débloquées', f: function () { return unlCount() >= 6; } },
    { id: 'u8', nom: 'Encyclopédie', d: '8 plantes débloquées', f: function () { return unlCount() >= 8; } },
    { id: 'q5', nom: 'Sélectionneur', d: 'Une graine niveau 5', f: function () { return Math.max.apply(null, S.q) >= 5; } },
    { id: 'r1', nom: 'Renaissance', d: 'Renaître une fois', f: function () { return S.rebirths >= 1; } }
  ];
  function seenMon() { var n = 0; S.mon.forEach(function (m) { if (m) n++; }); return n; }
  function unlCount() { var n = 0; S.unl.forEach(function (u) { if (u) n++; }); return n; }
  function medalCount() { var n = 0; MEDALS.forEach(function (m) { if (S.medals[m.id]) n++; }); return n; }
  function mult() { return pan() * (1 + 0.1 * S.stars) * (1 + 0.02 * medalCount()); }
  function growDur(c) { return CROPS[c].dur / ((1 + 0.15 * S.up.serre) * (1 + 0.03 * S.stars)); }
  function qMult(c) { return 1 + 0.3 * S.q[c]; }
  function costQ(c) { return Math.round(CROPS[c].qb * Math.pow(3, S.q[c])); }
  function medalsCheck() {
    var got = false;
    MEDALS.forEach(function (m) { if (!S.medals[m.id] && m.f()) { S.medals[m.id] = 1; got = true; toast('Médaille : ' + m.nom + ' (+2 % de ventes)'); sfx('star'); } });
    return got;
  }
  function labAct(c) {
    if (!S.unl[c]) {
      if (S.coins < CROPS[c].unl) { toast('Il faut ' + fmtN(CROPS[c].unl) + ' pièces pour débloquer cette plante'); return; }
      S.coins -= CROPS[c].unl; S.unl[c] = 1; sfx('star'); toast(CROPS[c].nom + ' débloquée'); save(); return;
    }
    if (S.q[c] >= MAXQ) return;
    var cost = costQ(c);
    if (S.coins < cost) { toast('Pas assez de pièces'); return; }
    S.coins -= cost; S.q[c]++; sfx('buy'); save();
  }
  function starPotential() { return Math.floor(Math.sqrt(S.run / 5000)); }
  var rebirthArm = 0;
  function rebirth() {
    var g = starPotential();
    if (g < 1) { toast('Pas encore assez gagné pour renaître'); return; }
    if (Date.now() > rebirthArm) { rebirthArm = Date.now() + 6000; toast('Touche encore pour renaître (+' + g + ' étoile' + (g > 1 ? 's' : '') + ')'); return; }
    var f = freshState();
    S.stars += g; S.rebirths++; S.run = 0;
    S.coins = 12 + 20 * S.stars; S.plots = f.plots; S.open = f.open; S.stock = f.stock; S.val = f.val;
    S.up = f.up; S.q = f.q; S.unl = f.unl;
    visitor = null; selPlot = -1; sel = -1; panel = 0;
    toast('Renaissance ! Tu gagnes ' + g + ' étoile' + (g > 1 ? 's' : '') + ' permanente' + (g > 1 ? 's' : ''));
    sfx('star'); medalsCheck(); save(); push();
  }

  // ───── toucher ─────
  function wake() {
    lastAct = Date.now();
    if (!veille) return false;
    veille = false; if (AU.master && AU.on) AU.master.gain.setTargetAtTime(0.6, AU.ctx.currentTime, 0.3);
    return true; // le toucher qui réveille ne fait rien d'autre
  }
  function plotAct(i) {
    var pl = S.plots[i];
    if (!S.open[i]) buyPlot(i);
    else if (!pl) { if (sel >= 0) plant(i, sel); else toast('Choisis une graine en bas, puis touche une parcelle'); }
    else if (ripe(pl)) harvest([i]);
    else { selPlot = i; selUntil = Date.now() + 7000; }
  }
  function press(x, y) {
    if (EMBED) return;
    if (wake()) return;
    var i, c;
    if (panel) { panelPress(x, y); return; }
    if (RETOUR && inR(x, y, BACK)) { window.location.href = '../'; return; }
    if (inR(x, y, UPB)) { panel = 1; return; }
    if (inR(x, y, BEST)) { panel = 2; return; }
    if (inR(x, y, SND)) { audioUnlock(); toggleSound(); return; }
    for (c = 0; c < NC; c++) if (inR(x, y, seedBtn(c))) { if (!S.unl[c]) { panel = 3; return; } sel = sel === c ? -1 : c; selPlot = -1; return; }
    if (inR(x, y, HARV)) { harvest(ripeList()); return; }
    if (inR(x, y, SELL)) { sell(); return; }
    // on vise d'abord le sol (ellipse de la parcelle), seulement ensuite le corps d'une plante :
    // une plante du premier rang ne cache plus la parcelle de derrière
    for (i = NB - 1; i >= 0; i--) {
      var P = plotPos(i), dx = (x - P.x) / (60 * P.sc), dy = (y - P.y) / (22 * P.sc);
      if (dx * dx + dy * dy < 1) { plotAct(i); return; }
    }
    for (i = NB - 1; i >= 0; i--) {
      if (!S.plots[i]) continue;
      var Q = plotPos(i);
      if (Math.abs(x - Q.x) < 32 * Q.sc && y > Q.y - 120 * Q.sc && y < Q.y) { plotAct(i); return; }
    }
    selPlot = -1;
  }
  function toWorld(t) { return { x: (t.clientX - view.x) / view.s, y: (t.clientY - view.y) / view.s }; }
  canvas.addEventListener('touchstart', function (e) { e.preventDefault(); var p = toWorld(e.changedTouches[0]); press(p.x, p.y); }, { passive: false });
  canvas.addEventListener('touchend', function (e) { e.preventDefault(); audioUnlock(); }, { passive: false });
  canvas.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
  canvas.addEventListener('mousedown', function (e) { audioUnlock(); var p = toWorld(e); press(p.x, p.y); });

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
  var last = 0, lastMin = -1, lastTick = -5000;
  function frame(ts) {
    window.requestAnimationFrame(frame);
    if (ts - last < (EMBED ? 100 : 42)) return;
    var dt = Math.min(0.1, (ts - last) / 1000 || 0.04); last = ts;
    var m = Math.floor(Date.now() / 60000);
    if (m !== lastMin || bgLit !== litStars()) { lastMin = m; buildBg(); }
    if (ts - lastTick > 1000) { lastTick = ts; tick(); audioTick(); }
    var tm = now() / 1000, k = view.dpr * view.s, i;
    if (!EMBED) {
      var vt = param('veille') !== null ? 3000 : (bgNight > 0.5 ? 90000 : 600000);
      if (!veille && !panel && Date.now() - lastAct > vt) {
        veille = true; if (AU.master) AU.master.gain.setTargetAtTime(AU.on ? 0.22 : 0, AU.ctx.currentTime, 1);
      }
      if (veille) { // jardin et silhouettes toujours visibles, mais sombres, sans aucun texte, et l'heure bien lisible
        if (Date.now() - lastV < 400) return;
        lastV = Date.now();
        var vd = new Date(now()), dy = ((vd.getMinutes() % 7) - 3) * 8;
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0);
        ctx.setTransform(k, 0, 0, k, view.dpr * view.x, view.dpr * view.y);
        drawBgMonsters(ctx, tm);
        for (i = 0; i < NB; i++) drawPlot(ctx, i, tm);
        drawVisitor(ctx, 0.4, tm);
        ctx.fillStyle = 'rgba(2,4,12,0.72)'; ctx.fillRect(-1500, -1500, W + 3000, H + 3000);
        txt(ctx, ('0' + vd.getHours()).slice(-2) + ':' + ('0' + vd.getMinutes()).slice(-2), W / 2, 215 + dy, 150, 'rgba(248,233,196,0.95)', 'center');
        return;
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0);
    ctx.setTransform(k, 0, 0, k, view.dpr * view.x, view.dpr * view.y);
    // étoile filante, de temps en temps
    if (Date.now() > shoot.at && shoot.t < 0) { shoot.t = 0; shoot.x = 150 + Math.random() * 600; shoot.y = 30 + Math.random() * 120; }
    if (shoot.t >= 0) {
      shoot.t += dt; var q = shoot.t / 0.9;
      if (q >= 1) { shoot.t = -1; shoot.at = Date.now() + 40000 + Math.random() * 80000; }
      else { var sx = shoot.x + q * 230, sy = shoot.y + q * 110; ctx.globalAlpha = (1 - q) * bgNight; seg(ctx, sx, sy, sx - 70, sy - 34, C.cream, 2.5); ctx.globalAlpha = 1; }
    }
    drawBgMonsters(ctx, tm);
    for (i = 0; i < NB; i++) drawPlot(ctx, i, tm);
    drawVisitor(ctx, dt, tm);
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
    if (document.hidden) { if (AU.ctx && AU.ctx.suspend) AU.ctx.suspend(); return; }
    pull(); tick(); buildBg(); if (AU.ctx && AU.ctx.resume) AU.ctx.resume();
    var n = ripeList().length;
    if (n && !EMBED) toast(n + ' récolte' + (n > 1 ? 's' : '') + ' t\u2019attend' + (n > 1 ? 'ent' : '') + ' au jardin');
  });
  window.addEventListener('pagehide', function () {
    save();
    if (sync.need && window.fetch && !DEBUG) { try { window.fetch(SYNC_URL, { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(S) }); } catch (e) {} }
  });
  setInterval(function () { if (document.hidden) return; if (sync.need) push(); else pull(); }, 45000);
  pull();
  resize();
  (function () {
    var n = ripeList().length;
    if (EMBED) return;
    if (n) toast(n + ' récolte' + (n > 1 ? 's' : '') + ' t\u2019attend' + (n > 1 ? 'ent' : '') + ' au jardin');
    else if (S.harvests === 0 && openCount() === 6 && !S.plots.some(function (p) { return p; })) toast('Choisis une graine en bas, puis touche une parcelle');
  })();
  window.requestAnimationFrame(frame);
})();
