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
  const RELEASE = 1.95; // seconds into a grab when the ship is thrown
  // Seconds into each swallow when the ship starts to fall, vanishes, is thrown out and steadies.
  const FALL = .9, GONE = 1.4, SPIT = 1.7, STEADY = 2.3, SWALLOW = 2.8;
  const COLLAPSE = .55;
  const SPEARS = 7, SPEAR_GAP = .13;
  const GUESSES = ['Forklift', 'Shopping cart', 'Pigeon'];
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const ease = v => (v = clamp(v), v * v * (3 - 2 * v));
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
    // Shots and words are drawn here, so keep them sharper than the backdrop.
    const dpr = Math.max(.75, window.VMQuality.ratio(W, H, window.VMQuality.hd ? 2.2e6 : 5e6));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  addEventListener('resize', resize);
  window.VMQuality.onChange(resize);

  let fight = null;
  let bolts = [], sparks = [], words = [], booms = [];
  let endedAt = -1e9;
  const aim = { x: 0, y: 0, down: false, seen: false, onControl: false };
  const keys = new Set();

  // The 3D renderer reads the poses below. Input, damage and timing live here.
  const ATTACKS = [
    { name: 'Refraction', word: 'Split!', win: 'Shattered!',
      // White light crosses to a floating prism, which throws a rainbow over the ship from alternate sides.
      lead(f) {
        const EVERY = 2, RUN = 1.7, HIT = RUN * .34;
        const at = f.landed ? f.held + HIT : HIT * clamp(f.t / CAST), n = Math.floor(at / EVERY);
        if (f.ray?.n !== n) {
          f.ray = { n, side: f.x < W * .3 ? 1 : f.x > W * .7 ? -1 : n % 2 ? -1 : 1 };
          if (n) Audio.refract();
        }
        f.ray.u = (at - n * EVERY) / RUN;
      },
      move(f, e, dt) {
        const { u, side } = f.ray, wash = clamp((u - .3) / .05) * clamp((.95 - u) / .25);
        f.ray.wash = wash * e;
        f.x = clamp(f.x - side * W * .22 * wash * dt, 60 * U, W - 60 * U);
        f.pose.roll = -side * .3 * wash + Math.sin(f.t * 41) * .05 * wash;
        f.pose.y = Math.sin(f.t * 53) * 5 * U * wash;
      }
    },
    { name: 'Stinger shock', word: 'Zapped!', win: 'Grounded!',
      // The tail coils over one wing, then stabs down. Each sting spins the ship once.
      lead(f) {
        const EVERY = 1.9, RUN = 1.6, HIT = RUN * .32;
        const at = f.landed ? f.held + HIT : HIT * clamp(f.t / CAST), n = Math.floor(at / EVERY);
        if (f.whip?.n !== n) {
          f.whip = { n, side: n % 2 ? -1 : 1 };
          if (n) Audio.sting();
        }
        f.whip.u = (at - n * EVERY) / RUN;
      },
      move(f, e) {
        const { u, side } = f.whip, spin = clamp((u - .32) / .42);
        f.whip.shock = clamp((u - .3) / .03) * clamp((.78 - u) / .2) * e;
        f.pose.roll = -side * TAU * (1 - (1 - spin) ** 3);
        f.pose.y = Math.sin(f.t * 31) * 7 * U * f.whip.shock + H * .035 * Math.sin(spin * Math.PI);
      }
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
    { name: 'Event horizon', word: 'Stretched!', wordY: 95, win: 'Collapsed!',
      // Drags the ship in, swallows it, then spits it out on alternate sides.
      bends: true, collapse: COLLAPSE,
      lead(f, dt) {
        const h = f.hole ??= { t: 0, side: 1 };
        h.t += dt;
        // The winning hit makes it let go of the ship before it caves in.
        if (f.dying && !h.freed) {
          h.freed = true;
          if (h.t < SPIT) spit(f, h.t < FALL ? 1 : .4);
        }
        if (h.t >= SWALLOW) {
          if (f.dying) h.t = SWALLOW;
          else {
            f.hole = { t: h.t - SWALLOW, side: -h.side };
            Audio.swallow();
          }
        }
        const now = f.hole, { t, freed } = now;
        now.crush = f.dying ? 1 - f.dying / COLLAPSE : 0;
        now.heat = f.dying ? 1 : t < GONE ? .75 * ease((t - .1) / .8) + .25 * clamp((t - FALL) / (GONE - FALL)) : 1 - ease((t - SPIT) / .8);
        now.shut = freed ? 0 : ease((t - GONE + .12) / .2) * (1 - ease((t - SPIT) / .2));
        now.blast = freed || t < SPIT ? 0 : clamp(1 - (t - SPIT) / .6) ** 2;
      },
      move(f, e, dt) {
        const h = f.hole, { t, side } = h, { x: bx, y: by } = f.boss, reach = H * .16;
        if (t < FALL) {
          const pull = ease((t - .2) / .7);
          f.x += (bx - f.x) * (1 - Math.exp(-dt * 14 * pull));
          Object.assign(f.pose, {
            y: -reach * pull + Math.sin(f.t * 47) * 4 * U * pull,
            sx: 1 - .2 * pull, sy: 1 + .4 * pull, grip: pull, burn: 1.6 * pull,
            roll: Math.atan2(bx - f.x, Math.max(1, f.base - reach - by)) * pull + Math.sin(f.t * 39) * .04 * pull
          });
          return .12 * pull;
        }
        if (t < SPIT) {
          const from = h.from ??= { x: f.x - bx, y: f.base - reach - by };
          const u = clamp((t - FALL) / (GONE - FALL)), fall = u * u, thin = ease(u * 2);
          const swirl = side * 4.4 * fall, c = Math.cos(swirl), s = Math.sin(swirl);
          f.x = bx + (from.x * c - from.y * s) * (1 - fall);
          Object.assign(f.pose, {
            y: by + (from.x * s + from.y * c) * (1 - fall) - f.base,
            sx: (.8 - .45 * thin) * (1 - .8 * fall), sy: (1.4 + 1.5 * thin) * (1 - .95 * fall),
            roll: Math.atan2(-from.x, from.y) + swirl, grip: 1, burn: 1.6, hide: u === 1
          });
          if (u < 1 || h.gone) return .15 * (1 - u);
          h.gone = true;
          Audio.hush();
          return .3;
        }
        const thrown = !h.throw;
        if (thrown) {
          spit(f, .1);
          for (const [n, color, power] of [[26, PAPER, 2], [18, f.view.accent, 1.5]]) burst(bx, by, n, color, power, true);
          boom(bx, by, clamp(f.boss.rx, 100 * U, H * .22), PAPER, .5);
          words.push({ text: 'Spat out!', x: bx, y: by - 150 * U, age: 0, size: clamp(62 * U, 34, 66) });
          Audio.spit();
        }
        const go = h.throw, u = clamp((t - SPIT) / (STEADY - SPIT)), out = 1 - (1 - u) ** 3;
        const settle = 1 - ease((t - STEADY) / (SWALLOW - STEADY));
        if (u < 1) f.x = mix(go.x, go.to, out);
        // Swells mid-throw, as if flung past the camera.
        f.pose.sx = f.pose.sy = mix(go.size, 1, ease(u * 2.5)) * (1 + .35 * Math.sin(u * Math.PI));
        f.pose.y = (go.y - f.base) * (1 - out) + H * .05 * Math.sin(u * Math.PI);
        f.pose.roll = -side * 2 * TAU * (1 - out) + Math.sin((t - SPIT) * 16) * .16 * settle * u;
        f.pose.grip = settle;
        return thrown ? 1 : 0;
      }
    },
    { name: 'Origami cyclone', word: 'Folded!', wordY: 155, win: 'Shredded!', outro: .48,
      hint: hp => hp === HP ? 'the leader to reverse it' : 'again to finish it',
      // A hit reverses the wind. The second sends the whole flock into its leader.
      lead(f, dt) {
        const c = f.cyclone ??= { spin: 0, turn: 0, anchor: f.x };
        c.size = Math.min(100 * U, H * .11);
        if (!f.landed) c.anchor = f.x;
        if (f.finisher && !c.back) {
          c.back = f.t;
          // A quick shot can turn the flock around before it folds the ship.
          f.landed = true;
          words = [callout(f, 'Reversed!')];
          burst(f.x, f.y, 24, YELLOW, 1.5, true);
          Audio.gust(true);
        }
        c.reverse = c.back ? ease((f.t - c.back) / .32) : 0;
        c.spin += dt * 5.8 * (1 - 2.6 * c.reverse);
        c.crush = f.dying ? ease(1 - f.dying / this.outro) : 0;
        c.fold = ease(((c.back || f.t) - CAST + .04) / .22) * (1 - c.reverse);
      },
      move(f, e, dt) {
        const c = f.cyclone, phase = Math.max(0, f.t - CAST - .07) * 3.35;
        const swing = Math.sin(phase), turn = Math.floor(phase / Math.PI + .5);
        const pull = e * (1 - c.reverse), snap = turn !== c.turn && pull > .5;
        c.turn = turn;
        if (snap) {
          Audio.gust(false);
          burst(f.x, f.y, 10, PAPER, .9, true);
        }
        // Steering moves the centre of the swing. Leave room for both wingtips.
        const edge = Math.min(W * .45, 1.24 * c.size), radius = Math.min(W * .2, H * .31, W / 2 - edge);
        c.anchor += (f.goal - c.anchor) * (1 - Math.exp(-dt * 5));
        const centre = clamp(c.anchor, edge + radius, W - edge - radius);
        f.x = mix(f.x, centre + radius * swing, pull);
        const crease = Math.sin(c.fold * Math.PI), lift = clamp(H * .24 - 132 * U, H * .075, H * .13);
        Object.assign(f.pose, {
          hide: c.fold > .5, grip: pull, sx: 1 - .86 * crease, sy: 1 + .24 * crease,
          roll: Math.cos(phase) * .97 * pull, burn: c.reverse * (1 - c.crush),
          y: -lift * swing * swing * pull + 18 * U * crease
        });
        return snap ? .28 : 0;
      }
    },
    { name: 'Express lane', word: 'Sideswiped!', win: 'Derailed!',
      // Trains charge out of the boss on alternate sides. The first one draws level as the attack lands.
      lead(f) {
        const EVERY = 1.7, RUN = 1.35, HIT = RUN * .5;
        const at = f.landed ? f.held + HIT : HIT * clamp(f.t / CAST), n = Math.floor(at / EVERY);
        if (f.rush?.n !== n) {
          const side = f.x < W * .3 ? 1 : f.x > W * .7 ? -1 : n % 2 ? -1 : 1;
          f.rush = { n, side };
          if (n) Audio.express();
        }
        f.rush.u = (at - n * EVERY) / RUN;
      },
      move(f, e, dt) {
        const { u, side } = f.rush, wash = clamp((u - .47) / .05) * clamp((1 - u) / .4);
        f.x = clamp(f.x - side * W * 1.15 * wash * dt, 60 * U, W - 60 * U);
        f.pose.roll = -side * .75 * wash + Math.sin(f.t * 47) * .07 * wash;
        f.pose.y = Math.sin(f.t * 61) * 8 * U * wash;
      }
    },
    { name: 'Object detection', word: 'Grabbed!', wordY: 95, win: 'Blinded!',
      // Tentacles haul the ship up to the eye, which labels it wrongly and throws it back.
      lead(f) {
        const EVERY = 2.7, at = f.landed ? f.held + CAST : f.t, n = Math.floor(at / EVERY);
        if (f.grab?.n !== n) {
          f.grab = { n, side: n % 2 ? -1 : 1, guess: GUESSES[n % GUESSES.length] };
          if (n) Audio.grab();
        }
        f.grab.t = at - n * EVERY;
      },
      move(f, e, dt) {
        const g = f.grab, lift = ease((g.t - .5) / .3) * (1 - ease((g.t - RELEASE) / .12));
        const toss = clamp((g.t - RELEASE) / .6), thrown = toss > 0 && !g.thrown;
        g.lift = lift;
        g.thrown = toss > 0;
        f.x += (f.boss.x - f.x) * (1 - Math.exp(-dt * 6 * lift));
        if (toss) f.x = clamp(f.x + g.side * W * .5 * (1 - toss) * dt, 60 * U, W - 60 * U);
        f.pose.y = -H * .15 * lift + H * .06 * Math.sin(toss * Math.PI) + Math.sin(f.t * 43) * 4 * U * lift;
        f.pose.roll = Math.sin(f.t * 9) * .3 * lift + g.side * TAU * (1 - (1 - toss) ** 3);
        return thrown ? .35 : 0;
      }
    },
    { name: 'Ice barrage', word: 'Frozen!', win: 'Ka-boom!',
      // Spears break off the rings and land one after another. Every hit freezes more of the ship.
      lead(f) {
        const EVERY = 2.8, at = f.landed ? f.held + CAST : f.t, n = Math.floor(at / EVERY);
        f.hail ??= { n: 0, hits: 0, ice: 0, kick: 0, side: 1 };
        if (f.hail.n !== n) {
          Object.assign(f.hail, { n, hits: 0 });
          Audio.hail();
        }
        f.hail.t = at - n * EVERY;
      },
      move(f, e, dt) {
        const h = f.hail, hits = Math.min(SPEARS, 1 + Math.floor((h.t - CAST) / SPEAR_GAP)), struck = hits > h.hits;
        if (struck) {
          h.hits = hits;
          h.kick = 1;
          h.side = -h.side;
          burst(f.x, f.y, 9, '#d9f6ff', 1);
        }
        h.kick = Math.max(0, h.kick - dt * 5);
        h.ice += ((h.n ? 1 : hits / SPEARS) - h.ice) * (1 - Math.exp(-dt * 14));
        // Locked in ice, the ship can only slide.
        f.iceX += clamp(f.goal - f.iceX, -96 * dt, 96 * dt) + h.side * W * .12 * h.kick * dt;
        f.x += (f.iceX - f.x) * e;
        f.pose.roll = .13 * e + h.side * .3 * h.kick;
        f.pose.y = H * .03 * h.kick;
        return struck ? .22 : 0;
      }
    }
  ];

  /* ---------- fight ---------- */

  // grip holds off the steering bank. burn lengthens the engine flames.
  const restPose = () => ({ y: 0, sx: 1, sy: 1, roll: 0, hide: false, grip: 0, burn: 0 });

  function spit(f, size) {
    const h = f.hole, to = clamp(f.boss.x + h.side * W * .26, 70 * U, W - 70 * U);
    h.t = Math.max(h.t, SPIT);
    h.throw = { x: f.x, y: f.y, to, size };
    f.goal = to;
  }

  function start(st, view, done) {
    resize();
    bolts = [];
    booms = [];
    fight = {
      st, view, done, attack: ATTACKS[st.idx], hp: HP, t: 0, k: 0, e: 0, held: 0, landed: false,
      x: Space.ship.x, y: Space.ship.y, v: 0, goal: W / 2, dx: 0, dy: 0, hit: 0,
      pose: restPose(), ghosts: [], lastFire: FIRE_MS, help: 0, over: 0,
      muzzle: 0, stop: 0, dying: 0, mark: 0, ember: 0, finisher: false,
      boss: { x: W / 2, y: H * .4, rx: 100, ry: 100 },
      // Wingtip on either side, following the ship as it rolls or gets squeezed.
      gun(side) {
        const { hide, sx, roll } = this.pose;
        if (hide && this.cyclone) {
          const x = side * .97 * this.cyclone.size, y = .55 * this.cyclone.size;
          return { x: this.x + x * Math.cos(roll) - y * Math.sin(roll), y: this.y + y * Math.cos(roll) + x * Math.sin(roll) };
        }
        const reach = side * (hide ? 12 * U : Space.ship.s * .93 * sx);
        return { x: this.x + reach * Math.cos(roll), y: this.y + 4 * U + reach * Math.sin(roll) };
      }
    };
    aim.down = false;
    // Pick up from the visitor's cursor. Touch and keyboard start on the boss.
    if (!aim.seen) { aim.x = W / 2; aim.y = H * .4; }
    keys.clear();
    hud.hidden = false;
    hud.classList.toggle('cyclone', st.idx === 4);
    hud.style.setProperty('--acc', view.accent);
    $('.battle-name').textContent = 'Special attack: ' + fight.attack.name;
    paint();
    document.body.classList.add('fighting');
    Audio.attack(st.idx);
  }

  function paint() {
    $('.battle-hp i').style.transform = `scaleX(${Math.max(0, fight.hp / HP)})`;
    const hint = fight.attack.hint?.(fight.hp) || 'the boss to break free';
    $('.battle-hint').textContent = fight.cyclone && !fight.hp ? 'Direct hit!' : (touch ? 'Tap ' : 'Click ') + hint;
    if (fight.cyclone && fight.hp < HP) hud.style.setProperty('--acc', YELLOW);
  }

  function callout(f, text) {
    const short = f.cyclone && H < 540;
    const x = short ? W * .16 : f.x, y = short ? H * .84 : f.base + (f.attack.wordY ?? -150) * U;
    return { text, x, y, age: 0, size: clamp(62 * U, 34, 66) };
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
    burst(x, y, 26, YELLOW, 2.6, true);
    boom(x, y, clamp(rx * 1.1, 110 * U, H * .27), f.view.accent, .7);
    // Smaller blasts ripple across the wreck.
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4, r = .5 + .12 * i;
      boom(x + Math.cos(a) * rx * r, y + Math.sin(a) * f.boss.ry * r, rx * (.7 - .07 * i), i % 2 ? YELLOW : f.view.accent, .45, .08 + i * .08);
    }
    if (f.landed) burst(f.x, f.y, 24, f.st.idx === 7 ? '#d9f6ff' : f.view.accent, 1.1);
    words = [{ text: f.attack.win, x, y, age: 0, size: clamp(rx * .5, 56, 130) }];
    Audio.explode();
    f.done(true);
  }

  // Both wingtip cannons fire together and cross at the target. The pair counts as one hit.
  function fire(tx, ty) {
    const f = fight;
    if (!f || f.over || f.dying) return;
    const power = f.finisher ? 1.7 : 1, volley = {};
    for (const side of [-1, 1]) {
      const { x, y } = f.gun(side);
      // A click level with the ship or behind it still fires forwards. Bent shots start wide to show the curve.
      const a = f.attack.bends ? Math.atan2(ty - y, tx - x) + side * .55 : Math.atan2(Math.min(ty - y, -20), tx - x);
      const v = H * 2.3;
      bolts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a, age: 0, power, volley, ty: Math.min(ty, y - 20), near: Infinity, color: f.finisher ? YELLOW : f.view.accent });
    }
    f.muzzle = power;
    Audio.shot(f.finisher);
  }

  function boom(x, y, r, color, life, delay = 0) {
    booms.push({ x, y, r, color, life, age: -delay, spin: Math.random() * TAU });
  }

  function burst(x, y, n, color, power, streak = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = (.15 + Math.random()) * 420 * U * power;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (3 + Math.random() * (streak ? 3 : 9)) * U * Math.sqrt(power), color, age: 0, life: .35 + Math.random() * .5 * Math.min(power, 1.9), spin: a, streak });
    }
    if (sparks.length > 260) sparks.splice(0, sparks.length - 260);
  }

  // Distance from the middle of the boss, where 1 is its outline.
  const reachOf = (f, x, y) => Math.hypot((x - f.boss.x) / f.boss.rx, (y - f.boss.y) / f.boss.ry);

  function strike(f, b) {
    burst(b.x, b.y, 7, PAPER, 1.3 * b.power, true);
    if (b.volley.spent || f.dying) return 0;
    b.volley.spent = true;
    f.hp--;
    f.hit = 1;
    f.mark = 1;
    burst(b.x, b.y, 12, f.view.accent, b.power);
    boom(b.x, b.y, 74 * U * b.power, b.color, .32);
    paint();
    if (f.hp <= 0) {
      // Hold on the last hit for a beat before the boss goes up.
      f.dying = f.attack.collapse || f.attack.outro || .2;
      f.stop = .13;
      if (f.attack.collapse) Audio.implode();
    } else {
      f.finisher = true;
      f.stop = .06;
    }
    Audio.hit();
    return .4;
  }

  // Returns how hard to shake the screen this frame.
  function step(dt) {
    const f = fight;
    let jolt = 0;
    if (f.stop > 0) {
      f.stop -= dt;
      dt *= .08;
    }
    f.base = f.y - f.pose.y * ease(f.k);
    f.t += dt;
    f.k = Math.min(1, f.k + dt * 3);
    f.hit = Math.max(0, f.hit - dt * 6);
    f.muzzle = Math.max(0, f.muzzle - dt * 11);
    f.mark = Math.max(0, f.mark - dt * 4);
    f.pose = restPose();

    const drive = (keys.has('ArrowRight') || keys.has('KeyD')) - (keys.has('ArrowLeft') || keys.has('KeyA'));
    if (drive) f.goal = f.x + drive * W * .16;
    f.goal = clamp(f.goal, 40 * U, W - 40 * U);
    const from = f.x;
    f.x += (f.goal - f.x) * (1 - Math.exp(-dt * 7));

    f.attack.lead?.(f, dt);
    if (!f.landed && f.t >= CAST) {
      f.landed = true;
      jolt = .7;
      f.x0 = f.iceX = f.stuck = from;
      burst(f.x, f.y, 18, f.view.accent, 1);
      words.push(callout(f, f.attack.word));
      Audio.hurt();
    }
    if (f.landed) {
      f.held += dt;
      f.e = Math.min(1, f.e + dt * 5);
      jolt = Math.max(jolt, f.attack.move(f, f.e, dt) || 0);
    }
    f.pose.y += f.muzzle * 9 * U;
    f.v = clamp((f.x - from) / Math.max(dt, .001) / W, -1, 1) * (1 - f.pose.grip);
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
      b.age += dt;
      if (f.attack.bends) {
        // Turns harder with age, so a shot can never settle into an orbit.
        const off = Math.atan2(f.boss.y - b.y, f.boss.x - b.x) - b.a, v = Math.hypot(b.vx, b.vy);
        b.a += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt * (7 + b.age * 70)));
        b.vx = Math.cos(b.a) * v; b.vy = Math.sin(b.a) * v;
      }
      // Half steps, so a fast bolt can't skip over a thin boss.
      for (let i = 0; i < 2 && !b.dead; i++) {
        b.x += b.vx * dt / 2; b.y += b.vy * dt / 2;
        // Burst where the visitor aimed, or at the closest pass, rather than on the outline.
        const near = reachOf(f, b.x, b.y);
        const arrived = near < 1 && ((f.attack.bends ? near < .3 : b.y <= b.ty) || near > b.near);
        b.near = near;
        if (arrived) {
          b.dead = true;
          jolt = Math.max(jolt, strike(f, b));
        }
      }
      if (!f.attack.bends && (b.y < -80 || b.x < -80 || b.x > W + 80)) b.dead = true;
    }
    bolts = bolts.filter(b => !b.dead);

    // A wounded boss throws off embers.
    if (f.finisher && (f.ember += dt) > .16) {
      f.ember = 0;
      const a = Math.random() * TAU, r = Math.random() * .6;
      burst(f.boss.x + Math.cos(a) * f.boss.rx * r, f.boss.y + Math.sin(a) * f.boss.ry * r, 3, YELLOW, .45);
    }
    if (f.dying && f.attack.collapse) {
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * TAU, r = f.boss.rx * (1.2 + Math.random()), life = .3;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        sparks.push({ x: f.boss.x + x, y: f.boss.y + y, vx: -x / life * 1.25, vy: -y / life * 1.25, r: (3 + Math.random() * 5) * U, color: i ? f.view.accent : PAPER, age: 0, life, spin: a, streak: true });
      }
    }
    if (f.dying && (f.dying -= dt) <= 0) finish(true);
    return jolt;
  }

  function stroke(width, color) { ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); }

  // Keep the reticle, detection label and lettering crisp above the 3D scene.
  function drawFight(f) {
    if (f.st.idx === 6 && f.landed && f.grab.t > .8 && f.grab.t < RELEASE) {
      const { t, guess } = f.grab, sure = Math.min(97, Math.round(31 + (t - .8) * 130));
      const w = 128 * U, y = f.y + 90 * U, label = `${guess} ${sure}%`;
      ctx.font = `700 ${Math.round(clamp(24 * U, 16, 26))}px ui-monospace, monospace`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const lw = ctx.measureText(label).width + 20;
      ctx.fillStyle = INK; ctx.fillRect(f.x - w - 4, y - 4, lw + 8, 42);
      ctx.fillStyle = sure > 96 ? YELLOW : '#73faff'; ctx.fillRect(f.x - w, y, lw, 34);
      ctx.fillStyle = INK; ctx.fillText(label, f.x - w + 10, y + 18);
    }
    if (f.mark) {
      const x = touch ? f.boss.x : aim.x, y = touch ? f.boss.y : aim.y, far = 34 + 12 * (1 - f.mark);
      ctx.globalAlpha = f.mark;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const cx = Math.cos((i + .5) * TAU / 4), cy = Math.sin((i + .5) * TAU / 4);
        ctx.moveTo(x + cx * (far - 14), y + cy * (far - 14)); ctx.lineTo(x + cx * far, y + cy * far);
      }
      stroke(8, INK); stroke(4, YELLOW);
      ctx.globalAlpha = 1;
    }
    if (touch || aim.onControl) return;
    // The sight opens with the recoil and lights up over the boss.
    const locked = reachOf(f, aim.x, aim.y) < 1, open = f.muzzle * 8, color = locked ? YELLOW : PAPER;
    ctx.beginPath(); ctx.arc(aim.x, aim.y, 15 + open, 0, TAU);
    for (let i = 0; i < 4; i++) {
      const x = Math.cos(i * TAU / 4), y = Math.sin(i * TAU / 4);
      ctx.moveTo(aim.x + x * (10 + open), aim.y + y * (10 + open)); ctx.lineTo(aim.x + x * (23 + open), aim.y + y * (23 + open));
    }
    stroke(5.5, INK); stroke(2.5, color);
    ctx.beginPath(); ctx.arc(aim.x, aim.y, 2.5, 0, TAU); ctx.fillStyle = color; ctx.fill();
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
      const drag = Math.exp(-dt * 1.8);
      s.vx *= drag; s.vy *= drag;
    }
    sparks = sparks.filter(s => s.age < s.life);
    for (const b of booms) b.age += dt;
    booms = booms.filter(b => b.age < b.life);
    for (const w of words) {
      w.age += dt;
      const pop = 1 + .5 * Math.max(0, 1 - w.age * 6);
      ctx.save();
      ctx.globalAlpha = clamp((1.15 - w.age) * 4);
      ctx.font = `${Math.round(w.size)}px Bangers, Impact, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // Stay clear of the route dots on the right.
      const right = W - (W <= 760 ? 52 : 80), width = ctx.measureText(w.text).width + 24;
      const fit = Math.min(1, right / width), half = width * fit / 2;
      ctx.translate(clamp(w.x, half, right - half), w.y); ctx.rotate(-.07); ctx.scale(pop * fit, pop * fit);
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

  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    aim.x = e.clientX; aim.y = e.clientY;
    aim.seen = true;
    aim.onControl = !!onControl(e);
  }, { passive: true });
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
      if (!fight && !sparks.length && !booms.length) return null;
      return { bolts, sparks, booms, unit: U, charge: fight ? clamp(fight.t / CAST) : 0 };
    },
    // The brightest explosion right now, for whatever it should light up.
    get glare() {
      let best = null;
      for (const { x, y, r, color, life, age } of booms) {
        const power = age < 0 || age > life ? 0 : (1 - age / life) ** 2 * Math.min(1, r / (130 * U));
        if (power > (best?.power || .02)) best = { x, y, color, power };
      }
      return best;
    },
    // The click that ends a fight must not also fire a free-flight shot.
    get justEnded() { return performance.now() - endedAt < 500; },
    start, cancel,
    update(ms) {
      if (busy()) return step(seconds(ms));
      if (fight && (fight.k -= seconds(ms) * 1.4) <= 0) fight = null;
      return 0;
    },
    // The first words drawn in a font stall for its glyphs, so draw some before the fight.
    prepare() {
      if (fight) return;
      ctx.save();
      ctx.globalAlpha = .01;
      ctx.lineJoin = 'round';
      for (const px of [40, 80]) {
        ctx.font = `${px}px Bangers, Impact, sans-serif`;
        ctx.strokeText('Zapped! Frozen in time!', 0, px);
        ctx.fillText('Zapped! Frozen in time!', 0, px);
      }
      ctx.restore();
      idle = false;
    },
    draw(ms) {
      const quiet = !fight && !sparks.length && !words.length && !booms.length;
      // Even an empty layer this size costs the browser time to blend.
      canvas.hidden = quiet && idle;
      if (!quiet) { draw(seconds(ms)); idle = false; }
      else if (!idle) { ctx.clearRect(0, 0, W, H); idle = true; }
    }
  };
})();
