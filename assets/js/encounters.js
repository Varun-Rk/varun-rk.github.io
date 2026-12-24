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
  function prism(root) {
    // Stagger the cuts so each triangular face catches a different reflection.
    const vertices=[];
    const cuts=[[0,-1],[.49,-.29],[.57,.09],[.36,.48],[0,1]];
    function corner(row,i){
      const [r,y]=cuts[row], angle=(i+row*.35)*tau/7;
      return [r*Math.cos(angle),y,r*Math.sin(angle)];
    }
    for(let j=0;j<cuts.length-1;j++) for(let i=0;i<7;i++){
      const a=corner(j,i),b=corner(j,i+1),c=corner(j+1,i),d=corner(j+1,i+1);
      if(j) vertices.push(...a,...c,...b);
      if(j<cuts.length-2) vertices.push(...b,...c,...d);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.computeVertexNormals();
    const glass=new T.ShaderMaterial({
      vertexShader:`varying vec3 n,p;
        void main(){
          n=normalize(normalMatrix*normal);
          p=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec3 n,p;
        void main(){
          float f=dot(n,vec3(-.48,.72,.5));
          vec3 violet=vec3(.32,.08,.85),cyan=vec3(.04,.94,1.);
          vec3 color=mix(violet,cyan,smoothstep(-.5,.9,f+.62*p.y));
          color*=.49+.5*abs(sin(f*7.+p.y*3.));
          color+=vec3(.82,.16,.55)*pow(max(0.,-n.y),2.);
          color+=vec3(.4,.86,1.)*pow(1.-abs(n.z),3.);
          color+=vec3(.84,1.,1.)*pow(max(0.,f),9.);
          color+=vec3(.35,.82,1.)*exp(-6.*abs(p.y+.12*n.x));
          gl_FragColor=vec4(color,1.);
        }`
    });
    const edges=new T.EdgesGeometry(geo,12);
    const gleam=new T.LineBasicMaterial({color:0xabffff,transparent:true,opacity:.66});
    function gem(parent){
      const mesh=new T.Mesh(geo,glass);
      mesh.add(new T.LineSegments(edges,gleam));
      parent.add(mesh);
      return mesh;
    }
    const core=gem(root);
    const halo=new T.Mesh(new T.PlaneGeometry(3.7,3.7),new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`varying vec2 p;
        void main(){
          p=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 p;
        void main(){
          float r=length(p);
          float beam=exp(-abs(p.y)*75.)*.58;
          float glow=pow(max(0.,1.-r),2.);
          gl_FragColor=vec4(mix(vec3(.32,.08,1.),vec3(.1,.93,1.),glow+beam),
            glow+beam*max(0.,1.-r));
        }`
    }));
    halo.position.z=-.85;
    root.add(halo);
    const shards=Array.from({length:22},()=>gem(root));
    // Two broken arcs of electricity track the larger fragments.
    const arcs=[0x89ffff,0xff98fa].map(color=>{
      const path=new T.BufferGeometry();
      path.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(32*6),3));
      const arc=new T.LineSegments(path,new T.LineBasicMaterial({color}));
      arc.frustumCulled=false;
      root.add(arc);
      return path.attributes.position;
    });
    return ({a,t})=>{
      const spin=t*.52+a*2, burst=smooth((a-.8)/.2);
      core.rotation.set(.14*Math.sin(t),spin*1.7,-.19+.15*Math.sin(t*.84),'ZXY');
      halo.scale.setScalar(1+.06*Math.sin(t*4));
      shards.forEach((s,i)=>{
        const angle=spin+i*tau/10+(i>=10?t*.42:0);
        const r=(i<10?.94:1.23)+.09*Math.sin(i*5+t*2)+burst*.6;
        const size=i<10?.15+.095*Math.cos(i*3.1):.038+.028*Math.sin(i*7);
        s.position.set(Math.cos(angle)*r,Math.sin(angle)*r*.84,.46*Math.sin(angle+i*3));
        s.rotation.set(.25*Math.sin(i+t),spin*3+i,angle-.88);
        s.scale.set(size*.73,size,size*.73);
      });
      arcs.forEach((points,j)=>{
        for(let k=0;k<32;k++){
          const i=Math.floor(k/8)+j*5;
          const from=shards[i].position,to=shards[i+1].position;
          for(let end=0;end<2;end++){
            const u=(k%8+end)/8;
            const jitter=.047*Math.sin(u*Math.PI)*Math.sin((k+end)*37+Math.floor(t*12)*9);
            points.setXYZ(k*2+end,mix(from.x,to.x,u)+jitter,mix(from.y,to.y,u)-jitter,mix(from.z,to.z,u));
          }
        }
        points.needsUpdate=true;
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
  const extents=[[1.15,1.15],[2.7,1.25],[1.35,1.9],[2.1,1.5],[2.6,1.5],[6.4,1.1],[1.8,2.1],[2.5,1.8]];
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
      if(current) current.root.visible=false;
      current=null;
      card.hidden=true;
      return;
    }
    const {st,a,x,y,r}=frame, i=st.idx;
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
    const size=[0,.119,.146,.157,.126,.117,.136,.178][i];
    const px=[0,.36-.55*a,.17*Math.cos(a*4),-.26+.39*a,.32-.52*a,0,-.3+.53*a,.38-.46*a][i];
    const py=[0,.07+.31*pass,.09,.07,.02+.23*pass,.08,.18-.09*fly,.09][i];
    card.style.opacity=String(smooth(a/.11)*smooth((.95-a)/.19));
    root.position.set(i?w*px:x-w/2,i?h*py:h/2-y,-1450);
    root.scale.setScalar(i?u*size*(.28+.72*fly+pass*.52)*fade:r*.87*fade);
    animate({a,t});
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
