// Flight deck in camera space. Dimensions are fractions of the viewport.
window.createFlightDeck = ({T, scene, part, box, smooth, mix}) => {
  const deck=new T.Group();
  scene.add(deck);
  const navy=0x11132a, edge=0x060817, steel=0x404867, rim=0x8ba5c7;
  const ice=0x67f8ff, gold=0xffbc46;
  const rect=(g,c,x,y,z,w,h)=>box(g,c,x,y,z,w,h,.002,true);
  function plate(g,c,z,points){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(([x,y])=>[x,y,0]),3));
    const faces=[];
    for(let i=2;i<points.length;i++)faces.push(0,i-1,i);
    geo.setIndex(faces);
    return part(g,geo,c,0,0,z,true);
  }
  // Split the bent frame into convex faces so each bevel keeps its width.
  function rail(g,c,z,points,width){
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1], [u,v]=points[i];
      plate(g,c,z,[[x,y],[x+width,y],[u+width,v],[u,v]]);
    }
  }
  // Everything below the glass hangs from one low dashboard.
  const dash=new T.Group();
  deck.add(dash);
  dash.position.y=-.27;
  const instruments=[];
  const bars=[];
  for(const side of [-1,1]){
    const g=new T.Group();
    deck.add(g);
    g.scale.x=side;
    const lower=new T.Group();
    dash.add(lower);
    lower.scale.x=side;
    // Raked window pillars, with a narrow reflection along the glass.
    const pillar=[[.27,.55],[.43,.43],[.483,.25],[.445,-.4]];
    rail(g,edge,0,pillar,.4);
    rail(g,steel,.01,pillar.map(([x,y])=>[x+.019,y]),.044);
    rail(g,rim,.02,pillar.map(([x,y])=>[x+.012,y]),.007);
    plate(g,ice,.04,[[.481,.2],[.483,.2],[.47,-.02],[.468,-.02]]);
    // Two angled instrument pods below the horizon.
    plate(lower,edge,.06,[[.155,-.19],[.55,-.045],[.55,-.58],[.155,-.58]]);
    plate(lower,steel,.07,[[.155,-.196],[.55,-.051],[.55,-.08],[.155,-.225]]);
    plate(lower,navy,.08,[[.155,-.237],[.55,-.092],[.55,-.54],[.155,-.54]]);
    const pod=new T.Group();
    lower.add(pod);
    pod.position.set(.386,-.299,.09);
    pod.rotation.z=.16;
    instruments.push(pod);
    rect(pod,steel,0,0,0,.319,.312);
    rect(pod,edge,0,0,.01,.31,.302);
    for(let i=0;i<6;i++){
      rect(pod,i===1?gold:steel,-.122+i*.048,-.117,.02,.032,.025);
      rect(pod,rim,-.122+i*.048,-.103,.03,.032,.003);
    }
    if(side===-1){
      for(let j=0;j<32;j++){
        const a=Math.PI*j/16;
        rect(pod,j%4?steel:ice,.095*Math.sin(a),.024+.095*Math.cos(a),.04,.004,j%4 ? .01 : .022).rotation.z=-a;
      }
      rect(pod,gold,0,.024,.05,.146,.006);
      rect(pod,ice,0,.024,.05,.006,.04);
    } else {
      for(let i=0;i<8;i++){
        const x=(i-3.5)*.03;
        rect(pod,steel,x,.022,.02,.018,.18);
        bars.push(rect(pod,i>5?gold:ice,x,.022,.03,.018,.18));
      }
    }
  }
  const bezel=new T.Group();
  dash.add(bezel);
  function widthScale(w,h){
    return mix(1,1.68,smooth((1.35-w/h)/.7));
  }
  function consolePanel(color,z,w,y){
    plate(bezel,color,z,[[-w,-1],[-w,y-.066],[.047-w,y],[w-.047,y],[w,y-.066],[w,-1]]);
  }
  consolePanel(edge,.15,.295,-.066);
  consolePanel(rim,.16,.29,-.077);
  consolePanel(steel,.17,.287,-.085);
  consolePanel(navy,.18,.28,-.103);
  consolePanel(edge,.19,.258,-.127);
  for(const side of [-1,1]){
    rect(bezel,ice,side*.173,-.107,.2,.093,.004);
    for(let i=0;i<3;i++) rect(bezel,i===2?gold:steel,side*(.11+i*.026),-.143,.2,.016,.009);
  }
  return (p,t,w,h,reduced)=>{
    const enter=reduced?Number(p>=.21):smooth((p-.15)/.105);
    const exit=reduced?Number(p>=.68):smooth((p-.61)/.09);
    const amount=enter*(1-exit);
    deck.visible=amount>0;
    if(!deck.visible)return;
    const wide=widthScale(w,h);
    deck.scale.set(w*wide*(2-amount),h*(1+.92*(1-amount)),100);
    deck.position.set(0,-h*.5*(1-amount),900);
    for(const pod of instruments)pod.scale.x=h/(w*wide);
    bars.forEach((bar,i)=>{
      bar.scale.y=.53+.24*Math.sin(2.4*t+i*.77)+.15*Math.cos(1.3*t+i);
      bar.position.y=-.068+.09*bar.scale.y;
    });
  };
};
