// World-space versions of the comic attacks. The flight scene owns the only
// WebGL context. Combat passes in positions and timers and keeps all the rules.
window.createBattleEffects = kit => {
  'use strict';
  const {T,scene,ship,part,box,smooth,mix,white,iron,black,red} = kit;
  const tau=Math.PI*2, gold=0xffb339, cyan=0x73faff;
  const root=new T.Group();
  const list=(n,build)=>Array.from({length:n},(_,i)=>build(i));
  const vec=(x=0,y=0,z=0)=>root.position.clone().set(x,y,z);
  function node(parent,x=0,y=0,z=0) {
    const g=new T.Group();
    parent.add(g);
    g.position.set(x,y,z);
    return g;
  }
  function cylinder(g,c,x,y,z,r,h,end=r,lit=false,sides=12) {
    return part(g,new T.CylinderGeometry(r,end,h,sides),c,x,y,z,lit);
  }
  function disc(g,c,x,y,z,r,h,lit=false,n=16) {
    const m=cylinder(g,c,x,y,z,r,h,r,lit,n);
    m.rotation.x=Math.PI/2;
    return m;
  }
  function rim(g,c,r,width,z=0,lit=false) {
    return part(g,new T.TorusGeometry(r,width,6,64),c,0,0,z,lit);
  }
  function geometry(points,indices) {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    if (indices) geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }
  function facet(g,c,a,b,d,lit=false) {
    return part(g,geometry([...a,...b,...d]),c,0,0,0,lit);
  }
  function glass(mesh,opacity) {
    mesh.material=mesh.material.clone();
    Object.assign(mesh.material,{transparent:true,opacity,depthWrite:false,forceSinglePass:true});
    return mesh;
  }
  // Rotate a unit cylinder to bridge two moving points, in all three axes.
  const up=vec(0,1,0), delta=vec();
  function span(mesh,from,to,width) {
    delta.subVectors(to,from);
    const length=delta.length();
    mesh.position.lerpVectors(from,to,.5);
    mesh.quaternion.setFromUnitVectors(up,delta.normalize());
    mesh.scale.set(width,length,width);
    return mesh;
  }
  function rod(g,c,from,to,width,lit=false) {
    return span(cylinder(g,c,0,0,0,1,1,1,lit,6),vec(...from),vec(...to),width);
  }

  // Merge rigid parts once, retaining the ink lines and the lit and unlit
  // colors. A whole ship echo then takes just three draw calls.
  const metal=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,roughness:.66});
  const light=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const ink=new T.LineBasicMaterial({color:0x0a0b1c});
  function bake(group) {
    const layers=[metal,light,ink].map(material=>({material,points:[],colors:[]}));
    group.updateWorldMatrix(true,true);
    const inv=group.matrixWorld.clone().invert(), local=inv.clone(), v=vec();
    group.traverse(obj=>{
      if (!obj.geometry) return;
      const {index,attributes:{position}}=obj.geometry;
      const layer=obj.isLineSegments ? 2 : obj.material.isMeshBasicMaterial ? 1 : 0;
      const {points,colors}=layers[layer];
      local.multiplyMatrices(inv,obj.matrixWorld);
      const c=obj.material.color;
      for (let i=0;i<(index || position).count;i++) {
        const k=index ? index.getX(i) : i;
        v.fromBufferAttribute(position,k).applyMatrix4(local);
        points.push(v.x,v.y,v.z);
        if (!obj.isLineSegments) colors.push(c.r,c.g,c.b);
      }
    });
    group.clear();
    for (const {material,points,colors} of layers) {
      if (!points.length) continue;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
      if (colors.length) {
        geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        geo.computeVertexNormals();
      }
      group.add(material===ink ? new T.LineSegments(geo,ink) : new T.Mesh(geo,material));
    }
    return group;
  }
  const bright=0xfffbe8, lemon=0xffd23f, mint=0x20f4af, violet=0xaf6cff;
  const start=vec(), end=vec(), cast=vec(), player=vec();
  const thin=(g,c)=>cylinder(g,c,0,0,0,1,1,1,true,6);
  function size(obj,k) {
    obj.visible=k>.001;
    obj.scale.setScalar(Math.max(.001,k));
  }

  // A small emissive falloff at an energy source, without a postprocessing pass.
  function glow(g,c) {
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{tint:{value:new T.Color(c)},power:{value:.68}},
      vertexShader:`varying vec2 p;
        void main(){
          p=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 p; uniform vec3 tint; uniform float power;
        void main(){
          float l=max(0.,1.-length(p));
          gl_FragColor=vec4(mix(tint,vec3(1.),l*l*l*l),power*l*l);
        }`
    });
    const mesh=new T.Mesh(new T.PlaneGeometry(2,2),mat);
    g.add(mesh);
    return mesh;
  }

  function beam(g,c) {
    const sheath=glass(thin(g,c),.18), core=filament(g,1,c);
    return (a,b,width)=>{
      sheath.visible=width>.1;
      if (sheath.visible) span(sheath,a,b,width*2.4);
      core(width,(p,u)=>p.lerpVectors(a,b,u));
    };
  }

  // All afterimages share one copy of the ship's geometry. No canvas readback.
  let prototype;
  function echo(g,c) {
    if (!prototype) {
      prototype=ship.clone();
      prototype.position.set(0,0,0);
      prototype.rotation.set(0,0,0);
      prototype.scale.setScalar(1);
      bake(prototype);
    }
    const copy=prototype.clone();
    copy.traverse(m=>{
      if (!m.isMesh && !m.isLineSegments) return;
      m.material=m.material.clone();
      m.material.transparent=true;
      m.material.forceSinglePass=true;
      if (m.isMesh) {
        m.material.color.set(c);
        if (m.material.emissive) m.material.emissive.set(c).multiplyScalar(.32);
      }
    });
    g.add(copy);
    const show=(at,r,opacity,roll)=>{
      size(copy,r/4.2);
      copy.position.copy(at);
      copy.rotation.copy(ship.rotation);
      copy.rotation.z+=roll;
      copy.rotation.y-=roll*.79;
      for (const m of copy.children) m.material.opacity=opacity;
    };
    return Object.assign(show,{copy});
  }

  // Six flat bands of colour, spreading from a point.
  function rainbow(g) {
    const uniforms={from:{value:vec()},to:{value:vec()},wide:{value:0},reach:{value:0},fade:{value:0},clock:{value:0}};
    const mesh=new T.Mesh(new T.PlaneGeometry(1,1,1,28),new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,uniforms,
      vertexShader:`varying vec3 p; uniform vec3 from,to; uniform float wide,reach;
        void main(){
          float along=(position.y+.5)*reach, spread=mix(.03,1.,along);
          p=vec3((position.x+.5)*spread,spread,along);
          vec2 way=normalize(to.xy-from.xy);
          vec3 at=mix(from,to,along);
          at.xy+=vec2(-way.y,way.x)*position.x*spread*wide;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }`,
      fragmentShader:`varying vec3 p; uniform float fade,clock;
        void main(){
          float x=p.x/p.y, n=floor(x*6.), along=p.z;
          vec3 c=n<1.?vec3(1.,.16,.3):n<2.?vec3(1.,.5,.1):n<3.?vec3(1.,.85,.2):
            n<4.?vec3(.12,.95,.55):n<5.?vec3(.1,.78,1.):vec3(.6,.3,1.);
          // Darts of light run down each band.
          float lane=abs(fract(x*6.)-.5), dart=fract(along*1.6-clock*2.6+n*.37);
          c=mix(c,vec3(1.),.75*step(lane,.34*smoothstep(.62,.95,dart))*step(dart,.95));
          c=mix(c,vec3(1.),.8*exp(-along*9.));
          float edge=min(x,1.-x);
          c=mix(vec3(.05,.03,.12),c,smoothstep(.01,.022,edge));
          // Thins out from the edges as it ends.
          if(edge<.5*(1.-fade)) discard;
          gl_FragColor=vec4(c,.9);
        }`
    }));
    mesh.frustumCulled=false;
    g.add(mesh);
    return {mesh,uniforms};
  }

  function split(g) {
    const ghosts=[0xff3d9a,0x28e9ff,0x8a5cff,lemon].map((c,i)=>({n:[-1,1,-2,2][i],copy:echo(g,c)}));
    const laser=beam(g,0xffffff), fan=rainbow(g), flare=glow(g,cyan), spark=glow(g,0xffffff);
    const wedge=node(g);
    glass(disc(wedge,0xa8f2ff,0,0,0,1,.4,false,3),.42);
    const frame=(c,width,z)=>{ part(wedge,new T.TorusGeometry(1,width,6,3),c,0,0,z,true).rotation.z=-Math.PI/2; };
    frame(0x0a0b1c,.17,-.1);
    frame(0xf2ffff,.085,.2);
    const at=vec(), hit=vec(), far=vec();
    return ({f,s,t,w,h})=>{
      const {u,side,wash=0}=f.ray, seen=smooth(u/.16)*(1-smooth((u-.86)/.12));
      const reach=Math.min(w*.33,h*.5);
      at.set(Math.max(-w*.42,Math.min(w*.36,start.x+side*reach)),mix(start.y,player.y,.36),-500);
      wedge.position.copy(at);
      wedge.rotation.set(0,.5*Math.sin(t*2),Math.PI+side*(1-smooth(u/.2))*6+.1*Math.sin(t*3));
      size(wedge,s*.62*seen*(1+.14*wash));
      hit.lerpVectors(start,at,smooth((u-.18)/.07));
      const shine=u>.18 ? smooth((.9-u)/.12) : 0;
      laser(start,hit,s*.075*shine);
      size(spark,s*1.5*shine*smooth((u-.24)/.03));
      spark.position.copy(at).z+=40;
      flare.position.copy(start).z+=300;
      size(flare,s*(1.6*smooth(u/.2)*(1-smooth((u-.3)/.2))));
      // Drifts across the ship while it burns.
      far.copy(player);
      far.x+=side*w*.07*(1-2*smooth((u-.3)/.6));
      far.sub(at).multiplyScalar(1.9).add(at);
      far.z=-420;
      const {mesh,uniforms}=fan;
      mesh.visible=u>.26 && u<1;
      uniforms.from.value.copy(at).z=-440;
      uniforms.to.value.copy(far);
      uniforms.wide.value=Math.min(w*.52,h*.56);
      uniforms.reach.value=smooth((u-.26)/.09);
      uniforms.fade.value=1-smooth((u-.72)/.24);
      uniforms.clock.value=t;
      for (const {n,copy} of ghosts) {
        const kick=wash*(1+.12*Math.sin(t*37+n*5));
        hit.copy(player);
        hit.x+=n*s*.72*kick;
        hit.y+=Math.abs(n)*s*.2*kick;
        hit.z=-90*Math.abs(n);
        copy(hit,wash>.02 ? s : 0,.82,n*.1*kick);
      }
    };
  }

  // Sweep a beveled profile along moving points. Keep a continuous highlight
  // on the front of the curve even when a bolt runs steeply into the distance.
  function filament(g,n,c,highlight=bright) {
    const path=list(n+1,()=>vec()), tris=[], colors=[];
    const profile=[[-1,0],[-.83,.5],[-.31,.92],[.31,.92],[.83,.5],[1,0],[0,-1]];
    const m=profile.length, edge=new T.Color(c), core=new T.Color(highlight);
    const geo=new T.BufferGeometry();
    const coords=new T.Float32BufferAttribute(new Float32Array((n+1)*m*3),3);
    for(let i=0;i<=n;i++) {
      for(let j=0;j<m;j++) {
        const k=i*m+j, next=i*m+(j+1)%m;
        if (i) tris.push(k-m,k,next,k-m,next,next-m);
        const color=j===2 || j===3 ? core : edge;
        const shade=j===0 || j>4 ? .15 : 1;
        colors.push(color.r*shade,color.g*shade,color.b*shade);
      }
    }
    geo.setIndex(tris);
    geo.setAttribute('position',coords);
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const tube=new T.Mesh(geo,light);
    tube.frustumCulled=false;
    g.add(tube);
    return (radius,position,taper=0)=>{
      tube.visible=radius>.05;
      if (!tube.visible) return;
      for(let i=0;i<=n;i++) position(path[i],i/n,i);
      for(let i=0;i<=n;i++) {
        const p=path[i], a=path[Math.max(0,i-1)], b=path[Math.min(n,i+1)];
        const dx=b.x-a.x, dy=b.y-a.y;
        const r=radius*(1-taper*i/n), s=r/Math.max(.01,Math.hypot(dx,dy));
        for(let j=0;j<m;j++) {
          const [u,v]=profile[j];
          coords.setXYZ(i*m+j,p.x-u*dy*s,p.y+u*dx*s,p.z+v*r);
        }
      }
      coords.needsUpdate=true;
    };
  }

  function shock(g) {
    function arc(c,n) {
      const bolt=filament(g,n,c);
      return (a,b,r,seed)=>{
        const dx=b.x-a.x,dy=b.y-a.y,len=Math.max(1,Math.hypot(dx,dy));
        const amplitude=Math.min(len*.17,r*7.6);
        bolt(r,(p,u,i)=>{
          p.lerpVectors(a,b,u);
          if (i===0 || i===n) return;
          const d=amplitude*(.64*Math.sin(seed*16.19+i*2.57)+.36*Math.sin(i*4.76+seed))/len;
          p.x-=dy*d;
          p.y+=dx*d;
          p.z+=Math.sin(i*1.56+seed)*amplitude;
        },.28);
      };
    }
    const forks=list(8,i=>({arc:arc(i%2?0xff554c:cyan,6),a:vec(),b:vec()}));
    const flash=glow(g,cyan), charge=echo(g,0x9ff6ff), at=vec();
    return ({f,s,t,pose})=>{
      const {shock=0}=f.whip, beat=Math.floor(t*13), end=f.death;
      if (end) {
        // Its own charge crawls out from the wound to both wingtips.
        const zap=smooth((end.t-end.STAB)/.05)*(1-smooth((end.t-end.LIMP)/.1)), {rx,ry}=f.boss;
        flash.position.copy(start).z+=300;
        size(flash,rx*(1.1+.2*Math.sin(t*31))*zap);
        charge(player,0,0,0);
        forks.forEach(({arc,a,b},i)=>{
          const side=i%2?1:-1, near=.12+.28*Math.floor(i/2), jump=Math.sin(beat*2.3+i*4);
          a.set(start.x+side*rx*near*.9,start.y+ry*(.35*Math.sin(beat+i)),start.z+600);
          b.set(start.x+side*rx*(near+.36),start.y+ry*(.55*jump-.15),start.z+640);
          arc(a,b,s*.055*zap,i+beat);
        });
        return;
      }
      at.copy(player);
      flash.position.copy(at).z+=s*1.23;
      size(flash,s*(1.5+.25*Math.sin(16*t))*shock);
      at.z+=40;
      charge(at,shock>.02 ? pose.s*1.03 : 0,shock*(.45+.3*Math.sin(t*22)),0);
      forks.forEach(({arc,a,b},i)=>{
        const angle=i*tau/8+t*.89+.21*Math.cos(i*4+beat);
        const r=(1.5+.45*Math.sin(beat*1.87+i))*s;
        a.set(Math.cos(angle)*s*.32,Math.sin(angle)*s*.32,.64*s).add(player);
        b.set(Math.cos(angle)*r,Math.sin(angle)*r,1.18*s).add(player);
        arc(a,b,s*.05*shock,i+beat);
      });
    };
  }

  function stopTime(g) {
    const watch=node(g), dial=node(watch);
    rim(dial,black,1.23,.105,-.11);
    rim(dial,gold,1.23,.096,-.077);
    rim(dial,lemon,1.23,.052,.052,true);
    rim(dial,violet,1.31,.022,.055,true);
    for(let i=0;i<24;i++) {
      const tick=node(dial);
      tick.rotation.z=i*tau/24;
      box(tick,i%2?violet:bright,0,1.104,.053,.035,i%2?.06:.123,.036,true);
    }
    bake(dial);
    glass(disc(watch,violet,0,0,-.09,1.19,.031,true,48),.29);
    const hands=[1,.69].map((len,i)=>{
      const hand=node(watch,0,0,.017+i*.044);
      box(hand,black,0,.38*len,0,.112,len*1.19,.077);
      box(hand,i?lemon:white,0,.38*len,.057,.057,len*1.13,.053,true);
      return bake(hand);
    });
    disc(watch,gold,0,0,.147,.095,.077,true);
    const copies=list(4,()=>echo(g,violet));
    const pulse=rim(g,violet,1,.021,0,true);
    const ghost=vec();
    return ({f,e,s,t,w,charge})=>{
      const end=f.death, broken=end ? smooth((end.t-end.STRIKE)/.12) : 0;
      const tick=(f.tick || 0)-(end ? 16*smooth((end.t-end.REWIND)/(end.RETURN-end.REWIND)) : 0);
      watch.position.copy(player);
      // The hands need clearance in front of both engines at maximum tilt.
      watch.position.z+=s*1.94;
      watch.rotation.set(.46+.12*Math.sin(t),.32*Math.sin(t*2),-.12);
      size(watch,charge===1 ? s*(1+.53*(1-e))*(1-broken) : 0);
      hands[0].rotation.z=-tick*tau/12;
      hands[1].rotation.z=1.11+tick*tau/40;
      pulse.position.copy(start);
      pulse.rotation.x=.23;
      size(pulse,charge<1 ? charge*Math.hypot(player.x-start.x,player.y-start.y) : 0);
      copies.forEach((copy,i)=>{
        const x=f.ghosts[i];
        ghost.set((x || 0)-w/2,player.y,-110-i);
        const show=x!==undefined && Math.abs(ghost.x-player.x)>s*.39;
        copy(ghost,show?s*.88*(1-broken):0,.16+i*.085,0);
      });
    };
  }

  function gravity(g) {
    // A whirlpool of the disc's own light, let down from the horizon and wrapped round the hull.
    // Its front crosses the ship and its far side passes behind.
    const pull={foot:{value:vec()},top:{value:vec()},size:{value:1},flow:{value:0},heat:{value:0},reach:{value:0},power:{value:0}};
    const vortex=new T.Mesh(new T.PlaneGeometry(1,1,80,40),new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:pull,
      vertexShader:`varying float k, turn, front; uniform vec3 foot,top; uniform float size,flow;
        void main(){
          k=position.y+.5; turn=position.x+.5;
          float a=turn*6.2831853, wide=size*(mix(1.5,.17,pow(k,.5))+.35*pow(1.-k,7.));
          front=sin(a);
          vec3 p=mix(foot,top,k);
          p.x+=size*.16*sin(k*5.-flow*2.6)*sin(k*3.1416);
          p+=vec3(cos(a)*wide,-front*wide*.30,front*wide*1.7);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`varying float k, turn, front; uniform float flow,heat,reach,power;
        void main(){
          // Threads wind up the funnel, closer together as it narrows.
          float wind=pow(k,.8)*9.-turn*3.-flow*1.5, thread=fract(wind), lane=floor(wind);
          float dash=fract(turn+k*.7-flow*.55+mod(lane,3.)/3.), taper=smoothstep(.0,.55,dash)*(1.-smoothstep(.86,.98,dash));
          float width=(.22+.12*heat)*taper*smoothstep(.0,.5,abs(front)), off=abs(thread-.5);
          float line=1.-smoothstep(width-.05,width,off), core=1.-smoothstep(width*.45-.03,width*.45,off);
          float ends=smoothstep(.0,.05,k)*(1.-smoothstep(.84,1.,k))*smoothstep(1.-reach,1.12-reach,k);
          vec3 color=mix(vec3(1.,.44,.06),vec3(1.,.72,.16),smoothstep(.1,.7,k));
          color=mix(color,vec3(1.,.95,.60),core);
          float haze=(.07+.12*k)*abs(front);
          float shown=max(line*mix(.34,.96,smoothstep(-.15,.15,front)),haze)*ends*power;
          if(shown<.01) discard;
          gl_FragColor=vec4(color,shown);
        }`
    }));
    vortex.frustumCulled=false;
    vortex.renderOrder=5;
    g.add(vortex);
    const jets=list(3,i=>filament(g,18,[0xff942b,gold,lemon][i],bright));
    // Red-shifted afterimages, replaying where the ship was a moment ago.
    const echoes=[0xff5a2a,0xe0322a,0x9c1f3a].map(c=>echo(g,c).copy);
    const tail=filament(g,16,0xff942b,bright);
    let past=[], flow=0, before=0;
    return ({f,s,t,charge})=>{
      const {heat=0,blast=0,crush=0,ride=0,lure=0}=f.hole || {};
      if (t<before) { past=[]; flow=0; }
      flow+=(t-before)*(.7+2.4*heat);
      before=t;
      past.push({t,seen:ship.visible,at:ship.position.clone(),turn:ship.quaternion.clone(),scale:ship.scale.clone()});
      while (past.length>1 && past[0].t<t-.5) past.shift();
      const at=age=>past.findLast(p=>p.t<=t-age) || past[0];
      tail(s*.13*ride,(p,_,i)=>{
        p.copy(at(i*.026).at);
        p.z-=30+i*4;
      },.96);
      echoes.forEach((copy,i)=>{
        const old=past.findLast(p=>p.t<=t-.06*(i+1));
        copy.visible=ride>.01 && !!old?.seen;
        if (!copy.visible) return;
        copy.position.copy(old.at);
        copy.position.z-=60*(i+1);
        copy.quaternion.copy(old.turn);
        copy.scale.copy(old.scale);
        for (const m of copy.children) m.material.opacity=ride*(.55-.14*i);
      });
      jets.forEach((jet,i)=>jet(s*(.2-.05*i)*blast,(p,u)=>{
        p.lerpVectors(player,start,u);
        const wave=Math.sin(u*9-t*38+i*2.1)*s*.3*Math.sin(u*Math.PI)*(i ? 1 : .2);
        p.x+=wave;
        p.y+=wave*.4;
      },.6));
      const power=(1-crush)*lure;
      vortex.visible=power>.01 && charge>.01;
      pull.foot.value.copy(player);
      pull.foot.value.y-=s*.22;
      pull.foot.value.z+=s*.4;
      pull.top.value.copy(start);
      pull.size.value=s*(1-.18*heat);
      pull.flow.value=flow;
      pull.heat.value=heat;
      pull.reach.value=charge*1.12;
      pull.power.value=power;
    };
  }

  // Three strips share a tapered spiral. The wide translucent wake sits under
  // two thin, broken edges, with the far turns dimmed as they travel behind it.
  // The ribbons belong to the boss. This is the snap as each one catches, and the rush as they rip away.
  function snare(g) {
    const flash=glow(g,0xfffbe8), rush=node(g);
    const arcs=list(3,i=>{
      const arc=node(rush);
      glass(part(arc,new T.TorusGeometry(1.05+.2*i,.035-.007*i,4,30,1.9),[lemon,cyan,0xb07cff][i],0,0,0,true),1);
      arc.rotation.z=i*2.1;
      return arc;
    });
    return ({f,s})=>{
      const {flash:snap,t}=f.knot, u=Math.max(0,Math.min(1,(t-2.45)/.7)), on=u>0 && u<1 ? Math.sin(Math.PI*Math.sqrt(u)) : 0;
      flash.position.copy(player).z+=s*1.4;
      size(flash,s*1.5*snap);
      rush.visible=on>.01;
      rush.position.copy(player).z+=s*1.2;
      rush.rotation.z=-f.pose.roll*1.2;
      arcs.forEach((arc,i)=>{
        size(arc,s*(.75+.7*u+.05*i));
        arc.children.forEach(m=>m.material.opacity=on);
      });
    };
  }

  // A train running straight at the camera. The scene's camera is flat, so the
  // shaders add the perspective, with the vanishing point on the boss.
  function rails(g) {
    const shared={origin:{value:[0,0]},shift:{value:[0,0]},unit:{value:1}};
    const material=(uniforms,body)=>new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:{...shared,...uniforms},
      vertexShader:`attribute vec4 paint; varying vec4 tone; varying vec3 at; varying float depth;
        uniform vec2 origin,shift; uniform float unit,run;
        void main(){
          at=position; tone=paint;
          depth=1.+(run-position.z)/9.;
          mat4 flat4=projectionMatrix*viewMatrix;
          vec4 middle=flat4*vec4(origin,0.,1.);
          vec2 off=(flat4*vec4(position.xy*unit+shift,0.,0.)).xy;
          gl_Position=vec4(middle.xy*depth+off,middle.z*depth+.1*(depth-1.),depth);
        }`,
      fragmentShader:`varying vec4 tone; varying vec3 at; varying float depth;
        uniform float run,reach,clock;
        ${body}`
    });
    const train={run:{value:0},reach:{value:0},clock:{value:0}}, line={run:{value:0},reach:{value:0},clock:train.clock};
    const {sculpture}=window.VMFlythrough, night=0x0a0b1c;
    const solid=material(train,`void main(){
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      if(!gl_FrontFacing) n=-n;
      float lit=.5+.5*dot(n,normalize(vec3(-.4,.8,.45)));
      vec3 c=tone.rgb*(.42+.3*smoothstep(.4,.44,lit)+.34*smoothstep(.72,.76,lit));
      c=mix(c,tone.rgb,tone.a);
      gl_FragColor=vec4(mix(vec3(.06,.1,.2),c,exp(-max(depth-1.5,0.)*.13)),1.);
    }`);
    const edge=material(train,'void main(){ gl_FragColor=vec4(tone.rgb,1.); }');
    const b=(w,h,d)=>new T.BoxGeometry(w,h,d), lit={glow:1};
    const body=sculpture(solid,edge,night);
    const teal=0x198e91, deep=0x0f5f66, ice=0x9af6ff;
    // The engine: a raked nose over a plough.
    const nose=geometry([-1.3,-1,0, 1.3,-1,0, 1.3,.1,0, -1.3,.1,0, -1.1,1.3,-2.6, 1.1,1.3,-2.6, -1.3,-1,-2.6, 1.3,-1,-2.6],
      [0,1,2,0,2,3, 3,2,5,3,5,4, 0,3,4,0,4,6, 1,7,5,1,5,2]);
    const hull=0x2a3560, ember=0xff3a1c;
    body.add(nose,hull,0,0,0);
    // A long toothed plough.
    body.add(geometry([-1.5,-1.7,1.1, 0,-1.7,2.6, 1.5,-1.7,1.1, -1.3,-.62,.03, 0,-.5,.7, 1.3,-.62,.03],[0,1,4,0,4,3,1,2,5,1,5,4]),red,0,0,0);
    for(const x of [-1,1]) {
      for(let k=0;k<3;k++) body.add(b(.1,1.05,.14),night,x*(.32+k*.42),-1.16,1.86-k*.52,{turn:[-.75,0,x*.12]});
      // Slanted windscreen and lamps, like a scowl.
      body.add(b(1.02,.06,.74),night,x*.54,.92,-1.5,{turn:[.44,0,x*-.2]});
      body.add(b(.84,.06,.5),gold,x*.54,.97,-1.48,{turn:[.44,0,x*-.2],glow:1});
      body.add(b(.98,.42,.12),night,x*.72,-.16,.03,{turn:[0,0,x*.34]});
      body.add(b(.8,.22,.12),ember,x*.72,-.16,.09,{turn:[0,0,x*.34],glow:1});
      body.add(b(.12,.14,3),ember,x*1.12,1.3,-2.9,lit);
    }
    body.add(b(.26,.3,3),red,0,.72,-1.15,{turn:[.44,0,0]});
    for(let i=0;i<7;i++) {
      const z=-2.6-i*7.4, long=i?6.9:4.4, middle=z-long/2;
      body.add(b(2.6,2.3,long),i?teal:hull,0,.15,middle);
      body.add(b(2.2,.3,long-.3),i?deep:red,0,1.42,middle);
      body.add(b(2,.6,long-.6),night,0,-1.25,middle);
      for(const x of [-1.31,1.31]) {
        body.add(b(.05,.95,long-.5),night,x,.42,middle,{edges:false});
        for(let j=0;j<(i?5:2);j++) body.add(b(.07,.62,.88),(i+j)%3?ice:gold,x,.42,z-.95-j*1.28,lit);
        body.add(b(.07,.13,long),mint,x,-.55,middle,lit);
        for(let j=0;j<(i?4:3);j++) body.add(new T.CylinderGeometry(.42,.42,.22,10),j%2?iron:night,x*.86,-1.42,z-.9-j*1.45,{turn:[0,0,Math.PI/2]});
      }
      if(i) body.add(b(1.7,1.7,.55),night,0,.05,z+.28);
    }
    // Air torn off the train as it passes.
    for(let i=0;i<20;i++) {
      const a=i*2.39996, r=2.3+(i*.618%1)*1.8;
      body.add(b(.05,.05,3+i%4*1.7),i%4?mint:bright,Math.cos(a)*r,Math.abs(Math.sin(a))*r-.6,-i*2.5,lit);
    }
    const express=body.finish(g);

    // The rails race ahead of the engine, so the visitor sees which side it will take.
    const glowLine=material(line,`void main(){
      if(-at.z<reach) discard;
      float pulse=smoothstep(.6,1.,fract((at.z-clock*70.)/26.));
      vec3 c=mix(tone.rgb*mix(.55,1.,exp(-max(depth-1.,0.)*.12)),vec3(1.),pulse*.7);
      gl_FragColor=vec4(c,1.);
    }`);
    const track=sculpture(glowLine,glowLine,night);
    for(const x of [-1.05,1.05]) for(let z=0;z<30;z++) track.add(b(.13,.13,3.02),mint,x,-1.9,6-z*3,lit);
    for(let i=0;i<44;i++) track.add(b(3,.07,.2),0x1c7f86,0,-2,6-i*2,lit);
    const lane=track.finish(g);

    let turn=-1, x=0;
    return ({f,s,t,charge})=>{
      const {n,u,side}=f.rush;
      // It picks its lane early, then holds it.
      if(turn!==n || u<.2) x=player.x+side*s*1.95;
      turn=n;
      const live=u<1;
      express.visible=live && u>.02;
      lane.visible=live;
      shared.origin.value=[start.x,start.y];
      shared.shift.value=[x-start.x,player.y-start.y+s*.35];
      shared.unit.value=s*.78;
      train.clock.value=t%100;
      // The nose draws level with the ship halfway through its run.
      train.run.value=118*(.5-u)*(u<.5?1:1.06)+2;
      line.reach.value=u<.5 ? 90*(1-smooth(u/.22)) : 0;
      if(u>.86) line.run.value=-260*(u-.86);
      else line.run.value=0;
    };
  }

  function seize(g) {
    const fan=glass(part(g,geometry(new Float32Array(9)),cyan,0,0,0,true),.24);
    fan.frustumCulled=false;
    const sheet=fan.geometry.attributes.position;
    const scan=node(g), corners=node(scan);
    for(const x of [-1,1]) for (const y of [-1,1]) {
      box(corners,cyan,x*1.14,y*.84,0,.31,.05,.039,true);
      box(corners,cyan,x*1.265,y*.71,0,.05,.31,.039,true);
    }
    bake(corners);
    const stripe=box(scan,0xe6ffff,0,0,0,2.54,.045,.056,true);
    const flare=glow(g,cyan), eye=vec();
    return ({f,s:unit,t,pose})=>{
      const s=Math.min(unit,pose.s*1.15);
      const {t:now}=f.grab;
      const looking=smooth((now-.75)/.12)*(1-smooth((now-1.85)/.1));
      eye.copy(start);
      eye.y+=f.boss.ry*mix(.42,.12,smooth((now-.2)/.2));
      eye.z+=s*3;
      scan.position.copy(player);
      scan.position.z+=s*1.54;
      size(scan,s*looking);
      const y=.78*Math.sin(t*8);
      stripe.position.y=y;
      fan.visible=looking>.02;
      sheet.setXYZ(0,eye.x,eye.y,eye.z);
      for(const side of [-1,1])
        sheet.setXYZ(side<0?1:2,player.x+side*s*1.27*looking,player.y+y*s*looking,player.z+s*1.5);
      sheet.needsUpdate=true;
      flare.position.copy(eye);
      size(flare,s*(.9*looking+1.8*smooth(now/.2)*(1-smooth((now-.25)/.3))));
    };
  }
  // What the ship is trapped in: a sagging globe of liquid that sets into rock, then bursts
  // into granules that storm round the ship before the maw draws the powder in.
  function engulf(g) {
    const uniforms={clock:{value:0},wrap:{value:0},sway:{value:0},set:{value:0},crack:{value:0}};
    const globe=new T.Mesh(new T.PlaneGeometry(2.7,2.7),new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms,
      vertexShader:`varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p; uniform float clock,wrap,sway,set,crack;
        const vec3 ACID=vec3(.62,1.,.08), INK=vec3(.012,.01,.035);
        vec2 hash(vec2 v){return fract(sin(vec2(dot(v,vec2(127.1,311.7)),dot(v,vec2(269.5,183.3))))*43758.5453);}
        void main(){
          float a=atan(p.y,p.x), l=length(p);
          float wet=.98+.03*sin(a*3.+clock*4.)+.022*sin(a*5.-clock*6.);
          float r=mix(wet,1.-.07*abs(sin(a*3.5+.6))-.03*abs(sin(a*8.)),set);
          float d=l-r;
          if(d>.05) discard;
          float rim=l/r;
          vec3 color=mix(vec3(.1,.34,.12),ACID*.8,smoothstep(.55,1.,rim));
          float alpha=mix(.26,.72,smoothstep(.45,.98,rim));
          // Tar settles in the bottom and slops from side to side.
          float level=-.5+.16*sin(p.x*2.6+clock*2.4)+p.x*sway*.55;
          float tar=1.-smoothstep(level-.012,level+.012,p.y);
          color=mix(color,vec3(.03,.035,.1),tar*.92); alpha=mix(alpha,.88,tar);
          float line=1.-smoothstep(.015,.035,abs(p.y-level));
          color=mix(color,ACID,line); alpha=max(alpha,line);
          for(int i=0;i<7;i++){
            float k=float(i), rise=fract(clock*(.35+.06*k)+k*.37);
            vec2 at=vec2(.62*sin(k*2.4)+.05*sin(clock*5.+k),mix(-.75,.75,rise));
            float b=abs(length(p-at)-(.035+.03*fract(k*.61)));
            float ring=(1.-smoothstep(.008,.02,b))*(1.-smoothstep(.7,.85,length(at)));
            color=mix(color,vec3(.93,1.,.75),ring); alpha=max(alpha,ring*.9);
          }
          float shine=step(abs(l-.8*r),.045)*step(abs(a-2.2),.42)+step(length(p-vec2(-.12,.8)),.05);
          color=mix(color,vec3(1.),min(1.,shine)); alpha=max(alpha,min(1.,shine)*.95);
          // Sets from the bottom up.
          float climb=mix(-1.25,1.25,set)+.09*sin(p.x*9.)-p.y;
          if(set>0. && climb>0.){
            vec2 v=p*2.9+4., cell=floor(v), id=cell; float near=9., next=9.;
            for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
              vec2 c=cell+vec2(float(x),float(y)), o=c+.15+.7*hash(c)-v;
              float q=length(o);
              if(q<near){next=near;near=q;id=c;} else next=min(next,q);
            }
            float seam=(next-near)*.5;
            vec3 n=normalize(vec3(p/r,sqrt(max(.02,1.-rim*rim)))+vec3((hash(id+7.)-.5)*.9,0.));
            float lit=dot(n,normalize(vec3(-.5,.7,.52)));
            color=mix(vec3(.09,.09,.15),vec3(.24,.25,.35),step(.05,lit));
            color=mix(color,vec3(.5,.53,.64),step(.5,lit));
            color=mix(color,vec3(.84,.87,.92),step(.86,lit));
            color=mix(color,INK,step(seam,.03));
            // Every blow drives the cracks further down from the top.
            float split=step(length(p-vec2(0.,.95)),crack*2.4);
            color=mix(color,mix(ACID,vec3(1.,1.,.8),step(seam,.025)),split*step(seam,.03+.05*crack));
            color=mix(color,vec3(.9,1.,.7),1.-smoothstep(.03,.07,climb));
            alpha=1.;
          }
          float edge=smoothstep(-.05,-.03,d);
          color=mix(color,INK,edge); alpha=max(alpha,edge);
          gl_FragColor=vec4(color,alpha*(1.-smoothstep(.02,.045,d))*min(1.,wrap*2.));
        }`
    }));
    g.add(globe);

    const position=[], seed=[], luck=n=>Math.abs(Math.sin(n*12.9898)*43758.5453)%1;
    for(let i=0;i<900;i++) for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      position.push(x,y,0);
      seed.push(luck(i+1),luck(i+901),luck(i+1801));
    }
    const geo=geometry(position);
    geo.setAttribute('seed',new T.Float32BufferAttribute(seed,3));
    const wind={age:{value:0},feed:{value:0},maw:{value:vec()}};
    const storm=new T.Mesh(geo,new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:wind,
      vertexShader:`attribute vec3 seed; varying vec3 tint; varying vec2 q; varying float big;
        uniform float age,feed; uniform vec3 maw;
        void main(){
          q=position.xy;
          // Bursts out, is caught by the whirl, and passes in front of the ship and behind it.
          float out_=1.-exp(-age*7.), a=seed.x*6.2832+age*(6.+5.*seed.z)*out_;
          float reach=mix(.5+.5*seed.y,1.15+1.5*seed.y*seed.y,out_);
          vec3 p=vec3(cos(a)*reach,sin(a)*reach*.42+(seed.z-.5)*1.1*out_,sin(a)*-1.6);
          p.xy+=normalize(vec2(cos(a),sin(a)))*.7*exp(-age*5.)*out_*seed.z;
          float pull=smoothstep(0.,1.,(age-.5-.38*seed.z)/.42)*feed;
          float grind=smoothstep(.25,.75,age-.2*seed.y);
          big=1.-grind;
          vec3 path=mix(p,maw+vec3(0.,(seed.x-.5)*.5,0.),pull);
          path.xy+=sin(pull*3.1416)*vec2(cos(seed.x*6.2832+age*6.),sin(seed.x*6.2832+age*6.))*.45;
          float gone=max(smoothstep(.9,1.,pull),(1.-feed)*smoothstep(.12,.5,age-.15*seed.z));
          float size=mix(.035+.06*fract(seed.x*7.3+seed.z),.014+.016*seed.x,grind)*(1.-gone);
          float roll=seed.z*6.+age*16.*(seed.x-.5);
          path.xy+=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*position.xy*vec2(1.,.6+.4*seed.x)*size;
          tint=fract(seed.x*31.7+seed.y*17.3)<.18?vec3(.62,1.,.08):mix(vec3(.3,.32,.43),vec3(.88,.91,.96),step(.45,seed.x));
          tint=mix(tint,vec3(.75,1.,.3),pull);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(path,1.);
        }`,
      fragmentShader:`varying vec3 tint; varying vec2 q; varying float big;
        void main(){gl_FragColor=vec4(max(abs(q.x),abs(q.y))>.74 && big>.35 ? vec3(.012,.01,.035) : tint,1.);}`
    }));
    storm.frustumCulled=false;
    g.add(storm);
    return ({f,s,t})=>{
      const {wrap,set,crack,grain}=f.brew;
      const wide=Math.max(s,ship.scale.x*4.2);
      globe.visible=wrap>.02;
      uniforms.clock.value=t;
      uniforms.wrap.value=wrap;
      uniforms.sway.value=Math.sin(t*3.4);
      uniforms.set.value=set;
      uniforms.crack.value=crack;
      globe.position.copy(player);
      globe.position.z+=s*1.6;
      globe.rotation.z=set*-f.pose.roll;
      // The rock closes in until the wingtips stick out of it.
      const r=wide*mix(1.42,.9,set)*mix(.35,1,wrap), slop=.05*Math.sin(t*5)*(1-set);
      globe.scale.set(r*(1+slop),r*(1-slop),1);
      storm.visible=grain>0 && grain<1.5;
      wind.age.value=grain;
      wind.feed.value=f.death ? 0 : 1;
      storm.position.copy(player);
      size(storm,wide);
      wind.maw.value.copy(start).sub(player).multiplyScalar(1/wide);
      wind.maw.value.z=-1.6;
    };
  }
  // Shots and blasts sit in their own group, so they can be warmed up before the first fight.
  const arms=new T.Group();
  function own(mesh) {
    mesh.material=mesh.material.clone();
    return mesh;
  }

  // A laser bolt pointing along +Y, with its tip at the origin.
  function laserBolt() {
    const g=node(arms);
    // Inked like the ships: a dark outline, the boss color, then a white-hot core.
    cylinder(g,0x0e0a16,0,-37,-9,7.4,82,4.6,true,8);
    const sheath=own(cylinder(g,cyan,0,-36,0,5.2,76,2.8,true,8));
    cylinder(g,bright,0,-28,6,2.3,54,1.1,true,6);
    const tip=glow(g,cyan);
    tip.scale.setScalar(30);
    tip.position.z=-12;
    return (b,w,h,unit)=>{
      g.visible=!!b;
      if (!b) return;
      g.position.set(b.x-w/2,h/2-b.y,unit*245);
      g.rotation.z=-b.a-Math.PI/2;
      // Stretch out of the barrel, then thin with distance.
      const k=unit*b.power*(1-.38*Math.min(1,b.age*3));
      g.scale.set(k,k*Math.min(1.25,.2+b.age*17),k);
      sheath.material.color.set(b.color);
      tip.material.uniforms.tint.value.set(b.color);
    };
  }

  function star(g,c,spikes,inner,z) {
    const points=[];
    const at=i=>{
      const a=i*Math.PI/spikes, r=i%2 ? inner : 1-.24*Math.abs(Math.sin(i*2.7));
      return [r*Math.cos(a),r*Math.sin(a),0];
    };
    for(let i=0;i<spikes*2;i++) points.push(0,0,0,...at(i),...at((i+1)%(spikes*2)));
    return own(part(g,geometry(points),c,0,0,z,true));
  }

  // An inked comic explosion: a jagged flash, rolling fire that cools to smoke, and a broken ring.
  // The middle clears first, so whatever is breaking stays in view.
  const REACH=2.7;
  function blast() {
    const live={u:{value:0},seed:{value:0},ink:{value:.05},smoke:{value:0},tint:{value:new T.Color()}};
    const g=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:live,
      vertexShader:`varying vec2 p; void main(){p=position.xy*${REACH};gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p; uniform float u,seed,ink,smoke; uniform vec3 tint;
        const vec3 INK=vec3(.055,.04,.09);
        float luck(float n){return fract(sin(n*12.9898+seed*7.13)*43758.5453);}
        // Uneven spikes around a circle. Returns how far inside the outline a point is.
        float spikes(float a,float r,float n,float low,float high){
          float k=(a+seed)/6.2831853*n, id=mod(floor(k),n), t=1.-abs(fract(k)-.5)*2.;
          return mix(low,high*(.68+.5*luck(id)),t*t)-r;
        }
        void main(){
          float r=length(p), a=atan(p.y,p.x)+3.1415927, out_=1.-pow(1.-u,3.);
          vec4 color=vec4(0.);
          if(smoke<.5){
            // A thin ring, broken up as it spreads, with speed lines riding just inside it.
            float ring=.55+2.*out_, wide=.055*(1.-u), gap=luck(floor((a+seed)*2.7));
            float off=abs(r-ring)-wide;
            if(off<ink*.45 && u*1.5<gap+.2) color=vec4(off<0. ? mix(tint,vec3(1.,1.,.94),.65) : INK,1.);
            float k=(a+seed)/6.2831853*17., id=floor(k), from=.75+1.15*out_+.3*luck(id+30.), long_=(.25+.5*luck(id+60.))*(1.-u);
            float along=(r-from)/max(long_,.001), thin=(.13*(1.-along))*(1.-smoothstep(.3,.62,u));
            float line=abs(fract(k)-.5)*6.2831853/17.*r-thin*.5;
            if(along>0. && along<1. && luck(id+90.)>.35 && line<ink*.5) color=vec4(line<0. ? vec3(1.,.93,.55) : INK,1.);
          }
          // Puffs roll outwards. The inner ones burn out first.
          float edge=9., lit=0., cool=0.;
          for(int i=0;i<15;i++){
            float n=float(i), ring=mod(n,3.), start=.05*ring;
            float age=clamp((u-start)/(1.-start),0.,1.), size=.20+.30*luck(n);
            float w=size*smoothstep(0.,.14,age)*(1.-smoothstep(.22+.17*ring,.66+.16*ring,age));
            float turn=n*2.39996+seed+.5*age+.9*luck(n+20.);
            vec2 q=p-vec2(cos(turn),sin(turn))*(.2+out_*(.22+.27*ring))*(.7+.55*luck(n+10.))*mix(1.,.45,smoke);
            float d=length(q)-w;
            if(w>.01 && d<edge){edge=d; lit=dot(q/w,vec2(-.55,.83)); cool=age+.12*luck(n+40.);}
          }
          if(edge<0.){
            float heat=1.05-cool*1.75+.2*lit;
            vec3 dark=mix(vec3(.20,.14,.38),tint*vec3(.34,.24,.46),.35);
            vec3 fire=mix(dark,tint*vec3(.72,.5,.66),step(.16,heat));
            fire=mix(fire,tint,step(.36,heat));
            fire=mix(fire,vec3(1.,.80,.22),step(.56,heat));
            fire=mix(fire,vec3(1.,.98,.82),step(.80,heat));
            vec3 puff=mix(vec3(.21,.17,.38),mix(vec3(.37,.32,.56),vec3(.62,.58,.78),step(.45,lit)),step(-.15,lit));
            fire=mix(fire,puff,smoke);
            // Printed dots on the shaded side.
            vec2 cell=fract(mat2(.8,-.6,.6,.8)*p*mix(9.,3.5,smoke))-.5;
            fire*=1.-.34*step(length(cell),.30)*step(lit,-.12);
            color=vec4(edge>-ink ? INK : fire,1.);
          }
          if(smoke<.5 && u<.26){
            float k=u/.26, grow=(.82+.3*k)*(1.-smoothstep(.55,1.,k));
            float body=spikes(a,r/max(grow,.001),13.,.62,1.62)*grow;
            if(body>-ink*1.2){
              color=vec4(INK,1.);
              if(body>0.) color.rgb=tint;
              if(body>.13*grow) color.rgb=vec3(1.,.82,.24);
              if(spikes(a+.4,r/max(grow,.001),9.,.34,.85)>0.) color.rgb=vec3(1.,1.,.94);
            }
          }
          if(color.a<.5) discard;
          gl_FragColor=color;
        }`
    }));
    g.frustumCulled=false;
    arms.add(g);
    return (b,w,h,unit)=>{
      g.visible=!!b && b.age>=0;
      if (!g.visible) return;
      g.position.set(b.x-w/2,h/2-b.y,b.smoke ? -700 : 330);
      size(g,b.r*REACH);
      live.u.value=Math.min(1,b.age/b.life);
      live.seed.value=b.spin;
      live.ink.value=Math.max(2.4,4*unit)/b.r;
      live.smoke.value=b.smoke ? 1 : 0;
      live.tint.value.set(b.color).convertLinearToSRGB();
    };
  }

  // A flash on each cannon.
  function muzzles() {
    return [-1,1].map(side=>{
      const g=node(arms), flare=star(g,lemon,7,.42,3), halo=glow(g,cyan);
      return (f,w,h,unit)=>{
        const k=f && !f.over ? f.muzzle : 0;
        g.visible=k>.05;
        if (!g.visible) return;
        const {x,y}=f.gun(side);
        g.position.set(x-w/2,h/2-y,unit*250);
        size(flare,unit*25*k);
        flare.rotation.z=f.t*30*side;
        size(halo,unit*62*k);
        halo.material.uniforms.tint.value.set(f.finisher ? lemon : f.view.accent);
      };
    });
  }

  // One dynamic mesh for all of the tumbling comic-book chips. Their centers
  // still follow the original particle simulation in battle.js.
  function chips() {
    const max=260, coords=new T.Float32BufferAttribute(new Float32Array(max*72),3);
    const colors=new T.Float32BufferAttribute(new Float32Array(max*72),3);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',coords);
    geo.setAttribute('color',colors);
    const batch=new T.Mesh(geo,light);
    batch.frustumCulled=false;
    root.add(batch);
    const tint=new T.Color(), points=list(4,()=>vec());
    const tri=[0,1,3,1,2,3,2,0,3,2,1,0];
    return (sparks,w,h)=>{
      let n=0;
      for(const p of sparks) {
        const u=p.age/p.life, r=p.r*(p.chunk ? 1-u**4 : 1-u);
        // Streaks point along their flight. Chips tumble.
        const a=p.streak ? -Math.atan2(p.vy,p.vx) : p.spin+p.age*5, pitch=p.age*9+p.spin;
        const long=p.streak ? 5 : p.long || 1;
        const cs=Math.cos(a), sn=Math.sin(a), cp=Math.cos(pitch), sp=Math.sin(pitch);
        const x=p.x-w/2, y=h/2-p.y, z=140+Math.sin(p.spin*7)*u*420;
        points[0].set(1,0,0);
        points[1].set(-.7,.8,0);
        points[2].set(-.5,-.9,0);
        points[3].set(-.25,.1,.77);
        for(const q of points) {
          const v=q.y*cp-q.z*sp;
          const u=q.x*long;
          q.set(x+r*(cs*u-sn*v),y+r*(sn*u+cs*v),z+r*(q.y*sp+q.z*cp));
        }
        tint.set(p.color);
        for(let j=0;j<tri.length;j++) {
          const q=points[tri[j]], shade=j<3 ? 1.33 : j<6 ? .47 : .94;
          coords.setXYZ(n,q.x,q.y,q.z);
          colors.setXYZ(n++,tint.r*shade,tint.g*shade,tint.b*shade);
        }
        // An ink copy, a little larger and just behind.
        if(p.chunk) for(const j of tri) {
          const q=points[j], dx=q.x-x, dy=q.y-y, grow=1+3.2*Math.min(1,r/6)/Math.max(1,Math.hypot(dx,dy));
          coords.setXYZ(n,x+dx*grow,y+dy*grow,q.z-r*4);
          colors.setXYZ(n++,.004,.003,.01);
        }
      }
      geo.setDrawRange(0,n);
      batch.visible=n>0;
      if (n) coords.needsUpdate=colors.needsUpdate=true;
    };
  }

  function shockwave() {
    const g=node(root);
    const rings=[1,.72,.45].map((scale,i)=>{
      const m=rim(g,[cyan,white,lemon][i],1,[.013,.01,.008][i],0,true);
      glass(m,1);
      m.rotation.set(.24+i*.27,0,.33*i);
      return {m,scale};
    });
    return (f,w,h)=>{
      g.visible=!!f?.over;
      if (!g.visible) return;
      g.position.set(f.boss.x-w/2,h/2-f.boss.y,-180);
      rings[0].m.material.color.set(f.view.accent);
      const radius=Math.sqrt(1-f.k)*h*.75;
      rings.forEach(({m,scale},i)=>{
        size(m,radius*scale);
        m.material.opacity=f.k*f.k;
        m.rotation.y=(1-f.k)*.36*i;
      });
    };
  }

  const builders=[split,shock,stopTime,gravity,snare,rails,seize,engulf];
  const cache=[], bolts=[], blasts=[];
  let current, debris, wave, flashes;
  // Enough for held fire and the final chain of blasts, built once.
  function prepareArms() {
    if (!flashes) {
      flashes=muzzles();
      bolts.push(...list(12,laserBolt));
      blasts.push(...list(15,blast));
    }
    return arms;
  }
  function prepare(i) {
    if (!debris) {
      debris=chips();
      wave=shockwave();
    }
    if (!cache[i]) {
      const g=node(root);
      cache[i]={g,index:i,draw:builders[i](g)};
      root.remove(g);
    }
    return cache[i].g;
  }
  const draw=(f,pose,w,h,fx)=>{
    // Detach the effect tree between battles so normal flight never traverses it.
    if (!fx) {
      if (root.parent) scene.remove(root);
      return;
    }
    if (!root.parent) scene.add(root);
    prepare(f?.st.idx ?? 0);
    if (prepareArms().parent!==root) root.add(arms);
    const {unit,sparks,charge}=fx;
    debris(sparks,w,h);
    wave(f,w,h);
    bolts.forEach((show,i)=>show(fx.bolts[i],w,h,unit));
    blasts.forEach((show,i)=>show(fx.booms[i],w,h,unit));
    for (const flash of flashes) flash(f,w,h,unit);
    if (current && (current.index!==f?.st.idx || f.over)) {
      root.remove(current.g);
      current=null;
    }
    if (!f || f.over) return;
    const i=f.st.idx;
    current=cache[i];
    if (!current.g.parent) root.add(current.g);
    const boss=f.view.boss || f.boss;
    start.set(boss.x-w/2,h/2-boss.y,-960);
    player.copy(ship.position);
    cast.lerpVectors(start,player,charge);
    const s=i===0 ? pose.s : 100*unit;
    current.draw({f,s,w,h,pose,charge,t:f.t,e:f.e});
  };
  return Object.assign(draw,{prepare,prepareArms});
};
