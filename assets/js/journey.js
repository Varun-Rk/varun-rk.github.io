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
  const film = window.VMLaunch;
  const finale = window.VMFinale;
  const room = window.VMEngineRoom, field = window.VMAsteroidField;
  // Open flight before each boss and after the launch, in screens: longest where one mission follows another.
  const CRUISE = 1.44, CRUISE_AFTER_CHAPTER = .4, CRUISE_AFTER_LAUNCH = .8;
  const TIMING = {
    cockpit: { in0: 0, in1: 0, r0: 0, r1: 0.63, out: 0.86 },
    meteor: { in0: IMPACT + 0.01, in1: IMPACT + 0.09, r0: IMPACT + 0.1, r1: 0.85, out: 0.87 },
    panel: { in0: 0.04, in1: 0.18, r0: 0.2, r1: 0.84, out: 0.87 },
    sun: { in0: window.VMFinale.CARD, in1: window.VMFinale.TO, r0: window.VMFinale.TO, r1: .99, out: 0 }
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
      hold: 0, read: 0, play: 0, watched: false, cleared: false
    };
    if (type === 'meteor') {
      st.idx = meteorCount++;
      st.code = String(st.idx + 1).padStart(2, '0');
      st.arrival = el.dataset.arrival || 'meteor';
      st.steps = el.querySelectorAll('.flow li').length;
      st.player = el.querySelector('.exhibit');
    }
    return st;
  });
  const last = stages[stages.length - 1];

  const state = {
    lever: 0, leverReady: false, deploy: 0, lean: 0, roll: null, cruise: 0, underway: 0, boost: 0, kick: 1,
    time: 0, dt: 16, speed: 0.8, vel: 0, slowmo: 0, warp: 0, shake: 0, flash: 0, focus: 0, progress: 0,
    pointer: { x: 0, y: 0 },
    stages: stages.map(st => ({
      accent: st.el.style.getPropertyValue('--acc'), type: st.type, p: -1, R: 0, side: st.side, idx: st.idx, arrival: st.arrival,
      label: st.code && st.label.toUpperCase(), num: st.code && 'Flashback ' + st.code
    }))
  };

  let vh = window.innerHeight;
  let maxScroll = 1;
  // Everything on screen is pinned and driven from this eased copy of scrollY, so uneven wheel and
  // trackpad deltas turn into steady motion.
  const SCROLL_EASE_MS = 110;
  const STEP_SCROLL = 0.31; // screens of scrolling per animation step
  let smoothY = window.scrollY;
  let snap = true;
  let replay = null;
  const GLIDE_MS = 4200;
  let filming = null; // ms into the countdown and launch while they play themselves
  let launched = false, waiting = 0;
  let glide = null;
  function stopReplay() { replay = glide = null; }
  for (const event of ['wheel','touchstart','pointerdown','keydown','resize']) {
    window.addEventListener(event,stopReplay,{passive:true});
  }
  let lastY = window.scrollY;
  let vel = 0;
  let lastT = 0;
  let current = null;
  const pointerTarget = { x: 0, y: 0 };

  /* ---------- layout ---------- */

  let routeStops = [];
  const credits = $('.finale-credits'), roll = $('.credits-roll');
  let rollHeight = 0;

  function offsetInFrame(node,frame) {
    let offset=0;
    for(let n=node; n && n!==frame; n=n.offsetParent) offset+=n.offsetTop;
    return offset;
  }

  function layout() {
    vh = window.innerHeight;
    const css = getComputedStyle(document.documentElement);
    const avail = vh - parseFloat(css.getPropertyValue('--top')) - parseFloat(css.getPropertyValue('--bottom'));
    // Keep the controls in sight while the mission is pinned on short screens.
    const players=stages.filter(st=>st.player);
    for(const st of players) st.player.classList.remove('steps-first');
    const clipped=players.filter(st=>{
      const sequence=st.player.querySelector('.sequence');
      return offsetInFrame(sequence,st.frame)+sequence.offsetHeight>avail;
    });
    for(const st of clipped) st.player.classList.add('steps-first');
    for(const st of clipped) {
      const top=offsetInFrame(st.player.querySelector('.model'),st.frame);
      st.player.style.setProperty('--model-room',Math.max(160,avail-top)+'px');
    }
    for (const st of stages) {
      const fh = st.frame.offsetHeight, fw = st.frame.offsetWidth;
      st.overflow = Math.max(0, fh - avail);
      st.visibleHeight = fh - st.overflow;
      if (st.type === 'cargo') st.tilt = fw <= 620 ? 0 : st.side * .6;
      st.R = 0.58 * Math.max(fw, Math.min(fh, avail));
      st.base = Math.round((st.len / 100) * vh + (st === last ? 0 : st.overflow * 1.6));
      if (st.steps && !reduce) st.hold = Math.round(st.steps * vh * STEP_SCROLL);
      const T = timing(st.type), reading = st.base * (T.r1 - T.r0);
      // A card that fits the screen has nothing to pan, so scrolling on moves it out of the way.
      st.read = st === last ? st.overflow * 1.3 : reduce || !['meteor', 'planet', 'cargo'].includes(st.type) ? reading
        : Math.min(reading, Math.max(st.overflow * 1.3, st.hold ? 0 : vh * .2));
      st.h = st.base + st.hold - reading + st.read;
      if (st === last) st.h += vh;
      st.gap = 0;
      if (st.type === 'meteor' && !reduce) st.gap = Math.round(vh * (stages[st.i - 1].type === 'meteor' ? CRUISE : CRUISE_AFTER_CHAPTER));
      if (st.i === 1 && !reduce) st.gap = Math.round(vh * CRUISE_AFTER_LAUNCH);
      st.el.style.height = st.gap + st.h + 'px';
      // Keep native fragment alignment in sync with readPoint on initial load.
      if (st.type === 'chapter' || st.type === 'meteor' || st.type === 'belt' || st.type === 'cargo' || st.id === 'about') st.el.style.scrollMarginTop = (st.top - st.gap - readPoint(st)) + 'px';
    }
    for (const st of stages) {
      st.top = st.el.offsetTop + st.gap;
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
    rollHeight = roll.offsetHeight;
    routeStops = [...route.children].map(li => li.offsetTop + li.offsetHeight / 2);
    route.style.setProperty('--line-top', routeStops[0] + 'px');
    route.style.setProperty('--line-h', routeStops.at(-1) - routeStops[0] + 'px');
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

      // A cubic with vertical end tangents and linear Y. The ship can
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
    const { r0, r1 } = timing(st.type);
    return st.top + st.base * (Math.min(p, r0) + Math.max(0, p - r1)) + st.read * clamp((p - r0) / (r1 - r0)) + (afterHold ? st.hold : 0);
  }

  function progressOf(st, y) {
    const { r0, r1 } = timing(st.type);
    const past = y - holdStart(st);
    if (past <= st.hold) return clamp((y - st.top - Math.max(0, past)) / st.base, -1, 2);
    const read = past - st.hold;
    return read < st.read ? lerp(r0, r1, read / st.read) : Math.min(2, r1 + (read - st.read) / st.base);
  }

  // Where the boss stops and the fight starts: close enough to fill the sky, before its flyby.
  const fightPoint = st => st.top + st.base * IMPACT * (st.idx ? .6 : .68);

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

  // Only cards about to appear keep a GPU layer.
  function layer(st) {
    const near = st.p > -0.2 && st.p < 1.2;
    if (near === st.near) return;
    st.near = near;
    write(() => st.el.classList.toggle('near', near));
  }

  function crawl(st) {
    const p = st.p;
    let op = p <= 0 || p >= 1 ? 0 : clamp(p / 0.06) * clamp((1 - p) / 0.1);
    if (op < 0.01) op = 0;
    const key = op ? `${op.toFixed(3)}|${p.toFixed(4)}` : '0';
    layer(st);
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
    let burst = null;
    if (st.building) {
      // Scrolling away, or arriving after it is built, hands the page back to its usual timing.
      const { done, page } = st.building, away = p > T.r1 || p < IMPACT * .4;
      if (away || done && inT === 1) {
        if (away && !done) window.VMAssembly.finish();
        st.building = null;
        st.el.classList.remove('building');
      } else {
        inT = 1;
        burst = page;
        op = page.opacity;
      }
    }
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
      if (burst) {
        scale = burst.scale;
        tx = burst.x;
        ty += burst.y;
        extra = ` rotate(${burst.turn.toFixed(2)}deg)`;
      }
      if (op > 0) { tx += shakeX; ty += shakeY; }
    }
    layer(st);
    if (quality.level) filter = '';
    const key = op ? `${op.toFixed(3)}|${scale.toFixed(4)}|${tx.toFixed(1)}|${ty.toFixed(1)}|${extra}|${filter}|${clip}` : '0';
    if (key !== st.key) {
      st.key = key;
      const transform = op
        ? `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)}) rotate(${st.tilt}deg)${extra}`
        : 'scale(.5)';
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
      if (Audio[tr.sound]) Audio[tr.sound](...(tr.n.dataset.count ? [Number(tr.n.dataset.count)] : []));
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
      if (st.idx === 0 && !reduce && Battle) {
        // The prism's blades slam together as it assembles.
        [.31, .39, .47, .55].forEach((x, i) => { if (crossed(IMPACT * x)) Audio.clink(i); });
        if (crossed(IMPACT * .645)) { Audio.clink(6); Audio.engage(); state.shake = Math.max(state.shake, .4); }
      }
      if (st.idx === 1 && !reduce && Battle) {
        // Something ripples across the sky, opens its eyes, then burns off its camouflage and lunges.
        if (crossed(IMPACT * .03)) Audio.whoosh(.35);
        if (crossed(IMPACT * .17)) Audio.clink(5);
        if (crossed(IMPACT * .29)) Audio.crackle();
        if (crossed(IMPACT * .435)) { Audio.whoosh(1); Audio.engage(); state.shake = Math.max(state.shake, .6); }
      }
      if (st.idx === 2 && !reduce && Battle) {
        // Broken glass drifts in, time stops, then runs backwards until the hourglass is whole.
        if (crossed(IMPACT * .04)) Audio.tink();
        if (crossed(IMPACT * .15)) Audio.freeze();
        if (crossed(IMPACT * .18)) Audio.rewind();
        if (crossed(IMPACT * .335)) { Audio.clink(6); Audio.cinch(); state.shake = Math.max(state.shake, .45); }
      }
      if (st.idx === 3 && !reduce && Battle) {
        // A star drifts in, is pulled apart and swallowed, and the dark opens.
        if (crossed(IMPACT * .03)) Audio.whoosh(.5);
        if (crossed(IMPACT * .16)) Audio.slurp();
        if (crossed(IMPACT * .285)) { Audio.gulp(0); state.shake = Math.max(state.shake, .25); }
        if (crossed(IMPACT * .32)) { Audio.engage(); state.shake = Math.max(state.shake, .45); }
      }
      if (st.idx === 4 && !reduce && Battle) {
        // The ribbons reel in, cinch into a knot, and their ends whip out.
        [.02, .1, .18].forEach(x => { if (crossed(IMPACT * x)) Audio.whoosh(.6); });
        if (crossed(IMPACT * .32)) { Audio.cinch(); state.shake = Math.max(state.shake, .4); }
        [.4, .43, .46, .49, .52].forEach((x, i) => { if (crossed(IMPACT * x)) Audio.lash(i); });
      }
      if (st.idx === 5 && !reduce && Battle) {
        // The tunnel opens, the train bursts out and roars by, then comes round again.
        if (crossed(IMPACT * .02)) Audio.airlock();
        if (crossed(IMPACT * .17)) { Audio.express(); state.shake = Math.max(state.shake, .3); }
        if (crossed(IMPACT * .27)) { Audio.flyby(); state.shake = Math.max(state.shake, .5); }
        if (crossed(IMPACT * .42)) Audio.whoosh(.8);
      }
      if (st.idx === 6 && !reduce && Battle) {
        // The eye flies in and opens, looks both ways, finds the ship and unfolds its legs.
        if (crossed(IMPACT * .02)) Audio.whoosh(.6);
        if (crossed(IMPACT * .13)) Audio.engage();
        if (crossed(IMPACT * .19)) Audio.label(0);
        if (crossed(IMPACT * .255)) Audio.label(2);
        if (crossed(IMPACT * .285)) { Audio.clink(5); state.shake = Math.max(state.shake, .2); }
        if (crossed(IMPACT * .345)) { Audio.whoosh(.7); state.shake = Math.max(state.shake, .3); }
        [.42, .46, .5, .54].forEach((x, i) => { if (crossed(IMPACT * x)) Audio.clink(i); });
      }
      if (crossed(IMPACT + 0.03)) Audio.reveal();
    } else if (st.type === 'cockpit') {
      if (reduce) return;
      if (crossed(film.IGNITE)) Audio.ignite();
      if (crossed(film.PASS)) Audio.flyby();
      if (crossed(film.HIT + .008)) Audio.roll();
      if (crossed(film.BOOST)) { Audio.boost(); state.shake = Math.max(state.shake, .3); }
      if (crossed(film.HIT)) { Audio.drop(); state.warp = 1; }
    } else if (st.type === 'sun') {
      if (reduce) return;
      if (crossed(finale.DIVE)) Audio.dive();
      if (crossed(finale.WHITE)) { Audio.whiteout(); state.shake = 1; }
    } else if (st.id === 'ch-engine') {
      if (reduce) return;
      if (crossed(room.ENTER)) { Audio.airlock(); state.shake = Math.max(state.shake, .25); }
    } else if (!reduce && st.id !== 'ch-sun') {
      if (crossed(0.06)) Audio.whoosh(0.5);
      if (st.id === 'ch-road' && field.PASSES.some(crossed)) { Audio.whoosh(.55); state.shake = Math.max(state.shake, .12); }
      if (st.id === 'ch-vision' && crossed(window.VMCameraLens.CLICK)) {
        Audio.shutter();
        state.flash = Math.max(state.flash, .8);
        state.shake = Math.max(state.shake, .15);
      }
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
    if (st.type === 'cockpit') return p < film.HIT ? 0.9 : 0;
    if (st.type === 'sun') return p > finale.FROM ? .9 : 0;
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
  const menuGrid = $('#mission-grid');
  const modes = $('.menu-modes');
  const projects = [
    ['Marketing AI agent', '~90 tools in one chat'],
    ['Autonomous ad agents', '9 agents monitor ad accounts'],
    ['AI Inbox', 'Daily outcome checks'],
    ['Marketing mix modeling', 'Automatic prior tuning'],
    ['Multilingual classification', '~10M page visits a day'],
    ['Backend & tracking SDKs', '2 lines to start tracking'],
    ['Assembly line vision', '50% lower frame latency'],
    ['Chemical process monitoring', '3 streams under 100 ms']
  ];
  const missions = stages.filter(st=>st.code);
  modes.hidden = reduce;
  for (const st of missions) {
    const [name,result] = projects[st.idx];
    const item = document.createElement('li');
    item.style.setProperty('--acc',st.el.style.getPropertyValue('--acc'));
    item.innerHTML = `
      <div class="menu-art" aria-hidden="true">
        <img src="assets/img/missions/mission-${st.idx+1}.webp?v=2" alt="" width="640" height="350" loading="lazy">
        <span class="menu-num">${st.code}</span>
      </div>
      <a class="menu-card" href="#${st.id}"><b></b><span></span></a>`;
    st.menuItem = item;
    const card = item.querySelector('a');
    card.querySelector('b').textContent = name;
    card.querySelector('span').textContent = result;
    card.title = st.el.querySelector('.m-title').textContent;
    if (!reduce) {
      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'play-encounter';
      play.inert = true;
      play.innerHTML = '<b></b><span></span>';
      const title = 'Boss '+st.code;
      play.querySelector('b').textContent = title;
      play.querySelector('span').textContent = name;
      play.setAttribute('aria-label','Fight '+title+', '+name);
      play.addEventListener('click',()=>{
        menu.close();
        $('#missions').focus({ preventScroll:true });
        state.stages[st.i].blast=null;
        if (Battle) {
          st.cleared = false;
          state.stages[st.i].dead = false;
        }
        if (Battle) {
          window.scrollTo({ top: st.top, behavior: 'instant' });
          entering = { st, t: 0 };
        } else replay = {stage:st, elapsed:0};
        snap = true;
      });
      item.append(play);
    }
    menuGrid.append(item);
  }

  function selectMode(play) {
    modes.querySelectorAll('button').forEach(btn=>{
      btn.setAttribute('aria-pressed',String((btn.dataset.mode==='play')===play));
    });
    for (const st of missions) {
      const card = st.menuItem.querySelector('a');
      const encounter = st.menuItem.querySelector('button');
      card.inert = play;
      if (encounter) encounter.inert = !play;
    }
  }
  modes.addEventListener('click',e=>{
    const button = e.target.closest('button');
    if (!button || button.getAttribute('aria-pressed')==='true') return;
    selectMode(button.dataset.mode==='play');
    Audio.click();
  });
  menu.addEventListener('keydown',e=>{
    // Escape should close the dialog without also ending the fight behind it.
    e.stopPropagation();
    if (!menuGrid.contains(e.target) || !e.key.startsWith('Arrow') || e.metaKey || e.altKey || e.ctrlKey) return;
    const columns = getComputedStyle(menuGrid).gridTemplateColumns.split(' ').length;
    const moves = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-columns, ArrowDown:columns};
    const index = missions.findIndex(st=>st.menuItem.contains(e.target));
    if (index<0) return;
    e.preventDefault();
    const next = missions[index+moves[e.key]]?.menuItem;
    if (next) {
      next.querySelector('a:not([inert]),button:not([inert])').focus({preventScroll:true});
      next.scrollIntoView({block:'nearest'});
    }
  });
  const here = document.createElement('span');
  here.className = 'menu-here';
  here.textContent = 'You’re here';
  $('#missions').addEventListener('click', () => {
    const item = current?.menuItem;
    menuGrid.querySelector('[aria-current]')?.removeAttribute('aria-current');
    here.remove();
    if (item) {
      item.setAttribute('aria-current','step');
      item.append(here);
    }
    selectMode(false);
    menu.showModal();
    menuGrid.scrollTop = 0;
    if (item) {
      const top = item.getBoundingClientRect().top - menuGrid.getBoundingClientRect().top;
      const room = menuGrid.clientHeight - item.offsetHeight;
      if (menuGrid.scrollHeight > menuGrid.clientHeight) menuGrid.scrollTop = top - Math.max(12,room/2);
      item.querySelector('a').focus({preventScroll:true});
    }
    Audio.click();
  });
  menu.addEventListener('click', e => {
    if (e.target === menu || e.target.closest('.menu-close, .menu-card')) menu.close();
  });

  function paintRouteFill() {
    if (!current) return;
    route.style.setProperty('--fill', routeStops[current.i] - routeStops[0] + 'px');
  }

  // Its own element, so a new colour doesn't restyle the whole page.
  const glow = document.createElement('div');
  glow.className = 'mission-glow';
  document.body.append(glow);

  function setCurrent(st) {
    if (st === current) return;
    current = st;
    glow.style.setProperty('--mission-glow', st.el.style.getPropertyValue('--acc') || 'transparent');
    nowEl.textContent = st.code ? `Flashback ${st.code}: ${st.label}` : st.label;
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
    // A tall card must open at the title, before the pan down the page starts.
    return holdStart(st) + (st.overflow && st.type !== 'planet' ? 0 : st.read * .03);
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
    const target = holdStart(st) + st.hold * play;
    window.scrollTo({ top: play === 1 ? Math.ceil(target) : Math.floor(target), behavior: 'instant' });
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
            link.title = 'Flashback ' + project.code + ' · ' + project.label;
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
    if (a.id === 'fly') {
      window.scrollTo({ top: scrollAt(st, .26), behavior: reduce ? 'instant' : 'smooth' });
      return;
    }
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
  const bars = [...snd.querySelectorAll('.levels path')];
  let restoreSound = false;
  try { restoreSound = localStorage.getItem('muted') !== '1'; } catch {}
  function paintSound() {
    snd.setAttribute('aria-pressed',String(Audio.on));
    snd.setAttribute('aria-busy',String(Audio.loading));
    document.body.classList.toggle('sound-off', !Audio.on && !Audio.loading);
    snd.title = Audio.loading ? 'Cancel sound' : Audio.on ? 'Mute sound' : 'Turn sound on';
  }
  Audio.onchange = paintSound;
  paintSound();
  async function startSound() {
    if (await Audio.enable()) Audio.click();
    else if (Audio.failed) say('Sound unavailable. Tap the speaker to retry.');
  }
  snd.addEventListener('click', () => {
    restoreSound = false;
    const mute = Audio.on || Audio.loading;
    try { localStorage.setItem('muted',mute ? '1' : '0'); } catch {}
    if (mute) Audio.disable();
    else startSound();
  });
  // Start on a user gesture unless this visitor previously muted the flight.
  if (restoreSound) {
    function unlock(e) {
      if (!e.isTrusted || (e.type==='keydown' && !['Enter',' '].includes(e.key))) return;
      window.removeEventListener('click',unlock,true);
      window.removeEventListener('keydown',unlock,true);
      if (restoreSound && !e.target.closest?.('#snd')) startSound();
    }
    window.addEventListener('click',unlock,true);
    window.addEventListener('keydown',unlock,true);
  }
  document.addEventListener('click',e=>{
    if (e.target.closest('.exhibit button, .technical summary, .menu-close, .play-encounter')) Audio.click();
  });

  const toast = $('#toast');
  let toastTimer;
  function say(msg, ms = 1800) {
    toast.textContent = msg;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('on'), ms);
  }

  /* ---------- free fire ---------- */

  const touch = matchMedia('(pointer: coarse)').matches;
  let hinted = false, fired = false;
  function hint() {
    if (hinted || fired || reduce) return;
    hinted = true;
    const target = Space.prism ? 'crystal' : 'meteor';
    say((touch ? 'Tap' : 'Click')+' the '+target+' to blast it!', 3200);
  }

  document.addEventListener('click', e => {
    if (reduce || e.button !== 0 || entering || Battle?.active || Battle?.justEnded) return;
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
      window.VMAssembly.finish();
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
      Battle.start(st, view, (won, linger) => {
        st.cleared = true;
        view.dead = won;
        if (!won) {
          window.scrollTo({ top: readPoint(st), behavior: 'smooth' });
          return;
        }
        state.flash = .9;
        state.shake = 1;
        victoryRoll();
        const { x, y: high } = Battle.view.boss;
        // Long enough to see the blast, short enough that the page still catches the wreck in the air.
        setTimeout(() => {
          const y = readPoint(st);
          if (replay || window.scrollY < st.top || window.scrollY >= y) return;
          Battle.hush();
          st.el.classList.add('building');
          st.building = window.VMAssembly.start({
            frame: st.frame, idx: st.idx, boss: { x, y: high }, colors: Battle.palette(st.idx),
            overflow: st.overflow, tilt: st.tilt, sound: Audio
          });
          window.scrollTo({ top: y, behavior: 'instant' });
        }, linger * 1000);
      });
    }
    const jolt = menu.open ? 0 : Battle.update(dt);
    if (jolt) {
      state.shake = Math.max(state.shake, jolt);
      state.flash = Math.max(state.flash, jolt * .35);
    }
    state.fight = Battle.view;
  }

  /* ---------- victory roll ---------- */

  let stunt = null, side = 1;
  function victoryRoll() {
    if (reduce) return;
    side = -side;
    stunt = { t: -150, heard: false };
  }
  // A mission card leaving, or the engine room's exit, kicks the engines; scrolling on through the open stretch keeps them lit.
  const KICK = 2200, CARD_GONE = .95;
  let kick = Infinity;
  function moveBoost(leaving, dt) {
    if (leaving && !reduce && !Battle?.active) {
      kick = 0;
      state.shake = Math.max(state.shake, .3);
      Audio.boost();
    }
    kick += dt;
    const surge = kick < KICK ? clamp(kick / 220) * (1 - easeInOut(clamp((kick / KICK - .45) / .55))) : 0;
    const target = Battle?.active ? 0 : Math.max(surge, state.cruise * .8);
    state.boost += (target - state.boost) * (1 - Math.exp(-dt / 110));
    if (state.boost < .001) state.boost = 0;
    state.kick = Battle?.active ? 1 : clamp(kick / 1500);
  }
  function moveRoll(dt) {
    state.roll = null;
    if (!stunt) return;
    stunt.t += dt;
    const t = stunt.t / 1700;
    if (t < 0) return;
    if (t >= 1) { stunt = null; return; }
    if (!stunt.heard) { stunt.heard = true; Audio.roll(); }
    const turn = film.ease(t) * Math.PI * 2;
    state.roll = { angle: side * turn, lift: (1 - Math.cos(turn)) * .12, swell: Math.sin(t * Math.PI) };
  }

  /* ---------- loop ---------- */

  const quality = window.VMQuality;
  let skyTime = 0, skyWait = 0;
  quality.onChange(() => { Space.resize(); skyWait = 0; });

  // A boss makes its entrance at its own pace, like a film. Scrolling back stops it.
  const ENTRANCE_MS = 3200;
  let entering = null;
  function playEntrance(y, scrollY, st, dt) {
    if (!entering && st && lastY < st.top && y >= st.top) entering = { st, t: 0 };
    if (!entering) return y;
    const { top } = entering.st, end = fightPoint(entering.st) + 1;
    if (scrollY < top - 40) {
      entering = null;
      return y;
    }
    if (!menu.open) entering.t += dt;
    if (entering.t < ENTRANCE_MS) return lerp(top, end, entering.t / ENTRANCE_MS);
    entering = null;
    window.scrollTo({ top: end, behavior: 'instant' });
    return end;
  }

  // Scrolling leads up to the launch, which then plays at its own pace. Scrolling back stops it, a click skips it.
  let wasRolling = false;
  function playLaunch(y, scrollY, jumped, dt) {
    const st = stages[0], at = p => st.top + p * st.base;
    const ready = at(film.READY), start = at(film.CUT), end = at(1);
    if (filming === null) {
      if (jumped || !window.VMOrbit?.available() || st.p >= film.CUT || y < start) return y;
      filming = film.COUNT;
    }
    if (snap || jumped && reduce || scrollY < (engaged ? ready : start) - 40) {
      filming = null;
      engaged = false;
      return y;
    }
    filming += dt;
    if (filming < film.COUNT) return lerp(ready, start, filming / film.COUNT);
    launched = true;
    if (filming < film.COUNT + film.MS) return lerp(start, end, film.share(filming - film.COUNT));
    filming = null;
    engaged = false;
    if (scrollY < end || scrollY > end + vh * .5) {
      window.scrollTo({ top: end + 1, behavior: 'instant' });
      glide = { from: end + 1, to: readPoint(stages[1]), t: 0 };
    }
    return end;
  }
  // The launch plays itself, so the first flight after it has to hand control back to scrolling.
  const keepFlying = $('.keep-flying');
  let movedAt = 0;
  const IDLE = 3000;
  function stalled(now) {
    if (reduce || replay || glide || entering || menu.open || filming !== null || closing !== null || Battle?.active || now - movedAt < IDLE) return false;
    if (current?.type === 'cockpit') return current.p > .1 && current.p < film.READY && !document.body.classList.contains('launch-ready');
    return current?.type === 'chapter' || current?.type === 'meteor' && current.p < .3;
  }
  function promptScroll(y, speed, now) {
    if (Math.abs(speed) > .02) movedAt = now;
    const from = stages[1].top - stages[1].gap - 1;
    const waiting = filming === null && !glide && y >= from && y < readPoint(byId('about')) - vh * .3 &&
      (y < from + vh * .5 || now - movedAt > 1500);
    keepFlying.classList.toggle('low', current?.type === 'cockpit');
    keepFlying.classList.toggle('on', waiting || stalled(now));
  }

  // The last scene plays itself once scrolling reaches it. Scrolling back stops it, a click skips it.
  let closing = null, furthest = 0;
  function playFinale(y, scrollY, from, jumped, dt) {
    const start = scrollAt(last, finale.FROM), end = scrollAt(last, finale.TO);
    if (closing === null) {
      if (reduce || jumped || from >= start || y < start) return y;
      closing = 0;
      furthest = scrollY;
    }
    furthest = Math.max(furthest, scrollY);
    if (jumped || scrollY < Math.max(start, furthest - 60)) {
      closing = null;
      return y;
    }
    closing += dt;
    if (closing < finale.MS) return lerp(start, end, finale.share(closing));
    closing = null;
    window.scrollTo({ top: last.overflow ? end : maxScroll, behavior: 'instant' });
    return end;
  }
  // Scrolling on hurries the credits along.
  addEventListener('wheel', e => {
    if (closing > finale.ROLL && e.deltaY > 0) closing += Math.min(e.deltaY, 160) * 4;
  }, { passive: true });
  const light = ['glare', 'ring', 'white'].map(name => $('.finale-' + name));
  let lit = false;
  function moveFinale() {
    const shot = finale.shot(last.p), on = !reduce && shot.e > 0 && shot.e < 1;
    if (!on && !lit) return shot;
    lit = on;
    const [glare, ring, white] = light, wave = clamp((shot.e - .43) / .13);
    glare.style.opacity = on ? shot.glare : 0;
    glare.style.transform = `scale(${(.08 + 2.6 * shot.glare ** 2).toFixed(3)})`;
    ring.style.opacity = on && wave > 0 && wave < 1 ? 1 - wave * wave : 0;
    ring.style.transform = `scale(${(.1 + 5 * easeOut(wave)).toFixed(3)})`;
    white.style.opacity = on ? shot.white : 0;
    const rolling = on && shot.roll > 0 && shot.credits > 0;
    credits.classList.toggle('on', rolling);
    if (rolling) {
      roll.style.transform = `translateY(${lerp(vh * .9, -rollHeight, shot.roll).toFixed(1)}px)`;
      credits.style.opacity = shot.credits;
    }
    if (on) {
      state.boost = Math.max(state.boost, shot.ship.boost * Number(shot.ship.visible));
      if (shot.ship.visible) state.shake = Math.max(state.shake, .35 * shot.ship.boost);
    }
    return shot;
  }
  let engaged = false; // the countdown was started by the visitor
  function engage(pulled = true) {
    if (filming !== null) return;
    filming = 0;
    engaged = true;
    document.activeElement?.blur?.();
    if (Audio.on) Audio.engage();
    else if (pulled && !Audio.loading) {
      // The lever's label promises sound, so pulling it overrides an earlier mute.
      try { localStorage.setItem('muted', '0'); } catch {}
      startSound();
    }
  }
  const lever = $('.engage'), rig = $('.engage-rig');
  let rigged = false;
  let grabbed = null, pull = 0;
  lever.addEventListener('pointerdown', e => {
    if (!isReady() || e.button !== 0) return;
    grabbed = e.clientY;
    pull = 0;
    lever.setPointerCapture(e.pointerId);
  });
  lever.addEventListener('pointermove', e => {
    if (grabbed !== null) pull = clamp((e.clientY - grabbed) / (innerHeight * .14), 0, 1);
  });
  lever.addEventListener('pointerup', () => {
    if (grabbed !== null && pull > .4) engage();
    grabbed = null;
  });
  lever.addEventListener('pointercancel', () => { grabbed = null; });
  function moveLever(dt) {
    const thrown = filming !== null || launched && stages[0].p > film.READY - .01;
    const target = grabbed !== null ? pull : Number(thrown);
    state.lever += (target - state.lever) * (1 - Math.exp(-dt / (grabbed !== null ? 25 : 90)));
    const summoned = document.body.classList.contains('launch-ready');
    const before = state.deploy;
    state.deploy = clamp(before + (summoned || thrown ? dt / 1500 : -dt / 500), 0, 1);
    if (before < .18 && state.deploy >= .18 && summoned) { state.shake = Math.max(state.shake, .35); Audio.deploy(); }
    // Lean in slowly, then snap back when the lever is thrown.
    state.lean += (Number(summoned) - state.lean) * (1 - Math.exp(-dt / (summoned ? 420 : 110)));
    if (state.lean < .001) state.lean = 0;
    state.leverReady = isReady() && state.deploy === 1;
    if (state.lean || rigged) {
      const { zoom, x, y } = film.push(state.lean, stages[0].p, innerWidth, innerHeight);
      rig.style.transform = state.lean ? `scale(${zoom.toFixed(4)}) translate(${(-x).toFixed(1)}px, ${y.toFixed(1)}px)` : '';
      rigged = state.lean > 0;
    }
  }
  // Every scene that plays itself says how to leave it.
  const skipper = $('.skip-scene');
  function offerSkip() {
    const label = entering || Battle?.active ? 'Skip fight' : filming > film.COUNT + 500 ? 'Skip intro' : closing > 500 ? 'Skip ending' : '';
    if (skipper.dataset.for === label) return;
    skipper.dataset.for = label;
    skipper.hidden = !label;
    if (label) skipper.textContent = label;
  }
  skipper.addEventListener('click', () => {
    if (entering) {
      const { st } = entering;
      entering = null;
      st.cleared = true;
      window.scrollTo({ top: readPoint(st), behavior: 'smooth' });
    } else if (Battle?.active) Battle.skip();
    else if (filming !== null) filming = film.COUNT + film.MS;
    else if (closing !== null) closing = finale.MS;
  });
  const isReady = () => document.body.classList.contains('launch-ready') && !menu.open;
  addEventListener('click', e => {
    const control = e.target.closest('a, button');
    if (isReady() && control?.matches('.engage')) {
      engage();
      e.stopPropagation();
    } else if (filming !== null && !control) {
      if (filming > film.COUNT + 500) filming = film.COUNT + film.MS;
      e.stopPropagation();
    } else if (closing !== null && !control) {
      if (closing > 500) closing = finale.MS;
      e.stopPropagation();
    }
  }, true);
  addEventListener('keydown', e => {
    if (!isReady() || ![' ', 'Enter'].includes(e.key) || e.repeat) return;
    if (e.target.closest?.('a, button:not(.engage)')) return;
    e.preventDefault();
    engage();
  });

  // Build upcoming scenes one at a time while nothing is moving, instead of on arrival.
  async function prepareScenes() {
    const flightJobs = [...(window.VMOrbit?.jobs || []), () => Battle?.prepare()], cardJobs = window.missionJobs || [];
    const idle = () => new Promise(done => (window.requestIdleCallback || setTimeout)(done, window.requestIdleCallback ? { timeout: 1500 } : 50));
    const rest = ms => new Promise(done => setTimeout(done, ms));
    while (flightJobs.length || cardJobs.length) {
      await idle();
      if (Math.abs(vel) > .02 || Battle?.active || replay || document.hidden) {
        await rest(200);
        continue;
      }
      const job = (flightJobs.length >= cardJobs.length ? flightJobs : cardJobs).shift();
      try {
        await job();
      } catch (error) {
        console.warn('Scene will load on arrival', error);
      }
      skyWait = 0;
    }
  }

  function tick(now) {
    if (lastT) quality.sample(now - lastT);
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
    // The launch leaves the ship in open space, so it flies on to the first words by itself.
    if (glide && !menu.open) {
      glide.t = Math.min(1, glide.t + dt / GLIDE_MS);
      window.scrollTo({ top: lerp(glide.from, glide.to, easeInOut(glide.t)), behavior: 'instant' });
      if (glide.t === 1) glide = null;
    }
    let scrollY = window.scrollY;
    // Only an uncleared fight stops the flight. Animation scrubbing follows the full scroll input.
    const atFight = !snap && !reduce && Battle &&
      stages.find(st => st.hold && !st.cleared && smoothY <= fightPoint(st) + 1);
    // The ship also waits in the cockpit for its first launch, so the music has a click to start on.
    const gate = stages[0].top + film.READY * stages[0].base;
    const atGate = !snap && !reduce && !launched && filming === null && window.VMOrbit?.available() && smoothY <= gate + 1;
    const limit = atGate ? gate : atFight ? fightPoint(atFight) : Infinity;
    if (atGate && smoothY > gate - vh * .8) Audio.prefetch();
    const held = atGate && smoothY > gate - 2;
    // Nobody gets stuck: scrolling on after a while launches without the button.
    if (held && scrollY > limit + 1 && now - waiting > 6000) engage(false);
    if (!held) waiting = now;
    if (held !== document.body.classList.contains('launch-ready')) document.body.classList.toggle('launch-ready', held);
    if (scrollY > limit) {
      scrollY = limit;
      window.scrollTo({ top: scrollY, behavior: 'instant' });
    }
    // A jump of several screens snaps instead of sweeping, so it doesn't fire every encounter on the way.
    const jumped = snap || reduce || Math.abs(scrollY - smoothY) > vh * 3;
    if (jumped && filming === null || snap) {
      smoothY = scrollY;
      snap = false;
    } else {
      smoothY += (scrollY - smoothY) * (1 - Math.exp(-dt / SCROLL_EASE_MS));
      if (Math.abs(scrollY - smoothY) < 0.05) smoothY = scrollY;
    }
    smoothY = Math.min(smoothY, limit);
    smoothY = playEntrance(smoothY, scrollY, atFight, dt);
    runFight(atFight, dt);
    smoothY = playLaunch(smoothY, scrollY, jumped, dt);
    smoothY = playFinale(smoothY, scrollY, lastY, jumped, dt);
    const y = smoothY;
    const rawV = (y - lastY) / dt;
    lastY = y;
    vel = lerp(vel, clamp(rawV, -12, 12), follow(0.15, dt));
    state.vel = vel;
    promptScroll(y, rawV, now);
    offerSkip();

    state.time = now;
    state.progress = clamp(y / maxScroll);
    state.pointer.x = lerp(state.pointer.x, pointerTarget.x, follow(0.05, dt));
    state.pointer.y = lerp(state.pointer.y, pointerTarget.y, follow(0.05, dt));
    state.shake *= Math.pow(0.0025, dt / 1000);
    state.flash *= Math.pow(0.0005, dt / 1000);
    state.warp *= Math.pow(0.08, dt / 1000);

    moveLever(dt);
    moveRoll(dt);
    const seated = stages[0].p > .16 && stages[0].p < film.CUT && !!window.VMOrbit?.available();
    if (seated !== document.body.classList.contains('seated')) document.body.classList.toggle('seated', seated);
    const liftoff = progressOf(stages[0], y);
    if (!reduce && liftoff > .65 && liftoff < film.CUT) state.shake = Math.max(state.shake, .1 + .5 * ((liftoff - .65) / .15) ** 2);
    const rolling = !!entering || !reduce && !!window.VMOrbit?.available() && liftoff >= film.CUT && liftoff < .99 ||
      !reduce && progressOf(last, y) > finale.FROM && progressOf(last, y) < finale.BARS;
    if (rolling !== wasRolling) {
      wasRolling = rolling;
      document.body.classList.toggle('filming', rolling);
    }

    const sx = (Math.random() - 0.5) * 16 * state.shake;
    const sy = (Math.random() - 0.5) * 16 * state.shake;

    let slow = 0, focus = 0, active = null, stretch = 0, leaving = false;
    for (const st of stages) {
      st.prev = st.p;
      st.p = progressOf(st, y);
      if (st.hold) {
        st.play = clamp((y - holdStart(st)) / st.hold);
        if (st.play > .999 && st.p < 1) st.watched = true;
      }
      events(st);
      if (st.p > -0.2 && st.p < 1.2) focus = Math.max(focus, apply(st, sx, sy));
      else if (st.key !== '0' || st.near) apply(st, 0, 0);
      slow = Math.max(slow, slowmoOf(st));
      const cruising = st.gap && y < st.top && y >= st.top - st.gap;
      if (!active && (cruising || st.p >= 0 && (st.p < 1 || st === last))) active = st;
      if (cruising && st.gap > vh) stretch = Math.sin((st.top - y) / st.gap * Math.PI);
      if (st.type === 'meteor' && st.prev < CARD_GONE && st.prev > 0 && st.p >= CARD_GONE && st.p < 1.4) leaving = true;
      if (st.id === 'ch-engine' && st.prev < room.LEAVE && st.prev > room.ENTER && st.p >= room.LEAVE) leaving = true;
      if (st.id === 'ch-road' && st.prev < field.LEAVE && st.prev > .2 && st.p >= field.LEAVE) leaving = true;
      const s = state.stages[st.i];
      s.p = st.p;
      if (st.p < .02) s.dead = false;
      s.R = st.R;
    }

    state.slowmo = lerp(state.slowmo, slow, follow(0.06, dt));
    state.focus = lerp(state.focus, focus, follow(0.08, dt));
    state.cruise = lerp(state.cruise, stretch * clamp(Math.abs(vel) * 1.6), follow(0.05, dt));
    moveBoost(leaving, dt);
    const ending = moveFinale();
    const cruise = 1.1 * (1 - state.slowmo * 0.92);
    // Parked above Earth until the lever is pulled, so scrolling only boards the ship.
    state.underway = clamp((stages[0].p - film.READY) / (film.CUT - film.READY)) ** 2;
    state.speed = reduce ? 0 : state.underway * clamp(cruise + vel * 3.2 * (1 - state.slowmo * 0.6) + state.warp * 6, -5, 9);

    state.chapter = active && (active.type === 'chapter' || active.type === 'sun') ? active : null;
    // Behind an open card the sky only shows at the edges, so slow machines draw it less often.
    const covered = focus > .97 && active && active.type !== 'cockpit' && active.type !== 'chapter' &&
      state.flash < .01 && state.shake < .01 && !Battle?.active;
    skyTime += dt;
    if (--skyWait <= 0 || !covered) {
      state.dt = skyTime;
      Space.render(state);
      skyTime = 0;
      skyWait = [1, 2, 2, 3][quality.level];
    }
    if (!menu.open) Battle?.draw(dt);
    window.VMAssembly.draw(dt);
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

    const approach = active === last ? 1 : active?.id === 'ch-sun' ? easeInOut(clamp(active.p)) : 0;
    const reading = menu.open || (active?.type === 'meteor' && active.p >= .5 && active.p < .87);
    // No wind from inside the ship: before launch, or in the engine room.
    const indoors = active?.type === 'cockpit' ? active.p < film.HIT : active?.id === 'ch-engine' && room.inside(active.p);
    const inFlight = !reduce && !menu.open && !Battle?.active && !indoors &&
      (active?.type === 'cockpit' || active?.type === 'chapter' || focus < .55);
    const flying = Battle?.active || ['chapter','meteor'].includes(active?.type) || (active?.type === 'cockpit' && !indoors);
    const adventure = menu.open || (active?.type === 'cockpit' && indoors) ? 0 : reading ? .4 : flying ? 1 : active === last && !reduce ? ending.music : .4;
    Audio.flight(state.speed, state.slowmo, approach, reading, inFlight ? vel : 0, adventure, !!Battle?.active,
      !reduce && (active?.type === 'cockpit' && active.p >= film.CUT && active.p < film.HIT || active === last && ending.silent));
    if (!reduce && Audio.on) Audio.meter(bars,now);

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
    if (!reduce) setTimeout(prepareScenes, 900);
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
