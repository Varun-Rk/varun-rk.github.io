// Flight deck in camera space. Dimensions are fractions of the viewport.
{
// 3 by 5 pixel lettering, one octal digit per row.
const GLYPHS=Object.fromEntries(Object.entries({A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34553',
  H:'55755',I:'72227',K:'55655',L:'44447',O:'75557',P:'75744',Q:'25563',R:'65655',S:'34216',T:'72222',
  U:'55557',V:'55552',W:'55775',X:'55255',Y:'55222',Z:'71247','0':'75557','1':'26227','2':'71747','8':'75757','.':'00002'})
  .map(([letter,rows])=>[letter,[3,[...rows].map(Number)]]));
GLYPHS.M=[5,[17,27,21,17,17]];
GLYPHS.N=[4,[9,13,11,9,9]];
GLYPHS[' ']=[2,[]];
const MISSIONS=[0x00dfff,0xff554c,0xaf6cff,0xffd32a,0xa7f328,0x20f4af,0xff9036,0x448fff];
window.createFlightDeck = ({T, scene, part, box, smooth, mix}) => {
  const deck=new T.Group();
  scene.add(deck);
  const navy=0x11132a, edge=0x060817, steel=0x404867, rim=0x8ba5c7;
  const ice=0x67f8ff, gold=0xffbc46, mint=0x4df0b4, dim=0x2b5f7d, grid=0x15304a, screen=0x071522;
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
  // Small flat details share one mesh per panel, coloured per vertex.
  const inks=new Map();
  const detail=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const glass=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.5});
  function panel(parent,z,draw,material=detail){
    const at=[], colors=[], index=[];
    const poly=(c,points)=>{
      if(!inks.has(c))inks.set(c,new T.Color(c).toArray());
      const first=at.length/3;
      for(const [x,y] of points){ at.push(x,y,0); colors.push(...inks.get(c)); }
      for(let i=2;i<points.length;i++)index.push(first,first+i-1,first+i);
    };
    const quad=(c,x,y,w,h)=>poly(c,[[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]]);
    const line=(c,x,y,u,v,width)=>{
      const k=width/2/Math.hypot(u-x,v-y), a=(y-v)*k, b=(u-x)*k;
      poly(c,[[x+a,y+b],[u+a,v+b],[u-a,v-b],[x-a,y-b]]);
    };
    const disc=(c,x,y,r)=>poly(c,Array.from({length:18},(_,i)=>[x+r*Math.cos(i*Math.PI/9),y+r*Math.sin(i*Math.PI/9)]));
    const ring=(c,x,y,r,width,n=40)=>{
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n, b=(i+1)*2*Math.PI/n;
        line(c,x+r*Math.cos(a),y+r*Math.sin(a),x+r*Math.cos(b),y+r*Math.sin(b),width);
      }
    };
    // align: 0 starts at x, .5 centres on it, 1 ends there.
    const text=(c,string,x,y,size,align=0)=>{
      const letters=[...string].map(letter=>GLYPHS[letter]);
      x-=(letters.reduce((sum,[wide])=>sum+wide+1,0)-1)*size*align;
      for(const [wide,rows] of letters){
        rows.forEach((row,j)=>{
          for(let i=0;i<wide;i++)if(row>>wide-1-i&1)quad(c,x+(i+.5)*size,y+(2-j)*size,size,size);
        });
        x+=(wide+1)*size;
      }
    };
    draw({poly,quad,line,disc,ring,text});
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(at,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(index);
    const mesh=new T.Mesh(geometry,material);
    mesh.position.z=z;
    parent.add(mesh);
    return mesh;
  }
  // Everything below the glass hangs from one dashboard.
  const dash=new T.Group();
  deck.add(dash);
  const DASH=-.2;
  dash.position.y=DASH;
  const instruments=[];
  const bars=[], moving={};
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
    panel(g,.03,({quad,line,disc})=>{
      // Seams, rivets and a status strip down the window frame.
      for(let i=1;i<pillar.length;i++){
        const [x,y]=pillar[i-1], [u,v]=pillar[i];
        for(let k=0;k<4;k++){
          const f=(k+.5)/4, px=x+(u-x)*f+.043, py=y+(v-y)*f;
          quad(edge,px,py+.018,.034,.003);
          quad(rim,px-.009,py-.004,.003,.005);
          quad(rim,px+.009,py-.004,.003,.005);
        }
      }
      for(let k=0;k<7;k++)quad(k===2?gold:k<5?ice:edge,.507-k*.0009,.09-k*.016,.006,.009);
    });
    panel(lower,.085,({line,quad})=>{
      for(let k=0;k<8;k++){
        const x=.18+k*.05, y=-.196+(x-.155)*.367-.014;
        line(edge,x,y+.012,x+.004,y-.012,.0016);
        quad(rim,x+.012,y+.003,.003,.005);
        quad(rim,x+.04,y+.013,.003,.005);
      }
    });
    const pod=new T.Group();
    lower.add(pod);
    pod.position.set(.386,-.299,.09);
    pod.rotation.z=.16;
    instruments.push([pod,side]);
    rect(pod,steel,0,0,0,.319,.312);
    rect(pod,edge,0,0,.01,.31,.302);
    if(side===-1){
      panel(pod,.02,({quad,ring,line,disc,text})=>{
        quad(screen,0,.052,.292,.182);
        for(const r of [.026,.05,.074])ring(r>.07?ice:dim,-.052,.06,r,r>.07?.0025:.0015);
        line(dim,-.126,.06,.022,.06,.0012);
        line(dim,-.052,-.014,-.052,.134,.0012);
        for(let k=0;k<24;k++){
          const a=k*Math.PI/12;
          line(ice,-.052+.074*Math.cos(a),.06+.074*Math.sin(a),-.052+.08*Math.cos(a),.06+.08*Math.sin(a),.0015);
        }
        text(ice,'RADAR',.045,.118,.0036);
        text(dim,'RANGE',.045,.088,.0028);
        text(gold,'1.0 AU',.045,.068,.0028);
        text(dim,'TARGETS',.045,.04,.0028);
        text(gold,'08',.045,.02,.0028);
      });
      const sweep=new T.Group();
      pod.add(sweep);
      sweep.position.set(-.052,.06,.03);
      panel(sweep,0,({poly})=>{
        for(let k=0;k<8;k++){
          const at=a=>[.073*Math.cos(a),.073*Math.sin(a)];
          poly([0x2fd9ef,0x25a9c2,0x1d849d,0x17687f,0x125066,0x0e3d50,0x0b2d3d,0x091f2d][k],[[0,0],at(k*.1),at(k*.1+.1)]);
        }
      });
      moving.sweep=sweep;
      panel(pod,.04,({disc})=>MISSIONS.forEach((c,i)=>{
        const a=i*2.4+.5, r=.018+i*.0068;
        disc(c,-.052+r*Math.cos(a),.06+r*Math.sin(a),.0036);
      }));
    } else {
      panel(pod,.02,({quad,text,line})=>{
        quad(screen,0,.052,.292,.182);
        text(ice,'POWER',-.108,.122,.0036);
        text(mint,'STABLE',.132,.122,.0028,1);
        for(let k=0;k<5;k++)line(grid,-.132,-.016+k*.03,.132,-.016+k*.03,.0014);
      });
      const meters=new T.Group();
      pod.add(meters);
      meters.position.set(0,.032,.03);
      meters.scale.y=.7;
      for(let i=0;i<8;i++){
        const x=(i-3.5)*.034;
        rect(meters,0x16283c,x,.022,0,.02,.18);
        bars.push(rect(meters,i>5?gold:ice,x,.022,.01,.02,.18));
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
  }
  // The centre console is laid out in viewport heights and rebuilt when its width changes.
  const board=new T.Group();
  dash.add(board);
  board.position.z=.205;
  const GAP=.014, LEVER=.146;
  let laidOut=0, leverAt=0, navLeft=0, navWidth=0, blink, courier, notice;
  // Comms, then navigation, then the throttle, from left to right.
  function layOut(half){
    leverAt=half-LEVER/2;
    const width=(2*half-LEVER-2*GAP)/2, comms=-half+width/2, nav=comms+width+GAP;
    navWidth=width;
    navLeft=nav-width/2;
    for(const old of [...board.children]){ board.remove(old); old.geometry.dispose(); }
    const roomy=width>.2, tiles=roomy?6:2, tile=width/tiles;
    panel(board,0,({quad,line,disc,ring,text})=>{
      for(const x of [comms,nav]){
        quad(steel,x,-.194,width+.008,.12);
        quad(screen,x,-.194,width,.112);
        for(let k=1;k<Math.round(width/.03);k++)line(grid,x-width/2+k*.03,-.249,x-width/2+k*.03,-.164,.0012);
        for(let k=0;k<4;k++)line(grid,x-width/2,-.166-k*.024,x+width/2,-.166-k*.024,.0012);
        for(const side of [-1,1])for(const y of [-.142,-.246])disc(rim,x+side*(width/2+.0065),y,.0022);
      }
      text(ice,'COMMS',-half+.008,-.155,.0032);
      if(roomy)for(let k=0;k<5;k++)quad(k<4?mint:dim,comms+width/2-.034+k*.006,-.157+k*.0014,.0035,.004+k*.0028);
      text(ice,'NAV',navLeft+.008,-.155,.0032);
      if(roomy)text(gold,'1.0 AU',navLeft+width-.008,-.155,.0032,1);
      const [x,y]=route(0), [u,v]=route(1);
      for(let k=0;k<40;k++){ const [a,b]=route(k/39); quad(dim,a,b,.0024,.0024); }
      disc(0x2f8dff,x,y,.009); ring(ice,x,y,.012,.0014,24);
      disc(gold,u,v,.013); ring(0xff9036,u,v,.017,.0016,24);
      MISSIONS.forEach((c,i)=>{ const [a,b]=route(.14+i*.09); disc(c,a,b,roomy?.0046:.0032); });
      const names=['ENG','FUEL','O2','COM','GYRO','HULL','NAV','TEMP','GRID','AUX','LINK'];
      for(let i=0;i<tiles*2-1;i++){
        const at=(i<tiles?comms:nav)-width/2+(i%tiles+.5)*tile, lit=i%5!==3;
        quad(lit?0x123c3f:0x4a3413,at,-.273,tile-.006,.022);
        quad(lit?mint:gold,at,-.2635,tile-.006,.002);
        text(lit?mint:gold,names[i],at,-.276,.0026,.5);
      }
    });
    blink=panel(board,.01,({quad,text})=>{
      quad(0xff5a2c,navLeft+width-tile/2,-.273,tile-.006,.022);
      text(0xfff2df,'HYP',navLeft+width-tile/2,-.276,.0026,.5);
    });
    notice=panel(board,.01,({text})=>{
      text(mint,roomy?'COURSE LOCKED':'COURSE',comms,-.198,roomy?.0044:.003,.5);
      text(gold,roomy?'DRIVE READY':'LOCKED',comms,-.226,roomy?.0034:.003,.5);
    });
    courier=panel(board,.02,({poly})=>poly(0xffffff,[[-.005,-.004],[.007,0],[-.005,.004]]));
    const root=document.documentElement.style;
    root.setProperty('--console-width',width*100+'vh');
    root.setProperty('--comms-left',-half*100+'vh');
    root.setProperty('--lever-at',leverAt*100+'vh');
  }
  // Earth to the Sun across the navigation screen.
  function route(f){
    return [navLeft+.022+(navWidth-.048)*f, -.232+.04*f+.034*Math.sin(f*Math.PI)];
  }
  // Moving scales on the glass, one near each window pillar.
  const scales=[-1,1].map(side=>{
    const g=new T.Group();
    deck.add(g);
    panel(g,.05,({line,quad,text})=>{
      line(ice,0,-.13,0,.13,.0018);
      line(ice,0,.13,-side*.022,.13,.0018);
      line(ice,0,-.13,-side*.022,-.13,.0018);
      line(gold,-side*.03,0,-side*.052,.009,.0024);
      line(gold,-side*.03,0,-side*.052,-.009,.0024);
      text(ice,side<0?'VEL':'ALT',-side*.002,.145,.0036,side<0?0:1);
      text(ice,side<0?'KPS':'KM',-side*.002,-.158,.0028,side<0?0:1);
    },glass);
    const ticks=panel(g,.05,({line})=>{
      for(let k=0;k<12;k++)line(ice,0,-.12+k*.02,-side*(k%2?.01:.018),-.12+k*.02,.0016);
    },glass);
    return {g,ticks,side};
  });
  // Hyperdrive throttle: twin shafts and one grip, measured in viewport heights.
  const throttle=new T.Group();
  dash.add(throttle);
  throttle.position.set(0,-.198,.21);
  rect(throttle,edge,0,-.017,-.005,.146,.146);
  rect(throttle,gold,0,0,0,.128,.082);
  panel(throttle,.005,({poly})=>{
    for(const y of [-.041,.029])for(let k=0;k<8;k++){
      const x=-.064+k*.016;
      poly(edge,[[x,y],[x+.007,y],[x+.016,y+.012],[x+.009,y+.012]]);
    }
  });
  rect(throttle,edge,0,0,.01,.116,.058);
  panel(throttle,.01,({text,quad})=>{
    text(gold,'HYPERDRIVE',0,-.083,.0031,.5);
    for(let k=0;k<12;k++)quad(0x24304a,(k-5.5)*.0107,-.056,.008,.011);
  });
  const charge=panel(throttle,.02,({quad})=>{
    for(let k=0;k<12;k++)quad(k>8?0xff5a2c:k>5?gold:ice,(k-5.5)*.0107,-.056,.008,.011);
  });
  // Light spilling out of the bay as it opens. It adds colour but no alpha, or the see-through canvas would darken the page.
  const glow=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,
    blending:5,blendSrc:204,blendDst:201,blendSrcAlpha:200,blendDstAlpha:201});
  const spill=panel(throttle,.02,({poly})=>{
    for(let k=0;k<26;k++){
      const f=k/26, next=(k+1)/26, wide=.05+f*.075, wider=.05+next*.075, level=Math.round(120*(1-f)**1.7);
      poly(level<<16|Math.round(level*.72)<<8|Math.round(level*.3),[[-wide,f*.34],[wide,f*.34],[wider,next*.34],[-wider,next*.34]]);
    }
  },glow);
  const sparks=Array.from({length:16},(_,i)=>({
    mesh:rect(throttle,i%3?0xffd27a:0xffffff,0,0,.14,.0045,.0045),
    out:Math.sin(i*2.4)*(.1+.05*(i%4)), up:.2+.055*(i%5), late:(i%4)*.05,
  }));
  const doors=[-1,1].map(side=>panel(throttle,.09,({quad,poly})=>{
    quad(steel,side*.029,0,.058,.058);
    for(let k=0;k<3;k++){
      const x=side*.029-.024+k*.019;
      poly(gold,[[x-.007,-.026],[x+.002,-.026],[x+.011,.026],[x+.002,.026]]);
    }
    quad(edge,side*.0008,0,.0016,.058);
  }));
  const shafts=[-1,1].map(side=>{
    rect(throttle,steel,side*.03,0,.02,.026,.05);
    rect(throttle,0x000000,side*.03,0,.03,.016,.042);
    const shaft=new T.Group();
    throttle.add(shaft);
    shaft.position.x=side*.03;
    rect(shaft,edge,0,.5,.04,.02,1);
    rect(shaft,steel,0,.5,.05,.013,1);
    rect(shaft,rim,-.004,.5,.06,.003,1);
    return shaft;
  });
  const grip=new T.Group();
  throttle.add(grip);
  rect(grip,edge,0,0,.1,.158,.054);
  const handle=rect(grip,0xe5341b,0,0,.11,.146,.042);
  rect(grip,0xff9a78,0,.013,.12,.136,.005);
  rect(grip,0x9c1d10,0,-.016,.12,.146,.01);
  for(const side of [-1,1]) rect(grip,gold,side*.062,0,.13,.01,.042);
  const lamp=rect(grip,ice,0,0,.13,.034,.008);
  const cold=new T.Color(0xc92d16), hot=new T.Color(0xff5a2c);
  return (p,t,w,h,reduced,pull=0,ready=false,deploy=0)=>{
    const enter=reduced?Number(p>=.21):smooth((p-.15)/.105);
    const exit=Number(p>=window.VMLaunch.CUT);
    const amount=enter*(1-exit);
    deck.visible=amount>0;
    if(!deck.visible)return;
    const wide=widthScale(w,h);
    deck.scale.set(w*wide*(2-amount),h*(1+.92*(1-amount)),100);
    deck.position.set(0,-h*.5*(1-amount),900);
    throttle.scale.x=h/(w*wide);
    const span=(from,to)=>Math.min(1,Math.max(0,(deploy-from)/(to-from)));
    const open=smooth(span(.18,.42)), climb=span(.36,.78), burst=span(.3,1);
    const rise=climb&&1+2.3*(climb-1)**3+1.3*(climb-1)**2;
    const reach=.158*rise*Math.cos(pull*1.5), near=(.55+.45*Math.min(1,climb*1.6))*(1+.1*Math.sin(pull*1.5));
    for(const shaft of shafts){ shaft.visible=climb>0; shaft.scale.y=Math.max(reach,.001); }
    grip.visible=climb>0;
    doors.forEach((door,i)=>{
      door.visible=open<1;
      door.scale.x=Math.max(1-open,.001);
      door.position.x=(i?1:-1)*.058*open;
    });
    spill.visible=open>0&&pull<.95;
    glow.opacity=open*(1-pull)*(.35+.65*Math.sin(Math.PI*Math.min(1,burst*1.25))**2+(ready?.18*Math.sin(t*5):0));
    for(const {mesh,out,up,late} of sparks){
      const f=(burst-late)/.75;
      mesh.visible=f>0&&f<1;
      mesh.position.x=out*f;
      mesh.position.y=up*f*2-.34*f*f;
      mesh.rotation.z=f*9;
    }
    grip.position.y=reach;
    grip.scale.set(near,near,1);
    const pulse=ready ? .5+.5*Math.sin(t*5) : pull;
    handle.material.color.lerpColors(cold,hot,pulse);
    lamp.visible=pull>.5 || ready && pulse>.5;
    for(const [pod,side] of instruments)pod.scale.x=side*h/(w*wide);
    const half=Math.round(Math.min(.52,.258*w*wide/h-.018)*1000)/1000;
    if(half!==laidOut)layOut(laidOut=half);
    throttle.position.x=leverAt*h/(w*wide);
    board.scale.x=h/(w*wide);
    const [x,y]=route((t*.09)%1);
    courier.position.set(x,y,.02);
    notice.visible=p>.626;
    blink.visible=ready ? pulse>.5 : pull>.5;
    // Six indices a segment; the drive fills as the countdown runs.
    const full=pull*(.25+.75*Math.min(1,Math.max(0,(p-window.VMLaunch.READY)/(window.VMLaunch.CUT-window.VMLaunch.READY-.02))));
    charge.geometry.setDrawRange(0,6*Math.round(12*Math.max(full,ready ? .08+.09*pulse : 0)));
    moving.sweep.rotation.z=-t*1.5;
    for(const {g,ticks,side} of scales){
      g.visible=w>h*1.2;
      g.scale.x=h/(w*wide);
      g.position.set(side*(side<0?.43:.385),.09,0);
      ticks.position.y=(t*(side<0?.05:.018))%.04;
    }
    bars.forEach((bar,i)=>{
      bar.scale.y=.53+.24*Math.sin(2.4*t+i*.77)+.15*Math.cos(1.3*t+i);
      bar.position.y=-.068+.09*bar.scale.y;
    });
  };
};
}
