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

  window.createLaunch = ({ T, renderer, scene, heavens, camera, ship, flames, heatExhaust, earth, atmosphere }) => {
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
      uniforms: { power: { value: 0 }, heat: { value: 0 } },
      vertexShader: `varying vec2 p; void main(){ p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float power, heat; varying vec2 p;
        void main(){
          vec2 q=p*vec2(6.,1.);
          float halo=pow(max(0.,1.-length(q)),2.4);
          float streak=pow(max(0.,1.-abs(p.x)),3.)*exp(-abs(p.y)*46.);
          float core=smoothstep(.2,.02,length(q));
          float a=clamp((halo*.75+streak*.9+core)*power,0.,1.);
          gl_FragColor=vec4(mix(mix(vec3(.12,.66,1.),vec3(1.,.16,.06),heat),mix(vec3(.93,1.,1.),vec3(1.,.9,.72),heat),clamp(core+streak*.5+halo*halo,0.,1.)),a);
        }`
    });
    const blooms = [-1, 1].map(side => {
      const mesh = new T.Mesh(new T.PlaneGeometry(6, 1), flare);
      mesh.renderOrder = 9;
      set.add(mesh);
      return { mesh, side };
    });

    const sparks = new T.Group();
    set.add(sparks);
    const effect = (uniforms, body) => new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, uniforms,
      vertexShader: 'varying vec2 at; void main(){ at=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 at;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
        float noise(vec2 p){
          vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
        }
        // A drawn edge: hard, but one pixel soft.
        float under(float limit,float x){ float e=fwidth(x)+.0005; return 1.-smoothstep(limit-e,limit+e,x); }
        ${body}`
    });

    // Inked flames, flat to the camera and laid along each engine's exhaust.
    const PLUME = 15;
    const plumes = [-1, 1].map(side => {
      const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), effect({ clock: { value: 0 }, seed: { value: side * 3 } }, `uniform float clock, seed;
        void main(){
          float s=1.-at.y, v=at.x*2.-1.;
          v+=(noise(vec2(s*4.-clock*9.,seed))-.5)*.3*s;
          float width=.6*pow(1.-s,.85)*(.62+.55*smoothstep(0.,.1,s))+.0001;
          float d=abs(v)/width+(noise(vec2(v*5.+seed,s*4.5-clock*12.))-.5)*(.12+1.25*s)+(noise(vec2(v*9.-seed,s*9.-clock*19.))-.5)*.45*s;
          vec3 c=vec3(.043,.047,.09);
          c=mix(c,vec3(.93,.2,.07),under(.84,d));
          c=mix(c,vec3(1.,.5,.08),under(.64,d));
          c=mix(c,vec3(1.,.83,.26),under(.43,d+s*.12));
          c=mix(c,vec3(.93,1.,1.),under(.24,d+s*.3));
          gl_FragColor=vec4(c,under(1.,d)*under(.97,s));
        }`));
      mesh.renderOrder = 6;
      mesh.matrixAutoUpdate = false;
      sparks.add(mesh);
      return { mesh, side };
    });

    // Shock rings left hanging in the ship's wake. They thin out and break up instead of fading.
    const rings = Array.from({ length: 6 }, (_, i) => {
      const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), effect({ age: { value: 0 }, seed: { value: i * 5 } }, `uniform float age, seed;
        void main(){
          vec2 p=at*2.-1.; float r=length(p), a=atan(p.y,p.x);
          float wide=.17*pow(1.-age,1.2)*(.75+.5*noise(vec2(a*2.5,seed)));
          float mid=.88, d=abs(r-mid);
          float broken=step(age*1.5-.62,noise(vec2(a*4.,seed+age*2.)));
          vec3 c=mix(vec3(.043,.047,.09),r>mid ? vec3(.36,.87,1.) : vec3(1.,.98,.92),under(wide*.5,d));
          gl_FragColor=vec4(c,under(wide*.5+.013,d)*broken);
        }`));
      mesh.renderOrder = 5;
      sparks.add(mesh);
      return mesh;
    });
    const surge = t => clamp((t - .3) / .7) ** 3;
    const axis = ship.position.clone(), across = axis.clone(), facing = axis.clone(), nozzle = axis.clone();

    // Off the ship's tail as its engines light, then swinging in front so it tears past the lens.
    function flyby(t, time, w, h) {
      const go = surge(t), z = -29 * go, burn = smooth((t - .04) / .2), swing = smooth((t - .3) / .42);
      const kick = smooth((t - .04) / .06) * (1 - smooth((t - .12) / .2));
      const rumble = .05 * burn + .09 * kick;
      const portrait = w < h;
      ship.position.set(Math.sin(time * 47) * rumble * .4, .5 * go + Math.sin(time * 53) * rumble, z - .5 * kick);
      ship.rotation.set(mix(.05, -.03, swing), 0, mix(-.3, -.12, swing), 'ZXY');
      ship.scale.setScalar(1);
      lens.position.set(mix(portrait ? 20 : 16, portrait ? 3.2 : 5, swing), mix(4.5, -1.9, swing), mix(5, portrait ? -24 : -19, swing));
      // Swings wide so the wing never clips the lens.
      lens.position.x += 5 * Math.sin(swing * Math.PI);
      lens.position.x += Math.sin(time * 61) * rumble * (.6 + go * 3);
      lens.position.y += Math.sin(time * 71) * rumble * (.6 + go * 3);
      lens.up.set(mix(0, -.13, swing), 1, mix(-.4, 0, swing));
      lens.lookAt(mix(0, portrait ? .3 : 1.2, swing), .3 + go, mix(portrait ? 1.2 : 4.6, Math.max(z, lens.position.z + 7), swing));
      focus(mix(portrait ? 56 : 36, portrait ? 46 : 33, swing), w / h);
      warp.uniforms.fade.value = 0;

      // Four as the engines light, then two as the ship tears away.
      [.05, .1, .16, .23, .54, .66].forEach((from, i) => {
        const age = (t - from) / (i < 4 ? .36 : .3), ring = rings[i];
        ring.visible = age > 0 && age < 1;
        if (!ring.visible) return;
        ring.position.set(0, .1 + .5 * surge(from), -29 * surge(from) + 3.4 + 9 * (1 - (1 - age) ** 2));
        // Turned toward the lens, which starts level with them and would see them edge-on.
        ring.rotation.y = .6 * (1 - swing);
        ring.scale.setScalar(.8 + (i < 4 ? 4.2 : 6) * (1 - (1 - age) ** 2.4));
        ring.material.uniforms.age.value = age;
      });
      return { burn: .02, bloom: burn * .6 + kick * .5, size: 3 + 2 * burn + 5 * kick,
        fire: burn * (.72 + .5 * kick + .7 * go + .05 * Math.sin(time * 37)) };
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
      for (const ring of rings) ring.visible = false;
      return { burn: mix(2.2, .95, calm) + 3 * boost, bloom: Math.max(1 - calm, boost), size: mix(6, 3.5, calm) + 5 * boost, heat: boost };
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
      sparks.visible = false;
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
      renderer.render(heavens, camera);
      renderer.autoClear = false;
      renderer.clearDepth();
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
      sparks.visible = true;
      axis.set(0, 0, 1).transformDirection(ship.matrixWorld);
      for (const { mesh, side } of plumes) {
        mesh.visible = engine.fire > .01;
        if (!mesh.visible) continue;
        nozzle.set(side * 1.36, .06, 2.65).applyMatrix4(ship.matrixWorld);
        facing.copy(lens.position).sub(nozzle);
        across.crossVectors(axis, facing).normalize();
        facing.crossVectors(across, axis).normalize();
        const long = PLUME * engine.fire, wide = 2.9;
        nozzle.addScaledVector(axis, long / 2);
        // The top of the plane sits on the nozzle.
        mesh.matrix.set(
          across.x * wide, -axis.x * long, facing.x, nozzle.x,
          across.y * wide, -axis.y * long, facing.y, nozzle.y,
          across.z * wide, -axis.z * long, facing.z, nozzle.z, 0, 0, 0, 1);
        mesh.material.uniforms.clock.value = time % 100;
      }
      heatExhaust(engine.heat || 0);
      flare.uniforms.heat.value = engine.heat || 0;
      flare.uniforms.power.value = engine.bloom;
      warp.uniforms.aspect.value = w / h;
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
