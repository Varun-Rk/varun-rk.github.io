'use strict';

// Miniatures for the flight chart. The map and the 3D camera share CSS pixels,
// with the origin at the top left of the strip next to the job descriptions.
window.createPortWorlds = ({T, renderer, camera, mesh, group, box, tube, hoop, ink, steel, ivory, gold}) => {
  const root = new T.Group();
  const tau = Math.PI * 2;
  const red = 0xff3827, ice = 0x6dfbff, white = 0xfff8e6;
  const sin = Math.sin, cos = Math.cos;

  // Build colored faces in a single draw call per object. Non-indexed triangles
  // let neighboring facets meet at a sharp coastline or a painted stripe.
  const paint = new T.MeshStandardMaterial({vertexColors:true, flatShading:true, roughness:.7});
  const palette = new Map();
  function facets(parent, build) {
    const vertices = [], colors = [];
    build((a,b,c,hex) => {
      vertices.push(...a,...b,...c);
      if (!palette.has(hex)) palette.set(hex, new T.Color(hex));
      const color = palette.get(hex);
      for (let k=0;k<3;k++) colors.push(color.r,color.g,color.b);
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const model = new T.Mesh(geo, paint);
    parent.add(model);
    return model;
  }

  // Subdivide an icosahedron, projecting the new vertices onto the unit sphere.
  // This keeps roughly equal-sized facets at the poles and at the equator.
  function globe(parent, shade, depth=3) {
    return facets(parent, face => {
      function midpoint(a,b) {
        const x=a[0]+b[0], y=a[1]+b[1], z=a[2]+b[2], r=Math.hypot(x,y,z);
        return [x/r,y/r,z/r];
      }
      function triangle(a,b,c,n) {
        if (n===0) {
          const longitude=Math.atan2(a[0]+b[0]+c[0],a[2]+b[2]+c[2]);
          face(a,b,c,shade(longitude,(a[1]+b[1]+c[1])/3));
          return;
        }
        const ab=midpoint(a,b), bc=midpoint(b,c), ca=midpoint(c,a);
        triangle(a,ab,ca,n-1);
        triangle(ab,b,bc,n-1);
        triangle(ca,bc,c,n-1);
        triangle(ab,bc,ca,n-1);
      }
      const belt=i=>[2*sin(i*tau/10)/Math.sqrt(5), (i%2?1:-1)/Math.sqrt(5), 2*cos(i*tau/10)/Math.sqrt(5)];
      for (let i=0;i<10;i+=2) {
        const a=belt(i), b=belt(i+1), c=belt(i+2), d=belt(i+3);
        triangle(a,[0,-1,0],c,depth);
        triangle(a,c,b,depth);
        triangle(b,c,d,depth);
        triangle(b,d,[0,1,0],depth);
      }
    });
  }

  function fuselage(hull) {
    const shape = [
      [-.87,.24],[-.74,.32],[-.59,.36],[-.25,.45],[.12,.47],
      [.42,.43],[.62,.36],[.68,.34],[.88,.24],[1.03,.14],[1.19,0]
    ];
    const point=([y,r],a)=>[sin(a)*r,y,cos(a)*r];
    facets(hull,face=>{
      for (let j=0;j<shape.length-1;j++) {
        const bottom=shape[j], top=shape[j+1];
        const color=j>=7||j===1 ? red : j===0 ? steel : white;
        for (let i=0;i<20;i++) {
          const a=i*tau/20, b=(i+1)*tau/20;
          face(point(bottom,a),point(bottom,b),point(top,a),color);
          if (top[1]) face(point(bottom,b),point(top,b),point(top,a),color);
        }
      }
    });
  }


  function rocket() {
    const course=group(root), hull=group(course);
    fuselage(hull);

    // Swept stabilizers, with a bevel down the leading edge.
    for (const side of [-1,1]) {
      const fin=group(hull);
      fin.rotation.y=side<0 ? Math.PI : 0;
      const points=[
        [.31,-.08,0],[.68,-.49,0],[.77,-1.02,0],[.48,-.8,0],[.27,-.72,0],
        [.54,-.58,.14],[.54,-.58,-.14]
      ];
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
      const faces=[];
      for (let i=0;i<5;i++) faces.push(i,5,(i+1)%5,i,(i+1)%5,6);
      geo.setIndex(faces);
      geo.computeVertexNormals();
      mesh(fin,geo,red,0,0,0);
    }
    const glass=group(hull,0,.14,.425);
    for (const [r,z,c] of [[.31,0,ink],[.265,.036,gold],[.211,.074,ink],[.17,.1,0x12c8f4]]) {
      tube(glass,c,0,0,z,r,.055,r,c===0x12c8f4).rotation.x=Math.PI/2;
    }
    box(glass,white,.045,.05,.13,.06,.13,.02,true).rotation.z=-.6;
    for (const x of [-1,0,1]) box(hull,steel,.11*x,-.4,.415,.065,.12,.03);
    tube(hull,ink,0,-.88,0,.32,.16,.25);
    tube(hull,gold,0,-.97,0,.33,.06,.33,true);
    const plume=group(hull,0,-.99);
    tube(plume,0xff531f,0,-.51,0,.01,1.02,.29,true);
    tube(plume,0xffcf37,0,-.39,.09,.01,.78,.24,true);
    tube(plume,0xfff79a,0,-.24,.18,.01,.48,.15,true);
    const sparks=Array.from({length:6},(_,i) => box(plume,i%2?gold:white,0,0,0,.045,.12,.045,true));
    return ({x,y,angle,bank,thrust,size},t) => {
      course.position.set(x,-y,138);
      course.scale.setScalar(size);
      course.rotation.z=-angle*Math.PI/180;
      hull.rotation.set(.19+.07*sin(3*t),.26*sin(t*1.6)+bank*.65,0);
      plume.scale.y=.48+.07*sin(22*t)+.58*thrust;
      sparks.forEach((p,i) => {
        const age=(i/6+t*1.6)%1;
        p.position.set(.3*sin(i*8+age),-.32-1.2*age,.04);
        p.scale.setScalar(1-age);
      });
    };
  }

  function home(world) {
    const earth=globe(world,(a,y) => {
      const coast=sin(4*a+5*y)+.55*cos(7*a-8*y)+.37*sin(13*a+y*9);
      if (Math.abs(y)>.87) return 0xe3ffff;
      if (coast>.22) return coast>.87 ? 0x9cde5c : 0x36c087;
      return coast>-.13 ? 0x35deeb : 0x2685eb;
    });
    const clouds=group(world);
    for(let i=0;i<10;i++){
      const w=group(clouds);
      w.rotation.set((i%4-1.5)*.34,2.4*i,.07);
      box(w,white,0,0,1,.24+.2*cos(i*2),.064,.042,true);
    }
    return t=>{
      earth.rotation.y=t*.16+.6;
      clouds.rotation.y=t*.3;
    };
  }

  function uplink(world) {
    const terrain=globe(world,(a,y) => {
      const hills=sin(3*a+5*y)+.6*sin(7*a-9*y);
      return hills<-.82 ? 0x1597ac : hills<-.54 ? 0x38c7ab : hills<.6 ? 0x84d83e : 0xc1ee55;
    });
    const tower=group(world);
    tower.rotation.z=.45;
    tube(tower,steel,0,1.21,0,.21,.62,.084);
    for (const y of [1.1,1.32]) tube(tower,ivory,0,y,0,.21,.096,.19);
    tube(tower,red,0,1.53,0,.13,.19);
    const waves=[0,1].map(() => hoop(tower,0xfff89c,.39,1.55,.025));
    for(let i=0;i<7;i++){
      const ridge=group(world);
      ridge.rotation.z=(i+1)*.78;
      tube(ridge,i%2?0x27824c:0x39a45e,0,1,.12,.19,.44,.015);
    }
    return t=>{
      terrain.rotation.y=.14*t;
      waves.forEach((ring,i)=>{
        const k=(.68*t+.5*i)%1;
        ring.position.y=1.56+k*.3;
        ring.scale.setScalar(.44+k);
        ring.visible=k<.9;
      });
    };
  }

  function observatory(world) {
    const giant=globe(world,(a,y) => {
      const bands=y+.06*cos(3*a+4*y);
      if (Math.abs(bands)>.8 || Math.abs(bands+.21)<.07) return 0xd6ffff;
      return bands>.37 ? 0x36c4ec : bands>-.06 ? 0x1d92de : bands>-.52 ? 0x49f6fd : 0x306bcb;
    });
    const rings=group(world);
    rings.rotation.set(.36,0,-.39,'ZXY');
    hoop(rings,0xafefff,1.29,0,.07);
    hoop(rings,0x62c8ff,1.44,0,.033);
    const satellite=group(rings);
    box(satellite,gold,0,0,0,.31,.28,.29);
    for(const x of [-.33,.33]){
      box(satellite,ink,x,0,0,.37,.095,.25);
      box(satellite,ice,x,.05,0,.29,.02,.21,true);
    }
    return t=>{
      giant.rotation.y=t*.15;
      const a=.78*t+.72;
      satellite.position.set(1.42*cos(a),0,1.42*sin(a));
      satellite.rotation.set(.46,-a,.22);
    };
  }


  function vision(world) {
    const rock=globe(world,(a,y)=>{
      const ridges=sin(4*a+8*y)*cos(7*y-3*a);
      return Math.abs(ridges)<.1 ? 0xffcd45 : ridges<0 ? 0xe34f20 : 0xf68a39;
    },2);
    const rail=group(world);
    rail.rotation.z=.48;
    tube(rail,steel,0,0,0,1.025,.28);
    for(let i=0;i<16;i++){
      const bolt=group(rail);
      bolt.rotation.y=i*tau/16;
      box(bolt,ink,0,0,1.01,.22,.17,.06);
    }
    const lens=group(rail);
    for(const [z,r,c] of [[.90,.46,ink],[1.02,.39,ivory],[1.14,.315,steel],[1.25,.25,ink]]){
      tube(lens,c,0,0,z,r,.18).rotation.x=Math.PI/2;
    }
    tube(lens,ice,0,0,1.35,.179,.04,.179,true).rotation.x=Math.PI/2;
    const glint=box(lens,white,0,.05,1.38,.055,.09,.04,true);
    return t=>{
      rock.rotation.y=t*.2;
      lens.rotation.y=.56*sin(t*1.46);
      glint.position.x=.096*cos(t*3);
    };
  }

  function refinery(world) {
    const core=globe(world,(a,y)=>{
      const f=cos(a*6+sin(5*y))+.45*sin(y*11+2*a);
      return f>.63 ? 0xcf94f4 : f<-.4 ? 0x673ac9 : 0x9351de;
    },2);
    const tops=group(world);
    tops.rotation.z=.54;
    const levels=[];
    for (const i of [-1,0,1]) {
      const h=i===0 ? .93 : .61;
      const x=.35*i;
      tube(tops,steel,x,.84+h/2,0,.154,h);
      tube(tops,ivory,x,.87+h,0,.185,.1);
      tube(tops,red,x,.77+h,0,.16,.11);
      const meter=group(tops,x,1,.15);
      levels.push(box(meter,i===0 ? ice : 0xeefb67,0,.31,0,.12,.62,.035,true));
    }
    const vapor=[0,1,2].map(()=>globe(tops,()=>0xe4d8ff,1));
    return t=>{
      core.rotation.y=-.18*t;
      levels.forEach((m,i)=>{
        m.scale.y=(i===1?1:.6)*(.64+.26*sin(3*t+2*i));
        m.position.y=.31*m.scale.y;
      });
      vapor.forEach((p,i)=>{
        const age=(.63*t+i/3)%1;
        p.position.set(-age*age*.4,1.85+.64*age,0);
        p.scale.setScalar(.13*sin(Math.PI*age));
      });
    };
  }

  function layerFive(world) {
    const sun=globe(world,(a,y)=>{
      const heat=sin(6*a+sin(8*y)*3)+.62*sin(13*y-2*a);
      return heat>.72 ? 0xffef69 : heat<-.56 ? 0xff5027 : 0xffae23;
    });
    const rays=group(world);
    for(let i=0;i<19;i++){
      const spoke=group(rays);
      spoke.rotation.z=tau*i/19;
      tube(spoke,i%2 ? gold : 0xff6f25,0,1.02,-.24,.17,.33+(i%3)*.089,.01,true);
    }
    // The same red scouts as Mission 02, orbiting their current home.
    const fleet=group(world);
    fleet.rotation.set(.35,0,.32,'ZXY');
    const units=Array.from({length:3},()=>{
      const scout=group(fleet);
      box(scout,ivory,0,0,0,.49,.36,.44);
      box(scout,ink,0,0,.23,.41,.25,.06);
      box(scout,ice,0,0,.27,.27,.063,.04,true);
      for(const x of [-.31,.31]) box(scout,red,x,0,0,.15,.31,.36);
      return scout;
    });
    return t=>{
      rays.rotation.z=.14*t;
      sun.rotation.y=-.17*t;
      units.forEach((pod,i)=>{
        const a=t*.68+tau*i/units.length+.4;
        pod.position.set(1.44*cos(a),.12*sin(2*a),1.44*sin(a));
        pod.rotation.y=.57*cos(a);
        pod.rotation.z=-.26+.1*sin(a);
      });
    };
  }

  const fly=rocket();
  const worlds=[home,uplink,observatory,vision,refinery,layerFive].map(build=>{
    const body=group(root);
    return {body, animate:build(body)};
  });
  let width, height;
  function fit(w,h) {
    width=w;
    height=h;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(1600000/(w*h))));
    renderer.setSize(w,h,false);
    // Match the shared camera's near and far planes, keeping Z in the same
    // proportion as X and Y so the lighting stays consistent on all screens.
    root.scale.setScalar(1/32);
    Object.assign(camera,{left:-w/64,right:w/64,top:h/64,bottom:-h/64});
    camera.updateProjectionMatrix();
  }
  function draw({stops,ship,top,time,pointer}) {
    root.position.set(-width/64,(top+height/2)/32,0);
    worlds.forEach(({body,animate},i)=>{
      const {x,y,r}=stops[i];
      body.visible=y+2.5*r>=top && y-2.5*r<=top+height;
      if (!body.visible) return;
      body.position.set(x,-y,0);
      body.scale.setScalar(r);
      body.rotation.set(.16+pointer.y*.13,.12*sin(time*.7+i)+pointer.x*.18,.08*sin(.65*time+i));
      animate(time);
    });
    fly(ship,time);
  }
  return {root,fit,draw};
};
