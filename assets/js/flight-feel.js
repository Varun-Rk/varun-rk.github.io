'use strict';

// Gives the ship weight: springs carry it into turns, surges and stops, and its wingtips leave streaks.
window.createFlightFeel = ({ T, scene, ship }) => {
  const POINTS = 26, LIFE = .3, TIP = [4.24, -.11, 2.6];
  const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
  const spring = (stiffness, damping) => ({ at: 0, v: 0, stiffness, damping });
  const side = spring(46, 11), surge = spring(34, 6.6), roll = spring(90, 11);
  let phase = 0, flare = 0, awake = false;

  function pull(body, target, dt) {
    for (let left = dt; left > 0; left -= .008) {
      const step = Math.min(left, .008);
      body.v += ((target - body.at) * body.stiffness - body.v * body.damping) * step;
      body.at += body.v * step;
    }
  }
  function rest() {
    for (const body of [side, surge, roll]) body.at = body.v = 0;
    phase = flare = 0;
    awake = false;
  }

  function fly(s, pose, w, h, active) {
    if (!active) { rest(); return 0; }
    const dt = Math.min(.05, s.dt * .001), scroll = Math.tanh(s.vel * .75);
    awake = true;
    // Touch screens have no pointer to follow, so forward speed alone makes the ship weave.
    phase += dt * (.6 + .6 * Math.abs(scroll));
    const weave = Math.sin(phase) * (.003 + .007 * Math.abs(surge.at));
    pull(side, s.pointer.x * .015 + weave, dt);
    pull(surge, Math.max(-.55, scroll), dt);
    pull(roll, clamp(side.v * 5, -.42, .42), dt);
    const braking = clamp(surge.at - Math.max(0, scroll)) * Number(scroll > -.2);
    flare += (braking - flare) * (1 - Math.exp(-dt * 11));
    const calm = 1 - .45 * s.focus;
    pose.x += side.at * w;
    pose.y -= surge.at * h * .04 * calm;
    pose.s *= 1 - .15 * surge.at * calm;
    ship.rotation.x += (.34 * flare - .13 * surge.at) * calm;
    ship.rotation.y -= roll.at * .55;
    ship.rotation.z -= roll.at;
    return Math.max(-.3, .9 * Math.max(0, scroll) - .85 * flare);
  }

  // Two layers per wing: a yellow streak on a wider one in ink.
  const layers = [[0x0a0b1c, 1.9, 1.5, -402], [0xffd23f, 1, 0, -400]].map(([color, wide, edge, z]) => {
    const position = new T.Float32BufferAttribute(new Float32Array(POINTS * 4 * 3), 3), index = [];
    for (let wing = 0; wing < 2; wing++) for (let i = 0; i < POINTS - 1; i++) {
      const a = (wing * POINTS + i) * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', position);
    geometry.setIndex(index);
    const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, position, wide, edge, z };
  });
  const trails = [[], []], tip = ship.position.clone();
  let strength = 0;

  function streak(s, w, h, wanted) {
    const dt = Math.min(.05, s.dt * .001);
    const effort = wanted && awake && ship.visible
      ? clamp((Math.max(Math.abs(surge.at), Math.abs(roll.at) * 1.7, s.boost, s.roll?.swell || 0) - .16) * 1.5) : 0;
    strength += (effort - strength) * (1 - Math.exp(-dt * (effort > strength ? 14 : 7)));
    const shown = strength > .08 && wanted;
    for (const { mesh } of layers) mesh.visible = shown;
    if (!shown) {
      trails[0].length = trails[1].length = 0;
      return;
    }
    // The air streams away from the vanishing point, like the stars.
    const vx = -s.pointer.x * w * .035, vy = h * (.5 - s.horizon), flow = (.75 + .7 * strength) * dt;
    ship.updateMatrixWorld();
    trails.forEach((trail, wing) => {
      for (const point of trail) {
        point.age += dt;
        point.x += (point.x - vx) * flow;
        point.y += (point.y - vy) * flow;
      }
      tip.set(TIP[0] * (wing ? 1 : -1), TIP[1], TIP[2]).applyMatrix4(ship.matrixWorld);
      trail.unshift({ x: tip.x, y: tip.y, age: 0 });
      while (trail.length > POINTS || trail.length > 2 && trail[trail.length - 1].age > LIFE * strength) trail.pop();
      const size = ship.scale.x * 4.2 * .034 * (.55 + .45 * strength);
      for (let i = 0; i < POINTS; i++) {
        const k = Math.min(i, trail.length - 1), a = trail[Math.max(0, k - 1)], b = trail[k], c = trail[Math.min(trail.length - 1, k + 1)];
        const dx = c.x - a.x, dy = c.y - a.y, long = Math.hypot(dx, dy) || 1, u = Math.min(1, k / Math.max(1, trail.length - 1));
        const girth = size * Math.min(1, .35 + u * 4) * (1 - u) ** .8;
        for (const { position, wide, edge, z } of layers) {
          const half = girth * wide + edge * Math.min(1, (1 - u) * 4);
          const n = (wing * POINTS + i) * 2;
          position.setXYZ(n, b.x - dy / long * half, b.y + dx / long * half, z);
          position.setXYZ(n + 1, b.x + dy / long * half, b.y - dx / long * half, z);
        }
      }
    });
    for (const { position } of layers) position.needsUpdate = true;
  }
  return { fly, streak, rest };
};
