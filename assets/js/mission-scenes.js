'use strict';
// Each scene is a function of the current step (including its fraction), so jumping
// straight to a step, replaying and pausing all produce the same pose.
window.createMissionModel = (index, c, {T, mesh, box, tube, hoop, group, ink, steel, ivory, gold}, label) => {
  const root = new T.Group();
  const tau = Math.PI * 2;
  const ice = 0x64efff, mint = 0x6dffbf, red = 0xff4b3e, yellow = 0xffdb43, glass = 0x102444;
  const mix = (a,b,t) => a+(b-a)*t;
  const smooth = (a,b,t) => {
    const k = Math.max(0,Math.min(1,(t-a)/(b-a)));
    return k*k*(3-2*k);
  };
  const during = (t,a,b,d,e) => smooth(a,b,t)*(1-smooth(d,e,t));
  const list = (n,make) => Array.from({length:n},(_,i)=>make(i));
  const wave = (t,n=1) => .5-.5*Math.cos(t*n*tau);
  function size(part,k) {
    part.visible=k>.002;
    part.scale.setScalar(Math.max(.001,k));
  }
  function stroke(g,color,x,y,u,v,z,r=.09) {
    const line=box(g,color,(x+u)/2,(y+v)/2,z,Math.hypot(u-x,v-y),r,r,true);
    line.rotation.z=Math.atan2(v-y,u-x);
    return line;
  }
  function badge(g,yes) {
    const mark=group(g);
    const plate=tube(mark,ink,0,0,0,.54,.12,.54,true);
    plate.rotation.x=Math.PI/2;
    if(yes) {
      stroke(mark,mint,-.32,0,-.09,-.22,.08,.14);
      stroke(mark,mint,-.15,-.24,.31,.23,.08,.14);
    } else {
      for(const s of [-1,1]) stroke(mark,red,-.24,s*.24,.24,-s*.24,.08,.13);
    }
    return mark;
  }
  function memo(g,color) {
    const paper=group(g);
    box(paper,ivory,0,0,0,1.74,2.18,.13);
    box(paper,color,-.21,.69,.08,.86,.23,.05,true);
    for(let i=0;i<3;i++) box(paper,steel,0,.24-i*.31,.08,1.32,.105,.05,true);
    box(paper,steel,-.29,-.69,.08,.74,.1,.05,true);
    return paper;
  }
  function inbox(g) {
    const tray=group(g);
    box(tray,steel,0,.14,-.65,3.26,1.41,.22);
    box(tray,ink,0,-.35,0,3.26,.19,1.72);
    for(const x of [-1.53,1.53]) box(tray,gold,x,0,0,.21,1.04,1.73);
    box(tray,ivory,0,0,.79,3.3,1.15,.24);
    box(tray,ink,0,.28,.92,1.39,.22,.08,true);
    box(tray,mint,1.26,-.15,.94,.3,.11,.05,true);
    tray.rotation.set(.23,-.17,.035);
    return tray;
  }
  function lens(g) {
    const part=group(g);
    const rim=hoop(part,gold,.72,0,.105);
    rim.rotation.x=0;
    const edge=hoop(part,ink,.72,0,.15);
    edge.rotation.x=0;
    edge.position.z=-.1;
    stroke(part,ivory,-.49,.08,-.29,.4,.02,.085);
    stroke(part,ink,.49,-.49,1.31,-1.31,0,.32);
    stroke(part,gold,.64,-.64,1.22,-1.22,.18,.15);
    return part;
  }

  // The chat report streams in from the baseline.
  function report(g,values,color) {
    const screen=group(g);
    box(screen,ivory,0,0,0,3.86,2.88,.32);
    box(screen,glass,0,0,.18,3.54,2.56,.1,true);
    for(let i=0;i<4;i++) box(screen,steel,0,-.98+i*.6,.25,3.1,.04,.02,true);
    const bars=values.map((h,i)=>{
      const bar=group(screen,3*(i+.5)/values.length-1.5,-.95,.3);
      box(bar,i===values.length-1?yellow:color,0,h/2,0,2.05/values.length,h,.08,true);
      return bar;
    });
    return {screen,fill(t) {
      bars.forEach((b,i)=>b.scale.y=.01+.99*smooth(i*.09,.42+i*.09,t));
    }};
  }

  // Follow the same red scout from the ad account into the AI Inbox.
  function scout(color,lead) {
    const pod=group(root);
    box(pod,ivory,0,0,0,1.08,.79,1.05);
    box(pod,ink,0,.03,.5,.92,.52,.26);
    const visor=box(pod,color,0,.02,.65,.62,.15,.11,true);
    const glint=box(pod,ivory,0,.02,.72,.08,.14,.03,true);
    const jets=[-1,1].map(s=>{
      box(pod,color,s*.68,0,0,.34,.49,.8);
      return tube(pod,gold,s*.68,-.33,0,.09,.3,.16,true);
    });
    if(lead) visor.material=visor.material.clone();
    return {pod,visor,glint,jets};
  }

  function scouts() {
    const formation=group(root);
    const drones=list(9,i=>scout(c,i===7));
    const alert=group(root);
    for(let i=-1;i<=1;i++) {
      const ray=box(alert,yellow,i*.52,0,0,.16,.59-.12*Math.abs(i),.14,true);
      ray.rotation.z=-i*.42;
      ray.position.y=-.17*Math.abs(i);
    }
    const chart=group(root);
    box(chart,ivory,0,0,0,4.27,3.1,.26);
    box(chart,glass,0,0,.15,4,2.86,.1,true);
    box(chart,0x19515d,0,-.45,.23,3.75,.82,.035,true);
    for(const y of [-.86,-.04]) box(chart,mint,0,y,.26,3.75,.044,.035,true);
    const points=[[-1.78,-.67],[-1.14,-.31],[-.62,-.52],[-.04,-.23],[.53,-.5],[1.14,.93],[1.77,.51]];
    const line=points.slice(1).map(([x,y],i)=>{
      const [u,v]=points[i], dx=x-u, dy=y-v;
      const segment=group(chart,u,v,.32);
      segment.rotation.z=Math.atan2(dy,dx);
      const len=Math.hypot(dx,dy);
      box(segment,i<4?ice:red,len/2,0,0,len+.04,.115,.07,true);
      return segment;
    });
    const peak=tube(chart,yellow,1.14,.93,.41,.17,.12,.17,true);
    peak.rotation.x=Math.PI/2;
    const glassLens=lens(chart);
    const tray=inbox(root), paper=memo(root,red);
    const check=badge(paper,true);
    check.position.set(.67,-.58,.22);
    const target=root.position.clone();
    // Peel each column into its own part of the row above the chart. The
    // front scout gets the signal before it breaks away from the formation.
    const slots=[2,4,7,1,3,6,0,-1,5];
    return (t,turn,w)=>{
      const u=t*tau/4;
      const fly=during(t,1,1.47,3.74,4);
      const patrol=during(t,.98,1.34,3.82,4);
      const signal=during(t,.92,1.04,3.64,3.94);
      const spike=during(t,1.51,1.565,3.62,3.93);
      const search=during(t,1.94,2.18,2.86,3.04);
      const send=during(t,2.94,3.21,3.75,3.98);
      formation.rotation.set(.31+.04*Math.sin(2*u),turn-.45+.22*Math.sin(u),-.06);
      drones.forEach(({pod,visor,glint,jets},i)=>{
        const captain=i===7, row=Math.floor(i/3), slot=slots[i];
        const motion=captain ? fly : patrol;
        const hover=Math.sin(u*4+i);
        const col=i%3-1;
        pod.position.set(col*2.15,(1-row)*1.55+.18*hover,(row-1)*1.55)
          .applyEuler(formation.rotation);
        pod.position.x+=col*5.5*(w-1)*Math.cos(formation.rotation.y);
        if(captain) target.set(-2.4*w,-.57+.14*hover,2.4);
        else target.set((slot-3.5)*1.18*w,2.73+.15*hover,-1.4);
        pod.position.lerp(target,motion);
        pod.rotation.set(mix(formation.rotation.x,.24,motion),
          mix(formation.rotation.y+.26*Math.sin(u*2+i),turn+(captain ? .29 : .12)+.24*search,motion),
          mix(-.06,captain ? -.08-.13*search : .04,motion));
        pod.scale.setScalar(mix(1+.45*(w-1),captain ? 2.45 : .47,motion));
        glint.position.x=.28*Math.sin(5*u+i);
        glint.visible=t>.13 && t<.92;
        jets.forEach(j=>j.scale.y=1+.27*Math.cos(14*u+i)+.9*Math.sin(motion*Math.PI));
        if(captain) {
          visor.material.color.set(c).lerp(peak.material.color,signal);
          visor.scale.y=1+signal*(.55+.25*Math.sin(8*u));
          visor.rotation.z=-.14*search;
        }
      });
      alert.position.set(-2.57*w,1.58,2.2);
      size(alert,during(t,1.36,1.48,1.87,2.01));
      size(chart,during(t,1.17,1.42,2.86,3.1));
      chart.position.set(2.24*w,-.27,0);
      chart.rotation.set(.08,-.19,.046);
      line.forEach((s,i)=>{
        s.scale.x=smooth(1.25+i*.053,1.32+i*.053,t);
        s.visible=s.scale.x>0;
      });
      size(peak,spike*(1+.28*wave(t,3)));
      size(glassLens,search);
      const trace=smooth(2.07,2.59,t);
      glassLens.position.set(-1+2.14*trace,-.41+1.34*trace,.88);
      glassLens.rotation.z=-.28*trace;
      size(tray,send*1.24);
      tray.position.set(2.13*w,-1.48,0);
      const delivery=smooth(3.09,3.73,t);
      paper.position.set(mix(-1.24,2.13,delivery)*w,
        mix(-.32,-1.16,delivery)+1.76*Math.sin(Math.PI*delivery),mix(3.5,0,delivery));
      paper.rotation.set(.16,-.32+.18*delivery,-.45+delivery*.55);
      size(paper,1.04*during(t,3.06,3.28,3.72,3.85));
      if(t<2) label('Ad spend',2.18*w,1.65,during(t,1.22,1.42,1.86,2));
      else if(t<3) label('Why the spike?',-2.45*w,1.54,search,'speech');
      else label('AI Inbox',2.13*w,-2.76,send);
    };
  }

  function terminal() {
    const actor=group(root);
    // A floating terminal with a blinking face and a mechanical keyboard.
    box(actor,ivory,0,.45,0,4.5,3.3,2.3);
    box(actor,steel,0,.45,-1.3,4,2.8,.45);
    box(actor,ink,0,.6,1.17,4.12,2.45,.22);
    box(actor,0x103855,0,.6,1.31,3.78,2.12,.12);
    const face=group(actor);
    const eyes = [-1,1].map(s=>box(face,c,s*.66,.85,1.4,.28,.67,.12,true));
    for(let k=-2;k<=2;k++) box(face,c,k*.18,.06+k*k*.055,1.4,.19,.13,.12,true);
    for(let k=0;k<5;k++) box(actor,ink,2.26,.7,-.72+k*.32,.04,1.4,.16);
    box(actor,c,0,-1.38,.32,4.68,.44,3.05);
    const keys=group(actor,0,-1.44,2.03);
    keys.rotation.x=.18;
    box(keys,steel,0,0,0,4.54,.3,1.58);
    for(let i=0;i<30;i++) box(keys,i===29?gold:ivory,(i%10-4.5)*.415,.2,(Math.floor(i/10)-1)*.43,.35,.17,.34);
    for(let j=0;j<3;j++) box(actor,j?gold:c,-1.75+j*.32,-.88,1.19,.2,.13,.08,true);
    const sockets=group(root);
    const skills=list(13,i=>{
      const module=group(sockets);
      const picked=i===6;
      box(module,picked?gold:ivory,0,0,0,.87,.74,.28);
      box(module,ink,0,0,.16,.61,.41,.1);
      box(module,picked?yellow:ice,0,0,.23,.33,.1,.09,true);
      return module;
    });
    const data=group(root);
    const sources=[ice,yellow].map((color,i)=>{
      const server=group(data,0,.7-i*1.45);
      box(server,ivory,0,0,0,3.1,.96,1.8);
      box(server,ink,0,0,.93,2.89,.7,.09);
      for(let j=0;j<4;j++) box(server,steel,.32+.27*j,0,1.02,.13,.42,.06,true);
      box(server,color,-.75,0,1,.85,.22,.06,true);
      return server;
    });
    const packets=list(5,i=>box(root,i%2?yellow:ice,0,0,0,.22,.22,.22,true));
    const output=report(root,[.75,1.62,1.1,1.87,1.51,2],c);
    const answer=group(actor,0,.6,1.42);
    const lines=list(4,i=>{
      const line=group(answer,-1.52,.62-.4*i);
      const width=[2.2,3.08,2.45,1.33][i];
      box(line,i?ice:yellow,width/2,0,0,width,.13,.07,true);
      return line;
    });
    return (t,turn,w)=>{
      const u=t*tau/4;
      const split=during(t,.05,.52,3.68,4);
      const load=during(t,.87,1.23,1.75,2.03);
      const fetch=during(t,1.8,2.12,2.76,3.07);
      const stream=during(t,2.9,3.2,3.7,3.98);
      actor.position.set(-2.19*w*split,.22+.1*Math.sin(u*3),0);
      actor.scale.setScalar(1.1-.34*split);
      actor.rotation.set(.28+.04*Math.sin(u*2),turn-.43+.73*split+.1*Math.sin(u),-.06+.11*split);
      eyes.forEach(e=>e.scale.y=1-.94*Math.pow(Math.max(0,Math.cos(u*4-3)),34));
      keys.children.forEach((key,i)=>{
        if(i) key.position.y=.2-.12*wave(t+i*.84,4)**9*(1-smooth(.78,1,t));
      });
      face.visible=stream<.3;
      answer.visible=!face.visible;
      lines.forEach((line,i)=>line.scale.x=smooth(3+i*.12,3.19+i*.12,t));
      sockets.position.set(2.34*w,-.18,0);
      sockets.rotation.set(.14,-.25,-.065);
      size(sockets,load);
      skills.forEach((part,i)=>{
        const r=Math.floor(i/5);
        const choose=i===6 ? during(t,1.26,1.52,1.77,1.97) : 0;
        const x=(i%5-(r===2?1:2))*.99;
        part.position.set(mix(x,-2.21*w,choose),mix(1-r,.4,choose),choose*1.4);
        part.scale.setScalar(.83+choose*.66);
        part.rotation.z=.19*choose;
      });
      size(data,fetch);
      data.position.set(2.62*w,-.14,0);
      data.rotation.set(.37,-.39,-.04);
      sources.forEach((s,i)=>s.position.z=.38*wave(t+.21*i,2));
      packets.forEach((part,i)=>{
        const f=(t*1.45+i*.2)%1;
        part.position.set(mix(1.78,-.98,f)*w,(i%2?-.58:.54)*(1-f)+.12,1.98);
        part.rotation.set(u*5,i+u*3,.6);
        size(part,fetch*Math.sin(Math.PI*f));
      });
      size(output.screen,stream*1.06);
      output.screen.position.set(2.44*w,0,0);
      output.screen.rotation.set(.13,-.3,.08);
      output.fill((t-2.96)*1.52);
      if(t<1) label('How much did we spend on ads last week?',2.43*w,1.22,during(t,.15,.4,.77,1),'speech');
      else if(t<1.9) label('13 skills',2.3*w,2.12,load);
      else if(t<3) label('Meta + Google',2.45*w,2.16,fetch);
      else label('Ad spend',2.41*w,2.1,stream);
    };
  }

  function archive() {
    const {pod,visor,glint,jets}=scout(red,true);
    box(pod,ink,0,-.32,.54,.76,.098,.09);
    const warm=new T.Color(yellow), learned=new T.Color(mint);

    // The same red spike identifies this alert on the paper and the daily chart.
    const spike=[[-2.6,-.45],[-2.06,-.23],[-1.58,-.4],[-1.07,1.12],[-.52,.76],[0,.93]];
    const result=[[.46,-.32],[.93,-.45],[1.45,-.24],[2.03,-.46],[2.6,-.36]];
    const alerts=list(3,()=>{
      const slip=group(root);
      box(slip,ivory,0,0,0,2.15,2.79,.14);
      box(slip,red,-.35,1.02,.09,.91,.21,.04,true);
      box(slip,glass,0,.23,.09,1.78,1.02,.05,true);
      const plot=group(slip,.77,.12,.16);
      plot.scale.set(.59,.48,.59);
      spike.slice(1).forEach(([x,y],i)=>{
        stroke(plot,i<2?ice:red,...spike[i],x,y,0,.135);
      });
      tube(plot,yellow,-1.07,1.12,.06,.16,.08,.16,true).rotation.x=Math.PI/2;
      for(let j=0;j<3;j++) box(slip,steel,-.26,-.55-.23*j,.1,1.19-j*.16,.095,.05,true);
      return slip;
    });
    const task=alerts[1], tray=inbox(root);
    const seal=badge(task,true);
    seal.position.set(.48,-.77,.2);

    // A rubber stamp strikes the task. Its ink stays on the same sheet through
    // the check and the trip into the memory drive.
    const stamp=group(root);
    box(stamp,ink,0,.06,0,1.81,.19,1.23);
    box(stamp,gold,0,.29,0,1.96,.29,1.33);
    tube(stamp,steel,0,.57,0,.69,.31,.45);
    tube(stamp,c,0,1.04,0,.42,.82,.28);
    tube(stamp,c,0,1.69,0,.33,.53,.82);
    tube(stamp,ivory,0,2.02,0,.82,.18,.72);
    const impact=group(root);
    for(let i=0;i<10;i++){
      const spoke=group(impact);
      spoke.rotation.z=i*tau/10;
      box(spoke,i%2?ivory:yellow,0,1.69,0,.105,i%2 ? .53 : .91,.08,true);
    }
    const hit=root.position.clone();

    const chart=group(root);
    box(chart,ivory,0,0,0,6.14,3.79,.35);
    box(chart,glass,0,0,.21,5.83,3.45,.12,true);
    box(chart,0x145357,0,-.49,.29,5.55,.89,.05,true);
    for(const y of [-.93,-.05]) box(chart,mint,0,y,.34,5.55,.044,.05,true);
    const points=[...spike,...result];
    const line=points.slice(1).map(([x,y],i)=>{
      const [u,v]=points[i];
      const piece=group(chart,u,v,.43);
      const len=Math.hypot(x-u,y-v);
      piece.rotation.z=Math.atan2(y-v,x-u);
      box(piece,i<2?ice:i<5?red:mint,len/2,0,0,len+.045,.125,.09,true);
      return piece;
    });
    const scan=box(chart,yellow,0,0,.49,.069,2.92,.08,true);
    const fixed=badge(chart,true);
    fixed.position.set(1.61,.83,.55);
    const calendar=group(root);
    box(calendar,ink,0,0,0,2.15,2.09,.38);
    box(calendar,ivory,0,0,.2,1.98,1.92,.17);
    box(calendar,red,0,.65,.33,2.04,.54,.15);
    for(const x of [-.65,.65]) box(calendar,steel,x,.99,.36,.18,.51,.18);
    const day=group(calendar,0,-.3,.33);
    tube(day,gold,0,0,0,.29,.07,.29,true).rotation.x=Math.PI/2;
    for(let i=0;i<8;i++) {
      const ray=group(day);
      ray.rotation.z=i*tau/8;
      box(ray,red,0,.46,0,.09,.19,.04,true);
    }
    const leaf=group(calendar,0,.36,.46);
    box(leaf,ivory,0,-.67,0,2.04,1.35,.08);
    for(let j=0;j<9;j++) box(leaf,steel,(j%3-1)*.45,-.23-.41*Math.floor(j/3),.07,.27,.24,.06,true);

    // The memory stack opens like a drive. Its rings light from the write slot
    // towards the crystal, which sends the saved outcome back to the scout.
    const drive=group(root);
    const layers=list(4,j=>{
      const disk=group(drive);
      tube(disk,steel,0,0,0,1.9,.46);
      tube(disk,ivory,0,.24,0,1.93,.13);
      hoop(disk,c,1.91,-.11);
      for(let i=0;i<8;i++){
        const slot=group(disk);
        slot.rotation.y=i*Math.PI/4;
        box(slot,ink,0,0,1.9,.74,.48,.1);
        box(slot,gold,0,0,1.97,.46,.09,.07,true);
      }
      return {disk,light:hoop(disk,mint,1.95,-.1,.088)};
    });
    const crystal=group(drive);
    tube(crystal,c,0,.43,0,.84,.86,0);
    tube(crystal,c,0,-.43,0,0,.86,.84);
    hoop(crystal,ivory,.86,0,.035);
    const reply=badge(root,true);
    const signal=[reply,...list(5,()=>box(root,mint,0,0,0,.21,.21,.21,true))];

    return (t,turn,w)=>{
      const u=t*tau/5;
      const leave=during(t,.8,1.14,4.12,4.46);
      const arrival=1-during(t,0,.21,4.8,5);
      const send=smooth(4.31,4.69,t);
      const recall=during(t,4.57,4.68,4.94,5);
      const print=t<.48 ? Math.sin(Math.PI*t/.16)**2 : 0;
      const compress=during(t,1.41,1.51,1.53,1.66);
      const review=smooth(1.72,2.13,t);
      const press=during(t,2.22,2.37,2.4,2.59);
      const check=smooth(2.77,3.18,t);
      const flatten=smooth(3.85,4.11,t);
      const write=smooth(3.91,4.31,t);
      const open=during(t,3.92,4.1,4.27,4.41);

      // The printer kicks back on each run. The scout leaves the inbox to the
      // team, then flies back to read the result at the end of the loop.
      size(pod,(2.49+.56*arrival)*(1-leave));
      pod.position.set((-2.48-1.12*leave-.16*print+1.91*arrival)*w,.19*Math.sin(4*u)+1.93*leave,0);
      pod.rotation.set(.19+.055*Math.sin(4*u),turn+.31+.8*leave-.32*arrival,.05-.09*print-.3*leave);
      visor.material.color.set(red).lerp(warm,during(t,.04,.16,.77,.99)).lerp(learned,recall);
      visor.scale.y=1+.63*print+.5*recall;
      glint.visible=t>.06 && t<.78;
      glint.position.x=.27*Math.cos(15*u);
      jets.forEach(j=>j.scale.y=1+.21*Math.sin(17*u)+1.58*leave);

      // Fan out three copies, snap them together and pull one task from the tray.
      const fan=smooth(.79,1.19,t);
      const merge=smooth(1.18,1.52,t);
      const drop=during(t,1.48,1.76,1.79,2.12);
      const entry=during(t,.82,1.23,1.89,2.18);
      size(tray,1.47*entry);
      tray.position.set(0,-2.43+.63*entry-.19*compress,-.08);
      tray.rotation.set(.24,turn-.16+.13*merge,.025);
      alerts.forEach((paper,i)=>{
        const side=i-1;
        const fly=smooth(.01+i*.16,.26+i*.16,t);
        const rise=Math.sin(Math.PI*fly);
        let x=mix(-2.15,mix(1.85+side*1.49,side*2.66,fan),fly)*(1-merge);
        let y=mix(-.73,.28-.34*Math.abs(side)+fan*.54,fly)+1.27*rise;
        // Keep the middle copy in front until the other two tuck behind it.
        let z=2.72+.18*side-.62*Math.abs(side)-2.5*fan;
        let k=fly*(.94+.22*fan-.09*compress);
        let pitch=.12, yaw=.18*Math.sin(turn)+.13*side*(1-merge), roll=-.21*side*(1-merge)-.36*rise;
        if(paper===task) {
          x=mix(x,mix(-1.02-2.11*check,2.28,write),review);
          y=mix(y-1.65*drop-.92*review-.56*check,-.69,write)-.14*press;
          z=mix(mix(z,1.51,review),-.14,write);
          k*=(1+.34*review-.52*check-.18*write)*(1-smooth(4.25,4.33,t));
          pitch=-.09-.47*press+.25*check-1.48*flatten;
          roll=.09*review-.16*check-.03*press+.045*write;
        } else k*=1-smooth(1.44,1.56,t);
        paper.position.set(x*w,y,z);
        paper.rotation.set(pitch,yaw,roll);
        size(paper,k);
      });

      const stamped=smooth(2.36,2.42,t);
      size(seal,stamped*(1.05+.25*during(t,2.36,2.43,2.44,2.54)));
      const strike=during(t,2.13,2.365,2.42,2.7);
      task.localToWorld(hit.set(.48,-.77,.32));
      size(stamp,1.26*during(t,1.98,2.19,2.69,2.97));
      stamp.position.set(2.34*w,-.07+.23*Math.sin(6*u),1.74).lerp(hit,strike);
      stamp.rotation.set(.23+.71*strike,turn+.18*(1-strike),-.36+.22*strike);
      size(impact,compress+1.27*during(t,2.355,2.426,2.47,2.62));
      if(t<2) impact.position.set(0,.56,1.1);
      else impact.position.set(hit.x,hit.y,hit.z+.53);

      // Flip the calendar and draw the observed spend back into the target band.
      const plot=during(t,2.83,3.21,3.8,3.99);
      size(chart,plot);
      chart.position.set(1.61*w,-.29-1.9*smooth(3.8,3.99,t),0);
      chart.rotation.set(.09,-.12+.26*Math.sin(turn),.035);
      const sample=smooth(3.07,3.63,t)*(line.length-.02);
      line.forEach((piece,i)=>{
        piece.visible=i<sample;
        piece.scale.x=Math.min(1,Math.max(.001,sample-i));
      });
      const k=Math.floor(sample);
      scan.position.x=mix(points[k][0],points[k+1][0],sample-k);
      scan.visible=t<3.66;
      size(fixed,during(t,3.47,3.58,3.82,4.01));
      size(calendar,plot*.83);
      calendar.position.set(-3.09*w,1.87,0);
      calendar.rotation.set(.17,.24,-.13);
      leaf.rotation.x=-Math.PI*smooth(3.06,3.31,t);
      size(leaf,1-smooth(3.22,3.31,t));

      const save=during(t,3.9,4.1,4.8,5);
      size(drive,.91*save);
      drive.position.set(2.28*w,-.16+1.6*(1-save),0);
      drive.rotation.set(.25,turn-.1,-.025);
      layers.forEach(({disk,light},i)=>{
        disk.position.y=i*.8-1.84+(i>1 ? .4 : -.4)*open;
        disk.rotation.y=(i%2?1:-1)*.38*open;
        light.visible=t>4.22+i*.05;
      });
      crystal.position.y=1.84+.3*Math.sin(Math.PI*send);
      crystal.rotation.y=send*tau;
      size(crystal,1+.22*wave(send));
      signal.forEach((p,i)=>{
        const f=smooth(4.31+i*.021,4.69+i*.021,t);
        p.position.set(mix(2.14,-2.12,f)*w,1.58*(1-f)+1.12*Math.sin(Math.PI*f),2.51);
        p.rotation.z=i ? u*3+i : -.18*Math.sin(f*Math.PI);
        size(p,Math.sin(f*Math.PI)**.55*(i?1:1.48));
      });

      if(t<1) label('Set a daily cap?',pod.position.x,2.44,during(t,0,.12,.77,.95),'speech');
      else if(t<2) label('3 alerts, 1 task!',0,2.95,during(t,1,1.12,1.82,2));
      else if(t<3) label('Approved!',-1.02*w,2.88,during(t,2.37,2.49,2.77,2.97));
      else if(t<4) label('Back in range!',1.61*w,2.32,during(t,3.39,3.5,3.82,3.97));
      else if(t<4.62) label('Saved!',2.28*w,-3.04,during(t,4.18,4.26,4.56,4.62));
      else label('I remember!',pod.position.x,2.36,during(t,4.62,4.71,4.91,5),'speech');
    };
  }

  function channels() {
    // One token moves from video to search. The three lights on each cabinet
    // show the allocation, so the viewer can keep track of the same budget.
    const cyan=0x24ceff, coral=0xff5144;
    function face(g,color,x,y,z,r,h,lit=false) {
      const disc=tube(g,color,x,y,z,r,h,r,lit);
      disc.rotation.x=Math.PI/2;
      return disc;
    }
    function token() {
      const coin=group(root);
      face(coin,ink,0,0,-.025,.654,.21,true);
      face(coin,gold,0,0,.051,.6,.145);
      face(coin,c,0,0,.12,.54,.06,true);
      const rim=hoop(coin,ivory,.51,0,.033);
      rim.rotation.x=0;
      rim.position.z=.16;
      // Embossed dollar sign, legible even at phone size.
      const dollar=[[.21,.24],[-.14,.24],[-.21,.15],[-.18,.06],[.18,-.06],[.21,-.15],[.14,-.24],[-.21,-.24]];
      dollar.slice(1).forEach(([x,y],i)=>stroke(coin,ink,...dollar[i],x,y,.18,.096));
      box(coin,ink,0,0,.18,.085,.76,.075,true);
      return coin;
    }
    function gauge(color) {
      const clock=group(root);
      box(clock,steel,0,-1.11,-.44,.69,1.16,.57);
      face(clock,ink,0,0,0,1.55,.49);
      face(clock,ivory,0,0,.27,1.46,.17);
      face(clock,glass,0,0,.36,1.29,.12,true);
      for(let i=-4;i<=4;i++){
        const tick=group(clock,0,0,.45);
        tick.rotation.z=i*.36;
        box(tick,ivory,0,1.11,0,.06,i%2 ? .14 : .24,.06,true);
      }
      const arc=mesh(clock,new T.TorusGeometry(.91,.11,6,24,1.35),color,0,0,.49,true);
      const hand=group(clock,0,0,.61);
      box(hand,yellow,0,.47,0,.12,1.21,.09,true);
      face(clock,ink,0,0,.66,.28,.15,true);
      face(clock,ivory,0,0,.75,.16,.08,true);
      box(clock,color,0,-.72,.48,.89,.15,.07,true);
      return {clock,arc,hand};
    }
    const machines=[cyan,coral].map((color,i)=>{
      const body=group(root);
      box(body,color,0,-.06,0,2.57,2.22,1.65);
      box(body,ivory,0,.06,.82,2.36,1.9,.28);
      box(body,ink,0,.21,.98,2.03,1.34,.13);
      box(body,steel,0,-1.21,0,2.84,.24,1.81);
      for(const side of [-1,1]) {
        box(body,ink,side*.87,-1.38,0,.51,.16,1.39);
        for(let j=0;j<3;j++) box(body,ink,side*1.294,.44-j*.24,-.15,.03,.09,.84,true);
      }
      box(body,ink,0,1.09,0,2.03,.16,.75);
      box(body,gold,0,1.17,0,1.77,.09,.52);
      box(body,ink,0,1.23,0,1.47,.055,.27,true);
      if(i===0) {
        const lens=hoop(body,color,.37,0,.093);
        lens.position.set(-.12,.34,1.12);
        lens.rotation.x=0;
        stroke(body,color,.13,.08,.56,-.32,1.12,.19);
        stroke(body,ivory,-.32,.42,-.21,.56,1.21,.076);
      } else {
        box(body,color,0,.22,1.08,1.49,.96,.08,true);
        const play=mesh(body,new T.CylinderGeometry(.47,.47,.08,3),ivory,0,.22,1.17,true);
        play.rotation.set(Math.PI/2,Math.PI/2,0);
      }
      box(body,glass,0,-.68,.98,1.9,.26,.07,true);
      const lights=list(3,j=>box(body,yellow,(j-1)*.59,-.68,1.04,.47,.145,.064,true));
      const burst=group(root);
      for(let j=-2;j<=2;j++){
        const ray=group(burst);
        ray.rotation.z=j*.65;
        box(ray,j%2?ivory:yellow,0,1,0,.105,.59,.1,true);
      }
      return {body,lights,burst,coin:token(),...gauge(color)};
    });

    // Each weekly sheet passes through the rollers. The two colored profiles
    // are illustrative distributions for the same channels as the dials.
    const press=group(root);
    box(press,steel,0,0,0,2.66,2.68,1.45);
    box(press,c,0,0,.7,2.48,2.46,.25);
    box(press,ink,0,1.37,0,2.33,.17,.76);
    for(const x of [-.37,.37]) {
      const roller=tube(press,ivory,0,1.45,x,.17,2.43);
      roller.rotation.z=Math.PI/2;
    }
    const wheel=group(press,0,0,.97);
    face(wheel,ink,0,0,0,.87,.21);
    for(let i=0;i<10;i++){
      const spoke=group(wheel);
      spoke.rotation.z=i*tau/10;
      box(spoke,ink,0,.93,0,.32,.32,.2,true);
    }
    face(wheel,steel,0,0,.12,.72,.12);
    face(wheel,ivory,0,0,.21,.29,.09,true);
    face(wheel,c,0,.51,.23,.105,.08,true);
    const paper=group(press);
    box(paper,ivory,0,0,0,2,2.15,.08);
    box(paper,coral,0,.82,.07,1.97,.34,.05,true);
    for(let i=0;i<7;i++){
      const h=.34+.18*((i*3)%7);
      box(paper,i%2?coral:cyan,(i-3)*.24,-.88+h/2,.07,.16,h,.04,true);
    }

    const display=group(root);
    box(display,ivory,0,0,0,6.13,3.95,.69);
    box(display,ink,0,0,.36,5.86,3.69,.14);
    box(display,glass,0,0,.46,5.54,3.36,.09,true);
    for(const y of [-1.19,-.42,.35,1.12]) box(display,steel,0,y,.55,5.22,.041,.05,true);
    const profiles=[cyan,coral].map(color=>{
      const plot=group(display,0,-1.14,.64);
      const density=x=>2.38*Math.exp(-x*x*1.91);
      for(let i=0;i<15;i++){
        const x=(i-7)*.21, h=density(x);
        box(plot,color,x,h/2,0,.147,h,.072,true);
      }
      for(let i=-8;i<8;i++){
        const x=i*.21;
        stroke(plot,ivory,x,density(x)+.03,x+.21,density(x+.21)+.03,.1,.066);
      }
      return plot;
    });
    const sweeper=box(display,yellow,0,0,.89,.073,3.06,.08,true);
    const cable=group(root);
    box(cable,ink,0,0,0,1,.5,.37,true);
    const packets=list(4,i=>box(cable,i%2 ? coral : cyan,0,0,.22,.14,.16,.07,true));

    // Show two scenarios on one scale. A dotted path keeps the original
    // forecast visible as the new one and its range branch away from it.
    const forecast=group(display,0,0,-.36);
    forecast.rotation.x=Math.PI;
    forecast.scale.set(.778,1.5,1);
    box(forecast,ink,0,0,0,7.48,2.46,.13);
    box(forecast,glass,0,0,.11,7.16,2.24,.08,true);
    const tail=list(3,i=>box(root,i===1?ivory:yellow,0,0,0,.62-.077*i,.075,.075,true));
    const history=[[-3.27,-.69],[-2.73,-.32],[-2.14,-.55],[-1.59,-.13],[-1.05,-.27]];
    history.slice(1).forEach(([x,y],i)=>stroke(forecast,ivory,...history[i],x,y,.26,.12));
    for(let j=0;j<10;j++) box(forecast,ivory,-.82+j*.43,-.27,.38,.24,.063,.05,true);
    const prediction=group(forecast,-1.05,-.27,0);
    const band=new T.BufferGeometry();
    band.setAttribute('position',new T.Float32BufferAttribute([
      0,-.04,0, 4.32,-.44,0, 4.32,.44,0, 0,.04,0
    ],3));
    band.setIndex([0,1,2,0,2,3]);
    mesh(prediction,band,0x146562,0,0,.23,true);
    box(prediction,mint,2.16,0,.33,4.32,.107,.06,true);
    const tip=group(forecast,3.27,0,.42);
    face(tip,ink,0,0,0,.22,.1,true);
    face(tip,mint,0,0,.07,.143,.08,true);
    face(forecast,yellow,-1.05,-.27,.42,.157,.08,true);

    return (t,turn,w)=>{
      const u=t*tau/4;
      const prior=during(t,.83,1.2,1.78,1.96);
      const fit=during(t,1.91,2.16,2.81,3.06);
      const flip=smooth(2.79,3.14,t);
      const reset=smooth(3.83,4,t);
      const dock=during(t,.8,1.22,3.83,4);
      const shift=smooth(3.16,3.72,t);
      const change=smooth(3.26,3.62,t);
      const tilt=Math.sin(turn);
      const gap=(2.29+.36*flip*(1-reset))*w;

      machines.forEach(({body,lights,burst,coin,clock,arc,hand},i)=>{
        const side=i*2-1;
        const run=t-.035*i;
        const load=during(run,.29,.35,.36,.47)+during(run,.78,.84,.85,.98);
        const landed=i===0 ? during(t,3.65,3.71,3.73,3.86) : 0;
        const kick=load+landed;
        size(body,(1.15-.32*dock)*(1-fit));
        body.position.set(side*gap,-.99-.89*dock-.15*kick+.085*Math.sin(4*u+i)-.44*fit,0);
        body.rotation.set(.23-.1*dock+.075*kick,turn-side*(.33-.17*dock),side*(.039+.062*kick));
        const spent=Number(run>.31)+Number(run>.8);
        const count=i===0 ? spent+Number(t>3.67) : spent-Number(t>3.22);
        lights.forEach((light,j)=>size(light,j<count ? 1-reset : 0));
        const slotY=body.position.y+1.26*body.scale.y;
        size(burst,kick);
        burst.position.set(body.position.x,slotY,1.62);

        if(t<2 || t>=3.86) {
          const drop=(run<.43 ? smooth(.04,.34,run) : smooth(.53,.83,run))*(1-reset);
          const appear=run<.43 ? 1 : smooth(.43,.52,run);
          size(coin,t<2 ? appear*(1-smooth(.79,1,drop)) : smooth(3.86,4,t));
          coin.position.set(body.position.x,mix(2.01,slotY,drop*drop),0);
          coin.rotation.set(.06,turn+.47*Math.sin(drop*Math.PI),side*(.19-.54*drop));
        } else {
          // Lift a single dollar out of video and carry it over to search.
          size(coin,i===1 ? .87*during(t,3.16,3.29,3.63,3.72) : 0);
          coin.position.set(gap*(1-2*shift),-.91+.53*Math.sin(Math.PI*shift),1.86);
          coin.rotation.set(.03,turn+.33*Math.sin(shift*tau),.32-.64*shift);
        }

        size(clock,1.06*prior);
        clock.position.set(side*2.3*w,-.68+1.52*prior,-.33);
        clock.rotation.set(.08,-side*.14+.36*tilt,side*.038);
        const tune=smooth(1.08+i*.09,1.53+i*.09,t);
        const angle=mix(1.55,side*.53,tune);
        arc.rotation.z=Math.PI/2-.675+angle;
        hand.rotation.z=angle+.19*Math.sin(3*Math.PI*tune);
      });

      size(press,fit);
      press.position.set(-3.16*w,-.55+1.59*(1-fit),0);
      press.rotation.set(.22,turn+.29,-.055);
      const feed=smooth(2.26,2.79,t);
      paper.position.y=2.43-1.99*feed*feed;
      wheel.rotation.z=-tau*feed;
      size(cable,during(t,2.11,2.23,2.74,2.83));
      cable.position.set(-1.65*w,-.31,-1.33);
      cable.scale.x*=4.73*w-3.5;
      packets.forEach((p,i)=>p.position.x=(t*1.84+i/4)%1-.5);

      // Flip the display over to reveal a what-if scenario on the back.
      const screen=during(t,1.91,2.16,3.83,4);
      size(display,screen);
      display.scale.x*=1+.31*flip;
      display.scale.y*=1-.37*flip;
      display.position.set(1.57*w*(1-flip),mix(-.03,1.42,flip)+.8*(1-screen),-.68);
      display.rotation.set(.08+Math.PI*flip,-.14*(1-flip)+.32*tilt,.04-.01*flip);
      const sweep=smooth(2.13,2.73,t);
      sweeper.position.x=mix(-2.61,2.61,sweep);
      sweeper.visible=t<2.78;
      profiles.forEach((plot,i)=>{
        const side=1-2*i;
        const learn=smooth(2.22-i*.11,2.71-i*.09,t);
        plot.visible=flip<.65;
        plot.position.x=side*(1.05+.32*learn);
        plot.scale.set(.86-(i ? .24 : .33)*learn,.55+(i ? .27 : .42)*learn,1);
      });

      forecast.visible=flip>.35;
      const lift=.86*change;
      prediction.rotation.z=Math.atan2(lift,4.32);
      prediction.scale.x=Math.hypot(4.32,lift)/4.32;
      tip.position.y=-.27+lift;
      tail.forEach((dash,i)=>{
        dash.position.copy(machines[1].coin.position);
        dash.position.x+=.91+.21*(i%2);
        dash.position.y+=(1-i)*.21;
        size(dash,during(t,3.25,3.4,3.57,3.68));
      });

      if(t<1) label('Search + video',0,3.07,during(t,0,.12,.8,.98));
      else if(t<2) label('Starting ranges',0,3.07,during(t,1,1.18,1.8,2));
      else if(t<3) label('New week, new data!',1.46*w,2.79,during(t,2,2.16,2.79,3));
      else label('Same budget!',0,3.18,during(t,3,3.15,3.82,4));
    };
  }

  // Shared 5×7 type on newsprint, tickets and instruments. Each word is one mesh.
  const alphabet={
    '¡':[4,0,4,4,4,14,14], '!':[14,14,4,4,4,0,4], '+':[0,4,4,31,4,4,0],
    '0':[14,17,17,17,17,17,14], '1':[4,12,4,4,4,4,14], '2':[14,17,1,2,4,8,31],
    '3':[30,1,1,14,1,1,30], '5':[31,16,16,30,1,1,30], '%':[25,26,2,4,8,11,19],
    '-':[0,0,0,31,0,0,0], ' ':[0,0,0,0,0,0,0],
    A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30],
    C:[15,16,16,16,16,16,15], D:[30,17,17,17,17,17,30],
    E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16],
    G:[15,16,16,23,17,17,15], H:[17,17,17,31,17,17,17],
    I:[31,4,4,4,4,4,31], J:[7,2,2,2,2,18,12], K:[17,18,20,24,20,18,17],
    L:[16,16,16,16,16,16,31], M:[17,27,21,21,17,17,17],
    N:[17,25,25,21,19,19,17], O:[14,17,17,17,17,17,14],
    P:[30,17,17,30,16,16,16], Q:[14,17,17,17,21,18,13], R:[30,17,17,30,20,18,17],
    S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4],
    U:[17,17,17,17,17,17,14], W:[17,17,17,21,21,21,10], Y:[17,17,10,4,4,4,4]
  };
  // Arabic, Persian and Urdu headlines, 64 cells wide with 16 hex digits a row.
  // They are drawn here because joined letters can't be spaced one at a time.
  const headlines={
    // Arabic: fashion
    fashion:'000000000000000e000008000000001e00001800000000200000380000078033000038000007c03f000038000007c018'+
      '000038000003c00100003800000080030000380000000007000038000000000707e03800080000070fe038001c000007'+
      '1fc038001c0000073fc038003e001007600038003e003807600038001e003c07e00038001f007e07fcf838000f003e07'+
      'fff83c000f001e077ff03fffff000e073f803fffff000e077c003fffff00060770003fffff000607e0001fffff000e06'+
      '8000000000000e040000000000001e000000000000003c000000000001007c000000000631c0fc000000000ffcfff800'+
      '0000000f787ff00000000002103fe00000000000001fc00000000000000f8000',
    // Persian: clothing
    clothing:'0000000018000000000018001c0000000002180008000000000e180012000000007c18003f00000001e0180019000000'+
      '03c018000000300003e018000000780401f018000040f80e0038181818c0fc0e801e181010c19c07c007181010c18c07'+
      'ffff1ffff8c1efffffff1fffffc1ffff7ffe1fffffc1ffff3ffe1f8f87c03ffe0000000000000c000000000000001c4c'+
      '00000000002078ec00000000001ff84400000000000ff018000000000007c01c0000000000000008',
    // Urdu: fashion
    fashionUrdu:'000000008000003000000000e000003c00000000e0000038018000004000000801e000011800000003e00003dc000000'+
      '01c00001cc00003c000000008000007c000000000000006e000000000000c086000000000100e187000202008301e1e3'+
      '000706018700e1fb200f06018700f0ff400706018300703f40070e038300701fc003ffffffffffff8003ffffffffffff'+
      '8003ffffffffffff8003f3f83ffffffec003000000000000c00f000000000000e07e000000000000fffc0000000cc000'+
      '7ff80000001fe0007fe00000000ce0001f00000000004000',
    // Arabic: technology
    tech:'02000000000000007700000300660000ff800003c07f011073000007803203b800000001800007fc0040000000000198'+
      '00c000000003000000c00000000f800000c00000000fc00003c002001019c0040fc003003830e00c184007003830e01e'+
      '30400780783c601e204007803c3f601e784003801c3fe00f7fc003801c0fe00f7fe003c01c03e0077f7fffffffffffff'+
      '1e7fffffffffffff003fffffffffffff003fffffffffffff000000000000000000000000000000000000000000000000'+
      '00004400000000000000e600000000000000ff000000000000006600000000000000000000000000',
    // Persian: technology
    techPersian:'0000000000000008000000000020e01c000000000060e00c00000000006040000000000000600008000000002060001c'+
      '000700007060003e001f0000f860082700390000fc601c63006001819c601c7b40c001c18c600c7f40c001c1ec600c1f'+
      '00f800c1fc7fffff80fe00c1fc7fffff803e00403c7fffffc00e00c00c3ffffce01c00c018000000f9f801c038000000'+
      '7ff0c780700000003fc07f3ff00000001e003f1fe000000000001c07c00000000000000000000000',
    // Urdu: news
    newsUrdu:'000000000000060000000000000007800000000000000700000000000000030000000000000000000000000000000000'+
      '0000040000200e000000060000303f8000080e0000703fc000180700803801f0401c0701c03800f8401c0301c018007e'+
      '800fff01ffffffff800fff00ffffffff800fff007fffffff800fff007fffffffc00c000060000000c0780000c0000000'+
      'fff86481c1800000ffe07eff81c000007f80667f81c000000c00003f004000000000000c00000000'
  };
  function headline(g,word,color,x,y,z,width) {
    const vertices=[], rows=headlines[word].match(/.{16}/g);
    rows.forEach((row,j)=>{
      const bits=[...row].map(d=>parseInt(d,16).toString(2).padStart(4,'0')).join('');
      const v=rows.length/2-j, b=v-1.04;
      for(const run of bits.matchAll(/1+/g)) {
        const a=run.index-32, u=a+run[0].length;
        vertices.push(a,b,0,u,b,0,u,v,0, a,b,0,u,v,0,a,v,0);
      }
    });
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    const type=mesh(g,geo,color,x,y,z,true);
    type.scale.set(width/64,width/64,1);
    return type;
  }
  function letters(g,text,color,x,y,z,width,height) {
    const vertices=[];
    for(let i=0;i<text.length;i++) {
      alphabet[text[i]].forEach((row,j)=>{
        for(let k=0;k<5;k++){
          if(!(row & (16>>k))) continue;
          const a=i*6+k-(text.length*6-1)/2-.1, b=2.4-j;
          const u=a+1.2, v=b+1.2;
          vertices.push(a,b,0,u,b,0,u,v,0, a,b,0,u,v,0,a,v,0);
        }
      });
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    const type=mesh(g,geo,color,x,y,z,true);
    type.scale.set(width/(text.length*6-1),height/7,1);
    return type;
  }

  function newsroom() {
    // The dress in the photo leaves the page, lands on the rail and ends up
    // beside its category. The origin sits at its middle for the spins.
    const hook=1.22;
    const dress=group(root), pink=0xff4f9a, plum=0xb52a72;
    mesh(dress,new T.TorusGeometry(.13,.035,6,14,Math.PI*1.35),gold,0,hook-.13,0,true).rotation.z=-.5;
    stroke(dress,gold,0,hook-.26,0,.87,0,.07);
    for(const side of [-1,1]) {
      stroke(dress,gold,0,.9,side*.5,.72,0,.085);
      shell(dress,pink,side*.45,.52,0,side>0
        ? [[-.16,-.14],[.24,-.19],[.3,.02],[.04,.24],[-.16,.24]]
        : [[-.24,-.19],[.16,-.14],[.16,.24],[-.04,.24],[-.3,.02]],.3);
    }
    shell(dress,pink,0,0,0,[[-.36,.06],[.36,.06],[.47,.72],[.2,.78],[0,.58],[-.2,.78],[-.47,.72]],.34);
    shell(dress,pink,0,0,0,[[-.92,-1.12],[.92,-1.12],[.36,.02],[-.36,.02]],.44);
    for(const x of [-1,0,1]) stroke(dress,plum,x*.17,-.1,x*.52,-1,.235,.055);
    box(dress,yellow,0,.03,.02,.8,.15,.5,true);
    box(dress,ivory,0,-1.08,.02,1.84,.1,.48,true);
    batch(dress);

    // The knot of ribbons from the encounter comes undone into newsprint.
    const tangle=group(root);
    [c,ice,yellow,red,0xa680ff].forEach((color,i)=>{
      const N=120, own=i*1.256, tilt=own*.62;
      const at=j=>{
        const a=j/N*tau*2+own*.4, b=j/N*tau*3+own, r=1.55+.5*Math.cos(b), x=r*Math.cos(a), y=.95*Math.sin(b);
        return [x*Math.cos(tilt)-y*Math.sin(tilt),x*Math.sin(tilt)+y*Math.cos(tilt),r*Math.sin(a)];
      };
      // A thin strap lying flat against the ball: outer corners, then inner.
      const strap=(j,half,top)=>{
        const p=at(j), q=at(j+.1), t=q.map((v,n)=>v-p[n]);
        const across=[p[1]*t[2]-p[2]*t[1],p[2]*t[0]-p[0]*t[2],p[0]*t[1]-p[1]*t[0]], l=Math.hypot(...across);
        return [[1,top],[-1,top],[-1,top-.02],[1,top-.02]].map(([side,depth])=>p.map((v,n)=>v*depth+across[n]/l*side*half));
      };
      for(const [shade,half,top] of [[ink,.3,.985],[color,.23,1]]){
        const vertices=[];
        for(let j=0;j<N;j++){
          const p=strap(j,half,top), q=strap(j+1,half,top);
          for(let k=0;k<4;k++){
            const n=(k+1)%4;
            vertices.push(...p[k],...p[n],...q[n],...p[k],...q[n],...q[k]);
          }
        }
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        geo.computeVertexNormals();
        mesh(tangle,geo,shade,0,0,0,true);
      }
    });
    const extras=[[red,'techPersian'],[ice,'newsUrdu'],[yellow,'tech'],[0xa680ff]].map(([color,word])=>{
      const sheet=memo(root,color);
      box(sheet,color,0,.42,.1,1.58,.96,.06,true);
      if(word) headline(sheet,word,ink,0,.42,.15,1.34);
      else letters(sheet,'NEWS',ink,0,.42,.15,1.3,.5);
      return sheet;
    });
    const paper=group(root);
    box(paper,ivory,.09,-.09,-.11,3.87,4.72,.11).rotation.z=-.046;
    box(paper,ivory,0,0,0,3.92,4.8,.16);
    box(paper,ink,0,2.12,.12,3.54,.095,.06,true);
    box(paper,red,0,1.23,.13,3.54,1.26,.07,true);
    headline(paper,'fashion',ivory,0,1.23,.18,2.16);
    box(paper,ice,-.92,.06,.13,1.7,.84,.07,true);
    headline(paper,'clothing',ink,-.92,.06,.18,1.4);
    box(paper,yellow,.92,.06,.13,1.7,.84,.07,true);
    headline(paper,'fashionUrdu',ink,.92,.06,.18,1.4);
    box(paper,0x33246e,-.72,-1.32,.13,2.08,1.6,.07,true);
    for(const x of [-1.43,-.76,-.09]) box(paper,0x49369a,x,-1.32,.18,.31,1.58,.04,true);
    for(let i=0;i<5;i++) box(paper,steel,1.11,-.62-i*.33,.12,i===4 ? .85 : 1.25,.145,.05,true);

    const cursor=group(root);
    const pointer=new T.BufferGeometry();
    pointer.setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,-1.5,0,.43,-1.1,0,1.19,-1.06,0],3));
    pointer.setIndex([0,1,2,0,2,3]);
    for(const color of [ink,ivory]) {
      const arrow=group(cursor);
      mesh(arrow,pointer,color,0,0,0,true);
      stroke(arrow,color,.46,-.95,.87,-1.74,.01,.36);
      if(color===ivory) {
        arrow.position.set(.083,-.23,.075);
        arrow.scale.set(.73,.8,1);
      }
    }
    const click=group(root);
    for(let j=0;j<7;j++){
      const flash=group(click);
      flash.rotation.z=-1.14+j*.78;
      box(flash,yellow,0,.92,0,.105,.55,.07,true);
    }

    const scanner=group(paper,0,0,.35);
    box(scanner,ink,0,0,0,4.06,.18,.11,true);
    box(scanner,c,0,0,.08,4.06,.085,.08,true);
    for(const x of [-2,2]) box(scanner,gold,x,0,.11,.31,.39,.34);
    function ticket(color,word) {
      const tile=group(root);
      box(tile,ink,0,0,0,3.43,1.56,.27);
      box(tile,color,0,0,.14,3.24,1.37,.13,true);
      if(word in headlines) headline(tile,word,ink,0,0,.23,2.16);
      else letters(tile,word,ink,0,0,.23,2.94,.64);
      return tile;
    }
    const detected=[['AR','fashion',red],['FA','clothing',ice],['UR','fashionUrdu',yellow]].map(([code,word,color],i)=>{
      const tile=ticket(color,word);
      const tag=group(i?tile:root,-2.36,0);
      box(tag,ink,0,0,0,1.46,1.07,.23);
      box(tag,color,0,0,.14,1.27,.89,.08,true);
      letters(tag,code,ink,0,0,.21,.96,.55);
      return {tile,tag};
    });
    const result=ticket(c,'FASHION');

    // Only the Arabic ticket docks with the local translation model.
    const chip=group(root);
    for(let i=0;i<4;i++){
      const edge=group(chip);
      edge.rotation.z=i*Math.PI/2;
      for(let j=-2;j<=2;j++) box(edge,gold,j*.44,1.46,0,.21,.58,.19);
    }
    box(chip,ink,0,0,0,2.75,2.75,.68);
    box(chip,steel,0,0,.36,2.48,2.48,.18);
    box(chip,glass,0,0,.48,2.22,2.22,.13,true);
    letters(chip,'CPU',ivory,0,-.25,.58,1.72,.6);
    const lamps=list(5,i=>box(chip,c,(i-2)*.36,-.84,.62,.23,.13,.08,true));
    const paths=[red,c].map(color=>{
      const wire=group(root);
      box(wire,ink,0,0,0,1,.31,.14,true);
      box(wire,ink,.5,.38,0,.16,1.04,.13,true);
      const bits=list(3,()=>box(wire,color,0,0,.13,.101,.15,.09,true));
      return {wire,bits};
    });

    // A boutique rail. Its hangers share one swing when the dress lands.
    const shop=group(root), rail=1.42;
    box(shop,ink,0,-1.73,.06,4.59,.3,2.1);
    box(shop,0x4a2f9c,0,-1.56,.06,4.5,.15,2);
    box(shop,c,0,-1.62,1.09,4.4,.07,.06,true);
    for(const side of [-1,1]) {
      tube(shop,steel,side*2.05,0,0,.09,3);
      tube(shop,ivory,side*2.05,-1.42,0,.21,.12);
      tube(shop,gold,side*2.05,1.55,0,.16,.17,.11,true);
    }
    tube(shop,ivory,0,rail,0,.07,4.1).rotation.z=Math.PI/2;
    const shirts=[[-1.52,mint],[1.52,yellow]].map(([x,color])=>{
      const shirt=group(shop,x,rail,0);
      mesh(shirt,new T.TorusGeometry(.12,.032,6,12,Math.PI*1.35),gold,0,-.05,0,true).rotation.z=-.5;
      stroke(shirt,gold,0,-.15,0,-.37,0,.06);
      shell(shirt,color,0,0,0,[[-.36,-1.62],[.36,-1.62],[.36,-.52],[.13,-.36],[-.13,-.36],[-.36,-.52]],.28);
      for(const side of [-1,1]) shell(shirt,color,side*.39,-.68,0,side>0
        ? [[-.1,-.2],[.17,-.26],[.2,-.02],[-.1,.23]]
        : [[-.17,-.26],[.1,-.2],[.1,.23],[-.2,-.02]],.25);
      box(shirt,ivory,0,-1.02,.16,.72,.13,.03,true);
      box(shirt,ink,0,-1.22,.16,.72,.07,.03,true);
      batch(shirt);
      return shirt;
    });
    const sign=group(shop,0,2.13,.1);
    box(sign,ink,0,0,0,3.86,.94,.17);
    letters(sign,'FASHION',c,0,0,.13,3.38,.57);
    const streaks=list(3,i=>box(root,i===1?ivory:yellow,0,0,0,1.33-(i%2)*.36,.114,.087,true));
    const cheer=list(12,i=>box(root,[gold,c,ice,ivory][i%4],0,0,0,.126,.34,.093,true));

    // The rail gives way to the publisher's report. A single new segment
    // lights in Fashion and the dress settles beside the matching row.
    const board=group(root);
    box(board,ink,0,0,0,8.58,5.06,.57);
    box(board,ivory,0,0,.29,8.34,4.83,.14);
    for(const side of [-1,1]){
      box(board,steel,side*4.34,0,0,.3,4.53,.76);
      box(board,c,side*4.34,0,.41,.17,3.79,.09,true);
    }
    const rows=['FASHION','TECH','NEWS'].map((name,i)=>{
      const row=group(board,0,(1-i)*1.53,.41);
      const color=[c,ice,yellow][i];
      box(row,glass,0,0,0,8.05,1.38,.14,true);
      letters(row,name,color,-1.45,0,.15,i ? 1.4 : 2.38,.53);
      const icon=group(row,-3.34,0,.23);
      if(i===2) {
        box(icon,ivory,0,0,0,.98,.98,.16);
        box(icon,red,0,.31,.1,.8,.18,.05,true);
        box(icon,ink,-.21,-.12,.1,.38,.44,.05,true);
        for(let j=0;j<3;j++) box(icon,steel,.23,.06-j*.18,.1,.35,.08,.05,true);
      } else if(i===1) {
        for(let j=-1;j<=1;j++){
          box(icon,ivory,0,j*.27,0,1.03,.11,.1,true);
          box(icon,ivory,j*.27,0,0,.11,1.03,.1,true);
        }
        box(icon,steel,0,0,.1,.81,.81,.23);
        box(icon,ice,0,0,.25,.52,.52,.1,true);
      }
      return list(7,j=>{
        const active=j<[6,5,3][i];
        const light=group(row,.1+.395*j,-.38,.14);
        box(light,active?color:steel,0,.38,0,.32,.76,.09,true);
        return light;
      });
    });
    const plus=group(board,3.39,1.53,.71);
    box(plus,c,0,0,0,1.06,1.12,.21,true);
    letters(plus,'+1',ink,0,0,.12,.87,.61);
    const added=box(board,c,2.47,1.53,.66,.32,.76,.12,true);

    const anchor=root.position.clone();
    return (t,turn,w)=>{
      const u=t*tau/5;
      const swivel=Math.sin(turn);
      const unfold=during(t,.075,.345,1.83,2.05);
      const detect=smooth(.82,1.23,t);
      const tap=during(t,.39,.56,.62,.81);
      const spread=during(t,.03,.48,.81,1.14);
      const knotted=1-during(t,.165,.36,4.74,4.98);

      size(tangle,knotted*1.05);
      tangle.position.set(0,.12+.2*Math.sin(5*u),2.9);
      tangle.rotation.set(.3,turn+t*1.6+4*(1-knotted),.2*Math.sin(u*3));
      extras.forEach((sheet,i)=>{
        const side=i<2 ? -1 : 1;
        const outer=i===0 || i===3;
        const f=spread*(outer?1:.71);
        size(sheet,(.58+.27*f)*spread);
        sheet.position.set(side*3.38*w*f,-.64+.93*(outer?0:1)+.25*Math.sin(u*7+i),-1.3+(outer?-.8:0));
        sheet.rotation.set(.17,side*.19+.31*swivel,-side*(.43*f+.09));
      });
      size(paper,unfold*(1+.13*tap-.07*detect));
      paper.position.set(-2.64*w*detect,-.12+.12*Math.cos(u*4),.11);
      paper.rotation.set(.13-1.38*(1-unfold),.15-.31*detect+.38*swivel,.095-.17*detect);
      const point=during(t,.22,.48,.74,.94);
      size(cursor,point*(1-.16*tap));
      cursor.position.set((2.79-1.36*point+.07*tap)*w,-1.23+1.10*point,2.1);
      cursor.rotation.z=.052+.17*tap;
      size(click,during(t,.49,.56,.62,.75));
      click.position.copy(cursor.position);

      const scan=smooth(1.05,1.78,t);
      size(scanner,during(t,.93,1.09,1.65,1.83));
      scanner.position.y=2-3.91*scan;
      paper.localToWorld(anchor.set(-.72,-1.32,.4));
      dress.position.copy(anchor);
      size(dress,.62*paper.scale.x);
      dress.rotation.copy(paper.rotation);

      const route=smooth(1.8,2.16,t);
      const load=during(t,1.91,2.2,2.77,3.03);
      const dock=smooth(2.08,2.33,t);
      const translated=smooth(2.31,2.56,t);
      const match=smooth(2.79,3.15,t);
      detected.forEach(({tile},i)=>{
        const emerge=smooth(1.09+i*.14,1.34+i*.14,t);
        const hide=i ? smooth(1.77,2.04,t) : smooth(2.74,2.96,t);
        const travel=i ? 0 : route;
        tile.position.set(mix(-.52+2.96*emerge,-3.17,travel)*w,
          1.5-i*1.62-.47*travel+.86*Math.sin(Math.PI*travel)-i*.6*hide,1.21);
        tile.rotation.set(.135,-.14+.37*swivel+.25*travel,.057-.057*i-.13*Math.sin(Math.PI*travel));
        size(tile,emerge*(1-hide)*(.94-.05*travel));
      });
      size(chip,load);
      chip.position.set(0,-.15-.13*Math.sin(dock*Math.PI),0);
      chip.rotation.set(.19,turn-.17+.19*dock,-.08+.15*dock);
      // The AR tag releases from the headline and plugs into the CPU.
      const {tile,tag}=detected[0];
      const detach=smooth(1.72,1.93,t);
      tile.localToWorld(tag.position.set(-2.36,0,0));
      tag.position.lerp(anchor.set(0,-.31,2.34),detach);
      chip.localToWorld(anchor.set(0,.64,.75));
      tag.position.lerp(anchor,dock);
      tag.quaternion.copy(tile.quaternion).slerp(chip.quaternion,dock);
      const lifted=mix(tile.scale.x,1.22,detach);
      size(tag,mix(lifted,load,dock));
      lamps.forEach((light,i)=>size(light,smooth(2.18+.062*i,2.27+.062*i,t)));
      paths.forEach(({wire,bits},i)=>{
        const on=i ? during(t,2.24,2.47,2.74,2.91) : during(t,2.02,2.19,2.68,2.86);
        const side=i*2-1, end=3.17*w;
        wire.position.set(side*(end+.96)/2,.4*side,-.39);
        wire.scale.set(side*(end-.96)*on,-side*on,on);
        wire.visible=on>.001;
        bits.forEach((bit,j)=>bit.position.x=side*((j/3+2.8*t)%1-.5));
      });
      size(result,translated*(.89+.25*match)*(1-smooth(3.68,3.99,t)));
      result.position.set(mix(3.17*translated,-2.6,match)*w,
        mix(-1.07,1.17,match)+.74*Math.sin(match*Math.PI),1.29);
      result.rotation.set(.13,.16-.3*translated+.3*match+.36*swivel,.079);

      const play=during(t,2.94,3.25,3.85,4.16);
      const shot=Math.max(0,Math.min(1,(t-3.24)/.39));
      const impact=during(t,3.6,3.68,3.7,3.94);
      const since=Math.max(0,t-3.63);
      const swing=.34*Math.exp(-since*6)*Math.sin(since*26);
      size(shop,play);
      shop.position.set(2.22*w,-.48,0);
      shop.rotation.set(.16,turn-.3,.02);
      shirts.forEach((shirt,i)=>shirt.rotation.set(.35*swing,i?-.5:.5,.8*swing));
      size(sign,1+.11*impact);
      if(t>=2.9) {
        const lift=smooth(3.01,3.23,t), scale=lift*(1.02+.13*shot);
        size(dress,scale);
        dress.rotation.set(mix(.1,shop.rotation.x,shot),turn*(1-shot)+shop.rotation.y*shot-tau*smooth(0,1,shot),
          -.3*Math.sin(shot*Math.PI)+swing);
        // Hang from the hook, so the swing pivots on the rail.
        const pivot=dress.position.clone().set(0,hook*scale,0).applyQuaternion(dress.quaternion);
        shop.localToWorld(anchor.set(0,rail+.06,0)).sub(pivot);
        dress.position.set(-2.66*w,1.12-2.49*lift,1.44).lerp(anchor,shot);
        dress.position.y+=2.37*shot*(1-shot);
        dress.position.z+=3.44*shot*(1-shot);
      }
      streaks.forEach((dash,i)=>{
        dash.position.copy(dress.position);
        dash.position.x-=1.57-.13*Math.abs(i-1);
        dash.position.y+=(i-1)*.33;
        size(dash,during(t,3.26,3.4,3.56,3.66));
      });
      cheer.forEach((bit,i)=>{
        const f=smooth(3.61,4.02,t);
        const a=tau*i/cheer.length;
        bit.position.set(2.14*w+Math.cos(a)*2.47*f,-.41+Math.sin(a)*2.68*f+4.81*f*(1-f),1.79);
        bit.rotation.z=a+f*6;
        size(bit,Math.sin(f*Math.PI)**.63);
      });
      const report=during(t,3.94,4.28,4.72,4.96);
      const score=smooth(4.34,4.51,t);
      size(board,report);
      board.position.set(-1.12*(1-report),-.29-1.27*(1-report),-.18);
      board.rotation.set(.14,.14+.49*swivel,.036+.09*(1-report));
      if(t>3.85) {
        const transfer=smooth(3.85,4.34,t);
        board.localToWorld(anchor.set(-3.34,1.53,.93));
        dress.position.lerp(anchor,transfer);
        dress.position.y+=1.96*Math.sin(Math.PI*transfer);
        dress.position.z+=3.42*Math.sin(Math.PI*transfer);
        dress.rotation.y=mix(dress.rotation.y,board.rotation.y,transfer)+transfer*tau;
        size(dress,mix(1.15,.52*report,transfer)+.2*Math.sin(Math.PI*transfer));
      }
      rows.forEach((row,i)=>row.forEach((bar,j)=>{
        bar.scale.y=.02+.98*smooth(4.03+.028*j+.02*i,4.22+.028*j+.02*i,t);
      }));
      const pop=1+.12*during(t,4.42,4.53,4.55,4.72);
      size(added,score*pop);
      size(plus,score*pop);
      plus.rotation.x=(1-score)*Math.PI/2;
      if(t<1) label('5 languages',0,3.07,during(t,.32,.49,.82,1));
      else if(t<2) label('Mixed page!',1.95*w,2.82,during(t,1.03,1.2,1.8,2));
      else if(t<3) label('Arabic to English',0,3.03,during(t,2.12,2.34,2.75,2.96));
      else if(t<4) label('Keyword match!',0,2.93,during(t,3.09,3.26,3.78,4));
      else label('Visits by topic',0,3.04,during(t,4.09,4.23,4.75,4.93));
    };
  }

  // Extrude a convex profile for the train and the rounded instrument panels.
  function shell(g,color,x,y,z,outline,depth,lit=false) {
    const points=[], faces=[], n=outline.length;
    for(const side of [-1,1]) for(const [a,b] of outline) points.push(a,b,side*depth/2);
    for(let i=1;i<n-1;i++) faces.push(0,i+1,i,n,n+i,n+i+1);
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      faces.push(i,j,j+n,i,j+n,i+n);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    return mesh(g,geo,color,x,y,z,lit);
  }
  function panel(g,color,x,y,z,width,height,depth,r,lit=false) {
    const outline=[];
    for(let k=0;k<4;k++) for(let j=0;j<=3;j++){
      const a=(3*k+j)*Math.PI/6;
      outline.push([(k===0||k===3?1:-1)*(width/2-r)+r*Math.cos(a),
        (k<2?1:-1)*(height/2-r)+r*Math.sin(a)]);
    }
    return shell(g,color,x,y,z,outline,depth,lit);
  }

  function express() {
    function cart(g,x,y,z,k) {
      const icon=group(g,x,y,z);
      stroke(icon,ink,-.74,.51,-.46,.51,0,.137);
      stroke(icon,ink,-.5,.57,-.29,-.25,0,.142);
      shell(icon,ink,0,0,0,[[-.34,-.13],[.47,-.13],[.65,.36],[-.47,.36]],.096,true);
      stroke(icon,ink,-.35,-.23,.5,-.23,0,.138);
      for(const u of [-.2,.37]) tube(icon,ink,u,-.47,.02,.126,.11,.126,true).rotation.x=Math.PI/2;
      size(icon,k);
    }

    // A tap on the product page becomes a mint event ticket.
    const phone=group(root);
    panel(phone,ink,0,0,0,3.26,5.64,.45,.34);
    panel(phone,ivory,0,0,.19,3.1,5.49,.19,.29);
    panel(phone,glass,0,0,.3,2.89,5.28,.13,.24,true);
    panel(phone,ink,0,2.33,.4,.84,.17,.06,.084,true);
    box(phone,ivory,0,-2.38,.4,.71,.062,.06,true);
    for(let i=0;i<3;i++) box(phone,c,.88+i*.12,2.31+i*.033,.4,.074,.083+i*.066,.05,true);
    const stars=[[-1,1.65],[.96,1.29],[-.94,.01],[.85,-.74],[-.73,1.39]].map(([x,y],i)=>{
      const star=group(phone,x,y,.42);
      box(star,i%2?c:ivory,0,0,0,.071,.33,.04,true);
      box(star,i%2?c:ivory,0,0,0,.28,.071,.04,true);
      return star;
    });
    const rocket=group(phone);
    tube(rocket,ivory,0,0,0,.46,1.37,.43);
    tube(rocket,red,0,1.01,0,.43,.67,.068);
    tube(rocket,steel,0,-.78,0,.26,.26,.42);
    for(const side of [-1,1]) box(rocket,red,side*.48,-.49,0,.25,.81,.37).rotation.z=side*.4;
    tube(rocket,ink,0,.2,.43,.28,.18).rotation.x=Math.PI/2;
    tube(rocket,ice,0,.2,.54,.193,.07,.193,true).rotation.x=Math.PI/2;
    const flame=tube(rocket,gold,0,-1.21,0,.01,.67,.27,true);
    const button=group(phone,0,-1.62,.46);
    panel(button,c,0,0,0,2.33,.93,.18,.19,true);
    cart(button,-.37,.01,.17,.62);
    letters(button,'+',ink,.54,0,.18,.54,.61);

    const glove=group(root);
    panel(glove,ivory,.53,-1.65,0,1.62,1.43,.65,.29);
    panel(glove,ink,0,-.69,.04,.43,1.58,.48,.2);
    panel(glove,ivory,0,-.23,.09,.44,.74,.5,.21);
    panel(glove,ivory,0,-.97,.09,.44,.64,.5,.15);
    panel(glove,ivory,-.34,-1.69,-.01,.46,.97,.54,.21).rotation.z=.58;
    for(let i=0;i<3;i++) panel(glove,ivory,.44+i*.4,-1.17-i*.1,.27,.4,.78-i*.055,.49,.18);
    panel(glove,steel,.53,-2.37,0,1.76,.44,.86,.15);
    panel(glove,red,.53,-2.71,0,1.64,.34,.83,.11);
    box(glove,c,.59,-2.34,.45,.66,.117,.07,true);
    const flash=group(root);
    for(let i=0;i<9;i++){
      const ray=group(flash);
      ray.rotation.z=i*tau/9;
      box(ray,i%2?ivory:yellow,0,.97,0,.086,.54,.065,true);
    }

    const tickets=[c,yellow].map((color,i)=>{
      const ticket=group(root);
      panel(ticket,ink,0,0,0,3.05,1.73,.23,.23);
      panel(ticket,color,0,0,.13,2.83,1.49,.09,.16,true);
      for(let j=-2;j<=2;j++) box(ticket,ink,0,j*.29,.2,.052,.16,.04,true);
      if(i) {
        letters(ticket,'ADS',ink,-.7,0,.2,1.09,.53);
        for(let j=0;j<3;j++){
          const h=.39+.29*j;
          box(ticket,ink,.39+j*.31,h/2-.48,.21,.205,h,.056,true);
        }
      } else {
        cart(ticket,-.69,.02,.22,.79);
        letters(ticket,'+1',ink,.7,0,.22,1.04,.73);
      }
      return ticket;
    });
    const [event,ad]=tickets;

    // The train carries only the mobile event. Ad metrics travel on
    // the gold line above it, independently of the Kafka consumer.
    const train=group(root);
    const cab=[[-.33,-.76],[3.81,-.76],[4.16,-.45],[4.16,-.15],[3.36,.78],[3.01,.96],[-.33,.96]];
    shell(train,ivory,0,0,0,cab,1.56);
    shell(train,red,0,0,.02,[[2.94,-.76],[3.85,-.76],[4.22,-.42],[4.22,-.14],[3.62,.49],[2.94,.49]],1.62);
    shell(train,ink,0,0,.04,[[2.37,.07],[3.95,.07],[3.29,.79],[2.37,.79]],1.64);
    for(let i=0;i<2;i++) box(train,ice,2.76+i*.37,.43,.89,.135,.58,.056,true).rotation.z=-.39;
    panel(train,ink,1.03,.18,.81,2.52,1.04,.13,.11);
    letters(train,'KAFKA',ivory,1.03,.18,.89,2.12,.59);
    box(train,c,1.29,-.49,.84,3.24,.17,.08,true);
    box(train,yellow,4.17,-.26,0,.12,.19,1.5,true);
    box(train,ink,-.47,-.44,0,1.34,.29,.73);
    panel(train,steel,-2.21,-.58,0,3.32,.61,1.56,.12);
    box(train,ivory,-2.21,-.42,.78,3.27,.39,.11);
    box(train,c,-2.21,-.4,.85,2.96,.11,.044,true);
    for(const side of [-1,1]) box(train,gold,-2.21+side*1.47,-.1,.68,.22,.66,.21);
    const boosters=[-3.23,-1.18,.47,2.97].map(x=>{
      panel(train,ink,x,-.95,0,.97,.47,1.31,.13);
      return box(train,ice,x,-1.12,.02,.68,.15,1.42,true);
    });
    const bridge=group(root);
    box(bridge,ink,0,0,0,9.34,.31,1.22);
    const ties=list(10,()=>box(bridge,steel,0,.22,0,.38,.16,1.31));
    for(const z of [-.42,.42]) box(bridge,c,0,.34,z,9.44,.097,.16,true);
    const trails=list(5,i=>box(root,i%2?ice:ivory,0,0,0,i%2 ? 1.02 : 1.84,.069,.061,true));

    const horn=group(root);
    box(horn,ink,-.49,-.58,0,.41,1.18,.41).rotation.z=.29;
    panel(horn,ivory,-.69,0,0,1.07,.83,.88,.16);
    tube(horn,red,.29,0,0,.41,1.34,1.01).rotation.z=-Math.PI/2;
    tube(horn,ivory,1.03,0,0,1.07,.18).rotation.z=-Math.PI/2;
    tube(horn,glass,1.14,0,0,.84,.074,.84,true).rotation.z=-Math.PI/2;
    const feed=group(root);
    box(feed,ink,0,0,0,1,.41,.29,true);
    const dashes=list(11,()=>box(feed,yellow,0,0,.17,.049,.139,.067,true));

    // A station gate makes the sign-in step visible. The shackle actually
    // pivots on its left leg before the two doors can slide apart.
    const station=group(root);
    panel(station,ink,0,0,0,4.04,4.94,.9,.23);
    panel(station,glass,0,-.44,.44,3.86,3.77,.14,.16,true);
    panel(station,steel,0,-2.37,.18,4.34,.41,1.63,.1);
    panel(station,ivory,0,1.79,.44,4.13,1.04,.61,.13);
    panel(station,ink,0,1.79,.77,3.81,.79,.07,.086,true);
    letters(station,'DJANGO',c,0,1.79,.82,3.22,.56);
    const tunnel=list(3,i=>{
      const frame=group(station,0,-.46,.52);
      for(const side of [-1,1]) {
        box(frame,i===1?c:steel,side*1.47,0,0,.064,3.46,.015,true);
        box(frame,i===1?c:steel,0,side*1.72,0,2.95,.064,.015,true);
      }
      return frame;
    });
    const gates=[-1,1].map(side=>{
      // Stack the sliding panels behind the striped posts.
      const doors=list(3,j=>{
        const door=group(station,0,-.45,.59+j*.113);
        box(door,steel,0,0,0,.51,3.53,.092);
        if(j===0) box(door,ivory,-side*.18,0,.058,.11,3.51,.021,true);
        return door;
      });
      const post=group(station,side*1.76,-.46,.93);
      box(post,ink,0,0,0,.554,3.68,.14);
      box(post,ivory,0,-.14,.23,.41,3.21,.23);
      for(let j=0;j<4;j++) box(post,gold,0,-1.48+j*.39,.37,.39,.16,.08,true).rotation.z=side*.41;
      box(post,red,0,1.09,.39,.28,.63,.07,true);
      const lamp=box(post,c,0,1.09,.45,.3,.66,.06,true);
      return {doors,lamp};
    });
    const lock=group(station,0,-.93,1.39);
    const shackle=group(lock,-.64,.93,0);
    mesh(shackle,new T.TorusGeometry(.64,.15,8,20,Math.PI),ivory,.64,0,0);
    tube(shackle,ivory,0,-.47,0,.151,.96);
    tube(shackle,ivory,1.28,-.175,0,.151,.38);
    panel(lock,gold,0,0,0,2.18,1.57,.69,.21);
    panel(lock,yellow,0,0,.34,1.98,1.38,.09,.16,true);
    const hole=group(lock,0,0,.44);
    tube(hole,ink,0,.121,0,.262,.083,.262,true).rotation.x=Math.PI/2;
    box(hole,ink,0,-.17,0,.221,.45,.08,true);
    const ok=badge(lock,true);
    ok.position.z=.47;

    // Hinge at the back of the keyboard. The two arriving tickets become the
    // legend for the bars (cart events) and the line (ad spend).
    const laptop=group(root);
    const deck=group(laptop,0,-.22,1.98);
    deck.rotation.x=Math.PI/2;
    panel(deck,ink,0,0,0,8.07,4.16,.31,.24);
    panel(deck,ivory,0,0,-.134,7.94,4.05,.23,.23);
    panel(deck,steel,0,-.59,-.269,6.89,2.12,.07,.17,true);
    for(let row=0;row<3;row++) for(let k=-5;k<=5;k++){
      box(deck,ink,k*.606,-1.21+row*.622,-.336,.49,.41,.07,true);
    }
    panel(deck,steel,0,1.15,-.271,2.37,.96,.066,.12,true);
    box(deck,c,2.98,2.08,0,.67,.04,.091,true);
    const lid=group(laptop,0,.089,0);
    panel(lid,ink,0,2.12,0,7.95,4.39,.39,.24);
    panel(lid,ivory,0,2.12,.17,7.77,4.25,.16,.21);
    panel(lid,glass,0,2.12,.267,7.43,3.91,.068,.14,true);
    for(let i=0;i<3;i++) tube(lid,[red,yellow,c][i],-3.22+.32*i,3.71,.32,.102,.053,.102,true).rotation.x=Math.PI/2;
    box(lid,steel,.47,3.71,.32,5.37,.083,.044,true);
    for(let i=0;i<2;i++) panel(lid,ink,-2.05,2.66-i*1.51,.327,2.82,1.434,.05,.14,true);
    for(let i=0;i<4;i++) box(lid,steel,1.43,.58+i*.85,.325,3.93,.034,.037,true);
    const bars=[.73,1.19,.94,1.61,1.31,2.22].map((h,i)=>{
      const bar=group(lid,-.14+i*.63,.59,.39);
      box(bar,c,0,h/2,0,.388,h,.072,true);
      return bar;
    });
    const spend=[[-.39,1.48],[.46,2.26],[1.15,1.83],[1.93,2.79],[2.56,2.27],[3.14,3.09]];
    const trend=spend.slice(1).map(([x,y],i)=>{
      const [a,b]=spend[i];
      const segment=group(lid,a,b,.5);
      stroke(segment,ink,0,0,x-a,y-b,0,.24);
      stroke(segment,yellow,0,0,x-a,y-b,.094,.14);
      return segment;
    });
    const ping=group(lid,3.14,3.09,.64);
    tube(ping,ink,0,0,0,.256,.121,.256,true).rotation.x=Math.PI/2;
    tube(ping,yellow,0,0,.075,.16,.062,.16,true).rotation.x=Math.PI/2;

    const anchor=root.position.clone(), angles=root.rotation.clone(), orientation=root.quaternion.clone();

    return (t,turn,w)=>{
      const u=t*tau/4, tilt=Math.sin(turn);
      // The phone returns at the end of the loop in its opening pose.
      const shop=1-during(t,.82,1.09,3.8,4);
      const arrive=1-during(t,0,.26,3.79,4);
      const press=during(t,.24,.34,.385,.54);
      const tap=during(t,.01,.29,.64,.95);
      const burst=during(t,.31,.4,.48,.63);
      const track=smooth(.345,.657,t);
      size(phone,shop);
      phone.position.set((-1.99+1.89*arrive-.86*(1-shop))*w,-.11+.091*Math.sin(u*3),3*arrive);
      phone.rotation.set(.09,.29+.51*tilt,.109-.04*press);
      rocket.position.set(0,.46+.12*Math.sin(u*7)+.16*burst,.85);
      rocket.rotation.set(.05,-.22+.31*Math.sin(3*u),-.43+.11*burst);
      flame.scale.y=.76+.29*wave(t,11);
      stars.forEach((star,i)=>size(star,.55+.44*wave(t+i*.31,2)));
      button.position.z=.5-.107*press;
      size(button,1-.11*press);
      button.localToWorld(anchor.set(.34,.04,.46));
      size(glove,tap);
      glove.position.copy(anchor);
      glove.position.x+=(1-tap)*1.18+.22*(1-press);
      glove.position.y+=.54*(1-tap)+.13*(1-press);
      glove.position.z+=1.12*(1-press);
      glove.rotation.set(-.1,.23,1.05+.12*press);
      size(flash,burst*1.16);
      flash.position.copy(anchor);
      flash.position.z+=.3;
      event.position.set(mix(anchor.x,1.99*w,track),
        mix(anchor.y,.79,track)+1.14*Math.sin(Math.PI*track),2.87);
      event.rotation.set(.14,-.27+.32*tilt,.09-.53*Math.sin(Math.PI*track));

      // Catch the ticket in the train's moving cargo bay.
      const transit=during(t,.89,1.26,1.87,2.13);
      const board=smooth(.824,1.29,t);
      const ride=smooth(1.18,1.92,t);
      const depart=smooth(1.87,2.13,t);
      size(train,transit);
      train.position.set((mix(-1.66,.08,transit)+4.27*depart)*w+.52*(ride-.5),-1.33-.53*(1-transit)+.045*Math.sin(u*17),0);
      train.rotation.set(.17,.61*tilt-.28+.11*ride,.028+.035*ride);
      boosters.forEach((part,i)=>part.scale.y=1+.32*Math.sin(t*41+i));
      size(bridge,transit);
      bridge.position.set(0,-2.99,0);
      bridge.scale.x*=w;
      ties.forEach((tie,i)=>tie.position.x=8.95*(.5-(i/10+t*.73)%1));
      trails.forEach((line,i)=>{
        const f=(t*1.62+i*.21)%1;
        line.position.set(7.91*w*(.5-f),-2.14+.36*i,-1.27);
        size(line,transit*Math.sin(f*Math.PI));
      });

      train.localToWorld(anchor.set(-2.21,.48,.18));
      event.position.lerp(anchor,board);
      event.position.y+=1.17*Math.sin(Math.PI*board);
      event.position.z+=1.37*Math.sin(Math.PI*board);
      event.quaternion.slerp(train.quaternion,board);
      size(event,track*mix(1.19,.87,board));

      const importAds=during(t,1.126,1.37,1.74,2);
      size(horn,.91*importAds);
      horn.position.set(-3.37*w+.078*Math.sin(39*t),1.63,0);
      horn.rotation.set(.02,-.48+.47*tilt,.103+.073*Math.cos(29*t));
      size(feed,importAds);
      feed.position.set(.76*w,1.36,-.89);
      feed.scale.x*=6.93*w;
      dashes.forEach((dash,i)=>dash.position.x=(t*.93+i/11)%1-.5);
      const collect=smooth(1.18,1.72,t);
      size(ad,.864*smooth(1.19,1.43,t));
      ad.position.set(mix(-2.35,2.92,collect)*w,1.36+.15*Math.sin(collect*Math.PI),.84);
      ad.rotation.set(.11,-.22+.3*tilt,-.049+.27*Math.sin(collect*Math.PI));

      // Unload and bring both feeds to the gate as it unlocks.
      const stop=during(t,1.94,2.16,2.87,3.06);
      const unlock=smooth(2.13,2.4,t);
      const swing=smooth(2.34,2.55,t);
      const open=smooth(2.42,2.74,t);
      size(station,stop);
      station.position.set(0,-.38+.72*(1-stop),0);
      station.rotation.set(.136,-.065+.28*tilt,-.022);
      shackle.position.y=.93+.56*unlock;
      shackle.rotation.y=-.68*swing;
      size(hole,1-smooth(.14,.5,unlock));
      size(ok,1.076*smooth(.47,1,unlock));
      size(lock,1+.1*Math.sin(Math.PI*unlock)-smooth(2.55,2.77,t));
      tunnel.forEach((frame,i)=>size(frame,(1-(t*1.1+i/3)%1)*open));
      gates.forEach(({doors,lamp},i)=>{
        doors.forEach((door,j)=>{
          door.position.x=(i*2-1)*Math.min(1.76,.26+.51*j+1.5*open);
        });
        size(lamp,unlock);
      });
      const approach=smooth(1.72,2.14,t);
      tickets.forEach((ticket,i)=>{
        const side=i*2-1;
        const pass=smooth(2.59+i*.06,2.92+i*.06,t);
        ticket.position.lerp(anchor.set(side*3.46*w,-.18+side*.46*(1-approach),1.37),approach);
        ticket.position.y+=.59*Math.sin(approach*Math.PI);
        ticket.position.z+=1.96*Math.sin(approach*Math.PI);
        ticket.position.lerp(anchor.set(0,-.71-side*.707,.92),pass);
        ticket.position.z+=.89*Math.sin(pass*Math.PI);
        if(approach>0) {
          orientation.setFromEuler(angles.set(.08,-side*.19+.23*tilt,-side*.07*(1-pass)));
          ticket.quaternion.slerp(orientation,approach);
          size(ticket,mix(ticket.scale.x,.86-.155*pass,approach));
        }
      });

      // The landing points follow the screen as its hinge opens.
      const show=during(t,2.91,3.18,3.79,3.97);
      const hinge=during(t,2.98,3.23,3.79,3.97);
      const yaw=-.166+.31*tilt;
      size(laptop,.967*show);
      // Center the deck as it rotates so the front corners stay in frame.
      laptop.position.set(-1.91*Math.sin(yaw),-1.84+.34*(1-show)+.042*Math.sin(3*u),-.43-3*(1-hinge));
      laptop.rotation.set(.287,yaw,.016);
      lid.rotation.x=mix(1.44,-.197,hinge);
      if(t>3.06) {
        lid.getWorldQuaternion(orientation);
        tickets.forEach((ticket,i)=>{
          const dock=smooth(3.06+i*.031,3.26+i*.031,t);
          lid.localToWorld(anchor.set(-2.05,2.66-i*1.51,.51));
          ticket.position.lerp(anchor,dock);
          ticket.position.z+=1.82*Math.sin(dock*Math.PI);
          ticket.quaternion.slerp(orientation,dock);
          size(ticket,mix(.705,.81*laptop.scale.x,dock));
        });
      }
      bars.forEach((bar,i)=>bar.scale.y=.001+.999*smooth(3.22+i*.026,3.38+i*.026,t));
      trend.forEach((segment,i)=>{
        const progress=smooth(3.28+i*.043,3.336+i*.043,t);
        size(segment,progress);
      });
      size(ping,smooth(3.48,3.56,t)*(1+.18*Math.sin(36*t)));
      if(t<1) label('Add to cart!',1.99*w,2.83,during(t,0,.19,.78,.97),'speech');
      else if(t<2) label('Ad spend',1.09*w,2.93,during(t,1.1,1.33,1.76,1.95));
      else if(t<3) label('Access granted!',0,2.86,during(t,2.33,2.48,2.77,2.95));
      else label('One report',0,3.04,during(t,3,3.18,3.76,3.94));
    };
  }

  function disc(g,color,x,y,z,r,d,lit=false) {
    return tube(g,color,x,y,z,r,d,r,lit).rotateX(Math.PI/2);
  }
  // Combine static hardware by material once. Keep each moving assembly
  // (an arm, camera, row of rollers) in its own local coordinate system.
  function batch(g) {
    g.updateMatrixWorld(true);
    const batches=new Map(), local=g.matrixWorld.clone().invert();
    const point=g.position.clone();
    g.traverse(obj=>{
      if(!obj.geometry) return;
      const {material,geometry}=obj;
      if(!batches.has(material)) batches.set(material,{points:[],indices:[]});
      const {points,indices}=batches.get(material);
      const offset=points.length/3;
      const matrix=local.clone().multiply(obj.matrixWorld);
      const vertices=geometry.attributes.position;
      for(let i=0;i<vertices.count;i++){
        point.fromBufferAttribute(vertices,i).applyMatrix4(matrix);
        points.push(point.x,point.y,point.z);
      }
      const index=geometry.index;
      for(let i=0;i<(index?.count??vertices.count);i++) indices.push(offset+(index?index.getX(i):i));
    });
    g.clear();
    batches.forEach(({points,indices},material)=>{
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
      geo.setIndex(indices);
      if(material.isMeshStandardMaterial) geo.computeVertexNormals();
      g.add(material.isLineBasicMaterial ? new T.LineSegments(geo,material) : new T.Mesh(geo,material));
    });
  }

  function inspection() {
    const workshop=group(root), cell=group(workshop);
    const orange=0xff6b21, blue=0x1fc5dc, enamel=0x17608b;
    const bed=-2.14, pitch=.489, sampleId='G-01';

    // An illustrative assembly task. The cover, its mounting point and
    // the readable label all share the generator's coordinate system.
    const generator=group(cell);
    const mount=root.position.clone().set(-.989,1.394,1.013);
    const id=root.position.clone().set(1.023,1.991,.939);
    const plate=id.clone(), target=mount.clone();
    const cover=group(cell);
    panel(cover,ink,0,0,0,1.694,1.482,.155,.18);
    panel(cover,blue,0,0,.077,1.553,1.344,.162,.152);
    panel(cover,enamel,0,-.014,.16,1.194,.985,.044,.087);
    for(let j=-2;j<=2;j++) {
      box(cover,glass,j*.224,0,.195,.127,.779,.061,true);
      box(cover,ice,j*.224-.053,0,.23,.025,.741,.031,true);
    }
    for(const x of [-1,1]) for(const y of [-1,1])
      disc(cover,ivory,x*.648,y*.523,.162,.062,.059,true);
    batch(cover);

    // Rounded tubular cage, vibration mounts, fuel tank and filler cap.
    const rail=.116, corner=.289;
    for(const z of [-.993,.993]){
      for(const side of [-1,1]){
        tube(generator,ink,side*2.33,1.778,z,rail,2.484);
        tube(generator,ink,0,1.778+side*1.531,z,rail,4.082).rotation.z=Math.PI/2;
        panel(generator,steel,side*1.775,.104,z,.831,.208,.491,.069);
      }
      for(let j=0;j<4;j++){
        const x=j===0||j===3 ? 1 : -1, y=j<2 ? 1 : -1;
        mesh(generator,new T.TorusGeometry(corner,rail,8,8,Math.PI/2),ink,
          x*2.041,1.778+y*1.242,z).rotation.z=j*Math.PI/2;
      }
    }
    for(const x of [-1.956,1.956]) for(const y of [.247,3.309])
      disc(generator,ink,x,y,0,rail,1.986);
    panel(generator,steel,0,.406,0,4.397,.353,1.839,.087);
    panel(generator,red,0,2.82,0,4.347,.871,1.865,.197);
    box(generator,orange,0,3.046,.922,4.032,.116,.044,true);
    tube(generator,steel,-1.473,3.292,0,.346,.091);
    tube(generator,ink,-1.473,3.409,0,.301,.177);
    for(let i=0;i<8;i++){
      const a=i*tau/8;
      box(generator,steel,-1.473+.294*Math.sin(a),3.408,.294*Math.cos(a),.094,.134,.052).rotation.y=a;
    }
    // Carry handle with a ribbed grip.
    for(const side of [-1,1]){
      panel(generator,steel,side*.892,3.568,.04,.212,.718,.429,.086);
      disc(generator,ivory,side*.892,3.806,.293,.088,.089,true);
    }
    tube(generator,ink,0,3.853,.04,.149,1.789).rotation.z=Math.PI/2;
    for(let i=-2;i<=2;i++)
      tube(generator,steel,i*.218,3.853,.04,.168,.07).rotation.z=Math.PI/2;
    // Lightning flash on the tank.
    const flash=group(generator,0,2.812,.964);
    shell(flash,yellow,0,0,0,[[-.269,-.038],[.027,-.038],[.203,.338],[-.068,.338]],.03,true);
    shell(flash,yellow,0,0,0,[[-.164,-.35],[.261,.073],[-.009,.073]],.03,true);
    for(const side of [-1,1]) box(generator,ivory,side*1.209,2.82,.947,1.526,.091,.038,true);

    // Fins and a recessed opening visible until the cover seats.
    panel(generator,steel,-.99,1.416,0,2.087,1.854,1.604,.182);
    panel(generator,ink,mount.x,mount.y,.824,1.799,1.546,.189,.153);
    for(let i=-2;i<=2;i++){
      box(generator,steel,mount.x,mount.y+i*.205,.913,1.314,.085,.024,true);
      box(generator,ivory,-2.056,mount.y+i*.205,0,.09,.075,1.252);
    }
    for(const side of [-1,1]) box(generator,gold,mount.x+side*.773,mount.y,.922,.081,1.179,.024,true);
    // Meter, paired outlets and a switch on the power panel.
    panel(generator,c,1.07,1.428,0,2.055,1.872,1.771,.129);
    panel(generator,ink,1.058,1.416,.855,1.902,1.689,.149,.094);
    letters(generator,sampleId,ivory,id.x,id.y,id.z,1.517,.435);
    panel(generator,steel,1.02,1.476,.938,1.65,.285,.055,.049,true);
    for(let j=0;j<5;j++) box(generator,j<4 ? mint : yellow,.454+j*.195,1.476,.991,.125,.149,.043,true);
    box(generator,red,1.547,1.476,.989,.354,.213,.101,true);
    for(const x of [.57,1.472]){
      disc(generator,steel,x,.988,.973,.32,.087);
      disc(generator,ivory,x,.988,1.03,.237,.054,true);
      for(const side of [-1,1]) box(generator,ink,x+side*.079,1.024,1.068,.056,.136,.025,true);
      disc(generator,ink,x,.9,1.066,.045,.034,true);
    }
    batch(generator);

    const conveyor=group(cell);
    panel(conveyor,ink,0,bed-.39,0,9.36,.69,2.513,.14);
    panel(conveyor,steel,0,bed-.38,1.26,9.16,.48,.13,.08);
    box(conveyor,orange,0,bed-.68,1.335,9.01,.103,.07,true);
    for(let i=0;i<18;i++){
      const x=(i-8.5)*pitch;
      if(Math.abs(x)<3.3){
        disc(conveyor,ink,x,bed-.37,1.34,.176,.061);
        disc(conveyor,ivory,x,bed-.37,1.39,.09,.056,true);
      }
      disc(conveyor,steel,x,bed-.17,0,.17,2.47);
    }
    for(const side of [-1,1]) for(let i=0;i<3;i++)
      box(conveyor,yellow,side*(3.408+i*.374),bed-.37,1.451,.192,.451,.042,true).rotation.z=side*.397;
    batch(conveyor);

    const worker=group(cell);
    panel(worker,steel,0,-1.08,-.026,1.731,2.493,.872,.32);
    panel(worker,c,0,-1.059,.374,1.569,2.476,.214,.221);
    for(const side of [-1,1]){
      box(worker,ivory,side*.526,-.969,.507,.142,1.99,.055,true);
    }
    box(worker,ink,0,-1.065,.508,.104,2.383,.057,true);
    box(worker,ivory,0,-1.684,.537,1.546,.15,.041,true);
    const head=group(worker,0,.915,.154);
    panel(head,ivory,0,0,0,1.678,1.531,1.192,.417);
    panel(head,ink,0,.02,.588,1.622,.946,.232,.31);
    const eyes=[-1,1].map(side=>{
      tube(head,steel,side*.822,-.097,.094,.361,.188).rotation.z=Math.PI/2;
      return panel(head,ice,side*.323,.045,.722,.172,.36,.075,.08,true);
    });
    tube(head,gold,0,.89,0,.987,.698,.643);
    tube(head,yellow,0,.612,.068,1.109,.164,1.073);
    panel(head,yellow,0,1.191,0,.394,.272,1.35,.105);
    box(head,yellow,0,.914,.825,.337,.607,.131).rotation.x=-.452;
    box(head,ivory,0,.934,.908,.209,.351,.048,true).rotation.x=-.452;

    // Solve two equal-length arm segments from each shoulder to the grip.
    // The pose overlay uses those very same joints in the camera plane.
    const up=root.position.clone().set(0,1,0);
    const arms=[-1,1].map(side=>{
      const glove=group(cell);
      panel(glove,ivory,0,0,0,.458,.576,.468,.161);
      panel(glove,ivory,-side*.133,.213,.07,.383,.205,.378,.086).rotation.z=-side*.39;
      for(const y of [-.063,.079]) box(glove,steel,-side*.063,y,.236,.263,.038,.032,true);
      const joints=list(3,()=>root.position.clone());
      const [shoulder,elbow,wrist]=joints;
      const dir=root.position.clone(), pole=dir.clone();
      const pose=group(workshop);
      const dots=joints.map(()=>{
        const dot=group(pose);
        disc(dot,ink,0,0,0,.16,.048,true);
        disc(dot,yellow,0,0,.033,.116,.026,true);
        return dot;
      });
      const bones=list(2,i=>{
        const sleeve=group(cell);
        tube(sleeve,i?steel:ivory,0,0,0,i ? .268:.311,1,i ? .207:.247);
        tube(sleeve,i?c:ink,0,.339,0,i ? .249:.276,.17);
        const track=group(pose);
        box(track,ink,0,0,-.038,.141,1,.022,true);
        box(track,mint,0,0,0,.079,1,.031,true);
        return {sleeve,track};
      });
      const projected=joints.map(p=>p.clone());
      return (hold,scan,lean)=>{
        shoulder.set(side*.797,-.178,.226).applyMatrix4(worker.matrix);
        wrist.set(side*.91,0,.184).applyMatrix4(cover.matrix);
        pole.set(side*1.007,-1.222,.955).applyMatrix4(worker.matrix);
        wrist.lerp(pole,1-hold);
        dir.subVectors(wrist,shoulder);
        const bend=Math.sqrt(Math.max(0,1.16**2-dir.lengthSq()/4));
        dir.normalize();
        // Keep the elbows in front of the housing during the two-handed fit.
        pole.set(side*.843,-.893,.416+1.362*lean);
        pole.addScaledVector(dir,-dir.dot(pole)).setLength(bend);
        elbow.copy(shoulder).lerp(wrist,.5).add(pole);
        glove.position.copy(wrist);
        glove.rotation.set(.069,side*.16,side*.169*(1-hold)-side*.061);
        pose.visible=scan>.002;
        pose.position.z=3.14;
        dots.forEach((dot,j)=>{
          projected[j].copy(joints[j]).applyMatrix4(cell.matrix);
          dot.position.set(projected[j].x,projected[j].y,.079);
          size(dot,scan);
        });
        bones.forEach(({sleeve,track},j)=>{
          const a=joints[j], b=joints[j+1];
          dir.subVectors(b,a);
          sleeve.position.copy(a).lerp(b,.5);
          sleeve.scale.y=dir.length()+.205;
          sleeve.quaternion.setFromUnitVectors(up,dir.normalize());
          const p=projected[j], q=projected[j+1];
          track.position.set((p.x+q.x)/2,(p.y+q.y)/2,0);
          track.scale.set(scan,Math.hypot(q.x-p.x,q.y-p.y)*scan,1);
          track.rotation.z=Math.atan2(p.x-q.x,q.y-p.y);
        });
      };
    });

    // Pull back from a single recording camera, then cut to its tracked feed.
    const camera=group(root);
    panel(camera,ivory,0,0,-.33,3.546,2.448,2.315,.349);
    panel(camera,ink,0,0,.812,3.252,2.162,.197,.267);
    panel(camera,c,0,1.254,-.168,3.906,.301,2.829,.119);
    for(const side of [-1,1]){
      disc(camera,steel,side*1.399,.769,.954,.091,.085);
      for(let j=0;j<3;j++) box(camera,steel,side*1.789,.514-j*.32,-.503,.083,.137,1.146);
    }
    box(camera,steel,0,-1.376,-.265,1.25,.489,1.038);
    tube(camera,ink,0,-1.73,-.262,1.124,.355,.631);
    batch(camera);
    const light=disc(camera,red,1.243,.548,.969,.154,.119,true);
    const lens=group(camera,-.175,0,.86);
    disc(lens,steel,0,0,.275,1.176,.567);
    disc(lens,ink,0,0,.666,1.091,.385);
    disc(lens,ice,0,0,.872,.897,.052,true);
    disc(lens,glass,0,0,.908,.769,.077,true);
    const iris=disc(lens,ink,0,0,.983,.511,.083,true);
    disc(lens,ivory,-.256,.344,1.04,.181,.054,true);
    disc(lens,ivory,.067,.427,1.04,.079,.054,true);

    function brackets(g,color,x,y,d) {
      const frame=group(g);
      for(const sx of [-1,1]) for(const sy of [-1,1]) {
        box(frame,color,sx*(x-.227),sy*y,0,.535,d,.039,true);
        box(frame,color,sx*x,sy*(y-.196),0,d,.484,.039,true);
      }
      batch(frame);
      return frame;
    }
    const finder=brackets(root,ivory,4.734,2.994,.087);
    const detect=brackets(workshop,mint,1.032,.889,.091);
    const sweep=group(workshop);
    box(sweep,mint,0,0,0,.083,.978,.041,true);
    const tag=group(workshop);
    panel(tag,ink,0,0,0,2.788,.959,.179,.112);
    letters(tag,sampleId,mint,0,0,.114,2.34,.617);
    const leader=box(workshop,mint,0,0,3.132,.061,1,.052,true);
    const pop=group(workshop);
    for(let i=0;i<8;i++){
      const ray=group(pop);
      ray.rotation.z=tau*(i+.5)/8;
      box(ray,yellow,0,1.109,0,.089,.394,.05,true);
    }
    batch(pop);
    const signal=group(root);
    disc(signal,red,-.868,0,0,.151,.06,true);
    letters(signal,'REC',ivory,.147,0,.016,1.34,.422);

    // Each processor gets the same camera frame. The scanner finishes twice
    // as fast in the lower display, with elapsed time shown on a common scale.
    const monitors=group(root);
    function feed(screen) {
      panel(screen,glass,0,0,0,2.74,1.97,.079,.071,true);
      box(screen,steel,0,-.652,.064,2.46,.245,.045,true);
      for(let i=-3;i<=3;i++) disc(screen,ivory,i*.31,-.652,.114,.048,.026,true);
      // Both displays use the same simplified view of the assembly task.
      panel(screen,c,-.816,-.257,.119,.508,.529,.065,.079,true);
      panel(screen,ink,-.816,.217,.119,.588,.457,.116,.11,true);
      for(const x of [-.927,-.705]) box(screen,ice,x,.2,.192,.081,.135,.035,true);
      panel(screen,yellow,-.816,.464,.163,.556,.24,.086,.09,true);
      box(screen,yellow,-.816,.38,.22,.69,.091,.039,true);
      panel(screen,ink,.48,.051,.126,1.526,1.169,.097,.108,true);
      panel(screen,red,.48,.411,.189,1.362,.289,.07,.05,true);
      stroke(screen,ivory,-.101,.411,1.063,.411,.237,.051);
      box(screen,blue,.119,-.107,.188,.553,.583,.09,true);
      for(let i=-1;i<=1;i++) box(screen,ink,.119+i*.132,-.107,.26,.064,.355,.032,true);
      box(screen,ivory,.806,.106,.219,.526,.098,.036,true);
      for(const x of [.65,.949]) disc(screen,ivory,x,-.213,.231,.116,.038,true);
      stroke(screen,ivory,-.716,-.087,-.179,-.227,.245,.131);
    }
    const lanes=[c,mint].map((color,i)=>{
      const lane=group(monitors,0,1.104-2.93*i,0);
      const casing=group(lane);
      panel(casing,ink,0,0,0,9.316,2.696,.59,.213);
      panel(casing,steel,0,0,.294,9.082,2.47,.127,.147);
      panel(casing,ink,1.49,0,.361,5.871,2.247,.082,.104,true);
      const screen=group(casing,-3.01,0,.371);
      feed(screen);
      letters(casing,i?'TENSORRT':'BEFORE',ivory,i ? .264 : -.03,.464,.439,i?2.949:2.356,.541);
      panel(casing,steel,1.511,-.464,.411,5.392,.604,.086,.09,true);
      for(let j=0;j<11;j++) box(casing,ivory,-1.072+j*.516,-.888,.444,.047,j%5?.074:.157,.03,true);
      batch(casing);
      const sweep=box(lane,color,-4.302,0,.844,.07,1.924,.048,true);
      const meter=group(lane,-1.072,-.464,.481);
      box(meter,color,2.58,0,0,5.16,.407,.064,true);
      const result=group(lane,3.132,.457,.469);
      letters(result,i?'50%':'100%',color,0,0,0,i?1.472:1.853,.633);
      const finish=badge(lane,true);
      finish.position.set(-1.99,-.716,.929);
      return {sweep,meter,result,finish};
    });

    // The fitted vent cover is marked on one worker's timeline. Feed the three
    // rows through the printer slot without stretching the printed marks.
    const printer=group(root);
    panel(printer,ink,0,-2.496,.059,7.93,1.496,2.416,.254);
    panel(printer,c,0,-2.239,.049,8.032,1.303,2.597,.227);
    panel(printer,steel,0,-1.967,.197,7.558,1.151,2.517,.226);
    panel(printer,ink,0,-1.463,.31,6.904,.257,1.73,.116);
    panel(printer,ivory,0,-2.193,1.399,7.571,.918,.327,.146);
    panel(printer,ink,-.941,-2.179,1.591,5,.397,.078,.125,true);
    const carriage=panel(printer,red,0,-2.164,1.644,.763,.233,.086,.105,true);
    panel(printer,ink,2.563,-2.179,1.577,1.563,.527,.124,.144);
    const indicators=[c,yellow,mint].map((color,i)=>disc(printer,color,2.121+i*.441,-2.179,1.662,.14,.067,true));
    const knobs=[-1,1].map(side=>{
      const knob=group(printer,side*4.221,-2.039,0);
      tube(knob,ink,0,0,0,.594,.622).rotation.z=Math.PI/2;
      tube(knob,ivory,side*.198,0,0,.524,.426).rotation.z=Math.PI/2;
      for(let j=0;j<6;j++) {
        const grip=group(knob);
        grip.rotation.x=j*tau/6;
        box(grip,steel,side*.219,.529,0,.31,.045,.147,true);
      }
      batch(knob);
      return knob;
    });
    const slot=-1.369;
    const paper=group(printer,0,slot,.326);
    const page=group(paper);
    panel(page,ink,0,2.026,0,6.607,4.432,.137,.064);
    panel(page,ivory,0,2.021,.068,6.477,4.29,.106,.042,true);
    const holes=list(11,j=>{
      const pair=group(paper);
      for(const side of [-1,1]) disc(pair,ink,side*3.03,0,.149,.083,.047,true);
      return pair;
    });
    const rows=[
      [1.683,.502,1.014,.903],
      [.635,1.365,.551,1.551],
      [1.22,.544,1.597,.741]
    ].map((widths,i)=>{
      const row=group(paper);
      const hat=group(row,-2.067,0,.219);
      const color=[gold,c,ice][i];
      panel(hat,ink,0,-.058,0,1.071,.859,.151,.219);
      for(const side of [-1,1]) box(hat,ivory,side*.177,-.132,.101,.111,.206,.057,true);
      panel(hat,color,0,.263,.063,.943,.544,.207,.201,true);
      box(hat,ink,0,.117,.178,1.239,.163,.065,true);
      box(hat,color,0,.142,.222,1.174,.104,.055,true);
      box(hat,ivory,0,.351,.192,.118,.263,.039,true);
      batch(hat);
      const band=group(row,-1.197,0,.164);
      let x=0;
      const blocks=widths.map((width,j)=>{
        const segment=group(band,x,0,0);
        panel(segment,[c,steel,0x218d99,red][(i+j)%4],width/2,0,0,width-.093,.737,.131,.079,true);
        x+=width;
        return segment;
      });
      const emblem=i===0?group(band,.839,0,.121):null;
      if(emblem) {
        panel(emblem,ink,0,0,0,.811,.589,.074,.056,true);
        box(emblem,blue,0,0,.059,.658,.388,.04,true);
        for(let i=-1;i<=1;i++) box(emblem,glass,i*.165,0,.105,.079,.263,.044,true);
        box(emblem,ivory,0,.218,.071,.682,.086,.05,true);
        batch(emblem);
      }
      return {row,blocks,emblem};
    });

    return (t,turn,w)=>{
      const tilt=Math.sin(turn), u=t*tau/4;
      const enter=smooth(.2,.72,t), focus=smooth(.885,1.21,t);
      const carry=smooth(.612,1.386,t), seat=smooth(1.347,1.593,t);
      const lift=Math.sin(carry*Math.PI), scan=during(t,.96,1.14,1.72,1.872);
      size(workshop,(.95+.05*enter+.035*focus)*during(t,0,.19,1.832,2.107));
      workshop.position.set(0,.077+.033*focus,0);
      cell.rotation.set(.124,-.118+.311*tilt,0);
      cell.updateMatrix();
      conveyor.scale.x=w;
      generator.position.set((1.67-.447*enter)*w,bed,0);
      generator.updateMatrix();

      // Slide the cover across in front of the cage, then press it straight
      // into the opening. The gloves and tracking box follow the same pose.
      target.copy(mount).applyMatrix4(generator.matrix);
      cover.position.set(mix(-2.83*w,target.x,carry),
        mix(bed+.786,target.y,carry)+.526*lift,
        mix(.739,target.z+.574,carry)+.33*lift-.574*seat);
      cover.rotation.set(.139*(1-carry),-.186*(1-carry),-.095*(1-carry)+.11*lift);
      cover.updateMatrix();

      const hold=during(t,.245,.503,1.602,1.823);
      const lean=during(t,.592,1.327,1.609,1.888);
      worker.position.set(mix(-2.806*w,target.x-1.844,lean),.009-.086*lean+.09*lift,-.344+1.185*lean);
      worker.rotation.set(.011+.233*lean,.14+.212*lean,-.128*lean);
      head.rotation.set(.151-.039*lean-.153*lift,.121+.29*carry+.094*tilt,.056*Math.sin(u*5));
      eyes.forEach(eye=>eye.scale.y=1-.877*during(t,.396,.421,.442,.479));
      worker.updateMatrix();
      arms.forEach(reach=>reach(hold,scan,lean));

      const wide=smooth(.2,.685,t);
      const cut=during(t,.825,1.13,3.789,3.966);
      size(camera,(.397-.084*wide)*(1-cut));
      camera.position.set((-.463-.148*wide)*w,2.032+.082*wide,2.517);
      camera.rotation.set(.143+.239*wide+.063*Math.sin(3*u),-.34+.332*tilt-.212*wide,-.067+.159*wide);
      size(light,.6+.4*wave(t,3));
      iris.scale.setScalar(1-.48*during(t,.061,.133,.163,.267));
      lens.position.z=.86+.113*wave(t,2);
      const view=during(t,.957,1.165,1.79,2);
      size(finder,view);
      finder.scale.x*=w;
      finder.position.z=4.83;
      signal.position.set(-3.273*w,3.02,4.83);
      size(signal,view);
      signal.children[0].scale.setScalar(.65+.35*wave(t,2));

      detect.position.copy(cover.position).applyMatrix4(cell.matrix);
      detect.position.z=3.2;
      size(detect,scan);
      plate.copy(id).applyMatrix4(generator.matrix).applyMatrix4(cell.matrix);
      const read=during(t,1.245,1.384,1.749,1.923);
      const trace=smooth(1.046,1.339,t);
      sweep.position.set(plate.x+1.572*(trace-.5),plate.y,3.229);
      size(sweep,during(t,1,1.11,1.315,1.396));
      tag.position.set(2.901*w,2.367,3.195);
      size(tag,.845*read);
      const length=tag.position.y-plate.y-.29;
      leader.visible=read>.002;
      leader.position.set(plate.x+.216,plate.y+.336+length*.5,3.119);
      leader.scale.y=length*read;
      pop.position.copy(detect.position);
      pop.position.z=3.32;
      size(pop,during(t,1.556,1.643,1.671,1.794));

      const test=during(t,1.845,2.054,2.826,3.079);
      size(monitors,test);
      monitors.rotation.set(.12,-.104+.252*tilt,.027);
      monitors.position.set(0,-.096-.856*smooth(2.826,3.079,t),2.26-4.73*smooth(2.812,2.969,t));
      const time=Math.max(0,(t-2.105)/.404);
      lanes.forEach(({sweep,meter,result,finish},i)=>{
        const duration=i ? .5 : 1;
        const progress=Math.min(1,time/duration);
        const done=smooth(.953,1.079,time/duration);
        sweep.position.x=mix(-4.302,-1.718,progress);
        sweep.visible=progress>0 && progress<1;
        meter.visible=time>0;
        meter.scale.x=Math.max(.001,Math.min(time,duration));
        size(result,done);
        size(finish,done*.679);
      });

      const print=during(t,2.881,3.091,3.777,3.977);
      const feed=smooth(3.003,3.496,t);
      size(printer,.91*print);
      printer.rotation.set(.165,-.176+.271*tilt,-.028);
      printer.position.set(.069,-2.364*(1-print)-.042,0);
      const eject=smooth(3.475,3.72,t);
      paper.rotation.x=-.197+.069*Math.sin(Math.PI*feed)+.081*Math.sin(eject*Math.PI);
      page.scale.y=.001+feed;
      holes.forEach((pair,i)=>{
        pair.position.y=4.165*feed-.208-.377*i;
        pair.visible=pair.position.y>0;
      });
      rows.forEach(({row,blocks,emblem},i)=>{
        const top=4.165*feed-.778-1.305*i;
        row.position.y=top;
        row.visible=top>-.62;
        blocks.forEach((segment,j)=>{
          segment.scale.x=smooth(-.183+j*.139,.165+j*.139,top);
        });
        if(emblem) size(emblem,smooth(.113,.447,top));
      });
      knobs.forEach(knob=>knob.rotation.x=-feed*7.64);
      carriage.position.x=-.924-2.034*Math.cos((feed*5+eject)*Math.PI);
      indicators.forEach((lamp,i)=>size(lamp,.376+.624*smooth(.277*i,.277*i+.307,feed)));
      if(t<1) label('Example feed',0,3.07,during(t,0,.19,.82,1));
      else if(t<2) label('Pose + OCR',0,3.07,during(t,1,1.19,1.81,1.98));
      else if(t<3) label('Time per frame',0,3.144,during(t,2,2.15,2.84,3));
      else label('Shift report',0,3.14,during(t,3,3.16,3.77,3.96));
    };
  }

  function vessel() {
    const names=['Liquid','Solid','Granules','Powder'];
    const colors=[c,ice,gold,ivory];
    // The example run uses the same boundaries for the marks and durations.
    const stops=[0,.32,.49,.77,1];
    const samples=names.map(()=>group(root));
    const [liquid,solid,granules,powder]=samples;

    // Update the free surface and its enclosing wall with one wave function.
    const pool=group(liquid,0,-.269,0);
    pool.rotation.x=.369;
    const waves=[true,false].map(top=>{
      const geo=new T.CylinderGeometry(.974,top ? .974:.90,top ? .028:.817,32,1,!top);
      mesh(pool,geo,top?0x44bdff:c,0,top ? .172:-.222,0,true);
      const pos=geo.attributes.position;
      const base=pos.array.slice();
      return u=>{
        for(let i=0;i<pos.count;i++){
          const y=base[3*i+1];
          if(!top && y<0) continue;
          const x=base[3*i],z=base[3*i+2];
          pos.setY(i,y+.111*Math.sin(3.6*x+u)+.061*Math.sin(z*4-u));
        }
        pos.needsUpdate=true;
      };
    });
    tube(pool,0x1f54ae,0,-.609,0,.913,.085,.931,true);
    const bubbles=list(8,i=>disc(liquid,i%3?ice:ivory,0,0,0,.05+.028*(i%3),.099,true));

    const prism=[[-.856,-.464],[-.524,-.868],[.526,-.868],[.85,-.477],[.85,.506],[.491,.841],[-.478,.841],[-.856,.465]];
    shell(solid,ice,0,0,0,prism,1.101);
    shell(solid,0x30c0e9,0,0,.563,[prism[0],prism[1],prism[2],prism[3],[.396,-.242],[-.41,-.242]],.02,true);
    shell(solid,0x92ffff,0,0,.564,[[-.41,.361],[.39,.361],prism[5],prism[6]],.021,true);
    shell(solid,0x42defa,0,0,.582,[[-.41,-.242],[.396,-.242],[.39,.361],[-.41,.361]],.019,true);
    stroke(solid,ivory,-.621,-.27,.012,.559,.601,.117);
    stroke(solid,ivory,-.326,-.372,.137,.238,.601,.056);
    batch(solid);

    // Stagger the impact and bounce of each grain. Keep the end positions
    // deterministic when jumping directly between steps.
    const grains=list(19,i=>{
      const grain=mesh(granules,new T.CylinderGeometry(.189,.222,.357,6),i%3?gold:yellow,0,0,0);
      const a=2.4*i, r=.754*Math.sqrt(i/19);
      const x=r*Math.cos(a), z=r*Math.sin(a);
      const y=.297-1.07*r-.238*z;
      return (fall,u)=>{
        const drop=smooth(.013*i,.586+.013*i,fall);
        const bounce=.338*Math.abs(Math.sin(3.7*drop*Math.PI))*(1-drop);
        size(grain,smooth(0,.22,drop));
        grain.position.set(x*(.349+.744*drop),mix(.329,y,drop)+bounce+.043*Math.cos(i+u),z);
        grain.rotation.set(a+1.605*drop,a*.389+drop,a*1.79);
      };
    });
    const heap=group(powder,0,-.651,0);
    const mound=new T.CylinderGeometry(.106,1.05,.986,24,5);
    const surface=mound.attributes.position;
    for(let j=0;j<surface.count;j++){
      const x=surface.getX(j), y=surface.getY(j), z=surface.getZ(j);
      const angle=Math.atan2(z,x);
      const r=1+.061*Math.cos(5*angle+2*y)+.034*Math.cos(11*angle-y);
      surface.setXYZ(j,x*r-.078*y,y,z*r);
    }
    mound.computeVertexNormals();
    mesh(heap,mound,ivory,0,.478,0);
    for(let i=0;i<36;i++){
      const a=i*2.4, y=.116+.716*((i%9)/9), r=1.038-y;
      box(heap,ivory,r*Math.sin(a),y,r*Math.cos(a),.121,.122,.124,true).rotation.set(a,2*a,a/3);
    }
    batch(heap);
    const dust=list(13,i=>box(powder,ivory,0,0,0,.071,.086,.076,true));

    // Three monitor housings open out from the center, then the first feed
    // moves forward so its frame labels can be read alongside the sample.
    const feeds=list(3,i=>{
      const screen=group(root);
      panel(screen,ink,0,0,0,3.157,4.318,1.173,.423);
      panel(screen,ivory,0,0,.432,3.072,4.211,.568,.386);
      panel(screen,steel,0,.295,.716,2.971,3.291,.239,.316);
      panel(screen,c,0,2.098,.066,2.394,.204,1.273,.093);
      for(const side of [-1,1]){
        for(let j=0;j<3;j++) box(screen,c,side*1.595,-.741+j*.326,.054,.068,.142,.816,true);
        disc(screen,ink,side*1.191,1.652,.852,.081,.069,true);
      }
      disc(screen,ink,0,.246,.852,1.431,.224);
      disc(screen,0x192d5b,0,.246,.955,1.288,.061,true);
      mesh(screen,new T.TorusGeometry(1.336,.039,6,40),ice,0,.246,.979,true);
      panel(screen,ink,0,-1.713,.738,2.533,.586,.149,.127);
      letters(screen,'CAM '+(i+1),ivory,.236,-1.712,.831,1.616,.383);
      batch(screen);
      const light=disc(screen,red,-.912,-1.708,.861,.144,.041,true);
      return {screen,light};
    });
    const shine=group(solid,.626,.518,.684);
    for(const sign of [-1,1]) box(shine,ivory,0,0,0,sign>0 ? .462:.085,sign>0 ? .085:.562,.05,true);
    const cursor=group(root);
    box(cursor,mint,0,0,0,2.278,.063,.069,true);
    for(const side of [-1,1]) disc(cursor,ivory,1.139*side,0,.057,.082,.046,true);
    batch(cursor);
    const choices=names.map((name,i)=>{
      const tile=group(root);
      panel(tile,ink,0,0,0,4.762,1.041,.256,.166);
      letters(tile,name.toUpperCase(),ivory,.365,0,.156,.407*name.length,.535);
      panel(tile,colors[i],-1.835,0,.157,.619,.615,.11,.098,true);
      const selected=panel(tile,colors[i],0,0,-.119,4.96,1.225,.211,.212,true);
      return {tile,selected};
    });
    const anchor=root.position.clone();

    // Each film frame, pin and time bar uses the same horizontal scale.
    const rig=group(root);
    const span=9.13;
    const mark=i=>span*(stops[i]-.5);
    const strip=group(rig,0,1.069,0);
    panel(strip,ink,0,0,0,9.604,2.965,.291,.161);
    for(let i=0;i<22;i++) for(const side of [-1,1]){
      box(strip,ivory,(i-10.5)*.424,side*1.243,.169,.237,.186,.046,true);
    }
    const track=group(rig,0,-1.803,0);
    panel(track,ink,0,-.09,0,9.626,1.635,.52,.211);
    for(let i=0;i<=40;i++) box(track,ivory,(i/40-.5)*span,-.603,.286,.038,i%4 ? .152 : .344,.034,true);
    batch(track);
    const spans=names.map((name,i)=>{
      const start=mark(i), length=mark(i+1)-start, mid=start+length/2;
      panel(strip,colors[i],mid,0,.164,length-.052,2.071,.091,.127,true);
      panel(strip,glass,mid,0,.225,length-.181,1.94,.059,.077,true);
      const bar=group(rig);
      panel(bar,ink,length/2,0,0,length,.914,.613,.062);
      panel(bar,colors[i],length/2,0,.198,length-.078,.819,.355,.048,true);
      box(bar,0xe0f8ff,length/2,.33,.389,length-.207,.046,.016,true);
      batch(bar);
      return {bar,length,start,mid};
    });
    batch(strip);
    const pins=list(3,i=>{
      const pin=group(rig,mark(i+1),-2.372,.98);
      box(pin,ink,0,.917,0,.161,1.922,.094,true);
      box(pin,ivory,0,.917,.069,.067,1.922,.047,true);
      disc(pin,ink,0,1.838,.021,.297,.181);
      disc(pin,red,0,1.838,.138,.211,.078,true);
      disc(pin,ivory,-.066,1.919,.186,.057,.041,true);
      batch(pin);
      return pin;
    });
    const reader=group(rig);
    box(reader,ink,0,0,0,.131,2.528,.052,true);
    box(reader,yellow,0,0,.05,.074,2.472,.055,true);
    shell(reader,yellow,0,-1.318,.062,[[0,-.21],[.188,.112],[-.188,.112]],.049,true);

    // The lengths do not change as the four time spans stand upright.
    const base=group(rig,0,-2.381,.377);
    panel(base,ink,0,-.157,0,9.345,1.337,2.053,.236);
    panel(base,ivory,0,.009,.036,9.279,1.283,2.127,.202);
    panel(base,steel,0,.619,0,9.432,.263,2.164,.119);
    panel(base,ink,0,.551,1.098,8.916,.108,.055,.041,true);
    const column=i=>(i-1.5)*2.248;
    names.forEach((name,i)=>{
      const x=column(i);
      panel(base,ink,x,-.051,1.079,2.129,.744,.097,.076,true);
      letters(base,name.toUpperCase(),colors[i],x,-.056,1.144,Math.min(1.917,name.length*.273),.409);
      tube(base,ink,x,.744,0,.936,.244);
      tube(base,colors[i],x,.854,0,.881,.119,.881,true);
    });
    batch(base);
    const platforms=colors.map(color=>{
      const stand=group(rig);
      tube(stand,ink,0,0,0,.92,.24,.958);
      tube(stand,color,0,.102,0,.932,.078,.926,true);
      tube(stand,steel,0,.163,0,.804,.059);
      batch(stand);
      return stand;
    });

    return (t,turn,w)=>{
      const tilt=Math.sin(turn),u=t*tau/4;
      waves.forEach(update=>update(u*6));
      bubbles.forEach((dot,i)=>{
        const f=(i/8+t*1.25)%1;
        dot.position.set(.716*Math.sin(3.76*i+.207*Math.sin(8*u+i)),-.568+1.528*f,.745);
        size(dot,.963*Math.sin(f*Math.PI)**.53);
      });
      solid.rotation.set(.29,.342+.274*tilt,-.163+.038*Math.sin(5*u));
      grains.forEach(drop=>drop(t<1.05?1:smooth(1.348,1.568,t),u*8));
      dust.forEach((mote,i)=>{
        const f=(i/13+t*1.75)%1;
        mote.position.set(.427*Math.sin(i*3.84)*(.639+f),1.036-1.028*f,.46*Math.sin(i*2.53));
        size(mote,Math.sin(f*Math.PI));
        mote.rotation.z=i+tau*f;
      });

      const spread=during(t,.009,.309,3.741,4);
      const zoom=smooth(.78,1.029,t);
      const read=during(t,.852,1.139,1.824,2.059);
      const close=smooth(1.816,2.016,t);
      const wake=smooth(3.756,3.955,t);
      // Play along the same run here and in the time ruler below.
      const advance=Math.max(0,Math.min(1,(t-1.005)/.833));
      const current=names.findLastIndex((_,i)=>stops[i]<=advance);
      const freeze=smooth(.239,.366,advance);
      const split=smooth(.435,.553,advance);
      const grind=smooth(.716,.832,advance);
      const flash=during(t,1.238,1.306,1.332,1.39);
      size(shine,.183+.823*wave(t,2)+.54*flash);
      feeds.forEach(({screen,light},i)=>{
        const side=i-1;
        const selected=i===0?zoom:0;
        const fade=i===0?1-close:1-zoom;
        const open=i===1?1:spread;
        size(screen,(open*fade+wake*(i===1?1:0))*(.955+.416*selected));
        screen.position.set((side*3.217*spread+1.038*selected)*w,
          -.21-.397*Math.abs(side)*spread+(.279-1.263*close)*selected+.069*Math.sin(4*u+i),
          -.854*Math.abs(side)+1.632*selected);
        screen.rotation.set(.082,.222*tilt-.167*side*(1-selected),.043*side*(1-selected));
        size(light,.723+.277*wave(t+i*.11,2));
      });
      const amounts=[1-freeze,freeze*(1-split),split*(1-grind),grind];
      const overview=t<1.05 || t>3.74;
      samples.forEach((item,i)=>{
        const screen=feeds[overview?Math.min(2,i):0].screen;
        screen.localToWorld(anchor.set(0,.274,1.289));
        item.position.copy(anchor);
        const amount=overview?(i===3?0:1):amounts[i];
        size(item,amount*screen.scale.x);
      });
      const beam=wave(t,2);
      cursor.position.copy(liquid.position);
      cursor.position.y+=2.041*(beam-.5);
      cursor.position.z+=2.315;
      size(cursor,read);
      cursor.scale.x*=1.353-.475*Math.abs(2*beam-1);
      choices.forEach(({tile,selected},i)=>{
        const lit=current===i?1:0;
        const show=during(t,.915+i*.046,1.084+i*.046,1.737+i*.038,1.912+i*.038);
        size(tile,show*(.925+.083*lit));
        size(selected,lit);
        tile.position.set(2.36*w+.277*(1-lit),1.652-i*1.338,.267+.559*lit);
        tile.rotation.set(.079,-.173+.249*tilt,.025);
      });

      const film=during(t,1.857,2.026,2.839,3.112);
      const sweep=Math.max(0,Math.min(1,(t-2.009)/.541));
      const report=smooth(2.834,3.137,t);
      const lift=smooth(2.925,3.389,t);
      const back=smooth(3.743,3.955,t);
      const extent=(1-back)*(1-.041*report);
      rig.visible=extent>.002 && t>=1.857;
      rig.rotation.set(.084+.124*report,-.067+.189*tilt,.023-.056*report);
      rig.position.set(0,.045*report-2.53*back,1.685-3.679*back);
      rig.scale.set((1+.486*(w-1))*extent,extent,extent);
      size(base,report);
      size(strip,film);
      size(track,film);
      size(reader,during(t,2,2.103,2.577,2.733));
      reader.position.set((sweep-.5)*span,1.069,1.837);
      pins.forEach((pin,i)=>{
        const since=sweep-stops[i+1];
        const drop=smooth(0,.083,since);
        size(pin,film*drop*(1+.129*Math.sin(Math.PI*drop)));
      });
      spans.forEach(({bar,start,mid,length},i)=>{
        const fraction=Math.max(0,Math.min(1,(span*(sweep-.5)-start)/length));
        const landing=column(i);
        bar.visible=fraction>.001;
        bar.scale.set(fraction,1+.367*lift,1+.529*lift);
        bar.position.set(mix(start,landing,lift),-1.722+.059*lift,.417);
        bar.rotation.z=Math.PI*.5*lift;
        const platform=platforms[i];
        const cap=length-1.695;
        size(platform,smooth(.518,.992,lift));
        platform.position.set(landing,cap,.398);

        const frame=i===3?smooth(1.814,2.057,t):smooth(1.89+i*.034,2.031+i*.034,t);
        if(frame===0 || back===1) return;
        const item=samples[i];
        rig.localToWorld(anchor.set(mix(mid,landing,lift),mix(1.069,cap+.805,lift)+
          .55*Math.sin(lift*Math.PI),mix(.93,.389,lift)));
        const k=i===1 ? .646 : .792;
        if(i===3 && frame<1) {
          item.position.lerp(anchor,frame);
          item.position.y+=1.46*Math.sin(frame*Math.PI);
          item.position.z+=2.79*Math.sin(frame*Math.PI);
          size(item,mix(1.371,k,frame));
        } else if(i===1 && back>0) {
          item.position.lerp(anchor,1-back);
          item.position.z+=1.695*Math.sin(back*Math.PI);
          size(item,mix(k+.013,.955,back));
        } else {
          item.position.copy(anchor);
          size(item,(k+.013*lift)*extent*frame);
        }
      });
      if(t<1) label('3 live feeds',0,3.014,during(t,0,.206,.822,1));
      else if(t<2) label('Frame by frame',2.254*w,2.973,during(t,1,1.146,1.773,1.987));
      else if(t<3) label('Switch times',0,3.05,during(t,2,2.13,2.831,3));
      else label('Time in each phase',0,3.12,during(t,3,3.177,3.782,3.967));
    };
  }

  const draw=[terminal,scouts,archive,channels,newsroom,express,inspection,vessel][index]();
  return {root,draw};
};
