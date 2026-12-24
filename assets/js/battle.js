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

  // The 3D renderer reads the poses below. Input, damage and timing live here.
  const ATTACKS = [
    { name: 'Refraction', word: 'Split!', win: 'Shattered!',
      move(f, e) { f.pose.roll = Math.sin(f.t * 5) * .12 * e; }
    },
    { name: 'Stinger shock', word: 'Zapped!', win: 'Grounded!',
      move(f, e) { f.pose.roll = f.held * 9 * e; f.pose.y = Math.sin(f.t * 31) * 7 * U * e; }
    },
    { name: 'Time stop', word: 'Frozen in time!', win: 'Time’s up!',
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
      }
    },
    { name: 'Event horizon', word: 'Stretched!', win: 'Collapsed!',
      move(f, e) {
        const pull = e * (.9 + .1 * Math.sin(f.t * 5));
        f.x += (f.boss.x - f.x) * .05 * e;
        f.pose.y = -H * .13 * pull;
        f.pose.sx = 1 - .56 * pull;
        f.pose.sy = 1 + 2.1 * pull;
        f.pose.roll = Math.atan2(f.boss.x - f.x, H * .34) * -.8 * e + Math.sin(f.t * 9) * .05;
      }
    },
    { name: 'Origami', word: 'Folded!', win: 'Unfolded!',
      move(f, e) { f.pose.hide = e > .3; f.pose.y = Math.sin(f.t * 3) * 20 * U * e; }
    },
    { name: 'Express lane', word: 'All aboard!', win: 'Derailed!',
      // The ship is carried off one side of the screen and back in on the other.
      move(f, e, dt) {
        const edge = 80 * U;
        f.ride = (f.ride || 0) + W * .62 * dt * e;
        const span = W + edge * 2;
        f.x = ((f.x0 + f.ride + edge) % span + span) % span - edge;
        f.pose.roll = -.2 * e;
        f.pose.y = Math.abs(Math.sin(f.t * 16)) * -7 * U * e;
      }
    },
    { name: 'Tractor beam', word: 'Caught!', win: 'Blinded!',
      move(f, e) {
        f.x += (f.boss.x - f.x) * .07 * e;
        f.pose.y = -H * .1 * e + Math.sin(f.t * 4) * 12 * U * e;
        f.pose.roll = Math.sin(f.t * 2.4) * .42 * e;
        f.pose.sx = f.pose.sy = 1 - .16 * e;
      }
    },
    { name: 'Deep freeze', word: 'Frozen!', win: 'Ka-boom!',
      // Locked in ice, the ship can only slide.
      move(f, e) { f.x += (f.iceX - f.x) * e; f.iceX += clamp(f.goal - f.iceX, -1.6, 1.6); f.pose.roll = .13 * e; }
    }
  ];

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

  function stroke(width, color) { ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); }

  // Keep the reticle, detection label and lettering crisp above the 3D scene.
  function drawFight(f) {
    if (f.st.idx === 6 && f.landed) {
      const w = 128 * U, h = 84 * U, y = f.y;
      ctx.globalAlpha = f.e;
      const label = `Spaceship ${Math.min(99, Math.round(61 + f.held * 50))}%`;
      ctx.font = `700 ${Math.round(clamp(17 * U, 13, 18))}px ui-monospace, monospace`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const lw = ctx.measureText(label).width + 16;
      ctx.fillStyle = '#73faff'; ctx.fillRect(f.x - w - 3, y - h - 28, lw, 26);
      ctx.fillStyle = INK; ctx.fillText(label, f.x - w + 5, y - h - 14);
      ctx.globalAlpha = 1;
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
    }
    for (const s of sparks) {
      s.age += dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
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
    get effects() {
      if (!fight && !sparks.length) return null;
      return { bolts, sparks, unit: U, charge: fight ? clamp(fight.t / CAST) : 0 };
    },
    // The click that ends a fight must not also launch a free-flight missile.
    get justEnded() { return performance.now() - endedAt < 500; },
    start, cancel,
    update(ms) {
      if (busy()) return step(seconds(ms));
      if (fight && (fight.k -= seconds(ms) * 1.4) <= 0) fight = null;
      return false;
    },
    draw(ms) {
      if (fight || sparks.length || words.length) { draw(seconds(ms)); idle = false; }
      else if (!idle) { ctx.clearRect(0, 0, W, H); idle = true; }
    }
  };
})();
