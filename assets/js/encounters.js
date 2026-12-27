// Flight sequences share the ship's WebGL context. Scroll controls the pass,
// while small local movements keep each scene alive when the reader stops.
window.createEncounters = ({T, scene, part, box, smooth, mix, white, iron, black, red}) => {
  const tau = Math.PI*2, gold=0xffb339, ice=0x73faff;
  const card = document.createElement('div');
  card.className='encounter-title';
  card.setAttribute('aria-hidden','true');
  document.body.append(card);

  function node(parent,x=0,y=0,z=0) {
    const g=new T.Group();
    parent.add(g);
    g.position.set(x,y,z);
    return g;
  }
  function cylinder(g,color,x,y,z,top,bottom,h,glow=false,n=12) {
    return part(g,new T.CylinderGeometry(top,bottom,h,n),color,x,y,z,glow);
  }
  function ring(g,color,r,y,width=.04) {
    const hoop=part(g,new T.TorusGeometry(r,width,5,64),color,0,y,0,true);
    hoop.rotation.x=Math.PI/2;
    return hoop;
  }
  function facet(g,color,a,b,c,lit=false){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c],3));
    geo.computeVertexNormals();
    return part(g,geo,color,0,0,0,lit);
  }
  // The ringed planets' paint: hard steps of light, violet in the dark and a thick ink outline.
  // Each coat is a few lines of GLSL that set `paint` from the point `own` on the part.
  const flare={value:0}, coats=new Map(), outlines=new Map();
  const SHADE=`vec3 shade(vec3 paint,float lit){
      return paint*mix(vec3(.30,.26,.52),mix(vec3(.62,.58,.80),vec3(.92+.08*step(.9,lit)),step(.74,lit)),step(.46,lit));
    }`;
  const PAINT=SHADE+`varying vec3 own,at; uniform float flare;
    float band(float v,float lo,float hi){return step(lo,v)*step(v,hi);}
    float luck(float n){return fract(sin(n*12.9898+4.)*43758.5453);}
    float light(){
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      return dot(n.z<0. ? -n : n,vec3(.48,.64,.60))*.5+.5;
    }`;
  const LIFT='varying vec3 own,at; void main(){own=position;vec4 p=modelViewMatrix*vec4(position,1.);at=p.xyz;gl_Position=projectionMatrix*p;}';
  function comic(mesh,coat,line=.04,skin){
    if(!coats.has(coat)) coats.set(coat,new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:{flare,...skin?.uniforms},polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,vertexShader:LIFT,
      fragmentShader:PAINT+(skin?.head || '')+`void main(){
        vec3 paint; float turn=atan(own.z,own.x)/6.2831853+.5, r=length(own.xz);
        ${coat}
        gl_FragColor=vec4(mix(shade(paint,light()),vec3(1.),flare*.6),1.);
        ${skin?.last || ''}
      }`
    }));
    mesh.material=coats.get(coat);
    if(!line) return mesh;
    const {type}=mesh.geometry, key=line+type, w=line.toFixed(3);
    if(!outlines.has(key)) outlines.set(key,new T.ShaderMaterial({
      side:1,
      vertexShader:`void main(){
        vec3 p=position;
${type==='TorusGeometry' ? `p+=normal*${w};` : type==='BoxGeometry' ? `p+=sign(p)*${w};` : `p.xz+=p.xz/max(length(p.xz),1e-4)*${w}; p.y+=sign(p.y)*${w};`}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader:'void main(){gl_FragColor=vec4(.04,.043,.11,1.);}'
    }));
    mesh.add(new T.Mesh(mesh.geometry,outlines.get(key)));
    return mesh;
  }
  // Amber stone in plates, like the violet planet's rings. A hoop lies in its own xy plane.
  const HOOP='float plate=floor((atan(own.y,own.x)/6.2831853+.5)*22.); paint=mix(vec3(.93,.45,.14),vec3(1.,.70,.24),step(.4,luck(plate)));';
  // Break a surface into chunks that tumble apart. Each one is a facet with a point towards the centre.
  function shards(root,source,uniforms,tint,{core=.12,alpha=1}={}) {
    const from=source.attributes.position, index=source.index, position=[], mid=[], corner=[], seed=[];
    const v=n=>{ const i=index ? index.getX(n) : n; return [from.getX(i),from.getY(i),from.getZ(i)]; };
    for(let i=0;i<(index || from).count;i+=3){
      const a=v(i), b=v(i+1), c=v(i+2), d=a.map((n,k)=>(n+b[k]+c[k])*core);
      const centre=a.map((n,k)=>(n+b[k]+c[k]+d[k])/4), luck=(Math.sin(i*12.9898)*43758.5453)%1;
      for(const face of [[a,b,c],[b,a,d],[c,b,d],[a,c,d]]) face.forEach((p,k)=>{
        position.push(...p); mid.push(...centre); corner.push(+(k===0),+(k===1),+(k===2)); seed.push(Math.abs(luck));
      });
    }
    const geo=new T.BufferGeometry();
    for(const [name,data,n] of [['position',position,3],['mid',mid,3],['corner',corner,3],['seed',seed,1]])
      geo.setAttribute(name,new T.Float32BufferAttribute(data,n));
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({
      side:T.DoubleSide,uniforms,transparent:alpha<1,
      vertexShader:`attribute vec3 mid,corner; attribute float seed; uniform float gap,burst;
        varying vec3 n,edge; varying float luck,sheen;
        vec3 spin(vec3 p,vec3 k,float a){return p*cos(a)+cross(k,p)*sin(a)+k*dot(k,p)*(1.-cos(a));}
        void main(){
          float a=gap*(seed-.5)*1.5+burst*(5.+11.*seed);
          vec3 axis=normalize(mid.zxy+vec3(seed-.5,.3,.1)), way=normalize(mid);
          // One chunk in five heads for the camera and swells as it passes.
          float close=step(.8,seed), out_=1.-pow(1.-burst,2.6);
          float size=(1.+burst*(.5+4.2*close))*(1.-smoothstep(.45+.4*seed,1.,burst));
          vec3 p=mid+spin(position-mid,axis,a)*size;
          p+=way*(gap*(.25+.5*seed)+out_*(2.2+6.5*fract(seed*7.3)));
          p.y-=burst*burst*1.6;
          n=normalize(normalMatrix*spin(normal,axis,a)); edge=corner; luck=seed;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          sheen=gl_Position.x*3.+gl_Position.y*2.;
        }`,
      fragmentShader:`varying vec3 n,edge; varying float luck,sheen; uniform float clock,gap,burst,hurt;
        void main(){
          vec3 m=normalize(n); if(m.z<0.) m=-m;
          float f=dot(m,normalize(vec3(-.5,.7,.52)));
          ${tint}
          float rim=min(edge.x,min(edge.y,edge.z));
          color=mix(vec3(.04,.03,.1),color,smoothstep(.02,.035,rim));
          gl_FragColor=vec4(mix(color,vec3(1.),hurt*.75),mix(1.,${alpha.toFixed(2)},smoothstep(.02,.035,rim)));
        }`
    }));
    mesh.frustumCulled=false;
    root.add(mesh);
    return mesh;
  }
  // A crown of crystal blades around a single eye.
  function prism(root) {
    function crystal(cuts,sides,twist,flat=1){
      const vertices=[];
      const corner=(row,i)=>{
        const [r,y]=cuts[row], angle=(i+row*twist)*tau/sides;
        return [r*Math.cos(angle),y,r*Math.sin(angle)*flat];
      };
      for(let j=0;j<cuts.length-1;j++) for(let i=0;i<sides;i++){
        const a=corner(j,i),b=corner(j,i+1),c=corner(j+1,i),d=corner(j+1,i+1);
        if(j) vertices.push(...a,...c,...b);
        if(j<cuts.length-2) vertices.push(...b,...c,...d);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      geo.computeVertexNormals();
      return geo;
    }
    const live={clock:{value:0},heat:{value:0},hurt:{value:0}};
    const facets=tone=>new T.ShaderMaterial({
      uniforms:{...live,tone:{value:new T.Color(tone)}},
      vertexShader:`varying vec3 n,p; varying float sheen;
        void main(){
          n=normalize(normalMatrix*normal); p=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          sheen=gl_Position.x*3.+gl_Position.y*2.;
        }`,
      fragmentShader:`varying vec3 n,p; varying float sheen; uniform float clock,heat,hurt; uniform vec3 tone;
        void main(){
          float f=dot(normalize(n),normalize(vec3(-.5,.7,.52)))+.12*sin(p.y*5.+n.x*4.);
          vec3 color=mix(vec3(.09,.04,.26),vec3(.26,.1,.72),step(-.1,f));
          color=mix(color,vec3(.03,.62,1.),step(.42,f));
          color=mix(color,vec3(.75,1.,1.),step(.8,f));
          color*=tone;
          color+=vec3(1.,.2,.62)*heat*exp(-3.*abs(p.y));
          float glint=fract(sheen*.35-clock*.32);
          color+=vec3(.45,.5,.5)*tone*step(.93,glint);
          gl_FragColor=vec4(mix(color,vec3(1.),hurt*.75),1.);
        }`
    });
    const outline=new T.ShaderMaterial({
      side:1, // THREE.BackSide
      vertexShader:`void main(){
          vec3 out_=normalize(position-vec3(0.,.35,0.)+vec3(1e-4));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position+out_*.035,1.);
        }`,
      fragmentShader:`void main(){gl_FragColor=vec4(.04,.03,.1,1.);}`
    });
    const near=facets(0xffffff), far=facets(0xb06ae0);
    const blade=crystal([[0,-.1],[.17,.16],[.11,.62],[0,1.2]],4,.35,.7);
    const heart=crystal([[0,-.8],[.52,-.52],[.76,0],[.52,.52],[0,.8]],8,.5);
    function gem(parent,geo,material){
      const g=node(parent);
      g.add(new T.Mesh(geo,material),new T.Mesh(geo,outline));
      return g;
    }
    const halo=new T.Mesh(new T.PlaneGeometry(5.6,5.6),new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:live,
      vertexShader:`varying vec2 p;
        void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p; uniform float clock,heat;
        void main(){
          float r=length(p), rays=.5+.5*sin(atan(p.y,p.x)*14.+clock*.7);
          float glow=pow(max(0.,1.-r),2.2)*(.75+.35*rays+heat*.6);
          gl_FragColor=vec4(mix(vec3(.3,.1,1.),vec3(.95,.25,.85),heat),min(1.,glow));
        }`
    }));
    halo.position.z=-1.6;
    root.add(halo);
    const core=gem(root,heart,near);
    // The heart in pieces: every facet becomes a chunk that meets the others at the centre.
    const broken={gap:{value:0},burst:{value:0},...live};
    const pieces=shards(root,heart,broken,`vec3 color=mix(vec3(.26,.1,.72),vec3(.03,.62,1.),step(.3,f));
      color=mix(color,vec3(.75,1.,1.),step(.75,f));
      // Each tumbling chunk flashes a colour of its own.
      vec3 hue=clamp(abs(mod(luck*6.+burst*2.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);
      color=mix(color,mix(hue,vec3(1.),.25),burst>0. ? step(.55,fract(sheen*.2+luck*3.+clock*.6)) : 0.);`);
    const ember=new T.Mesh(heart,new T.MeshBasicMaterial({color:0xffffff}));
    root.add(ember);
    // Seven beams, red to violet. After the blast they fan out into a full wheel.
    const beams=[0xff2948,0xff8a1c,0xffe03a,0x25f08a,0x1cc8ff,0x4a62ff,0xb14dff].map((color,i)=>{
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute([0,0,0,-.5,1,0,.5,1,0],3));
      const uniforms={color:{value:new T.Color(color)},fade:{value:0},clock:live.clock};
      const mesh=new T.Mesh(geo,new T.ShaderMaterial({
        side:T.DoubleSide,transparent:true,depthWrite:false,uniforms,
        vertexShader:`varying vec2 p; void main(){p=vec2(position.x,position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 p; uniform vec3 color; uniform float fade,clock;
          void main(){
            float x=abs(p.x/max(p.y,1e-4))*2.;
            float dart=step(.86,fract(p.y*2.4-clock*2.8))*step(x,.55);
            vec3 c=mix(color,vec3(1.),max(.8*exp(-p.y*11.),.6*dart));
            c=mix(vec3(.04,.03,.1),c,1.-smoothstep(.86,.93,x));
            gl_FragColor=vec4(c,.92*fade*(1.-smoothstep(.6,1.,p.y)));
          }`
      }));
      mesh.frustumCulled=false;
      mesh.renderOrder=1;
      mesh.position.z=-.9;
      root.add(mesh);
      return {mesh,uniforms,angle:[.5,3.6,1.9,5.2,.0,2.7,4.4][i]};
    });
    const lens={open:{value:0},look:{value:null},...live};
    lens.look.value=halo.position.clone().set(0,0,0);
    const eye=new T.Mesh(new T.PlaneGeometry(1.72,1.72),new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:lens,
      vertexShader:`varying vec2 p;
        void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p; uniform float open,heat; uniform vec3 look;
        void main(){
          float arch=1.-p.x*p.x/.81;
          float top=min(.6*arch,.1+.42*abs(p.x))*open, low=.5*arch*open;
          float d=arch<0.?1.:max(p.y-top,-p.y-low);
          float ink=1.-smoothstep(.07,.085,d);
          vec2 q=p-look.xy;
          float r=length(q);
          vec3 color=mix(vec3(.5,.04,.42),vec3(.13,.03,.26),smoothstep(.3,.62,r));
          color=mix(vec3(1.,.1,.42),color,smoothstep(.355,.37,r));
          color=mix(mix(vec3(1.,.86,.25),vec3(1.),heat),color,smoothstep(.235,.25,r));
          float slit=.075*(1.-q.y*q.y/.13)*(1.+heat);
          color=mix(color,vec3(.04,.02,.1),(1.-smoothstep(slit-.01,slit+.01,abs(q.x)))*step(q.y*q.y,.13));
          color+=vec3(.5,.95,1.)*smoothstep(-.05,-.035,d);
          color=mix(color,vec3(.04,.03,.1),smoothstep(-.012,.0,d));
          gl_FragColor=vec4(color,ink);
        }`
    }));
    eye.position.z=1.6;
    eye.renderOrder=2;
    root.add(eye);
    // Every other front blade is a long spike. Shorter ones fill the gaps behind.
    const blades=Array.from({length:16},(_,i)=>{
      const front=i%2===0, spoke=node(root);
      const g=gem(spoke,blade,front?near:far);
      return {g,spoke,front,i,angle:i*tau/16,long:(i%4===0?1.62:front?.86:1.02)+.16*Math.sin(i*2.4)};
    });
    const dust=Array.from({length:12},()=>gem(root,blade,near));
    let cracked=null;
    const animate=({a,t,fight,shatter=0,w,h})=>{
      const u=fight?.ray?.u ?? 0;
      const heat=fight && !shatter ? smooth(u/.18)*(1-smooth((u-.3)/.2)) : 0;
      const flare=fight ? smooth((u-.18)/.06)*(1-smooth((u-.3)/.4)) : 0;
      live.clock.value=t;
      live.heat.value=heat;
      live.hurt.value=fight?.hit || 0;
      if(!fight?.finisher) cracked=null;
      else cracked??=t;
      const lost=cracked===null ? 0 : Math.min(1,(t-cracked)/1.1);
      const grown=smooth((a-.06)/.2), end=fight?.death;
      const dying=end ? end.t : 0, suck=end ? smooth((dying-end.IMPLODE)/.24) : 0;
      // Each beam jolts the cracks a little wider.
      const pushed=end ? Math.min(7,Math.max(0,(dying-end.BEAM)/end.EVERY+1)) : 0;
      const gap=pushed ? (.05+.045*(Math.floor(pushed)+smooth((pushed%1)*4)))*(1-suck) : 0;
      const tremble=pushed ? .025*pushed/7*(1-suck) : 0;
      const beat=grown*(1+.05*Math.sin(t*3)+.1*heat)*(1-.86*suck)*(1+.6*tremble*Math.sin(t*90));
      core.visible=!end;
      core.scale.setScalar(Math.max(.001,beat));
      core.rotation.set(.2*Math.sin(t*.8),t*.5,0);
      pieces.visible=ember.visible=!!end;
      if(end){
        pieces.scale.setScalar(shatter ? 1 : Math.max(.001,beat));
        pieces.rotation.copy(core.rotation);
        pieces.position.set(tremble*Math.sin(t*83),tremble*Math.cos(t*71),0);
        broken.gap.value=gap;
        broken.burst.value=shatter;
        ember.rotation.copy(core.rotation);
        ember.position.copy(pieces.position);
        ember.scale.setScalar(Math.max(.001,shatter ? 1.9*(1-smooth(shatter/.16)) : beat*(.72+.5*gap+suck*.45)));
      }
      beams.forEach(({mesh,uniforms,angle},i)=>{
        const age=end ? dying-end.BEAM-i*end.EVERY : -1, on=smooth(age/.09)*(1-suck);
        mesh.visible=shatter ? shatter<.75 : on>.002;
        if(!mesh.visible) return;
        const wheel=smooth(shatter/.2), reach=1.25*Math.hypot(w,h)/root.scale.x;
        // Kicks open, then narrows and sweeps slowly round the room.
        const wide=shatter ? mix(.1,tau/7*1.03,wheel) : (.17+.2*Math.exp(-age*9)+.02*Math.sin(t*31+i*2))*on;
        mesh.rotation.z=shatter ? i*tau/7+shatter*1.5 : angle+age*(i%2?.42:-.42);
        const long=reach*(shatter ? smooth(shatter/.14+.15) : smooth(age/.12)*(1-suck));
        mesh.scale.set(2*Math.tan(Math.min(wide,2.4)/2)*long,long,1);
        uniforms.fade.value=shatter ? 1-smooth((shatter-.16)/.56) : 1;
      });
      halo.scale.setScalar(Math.max(.001,grown*(1+.25*flare+.5*pushed/7)*(1-.8*suck)*(1-smooth(shatter/.5))+1.5*Math.sin(Math.PI*Math.min(1,shatter*2))));
      const blink=1-Math.max(0,1-Math.abs((t%3.4)-1.7)*9);
      lens.open.value=fight ? smooth(fight.t/.22)*blink*(1-.8*fight.hit)*(1-.2*heat) : 0;
      if(fight) lens.look.value.set(
        Math.max(-.3,Math.min(.3,(fight.x-fight.boss.x)/innerWidth*.9)),-.13+.03*Math.sin(t*2),0);
      if(end){
        // Stares wide, darts about, then squeezes shut before it goes.
        lens.open.value=1.35*(1-smooth((dying-end.IMPLODE+.12)/.12));
        lens.look.value.set(.2*Math.sin(Math.floor(dying*11)*2.4),.12*Math.cos(Math.floor(dying*11)*3.7),0);
      }
      eye.scale.setScalar(Math.max(.001,shatter ? 0 : beat*(1+.12*heat)));
      for(const {g,spoke,front,i,angle,long} of blades){
        const x=Math.max(0,Math.min(1,(a-.12-i*.023)/.17)), landed=x*x*x;
        const breaks=i%5===1 ? lost : 0;
        const away=shatter ? 0 : breaks;
        // The blades wind up as the light escapes, get dragged in, then leave as spears.
        const wind=pushed*pushed*.035+suck*2.2, spear=1-Math.pow(1-shatter,2.2);
        spoke.rotation.z=angle+(front?1:-1)*(t*.16+wind)+(1-landed)*1.7+away*(i%2?.7:-.7);
        g.position.set(0,(.5+(1-landed)*9-.13*heat+.26*flare+gap*1.6*(1+.5*Math.sin(t*47+i*3)))*(1-.8*suck)
          +away*(2.4+1.3*Math.sin(i*7))+spear*(8.5+2.5*Math.sin(i*5)),front?.1:-.5);
        g.rotation.set(front?.22:-.1,.5*Math.sin(t*.9+i*2)+away*9+shatter*14,(front?-.2:.2)*(1-shatter)+away*4*Math.sin(i*3));
        const s=Math.max(.001,x>0 && !(breaks>=1) ? (1-away)*(1-.75*suck*(1-Math.min(1,shatter*9)))*(1-smooth((shatter-.55)/.45)) : 0);
        g.scale.set(s,s*long*(1+1.1*Math.sin(Math.PI*Math.min(1,shatter*1.4))),s);
      }
      dust.forEach((g,i)=>{
        const angle=i*tau/12-t*(.35+.05*(i%3))-pushed*.25, r=(1.95+.22*Math.sin(i*5+t))*(1-.9*suck)+shatter*6;
        g.position.set(Math.cos(angle)*r,Math.sin(angle)*r*.8,.6*Math.sin(angle*2+i));
        g.rotation.set(t+i,t*1.4,angle);
        g.scale.setScalar(Math.max(.001,(.1+.07*Math.sin(i*4))*smooth((a-.4)/.25)*(1-shatter)));
      });
    };
    return Object.assign(animate,{falls:true});
  }
  // A manta with a scorpion's tail.
  function manta(root){
    const live={clock:{value:0},heat:{value:0},hurt:{value:0},torn:{value:0},flap:{value:1},limp:{value:0},xray:{value:0},burn:{value:0},charge:{value:2},seen:{value:1}};
    // Hidden, it is a ripple in the sky that the stars show through. A charge starts at the sting
    // and burns the camouflage off from the tail to the head and out along the wings.
    const VEIL=`uniform float charge,seen;
      vec4 veil(vec4 color,vec2 at){
        float far=(at.y+1.56)/3.6*.42+abs(at.x)/3.62*.62;
        far+=.022*sin(at.x*23.+at.y*9.)+.016*sin(at.y*41.-at.x*13.);
        if(far<charge-.10) return color;
        if(far<charge) return vec4(far<charge-.045 ? vec3(.36,.90,1.) : vec3(1.),1.);
        float ripple=.5+.5*sin(at.y*5.-abs(at.x)*3.+charge*2.);
        float show=(.26+.16*step(.72,ripple))*seen;
        return vec4((vec3(.24,.20,.62)+color.rgb*.10)*show,show);
      }`;
    const skin={uniforms:{charge:live.charge,seen:live.seen},head:VEIL,last:'gl_FragColor=veil(gl_FragColor,own.xz);'};
    const body=node(root);
    const wings=new T.Mesh(new T.PlaneGeometry(2,1,64,12),new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:live,
      vertexShader:`varying vec2 q,at; varying vec3 v; uniform float clock,flap,limp;
        void main(){
          q=vec2(position.x,position.y+.5);
          float s=abs(q.x);
          // A broad leading plane folds into a swept, flexible trailing edge.
          float lead=1.44-2.34*s-.18*sin(3.1416*s);
          float trail=-1.56+.66*s+.34*sin(3.1416*s);
          float fold=min(q.y*3.,(1.-q.y)*1.5);
          float beat=clock*1.95-2.25*s-.65*q.y;
          float lift=flap*(.62*sin(beat)+.14*sin(beat*2.));
          vec3 p=vec3(3.62*q.x,.34*fold*(1.-s),mix(lead,trail,q.y));
          p.y+=s*s*(.12+lift-1.5*limp);
          p.x*=1.-.055*s*lift*lift;
          at=p.xz;
          vec4 eye=modelViewMatrix*vec4(p,1.);
          v=eye.xyz; gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:SHADE+VEIL+`varying vec2 q,at; varying vec3 v; uniform float heat,hurt,torn,xray,burn,clock;
        float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
        float noise(vec2 p){
          vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
        }
        void main(){
          float s=abs(q.x), c=q.y;
          // Fire eats in from the tips and the trailing edge.
          float left=.55*(1.-c)+.75*(1.-s)+.5*noise(q*vec2(9.,6.))-burn*1.15;
          if(burn>0. && left<0.) discard;
          // Ragged bites out of the trailing edge.
          float bite=.55+.3*abs(fract(q.x*5.3+.2)-.5)*2.+.2*step(q.x,.1);
          if(torn>.5 && s>.3 && c>bite) discard;
          vec3 n=normalize(cross(dFdx(v),dFdy(v))); if(n.z<0.) n=-n;
          // Hot along the leading edge, crimson behind, with darker plates and a scalloped violet hem.
          float plate=step(.5,hash(vec2(floor(s*9.+c*1.4),floor(c*3.))));
          vec3 paint=mix(vec3(1.,.40,.10),vec3(1.,.50,.16),plate);
          paint=mix(paint,mix(vec3(.90,.15,.24),vec3(.80,.10,.26),plate),step(.333,c));
          float hem=.80+.07*abs(sin(s*19.));
          paint=mix(paint,vec3(.42,.14,.56),step(hem,c));
          paint=mix(paint,vec3(1.,.66,.22),step(hem-.035,c)*step(c,hem)+step(.29,c)*step(c,.333));
          vec3 color=shade(paint,dot(n,vec3(.48,.64,.60))*.5+.5);
          vec3 glow=mix(vec3(1.,.74,.24),vec3(.66,1.,1.),heat);
          color=mix(color,glow,step(c,.042));
          // Five tapered slashes on each side of the fold.
          float h=(c-.333)/.4;
          float stripe=abs(fract((s-.18-.074*h)*11.)-.5);
          float gill=step(0.,h)*step(h,1.)*step(stripe,.18*(1.-h))*step(.18,s-.074*h)*step(s-.074*h,.634);
          color=mix(color,mix(vec3(1.,.91,.69),glow,heat),gill);
          color=mix(color,glow,heat*.85*step(abs(c-.333),.019));
          float rim=min(min(c,1.-c)*(1.15-s),(1.-s)*.7);
          if(torn>.5 && s>.3) rim=min(rim,(bite-c)*.7);
          color=mix(vec3(.04,.043,.11),color,smoothstep(.022,.03,rim));
          color=mix(color,vec3(.09,.06,.12),burn*.75);
          if(burn>0.) color=mix(mix(vec3(1.,.95,.5),vec3(1.,.36,.06),smoothstep(.0,.07,left)),color,smoothstep(.07,.13,left+.03*sin(clock*24.+q.x*30.)));
          if(xray>.5){
            // Long finger bones fan out from each shoulder, with a knuckle partway along.
            float fan=atan(c-.1,s*.8+.05)*2.9+.5, at=length(vec2((c-.1)*.9,s));
            float bone=step(abs(fract(fan)-.5)*at,.034+.035*exp(-pow((at-.42)*20.,2.))+.035*exp(-pow((at-.72)*20.,2.)));
            bone*=step(.1,at)*step(at,.97);
            bone=max(bone,max(step(abs(c-.085),.045+.04*step(abs(s-.45),.025)),step(s,.03)));
            color=mix(vec3(.03,.05,.2),vec3(.93,1.,1.),bone);
            color=mix(vec3(.35,.95,1.),color,smoothstep(.02,.035,rim));
          }
          gl_FragColor=veil(vec4(mix(color,vec3(1.),hurt*.7),1.),at);
        }`
    }));
    wings.frustumCulled=false;
    body.add(wings);
    // Armour rides on top of the wings: plates down the back, a wedge of a head and two horns.
    // Each piece sits on a glowing seam, which sits on its ink outline.
    const under=color=>new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:live,
      vertexShader:'varying vec2 at; void main(){at=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:VEIL+`varying vec2 at; uniform float heat,hurt; void main(){gl_FragColor=veil(vec4(${color},1.),at);}`
    });
    const ink=under('vec3(.04,.043,.11)'), seam=under('mix(mix(vec3(1.,.62,.14),vec3(.62,1.,1.),heat),vec3(1.),hurt*.7)');
    const surface=(half,triangles,material)=>{
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(triangles.flat(2),3));
      const mesh=new T.Mesh(geo,material);
      half.add(mesh);
      return mesh;
    };
    // Fans a rim of points up to a crest. Rims that start and end at x=0 close along the spine.
    const armour=(half,rim,crest,coat,glow=.035,line=.05)=>{
      const open=rim[0][0]===0, loop=open ? rim.length-1 : rim.length;
      const cx=open ? 0 : rim.reduce((n,p)=>n+p[0],0)/rim.length, cz=rim.reduce((n,p)=>n+p[2],0)/rim.length;
      const grown=(by,drop)=>rim.map(([x,y,z])=>{
        const dx=x-cx, dz=z-cz, d=Math.hypot(dx,dz)||1;
        return [x+dx/d*by,y-drop,z+dz/d*by];
      });
      const fan=(points,to)=>Array.from({length:loop},(_,i)=>{
        const p=points[i], q=points[(i+1)%rim.length], m=to(i), n=to((i+1)%rim.length);
        return m===n ? [[p,q,m]] : [[p,q,m],[q,n,m]];
      }).flat();
      const flat=points=>fan(points,()=>[cx,points[0][1],cz]);
      surface(half,flat(grown(glow+line,.03)),ink);
      if(glow) surface(half,flat(grown(glow,.015)),seam);
      const near=i=>crest.length===1 ? crest[0] : crest[Math.min(crest.length-1,Math.floor(i/rim.length*crest.length))];
      comic(surface(half,fan(rim,near),ink),coat,0,skin);
    };
    const eyes=[];
    for(const side of [-1,1]){
      const half=node(body);
      half.scale.x=side;
      const plate=(lip,wide)=>`paint=mix(vec3(.27,.15,.60),vec3(.43,.27,.88),step(${lip},own.z+own.x*.45));
        paint=mix(paint,vec3(.94,.28,.36),step(own.x,${wide}));`;
      armour(half,[[0,.24,-.78],[.27,.2,-1.0],[.12,.13,-1.36],[0,.12,-1.5]],[[0,.38,-1.02]],plate('-.98','.035'));
      armour(half,[[0,.36,-.34],[.52,.32,-.66],[.24,.27,-.93],[0,.27,-1.04]],[[0,.56,-.62]],plate('-.55','.045'));
      armour(half,[[0,.44,.26],[.80,.34,-.2],[.40,.37,-.46],[0,.39,-.6]],[[0,.72,-.12]],plate('-.05','.055'));
      armour(half,[[.2,.1,1.16],[.5,.15,1.0],[.76,.1,1.36],[.75,.06,1.76],[.4,.03,2.16],[.52,.06,1.62]],[[.62,.26,1.44]],
        `paint=mix(vec3(.36,.21,.76),vec3(1.,.90,.68),step(1.72,own.z));
        paint=mix(paint,vec3(.94,.28,.36),step(1.62,own.z)*step(own.z,1.72));`,0);
      const brow=[0,.54,.86], jaw=[.33,.16,1.36], temple=[.74,.42,.3];
      armour(half,[[0,.12,1.56],jaw,temple,[.33,.5,.16],[0,.54,.02]],[brow,[0,.86,.3]],
        `paint=mix(vec3(.26,.14,.58),vec3(.43,.27,.88),step(own.z,.70-own.x*.5));
        paint=mix(paint,vec3(.17,.09,.38),step(1.06,own.z-own.x*.35));
        paint=mix(paint,vec3(.94,.28,.36),step(own.x,.085*(.92-own.z)));`);
      // The eye is cut into the cheek. Its corners are given as they look from the front.
      const flat=([x,y,z])=>[x,.68*y-.73*z];
      const [A,B,C]=[jaw,temple,brow].map(flat), area=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1]);
      const cheek=(x,y)=>{
        const m=((x-A[0])*(C[1]-A[1])-(C[0]-A[0])*(y-A[1]))/area, n=((B[0]-A[0])*(y-A[1])-(x-A[0])*(B[1]-A[1]))/area;
        return jaw.map((v,i)=>v+m*(temple[i]-v)+n*(brow[i]-v)+(i===1 ? .03 : 0));
      };
      const cut=new T.BufferGeometry();
      cut.setAttribute('position',new T.Float32BufferAttribute([[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([u,v])=>
        cheek(.335+.225*u*.80-.125*v*.60,-.42+.225*u*.60+.125*v*.80)),3));
      cut.setAttribute('spot',new T.Float32BufferAttribute([-1,-1,1,-1,1,1,-1,1],2));
      cut.setIndex([0,1,2,0,2,3]);
      const eye=new T.Mesh(cut,new T.ShaderMaterial({
        side:T.DoubleSide,
        uniforms:{heat:live.heat,hurt:live.hurt,look:{value:0},open:{value:1},scar:{value:0},dead:{value:0}},
        vertexShader:'attribute vec2 spot; varying vec2 q; void main(){q=spot; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:`varying vec2 q; uniform float heat,hurt,look,open,scar,dead;
          void main(){
            // A blade: straight along the top, deepest near the nose, drawn out to a point.
            float x=q.x, top=.42, low=x<-.45 ? mix(.42,-.52,(x+.92)/.47) : mix(-.52,.42,(x+.45)/1.37);
            low=mix(.30,low,open);
            float inside=min(top-q.y,q.y-low);
            if(inside<-.30 || open<.03) discard;
            vec3 color=vec3(.04,.043,.11);
            if(inside>0. && dead<.5){
              // The hot spot slides along the cut to follow the ship.
              float off=abs(x-(-.22+.42*look));
              color=off<.22 ? vec3(1.,.98,.80) : off<.52 ? vec3(1.,.80,.20) : vec3(1.,.45,.08);
              color=mix(color,off<.5 ? vec3(1.) : vec3(.50,.96,1.),step(.45,heat));
              if(scar>.5 && abs(x+.12+.4*q.y)<.075) color=vec3(.04,.043,.11);
            }
            gl_FragColor=vec4(mix(color,vec3(1.),hurt*.7),1.);
          }`
      }));
      half.add(eye);
      eyes.push({side,...eye.material.uniforms});
    }
    const spot=()=>root.position.clone().set(0,0,0);
    const base=spot(), one=spot(), two=spot(), tip=spot(), at=spot(), last=spot();
    // The tail is one whip along a curve, so it can coil over the wing and reach the ship.
    const whip=new T.Mesh(new T.PlaneGeometry(2,1,2,56),new T.ShaderMaterial({
      side:T.DoubleSide,
      uniforms:{clock:live.clock,heat:live.heat,hurt:live.hurt,charge:live.charge,seen:live.seen,a:{value:base},b:{value:one},c:{value:two},d:{value:tip}},
      vertexShader:`varying vec2 q; varying float along; uniform vec3 a,b,c,d;
        void main(){
          float k=position.y+.5, j=1.-k;
          vec3 p=a*j*j*j+b*3.*j*j*k+c*3.*j*k*k+d*k*k*k;
          vec3 way=(b-a)*j*j+(c-b)*2.*j*k+(d-c)*k*k;
          vec2 across=normalize(vec2(-way.y,way.x)+vec2(1e-5,0.));
          q=vec2(position.x,k); along=k*(length(b-a)+length(c-b)+length(d-c));
          p.xy+=across*position.x*mix(.155,.055,pow(k,.8));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:VEIL+`varying vec2 q; varying float along; uniform float clock,heat,hurt;
        void main(){
          float x=q.x, k=q.y;
          // Dark articulated plates with a charge moving down the spine.
          vec3 color=mix(vec3(.20,.12,.46),vec3(.42,.28,.82),step(0.,x));
          float joint=fract(k*18.);
          float pulse=smoothstep(.45,1.,fract(along*.45-clock*(1.+heat)));
          vec3 glow=mix(vec3(1.,.68,.17),vec3(.65,1.,1.),heat);
          color=mix(color,glow,step(.67,fract(k*6.))*(.7+.3*pulse));
          color=mix(color,glow,heat*step(abs(x),.23));
          color*=.4+.6*step(.09,joint);
          color=mix(vec3(.04,.03,.1),color,step(abs(x),mix(.84,.7,k)));
          gl_FragColor=veil(vec4(mix(color,vec3(1.),hurt*.7),1.),vec2(0.,-1.56-4.6*k));
        }`
    }));
    whip.frustumCulled=false;
    root.add(whip);
    const sting=new T.Mesh(new T.PlaneGeometry(1,1.6),new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:live,
      vertexShader:`varying vec2 q;
        void main(){ q=position.xy+vec2(0.,.5); gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy+vec2(0.,.5),0.,1.); }`,
      fragmentShader:VEIL+`varying vec2 q; uniform float heat,hurt;
        void main(){
          float x=abs(q.x), y=q.y;
          float width=min(.088+.55*y,.29*(1.25-y));
          if(x>width) discard;
          vec3 color=mix(vec3(.24,.15,.54),vec3(.52,.36,.94),step(0.,q.x));
          vec3 glow=mix(vec3(1.,.71,.19),vec3(.73,1.,1.),heat);
          color=mix(color,glow,step(width-.035,x));
          color=mix(color,glow,step(x,.035)*heat);
          gl_FragColor=veil(vec4(mix(color,vec3(1.),hurt*.7),1.),vec2(0.,-6.3));
        }`
    }));
    root.add(sting);
    // Flames left along the fall. They turn from yellow to smoke as they age.
    const FALL=1/.75, LIFE=.5;
    const puff=new T.BufferGeometry();
    puff.setAttribute('position',new T.Float32BufferAttribute([1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],3));
    puff.setIndex([0,2,4,2,1,4,1,3,4,3,0,4,2,0,5,1,2,5,3,1,5,0,3,5]);
    const heatOf=[0xfff3a0,0xffc02e,0xff7a1c,0xe03a22,0x5a4a66,0x3b3350].map(color=>new T.MeshBasicMaterial({color}));
    const static1=new T.MeshBasicMaterial({color:0x5ce6ff}), static2=new T.MeshBasicMaterial({color:0xffffff});
    const puffs=Array.from({length:46},()=>{
      const m=new T.Mesh(puff,heatOf[0]);
      m.frustumCulled=false;
      root.add(m);
      return m;
    });
    // Climbs for a moment, then dives past the ship on its open side.
    function path(k,w,h,out){
      const {x,y,s,side,ship}=resting;
      out.set(mix(x,ship+side*w*.24,smooth(k/.62))+Math.sin(k*9)*w*.07*side*(1-k),
        y+h*(.34*Math.sin(Math.min(1,k/.5)*Math.PI*.62)-3.3*k*k*k-.35*k),0);
      return s*(1+2.6*Math.pow(k,1.7));
    }
    // Glides in unseen, opens its eyes, finds the ship, then drops the disguise and lunges.
    const curve=keys=>a=>{
      const n=keys.length, slope=i=>i<1 || i>n-2 ? 0 : (keys[i+1][1]-keys[i-1][1])/(keys[i+1][0]-keys[i-1][0]);
      let i=0;
      while(i<n-2 && a>keys[i+1][0]) i++;
      const [from,v]=keys[i], [to,next]=keys[i+1], d=to-from, k=Math.max(0,Math.min(1,(a-from)/d));
      return v*(1+2*k)*(1-k)*(1-k)+d*slope(i)*k*(1-k)*(1-k)+next*k*k*(3-2*k)+d*slope(i+1)*k*k*(k-1);
    };
    const WAKE=.17, SPARK=.29, LUNGE=.455;
    const leapX=curve([[0,-.62],[.09,-.2],[WAKE,-.03],[.24,0],[.6,0]]);
    const leapY=curve([[0,.30],[WAKE,.15],[SPARK,.12],[.42,.15],[LUNGE,-.02],[.52,.1],[.6,.075]]);
    const leapSize=curve([[0,.75],[WAKE,.5],[SPARK,.42],[.42,.3],[LUNGE,1.05],[.52,.12],[.6,0]]);
    const leap=(a,w,h,u,out)=>{
      out.set(w*leapX(a),h*leapY(a),0);
      return u*.119*Math.exp(leapSize(a));
    };
    let lean=1, gaze=0, before=0, resting=null;
    const animate=({a,t,fight,shatter=0,pose,w,h,u})=>{
      const dt=Math.min(.05,Math.max(0,t-before)); before=t;
      if(shatter){
        const ship=fight.x-w/2;
        resting ||= {x:root.position.x,y:root.position.y,s:root.scale.x,ship,side:ship>0?-1:1};
        root.scale.setScalar(path(shatter,w,h,root.position));
        root.position.z=mix(-1450,1100,smooth(shatter/.4));
      } else resting=null;
      const arriving=!fight && a<.6;
      if(arriving){
        root.scale.setScalar(leap(a,w,h,u,root.position));
        root.position.z=-1450;
      }
      const flare=arriving ? smooth((a-LUNGE+.03)/.03)*(1-smooth((a-.5)/.08)) : 0;
      const spark=arriving ? smooth((a-SPARK)/.02)*(1-smooth((a-.5)/.06)) : 0;
      live.charge.value=arriving ? mix(-.62,1.25,Math.max(0,Math.min(1,(a-SPARK)/.13))) : 2;
      live.seen.value=smooth(a/.08);
      const u1=fight?.whip?.u ?? 0, side=fight?.whip?.side ?? 1;
      const end=fight?.death, dying=end ? end.t : 0;
      const stuck=end ? smooth((dying-end.STAB+.07)/.07) : 0, limp=end ? smooth((dying-end.LIMP)/.22) : 0;
      const zap=stuck*(1-limp);
      const coil=end ? 1-stuck : fight ? smooth(u1/.2)*(1-smooth((u1-.25)/.06)) : 0;
      const stab=end ? 0 : fight ? smooth((u1-.25)/.07)*(1-smooth((u1-.62)/.2)) : 0;
      lean+=(side-lean)*Math.min(1,dt*7);
      live.clock.value=t;
      live.heat.value=Math.max(coil,stab*(.6+.4*Math.sin(t*26)),zap,spark)*(1-limp);
      live.hurt.value=fight?.hit || 0;
      live.torn.value=fight?.finisher || shatter ? 1 : 0;
      live.flap.value=end ? mix(1+.5*zap,.18,limp) : 1+.7*flare;
      live.limp.value=limp*(1-.6*shatter);
      // Three long flashes rather than a flicker.
      live.xray.value=stuck===1 && limp===0 && (dying-end.STAB)%.27<.13 ? 1 : 0;
      live.burn.value=.34*limp+.5*shatter;
      // It wakes as it turns to face the ship, then never looks away.
      const prey=fight ? Math.max(-1,Math.min(1,(fight.x-fight.boss.x)/(w*.3))) : arriving && a<.275 ? (a<.2 ? 0 : a<.235 ? -1 : 1) : Math.max(-1,Math.min(1,(pose.x-w/2-root.position.x)/(w*.3)));
      gaze+=(prey-gaze)*Math.min(1,dt*9);
      const wake=smooth((a-WAKE)/.02);
      for(const eye of eyes){
        const hurtEye=live.torn.value && eye.side<0;
        eye.look.value=gaze*eye.side;
        eye.open.value=wake*(1-.35*coil)*(hurtEye ? .5 : 1);
        eye.scar.value=hurtEye ? 1 : 0;
        eye.dead.value=limp>.5 ? 1 : 0;
      }
      root.rotation.set(0,0,(arriving ? .22*(1-smooth(a/WAKE))+.02*spark*(1-flare)*Math.sin(t*83) : 0)+.1*Math.sin(t*1.2)*smooth((a-.5)/.1)+zap*.09*Math.sin(t*79)+(shatter ? resting.side*(13*shatter*shatter+2*shatter) : 0));
      root.position.x+=zap*root.scale.x*.07*Math.sin(t*97);
      root.position.y-=limp*(1-Math.min(1,shatter*8))*root.scale.x*.3;
      body.rotation.set(.82-.12*coil+.1*stab+.5*zap+.3*limp-.6*flare+shatter*2.4,0,shatter*3.5);
      // Follow the actual end of the ridge throughout the turn and pitch.
      base.set(0,.12,-1.43).applyQuaternion(body.quaternion);
      const sway=Math.sin(t*2.4), reach=root.scale.x;
      const curl=end ? smooth(dying/.16) : smooth((a-.44)/.13)*smooth(u1/.2)*(1-smooth((u1-.75)/.19));
      one.copy(base).multiplyScalar(1.52);
      two.copy(base).multiplyScalar(2.03);
      tip.copy(base).multiplyScalar(2.48);
      two.x+=.32*sway;
      tip.x+=.64*Math.sin(t*2.4-.85);
      one.lerp(last.set(lean*.28,2.45,-.5),curl);
      two.lerp(last.set(lean*2.48,2.48,1.5),curl);
      tip.lerp(last.set(lean*2.55,1.47,2.4),curl);
      const bladeScale=.48+.23*coil+.34*stab+.42*stuck;
      if(end){
        // Buries the sting in the middle of its own back.
        const angle=.42*lean;
        last.set(Math.sin(angle),Math.cos(angle),0);
        at.set(0,.42,-.15).applyQuaternion(body.quaternion).addScaledVector(last,1.02*bladeScale);
        at.z=1.7;
        tip.lerp(at,stuck);
        one.lerp(last.set(lean*2.3,2.3,-.5),stuck);
        two.lerp(last.set(Math.sin(angle),Math.cos(angle),0).multiplyScalar(2.1).add(at),stuck);
      } else if(fight){
        // Undo the bank and place the blade point, not its socket, on the ship.
        const roll=root.rotation.z, cos=Math.cos(roll), sin=Math.sin(roll);
        const dx=(fight.x-fight.boss.x)/reach, dy=(fight.boss.y-fight.y)/reach;
        const angle=.56*lean+roll;
        at.set(dx*cos+dy*sin,dy*cos-dx*sin,2.8);
        last.set(Math.sin(angle),Math.cos(angle),0);
        at.addScaledVector(last,1.25*bladeScale);
        tip.lerp(at,stab);
        // Swing around the wing and follow the final approach angle.
        one.lerp(last.set(lean*3.3,2,-.5),stab);
        two.lerp(last.multiplyScalar(2.5).add(at),stab);
      }
      sting.position.copy(tip);
      // Align the blade with the tangent at the end of the whip.
      sting.rotation.z=Math.atan2(two.x-tip.x,tip.y-two.y);
      sting.scale.setScalar(bladeScale);
      const now=dying+shatter*FALL, cos=Math.cos(root.rotation.z), sin=Math.sin(root.rotation.z);
      puffs.forEach((m,i)=>{
        const age=(((now-i*LIFE/puffs.length)%LIFE)+LIFE)%LIFE, born=now-age;
        if(arriving){
          // The last of the camouflage bursts off as it lunges.
          const f=(a-.42)/.13, turn=i*2.4, luck=.35+.65*Math.abs(Math.sin(i*12.9));
          m.visible=f>0 && f<1;
          if(!m.visible) return;
          const away=(1-(1-f)*(1-f))*4.4*luck;
          m.position.set(Math.cos(turn)*away,Math.sin(turn)*away*.6,-4);
          m.rotation.set(0,0,Math.atan2(Math.sin(turn)*.6,Math.cos(turn)));
          m.scale.set(.42*(1-f)*(.4+luck),.035*(1-f*.5),.035);
          m.material=i%3 ? static1 : static2;
          return;
        }
        m.visible=!!end && born>end.LIMP;
        if(!m.visible) return;
        const f=age/LIFE, luck=Math.sin(i*12.9898+Math.floor(born*7))*43758.5453%1, turn=i*2.4;
        const k=(born-dying)/FALL;
        const big=shatter && k>0 ? path(k,w,h,at) : (at.copy(root.position),root.scale.x);
        const dx=(at.x-root.position.x+Math.cos(turn)*big*.95*Math.abs(luck))/reach;
        const dy=(at.y-root.position.y+Math.sin(turn)*big*.3+big*1.5*f)/reach;
        m.position.set(dx*cos+dy*sin,dy*cos-dx*sin,-3+luck*.8);
        m.rotation.set(turn+f*3,turn*2+f*4,turn);
        m.scale.setScalar(Math.max(.001,big/reach*(.1+.25*Math.sin(Math.PI*Math.min(1,f*1.2+.15)))*(.7+.5*Math.abs(luck))));
        m.material=heatOf[Math.min(heatOf.length-1,Math.floor(f*heatOf.length))];
      });
    };
    // The lunge shoves the ship back.
    const hunt=(a,t,pose,w,h)=>{
      const gust=smooth((a-LUNGE+.02)/.02)*(1-smooth((a-.5)/.1));
      pose.x+=Math.sin(t*70)*w*.004*gust;
      pose.y+=h*.07*gust;
    };
    return Object.assign(animate,{falls:true,hunt});
  }
  function hourglass(root){
    const halves=[], bulbs=[], broken={gap:{value:0},burst:{value:0},clock:{value:0},hurt:{value:0}};
    // Dark at the edges and clear in the middle, with a hard streak of light.
    const pane=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{flare},vertexShader:LIFT,
      fragmentShader:PAINT+`void main(){
        vec3 n=normalize(cross(dFdx(at),dFdy(at))); n=n.z<0. ? -n : n;
        float turn=atan(own.z,own.x)/6.2831853+.5;
        float edge=step(n.z,.55), streak=band(fract(turn*24.),.12,.46)*step(.62,n.z)*step(n.x,-.12)*step(-.42,n.x)*band(own.y,-.45,.66);
        vec3 color=mix(vec3(.42,.22,.96),vec3(.24,.12,.62),edge);
        color=mix(color,vec3(.93,.88,1.),streak);
        gl_FragColor=vec4(mix(color,vec3(1.),flare*.6),mix(mix(.14,.72,edge),.8,streak));
      }`
    });
    for(const side of [-1,1]){
      const half=node(root);
      half.rotation.z=side===1?0:Math.PI;
      comic(cylinder(half,iron,0,1.82,0,1.44,1.31,.26,false,24),`
        paint=mix(vec3(.44,.28,.84),vec3(.34,.20,.72),step(.5,fract(turn*8.)));
        paint=mix(paint,vec3(.27,.16,.62),step(r,.98));
        paint=mix(paint,vec3(1.,.66,.22),band(r,.90,.99)+band(r,.34,.42));
        paint=mix(paint,vec3(.65,.50,.98),step(r,.34));`,.05);
      comic(ring(half,gold,1.4,1.85,.085),HOOP,.035);
      comic(ring(half,gold,1.24,1.64),'paint=vec3(1.,.42,.36);',.02);
      const glass=cylinder(half,white,0,.84,0,1.17,.08,1.68,false,24);
      glass.material=pane;
      const heap=comic(cylinder(half,gold,0,.45,0,.62,.045,.89,false,24),`
        paint=mix(vec3(1.,.62,.14),vec3(1.,.80,.30),step(.6,luck(floor(turn*24.)+floor(own.y*9.)*17.)));
        paint*=1.22;
        paint=mix(paint,vec3(1.,.92,.62),step(.44,own.y));`,.03);
      bulbs.push(glass,heap);
      halves.push({half,side});
    }
    const posts=Array.from({length:4},(_,i)=>{
      const post=node(root);
      post.rotation.y=i*tau/4;
      comic(cylinder(post,gold,1.25,0,0,.08,.08,3.55),'paint=mix(vec3(.93,.45,.14),vec3(1.,.70,.24),step(.5,fract(own.y*1.7+turn)));',.035);
      comic(cylinder(post,white,1.25,0,0,.14,.14,.38),'paint=mix(vec3(1.,.90,.68),vec3(1.,.42,.36),band(own.y,-.06,.06));',.035);
      return post;
    });
    const sand=Array.from({length:34},(_,i)=>box(root,i%2?gold:white,0,0,0,.08,.09,.08,true));
    // One open skin for both bulbs, so the cracks run straight through the neck.
    const skin=new T.BufferGeometry(), spots=[], faces=[], SIDES=11;
    const rows=[[1.66,1.17],[1.05,.76],[.5,.4],[0,.09],[-.5,.4],[-1.05,.76],[-1.66,1.17]];
    rows.forEach(([y,r],row)=>{
      for(let i=0;i<SIDES;i++){
        const angle=(i+row%2*.5)*tau/SIDES, k=row*SIDES+i, next=row*SIDES+(i+1)%SIDES;
        spots.push(Math.cos(angle)*r,y,Math.sin(angle)*r);
        if(row) faces.push(k-SIDES,k,next-SIDES,next-SIDES,k,next);
      }
    });
    skin.setAttribute('position',new T.Float32BufferAttribute(spots,3));
    skin.setIndex(faces);
    const glassware=shards(root,skin,broken,`vec3 color=mix(vec3(.30,.17,.70),vec3(.50,.32,.95),step(.12,f));
      color=mix(color,vec3(.72,.54,1.),step(.45,f));
      color=mix(color,vec3(1.,.95,1.),step(.72,f));
      color=mix(color,vec3(1.),step(.88,fract(sheen*.25+luck*2.+clock*.5)));`,{core:.29,alpha:.72});
    // The sand runs out in a column and drops away below the screen.
    const spill={place:{value:root.position.clone()},head:{value:0},tail:{value:0},wide:{value:1},clock:{value:0}};
    const stream=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:spill,
      vertexShader:`varying vec2 p; uniform vec3 place; uniform float wide;
        void main(){p=vec2(place.x+position.x*.2/wide,position.y);gl_Position=vec4(p,.3,1.);}`,
      fragmentShader:`varying vec2 p; uniform vec3 place; uniform float head,tail,wide,clock;
        float hash(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
        void main(){
          float off=(p.x-place.x)*wide+.012*sin(p.y*17.+clock*19.);
          // Both ends taper, and the whole column thins as it runs out.
          float ends=smoothstep(0.,.3,p.y-head)*smoothstep(0.,.35,tail-p.y);
          float across=abs(off)/max(1e-4,(.045+.014*sin(p.y*9.+clock*23.)+.02*smoothstep(0.,.9,place.y-p.y))*ends);
          if(across>1.) discard;
          vec2 cell=floor(gl_FragCoord.xy/3.);
          float fall=hash(vec2(cell.x,floor(cell.y*.25+clock*48.)));
          vec3 color=mix(vec3(1.,.72,.2),vec3(1.,.95,.62),step(.62,fall));
          gl_FragColor=vec4(mix(color,vec3(.05,.03,.1),step(.84,across)),1.);
        }`
    }));
    stream.frustumCulled=false;
    root.add(stream);
    // It is found already broken. Time stops, then runs backwards until the pieces slam together.
    const STOP=.15, UNDO=.175, WHOLE=.335, SEALED=.395;
    const AFTER=1/.9, down=root.position.clone(), facing=root.quaternion.clone();
    let held=0;
    let before=0, clock=0;
    const animate=({a,t,fight,shatter=0,w,h})=>{
      const wreck=a<WHOLE && !fight ? (.13+.045*Math.min(1,a/STOP))*(1-Math.pow(Math.max(0,(a-UNDO)/(WHOLE-UNDO)),2.4)) : 0;
      const seam=a<SEALED && !fight ? Math.min(1,(SEALED-a)/(SEALED-WHOLE)) : 0;
      if(!fight) root.scale.multiplyScalar(mix(.1,.74,smooth(a/.13))+.26*smooth((a-UNDO)/(WHOLE-UNDO)));
      const end=fight?.death, dying=end ? end.t : 0;
      const back=end ? smooth((dying-end.REWIND)/(end.RETURN-end.REWIND)) : 0;
      const hit=end ? Math.max(0,dying-end.STRIKE) : 0;
      // Time stops, runs backwards, then holds its breath until the shots land.
      const pace=seam ? (a<STOP ? .5 : a<UNDO ? 0 : -6) : !end ? 1 : dying<end.REWIND ? 0 : dying<end.RETURN ? -5 : hit ? 2.5 : 0;
      clock+=Math.min(.05,Math.max(0,t-before))*pace;
      before=t;
      if(!fight?.over) held=a;
      root.rotation.set(.15,.78+.22*Math.sin(clock*.8),Math.PI*smooth((held-.44)/.52)-.16+2*tau*back-tau*(1-smooth((a-.23)/.27))+(hit ? .05*Math.sin(t*83) : 0),'ZXY');
      const cracked=hit>0 || shatter>0 || seam>0, burst=wreck || Math.min(1,shatter*1.15), out=1-Math.pow(1-burst,2.4);
      // Falls down the screen however far the hourglass is tipped.
      down.set(0,wreck ? 0 : -9*burst*burst,0).applyQuaternion(facing.copy(root.quaternion).invert());
      sand.forEach((grain,i)=>{
        const u=clock*.4+i/34, y=1.6-3.2*(u-Math.floor(u)), far=1+out*(3+2*Math.sin(i*5));
        grain.visible=burst<1;
        grain.position.set(y*.49*Math.cos(i*8)*far+out*2*Math.cos(i*3),y*far,y*.45*Math.sin(i*8)*far).add(down);
        grain.scale.setScalar(1+out);
      });
      bulbs.forEach((bulb,i)=>{ bulb.visible=i%2 ? !shatter && !wreck : !cracked; });
      glassware.visible=cracked && burst<1;
      broken.gap.value=.35*(hit ? Math.min(1,hit/.3) : seam);
      // A flash as the last crack closes.
      broken.hurt.value=wreck ? 0 : seam*seam*.9;
      broken.burst.value=burst;
      broken.clock.value=t;
      halves.forEach(({half,side})=>{
        half.position.set(side*1.8*out,side*3.4*out,1.5*out).add(down);
        half.rotation.set(side*burst*5,burst*3,(side===1?0:Math.PI)+burst*4);
        half.visible=burst<1;
      });
      posts.forEach((post,i)=>{
        const angle=i*tau/4+.6;
        post.position.set(Math.cos(angle)*5*out,Math.sin(angle)*3.6*out,0).add(down);
        post.rotation.set(burst*7,i*tau/4+burst*3,burst*(i%2?9:-9));
        post.visible=burst<1;
      });
      const since=shatter*AFTER;
      stream.visible=shatter>0;
      spill.place.value.set(root.position.x/w*2,root.position.y/h*2,0);
      spill.wide.value=w/h;
      spill.clock.value=t;
      spill.head.value=spill.place.value.y-.3-6*since*since;
      spill.tail.value=spill.place.value.y+.2-6*Math.max(0,since-.4)**2;
    };
    // The ship is dragged back a little while time runs the wrong way.
    const hunt=(a,t,pose,w,h)=>{ pose.y+=h*.045*smooth((a-UNDO)/.09)*(1-smooth((a-WHOLE)/.14)); };
    return Object.assign(animate,{hunt,falls:true,ownScale:true});
  }
  // Twin jets, a tilted shock ring and torn shells of gas, around the small star left behind.
  function supernova(root){
    const sheet=(uniforms,fragmentShader,order)=>{
      const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
        transparent:true,depthWrite:false,uniforms,fragmentShader,
        vertexShader:`varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
      }));
      mesh.renderOrder=order;
      mesh.frustumCulled=false;
      root.add(mesh);
      return mesh;
    };
    const live={burst:{value:0},clock:{value:0}};
    const gas=sheet(live,`varying vec2 p; uniform float burst,clock;
      float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5453);}
      float noise(vec2 q){
        vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float r=length(p); vec2 way=p/max(r,1e-4);
        // Sampling by direction draws the clumps out into long fingers.
        float lump=.6*noise(way*4.+r*1.6+7.)+.4*noise(way*11.-r*2.4+burst*2.);
        float shell=1.-abs(r-.62-.3*(lump-.5))/mix(.34,.2,burst);
        float body=shell*.75+lump*.6-mix(.5,1.12,smoothstep(.1,1.,burst));
        if(body<0. || r>1.) discard;
        vec3 color=mix(vec3(.24,.32,1.),vec3(.86,.25,.9),step(.09,body));
        color=mix(color,vec3(1.,.42,.2),step(.2,body));
        color=mix(color,vec3(1.,.82,.24),step(.33,body));
        color=mix(color,vec3(1.,.98,.85),step(.47,body));
        color=mix(vec3(.05,.03,.12),color,step(.022,body));
        gl_FragColor=vec4(color,.88*(1.-smoothstep(.6,1.,burst)));
      }`,1);
    const rays=sheet(live,`varying vec2 p; uniform float burst,clock;
      void main(){
        float y=abs(p.y), wide=.2+.8*pow(y,.6), x=abs(p.x)/wide;
        x+=.07*sin(y*40.-clock*46.);
        if(x>1. || y>burst*9.) discard;
        float dart=step(.8,fract(y*7.-clock*5.))*step(x,.6);
        vec3 color=mix(vec3(.96,1.,1.),vec3(.3,.82,1.),step(.42,x));
        color=mix(color,vec3(1.),dart);
        color=mix(color,vec3(.05,.03,.12),step(.86,x));
        gl_FragColor=vec4(color,(1.-smoothstep(.32,.62,burst))*(1.-smoothstep(.75,1.,y)));
      }`,2);
    const star=sheet(live,`varying vec2 p; uniform float burst,clock;
      void main(){
        float r=length(p), turn=clock*7.;
        vec2 q=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*p;
        float beam=exp(-abs(q.y)*(16.+26.*abs(q.x)))*(1.-smoothstep(.2,1.,abs(q.x)));
        float glow=.55*pow(max(0.,1.-r),3.)+beam+smoothstep(.115,.09,r);
        gl_FragColor=vec4(mix(vec3(.35,.72,1.),vec3(1.),smoothstep(.3,.9,glow)),min(1.,glow));
      }`,3);
    const hoops=[[0xffffff,.5],[gold,.42],[0xd66bff,.31]].map(([color,far])=>{
      const hoop=ring(root,color,1,0,.022);
      hoop.material=hoop.material.clone();
      Object.assign(hoop.material,{transparent:true,depthWrite:false});
      hoop.rotation.x=1.24;
      return {hoop,far};
    });
    return (burst,t,reach)=>{
      const on=burst>0 && burst<1, out=1-Math.pow(1-burst,3);
      for(const mesh of [gas,rays,star]) mesh.visible=on;
      live.burst.value=burst;
      live.clock.value=t;
      gas.scale.setScalar(.4+4.3*out);
      rays.scale.set(.42*(1-.75*smooth((burst-.1)/.5)),reach*.62,1);
      star.scale.setScalar(Math.max(.001,1.9*smooth(burst/.08)*(1-smooth((burst-.72)/.28))*(1+.12*Math.sin(t*22))));
      hoops.forEach(({hoop,far})=>{
        hoop.visible=on;
        hoop.scale.setScalar(Math.max(.001,reach*far*out));
        hoop.material.opacity=Math.pow(1-burst,1.4);
      });
    };
  }
  // A star strays too close to something unseen. It is drawn out into a stream that winds round
  // and becomes the black hole's disk.
  function starfall(root){
    const NEAR=2.96, TURN=tau*1.15, FROM=2.85, STEPS=120;
    const angle=k=>FROM+TURN*k, radius=k=>NEAR+9*Math.pow(Math.max(0,1-k),2.4);
    const place=(k,out)=>{ out[0]=Math.cos(angle(k))*radius(k); out[1]=Math.sin(angle(k))*radius(k)*.18; };
    const sheet=(geo,uniforms,vertex,fragment,order)=>{
      const mesh=new T.Mesh(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms,vertexShader:vertex,fragmentShader:fragment}));
      mesh.frustumCulled=false;
      mesh.renderOrder=order;
      root.add(mesh);
      return mesh;
    };
    const flat=`varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
    const live={clock:{value:0},pull:{value:0},seen:{value:0}};
    // Starlight from behind slides round an empty spot.
    const arcs=sheet(new T.PlaneGeometry(2,2),live,flat,`varying vec2 p; uniform float clock,pull,seen;
      float hash(float n){return fract(sin(n*91.345)*47453.5453);}
      void main(){
        float r=length(p); if(r>1.) discard;
        float lane=floor(r*17.), at=fract(r*17.), n=hash(lane+3.);
        float turn=atan(p.y,p.x)/6.28318+n+clock*(.05+.10*pull)/max(r,.2);
        float cell=fract(turn*(2.+floor(n*3.))), size=mix(.012/max(r,.2),.16+.2*hash(lane+9.),pull);
        float on=step(cell,size)*step(abs(at-.5),mix(.13,.07,pull))*step(5.,lane)*step(.3,hash(lane+21.));
        if(on<.5) discard;
        vec3 color=mix(vec3(.45,.72,1.),vec3(1.),step(.6,hash(lane+5.)));
        gl_FragColor=vec4(color,seen*(1.-smoothstep(.55,1.,r))*(.15+.85*cell/size));
      }`,1);
    arcs.scale.setScalar(5.4);

    const points=new Float32Array((STEPS+1)*6), along=[], index=[];
    for(let i=0;i<=STEPS;i++){
      along.push(i/STEPS,-1,i/STEPS,1);
      if(i){ const n=i*2; index.push(n-2,n-1,n,n,n-1,n+1); }
    }
    const strip=new T.BufferGeometry(), position=new T.Float32BufferAttribute(points,3);
    strip.setAttribute('position',position);
    strip.setAttribute('along',new T.Float32BufferAttribute(along,2));
    strip.setIndex(index);
    const stream=sheet(strip,live,`attribute vec2 along; varying vec2 p; void main(){p=along;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      `varying vec2 p; uniform float clock;
      void main(){
        float edge=abs(p.y)+.16*sin(p.x*46.-clock*17.)+.08*sin(p.x*91.-clock*31.);
        if(edge>1.) discard;
        vec3 color=mix(vec3(.30,.62,1.),vec3(1.,.46,.08),smoothstep(.05,.4,p.x));
        color=mix(color,mix(vec3(.72,.92,1.),vec3(1.,.80,.30),smoothstep(.05,.4,p.x)),step(edge,.62));
        color=mix(color,vec3(1.,1.,.92),step(edge,.28));
        gl_FragColor=vec4(color,1.);
      }`,3);
    const star=sheet(new T.PlaneGeometry(2,2),live,flat,`varying vec2 p; uniform float clock;
      void main(){
        float r=length(p), a=atan(p.y,p.x), ray=.66+.035*sin(a*5.+clock*3.)+.025*sin(a*8.-clock*4.);
        float body=.52;
        if(r>ray) discard;
        vec3 color=vec3(.20,.50,1.);
        color=mix(color,vec3(.62,.88,1.),step(r,body+.06));
        color=mix(color,vec3(1.),step(length(p-vec2(-.06,.08)),body*.74));
        color=mix(color,vec3(.04,.05,.16),step(ray-.045,r));
        gl_FragColor=vec4(color,1.);
      }`,4);

    const here=[0,0], next=[0,0];
    return (a,t)=>{
      const k=Math.min(1,Math.max(0,(a-.015)/.285)), at=.62*k+.38*k*k;
      const drawn=smooth((a-.11)/.24), tip=at+1.15*drawn, gone=smooth((k-.62)/.38);
      const falling=a<.42;
      live.clock.value=t;
      live.pull.value=smooth((a-.07)/.16);
      live.seen.value=smooth((a-.03)/.06)*(1-smooth((a-.27)/.08));
      arcs.visible=falling && live.seen.value>0;
      star.visible=k>0 && gone<1;
      stream.visible=falling && drawn>.01 && at<1;
      if(!falling) return {tip:0,sweep:2};
      place(at,here);
      place(at+.01,next);
      star.position.set(here[0],here[1],0);
      star.rotation.z=Math.atan2(next[1]-here[1],next[0]-here[0]);
      const size=1.02*(1-gone), tide=smooth((k-.3)/.5);
      star.scale.set(Math.max(.001,size*(1+.75*tide)),Math.max(.001,size*(1-.35*tide)),1);
      if(stream.visible){
        const end=Math.min(tip,1.62);
        for(let i=0;i<=STEPS;i++){
          const u=i/STEPS, on=at+(end-at)*u;
          place(on,here);
          place(on+.004,next);
          const x=next[0]-here[0], y=next[1]-here[1], l=Math.hypot(x,y)||1;
          const wide=mix(.46*(1-gone)+.06,.17,smooth(u/.35))*Math.min(1,(1-u)*2.6);
          points.set([here[0]+y/l*wide,here[1]-x/l*wide,0,here[0]-y/l*wide,here[1]+x/l*wide,0],i*6);
        }
        position.array.set(points);
        position.needsUpdate=true;
      }
      return {tip:angle(tip),sweep:Math.max(0,(tip-1)*1.15)+(tip>1.95 ? 1 : 0)};
    };
  }
  // A luminous disk folds around a dark centre. The last world uses a
  // rotating cloud field, foreshortened at the limb, and an inclined ice belt.
  function blackHole(root){
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{clock:{value:0},spin:{value:0},heat:{value:0},blast:{value:0},torn:{value:0},feed:{value:0},strain:{value:0},head:{value:0},sweep:{value:2},fill:{value:1},core:{value:1}},
      vertexShader:`varying vec2 q;
        void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 q; uniform float clock,spin,heat,blast,torn,feed,strain,head,sweep,fill,core;
        float band(float d,float s){return exp(-abs(d)*s);}
        void main(){
          vec2 p=q; float d=length(p);
          float radius=.29*core;
          float angle=atan(p.y,p.x);
          radius*=1.+strain*(.05*sin(angle*5.+clock*41.)+.035*sin(angle*9.-clock*57.));
          float alpha=0.; vec3 col=vec3(0.);
          float rim=band(d-radius,19.-11.*blast);
          col=vec3(.017,.006,.047)+vec3(1.,.44,.07)*rim;
          alpha=(d<radius?1.:rim)*smoothstep(0.,.3,core);
          // Light it can't hold down splits the dark open.
          float seam=abs(sin(p.x*23.+3.*sin(p.y*19.+clock*2.))+sin(p.y*27.+2.*sin(p.x*17.)));
          col+=vec3(.75,.92,1.)*strain*(1.-smoothstep(.0,.05+.32*strain,seam))*step(d,radius);
          col+=vec3(.35,.7,1.)*rim*strain*1.4;
          col+=vec3(1.,.97,.55)*band(d-radius,135.)+vec3(1.,.9,.7)*rim*(.35*heat+blast);
          float y=p.y;
          y-=.24*core*exp(-p.x*p.x*8.)*smoothstep(0.,.17,p.y);
          float e=length(vec2(p.x,y/.18));
          float turn=spin;
          // The rings slide inwards as the hole swallows them.
          float at=e+.46*feed;
          float streak=sin(190.*at+3.*sin(angle*6.+turn)+turn*2.);
          float inner=mix(.76,.52,fill);
          float rings=smoothstep(inner,inner+.07,e)*(1.-smoothstep(.88,.98,at));
          // Laid down behind the head of the stream, brightest where it is fresh.
          float behind=fract((head-atan(y/.18,p.x))/6.28318);
          rings*=1.-smoothstep(sweep-.06,sweep,behind);
          // A wounded disk loses whole segments, which flicker as they pass.
          float seg=floor(mod((angle/6.28318+.5)*14.+spin*.5,14.));
          float lost=step(fract(sin(seg*12.9898+1.)*43758.5),.42);
          rings*=1.-torn*lost*smoothstep(.6,.66,e)*(.8+.2*sin(clock*37.+seg));
          if(p.y<0. || d>radius){
            vec3 tint=vec3(1.,.44,.06);
            float l=.78+.22*streak;
            tint=mix(tint,vec3(1.,.8,.42),heat*.6);
            l+=heat*(.12+.3*sin(angle*3.+e*13.+spin*1.6))+blast*.6;
            col=mix(col,tint*l+vec3(.42,.46,.28)*band(e-.61,19.),rings);
            alpha=max(alpha,rings);
          }
          float flare=core*(1.-feed)*band(p.y,28.-14.*blast)*(1.-smoothstep(.32,.99,abs(p.x)));
          col+=vec3(1.,.72,.23)*flare;alpha=max(alpha,flare);
          gl_FragColor=vec4(col,alpha);
        }`
    });
    const disk=new T.Mesh(new T.PlaneGeometry(7.4,7.4),material);
    root.add(disk);
    const live=material.uniforms;
    let before=0, held=0;
    const nova=supernova(root), dine=starfall(root);
    const animate=({a,t,fight,shatter=0,w,h})=>{
      if(!fight?.over) held=a;
      root.rotation.z=-.41+.57*held;
      live.clock.value=t;
      disk.visible=!fight?.over;
      nova(shatter,t,Math.hypot(w,h)/root.scale.x);
      const {heat=0,blast=0,crush=0}=fight?.hole || {};
      live.spin.value+=Math.min(.05,Math.max(0,t-before))*(1+5*heat+9*crush);
      before=t;
      Object.entries({heat,blast}).forEach(([name,value])=>{ live[name].value=value; });
      live.torn.value=Number(!!fight?.finisher);
      const {tip,sweep}=dine(a,t);
      live.head.value=tip;
      live.sweep.value=sweep;
      live.fill.value=smooth((a-.23)/.13);
      // Springs open a little too wide, then settles.
      const wake=Math.min(1,Math.max(0,(a-.315)/.1));
      live.core.value=smooth(wake*1.5)+.22*Math.sin(wake*Math.PI)*wake;
      root.rotation.z+=3*crush*crush;
      const {feed=0,gulp=0,strain=0}=fight?.hole || {};
      live.feed.value=feed;
      live.strain.value=strain;
      const swell=1+.06*heat+.16*blast+.22*feed+.16*gulp+.2*strain*(1-crush);
      disk.scale.set(Math.max(.03,swell*(1-crush)),Math.max(.03,swell*(1-crush)),1);
      root.position.x+=strain*(1-crush)*root.scale.x*.05*Math.sin(t*89);
    };
    // Once it opens it tugs at the ship, which burns clear.
    const hunt=(a,t,pose,w,h)=>{
      const tug=smooth((a-.32)/.05)*(1-smooth((a-.42)/.15));
      pose.x+=(root.position.x+w/2-pose.x)*.22*tug;
      pose.y-=h*.05*tug;
    };
    return Object.assign(animate,{hunt,falls:true,ownScale:true});
  }
  // Many languages knotted into one page. The free ends of the ribbons hunt like snakes, and
  // defeat pulls the knot apart into one clean line per language.
  function tangle(root){
    const RIBBONS=[[0xa7f328,'أخبار'],[0x3fd0f0,'پوشاک'],[0xffd23f,'NEWS'],[0xff5a3c,'فیشن'],[0xb07cff,'STYLE']];
    // Resting angle and reach of each free end.
    const ARMS=[[3.45,3.25],[2.66,3.3],[1.3,2.45],[.46,3.3],[-.32,3.25]];
    const N=170, ROWS=3, KNOT=.74, WIDTH=.46, COLS=64, LINES=20, INK=0x14162c;
    const clamp=v=>Math.min(1,Math.max(0,v)), luck=n=>Math.abs(Math.sin(n*12.9898)*43758.5453)%1;
    const snap=v=>{ v=clamp(v); return 1+2.4*(v-1)**3+1.4*(v-1)**2; };

    // Set in real type, then kept as one number per column of dots.
    function stencil(text){
      const c=document.createElement('canvas'), g=c.getContext('2d',{willReadFrequently:true});
      c.width=COLS; c.height=LINES;
      const font=size=>`900 ${size}px "Geeza Pro", Tahoma, Arial, sans-serif`;
      g.font=font(40);
      const ink=g.measureText(text), tall=ink.actualBoundingBoxAscent+ink.actualBoundingBoxDescent;
      const scale=Math.min((LINES-1)/tall,(COLS-4)/ink.width);
      g.font=font(40*scale);
      g.textAlign='center';
      g.fillText(text,COLS/2,LINES/2+(ink.actualBoundingBoxAscent-ink.actualBoundingBoxDescent)*scale/2);
      const {data}=g.getImageData(0,0,COLS,LINES), columns=new Float32Array(COLS);
      for(let x=0;x<COLS;x++) for(let y=0;y<LINES;y++) if(data[(y*COLS+x)*4+3]>110) columns[x]+=2**y;
      return columns;
    }

    const core=node(root);
    cylinder(core,0x232a45,0,.36,0,.3,.82,.72,false,6);
    cylinder(core,0x39435f,0,-.36,0,.82,.3,.72,false,6);
    const embers=node(core);
    for(let i=0;i<6;i++){
      const side=node(embers);
      side.rotation.y=i*tau/6+tau/12;
      box(side,0xfff2d8,0,0,.73,.12,.6,.08,true);
    }

    const point=[0,0,0], from=[0,0,0], to=[0,0,0];
    const set=(out,x,y,z)=>{ out[0]=x; out[1]=y; out[2]=z; };
    const blend=(out,other,k)=>{ for(let n=0;n<3;n++) out[n]+=(other[n]-out[n])*k; };
    function curve(out,a,bx,by,bz,cx,cy,cz,dx,dy,dz,v){
      const k=1-v, p=k*k*k, q=3*k*k*v, r=3*k*v*v, s=v*v*v;
      set(out,a[0]*p+bx*q+cx*r+dx*s,a[1]*p+by*q+cy*r+dy*s,a[2]*p+bz*q+cz*r+dz*s);
    }
    function knot(out,i,u,t,scale){
      const own=i*1.256, a=u/KNOT*tau*2+own*.4, b=u/KNOT*tau*3+own+.16*Math.sin(t*1.3+i*2);
      const r=1.55+.5*Math.cos(b), x=r*Math.cos(a), y=.95*Math.sin(b), tilt=own*.62+.1*Math.sin(t*.7);
      set(out,(x*Math.cos(tilt)-y*Math.sin(tilt))*scale,(x*Math.sin(tilt)+y*Math.cos(tilt))*scale,r*Math.sin(a)*scale);
    }
    function hunting(out,i,v,t,base,rear,limp){
      const [angle,reach]=ARMS[i], turn=angle+.11*Math.sin(t*1.7+i*1.9)*(1-limp), x=Math.cos(turn), y=Math.sin(turn);
      const long=reach+.16*Math.sin(t*2.3+i*2.6)+.25*rear, hang=.35*Math.sin(t*1.4+i);
      curve(out,base,base[0]*1.4+x*.5,base[1]*1.4+y*.5,base[2]*.6+.4,
        mix(x*long*1.06,x*2.2,limp),mix(y*long+1.15+.7*rear,-.7,limp),.5,
        mix(x*long,x*1.8+hang,limp),mix(y*long-.12+.45*rear,-2.5,limp),1.5,v);
    }

    const sites=[], columns=N+1;
    const ribbons=RIBBONS.map(([color,text],i)=>{
      const count=N*ROWS*4, position=new Float32Array(count*3), strip=new Float32Array(count*3), index=[];
      const centre=new Float32Array(columns*3), across=new Float32Array(columns*3);
      let length=0;
      const last=[0,0,0], base=[0,0,0], run=new Float32Array(columns);
      knot(base,i,KNOT,0,.8);
      for(let j=0;j<columns;j++){
        const u=j/N;
        if(u<KNOT) knot(point,i,u,0,.8); else hunting(point,i,(u-KNOT)/(1-KNOT),0,base,0,0);
        if(j) length+=Math.hypot(point[0]-last[0],point[1]-last[1],point[2]-last[2]);
        set(last,...point);
        run[j]=length;
      }
      for(let j=0,n=0;j<N;j++) for(let r=0;r<ROWS;r++){
        const low=r/ROWS*2-1, high=(r+1)/ROWS*2-1;
        index.push(n,n+1,n+2,n,n+2,n+3);
        for(const [at,side] of [[j,low],[j+1,low],[j+1,high],[j,high]]) strip.set([run[at],side,at/N],n++*3);
      }
      const geo=new T.BufferGeometry(), points=new T.Float32BufferAttribute(position,3);
      geo.setAttribute('position',points);
      geo.setAttribute('strip',new T.Float32BufferAttribute(strip,3));
      geo.setIndex(index);
      const live={tint:{value:new T.Color(color)},ink:{value:new T.Color(INK)},word:{value:stencil(text)},run:{value:0},fit:{value:1},bound:{value:0},hurt:{value:0}};
      // Colours pass straight through, so undo the conversion to linear light.
      for(const c of [live.tint.value,live.ink.value]) c.convertLinearToSRGB?.();
      const mesh=new T.Mesh(geo,new T.ShaderMaterial({
        side:T.DoubleSide,uniforms:live,
        vertexShader:`attribute vec3 strip; varying vec3 tape, at;
          void main(){tape=strip;vec4 p=modelViewMatrix*vec4(position,1.);at=p.xyz;gl_Position=projectionMatrix*p;}`,
        fragmentShader:`varying vec3 tape, at;
          uniform vec3 tint,ink; uniform float word[${COLS}],run,fit,bound,hurt;
          void main(){
            vec3 n=normalize(cross(dFdx(at),dFdy(at)));
            float lit=abs(dot(n,normalize(vec3(-.42,.62,.66))));
            vec3 color=tint*(lit>.62?1.:lit>.3?.8:.6);
            if(lit>.94) color=mix(color,vec3(1.),.35);
            // The back of the tape is in shade, with its print the right way round.
            float s=tape.x;
            if(!gl_FrontFacing){color*=.62;s=-s;}
            float x=mod(s*fit-run,1.36)*60., y=(.7-tape.y)/1.4*${LINES}.;
            // No print on the thin stretch that holds the ship.
            if(tape.z<${(KNOT+(1-KNOT)*.84).toFixed(4)}-bound*${((1-KNOT)*.8).toFixed(4)} && x<${COLS}. && y>=0. && y<${LINES}.
              && mod(floor(word[int(x)]/exp2(floor(y))),2.)>.5) color=ink;
            if(abs(tape.y)>.86) color=ink*.5;
            gl_FragColor=vec4(mix(color,vec3(1.),hurt*.7),1.);
          }`
      }));
      mesh.frustumCulled=false;
      root.add(mesh);
      return {mesh,live,points,position,centre,across,lengths:run,base:[0,0,0]};
    });

    const animate=()=>{};
    animate.weave=({a,t,fight,pose,w,h,shatter=0})=>{
      const unit=root.scale.x;
      if(!unit) return;
      const end=fight?.death, d=end ? end.t : 0, held=fight?.knot;
      const popped=end ? smooth((d-end.POP)/.12) : 0, strain=end ? smooth(d/end.POP)*(1-popped) : 0;
      const wounded=held?.wound || 0, half=w/2/unit, reach=Math.min(3.3,half*.9);
      const cinch=smooth((a-.29)/.05);
      const scale=.8*(mix(1.3,1,cinch)-.13*Math.sin(clamp((a-.31)/.1)*Math.PI)+.1*wounded-.16*strain+.03*Math.sin(t*2.6));
      const shake=strain*.05;
      core.visible=!shatter && popped<1;
      core.scale.setScalar(Math.max(.001,smooth((a-.2)/.1)*(1-popped)*(.95+.25*strain)));
      core.rotation.set(.3,t*(.8+5*strain),.2);
      embers.scale.set(1,.5+.5*Math.sin(t*(4+20*strain))**2,1);
      const ship=fight ? {
        x:(pose.x-w/2-root.position.x)/unit, y:(h/2-pose.y-root.position.y)/unit, z:-root.position.z/unit,
        size:pose.s/unit, cos:Math.cos(fight.pose.roll), sin:-Math.sin(fight.pose.roll)
      } : null;
      ribbons.forEach((ribbon,i)=>{
        const {live,points,position,centre,across,lengths,base}=ribbon;
        const hold=held?.hold[i] || 0, limp=held?.limp[i] || 0, rear=held?.rear || 0;
        const out=clamp((a-.37-i*.03)/.07), free=out>0 ? snap(out) : 0;
        const start=end ? end.POP+i*end.EACH : 0, course=i*1.256+.6, off=half+9, above=h/2/unit+9;
        ribbon.mesh.visible=a>.004+i*.03;
        live.run.value=t*(.22+.5*hold+1.2*strain);
        live.hurt.value=fight?.hit || 0;
        live.bound.value=hold;
        // Reset the type to suit the shorter line.
        live.fit.value=end ? mix(1,2*reach/lengths[N],smooth((d-start)/.3)) : 1;
        knot(base,i,KNOT,t,scale);
        for(let j=0;j<columns;j++){
          const u=j/N, v=clamp((u-KNOT)/(1-KNOT));
          knot(point,i,u,t,scale);
          if(v>0 && free){
            hunting(from,i,v,t,base,rear,limp);
            if(hold){
              // Straight to the ship, then once round it.
              const grip=smooth(hold*1.8-v*.8), lane=(i-2)*.4*ship.size, C=.6;
              const q=clamp((v-C)/(1-C)), turn=q*tau*1.04, ox=lane, oy=Math.cos(turn)*.36*ship.size;
              const x=ship.x+ox*ship.cos-oy*ship.sin, y=ship.y+ox*ship.sin+oy*ship.cos;
              if(v<C) curve(to,base,base[0]*1.6,base[1]*1.6,base[2]+2,ship.x+lane*1.6,ship.y+1.7,ship.z,x,y,ship.z,v/C);
              else set(to,x,y,ship.z+Math.sin(turn)*.7*ship.size);
              blend(from,to,grip);
            }
            blend(point,from,free);
          }
          if(a<.36){
            // Reeled in from beyond the edge of the screen, winding on as it comes.
            const k=smooth((a-.012-i*.03-u*.1)/.13), away=1-k;
            if(away>0){
              const spin=away*2.4, c=Math.cos(spin), s=Math.sin(spin), [x,y]=point, far=away**1.5*off;
              point[0]=(x*c-y*s)*(1+away)+Math.cos(course)*far+Math.sin(u*14+i)*away*.7;
              point[1]=(x*s+y*c)*(1+away)+Math.sin(course)*away**1.5*above+Math.cos(u*11+i*2)*away*.7;
              point[2]+=away*3;
            }
          }
          if(end){
            const q=snap((d-start-.14*(1-u))/.3);
            const wave=u*7-t*5+i*.8;
            set(to,(lengths[j]/lengths[N]-.5)*2*reach-(half<4.5 ? root.position.x/unit : 0),(2-i)*.6+.1*Math.sin(wave),.5+.35*Math.cos(wave));
            if(d>start) blend(point,to,q);
            if(shake) point[(j+i)%2]+=shake*Math.sin(t*70+j*.3);
          }
          centre.set(point,j*3);
        }
        for(let j=0;j<columns;j++){
          const p=Math.max(0,j-1)*3, n=Math.min(N,j+1)*3, at=j*3, u=j/N, v=clamp((u-KNOT)/(1-KNOT));
          let tx=centre[n]-centre[p], ty=centre[n+1]-centre[p+1], tz=centre[n+2]-centre[p+2];
          // Flat against the ball inside the knot, and turned to face the reader everywhere else.
          let x=tz*centre[at+1]-ty*centre[at+2], y=tx*centre[at+2]-tz*centre[at], z=ty*centre[at]-tx*centre[at+1];
          let l=Math.hypot(x,y,z)||1, m=Math.hypot(tx,ty)||1;
          x/=l; y/=l; z/=l;
          const open=smooth(v/.4)*free;
          x=mix(x,-ty/m,open); y=mix(y,tx/m,open); z*=1-open;
          let wide=WIDTH*mix(1,.8,open);
          if(hold && v>0) wide=mix(wide,.19*ship.size,smooth(v/.45)*smooth(hold*1.8-v*.8));
          if(hold && v>.4){
            const wrap=smooth((v-.4)/.12)*smooth(hold*1.8-v*.8), s=x*ship.cos+y*ship.sin<0 ? -1 : 1;
            x=mix(x,ship.cos*s,wrap); y=mix(y,ship.sin*s,wrap); z*=1-wrap;
          }
          if(end && d>start){
            const q=smooth((d-start-.14*(1-u))/.2);
            x=mix(x,0,q); y=mix(y,1,q); z*=1-q;
          }
          l=Math.hypot(x,y,z)||1;
          // Each free end is a barbed point.
          const barb=clamp((v-.84)/.16), sorted=end ? smooth((d-start)/.3) : 0;
          if(barb>0) wide*=mix(mix(1,2.1*(1-barb),free),1,sorted);
          across[at]=x/l*wide/2; across[at+1]=y/l*wide/2; across[at+2]=z/l*wide/2;
        }
        for(let j=0,n=0;j<N;j++) for(let r=0;r<ROWS;r++){
          const low=r/ROWS*2-1, high=(r+1)/ROWS*2-1, a0=j*3, b0=a0+3, first=n;
          for(const [at,side] of [[a0,low],[b0,low],[b0,high],[a0,high]]){
            for(let k=0;k<3;k++) position[n+k]=centre[at+k]+across[at+k]*side;
            n+=3;
          }
          if(!shatter) continue;
          // The lines let go from one end to the other and scatter like ticker tape.
          const id=(i*N+j)*ROWS+r+1, A=luck(id), B=luck(id+7001), D=luck(id+15013);
          const q=clamp((shatter-.34*(j/N)-.08*A)/.56);
          if(!q) continue;
          const cx=(position[first]+position[first+6])/2, cy=(position[first+1]+position[first+7])/2, cz=(position[first+2]+position[first+8])/2;
          const roll=q*(6+9*A)*(B<.5?-1:1), flip=Math.cos(q*(9+12*D)), size=1.5*(1-smooth((q-.55)/.45));
          const kick=1-(1-q)**3, mx=cx+kick*(A-.32)*3.4+q*q*1.6, my=cy+kick*(B-.4)*2.8-q*q*1.1+.2*Math.sin(q*9+D*6), mz=cz+D*3*q;
          for(let k=first;k<n;k+=3){
            const x=(position[k]-cx)*size, y=(position[k+1]-cy)*size*mix(1,flip,Math.min(1,q*5));
            position[k]=mx+x*Math.cos(roll)-y*Math.sin(roll);
            position[k+1]=my+x*Math.sin(roll)+y*Math.cos(roll);
            position[k+2]=mz;
          }
        }
        points.array.set(position);
        points.needsUpdate=true;
      });
    };
    return Object.assign(animate,{falls:true,ownScale:true});
  }
  // Living tar with an acid-lit maw. It dies the way the chemical in the project is made:
  // liquid, solid, granules, powder.
  function reagent(root){
    const LIMBS=6, LINKS=3, BODY=3, N=BODY+LIMBS*LINKS;
    const live={ends:{value:new Float32Array(N*4)},width:{value:new Float32Array(N*2)},clock:{value:0},
      open:{value:0},charge:{value:0},hurt:{value:0},boil:{value:0},front:{value:9},crack:{value:0},fine:{value:0},gap:{value:0},seen:{value:0}};
    const flesh=new T.Mesh(new T.PlaneGeometry(15,13),new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:live,
      vertexShader:`varying vec2 at; void main(){at=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 at;
        uniform vec4 ends[${N}]; uniform vec2 width[${N}];
        uniform float clock,open,charge,hurt,boil,front,crack,fine,gap,seen;
        const vec3 ACID=vec3(.62,1.,.08), INK=vec3(.012,.01,.035);
        vec2 hash(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
        void main(){
          vec2 p=at+(.018+.05*boil)*vec2(sin(at.y*7.+clock*(2.+7.*boil)),cos(at.x*8.-clock*(1.7+6.*boil)));
          // Capsules melted together, carrying the outward direction and the local thickness along.
          float d=1e3, thick=.5; vec2 out_=vec2(0.,1.);
          for(int i=0;i<${N};i++){
            vec2 a=p-ends[i].xy, b=ends[i].zw-ends[i].xy;
            float k=clamp(dot(a,b)/max(dot(b,b),1e-4),0.,1.);
            vec2 q=a-b*k;
            float l=length(q), w=mix(width[i].x,width[i].y,k), e=l-w, h=clamp(.5+(d-e)/.44,0.,1.);
            d=mix(d,e,h)-.22*h*(1.-h);
            out_=mix(out_,q/max(l,1e-4),h);
            thick=mix(thick,w,h);
          }
          float solid=smoothstep(front-.05,front+.05,length(at)+.12*sin(at.x*9.)*sin(at.y*8.));
          if(d>.05){
            float haze=(.16+.5*charge)*exp(-d*3.4)*(1.-solid);
            if(haze<.01) discard;
            gl_FragColor=vec4(mix(vec3(.1,.3,.95),ACID,.35+.65*charge),haze*seen);
            return;
          }
          float rim=1.-clamp(-d/max(thick*.95,.02),0.,1.);
          vec3 n=vec3(out_*rim,sqrt(max(0.,1.-rim*rim)));
          vec3 wet=normalize(n+vec3(.1*sin(p.x*6.+p.y*4.-clock*2.1),.1*sin(p.y*7.-p.x*3.+clock*1.6),0.));
          float f=dot(wet,normalize(vec3(-.5,.7,.52)));
          vec3 color=mix(vec3(.07,.04,.24),vec3(.10,.11,.46),step(.3,f));
          color=mix(color,vec3(.13,.25,.76),step(.72,f));
          color=mix(color,vec3(.36,.66,1.),step(.955,f));
          // A lit edge on the Sun's side keeps the dark body clear of the sky.
          color=mix(color,vec3(.42,.86,1.),step(.74,rim)*step(.62,dot(out_,vec2(-.58,.81))));
          color=mix(color,ACID*vec3(.72,.86,.9),step(.82,dot(wet,normalize(vec3(.6,-.62,.3)))));
          float vein=abs(sin(p.x*4.6+1.6*sin(p.y*3.7+clock*.6))+sin(p.y*5.3+1.4*sin(p.x*3.4-clock*.5)));
          color=mix(color,vec3(.05,.03,.17),step(vein,.17));
          color=mix(color,mix(vec3(.30,.78,.12),vec3(.86,1.,.36),charge),step(vein,.075+.05*charge));
          // The maw is a vertical tear. Its teeth interlock and tar strings bridge the gap.
          vec2 q=at-vec2(0.,-.04);
          float arch=max(0.,1.-q.y*q.y/.86), half_=.6*open*pow(arch,.75);
          float saw=max(0.,abs(fract(q.y*2.7+step(0.,q.x)*.5)-.5)*4.4-1.2);
          float edge=half_*(1.-.82*saw), m=abs(q.x)-edge;
          color+=ACID*.75*open*exp(-9.*max(m,0.))*step(.01,arch);
          color=mix(color,INK,step(m,.035)*step(.02,half_));
          if(m<0. && half_>.02){
            float deep=1.-abs(q.x)/max(half_,.01);
            float swirl=fract(deep*2.4-clock*(.9+2.*charge)+.5*sin(q.y*5.+clock));
            vec3 throat=mix(ACID,vec3(.05,.26,.03),smoothstep(.12,.45,deep));
            throat=mix(throat,vec3(.008,.03,.02),smoothstep(.45,.75,deep));
            throat=mix(throat,ACID,.4*step(.78,swirl)*(1.-.7*deep));
            float lit=1.05-.8*smoothstep(.2,.85,charge);
            throat=mix(throat,vec3(.86,1.,.4),step(lit,deep));
            throat=mix(throat,vec3(1.,1.,.9),step(lit+.22,deep));
            color=throat;
            for(int i=0;i<4;i++){
              float k=float(i), x=q.x/max(half_,.01);
              float y=-.56+k*.36+.05*sin(clock*1.3+k*2.)-.1*(1.-x*x);
              if(abs(q.y-y)<.012+.06*x*x*x*x) color=INK;
            }
          }
          float alpha=1.;
          if(solid>.01){
            // A second wave of cracks breaks every piece into far smaller ones.
            float tiny=step(length(q)+.2*sin(at.x*11.)*sin(at.y*9.),fine*3.8-.2);
            vec2 g=at*mix(6.2,19.,tiny), cell=floor(g), id=cell; float near=9., next=9.;
            for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
              vec2 c=cell+vec2(float(x),float(y)), o=c+.15+.7*hash(c)-g;
              float l=length(o);
              if(l<near){next=near;near=l;id=c;} else next=min(next,l);
            }
            float seam=(next-near)*.5;
            vec2 luck=hash(id+7.);
            float lit=dot(normalize(n+vec3((luck-.5)*1.5,.1)),normalize(vec3(-.5,.7,.52)));
            vec3 rock=mix(vec3(.09,.09,.15),vec3(.24,.25,.35),step(.05,lit));
            rock=mix(rock,vec3(.5,.53,.64),step(.5,lit));
            rock=mix(rock,vec3(.84,.87,.92),step(.86,lit));
            if(m<0. && half_>.02) rock*=.35;
            float split=smoothstep(0.,.25,crack*3.6-length(q));
            rock=mix(rock,INK,step(seam,.035));
            rock=mix(rock,mix(ACID,vec3(1.,1.,.8),step(seam,.03)),split*step(seam,mix(.075,.11,tiny))*(1.-smoothstep(.1,.4,gap)));
            color=mix(color,rock,solid);
            // Bright where it is still setting.
            color+=vec3(.75,.9,1.)*solid*(1.-solid)*3.;
            alpha=1.-step(seam,gap*(.2+.2*luck.x))*step(.001,gap)*solid;
          }
          color=mix(color,INK,smoothstep(-.03,-.012,d));
          color=mix(color,vec3(1.),hurt*.75);
          gl_FragColor=vec4(color,alpha*(1.-smoothstep(.02,.05,d))*seen);
        }`
    }));
    flesh.frustumCulled=false;
    root.add(flesh);

    // The granules take over exactly where the body stood, then grind down to powder on the wind.
    const position=[], seed=[], from=[];
    const luck=n=>Math.abs(Math.sin(n*12.9898)*43758.5453)%1;
    for(let i=0;i<9000;i++){
      const home=i%5<3 ? i%BODY : BODY+i%(N-BODY);
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
        position.push(x,y,0);
        seed.push(luck(i+1),luck(i+10007),luck(i+20011));
        from.push(home);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geo.setAttribute('seed',new T.Float32BufferAttribute(seed,3));
    geo.setAttribute('home',new T.Float32BufferAttribute(from,1));
    const wind={burst:{value:0},...live};
    const grains=new T.Mesh(geo,new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:wind,
      vertexShader:`attribute vec3 seed; attribute float home; varying vec3 tint;
        uniform vec4 ends[${N}]; uniform vec2 width[${N}]; uniform float burst,clock;
        void main(){
          int i=int(home+.5);
          float a=seed.x*6.2832, k=fract(seed.y*7.3+seed.z);
          vec2 p=mix(ends[i].xy,ends[i].zw,k)+vec2(cos(a),sin(a))*sqrt(seed.y)*mix(width[i].x,width[i].y,k);
          float kick=1.-pow(1.-burst,4.), blown=smoothstep(.06+.24*seed.z,.95,burst);
          p+=normalize(p+vec2(.001))*kick*(.25+1.5*seed.z*seed.z);
          p.y-=1.1*burst*(1.-blown)*seed.x;
          // Curls in the gust, and the lightest dust goes furthest.
          float turn=p.y*1.7+clock*2.2+seed.x*2.;
          p+=blown*vec2(-7.5-5.*seed.y,1.9*seed.x+.4)*blown+blown*(1.-.4*blown)*vec2(cos(turn),sin(turn*1.3))*.75;
          float grind=smoothstep(.08,.42+.25*seed.y,burst);
          float size=mix(.017+.016*seed.y,.008+.007*seed.x,grind)*(1.-smoothstep(.82,1.,burst));
          float roll=seed.z*6.+burst*14.*(seed.x-.5);
          p+=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*position.xy*vec2(1.,.62+.38*seed.x)*size;
          float shade=fract(seed.x*31.7+seed.z*17.3);
          tint=shade<.12?vec3(.62,1.,.08):shade<.4?vec3(.24,.26,.37):shade<.72?vec3(.5,.54,.66):vec3(.88,.92,.97);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,.5,1.);
        }`,
      fragmentShader:`varying vec3 tint; void main(){gl_FragColor=vec4(tint,1.);}`
    }));
    grains.frustumCulled=false;
    grains.visible=false;
    root.add(grains);

    const trunk=[[0,.18,0,-.34,.8,.74],[-.46,.6,.46,.6,.42,.42],[0,-.8,.06,-1.6,.42,.04]];
    const limbs=[[2.72,-.62],[.42,.62],[3.3,.5],[-.16,-.5],[4.1,.42],[-.96,-.42]];
    const {ends,width}=live;
    let before=0, wounded=0;
    return Object.assign(({a,t,fight,shatter=0})=>{
      const end=fight?.death, d=end ? end.t : 0, step=Math.min(.05,Math.max(0,t-before));
      before=t;
      flesh.visible=!shatter;
      grains.visible=shatter>0 && shatter<1;
      wind.burst.value=shatter;
      live.clock.value=t;
      // The grains leave from the pose it was frozen in.
      if(shatter) return;
      const warm=fight ? fight.k : 0, brew=fight?.brew, now=brew?.t ?? 9;
      const lash=(brew?.hold || 0)*warm, feed=(brew?.feed || 0)*warm, slam=brew?.slam || [0,0], set=brew?.set || 0;
      const rear=smooth(now/.24)*(1-smooth((now-.24)/.16))*warm;
      const boil=end ? smooth(d/.2)*(1-smooth((d-end.SET)/.3)) : 0;
      const loose=end ? 1-smooth((d-end.SET)/.4) : 1;
      wounded+=((fight?.finisher ? 1 : 0)-wounded)*(1-Math.exp(-step*5));
      live.open.value=smooth((a-.38)/.1)*(fight ? .5+.06*Math.sin(t*2.2)+.5*Math.max(rear,lash*.35,feed*1.25)+.5*boil : .5+.08*Math.sin(t*2.2));
      live.charge.value=Math.min(1,.08+.9*rear+.3*lash+.85*feed+.75*boil);
      live.hurt.value=fight?.hit || 0;
      live.boil.value=boil;
      live.front.value=end ? mix(2.1,-.4,smooth((d-end.SET)/.42)) : mix(9,2.1,wounded);
      live.crack.value=end ? smooth((d-end.CRACK)/.24) : 0;
      live.fine.value=end ? smooth((d-end.FINE)/.26) : 0;
      live.gap.value=end ? mix(0,.48,smooth((d-end.GRAIN)/.3)) : 0;
      live.seen.value=smooth((a-.02)/.08);
      const clock=end ? Math.min(d,end.SET+.3)+20 : t;
      const put=(n,x0,y0,x1,y1,w0,w1)=>{
        const landed=mix(Math.pow(Math.max(0,Math.min(1,(a-.06-n*.011)/.15)),3),1,warm), away=(1-landed)*7.5;
        // Each part arrives as a loose drop and only then draws out to its full length.
        const angle=n*2.4+.7, ox=Math.cos(angle)*away, oy=Math.sin(angle)*away*.8, drawn=smooth((landed-.75)/.25);
        ends.value.set([x0+ox,y0+oy,mix(x0,x1,drawn)+ox,mix(y0,y1,drawn)+oy],n*4);
        width.value.set([w0*mix(.6,1,drawn),mix(w0*.6,w1,drawn)],n*2);
      };
      const breath=1+.035*Math.sin(clock*2.1)*loose+.06*rear+.1*feed;
      trunk.forEach(([x0,y0,x1,y1,w0,w1],n)=>put(n,x0,y0,x1+(n===2 ? .12*Math.sin(clock*1.4) : 0),y1,w0*breath,w1*breath));
      const scale=root.scale.x || 1;
      const sx=fight ? (fight.x-fight.boss.x)/scale : 0, sy=fight ? (fight.boss.y-fight.y)/scale+.35 : 0;
      limbs.forEach(([angle,curl],i)=>{
        let x=Math.cos(angle)*.72, y=Math.sin(angle)*.62, turn=angle+(i<4 ? .28*rear*Math.sign(curl) : 0);
        // Swings wide between blows.
        const blow=i>3 ? slam[i-4] : 0;
        if(i>3) turn+=(i===4 ? -1.1 : 1.1)*set*(1-blow);
        const reach=Math.max(blow,i>3 ? lash : 0), side=i===4 ? -1 : 1, bx=x, by=y;
        for(let k=0;k<LINKS;k++){
          turn+=curl*(k ? 1 : .35)+(.3+.2*boil)*Math.sin(clock*(1.25+boil*4)+i*2.1-k*.95);
          const long=[.74,.72,.7][k]*(1+.16*rear+.12*boil), u=(k+1)/LINKS;
          const bow=Math.sin(Math.PI*u)*(.5*side+.12*Math.sin(t*5+i+k*2));
          const nx=mix(x+Math.cos(turn)*long,mix(bx,sx+side*.3,u)+bow,reach), ny=mix(y+Math.sin(turn)*long,mix(by,sy,u),reach);
          const taper=[.27,.17,.1,.02], hold=[.27,.15,.12+.05*blow,.2+.16*blow];
          put(BODY+i*LINKS+k,x,y,nx,ny,mix(taper[k],hold[k],reach),mix(taper[k+1],hold[k+1],reach));
          x=nx; y=ny;
        }
      });
    },{falls:true});
  }
  function train(root){
    const cars=[];
    for(let i=0;i<7;i++){
      const car=node(root);
      cars.push(car);
      comic(box(car,iron,0,-.44,0,3.36,.34,1.46),`
        paint=mix(vec3(.24,.18,.58),vec3(.32,.24,.72),step(.5,fract(own.x*1.8)));
        paint=mix(paint,mix(vec3(.10,.08,.22),vec3(1.,.74,.20),step(.5,fract((own.x+own.y)*3.6))),step(1.18,abs(own.x))*step(abs(own.y),.12));`,.05);
      // Ribbed roof, bright sides and a cream skirt. The engine wears it the other way round.
      comic(box(car,white,0,.16,0,3.06,1.04,1.23),`
        paint=mix(${i ? 'vec3(.10,.72,.68),vec3(.07,.60,.62)' : 'vec3(1.,.90,.68),vec3(1.,.82,.54)'},step(.5,fract(own.x*1.6)));
        paint=mix(paint,${i ? 'vec3(1.,.90,.68)' : 'vec3(1.,.34,.16)'},step(own.y,-.30));
        paint=mix(paint,${i ? 'vec3(.42,.95,.80)' : 'vec3(1.,.34,.16)'},step(.40,own.y)*step(own.y,.505));
        if(own.y>.515) paint=mix(${i ? 'vec3(.42,.92,.80),vec3(.10,.62,.66)' : 'vec3(1.,.90,.68),vec3(1.,.34,.16)'},step(.62,fract(own.x*1.6)));`,.05);
      comic(box(car,black,0,.24,0,3.1,.55,1.25),'paint=vec3(.13,.11,.34);',0);
      for(let j=0;j<6;j++)box(car,j%3?ice:gold,j*.46-1.15,.24,0,.34,.33,1.27,true);
      box(car,0x20f4af,0,-.29,0,3.14,.08,1.29,true);
      for(const x of [-1,1]){
        comic(box(car,iron,x,-.65,0,.62,.26,1.11),i%2 ? 'paint=vec3(.32,.24,.72);' : 'paint=vec3(1.,.70,.24);',.04);
        box(car,ice,x,-.8,0,.51,.06,.98,true);
      }
      if(!i){
        comic(box(car,red,1.66,-.02,0,.73,.85,1.26),'paint=mix(vec3(1.,.34,.16),vec3(1.,.74,.20),step(.6,fract(own.y*2.6+abs(own.z)*1.3)));',.05).rotation.z=.44;
        box(car,white,2,0,0,.19,.22,1.02,true);
      }
    }
    comic(cylinder(cars[0],iron,2.03,.15,0,.36,.36,.14,false,16),'paint=vec3(.24,.18,.58);',.035).rotation.z=Math.PI/2+.44;
    cylinder(cars[0],0xffe9a0,2.06,.165,0,.26,.26,.18,true,16).rotation.z=Math.PI/2+.44;

    // The way in: a tunnel gate far ahead, and rails that lay themselves from it past the ship's left.
    const FAR=34, NEAR=3.1, FOCAL=9, BURST=.17, PACE=230, RETURN=.39;
    const portal={clock:{value:0},glow:{value:0}};
    const gate=new T.Mesh(new T.PlaneGeometry(2.2,2.2),new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:portal,
      vertexShader:`varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p; uniform float clock,glow;
        const vec3 INK=vec3(.04,.05,.11), MINT=vec3(.13,.96,.69);
        void main(){
          float r=length(p), a=atan(p.y,p.x);
          if(r>1.07) discard;
          vec3 color;
          if(r<.78){
            float depth=log(max(r,.02))*2.3-clock*1.5, rib=fract(depth);
            color=mix(vec3(.035,.05,.13),vec3(.07,.14,.25),step(.5,rib))*(.35+.65*smoothstep(0.,.7,r));
            float lamp=abs(fract(a*1.2732+.5)-.5);
            color=mix(color,MINT,step(lamp,.05)*step(rib,.5)*step(.1,r));
            float star=glow*(.62+.13*cos(a*8.+clock*3.)), core=r/max(star,.001);
            color=mix(color,mix(color,vec3(1.,.5,.15),.65),step(core,1.));
            color=mix(color,vec3(1.,.82,.25),step(core,.72));
            color=mix(color,vec3(1.,1.,.93),step(core,.45));
          }else{
            float cell=a*2.5465+clock*.25, part=fract(cell);
            float lit=dot(p/r,vec2(-.45,.89));
            color=mix(vec3(.17,.21,.32),vec3(.27,.33,.46),step(-.2,lit));
            color=mix(color,vec3(.95,.92,.84),step(.55,lit));
            if(mod(floor(cell),4.)<1.) color=mix(vec3(.62,.16,.1),vec3(1.,.3,.15),step(-.2,lit));
            color=mix(color,MINT,step(abs(part-.5),.2)*step(abs(r-.89),.035));
            color=mix(color,INK,step(min(part,1.-part),.05));
            color=mix(color,INK,max(step(r,.81),step(1.,r)));
          }
          gl_FragColor=vec4(color,1.);
        }`
    }));
    root.add(gate);
    const SPAN=48, laid={reach:{value:FAR},tail:{value:FAR}}, bed=new T.BufferGeometry();
    {
      const uv=[], faces=[];
      for(let i=0;i<=SPAN;i++){
        const d=FAR*Math.pow(NEAR/FAR,i/SPAN);
        uv.push(-1,d,1,d);
        if(i) faces.push(i*2-2,i*2-1,i*2,i*2-1,i*2+1,i*2);
      }
      bed.setAttribute('position',new T.Float32BufferAttribute(new Float32Array((SPAN+1)*6),3));
      bed.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      bed.setIndex(faces);
    }
    const rails=new T.Mesh(bed,new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:laid,
      vertexShader:`varying vec2 at; void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 at; uniform float reach,tail;
        void main(){
          if(at.y<reach || at.y>tail) discard;
          float side=abs(abs(at.x)-.72), tie=abs(fract(at.y*.8)-.5);
          vec3 color=vec3(.13,.96,.69);
          if(side>.2){
            if(tie>.24) discard;
            color=tie>.16 ? vec3(.04,.05,.11) : vec3(.27,.33,.46);
          }else if(side>.12) color=vec3(.04,.05,.11);
          gl_FragColor=vec4(color,1.);
        }`
    }));
    rails.frustumCulled=false;
    root.add(rails);
    const level=root.quaternion.clone(), spot=root.position.clone();
    // Where the track runs at a given distance from the eye, and how large things look there.
    function track(d,half){
      const q=Math.max(0,(FAR-d)/FAR), size=FOCAL/d, x=-half*1.05*Math.pow(q,3), y=-1.9*Math.pow(q,2);
      const gx=half*.24, gy=.95;
      return {x:gx*Math.min(1,size*4)*(d/FAR)+x*size,y:gy*(d/FAR)+y*size,size,
        z:(FAR-d)*.34,heading:half*1.05*3*q*q/FAR};
    }
    const place=(thing,x,y,z)=>thing.position.copy(spot.set(x,y,z).applyQuaternion(level));

    function approach(a,t,half){
      const opened=smooth((a-.01)/.09), shut=smooth((a-.41)/.06), front=FAR-PACE*(a-BURST);
      level.copy(root.quaternion).invert();
      const mouth=track(FAR,half);
      gate.visible=opened>0 && shut<1;
      gate.quaternion.copy(level);
      place(gate,mouth.x,mouth.y,-1.5);
      gate.scale.set(opened*(1+.25*Math.sin(opened*Math.PI))*(1-shut*shut),opened*(1+.25*Math.sin(opened*Math.PI))*(1-shut),1);
      portal.clock.value=t;
      portal.glow.value=Math.pow(smooth((a-.05)/(BURST-.05)),2)*(1-smooth((a-BURST-.01)/.05));
      rails.visible=a>.08 && a<.44;
      if(rails.visible){
        laid.reach.value=mix(FAR,NEAR,smooth((a-.08)/.12));
        laid.tail.value=mix(FAR,0,smooth((a-.31)/.1));
        const {position,uv}=bed.attributes;
        for(let i=0;i<=SPAN;i++){
          const at=track(uv.getY(i*2),half), turn=at.heading+Math.atan2(-at.x,FOCAL);
          for(let k=0;k<2;k++){
            const across=(k ? 1 : -1)*.82*at.size;
            position.setXYZ(i*2+k,at.x+across*Math.cos(turn),at.y-.86*at.size,at.z-1.4);
          }
        }
        position.needsUpdate=true;
        rails.quaternion.copy(level);
      }
      const puff=(a-BURST)/.13;
      if(puff>0 && puff<1){
        cloud.visible=true;
        cloud.quaternion.copy(level);
        place(cloud,mouth.x,mouth.y,-1.2);
        cloud.scale.setScalar(2.1);
        steam.burst.value=puff;
        steam.clock.value=t*2;
      }
      cars.forEach((car,i)=>{
        const d=front+i*3.42;
        car.visible=d<FAR && d>NEAR;
        if(!car.visible) return;
        const at=track(d,half), rattle=.03*Math.sin(t*46+i*2)*at.size;
        place(car,at.x,at.y+rattle,at.z);
        car.rotation.set(Math.atan2(-at.y,FOCAL)+.12,-Math.PI/2-at.heading-Math.atan2(-at.x,FOCAL),.05*Math.sin(t*9+i));
        car.quaternion.premultiply(level);
        car.scale.setScalar(at.size);
      });
    }
    // Comes round at full speed, then brakes to the pace it keeps for the fight.
    function noseAt(a){
      if(a>.6) return 27*a-6.1;
      const u=Math.max(0,(a-RETURN)/(.6-RETURN)), v=1-u;
      return -13*v*v*(1+2*u)+55*u*v*v+10.1*u*u*(3-2*u)-5.7*u*u*v;
    }

    // Loose wheels, kept upright whatever the wreck is doing.
    const yard=node(root), wheels=Array.from({length:6},(_,i)=>{
      const wheel=node(yard);
      for(const [color,r,deep,lit] of [[iron,.5,.24,false],[i%2?gold:0x20f4af,.36,.27,true],[iron,.27,.3,false]])
        cylinder(wheel,color,0,0,0,r,r,deep,lit,18).rotation.x=Math.PI/2;
      for(const turn of [0,Math.PI/2]) box(wheel,white,0,0,.16,.62,.09,.06,true).rotation.z=turn;
      return wheel;
    });
    const steam={burst:{value:0},clock:{value:0}};
    const cloud=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:steam,
      vertexShader:`varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p; uniform float burst,clock;
        void main(){
          // Puffs roll outwards and shrink away, so the middle clears first.
          float edge=9.; float lit=0.; float out_=1.-pow(1.-burst,3.);
          for(int i=0;i<18;i++){
            float n=float(i), a=n*2.4+.2*sin(clock+n), ring=mod(n,3.);
            float r=(.24-.035*ring)*smoothstep(0.,.1,burst)*(1.-smoothstep(.2+.08*ring,.68,burst));
            vec2 at=vec2(cos(a),sin(a))*out_*(.34+.17*ring);
            float d=length(p-at)-r;
            if(d<edge){ edge=d; lit=dot((p-at)/max(r,.001),vec2(-.45,.75)); }
          }
          if(edge>0.) discard;
          vec3 color=mix(vec3(.38,.78,.72),vec3(.74,.96,.9),step(-.25,lit));
          color=mix(color,vec3(1.,1.,.96),step(.3,lit));
          gl_FragColor=vec4(mix(color,vec3(.04,.05,.11),step(-.013,edge)),1.);
        }`
    }));
    cloud.position.z=-2;
    root.add(cloud);
    // Where each car ends up: the engine nose down, the rest folded up behind it like an accordion.
    const heap=[[2.5,-.4,-.6],[1.1,.1,1.12],[.05,-.04,-1.15],[-1,.12,1.1],[-2.05,-.05,-1.14],[-3.1,.08,1.08],[-4.95,-.8,.03]];
    let held=0, fit=1, shift=0;
    return Object.assign(({a,t,fight,shatter=0,w,h})=>{
      const end=fight?.death, dying=end ? end.t : 0;
      if(!shatter) held=a;
      const back=end ? 1-Math.pow(1-Math.min(1,dying/end.STOP),2.2) : 0, tidy=end ? smooth((dying-end.STOP)/.3) : 0;
      root.rotation.set(mix(.33,.2,tidy),mix(-.42,-.3,tidy),mix(.16,0,tidy));
      if(end && !shatter){
        // Narrow screens get a smaller wreck, slid across until all of it shows.
        const unit=root.scale.x, room=w/2-26;
        fit=Math.min(1,room*2/(10.4*unit));
        shift=Math.max((-room-root.position.x)/unit+6.4*fit,Math.min(0,(room-root.position.x)/unit-4*fit));
        end.wreck={x:shift*unit,unit:unit*fit};
      }
      gate.visible=rails.visible=yard.visible=false;
      cloud.visible=shatter>0 && shatter<.9;
      if(!fight && a<RETURN+.08){
        approach(a,t,w/2/root.scale.x);
        if(a<RETURN+.01) return;
      }
      const out=1-Math.pow(1-shatter,2.6), swell=end ? smooth((dying-end.TAP-.06)/.22) : 0;
      cars.forEach((car,i)=>{
        const nose=mix(noseAt(held),2.55,back), x=nose-i*3.42;
        car.position.set(x,.5*Math.sin(x*.47+t*.33),-.04*x*x);
        car.rotation.set(0,Math.atan(.08*x),.21*Math.cos(x*.47+t*.33));
        car.scale.setScalar(1);
        car.visible=shatter<.96;
        if(!end) return;
        const [hx,hy,turn]=heap[i], last=i===6;
        const from=last ? end.TAP-.42 : end.STOP-.02, land=last ? end.TAP : end.STOP+(i ? end.EACH*i : .06);
        const raw=Math.min(1,Math.max(0,(dying-from)/(land-from))), k=last ? smooth(raw) : raw*raw;
        // Everything already in the heap jumps each time another car arrives.
        let knock=0;
        for(let n=i;n<6;n++){
          const since=dying-end.STOP-end.EACH*n;
          if(n && since>0) knock+=Math.exp(-since*13)*Math.sin(since*48);
        }
        car.position.set(mix(last ? x-3 : x,hx*fit+shift,k)+.12*knock,mix(car.position.y,hy*fit,k)+.1*knock,mix(car.position.z,0,k));
        car.rotation.set(0,mix(car.rotation.y,0,k),mix(car.rotation.z,turn,k)+.09*knock+(last ? 0 : .035*k*Math.sin(t*2.6+i)));
        car.scale.set(mix(1,.8*fit,k),mix(1,.84*fit,k),mix(1,.84*fit,k));
        car.position.x+=swell*.06*Math.sin(t*97+i*2);
        car.position.y+=swell*.06*Math.sin(t*83+i);
        car.scale.multiplyScalar(1+.12*swell);
        if(!shatter) return;
        const angle=i*2.4+.7, far=1+.5*(i%3);
        car.position.x+=Math.cos(angle)*out*5.6*far;
        car.position.y+=(Math.sin(angle)*3.4+1.6)*out*far-7*shatter*shatter;
        car.rotation.x+=out*(3+i);
        car.rotation.z+=out*(i%2?5:-6);
        car.scale.multiplyScalar(1+.45*out*(i%3===1?1:-.7));
      });
      if(!shatter) return;
      cloud.position.set(0,0,-2);
      cloud.quaternion.set(0,0,0,1);
      cloud.scale.setScalar(4.4*fit);
      steam.burst.value=shatter;
      steam.clock.value=t*2;
      yard.visible=shatter>0 && shatter<.98;
      yard.quaternion.copy(root.quaternion).invert();
      const floor=-(h*.41+root.position.y)/root.scale.x;
      wheels.forEach((wheel,i)=>{
        const side=i%2?1:-1, run=shatter*(1.15+.13*i), beat=run*(2.1-.12*i);
        const hop=Math.abs(Math.cos(beat*Math.PI))*Math.pow(.62,Math.floor(beat+.5));
        wheel.position.set(side*(.6+run*(3.6+i*.7)),floor+.5-floor*hop*(.95+.05*i),2);
        wheel.rotation.z=-side*run*13;
        wheel.scale.setScalar(.8+.12*(i%3)+.35*shatter);
      });
    },{falls:true,ownScale:true});
  }
  function watcher(root){
    const shell=node(root);
    const body=node(shell), lid=node(shell,0,1.55,0);
    comic(cylinder(body,0xff8438,0,.88,0,1.28,1.68,.88,false,24),`
      float panel=floor(turn*12.);
      paint=mix(vec3(1.,.42,.09),vec3(1.,.52,.14),step(.5,luck(panel)));
      paint=mix(paint,vec3(.86,.20,.13),1.-step(-.20,own.y));
      paint=mix(paint,vec3(1.,.80,.36),band(own.y,-.20,-.13));
      paint=mix(paint,vec3(.86,.20,.13),band(own.y,.27,.36));
      paint=mix(paint,vec3(.10,.07,.20),.85*step(fract(turn*12.),.045)*band(own.y,-.13,.27));`,.05);
    comic(cylinder(lid,white,0,0,0,.43,1.28,.48,false,24),`
      paint=mix(vec3(1.,.90,.68),vec3(1.,.82,.54),step(.5,fract(turn*6.)));
      paint=mix(paint,vec3(1.,.42,.20),band(own.y,-.06,.04)+step(.235,own.y)*step(r,.30));`,.05);
    comic(cylinder(body,iron,0,.31,0,1.72,1.61,.34,false,24),`
      paint=mix(vec3(.16,.17,.44),vec3(.22,.24,.56),step(.5,luck(floor(turn*16.))));
      if(band(own.y,-.10,.02)*step(.62,fract(turn*16.))>.5) paint=vec3(.43,.98,1.);`,.05);
    comic(ring(body,gold,1.72,.29,.09),HOOP,.035);
    const eye=node(shell,0,.87,1.49);
    eye.rotation.x=Math.PI/2;
    comic(cylinder(eye,black,0,0,0,.63,.69,.32),'paint=mix(vec3(.15,.17,.42),vec3(.24,.27,.62),band(r,.565,.60));',.045);
    const lens=cylinder(eye,ice,0,.19,0,.5,.5,.08,true);
    // Shared with the huge eye on the way in, in units of the lens: a rim, twelve wedges and a glint.
    const IRIS=`vec3 iris(vec2 q,vec3 tint){
      float r=length(q);
      vec3 color=tint*(.80+.20*step(.5,fract(atan(q.y,q.x)*.95493)));
      color=mix(color,mix(vec3(.10,.42,.80)*tint.b,vec3(.95,.46,.10),step(tint.b,tint.r)),step(.425,r));
      color=mix(color,mix(tint,vec3(1.),.7),step(.325,r)*step(r,.35));
      return mix(color,vec3(1.),step(length((q-vec2(-.25,.26))*vec2(1.,1.25)),.085));
    }`;
    const glow={value:lens.material.color.clone()};
    lens.material=new T.ShaderMaterial({
      uniforms:{glow},vertexShader:LIFT,
      fragmentShader:'varying vec3 own; uniform vec3 glow;'+IRIS+'void main(){gl_FragColor=vec4(iris(vec2(own.x,-own.z),pow(glow,vec3(.4545))),1.);}'
    });
    lens.material.color=glow.value;
    const lit=glow.value.clone(), alert=lit.clone().set(0xffd140), dead=lit.clone().set(0x24506b);
    const pupil=cylinder(eye,black,0,.25,0,.29,.29,.08);
    const cracks=[[.02,.05,.5,.5],[.19,-.2,.36,1.9],[-.2,-.1,.34,-.5],[-.13,.27,.3,1.25],[.27,.16,.27,-.35],[-.33,.1,.2,.8]].map(([x,z,long,turn])=>{
      const crack=box(eye,white,x,.32,z,long,.03,.045,true);
      crack.rotation.y=turn;
      return crack;
    });
    const chains=[], length=.41, front=7, release=1.95;
    for(let i=0;i<9;i++){
      let joint=node(root);
      joint.rotation.y=tau*i/9;
      joint=node(joint,1.3,.23);
      const chain=[];
      for(let j=0;j<7;j++){
        joint=node(joint,0,j?-length:0,0);
        const link=cylinder(joint,j===6?ice:j%2?gold:iron,0,-.2,0,.14-j*.012,.127-j*.012,length,j===6,6);
        if(j===6) comic(link,'paint=mix(vec3(.43,.98,1.),vec3(.10,.55,.95),step(own.y,-.02));',.03);
        else comic(link,j%2 ? 'paint=mix(vec3(1.,.62,.16),vec3(.90,.30,.10),band(own.y,.08,.15));' : 'paint=vec3(.22,.24,.58);',.03);
        chain.push({joint,link});
      }
      chains.push(chain);
    }
    // The way in: a shuttered eye flies in, opens and hunts for the ship.
    const HUNT=.185, FIND=.255, LOCK=.285, HULL=.335, LEGS=.41;
    const stare={open:{value:0},slit:{value:0},wide:{value:0},lock:{value:0},look:{value:[0,0]}};
    const flat=fragment=>{
      const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
        transparent:true,depthWrite:false,uniforms:stare,
        vertexShader:`varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 p; uniform float open,slit,wide,lock; uniform vec2 look;
          const vec3 ICE=vec3(.45,.98,1.), GOLD=vec3(1.,.82,.25), INK=vec3(.04,.043,.11);`+IRIS+fragment
      }));
      mesh.visible=false;
      root.add(mesh);
      return mesh;
    };
    // The same lens as the one on the hull, seen up close: housing .63, ring .5 and pupil .29, on a scale of .5 to .63.
    const orb=flat(`
      float cut(vec2 q){ return length(q)*cos(mod(atan(q.x,q.y),.5236)-.2618)/.9659; }
      void main(){
        float r=cut(p), aa=fwidth(r)*.7, gap=abs(p.y)-open*(1.-.35*p.x*p.x);
        if(r>.535) discard;
        vec3 color=vec3(.15,.17,.42);
        color=mix(color,iris(p*1.26,mix(ICE,GOLD,lock)),1.-smoothstep(.397-aa,.397+aa,r));
        float hole=cut(p-look);
        color=mix(color,INK,1.-smoothstep(wide-aa,wide+aa,hole));
        // Two shutters in the hull's paint, with light leaking between them before they part.
        float glare=1.-smoothstep(.05,.14,open);
        color=mix(color,vec3(.8,1.,1.),glare);
        if(gap>0. || glare>0. && abs(p.x)>.46*slit){
          color=p.y>0. ? vec3(1.,.42,.09) : vec3(.86,.20,.13);
          if(p.y>0. && r>.34 && p.x<p.y*.5) color=vec3(1.,.66,.26);
          color=mix(INK,color,step(.016,abs(gap)));
        }
        color=mix(color,INK,step(.425,r));
        color=mix(color,vec3(.15,.17,.42),step(.437,r));
        color=mix(color,vec3(1.,.62,.16),step(.485,r));
        color=mix(color,INK,step(.518,r));
        gl_FragColor=vec4(color,1.);
      }`);
    const brackets=flat(`
      void main(){
        vec2 q=abs(p);
        vec2 bar=vec2(.1,.16);
        // Corners only, with bars of one thickness on a frame wider than it is tall.
        bool across=q.y>1.-bar.y && q.x>.66, upright=q.x>1.-bar.x && q.y>.46;
        if(!across && !upright) discard;
        gl_FragColor=vec4(GOLD,1.);
      }`);
    const cone=new T.BufferGeometry();
    cone.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(12),3));
    cone.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1,1,1],2));
    cone.setIndex([0,1,2,1,3,2]);
    const shine={power:{value:0},lock:stare.lock};
    const beam=new T.Mesh(cone,new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:shine,
      vertexShader:`varying vec2 at; void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 at; uniform float power,lock;
        void main(){
          vec3 color=mix(vec3(.43,.98,1.),vec3(1.,.82,.25),lock);
          float core=step(abs(at.x-.5),.27);
          gl_FragColor=vec4(color,power*(.13+.12*core)*(1.-.55*at.y));
        }`
    }));
    beam.frustumCulled=false;
    beam.visible=false;
    root.add(beam);

    // The three legs facing the ship extend from their own sockets. Keep the
    // swaying joints as the rest pose, and bend the same links around the hull.
    const point=()=>root.position.clone();
    const down=point().set(0,-1,0), origin=point(), wrist=point(), aim=point();
    const from=point(), to=point(), local=point(), axis=point();
    const inverse=root.matrixWorld.clone(), hull=point(), bank=root.quaternion.clone();
    function grip(now,ship,pose,w,h){
      const reach=smooth(now/.42)*(1-smooth((now-release)/.3));
      if(!reach) return;
      const curl=smooth((now-.31)/.14)*(1-smooth((now-release)/.1));
      // Retract from the release point while the ship spins away.
      if(now<=release){
        hull.set(pose.x-w/2,h/2-pose.y,0);
        bank.copy(ship.quaternion);
      }
      root.updateMatrixWorld(true);
      const onShip=(p,x,y,z)=>p.set(x,y,z).multiplyScalar(pose.s).applyQuaternion(bank).add(hull);
      for(let side=-1;side<=1;side++){
        const chain=chains[front+side];
        // The first link stays tucked under the rim, even when the shell tilts.
        origin.setFromMatrixPosition(chain[1].joint.matrixWorld);
        from.copy(origin);
        if(side) onShip(wrist,side*.77,.21,-.38);
        else onShip(wrist,0,-.02,-1.2);
        for(let j=1;j<chain.length;j++){
          const {joint,link}=chain[j];
          if(j<5){
            const u=j/4, arch=Math.sin(u*Math.PI);
            aim.lerpVectors(origin,wrist,u);
            aim.x+=arch*pose.s*(side*.55+.17*Math.sin(now*7-u*5+side));
          } else if(side){
            // Curl around the trailing edges of the wings as the ship banks.
            if(j===5) onShip(aim,side*.8,-.24,.43);
            else onShip(aim,side*mix(.93,.54,curl),mix(-.55,.2,curl),.83);
          } else {
            // The middle leg cradles the underside, clear of the cockpit.
            if(j===5) onShip(aim,0,-.24,-.74);
            else onShip(aim,0,mix(-.54,-.18,curl),.46);
          }
          // Both links at a hinge share one world point throughout the blend.
          to.set(0,-length,0).applyMatrix4(joint.matrixWorld).lerp(aim,reach);
          inverse.copy(joint.matrixWorld).invert();
          local.copy(from).applyMatrix4(inverse);
          from.copy(to);
          to.applyMatrix4(inverse);
          axis.subVectors(to,local);
          link.position.lerpVectors(local,to,.5);
          link.scale.y=axis.length()/length;
          link.quaternion.setFromUnitVectors(down,axis.normalize());
        }
      }
    }
    const level=root.quaternion.clone(), spot=point(), socket=point();
    // Runs after the ship has its final place for the frame, so the searchlight lands on it.
    function hunt(a,t,pose,w,h){
      level.copy(root.quaternion).invert();
      const unit=root.scale.x, shrink=smooth((a-HULL)/.07);
      const place=(mesh,x,y,z,size)=>{
        mesh.position.copy(spot.set(x,y,z).applyQuaternion(level));
        mesh.quaternion.copy(level);
        mesh.scale.setScalar(size);
      };
      const wake=smooth((a-.125)/.045), blink=Math.exp(-Math.pow((a-.245)/.009,2));
      stare.slit.value=smooth((a-.065)/.04);
      stare.open.value=.012+.6*wake*(1-.96*blink);
      const caught=smooth((a-LOCK)/.012);
      stare.wide.value=mix(mix(mix(.23,.28,smooth((a-FIND)/.03)),.15,caught),.23,shrink);
      stare.lock.value=caught;
      // The real lens sits off the root's centre, so the huge eye shrinks into wherever it has turned to.
      eye.getWorldPosition(socket);
      const inside=Math.max(0,(-w/2+10-root.position.x)/unit+1.15)*(1-shrink);
      const ex=(socket.x-root.position.x)/unit, ey=(socket.y-root.position.y)/unit;
      const near=Math.min(1,Math.max(0,(a-.015)/.075)), come=smooth(near)+.16*Math.sin(near*Math.PI);
      orb.visible=near>0 && a<HULL+.07;
      place(orb,ex*shrink+inside,mix(.6,ey,shrink),3.4,mix(2.1,1.26,shrink)*come);

      const x0=root.position.x+(ex*shrink+inside)*unit, y0=root.position.y+mix(.6,ey,shrink)*unit;
      const shipX=pose.x-w/2, shipY=h/2-pose.y, over=smooth((a-HUNT)/.045), found=smooth((a-FIND)/.028);
      const tx=mix(mix(-w*.6,w*.62,over),shipX,found), ty=mix(mix(-h*.42,-h*.2,over),shipY,found);
      const dx=tx-x0, dy=ty-y0, far=Math.hypot(dx,dy) || 1;
      stare.look.value=[dx/far*.105*wake*(1-shrink),dy/far*.105*wake*(1-shrink)];
      shine.power.value=smooth((a-.16)/.02)*(1-smooth((a-.35)/.04))*(1-blink);
      beam.visible=shine.power.value>0;
      if(beam.visible){
        root.updateMatrixWorld(true);
        inverse.copy(root.matrixWorld).invert();
        const long=Math.max(w,h)*1.5, spread=pose.s*1.25/Math.max(far,h*.3), nx=-dy/far, ny=dx/far;
        [[-.12*unit,0],[.12*unit,0],[-spread*long,long],[spread*long,long]].forEach(([side,reach],i)=>{
          spot.set(x0+dx/far*reach+nx*side,y0+dy/far*reach+ny*side,root.position.z+3.2*unit).applyMatrix4(inverse);
          cone.attributes.position.setXYZ(i,spot.x,spot.y,spot.z);
        });
        cone.attributes.position.needsUpdate=true;
      }
      const held=smooth((a-LOCK)/.03);
      brackets.visible=a>LOCK && a<.44;
      if(brackets.visible){
        place(brackets,(shipX-root.position.x)/unit,(shipY-root.position.y)/unit,(1450+400)/unit,pose.s*(1.35+1.1*(1-held)+.05*Math.sin(t*14))/unit*(1-smooth((a-.41)/.03)));
        brackets.scale.y*=.62;
      }
    }

    let gaze=0, tilt=0, before=0, stopped=0;
    const lean=root.rotation.clone();
    const animate=({a,t,fight,shatter=0,h})=>{
      const end=fight?.death, dying=end ? end.t : 0;
      const step=Math.min(.05,Math.max(0,t-before));
      before=t;
      if(!shatter) stopped=t;
      const now=fight?.grab?.t ?? 0, looking=smooth((now-.7)/.15)*(1-smooth((now-1.85)/.15));
      // Rears back before the lash, then leans in for a closer look.
      const lunge=fight ? .3*smooth((now-.2)/.2)*(1-smooth((now-1.9)/.3))-.22*smooth(now/.12)*(1-smooth((now-.15)/.15)) : 0;
      pupil.scale.set(1+.45*looking,1,1+.45*looking);
      const follow=1-Math.exp(-step*26), fear=end ? smooth((dying-end.SELF)/.12) : 0, dark=end ? smooth((dying-end.CRACK)/.3) : 0;
      gaze+=((end?.look?.x || 0)-gaze)*follow;
      tilt+=((end?.look?.y || 0)-tilt)*follow;
      if(!shatter){
        root.rotation.set(lunge+.09+.12*Math.sin(t)*(1-fear)+.2*tilt,.7-1.5*a+.4*gaze,.14*Math.sin(t*1.3)+.035*fear*Math.sin(t*71)+.3*dark);
        lean.copy(root.rotation);
      }else{
        const settle=1-smooth(shatter/.18);
        root.rotation.set(lean.x*settle,lean.y*settle,lean.z*settle);
      }
      // Dizzy once it has come loose.
      pupil.position.x=shatter ? .16*Math.cos(t*15) : .17*gaze;
      pupil.position.z=shatter ? .16*Math.sin(t*15) : .17*tilt;
      if(end) pupil.scale.setScalar(shatter ? .7 : mix(1.15,.42,fear));
      const entering=!fight && !shatter && a<.6, hull=entering ? smooth((a-HULL)/.05) : 1;
      if(!entering) for(const mesh of [orb,brackets,beam]) mesh.visible=false;
      shell.visible=hull>0;
      shell.scale.setScalar(entering ? Math.max(.001,.72+.28*hull+.1*Math.sin(hull*Math.PI)) : 1);
      lens.material.color.copy(lit);
      if(entering) lens.material.color.lerp(alert,1-smooth((a-.42)/.05));
      if(end) lens.material.color.lerp(dead,shatter ? 0 : dark*(.8+.2*Math.sin(t*9)));
      cracks.forEach((crack,i)=>{ crack.visible=!!end && (shatter>0 || dying>end.CRACK+i*.03); });
      const out=1-Math.pow(1-shatter,2.4), drop=shatter*shatter;
      lid.position.set(-1.7*out,1.55+4.6*out-3*drop,0);
      lid.rotation.set(out*5,0,out*7);
      body.position.set(1.9*out,.9*out-9*drop,-2*out);
      body.rotation.set(-out*2.4,0,-out*3);
      body.visible=lid.visible=shatter<.97;
      // The eye hits the camera glass, sticks, then slides off it.
      const fly=smooth(shatter/.24), hit=Math.max(0,shatter-.24), flat=Math.exp(-hit*22)*(hit>0 ? 1 : 0), slide=Math.max(0,shatter-.42);
      eye.position.set(-1.15*fly,.87+.5*Math.sin(Math.min(1,shatter/.24)*Math.PI)-1*fly-3.2*slide-26*slide*slide,mix(1.49,6,fly));
      eye.scale.set((1+.85*fly)*(1+.28*flat),1+.85*fly,(1+.85*fly)*(1-.2*flat*Math.cos(hit*70)));
      eye.rotation.set(Math.PI/2,mix(0,tau,fly)+1.4*slide,0);
      eye.visible=shatter<.98;
      chains.forEach((chain,i)=>chain.forEach(({joint,link},j)=>{
        joint.rotation.z=(j===0?.31:0)+.29*Math.sin(t*2+i*.64-j*.62);
        if(!j){
          const fallen=end ? Math.max(0,dying+t-stopped-end.LEGS-end.EACH*((i*4)%9)) : 0;
          joint.position.set(1.2*fallen,1.1*fallen-11*fallen*fallen,0);
          joint.rotation.z+=fallen*(i%2?5:-4);
          joint.visible=joint.position.y*root.scale.x>-h*.75;
        }
        if(entering){
          // Each leg drops out coiled and whips open.
          const k=Math.min(1,Math.max(0,(a-LEGS-.016*((i*4)%9))/.05)), out_=smooth(k);
          joint.rotation.z+=(1-out_)*(j ? .95 : .5)-.24*Math.sin(k*Math.PI)*(j ? 1 : 0);
          if(!j){
            joint.visible=k>0;
            joint.scale.setScalar(Math.max(.001,Math.min(1,k*3)));
          }
        }else if(!j) joint.scale.setScalar(1);
        if(i>=front-1 && j){
          link.position.set(0,-.2,0);
          link.quaternion.identity();
          link.scale.y=1;
        }
      }));
    };
    return Object.assign(animate,{grip,hunt,falls:true,ownScale:true});
  }
  // Half-width and half-height of each boss, in its own units.
  const extents=[[1.3,1.3],[2.7,1.25],[1.35,1.9],[2.1,1.5],[2.1,1.9],[6.4,1.1],[1.8,2.1],[1.6,1.45]];
  // During a fight the visitor flies the ship, so the scripted pass gives way.
  function steer(ship,pose,fight){
    const k=smooth(fight.k);
    pose.x=mix(pose.x,fight.x,k);
    pose.y+=fight.pose.y*k;
    ship.rotation.z=mix(ship.rotation.z,-Math.max(-.6,Math.min(.6,fight.v*.55))-fight.pose.roll,k);
    ship.rotation.y=mix(ship.rotation.y,0,k);
  }
  const builders=[prism,manta,hourglass,blackHole,tangle,train,watcher,reagent];
  const cache=[];
  let current;
  function prepare(i){
    if(!cache[i]){
      const root=node(scene);
      root.visible=false;
      cache[i]={root,animate:builders[i](root)};
    }
    return cache[i].root;
  }
  function draw(frame,ship,pose,t,w,h,fight){
    flare.value=fight?.hit || 0;
    if(!frame){
      if(fight) steer(ship,pose,fight);
      if(fight?.over && current?.animate.falls){
        card.hidden=true;
        const last={a:1,t,fight,shatter:1-fight.k,pose,w,h,u:Math.min(w,h)};
        current.animate(last);
        current.animate.weave?.(last);
        return;
      }
      if(current) current.root.visible=false;
      current=null;
      card.hidden=true;
      return;
    }
    const {st,a}=frame, i=st.idx;
    if(current!==cache[i] || !current){
      if(current)current.root.visible=false;
      prepare(i);
      current=cache[i];
      current.root.visible=true;
      card.hidden=false;
      card.innerHTML='<small></small><b></b>';
      card.firstChild.textContent=i ? st.num : 'Incoming: blast from the past';
      card.lastChild.textContent=st.label;
      card.style.setProperty('--accent',st.accent);
    }
    const {root,animate}=current;
    const fade=smooth(a/.18)*smooth((1.19-a)/.19);
    const pass=smooth((a-.66)/.43);
    const u=Math.min(w,h);
    const fly=smooth(a/.6);
    const sway=Math.sin(a*Math.PI)*fade;
    const side=i%2?1:-1;
    const size=[.15,.119,.146,.157,.126,.117,.136,.147][i];
    const px=[0,.36-.55*a,.17*Math.cos(a*4),-.26+.39*a,.32-.52*a,0,-.3+.53*a,.31-.46*a][i];
    const py=[.06,.07+.31*pass,.09,.07,.02+.23*pass,.08,.18-.09*fly,.045][i];
    card.style.opacity=String(smooth(a/.11)*smooth((.95-a)/.19));
    root.position.set(w*px,h*py,-1450);
    root.scale.setScalar(animate.ownScale ? u*size*(1+pass*.52)*smooth((1.19-a)/.19)
      : u*size*(.28+.72*fly+pass*.52)*fade);
    animate({a,t,fight,pose,w,h,u});
    if(fight){
      root.position.x+=fight.dx;
      root.position.y+=fight.dy;
      const knock=fight.hit*u*.012;
      root.position.x+=Math.sin(t*90)*knock+fight.push.x*fight.recoil*u*.035;
      root.position.y-=fight.push.y*fight.recoil*u*.035;
      root.scale.multiplyScalar(1+.07*fight.hit);
    }
    const [ex,ey]=extents[i];
    st.boss={x:root.position.x+w/2,y:h/2-root.position.y,rx:root.scale.x*ex,ry:root.scale.x*ey};
    if(i){
      const bank=i===5 ? -.57 : .48*side;
      ship.rotation.z+=sway*bank;
      ship.rotation.y-=sway*bank*.87;
      pose.x+=sway*w*.145*side;
      pose.y+=h*fade*(i===6?.06:-.035);
      pose.s*=1-.22*fly*fade;
    }
    if(fight) steer(ship,pose,fight);
    else if(a<.6) animate.hunt?.(a,t,pose,w,h);
    animate.weave?.({a,t,fight,pose,w,h});
    if(fight?.grab) animate.grip?.(fight.grab.t,ship,pose,w,h);
  }
  card.hidden=true;
  return Object.assign(draw,{prepare});
};
