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
    const animate=({a,t,fight,shatter=0})=>{
      const u=fight?.ray?.u ?? 0;
      const heat=fight && !shatter ? smooth(u/.18)*(1-smooth((u-.3)/.2)) : 0;
      const flare=fight ? smooth((u-.18)/.06)*(1-smooth((u-.3)/.4)) : 0;
      live.clock.value=t;
      live.heat.value=heat;
      live.hurt.value=fight?.hit || 0;
      if(!fight?.finisher) cracked=null;
      else cracked??=t;
      const lost=cracked===null ? 0 : Math.min(1,(t-cracked)/1.1);
      const grown=smooth((a-.06)/.2)*(1-smooth(shatter/.3));
      core.scale.setScalar(Math.max(.001,grown*(1+.05*Math.sin(t*3)+.1*heat)));
      core.rotation.set(.2*Math.sin(t*.8),t*.5,0);
      halo.scale.setScalar(Math.max(.001,grown*(1+.25*flare)+shatter));
      const blink=1-Math.max(0,1-Math.abs((t%3.4)-1.7)*9);
      lens.open.value=fight ? smooth(fight.t/.22)*blink*(1-.8*fight.hit)*(1-.2*heat) : 0;
      if(fight) lens.look.value.set(
        Math.max(-.3,Math.min(.3,(fight.x-fight.boss.x)/innerWidth*.9)),-.13+.03*Math.sin(t*2),0);
      eye.scale.setScalar(Math.max(.001,grown*(1+.12*heat)));
      for(const {g,spoke,front,i,angle,long} of blades){
        const x=Math.max(0,Math.min(1,(a-.12-i*.023)/.17)), landed=x*x*x;
        const breaks=i%5===1 ? lost : 0;
        const away=Math.max(shatter,breaks);
        spoke.rotation.z=angle+(front?1:-1)*t*.16+(1-landed)*1.7+away*(i%2?.7:-.7);
        g.position.set(0,.5+(1-landed)*9-.13*heat+.26*flare+away*(2.4+1.3*Math.sin(i*7)),front?.1:-.5);
        g.rotation.set(front?.22:-.1,.5*Math.sin(t*.9+i*2)+away*9,(front?-.2:.2)+away*4*Math.sin(i*3));
        const s=Math.max(.001,x>0 ? 1-away : 0);
        g.scale.set(s,s*long,s);
      }
      dust.forEach((g,i)=>{
        const angle=i*tau/12-t*(.35+.05*(i%3)), r=1.95+.22*Math.sin(i*5+t)+shatter*3;
        g.position.set(Math.cos(angle)*r,Math.sin(angle)*r*.8,.6*Math.sin(angle*2+i));
        g.rotation.set(t+i,t*1.4,angle);
        g.scale.setScalar(Math.max(.001,(.1+.07*Math.sin(i*4))*smooth((a-.4)/.25)*(1-shatter)));
      });
    };
    return Object.assign(animate,{falls:true});
  }
  // A manta with a scorpion's tail. It passes overhead, turns in the distance and comes back.
  function manta(root){
    const live={clock:{value:0},heat:{value:0},hurt:{value:0},torn:{value:0},flap:{value:1}};
    const body=node(root);
    const wings=new T.Mesh(new T.PlaneGeometry(2,1,64,12),new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:live,
      vertexShader:`varying vec2 q; varying vec3 v; uniform float clock,flap;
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
          p.y+=s*s*(.12+lift);
          p.x*=1.-.055*s*lift*lift;
          vec4 eye=modelViewMatrix*vec4(p,1.);
          v=eye.xyz; gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`varying vec2 q; varying vec3 v; uniform float heat,hurt,torn;
        void main(){
          float s=abs(q.x), c=q.y;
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
    let lean=1, before=0, resting=null;
    const animate=({a,t,fight,shatter=0,w,h,u})=>{
      const dt=Math.min(.05,Math.max(0,t-before)); before=t;
      const back=smooth((a-.32)/.24);
      if(shatter){
        // Falls out of the blast, spinning.
        resting ||= {x:root.position.x,y:root.position.y,s:root.scale.x};
        root.position.set(resting.x+w*.1*shatter,resting.y-h*.95*shatter*shatter,-1450);
        root.scale.setScalar(resting.s*(1-.45*shatter));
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
      const coil=fight ? smooth(u1/.2)*(1-smooth((u1-.25)/.06)) : 0;
      const stab=fight ? smooth((u1-.25)/.07)*(1-smooth((u1-.62)/.2)) : 0;
      lean+=(side-lean)*Math.min(1,dt*7);
      live.clock.value=t;
      live.heat.value=Math.max(coil,stab*(.6+.4*Math.sin(t*26)));
      live.hurt.value=fight?.hit || 0;
      live.torn.value=fight?.finisher || shatter ? 1 : 0;
      live.flap.value=1-.75*shatter;
      for(const eye of eyes) eye.material.color.set(gold).multiplyScalar(.32+.68*smooth((a-.48)/.1)).lerp(whiteLight,live.heat.value);
      root.rotation.set(0,0,-.75*turn+.1*Math.sin(t*1.2)*back+shatter*5.5);
      body.rotation.set(.82-.12*coil+.1*stab,yaw,0);
      // Follow the actual end of the ridge throughout the turn and pitch.
      base.set(0,.12,-1.43).applyQuaternion(body.quaternion);
      const sway=Math.sin(t*2.4), reach=root.scale.x;
      const curl=smooth((a-.44)/.13)*(1-shatter)*smooth(u1/.2)*(1-smooth((u1-.75)/.19));
      one.copy(base).multiplyScalar(1.52);
      two.copy(base).multiplyScalar(2.03);
      tip.copy(base).multiplyScalar(2.48);
      two.x+=.32*sway;
      tip.x+=.64*Math.sin(t*2.4-.85);
      one.lerp(last.set(lean*.28,2.45,-.5),curl);
      two.lerp(last.set(lean*2.48,2.48,1.5),curl);
      tip.lerp(last.set(lean*2.55,1.47,2.4),curl);
      const bladeScale=.48+.23*coil+.34*stab;
      if(fight && !shatter){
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
    };
    return Object.assign(animate,{falls:true});
  }
  function hourglass(root){
    for(const side of [-1,1]){
      const half=node(root);
      half.rotation.z=side===1?0:Math.PI;
      cylinder(half,iron,0,1.82,0,1.44,1.31,.26);
      ring(half,gold,1.4,1.85,.085);
      ring(half,0xffbbff,1.24,1.64);
      const glass=cylinder(half,0xc79cff,0,.84,0,1.17,.08,1.68,false,24);
      glass.material=glass.material.clone();
      Object.assign(glass.material,{transparent:true,opacity:.22,depthWrite:false});
      cylinder(half,0xd391ff,0,.45,0,.58,.045,.89,true,24);
    }
    for(let i=0;i<4;i++){
      const post=node(root);
      post.rotation.y=i*tau/4;
      cylinder(post,gold,1.25,0,0,.067,.067,3.55);
      cylinder(post,white,1.25,0,0,.12,.12,.38);
    }
    const sand=Array.from({length:34},(_,i)=>box(root,i%2?gold:white,0,0,0,.08,.09,.08,true));
    return ({a,t})=>{
      root.rotation.set(.15,.78+.22*Math.sin(t*.8),Math.PI*smooth((a-.44)/.52)-.16,'ZXY');
      sand.forEach((grain,i)=>{
        const y=1.6-3.2*((t*.4+i/34)%1);
        grain.position.set(y*.49*Math.cos(i*8),y,y*.45*Math.sin(i*8));
      });
    };
  }
  // A luminous disk folds around a dark centre. The last world uses a
  // rotating cloud field, foreshortened at the limb, and an inclined ice belt.
  function world(root,planet){
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{clock:{value:0},planet:{value:planet},spin:{value:0},heat:{value:0},shut:{value:0},blast:{value:0},torn:{value:0}},
      vertexShader:`varying vec2 q;
        void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 q; uniform float clock,spin,heat,shut,blast,torn; uniform bool planet;
        float band(float d,float s){return exp(-abs(d)*s);}
        void main(){
          vec2 p=q; float d=length(p);
          float radius=planet?.46:mix(.29,.2,shut);
          float z=sqrt(max(0.,radius*radius-d*d));
          float angle=atan(p.y,p.x);
          float alpha=0.; vec3 col=vec3(0.);
          if(planet){
            float u=atan(p.x,z)+clock*.16;
            float v=p.y+.026*sin(5.*u+p.y*24.)+.01*cos(12.*u-13.*p.y);
            float waves=.45+.27*sin(43.*v)+.15*sin(118.*v+u)+.11*sin(190.*v);
            float day=smoothstep(-.18,.34,dot(vec3(p,z),vec3(-.69,.72,.28)));
            col=mix(vec3(.09,.19,.65),vec3(.58,1.,1.),waves)*(.16+.94*day);
            if(d>radius)col=vec3(.02,.27,.7);
            col+=vec3(.23,.83,1.)*band(d-radius,37.);
            alpha=d<radius?1.:band(d-radius,32.);
          }else{
            float rim=band(d-radius,mix(19.,60.,shut)-11.*blast);
            col=vec3(.017,.006,.047)+vec3(1.,.44,.07)*rim;
            alpha=d<radius?1.:rim;
            col+=vec3(1.,.97,.55)*band(d-radius,135.)+vec3(1.,.9,.7)*rim*(.35*heat+blast);
          }
          float y=p.y;
          if(!planet)y-=.24*exp(-p.x*p.x*8.)*smoothstep(0.,.17,p.y);
          float e=length(vec2(p.x,y/(planet?.28:.18)));
          if(!planet)e/=mix(1.,.5,shut);
          float turn=planet?clock:spin;
          float streak=sin(190.*e+3.*sin(angle*6.+turn)+turn*2.);
          float rings=smoothstep(.52,.59,e)*(1.-smoothstep(.88,.98,e));
          if(planet)rings*=1.-smoothstep(.705,.714,e)*(1.-smoothstep(.745,.755,e));
          if(!planet){
            rings*=1.-.8*shut;
            // A wounded disk loses whole segments, which flicker as they pass.
            float seg=floor(mod((angle/6.28318+.5)*14.+spin*.5,14.));
            float lost=step(fract(sin(seg*12.9898+1.)*43758.5),.42);
            rings*=1.-torn*lost*smoothstep(.6,.66,e)*(.8+.2*sin(clock*37.+seg));
          }
          if(p.y<0. || d>radius){
            vec3 tint=planet?vec3(.76,.85,1.):vec3(1.,.44,.06);
            float l=.78+.22*streak;
            if(!planet){
              tint=mix(tint,vec3(1.,.8,.42),heat*.6);
              l+=heat*(.12+.3*sin(angle*3.+e*13.+spin*1.6))+blast*.6;
            }
            col=mix(col,tint*l+vec3(.42,.46,.28)*band(e-.61,19.),rings);
            alpha=max(alpha,rings);
          }
          if(!planet){
            float flare=band(p.y,28.-14.*blast)*(1.-smoothstep(.32,.99,abs(p.x)))*(1.-.7*shut);
            col+=vec3(1.,.72,.23)*flare;alpha=max(alpha,flare);
          }
          gl_FragColor=vec4(col,alpha);
        }`
    });
    const disk=new T.Mesh(new T.PlaneGeometry(7.4,7.4),material);
    root.add(disk);
    const live=material.uniforms;
    let before=0;
    return ({a,t,fight})=>{
      root.rotation.z=planet?.28+.22*a:-.41+.57*a;
      live.clock.value=t;
      if(planet) return;
      const {heat=0,shut=0,blast=0,crush=0}=fight?.hole || {};
      live.spin.value+=Math.min(.05,Math.max(0,t-before))*(1+5*heat+9*crush);
      before=t;
      Object.entries({heat,shut,blast}).forEach(([name,value])=>{ live[name].value=value; });
      live.torn.value=Number(!!fight?.finisher);
      root.rotation.z+=3*crush*crush;
      disk.scale.setScalar(Math.max(.02,(1+.06*heat+.16*blast)*(1-crush*crush)));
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
      birds.push({bird,wings,i,side:i%2?1:-1,k:Math.ceil(i/2)});
    }
    const animate=({a,t,fight,h})=>{
      const storm=fight?.cyclone, cast=storm?smooth(fight.t/.45):0;
      const beat=storm ? fight.t*6.9 : t*3.4, crush=storm?.crush || 0;
      if(storm) root.position.y+=Math.max(0,Math.min(h*.076,h*.37-188))*cast;
      leader.rotation.set(.1*Math.sin(beat),mix(-.62+a*1.1,.18*Math.sin(beat*.45),cast),.08*Math.sin(beat*.54));
      leader.position.y=.1*Math.cos(beat);
      leader.scale.setScalar((.76+.24*cast)*(1-.9*crush*crush));
      pinions.forEach(wing=>{
        wing.rotation.set(-.11,.24*Math.cos(beat)+crush*1.33,.25*Math.sin(beat)-.08-.86*crush);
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
      const {spin,reverse,crush}=fight.cyclone, unit=root.scale.x;
      if(!unit) return;
      const x=(pose.x-w/2-root.position.x)/unit, y=(h/2-pose.y-root.position.y)/unit;
      birds.forEach(({bird,side,k})=>{
        const dive=smooth((fight.t-.031*k)/.32), angle=spin+2.4*k+(side<0?Math.PI:0);
        const cycle=k/6+spin*.113+side*.045, u=cycle-Math.floor(cycle), z=Math.sin(angle);
        const r=mix(Math.min(w*.38/unit,3.05),1.36,u)*(1-crush);
        const run=u*(1-crush);
        bird.position.set(mix(bird.position.x,x*run+Math.cos(angle)*r,dive),
          mix(bird.position.y,y*run+z*r*.26,dive),mix(bird.position.z,(-810+1610*run)/unit+z*r,dive));
        bird.rotation.set(.64+dive*.42,mix(bird.rotation.y,.34*Math.cos(angle),dive),
          mix(bird.rotation.z,Math.PI*reverse-1.2*z,dive),'ZXY');
        const size=(.34+z*.12)*smooth(u/.11)*smooth((1-u)/.12)*(1-crush);
        bird.scale.setScalar(mix(bird.scale.x,size,dive));
      });
    };
    return animate;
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
    return ({a,t})=>{
      root.rotation.set(.33,-.42,.16);
      cars.forEach((car,i)=>{
        const x=27*a-6.1-i*3.42;
        car.position.set(x,.5*Math.sin(x*.47+t*.33),-.04*x*x);
        car.rotation.set(0,Math.atan(.08*x),.21*Math.cos(x*.47+t*.33));
      });
    };
  }
  function watcher(root){
    const shell=node(root);
    cylinder(shell,0xff8438,0,.88,0,1.28,1.68,.88);
    cylinder(shell,white,0,1.55,0,.43,1.28,.48);
    cylinder(shell,iron,0,.31,0,1.72,1.61,.34);
    ring(shell,gold,1.72,.29,.09);
    const eye=node(shell,0,.87,1.49);
    eye.rotation.x=Math.PI/2;
    cylinder(eye,black,0,0,0,.63,.69,.32);
    cylinder(eye,ice,0,.19,0,.5,.5,.08,true);
    const pupil=cylinder(eye,black,0,.25,0,.29,.29,.08);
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
    const animate=({a,t,fight})=>{
      const now=fight?.grab?.t ?? 0, looking=smooth((now-.7)/.15)*(1-smooth((now-1.85)/.15));
      // Rears back before the lash, then leans in for a closer look.
      const lunge=fight ? .3*smooth((now-.2)/.2)*(1-smooth((now-1.9)/.3))-.22*smooth(now/.12)*(1-smooth((now-.15)/.15)) : 0;
      pupil.scale.set(1+.45*looking,1,1+.45*looking);
      root.rotation.set(lunge+.09+.12*Math.sin(t),.7-1.5*a,.14*Math.sin(t*1.3));
      chains.forEach((chain,i)=>chain.forEach(({joint,link},j)=>{
        joint.rotation.z=(j===0?.31:0)+.29*Math.sin(t*2+i*.64-j*.62);
        if(i>=front-1 && j){
          link.position.set(0,-.2,0);
          link.quaternion.identity();
          link.scale.y=1;
        }
      }));
    };
    return Object.assign(animate,{grip});
  }
  // Half-width and half-height of each boss, in its own units.
  const extents=[[1.3,1.3],[2.7,1.25],[1.35,1.9],[2.1,1.5],[2.6,1.5],[6.4,1.1],[1.8,2.1],[2.5,1.8]];
  // During a fight the visitor flies the ship, so the scripted pass gives way.
  function steer(ship,pose,fight){
    const k=smooth(fight.k);
    pose.x=mix(pose.x,fight.x,k);
    pose.y+=fight.pose.y*k;
    ship.rotation.z=mix(ship.rotation.z,-Math.max(-.6,Math.min(.6,fight.v*.55))-fight.pose.roll,k);
    ship.rotation.y=mix(ship.rotation.y,0,k);
  }
  const builders=[prism,manta,hourglass,g=>world(g,false),flock,train,watcher,g=>world(g,true)];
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
    const size=[.15,.119,.146,.157,.126,.117,.136,.178][i];
    const px=[0,.36-.55*a,.17*Math.cos(a*4),-.26+.39*a,.32-.52*a,0,-.3+.53*a,.38-.46*a][i];
    const py=[.06,.07+.31*pass,.09,.07,.02+.23*pass,.08,.18-.09*fly,.09][i];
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
