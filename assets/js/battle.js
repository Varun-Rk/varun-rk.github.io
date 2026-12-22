// A short fight before each mission. The boss attacks in its own way; the visitor dodges and
// shoots. Nobody can lose: an empty shield only reboots, and help arrives if a fight drags on.
(() => {
  'use strict';
  const Space = window.VMSpace, Audio = window.VMAudio;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !Space?.prism) return;

  const TAU = Math.PI * 2, INK = '#0e0a16', PAPER = '#fbf1dc';
  const HP = 2, SHIELD = 3, FIRE_MS = 280, HELP_AFTER = 5;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const touch = matchMedia('(pointer: coarse)').matches;

  const canvas = document.createElement('canvas');
  canvas.id = 'battle';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const hud = document.createElement('section');
  hud.className = 'battle-hud';
  hud.hidden = true;
  hud.setAttribute('aria-label', 'Encounter');
  hud.innerHTML = `
    <p class="battle-name"></p>
    <div class="battle-hp"><i></i></div>
    <p class="battle-hint"></p>
    <div class="battle-foot">
      <p class="battle-shield"><span>Shield</span><i></i><i></i><i></i></p>
    </div>`;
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
  let bolts = [], shots = [], hazards = [], sparks = [], words = [];
  let endedAt = -1e9;
  const aim = { x: 0, y: 0, down: false };
  const keys = new Set();

  /* ---------- attacks ---------- */

  const shoot = (x, y, angle, speed, r, kind, extra) =>
    shots.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: r * U, kind, age: 0, spin: Math.random() * 6, ...extra });
  const toShip = f => Math.atan2(f.y - f.boss.y, f.x - f.boss.x);

  const ATTACKS = [
    { name: 'Refraction', every: 1.7, go(f) {
      for (let i = -2; i <= 2; i++) shoot(f.boss.x, f.boss.y, toShip(f) + i * .2, H * .5, 17, 'shard');
    } },
    { name: 'Stinger swarm', every: 2.1, go(f) {
      for (let i = -1; i <= 1; i++) shoot(f.boss.x + i * f.boss.rx * .6, f.boss.y, Math.PI / 2 - i * 1.1, H * .44, 16, 'dart', {
        steer(b, dt) {
          if (b.y > f.y - 60 * U) return;
          const a = Math.atan2(b.vy, b.vx), want = Math.atan2(f.y - b.y, f.x - b.x);
          const turn = Math.atan2(Math.sin(want - a), Math.cos(want - a));
          const next = a + clamp(turn, -1.7 * dt, 1.7 * dt), v = Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(next) * v; b.vy = Math.sin(next) * v;
        }
      });
    } },
    { name: 'Time stop', every: 2.5, go(f) {
      for (let i = 0; i < 8; i++) shoot(f.boss.x, f.boss.y, Math.PI * (.06 + .88 * i / 7), H * .36, 14, 'sand', {
        steer(b, dt) {
          b.frozen = b.age > .65 && b.age < 1.25 + i * .07;
          if (b.frozen) { b.x -= b.vx * dt; b.y -= b.vy * dt; }
          else if (b.age >= 1.25 && !b.loose) {
            b.loose = true;
            const a = Math.atan2(f.y - b.y, f.x - b.x) + (i % 2 ? .16 : -.1);
            b.vx = Math.cos(a) * H * .72; b.vy = Math.sin(a) * H * .72;
          }
        }
      });
    } },
    { name: 'Event horizon', every: 2, pull: .34, go(f) {
      for (let i = 0; i < 5; i++) {
        let a = i * TAU / 5 + f.t, d = f.boss.ry * .5;
        shoot(f.boss.x, f.boss.y, 0, 0, 17, 'rock', {
          steer(b, dt) {
            a += 1.7 * dt; d += H * .2 * dt;
            b.x = f.boss.x + Math.cos(a) * d * 1.25; b.y = f.boss.y + Math.sin(a) * d;
          }
        });
      }
    } },
    { name: 'Paper cuts', every: 2.2, go(f) {
      for (let i = 0; i < 7; i++) {
        const x = f.boss.x + (i - 3) * W * .09;
        shoot(x, f.boss.y - i % 3 * 34 * U, Math.PI / 2, H * .34, 17, 'plane', {
          steer(b) { b.vx = Math.cos(b.age * 3.4 + i) * W * .13; }
        });
      }
    } },
    { name: 'Express lane', every: 2, go(f) {
      const lane = W / 7, mine = clamp(Math.floor(f.x / lane), 0, 6);
      const other = (mine + 2 + Math.floor(Math.random() * 4)) % 7;
      for (const n of [mine, other]) hazards.push({ kind: 'lane', x: (n + .5) * lane, w: lane * .82, age: 0, warn: .95, life: 1.5 });
    } },
    { name: 'Tracking beam', every: 2, go(f) {
      hazards.push({ kind: 'beam', w: 30 * U, age: 0, warn: 1.15, lock: .8, life: 1.55, tx: f.x, ty: f.y });
    } },
    { name: 'Ring shock', every: 2.1, go(f) {
      const x = clamp(f.x + (Math.random() < .5 ? -1 : 1) * W * .15, W * .16, W * .84);
      hazards.push({ kind: 'ring', x: f.boss.x, y: f.boss.y, gap: Math.atan2(f.y - f.boss.y, x - f.boss.x), age: 0, life: 2.4 });
      for (const i of [-1, 1]) shoot(f.boss.x + i * f.boss.rx * .7, f.boss.y, Math.PI / 2 - i * .3, H * .4, 15, 'shard');
    } }
  ];

  /* ---------- fight ---------- */

  const HULL = 34;

  function start(st, view, done) {
    resize();
    bolts = []; shots = []; hazards = [];
    fight = {
      st, view, done, attack: ATTACKS[st.idx], hp: HP, shield: SHIELD, t: 0, next: .1, k: 0,
      x: Space.ship.x, y: Space.ship.y, v: 0, goal: W / 2, dx: 0, dy: 0, hit: 0,
      safe: 0, reboot: 0, lastFire: FIRE_MS, help: 0, over: 0,
      boss: { x: W / 2, y: H * .4, rx: 100, ry: 100 }
    };
    aim.down = false;
    aim.x = W / 2; aim.y = H * .4;
    keys.clear();
    hud.hidden = false;
    hud.style.setProperty('--acc', view.accent);
    $('.battle-name').textContent = 'Special attack: ' + fight.attack.name;
    $('.battle-hint').textContent = touch ? 'Tap to move and fire' : 'Move to dodge. Click to fire.';
    paint();
    document.body.classList.add('fighting');
    Audio.reload();
  }

  function paint() {
    $('.battle-hp i').style.transform = `scaleX(${Math.max(0, fight.hp / HP)})`;
    hud.querySelectorAll('.battle-shield i').forEach((pip, i) => pip.classList.toggle('lost', i >= fight.shield));
  }

  function close() {
    if (!fight) return;
    hud.hidden = true;
    document.body.classList.remove('fighting');
    shots = []; hazards = []; bolts = [];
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
    for (const b of shots) burst(b.x, b.y, 5, f.view.accent, .5);
    close();
    f.over = .001;
    const { x, y, rx } = f.boss;
    for (const [n, c] of [[34, f.view.accent], [22, PAPER], [18, '#ffd23f']]) burst(x, y, n, c, 1.9);
    words.push({ text: ['Shattered!', 'Grounded!', 'Time’s up!', 'Collapsed!', 'Shredded!', 'Derailed!', 'Blinded!', 'Ka-boom!'][f.st.idx], x, y, age: 0, size: clamp(rx * .5, 56, 130) });
    Audio.impact();
    f.done(true);
  }

  function hurt() {
    const f = fight;
    if (f.safe > 0 || f.reboot > 0) return 0;
    f.shield--;
    f.safe = 1;
    burst(f.x, f.y, 12, '#73faff', .9);
    Audio.hurt();
    if (f.shield <= 0) {
      f.reboot = 1.5;
      words.push({ text: 'Shield rebooting', x: f.x, y: f.y - 90 * U, age: 0, size: 30 * U + 8 });
    }
    paint();
    return 1;
  }

  function fire(tx, ty) {
    const f = fight;
    if (!f || f.over || f.reboot > 0) return;
    f.side = -(f.side || 1);
    const x = f.x + f.side * 24 * U, y = f.y - 26 * U;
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

  function step(dt) {
    const f = fight;
    let shake = 0;
    f.t += dt;
    f.k = Math.min(1, f.k + dt * 2);
    f.hit = Math.max(0, f.hit - dt * 6);
    f.safe -= dt;
    if (f.reboot > 0 && (f.reboot -= dt) <= 0) { f.shield = SHIELD; paint(); }

    const drive = (keys.has('ArrowRight') || keys.has('KeyD')) - (keys.has('ArrowLeft') || keys.has('KeyA'));
    if (drive) f.goal = f.x + drive * W * .16;
    f.goal = clamp(f.goal, 40 * U, W - 40 * U);
    const from = f.x;
    f.x += (f.goal - f.x) * (1 - Math.exp(-dt * 7));
    if (f.attack.pull) f.x += (f.boss.x - f.x) * f.attack.pull * dt * (1 + Math.sin(f.t * 2.4));
    f.v = (f.x - from) / Math.max(dt, .001) / W;
    f.y = Space.ship.y;
    if (f.view.boss) f.boss = f.view.boss;
    f.dx = Math.sin(f.t * .9) * W * .13 * f.k;
    f.dy = Math.sin(f.t * 1.7) * H * .025 * f.k;

    f.lastFire += dt * 1000;
    if ((aim.down || keys.has('Space')) && f.lastFire >= FIRE_MS) {
      f.lastFire = 0;
      if (aim.down) fire(aim.x, aim.y); else fire(f.boss.x, f.boss.y);
    }
    if (f.t > HELP_AFTER && (f.help += dt) > .3) {
      f.help = 0;
      fire(f.boss.x, f.boss.y);
    }

    if (f.t >= f.next) {
      f.next = f.t + f.attack.every;
      f.attack.go(f);
      Audio.attack(f.st.idx);
    }

    for (const b of bolts) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      const target = shots.find(s => !s.dead && Math.hypot(s.x - b.x, s.y - b.y) < s.r + 13 * U);
      if (target) {
        target.dead = true;
        burst(target.x, target.y, 7, f.view.accent, .6);
        Audio.hit();
      }
      if (((b.x - f.boss.x) / f.boss.rx) ** 2 + ((b.y - f.boss.y) / f.boss.ry) ** 2 < 1) {
        b.dead = true;
        f.hp--;
        f.hit = 1;
        burst(b.x, b.y, 6, f.view.accent, .7);
        Audio.hit();
        paint();
      }
      if (b.y < -40 || b.x < -40 || b.x > W + 40) b.dead = true;
    }
    for (const s of shots) {
      s.age += dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.steer?.(s, dt);
      if (!s.dead && Math.hypot(s.x - f.x, s.y - f.y) < s.r + HULL * U) { s.dead = true; shake += hurt(); }
      if (s.y > H + 60 || s.x < -W * .4 || s.x > W * 1.4 || s.y < -H * .4 || s.age > 7) s.dead = true;
    }
    for (const z of hazards) {
      z.age += dt;
      if (z.kind === 'beam' && z.age < z.lock) { z.tx = f.x; z.ty = f.y; }
      if (strikes(z, f)) shake += hurt();
    }
    bolts = bolts.filter(b => !b.dead);
    shots = shots.filter(s => !s.dead);
    hazards = hazards.filter(z => z.age < z.life);
    if (f.hp <= 0) { finish(true); shake = 1; }
    return shake;
  }

  const ringRadius = z => z.age * H * .4;
  const GAP = .34;
  function strikes(z, f) {
    if (z.kind === 'lane') return z.age > z.warn && z.age < z.life - .1 && Math.abs(f.x - z.x) < z.w / 2;
    if (z.kind === 'beam') {
      if (z.age < z.warn || z.age > z.life - .1) return false;
      const dx = z.tx - f.boss.x, dy = z.ty - f.boss.y;
      return Math.abs(dx * (f.y - f.boss.y) - dy * (f.x - f.boss.x)) / Math.hypot(dx, dy) < z.w + HULL * U * .6;
    }
    const d = Math.hypot(f.x - z.x, f.y - z.y), a = Math.atan2(f.y - z.y, f.x - z.x) - z.gap;
    return Math.abs(d - ringRadius(z)) < 16 * U && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > GAP;
  }

  /* ---------- drawing ---------- */

  function shape(points, fill, width = 3) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.stroke();
  }

  const LOOKS = {
    shard(r, c) { shape([[r * 1.5, 0], [0, r * .62], [-r * 1.2, 0], [0, -r * .62]], c); shape([[r * 1.5, 0], [0, -r * .62], [-r * 1.2, 0]], PAPER, 1); },
    dart(r, c) { shape([[r * 1.6, 0], [-r, r * .75], [-r * .4, 0], [-r, -r * .75]], c); shape([[r * 1.6, 0], [r * .3, r * .3], [r * .3, -r * .3]], '#ffbb3c', 1.5); },
    plane(r, c) { shape([[r * 1.5, 0], [-r * 1.1, r], [-r * .6, 0]], PAPER); shape([[r * 1.5, 0], [-r * 1.1, -r], [-r * .6, 0]], c); },
    rock(r) { shape([[r, 0], [r * .5, r * .9], [-r * .5, r * .75], [-r, 0], [-r * .4, -r * .9], [r * .7, -r * .7]], '#8d5b35'); shape([[r * .5, -r * .2], [0, r * .2], [-r * .3, -r * .4]], '#ffb339', 1); },
    sand(r, c, s) {
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
      ctx.fillStyle = s.frozen ? PAPER : '#ffb339'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      if (s.frozen) { ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, TAU); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke(); }
    }
  };

  function drawHazard(z, f, c) {
    const live = z.warn && z.age >= z.warn;
    ctx.save();
    if (z.kind === 'lane') {
      const x = z.x - z.w / 2;
      ctx.globalAlpha = live ? 1 : .16 + .16 * (Math.sin(z.age * 26) > 0);
      ctx.fillStyle = c;
      if (!live) {
        ctx.fillRect(x, 0, z.w, H);
        ctx.globalAlpha = .9;
        ctx.fillRect(x, 0, 3, H); ctx.fillRect(x + z.w - 3, 0, 3, H);
      } else {
        const car = H * .42, y = -car * 2 + (z.age - z.warn) / (z.life - z.warn) * (H + car * 3);
        for (let i = 0; i < 2; i++) {
          const top = y - i * (car + 10);
          ctx.fillStyle = i ? '#198e91' : PAPER;
          ctx.fillRect(x, top, z.w, car);
          ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeRect(x, top, z.w, car);
          ctx.fillStyle = '#ffb339';
          for (let j = 0; j < 4; j++) ctx.fillRect(x + z.w * .22, top + car * (.12 + j * .21), z.w * .56, car * .1);
          if (!i) { ctx.fillStyle = '#ff4821'; ctx.fillRect(x, top + car - 18, z.w, 18); }
        }
      }
    } else if (z.kind === 'beam') {
      const dx = z.tx - f.boss.x, dy = z.ty - f.boss.y, far = (H * 1.4) / Math.max(60, Math.hypot(dx, dy));
      ctx.beginPath();
      ctx.moveTo(f.boss.x, f.boss.y);
      ctx.lineTo(f.boss.x + dx * far, f.boss.y + dy * far);
      if (live) {
        const fade = clamp((z.life - z.age) / .15);
        for (const [w, col] of [[2.4, INK], [2, c], [.9, '#fffbe8']]) { ctx.lineWidth = z.w * w * fade; ctx.strokeStyle = col; ctx.stroke(); }
      } else {
        const locked = z.age >= z.lock;
        ctx.setLineDash(locked ? [] : [10, 12]);
        ctx.lineWidth = locked ? 5 : 2.5; ctx.strokeStyle = c; ctx.stroke();
        ctx.setLineDash([]);
        const r = (locked ? 40 : 40 + 60 * (1 - z.age / z.lock)) * U;
        ctx.lineWidth = 4;
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(z.tx, z.ty, r, i * TAU / 4 + .3, (i + 1) * TAU / 4 - .3); ctx.stroke(); }
      }
    } else {
      const r = ringRadius(z);
      ctx.beginPath();
      ctx.arc(z.x, z.y, r, z.gap + GAP, z.gap - GAP + TAU);
      ctx.lineCap = 'round';
      for (const [w, col] of [[26, INK], [19, c], [6, PAPER]]) { ctx.lineWidth = w * U; ctx.strokeStyle = col; ctx.stroke(); }
    }
    ctx.restore();
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    const f = fight;
    if (f && !f.over) {
      const c = f.view.accent;
      for (const z of hazards) drawHazard(z, f, c);
      for (const s of shots) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.kind === 'rock' ? s.spin + s.age * 3 : Math.atan2(s.vy, s.vx));
        LOOKS[s.kind](s.r, c, s);
        ctx.restore();
      }
      for (const b of bolts) {
        ctx.save();
        ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(U, U);
        shape([[-16, 5], [-34 - Math.random() * 14, 0], [-16, -5]], '#ff8a2b', 2);
        shape([[-16, 6], [8, 6], [20, 0], [8, -6], [-16, -6]], PAPER, 2.5);
        shape([[8, 6], [20, 0], [8, -6]], '#ff4b3e', 2);
        ctx.restore();
      }
      if (f.safe > 0 || f.reboot > 0) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, 74 * U, 0, TAU);
        ctx.globalAlpha = f.reboot > 0 ? .35 + .35 * Math.sin(f.t * 22) : clamp(f.safe);
        ctx.lineWidth = 5; ctx.strokeStyle = f.reboot > 0 ? '#ff4b3e' : '#73faff'; ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (!touch) {
        ctx.lineWidth = 2.5; ctx.strokeStyle = PAPER;
        ctx.beginPath(); ctx.arc(aim.x, aim.y, 15, 0, TAU); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const x = Math.cos(i * TAU / 4), y = Math.sin(i * TAU / 4);
          ctx.beginPath(); ctx.moveTo(aim.x + x * 10, aim.y + y * 10); ctx.lineTo(aim.x + x * 23, aim.y + y * 23); ctx.stroke();
        }
      }
    }
    if (f?.over) {
      const t = clamp(1 - f.k);
      for (const [size, width, color] of [[1, 46, f.view.accent], [.72, 26, PAPER], [.45, 16, '#ffd23f']]) {
        ctx.beginPath();
        ctx.arc(f.boss.x, f.boss.y, Math.sqrt(t) * H * .75 * size, 0, TAU);
        ctx.lineWidth = width * U * (1 - t) ** 1.5; ctx.strokeStyle = color; ctx.stroke();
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
      ctx.strokeText(w.text, 0, 0); ctx.fillStyle = '#ffd23f'; ctx.fillText(w.text, 0, 0);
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
  window.VMBattle = {
    get active() { return busy(); },
    get stage() { return fight?.st; },
    // The click that ends a fight must not also launch a free-flight missile.
    get justEnded() { return performance.now() - endedAt < 500; },
    start, cancel,
    // Returns how hard the screen should shake this frame.
    update(ms) {
      const dt = Math.min(.04, ms / 1000);
      let shake = 0;
      if (busy()) shake = step(dt);
      else if (fight) {
        fight.k -= dt * 1.4;
        if (fight.k <= 0) fight = null;
      }
      if (fight || sparks.length || words.length) { draw(dt); idle = false; }
      else if (!idle) { ctx.clearRect(0, 0, W, H); idle = true; }
      return shake;
    },
    get view() { return fight; }
  };
})();
