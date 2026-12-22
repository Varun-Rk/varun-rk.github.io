// The camera uses CSS pixels so the ship shares coordinates with the comic encounters.
(() => {
  'use strict';
  const T = window.Flight3D;
  if (!T) return;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 10000);
  camera.position.z = 5000;
  const ship = new T.Group();
  scene.add(ship, new T.HemisphereLight(0xfffaff, 0x6772bb, 1.7));
  function light(color, intensity, x, y, z) {
    const sun = new T.DirectionalLight(color, intensity);
    sun.position.set(x, y, z);
    scene.add(sun);
  }
  light(0xffe4bf, 2.4, 4, 7, 3);
  light(0x63dfff, 3, -5, 1, -4);

  const white = 0xfff2d8, red = 0xff4821, iron = 0x45516d, black = 0x11152b;
  const ink = new T.LineBasicMaterial({ color: 0x0a0b1c });
  const paint = new Map();
  function part(parent, geometry, color, x, y, z, glow = false) {
    const key = color + '/' + glow;
    if (!paint.has(key)) paint.set(key, glow
      ? new T.MeshBasicMaterial({ color, side: T.DoubleSide })
      : new T.MeshStandardMaterial({ color, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1, roughness: .66, flatShading: true, side: T.DoubleSide }));
    const mesh = new T.Mesh(geometry, paint.get(key));
    mesh.position.set(x, y, z);
    if (!glow) mesh.add(new T.LineSegments(new T.EdgesGeometry(geometry, 36), ink));
    parent.add(mesh);
    return mesh;
  }
  function box(parent, color, x, y, z, w, h, d, glow) {
    return part(parent, new T.BoxGeometry(w,h,d), color,x,y,z,glow);
  }
  // Join cross sections along the longitudinal axis, from nose to tail.
  function fairing(color, sections) {
    const vertices = [];
    let previous;
    for (const [z,w,h,y] of sections) {
      const ring = [[-1,0],[-.62,1],[.62,1],[1,0],[.65,-1],[-.65,-1]]
        .map(([u,v]) => [u*w,y+v*h,z]);
      if (previous) for (let i=0;i<6;i++) {
        const j=(i+1)%6;
        vertices.push(...previous[i],...ring[i],...ring[j],...previous[i],...ring[j],...previous[j]);
      }
      previous = ring;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();
    return part(ship,geometry,color,0,0,0);
  }
  fairing(white,[[-4.6,.01,.01,0],[-2.7,.48,.32,0],[-.3,.98,.58,0],[1.7,.86,.54,0],[2.54,.48,.35,0],[2.55,0,0,0]]);
  fairing(red,[[-4.64,0,0,0],[-3.4,.34,.23,0]]);
  fairing(black,[[-3,0,0,.22],[-1.4,.55,.45,.45],[-.52,.52,.46,.5],[.18,0,0,.5]]);
  fairing(0x118db7,[[-2.82,0,0,.28],[-1.4,.49,.44,.49],[-.58,.45,.44,.55],[-.27,0,0,.58]]);
  fairing(red,[[-.55,.46,.46,.53],[.36,.56,.32,.43],[1.8,.28,.12,.52]]);
  box(ship,black,0,.51,1.85,.55,.22,1.18);
  const flames = [];
  for (const side of [-1,1]) {
    const pod = new T.Group();
    pod.scale.x = side;
    ship.add(pod);
    // Tapered swept wings with racing stripes and upturned tips.
    function wing(a,b,color) {
      const blade = new T.BufferGeometry();
      const points = [];
      for (const x of [a,b]) {
        const lead = -1.94 + x*.93, trail = 1.3 + x*.31;
        for (const [z,y] of [[lead,0],[lead+.18,.135],[trail,.06],[trail,-.12]]) {
          points.push(x,y-.04*x,z);
        }
      }
      blade.setAttribute('position',new T.Float32BufferAttribute(points,3));
      blade.setIndex([0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7,4,5,6,4,6,7]);
      blade.computeVertexNormals();
      part(pod,blade,color,0,0,0);
    }
    wing(.55,2.72,white); wing(2.72,3.16,red); wing(3.16,3.34,black);
    wing(3.34,3.99,white); wing(3.99,4.24,red);
    box(pod,iron,4.19,.04,2.15,.11,.56,1.12).rotation.x=-.36;
    box(pod,0xafffff,4.2,.34,2.36,.13,.07,.48,true);
    box(pod,black,.74,.05,.7,.63,.68,3.2);
    box(pod,red,.74,.41,.86,.37,.1,2.5);
    for(let i=0;i<5;i++) box(pod,iron,.74,.48,.45+i*.24,.32,.08,.12);
    function tube(z,r1,r2,length,color,glow=false) {
      const mesh=part(pod,new T.CylinderGeometry(r1,r2,length,12),color,1.36,.06,z,glow);
      mesh.rotation.x=Math.PI/2;
      return mesh;
    }
    tube(-1.28,.45,.16,1.6,iron);
    tube(-.58,.52,.44,.3,red);
    tube(.52,.62,.52,1.9,white);
    tube(.03,.56,.55,.09,iron);
    tube(1.22,.616,.61,.08,iron);
    for (let i=0; i<3; i++) {
      box(pod,black,1.36,.623,.68+i*.14,.32,.065,.065);
    }
    tube(1.64,.62,.62,.36,red);
    tube(2.06,.49,.61,.48,iron);
    tube(2.44,.55,.44,.36,black);
    tube(2.66,.42,.42,.1,0x00dfff,true);
    tube(2.73,.32,.36,.08,0xe0ffff,true);
    for (const [radius,length,color] of [[.32,1.72,0x00bfff],[.265,1.28,0xf2ffff]]) {
      flames.push({mesh:tube(2.75,.001,radius,length,color,true),length});
    }
    const fin=box(pod,red,1.55,.92,1.68,.14,1.38,1.04);
    fin.rotation.set(.55,0,-.28);
    const cap=box(pod,white,1.76,1.51,2.04,.15,.23,1.05);
    cap.rotation.copy(fin.rotation);
    box(pod,iron,2.19,.09,1.21,.16,.17,1.55);
    box(pod,0xffb000,2.2,.19,1.3,.09,.04,.48,true);
  }

  // A rotating ocean world. Sample noise on the sphere to foreshorten cloud banks at the limb.
  const atmosphere = new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{phase:{value:0}, fade:{value:1}},
    vertexShader:`varying vec2 p;
      void main(){p=(uv-.5)*2.24;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      uniform float phase,fade;
      float hash(vec2 x){
        vec3 v=fract(x.xyx*vec3(.1031,.1030,.0973));
        v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
      }
      float noise(vec2 x){
        vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float cloud(vec2 x){
        float v=0.,a=.52;
        for(int i=0;i<6;i++){v+=noise(x)*a;x=mat2(1.7,1.2,-1.2,1.7)*x;a*=.51;}
        return v;
      }
      void main(){
        float d=length(p);
        if(d>1.12)discard;
        float z=sqrt(max(0.,1.-d*d));
        float lit=smoothstep(-.15,.84,dot(vec3(p,z),normalize(vec3(.56,.9,-.6))));
        vec3 col=vec3(.14,.62,1.);
        float alpha=exp(-max(d-1.,0.)*45.);
        if(d<=1.){
          vec2 q=vec2(p.x+.4*z,p.y+z*.33)+vec2(phase,0.);
          float land=cloud(q*7.);
          col=mix(vec3(.025,.24,.64),vec3(.08,.61,.65),smoothstep(.49,.52,land));
          float c=cloud(q*vec2(18.,39.)+land*3.);
          col=mix(col,vec3(.88,.99,1.),smoothstep(.48,.65,c));
          col=mix(vec3(.027,.045,.16)+col*.13,col,lit);
          col+=vec3(.08,.48,.87)*pow(1.-z,3.);
        }
        col+=vec3(.86,1.,1.)*exp(-abs(d-1.)*240.);
        gl_FragColor=vec4(col,alpha*fade);
      }`
  });
  const earth = new T.Mesh(new T.PlaneGeometry(2.24,2.24),atmosphere);
  scene.add(earth);

  const gate = new T.Group();
  scene.add(gate);
  for(const radius of [1,1.12]) {
    part(gate,new T.TorusGeometry(radius,.043,6,64),iron,0,0,0);
    part(gate,new T.TorusGeometry(radius,.012,4,64),0x68eaff,0,0,.044,true);
  }
  for(let i=0;i<16;i++){
    const node=new T.Group();
    node.rotation.z=i*Math.PI/8;
    gate.add(node);
    box(node,i%4===0?red:white,0,1.06,0,.13,.29,.16);
    box(node,black,0,1.06,.09,.09,.21,.04);
    box(node,0xffce56,0,1.06,.12,.04,.14,.02,true);
  }
  // Build one scout and share its geometry across the nine-agent formation.
  function scout() {
    const body = new T.Group();
    part(body, new T.CylinderGeometry(.26,.42,1.6,6), white,0,0,0).rotation.x = Math.PI/2;
    box(body,black,0,.17,-.26,.46,.41,.68);
    box(body,0x51faff,0,.39,-.26,.28,.04,.52,true);
    for (const side of [-1,1]) {
      box(body,iron,.61*side,0,.24,.87,.14,.52).rotation.y = -.46*side;
      box(body,0xffad10,side,.1,.48,.22,.35,.88);
      box(body,0x70ffff,side,.12,1.13,.1,.16,.5,true);
    }
    return body;
  }
  const leader = scout();
  const fleet = Array.from({length:9}, () => leader.clone());
  scene.add(...fleet);

  // Irregular latitude bands give each rock a continuous, faceted surface.
  function asteroid(seed) {
    const points = [], faces = [];
    for (let row=0; row<=5; row++) {
      const lat = row*Math.PI/5;
      for (let i=0; i<9; i++) {
        const angle = (i+row*.45)*2*Math.PI/9;
        const r = Math.sin(lat)*(1+.22*Math.sin(seed*19+i*2.37+row*3.7));
        points.push(r*Math.cos(angle),.84*Math.cos(lat),r*Math.sin(angle));
        if (!row) continue;
        const a = row*9+i, b = row*9+(i+1)%9;
        faces.push(a-9,b-9,a, b-9,b,a);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    return part(scene,geo,[0x955647,0x76556c,0x9d7059][seed%3],0,0,-800);
  }
  const debris = Array.from({length:18}, (_,i) => asteroid(i));
  const scan = box(scene,0x74ffb3,0,0,900,1,1,1,true);
  const shadow = new T.MeshBasicMaterial({color:0x160e21,side:T.DoubleSide});
  const hull = ship.children.flatMap(node => node.isMesh ? [node] : node.children)
    .filter(mesh => mesh.isMesh && !mesh.material.isMeshBasicMaterial)
    .map(mesh => [mesh,mesh.material]);

  function flyChapter(ch, pose, time) {
    const id = ch?.id, p = ch?.p || 0, unit = Math.min(w,h);
    const beat = smooth(p/.25)*smooth((1-p)/.25);
    gate.visible = id==='ch-pilot';
    if (gate.visible) {
      gate.scale.setScalar(unit*(.09+.59*p)/(1.03-p));
      gate.position.set(0,h*.06,-1300);
      gate.rotation.set(.24,.38*Math.cos(p*3),time*.1);
    }
    for (const [i,drone] of fleet.entries()) {
      drone.visible = id==='ch-agents';
      if (!drone.visible) continue;
      const row = Math.floor(i/3), col = i%3;
      const arrive = smooth((p-i*.018)/.26), leave = smooth((p-.6-row*.045)/.31);
      const side = i%2 ? 1 : -1;
      const x = mix(side*.7, .13+(col-1)*.135+row*.036, arrive) + leave*.78;
      const y = mix(side*.49, -.19-row*.089+.039*col, arrive) + .011*Math.sin(time*2+i)+leave*.35;
      drone.position.set(w*x,h*y,-450+row*65);
      drone.rotation.set(.4,-1.26*beat,side*(1-arrive)-leave*.52,'ZXY');
      drone.scale.setScalar(unit*(.033+.006*row)*arrive*(1-leave));
    }
    if (id==='ch-agents') {
      pose.x -= .19*w*beat;
      pose.y -= .13*h*beat;
      ship.rotation.y -= 1.26*beat;
      ship.rotation.x += .11*beat;
    }
    if (id==='ch-engine') {
      // Push through the hull into the pilot's view.
      pose.y += h*.54*beat;
      pose.s *= 1+beat*1.4;
    }
    scan.visible = id==='ch-vision' && p>.25 && p<.81;
    if (id==='ch-vision') {
      pose.s *= 1+.48*beat;
      pose.y -= h*.13*beat;
      ship.rotation.x += .43*beat;
      ship.rotation.z += .22*beat;
      scan.position.y = h*(.02-.51*smooth((p-.25)/.56));
      scan.scale.set(.73*w*Math.sin(Math.PI*(p-.25)/.56),2.5,1);
    }
    const turn = Math.sin(p*Math.PI*4)*beat;
    for (const [i,rock] of debris.entries()) {
      rock.visible = id==='ch-road';
      if (!rock.visible) continue;
      const side = i%2 ? -1 : 1;
      const depth = (i*.381966+p*1.45)%1;
      const k = .14/(1.1-depth);
      const radius = unit*k*(.17+.14*(i%4)/3)*beat*smooth(depth*8);
      rock.scale.setScalar(radius);
      rock.position.set(w*(side*(.19+k*.85)-turn*.09),h*((i%5-2)*(.085+.23*k)), -1000+depth*900);
      rock.rotation.set(i+p*3,time*.22+i,2*p-i);
    }
    if (id==='ch-road') {
      pose.x += turn*w*.21;
      pose.y -= beat*h*.14;
      ship.rotation.z -= turn*.65;
      ship.rotation.y -= turn*.38;
    }
    const eclipse = id==='ch-sun' ? smooth(p/.8) : id==='contact' ? smooth(1-p/.5) : 0;
    pose.s *= 1-.72*eclipse;
    pose.y -= h*.21*eclipse;
    for (const [mesh,paint] of hull) mesh.material = eclipse>.45 ? shadow : paint;
  }
  canvas.id='orbit';
  canvas.setAttribute('aria-hidden','true');
  document.getElementById('space').after(canvas);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mix=(a,b,t)=>a+(b-a)*t;
  function smooth(x){
    x=Math.max(0,Math.min(x,1));
    return x*x*(3-2*x);
  }
  const flightDeck=window.createFlightDeck({T,scene,part,box,smooth,mix});
  const encounter = window.createEncounters?.({T, scene, part, box, smooth, mix, white, iron, black, red});
  let w,h;
  function resize(width,height,dpr){
    w=width;h=height;
    renderer.setPixelRatio(Math.min(dpr,Math.sqrt(2200000/(w*h))));
    renderer.setSize(w,h,false);
    Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2});
    camera.updateProjectionMatrix();
  }
  // Renders just the ship, so its tinted copies don't pick up whatever is behind it.
  const portrait=document.createElement('canvas'), portraitCtx=portrait.getContext('2d');
  function shipAlone(fight,pose){
    const hidden=scene.children.filter(node=>node!==ship && !node.isLight && node.visible);
    for(const node of hidden) node.visible=false;
    renderer.render(scene,camera);
    for(const node of hidden) node.visible=true;
    const hw=pose.s*1.45, hh=pose.s*1.45, k=canvas.width/w;
    portrait.width=Math.max(1,Math.round(hw*2*k));
    portrait.height=Math.max(1,Math.round(hh*2*k));
    portraitCtx.drawImage(canvas,(pose.x-hw)*k,(pose.y-hh)*k,portrait.width,portrait.height,0,0,portrait.width,portrait.height);
    fight.sprite={image:portrait,hw,hh};
  }
  function draw(s,pose,bank,thrust){
    if(context.isContextLost()) return false;
    const time=reduce?0:s.time*.001;
    const progress=s.stages[0].p;
    const board=reduce?Number(progress>=.21):smooth((progress-.073)/.157);
    const launch=reduce?Number(progress>=.68):smooth((progress-.61)/.09);
    const inside=board*(1-launch);
    const portrait=w<760 && h>=w;
    const scale=portrait?Math.min(w*.089,h*.051):Math.min(w*.053,h*.095);
    const exterior=smooth((board-.9)/.1);
    pose.x=mix(w*(portrait ? .512 : .722)+Math.sin(time*.73)*scale*.1,pose.x,exterior);
    pose.y=mix(h*(portrait ? .704 : .49)+Math.cos(time)*scale*.13,pose.y,exterior);
    pose.s=mix(scale*4.2,pose.s,exterior);
    const yaw = -.91 + Math.sin(time*.45)*.07 + (reduce ? 0 : s.pointer.x*.12);
    ship.rotation.set(mix(.58 + (reduce ? 0 : s.pointer.y*.06),.34,exterior),mix(yaw,0,exterior),
      mix(.28,-bank,exterior),'ZXY');
    ship.visible=inside<1;
    if(inside>0){
      // Approach the ship from behind, then pass over the canopy.
      const push=smooth((board-.42)/.58)*(1-launch);
      pose.x=mix(pose.x,w*.5,inside);
      pose.s*=1+push*1.45;
      pose.y=mix(pose.y,h*.62,inside)+push*(h*.44+pose.s*.76);
      ship.rotation.y*=1-inside;
      ship.rotation.z*=1-inside;
    }
    for(const {mesh,length} of flames){
      mesh.scale.y=(.6+(reduce ? .55 : thrust)*.76+Math.sin(time*29)*.08)*(1+1.6*Math.sin(launch*Math.PI));
      mesh.position.z=2.75+length*mesh.scale.y/2;
    }
    earth.visible=launch<1;
    if(earth.visible){
      earth.scale.setScalar(Math.max(w,h)*(.86+.13*inside));
      const horizon=mix(portrait ? .53 : .62,.56,inside);
      earth.position.set(w*.28*(1-inside)-(reduce?0:s.pointer.x)*inside*w*.035,
        h/2-h*horizon-earth.scale.x-h*launch*.45+(reduce?0:s.pointer.y)*inside*h*.024,-2200);
      atmosphere.uniforms.phase.value=time*.002;
      atmosphere.uniforms.fade.value=1-launch;
    }
    flightDeck(progress,time,w,h,reduce);
    flyChapter(reduce ? null : s.chapter, pose, time);
    encounter?.(s.encounter, ship, pose, time, w, h, s.fight);
    ship.position.set(pose.x-w/2,h/2-pose.y,0);
    ship.scale.setScalar(pose.s/4.2);
    if(s.fight){
      ship.scale.x*=s.fight.pose.sx;
      ship.scale.y*=s.fight.pose.sy;
      if(s.fight.pose.hide) ship.visible=false;
      if(s.fight.attack.copies && !s.fight.over) shipAlone(s.fight,pose);
    }
    renderer.render(scene,camera);
    return true;
  }
  window.VMOrbit={resize,draw, canEncounter: () => !!encounter && !context.isContextLost()};
})();
