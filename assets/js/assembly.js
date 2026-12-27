'use strict';

// A beaten boss gives up its project page: the page bursts out of the wreck and the pieces spray from under its edges.
(() => {
  const TAU = Math.PI * 2, INK = '#0e0a16', LIT = '#fff6dc';
  const GROW = .4, FLIGHT = .4, STAGGER = .16, SETTLE = .16;
  const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - (1 - clamp(t)) ** 3;
  const overshoot = t => 1 + 2.2 * (clamp(t) - 1) ** 3 + 1.2 * (clamp(t) - 1) ** 2;
  const seeded = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
  const CUTS = ['shard', 'shard', 'shard', 'shard', 'tape', 'carriage', 'plate', 'rock'];
  const CORNERS = [['tl', 1, 1, 8], ['br', -1, -1, 8], ['tr', -1, 1, 5], ['bl', 1, -1, 5]];

  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.id = 'assembly';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  document.body.append(canvas);
  let job = null;

  function outline(g, points) {
    g.beginPath();
    points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.closePath();
  }

  function shape(cut, r) {
    if (cut === 'tape') return [[-r * 1.9, -r * .36], [r * 1.9, -r * .36], [r * 1.9, r * .36], [-r * 1.9, r * .36]];
    if (cut === 'carriage' || cut === 'plate') return [[-r, -r * .62], [r, -r * .62], [r, r * .62], [-r, r * .62]];
    if (cut === 'rock') return [[-r * .8, -r * .5], [r * .2, -r * .9], [r * .9, r * .1], [-r * .1, r * .8]];
    return [[r * 1.15, 0], [-r * .6, r * .62], [-r * .6, -r * .62]];
  }

  function paint(g, cut, { points, r, color }, line) {
    outline(g, points);
    g.fillStyle = color;
    g.fill();
    g.save();
    g.clip();
    if (cut === 'carriage') {
      g.fillStyle = '#211c57'; g.fillRect(-r, -r * .3, r * 2, r * .5);
      for (let i = 0; i < 3; i++) { g.fillStyle = i === 1 ? '#ffbd33' : '#73faff'; g.fillRect(r * (-.8 + i * .58), -r * .2, r * .38, r * .3); }
    } else if (cut !== 'tape') {
      const [a, b, c] = points;
      g.globalAlpha *= .35;
      g.fillStyle = LIT;
      outline(g, [a, b, [0, 0]]); g.fill();
      g.fillStyle = '#1a0f3c';
      outline(g, [b, c, [0, 0]]); g.fill();
    }
    g.restore();
    outline(g, points);
    g.lineJoin = 'round';
    g.lineWidth = line;
    g.strokeStyle = INK;
    g.stroke();
  }

  // Where each piece ends up, wedged behind a corner of the page.
  function wedge(idx, colors, w, h, out, size) {
    const cut = CUTS[idx], random = seeded(idx * 977 + 31), pieces = [];
    for (const [corner, sx, sy, amount] of CORNERS) for (let i = 0; i < amount; i++) {
      const along = (size - out - 24) * (i / amount) ** 1.25, flip = i % 2;
      const r = out * (1.05 - .5 * i / amount) * (.75 + .4 * random());
      const outwards = flip ? (sx > 0 ? Math.PI : 0) : (sy > 0 ? -Math.PI / 2 : Math.PI / 2);
      pieces.push({
        corner, r, points: shape(cut, r), color: colors[pieces.length % colors.length],
        x: (sx > 0 ? 0 : w) + (flip ? 0 : sx * along), y: (sy > 0 ? 0 : h) + (flip ? sy * along : 0),
        angle: cut === 'tape' ? -.6 * sx * sy + (random() - .5) * .5 : outwards + (random() - .5) * 1.1
      });
    }
    return pieces;
  }

  // Pieces only ever show around the page, never over its text.
  function outsidePage(g, w, h, page) {
    const c = page ? Math.cos(page.turn * Math.PI / 180) * page.scale : 1, s = page ? Math.sin(page.turn * Math.PI / 180) * page.scale : 0;
    const corner = (x, y) => [w / 2 + (page?.x || 0) + x * c - y * s, h / 2 + (page?.y || 0) + x * s + y * c];
    g.beginPath();
    g.rect(-3000, -3000, w + 6000, h + 6000);
    [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].forEach(([x, y], i) => i ? g.lineTo(...corner(x, y)) : g.moveTo(...corner(x, y)));
    g.closePath();
    g.clip('evenodd');
  }

  // The pieces stay on the page after the canvas is gone.
  function keep(frame, cut, pieces, w, h, out, size, line) {
    frame.querySelectorAll('.keepsake').forEach(n => n.remove());
    const ratio = Math.min(2, devicePixelRatio || 1);
    for (const [corner, sx, sy] of CORNERS) {
      const n = document.createElement('canvas'), g = n.getContext('2d');
      n.className = 'keepsake ' + corner;
      n.setAttribute('aria-hidden', 'true');
      n.width = n.height = size * ratio;
      n.style.width = n.style.height = size + 'px';
      n.style.setProperty('--out', -out + 'px');
      g.scale(ratio, ratio);
      g.translate(sx > 0 ? out : size - out - w, sy > 0 ? out : size - out - h);
      outsidePage(g, w, h);
      for (const piece of pieces) if (piece.corner === corner) {
        g.save();
        g.translate(piece.x, piece.y);
        g.rotate(piece.angle);
        paint(g, cut, piece, line);
        g.restore();
      }
      frame.append(n);
    }
  }

  function start({ frame, idx, boss, colors, overflow, tilt, sound }) {
    finish();
    const W = innerWidth, H = innerHeight, ratio = Math.min(2, devicePixelRatio || 1), small = W <= 760;
    const w = frame.offsetWidth, h = frame.offsetHeight, cx = frame.offsetLeft + w / 2, cy = frame.offsetTop + h / 2 + overflow / 2;
    const out = small ? 9 : 34, size = small ? 90 : 190, line = small ? 2 : 3, random = seeded(idx * 131 + 7);
    const pieces = wedge(idx, colors, w, h, out, size), spread = Math.min(W, H) * .26;
    keep(frame, CUTS[idx], pieces, w, h, out, size, line);
    for (const piece of pieces) {
      const a = random() * TAU, far = spread * (.35 + .65 * random());
      piece.from = [boss.x - cx + w / 2 + Math.cos(a) * far, boss.y - cy + h / 2 + Math.sin(a) * far];
      piece.spin = (random() - .5) * 11;
      piece.bend = (random() - .5) * 220;
      piece.delay = STAGGER * random();
      piece.far = (small ? .35 : 1) * (.3 + random());
      const ax = piece.x - w / 2, ay = piece.y - h / 2, length = Math.hypot(ax, ay) || 1;
      piece.away = [ax / length, ay / length];
      // Tiny border pieces would be lost in the air on a phone.
      piece.big = small ? 2 : 1.15;
    }
    canvas.width = Math.round(W * ratio);
    canvas.height = Math.round(H * ratio);
    canvas.hidden = false;
    sound.whoosh(.8);
    job = { t: 0, pieces, cut: CUTS[idx], line, w, h, cx, cy, W, H, ratio, sound, tilt: tilt * Math.PI / 180, landed: false, done: false,
      page: { x: boss.x - cx, y: boss.y - cy, scale: .04, turn: -16, opacity: 0 } };
    job.from = { x: job.page.x, y: job.page.y };
    return job;
  }

  function draw(ms) {
    if (!job) return;
    const j = job;
    j.t += Math.min(.05, ms / 1000);
    if (j.t > STAGGER + FLIGHT + SETTLE) return finish();
    const grow = overshoot(j.t / GROW), near = 1 - easeOut(j.t / GROW);
    j.page = { x: j.from.x * near, y: j.from.y * near, scale: mix(.04, 1, grow), turn: -16 * near, opacity: clamp(j.t / .06) };
    if (!j.landed && j.t > GROW * .8) { j.landed = true; j.sound.cinch(); }
    ctx.setTransform(j.ratio, 0, 0, j.ratio, 0, 0);
    ctx.clearRect(0, 0, j.W, j.H);
    ctx.translate(j.cx, j.cy);
    ctx.rotate(j.tilt);
    ctx.translate(-j.w / 2, -j.h / 2);
    outsidePage(ctx, j.w, j.h, j.page);
    for (const piece of j.pieces) {
      const k = clamp((j.t - piece.delay) / FLIGHT), go = easeOut(k), left = 1 - go, fling = 150 * Math.sin(Math.PI * k) * piece.far;
      let dx = (piece.from[0] - piece.x) * left, dy = (piece.from[1] - piece.y) * left;
      const arc = Math.sin(Math.PI * go) * piece.bend, long = Math.hypot(dx, dy) || 1;
      [dx, dy] = [dx - dy / long * arc + piece.away[0] * fling, dy + dx / long * arc + piece.away[1] * fling];
      const since = j.t - piece.delay - FLIGHT, thud = k < 1 ? 0 : .35 * Math.exp(-since * 22) * Math.cos(since * 40);
      const scale = mix(piece.big, 1, go) * clamp(j.t / .07) * (1 + thud);
      ctx.save();
      ctx.translate(piece.x + dx, piece.y + dy);
      ctx.rotate(piece.angle + piece.spin * left);
      ctx.scale(scale, scale);
      paint(ctx, j.cut, piece, j.line);
      ctx.restore();
    }
  }

  function finish() {
    if (!job) return;
    job.page = { x: 0, y: 0, scale: 1, turn: 0, opacity: 1 };
    job.done = true;
    job = null;
    canvas.hidden = true;
    canvas.width = canvas.height = 1;
  }

  window.VMAssembly = { start, draw, finish };
})();
