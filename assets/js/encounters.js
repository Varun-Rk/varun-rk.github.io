// Flight sequences share the ship's WebGL context. Scroll controls the pass,
// while small local movements keep each scene alive when the reader stops.
window.encounterTitles = ['Prism storm','The sky ray','Borrowed time','Gravity well',
    'Paper migration','The night express','The watcher','Blue giant'];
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
    return ({a,t,fight,shatter=0})=>{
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
  }
  function manta(root){
    const wings=[];
    for(const side of [-1,1]){
      const wing=node(root);
      wing.scale.x=side;
      wings.push(wing);
      const nose=[0,0,1.35], ridge=[.61,.36,.25], tail=[0,0,-1.58], tip=[3.6,.16,-.88];
      facet(wing,red,nose,ridge,tip);
      facet(wing,0x9c234e,tip,ridge,tail);
      facet(wing,white,nose,[.28,.01,1.1],tip);
      facet(wing,iron,nose,[0,.53,.11],ridge);
      facet(wing,black,tail,ridge,[0,.53,.11]);
      facet(wing,0xffbb3c,nose,[.95,.12,.39],[2.96,.15,-.48],true);
      for(let i=0;i<5;i++){
        const x=.76+.31*i;
        facet(wing,0xffecb5,[x,.35-i*.021,.18-i*.115],[x+.13,.34-i*.021,.14-i*.115],[x+.38,.29-i*.021,-.44-i*.08],true);
      }
      box(wing,ice,.26,.2,.94,.18,.1,.18,true);
    }
    const tail=[];
    let link=node(root,0,0,-1.22);
    for(let i=0;i<12;i++){
      link=node(link,0,0,-.24);
      box(link,i%3===2?gold:iron,0,0,.12,.18-i*.011,.13-i*.008,.28);
      tail.push(link);
    }
    return ({a,t})=>{
      root.rotation.set(.73+.27*a,-.74+1.55*a,-.33+.46*a);
      wings.forEach((wing,i)=>wing.rotation.z=(i?1:-1)*.41*Math.sin(t*1.83+a*4));
      tail.forEach((joint,i)=>joint.rotation.y=.12*Math.sin(t*2-i*.51));
    };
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
      uniforms:{clock:{value:0},planet:{value:planet}},
      vertexShader:`varying vec2 q;
        void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 q; uniform float clock; uniform bool planet;
        float band(float d,float s){return exp(-abs(d)*s);}
        void main(){
          vec2 p=q; float d=length(p);
          float radius=planet?.46:.29;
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
            float rim=band(d-radius,19.);
            col=vec3(.017,.006,.047)+vec3(1.,.44,.07)*rim;
            alpha=d<radius?1.:rim;
            col+=vec3(1.,.97,.55)*band(d-radius,135.);
          }
          float y=p.y;
          if(!planet)y-=.24*exp(-p.x*p.x*8.)*smoothstep(0.,.17,p.y);
          float e=length(vec2(p.x,y/(planet?.28:.18)));
          float streak=sin(190.*e+3.*sin(angle*6.+clock)+clock*2.);
          float rings=smoothstep(.52,.59,e)*(1.-smoothstep(.88,.98,e));
          if(planet)rings*=1.-smoothstep(.705,.714,e)*(1.-smoothstep(.745,.755,e));
          if(p.y<0. || d>radius){
            vec3 tint=planet?vec3(.76,.85,1.):vec3(1.,.44,.06);
            float l=.78+.22*streak;
            col=mix(col,tint*l+vec3(.42,.46,.28)*band(e-.61,19.),rings);
            alpha=max(alpha,rings);
          }
          if(!planet){
            float flare=band(p.y,28.)*(1.-smoothstep(.32,.99,abs(p.x)));
            col+=vec3(1.,.72,.23)*flare;alpha=max(alpha,flare);
          }
          gl_FragColor=vec4(col,alpha);
        }`
    });
    const disk=new T.Mesh(new T.PlaneGeometry(7.4,7.4),material);
    root.add(disk);
    return ({a,t})=>{
      root.rotation.z=planet?.28+.22*a:-.41+.57*a;
      material.uniforms.clock.value=t;
    };
  }
  function flock(root){
    const birds=[];
    for(let i=0;i<13;i++){
      const bird=node(root);
      const wings=[];
      for(const side of [-1,1]){
        const wing=node(bird);
        wing.scale.x=side;
        const a=[0,0,.66],b=[0,0,-.46],c=[1.1,.47,-.57],d=[.34,.07,.15];
        facet(wing,i%3?white:0xafff3e,a,c,d);
        facet(wing,i%3?0x80d6bc:0x55bf4c,d,c,b);
        facet(wing,iron,a,d,b);
        facet(wing,gold,a,[0,.34,.93],[.13,0,.4]);
        wings.push(wing);
      }
      birds.push({bird,wings});
    }
    return ({a,t})=>{
      birds.forEach(({bird,wings},i)=>{
        const side=i%2?1:-1, k=Math.ceil(i/2);
        bird.position.set(side*k*.58,-.05+k*.26+.21*Math.cos(i+t*2),-k*.56);
        bird.scale.setScalar(i===0?1:.53-k*.036);
        bird.rotation.set(.64,-.64+a*1.4,side*.19);
        wings.forEach((wing,j)=>wing.rotation.z=(j?1:-1)*.67*Math.sin(t*3.4-i*.64));
      });
    };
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
    cylinder(eye,black,0,.25,0,.29,.29,.08);
    const chains=[];
    for(let i=0;i<9;i++){
      let joint=node(root);
      joint.rotation.y=tau*i/9;
      joint=node(joint,1.3,.23);
      const chain=[];
      for(let j=0;j<7;j++){
        joint=node(joint,0,j?-.41:0,0);
        cylinder(joint,j===6?ice:j%2?gold:iron,0,-.2,0,.14-j*.012,.127-j*.012,.41,j===6,6);
        chain.push(joint);
      }
      chains.push(chain);
    }
    return ({a,t})=>{
      root.rotation.set(.09+.12*Math.sin(t),.7-1.5*a,.14*Math.sin(t*1.3));
      chains.forEach((chain,i)=>chain.forEach((joint,j)=>{
        joint.rotation.z=(j===0?.31:0)+.29*Math.sin(t*2+i*.64-j*.62);
      }));
    };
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
      if(fight?.over && current && current===cache[0]){
        card.hidden=true;
        current.animate({a:1,t,fight,shatter:1-fight.k});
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
      card.firstChild.textContent=i ? st.num+'  /  '+st.label : 'Incoming: blast from the past';
      card.lastChild.textContent=window.encounterTitles[i];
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
    animate({a,t,fight});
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
  }
  card.hidden=true;
  return Object.assign(draw,{prepare});
};
