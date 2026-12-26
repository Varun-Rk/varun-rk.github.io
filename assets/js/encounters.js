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
  // A manta with a scorpion's tail. It passes overhead, turns in the distance and comes back.
  function manta(root){
    const live={clock:{value:0},heat:{value:0},hurt:{value:0},torn:{value:0},flap:{value:1},limp:{value:0},xray:{value:0},burn:{value:0}};
    const body=node(root);
    const wings=new T.Mesh(new T.PlaneGeometry(2,1,64,12),new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:live,
      vertexShader:`varying vec2 q; varying vec3 v; uniform float clock,flap,limp;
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
          vec4 eye=modelViewMatrix*vec4(p,1.);
          v=eye.xyz; gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`varying vec2 q; varying vec3 v; uniform float heat,hurt,torn,xray,burn,clock;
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
          float light=.68+.32*max(0.,dot(n,normalize(vec3(-.3,.82,.48))));
          vec3 color=mix(vec3(1.,.27,.12),vec3(.68,.13,.26),step(.333,c))*light;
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
          color=mix(vec3(.04,.03,.1),color,smoothstep(.012,.02,rim));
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
          gl_FragColor=vec4(mix(color,vec3(1.),hurt*.7),1.);
        }`
    }));
    wings.frustumCulled=false;
    body.add(wings);
    // The wings meet at the nose, with a dark ridge and an eye on either side.
    const eyes=[], whiteLight=new T.Color(0xffffff);
    for(const side of [-1,1]){
      const half=node(body);
      half.scale.x=side;
      const nose=[0,0,1.46], top=[0,.59,.12], ridge=[.62,.39,.26], tail=[0,.08,-1.53];
      facet(half,iron,nose,top,ridge);
      facet(half,black,tail,ridge,top);
      facet(half,0x28304c,nose,ridge,[.62,0,.26]);
      facet(half,0x28304c,tail,[.62,0,.26],ridge);
      // Place each lens in the plane of its cheek using the two edges from the nose.
      const lens=(scale,lift,color)=>{
        const points=[[.18,.54],[.23,.58],[.48,.65],[.44,.56],[.26,.51],[.19,.51]];
        const vertices=points.flatMap(([x,y])=>{
          const r=.32+(x-.32)*scale, t=.57+(y-.57)*scale-r;
          return nose.map((v,i)=>v+r*(ridge[i]-v)+t*(top[i]-v)+(i===1?lift:0));
        });
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        geo.setIndex([0,1,2,0,2,3,0,3,4,0,4,5]);
        return part(half,geo,color,0,0,0,true);
      };
      lens(1.34,.009,black);
      const eye=lens(1,.018,gold);
      eye.material=eye.material.clone();
      eyes.push(eye);
    }
    const spot=()=>root.position.clone().set(0,0,0);
    const base=spot(), one=spot(), two=spot(), tip=spot(), at=spot(), last=spot();
    // The tail is one whip along a curve, so it can coil over the wing and reach the ship.
    const whip=new T.Mesh(new T.PlaneGeometry(2,1,2,56),new T.ShaderMaterial({
      side:T.DoubleSide,
      uniforms:{clock:live.clock,heat:live.heat,hurt:live.hurt,a:{value:base},b:{value:one},c:{value:two},d:{value:tip}},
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
      fragmentShader:`varying vec2 q; varying float along; uniform float clock,heat,hurt;
        void main(){
          float x=q.x, k=q.y;
          // Dark articulated plates with a charge moving down the spine.
          vec3 color=mix(vec3(.12,.15,.25),vec3(.32,.38,.5),step(0.,x));
          float joint=fract(k*18.);
          float pulse=smoothstep(.45,1.,fract(along*.45-clock*(1.+heat)));
          vec3 glow=mix(vec3(1.,.68,.17),vec3(.65,1.,1.),heat);
          color=mix(color,glow,step(.67,fract(k*6.))*(.7+.3*pulse));
          color=mix(color,glow,heat*step(abs(x),.23));
          color*=.45+.55*step(.09,joint);
          color=mix(vec3(.04,.03,.1),color,step(abs(x),mix(.84,.7,k)));
          gl_FragColor=vec4(mix(color,vec3(1.),hurt*.7),1.);
        }`
    }));
    whip.frustumCulled=false;
    root.add(whip);
    const sting=new T.Mesh(new T.PlaneGeometry(1,1.6),new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:live,
      vertexShader:`varying vec2 q;
        void main(){ q=position.xy+vec2(0.,.5); gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy+vec2(0.,.5),0.,1.); }`,
      fragmentShader:`varying vec2 q; uniform float heat,hurt;
        void main(){
          float x=abs(q.x), y=q.y;
          float width=min(.088+.55*y,.29*(1.25-y));
          if(x>width) discard;
          vec3 color=mix(vec3(.13,.19,.33),vec3(.4,.53,.68),step(0.,q.x));
          vec3 glow=mix(vec3(1.,.71,.19),vec3(.73,1.,1.),heat);
          color=mix(color,glow,step(width-.035,x));
          color=mix(color,glow,step(x,.035)*heat);
          gl_FragColor=vec4(mix(color,vec3(1.),hurt*.7),1.);
        }`
    }));
    root.add(sting);
    // Flames left along the fall. They turn from yellow to smoke as they age.
    const FALL=1/.75, LIFE=.5;
    const puff=new T.BufferGeometry();
    puff.setAttribute('position',new T.Float32BufferAttribute([1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],3));
    puff.setIndex([0,2,4,2,1,4,1,3,4,3,0,4,2,0,5,1,2,5,3,1,5,0,3,5]);
    const heatOf=[0xfff3a0,0xffc02e,0xff7a1c,0xe03a22,0x5a4a66,0x3b3350].map(color=>new T.MeshBasicMaterial({color}));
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
    let lean=1, before=0, resting=null;
    const animate=({a,t,fight,shatter=0,w,h,u})=>{
      const dt=Math.min(.05,Math.max(0,t-before)); before=t;
      const back=smooth((a-.32)/.24);
      if(shatter){
        const ship=fight.x-w/2;
        resting ||= {x:root.position.x,y:root.position.y,s:root.scale.x,ship,side:ship>0?-1:1};
        root.scale.setScalar(path(shatter,w,h,root.position));
        root.position.z=mix(-1450,1100,smooth(shatter/.4));
      } else resting=null;
      if(a<.6){
        const near=1-Math.pow(1-Math.min(1,a/.32),2.2);
        const k=back>0 ? mix(.3,1,back) : 6.2*Math.pow(.3/6.2,near);
        root.scale.setScalar(u*.119*k);
        root.position.x=w*(back>0 ? mix(-.17,0,back)-.1*Math.sin(back*Math.PI) : mix(.16,-.17,near));
        root.position.y=h*(back>0 ? mix(.25,.075,back) : mix(1.05,.25,near));
      }
      const yaw=Math.PI*(1-back), turn=Math.sin(back*Math.PI);
      const u1=fight?.whip?.u ?? 0, side=fight?.whip?.side ?? 1;
      const end=fight?.death, dying=end ? end.t : 0;
      const stuck=end ? smooth((dying-end.STAB+.07)/.07) : 0, limp=end ? smooth((dying-end.LIMP)/.22) : 0;
      const zap=stuck*(1-limp);
      const coil=end ? 1-stuck : fight ? smooth(u1/.2)*(1-smooth((u1-.25)/.06)) : 0;
      const stab=end ? 0 : fight ? smooth((u1-.25)/.07)*(1-smooth((u1-.62)/.2)) : 0;
      lean+=(side-lean)*Math.min(1,dt*7);
      live.clock.value=t;
      live.heat.value=Math.max(coil,stab*(.6+.4*Math.sin(t*26)),zap)*(1-limp);
      live.hurt.value=fight?.hit || 0;
      live.torn.value=fight?.finisher || shatter ? 1 : 0;
      live.flap.value=end ? mix(1+.5*zap,.18,limp) : 1;
      live.limp.value=limp*(1-.6*shatter);
      // Three long flashes rather than a flicker.
      live.xray.value=stuck===1 && limp===0 && (dying-end.STAB)%.27<.13 ? 1 : 0;
      live.burn.value=.34*limp+.5*shatter;
      for(const eye of eyes) eye.material.color.set(gold).multiplyScalar(.32+.68*smooth((a-.48)/.1)).lerp(whiteLight,live.heat.value).multiplyScalar(1-.85*limp);
      root.rotation.set(0,0,-.75*turn+.1*Math.sin(t*1.2)*back+zap*.09*Math.sin(t*79)+(shatter ? resting.side*(13*shatter*shatter+2*shatter) : 0));
      root.position.x+=zap*root.scale.x*.07*Math.sin(t*97);
      root.position.y-=limp*(1-Math.min(1,shatter*8))*root.scale.x*.3;
      body.rotation.set(.82-.12*coil+.1*stab+.5*zap+.3*limp+shatter*2.4,yaw,shatter*3.5);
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
    return Object.assign(animate,{falls:true});
  }
  function hourglass(root){
    const halves=[], bulbs=[], broken={gap:{value:0},burst:{value:0},clock:{value:0},hurt:{value:0}};
    for(const side of [-1,1]){
      const half=node(root);
      half.rotation.z=side===1?0:Math.PI;
      cylinder(half,iron,0,1.82,0,1.44,1.31,.26);
      ring(half,gold,1.4,1.85,.085);
      ring(half,0xffbbff,1.24,1.64);
      const glass=cylinder(half,0xc79cff,0,.84,0,1.17,.08,1.68,false,24);
      glass.material=glass.material.clone();
      Object.assign(glass.material,{transparent:true,opacity:.22,depthWrite:false});
      bulbs.push(glass,cylinder(half,0xd391ff,0,.45,0,.58,.045,.89,true,24));
      halves.push({half,side});
    }
    const posts=Array.from({length:4},(_,i)=>{
      const post=node(root);
      post.rotation.y=i*tau/4;
      cylinder(post,gold,1.25,0,0,.067,.067,3.55);
      cylinder(post,white,1.25,0,0,.12,.12,.38);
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
    const glassware=shards(root,skin,broken,`vec3 color=mix(vec3(.52,.3,.95),vec3(.83,.62,1.),step(.25,f));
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
    const AFTER=1/.9, down=root.position.clone(), facing=root.quaternion.clone();
    let held=0;
    let before=0, clock=0;
    return Object.assign(({a,t,fight,shatter=0,w,h})=>{
      const end=fight?.death, dying=end ? end.t : 0;
      const back=end ? smooth((dying-end.REWIND)/(end.RETURN-end.REWIND)) : 0;
      const hit=end ? Math.max(0,dying-end.STRIKE) : 0;
      // Time stops, runs backwards, then holds its breath until the shots land.
      const pace=!end ? 1 : dying<end.REWIND ? 0 : dying<end.RETURN ? -5 : hit ? 2.5 : 0;
      clock+=Math.min(.05,Math.max(0,t-before))*pace;
      before=t;
      if(!fight?.over) held=a;
      root.rotation.set(.15,.78+.22*Math.sin(clock*.8),Math.PI*smooth((held-.44)/.52)-.16+2*tau*back+(hit ? .05*Math.sin(t*83) : 0),'ZXY');
      const cracked=hit>0 || shatter>0, burst=Math.min(1,shatter*1.15), out=1-Math.pow(1-burst,2.4);
      // Falls down the screen however far the hourglass is tipped.
      down.set(0,-9*burst*burst,0).applyQuaternion(facing.copy(root.quaternion).invert());
      sand.forEach((grain,i)=>{
        const u=clock*.4+i/34, y=1.6-3.2*(u-Math.floor(u)), far=1+out*(3+2*Math.sin(i*5));
        grain.visible=burst<1;
        grain.position.set(y*.49*Math.cos(i*8)*far+out*2*Math.cos(i*3),y*far,y*.45*Math.sin(i*8)*far).add(down);
        grain.scale.setScalar(1+out);
      });
      bulbs.forEach((bulb,i)=>{ bulb.visible=i%2 ? !shatter : !cracked; });
      glassware.visible=cracked && burst<1;
      broken.gap.value=.35*Math.min(1,hit/.3);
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
    },{falls:true});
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
  // A luminous disk folds around a dark centre. The last world uses a
  // rotating cloud field, foreshortened at the limb, and an inclined ice belt.
  function blackHole(root){
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{clock:{value:0},spin:{value:0},heat:{value:0},blast:{value:0},torn:{value:0},feed:{value:0},strain:{value:0}},
      vertexShader:`varying vec2 q;
        void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 q; uniform float clock,spin,heat,blast,torn,feed,strain;
        float band(float d,float s){return exp(-abs(d)*s);}
        void main(){
          vec2 p=q; float d=length(p);
          float radius=.29;
          float angle=atan(p.y,p.x);
          radius*=1.+strain*(.05*sin(angle*5.+clock*41.)+.035*sin(angle*9.-clock*57.));
          float alpha=0.; vec3 col=vec3(0.);
          float rim=band(d-radius,19.-11.*blast);
          col=vec3(.017,.006,.047)+vec3(1.,.44,.07)*rim;
          alpha=d<radius?1.:rim;
          // Light it can't hold down splits the dark open.
          float seam=abs(sin(p.x*23.+3.*sin(p.y*19.+clock*2.))+sin(p.y*27.+2.*sin(p.x*17.)));
          col+=vec3(.75,.92,1.)*strain*(1.-smoothstep(.0,.05+.32*strain,seam))*step(d,radius);
          col+=vec3(.35,.7,1.)*rim*strain*1.4;
          col+=vec3(1.,.97,.55)*band(d-radius,135.)+vec3(1.,.9,.7)*rim*(.35*heat+blast);
          float y=p.y;
          y-=.24*exp(-p.x*p.x*8.)*smoothstep(0.,.17,p.y);
          float e=length(vec2(p.x,y/.18));
          float turn=spin;
          // The rings slide inwards as the hole swallows them.
          float at=e+.46*feed;
          float streak=sin(190.*at+3.*sin(angle*6.+turn)+turn*2.);
          float rings=smoothstep(.52,.59,e)*(1.-smoothstep(.88,.98,at));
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
          float flare=(1.-feed)*band(p.y,28.-14.*blast)*(1.-smoothstep(.32,.99,abs(p.x)));
          col+=vec3(1.,.72,.23)*flare;alpha=max(alpha,flare);
          gl_FragColor=vec4(col,alpha);
        }`
    });
    const disk=new T.Mesh(new T.PlaneGeometry(7.4,7.4),material);
    root.add(disk);
    const live=material.uniforms;
    let before=0, held=0;
    const nova=supernova(root);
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
      root.rotation.z+=3*crush*crush;
      const {feed=0,gulp=0,strain=0}=fight?.hole || {};
      live.feed.value=feed;
      live.strain.value=strain;
      const swell=1+.06*heat+.16*blast+.22*feed+.16*gulp+.2*strain*(1-crush);
      disk.scale.set(Math.max(.03,swell*(1-crush)),Math.max(.03,swell*(1-crush)),1);
      root.position.x+=strain*(1-crush)*root.scale.x*.05*Math.sin(t*89);
    };
    return Object.assign(animate,{falls:true});
  }
  // The square the raptor was folded from, its face still printed on it. Opens like a map, then scrunches up.
  function paper(root){
    const N=10, position=[], live={across:{value:0},down:{value:0},ball:{value:0},clock:{value:0}};
    for(let i=0;i<N*N;i++){
      const x=i%N, y=Math.floor(i/N), at=(a,b)=>[(x+a)/N*2-1,(y+b)/N*2-1,0];
      const flip=(x+y)%2, [a,b,c,d]=[at(0,0),at(1,0),at(1,1),at(0,1)];
      position.push(...(flip ? [a,b,c,a,c,d] : [a,b,d,b,c,d]).flat());
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
    const sheet=new T.Mesh(geo,new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:live,
      vertexShader:`varying vec2 g; varying vec3 v; uniform float across,down,ball,clock;
        float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5453);}
        float zigzag(float x){return abs(fract(x)*2.-1.)*.5;}
        void main(){
          g=position.xy;
          vec2 fold=(1.-vec2(across,down))*1.25;
          vec3 p=vec3(g*cos(fold),zigzag(g.x)*sin(fold.x)+zigzag(g.y)*sin(fold.y));
          p.z+=.07*sin(g.x*3.+clock*9.)*across*down;
          vec2 cell=floor(g*5.+.5);
          vec3 way=normalize(vec3(g*1.5,.9*sin(cell.x*2.1+cell.y*3.7)+.3));
          p=mix(p,way*(.32+.2*hash(cell)),ball);
          vec4 seen=modelViewMatrix*vec4(p,1.);
          v=seen.xyz;
          gl_Position=projectionMatrix*seen;
        }`,
      fragmentShader:`varying vec2 g; varying vec3 v; uniform float across,down,ball,clock;
        float dent(vec2 at,float r){vec2 d=g-at; return length(d)-r*(1.+.16*sin(atan(d.y,d.x)*9.));}
        void main(){
          // Beak-sized bites out of the edges.
          float bite=min(min(dent(vec2(1.02,.42),.17),dent(vec2(-.98,-.5),.2)),dent(vec2(.3,-1.03),.14));
          if(bite<0.) discard;
          vec3 n=normalize(cross(dFdx(v),dFdy(v)));
          float light=.62+.42*abs(dot(n,normalize(vec3(-.5,.7,.52))))+.1*n.x;
          float panel=mod(floor(g.x*2.)+floor(g.y*2.),2.);
          vec3 color=gl_FrontFacing ? mix(vec3(.61,.9,.15),vec3(.74,1.,.32),panel) : vec3(1.,.98,.9);
          vec3 ink=vec3(.04,.04,.11);
          vec2 line=abs(fract(g*2.+.5)-.5)/2.;
          color=mix(color,color*.5,(1.-smoothstep(.006,.014,min(line.x,line.y)))*step(.35,fract((g.x+g.y)*9.)));
          if(gl_FrontFacing){
            vec2 q=vec2(abs(g.x)-.33,g.y-.2);
            float eye=length(q);
            color=mix(ink,color,smoothstep(.245,.255,eye));
            color=mix(vec3(1.),color,smoothstep(.205,.215,eye));
            vec2 look=vec2(.07*sin(clock*17.)*sign(g.x),-.03);
            color=mix(ink,color,smoothstep(.075,.085,length(q-look)));
            float beak=max(abs(g.x)*1.5+(-.12-g.y)*.75-.17,g.y+.12);
            float tip=max(abs(g.x)*1.5-(g.y+.42)*.75,g.y+.12);
            color=mix(ink,color,smoothstep(.0,.012,tip-.035));
            color=mix(vec3(1.,.66,.1),color,smoothstep(.0,.012,tip));
          }
          color*=light;
          float rim=min(bite,1.-max(abs(g.x),abs(g.y)));
          gl_FragColor=vec4(mix(ink,color,smoothstep(.02,.03,rim)),1.);
        }`
    }));
    sheet.frustumCulled=false;
    root.add(sheet);
    return {sheet,live};
  }
  // Scraps that shoot out, slow down and flutter to the bottom of the screen.
  function confetti(root){
    const position=[], seed=[], live={burst:{value:0},clock:{value:0}};
    const luck=n=>Math.abs(Math.sin(n*12.9898)*43758.5453)%1;
    for(let i=0;i<190;i++) for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      position.push(x,y,0);
      seed.push(luck(i+1),luck(i+301),luck(i+601));
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geo.setAttribute('seed',new T.Float32BufferAttribute(seed,3));
    const scraps=new T.Mesh(geo,new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:live,
      vertexShader:`attribute vec3 seed; varying vec3 tint; varying vec2 q; uniform float burst,clock;
        void main(){
          q=position.xy;
          float a=seed.x*6.2832, out_=1.-pow(1.-burst,3.);
          float turn=seed.y*20.+clock*(5.+9.*seed.z), roll=seed.z*6.+burst*8.*(seed.x-.5);
          vec2 e=position.xy*vec2(.085,.055)*(1.+1.5*step(.82,fract(seed.x*7.+seed.y*3.)));
          vec3 p=vec3(e.x*cos(roll)-e.y*cos(turn)*sin(roll),e.x*sin(roll)+e.y*cos(turn)*cos(roll),e.y*sin(turn));
          p*=smoothstep(0.,.06,burst)*(1.-smoothstep(.8,1.,burst));
          p.xy+=vec2(cos(a),sin(a)*.8+.25)*out_*(.7+4.*seed.y);
          p.x+=.22*sin(clock*4.+seed.y*30.)*burst;
          p.y-=burst*burst*(2.4+1.6*seed.z);
          p.z+=1.;
          float pick=floor(seed.z*5.);
          tint=pick<1.?vec3(.66,.95,.16):pick<2.?vec3(1.,.98,.9):pick<3.?vec3(1.,.82,.25):pick<4.?vec3(.13,.62,.47):vec3(1.,.48,.11);
          tint*=.72+.28*abs(cos(turn));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`varying vec3 tint; varying vec2 q;
        void main(){gl_FragColor=vec4(max(abs(q.x),abs(q.y))>.84?vec3(.04,.04,.11):tint,1.);}`
    }));
    scraps.frustumCulled=false;
    root.add(scraps);
    return burst=>{
      scraps.visible=burst>0 && burst<1;
      live.burst.value=burst;
      return live.clock;
    };
  }
  function flock(root){
    // A broad, creased raptor stays at the eye of the storm.
    const leader=node(root), pinions=[], birds=[];
    for(const side of [-1,1]){
      const half=node(leader), wing=node(half,.29,.04,0);
      half.scale.x=side;
      const shoulder=[0,.18,.12], base=[0,-.32,.07], tip=[1.86,1.02,-.28];
      const elbow=[.85,.64,-.06], fold=[.71,.09,.19], edge=[1.3,.05,-.31];
      facet(wing,0xebff95,shoulder,elbow,fold,true);
      facet(wing,0x91ea21,elbow,tip,fold,true);
      facet(wing,0x55ad18,tip,[1.49,.36,-.21],fold);
      facet(wing,white,fold,[1.49,.36,-.21],[1.66,.38,-.24],true);
      facet(wing,0x97ed23,fold,[1.66,.38,-.24],edge,true);
      facet(wing,0x168578,fold,edge,[.94,-.27,-.29]);
      facet(wing,0xb1ff37,shoulder,fold,base);
      facet(wing,0x5acb51,base,fold,[1.2,-.34,-.22]);
      facet(wing,0x156557,base,[.98,-.32,-.19],[.72,-.54,-.19]);
      pinions.push(wing);
      const brow=[.53,.44,.27], cheek=[.33,-.31,.41], crown=[0,.54,.26];
      const chin=[0,-.55,.41], bridge=[0,-.055,.76];
      facet(half,0x218b67,[0,-.71,-.1],[.51,.17,-.12],crown);
      facet(half,0x9be627,chin,brow,[.48,-.22,.06]);
      facet(half,0x24485b,crown,brow,chin);
      facet(half,0xb1ff37,crown,bridge,brow,true);
      facet(half,white,bridge,[.58,.39,.29],[.39,.09,.51],true);
      facet(half,black,bridge,[.46,.17,.49],cheek,true);
      facet(half,0xffaf0c,[.09,-.075,.76],[.365,.06,.59],[.19,-.155,.71],true);
      facet(half,0xfff9bc,[.12,-.077,.78],[.273,-.014,.687],[.17,-.125,.77],true);
      facet(half,0x91ea21,bridge,cheek,chin);
      facet(half,side<0?0xffd738:0xf77b1b,[0,.015,.82],[.145,-.21,.79],[0,-.58,.86],true);
    }
    for(let i=1;i<=12;i++){
      const bird=node(root);
      const wings=[];
      for(const side of [-1,1]){
        const wing=node(bird);
        wing.scale.x=side;
        const a=[0,0,.66],b=[0,0,-.46],c=[1.1,.47,-.57],d=[.34,.07,.15];
        facet(wing,i%3?white:0xafff3e,a,c,d,true);
        facet(wing,i%3?0x80d6bc:0x55bf4c,d,c,b);
        facet(wing,iron,a,d,b);
        facet(wing,gold,a,[0,.34,.93],[.13,0,.4]);
        wings.push(wing);
      }
      birds.push({bird,wings,i,side:i%2?1:-1,k:Math.ceil(i/2),last:bird.position.clone()});
    }
    const {sheet,live}=paper(root), scatter=confetti(root);
    const ahead=root.position.clone().set(0,0,1), way=ahead.clone();
    const animate=({a,t,fight,h,shatter=0})=>{
      const end=fight?.death, dying=end ? end.t : 0;
      scatter(shatter).value=t;
      leader.visible=!shatter && (!end || dying<end.OPEN);
      sheet.visible=!!end && !shatter && dying>=end.OPEN;
      if(shatter){
        // Free of their leader, the birds fly off past the camera.
        birds.forEach(({bird,wings,i,last})=>{
          const angle=i*tau/12+.4, far=shatter*shatter*4.5+shatter*1.6;
          way.set(Math.cos(angle),Math.sin(angle)*.8+.35,.45);
          bird.position.copy(last).addScaledVector(way,far);
          bird.quaternion.setFromUnitVectors(ahead,way.normalize());
          bird.scale.setScalar((.36+1.1*shatter)*(1-smooth((shatter-.8)/.2)));
          wings.forEach((wing,j)=>wing.rotation.z=(j?1:-1)*.8*Math.sin(t*26+i));
        });
        return;
      }
      const storm=fight?.cyclone, cast=storm?smooth(fight.t/.45):0;
      const beat=storm ? fight.t*6.9 : t*3.4;
      const pecked=end ? smooth(dying/.12) : 0, pack=end ? smooth((dying-end.PACK)/(end.OPEN-end.PACK)) : 0;
      if(end){
        const snap=u=>{ u=Math.min(1,Math.max(0,u)); return 1+2.2*(u-1)**3+1.2*(u-1)**2; };
        live.across.value=snap((dying-end.OPEN)/.2);
        live.down.value=snap((dying-end.OPEN-.17)/.2);
        // Three squeezes, each one tighter.
        live.ball.value=[0,1,2].reduce((sum,i)=>sum+smooth((dying-end.CRUMPLE-i*.12)/.09),0)/3;
        live.clock.value=t;
        sheet.scale.setScalar(1.5+.1*Math.sin(dying*60)*live.ball.value);
        sheet.rotation.set(-.12,.2*Math.sin(t*3),.1*Math.sin(t*5)+live.ball.value*2.4);
      }
      if(storm) root.position.y+=Math.max(0,Math.min(h*.076,h*.37-188))*cast;
      leader.rotation.set(.1*Math.sin(beat),mix(-.62+a*1.1,.18*Math.sin(beat*.45),cast)+.35*pecked*Math.sin(t*47),.08*Math.sin(beat*.54)+.3*pecked*Math.sin(t*61));
      leader.position.y=.1*Math.cos(beat);
      leader.scale.setScalar((.76+.24*cast)*(1-.55*pack));
      pinions.forEach(wing=>{
        wing.rotation.set(-.11,.24*Math.cos(beat)+pack*1.4,.25*Math.sin(beat*(1+2*pecked))-.08-.9*pack);
      });
      birds.forEach(({bird,wings,i,side,k})=>{
        bird.position.set(side*k*.58,-.05+k*.26+.21*Math.cos(i+t*2),-k*.56);
        bird.scale.setScalar(.53-k*.036);
        bird.rotation.set(.64,-.64+a*1.4,side*.19);
        wings.forEach((wing,j)=>wing.rotation.z=(j?1:-1)*.61*Math.sin(beat-i*.64));
      });
    };
    // Peel out of the V in pairs. The spiral follows the final, steered ship pose.
    animate.dive=(fight,pose,w,h)=>{
      const {spin,reverse}=fight.cyclone, end=fight.death, unit=root.scale.x;
      if(!unit) return;
      const x=(pose.x-w/2-root.position.x)/unit, y=(h/2-pose.y-root.position.y)/unit;
      birds.forEach(({bird,wings,i,side,k,last})=>{
        const dive=smooth((fight.t-.031*k)/.32), angle=spin+2.4*k+(side<0?Math.PI:0);
        const cycle=k/6+spin*.113+side*.045, u=cycle-Math.floor(cycle), z=Math.sin(angle);
        const r=mix(Math.min(w*.38/unit,3.05),1.36,u);
        bird.position.set(mix(bird.position.x,x*u+Math.cos(angle)*r,dive),
          mix(bird.position.y,y*u+z*r*.26,dive),mix(bird.position.z,(-810+1610*u)/unit+z*r,dive));
        bird.rotation.set(.64+dive*.42,mix(bird.rotation.y,.34*Math.cos(angle),dive),
          mix(bird.rotation.z,Math.PI*reverse-1.2*z,dive),'ZXY');
        const size=(.34+z*.12)*smooth(u/.11)*smooth((1-u)/.12);
        bird.scale.setScalar(mix(bird.scale.x,size,dive));
        if(!end) return;
        // Each bird stabs back and forth through the leader, then backs off to watch.
        const join=smooth(end.t/.22), rest=smooth((end.t-end.PACK)/.16), course=i*2.4, reach=Math.min(2.7,w*.42/unit);
        const swing=mix(Math.cos(end.t*15+i*1.9),1,rest), speed=mix(-Math.sin(end.t*15+i*1.9),-1,rest);
        const drift=course+end.t*.8*rest;
        way.set(Math.cos(drift)*reach*swing,Math.sin(drift)*reach*.62*swing,.9);
        bird.position.lerp(way,join);
        last.copy(bird.position);
        way.set(Math.cos(drift)*(speed<0?-1:1),Math.sin(drift)*(speed<0?-1:1),.35).normalize();
        bird.quaternion.setFromUnitVectors(ahead,way);
        bird.scale.setScalar(mix(bird.scale.x,.36,join));
        wings.forEach((wing,j)=>wing.rotation.z=(j?1:-1)*.7*Math.sin(end.t*34+i));
      });
    };
    return Object.assign(animate,{falls:true});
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
          vec3 color=mix(vec3(.02,.018,.06),vec3(.045,.045,.14),step(.3,f));
          color=mix(color,vec3(.10,.12,.33),step(.72,f));
          color=mix(color,vec3(.22,.29,.62),step(.955,f));
          color=mix(color,ACID*vec3(.5,.62,.9),step(.82,dot(wet,normalize(vec3(.6,-.62,.3)))));
          float vein=abs(sin(p.x*4.6+1.6*sin(p.y*3.7+clock*.6))+sin(p.y*5.3+1.4*sin(p.x*3.4-clock*.5)));
          color+=ACID*(1.-smoothstep(.03,.13,vein))*(.1+1.1*charge);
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
      box(car,iron,0,-.44,0,3.36,.34,1.46);
      box(car,i?0x198e91:white,0,.16,0,3.06,1.04,1.23);
      box(car,black,0,.24,0,3.1,.55,1.25);
      for(let j=0;j<6;j++)box(car,j%3?ice:gold,j*.46-1.15,.24,0,.34,.33,1.27,true);
      box(car,0x20f4af,0,-.29,0,3.14,.08,1.29,true);
      for(const x of [-1,1]){
        box(car,steelOrWhite(i),x,-.65,0,.62,.26,1.11);
        box(car,ice,x,-.8,0,.51,.06,.98,true);
      }
      if(!i){
        box(car,red,1.66,-.02,0,.73,.85,1.26).rotation.z=.44;
        box(car,white,2,0,0,.19,.22,1.02,true);
      }
    }
    function steelOrWhite(i){return i%2?iron:white;}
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
      const out=1-Math.pow(1-shatter,2.6), swell=end ? smooth((dying-end.TAP-.06)/.22) : 0;
      cars.forEach((car,i)=>{
        const nose=mix(27*held-6.1,2.55,back), x=nose-i*3.42;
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
      cloud.visible=shatter>0 && shatter<.9;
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
    },{falls:true});
  }
  function watcher(root){
    const shell=node(root);
    const body=node(shell), lid=node(shell,0,1.55,0);
    cylinder(body,0xff8438,0,.88,0,1.28,1.68,.88);
    cylinder(lid,white,0,0,0,.43,1.28,.48);
    cylinder(body,iron,0,.31,0,1.72,1.61,.34);
    ring(body,gold,1.72,.29,.09);
    const eye=node(shell,0,.87,1.49);
    eye.rotation.x=Math.PI/2;
    cylinder(eye,black,0,0,0,.63,.69,.32);
    const lens=cylinder(eye,ice,0,.19,0,.5,.5,.08,true);
    lens.material=lens.material.clone();
    const lit=lens.material.color.clone(), dead=lit.clone().set(0x24506b);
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
        chain.push({joint,link});
      }
      chains.push(chain);
    }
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
      lens.material.color.copy(lit);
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
        if(i>=front-1 && j){
          link.position.set(0,-.2,0);
          link.quaternion.identity();
          link.scale.y=1;
        }
      }));
    };
    return Object.assign(animate,{grip,falls:true});
  }
  // Half-width and half-height of each boss, in its own units.
  const extents=[[1.3,1.3],[2.7,1.25],[1.35,1.9],[2.1,1.5],[2.6,1.5],[6.4,1.1],[1.8,2.1],[1.6,1.45]];
  // During a fight the visitor flies the ship, so the scripted pass gives way.
  function steer(ship,pose,fight){
    const k=smooth(fight.k);
    pose.x=mix(pose.x,fight.x,k);
    pose.y+=fight.pose.y*k;
    ship.rotation.z=mix(ship.rotation.z,-Math.max(-.6,Math.min(.6,fight.v*.55))-fight.pose.roll,k);
    ship.rotation.y=mix(ship.rotation.y,0,k);
  }
  const builders=[prism,manta,hourglass,blackHole,flock,train,watcher,reagent];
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
    if(!frame){
      if(fight) steer(ship,pose,fight);
      if(fight?.over && current?.animate.falls){
        card.hidden=true;
        current.animate({a:1,t,fight,shatter:1-fight.k,w,h,u:Math.min(w,h)});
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
    root.scale.setScalar(u*size*(.28+.72*fly+pass*.52)*fade);
    animate({a,t,fight,w,h,u});
    if(fight){
      root.position.x+=fight.dx;
      root.position.y+=fight.dy;
      const knock=fight.hit*u*.012;
      root.position.x+=Math.sin(t*90)*knock;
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
    if(fight?.cyclone) animate.dive(fight,pose,w,h);
    if(fight?.grab) animate.grip?.(fight.grab.t,ship,pose,w,h);
  }
  card.hidden=true;
  return Object.assign(draw,{prepare});
};
