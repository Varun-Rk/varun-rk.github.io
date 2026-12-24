(() => {
  'use strict';

  const Space = window.VMSpace;
  const Audio = window.VMAudio;
  const Battle = window.VMBattle;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  // Per-frame smoothing rates are tuned at 60fps; this keeps them the same at any frame rate.
  const follow = (rate, dt) => 1 - Math.pow(1 - rate, dt / 16.67);
  const easeInOut = t => -(Math.cos(Math.PI * t) - 1) / 2;
  const easeOut = t => 1 - (1 - t) ** 3;
  const easeBack = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
  const $ = s => document.querySelector(s);

  const IMPACT = Space.IMPACT;
  const TIMING = {
    cockpit: { in0: 0, in1: 0, r0: 0, r1: 0.63, out: 0.86 },
    meteor: { in0: IMPACT + 0.01, in1: IMPACT + 0.09, r0: IMPACT + 0.1, r1: 0.85, out: 0.87 },
    panel: { in0: 0.04, in1: 0.18, r0: 0.2, r1: 0.84, out: 0.87 },
    sun: { in0: 0.38, in1: 0.54, r0: 0.56, r1: 0.95, out: 0 }
  };
  const timing = type => TIMING[type] || TIMING.panel;

  let meteorCount = 0;
  const stages = [...document.querySelectorAll('.stage')].map((el, i) => {
    const type = el.dataset.type;
    const st = {
      el, i, type,
      id: el.id,
      label: el.dataset.label,
      len: Number(el.dataset.len) || 240,
      frame: el.querySelector('.frame'),
      triggers: [...el.querySelectorAll('[data-at]')].map(n => ({
        n,
        base: Number(n.dataset.at),
        at: Number(n.dataset.at),
        until: n.dataset.until ? Number(n.dataset.until) : Infinity,
        sound: n.dataset.sound,
        on: false
      })),
      tilt: i % 2 ? 0.6 : -0.6,
      side: i % 2 ? 1 : -1,
      top: 0, h: 0, p: -1, prev: -1, overflow: 0, R: 0,
      key: '', live: false,
      hold: 0, play: 0, watched: false, cleared: false
    };
    if (type === 'meteor') {
      st.idx = meteorCount++;
      st.code = String(st.idx + 1).padStart(2, '0');
      st.arrival = el.dataset.arrival || 'meteor';
      st.steps = el.querySelectorAll('.flow li').length;
    }
    return st;
  });
  const last = stages[stages.length - 1];

  const state = {
    time: 0, dt: 16, speed: 0.8, slowmo: 0, warp: 0, shake: 0, flash: 0, focus: 0, progress: 0,
    pointer: { x: 0, y: 0 },
    stages: stages.map(st => ({
      accent: st.el.style.getPropertyValue('--acc'), type: st.type, p: -1, R: 0, side: st.side, idx: st.idx, arrival: st.arrival,
      label: st.code && st.label.toUpperCase(), num: st.code && 'Mission ' + st.code
    }))
  };

  let vh = window.innerHeight;
  let maxScroll = 1;
  // Everything on screen is pinned and driven from this eased copy of scrollY, so uneven wheel and
  // trackpad deltas turn into steady motion.
  const SCROLL_EASE_MS = 110;
  const STEP_SCROLL = 0.42; // screens of scrolling per animation step
  const MIN_STEP_MS = 1100;
  let smoothY = window.scrollY;
  let snap = true;
  let replay = null;
  function stopReplay() { replay = null; }
  for (const event of ['wheel','touchstart','pointerdown','keydown','resize']) {
    window.addEventListener(event,stopReplay,{passive:true});
  }
  let lastY = window.scrollY;
  let vel = 0;
  let lastT = 0;
  let current = null;
  const pointerTarget = { x: 0, y: 0 };

  /* ---------- layout ---------- */

  function offsetInFrame(node,frame) {
    let offset=0;
    for(let n=node; n && n!==frame; n=n.offsetParent) offset+=n.offsetTop;
    return offset;
  }

  function layout() {
    vh = window.innerHeight;
    const css = getComputedStyle(document.documentElement);
    const avail = vh - parseFloat(css.getPropertyValue('--top')) - parseFloat(css.getPropertyValue('--bottom'));
    for (const st of stages) {
      const fh = st.frame.offsetHeight, fw = st.frame.offsetWidth;
      st.overflow = Math.max(0, fh - avail);
      st.visibleHeight = fh - st.overflow;
      if (st.type === 'cargo') st.tilt = fw <= 620 ? 0 : st.side * .6;
      st.R = 0.58 * Math.max(fw, Math.min(fh, avail));
      st.base = Math.round((st.len / 100) * vh + st.overflow * 1.6);
      if (st === last) st.base += vh;
      if (st.steps && !reduce) st.hold = Math.round(st.steps * vh * STEP_SCROLL);
      st.h = st.base + st.hold;
      st.el.style.height = st.h + 'px';
      // Keep native fragment alignment in sync with readPoint on initial load.
      if (st.type === 'chapter' || st.type === 'meteor' || st.type === 'belt' || st.type === 'cargo' || st.id === 'about') st.el.style.scrollMarginTop = (st.top - readPoint(st)) + 'px';
    }
    for (const st of stages) {
      st.top = st.el.offsetTop;
      st.key = '';
      const T = timing(st.type);
      for (const tr of st.triggers) {
        tr.at = tr.base;
        if (!st.frame.contains(tr.n)) continue;
        if (st.type === 'cargo') {
          // Cache the canvas windows, independent of the cartridge entrance.
          const visual = tr.n.querySelector('.rack-visual');
          tr.top = offsetInFrame(visual,st.frame);
          tr.bottom = tr.top + visual.offsetHeight;
        }
        if (!st.overflow) continue;
        // On a panel taller than the screen, wait until the element has panned into view.
        const off = offsetInFrame(tr.n,st.frame);
        if (st.type === 'cargo' && off <= avail * .92) continue;
        tr.at = Math.max(tr.base, T.r0 + (T.r1 - T.r0) * clamp((off - avail * 0.92) / st.overflow));
      }
    }
    maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
    if (flight) flight.layout();
  }

  /* ---------- ports of call flight path ---------- */

  const flight = (() => {
    const root = $('.flight');
    if (!root) return null;
    const st = stages.find(o => o.frame.contains(root));
    const mount = root.querySelector('.flight-model');
    const svg = root.querySelector('.flight-path');
    const trail = svg.querySelector('rect');
    const icon = root.querySelector('.flight-ship');
    const stops = [...root.querySelectorAll('.stop')].map(node => ({ node, leg: node.closest('.leg') }));
    const pose = { stops, ship: {}, time: 0, top: 0, pointer: { x: 0, y: 0 } };
    let route, visible, inset, left, first, last, startPan, endPan;
    let previous = null, thrust = 0, elapsed = 0;

    function layout() {
      left = mount.offsetLeft;
      // The narrow canvas has a little extra room on the left for orbiting
      // satellites. Measure the lane independently of that extra space.
      const narrow = left <= 0;
      const bleed = narrow ? -left : 0;
      const width = mount.offsetWidth - bleed;
      st.tilt = narrow ? 0 : st.side*.6;
      visible = st.frame.offsetHeight - st.overflow;
      inset = offsetInFrame(root, st.frame);
      pose.ship.size = width * (narrow ? .185 : .126);
      route = [];
      for (const [i, stop] of stops.entries()) {
        const node = stop.node;
        let x = node.offsetWidth / 2;
        for (let n = node; n && n !== root; n = n.offsetParent) {
          x += n.offsetLeft + n.offsetParent.clientLeft;
        }
        stop.x = x - left;
        stop.y = offsetInFrame(node, root) + node.offsetHeight / 2;
        stop.r = node.offsetWidth / 2;
        // Weave between planets. On phones the route curves back into the
        // empty part of the margin between successive entries.
        if (narrow && i) {
          const gap = stop.y - stops[i-1].y;
          const bend = .49 * clamp((gap / width - 1.14) / 1.25);
          route.push({ x: bleed+width*(.76-bend), y: stop.y-gap/2 });
        }
        route.push({ x: bleed+width * (narrow ? .76 : i%2 ? .7 : .3), y: stop.y });
      }
      first = stops[0].y;
      last = stops[stops.length-1].y;
      startPan = Math.max(0, inset + first - visible*.43);
      endPan = Math.min(st.overflow, inset + last - visible*.43);
      mount.style.height = Math.ceil(Math.min(vh+180, last+width*.7+90)) + 'px';

      // A cubic with vertical end tangents and linear Y. The rocket can
      // follow this exact path without getPointAtLength reads on every frame.
      let path = `M${route[0].x+left} ${first}`;
      for (let i=1; i<route.length; i++) {
        const a=route[i-1], b=route[i], dy=(b.y-a.y)/3;
        path += ` C${a.x+left} ${a.y+dy} ${b.x+left} ${b.y-dy} ${b.x+left} ${b.y}`;
      }
      svg.setAttribute('width',root.offsetWidth);
      svg.setAttribute('height',root.offsetHeight);
      for (const line of svg.querySelectorAll('path')) line.setAttribute('d',path);
      previous = null;
    }

    function update(dt) {
      if (st.p < 0 || st.p >= 1) return;
      const {r0,r1} = timing(st.type);
      const read = clamp((st.p-r0)/(r1-r0));
      const pan = read*st.overflow;
      const t = endPan > startPan ? clamp((pan-startPan)/(endPan-startPan)) : read;
      const y = lerp(first,last,t);
      const top = Math.max(-60,pan-inset-80);
      const changed = previous !== y || pose.top !== top;
      if (changed) {
        let i=1;
        while (i < route.length-1 && route[i].y < y) i++;
        const a=route[i-1], b=route[i], u=(y-a.y)/(b.y-a.y);
        const x=lerp(a.x,b.x,u*u*(3-2*u));
        const slope=6*u*(1-u)*(b.x-a.x)/(b.y-a.y);
        const angle=180-Math.atan(slope)*180/Math.PI;
        Object.assign(pose.ship,{x,y,angle,bank:clamp((angle-180)/55,-1,1)});
        icon.style.transform = `translate(${(x+left).toFixed(1)}px, ${y.toFixed(1)}px) rotate(${angle.toFixed(1)}deg)`;
        trail.setAttribute('height',y.toFixed(1));
        let landed = false;
        for (const stop of stops) {
          if (!stop.leg) continue;
          const on = y >= stop.y - stop.r*.5;
          if (on === stop.on) continue;
          stop.on = on;
          stop.leg.classList.toggle('on',on);
          if (on) landed = true;
        }
        if (landed && previous !== null && y > previous && st.live) Audio.click();
      }
      const speed = previous === null ? 0 : clamp(Math.abs(y-previous)*3/Math.max(1,dt));
      previous = y;
      // A jump to the end of the last role can skip the final rendered frame.
      // Park the canvas there, out of sight, until we scroll back to the map.
      const pastMap = top > last+180;
      if (changed) {
        mount.style.visibility = pastMap ? 'hidden' : '';
        if (!pastMap) mount.style.transform = `translateY(${top.toFixed(1)}px)`;
      }
      pose.top = top;
      if (!window.drawPortMap || pastMap) return;
      thrust = lerp(thrust,speed,follow(.16,dt));
      elapsed += dt;
      const animate = !reduce && (changed || elapsed >= 28);
      if (animate) {
        pose.time += elapsed*.001;
        pose.pointer = state.pointer;
        pose.ship.thrust = thrust;
        elapsed = 0;
      } else if (reduce) pose.ship.thrust = 0;
      try {
        window.drawPortMap(mount,pose,changed || animate);
      } catch (error) {
        console.warn('Using the illustrated flight path',error);
        mount.classList.remove('show-model');
        window.drawPortMap = null;
      }
    }

    function currentRole() {
      const job = offsetInFrame(stops[stops.length-1].leg, st.frame);
      panTo(st, Math.max(inset + last - visible*.23, job - visible*.36));
    }
    st.frame.querySelector('.port-jump').addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      currentRole();
    });
    return { layout, update, currentRole };
  })();

  /* ---------- Pilot's log ---------- */

  let logTime = 0;
  const log = $('#about .log');
  const pass = log.querySelector('.idwrap');
  const flip = log.querySelector('.id-turn');
  function turnPass(turned) {
    pass.classList.toggle('turned', turned);
    flip.setAttribute('aria-pressed', String(turned));
  }
  flip.hidden = false;
  flip.addEventListener('click', () => {
    turnPass(!pass.classList.contains('turned'));
    Audio.click();
  });

  if (!reduce) {
    const pause = log.querySelector('.log-pause');
    const replayLog = log.querySelector('.log-replay');
    log.querySelector('.log-controls').hidden = false;
    function pauseLog(paused) {
      log.classList.toggle('paused', paused);
      pause.firstElementChild.textContent = paused ? '▶' : 'Ⅱ';
      pause.lastChild.textContent = paused ? ' Resume' : ' Pause';
    }
    pause.addEventListener('click', () => {
      pauseLog(!log.classList.contains('paused'));
      Audio.click();
    });
    replayLog.addEventListener('click', () => {
      pauseLog(false);
      logTime = 0;
      turnPass(false);
      // Restart even completed one-shot animations without changing the scroll position.
      log.classList.add('restarting');
      void log.offsetWidth;
      log.classList.remove('restarting');
      if (log.querySelector('.gauge.on')) Audio.odo();
      else Audio.pop();
    });
  }

  /* GitHub contributions, fetched daily at deploy. */

  const MOBILE_WEEKS = 26;

  function drawHours(root, { total, start, counts, levels }) {
    if (!Array.isArray(counts) || !counts.length || !Number.isFinite(total) ||
        !/^[0-4]+$/.test(levels) || levels.length !== counts.length) return;
    const first = new Date(start + 'T00:00:00Z');
    if (!Number.isFinite(first.getTime()) || !counts.every(Number.isInteger)) return;
    const pad = first.getUTCDay();
    const weeks = Math.ceil((pad + counts.length) / 7);
    const old = w => (w < weeks - MOBILE_WEEKS ? ' old' : '');
    const cells = [];
    for (let i = 0; i < pad; i++) cells.push(`<i class="pad${old(0)}"></i>`);
    counts.forEach((n, d) => {
      const w = Math.floor((pad + d) / 7);
      const day = new Date(first.getTime() + d * 864e5).toISOString().slice(0, 10);
      cells.push(`<i class="l${levels[d]}${old(w)}" title="${n} on ${day}"></i>`);
    });
    const grid = root.querySelector('.hours-grid');
    grid.innerHTML = cells.join('');
    grid.setAttribute('aria-label', `${total} GitHub contributions in the last year`);
    root.querySelector('.hours-total').textContent = total.toLocaleString('en-IN');
    grid.hidden = false;
    root.querySelector('.hours-head p').hidden = false;
    root.querySelector('.hours-legend').hidden = false;
    root.querySelector('.hours-route').style.display = 'none';
  }

  const hours = $('.hours');
  if (hours) {
    // Opening index.html directly can't fetch a sibling file in Safari.
    const calendar = location.protocol === 'file:'
      ? 'https://varun-rk.github.io/assets/data/contributions.json'
      : 'assets/data/contributions.json';
    fetch(calendar, { referrerPolicy: 'no-referrer' })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(data => { drawHours(hours, data); layout(); })
      .catch(() => {});
  }

  /* ---------- per-stage choreography ---------- */

  // A mission's scroll range has a held stretch at its reading point: the card stays still
  // while scrolling plays the animation, then the rest of the range carries on.
  const holdStart = st => st.top + st.base * timing(st.type).r0;

  function scrollAt(st, p, afterHold = p > timing(st.type).r0) {
    return st.top + st.base * p + (afterHold ? st.hold : 0);
  }

  function progressOf(st, y) {
    const span = st === last ? Math.max(1, st.base - vh) : st.base;
    const held = st.hold ? clamp(y - holdStart(st), 0, st.hold) : 0;
    return clamp((y - held - st.top) / span, -1, 2);
  }

  // Where the boss stops and the fight starts: close enough to fill the sky, before its flyby.
  const fightPoint = st => st.top + st.base * IMPACT * (st.idx ? .6 : .68);

  // Returns the furthest point the flight may reach this frame. Scrolling can't outrun
  // an animation that hasn't been watched; jumps from links and buttons can.
  function scrollLimit(dt) {
    for (const st of stages) {
      if (!st.hold) continue;
      if (Battle && !st.cleared && smoothY <= fightPoint(st) + 1) return fightPoint(st);
      if (st.watched) continue;
      const start = holdStart(st), end = start + st.hold;
      if (smoothY >= end) continue;
      return Math.min(end, Math.max(smoothY, start) + st.hold * dt / (st.steps * MIN_STEP_MS));
    }
    return Infinity;
  }

  const ENTER = {
    meteor: t => ({ scale: 0.8 + 0.2 * easeBack(t) }),
    probe: t => ({
      extra: ` perspective(1600px) rotateX(${(-82 * (1 - easeOut(t))).toFixed(2)}deg)`,
      origin: t < 1 ? '50% 0' : ''
    }),
    signal: t => {
      const w = easeOut(clamp(t / 0.35)), h = easeOut(clamp((t - 0.35) / 0.65));
      return { extra: ` scale(${lerp(0.04, 1, w).toFixed(4)}, ${lerp(0.012, 1, h).toFixed(4)})`, flicker: t > 0 && t < 1 };
    },
    star: (t, st) => {
      const e = easeOut(t);
      return {
        tx: st.side * window.innerWidth * 0.6 * (1 - e),
        extra: ` skewX(${(-st.side * 16 * (1 - e)).toFixed(2)}deg)`,
        filter: t < 1 ? `brightness(${(1 + 2.2 * (1 - e)).toFixed(2)}) saturate(${(2 - e).toFixed(2)})` : ''
      };
    },
    plug: t => ({ scale: lerp(0.05, 1, easeOut(t)), origin: t < 1 ? '50% -20%' : '' }),
    scan: t => {
      const e = easeOut(t);
      return { scale: 1.07 - 0.07 * e, filter: t < 1 ? `blur(${(14 * (1 - e)).toFixed(1)}px)` : '' };
    },
    moons: t => {
      if (t >= 1) return {};
      const h = [0, 1, 2].map(i => (easeOut(clamp(t * 1.5 - i * 0.25)) * 100).toFixed(1) + '%');
      return { clip: `polygon(0 0, 100% 0, 100% ${h[2]}, 66.7% ${h[2]}, 66.7% ${h[1]}, 33.3% ${h[1]}, 33.3% ${h[0]}, 0 ${h[0]})` };
    },
    station: t => {
      const gap = (50 * (1 - easeInOut(t))).toFixed(2);
      return { clip: t < 1 ? `inset(-20px ${gap}% -20px ${gap}%)` : '' };
    }
  };

  // DOM writes wait until the canvas has drawn: canvas text reads computed style, and a pending
  // write would force a full style recalc in the middle of the frame.
  const writes = [];
  const write = fn => writes.push(fn);
  function flushWrites() {
    for (const fn of writes) fn();
    writes.length = 0;
  }

  function crawl(st) {
    const p = st.p;
    let op = p <= 0 || p >= 1 ? 0 : clamp(p / 0.06) * clamp((1 - p) / 0.1);
    if (op < 0.01) op = 0;
    const key = op ? `${op.toFixed(3)}|${p.toFixed(4)}` : '0';
    if (key !== st.key) {
      st.key = key;
      const t = reduce ? 0 : clamp(p).toFixed(4);
      write(() => {
        st.frame.style.opacity = op;
        st.frame.style.setProperty('--t', t);
      });
    }
    return op;
  }

  function apply(st, shakeX, shakeY) {
    if (st.type === 'chapter') return crawl(st);
    const T = timing(st.type);
    const p = st.p;
    let inT = T.in1 > T.in0 ? clamp((p - T.in0) / (T.in1 - T.in0)) : p >= T.in0 ? 1 : 0;
    if (p < 0) inT = 0;
    const outT = T.out ? clamp((p - T.out) / (1 - T.out)) : 0;
    const readT = clamp((p - T.r0) / (T.r1 - T.r0));
    let op = inT * (1 - outT);
    if (st === last && p >= 1) op = 1;
    if (op < 0.01) op = 0;

    let scale = 1, ty = st.overflow ? st.overflow / 2 - st.overflow * readT : 0, tx = 0;
    let extra = '', origin = '', filter = '', clip = '';
    if (!reduce) {
      if (st.type === 'meteor') {
        let flicker;
        ({ scale = 1, tx = 0, extra = '', origin = '', filter = '', clip = '', flicker } = ENTER[st.arrival](inT, st));
        if (flicker && op) op *= 0.45 + 0.55 * Math.random();
      } else {
        scale = 0.55 + 0.45 * easeOut(inT);
        ty += (1 - easeOut(inT)) * -vh * 0.12;
      }
      scale *= 1 + 1.9 * outT * outT;
      if (op > 0) { tx += shakeX; ty += shakeY; }
    }
    const key = op ? `${op.toFixed(3)}|${scale.toFixed(4)}|${tx.toFixed(1)}|${ty.toFixed(1)}|${extra}|${filter}|${clip}` : '0';
    if (key !== st.key) {
      st.key = key;
      const transform = op
        ? `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)}) rotate(${st.tilt}deg)${extra}`
        : 'translate3d(0, 0, 0) scale(.5)';
      write(() => {
        const s = st.frame.style;
        s.opacity = op;
        s.transformOrigin = origin;
        s.filter = op ? filter : '';
        s.clipPath = op ? clip : '';
        s.transform = transform;
      });
    }
    const live = op > 0.6;
    if (live !== st.live) {
      st.live = live;
      write(() => st.el.classList.toggle('live', live));
    }

    const forward = st.p > st.prev;
    let reloaded = false;
    for (const tr of st.triggers) {
      const on = p >= tr.at && p < tr.until && p > -0.5 && (p < 1 || st === last);
      if (on === tr.on) continue;
      tr.on = on;
      write(() => tr.n.classList.toggle('on', on));
      if (!on || !forward || !tr.sound) continue;
      // A direct jump may bring all four racks into view in the same frame.
      if (tr.sound === 'reload') {
        if (reloaded) continue;
        reloaded = true;
      }
      if (tr.sound === 'talk') Audio.talk(tr.n.textContent.length);
      else if (Audio[tr.sound]) Audio[tr.sound](...(tr.n.dataset.count ? [Number(tr.n.dataset.count)] : []));
    }
    return op;
  }

  function events(st) {
    const a = st.prev, b = st.p;
    if (b <= a) return;
    const crossed = x => a < x && b >= x && b < x + 0.35;
    if (st.type === 'meteor') {
      if (crossed(0.04) && st.arrival === 'meteor' && !Battle) hint();
      if (crossed(IMPACT) && !state.stages[st.i].blast && !state.stages[st.i].dead) arrive(st.arrival);
      if (crossed(IMPACT + 0.03)) Audio.reveal();
    } else if (st.type === 'cockpit') {
      if (crossed(0.86)) { Audio.whoosh(1.2); state.warp = 1; }
    } else if (st.type === 'sun') {
      if (crossed(0.4)) Audio.reveal();
    } else if (st.id !== 'ch-sun' && crossed(0.06)) {
      Audio.whoosh(0.5);
    }
  }

  const ARRIVE = {
    meteor: { sound: 'impact', shake: 1, flash: 1 },
    probe: { sound: 'dock', shake: 0.35, flash: 0.25 },
    signal: { sound: 'signal', shake: 0.15, flash: 0.2 },
    star: { sound: 'flare', shake: 0.3, flash: 0.9 },
    plug: { sound: 'plug', shake: 0.2, flash: 0.3 },
    scan: { sound: 'shutter', shake: 0.1, flash: 1 },
    moons: { sound: 'chimes', shake: 0.15, flash: 0.25 },
    station: { sound: 'airlock', shake: 0.7, flash: 0.5 }
  };
  function arrive(kind) {
    const a = ARRIVE[kind] || ARRIVE.meteor;
    Audio[a.sound]();
    state.shake = Math.max(state.shake, a.shake);
    state.flash = Math.max(state.flash, a.flash);
  }

  function slowmoOf(st) {
    const p = st.p;
    if (p < 0 || p > 1) return 0;
    if (st.type === 'meteor') return p > IMPACT - 0.03 && p < 0.87 ? 1 : 0;
    if (st.type === 'cockpit') return p < 0.84 ? 0.9 : 0;
    if (st.type === 'sun') return p > 0.3 ? 0.9 : 0;
    return p > 0.15 && p < 0.86 ? 0.55 : 0;
  }

  /* ---------- HUD ---------- */

  const route = $('#route');
  const nowEl = $('#now');
  const odoFill = $('#odo-fill');
  const odoAu = $('#odo-au');
  let lastFill, lastDistance;

  stages.forEach(st => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = '#' + st.id;
    a.innerHTML = `<span></span><i aria-hidden="true"></i>`;
    a.querySelector('span').textContent = st.code ? `${st.code} · ${st.label}` : st.label;
    const mark = a.querySelector('i');
    if (st.type === 'chapter') {
      li.className = 'route-ch';
    } else if (st.code) {
      li.className = 'route-mission';
      mark.textContent = st.code;
      a.style.setProperty('--acc', st.el.style.getPropertyValue('--acc'));
    }
    if (st.type === 'sun') a.classList.add('is-sun');
    li.append(a);
    route.append(li);
    st.link = a;
  });

  const menu = $('#menu');
  const menuGroups = $('#menu-groups');
  let group = null;
  for (const st of stages) {
    if (st.type === 'chapter') {
      group = null;
      continue;
    }
    if (!st.code) continue;
    if (!group) {
      const chapter = stages.slice(0, st.i).reverse().find(o => o.type === 'chapter');
      const section = document.createElement('section');
      section.className = 'menu-group';
      section.innerHTML = '<h3></h3><ol class="menu-grid"></ol>';
      section.querySelector('h3').textContent = chapter ? chapter.label : 'Missions';
      menuGroups.append(section);
      group = section.querySelector('ol');
    }
    const result = st.el.querySelector('.c-result');
    const li = document.createElement('li');
    li.innerHTML = `<a class="menu-card" href="#${st.id}"><span class="menu-num"></span><b class="menu-name"></b><span class="menu-pow"></span><span class="menu-res"></span></a>`;
    li.querySelector('a').style.setProperty('--acc', st.el.style.getPropertyValue('--acc'));
    li.querySelector('.menu-num').textContent = `Mission ${st.code}`;
    li.querySelector('.menu-name').textContent = st.el.querySelector('.m-title').textContent;
    li.querySelector('.menu-pow').textContent = result.querySelector('.pow').textContent;
    li.querySelector('.menu-res').textContent = result.querySelector('.pow + p').textContent;
    if (!reduce) {
      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'play-encounter';
      play.textContent = '▶  Play encounter';
      play.setAttribute('aria-label','Play encounter for '+st.label);
      play.addEventListener('click',()=>{
        menu.close();
        $('#missions').focus({ preventScroll:true });
        state.stages[st.i].blast=null;
        if (Battle) {
          st.cleared = false;
          state.stages[st.i].dead = false;
        }
        replay = {stage:st, elapsed:0};
        snap = true;
      });
      li.append(play);
    }
    group.append(li);
  }
  $('#missions').addEventListener('click', () => {
    menu.showModal();
    Audio.click();
  });
  menu.addEventListener('click', e => {
    if (e.target === menu || e.target.closest('.menu-close, .menu-card')) menu.close();
  });

  function paintRouteFill() {
    if (!current) return;
    const items = route.children;
    const centre = li => li.offsetTop + li.offsetHeight / 2;
    const top = centre(items[0]);
    route.style.setProperty('--line-top', top + 'px');
    route.style.setProperty('--line-h', centre(items[items.length - 1]) - top + 'px');
    route.style.setProperty('--fill', centre(current.link.parentElement) - top + 'px');
  }

  function setCurrent(st) {
    if (st === current) return;
    current = st;
    document.body.style.setProperty('--mission-glow', st.el.style.getPropertyValue('--acc') || 'transparent');
    nowEl.textContent = st.code ? `Mission ${st.code}: ${st.label}` : st.label;
    stages.forEach(o => {
      o.link.classList.toggle('passed', o.i < st.i);
      if (o === st) o.link.setAttribute('aria-current', 'step');
      else o.link.removeAttribute('aria-current');
    });
    paintRouteFill();
    const hash = st.i === 0 ? location.pathname + location.search : '#' + st.id;
    if (history.replaceState) history.replaceState(null, '', hash);
  }

  function readPoint(st) {
    if (st.i === 0) return 0;
    if (st.hold) return holdStart(st);
    if (st.type === 'chapter') return st.top + st.h * .5;
    if (st === last) return maxScroll;
    // A tall mission must open at the title, before the pan down the page starts.
    if ((st.type === 'meteor' || st.type === 'belt' || st.type === 'cargo') && st.overflow) return st.top + st.h * timing(st.type).r0;
    return st.top + st.h * (timing(st.type).r0 + 0.02);
  }

  // The cards are pinned. Moving the browser's scroll position moves the card
  // through its reading interval, including any newly expanded content.
  function panTo(st,offset) {
    const {r0,r1}=timing(st.type);
    const fraction=st.overflow ? clamp(offset/st.overflow) : 0;
    if(fraction>0) st.watched=true;
    window.scrollTo({top:scrollAt(st,lerp(r0,r1,fraction),st.watched),behavior:'instant'});
  }
  for(const st of stages) {
    const details=st.frame.querySelector('.technical');
    if(!details) continue;
    details.addEventListener('toggle',()=>{
      layout();
      if(st.live) panTo(st,Math.min(st.overflow,details.offsetTop-12));
    });
  }

  function jumpTo(st, quiet) {
    if (!quiet) Audio.whoosh(0.9);
    state.warp = 1;
    snap = true;
    window.scrollTo({ top: readPoint(st), behavior: 'instant' });
  }

  window.scrubMission = (idx, play) => {
    const st = stages.find(o => o.idx === idx);
    snap = true;
    window.scrollTo({ top: holdStart(st) + st.hold * play, behavior: 'instant' });
  };

  const byId = id => stages.find(st => st.id === id);

  /* ---------- armory ---------- */

  const loadout = (() => {
    const st = byId('skills');
    if (!st) return null;
    const mount = st.frame.querySelector('.racks');
    const controls = st.frame.querySelector('.armory-controls');
    const pause = controls.querySelector('.armory-pause');
    const still = [2.65, 2.12, 3.25, 2.67];
    const pointer = {x:0,y:0};
    const {r0,r1} = timing(st.type);
    let paused = reduce, elapsed = 0, dirty = true;

    function connectTools(rack,index) {
      const footer = document.createElement('div');
      footer.className = 'rack-links';
      footer.id = 'rack-links-' + (index+1);
      footer.setAttribute('aria-live','polite');
      rack.append(footer);
      let selected;
      for (const item of rack.querySelectorAll('.rounds li[data-missions]')) {
        const projects = item.dataset.missions.split(' ').map(byId).filter(Boolean);
        if (!projects.length) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = item.textContent;
        button.title = item.dataset.used;
        button.setAttribute('aria-pressed','false');
        button.setAttribute('aria-controls',footer.id);
        item.replaceChildren(button);
        function highlight(on) {
          for (const project of projects) project.link.classList.toggle('hint',on);
        }
        button.addEventListener('mouseenter',()=>highlight(true));
        button.addEventListener('mouseleave',()=>highlight(false));
        button.addEventListener('focus',()=>highlight(true));
        button.addEventListener('blur',()=>highlight(false));
        function select() {
          selected?.setAttribute('aria-pressed','false');
          selected = button;
          button.setAttribute('aria-pressed','true');
          const name = document.createElement('span');
          name.textContent = button.textContent;
          footer.replaceChildren(name);
          for (const project of projects) {
            const link = document.createElement('a');
            link.href = '#' + project.id;
            link.textContent = project.code;
            link.dataset.project = project.label;
            link.title = 'Mission ' + project.code + ' · ' + project.label;
            link.setAttribute('aria-label',link.title);
            footer.append(link);
          }
        }
        if (!selected) select();
        button.addEventListener('click',()=>{
          select();
          Audio.click();
          if (!paused) panels[index].equip = 0;
          // On small screens bring the chosen mission links into reach.
          const pan = st.overflow*clamp((st.p-r0)/(r1-r0));
          const bottom = offsetInFrame(footer,st.frame)+footer.offsetHeight;
          if (bottom > pan+st.visibleHeight-12) panTo(st,bottom-st.visibleHeight+12);
        });
      }
    }

    const panels = st.triggers.map((trigger,i)=>{
      connectTools(trigger.n,i);
      return {trigger,visible:false,on:false,time:still[i],equip:1};
    });

    function setPaused(value) {
      paused = value;
      mount.classList.toggle('paused',paused);
      pause.firstElementChild.textContent = paused ? '▶' : 'Ⅱ';
      pause.lastChild.textContent = paused ? ' Resume' : ' Pause';
      dirty = true;
    }
    if (!reduce && window.drawLoadout && window.createArmory) {
      controls.hidden = false;
      pause.addEventListener('click',()=>setPaused(!paused));
      controls.querySelector('.armory-reload').addEventListener('click',()=>{
        setPaused(false);
        for (const panel of panels) {
          panel.time = 0;
          panel.equip = 1;
        }
        mount.classList.add('reloading');
        void mount.offsetWidth;
        mount.classList.remove('reloading');
        Audio.reload(4);
      });
    }

    return function update(dt) {
      if (!window.drawLoadout || !window.createArmory || st.p < .04 || st.p >= 1) return;
      const pan = st.overflow*clamp((st.p-r0)/(r1-r0));
      elapsed += dt;
      const animate = !paused && elapsed >= 28;
      let moving = false;
      for (const [i,panel] of panels.entries()) {
        const {on,top,bottom} = panel.trigger;
        const visible = bottom > pan-92 && top < pan+st.visibleHeight+92;
        if (visible !== panel.visible || on !== panel.on) {
          panel.visible = visible;
          if (on !== panel.on && !paused) {
            panel.time = on ? 0 : still[i];
            panel.equip = 1;
          }
          panel.on = on;
          dirty = true;
        }
        if (visible && animate && on) {
          panel.time += elapsed * .001;
          panel.equip = Math.min(1,panel.equip + elapsed / 700);
          moving = true;
        }
      }
      if (moving) Object.assign(pointer,state.pointer);
      if (animate || paused) elapsed = 0;
      try {
        window.drawLoadout(mount,panels,pointer,dirty || moving);
        dirty = false;
      } catch (error) {
        console.warn('Using illustrated equipment',error);
        controls.hidden = true;
        mount.classList.remove('show-model');
        window.drawLoadout = null;
      }
    };
  })();

  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const st = byId(a.getAttribute('href').slice(1));
    if (!st) return;
    e.preventDefault();
    jumpTo(st);
  });

  document.addEventListener('focusin', e => {
    const host = e.target.closest('.stage');
    if (!host) return;
    const st = stages.find(o => o.el === host);
    if (!st) return;
    if ((st.type==='meteor' || st.type==='belt' || st.type==='cargo') && st.overflow && e.target.matches(':focus-visible')) {
      // Use untransformed offsets, including when Shift+Tab enters a hidden card
      // at its last control and the whole card is scaled down.
      const top=offsetInFrame(e.target,st.frame);
      const visible=st.frame.offsetHeight-st.overflow;
      const {r0,r1}=timing(st.type);
      const pan=st.overflow*clamp((st.p-r0)/(r1-r0));
      if(!st.live || top<pan || top+e.target.offsetHeight>pan+visible) {
        if(!st.live) snap=true;
        panTo(st,top-visible/2);
      }
    } else if (!st.live) jumpTo(st, true);
  });

  /* ---------- sound + small controls ---------- */

  const snd = $('#snd');
  let muted = false;
  try { muted = localStorage.getItem('muted') === '1'; } catch (e) {}
  const soundCue = $('#sound-cue');
  function paintSound() {
    snd.textContent = muted ? 'Unmute' : 'Mute';
    soundCue.classList.toggle('done', Audio.on);
  }
  paintSound();
  function setMuted(on) {
    muted = on;
    try { localStorage.setItem('muted', on ? '1' : '0'); } catch (e) {}
    if (on) Audio.disable();
    else Audio.enable().then(paintSound);
    paintSound();
  }
  snd.addEventListener('click', () => {
    setMuted(!muted);
    if (!muted) Audio.click();
  });
  soundCue.addEventListener('click', () => {
    setMuted(false);
    Audio.whoosh(0.8);
  });

  // Browsers only start audio after a click, tap or key press; scrolling does not count, and a touch
  // only counts once the finger lifts.
  const unlockOn = ['pointerdown', 'pointerup', 'keydown', 'touchend'];
  const isGesture = e => e.type === 'keydown' || e.type === 'touchend' ||
    (e.type === 'pointerdown') === (e.pointerType === 'mouse');
  async function unlock(e) {
    if (muted || e.target.closest?.('#snd, #sound-cue') || !isGesture(e)) return;
    if (!(await Audio.enable())) return;
    paintSound();
    for (const type of unlockOn) window.removeEventListener(type, unlock, true);
  }
  for (const type of unlockOn) window.addEventListener(type, unlock, true);

  const toast = $('#toast');
  let toastTimer;
  function say(msg, ms = 1800) {
    toast.textContent = msg;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('on'), ms);
  }

  /* ---------- missiles ---------- */

  const touch = matchMedia('(pointer: coarse)').matches;
  let hinted = false, fired = false;
  function hint() {
    if (hinted || fired || reduce) return;
    hinted = true;
    const target = Space.prism ? 'crystal' : 'meteor';
    say((touch ? 'Tap' : 'Click')+' the '+target+' to blast it!', 3200);
  }

  document.addEventListener('click', e => {
    if (reduce || e.button !== 0 || Battle?.active || Battle?.justEnded) return;
    if (e.target.closest('a, button, input, label, .page, .panel, .flight-view, .cover > *, .caption, .hud, .route, .odo, .toast, .menu')) return;
    fired = true;
    Space.fire(e.clientX, e.clientY, performance.now());
    Audio.fire();
  });

  Space.onPop = () => Audio.pop();
  Space.onBlast = target => {
    const st = stages[state.stages.indexOf(target)];
    Audio.impact();
    state.shake = 0.6;
    state.flash = 0.7;
    const blast = target.blast;
    setTimeout(() => {
      if (target.blast !== blast || replay || window.scrollY < st.top) return;
      const y = readPoint(st);
      if (window.scrollY < y) window.scrollTo({ top: y, behavior: 'smooth' });
    }, 650);
  };
  $('#copy-email').addEventListener('click', e => {
    const value = e.currentTarget.dataset.copy;
    const done = () => { say('Copied!'); Audio.click(); };
    if (navigator.clipboard) navigator.clipboard.writeText(value).then(done, () => say(value));
    else say(value);
  });
  $('#year').textContent = new Date().getFullYear();

  document.addEventListener('visibilitychange', () => Audio.pause(document.hidden));

  window.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    pointerTarget.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointerTarget.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const ratio = window.scrollY / maxScroll;
      Space.resize();
      layout();
      paintRouteFill();
      window.scrollTo(0, ratio * maxScroll);
      snap = true;
    }, 150);
  });

  /* ---------- fights ---------- */

  function runFight(st, dt) {
    if (!Battle) return;
    if (Battle.active && (Battle.stage !== st || smoothY < fightPoint(st) - 60)) Battle.cancel();
    if (st && !Battle.active && !replay && !menu.open && smoothY > fightPoint(st) - 3) {
      const view = state.stages[st.i];
      Battle.start(st, view, won => {
        st.cleared = true;
        view.dead = won;
        if (!won) return;
        state.flash = .9;
        state.shake = 1;
        setTimeout(() => {
          const y = readPoint(st);
          if (!replay && window.scrollY >= st.top && window.scrollY < y) window.scrollTo({ top: y, behavior: 'smooth' });
        }, 900);
      });
    }
    if (!menu.open && Battle.update(dt)) {
      state.shake = Math.max(state.shake, .7);
      state.flash = Math.max(state.flash, .25);
    }
    state.fight = Battle.view;
  }

  /* ---------- loop ---------- */

  function tick(now) {
    const dt = Math.min(64, lastT ? now - lastT : 16);
    lastT = now;
    if (replay) {
      const st = replay.stage;
      replay.elapsed += dt;
      const progress = clamp(replay.elapsed/(Battle ? 3200 : 6100));
      const destination = lerp(st.top,Battle ? fightPoint(st)+1 : readPoint(st),progress);
      window.scrollTo({top:destination,behavior:'instant'});
      if (progress===1) stopReplay();
    }
    let scrollY = window.scrollY;
    const limit = snap || reduce ? Infinity : scrollLimit(dt);
    const atFight = Battle && stages.find(st => st.hold && !st.cleared && limit === fightPoint(st));
    const lead = atFight ? 0 : vh * STEP_SCROLL;
    // Keep a little unspent scroll, so one flick plays on smoothly but can't bank a skip.
    if (scrollY > limit + lead) {
      scrollY = limit + lead;
      window.scrollTo({ top: scrollY, behavior: 'instant' });
    }
    // A jump of several screens snaps instead of sweeping, so it doesn't fire every encounter on the way.
    if (snap || reduce || Math.abs(scrollY - smoothY) > vh * 3) {
      smoothY = scrollY;
      snap = false;
    } else {
      smoothY += (scrollY - smoothY) * (1 - Math.exp(-dt / SCROLL_EASE_MS));
      if (Math.abs(scrollY - smoothY) < 0.05) smoothY = scrollY;
    }
    smoothY = Math.min(smoothY, limit);
    runFight(atFight, dt);
    const y = smoothY;
    const rawV = (y - lastY) / dt;
    lastY = y;
    vel = lerp(vel, clamp(rawV, -12, 12), follow(0.15, dt));

    state.time = now;
    state.dt = dt;
    state.progress = clamp(y / maxScroll);
    state.pointer.x = lerp(state.pointer.x, pointerTarget.x, follow(0.05, dt));
    state.pointer.y = lerp(state.pointer.y, pointerTarget.y, follow(0.05, dt));
    state.shake *= Math.pow(0.0025, dt / 1000);
    state.flash *= Math.pow(0.0005, dt / 1000);
    state.warp *= Math.pow(0.08, dt / 1000);

    const sx = (Math.random() - 0.5) * 16 * state.shake;
    const sy = (Math.random() - 0.5) * 16 * state.shake;

    let slow = 0, focus = 0, active = null;
    for (const st of stages) {
      st.prev = st.p;
      st.p = progressOf(st, y);
      if (st.hold) {
        st.play = clamp((y - holdStart(st)) / st.hold);
        if (st.play > .999 && st.p < 1) st.watched = true;
      }
      events(st);
      if (st.p > -0.2 && st.p < 1.2) focus = Math.max(focus, apply(st, sx, sy));
      else if (st.key !== '0') apply(st, 0, 0);
      slow = Math.max(slow, slowmoOf(st));
      if (!active && st.p >= 0 && (st.p < 1 || st === last)) active = st;
      const s = state.stages[st.i];
      s.p = st.p;
      if (st.p < .02) s.dead = false;
      s.R = st.R;
    }

    state.slowmo = lerp(state.slowmo, slow, follow(0.06, dt));
    state.focus = lerp(state.focus, focus, follow(0.08, dt));
    const cruise = 1.1 * (1 - state.slowmo * 0.92);
    state.speed = reduce ? 0 : clamp(cruise + vel * 3.2 * (1 - state.slowmo * 0.6) + state.warp * 6, -5, 9);

    state.chapter = active && (active.type === 'chapter' || active.type === 'sun') ? active : null;
    Space.render(state);
    if (!menu.open) Battle?.draw(dt);
    if (active?.id === 'about' && window.drawPilotLog) {
      if (!reduce && !log.classList.contains('paused')) logTime += dt * .001;
      try {
        window.drawPilotLog(active, logTime, state.pointer);
      } catch (error) {
        console.warn('Using illustrated pilot log', error);
        log.querySelector('.strip').classList.remove('show-model');
        window.drawPilotLog = null;
      }
    } else logTime = 0;
    if (active?.type === 'meteor' && window.drawMission) {
      try {
        window.drawMission(active);
      } catch (error) {
        console.warn('Using illustrated mission pages', error);
        document.querySelector('.show-model')?.classList.remove('show-model');
        window.drawMission = null;
      }
    }
    flushWrites();
    if (active) setCurrent(active);

    const fill = state.progress.toFixed(4);
    const distance = (1 - state.progress).toFixed(2);
    if (fill !== lastFill) {
      odoFill.style.transform = `scaleX(${fill})`;
      lastFill = fill;
    }
    if (distance !== lastDistance) {
      odoAu.textContent = distance + ' AU';
      lastDistance = distance;
    }

    const quiet = active?.id === 'ch-sun' ? clamp(active.p*3) : active === last ? clamp(1-last.p*2) : 0;
    Audio.flight(state.speed, state.slowmo, quiet);
    Audio.sun(last.type === 'sun' ? clamp(last.p / 0.6) : 0);

    if (flight) flight.update(dt);
    if (loadout) loadout(dt);
    requestAnimationFrame(tick);
  }

  function start() {
    layout();
    const id = decodeURIComponent(location.hash.slice(1));
    const target = byId(id);
    if (target && target.i > 0) window.scrollTo(0, readPoint(target));
    else if (flight && id === 'port-current') flight.currentRole();
    lastY = smoothY = window.scrollY;
    for (const st of stages) st.p = st.prev = progressOf(st, lastY);
    requestAnimationFrame(tick);
  }

  window.addEventListener('hashchange', () => {
    const st = byId(location.hash.slice(1));
    if (st) jumpTo(st, true);
  });

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.race([ready, new Promise(r => setTimeout(r, 1500))]).then(start);
  window.addEventListener('load', () => { layout(); });
})();
