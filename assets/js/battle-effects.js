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
      const {shock=0}=f.whip, beat=Math.floor(t*13);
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
      const tick=f.tick || 0;
      watch.position.copy(player);
      // The hands need clearance in front of both engines at maximum tilt.
      watch.position.z+=s*1.94;
      watch.rotation.set(.46+.12*Math.sin(t),.32*Math.sin(t*2),-.12);
      size(watch,charge===1 ? s*(1+.53*(1-e)) : 0);
      hands[0].rotation.z=-tick*tau/12;
      hands[1].rotation.z=1.11+tick*tau/40;
      pulse.position.copy(start);
      pulse.rotation.x=.23;
      size(pulse,charge<1 ? charge*Math.hypot(player.x-start.x,player.y-start.y) : 0);
      copies.forEach((copy,i)=>{
        const x=f.ghosts[i];
        ghost.set((x || 0)-w/2,player.y,-110-i);
        const show=x!==undefined && Math.abs(ghost.x-player.x)>s*.39;
        copy(ghost,show?s*.88:0,.16+i*.085,0);
      });
    };
  }

  function gravity(g) {
    // The front of the funnel crosses the hull. The far side disappears
    // behind it, with each trail tapering towards the horizon.
    const paths=list(12,i=>filament(g,18,i%3?0xff942b:gold,i%3?lemon:bright));
    const jets=list(3,i=>filament(g,18,[0xff942b,gold,lemon][i],bright));
    // Red-shifted afterimages, replaying where the ship was a moment ago.
    const echoes=[0xff5a2a,0xe0322a,0x9c1f3a].map(c=>echo(g,c).copy);
    let past=[], flow=0, before=0;
    return ({f,s,t,charge})=>{
      const {t:now=0,heat=0,shut=0,blast=0,crush=0,freed}=f.hole || {};
      if (t<before) { past=[]; flow=0; }
      flow+=(t-before)*(.7+2.4*heat);
      before=t;
      past.push({t,seen:ship.visible,at:ship.position.clone(),turn:ship.quaternion.clone(),scale:ship.scale.clone()});
      while (past.length>1 && past[0].t<t-.3) past.shift();
      const trail=freed ? 0 : smooth((now-.75)/.2)*(1-smooth((now-2)/.3));
      echoes.forEach((copy,i)=>{
        const old=past.findLast(p=>p.t<=t-.06*(i+1));
        copy.visible=trail>.01 && !!old?.seen;
        if (!copy.visible) return;
        copy.position.copy(old.at);
        copy.position.z-=60*(i+1);
        copy.quaternion.copy(old.turn);
        copy.scale.copy(old.scale);
        for (const m of copy.children) m.material.opacity=trail*(.55-.14*i);
      });
      jets.forEach((jet,i)=>jet(s*(.2-.05*i)*blast,(p,u)=>{
        p.lerpVectors(player,start,u);
        const wave=Math.sin(u*9-t*38+i*2.1)*s*.3*Math.sin(u*Math.PI)*(i ? 1 : .2);
        p.x+=wave;
        p.y+=wave*.4;
      },.6));
      const draw=(1-shut)*(1-crush)*(now<1.7 ? 1 : smooth((now-2.1)/.6))*(freed ? 0 : 1);
      end.copy(player);
      end.y-=s*.79*(1-smooth((now-.9)/.4));
      end.z+=s*.8;
      paths.forEach((trace,i)=>{
        const phase=(flow+i/12)%1;
        const a=i*2.4-flow*1.5;
        trace(s*.051*(1+.5*heat)*draw*Math.sin(phase*Math.PI)**.55,(p,k)=>{
          const u=(1-phase)*(.59+.41*k)*charge;
          const angle=a+u*4.76;
          p.lerpVectors(start,end,u);
          const radius=s*(.11+1.24*u);
          p.x+=Math.cos(angle)*radius;
          p.y+=Math.sin(angle)*radius*.25;
          p.z+=Math.sin(angle)*radius*1.26;
        },.73);
      });
    };
  }

  // Three strips share a tapered spiral. The wide translucent wake sits under
  // two thin, broken edges, with the far turns dimmed as they travel behind it.
  function whirlwind(g) {
    const points=[],tris=[];
    for(let lane=0;lane<3;lane++) for(let i=0;i<=128;i++){
      const k=points.length/3;
      points.push(i/128,-1,lane,i/128,1,lane);
      if(i) tris.push(k-2,k-1,k,k,k-1,k+1);
    }
    const uniforms={top:{value:vec()},base:{value:vec()},width:{value:1},unit:{value:1},
      spin:{value:0},reach:{value:0},reverse:{value:0}};
    const wind=new T.Mesh(geometry(points,tris),new T.ShaderMaterial({
      uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,
      vertexShader:`uniform vec3 top,base;
        uniform float spin,width,unit,reach;
        varying vec4 flow;
        void main(){
          float u=position.x, v=position.y, lane=position.z;
          float a=16.4*u-spin*1.55+lane*.78;
          float wave=sin(a), gust=.62+.38*cos(a*1.5+spin);
          float r=mix(.62*unit,width,pow(1.-u,1.42))*reach;
          float thickness=unit*(lane<.5?.29:(lane<1.5?.064:.036))*(.45+.55*gust);
          vec3 p=mix(top,base,u*reach);
          p.x+=cos(a)*(r+v*thickness*.58)+sin(3.14159*u)*sin(spin*.7)*unit*.27;
          p.y+=wave*r*.18+v*thickness;
          p.z+=wave*r;
          flow=vec4(u,v,wave,lane);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`uniform float spin,reverse,reach;
        varying vec4 flow;
        void main(){
          float u=flow.x,v=flow.y,front=.5+.5*flow.z,lane=flow.w;
          float edge=1.-abs(v);
          float fade=smoothstep(0.,.14,u)*smoothstep(0.,.12,1.-u)*reach;
          float flare=sin(u*43.-spin*3.6+lane*4.7);
          vec3 tint=mix(vec3(.56,1.,.095),vec3(1.,.61,.06),reverse);
          vec3 tip=mix(vec3(.88,1.,.59),vec3(1.,.96,.62),reverse);
          float alpha;
          if(lane<.5){
            alpha=(.33*edge+.72*smoothstep(.75,.98,v))*(.74+.26*flare);
          }else{
            alpha=smoothstep(-.34,.16,flare+edge-.74);
            tint=mix(tint,tip,lane*.45);
          }
          gl_FragColor=vec4(tint,alpha*fade*(.45+.55*front));
        }`
    }));
    wind.frustumCulled=false;
    g.add(wind);
    return (s,width,reach,spin,reverse)=>{
      uniforms.top.value.copy(start).z=-2350;
      uniforms.base.value.copy(player).z=-128;
      uniforms.unit.value=s;
      uniforms.width.value=width;
      uniforms.reach.value=reach;
      uniforms.spin.value=spin;
      uniforms.reverse.value=reverse;
    };
  }

  // Keep a fifth of a second of vapour behind each red wingtip. Sample in
  // fight time so the trails stop on hit pause and reset on a replay.
  function wingTrail(g) {
    const draw=filament(g,10,0xff7922,bright), history=list(11,()=>vec());
    let last=-1;
    return (wing,t,width)=>{
      const step=50*(t-last);
      if(width<=0 || step<0 || step>10){
        last=-1;
        draw(0);
        if(width<=0) return;
      }
      if(last>=0) for(let i=10;i>0;i--){
        const u=Math.max(0,i-step), j=Math.floor(u);
        history[i].lerpVectors(history[j],history[Math.min(j+1,10)],u-j);
      }
      history[0].set(1.16,-.6,.24).applyMatrix4(wing.matrixWorld);
      if(last<0) for(let i=1;i<=10;i++) history[i].copy(history[0]);
      last=t;
      draw(width,(p,_,i)=>{ p.copy(history[i]); p.z-=i*8; },.98);
    };
  }

  function fold(g) {
    const plane=node(g), lime=0xa7f328;
    const wind=whirlwind(g), flash=glow(g,lime), trails=list(2,()=>wingTrail(g));
    const wings=[-1,1].map(sign=>{
      const wing=node(plane);
      wing.scale.x=sign;
      const nose=[0,1.14,.14],tip=[1.19,-.62,.24],flap=[.286,-.47,.36],keel=[0,-.74,-.18];
      facet(wing,sign<0?bright:white,nose,flap,tip,true);
      facet(wing,sign<0?lime:0x62b32d,nose,keel,flap,true);
      facet(wing,0xd7c698,tip,keel,flap);
      rod(wing,black,nose,tip,.016);
      rod(wing,black,flap,nose,.016);
      rod(wing,black,flap,tip,.016);
      rod(wing,black,flap,keel,.016);
      facet(wing,red,[.91,-.21,.23],[1.16,-.6,.25],[.96,-.56,.28],true);
      for(let j=0;j<4;j++) {
        const x=.214+.067*j,y=.052-.125*j;
        rod(wing,j?iron:0x328756,[x,y,.305+.01*j],[x+.19+.065*j,y-.067,.286],j?.018:.033,true);
      }
      return bake(wing);
    });
    const pages=list(16,i=>{
      const sheet=node(g);
      box(sheet,i%3?white:lime,0,0,0,.21,.28,.013,true);
      box(sheet,i%2?red:iron,0,.084,.012,.162,.039,.013,true);
      for(let j=0;j<4;j++) box(sheet,iron,0,.024-.035*j,.012,.162,.014,.013,true);
      return bake(sheet);
    });
    return ({f,t,w,charge})=>{
      const {spin,reverse,crush,fold,size:s}=f.cyclone;
      const reach=smooth(charge)*(1-crush), wide=Math.min(w*.37,s*3.3);
      wind(s,wide,reach,spin,reverse);
      flash.position.copy(player).z+=s;
      flash.material.uniforms.tint.value.set(reverse?lemon:lime);
      size(flash,s*1.8*Math.sin(fold*Math.PI));
      plane.position.copy(player);
      size(plane,s*smooth((fold-.18)/.52));
      plane.rotation.set(.14+.18*Math.sin(t*6.7),.28*Math.sin(t*4),-f.pose.roll,'ZXY');
      wings.forEach((wing,i)=>wing.rotation.y=(i?1:-1)*(1.8*(1-fold)+.09*Math.cos(t*8)));
      plane.updateMatrixWorld(true);
      trails.forEach((trail,i)=>trail(wings[i],t,s*.041*smooth((fold-.8)/.2)));
      pages.forEach((m,i)=>{
        const cycle=i/pages.length+spin*.14, u=cycle-Math.floor(cycle), a=i*2.4+spin*1.32;
        const r=mix(wide,s*1.18,u)*reach, z=Math.sin(a);
        m.position.lerpVectors(start,player,u*reach);
        m.position.x+=Math.cos(a)*r;
        m.position.y+=z*r*.23;
        m.position.z+=z*r*.7-s-1400*(1-u*reach);
        m.rotation.set(i+spin*.72,spin*.46+i,a);
        size(m,s*reach*(.91+z*.42)*smooth(u/.14)*smooth((1-u)/.16));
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
  function hail(g) {
    const ice=node(g),shell=node(ice),cracks=node(ice);
    const outline=[[-1.31,.37],[-.72,.91],[.06,.82],[.84,.99],[1.36,.31],[1.19,-.51],[.57,-.78],[-.51,-.79],[-1.16,-.52]];
    const front=outline.map(([x,y])=>[x*.83,y*.85,.88]);
    const back=outline.map(([x,y])=>[x*.9,y*.9,-.67]);
    const border=outline.map(([x,y])=>[x,y,0]);
    const faces=[];
    for(let i=0;i<outline.length;i++) {
      const j=(i+1)%outline.length;
      const a=front[i],b=front[j],p=border[i],q=border[j],r=back[i],v=back[j];
      facet(shell,i%2?0x2e8df5:0x1955ce,p,r,q);
      facet(shell,0x4edaff,r,q,v);
      facet(shell,i%2?0x85ebff:0xcbffff,p,q,a);
      facet(shell,0x4eabf5,a,b,q);
      rod(shell,bright,a,b,.015,true);
      rod(shell,cyan,p,q,.025,true);
      faces.push(...a,...b,.04,.01,1.06);
    }
    bake(shell);
    glass(part(ice,geometry(faces),0x84eaff,0,0,0,true),.34);
    glass(facet(ice,bright,front[0],front[1],[.12,-.48,1.06],true),.31);
    glass(facet(ice,bright,front[3],front[4],[.1,-.39,1.06],true),.34);
    const teeth=list(6,i=>cylinder(ice,i%2?cyan:0x99deff,-.85+i*.36,-.79,.17,.133,.49,0,false,5));
    for (const chain of [
      [[-.24,.69],[.06,.17],[-.21,-.05],[.09,-.63]],
      [[.06,.17],[.5,.016],[.59,.125],[1.08,.05]],
      [[-.21,-.05],[-.63,-.11],[-1.02,.16]]
    ]) {
      for(let i=1;i<chain.length;i++) {
        const seg=(c,z,w)=>rod(cracks,c,[...chain[i-1],z],[...chain[i],z],w,true);
        seg(black,1.09,.036);
        seg(0xdfffff,1.14,.017);
      }
    }
    bake(cracks);
    const spears=list(7,i=>{
      const spear=node(g);
      cylinder(spear,0x85ebff,0,.34,0,0,.92,.17,false,5);
      cylinder(spear,0x2e8df5,0,-.36,0,.17,.48,.06,false,5);
      cylinder(spear,bright,.05,.3,.14,0,.7,.035,true,4);
      return {spear:bake(spear),order:i*3%7,rest:vec(),hit:vec(),way:vec()};
    });
    const puff=glow(g,0x9fe9ff);
    return ({f,s,t})=>{
      const {t:now,ice:grown,kick}=f.hail;
      size(ice,mix(.45,1,grown)*smooth(grown*8)*Math.max(s,ship.scale.x*4.2*1.13));
      ice.position.copy(player);
      ice.position.z+=s*.36;
      ice.rotation.set(.093+.063*Math.sin(t*1.87),.17*Math.sin(t*1.68),.083-f.pose.roll+.13);
      cracks.visible=f.hp===1;
      teeth.forEach((m,i)=>m.scale.y=.65+.59*Math.cos(i*5.5)**2);
      puff.position.copy(player).z+=s*1.4;
      size(puff,s*2.1*kick);
      spears.forEach(({spear,order,rest,hit,way},i)=>{
        const lands=.45+order*.13, grow=smooth((now-order*.025)/.16);
        const k=Math.min(1,Math.max(0,(now-lands+.22)/.22)), fly=k*k;
        const a=Math.PI*(1.08+.84*i/6), x=Math.cos(a)*f.boss.rx, y=Math.sin(a)*f.boss.rx*.3;
        rest.set(x*.92-y*.39,x*.39+y*.92,0).add(start).z=player.z+s*1.4;
        hit.set((i-3)*s*.36,(i%2?.5:-.12)*s,s*.75).add(player);
        way.subVectors(hit,rest).normalize();
        spear.quaternion.setFromUnitVectors(up,way);
        // Stop with the tip buried and the shaft standing out.
        hit.addScaledVector(way,-s*.72);
        spear.position.lerpVectors(rest,hit,fly);
        spear.position.y+=(1-k)*s*.07*Math.sin(t*30+i*2);
        size(spear,s*mix(1.7,1.15,fly)*grow*(1-smooth((now-2.6)/.2)));
        if(k>0 && k<1) spear.scale.y*=1.9;
      });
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

  // The comic "pow": an inked starburst with a hot center, over a soft flash and a thin ring.
  function blast() {
    const g=node(arms), pow=node(g);
    star(pow,0x0e0a16,11,.6,0).scale.setScalar(1.13);
    const body=star(pow,lemon,11,.56,2), core=star(pow,bright,9,.5,4);
    core.scale.setScalar(.56);
    const halo=glow(g,lemon), ring=glass(rim(g,bright,1,.013,0,true),1);
    halo.position.z=-4;
    return (b,w,h)=>{
      g.visible=!!b && b.age>=0;
      if (!g.visible) return;
      const u=b.age/b.life, grow=1-(1-Math.min(1,u*3.2))**3;
      g.position.set(b.x-w/2,h/2-b.y,330);
      size(pow,b.r*(grow+.18*Math.sin(Math.PI*Math.min(1,u*3.2)))*(1-smooth((u-.42)/.5)));
      pow.rotation.z=b.spin+u*.5;
      body.material.color.set(b.color);
      size(halo,b.r*(1.5+1.1*u));
      halo.material.uniforms.tint.value.set(b.color);
      halo.material.uniforms.power.value=.95*(1-u)**2;
      size(ring,b.r*(.5+2.1*(1-(1-u)**2)));
      ring.material.opacity=(1-u)**2;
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
    const max=260, coords=new T.Float32BufferAttribute(new Float32Array(max*36),3);
    const colors=new T.Float32BufferAttribute(new Float32Array(max*36),3);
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
        const u=p.age/p.life, r=p.r*(1-u);
        // Streaks point along their flight. Chips tumble.
        const a=p.streak ? -Math.atan2(p.vy,p.vx) : p.spin+p.age*5, pitch=p.age*9+p.spin;
        const long=p.streak ? 5 : 1;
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

  const builders=[split,shock,stopTime,gravity,fold,rails,seize,hail];
  const cache=[], bolts=[], blasts=[];
  let current, debris, wave, flashes;
  // Enough for held fire and the final chain of blasts, built once.
  function prepareArms() {
    if (!flashes) {
      flashes=muzzles();
      bolts.push(...list(12,laserBolt));
      blasts.push(...list(9,blast));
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
    blasts.forEach((show,i)=>show(fx.booms[i],w,h));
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
