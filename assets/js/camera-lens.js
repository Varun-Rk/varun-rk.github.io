// Computer vision: a camera lens that focuses, fires its shutter and lets the ship through.
(() => {
  'use strict';
  const CLICK = .54, LEAVE = .82, LENGTH = 42, IRIS = -14, THROAT = 9.2;
  const clamp = x => Math.max(0, Math.min(x, 1));
  const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));

  window.VMCameraLens = { CLICK, LEAVE };

  window.createCameraLens = ({ T, renderer, scene }) => {
    const set = new T.Group();
    set.visible = false;
    scene.add(set);
    const uniforms = { clock: { value: 0 }, focus: { value: 0 }, open: { value: 0 }, look: { value: [0, 0] } };
    const vertexShader = `attribute vec3 trace; varying vec3 at, way; varying float depth;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.), eye=viewMatrix*world;
        at=world.xyz; way=trace; depth=-eye.z; gl_Position=projectionMatrix*eye;
      }`;
    const common = `uniform float clock, focus, open; uniform vec2 look; varying vec3 at, way; varying float depth;
      const vec3 INK=vec3(.035,.04,.09);
      float under(float limit,float x){ float e=fwidth(x)+.0005; return 1.-smoothstep(limit-e,limit+e,x); }`;
    const paint = (body, extra = {}) => new T.ShaderMaterial({
      side: T.DoubleSide, uniforms, vertexShader, fragmentShader: common + body, ...extra
    });
    function add(mesh) {
      mesh.frustumCulled = false;
      set.add(mesh);
      return mesh;
    }

    // Turned on a lathe: each step of the profile is [z, radius, finish].
    const PLAIN = 0, KNURL = 1, SCALE = 2, RED = 3, BAFFLE = 4, LAMPS = 5;
    const profile = [[-26, 14.4, PLAIN], [-20, 14.4, PLAIN], [-19, 15.4, PLAIN], [-5, 15.4, KNURL], [-4, 14.2, PLAIN], [2, 14.2, PLAIN],
      [3, 13.6, PLAIN], [3, 10.9, SCALE], [2.4, 10.7, PLAIN], [2.4, 10.1, RED], [-3, 10, PLAIN]];
    for (let i = 0; i < 2; i++) profile.push([-3 - i * 3, 9.5, BAFFLE], [-6 - i * 3, 9.9, BAFFLE]);
    profile.push([-9.5, 9.6, PLAIN], [-11, 9.6, LAMPS], [-11.4, THROAT, PLAIN], [IRIS - 3, THROAT, PLAIN]);
    for (let i = 0; i < 6; i++) profile.push([IRIS - 4 - i * 3, 8.9, BAFFLE], [IRIS - 6.8 - i * 3, 9.3, BAFFLE]);
    profile.push([-LENGTH + 2, 9.2, PLAIN], [-LENGTH, 10.4, RED], [-LENGTH, 13, PLAIN]);
    const SIDES = 64, points = [], trace = [], faces = [];
    for (let i = 1; i < profile.length; i++) {
      const base = points.length / 3;
      for (const [end, [z, r]] of [profile[i - 1], profile[i]].entries()) for (let k = 0; k <= SIDES; k++) {
        const a = k / SIDES * 2 * Math.PI;
        points.push(Math.cos(a) * r, Math.sin(a) * r, z);
        trace.push(k / SIDES, end, profile[i][2]);
      }
      for (let k = 0; k < SIDES; k++) faces.push(base + k, base + k + 1, base + SIDES + 1 + k, base + k + 1, base + SIDES + 2 + k, base + SIDES + 1 + k);
    }
    const barrel = new T.BufferGeometry();
    barrel.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    barrel.setAttribute('trace', new T.Float32BufferAttribute(trace, 3));
    barrel.setIndex(faces);
    add(new T.Mesh(barrel, paint(`
      void main(){
        vec3 n=normalize(cross(dFdx(at),dFdy(at)));
        float lit=.5+.5*dot(n,normalize(vec3(-.45,.75,.5)));
        float tone=.55+.3*smoothstep(.36,.42,lit)+.35*smoothstep(.72,.78,lit);
        float turn=way.x+focus*.12, kind=floor(way.z+.5);
        vec3 c=vec3(.2,.24,.4)*tone;
        if(kind==1.) c*=mix(.5,1.25,under(.5,abs(fract(turn*96.)-.5)*2.));
        if(kind==2.){
          float major=under(.05,abs(fract(turn*24.)-.5)), minor=under(.09,abs(fract(turn*120.)-.5));
          c=vec3(.085,.095,.18);
          c=mix(c,vec3(1.,.95,.85),minor*step(way.y,.86)*step(.62,way.y));
          c=mix(c,vec3(1.,.8,.2),major*step(way.y,.86)*step(.3,way.y));
          // The fixed index mark the scale turns against.
          c=mix(c,vec3(1.,.28,.13),under(.0045,abs(way.x-.25))*step(way.y,.95));
        }
        if(kind==3.) c=vec3(1.,.28,.13)*(.7+.3*tone);
        if(kind==4.) c=vec3(.11,.13,.27)*tone;
        if(kind==5.){
          float cell=fract(way.x*32.), id=floor(way.x*32.)/32.;
          float lamp=under(.3,abs(cell-.5))*under(.3,abs(way.y-.5));
          float lock=step(.02,open)*step(.5,focus);
          float lit5=max(step(id,focus),lock);
          c=mix(vec3(.06,.07,.15),mix(vec3(.07,.24,.26),vec3(.2,1.,.68),lit5),lamp);
        } else c+=c*vec3(1.,.55,.2)*.7*open*exp(-abs(at.z-(${IRIS}.))*.07);
        float seam=min(way.y,1.-way.y);
        if(kind!=4. || way.y>.5) c=mix(INK,c,smoothstep(.0,fwidth(way.y)*1.6,seam));
        gl_FragColor=vec4(mix(vec3(.05,.045,.14),c,exp(-max(depth-20.,0.)*.004)),1.);
      }`)));

    // Nine curved blades. Each hides everything outside its own circle, and the next one lies over it.
    const disc = new T.PlaneGeometry(2 * THROAT, 2 * THROAT);
    disc.setAttribute('trace', new T.Float32BufferAttribute([-1, 1, 0, 1, 1, 0, -1, -1, 0, 1, -1, 0], 3));
    const iris = add(new T.Mesh(disc, paint(`
      const float N=9.;
      void main(){
        vec2 p=way.xy; float r=length(p);
        if(r>1.01) discard;
        float hole=mix(.05,1.02,open), round=(hole+1.22)*.5, off=(1.22-hole)*.5;
        float mine=-1., d=0., over=1.; vec2 hub=vec2(0.);
        for(float i=0.;i<N;i++){
          float a=i*6.28318/N+hole*1.5, b=a+6.28318/N;
          vec2 c=off*vec2(cos(a),sin(a));
          float here=length(p-c)-round, next=length(p-off*vec2(cos(b),sin(b)))-round;
          if(here>0. && next<=0.){ mine=i; d=here; over=-next; hub=p-c; }
        }
        if(mine<0.) discard;
        // Brushed metal: the sheen follows each blade's own curve and slides as the camera moves.
        float grain=atan(hub.y,hub.x);
        float sheen=pow(.5+.5*cos(grain*2.-2.1+look.x*1.4+look.y),5.);
        float fine=.5+.5*sin(length(hub)*260.);
        vec3 c=mix(vec3(.1,.115,.24),vec3(.24,.3,.5),smoothstep(.1,.5,sheen));
        c=mix(c,vec3(.52,.72,.88),smoothstep(.62,.95,sheen)*.75);
        c*=.93+.07*fine*(1.-smoothstep(.2,1.,fwidth(length(hub)*260.)));
        c*=mix(.42,1.,smoothstep(0.,.15,over));
        c=mix(c,mix(vec3(.45,.6,.8),vec3(1.,.74,.3),smoothstep(.55,.1,r)),under(.02,d));
        c=mix(INK,c,smoothstep(.0,.0+fwidth(d)*1.6,d-.003)*smoothstep(0.,fwidth(over)*2.,over));
        gl_FragColor=vec4(c,1.);
      }`)));
    iris.position.z = IRIS;

    // Coated glass: hard-edged reflections that slide against each other.
    const pane = new T.PlaneGeometry(20.2, 20.2);
    pane.setAttribute('trace', disc.attributes.trace);
    const glass = add(new T.Mesh(pane, paint(`
      float crescent(vec2 p,vec2 a,float ra,vec2 b,float rb){ return under(ra,length(p-a))*(1.-under(rb,length(p-b))); }
      void main(){
        vec2 p=way.xy; if(length(p)>1.) discard;
        vec2 s=look*.1+vec2(0.,depth*.0015);
        float teal=crescent(p,s*.5,.93,vec2(.13,-.15)+s,.95);
        float violet=crescent(p,-s,.74,vec2(-.1,.13)-s*1.6,.77);
        float amber=under(.085,length(p-vec2(.4,-.42)+s*2.));
        float spark=under(.12,length((p-vec2(-.46,.52)-s)*mat2(.75,.66,-.66,.75)*vec2(1.,2.1)));
        float a=teal*.34+violet*.36+amber*.5+spark*.8;
        vec3 c=(vec3(.2,.95,.85)*teal*.34+vec3(.66,.36,1.)*violet*.36+vec3(1.,.62,.2)*amber*.5+vec3(1.)*spark*.8)/max(a,.001);
        gl_FragColor=vec4(c,min(a,.9)*smoothstep(1.,9.,depth)*(1.-open));
      }`, { transparent: true, depthWrite: false })));
    glass.position.z = -2;

    const view = new T.OrthographicCamera();
    view.isOrthographicCamera = false;
    function draw(p, time, w, h, horizon, pointer) {
      const through = clamp((p - CLICK) / (LEAVE - CLICK));
      view.position.set(pointer.x * .6, -pointer.y * .4,
        21 - 20 * smooth((p - .15) / .42) + 2600 * (Math.max(0, .3 - p) / .3) ** 5 - (LENGTH + 4) * through * through);
      view.lookAt(view.position.x, view.position.y, view.position.z - 1);
      view.updateMatrixWorld();
      const near = .3, far = 4000, f = 1 / Math.tan((w < h ? 82 : 72) * Math.PI / 360);
      view.projectionMatrix.set(f * h / w, 0, 0, 0, 0, f, 2 * horizon - 1, 0,
        0, 0, (far + near) / (near - far), 2 * far * near / (near - far), 0, 0, -1, 0);
      view.projectionMatrixInverse.copy(view.projectionMatrix).invert();
      uniforms.clock.value = time % 1000;
      uniforms.focus.value = smooth((p - .16) / .34);
      uniforms.open.value = .42 * (1 - smooth((p - .2) / .3)) + smooth((p - CLICK) / .13);
      uniforms.look.value = [pointer.x + Math.sin(time * .4) * .35, pointer.y + p * 5];
      set.visible = true;
      renderer.render(set, view);
      set.visible = false;
    }
    return { set, draw };
  };
})();
