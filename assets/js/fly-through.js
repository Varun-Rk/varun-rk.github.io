// Tools shared by the places the ship flies through: a perspective camera and a model builder.
(() => {
  'use strict';
  const T = window.Flight3D;
  const clamp = x => Math.max(0, Math.min(x, 1));
  const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));
  const rgb = hex => [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(v => v / 255);

  // Everything that never moves shares one mesh and one set of ink lines.
    function sculpture(solid, outline, ink) {
      const points = [], paint = [], lines = [], stylus = new T.Mesh();
      function add(geometry, hex, x, y, z, { spin = 0, turn = [0, 0, 0], glow = 0, edges = true } = {}) {
        stylus.position.set(x * Math.cos(spin) - y * Math.sin(spin), x * Math.sin(spin) + y * Math.cos(spin), z);
        stylus.rotation.set(turn[0], turn[1], turn[2] + spin, 'ZYX');
        stylus.updateMatrix();
        const placed = geometry.clone().applyMatrix4(stylus.matrix), from = placed.attributes.position.array;
        const order = placed.index ? placed.index.array : Array.from({ length: from.length / 3 }, (_, i) => i);
        const color = rgb(hex);
        for (const i of order) {
          points.push(from[i * 3], from[i * 3 + 1], from[i * 3 + 2]);
          paint.push(...color, glow);
        }
        if (edges && !glow) for (const v of new T.EdgesGeometry(placed, 30).attributes.position.array) lines.push(v);
      }
      function finish(parent) {
        const body = new T.BufferGeometry();
        body.setAttribute('position', new T.Float32BufferAttribute(points, 3));
        body.setAttribute('paint', new T.Float32BufferAttribute(paint, 4));
        const mesh = new T.Mesh(body, solid);
        const wire = new T.BufferGeometry(), stroke = rgb(ink);
        wire.setAttribute('position', new T.Float32BufferAttribute(lines, 3));
        wire.setAttribute('paint', new T.Float32BufferAttribute(lines.flatMap((_, i) => i % 3 ? [] : [...stroke, 0]), 4));
        mesh.add(new T.LineSegments(wire, outline));
        for (const m of [mesh, mesh.children[0]]) m.frustumCulled = false;
        parent.add(mesh);
        return mesh;
      }
      return { add, finish };
    }

  // Looks straight down the flight path, with its vanishing point on the Sun.
  function eye() {
    // The bundled library only exports a flat camera, so give one a perspective lens.
    const lens = new T.OrthographicCamera();
    lens.isOrthographicCamera = false;
    return {
      lens,
      place(x, y, z, lean, w, h, horizon) {
        lens.position.set(x, y, z);
        lens.up.set(Math.sin(lean), Math.cos(lean), 0);
        lens.lookAt(x, y, z - 1);
        lens.updateMatrixWorld();
        const near = .3, far = 4000, f = 1 / Math.tan((w < h ? 82 : 72) * Math.PI / 360);
        lens.projectionMatrix.set(f * h / w, 0, 0, 0, 0, f, 2 * horizon - 1, 0,
          0, 0, (far + near) / (near - far), 2 * far * near / (near - far), 0, 0, -1, 0);
        lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
      }
    };
  }

  window.VMFlythrough = { clamp, smooth, rgb, sculpture, eye };
})();
