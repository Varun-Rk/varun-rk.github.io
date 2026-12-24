// The road so far: a dense asteroid field, lit by the Sun ahead, that the ship weaves through.
(() => {
  'use strict';
  const START = .17, LEAVE = .84, LENGTH = 300;
  const { clamp, smooth, eye } = window.VMFlythrough;
  const pace = (LENGTH - 4) / (LEAVE - START);
  const ahead = p => (START - p) * pace;
  // The clear channel through the rocks.
  const bend = z => 20 * Math.sin(z * .027) * smooth(-z / 60) * smooth((LENGTH + z) / 70);
  const climb = z => 6 * Math.sin(z * .019 + 1) * smooth(-z / 60) * smooth((LENGTH + z) / 70);
  // Boulders that swing in close, alternating sides.
  const CLOSE = [-48, -96, -146, -198, -250];

  window.VMAsteroidField = {
    LEAVE,
    PASSES: CLOSE.map(z => START - z / pace),
    lean: p => (bend(ahead(p) - 6) - bend(ahead(p) + 6)) * -.07 * smooth((p - START) / .1) * smooth((LEAVE - p) / .08)
  };

  window.createAsteroidField = ({ T, renderer, scene }) => {
    const set = new T.Group();
    set.visible = false;
    scene.add(set);
    const vertexShader = `attribute vec4 paint; varying vec4 tone; varying vec3 at, own; varying float depth;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.), eye=viewMatrix*world;
        at=world.xyz; own=position; tone=paint; depth=-eye.z; gl_Position=projectionMatrix*eye;
      }`;
    const common = `uniform float fade, air; varying vec4 tone; varying vec3 at, own; varying float depth;
      vec3 haze(vec3 c){ return mix(vec3(.1,.07,.24),c,exp(-max(depth-30.,0.)*.0055*air)); }`;
    const material = (body, uniforms, transparent = false) => new T.ShaderMaterial({ side: T.DoubleSide, uniforms, transparent, vertexShader, fragmentShader: common + body });
    const near = { fade: { value: 1 }, air: { value: 1 } }, alone = { fade: { value: 1 }, air: { value: 0 } };
    // Warm on the faces turned to the Sun, cool in shade, with small craters pressed into the stone.
    const STONE = `
      vec3 hash(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
      void main(){
        vec3 n=normalize(cross(dFdx(at),dFdy(at)));
        if(!gl_FrontFacing) n=-n;
        float lit=dot(n,normalize(vec3(-.35,.8,.5)))*.5+.5, sun=-n.z+.25*n.y;
        vec3 q=own*.62, cell=floor(q); float pit=9.;
        for(int i=0;i<8;i++){
          vec3 g=cell+floor(vec3(mod(float(i),2.),mod(float(i)/2.,2.),float(i)/4.)), r=hash(g);
          pit=min(pit,length(q-g-.25-.5*r)/(.12+.3*r.x*r.x));
        }
        float soft=fwidth(pit), clear=1.-smoothstep(.25,1.2,soft);
        vec3 c=tone.rgb*(.36+.3*smoothstep(.4,.43,lit)+.34*smoothstep(.7,.73,lit));
        c*=1.-.3*(1.-smoothstep(1.-soft,1.+soft,pit))*clear;
        c*=1.+.25*(smoothstep(1.-soft,1.+soft,pit)-smoothstep(1.16-soft,1.16+soft,pit))*clear;
        c+=(tone.rgb+.12)*vec3(1.,.46,.13)*1.25*smoothstep(.02,.07,sun);
        c+=vec3(.05,.12,.3)*smoothstep(.35,.7,n.x)*.6;
        gl_FragColor=vec4(haze(c),fade);
      }`;
    const LINE = 'void main(){ gl_FragColor=vec4(haze(tone.rgb),fade); }', INK = 0x0c0b1a;
    const stone = material(STONE, near), outline = material(LINE, near);
    const sculpture = () => window.VMFlythrough.sculpture(stone, outline, INK);
    const COLORS = [0xa0593f, 0x7c5a80, 0xb07a52, 0x5e4c7c];
    const random = i => (Math.sin(i * 127.1 + 3.7) * 43758.5453 % 1 + 1) % 1;

    function boulder(seed, radius) {
      const vertices = [], index = [], ROWS = radius > 3 ? 7 : 5, SIDES = radius > 3 ? 10 : 7;
      for (let row = 0; row <= ROWS; row++) {
        const lat = row * Math.PI / ROWS;
        for (let i = 0; i < SIDES; i++) {
          const a = (i + row * .45) * 2 * Math.PI / SIDES;
          const lump = 1 + .2 * Math.sin(seed * 19 + i * 2.37 + row * 3.7) + .16 * Math.sin(a * 2 + seed) * Math.sin(lat * 2 + seed * 3);
          vertices.push(radius * Math.sin(lat) * lump * Math.cos(a), radius * .8 * Math.cos(lat) * (1 + .12 * Math.sin(seed)), radius * Math.sin(lat) * lump * Math.sin(a) * 1.2);
          if (!row) continue;
          const now = row * SIDES + i, next = row * SIDES + (i + 1) % SIDES;
          if (row > 1) index.push(now - SIDES, next - SIDES, now);
          if (row < ROWS) index.push(next - SIDES, next, now);
        }
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      geometry.setIndex(index);
      return geometry;
    }

    // The field itself stands still; its rocks ring the channel from every side.
    const field = sculpture();
    for (let i = 0; i < 150; i++) {
      const z = 10 - (LENGTH - 4) * (i / 150), a = i * 2.39996, small = i % 3 === 0;
      const radius = small ? .5 + 1.1 * random(i) : 2 + 6.5 * random(i) ** 2;
      const reach = (small ? 8 : 13) + radius + (small ? 12 : 34) * random(i + 200);
      field.add(boulder(i, radius), COLORS[i % 4], bend(z) + Math.cos(a) * reach * 1.25, climb(z) + Math.sin(a) * reach, z, { turn: [i, i * 2, 0] });
    }
    field.finish(set);

    const tumbling = [];
    function tumble(seed, radius, x, y, z, speed) {
      const spin = new T.Group(), body = sculpture();
      body.add(boulder(seed, radius), COLORS[seed % 4], 0, 0, 0);
      body.finish(spin);
      spin.position.set(x, y, z);
      set.add(spin);
      tumbling.push({ spin, seed, speed });
    }
    CLOSE.forEach((z, i) => {
      const side = i % 2 ? 1 : -1;
      tumble(i * 7 + 2, 6.5 + i * .5, bend(z) + side * 12.5, climb(z) + (i % 3 - 1) * 3, z, .16);
    });
    for (let i = 0; i < 9; i++) {
      const z = -30 - i * 29, a = i * 2.1 + .6;
      tumble(i + 60, 1 + random(i + 9), bend(z) + Math.cos(a) * 9, climb(z) + Math.sin(a) * 6.5, z, .7);
    }

    // The last cluster of the field, waiting at the ports of call. One unit is its main rock's radius.
    const straggler = new T.Group();
    straggler.userData.fade = alone.fade;
    const cluster = window.VMFlythrough.sculpture(material(STONE, alone, true), material(LINE, alone, true), INK);
    for (const [seed, radius, x, y, z] of [[24, 5.6, 0, 0, 0], [8, 1.7, 7.6, 3.2, 1], [13, 1.1, -6.9, 4.2, 2], [18, .8, -7.4, -3.4, -1], [31, .6, 5.6, -5.4, 2], [6, .45, 9.4, -1.2, 0]]) {
      cluster.add(boulder(seed, radius), COLORS[seed % 4], x, y, z, { turn: [seed, seed * 2, 0] });
    }
    cluster.finish(straggler).scale.setScalar(1 / 5.6);

    const { lens, place } = eye();
    function draw(p, time, w, h, horizon, pointer) {
      const far = Math.max(0, START - p) / START, z = far ? 14 + 60 * far + 2800 * far ** 5 : ahead(p) + 14;
      place(bend(z - 6) + pointer.x * 1.2, climb(z - 6) - pointer.y * .8, z, -.5 * window.VMAsteroidField.lean(p), w, h, horizon);
      for (const { spin, seed, speed } of tumbling) spin.rotation.set(seed + time * speed, seed * 2 + time * speed * .6, 0);
      set.visible = true;
      renderer.render(set, lens);
      set.visible = false;
    }
    return { set, draw, straggler };
  };
})();
