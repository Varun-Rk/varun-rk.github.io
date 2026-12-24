// The launch, filmed: black, a low shot of the ship tearing past, then a cut to the chase.
// Everything is a function of the cockpit's scroll progress, so it plays backwards too.
(() => {
  'use strict';
  const READY = .64, CUT = .8, SPAN = 1 - CUT;
  const IGNITE = .09, HIT = .44; // shares of the film
  const BOOST = .42; // share of the chase, as the roll levels out
  const clamp = x => Math.max(0, Math.min(x, 1));
  const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));
  const mix = (a, b, t) => a + (b - a) * t;

  window.VMLaunch = {
    READY, CUT, HIT: CUT + SPAN * HIT, IGNITE: CUT + SPAN * IGNITE, PASS: CUT + SPAN * .34, BOOST: CUT + SPAN * (HIT + (1 - HIT) * BOOST), COUNT: 2700,
    // The cockpit camera: it leans in on the lever, then drives forward through the countdown.
    push(focus, progress, w, h) {
      const run = progress < CUT ? clamp((progress - READY - .012) / (CUT - READY - .012)) : 0;
      const zoom = 1 + .26 * focus + .2 * run * run, room = 1 - 1 / zoom;
      return { zoom, x: w * .42 * room * focus, y: -h * .5 * room * focus };
    },
    MS: 2550 + 4400,
    share: ms => ms < 2550 ? ms / 2550 * HIT : HIT + (ms - 2550) / 4400 * (1 - HIT),
    // Starts and stops without a jolt.
    ease: t => t * t * t * (t * (6 * t - 15) + 10),
    at: progress => (progress - CUT) / SPAN
  };

  window.createLaunch = ({ T, renderer, scene, camera, ship, flames, earth, atmosphere }) => {
    const set = new T.Group();
    scene.add(set);

    // The bundled library only exports a flat camera, so give one a perspective lens.
    const lens = new T.OrthographicCamera();
    lens.isOrthographicCamera = false;
    function focus(degrees, aspect) {
      const near = .2, far = 3000, f = 1 / Math.tan(degrees * Math.PI / 360);
      lens.projectionMatrix.set(f / aspect, 0, 0, 0, 0, f, 0, 0,
        0, 0, (far + near) / (near - far), 2 * far * near / (near - far), 0, 0, -1, 0);
      lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
      return f;
    }

    // Stars as flat ribbons that stretch along the direction of flight.
    const COUNT = 420, place = [], corner = [], tint = [], faces = [];
    for (let i = 0; i < COUNT; i++) {
      const angle = i * 2.39996, radius = 5 + 62 * ((i * .7548) % 1), z = (i * .5698) % 1;
      const color = i % 7 === 0 ? [1, .74, .3] : i % 3 === 0 ? [.3, .87, 1] : [1, .97, .88];
      for (const c of [[0, -1], [0, 1], [1, -1], [1, 1]]) {
        place.push(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
        corner.push(...c);
        tint.push(...color);
      }
      faces.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    }
    const ribbons = new T.BufferGeometry();
    ribbons.setAttribute('position', new T.Float32BufferAttribute(place, 3));
    ribbons.setAttribute('corner', new T.Float32BufferAttribute(corner, 2));
    ribbons.setAttribute('tint', new T.Float32BufferAttribute(tint, 3));
    ribbons.setIndex(faces);
    const warp = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide,
      uniforms: { shift: { value: 0 }, reach: { value: 1 }, fade: { value: 0 }, aspect: { value: 1 } },
      vertexShader: `attribute vec2 corner; attribute vec3 tint;
        uniform float shift, reach, aspect;
        varying vec3 color; varying vec2 along;
        void main(){
          float z=-420.*(1.-fract(position.z+shift));
          vec4 head=projectionMatrix*vec4(position.xy,min(z,-1.),1.);
          vec4 tail=projectionMatrix*vec4(position.xy,z-reach,1.);
          vec2 a=head.xy/head.w, b=tail.xy/tail.w;
          vec2 dir=(a-b)*vec2(aspect,1.);
          dir=length(dir)>.0001 ? normalize(dir) : vec2(1.,0.);
          vec4 end=mix(tail,head,corner.x);
          float width=mix(.0011,.0042,corner.x)*smoothstep(-420.,-60.,z)+.0006;
          vec2 across=vec2(-dir.y/aspect,dir.x)*corner.y*width;
          gl_Position=vec4(mix(b,a,corner.x)+across+vec2(0.,.08),end.z/end.w,1.);
          color=tint;
          along=vec2(corner.x,smoothstep(-420.,-250.,z));
        }`,
      fragmentShader: `uniform float fade; varying vec3 color; varying vec2 along;
        void main(){ gl_FragColor=vec4(color,fade*along.y*mix(.06,1.,along.x*along.x)); }`
    });
    const stars = new T.Mesh(ribbons, warp);
    stars.frustumCulled = false;
    set.add(stars);

    // Engine bloom with the sideways streak of a cinema lens.
    const flare = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide,
      uniforms: { power: { value: 0 } },
      vertexShader: `varying vec2 p; void main(){ p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float power; varying vec2 p;
        void main(){
          vec2 q=p*vec2(6.,1.);
          float halo=pow(max(0.,1.-length(q)),2.4);
          float streak=pow(max(0.,1.-abs(p.x)),3.)*exp(-abs(p.y)*46.);
          float core=smoothstep(.2,.02,length(q));
          float a=clamp((halo*.75+streak*.9+core)*power,0.,1.);
          gl_FragColor=vec4(mix(vec3(.12,.66,1.),vec3(.93,1.,1.),clamp(core+streak*.5+halo*halo,0.,1.)),a);
        }`
    });
    const blooms = [-1, 1].map(side => {
      const mesh = new T.Mesh(new T.PlaneGeometry(6, 1), flare);
      mesh.renderOrder = 9;
      set.add(mesh);
      return { mesh, side };
    });

    // Low in front of the ship: it hangs over the planet, lights up, and passes the lens.
    function flyby(t, time, w, h) {
      const go = clamp((t - .3) / .7) ** 3, z = -29 * go, burn = smooth((t - .04) / .34);
      const rumble = .05 * burn;
      ship.position.set(Math.sin(time * 47) * rumble * .4, .5 * go + Math.sin(time * 53) * rumble, z);
      ship.rotation.set(-.03, 0, mix(.2, -.12, smooth(t)), 'ZXY');
      ship.scale.setScalar(1);
      const portrait = w < h;
      lens.position.set(portrait ? 3.2 : 5, -1.9, portrait ? -24 : -19);
      lens.position.x += Math.sin(time * 61) * rumble * go * 3;
      lens.position.y += Math.sin(time * 71) * rumble * go * 3;
      lens.up.set(-.13, 1, 0);
      lens.lookAt(portrait ? .3 : 1.2, .3 + go, Math.max(z, lens.position.z + 7));
      focus(portrait ? 46 : 33, w / h);
      warp.uniforms.fade.value = 0;
      return { burn: burn * (1 + 2.6 * go), bloom: burn * .85, size: 3.2 + 3 * burn };
    }

    // Behind the ship: it bursts ahead, rolls once under the title, boosts, then settles where the visitor flies it.
    function chase(u, time, w, h, pose, bank) {
      const away = 1 - (1 - clamp(u / .2)) ** 3, back = smooth((u - .58) / .42), drift = clamp(u / .65);
      const boost = smooth((u - BOOST) / .1) * (1 - smooth((u - .6) / .24));
      const home = pose.s / 4.2;
      const unit = home * Math.exp(-.62 * boost + mix(mix(Math.log(6.5), Math.log(w < h ? mix(1.95, 1.5, drift) : mix(1.45, 1.2, drift)), away), 0, back));
      const x = mix(w / 2, pose.x, back);
      const y = -h * .055 * boost + mix(mix(h * .76, h * (w < h ? .72 : .685), away), pose.y, back);
      // Tightening the lens flattens the view until it matches the ordinary camera.
      const f = focus(mix(68, 9, smooth((u - .46) / .54)), w / h);
      const rumble = h * .004 * boost;
      ship.position.set((x - w / 2 + Math.sin(time * 71) * rumble) / unit, (h / 2 - y + Math.sin(time * 83) * rumble) / unit, -h / 2 * f / unit);
      ship.rotation.set(mix(mix(.1, .16, away), .34, back), 0,
        mix(0, -bank, back) - 2 * Math.PI * window.VMLaunch.ease(clamp((u - .05) / .5)), 'ZXY');
      ship.scale.setScalar(1);
      lens.position.set(0, 0, 0);
      lens.up.set(0, 1, 0);
      lens.lookAt(0, 0, -1);
      const rush = smooth(u / .07) * (1 - smooth((u - .62) / .3));
      warp.uniforms.shift.value = (time * .62 + .8 * smooth((u - BOOST) / .36)) % 1;
      warp.uniforms.reach.value = 6 + 150 * rush + 170 * boost;
      warp.uniforms.fade.value = rush;
      const calm = smooth((u - .55) / .4);
      return { burn: mix(2.2, .95, calm) + 3 * boost, bloom: Math.max(1 - calm, boost), size: mix(6, 3.5, calm) + 5 * boost };
    }

    // The same star tunnel behind ordinary flight, for rolls and jumps.
    function tunnel(amount, time, w, h) {
      lens.position.set(0, 0, 0);
      lens.up.set(0, 1, 0);
      lens.lookAt(0, 0, -1);
      lens.updateMatrixWorld();
      focus(68, w / h);
      warp.uniforms.aspect.value = w / h;
      warp.uniforms.shift.value = time * .62 % 1;
      warp.uniforms.reach.value = 6 + 130 * amount;
      warp.uniforms.fade.value = amount;
      for (const { mesh } of blooms) mesh.visible = false;
      set.visible = true;
      renderer.render(set, lens);
      set.visible = false;
      for (const { mesh } of blooms) mesh.visible = true;
    }

    const hidden = [];
    function draw(q, time, w, h, pose, bank) {
      const first = q < HIT;
      const engine = first ? flyby(clamp((q - IGNITE) / (HIT - IGNITE)), time, w, h)
        : chase((q - HIT) / (1 - HIT), time, w, h, pose, bank);

      // The planet and the Sun keep the ordinary camera, behind everything filmed.
      earth.visible = first;
      if (first) {
        const size = Math.max(w, h) * 1.05;
        earth.scale.setScalar(size);
        earth.position.set(-w * .3, -h / 2 - size + h * (.4 + .03 * q), -2200);
        atmosphere.uniforms.phase.value = time * .002;
        atmosphere.uniforms.fade.value = 1;
      }
      ship.visible = set.visible = false;
      renderer.render(scene, camera);

      hidden.length = 0;
      for (const child of scene.children) {
        if (child.isLight || child === ship || child === set || !child.visible) continue;
        child.visible = false;
        hidden.push(child);
      }
      ship.visible = set.visible = true;
      for (const { mesh, length } of flames) {
        mesh.scale.y = Math.max(.02, engine.burn * (1 + .09 * Math.sin(time * 41)));
        mesh.position.z = 2.75 + length * mesh.scale.y / 2;
      }
      ship.updateMatrixWorld();
      for (const { mesh, side } of blooms) {
        mesh.position.set(side * 1.36, .06, 3).applyMatrix4(ship.matrixWorld);
        mesh.quaternion.copy(lens.quaternion);
        mesh.scale.set(engine.size, engine.size, 1);
      }
      flare.uniforms.power.value = engine.bloom;
      warp.uniforms.aspect.value = w / h;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(scene, lens);
      renderer.autoClear = true;
      for (const child of hidden) child.visible = true;
      set.visible = false;
      // The blackout is drawn over a finished frame, so any first-use stall happens out of sight.
      if (q < IGNITE) {
        renderer.setClearColor(0x000000, 1);
        renderer.clear();
        renderer.setClearColor(0x000000, 0);
      }
    }
    set.visible = false;
    return { draw, tunnel, set };
  };
})();
