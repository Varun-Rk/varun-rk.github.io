// The log, projects, rocket map and armory share one canvas, lighting rig and animation loop.
(() => {
  'use strict';
  const pages = [...document.querySelectorAll('[data-type="meteor"] .page')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The scenes were drawn as loops. Trim the ends, where props enter and reset.
  const firstPhase = .2, trimEnd = .25;
  const exhibits = [
    'chat terminal', 'scout formation', 'AI Inbox scene', 'ad budget model',
    'newsroom scene', 'event tracking scene', 'assembly line scene', 'process monitoring scene'
  ];
  // Bounds of each operation in the original 600 × 170 diagrams. Two operations
  // can share an illustration, such as reviewing a card in the AI Inbox.
  const diagramSteps = [
    [[5,121],[128,293],[306,405],[416,595]],
    [[4,116],[120,348],[350,475],[479,596]],
    [[7,136],[148,310],[148,310,40,130],[317,476],[483,595]],
    [[7,168],[173,300],[172,397],[404,596]],
    [[4,78],[81,178],[181,307],[311,423],[427,595]],
    [[5,152],[159,282],[290,420],[427,595]],
    [[6,132],[137,389],[396,595,8,88],[396,595,92,165]],
    [[4,112],[117,252],[257,457],[461,596]]
  ];

  function createPlayer(page,i) {
    const grid=page.querySelector('.m-grid');
    const flow=grid.querySelector('.c-flow');
    const diagram=flow.querySelector('.mscene');
    const specs=grid.querySelector('.c-specs');
    const art=document.querySelector('#mission-player').content.firstElementChild.cloneNode(true);
    art.dataset.number=String(i+1).padStart(2,'0');
    grid.before(art);
    grid.append(grid.querySelector('.c-result'));
    grid.append(page.querySelector('.tags'));

    // Keep the full technical drawing and the original, unabbreviated steps together.
    const details=document.createElement('details');
    details.className='technical';
    const summary=document.createElement('summary');
    summary.textContent=specs.querySelector('h3').textContent;
    const sheets=document.createElement('div');
    sheets.append(flow,specs);
    details.append(summary,sheets);
    page.append(details);
    const next=document.createElement('a');
    next.href=i===7 ? '#experience' : '#project-'+(i+2);
    next.textContent=i===7 ? 'Experience →' : 'Flashback 0'+(i+2)+' →';
    page.querySelector('.m-foot').append(next);
    page.classList.add('mission');
    flow.classList.add('on');

    const mount=art.querySelector('.model');
    const rotate=art.querySelector('.rotate-model');
    const caption=art.querySelector('.step-caption');
    const label=art.querySelector('.model-label');
    const steps=[...flow.querySelectorAll('.flow li')];
    let phase=-1, turn=0, beat=-1, dirty=true, focus;
    function focusDiagram() {
      if(!focus) return;
      const [left,right,top=4,bottom=166]=diagramSteps[i][beat];
      focus.setAttribute('x',left);
      focus.setAttribute('y',top);
      focus.setAttribute('width',right-left);
      focus.setAttribute('height',bottom-top);
      diagram.style.setProperty('--focus',(left+right)/12+'%');
    }
    // Stack all the captions so a longer sentence never resizes the canvas mid-loop.
    const lines=steps.map((step,j)=>{
      const line=document.createElement('span');
      line.id='mission-'+(i+1)+'-cue-'+j;
      line.textContent=step.dataset.cue;
      caption.append(line);
      return line;
    });
    const buttons=steps.map((step,j)=>{
      const item=document.createElement('li');
      const button=document.createElement('button');
      const number=document.createElement('b');
      number.textContent=j+1;
      button.type='button';
      button.title=step.textContent;
      button.append(number,step.dataset.step);
      button.setAttribute('aria-label','Step '+(j+1)+' · '+step.dataset.step+' · '+step.textContent);
      button.setAttribute('aria-describedby',lines[j].id);
      button.addEventListener('click',()=>{
        if(reduced) { seek(j+.56); window.VMAudio?.click(); }
        else window.scrubMission(i,(j+.56-firstPhase)/(steps.length-trimEnd-firstPhase));
      });
      item.append(button);
      art.querySelector('.steps').append(item);
      return button;
    });
    let finished=false, entering=true;
    function sync() {
      const j=Math.floor(phase);
      const end=steps.length-trimEnd;
      const done=!reduced && phase>=end-.001;
      if(beat!==j || finished!==done) {
        beat=j;
        finished=done;
        buttons.forEach((btn,k)=>{
          const complete=!reduced && (k<j || done);
          btn.setAttribute('aria-pressed',String(j===k));
          btn.classList.toggle('complete',complete);
          btn.firstChild.textContent=complete ? '' : k+1;
        });
        lines.forEach((line,k)=>line.classList.toggle('current',j===k));
        focusDiagram();
      }
      if(!reduced) {
        const start=Math.max(j,firstPhase);
        const fraction=(phase-start)/(Math.min(j+1,end)-start);
        buttons[j].style.setProperty('--filled',(fraction*100).toFixed(1)+'%');
      }
    }
    function seekDiagram() {
      for(const anim of diagram.getAnimations({subtree:true})) {
        anim.currentTime=anim.effect.getTiming().duration*phase/steps.length;
      }
    }
    function seek(value) {
      if(value===phase) return;
      phase=value;
      dirty=true;
      sync();
      if(focus) seekDiagram();
    }
    const skip=art.querySelector('.skip-model');
    const progress=art.querySelector('progress');
    skip.addEventListener('click',()=>window.scrubMission(i,1));
    art.querySelector('.replay-model').addEventListener('click',()=>window.scrubMission(i,0));
    rotate.title='Rotate '+exhibits[i];
    rotate.setAttribute('aria-label',rotate.title);
    rotate.addEventListener('click',()=>{turn+=Math.PI/4; dirty=true; window.VMAudio?.click();});
    if(reduced) {
      page.classList.add('paused');
      art.querySelectorAll('.play-progress,.skip-model,.replay-model').forEach(node=>node.remove());
    }
    caption.setAttribute('aria-live','polite');
    seek(reduced ? .56 : firstPhase);
    return {
      mount,
      get turn() { return turn; },
      rotate(value) { turn=value; dirty=true; },
      reset() { turn=0; dirty=entering=true; },
      diagram(show) {
        if(show===(diagram.parentElement===mount)) return;
        if(show) {
          mount.append(diagram);
          focus=document.createElementNS('http://www.w3.org/2000/svg','rect');
          focus.setAttribute('class','step-focus');
          focus.setAttribute('rx',7);
          diagram.append(focus);
          focusDiagram();
          seekDiagram();
        } else {
          focus.remove();
          focus=null;
          flow.querySelector('.flow').before(diagram);
        }
        mount.classList.toggle('c-flow',show);
        mount.classList.toggle('on',show);
      },
      scrub(play) {
        if(play>=.999) play=1;
        const before=phase;
        seek(firstPhase+play*(steps.length-trimEnd-firstPhase));
        // Arriving from below starts at the end, which isn't a moment to announce.
        if(!entering && phase!==before) window.VMAudio?.story(i,before,phase);
        entering=false;
        const value=Math.floor(play*100);
        if(progress.value!==value) {
          progress.value=value;
          skip.disabled=value===100;
        }
      },
      label(text,x,y,k,type='') {
        if(label.textContent!==text) label.textContent=text;
        label.classList.toggle('speech',type==='speech');
        label.style.left=(50+50*x/camera.right)+'%';
        label.style.top=(50-50*y/camera.top)+'%';
        label.style.setProperty('--pop',String(k));
      },
      draw(model,force) {
        if(!dirty && !force) return false;
        model.draw(phase,turn,Math.min(1.3,Math.max(1,camera.right/5.3)));
        dirty=false;
        return true;
      }
    };
  }
  const players=pages.map(createPlayer);
  let current, drag;
  let display;
  window.drawMission=(stage)=>{
    if(stage.p<.415 || stage.p>=1) return;
    const player=players[stage.idx];
    if(player!==current || stage.prev<.415 || stage.prev>=1) {
      current=player;
      player.reset();
    }
    if(!reduced) player.scrub(stage.play);
    if(display) {
      try {
        if(display(stage,player)) return;
      } catch(error) {
        console.warn('Using the animated mission diagram',error);
        player.mount.classList.remove('show-model');
        display=null;
      }
    }
    player.diagram(true);
  };

  const T = window.Flight3D;
  if (!T || !window.VMOrbit) return;
  const canvas = document.createElement('canvas');
  const quality = window.VMQuality;
  const antialias = quality.level < 2;
  const context = canvas.getContext('webgl2',{alpha:true,antialias});
  if (!context) return;
  const renderer = new T.WebGLRenderer({canvas,context,alpha:true,antialias});
  const camera = new T.OrthographicCamera(-4,4,4,-4,.1,80);
  camera.position.z = 24;
  const scene = new T.Scene();
  const sun = new T.DirectionalLight(0xffecd0,2.7);
  sun.position.set(4,7,5);
  const rim = new T.DirectionalLight(0x71cfff,3.2);
  rim.position.set(-5,1,-3);
  scene.add(sun,rim,new T.HemisphereLight(0xfffaff,0x6973c1,1.65));
  const ink=0x111326, steel=0x45516d, ivory=0xfff2d8, gold=0xffb224;
  const edge = new T.LineBasicMaterial({color:0x080a19});
  const paints = new Map();
  function mesh(parent,geometry,color,x,y,z,lit=false) {
    const key = color+'/'+lit;
    if(!paints.has(key)) paints.set(key,lit ? new T.MeshBasicMaterial({color})
      : new T.MeshStandardMaterial({color,roughness:.55,flatShading:true,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
    const obj = new T.Mesh(geometry,paints.get(key));
    if(!lit) obj.add(new T.LineSegments(new T.EdgesGeometry(geometry,34),edge));
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function box(g,c,x,y,z,w,h,d,lit) {
    return mesh(g,new T.BoxGeometry(w,h,d),c,x,y,z,lit);
  }
  function tube(g,c,x,y,z,r,h,top=r,lit=false) {
    return mesh(g,new T.CylinderGeometry(top,r,h,16),c,x,y,z,lit);
  }
  function hoop(g,c,r,y,thick=.06) {
    const ring=mesh(g,new T.TorusGeometry(r,thick,6,48),c,0,y,0,true);
    ring.rotation.x=Math.PI/2;
    return ring;
  }
  function group(parent,x=0,y=0,z=0) {
    const node = new T.Group();
    node.position.set(x,y,z);
    parent.add(node);
    return node;
  }
  const kit={T,mesh,box,tube,hoop,group,ink,steel,ivory,gold};
  const cache=new Map();
  const strip=document.querySelector('#about .strip');
  let active, model, comic, resized;
  canvas.setAttribute('aria-hidden','true');
  canvas.onpointerdown=e=>{
    if(active!==current?.mount || e.button!==0 || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,turn:current.turn};
  };
  canvas.onpointermove=e=>{
    if(drag && e.isPrimary) current.rotate(drag.turn+(e.clientX-drag.x)*.015);
  };
  canvas.onlostpointercapture=()=>drag=null;

  function fit() {
    if(!active) return;
    const w=active.clientWidth, h=active.clientHeight;
    if(!w || !h) return;
    resized=true;
    if(model.fit) return model.fit(w,h);
    renderer.setPixelRatio(quality.ratio(w,h,2200000));
    renderer.setSize(w,h,false);
    const scale=Math.max(3.82/h,5.1/w);
    Object.assign(camera,{left:-scale*w,right:scale*w,top:scale*h,bottom:-scale*h});
    camera.updateProjectionMatrix();
  }
  const observer=new ResizeObserver(fit);
  quality.onChange(fit);
  function detach() {
    observer.disconnect();
    active?.classList.remove('show-model');
    canvas.remove();
    if(model) scene.remove(model.root);
    active=null;
    drag=null;
  }
  function show(mount,exhibit) {
    detach();
    active=mount;
    model=exhibit;
    active.append(canvas);
    active.classList.add('show-model');
    scene.add(model.root);
    fit();
    observer.observe(active);
  }
  const makeComic=()=>window.createPilotLog({...kit,strip,renderer,scene,camera,reduced});
  const makeWorlds=()=>window.createPortWorlds({...kit,renderer,camera});
  const makeArmory=mount=>window.createArmory({...kit,renderer,scene,camera,mount});
  function missionModel(i) {
    if(!cache.has(i)) {
      const color=pages[i].closest('.stage').style.getPropertyValue('--acc').trim();
      cache.set(i,window.createMissionModel(i,color,kit,players[i].label));
    }
    return cache.get(i);
  }
  window.drawPilotLog=(stage,seconds,pointer)=>{
    if(!window.createPilotLog || stage.p<.05) return;
    if(context.isContextLost()) {
      if(active===strip) detach();
      return;
    }
    comic ||= makeComic();
    if(active!==strip) show(strip,comic);
    comic.draw(stage,seconds,pointer);
  };
  let worlds, armory;
  window.drawPortMap=(mount,pose,changed)=>{
    if(!window.createPortWorlds || context.isContextLost()) {
      if(active===mount) detach();
      return;
    }
    worlds ||= makeWorlds();
    if(active!==mount) show(mount,worlds);
    if(!changed && !resized) return;
    worlds.draw(pose);
    renderer.render(scene,camera);
    resized=false;
  };
  window.drawLoadout=(mount,panels,pointer,changed)=>{
    if(!window.createArmory || context.isContextLost()) {
      if(active===mount) detach();
      return;
    }
    armory ||= makeArmory(mount);
    if(active!==mount) show(mount,armory);
    if(!changed && !resized) return;
    armory.draw(panels,pointer);
    resized=false;
  };
  display=(stage,player)=>{
    if(!window.createMissionModel || context.isContextLost()) {
      if(active) detach();
      return false;
    }
    if(player.mount!==active) {
      const next=missionModel(stage.idx);
      player.diagram(false);
      show(player.mount,next);
    }
    if(player.draw(model,resized)) renderer.render(scene,camera);
    resized=false;
    return true;
  };

  // One job per scene. The canvas is shared, so only draw while no scene is on show.
  const warm=async make=>{
    if(context.isContextLost()) return;
    const {root}=make();
    await quality.warm(renderer,scene,camera,root,()=>!active);
  };
  window.missionJobs=[
    ()=>warm(()=>comic ||= makeComic()),
    ...pages.map((_,i)=>()=>warm(()=>missionModel(i))),
    ()=>warm(()=>worlds ||= makeWorlds()),
    ()=>warm(()=>armory ||= makeArmory(document.querySelector('#skills .racks')))
  ];
})();
