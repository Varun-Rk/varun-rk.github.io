'use strict';

// The pilot's ship as a blueprint. Lit systems take on their real paint; the rest stays a line drawing.
window.createHood = ({ T, renderer, scene, camera, mount }) => {
  const LINE = new T.Color(0x7f97d6), INK = new T.Color(0x0a0b1c), PLAN = new T.Color(0x263666);
  const SPAN = 9.6;
  const clamp = x => Math.max(0, Math.min(1, x));
  const systems = {
    cockpit: { anchor: [0, .85, -1.3], lit: 0 },
    sensors: { anchor: [0, .12, -4], lit: 0 },
    reactor: { anchor: [0, .6, 1.5], lit: 0 },
    engines: { anchor: [1.36, .6, 1.6], lit: 0 },
    hull: { lit: 0 }
  };
  const root = new T.Group(), parts = [];
  function part(parent, geometry, color, x, y, z, glow = false) {
    const face = { side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
    const paint = glow ? new T.MeshBasicMaterial({ ...face }) : new T.MeshStandardMaterial({ ...face, roughness: .6, flatShading: true });
    const line = new T.LineBasicMaterial();
    const mesh = new T.Mesh(geometry, paint);
    mesh.position.set(x, y, z);
    mesh.add(new T.LineSegments(new T.EdgesGeometry(geometry, 30), line));
    parent.add(mesh);
    parts.push({ mesh, paint, line, color: new T.Color(color), hex: color });
    return mesh;
  }
  const box = (parent, color, x, y, z, w, h, d, glow) => part(parent, new T.BoxGeometry(w, h, d), color, x, y, z, glow);
  const { ship, flames } = window.buildShip({ T, part, box });
  // The drawing the finished ship lifts off from, left on the page once it has gone.
  const face = new T.MeshBasicMaterial({ color: PLAN, side: T.DoubleSide, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const edge = new T.LineBasicMaterial({ color: LINE, transparent: true });
  const drawn = [];
  function trace(parent, geometry, color, x, y, z) {
    const mesh = new T.Mesh(geometry, face);
    mesh.position.set(x, y, z);
    mesh.add(new T.LineSegments(new T.EdgesGeometry(geometry, 30), edge));
    parent.add(mesh);
    drawn.push(mesh);
    return mesh;
  }
  const plan = window.buildShip({ T, part: trace, box: (parent, color, x, y, z, w, h, d) => trace(parent, new T.BoxGeometry(w, h, d), color, x, y, z) });
  for (const { mesh } of plan.flames) mesh.visible = false;
  for (const model of [ship, plan.ship]) {
    model.rotation.order = 'XYZ';
    root.add(model);
  }
  let left = false;

  function systemOf({ mesh, hex }) {
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    const x = (min.x + max.x) / 2 + mesh.position.x, z = (min.z + max.z) / 2 + mesh.position.z;
    if (x > 4 || z < -3.6) return 'sensors';
    if (Math.abs(x - 1.36) < .05) return 'engines';
    if (x < .05 && z < -.8 && hex !== 0xfff2d8) return 'cockpit';
    if (Math.abs(x - .74) < .05 || x < .05 && z > .3 && hex !== 0xfff2d8) return 'reactor';
    return 'hull';
  }
  for (const p of parts) p.system = systems[systemOf(p)];

  const labels = [...mount.querySelectorAll('.system-tab')];
  const leaders = labels.map(label => ({ label, name: label.dataset.system,
    line: mount.querySelector(`.leaders [data-system="${label.dataset.system}"]`) }));
  const spot = ship.position.clone();
  let W = 1, H = 1, unit = 1;

  function fit(w, h) {
    W = w; H = h;
    unit = Math.min(w / (SPAN * 1.13), h / (SPAN * .98));
    renderer.setPixelRatio(window.VMQuality.ratio(w, h, 2200000));
    renderer.setSize(w, h, false);
    Object.assign(camera, { left: -w / 2 / unit, right: w / 2 / unit, top: h / 2 / unit, bottom: -h / 2 / unit });
    camera.updateProjectionMatrix();
    for (const leader of leaders) {
      leader.x = leader.label.offsetLeft;
      leader.y = leader.label.offsetTop;
    }
  }
  function onScreen(x, y, z, node = ship) {
    spot.set(x, y, z).applyMatrix4(node.matrixWorld);
    return [W / 2 + spot.x * unit, H / 2 - spot.y * unit];
  }

  // launch runs 0 to 1: the hull gets its paint, then the ship climbs away along its nose.
  function draw(lit, launch, dt, time, pointer) {
    const charge = clamp(launch / .3), away = clamp((launch - .34) / .6) ** 2.4;
    for (const name in systems) {
      const s = systems[name], goal = Number(name === 'hull' ? launch > 0 : lit.includes(name));
      s.lit = dt ? goal + (s.lit - goal) * Math.exp(-dt * 8) : goal;
      if (Math.abs(s.lit - goal) < .004) s.lit = goal;
    }
    for (const { paint, line, color, system } of parts) {
      paint.color.lerpColors(PLAN, color, system.lit);
      line.color.lerpColors(LINE, INK, clamp(system.lit * 1.4));
    }
    const burn = systems.engines.lit;
    for (const { mesh, length } of flames) {
      mesh.visible = burn > .02;
      mesh.scale.y = Math.max(.01, burn * (1.05 + 1.1 * charge + .08 * Math.sin(time * 26)));
      mesh.position.z = 2.75 + length * mesh.scale.y / 2;
    }
    ship.rotation.set(.95 + .05 * pointer.y, -.62 + .07 * Math.sin(time * .5) + .08 * pointer.x, .12);
    ship.position.set(-.15, .1 + .06 * Math.sin(time * 1.1), 0);
    ship.visible = away < 1;
    left = launch > .34;
    plan.ship.visible = left;
    if (left) {
      face.opacity = edge.opacity = clamp((launch - .34) / .3);
      plan.ship.rotation.copy(ship.rotation);
      plan.ship.position.copy(ship.position);
      plan.ship.position.z = -14;
      plan.ship.updateMatrixWorld(true);
    }
    ship.scale.setScalar(Math.max(.01, 1 - away));
    if (launch) {
      ship.updateMatrixWorld(true);
      const [tailX, tailY] = onScreen(0, 0, 1), [noseX, noseY] = onScreen(0, 0, -1);
      const far = Math.hypot(noseX - tailX, noseY - tailY) || 1, x = (noseX - tailX) / far, y = (tailY - noseY) / far;
      // Shrinking as it goes keeps it inside the drawing, so it is never cut off at the edge.
      const reach = Math.min(W / 2 / Math.max(.1, Math.abs(x)), H / 2 / Math.max(.1, Math.abs(y))) / unit;
      const travel = reach * .94 * away - .45 * Math.sin(Math.PI * clamp(launch / .5));
      const shake = .05 * charge * (1 - away);
      ship.position.x += x * travel + shake * Math.sin(time * 71);
      ship.position.y += y * travel + shake * Math.sin(time * 83);
    }
    ship.updateMatrixWorld(true);
    renderer.render(scene, camera);
    for (const { name, line, x, y } of leaders) {
      const [px, py] = onScreen(...systems[name].anchor, left ? plan.ship : ship);
      line.firstElementChild.setAttribute('d', `M${x} ${y}L${px.toFixed(1)} ${py.toFixed(1)}`);
      line.lastElementChild.setAttribute('cx', px.toFixed(1));
      line.lastElementChild.setAttribute('cy', py.toFixed(1));
    }
  }
  // The system under a tap, judged by the closest part of the ship.
  function pick(x, y) {
    let best = null, reach = Math.max(34, unit * .9);
    for (const [i, { mesh, system }] of parts.entries()) {
      if (system === systems.hull) continue;
      const { min, max } = mesh.geometry.boundingBox;
      const [px, py] = onScreen((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2, left ? drawn[i] : mesh);
      const far = Math.hypot(px - x, py - y);
      if (far < reach) { reach = far; best = system; }
    }
    return Object.keys(systems).find(name => systems[name] === best);
  }
  return { root, fit, draw, pick };
};
