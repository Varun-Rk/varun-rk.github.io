'use strict';

// Four articulated miniatures, drawn into the windows above the tool lists.
// Coordinates are local to each shelf. Every action has a stable resting pose.
window.createArmory = ({T, mount, renderer, scene, camera, group, mesh, box, tube, ink, steel, ivory, gold}) => {
  const root = new T.Group();
  const cyan=0x28e9ff, blue=0x1484c6, red=0xff4129, maroon=0x963046;
  const bright=0xfff9da, lemon=0xffe245, lime=0xa9f638, green=0x339768;
  const tau=Math.PI*2;
  const repeat=(n,build)=>Array.from({length:n},(_,i)=>build(i));
  function ease(a,b,t) {
    const k=Math.min(1,Math.max(0,(t-a)/(b-a)));
    return k*k*(3-2*k);
  }
  const pulse=(a,b,c,d,t)=>ease(a,b,t)*(1-ease(c,d,t));
  function shaft(parent,c,x,y,z,r,length,lit=false) {
    const piece=tube(parent,c,x,y,z,r,length,r,lit);
    piece.rotation.z=-Math.PI/2;
    return piece;
  }
  function disc(parent,c,x,y,z,r,depth,lit=false) {
    const piece=tube(parent,c,x,y,z,r,depth,r,lit);
    piece.rotation.x=Math.PI/2;
    return piece;
  }
  function plate(parent,c,x,y,z,w,h,d,cut=.18) {
    const a=w/2, b=h/2;
    const vertices=[], indices=[];
    for(const side of [-1,1]) {
      for(const [u,v] of [[-a+cut,-b],[a-cut,-b],[a,-b+cut],[a,b-cut],[a-cut,b],[-a+cut,b],[-a,b-cut],[-a,-b+cut]]) {
        vertices.push(u,v,side*d/2);
      }
    }
    for(let i=1;i<7;i++) indices.push(0,i+1,i,8,8+i,9+i);
    for(let i=0;i<8;i++) {
      const j=(i+1)%8;
      indices.push(i,j,j+8,i,j+8,i+8);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return mesh(parent,geo,c,x,y,z);
  }
  function sparkle(parent,x,y,z,c) {
    const burst=group(parent,x,y,z);
    for(let i=0;i<4;i++) box(burst,c,0,0,0,i%2?.78:1.2,.075,.07,true).rotation.z=i*tau/8;
    return burst;
  }

  // Primary. A scout plugs into the core, the charge advances down the
  // rails, and the emitter sends a short volley of light.
  function primary(set) {
    const rig=group(set), core=group(rig,-.68,0,0);
    rig.scale.x=1.09;
    const grip=group(rig,-1.5,-.65,0);
    grip.rotation.z=-.4;
    plate(grip,ink,0,0,0,1.06,2.38,.85);
    plate(grip,blue,0,-.15,.36,.82,1.93,.26);
    for(let i=0;i<4;i++) box(grip,steel,0,-1+.26*i,.53,.66,.1,.08);
    plate(grip,ivory,0,-1.18,0,1.16,.36,.95,.095);

    plate(rig,steel,-2.62,.23,0,1.88,1.08,.86);
    plate(rig,ivory,-3.54,.14,0,.8,1.64,1.05);
    box(rig,red,-3.38,.15,.56,.18,1.1,.06);
    plate(rig,ink,-.12,.37,0,4.57,1.48,1.26,.32);
    plate(rig,ivory,-.18,.42,.09,4.14,1.25,1.35,.24);
    plate(rig,blue,.96,.51,.82,1.48,.83,.22,.14);
    const cells=repeat(4,i=>{
      box(rig,ink,.5+i*.31,.5,.954,.23,.51,.06);
      return box(rig,cyan,.5+i*.31,.5,1,.16,.4,.05,true);
    });
    box(rig,steel,.18,-.41,0,1.61,.23,.59);
    box(rig,gold,-.64,-.76,0,.18,.81,.4).rotation.z=-.4;
    box(rig,ink,-.9,-1.1,0,.94,.18,.56);

    const scout=group(core);
    plate(scout,ink,0,.42,.98,1.5,1.18,.52,.2);
    plate(scout,ivory,0,.42,1.13,1.35,1.04,.34,.18);
    plate(scout,ink,0,.45,1.32,1.08,.65,.14,.1);
    for(const side of [-1,1]){
      box(scout,red,side*.75,.44,1.15,.23,.46,.32);
      box(scout,cyan,side*.22,.46,1.42,.14,.28,.08,true);
    }
    plate(rig,steel,-.7,1.19,0,1.14,.35,.7,.1);
    shaft(rig,ink,-.67,1.49,0,.32,1.94);
    shaft(rig,blue,-1.58,1.49,0,.4,.38);
    shaft(rig,cyan,.37,1.49,0,.27,.18,true);

    const emitter=group(rig,2,.39,0);
    shaft(emitter,steel,1.1,0,0,.42,2.5);
    shaft(emitter,cyan,1,0,0,.46,1.77,true);
    for(const y of [-.43,.43]) box(emitter,ivory,1.04,y,0,1.88,.18,.75);
    for(const x of [0,.36,1.55]) shaft(emitter,ink,x,0,0,.57,.19);
    shaft(emitter,blue,2,0,0,.71,.77);
    shaft(emitter,ivory,2.29,0,0,.75,.22);
    shaft(emitter,ink,2.52,0,0,.58,.28);
    shaft(emitter,cyan,2.68,0,0,.43,.09,true);
    shaft(emitter,bright,2.74,0,0,.24,.07,true);
    const flash=sparkle(emitter,2.85,0,0,bright);
    const sparks=repeat(3,i=>shaft(rig,i===1?bright:cyan,0,0,0,.085,.88,true));
    return (t,pointer,equip=1)=>{
      const u=(t%5.2)/5.2;
      const lift=pulse(.12,.28,.33,.41,u);
      const fire=Math.max(pulse(.52,.56,.59,.76,u),pulse(.06,.21,.34,.84,equip));
      const kick=fire*(.68+.32*Math.cos(52*u));
      rig.position.set(-.49-.47*kick,-.05+.1*Math.sin(2*t),0);
      rig.rotation.set(.24+pointer.y*.11,-.4+pointer.x*.19+.08*Math.sin(t),.07+.075*kick,'ZXY');
      scout.position.y=.68*lift;
      scout.position.z=.43*lift;
      emitter.position.x=2-.54*kick;
      cells.forEach((cell,i)=>{cell.visible=equip<.45||u<.13||u>.91||pulse(.32+i*.045,.37+i*.045,.59,.68,u)>.4;});
      flash.scale.setScalar(.001+1.65*kick);
      flash.rotation.z=t*1.7;
      sparks.forEach((spark,i)=>{
        const k=equip<1 ? (equip-.08-i*.11)/.66 : (u-.52-i*.033)/.12;
        spark.visible=k>=0&&k<1;
        spark.position.set(4.98+1.28*k,.38+(i-1)*k*.58,0);
        spark.scale.y=1.3*Math.max(.01,Math.sin(Math.PI*k));
      });
    };
  }

  // Heavy. Three optical barrels converge on a tumbling sample. The sweep
  // is attached to the moving lens and the brackets follow the sample.
  function vision(set) {
    const rig=group(set,-1.78,0,0);
    rig.scale.x=1.1;
    plate(rig,maroon,-1.64,0,0,2.67,1.64,1.91,.3);
    plate(rig,steel,-2.92,0,0,.58,1.96,2.15);
    for(let i=0;i<5;i++) box(rig,ink,-2.48+.28*i,.04,1.01,.14,1.19,.14).rotation.z=-.22;
    for(const s of [-1,1]) {
      plate(rig,red,-1.49,s*.91,0,2.65,.32,2.02,.11);
      box(rig,gold,-1.67,s*.95,1.035,.54,.13,.04,true);
    }
    box(rig,ink,-1.24,1.39,.57,.22,.69,.31);
    box(rig,ink,-2.4,1.39,.57,.22,.69,.31);
    box(rig,ivory,-1.83,1.74,.57,1.54,.19,.36);
    shaft(rig,ink,-.32,0,0,1.47,.58);
    shaft(rig,red,.03,0,0,1.42,.38);
    shaft(rig,steel,.32,0,0,1.33,.26);
    shaft(rig,ink,1.13,0,0,.49,2);
    const barrel=group(rig);
    for(let i=0;i<3;i++){
      const a=i*tau/3, y=.8*Math.cos(a), z=.8*Math.sin(a);
      shaft(barrel,ivory,1.52,y,z,.48,2.32);
      shaft(barrel,ink,1.12,y,z,.53,.29);
      shaft(barrel,red,2.24,y,z,.54,.42);
      shaft(barrel,ink,2.72,y,z,.58,.37);
      shaft(barrel,steel,2.98,y,z,.46,.15);
      shaft(barrel,0x73ffff,3.08,y,z,.329,.08,true);
      shaft(barrel,bright,3.14,y+.085,z,.101,.06,true);
    }
    const rock=group(set,3.72,0,1);
    const sample=mesh(rock, new T.CylinderGeometry(.44,.76,.97,6),gold,0,.08,0);
    sample.rotation.z=.27;
    mesh(rock,new T.CylinderGeometry(.76,.36,.58,6),0xe65f28,.19,-.59,0).rotation.z=.27;
    box(rock,red,-.47,-.3,.22,.56,.41,.55).rotation.z=.44;
    const brackets=group(set);
    for(const x of [-1,1]) for(const y of [-1,1]){
      box(brackets,bright,x*.88,y*1.05,0,.45,.093,.07,true);
      box(brackets,bright,x*1.06,y*.88,0,.093,.45,.07,true);
    }
    const geometry=new T.BufferGeometry();
    const vertices=new T.Float32BufferAttribute(new Float32Array(15),3);
    geometry.setAttribute('position',vertices);
    geometry.setIndex([0,1,2,0,2,3,0,3,4,0,4,1]);
    const beam=new T.Mesh(geometry,new T.MeshBasicMaterial({color:cyan,transparent:true,depthWrite:false,side:T.DoubleSide}));
    beam.frustumCulled=false;
    set.add(beam);
    const start=group(rig,3.14,0,0);
    const lockLight=disc(rig,lime,-.48,.48,1.32,.16,.08,true);
    const point=start.position.clone();
    const line=box(set,cyan,3.74,0,2.21,1.86,.09,.05,true);
    return (t,pointer,equip=1)=>{
      const u=(t%5.8)/5.8;
      const scanning=Math.max(pulse(.14,.22,.66,.75,u),pulse(0,.1,.68,.82,equip));
      const lock=Math.max(pulse(.58,.7,.84,.96,u),pulse(.57,.73,.84,1,equip));
      const scan=equip<1 ? ease(.06,.68,equip) : ease(.2,.65,u);
      rig.rotation.set(.2+.1*pointer.y,-.67+.12*pointer.x,.08-.12*scan+.12*ease(.77,1,u),'ZXY');
      rig.position.y=-.25+.1*Math.sin(2.2*t);
      barrel.rotation.x=ease(.05,.24,u)*tau/3;
      const height=.4*Math.cos(t*2);
      rock.position.y=height;
      rock.rotation.set(.45*t,.84*t,.12);
      brackets.position.set(3.72,height,2.37);
      brackets.visible=scanning>.16 || lock>.05;
      brackets.scale.setScalar(1.15-.19*lock);
      start.getWorldPosition(point);
      line.position.y=height+1-2*scan;
      beam.visible=line.visible=scanning>.04;
      lockLight.visible=lock>.45;
      beam.material.opacity=.22*scanning;
      vertices.setXYZ(0,point.x,point.y,point.z);
      vertices.setXYZ(1,3.16,height+1,-.15);
      vertices.setXYZ(2,4.26,height+1,2.13);
      vertices.setXYZ(3,4.26,height-1,2.13);
      vertices.setXYZ(4,3.16,height-1,-.15);
      vertices.needsUpdate=true;
    };
  }

  // Ammo. The lid swings on its rear hinge before the data cells lift out.
  function ammo(set) {
    const crate=group(set,0,-1,0);
    crate.scale.set(1.05,.82,.83);
    plate(crate,ink,0,0,0,6.32,1.93,2.31,.23);
    plate(crate,gold,0,0,1.17,6.28,1.65,.19,.16);
    for(const s of [-1,1]){
      box(crate,steel,s*2.4,0,.07,.44,2,2.56);
      box(crate,ink,s*2.4,.4,1.4,.58,.77,.18);
      box(crate,ivory,s*2.4,.42,1.55,.42,.48,.16);
      for(let j=0;j<3;j++) box(crate,ink,s*(1.01+j*.31),.03,1.3,.15,.86,.05).rotation.z=-.34;
    }
    box(crate,steel,0,-.83,1.27,5.87,.18,.12);
    plate(crate,ink,0,0,1.37,1.41,1.34,.22,.14);
    // Cylindrical database emblem on the front of the case.
    for (const y of [-.32,0,.32]) tube(crate,lemon,0,y,1.54,.39,.18,.39,true);
    const lid=group(crate,0,1,-1.16);
    plate(lid,gold,0,.21,1.18,6.5,.46,2.54,.12);
    plate(lid,steel,0,-.04,1.18,6.05,.19,2.15,.08);
    for (const x of [-1,1]) {
      box(lid,ink,x*1.58,-.15,.55,2.25,.055,.34);
      box(lid,cyan,x*1.58,-.19,.55,1.97,.035,.082,true);
    }
    for (const x of [-2.4,2.4]) box(lid,ink,x,.22,1.2,.44,.53,2.57);
    const cells=repeat(8,i=>{
      const x=(i-3.5)*.71;
      const node=group(crate,x,0,.28);
      tube(node,steel,0,.29,0,.304,1.4);
      tube(node,i%2?blue:0x28ae8b,0,.62,0,.319,.58);
      tube(node,i%2?cyan:bright,0,.7,0,.328,.116,.328,true);
      tube(node,ivory,0,.99,0,.325,.14);
      tube(node,gold,0,1.2,0,.285,.3,.17);
      const light=box(crate,lime,x,-.62,1.42,.32,.09,.08,true);
      return {node,light};
    });
    const streams=[];
    for (const side of [-1,1]) {
      for (let i=0;i<3;i++) {
        const chip=box(set,i===1?bright:cyan,0,0,0,.33,.25,.28,true);
        streams.push({chip,i,side});
      }
    }
    return (t,pointer,equip=1)=>{
      const u=(t%6.4)/6.4;
      const open=Math.max(pulse(.03,.22,.78,.96,u),pulse(0,.24,.78,1,equip));
      crate.rotation.set(.29+pointer.y*.1,-.34+.14*pointer.x+.06*Math.sin(1.5*t),.02,'ZXY');
      crate.position.y=-.42-.58*open+.07*Math.cos(t*2.4);
      lid.rotation.x=-1.46*open;
      cells.forEach(({node,light},i)=>{
        const k=Math.max(pulse(.2+i*.03,.31+i*.03,.6+i*.012,.73+i*.008,u),
          pulse(.2+i*.032,.35+i*.032,.61,.8,equip));
        node.position.y=-.62+k*(1.86+.14*Math.sin(4.2*t+i));
        light.visible=k>.5;
      });
      streams.forEach(({chip,i,side})=>{
        const k=(u-.18-i*.065)/.25;
        chip.visible=k>=0&&k<1;
        chip.position.set(side*(5.5-2.9*k),.38+.43*Math.sin(k*Math.PI)+i*.22,1);
        chip.rotation.set(k*3,k*2,k);
      });
    };
  }

  // Utility. Open jaws approach a hex fitting, close, then turn together.
  function utility(set) {
    const work=group(set), tool=group(work), hub=group(work,2.79,0,0);
    const pivot=group(tool,2.79,0,0);
    plate(pivot,steel,-4.32,0,0,6.42,1.08,.84,.24);
    plate(pivot,green,-5.21,0,0,4.37,1.22,.98,.18);
    plate(pivot,lime,-5.21,0,.52,4.25,1.06,.16,.16);
    for(let i=0;i<6;i++) box(pivot,ink,-6.53+.45*i,0,.62,.22,.69,.11).rotation.z=-.27;
    disc(pivot,steel,-7.24,0,0,.76,1.06);
    disc(pivot,ink,-7.24,0,.53,.47,.1);
    disc(pivot,gold,-7.24,0,.59,.27,.14);
    plate(pivot,ivory,-1.52,0,0,1.28,2.18,1.05,.32);
    for(const x of [-1.59,-1.15]) tube(pivot,steel,x,0,0,.14,2.94);
    for(const y of [-.43,-.22,0,.22,.43]) tube(pivot,green,-1.05,y,.48,.12,.1);
    disc(pivot,ink,-1.53,0,.59,.41,.22);
    const dial=box(pivot,lime,-1.53,0,.73,.48,.105,.07,true);
    const jaws=[-1,1].map(side=>{
      const jaw=group(pivot);
      plate(jaw,steel,-.54,0,0,2.58,.57,1.07,.17);
      plate(jaw,ivory,-.63,0,.58,2.32,.42,.19,.1);
      box(jaw,green,-.21,-.23*side,0,1.44,.23,1.17);
      return {side,jaw};
    });
    for (const [radius,depth,z,c] of [[1.05,.74,0,ink],[.96,.88,.04,gold],[.61,.18,.52,ink],[.47,.19,.58,steel]]) {
      mesh(hub,new T.CylinderGeometry(radius,radius,depth,6),c,0,0,z).rotation.x=Math.PI/2;
    }
    disc(hub,lime,0,0,.69,.21,.11,true);
    const glint=sparkle(work,3.81,.92,.5,bright);
    return (t,pointer,equip=1)=>{
      const u=(t%5.45)/5.45;
      const engage=Math.max(pulse(.08,.32,.67,.87,u),pulse(0,.25,.76,1,equip));
      const clamp=Math.max(pulse(.32,.4,.61,.69,u),pulse(.25,.4,.64,.76,equip));
      const turn=ease(.4,.59,u);
      work.rotation.set(.18+.11*pointer.y,-.2+.15*pointer.x,.015,'ZXY');
      work.position.set(.6+.1*Math.sin(2*t),.1*Math.cos(2*t),0);
      tool.position.x=-1.15*(1-engage);
      for (const {side,jaw} of jaws) jaw.position.y=side*(1.5-.35*clamp);
      dial.rotation.z=.4+clamp*2.5+tau*ease(.2,.7,equip);
      pivot.rotation.z=.19-.36*turn+.36*ease(.79,.99,u);
      hub.rotation.z=.19-.36*turn+.36*ease(.81,.99,u);
      glint.scale.setScalar(.001+1.05*Math.max(pulse(.56,.6,.64,.74,u),pulse(.41,.52,.6,.92,equip)));
    };
  }

  const build=[primary,vision,ammo,utility];
  const views=[...mount.querySelectorAll('.rack-visual')].map((el,i)=>{
    const node=group(root);
    node.visible=false;
    return {el,node,pose:build[i](node)};
  });
  function fit(w,h) {
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,4096/h,Math.sqrt(2200000/(w*h))));
    renderer.setSize(w,h,false);
    for(const view of views){
      const {el}=view, card=el.parentElement;
      const left=card.offsetLeft+card.clientLeft+el.offsetLeft;
      const top=card.offsetTop+card.clientTop+el.offsetTop;
      view.rect=[left,h-top-el.clientHeight,el.clientWidth,el.clientHeight];
    }
  }
  function draw(panels,pointer) {
    renderer.clear();
    renderer.setScissorTest(true);
    try {
      views.forEach(({node,pose,rect},i)=>{
        if(!panels[i].visible) return;
        const [, ,w,h]=rect;
        if(!w || !h) return;
        const half=Math.max(2.85,6.7*h/w);
        const span=half*w/h;
        Object.assign(camera,{left:-span,right:span,top:half,bottom:-half});
        camera.updateProjectionMatrix();
        renderer.setViewport(...rect);
        renderer.setScissor(...rect);
        node.visible=true;
        pose(panels[i].time,pointer,panels[i].equip);
        renderer.render(scene,camera);
        node.visible=false;
      });
    } finally {
      renderer.setScissorTest(false);
    }
  }
  return {root,fit,draw};
};
