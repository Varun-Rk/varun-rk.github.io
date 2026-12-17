'use strict';
// Three little sets on the same stage as the mission exhibits.
// All panel coordinates are in a 16 by 9 frame, looking down -Z.
window.createPilotLog = ({T,strip,renderer,scene,camera,reduced,mesh,box,tube,hoop,group,ink,steel,ivory,gold}) => {
  const ice=0x66f8ff, glass=0x092049, red=0xff4821, mint=0x94ffbc;
  const root=new T.Group();
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>clamp(x)**2*(3-2*clamp(x));
  const tau=Math.PI*2;

  // Chamfer the corners and the rim of the shell, like the panels in the cockpit.
  function shell(g,color,x,y,z,w,h,d,cut) {
    const bevel=Math.min(cut*.45,d*.25);
    const points=[], faces=[];
    for(const [depth,inset] of [[-d/2,bevel],[-d/2+bevel,0],[d/2-bevel,0],[d/2,bevel]]) {
      const a=w/2-inset,b=h/2-inset,c=cut-inset*.6;
      for(const [u,v] of [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]]) {
        points.push(u,v,depth);
      }
    }
    for(let i=1;i<7;i++) faces.push(0,i+1,i,24,24+i,25+i);
    for(let k=0;k<24;k+=8) for(let i=0;i<8;i++) {
      const a=k+i,b=k+(i+1)%8;
      faces.push(a,b,b+8,a,b+8,a+8);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    return mesh(g,geo,color,x,y,z);
  }

  function cargo(g) {
    const pack=group(g);
    shell(pack,0xff7d21,0,0,0,1.82,1.42,1.48,.15);
    box(pack,ink,0,.35,0,1.85,.1,1.5);
    box(pack,gold,-.38,0,0,.29,1.45,1.52);
    box(pack,ivory,.39,-.11,.75,.46,.26,.04,true);
    return pack;
  }

  function inspection(set) {
    const belt=group(set,0,-2.79);
    belt.rotation.set(.32,0,.085);
    box(belt,ink,0,-.32,0,20,.76,2.7);
    box(belt,steel,0,-.41,1.36,20,.42,.12);
    box(belt,ice,0,-.82,1.29,20,.08,.12,true);
    const runners=[];
    for(let i=0;i<15;i++) {
      const x=(i-7)*1.2;
      tube(belt,steel,x,-.08,0,.21,2.63).rotation.x=Math.PI/2;
      runners.push(box(belt,gold,x,-.4,1.44,.53,.12,.05,true));
    }
    const packs=Array.from({length:5},()=>cargo(belt));
    const rig=group(set,-2.78,1.8);
    tube(rig,steel,0,2,0,.31,3.4);
    tube(rig,red,0,1.64,0,.51,.29);
    const head=group(rig);
    shell(head,ivory,0,0,0,4.18,2.55,2.62,.4);
    shell(head,red,0,0,-1.19,4.24,2.61,.36,.37);
    box(head,steel,-2.12,0,0,.11,1.55,1.52);
    for(let i=-1;i<=1;i++) box(head,ink,-2.2,0,i*.4,.08,1.09,.18);
    box(head,red,1.55,.81,1.33,.44,.23,.1,true);
    for(const [z,r,col] of [[1.36,1.2,steel],[1.66,1.13,ink],[1.99,1.04,steel],[2.23,.91,glass]]) {
      tube(head,col,0,0,z,r,.41).rotation.x=Math.PI/2;
    }
    for(const [r,z] of [[1.09,1.83],[.79,2.46]]){
      const ring=hoop(head,ice,r,0,.055);
      ring.rotation.x=0;
      ring.position.z=z;
    }
    const pupil=tube(head,ice,0,0,2.46,.44,.08,.44,true);
    pupil.rotation.x=Math.PI/2;
    box(head,0xffffff,-.23,.29,2.53,.2,.19,.04,true);

    // The cone starts at the moving lens and lands on one actual belt parcel.
    const beamGeo=new T.BufferGeometry();
    const vertices=new T.Float32BufferAttribute(new Float32Array(9),3);
    beamGeo.setAttribute('position',vertices);
    const beam=new T.Mesh(beamGeo,new T.MeshBasicMaterial({
      color:0xd2ff88,side:T.DoubleSide,transparent:true,depthWrite:false
    }));
    beam.frustumCulled=false;
    set.add(beam);
    const beamEdges=group(set);
    const rays=[-1,1].map(()=>box(beamEdges,0xebffba,0,0,0,1,.045,.04,true));
    const brackets=group(belt);
    for(const x of [-1,1]) for(const y of [-1,1]) {
      box(brackets,mint,x*.9,y*.91,0,.46,.09,.07,true);
      box(brackets,mint,x*1.08,y*.75,0,.09,.4,.07,true);
    }
    const origin=pupil.position.clone();
    const target=origin.clone();
    return (t,phase,pointer)=>{
      const travel=(phase-1)*4;
      const x=travel-4.8*Math.round(travel/4.8);
      packs.forEach((p,i)=>{
        p.position.set(((i*4.8+travel+26.4)%24)-12,.85,0);
        p.visible=i!==2 || phase<=1 || phase>4;
      });
      runners.forEach((light,i)=>light.position.x=((i*1.2+travel+18)%18)-9);
      head.rotation.set(.64+.07*Math.sin(3*t),.79+.13*x+.12*pointer.x,-.15);
      const lock=(1-smooth((Math.abs(x)-1.6)/.8))*(phase>1&&phase<1.6?0:1);
      brackets.position.set(x,.85,.91);
      brackets.scale.setScalar(.8+.34*lock);
      brackets.visible=lock>.42;
      beam.visible=lock>0;
      beam.material.opacity=lock*.62;
      beamEdges.visible=lock>.54;
      head.localToWorld(origin.copy(pupil.position));
      belt.localToWorld(target.set(x,1.57,.52));
      vertices.setXYZ(0,origin.x,origin.y,origin.z);
      rays.forEach((ray,i)=>{
        const x=target.x+(i?1:-1), y=target.y+(i?.09:-.09);
        vertices.setXYZ(i+1,x,y,target.z);
        ray.position.set((x+origin.x)/2,(y+origin.y)/2,origin.z+.1);
        ray.rotation.z=Math.atan2(y-origin.y,x-origin.x);
        ray.scale.x=Math.hypot(x-origin.x,y-origin.y);
      });
      vertices.needsUpdate=true;
    };
  }

  function terminal(set) {
    const desk=group(set,-.72,.29);
    shell(desk,ivory,0,0,0,6.39,4.75,2.71,.43);
    shell(desk,steel,0,0,-1.47,5.85,4.21,.7,.35);
    for(let i=0;i<5;i++) box(desk,ink,3.21,.19,i*.31-.73,.08,2.7,.14);
    shell(desk,ink,0,.33,1.35,5.83,3.46,.35,.28);
    shell(desk,glass,0,.33,1.54,5.4,3.05,.14,.22);
    for(let i=0;i<4;i++) box(desk,i===0?red:gold,-2.42+.38*i,-1.76,1.36,.25,.15,.1,true);
    box(desk,ink,1.73,-1.76,1.36,1.74,.18,.09);
    box(desk,gold,0,-2.36,.35,6.05,.37,3.25);
    const keys=group(desk,0,-2.38,2.98);
    keys.rotation.x=.24;
    shell(keys,steel,0,0,0,6.24,.46,2.13,.18);
    for(let i=0;i<27;i++){
      box(keys,i===26?red:ivory,(i%9-4)*.63,.26,(Math.floor(i/9)-1)*.6,.52,.2,.48);
    }
    // A live chart on the terminal itself, so it banks with the screen.
    const bars=[],line=[];
    for(let i=0;i<15;i++){
      bars.push(box(desk,0x136087,0,0,1.64,.23,1,.04,true));
      if(i) line.push(box(desk,ice,0,0,1.7,1,.11,.07,true));
    }
    const cursor=box(desk,gold,0,0,1.77,.24,.24,.1,true);
    const cup=group(set,4.12,-1.8,2.3);
    cup.rotation.set(.24,.18,.17);
    tube(cup,red,0,0,0,.76,1.73,.87);
    tube(cup,ink,0,.87,0,.81,.035);
    hoop(cup,ivory,.86,.87,.08);
    const handle=hoop(cup,ivory,.51,0,.13);
    handle.rotation.x=0;
    handle.position.x=.9;
    box(cup,ivory,0,0,.84,.79,.14,.06,true).rotation.z=.3;
    const steam=Array.from({length:3},()=>box(cup,ivory,0,0,0,.08,.35,.07,true));
    return (t,phase,pointer)=>{
      desk.rotation.set(.25+pointer.y*.08,-.34+.1*Math.sin(t)+pointer.x*.13,-.065);
      desk.position.y=.36+.09*Math.sin(t*1.6);
      cup.position.y=-1.8+.16*Math.sin(t*1.9);
      steam.forEach((s,i)=>{
        const p=(t*.53+i/3)%1;
        s.position.set(Math.sin(p*8+i)*.24,1.05+p*1.47,.1);
        s.rotation.z=.46*Math.sin(p*8+i);
        s.scale.setScalar(Math.sin(Math.PI*p));
      });
      let last;
      bars.forEach((bar,i)=>{
        const x=(i-7)*.34;
        const y=.5+.49*Math.sin(i*.7+t*2.1)+.34*Math.cos(i*1.82+t*1.4)+x*.1;
        bar.scale.y=y+.94;
        bar.position.set(x,(y-.94)/2,1.64);
        if(i){
          const segment=line[i-1];
          segment.position.set(x-.17,(y+last)/2,1.7);
          segment.scale.x=Math.hypot(.34,y-last)+.05;
          segment.rotation.z=Math.atan2(y-last,.34);
        }
        if(i===14) cursor.position.set(x,y,1.77);
        last=y;
      });
    };
  }

  function agent(set) {
    const robot=group(set);
    const head=group(robot,0,.91);
    shell(head,ivory,0,0,0,4.52,3.06,2.88,.68);
    shell(head,ink,0,0,1.24,4.1,2.55,.79,.58);
    shell(head,glass,0,0,1.6,3.76,2.19,.23,.47);
    const gaze=group(head,0,.2,1.74);
    const eyes=[], jets=[];
    for(const side of [-1,1]) {
      const ear=group(head,side*2.26,0);
      ear.rotation.z=-side*Math.PI/2;
      tube(ear,steel,0,0,0,.87,.48);
      tube(ear,red,0,.26,0,.69,.18);
      tube(ear,ice,0,.39,0,.4,.1,.4,true);
      eyes.push(box(gaze,ice,side*.81,0,0,.35,.8,.08,true));
      tube(robot,steel,side*.71,-2.07,0,.46,.44,.33);
      jets.push(tube(robot,ice,side*.71,-2.29,0,.01,1,.27,true));
    }
    for(let k=-2;k<=2;k++) box(gaze,ice,.18*k,-.82+k*k*.045,0,.19,.11,.07,true);
    const antenna=group(head,-.98,1.48);
    tube(antenna,ink,0,.39,0,.064,.98);
    tube(antenna,red,0,.89,0,.25,.41,.25,true);
    tube(antenna,ivory,0,1.11,0,.17,.09,.17,true);
    tube(robot,steel,0,-.7,0,.71,.51);
    shell(robot,ivory,0,-1.45,0,2.89,1.45,1.93,.42);
    box(robot,red,0,-1.39,.97,1.45,.42,.08);
    const charge=box(robot,0xffef9c,0,-1.39,1.02,1.1,.13,.08,true);
    function arm(side) {
      const shoulder=group(robot,side*1.32,-1.24);
      const reach=side>0 ? 1.91 : .93;
      box(shoulder,steel,side*reach/2,0,0,reach,.54,.57);
      const elbow=group(shoulder,side*reach,0);
      tube(elbow,red,0,0,0,.39,.67).rotation.x=Math.PI/2;
      shell(elbow,ivory,0,-1.02,0,1.09,1.32,1,.33);
      box(elbow,red,0,-1.21,0,1.06,.28,1.04);
      for(let i=-1;i<=1;i++) box(elbow,ink,i*.33,-1.86,0,.26,i?.48:.68,.46);
      box(elbow,steel,side*.57,-1.36,0,.32,.58,.52).rotation.z=side*.55;
      return elbow;
    }
    const left=arm(-1),right=arm(1);
    const orbit=group(set,0,-.9,-.45);
    orbit.rotation.set(.46,0,.21,'ZXY');
    hoop(orbit,0xe6c4ff,5.68,0,.035);
    const swarm=group(orbit);
    for(let i=0;i<4;i++){
      const satellite=group(swarm);
      satellite.rotation.y=i*tau/4;
      const tile=group(satellite,5.68,0,0);
      tile.rotation.z=.49;
      const accent=[gold,ice,0xafff58,0xff7459][i];
      shell(tile,ink,0,0,0,.9,.9,.9,.16);
      box(tile,accent,0,0,0,.99,.39,.98,true);
    }
    const wave=hoop(set,ice,1,0,.026);
    wave.rotation.x=0;
    wave.position.z=4;
    return (t,phase,pointer)=>{
      const hit=smooth((phase-5)/.32)*(1-smooth((phase-5.32)/.68));
      robot.position.y=.18*Math.sin(t*2.2)+.21*hit;
      robot.rotation.set(.1+pointer.y*.09,-.29+.28*Math.sin(t*1.3)+pointer.x*.36,-.06);
      head.rotation.z=.11*Math.sin(t*1.6)-.17*hit;
      antenna.rotation.z=.24+.18*Math.sin(t*3);
      right.rotation.z=2.78+.33*Math.sin(t*5.8);
      left.rotation.z=-.52+.19*Math.sin(t*2);
      gaze.position.x=.18*Math.sin(t*1.75)+pointer.x*.17;
      for(const eye of eyes) eye.scale.y=1-.95*Math.pow(Math.max(0,Math.cos(2.24*t-3)),45);
      jets.forEach((j,i)=>{
        j.scale.y=.83+.22*Math.sin(t*13+i)+hit*.34;
        j.position.y=-2.29-j.scale.y*.5;
      });
      charge.scale.x=.24+.75*Math.max(hit,.5+.5*Math.sin(t*3));
      swarm.rotation.y=.65*t;
      wave.visible=phase>5.3 && phase<5.95;
      wave.scale.setScalar(.35+9*smooth((phase-5.3)/.65));
    };
  }

  // Lift one parcel off the belt, send it through the terminal, then power up the scout.
  // Both sides of each gutter sample the same flight so the handoff also survives a pause.
  function relay(set,index) {
    const pack=index<2 ? cargo(set) : null;
    const signal=index>0 ? group(set) : null;
    if(signal){
      box(signal,ice,-1.4,0,0,2.9,.11,.12,true);
      box(signal,ivory,0,0,0,.64,.64,.64,true);
      for(const y of [-.25,.25]) box(signal,ice,-.88,y,0,1.08,.063,.08,true);
    }
    return phase=>{
      if(pack){
        const p=clamp((phase-1)/1.86);
        pack.visible=phase>1 && phase<3.06;
        pack.position.set(15*p-16*index,-1.98+2.32*p+Math.sin(Math.PI*p)*1.13,4.3);
        pack.rotation.set(.32+Math.sin(p*Math.PI)*.53,-tau*p,.085+.23*p);
        pack.scale.setScalar(1-smooth((phase-2.78)/.28));
      }
      if(signal){
        const p=clamp((phase-3.04)/2.26);
        signal.visible=phase>2.96 && phase<5.48;
        signal.position.set(17*p-1-16*(index-1),.34+Math.sin(Math.PI*p)*.49,4.7);
        signal.rotation.x=phase*5;
        signal.rotation.z=.09*Math.cos(Math.PI*p);
        signal.scale.setScalar(smooth((phase-2.96)/.21)*(1-smooth((phase-5.25)/.23)));
      }
    };
  }

  const panels=[...strip.querySelectorAll('.log-shot')].map((el,i)=>{
    const set=group(root);
    const animate=[inspection,terminal,agent][i](set);
    const transfer=relay(set,i);
    return {el,set,animate,transfer};
  });
  let last=-1, shown=0;
  function fit(w,h) {
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(2000000/(w*h))));
    renderer.setSize(w,h,false);
    Object.assign(camera,{left:-8,right:8,top:4.5,bottom:-4.5});
    camera.updateProjectionMatrix();
    for(const p of panels) {
      const card=p.el.parentElement;
      const x=card.offsetLeft+card.clientLeft, top=card.offsetTop+card.clientTop;
      p.rect=[x,h-top-p.el.clientHeight,p.el.clientWidth,p.el.clientHeight];
    }
    last=-1;
  }
  function draw(stage,time,pointer) {
    const count=panels.filter((_,i)=>stage.triggers[i].on).length;
    // The paused frame stays in the drawing buffer. Reveal newly reached panels even while paused.
    if(count===shown && time>=last && time-last<1/35) return;
    last=time;
    shown=count;
    const phase=reduced ? .97 : time%6;
    renderer.clear();
    renderer.setScissorTest(true);
    try {
      for(const p of panels) p.set.visible=false;
      for(let i=0;i<count;i++){
        const p=panels[i];
        p.set.visible=true;
        p.animate(time,phase,reduced ? {x:0,y:0} : pointer);
        p.transfer(phase);
        renderer.setViewport(...p.rect);
        renderer.setScissor(...p.rect);
        renderer.render(scene,camera);
        p.set.visible=false;
      }
    } finally {
      renderer.setScissorTest(false);
    }
  }
  return {root,fit,draw};
};
