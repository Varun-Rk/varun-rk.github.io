// Keeps the flight smooth on slow machines by drawing the art with fewer pixels.
// Text is HTML, so it stays sharp at every level.
(() => {
  'use strict';
  const SHARE = [1, .55, .3, .16];
  // HD draws up to 1.5 times per point on a 5K screen, and at full Retina on a laptop.
  const HD_SHARE = 3.8, HD_SLOW_MS = 19;
  const SLOW_MS = 23, WINDOW_MS = 1100;
  const listeners = [];
  let level = navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4 ? 1 : 0;
  try { level = Math.max(level, Math.min(3, Number(sessionStorage.getItem('quality')) || 0)); } catch {}
  let hd = level === 0;
  try { hd = hd && sessionStorage.getItem('hd') !== '0'; } catch {}
  let frames = [], elapsed = 0, settle = 2500, previous = Infinity, capped = false;

  function mark() {
    document.documentElement.classList.toggle('lite', level > 0);
  }
  mark();

  window.VMQuality = {
    get level() { return level; },
    get hd() { return hd; },
    onChange(fn) { listeners.push(fn); },

    // Device pixels per CSS pixel for a canvas of this size.
    ratio(w, h, budget) {
      const fit = Math.sqrt(budget * (hd ? HD_SHARE : SHARE[level]) / (w * h));
      return Math.max(.4, Math.min(devicePixelRatio || 1, 2, fit));
    },

    // Without a GPU the browser draws WebGL on the processor, where the illustrated flight is far smoother.
    isSoftware(gl) {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    },

    // Judged on the median, so a single hitch never costs sharpness.
    sample(ms) {
      if (level === 3 || capped) return;
      if (ms > 1000) { frames = []; elapsed = 0; return; }
      if (settle > 0) { settle -= ms; return; }
      frames.push(ms);
      elapsed += ms;
      if (elapsed < WINDOW_MS || frames.length < 8) return;
      const median = frames.sort((a, b) => a - b)[frames.length >> 1];
      frames = [];
      elapsed = 0;
      if (median < (hd ? HD_SLOW_MS : SLOW_MS)) return;
      if (hd) {
        hd = false;
        settle = 500;
        try { sessionStorage.setItem('hd', '0'); } catch {}
        for (const fn of listeners) fn();
        return;
      }
      // Battery savers lock the page to 30 fps, where fewer pixels buy nothing.
      capped = Math.abs(median - 33.3) < 1 && median > previous * .92;
      previous = median;
      if (capped) return;
      level = Math.min(3, level + (median > 45 ? 2 : 1));
      settle = 500;
      try { sessionStorage.setItem('quality', level); } catch {}
      mark();
      for (const fn of listeners) fn();
    },

    // Compile an object's shaders in the background, then draw it once into a corner
    // so its geometry is uploaded before the visitor reaches it.
    async warm(renderer, scene, camera, object, canDraw = () => true) {
      await Promise.race([
        renderer.compileAsync(object, camera, scene),
        new Promise(done => setTimeout(done, 4000))
      ]);
      if (!canDraw()) return;
      const before = new Map();
      const remember = o => before.has(o) || before.set(o, [o.visible, o.frustumCulled]);
      const parent = object.parent;
      if (!parent) scene.add(object);
      try {
        for (const child of scene.children) {
          remember(child);
          if (!child.isLight) child.visible = false;
        }
        object.traverse(o => {
          remember(o);
          o.visible = true;
          o.frustumCulled = false;
        });
        renderer.setViewport(0, 0, 4, 4);
        renderer.render(scene, camera);
      } finally {
        for (const [o, [visible, culled]] of before) {
          o.visible = visible;
          o.frustumCulled = culled;
        }
        if (!parent) scene.remove(object);
      }
    }
  };
})();
