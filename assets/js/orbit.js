// The camera uses CSS pixels so the ship shares coordinates with the comic encounters.
(() => {
  'use strict';
  const T = window.Flight3D;
  if (!T) return;
  const canvas = document.createElement('canvas');
  const quality = window.VMQuality;
  const antialias = quality.level < 2;
  const context = canvas.getContext('webgl2', { alpha: true, antialias, powerPreference: 'high-performance' });
  if (!context) return;
  if (quality.isSoftware(context)) {
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return;
  }
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias });
  // The Sun and the planets sit in their own scene, drawn first so everything else passes in front.
  const scene = new T.Scene(), heavens = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 10000);
  camera.position.z = 5000;
  scene.add(new T.HemisphereLight(0xfffaff, 0x6772bb, 1.7));
  function light(color, intensity, x, y, z) {
    const lamp = new T.DirectionalLight(color, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
    return lamp;
  }
  light(0xffe4bf, 2.4, 4, 7, 3);
  light(0x63dfff, 3, -5, 1, -4);
  // Swings to face whatever just went off.
  const flash = light(0xffffff, 0, 0, 1, 1);
  // Explosions, the cannons and the boss's attack compete, and the strongest one lights the ship.
  function setFlash(s, pose) {
    const f = s.fight, boom = window.VMBattle?.glare;
    let power = 0;
    const shine = (strength, color, x, y, z) => {
      if (strength <= power) return;
      power = strength;
      flash.color.set(color);
      flash.position.set(x, y, z).normalize();
    };
    shine(s.flash * 2.5, 0xfff4dc, 0, .8, .6);
    if (f && !f.over) {
      const x = f.boss.x - pose.x, y = pose.y - f.boss.y;
      shine(f.e * (1.5 + .5 * Math.sin(f.t * 9)), f.view.accent, x, y, h * .3);
      shine(f.muzzle * 2.6, f.finisher ? 0xffd23f : f.view.accent, 0, .5, 1);
    }
    if (boom) shine(boom.power * 7, boom.color, boom.x - pose.x, pose.y - boom.y, h * .3);
    flash.intensity = power;
  }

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
  const { ship, flames, burners } = window.buildShip({ T, part, box });
  scene.add(ship);
  const exhaust = burners.map(({ mesh, boosted }) => {
    const { color } = mesh.material = mesh.material.clone();
    return { color, calm: color.clone(), boosted: new T.Color(boosted) };
  });
  function heatExhaust(heat) {
    for (const { color, calm, boosted } of exhaust) color.lerpColors(calm, boosted, heat);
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

  // Two painted worlds cut like the asteroids: flat facets, hard light and ink. The rings are slabs.
  const ringed = new T.Group();
  heavens.add(ringed);
  const ringedUniforms = { phase:{value:0}, fade:{value:1}, ice:{value:0} };
  const ringedLight = `
    varying vec3 at,own,viewDir;
    uniform float phase, fade, ice;
    const vec3 sun = vec3(.48,.64,.60), INK = vec3(.04,.043,.11);
    float over(float edge,float v){ float w=max(.001,fwidth(v)*.7); return smoothstep(edge-w,edge+w,v); }
    float band(float v,float a,float b){ return over(a,v)-over(b,v); }
    // Three slabs round the violet world, one broad slab and a hoop round the ice world.
    float slabs(float r,float grow){
      return mix(band(r,1.27-grow,1.45+grow)+band(r,1.52-grow,1.80+grow)+band(r,1.88-grow,2.0+grow),
                 band(r,1.36-grow,1.70+grow)+band(r,1.86-grow,1.93+grow),ice);
    }`;
  function ringedPart(geometry,order,vertex,fragment,side=T.DoubleSide){
    const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
      uniforms:ringedUniforms, transparent:true, side,
      vertexShader:`varying vec3 at,own,viewDir; uniform float phase;
        void main(){
          own=position; ${vertex}
          viewDir=normalize(vec3(0.,0.,1.)*normalMatrix);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
        }`,
      fragmentShader:ringedLight+fragment
    }));
    mesh.frustumCulled=false;
    mesh.renderOrder=order;
    ringed.add(mesh);
  }
  const cut=new T.BufferGeometry();
  {
    const ROWS=11, SIDES=20, points=[], faces=[];
    for(let row=0;row<=ROWS;row++) for(let i=0;i<SIDES;i++){
      const lat=row*Math.PI/ROWS, a=(i+row*.5)*2*Math.PI/SIDES;
      points.push(Math.sin(lat)*Math.cos(a),.94*Math.cos(lat),Math.sin(lat)*Math.sin(a));
      if(!row) continue;
      const now=row*SIDES+i, next=row*SIDES+(i+1)%SIDES;
      if(row>1) faces.push(now-SIDES,next-SIDES,now);
      if(row<ROWS) faces.push(next-SIDES,next,now);
    }
    cut.setAttribute('position',new T.Float32BufferAttribute(points,3));
    cut.setIndex(faces);
  }
  const spin='float c=cos(phase),k=sin(phase); at=vec3(c*own.x+k*own.z,own.y,c*own.z-k*own.x);';
  ringedPart(cut,-4,spin+'at*=1.035;','void main(){ if(dot(at,viewDir)>0.) discard; gl_FragColor=vec4(INK,fade); }');
  ringedPart(cut,-3,spin,`
    void main(){
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      if(dot(n,viewDir)<0.) n=-n;
      float a=atan(own.z,own.x), y=own.y+.028*sin(3.*a+own.y*5.)+.014*sin(7.*a);
      vec3 paint;
      if(ice<.5){
        vec3 deep=vec3(.27,.16,.62), mid=vec3(.44,.28,.84), pale=vec3(.65,.50,.98), peach=vec3(1.,.70,.62);
        paint=mix(mid,deep,over(.70,y));
        paint=mix(paint,pale,band(y,.44,.62));
        paint=mix(paint,peach,band(y,.31,.37));
        paint=mix(paint,deep,band(y,.02,.18));
        paint=mix(paint,pale,band(y,-.34,-.05));
        paint=mix(paint,peach,band(y,-.45,-.40));
        paint=mix(paint,deep,1.-over(-.62,y));
        // One storm, wide enough to read from a distance.
        vec2 eye=vec2(dot(own.xz,vec2(.6,-.8)),(own.y+.2)*1.9);
        float storm=length(eye), front=step(0.,dot(own.xz,vec2(.8,.6)));
        paint=mix(paint,deep,front*(1.-over(.36,storm)));
        paint=mix(paint,peach,front*(1.-over(.30,storm)));
        paint=mix(paint,vec3(1.,.42,.36),front*(1.-over(.17,storm)));
      }else{
        float coast=sin(4.*a+5.*own.y)+.55*cos(7.*a-8.*own.y)+.35*sin(12.*a+own.y*9.);
        paint=mix(vec3(.07,.33,.68),vec3(.12,.55,.86),over(-.35,coast));
        paint=mix(paint,vec3(.42,.86,.95),over(.5,coast));
        paint=mix(paint,vec3(.93,1.,1.),over(.70,abs(own.y)+.05*coast));
      }
      float lit=dot(n,sun)*.5+.5;
      vec3 color=paint*mix(vec3(.24,.22,.46),mix(vec3(.56,.54,.80),vec3(.91+.09*step(.9,lit)),step(.74,lit)),step(.46,lit));
      // Trace the sunlight back through the ring plane, so the slabs cast shadows.
      float t=-at.y/sun.y;
      color*=1.-.5*slabs(length(at+t*sun),0.)*step(0.,t)*step(.46,lit);
      gl_FragColor=vec4(color,fade);
    }`);
  const slab=new T.PlaneGeometry(2,2,44,1);
  const sweep=(low,high,drop)=>`float a=uv.x*6.2831853; own=vec3(cos(a),0.,sin(a))*mix(${low},${high},uv.y); at=own-vec3(0.,${drop},0.);`;
  // The same slabs again, lower and in ink, give the rings their thickness.
  ringedPart(slab,-2,sweep('1.2','2.08','.055'),`
    void main(){ if(slabs(length(own),.032)<.5) discard; gl_FragColor=vec4(INK,fade); }`);
  ringedPart(slab,-1,sweep('1.2','2.08','0.'),`
    void main(){
      float r=length(own);
      if(slabs(r,.032)<.5) discard;
      vec3 low=mix(vec3(.72,.33,.20),vec3(.09,.50,.52),ice), high=mix(vec3(1.,.72,.36),vec3(.42,.92,.80),ice), top=mix(vec3(1.,.90,.68),vec3(.88,1.,.95),ice);
      vec3 paint=mix(low,high,over(1.49,r));
      paint=mix(paint,top,mix(band(r,1.70,1.80),band(r,1.58,1.70),ice));
      paint=mix(paint,top,over(1.84,r)*(1.-ice));
      // Plates of slightly different stone turn with the ring.
      float plate=floor((atan(own.z,own.x)+phase*.6)*6.3662+floor(r*4.)*3.);
      paint*=.86+.14*step(.42,fract(sin(plate*12.9898)*43758.5453));
      float along=dot(at,sun), shade=step(length(at-along*sun),1.)*step(along,0.);
      paint=mix(paint,vec3(.13,.10,.28),.8*shade);
      gl_FragColor=vec4(mix(INK,paint,slabs(r,0.)),fade);
    }`);

  // Sample in object space so the surface features follow the rotating mesh.
  const terrain = `
    float hash3(vec3 p){
      p=fract(p*vec3(.1031,.103,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    float noise3(vec3 p){
      vec3 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      vec3 x=vec3(1,0,0),y=x.zxy,z=x.yzx;
      return mix(mix(mix(hash3(i),hash3(i+x),f.x),mix(hash3(i+y),hash3(i+x+y),f.x),f.y),
                 mix(mix(hash3(i+z),hash3(i+x+z),f.x),mix(hash3(i+y+z),hash3(i+1.),f.x),f.y),f.z);
    }`;
  function globe() {
    const grid=new T.PlaneGeometry(2,2,128,80);
    const {position,uv}=grid.attributes;
    for(let i=0;i<position.count;i++){
      const a=uv.getX(i)*2*Math.PI, b=(uv.getY(i)-.5)*Math.PI;
      position.setXYZ(i,Math.cos(a)*Math.cos(b),Math.sin(b),-Math.sin(a)*Math.cos(b));
    }
    return grid;
  }
  const bodyVertex=`
    varying vec3 local,view;
    void main(){
      local=position;
      view=normalMatrix*position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  const star=new T.Group();
  heavens.add(star);
  const solarTime={value:0};
  const photosphere=new T.Mesh(globe(),new T.ShaderMaterial({
    transparent:true,uniforms:{clock:solarTime},vertexShader:bodyVertex,
    fragmentShader:terrain+`
      varying vec3 local,view;
      uniform float clock;
      void main(){
        vec3 p=normalize(local);
        float mu=max(0.,normalize(view).z);
        float warp=noise3(p*4.+clock*.07);
        vec3 flow=p*8.+warp*2.3+vec3(0.,clock*.13,0.);
        float heat=.44*noise3(flow)+.27*noise3(flow*2.4+.8*warp)
                  +.18*noise3(flow*5.3-clock*.25)+.11*noise3(flow*13.);
        float cells=noise3(p*156.+heat*4.);
        float fire=heat+.16*(cells-.5)+.27*(mu-.62);
        vec3 color=mix(vec3(.67,.064,.016),vec3(1.,.46,.025),smoothstep(.16,.52,fire));
        color=mix(color,vec3(1.,.97,.62),smoothstep(.42,.86,fire));
        color+=vec3(1.,.85,.31)*pow(1.-mu,9.);
        gl_FragColor=vec4(color,1.);
      }`
  }));
  star.add(photosphere);
  // The translucent corona sits behind the globe. Its rays stretch radially.
  const corona=new T.Mesh(new T.PlaneGeometry(3.8,3.8),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock:solarTime},
    vertexShader:`varying vec2 p;
      void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:terrain+`
      varying vec2 p;
      uniform float clock;
      void main(){
        float r=length(p);
        if(r<.995 || r>1.9) discard;
        vec2 dir=p/r;
        float d=max(0.,r-1.);
        float rays=noise3(vec3(dir*20.,d*4.-clock*.56))+.45*noise3(vec3(dir*95.,d*7.-clock));
        float flare=exp(-d*(32.-17.*rays));
        float halo=exp(-d*4.8)*(.3+.42*rays);
        vec3 color=mix(vec3(1.,.21,.03),vec3(1.,.91,.36),flare);
        gl_FragColor=vec4(color,min(1.,halo+flare)*(1.-smoothstep(1.6,1.9,r)));
      }`
  }));
  corona.position.z=-.02;
  corona.renderOrder=-5;
  star.add(corona);
  const eruptions=[];
  for(let i=0;i<7;i++){
    const arc=new T.Group();
    star.add(arc);
    const angle=i*2.4, size=.085+.085*Math.sin(i*9)**2;
    arc.position.set(Math.cos(angle)*.956,Math.sin(angle)*.956,0);
    arc.rotation.z=angle;
    for(const [color,width] of [[0xff5114,.012],[0xffdb68,.004]]){
      const strand=part(arc,new T.TorusGeometry(size,width,5,40),color,0,0,0,true);
      strand.position.x=width===.004?.01:0;
    }
    eruptions.push(arc);
  }

  function drawWorlds(worlds,sun,time){
    star.visible=!!sun;
    if(sun){
      star.position.set(sun.x-w/2,h/2-sun.y,-4200);
      star.scale.setScalar(sun.r);
      solarTime.value=time;
      photosphere.rotation.set(.16,time*.027+sun.approach*.78,-.24,'ZXY');
      eruptions.forEach((arc,i)=>{
        arc.rotation.x=.72+.36*Math.sin(time*.31+i);
        arc.scale.x=1.16+.32*Math.sin(time*.56+i*4);
      });
    }
    boulder.visible=ringed.visible=false;
    for(const world of worlds) placeWorld(world,time);
  }

  function placeWorld({type,x,y,r,t,alpha},time){
    const body=type==='belt'?boulder:ringed;
    body.visible=true;
    body.position.set(x-w/2,h/2-y,-2600);
    body.scale.setScalar(r);
    if(body===boulder){
      boulder.rotation.set(.32*t,.8*t+.36*Math.sin(time*.23),time*.055-.4);
      boulder.userData.fade.value=alpha;
    }else{
      const ice=type==='cargo';
      ringed.rotation.set(ice?.45-.24*t:.19+.29*t,0,ice?-.43:.33,'ZXY');
      ringedUniforms.ice.value=Number(ice);
      ringedUniforms.phase.value=time*.09+t*1.8;
      ringedUniforms.fade.value=alpha;
    }
  }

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

  const shadow = new T.MeshBasicMaterial({color:0x160e21,side:T.DoubleSide});
  const hull = ship.children.flatMap(node => node.isMesh ? [node] : node.children)
    .filter(mesh => mesh.isMesh && !mesh.material.isMeshBasicMaterial)
    .map(mesh => [mesh,mesh.material]);

  function flyChapter(ch, pose, time) {
    const id = ch?.id, p = ch?.p || 0, unit = Math.min(w,h);
    const beat = smooth(p/.25)*smooth((1-p)/.25);
    gate.visible = id==='ch-pilot';
    if (gate.visible) {
      gate.scale.setScalar(Math.max(.001,unit*.68*p/(1.03-p)));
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
      const lean = window.VMEngineRoom.lean(p);
      pose.x += lean*w*.16;
      ship.rotation.z -= lean*1.3;
    }
    if (id==='ch-road') {
      const lean = window.VMAsteroidField.lean(p);
      pose.x -= lean*w*.12;
      ship.rotation.z += lean*1.5;
      ship.rotation.y += lean*.5;
    }
    const closing = id==='contact' && window.VMFinale.shot(p).ship;
    const eclipse = closing ? 1 : id==='ch-sun' ? smooth(p/.8) : 0;
    if (closing) {
      ship.visible = closing.visible;
      ship.rotation.x += closing.pitch;
      ship.rotation.z += closing.roll;
    } else {
      pose.s *= 1-.72*eclipse;
      pose.y -= h*.21*eclipse;
    }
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
  function aim(zoom){
    if(camera.zoom===zoom) return;
    camera.zoom=zoom;
    camera.updateProjectionMatrix();
  }
  const launchFilm=window.createLaunch({T,renderer,scene,heavens,camera,ship,flames,heatExhaust,earth,atmosphere});
  const flythrough={
    'ch-engine':{leave:window.VMEngineRoom.LEAVE, ...window.createEngineRoom({T,renderer,scene})},
    'ch-vision':{leave:window.VMCameraLens.LEAVE, ...window.createCameraLens({T,renderer,scene})},
    'ch-road':{leave:window.VMAsteroidField.LEAVE, ...window.createAsteroidField({T,renderer,scene})}
  };
  const boulder=flythrough['ch-road'].straggler;
  heavens.add(boulder);
  let w,h;
  function resize(width,height){
    w=width;h=height;
    renderer.setPixelRatio(quality.ratio(w,h,2200000));
    renderer.setSize(w,h,false);
    Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2});
    camera.updateProjectionMatrix();
  }
  const effects=window.createBattleEffects({T,scene,ship,part,box,smooth,mix,white,iron,black,red});
  const feel=window.createFlightFeel({T,scene,ship});
  function draw(s,pose,bank,thrust,worlds,sun){
    if(context.isContextLost()) return false;
    const time=reduce?0:s.time*.001;
    const progress=s.stages[0].p;
    const board=reduce?Number(progress>=.21):smooth((progress-.073)/.157);
    const launch=Number(progress>=window.VMLaunch.CUT);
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
    drawWorlds(worlds,sun,time);
    earth.visible=launch<1;
    if(earth.visible){
      earth.scale.setScalar(Math.max(w,h)*(.86+.13*inside));
      const horizon=mix(portrait ? .53 : .62,.56,inside);
      earth.position.set(w*.28*(1-inside)-(reduce?0:s.pointer.x)*inside*w*.035,
        h/2-h*horizon-earth.scale.x+(reduce?0:s.pointer.y)*inside*h*.024,-2200);
      atmosphere.uniforms.phase.value=time*.002;
      atmosphere.uniforms.fade.value=1-launch;
    }
    flightDeck(progress,time,w,h,reduce,s.lever,s.leverReady,s.deploy);
    flyChapter(reduce ? null : s.chapter, pose, time);
    // The launch film and the finale steer the ship themselves.
    const loose=!reduce && progress>=1 && s.chapter?.id!=='contact';
    const push=feel.fly(s,pose,w,h,loose);
    // Red flames would vanish against the Sun.
    heatExhaust(s.chapter?.type==='sun' ? 0 : s.boost);
    for(const {mesh,length} of flames){
      mesh.scale.y=Math.max(.35,.6+(reduce ? .55 : thrust+push)*.76+Math.sin(time*29)*.08)*(1+(s.fight?.pose.burn || 0));
      mesh.position.z=2.75+length*mesh.scale.y/2;
    }
    encounter?.(s.encounter, ship, pose, time, w, h, s.fight);
    ship.position.set(pose.x-w/2,h/2-pose.y,s.fight ? s.fight.pose.z : 0);
    ship.scale.setScalar(pose.s/4.2);
    if(s.fight){
      ship.scale.x*=s.fight.pose.sx;
      ship.scale.y*=s.fight.pose.sy;
      if(s.fight.pose.hide) ship.visible=false;
    }
    if(s.roll){
      ship.rotation.z-=s.roll.angle;
      ship.position.y+=s.roll.lift*pose.s;
      ship.scale.multiplyScalar(1+.1*s.roll.swell);
    }
    feel.streak(s,w,h,loose && !s.fight && s.chapter?.type!=='sun');
    effects(s.fight,pose,w,h,window.VMBattle?.effects);
    setFlash(s,pose);
    const film=window.VMLaunch.at(progress);
    if(!reduce && film>=0 && film<1){
      aim(1);
      launchFilm.draw(film,time,w,h,pose,bank);
      return true;
    }
    // The cockpit rattles as the countdown runs.
    const rattle=reduce || launch ? 0 : s.shake*h*.016;
    const shot=reduce ? {zoom:1,x:0,y:0} : window.VMLaunch.push(s.lean,progress,w,h);
    // A hit shoves the view along the shot and punches in slightly.
    const kick=reduce ? 0 : s.fight?.recoil || 0, shove=s.fight?.push;
    aim(shot.zoom*(1+.014*kick));
    camera.position.set(shot.x+Math.sin(time*67)*rattle-(shove?.x || 0)*kick*h*.012,shot.y+Math.sin(time*83)*rattle+(shove?.y || 0)*kick*h*.012,5000);
    const rush=reduce || inside || s.chapter?.type==='sun' ? 0
      : s.sky*Math.max(s.roll?.swell || 0,s.cruise,s.boost,smooth(s.warp*1.5-.2));
    if(rush>.01) launchFilm.tunnel(rush,time,w,h);
    renderer.autoClear=rush<=.01;
    renderer.clearDepth();
    renderer.render(heavens,camera);
    renderer.autoClear=false;
    const place=reduce ? null : flythrough[s.chapter?.id];
    if(place && s.chapter.p<place.leave){
      renderer.clearDepth();
      place.draw(s.chapter.p,time,w,h,s.horizon,s.pointer);
    }
    renderer.clearDepth();
    renderer.render(scene,camera);
    renderer.autoClear=true;
    return true;
  }
  // Built and compiled between frames while the visitor reads the opening screen.
  const warm=async (object,stage=scene)=>{
    if(!object || context.isContextLost()) return;
    await quality.warm(renderer,stage,camera,object);
    renderer.setViewport(0,0,w,h);
  };
  const jobs=[
    ()=>warm(launchFilm.set),
    ()=>warm(effects.prepareArms()),
    ...heavens.children.map(child=>()=>warm(child,heavens)),
    ...scene.children.filter(child=>!child.isLight && child!==ship && child!==earth && child!==launchFilm.set).map(child=>()=>warm(child)),
    ...Array.from({length:8},(_,i)=>i).flatMap(i=>[()=>warm(encounter?.prepare(i)),()=>warm(effects.prepare(i))])
  ];
  window.VMOrbit={resize,draw,jobs, available: () => !context.isContextLost(), canEncounter: () => !!encounter && !context.isContextLost()};
})();
