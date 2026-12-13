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

  // Les trois crêtes : tout ce qui marche s'y pose.
  function farY(x) { return 468 + Math.sin(x * 0.006 + 1) * 10; }
  function midY(x) { return 528 + Math.sin(x * 0.0057 + 2.2) * 26 + Math.sin(x * 0.014) * 7; }
  function nearY(x) { return 634 + Math.sin(x * 0.0048 + 0.3) * 30 + Math.sin(x * 0.013 + 1) * 6; }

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

  // ───── plans fixes, peints une fois ─────
  var grain = (function () {
    var n = document.createElement('canvas'); n.width = n.height = 192;
    var g = n.getContext('2d'), d = g.createImageData(192, 192);
    for (var i = 0; i < d.data.length; i += 4) {
      var v = Math.random() < 0.5 ? 0 : 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.random() * 26;
    }
    g.putImageData(d, 0, 0); return n;
  })();

  function layer(name, paint) {
    var c = layers[name] || (layers[name] = document.createElement('canvas'));
    c.width = canvas.width; c.height = canvas.height;
    var g = c.getContext('2d');
    g.setTransform(view.dpr * view.s, 0, 0, view.dpr * view.s, view.dpr * view.x, view.dpr * view.y);
    paint(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop'; // le grain ne touche que la peinture
    g.fillStyle = g.createPattern(grain, 'repeat'); g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over';
  }

  function paintSky(g) {
    var bands = [
      [-200, '#14233f'], [110, '#17394f'], [185, '#1f5a68'], [250, '#2f807c'],
      [305, '#74b59a'], [350, '#f2d492'], [395, '#f6b15a'], [438, '#ee7b4d']
    ];
    bands.forEach(function (b, i) {
      ridge(g, function (x) { return b[0] + Math.sin(x * 0.007 + i * 1.7) * (i ? 9 : 0); }, b[1]);
    });
    // étoiles à quatre branches
    var seed = 7;
    function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < 46; i++) {
      var x = r() * W, y = r() * 190, s = 2 + r() * 5;
      poly(g, [x, y - s, x + s * 0.22, y - s * 0.22, x + s, y, x + s * 0.22, y + s * 0.22,
        x, y + s, x - s * 0.22, y + s * 0.22, x - s, y, x - s * 0.22, y - s * 0.22], C.cream);
    }
    // soleil couchant à anneaux
    [[118, 'rgba(248,233,196,0.16)'], [94, 'rgba(248,233,196,0.28)'], [70, C.cream]].forEach(function (a) {
      circle(g, 300, 428, a[0], a[1]);
    });
    g.save(); g.beginPath(); g.arc(300, 428, 70, 0, TAU); g.clip(); // rayures limitées au disque
    for (var k = 0; k < 5; k++) {
      g.fillStyle = k % 2 ? '#f6b15a' : '#ee7b4d';
      g.fillRect(230, 412 + k * 13, 140, 2 + k * 1.4);
    }
    g.restore();
    // géante rayée et son anneau
    var px = 812, py = 148, pr = 96;
    function ring(front) {
      g.save(); g.translate(px, py); g.rotate(-0.32);
      [[176, 30, C.mustard, 13], [152, 25, C.cream, 4]].forEach(function (a) {
        g.strokeStyle = a[2]; g.lineWidth = a[3]; g.beginPath();
        g.ellipse(0, 0, a[0], a[1], 0, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke();
      });
      g.restore();
    }
    ring(false);
    g.save(); g.beginPath(); g.arc(px, py, pr, 0, TAU); g.clip();
    g.fillStyle = C.coral; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    g.translate(px, py); g.rotate(-0.32);
    [[-70, 18, C.rose], [-34, 9, C.cream], [-8, 26, '#d9534a'], [36, 12, C.mustard], [62, 24, C.rose]].forEach(function (b) {
      g.fillStyle = b[2]; g.fillRect(-pr * 1.3, b[0], pr * 2.6, b[1]);
    });
    g.rotate(0.32);
    g.fillStyle = 'rgba(28,18,54,0.42)';
    g.beginPath(); g.arc(0, 0, pr, -0.55 * Math.PI, 0.62 * Math.PI);
    g.bezierCurveTo(pr * 0.35, pr * 0.55, pr * 0.45, -pr * 0.5, pr * -0.156, -pr * 0.988); g.fill();
    g.restore();
    ring(true);
    circle(g, 640, 86, 24, C.aqua); circle(g, 649, 80, 21, C.cream); circle(g, 655, 76, 18, '#17394f');
  }

  function mesa(g, x, w, h) {
    var y = farY(x) + 16;
    poly(g, [x - w, y, x - w * 0.72, y - h * 0.34, x - w * 0.6, y - h * 0.36, x - w * 0.48, y - h,
      x + w * 0.42, y - h, x + w * 0.55, y - h * 0.5, x + w * 0.7, y - h * 0.46, x + w, y], '#a8405f');
    poly(g, [x + w * 0.05, y - h, x + w * 0.42, y - h, x + w * 0.55, y - h * 0.5, x + w * 0.7, y - h * 0.46,
      x + w, y, x + w * 0.3, y], '#d8705f');
    for (var i = 1; i < 4; i++) line(g, [x - w * 0.45, y - h + i * h * 0.17, x + w * 0.35, y - h + i * h * 0.17], '#8a2f56', 3);
  }

  function paintFar(g) {
    mesa(g, 96, 120, 150); mesa(g, 205, 52, 76); mesa(g, 548, 70, 92); mesa(g, 938, 140, 186);
    // arche de pierre
    g.strokeStyle = '#a8405f'; g.lineWidth = 34; g.beginPath();
    g.ellipse(712, 482, 74, 108, 0, Math.PI, TAU); g.stroke();
    g.strokeStyle = '#d8705f'; g.lineWidth = 9; g.beginPath();
    g.ellipse(712, 482, 86, 120, 0, Math.PI * 1.5, TAU); g.stroke();
    ridge(g, farY, '#b84d62');
  }

  var crystals = [
    { x: 74, h: 108 }, { x: 112, h: 64 }, { x: 452, h: 46 }, { x: 886, h: 132 }, { x: 930, h: 76 }, { x: 852, h: 58 }
  ];
  function paintMid(g) {
    crystals.forEach(function (c) {
      var y = midY(c.x) + 14, w = c.h * 0.17;
      poly(g, [c.x - w, y, c.x - w * 0.8, y - c.h * 0.78, c.x, y - c.h, c.x, y], C.aqua);
      poly(g, [c.x, y, c.x, y - c.h, c.x + w * 0.8, y - c.h * 0.78, c.x + w, y], C.teal);
    });
    ridge(g, midY, '#8f2f5a');
    ridgeLine(g, midY, 2, C.coral, 5);
    ridgeLine(g, midY, 34, '#7d2754', 14);
    ridgeLine(g, midY, 70, '#7d2754', 6);
  }

  function paintNear(g) {
    ridge(g, nearY, C.plum);
    ridgeLine(g, nearY, 2, C.rose, 5);
    ridgeLine(g, nearY, 30, '#5d2663', 12);
    ridgeLine(g, nearY, 62, '#3d1646', 16);
  }

  function paintFront(g) {
    poly(g, [-200, 660, 40, 690, 170, 735, 300, 800, -200, 900], C.ink);
    poly(g, [1224, 640, 990, 682, 860, 742, 760, 800, 1224, 900], C.ink);
    function leaf(x, y, len, a, col) {
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = col; g.beginPath(); g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.45, -len * 0.2, len, 0); g.quadraticCurveTo(len * 0.45, len * 0.2, 0, 0); g.fill();
      line(g, [4, 0, len * 0.85, 0], C.plum, 2); g.restore();
    }
    [-2.5, -2.1, -1.7, -1.25, -0.8].forEach(function (a, i) { leaf(52, 752, 112 + (i % 2) * 34, a, C.ink); });
    [-2.35, -1.9, -1.45, -1.0, -0.6].forEach(function (a, i) { leaf(978, 748, 120 + (i % 2) * 40, a, C.ink); });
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

  // ───── colosse 1 : la Marcheuse-jardin ─────
  var walker = { x: 620, dir: -1, speed: 17, walk: 0, calm: 0, look: 0, t: 0 };

  function walkerTouched() {
    walker.calm = 5;
    [98, 147, 196].forEach(function (f, i) { note(f, 2.6, 'triangle', 0.16, 1.06, i * 0.45); });
    burst(walker.x, 300, 26, C.cream, 90, 40, 4, 30);
  }
  function walkerHit(x, y) {
    return dist(x, y, walker.x, 325) < 125 || dist(x, y, walker.x + walker.dir * 155, walker.headY) < 60;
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
    var k = walker;
    k.t += dt;
    k.calm = Math.max(0, k.calm - dt);
    k.look = ease(k.look, k.calm > 0 ? 1 : 0, 2.5, dt);
    var v = k.speed * (1 - k.look);
    k.walk += v * dt;
    k.x += v * k.dir * dt;
    if (k.x < -260) k.x = W + 260;

    var stride = 120, bob = Math.sin(k.walk / stride * TAU * 2) * 4 + Math.sin(k.t * 1.1) * 3;
    var by = 320 + bob;
    function foot(hipOff, phase) {
      var c = (k.walk / stride + phase) % 1, half = stride * 0.375, fx, lift = 0;
      if (c < 0.75) fx = half - (c / 0.75) * half * 2;
      else { var s = (c - 0.75) / 0.25; fx = -half + s * half * 2; lift = Math.sin(s * Math.PI) * 34; }
      var x = hipOff + fx;
      return { x: x, y: midY(k.x + x * k.dir) + 12 - lift };
    }

    g.save();
    g.translate(k.x, 0);
    g.scale(k.dir, 1); // dessinée tournée vers la droite
    // pattes du fond
    var f;
    f = foot(-92, 0.5); leg(g, -62, by + 22, f.x, f.y - 8, '#14505c', 17);
    f = foot(58, 0.0); leg(g, 56, by + 22, f.x, f.y - 8, '#14505c', 17);
    // queue
    g.strokeStyle = C.teal; g.lineCap = 'round';
    var tx = -112, ty = by + 6, i;
    for (i = 0; i < 12; i++) {
      var nx = tx - 13, ny = ty + 3 + Math.sin(k.t * 1.3 - i * 0.45) * 3 - i * 0.55;
      line(g, [tx, ty, nx, ny], C.teal, 24 - i * 1.8); tx = nx; ty = ny;
    }
    circle(g, tx, ty, 9, C.mustard);
    // cou et tête
    var hx = 162 + k.look * 6, hy = by - 92 + k.look * 46 + Math.sin(k.t * 0.9) * 6;
    k.headY = hy;
    g.strokeStyle = C.teal; g.lineWidth = 30; g.beginPath(); g.moveTo(98, by + 4);
    g.quadraticCurveTo(160, by + 4, hx, hy); g.stroke();
    oval(g, hx + 12, hy, 36, 25, C.teal, 0.18 * (1 - k.look));
    line(g, [hx - 6, hy - 18, hx - 30, hy - 52], C.mustard, 5);
    line(g, [hx + 8, hy - 20, hx + 2, hy - 58], C.mustard, 5);
    circle(g, hx - 30, hy - 52, 7, C.coral); circle(g, hx + 2, hy - 58, 7, C.coral);
    var blink = (k.t % 5.3) > 5.15 ? 0.12 : 1;
    oval(g, hx + 20, hy - 3, 13, 13 * blink, C.cream);
    oval(g, hx + 23, hy - 3 + k.look * 2, 6, 7 * blink, C.ink);
    line(g, [hx + 28, hy + 13, hx + 44, hy + 9], C.ink, 3);
    // jardin porté sur le dos, derrière le dôme
    [[-66, 92, 26], [-14, 128, 36], [46, 100, 29]].forEach(function (s, n) {
      var sway = Math.sin(k.t * 0.8 + n * 2) * 5, top = by - 50 - s[1];
      line(g, [s[0], by - 40, s[0] + sway, top], C.ink, 7);
      g.fillStyle = n === 1 ? C.coral : C.mustard;
      g.beginPath(); g.ellipse(s[0] + sway, top, s[2], s[2] * 0.62, 0, Math.PI, TAU); g.fill();
      for (var j = -2; j <= 2; j++) {
        var lx = s[0] + sway + j * s[2] * 0.4, ly = top + 13 + (j & 1) * 9 + Math.sin(k.t * 2 + j + n) * 2;
        line(g, [lx, top, lx, ly], C.ink, 1.5);
        var on = k.look > 0.3 && Math.sin(k.t * 6 + j + n * 2) > -0.3;
        if (on) circle(g, lx, ly, 9, 'rgba(248,233,196,0.3)');
        circle(g, lx, ly, on ? 5 : 3.5, on ? C.cream : C.aqua);
      }
    });
    // dôme rayé
    g.save();
    g.beginPath(); g.moveTo(-128, by + 24);
    g.bezierCurveTo(-118, by - 90, 92, by - 108, 124, by + 14);
    g.quadraticCurveTo(10, by + 68, -128, by + 24); g.closePath();
    g.fillStyle = C.teal; g.fill(); g.clip();
    g.strokeStyle = C.aqua; g.lineWidth = 11;
    for (i = 0; i < 4; i++) { g.beginPath(); g.ellipse(-10, by + 40, 48 + i * 30, 34 + i * 24, 0, Math.PI, TAU); g.stroke(); }
    g.fillStyle = C.cream; g.fillRect(-140, by + 20, 280, 9);
    g.fillStyle = C.coral; g.fillRect(-140, by + 29, 280, 50);
    g.restore();
    // pattes de devant
    f = foot(-66, 0.25); leg(g, -82, by + 34, f.x, f.y + 4, C.teal, 22);
    f = foot(92, 0.75); leg(g, 80, by + 34, f.x, f.y + 4, C.teal, 22);
    g.restore();
  }

  // ───── colosse 2 : le Fouisseur, baleine des sables ─────
  var whale = { active: false, t: 0, x: 0, dir: 1, wait: 6, splashed: 0 };

  function breach(x, dir) {
    if (whale.active) return;
    whale.active = true; whale.t = 0; whale.splashed = 0; whale.dir = dir;
    whale.x = clamp(x - dir * 210, dir > 0 ? 40 : 480, dir > 0 ? W - 480 : W - 40);
    note(70, 2.8, 'sine', 0.34, 2.1); note(105, 2.4, 'triangle', 0.1, 1.8, 0.3);
  }
  function whaleAt(p) {
    var x = whale.x + whale.dir * 440 * p;
    return { x: x, y: 700 - Math.sin(clamp(p, -0.3, 1.3) * Math.PI) * 330 };
  }
  function drawWhale(g, dt) {
    if (!whale.active) {
      whale.wait -= dt;
      if (whale.wait <= 0) breach(rand(250, 780), Math.random() < 0.5 ? -1 : 1);
      return;
    }
    whale.t += dt;
    var p = whale.t / 5.2;
    var N = 18, i;
    for (i = N; i >= 0; i--) { // de la queue vers la tête
      var q = p - i * 0.021;
      var a = whaleAt(q), b = whaleAt(q + 0.012);
      var ang = Math.atan2(b.y - a.y, b.x - a.x);
      var r = i < 4 ? 40 + i * 3 : 52 - (i - 3) * 2.9;
      g.save(); g.translate(a.x, a.y); g.rotate(ang);
      if (whale.dir < 0) g.scale(1, -1);
      if (i === N) poly(g, [6, 0, -46, -44, -26, -2, -46, 40], C.coral);
      if (i === 6) poly(g, [14, 20, -52, 98, -22, 18], '#c9503f');
      if (i === 9) poly(g, [12, -20, -34, -72, -24, -14], '#c9503f');
      circle(g, 0, 0, r, C.coral);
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
    var head = whaleAt(p);
    if (!whale.splashed && head.y < nearY(head.x)) { whale.splashed = 1; burst(head.x, nearY(head.x), 60, C.rose, 190, 190, 9, 420); }
    if (whale.splashed === 1 && p > 0.5 && head.y > nearY(head.x)) { whale.splashed = 2; burst(head.x, nearY(head.x), 70, C.coral, 220, 200, 10, 420); }
    if (p > 1.42) { whale.active = false; whale.wait = rand(22, 40); }
  }

  // ───── les Roulis : petites bêtes curieuses ─────
  var roulis = [];
  [C.mustard, C.aqua, C.cream, C.coral, C.mustard, C.aqua, C.cream].forEach(function (col, i) {
    var x = 200 + i * 105 + rand(-25, 25);
    roulis.push({ x: x, goal: x, r: rand(15, 24), c: col, off: rand(10, 38), h: 0, vy: 0, t: rand(0, 9),
      think: rand(1, 5), fear: 0, spin: 0, dir: 1, ex: 0, ey: 0 });
  });

  function scare(x, y) {
    var any = false;
    roulis.forEach(function (c) {
      var cy = nearY(c.x) + c.off - c.r - c.h;
      var d = dist(x, y, c.x, cy);
      if (d < c.r + 16) { c.vy = 430; c.h = Math.max(c.h, 1); c.spin = TAU; c.fear = 0; any = true; note(rand(620, 900), 0.22, 'square', 0.05, 1.7); }
      else if (d < 165) { c.goal = clamp(c.x + (c.x < x ? -1 : 1) * rand(140, 250), 60, W - 60); c.fear = 1.6; any = true; }
    });
    if (any) note(440, 0.18, 'triangle', 0.08, 0.6);
    return any;
  }

  function drawRoulis(g, dt) {
    var held = finger.down && finger.age > 0.6;
    roulis.forEach(function (c, i) {
      c.t += dt; c.fear = Math.max(0, c.fear - dt); c.think -= dt;
      if (held && !c.fear) c.goal = clamp(finger.x + (i - 3) * 44, 40, W - 40); // le doigt posé les attire
      else if (c.think <= 0) { c.goal = clamp(c.x + rand(-140, 140), 80, W - 80); c.think = rand(2.5, 7); }
      var dx = c.goal - c.x;
      if (c.h <= 0 && Math.abs(dx) > 8) {
        c.vy = c.fear ? rand(230, 300) : rand(130, 180); c.h = 0.1; c.dir = dx > 0 ? 1 : -1;
      }
      if (c.h > 0) {
        c.x += clamp(dx * 4, -1, 1) * (c.fear ? 250 : 80) * dt;
        c.vy -= 900 * dt; c.h += c.vy * dt;
        if (c.spin > 0) c.spin = Math.max(0, c.spin - dt * 9);
        if (c.h <= 0) { c.h = 0; c.spin = 0; burst(c.x, nearY(c.x) + c.off, 3, C.rose, 40, 30, 4, 140); }
      }
      var ground = nearY(c.x) + c.off, r = c.r;
      var squash = c.h <= 0 ? 1 + Math.sin(c.t * 3) * 0.04 : 1 - clamp(c.vy / 2200, -0.14, 0.14);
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

  // ───── les Voiliers : raies du ciel ─────
  var flock = [];
  for (var v = 0; v < 6; v++) {
    flock.push({ ox: v * 46 + rand(-12, 12), oy: rand(-34, 34), s: rand(0.55, 1.05), p: rand(0, 6), x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, flash: 0 });
  }
  var flockT = 9;

  function startle(x, y) {
    var any = false;
    flock.forEach(function (f) {
      var d = dist(x, y, f.x, f.y);
      if (d < 110) {
        // une impulsion, pas un saut : ils accélèrent vers l'avant, puis reprennent leur place
        f.vx = Math.min(f.vx + 130, 140);
        f.vy = clamp(f.vy + (f.y >= y ? 170 : -170), -200, 200);
        f.flash = 2.4; any = true;
      }
    });
    if (any) { note(880, 0.5, 'sine', 0.09, 1.5); note(1320, 0.6, 'sine', 0.06, 1.3, 0.1); }
    return any;
  }

  function drawFlock(g, dt) {
    flockT += dt;
    var bx = ((flockT * 34) % (W + 560)) - 280;
    flock.forEach(function (f, i) {
      f.vx += (-1.44 * f.px - 2.4 * f.vx) * dt; f.vy += (-1.44 * f.py - 2.4 * f.vy) * dt; // ressort amorti
      f.px += f.vx * dt; f.py += f.vy * dt;
      f.flash = Math.max(0, f.flash - dt);
      var hurry = f.flash / 2.4; // effrayés, ils battent des ailes plus vite
      f.p += dt * (2.6 + hurry * 9);
      if (hurry > 0.4 && Math.random() < dt * 9) burst(f.x - 24 * f.s, f.y, 1, C.cream, 12, 0, 4, 0);
      f.x = bx - f.ox + 140 + f.px;
      f.y = 245 + f.oy + Math.sin(flockT * 0.5 + i * 0.7) * 30 + f.py;
      var flap = Math.sin(f.p), s = f.s;
      g.save(); g.translate(f.x, f.y); g.rotate(Math.atan2(f.vy, 34 + f.vx) * 0.6); g.scale(s, s);
      var col = C.cream;
      g.fillStyle = col; g.beginPath(); g.moveTo(30, 0);
      g.quadraticCurveTo(6, -10, -22, -26 - flap * 20); g.quadraticCurveTo(-8, -4, -20, 0);
      g.quadraticCurveTo(-8, 4, -22, 18 + flap * 16); g.quadraticCurveTo(6, 10, 30, 0); g.fill();
      line(g, [-18, 0, -40, 3 + flap * 4, -58, -2 - flap * 5], col, 2.5);
      circle(g, 18, -2, 3, C.ink);
      g.restore();
    });
  }

  // ───── fleurs-paraboles : elles se ferment au toucher ─────
  var blooms = [
    { x: 46, y: 692, h: 86, c: C.coral }, { x: 112, y: 722, h: 60, c: C.mustard }, { x: 168, y: 748, h: 44, c: C.aqua },
    { x: 978, y: 690, h: 96, c: C.mustard }, { x: 914, y: 716, h: 62, c: C.coral }, { x: 852, y: 750, h: 44, c: C.aqua }
  ];
  blooms.forEach(function (b) { b.open = 1; b.shut = 0; });

  function touchPlants(x, y) {
    var any = false;
    blooms.forEach(function (b) {
      if (b.shut <= 0 && dist(x, y, b.x, b.y - b.h) < 42) {
        b.shut = 3.5; any = true; burst(b.x, b.y - b.h, 16, b.c, 80, 60, 5, 40); note(rand(300, 420), 0.5, 'triangle', 0.1, 0.7);
      }
    });
    crystals.forEach(function (c, i) {
      var base = midY(c.x) + 14;
      if (Math.abs(x - c.x) < 34 && y > base - c.h - 20 && y < base) {
        any = true; burst(c.x, base - c.h, 14, C.cream, 100, 20, 4, 10);
        note([523, 659, 784, 880, 1047, 1175][i], 1.8, 'sine', 0.14);
      }
    });
    return any;
  }

  function drawBlooms(g, dt, t) {
    blooms.forEach(function (b, i) {
      b.shut = Math.max(0, b.shut - dt);
      b.open = ease(b.open, b.shut > 0 ? 0.12 : 1, b.shut > 0 ? 9 : 1.6, dt);
      var sway = Math.sin(t * 1.1 + i) * 6, x = b.x + sway, y = b.y - b.h;
      g.strokeStyle = C.ink; g.lineWidth = 6; g.beginPath(); g.moveTo(b.x, b.y + 30);
      g.quadraticCurveTo(b.x - sway, b.y - b.h * 0.5, x, y); g.stroke();
      var rx = 30 * b.open + 4, ry = 16 + (1 - b.open) * 12;
      oval(g, x, y, rx, ry, b.c);
      oval(g, x, y - 3 * b.open, rx * 0.62, ry * 0.5 * b.open, C.ink);
      circle(g, x, y - 4 - 10 * b.open, 5 * b.open, C.cream);
    });
  }

  // ───── habillage : heure et cadre d'affiche ─────
  function drawPoster(g, t) {
    var d = new Date(), hh = ('0' + d.getHours()).slice(-2), mm = ('0' + d.getMinutes()).slice(-2);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = C.cream;
    g.font = 'bold 64px Futura, "Trebuchet MS", sans-serif';
    g.fillText(hh + ':' + mm, 44, 96);
    g.font = 'bold 19px Futura, "Trebuchet MS", sans-serif';
    g.fillText('P L A N È T E   K E S S A', 46, 128);
    g.fillStyle = C.mustard; g.fillRect(46, 140, 84, 5);
    g.fillStyle = C.coral; g.fillRect(134, 140, 34, 5);
    if (t < 12) {
      g.globalAlpha = clamp((12 - t) / 3, 0, 1); g.textAlign = 'center'; g.fillStyle = C.cream;
      g.font = '18px Futura, "Trebuchet MS", sans-serif';
      g.fillText('touchez le ciel, le sable, les bêtes…', W / 2, 740);
      g.globalAlpha = 1; g.textAlign = 'left';
    }
    g.strokeStyle = C.cream; g.lineWidth = 3; g.strokeRect(14, 14, W - 28, H - 28);
  }

  // ───── toucher ─────
  var finger = { down: false, x: 0, y: 0, age: 0 };
  function toWorld(e) {
    return { x: (e.clientX - view.x) / view.s, y: (e.clientY - view.y) / view.s };
  }
  function press(x, y) {
    finger.down = true; finger.x = x; finger.y = y; finger.age = 0;
    unlock();
    if (touchPlants(x, y)) return;
    if (scare(x, y)) return;
    if (startle(x, y)) return;
    if (walkerHit(x, y)) { walkerTouched(); return; }
    if (y > midY(x) - 10) {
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
  function resize() {
    var cw = window.innerWidth, ch = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 1.5); // l'A7 n'a qu'1 Go de mémoire
    view.s = Math.max(cw / W, ch / H);
    view.x = (cw - W * view.s) / 2;
    view.y = (ch - H * view.s) / 2;
    canvas.width = Math.round(cw * view.dpr);
    canvas.height = Math.round(ch * view.dpr);
    layer('sky', paintSky); layer('far', paintFar); layer('mid', paintMid); layer('near', paintNear); layer('front', paintFront);
  }

  var last = 0, clock = 0;
  function frame(now) {
    window.requestAnimationFrame(frame);
    if (now - last < 31) return; // 30 images par seconde : fluide et sobre
    var dt = Math.min(0.08, (now - last) / 1000 || 0.033);
    last = now; clock += dt;
    if (finger.down) finger.age += dt;
    var k = view.dpr * view.s;
    function blit(name) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layers[name], 0, 0); ctx.setTransform(k, 0, 0, k, view.dpr * view.x, view.dpr * view.y); }
    blit('sky');
    drawFlock(ctx, dt);
    blit('far');
    drawWalker(ctx, dt);
    blit('mid');
    drawWhale(ctx, dt);
    blit('near');
    drawRoulis(ctx, dt);
    drawParts(ctx, dt);
    blit('front');
    drawBlooms(ctx, dt, clock);
    drawPoster(ctx, clock);
  }

  var pending = 0;
  window.addEventListener('resize', function () { clearTimeout(pending); pending = setTimeout(resize, 150); });
  resize();
  window.requestAnimationFrame(frame);
})();
