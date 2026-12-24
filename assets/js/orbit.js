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
  const exhaust = [];
  function burns(mesh, boosted) {
    mesh.material = mesh.material.clone();
    exhaust.push({ color: mesh.material.color, calm: mesh.material.color.clone(), boosted: new T.Color(boosted) });
    return mesh;
  }
  function heatExhaust(heat) {
    for (const { color, calm, boosted } of exhaust) color.lerpColors(calm, boosted, heat);
  }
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
    burns(tube(2.66,.42,.42,.1,0x00dfff,true),0xff3a1c);
    tube(2.73,.32,.36,.08,0xe0ffff,true);
    for (const [radius,length,color,boosted] of [[.32,1.72,0x00bfff,0xff2412],[.265,1.28,0xf2ffff,0xffd9a0]]) {
      flames.push({mesh:burns(tube(2.75,.001,radius,length,color,true),boosted),length});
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

  // Bend two UV grids into an oblate globe and an annulus in the same local space.
  const saturn = new T.Group();
  scene.add(saturn);
  const saturnUniforms = { phase:{value:0}, fade:{value:1}, ice:{value:0} };
  const sunlight = `
    varying vec3 point,viewDir;
    uniform float phase, fade, ice;
    const vec3 sun = vec3(.48,.64,.60);
    float band(float r,float a,float b){
      float w=max(.001,fwidth(r)*.55);
      return smoothstep(a-w,a+w,r)-smoothstep(b-w,b+w,r);
    }
    float density(float r){
      return .38*band(r,1.19,1.37)+.96*band(r,1.38,1.71)
           + .82*band(r,1.77,1.96)+.7*band(r,1.99,2.02);
    }`;
  function saturnSurface(rings,shape,shader){
    const material=new T.ShaderMaterial({
      uniforms:saturnUniforms, transparent:true, side:T.DoubleSide,
      vertexShader:`varying vec3 point,viewDir;
        void main(){
          float a=uv.x*6.2831853;
          vec3 direction=vec3(cos(a),0.,sin(a));
          ${shape}
          viewDir=normalize(vec3(0.,0.,1.)*normalMatrix);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
        }`,
      fragmentShader:sunlight+shader
    });
    const mesh=new T.Mesh(new T.PlaneGeometry(2,2,160,rings?1:80),material);
    mesh.frustumCulled=false;
    mesh.renderOrder=rings?-1:-2;
    saturn.add(mesh);
  }
  saturnSurface(false,`
    float lat=(uv.y-.5)*3.14159265;
    point=direction*cos(lat)+vec3(0.,.92*sin(lat),0.);`,`
    void main(){
      vec3 n=normalize(point/vec3(1.,.8464,1.));
      float facing=max(0.,dot(n,viewDir));
      float daylight=smoothstep(-.18,.96,dot(n,sun));
      vec2 wind=mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*point.xz;
      float y=point.y+.014*sin(9.*wind.x+4.*wind.y+sin(point.y*21.))
                     +.005*sin(23.*wind.y+point.y*38.);
      float clouds=.48+.24*sin(16.*y)+.18*sin(39.*y+1.3)+.08*sin(92.*y)+.05*sin(177.*y);
      vec3 color=mix(mix(vec3(.31,.17,.72),vec3(.05,.34,.58),ice),mix(vec3(.86,.68,1.),vec3(.62,.95,1.),ice),clouds);
      color=mix(color,mix(vec3(1.,.76,.66),vec3(.94,1.,.98),ice),.53*smoothstep(.71,.98,clouds));
      // Trace the sunlight back through the equatorial plane for ring shadows.
      float t=-point.y/sun.y;
      float shadow=density(length(point+t*sun))*step(0.,t);
      color=mix(vec3(.045,.036,.17)+color*.12,color,daylight*(1.-.62*shadow));
      color+=vec3(.28,.59,1.)*pow(1.-facing,3.)*(.4+daylight);
      gl_FragColor=vec4(color,fade);
    }`);
  saturnSurface(true,'point=direction*mix(1.18,2.03,uv.y);',`
    void main(){
      float r=length(point);
      float opacity=density(r);
      if(opacity<.01) discard;
      float grain=.5+.22*sin(r*74.)+.19*sin(r*186.)+.09*sin(r*343.);
      vec3 color=mix(mix(vec3(.85,.43,.16),vec3(.1,.56,.5),ice),mix(vec3(1.,.94,.71),vec3(.78,1.,.9),ice),grain);
      color+=vec3(.14,.16,.21)*band(r,1.64,1.71);
      float along=dot(point,sun);
      float shade=(1.-smoothstep(.9,1.,length(point-along*sun)))*step(along,0.);
      gl_FragColor=vec4(mix(color,vec3(.24,.16,.37),shade),opacity*fade);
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
  function globe(rock) {
    const grid=new T.PlaneGeometry(2,2,128,80);
    const {position,uv}=grid.attributes;
    const pits=[[.13,.28,.95,.26],[-.5,-.23,.84,.19],[.43,-.58,.69,.12],
      [.78,.47,.41,.17],[-.75,.63,.19,.22],[-.94,.11,-.31,.16],[.2,-.63,-.75,.27]];
    for(let i=0;i<position.count;i++){
      const a=uv.getX(i)*2*Math.PI, b=(uv.getY(i)-.5)*Math.PI;
      const x=Math.cos(a)*Math.cos(b), y=Math.sin(b), z=-Math.sin(a)*Math.cos(b);
      let r=1;
      if(rock){
        r+=.084*Math.sin(4*x+3*y)*Math.cos(5*z)+.05*Math.sin(7*y-4*z)
          +.024*Math.cos(13*x-9*y+5*z)+.015*Math.sin(28*z+18*y)*Math.cos(24*x);
        for(const [u,v,w,radius] of pits){
          const d=Math.hypot(x-u,y-v,z-w)/radius;
          if(d<1.4) r+=radius*(.18*Math.exp(-((d-1)**2)*33)-.48*Math.max(0,1-d*d));
        }
      }
      position.setXYZ(i,x*r,(rock?.83:1)*y*r,z*r);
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
  const boulder=new T.Mesh(globe(true),new T.ShaderMaterial({
    transparent:true,uniforms:{fade:{value:1}},vertexShader:bodyVertex,
    fragmentShader:terrain+`
      varying vec3 local,view;
      uniform float fade;
      void main(){
        vec3 n=normalize(cross(dFdx(view),dFdy(view)));
        float light=dot(n,normalize(vec3(-.78,.56,.46)));
        float grit=.55*noise3(local*7.)+.3*noise3(local*24.)+.15*noise3(local*63.);
        vec3 stone=mix(vec3(.32,.105,.086),vec3(1.,.68,.35),smoothstep(.18,.83,grit));
        vec3 color=mix(vec3(.07,.045,.135)+stone*.11,stone,smoothstep(-.19,.94,light));
        float edge=pow(1.-max(0.,n.z),3.);
        color+=edge*mix(vec3(.15,.18,.39),vec3(1.,.52,.19),smoothstep(-.2,.55,light));
        gl_FragColor=vec4(color,fade);
      }`
  }));
  boulder.renderOrder=-2;
  scene.add(boulder);

  const star=new T.Group();
  scene.add(star);
  const solarTime={value:0}, solarFade={value:1};
  const photosphere=new T.Mesh(globe(false),new T.ShaderMaterial({
    transparent:true,uniforms:{clock:solarTime,fade:solarFade},vertexShader:bodyVertex,
    fragmentShader:terrain+`
      varying vec3 local,view;
      uniform float clock,fade;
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
        gl_FragColor=vec4(color,fade);
      }`
  }));
  star.add(photosphere);
  // The translucent corona sits behind the globe. Its rays stretch radially.
  const corona=new T.Mesh(new T.PlaneGeometry(3.8,3.8),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock:solarTime,fade:solarFade},
    vertexShader:`varying vec2 p;
      void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:terrain+`
      varying vec2 p;
      uniform float clock,fade;
      void main(){
        float r=length(p);
        if(r<.995 || r>1.9) discard;
        vec2 dir=p/r;
        float d=max(0.,r-1.);
        float rays=noise3(vec3(dir*20.,d*4.-clock*.56))+.45*noise3(vec3(dir*95.,d*7.-clock));
        float flare=exp(-d*(32.-17.*rays));
        float halo=exp(-d*4.8)*(.3+.42*rays);
        vec3 color=mix(vec3(1.,.21,.03),vec3(1.,.91,.36),flare);
        gl_FragColor=vec4(color,min(1.,halo+flare)*(1.-smoothstep(1.6,1.9,r))*fade);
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
      solarFade.value=sun.alpha;
      photosphere.rotation.set(.16,time*.027+sun.approach*.78,-.24,'ZXY');
      eruptions.forEach((arc,i)=>{
        arc.rotation.x=.72+.36*Math.sin(time*.31+i);
        arc.scale.setScalar(Math.max(.001,sun.alpha));
        arc.scale.x*=1.16+.32*Math.sin(time*.56+i*4);
      });
    }
    boulder.visible=saturn.visible=false;
    for(const world of worlds) placeWorld(world,time);
  }

  function placeWorld({type,x,y,r,t,alpha},time){
    const body=type==='belt'?boulder:saturn;
    body.visible=true;
    body.position.set(x-w/2,h/2-y,-2600);
    body.scale.setScalar(r);
    if(body===boulder){
      boulder.rotation.set(.32*t,.8*t+.36*Math.sin(time*.23),time*.055-.4);
      boulder.material.uniforms.fade.value=alpha;
    }else{
      const ice=type==='cargo';
      saturn.rotation.set(ice?.45-.24*t:.19+.29*t,0,ice?-.43:.33,'ZXY');
      saturnUniforms.ice.value=Number(ice);
      saturnUniforms.phase.value=time*.09+t*1.8;
      saturnUniforms.fade.value=alpha;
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
  const launchFilm=window.createLaunch({T,renderer,scene,camera,ship,flames,heatExhaust,earth,atmosphere});
  const flythrough={
    'ch-engine':{leave:window.VMEngineRoom.LEAVE, ...window.createEngineRoom({T,renderer,scene})},
    'ch-vision':{leave:window.VMCameraLens.LEAVE, ...window.createCameraLens({T,renderer,scene})}
  };
  let w,h;
  function resize(width,height){
    w=width;h=height;
    renderer.setPixelRatio(quality.ratio(w,h,2200000));
    renderer.setSize(w,h,false);
    Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2});
    camera.updateProjectionMatrix();
  }
  const effects=window.createBattleEffects({T,scene,ship,part,box,smooth,mix,white,iron,black,red});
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
    // Red flames would vanish against the Sun.
    heatExhaust(s.chapter?.type==='sun' ? 0 : s.boost);
    for(const {mesh,length} of flames){
      mesh.scale.y=(.6+(reduce ? .55 : thrust)*.76+Math.sin(time*29)*.08);
      mesh.position.z=2.75+length*mesh.scale.y/2;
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
    encounter?.(s.encounter, ship, pose, time, w, h, s.fight);
    ship.position.set(pose.x-w/2,h/2-pose.y,0);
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
    effects(s.fight,pose,w,h,window.VMBattle?.effects);
    const film=window.VMLaunch.at(progress);
    if(!reduce && film>=0 && film<1){
      aim(1);
      launchFilm.draw(film,time,w,h,pose,bank);
      return true;
    }
    // The cockpit rattles as the countdown runs.
    const rattle=reduce || launch ? 0 : s.shake*h*.016;
    const shot=reduce ? {zoom:1,x:0,y:0} : window.VMLaunch.push(s.lean,progress,w,h);
    aim(shot.zoom);
    camera.position.set(shot.x+Math.sin(time*67)*rattle,shot.y+Math.sin(time*83)*rattle,5000);
    const rush=reduce || inside || s.chapter?.type==='sun' ? 0
      : s.sky*Math.max(s.roll?.swell || 0,s.cruise,s.boost,smooth(s.warp*1.5-.2));
    if(rush>.01) launchFilm.tunnel(rush,time,w,h);
    renderer.autoClear=rush<=.01;
    const place=reduce ? null : flythrough[s.chapter?.id];
    if(place && s.chapter.p<place.leave){
      renderer.clearDepth();
      place.draw(s.chapter.p,time,w,h,s.horizon,s.pointer);
      renderer.autoClear=false;
    }
    renderer.clearDepth();
    renderer.render(scene,camera);
    renderer.autoClear=true;
    return true;
  }
  // Built and compiled between frames while the visitor reads the opening screen.
  const warm=async object=>{
    if(!object || context.isContextLost()) return;
    await quality.warm(renderer,scene,camera,object);
    renderer.setViewport(0,0,w,h);
  };
  const jobs=[
    ()=>warm(launchFilm.set),
    ()=>warm(effects.prepareArms()),
    ...scene.children.filter(child=>!child.isLight && child!==ship && child!==earth && child!==launchFilm.set).map(child=>()=>warm(child)),
    ...window.encounterTitles.flatMap((_,i)=>[()=>warm(encounter?.prepare(i)),()=>warm(effects.prepare(i))])
  ];
  window.VMOrbit={resize,draw,jobs, available: () => !context.isContextLost(), canEncounter: () => !!encounter && !context.isContextLost()};
})();
