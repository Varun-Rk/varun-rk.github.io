// The engine room: one solid structure the ship flies into, through and out of.
(() => {
  'use strict';
  const ENTER = .2, LEAVE = .8, LENGTH = 220, BORE = 6, HALL = 15;
  const clamp = x => Math.max(0, Math.min(x, 1));
  const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));

  window.VMEngineRoom = {
    ENTER, LEAVE,
    inside: p => p > ENTER && p < LEAVE,
    // How far the ship and the camera lean together.
    lean: p => .34 * Math.sin((p - ENTER) * 14) * smooth((p - .12) / .16) * smooth((.92 - p) / .16)
  };

  window.createEngineRoom = ({ T, renderer, scene }) => {
    const set = new T.Group();
    set.visible = false;
    scene.add(set);
    const clock = { value: 0 };
    const rgb = hex => [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(v => v / 255);
    const steel = 0x59608a, dark = 0x23213f, ink = 0x0c0b1a, cream = 0xfff2d8, red = 0xff4821, yellow = 0xffce3a, cyan = 0x3fe4ff, orange = 0xff9a2e;

    const vertex = `attribute vec4 paint; varying vec4 tone; varying vec3 at; varying float depth;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.), eye=viewMatrix*world;
        at=world.xyz; depth=-eye.z; tone=paint;
        gl_Position=projectionMatrix*eye;
      }`;
    // Light rolls down the structure in bands, and warm sunlight reaches in from the far end.
    const air = `uniform float clock;
      float band(float z){ float d=fract((-z-clock*26.)/74.); return exp(-pow((d-.5)*9.,2.)); }
      vec3 air(vec3 c,float z,float depth){
        c+=c*band(z)*vec3(.45,.75,1.)*.7;
        c+=(c+.1)*vec3(1.,.5,.16)*.9*exp(-(${LENGTH}.+z)/22.)*step(z,1.);
        return mix(vec3(.075,.055,.17),c,exp(-max(depth-14.,0.)*(z>-.5 ? .0022 : .0105)));
      }`;
    const material = (fragmentShader, vertexShader = vertex) => new T.ShaderMaterial({
      side: T.DoubleSide, uniforms: { clock }, vertexShader, fragmentShader
    });
    const solid = material(`${air} varying vec4 tone; varying vec3 at; varying float depth;
      void main(){
        vec3 n=normalize(cross(dFdx(at),dFdy(at)));
        float lit=dot(n,normalize(vec3(.35,.8,.55)))*.5+.5;
        float step3=.5+.28*smoothstep(.36,.4,lit)+.3*smoothstep(.68,.72,lit);
        gl_FragColor=vec4(mix(air(tone.rgb*step3,at.z,depth),tone.rgb,tone.a*exp(-depth*.004)),1.);
      }`);
    const outline = material(`${air} varying vec4 tone; varying vec3 at; varying float depth;
      void main(){ gl_FragColor=vec4(air(tone.rgb,at.z,depth),1.); }`);

    // Everything that never moves shares one mesh and one set of ink lines.
    function sculpture() {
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
    const block = (w, h, d) => new T.BoxGeometry(w, h, d);
    const facet = Math.PI / 4, side = r => 2 * r * Math.tan(facet / 2);

    // Plated walls: the outer hull, the bore, the reactor hall, and the bore again.
    const profile = [[7, 34], [1.5, 21], [0, BORE + 1.2], [-1, BORE], [-70, BORE], [-78, HALL], [-142, HALL], [-150, BORE], [-LENGTH + 1, BORE], [-LENGTH, BORE + .7]];
    const shell = [], plate = [], order = [];
    let run = 0;
    profile.forEach(([z, r], i) => {
      if (i) run += Math.hypot(z - profile[i - 1][0], r - profile[i - 1][1]);
      for (let k = 0; k < 8; k++) for (const end of [-1, 1]) {
        const a = (k + end / 2) * facet, reach = r / Math.cos(facet / 2);
        if (i) {
          const now = shell.length / 3, before = now - 16;
          if (end < 0) order.push(before, before + 1, now, before + 1, now + 1, now);
        }
        shell.push(Math.cos(a) * reach, Math.sin(a) * reach, z);
        plate.push(end * side(r) / 2, run, k, side(r) / 2);
      }
    });
    const walls = new T.BufferGeometry();
    walls.setAttribute('position', new T.Float32BufferAttribute(shell, 3));
    walls.setAttribute('paint', new T.Float32BufferAttribute(plate, 4));
    walls.setIndex(order);
    const wall = new T.Mesh(walls, material(`${air} varying vec4 tone; varying vec3 at; varying float depth;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
      void main(){
        float across=tone.x, along=tone.y, k=floor(tone.z+.5);
        vec2 size=vec2(1.66,3.35), cell=floor(vec2(across,along)/size+vec2(.5,0.)), q=vec2(across,along)-(cell+vec2(0.,.5))*size;
        float chance=hash(cell+k*17.), soft=fwidth(along)+fwidth(across), clear=1.-smoothstep(.12,.7,soft);
        vec3 c=mix(vec3(.125,.11,.24),vec3(.18,.175,.33),mod(k,2.));
        c*=.84+.36*fract(chance*7.);
        vec2 edge=size*.5-abs(q);
        float seam=1.-smoothstep(.05,.05+soft,min(edge.x,edge.y));
        // Some plates are vents, some carry lamps, some are painted.
        float inner=smoothstep(.2,.2+soft,min(edge.x,edge.y));
        if(chance>.8) c=mix(c,vec3(.05,.045,.11),inner*clear*smoothstep(.42,.42+soft*2.,abs(fract(q.y*2.2)-.5)*2.));
        else if(chance<.03) c=mix(c,vec3(.72,.2,.11),inner*.85);
        else if(chance<.13){
          float lamp=smoothstep(.5,.5+soft,edge.x)*smoothstep(1.2,1.2+soft,edge.y);
          float blink=.65+.35*step(.3,fract(clock*.5+chance*40.));
          c=mix(c,mix(vec3(.25,.9,1.),vec3(1.,.8,.25),step(.08,chance))*blink,lamp);
        }
        c=mix(c,vec3(.047,.043,.1),seam*mix(.35,1.,clear));
        c=mix(c,vec3(.047,.043,.1),1.-smoothstep(.09,.09+soft,tone.w-abs(across)));
        gl_FragColor=vec4(air(c,at.z,depth),1.);
      }`));
    wall.frustumCulled = false;
    set.add(wall);

    const frame = sculpture();
    function rib(z, r, bright) {
      for (let k = 0; k < 8; k++) {
        const spin = k * facet;
        frame.add(block(.7, side(r) - .3, 1.1), steel, r - .35, 0, z, { spin });
        frame.add(block(1.05, .8, 1.5), k % 2 ? dark : steel, (r - .3) / Math.cos(facet / 2), 0, z, { spin: spin + facet / 2 });
        if (bright) frame.add(block(.1, side(r) * .42, .32), k % 2 ? yellow : cyan, r - .76, 0, z, { spin, glow: 1 });
      }
    }
    for (let z = -8, i = 0; z > -LENGTH + 4; z -= 10, i++) {
      if (z < -66 && z > -154) continue;
      rib(z, BORE, i % 2 === 0);
    }
    for (const z of [-79, -95, -110, -125, -141]) rib(z, HALL, true);
    // The hatch: hazard blocks round the mouth, clamps and floodlights on the hull.
    for (let k = 0; k < 32; k++) {
      frame.add(block(1.5, 1.42, .7), k % 2 ? ink : yellow, BORE + 1.55, 0, .5, { spin: k * Math.PI / 16, edges: false });
    }
    frame.add(new T.TorusGeometry(BORE + 2.6, .34, 6, 32), red, 0, 0, .9);
    for (let k = 0; k < 8; k++) {
      const spin = (k + .5) * facet;
      frame.add(block(7, 2, 1.8), k % 2 ? cream : red, 14, 0, 1.7, { spin });
      frame.add(block(2.2, 2.7, 2.6), steel, 10.8, 0, 1.6, { spin });
      frame.add(block(1.2, 1.2, .2), cyan, 10.8, 0, 3, { spin, glow: 1 });
      frame.add(block(12, 1.1, 2.6), steel, 27, 0, 4.6, { spin: k * facet });
      frame.add(block(.7, .7, .7), red, 33, 0, 6.6, { spin: k * facet, glow: 1 });
    }
    // Exit collar.
    for (let k = 0; k < 8; k++) {
      frame.add(block(1.3, side(BORE) + .5, 2), steel, BORE + .2, 0, -LENGTH, { spin: k * facet });
      frame.add(block(.12, side(BORE) * .7, .5), yellow, BORE - .5, 0, -LENGTH + .4, { spin: k * facet, glow: 1 });
    }

    // Glass pipes carrying packets of data, clamped to the wall at every second rib.
    const flow = material(`${air} varying vec4 tone; varying vec3 at; varying float depth;
      void main(){
        float lane=tone.y, speed=16.+7.*fract(lane*.37), d=(-at.z-clock*speed+lane*13.)/9.;
        float id=floor(d), head=fract(d), size=.3+.45*fract(sin(id*12.9+lane*78.2)*437.5);
        float on=step(.22,fract(sin(id*7.1+lane*3.3)*91.7))*smoothstep(0.,.03,head)*(1.-smoothstep(size,size+.03,head));
        vec3 glow=mix(mix(vec3(.18,.86,1.),vec3(1.,.62,.12),step(.5,fract(lane*.5+.1))),vec3(.42,1.,.66),step(.8,fract(lane*.29)));
        vec3 c=mix(vec3(.09,.1,.24),glow,.2+.8*on);
        c+=vec3(.6)*smoothstep(.82,.95,tone.x);
        c=mix(c,vec3(.047,.043,.1),smoothstep(.72,.78,-tone.x)*(1.-on*.6));
        gl_FragColor=vec4(mix(air(c,at.z,depth),c,on*exp(-depth*.006)),1.);
      }`);
    const tubes = [], shade = [], loop = [];
    [[42, 4.75], [54, 4.75], [126, 4.75], [138, 4.75], [208, 4.9], [332, 4.9], [2, 5.1], [178, 5.1]].forEach(([degrees, reach], lane) => {
      const a = degrees * Math.PI / 180, x = Math.cos(a) * reach, y = Math.sin(a) * reach, wide = lane > 5 ? .5 : .36, base = tubes.length / 3;
      for (const z of [-2, -LENGTH + 2]) for (let k = 0; k <= 10; k++) {
        const t = k * Math.PI / 5;
        tubes.push(x + Math.cos(t) * wide, y + Math.sin(t) * wide, z);
        shade.push(Math.cos(t - 2.2), lane, 0, 0);
      }
      for (let k = 0; k < 10; k++) loop.push(base + k, base + k + 1, base + 11 + k, base + k + 1, base + 12 + k, base + 11 + k);
      for (let z = -8; z > -LENGTH + 4; z -= 20) frame.add(new T.CylinderGeometry(wide + .17, wide + .17, .9, 8), lane % 2 ? red : steel, x, y, z, { turn: [Math.PI / 2, 0, 0] });
    });
    const pipes = new T.BufferGeometry();
    pipes.setAttribute('position', new T.Float32BufferAttribute(tubes, 3));
    pipes.setAttribute('paint', new T.Float32BufferAttribute(shade, 4));
    pipes.setIndex(loop);
    const pipe = new T.Mesh(pipes, flow);
    pipe.frustumCulled = false;
    set.add(pipe);

    // Reactor columns either side of the hall.
    const plasma = material(`uniform float clock; varying vec2 uvs; varying vec3 at; varying float depth;
      void main(){
        float y=at.y*.22, a=uvs.x*6.2832;
        float sway=sin(y*2.3-clock*1.7)*.8+sin(y*5.1-clock*2.9)*.35;
        float strands=pow(1.-abs(sin(a*1.5+sway)),7.)+.7*pow(1.-abs(sin(a*2.5-sway*1.4+1.)),9.);
        float pulse=.5+.5*sin(y*3.2-clock*5.);
        vec3 tint=mod(floor((-at.z-80.)/20.),2.)<.5 ? vec3(.1,.7,1.) : vec3(1.,.42,.06);
        vec3 c=tint*(.34+.3*pulse);
        c=mix(c,mix(tint,vec3(1.),.35),smoothstep(.25,.4,strands)); c=mix(c,vec3(1.,.99,.93),smoothstep(.7,.85,strands));
        gl_FragColor=vec4(mix(vec3(.075,.055,.17),c,exp(-max(depth-14.,0.)*.006)),1.);
      }`, `varying vec2 uvs; varying vec3 at; varying float depth;
      void main(){ vec4 world=modelMatrix*vec4(position,1.), eye=viewMatrix*world; at=world.xyz; uvs=uv; depth=-eye.z; gl_Position=projectionMatrix*eye; }`);
    const column = new T.CylinderGeometry(1.9, 1.9, 27, 14);
    for (const z of [-90, -110, -130]) for (const x of [-9.6, 9.6]) {
      const core = new T.Mesh(column, plasma);
      core.position.set(x, 0, z);
      set.add(core);
      for (const y of [-11.5, -7, 7, 11.5]) frame.add(new T.CylinderGeometry(2.5, 2.5, 1.3, 12), y * y > 60 ? steel : red, x, y, z);
      for (let k = 0; k < 4; k++) frame.add(block(.34, 25, .34), cream, x + 2.35 * Math.cos(k * Math.PI / 2 + .6), 0, z + 2.35 * Math.sin(k * Math.PI / 2 + .6));
    }
    frame.finish(set);

    // Turbines turn round the flight path, blades reaching in from the wall.
    const rotors = [[-33, BORE, 9, .9], [-110, HALL, 18, -.3], [-172, BORE, 9, -1.1], [-196, BORE, 9, 1.1]].map(([z, r, blades, speed]) => {
      const wheel = new T.Group(), body = sculpture(), hub = r === HALL ? 11.9 : 3.7, long = r - .6 - hub;
      for (let k = 0; k < blades; k++) {
        body.add(block(long, r * .24, .16), k % 3 ? cream : red, hub + long / 2, 0, 0, { spin: k * 2 * Math.PI / blades, turn: [.62, 0, 0] });
      }
      body.add(new T.TorusGeometry(hub, .24, 6, 36), steel, 0, 0, 0);
      body.add(new T.TorusGeometry(hub - .27, .07, 4, 36), orange, 0, 0, 0, { glow: 1 });
      body.finish(wheel);
      wheel.position.z = z;
      set.add(wheel);
      return { wheel, speed };
    });

    const lens = new T.OrthographicCamera();
    lens.isOrthographicCamera = false;
    function draw(p, time, w, h, horizon, pointer) {
      const pace = LENGTH / (LEAVE - ENTER), ahead = Math.max(0, ENTER - p);
      lens.position.set(pointer.x * .7, -pointer.y * .4, (ENTER - p) * pace + 2600 * (ahead / ENTER) ** 5);
      const lean = window.VMEngineRoom.lean(p);
      lens.up.set(Math.sin(lean), Math.cos(lean), 0);
      lens.lookAt(lens.position.x, lens.position.y, lens.position.z - 1);
      lens.updateMatrixWorld();
      const near = .3, far = 4000, f = 1 / Math.tan((w < h ? 82 : 72) * Math.PI / 360);
      lens.projectionMatrix.set(f * h / w, 0, 0, 0, 0, f, 2 * horizon - 1, 0,
        0, 0, (far + near) / (near - far), 2 * far * near / (near - far), 0, 0, -1, 0);
      lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
      clock.value = time % 1000;
      for (const { wheel, speed } of rotors) wheel.rotation.z = time * speed + p * speed * 9;
      set.visible = true;
      renderer.render(set, lens);
      set.visible = false;
    }
    return { set, draw };
  };
})();
