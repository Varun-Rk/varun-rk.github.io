// A short fight before each mission. The boss casts one special attack that does something to
// the ship, and two hits break it. Nobody can lose, and help arrives if a fight drags on.
(() => {
  'use strict';
  const Space = window.VMSpace, Audio = window.VMAudio;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !Space?.prism) return;

  const TAU = Math.PI * 2, INK = '#0e0a16', PAPER = '#fbf1dc', YELLOW = '#ffd23f';
  const HP = 2, FIRE_MS = 280, HELP_AFTER = 5;
  const CAST = .45; // seconds from the wind-up to the attack landing
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const touch = matchMedia('(pointer: coarse)').matches;

  const canvas = document.createElement('canvas');
  canvas.id = 'battle';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const stamp = document.createElement('canvas');
  const stampCtx = stamp.getContext('2d');
  const hud = document.createElement('section');
  hud.className = 'battle-hud';
  hud.hidden = true;
  hud.setAttribute('aria-label', 'Encounter');
  hud.innerHTML = `
    <p class="battle-name"></p>
    <div class="battle-hp"><i></i></div>
    <p class="battle-hint"></p>`;
  document.body.append(canvas, hud);
  const $ = s => hud.querySelector(s);

  let W, H, U;
  function resize() {
    W = innerWidth; H = innerHeight;
    U = clamp(Math.min(W * 1.25, H) / 900, .55, 1.15);
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  addEventListener('resize', resize);

  let fight = null;
  let bolts = [], sparks = [], words = [];
  let endedAt = -1e9;
  const aim = { x: 0, y: 0, down: false };
  const keys = new Set();

  /* ---------- drawing helpers ---------- */

  function shape(points, fill, width = 3) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    if (width) { ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.stroke(); }
  }

  function stroke(width, color) { ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); }

  function lightning(x0, y0, x1, y1, color, width = 4) {
    const n = 9, dx = x1 - x0, dy = y1 - y0, sway = Math.min(38 * U, Math.hypot(dx, dy) * .16);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (let i = 1; i < n; i++) ctx.lineTo(x0 + dx * i / n + (Math.random() - .5) * sway * 2, y0 + dy * i / n + (Math.random() - .5) * sway);
    ctx.lineTo(x1, y1);
    ctx.lineJoin = 'round';
    stroke(width * 2.4, INK); stroke(width * 1.5, color); stroke(width * .6, '#fffbe8');
  }

  // Tints a copy of the ship's own render, which orbit.js leaves on the fight each frame.
  function copyShip(f, tint, wash = .6) {
    if (!f.sprite) return null;
    const { image, hw, hh } = f.sprite;
    stamp.width = image.width;
    stamp.height = image.height;
    stampCtx.drawImage(image, 0, 0);
    if (tint) {
      stampCtx.globalCompositeOperation = 'source-atop';
      stampCtx.globalAlpha = wash;
      stampCtx.fillStyle = tint;
      stampCtx.fillRect(0, 0, stamp.width, stamp.height);
      stampCtx.globalAlpha = 1;
      stampCtx.globalCompositeOperation = 'source-over';
    }
    return { hw, hh };
  }

  function pasteShip(size, x, y, alpha) {
    if (!size) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(stamp, x - size.hw, y - size.hh, size.hw * 2, size.hh * 2);
    ctx.globalAlpha = 1;
  }

  /* ---------- attacks ---------- */

  // move: bends the ship's pose while the attack holds (e runs 0–1).
  // cast: the wind-up travelling from the boss (t runs 0–1). draw: the effect around the ship.
  const beamCast = (f, c, t) => {
    ctx.beginPath();
    ctx.moveTo(f.boss.x, f.boss.y);
    ctx.lineTo(f.boss.x + (f.x - f.boss.x) * t, f.boss.y + (f.y - f.boss.y) * t);
    ctx.lineCap = 'round';
    stroke(20 * U, INK); stroke(14 * U, c); stroke(5 * U, '#fffbe8');
  };

  const ATTACKS = [
    { name: 'Refraction', copies: true, word: 'Split!', win: 'Shattered!', cast: beamCast,
      move(f, e) { f.pose.roll = Math.sin(f.t * 5) * .12 * e; },
      draw(f, c, e) {
        const spread = (70 + 26 * Math.sin(f.t * 4)) * U * e;
        for (const [n, tint] of [[-2, '#ff3d9a'], [2, '#ffd23f'], [-1, '#28e9ff'], [1, '#8a5cff']]) {
          pasteShip(copyShip(f, tint, .72), f.x + n * spread, f.y - Math.abs(n) * 16 * U * e + Math.sin(f.t * 6 + n) * 9 * U, .82 * e);
        }
        ctx.globalAlpha = .3 * e;
        for (const [n, tint] of [[-2, '#ff3d9a'], [-1, '#28e9ff'], [1, '#8a5cff'], [2, '#ffd23f']]) {
          ctx.beginPath();
          ctx.moveTo(f.boss.x, f.boss.y);
          ctx.lineTo(f.x + n * spread, f.y - 20 * U);
          stroke(9 * U, tint);
        }
        ctx.globalAlpha = 1;
      } },

    { name: 'Stinger shock', copies: true, word: 'Zapped!', win: 'Grounded!',
      cast(f, c, t) { lightning(f.boss.x, f.boss.y, f.boss.x + (f.x - f.boss.x) * t, f.boss.y + (f.y - f.boss.y) * t, c, 6 * U); },
      move(f, e) { f.pose.roll = f.held * 9 * e; f.pose.y = Math.sin(f.t * 31) * 7 * U * e; },
      draw(f, c, e) {
        if (Math.sin(f.t * 23) > -.2) pasteShip(copyShip(f, '#fffbe8', .75), f.x, f.y, .55 * e);
        for (let i = 0; i < 5; i++) {
          const a = Math.random() * TAU, r = (60 + Math.random() * 70) * U;
          lightning(f.x, f.y, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, i % 2 ? c : '#73faff', 3 * U * e);
        }
        if (Math.sin(f.t * 17) > .3) lightning(f.boss.x, f.boss.y, f.x, f.y, c, 4 * U);
      } },

    { name: 'Time stop', copies: true, word: 'Frozen in time!', win: 'Time’s up!',
      cast(f, c, t) {
        ctx.beginPath();
        ctx.arc(f.boss.x, f.boss.y, Math.hypot(f.x - f.boss.x, f.y - f.boss.y) * t, 0, TAU);
        stroke(16 * U, INK); stroke(10 * U, c);
      },
      // The ship only moves on each tick of the clock.
      move(f) {
        const tick = Math.floor(f.held / .6);
        if (tick !== f.tick) {
          f.tick = tick;
          f.ghosts.push(f.x);
          if (f.ghosts.length > 4) f.ghosts.shift();
          f.stuck = f.goal;
        }
        f.x = f.stuck;
      },
      draw(f, c, e) {
        const size = copyShip(f, c, .8);
        f.ghosts.forEach((x, i) => pasteShip(size, x, f.y, .16 + i * .1));
        pasteShip(size, f.x, f.y, .75 * e);
        const r = 122 * U * (2 - e);
        ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU);
        stroke(11 * U, INK); stroke(6 * U, YELLOW);
        for (let i = 0; i < 12; i++) {
          const a = i * TAU / 12;
          ctx.beginPath();
          ctx.moveTo(f.x + Math.cos(a) * r * .84, f.y + Math.sin(a) * r * .84);
          ctx.lineTo(f.x + Math.cos(a) * r * .94, f.y + Math.sin(a) * r * .94);
          stroke(5 * U, PAPER);
        }
        for (const [a, len, w] of [[(f.tick || 0) * TAU / 12, .74, 6], [-(f.tick || 0) * TAU / 40 - 1, .46, 9]]) {
          ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + Math.sin(a) * r * len, f.y - Math.cos(a) * r * len);
          stroke((w + 5) * U, INK); stroke(w * U, PAPER);
        }
      } },

    { name: 'Event horizon', word: 'Stretched!', win: 'Collapsed!',
      cast(f, c, t) { swirl(f, c, t); },
      move(f, e) {
        const pull = e * (.9 + .1 * Math.sin(f.t * 5));
        f.x += (f.boss.x - f.x) * .05 * e;
        f.pose.y = -H * .13 * pull;
        f.pose.sx = 1 - .56 * pull;
        f.pose.sy = 1 + 2.1 * pull;
        f.pose.roll = Math.atan2(f.boss.x - f.x, H * .34) * -.8 * e + Math.sin(f.t * 9) * .05;
      },
      draw(f, c, e) { swirl(f, c, e); } },

    { name: 'Origami', word: 'Folded!', win: 'Unfolded!',
      cast(f, c, t) {
        for (let i = 0; i < 9; i++) {
          const a = i * TAU / 9 + t * 5, d = (1 - t) * 260 * U + 20 * U;
          const x = f.boss.x + (f.x - f.boss.x) * t + Math.cos(a) * d, y = f.boss.y + (f.y - f.boss.y) * t + Math.sin(a) * d * .6;
          ctx.save(); ctx.translate(x, y); ctx.rotate(a);
          shape([[-17 * U, -22 * U], [17 * U, -22 * U], [17 * U, 22 * U], [-17 * U, 22 * U]], i % 3 ? PAPER : c);
          ctx.restore();
        }
      },
      move(f, e) { f.pose.hide = e > .3; f.pose.y = Math.sin(f.t * 3) * 20 * U * e; },
      draw(f, c, e) {
        const s = 118 * U * (.4 + .6 * e);
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(Math.sin(f.t * 2.6) * .24 + clamp(f.v * .5, -.4, .4));
        ctx.globalAlpha = clamp(e * 2);
        const nose = [0, -s], keel = [0, s * .55];
        shape([nose, [-s, s * .5], [-s * .26, s * .4]], PAPER, 4);
        shape([nose, [s, s * .5], [s * .26, s * .4]], '#e6dabd', 4);
        shape([nose, [-s * .26, s * .4], keel], c, 4);
        shape([nose, [s * .26, s * .4], keel], '#6fae22', 4);
        // Newsprint on the wings.
        ctx.lineCap = 'butt';
        for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
          const y = s * (-.05 + i * .13), x = s * (.2 + i * .06);
          ctx.beginPath(); ctx.moveTo(side * x, y); ctx.lineTo(side * (x + s * (.14 + i * .07)), y + s * .06);
          stroke(4 * U, '#1f1a2e99');
        }
        ctx.restore();
      } },

    { name: 'Express lane', word: 'All aboard!', win: 'Derailed!',
      cast(f, c, t) { rails(f, c, t); },
      // The ship is carried off one side of the screen and back in on the other.
      move(f, e, dt) {
        const edge = 80 * U;
        f.ride = (f.ride || 0) + W * .62 * dt * e;
        const span = W + edge * 2;
        f.x = ((f.x0 + f.ride + edge) % span + span) % span - edge;
        f.pose.roll = -.2 * e;
        f.pose.y = Math.abs(Math.sin(f.t * 16)) * -7 * U * e;
      },
      draw(f, c, e) {
        rails(f, c, e);
        // A flat wagon under the ship, with speed lines behind it.
        const w = 150 * U, y = f.y + 48 * U;
        ctx.globalAlpha = e;
        for (let i = 0; i < 6; i++) {
          const ly = f.y - 50 * U + i * 20 * U, len = (90 + 110 * Math.abs(Math.sin(i * 4 + f.t * 9))) * U;
          ctx.beginPath(); ctx.moveTo(f.x - w - 16 * U, ly); ctx.lineTo(f.x - w - 16 * U - len, ly);
          stroke(5 * U, i % 2 ? c : PAPER);
        }
        shape([[f.x - w, y], [f.x + w, y], [f.x + w - 14 * U, y + 26 * U], [f.x - w + 14 * U, y + 26 * U]], '#198e91', 4);
        shape([[f.x + w, y - 6 * U], [f.x + w + 32 * U, y + 30 * U], [f.x + w - 14 * U, y + 30 * U]], '#ff4821', 4);
        for (const n of [-.62, -.2, .22, .64]) {
          ctx.save(); ctx.translate(f.x + n * w, y + 30 * U); ctx.rotate(f.t * 14);
          ctx.beginPath(); ctx.arc(0, 0, 14 * U, 0, TAU); ctx.fillStyle = YELLOW; ctx.fill(); stroke(4, INK);
          ctx.beginPath(); ctx.moveTo(-14 * U, 0); ctx.lineTo(14 * U, 0); stroke(3, INK);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      } },

    { name: 'Tractor beam', word: 'Caught!', win: 'Blinded!',
      cast(f, c, t) { cone(f, c, t); },
      move(f, e) {
        f.x += (f.boss.x - f.x) * .07 * e;
        f.pose.y = -H * .1 * e + Math.sin(f.t * 4) * 12 * U * e;
        f.pose.roll = Math.sin(f.t * 2.4) * .42 * e;
        f.pose.sx = f.pose.sy = 1 - .16 * e;
      },
      draw(f, c, e) {
        cone(f, c, 1);
        const w = 128 * U, h = 84 * U, y = f.y;
        ctx.globalAlpha = e;
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(f.x + sx * w, y + sy * (h - 30 * U)); ctx.lineTo(f.x + sx * w, y + sy * h); ctx.lineTo(f.x + sx * (w - 30 * U), y + sy * h);
          ctx.lineJoin = 'miter';
          stroke(9 * U, INK); stroke(5 * U, '#73faff');
        }
        const scan = y + Math.sin(f.t * 5) * h * .9;
        ctx.beginPath(); ctx.moveTo(f.x - w, scan); ctx.lineTo(f.x + w, scan); stroke(4 * U, '#73faff');
        const label = `Spaceship ${Math.min(99, Math.round(61 + f.held * 50))}%`;
        ctx.font = `700 ${Math.round(clamp(17 * U, 13, 18))}px ui-monospace, monospace`;
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const lw = ctx.measureText(label).width + 16;
        ctx.fillStyle = '#73faff'; ctx.fillRect(f.x - w - 3, y - h - 28, lw, 26);
        ctx.fillStyle = INK; ctx.fillText(label, f.x - w + 5, y - h - 14);
        ctx.globalAlpha = 1;
      } },

    { name: 'Deep freeze', copies: true, word: 'Frozen!', win: 'Ka-boom!',
      cast(f, c, t) {
        for (let i = 0; i < 26; i++) {
          const k = clamp(t * 1.5 - i / 52), wob = Math.sin(i * 7.3) * 90 * U * k;
          ctx.save();
          ctx.translate(f.boss.x + (f.x - f.boss.x) * k + wob, f.boss.y + (f.y - f.boss.y) * k);
          ctx.rotate(i + t * 6);
          const r = (6 + i % 4 * 4) * U;
          shape([[r, 0], [0, r * .5], [-r, 0], [0, -r * .5]], i % 2 ? '#d9f6ff' : c, 2);
          ctx.restore();
        }
      },
      // Locked in ice, the ship can only slide.
      move(f, e) { f.x += (f.iceX - f.x) * e; f.iceX += clamp(f.goal - f.iceX, -1.6, 1.6); f.pose.roll = .13 * e; },
      draw(f, c, e) {
        pasteShip(copyShip(f, '#9fe4ff', .62), f.x, f.y, .9 * e);
        const s = 150 * U * e;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(-.06);
        const block = [[-s * .92, -s * .34], [-s * .5, -s * .72], [s * .1, -s * .62], [s * .62, -s * .76], [s, -s * .22], [s * .9, s * .42], [s * .34, s * .66], [-s * .3, s * .58], [-s * .82, s * .5]];
        ctx.beginPath();
        block.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = '#a9e6ff66'; ctx.fill();
        ctx.lineJoin = 'round';
        stroke(8 * U, INK); stroke(4 * U, '#e9fbff');
        for (const [a, b, d] of [[1, 2, 7], [3, 4, 5]]) {
          ctx.globalAlpha = .4;
          shape([block[a], block[b], [block[d][0] * .3, block[d][1] * .1]], '#ffffff', 0);
        }
        ctx.globalAlpha = 1;
        for (const [x, len] of [[-.6, .42], [-.32, .24], [.05, .5], [.4, .3], [.68, .4]]) {
          shape([[s * (x - .08), s * .5], [s * (x + .08), s * .5], [s * x, s * (.5 + len)]], '#d9f6ff', 3);
        }
        // The first hit cracks the block.
        if (f.hp < HP) {
          ctx.beginPath();
          for (const line of [[[-.1, -.62], [.08, -.2], [-.16, .1], [.1, .6]], [[.08, -.2], [.5, -.06], [.94, .1]], [[-.16, .1], [-.5, .02], [-.86, .22]]]) {
            line.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
          }
          stroke(8 * U, INK); stroke(4 * U, '#ffffff');
        }
        ctx.restore();
      } }
  ];

  function swirl(f, c, e) {
    ctx.save();
    ctx.lineCap = 'round';
    const far = Math.hypot(f.x - f.boss.x, f.y - f.boss.y) + 90 * U, base = Math.atan2(f.y - f.boss.y, f.x - f.boss.x);
    for (let i = 0; i < 12; i++) {
      const phase = (f.t * .9 + i / 12) % 1, d = far * (1 - phase);
      const a = base + (i - 5.5) * .1 * (1 - phase) + phase * 1.1;
      ctx.beginPath();
      for (let j = 0; j < 7; j++) {
        const r = Math.max(4, d - j * 11 * U), b = a + j * .035;
        ctx[j ? 'lineTo' : 'moveTo'](f.boss.x + Math.cos(b) * r, f.boss.y + Math.sin(b) * r);
      }
      ctx.globalAlpha = e * Math.sin(phase * Math.PI);
      stroke(5 * U, i % 3 ? c : '#fffbe8');
    }
    ctx.restore();
  }

  function rails(f, c, e) {
    const y = f.y + 92 * U, end = -20 + (W + 40) * e, shift = (f.t * W * .1) % (54 * U);
    for (let x = -shift; x < end; x += 54 * U) shape([[x, y - 5 * U], [x + 20 * U, y - 5 * U], [x + 12 * U, y + 30 * U], [x - 10 * U, y + 30 * U]], '#4d3428', 2);
    for (const dy of [0, 21]) {
      ctx.beginPath(); ctx.moveTo(-20, y + dy * U); ctx.lineTo(end, y + dy * U);
      stroke(10 * U, INK); stroke(5 * U, c);
    }
  }

  function cone(f, c, t) {
    const top = f.boss.y, y = top + (f.y + 80 * U - top) * t, w = 150 * U * t;
    const x = f.boss.x + (f.x - f.boss.x) * t;
    const fill = ctx.createLinearGradient(0, top, 0, y);
    fill.addColorStop(0, '#73faffcc'); fill.addColorStop(1, '#73faff2e');
    ctx.beginPath();
    ctx.moveTo(f.boss.x - 22 * U, top); ctx.lineTo(f.boss.x + 22 * U, top); ctx.lineTo(x + w, y); ctx.lineTo(x - w, y); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    for (let i = 0; i < 5; i++) {
      const k = 1 - (f.t * .8 + i / 5) % 1;
      ctx.beginPath();
      ctx.ellipse(f.boss.x + (x - f.boss.x) * k, top + (y - top) * k, 22 * U + (w - 22 * U) * k, 13 * U * k + 2, 0, 0, TAU);
      stroke(3.5 * U, i % 2 ? c : '#d9ffff');
    }
  }

  /* ---------- fight ---------- */

  const restPose = () => ({ y: 0, sx: 1, sy: 1, roll: 0, hide: false });

  function start(st, view, done) {
    resize();
    bolts = [];
    fight = {
      st, view, done, attack: ATTACKS[st.idx], hp: HP, t: 0, k: 0, e: 0, held: 0, landed: false,
      x: Space.ship.x, y: Space.ship.y, v: 0, goal: W / 2, dx: 0, dy: 0, hit: 0,
      pose: restPose(), ghosts: [], lastFire: FIRE_MS, help: 0, over: 0,
      boss: { x: W / 2, y: H * .4, rx: 100, ry: 100 }
    };
    aim.down = false;
    aim.x = W / 2; aim.y = H * .4;
    keys.clear();
    hud.hidden = false;
    hud.style.setProperty('--acc', view.accent);
    $('.battle-name').textContent = 'Special attack: ' + fight.attack.name;
    $('.battle-hint').textContent = (touch ? 'Tap' : 'Click') + ' the boss to break free';
    paint();
    document.body.classList.add('fighting');
    Audio.attack(st.idx);
  }

  function paint() {
    $('.battle-hp i').style.transform = `scaleX(${Math.max(0, fight.hp / HP)})`;
  }

  function close() {
    if (!fight) return;
    hud.hidden = true;
    document.body.classList.remove('fighting');
    bolts = [];
    endedAt = performance.now();
  }

  function cancel() {
    close();
    fight = null;
  }

  function finish(won) {
    const f = fight;
    if (!f || f.over) return;
    if (!won) {
      const done = f.done;
      cancel();
      done(false);
      return;
    }
    close();
    f.over = 1;
    f.pose = restPose();
    const { x, y, rx } = f.boss;
    for (const [n, c] of [[34, f.view.accent], [22, PAPER], [18, YELLOW]]) burst(x, y, n, c, 1.9);
    if (f.landed) burst(f.x, f.y, 24, f.st.idx === 7 ? '#d9f6ff' : f.view.accent, 1.1);
    words = [{ text: f.attack.win, x, y, age: 0, size: clamp(rx * .5, 56, 130) }];
    Audio.impact();
    f.done(true);
  }

  function fire(tx, ty) {
    const f = fight;
    if (!f || f.over) return;
    f.side = -(f.side || 1);
    const x = clamp(f.x + f.side * 24 * U, 0, W), y = f.y - 26 * U;
    // A click level with the ship or behind it still fires forwards.
    const a = Math.atan2(Math.min(ty - y, -20), tx - x);
    bolts.push({ x, y, vx: Math.cos(a) * H * 1.5, vy: Math.sin(a) * H * 1.5, a });
    Audio.shot();
  }

  function burst(x, y, n, color, power) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = (.15 + Math.random()) * 420 * U * power;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (3 + Math.random() * 9) * U * Math.sqrt(power), color, age: 0, life: .35 + Math.random() * .5 * power, spin: a });
    }
    if (sparks.length > 260) sparks.splice(0, sparks.length - 260);
  }

  // Returns true on the frame the attack lands.
  function step(dt) {
    const f = fight;
    let landed = false;
    f.t += dt;
    f.k = Math.min(1, f.k + dt * 3);
    f.hit = Math.max(0, f.hit - dt * 6);

    const drive = (keys.has('ArrowRight') || keys.has('KeyD')) - (keys.has('ArrowLeft') || keys.has('KeyA'));
    if (drive) f.goal = f.x + drive * W * .16;
    f.goal = clamp(f.goal, 40 * U, W - 40 * U);
    const from = f.x;
    f.x += (f.goal - f.x) * (1 - Math.exp(-dt * 7));

    if (!f.landed && f.t >= CAST) {
      f.landed = landed = true;
      f.x0 = f.iceX = f.stuck = from;
      burst(f.x, f.y, 18, f.view.accent, 1);
      words.push({ text: f.attack.word, x: f.x, y: f.y - 150 * U, age: 0, size: clamp(62 * U, 34, 66) });
      Audio.hurt();
    }
    if (f.landed) {
      f.held += dt;
      f.e = Math.min(1, f.e + dt * 5);
      f.pose = restPose();
      f.attack.move(f, f.e, dt);
    }
    f.v = clamp((f.x - from) / Math.max(dt, .001) / W, -1, 1);
    f.dx = Math.sin(f.t * .9) * W * .13 * f.k;
    f.dy = Math.sin(f.t * 1.7) * H * .025 * f.k;

    f.lastFire += dt * 1000;
    if ((aim.down || keys.has('Space')) && f.lastFire >= FIRE_MS) {
      f.lastFire = 0;
      if (aim.down) fire(aim.x, aim.y); else fire(f.boss.x, f.boss.y);
    }
    if (f.t > HELP_AFTER && (f.help += dt) > .4) {
      f.help = 0;
      fire(f.boss.x, f.boss.y);
    }

    for (const b of bolts) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (((b.x - f.boss.x) / f.boss.rx) ** 2 + ((b.y - f.boss.y) / f.boss.ry) ** 2 < 1) {
        b.dead = true;
        f.hp--;
        f.hit = 1;
        burst(b.x, b.y, 9, f.view.accent, .8);
        Audio.hit();
        paint();
      }
      if (b.y < -40 || b.x < -40 || b.x > W + 40) b.dead = true;
    }
    bolts = bolts.filter(b => !b.dead);
    if (f.hp <= 0) finish(true);
    return landed;
  }

  function drawFight(f) {
    const c = f.view.accent;
    if (!f.landed) f.attack.cast(f, c, clamp(f.t / CAST));
    else f.attack.draw(f, c, f.e);
    for (const b of bolts) {
      ctx.save();
      ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(U, U);
      shape([[-16, 5], [-34 - Math.random() * 14, 0], [-16, -5]], '#ff8a2b', 2);
      shape([[-16, 6], [8, 6], [20, 0], [8, -6], [-16, -6]], PAPER, 2.5);
      shape([[8, 6], [20, 0], [8, -6]], '#ff4b3e', 2);
      ctx.restore();
    }
    if (touch) return;
    ctx.beginPath(); ctx.arc(aim.x, aim.y, 15, 0, TAU); stroke(2.5, PAPER);
    for (let i = 0; i < 4; i++) {
      const x = Math.cos(i * TAU / 4), y = Math.sin(i * TAU / 4);
      ctx.beginPath(); ctx.moveTo(aim.x + x * 10, aim.y + y * 10); ctx.lineTo(aim.x + x * 23, aim.y + y * 23); stroke(2.5, PAPER);
    }
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    const f = fight;
    if (f) {
      f.y = Space.ship.y;
      if (f.view.boss && !f.over) f.boss = f.view.boss;
      if (!f.over) drawFight(f);
      else {
        const t = clamp(1 - f.k);
        for (const [size, width, color] of [[1, 46, f.view.accent], [.72, 26, PAPER], [.45, 16, YELLOW]]) {
          ctx.beginPath();
          ctx.arc(f.boss.x, f.boss.y, Math.sqrt(t) * H * .75 * size, 0, TAU);
          stroke(width * U * (1 - t) ** 1.5, color);
        }
      }
    }
    for (const s of sparks) {
      s.age += dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      const r = s.r * clamp(1 - s.age / s.life);
      if (r <= 0) continue;
      ctx.save();
      ctx.translate(s.x, s.y); ctx.rotate(s.spin + s.age * 5);
      shape([[r, 0], [-r * .7, r * .8], [-r * .5, -r * .9]], s.color, 1.5);
      ctx.restore();
    }
    sparks = sparks.filter(s => s.age < s.life);
    for (const w of words) {
      w.age += dt;
      const pop = 1 + .5 * Math.max(0, 1 - w.age * 6);
      ctx.save();
      ctx.globalAlpha = clamp((1.15 - w.age) * 4);
      ctx.font = `${Math.round(w.size)}px Bangers, Impact, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const half = ctx.measureText(w.text).width / 2 + 12;
      ctx.translate(clamp(w.x, half, Math.max(half, W - half)), w.y); ctx.rotate(-.07); ctx.scale(pop, pop);
      ctx.lineJoin = 'round'; ctx.lineWidth = w.size * .16; ctx.strokeStyle = INK;
      ctx.strokeText(w.text, 0, 0); ctx.fillStyle = YELLOW; ctx.fillText(w.text, 0, 0);
      ctx.restore();
    }
    words = words.filter(w => w.age < 1.15);
  }

  /* ---------- controls ---------- */

  const busy = () => !!fight && !fight.over;
  const onControl = e => e.target.closest?.('a, button, input, summary, dialog');
  function track(e) { aim.x = e.clientX; aim.y = e.clientY; if (fight) fight.goal = e.clientX; }

  addEventListener('pointermove', e => { if (busy() && (e.pointerType === 'mouse' || aim.down)) track(e); }, { passive: true });
  addEventListener('pointerdown', e => {
    if (!busy() || e.button !== 0 || onControl(e)) return;
    track(e);
    aim.down = true;
    if (fight.lastFire >= FIRE_MS * .5) { fight.lastFire = 0; fire(aim.x, aim.y); }
  });
  for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, () => { aim.down = false; if (type === 'blur') keys.clear(); });
  addEventListener('contextmenu', e => { if (busy() && touch) e.preventDefault(); });
  addEventListener('keydown', e => {
    if (!busy() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape') return finish(false);
    if (!['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space'].includes(e.code)) return;
    if (e.code === 'Space' && e.target.closest?.('button, input, summary')) return;
    e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', e => keys.delete(e.code));

  let idle = true;
  const seconds = ms => Math.min(.04, ms / 1000);
  window.VMBattle = {
    get active() { return busy(); },
    get stage() { return fight?.st; },
    get view() { return fight; },
    // The click that ends a fight must not also launch a free-flight missile.
    get justEnded() { return performance.now() - endedAt < 500; },
    start, cancel,
    update(ms) {
      if (busy()) return step(seconds(ms));
      if (fight && (fight.k -= seconds(ms) * 1.4) <= 0) fight = null;
      return false;
    },
    // Runs after the 3D scene, while its canvas can still be copied.
    draw(ms) {
      if (fight || sparks.length || words.length) { draw(seconds(ms)); idle = false; }
      else if (!idle) { ctx.clearRect(0, 0, W, H); idle = true; }
    }
  };
})();
