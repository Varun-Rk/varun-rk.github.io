// A short fight before each mission. The boss casts one special attack that does something to
// the ship, and two hits break it. Nobody can lose, and help arrives if a fight drags on.
(() => {
  'use strict';
  const Space = window.VMSpace, Audio = window.VMAudio;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !Space?.prism) return;

  const TAU = Math.PI * 2, INK = '#0e0a16', PAPER = '#fbf1dc', YELLOW = '#ffd23f';
  const HP = 2, FIRE_MS = 280, HELP_AFTER = 5, NUDGE_MS = 900;
  const CAST = .45; // seconds from the wind-up to the attack landing
  const RELEASE = 1.95; // seconds into a grab when the ship is thrown
  // Seconds into each swallow when the ship starts to fall, vanishes, is thrown out and steadies.
  const FALL = .95, GONE = 2.2, SPIT = 2.6, STEADY = 3.35, SWALLOW = 3.95;
  // The prism's end: when its first beam breaks out, the gap to each of the other six, and the pull inwards.
  const BEAM = .2, BEAM_EVERY = .11, IMPLODE = 1.12;
  // Seconds into each brew when the liquid sets, when each blow lands, when the rock breaks and when it starts over.
  const SETS = .95, BLOWS = [1.36, 1.66, 1.98], BREAK = BLOWS[2], BREW = 3.6;
  // Seconds into each round when a ribbon catches the ship, the swinging starts, they rip loose and it starts over.
  const LASH = i => CAST + [2, 0, 4, 1, 3][i] * .1, SWING = 1, SLING = 2.45, TIED = 3.7;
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
    <div class="battle-hp"><i></i></div>`;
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

  const SPECTRUM = ['#ff2948', '#ff8a1c', '#ffe03a', '#25f08a', '#1cc8ff', '#4a62ff', '#b14dff'];
  const FLAMES = [YELLOW, '#ff8a1c', '#ff4b3e'];

  // The 3D renderer reads the poses below. Input, damage and timing live here.
  const ATTACKS = [
    { name: 'Refraction', word: 'Split!', win: 'Lights out!', outro: 1.5, fade: .85, blast: SPECTRUM,
      death: { BEAM, EVERY: BEAM_EVERY, IMPLODE },
      // Its own light breaks out of it a colour at a time, then drags it inwards before it blows.
      die(f, d, crossed) {
        for (let i = 0; i < 7; i++) {
          if (!crossed(BEAM + i * BEAM_EVERY)) continue;
          Audio.leak(i);
          burst(f.boss.x, f.boss.y, 7, SPECTRUM[i], 1.5, true);
          return .16 + .05 * i;
        }
        if (crossed(IMPLODE)) Audio.implode();
        if (crossed(IMPLODE + .24)) Audio.hush();
        if (d.t > IMPLODE) inhale(f, 2);
        return .1 * clamp(d.t / IMPLODE);
      },
      // White light crosses to a floating prism, which throws a rainbow over the ship from alternate sides.
      lead(f, dt) {
        // Its beam cuts out as it starts to die.
        if (f.death) { f.ray.u = Math.max(f.ray.u, .72) + dt; return; }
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
    { name: 'Stinger shock', word: 'Zapped!', win: 'Grounded!', outro: 1.4, fade: .75, linger: 1.25, blast: FLAMES, late: true,
      death: { STAB: .36, LIMP: 1.16 },
      // Stings itself, fries on its own charge, then drops past the ship on fire.
      die(f, d, crossed) {
        const { x, y, rx, ry } = f.boss;
        if (crossed(.01)) Audio.sting();
        if (crossed(d.STAB)) {
          Audio.fry();
          boom(x, y, 90 * U, '#73faff', .3);
          burst(x, y, 26, '#73faff', 1.8, true);
          words.push({ text: 'Oops!', x, y: y - ry - 60 * U, age: 0, size: clamp(62 * U, 34, 66) });
          return .8;
        }
        if (crossed(d.LIMP)) {
          Audio.plummet();
          burst(x, y, 16, YELLOW, 1);
        }
        if (d.t < d.STAB || d.t > d.LIMP) return 0;
        if (Math.random() < .35) burst(x + (Math.random() - .5) * 1.6 * rx, y + (Math.random() - .5) * ry, 3, '#73faff', .9, true);
        return .2;
      },
      // Hits the ground somewhere below the screen.
      after(f, crossed) {
        if (!crossed(.66)) return 0;
        const x = clamp(f.x + (f.x > W / 2 ? -1 : 1) * W * .24, W * .15, W * .85);
        boom(x, H, H * .3, YELLOW, .7);
        boom(x - W * .1, H * .98, H * .16, '#ff8a1c', .5, .1);
        boom(x + W * .1, H * .97, H * .18, f.view.accent, .5, .18);
        for (const c of FLAMES) burst(x, H, 22, c, 2.6, true);
        shout(f);
        Audio.explode();
        return 1;
      },
      // The tail coils over one wing, then stabs down. Each sting spins the ship once.
      lead(f, dt) {
        if (f.death) { f.whip.u += dt * 1.6; return; }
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
    { name: 'Time stop', word: 'Frozen in time!', win: 'Time’s up!', outro: 1.5, fade: .9, blast: [YELLOW, '#ffb339', '#d391ff'],
      death: { REWIND: .35, RETURN: .95, STRIKE: 1.17 },
      // Winds time back to undo both hits. The shots return together, and this time they stick.
      die(f, d, crossed) {
        const { x, y } = f.boss, { t, REWIND, RETURN, STRIKE } = d;
        d.echoes = [];
        const volley = (u, color, power) => {
          if (u <= 0 || u >= 1) return;
          for (const side of [-1, 1]) {
            const gun = f.gun(side);
            d.echoes.push({ x: mix(gun.x, x, u), y: mix(gun.y, y, u), a: Math.atan2(y - gun.y, x - gun.x), age: 1, power, color });
          }
        };
        if (crossed(.01)) Audio.freeze();
        if (crossed(REWIND)) {
          Audio.rewind();
          words.push(callout(f, 'Rewind!'));
        }
        for (let i = 0; i < 2; i++) {
          const from = REWIND + .06 + i * .2;
          volley(1 - (t - from) / .28, i ? f.view.accent : YELLOW, i ? 1 : 1.7);
          if (crossed(from)) {
            inhale(f, 12);
            paint(i + 1);
          }
        }
        if (crossed(RETURN)) {
          f.muzzle = 1.7;
          Audio.shot(true);
        }
        if (t >= RETURN) volley((t - RETURN) / (STRIKE - RETURN), YELLOW, 2.2);
        if (crossed(STRIKE)) {
          paint(0);
          f.hit = 1;
          boom(x, y, 150 * U, YELLOW, .3);
          burst(x, y, 34, YELLOW, 2, true);
          Audio.hit();
          return 1;
        }
        return t > STRIKE ? .3 : 0;
      },
      after(f, crossed) {
        if (crossed(.03)) Audio.pour();
        return 0;
      },
      // The ship only moves on each tick of the clock.
      move(f) {
        if (f.death) { f.x = f.stuck; return; }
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
    { name: 'Event horizon', word: 'Uh-oh!', wordY: 95, win: 'Burp!', outro: 1.5, fade: .75, blast: [PAPER, YELLOW, '#73b8ff', '#d66bff'],
      death: { GULPS: [.18, .4, .62], SQUEEZE: 1.12 },
      // Lets go of the ship, then swallows its own rings and the stars nearby until it can't hold them.
      die(f, d, crossed) {
        const { t, GULPS, SQUEEZE } = d, h = f.hole, tug = ease(t / .4) * (1 - ease((t - SQUEEZE) / .2));
        f.pose.y -= H * .03 * tug;
        f.pose.burn = Math.max(f.pose.burn, 1.4 * tug);
        h.feed = GULPS.reduce((sum, at) => sum + ease((t - at) / .17), 0) / GULPS.length;
        h.gulp = GULPS.reduce((sum, at) => sum + Math.sin(Math.PI * clamp((t - at) / .22)), 0);
        h.strain = ease((t - .8) / .3);
        inhale(f, t < SQUEEZE ? 2 : 4, t < SQUEEZE ? 3 : 1.2);
        for (let i = 0; i < GULPS.length; i++) {
          if (!crossed(GULPS[i])) continue;
          Audio.gulp(i);
          inhale(f, 14, 1.6);
          return .3;
        }
        if (crossed(.84)) words.push({ text: 'Too full!', x: f.boss.x, y: Math.max(196, f.boss.y - f.boss.ry - 30 * U), age: .25, size: clamp(58 * U, 32, 62) });
        if (crossed(SQUEEZE)) Audio.implode();
        if (crossed(SQUEEZE + .26)) Audio.hush();
        return .22 * h.strain;
      },
      after(f, crossed) {
        if (!crossed(.01)) return 0;
        Audio.nova();
        return 1;
      },
      // Whips the ship round the ring, swallows it, then spits it out on alternate sides.
      bends: true,
      lead(f, dt) {
        const h = f.hole ??= { t: 0, side: 1 };
        h.t += dt;
        // The winning hit makes it let go of the ship before it caves in.
        if (f.dying && !h.freed) {
          h.freed = true;
          if (h.t < SPIT) spit(f, h.t < FALL ? 1 : h.size || .1);
        }
        if (h.t >= SWALLOW) {
          if (f.dying) h.t = SWALLOW;
          else {
            f.hole = { t: h.t - SWALLOW, side: -h.side };
            Audio.swallow();
          }
        }
        const now = f.hole, { t, freed } = now;
        now.crush = f.death ? ease((f.death.t - f.death.SQUEEZE) / .26) : 0;
        now.heat = f.dying ? 1 : t < GONE ? .75 * ease((t - .1) / .8) + .25 * clamp((t - FALL) / (GONE - FALL)) : 1 - ease((t - SPIT) / .8);
        now.lure = freed ? 0 : t < SPIT ? 1 - ease((t - FALL) / .2) : ease((t - STEADY) / .5);
        now.ride = freed ? 0 : ease((t - FALL) / .15) * (1 - ease((t - STEADY) / .3));
        // One gulp as the ship goes down, then it swells until it has to let go.
        now.gulp = freed ? 0 : 1.4 * Math.sin(Math.PI * clamp((t - GONE) / .16)) + 2 * clamp((t - GONE - .14) / (SPIT - GONE - .14)) ** 2 * (1 - ease((t - SPIT) / .12));
        now.blast = freed || t < SPIT ? 0 : clamp(1 - (t - SPIT) / .6) ** 2;
      },
      move(f, e, dt) {
        const h = f.hole, { t, side } = h, { x: bx, y: by, rx } = f.boss, reach = H * .1;
        if (t < FALL) {
          // Full throttle, slipping back a little further with every lurch.
          const pull = ease((t - .15) / .5), slip = pull * (.72 + .28 * Math.sin(t * 21));
          f.x += (bx - f.x) * (1 - Math.exp(-dt * 5 * pull));
          Object.assign(f.pose, {
            y: -reach * slip + Math.sin(f.t * 47) * 5 * U * pull,
            sx: 1 - .12 * slip, sy: 1 + .3 * slip, grip: pull, burn: 2.2 * pull,
            roll: Math.sin(f.t * 39) * .07 * pull + side * .16 * Math.sin(t * 13) * pull
          });
          return .15 * pull;
        }
        if (t < SPIT) {
          const from = h.from ??= { x: f.x - bx, y: f.base - reach - by };
          const u = clamp((t - FALL) / (GONE - FALL)), wide = Math.min(rx * 1.4, W * .36);
          // A tilted orbit that tightens and speeds up until it falls in.
          const orbit = u => {
            const turn = TAU / 4 + side * TAU * 1.6 * (.5 * u + .5 * u * u), far = 1 - ease((u - .62) / .38);
            const x = Math.cos(turn) * wide * far, y = Math.sin(turn) * wide * .36 * far, join = ease(u / .16);
            return { x: mix(from.x, x - y * .12, join), y: mix(from.y, y + x * .12, join), near: Math.sin(turn), far };
          };
          const at = orbit(u), next = orbit(u + .004), heading = Math.atan2(next.x - at.x, at.y - next.y);
          const size = h.size = mix(.5, 1.05, (1 + at.near) / 2) * mix(.2, 1, at.far);
          const stretch = .8 * ease(u / .4) + 4.6 * ease((u - .56) / .26);
          f.x = bx + at.x;
          Object.assign(f.pose, {
            y: by + at.y - f.base,
            // Passes behind the hole on the way round, but goes down in full view.
            z: at.near < 0 && u < .75 ? -2600 : 0,
            sx: size / (1 + .3 * stretch), sy: size * (1 + stretch),
            roll: u < .12 ? heading * ease(u / .12) : heading, grip: 1, burn: 1.2, hide: u === 1
          });
          if (u < 1) return .1 + .1 * u;
          if (!h.gone) {
            h.gone = true;
            Audio.gulp(1);
            return .4;
          }
          return .3 * clamp((t - GONE) / (SPIT - GONE));
        }
        const thrown = !h.throw;
        if (thrown) {
          spit(f, .1);
          for (const [n, color, power] of [[26, PAPER, 2], [18, f.view.accent, 1.5]]) burst(bx, by, n, color, power, true);
          boom(bx, by, clamp(rx * .5, 60 * U, H * .11), f.view.accent, .26);
          words.push({ text: 'Ptooey!', x: bx, y: by - 150 * U, age: 0, size: clamp(62 * U, 34, 66) });
          Audio.spit();
        }
        const go = h.throw, u = clamp((t - SPIT) / (STEADY - SPIT)), out = 1 - (1 - u) ** 3;
        const settle = 1 - ease((t - STEADY) / (SWALLOW - STEADY));
        if (u < 1) f.x = mix(go.x, go.to, out);
        // Tumbles up close to the camera, then drops back into place.
        f.pose.sx = f.pose.sy = mix(go.size, 1, ease(u * 2.5)) * (1 + Math.sin(u * Math.PI));
        f.pose.y = (go.y - f.base) * (1 - out) + H * .07 * Math.sin(u * Math.PI);
        f.pose.roll = -side * 1.5 * TAU * (1 - ease(u)) + Math.sin((t - SPIT) * 16) * .16 * settle * u;
        f.pose.grip = settle;
        return thrown ? 1 : 0;
      }
    },
    { name: 'Tongue-tied', word: 'Tied up!', win: 'Sorted.', outro: 1.62, fade: 1, blast: ['#a7f328', '#3fd0f0', YELLOW, '#ff5a3c', '#b07cff'],
      death: { POP: .4, EACH: .13 },
      // The knot strains and pops, then every language pulls out into a line of its own.
      die(f, d, crossed) {
        const { x, y } = f.boss, { t, POP, EACH } = d;
        if (crossed(.02)) Audio.strain();
        if (crossed(POP)) {
          Audio.cinch();
          burst(x, y, 26, PAPER, 1.7, true);
          boom(x, y, 74 * U, PAPER, .22);
          return .5;
        }
        for (let i = 0; i < 5; i++) {
          if (!crossed(POP + .03 + i * EACH)) continue;
          Audio.unravel(i);
          burst(x, y + (i - 2) * 20 * U, 12, this.blast[i], 1.5, true);
          return .2;
        }
        return t < POP ? .16 : 0;
      },
      after(f, crossed) {
        if (crossed(.01)) Audio.tear();
        return 0;
      },
      // The ends bind the ship one by one, swing it about, then rip loose and set it spinning.
      // The first hit leaves two of them limp.
      lead(f, dt) {
        const k = f.knot ??= { n: 0, t: 0, was: 0, hold: [0, 0, 0, 0, 0], limp: [0, 0, 0, 0, 0], wound: 0, rear: 0, flash: 0, x: f.x, lift: 0 };
        k.was = k.t;
        k.flash *= Math.exp(-dt * 9);
        if (f.death) {
          if (k.t < SLING) k.t = k.t > CAST ? SLING : TIED;
          k.t += dt;
        } else {
          const at = f.landed ? f.held + CAST : f.t, n = Math.floor(at / TIED);
          if (n !== k.n) { k.n = n; k.was = 0; }
          k.t = at - n * TIED;
        }
        if (f.finisher) k.wound = Math.min(1, k.wound + dt * 4);
        k.limp = k.limp.map((v, i) => i === 1 || i === 4 ? ease(k.wound) : 0);
        const off = clamp((k.t - SLING) / .26);
        k.hold = k.hold.map((v, i) => ease((k.t - LASH(i) + .16) / .18) * (1 - ease(off)) * (1 - k.limp[i]));
        k.rear = f.death ? 0 : ease(k.t / .26) * (1 - ease((k.t - .3) / .15));
      },
      move(f, e, dt) {
        const k = f.knot, crossed = at => k.was < at && k.t >= at;
        let jolt = 0;
        for (let i = 0; i < 5; i++) {
          if (!crossed(LASH(i)) || k.limp[i] > .5) continue;
          Audio.lash(i);
          k.flash = 1;
          burst(f.x + (i - 2) * 22 * U, f.y, 7, this.blast[i], 1, true);
          jolt = .22;
        }
        const q = clamp((k.t - SWING) / (SLING - SWING)), pull = f.death ? 0 : ease((k.t - SWING) / .2) * (1 - ease((k.t - SLING) / .3));
        const phase = q * TAU * 1.25, swing = Math.sin(phase), edge = 96 * U, radius = Math.min(W * .24, W / 2 - edge);
        if (k.t < SWING) k.x = f.x;
        k.x += (f.goal - k.x) * (1 - Math.exp(-dt * 2));
        f.x = mix(f.x, clamp(k.x, edge + radius, W - edge - radius) + radius * swing, pull * e);
        for (const turn of [.2, .6]) if (!f.death && crossed(SWING + (SLING - SWING) * turn)) { Audio.whoosh(.5); jolt = .25; }
        if (crossed(SLING)) {
          Audio.sling();
          k.flash = 1;
          burst(f.x, f.y, 22, PAPER, 1.6, true);
          jolt = .6;
        }
        // Spins like a top as the ribbons come off it, slowing to a stop the right way up.
        const s = clamp((k.t - SLING) / .95), spin = k.t >= SLING ? TAU * 2 * (1 - (1 - s) ** 3) : 0;
        const bound = ease((k.t - LASH(0)) / .4) * (1 - ease((k.t - SLING) / .2)) * (f.death ? 0 : 1);
        f.pose.roll = Math.cos(phase) * .55 * pull + spin + .07 * bound * Math.sin(k.t * 31);
        f.pose.y = -H * .1 * swing * swing * pull - H * .05 * Math.sin(s * Math.PI);
        f.pose.grip = Math.max(pull, s > 0 && s < 1 ? 1 : 0);
        return Math.max(jolt, .05 * bound);
      }
    },
    { name: 'Express lane', word: 'Sideswiped!', win: 'Mind the gap!', outro: 1.65, fade: .72, blast: [PAPER, YELLOW, '#20f4af', '#e4472f'],
      death: { STOP: .36, EACH: .1, TAP: 1.3 },
      // Knocked backwards until the engine digs in and the carriages concertina. The last one arrives late, and gently.
      die(f, d, crossed) {
        const { x, y, rx } = f.boss, { t, STOP, EACH, TAP, wreck } = d, unit = wreck?.unit || rx / 6.4, mid = x + (wreck?.x || 0);
        if (crossed(.01)) Audio.brakes();
        if (t < STOP) {
          for (let i = 0; i < 2; i++) burst(x + (Math.random() - .5) * W * .7, y + unit * .9, 1, i ? YELLOW : PAPER, 1.1, true);
          return .22;
        }
        for (let i = 0; i < 6; i++) {
          if (!crossed(STOP + EACH * i)) continue;
          const at = mid + (2.2 - 1.05 * i) * unit;
          Audio.crunch(i);
          burst(at, y + unit * (i % 2 ? -.8 : .8), 11, i % 2 ? f.view.accent : YELLOW, 1.5, true);
          boom(at, y + unit * (i % 2 ? -.9 : .9), unit * .75, i % 2 ? PAPER : YELLOW, .16);
          return i ? .4 : .7;
        }
        if (crossed(TAP)) {
          Audio.tink();
          burst(mid - 3.7 * unit, y + .7 * unit, 3, PAPER, .5);
        }
        if (crossed(TAP + .06)) Audio.whistle();
        return t > TAP + .06 ? .3 : 0;
      },
      after(f, crossed) {
        if (crossed(.01)) Audio.boiler();
        for (let i = 0; i < 3; i++) if (crossed(.22 + i * .17)) Audio.bounce(i);
        return 0;
      },
      // Trains charge out of the boss on alternate sides. The first one draws level as the attack lands.
      lead(f) {
        // A train still on its way backs out again.
        if (f.death) { f.rush.u = Math.max(0, f.rush.u - f.death.t * .25); return; }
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
        const { u, side } = f.rush, wash = f.death ? 0 : clamp((u - .47) / .05) * clamp((1 - u) / .4);
        f.x = clamp(f.x - side * W * 1.15 * wash * dt, 60 * U, W - 60 * U);
        f.pose.roll = -side * .75 * wash + Math.sin(f.t * 47) * .07 * wash;
        f.pose.y = Math.sin(f.t * 61) * 8 * U * wash;
      }
    },
    { name: 'Object detection', word: 'Grabbed!', wordY: 95, win: 'Oh no.', outro: 1.9, fade: .74, blast: [PAPER, YELLOW, '#ff8438', '#73faff'],
      death: { SELF: 1, LEGS: 1.16, EACH: .045, CRACK: 1.5 },
      // Panics and labels everything in sight, then looks at itself.
      die(f, d, crossed) {
        const { x, y, rx, ry } = f.boss, tags = d.tags ??= [];
        const aimed = [
          [.2, 'Toaster 97%', () => ({ x: f.x, y: f.y, w: Space.ship.s * 2.1, h: Space.ship.s * 1.15 })],
          [.46, 'Soup 88%', () => {
            const bar = $('.battle-hp').getBoundingClientRect();
            return { x: bar.x + bar.width / 2, y: bar.y + bar.height / 2, w: bar.width + 22, h: bar.height + 20 };
          }],
          [.72, 'Cat 99%', () => ({ x: W * (W <= 760 ? .27 : .2), y: H * .62, w: 150 * U, h: 120 * U })]
        ];
        for (const [i, [at, text, box]] of aimed.entries()) {
          if (!crossed(at)) continue;
          tags.push({ at, text, box });
          const to = box(), far = Math.hypot(to.x - x, to.y - y) || 1;
          d.look = { x: (to.x - x) / far, y: (to.y - y) / far };
          Audio.label(i);
        }
        if (crossed(d.SELF)) {
          d.look = { x: 0, y: 0 };
          d.tags = [{ at: d.SELF, text: 'Target 100%', sure: true, box: () => ({ x: f.boss.x, y: f.boss.y - ry * .42, w: rx * 2.15, h: ry * 1.1 }) }];
          Audio.denied();
          return .2;
        }
        for (let i = 0; i < 9; i++) {
          if (!crossed(d.LEGS + d.EACH * i)) continue;
          Audio.unplug(i);
          burst(x + rx * .8 * Math.sin(i * 2.4), y + ry * .1, 5, i % 2 ? YELLOW : PAPER, .8, true);
          return .18;
        }
        if (crossed(d.CRACK)) {
          Audio.dim();
          burst(x, y - ry * .2, 14, '#73faff', 1.2, true);
          return .4;
        }
        return 0;
      },
      after(f, crossed) {
        if (!crossed(.24)) return 0;
        Audio.splat();
        return .7;
      },
      // Tentacles haul the ship up to the eye, which labels it wrongly and throws it back.
      lead(f, dt) {
        if (f.death) {
          // Lets go of the ship, or drops the idea if it hadn't caught it yet.
          const g = f.grab;
          if (g.t < RELEASE) g.t = g.t > .42 ? RELEASE : 2.69;
          g.t = Math.min(2.69, g.t + dt);
          return;
        }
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
    { name: 'Meltdown', word: 'Submerged!', win: 'Just a phase.', outro: 1.72, fade: .5, blast: [PAPER, '#9eff14', '#8c93ad', '#448fff'],
      death: { SET: .42, CRACK: .94, FINE: 1.16, GRAIN: 1.42 },
      // It boils over, sets hard mid-writhe, cracks finer and finer into granules, and the wind takes the powder.
      die(f, d, crossed) {
        const { x, y, rx, ry } = f.boss, { t, SET, CRACK, FINE, GRAIN } = d;
        if (crossed(.02)) {
          if (f.brew.wrap > .3) burst(f.x, f.y, 26, '#9eff14', 1.5);
          Audio.boil();
        }
        if (crossed(SET)) Audio.curdle();
        if (crossed(CRACK) || crossed(FINE)) {
          Audio.crackle();
          return .35;
        }
        if (crossed(GRAIN)) {
          burst(x, y, 20, '#9eff14', 1.3);
          return .4;
        }
        if (t < SET) {
          if (Math.random() < .5) burst(x + (Math.random() - .5) * 1.4 * rx, y + (Math.random() - .5) * ry, 2, '#9eff14', .9);
          return .16;
        }
        return t > CRACK ? .14 : 0;
      },
      after(f, crossed) {
        if (crossed(.14)) Audio.scatter();
        return 0;
      },
      // The ship goes through every phase: swallowed in liquid, set in rock, hammered into granules,
      // then the powder is sucked into the maw to charge the next round.
      lead(f, dt) {
        const b = f.brew ??= { n: 0, t: 0, was: 0, wrap: 0, x: f.x, drop: 0, kick: 0, side: 1 };
        b.was = b.t;
        if (f.death) {
          if (b.t < BREAK) b.t = b.t > CAST ? BREAK : BREW;
          b.t += dt;
          Object.assign(b, { hold: 0, set: 0, feed: 0, slam: [0, 0], grain: b.t - BREAK });
          return;
        }
        const at = f.landed ? f.held + CAST : f.t, n = Math.floor(at / BREW);
        if (b.n !== n) {
          b.n = n;
          b.was = 0;
          Audio.engulf();
        }
        const t = b.t = at - n * BREW;
        b.hold = ease((t - .24) / .2) * (1 - ease((t - SETS) / .18));
        b.set = t < BREAK ? clamp((t - SETS) / .26) : 0;
        b.crack = BLOWS.filter(blow => t >= blow).length / BLOWS.length;
        // One limb, then the other, then both.
        b.slam = [0, 1].map(limb => Math.max(...BLOWS.map((blow, i) => {
          if (i < 2 && i !== limb) return 0;
          return t < blow ? clamp(1 - (blow - t) / .13) ** 2 : 1 - ease((t - blow - .05) / .2);
        })));
        b.grain = t - BREAK;
        b.feed = ease((t - BREAK - .5) / .25) * (1 - ease((t - BREAK - 1.2) / .2));
      },
      move(f, e, dt) {
        const b = f.brew, held = !f.death && b.t >= CAST && b.t < BREAK, crossed = at => b.was < at && b.t >= at;
        b.wrap = held ? b.wrap + (1 - b.wrap) * (1 - Math.exp(-dt * 13)) : 0;
        b.kick *= Math.exp(-dt * 9);
        let jolt = 0;
        if (crossed(CAST)) {
          b.x = f.x;
          burst(f.x, f.y, 12, '#9eff14', 1);
          jolt = .3;
        }
        if (f.death) {
          b.drop *= Math.exp(-dt * 6);
          f.pose.y = b.drop;
          return 0;
        }
        if (crossed(SETS)) Audio.curdle();
        BLOWS.forEach((blow, i) => {
          if (!crossed(blow)) return;
          b.side = i % 2 ? -1 : 1;
          b.kick = 1;
          Audio.pound(i);
          burst(f.x - b.side * 30 * U, f.y - 40 * U, 10 + 8 * i, i % 2 ? '#8c93ad' : PAPER, 1.3 + .4 * i);
          burst(f.x, f.y - 30 * U, 6, '#9eff14', 1.6, true);
          jolt = .4 + .2 * i;
        });
        if (crossed(BREAK + .5)) Audio.slurp();
        // Afloat it can be nudged. Set in rock it drops like a stone.
        const loose = 1 - b.set;
        b.x = clamp(b.x + loose * clamp(f.goal - b.x, -W * .12 * dt, W * .12 * dt) + b.side * b.kick * W * .1 * dt, 90 * U, W - 90 * U);
        if (held) f.x += (b.x - f.x) * e;
        const sink = held ? H * (b.set ? .035 : -.05 * ease((b.t - CAST) / .4)) : 0;
        b.drop += (sink - b.drop) * (1 - Math.exp(-dt * (b.set ? 16 : 7)));
        // The storm throws it about until the maw takes the powder.
        const storm = b.grain > 0 ? 1 - ease((b.grain - .45) / .4) : 0;
        f.pose.roll = b.wrap * loose * .6 * Math.sin(f.t * 3.4) + .16 * b.set + b.side * .34 * b.kick + storm * .42 * Math.sin(b.grain * 13);
        f.pose.y = b.drop + H * .035 * b.kick + storm * H * .018 * Math.sin(b.grain * 21);
        f.pose.sx = 1 + .07 * b.wrap * loose * Math.sin(f.t * 7);
        f.pose.sy = 2 - f.pose.sx;
        return Math.max(jolt, storm * .1);
      }
    }
  ];

  /* ---------- fight ---------- */

  // grip holds off the steering bank. burn lengthens the engine flames.
  const restPose = () => ({ y: 0, z: 0, sx: 1, sy: 1, roll: 0, hide: false, grip: 0, burn: 0 });

  function spit(f, size) {
    const h = f.hole, to = clamp(f.boss.x + h.side * W * .19, 70 * U, W - 70 * U);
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
      muzzle: 0, recoil: 0, push: { x: 0, y: -1 }, wound: { x: 0, y: 0 }, stop: 0, dying: 0, mark: 0, ember: 0, finisher: false,
      boss: { x: W / 2, y: H * .4, rx: 100, ry: 100 },
      // Wingtip on either side, following the ship as it rolls or gets squeezed.
      gun(side) {
        const { hide, sx, roll } = this.pose;
        const reach = side * (hide ? 12 * U : Space.ship.s * .93 * sx);
        return { x: this.x + reach * Math.cos(roll), y: this.y + 4 * U + reach * Math.sin(roll) };
      }
    };
    aim.down = false;
    // Pick up from the visitor's cursor. Touch and keyboard start on the boss.
    if (!aim.seen) { aim.x = W / 2; aim.y = H * .4; }
    keys.clear();
    hud.hidden = false;
    hud.style.setProperty('--acc', view.accent);
    $('.battle-name').textContent = 'Special attack: ' + fight.attack.name;
    paint();
    document.body.classList.add('fighting');
    Audio.attack(st.idx);
  }

  function paint(hp = fight.hp) {
    $('.battle-hp i').style.transform = `scaleX(${Math.max(0, hp / HP)})`;
  }

  function callout(f, text) {
    return { text, x: f.x, y: f.base + (f.attack.wordY ?? -150) * U, age: 0, size: clamp(62 * U, 34, 66) };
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
    debris(f, x, y, 54, 2);
    for (const [n, c] of [[14, f.view.accent], [14, PAPER], [22, YELLOW]]) burst(x, y, n, c, 2.6, true);
    f.recoil = 2;
    boom(x, y, clamp(rx * 1.1, 110 * U, Math.min(H * .25, W * .3)) * (STUFF[f.st.idx].blast || 1), f.view.accent, f.attack.blast ? .5 : .95);
    for (const c of f.attack.blast || []) burst(x, y, 9, c, 2.7, true);
    // Smaller blasts ripple across the wreck.
    for (let i = 0; i < (f.attack.blast ? 0 : 5); i++) {
      const a = i * 2.4, r = .5 + .12 * i;
      boom(x + Math.cos(a) * rx * r, y + Math.sin(a) * f.boss.ry * r, rx * (.5 - .05 * i), f.view.accent, .6, .1 + i * .09);
    }
    if (f.landed) burst(f.x, f.y, 24, f.st.idx === 7 ? '#d9f6ff' : f.view.accent, 1.1);
    words = [];
    if (!f.attack.late) shout(f);
    Audio.explode();
    f.done(true, f.attack.linger || .52);
  }

  // Sits where the health bar was, clear of the wreck.
  function shout(f) {
    if (f.hushed) return;
    words.push({ text: f.attack.win, x: W / 2, y: clamp(H * .15, 84, 126), age: 0, size: clamp(66 * U, 40, 66) });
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

  // What each boss is made of, for the pieces that come off it. Hot ones smoke where they were hit.
  // A smaller blast leaves room for the words or dust a boss breaks into.
  const STUFF = [
    { colors: ['#73faff', '#f4ffff', '#2aa7e8', '#b98cff'], long: 1.9, ring: true },
    { colors: ['#ff6a1f', '#e0263f', '#6b2a9c', '#ffb43a'], long: 1.5, smoke: true },
    { colors: ['#c9a6ff', '#6a3fd0', '#ffb52e', '#fff1d0'], long: 1.7, ring: true },
    { colors: ['#ffb52e', '#ff7a1c', '#fff3c4', '#ffd23f'], long: 1 },
    { colors: ['#22c7c0', '#ffc93c', '#ff5a36', '#8ee03a', '#a06bff'], long: 2.6, blast: .5 },
    { colors: ['#3fe0bd', '#fff0c8', '#5a3fc4', '#ffbd33'], long: 1.4, smoke: true, ring: true },
    { colors: ['#ff6a1f', '#ffe9bd', '#33308f', '#e8392b'], long: 1.4, smoke: true, ring: true },
    { colors: ['#2446c8', '#9eff14', '#8c93ad', '#5fb4ff'], long: 1, blast: .55 }
  ];

  // Inked pieces that tumble and fall. With a heading they fan out around it.
  function debris(f, x, y, n, power, heading) {
    const { colors, long } = STUFF[f.st.idx];
    for (let i = 0; i < n; i++) {
      const a = heading === undefined ? Math.random() * TAU : heading + (Math.random() - .5) * 2.1;
      const v = (.25 + Math.random()) * 430 * U * power, size = Math.random();
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (5 + 11 * size * size) * U * Math.sqrt(power), color: colors[i % colors.length],
        age: 0, life: .6 + Math.random() * .6, spin: Math.random() * TAU, long, chunk: true });
    }
  }

  function burst(x, y, n, color, power, streak = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = (.15 + Math.random()) * 420 * U * power;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (3 + Math.random() * (streak ? 3 : 9)) * U * Math.sqrt(power), color, age: 0, life: .35 + Math.random() * .5 * Math.min(power, 1.9), spin: a, streak });
    }
    if (sparks.length > 260) sparks.splice(0, sparks.length - 260);
  }

  // Streaks falling into the boss.
  function inhale(f, n, far = 1.2) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, r = f.boss.rx * (far + Math.random()), life = .3;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      sparks.push({ x: f.boss.x + x, y: f.boss.y + y, vx: -x / life * 1.25, vy: -y / life * 1.25, r: (3 + Math.random() * 5) * U, color: i ? f.view.accent : PAPER, age: 0, life, spin: a, streak: true });
    }
  }

  // Distance from the middle of the boss, where 1 is its outline.
  const reachOf = (f, x, y) => Math.hypot((x - f.boss.x) / f.boss.rx, (y - f.boss.y) / f.boss.ry);

  function strike(f, b) {
    burst(b.x, b.y, 5, PAPER, 1.3 * b.power, true);
    if (b.volley.spent || f.dying) return 0;
    b.volley.spent = true;
    f.hp--;
    f.hit = 1;
    f.mark = 1;
    const speed = Math.hypot(b.vx, b.vy) || 1, stuff = STUFF[f.st.idx];
    f.push = { x: b.vx / speed, y: b.vy / speed };
    f.recoil = b.power;
    f.wound = { x: clamp((b.x - f.boss.x) / f.boss.rx, -.55, .55), y: clamp((b.y - f.boss.y) / f.boss.ry, -.55, .55) };
    // Pieces spray back out of the hole, towards the gun.
    debris(f, b.x, b.y, Math.round(13 * b.power), 1.1 * b.power, Math.atan2(-b.vy, -b.vx));
    burst(b.x, b.y, 7, YELLOW, 1.7 * b.power, true);
    boom(b.x, b.y, 80 * U * b.power, f.view.accent, .6);
    if (stuff.ring) Audio.clink(3);
    paint();
    if (f.hp <= 0) {
      // Hold on the last hit for a beat before the boss goes up.
      f.dying = f.attack.outro || .2;
      f.stop = .17;
      if (f.attack.death) f.death = { t: 0, ...f.attack.death };
    } else {
      f.finisher = true;
      f.stop = .09;
    }
    Audio.hit();
    return .3 * b.power;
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
      f.x0 = f.stuck = from;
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
    if (f.finisher && !f.death && (f.ember += dt) > .16) {
      f.ember = 0;
      const a = Math.random() * TAU, r = Math.random() * .6;
      burst(f.boss.x + Math.cos(a) * f.boss.rx * r, f.boss.y + Math.sin(a) * f.boss.ry * r, 2, YELLOW, .45);
      const x = f.boss.x + f.wound.x * f.boss.rx, y = f.boss.y + f.wound.y * f.boss.ry;
      if (STUFF[f.st.idx].smoke) booms.push({ x, y, r: (19 + 9 * Math.random()) * U, color: f.view.accent, life: .95, age: 0, spin: a, smoke: true, vx: (Math.random() - .5) * 50 * U, vy: -95 * U });
      else debris(f, x, y, 1, .4);
    }
    if (f.death) {
      const before = f.death.t;
      f.death.t += dt;
      jolt = Math.max(jolt, f.attack.die(f, f.death, at => before < at && f.death.t >= at) || 0);
    }
    if (f.dying && (f.dying -= dt) <= 0) finish(true);
    return jolt;
  }

  function stroke(width, color) { ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); }

  // A detection label, yellow once it is certain.
  function plate(text, x, y, sure) {
    ctx.font = `700 ${Math.round(clamp(24 * U, 16, 26))}px ui-monospace, monospace`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const width = ctx.measureText(text).width + 20;
    x = clamp(x, 8, W - width - 8);
    y = Math.min(y, H - 46);
    ctx.fillStyle = INK; ctx.fillRect(x - 4, y - 4, width + 8, 42);
    ctx.fillStyle = sure ? YELLOW : '#73faff'; ctx.fillRect(x, y, width, 34);
    ctx.fillStyle = INK; ctx.fillText(text, x + 10, y + 18);
  }

  // Keep the reticle, detection label and lettering crisp above the 3D scene.
  function drawFight(f) {
    if (f.st.idx === 6 && f.landed && f.grab.t > .8 && f.grab.t < RELEASE) {
      const { t, guess } = f.grab, sure = Math.min(97, Math.round(31 + (t - .8) * 130));
      plate(`${guess} ${sure}%`, f.x - 128 * U, f.y + 90 * U, sure > 96);
    }
    for (const { at, text, box, sure } of f.death?.tags || []) {
      const { x, y, w, h } = box(), grow = 1 + .5 * (1 - ease((f.death.t - at) / .12));
      const wide = w * grow / 2, tall = h * grow / 2, arm = Math.min(wide, tall) * .5;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(x + sx * (wide - arm), y + sy * tall);
        ctx.lineTo(x + sx * wide, y + sy * tall);
        ctx.lineTo(x + sx * wide, y + sy * (tall - arm));
      }
      ctx.lineJoin = 'miter';
      stroke(9, INK); stroke(4, sure ? YELLOW : '#73faff');
      plate(text, x - wide, y + tall + 8, sure);
    }
    // Corners close in on the boss when the guns have been quiet, to show where to shoot.
    const quiet = f.landed && !f.death ? clamp((f.lastFire - NUDGE_MS) / 250) : 0;
    if (quiet) {
      const beat = .5 + .5 * Math.sin(f.t * 7), { x, y, rx, ry } = f.boss;
      const half = clamp(Math.min(rx, ry) * .6, 44, 84) + 8 * beat, arm = half * .4;
      ctx.globalAlpha = quiet * (.65 + .35 * beat);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(x + sx * (half - arm), y + sy * half);
        ctx.lineTo(x + sx * half, y + sy * half);
        ctx.lineTo(x + sx * half, y + sy * (half - arm));
      }
      stroke(10, INK); stroke(5, YELLOW);
      ctx.globalAlpha = 1;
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
    if (f?.stop > 0 && !f.over) dt *= .2;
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
      if (s.chunk) s.vy += 620 * U * dt;
    }
    sparks = sparks.filter(s => s.age < s.life);
    for (const b of booms) {
      b.age += dt;
      if (b.smoke) { b.x += b.vx * dt; b.y += b.vy * dt; }
    }
    booms = booms.filter(b => b.age < b.life);
    for (const w of words) {
      w.age += dt;
      const pop = 1 + .5 * Math.max(0, 1 - w.age * 6);
      ctx.save();
      ctx.globalAlpha = clamp((1.15 - w.age) * 4);
      ctx.font = `${Math.round(w.size)}px Bangers, Impact, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // Stay clear of the route dots on the right.
      const right = W - (W <= 760 ? 52 : 80), width = ctx.measureText(w.text).width * pop + 24;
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
    skip() { if (busy()) finish(false); },
    get active() { return busy(); },
    get stage() { return fight?.st; },
    get view() { return fight; },
    get effects() {
      if (!fight && !sparks.length && !booms.length) return null;
      return { bolts: fight?.death?.echoes || bolts, sparks, booms, unit: U, charge: fight ? clamp(fight.t / CAST) : 0 };
    },
    // The brightest explosion right now, for whatever it should light up.
    get glare() {
      let best = null;
      for (const { x, y, r, color, life, age, smoke } of booms) {
        if (smoke) continue;
        const power = age < 0 || age > life ? 0 : (1 - age / life) ** 2 * Math.min(1, r / (130 * U));
        if (power > (best?.power || .02)) best = { x, y, color, power };
      }
      return best;
    },
    // The click that ends a fight must not also fire a free-flight shot.
    get justEnded() { return performance.now() - endedAt < 500; },
    start, cancel,
    palette: i => STUFF[i].colors,
    // The page needs the space the win word is using.
    hush() {
      if (fight) fight.hushed = true;
      for (const w of words) w.age = Math.max(w.age, 1);
    },
    update(ms) {
      if (fight) fight.recoil *= Math.exp(-seconds(ms) * 9);
      if (busy()) return step(seconds(ms));
      if (!fight) return 0;
      const f = fight, before = 1 - f.k;
      f.k -= seconds(ms) * (f.attack.fade || 1.4);
      if (f.k <= 0) fight = null;
      return f.attack.after?.(f, at => before < at && 1 - f.k >= at) || 0;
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
