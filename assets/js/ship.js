'use strict';

// The pilot's ship, nose along -Z. The flight and the ports map each build it with their own paints.
window.buildShip = ({ T, part, box }) => {
  const white = 0xfff2d8, red = 0xff4821, iron = 0x45516d, black = 0x11152b;
  const ship = new T.Group();
  // Join cross sections along the longitudinal axis, from nose to tail.
  function fairing(color, sections) {
    const vertices = [];
    let previous;
    for (const [z,w,h,y] of sections) {
      const ring = [[-1,0],[-.62,1],[.62,1],[1,0],[.65,-1],[-.65,-1]]
        .map(([u,v]) => [u*w,y+v*h,z]);
      if (previous) for (let i=0;i<6;i++) {
        const j=(i+1)%6;
        vertices.push(...previous[i],...ring[i],...ring[j],...previous[i],...ring[j],...previous[j]);
      }
      previous = ring;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();
    return part(ship,geometry,color,0,0,0);
  }
  fairing(white,[[-4.6,.01,.01,0],[-2.7,.48,.32,0],[-.3,.98,.58,0],[1.7,.86,.54,0],[2.54,.48,.35,0],[2.55,0,0,0]]);
  fairing(red,[[-4.64,0,0,0],[-3.4,.34,.23,0]]);
  fairing(black,[[-3,0,0,.22],[-1.4,.55,.45,.45],[-.52,.52,.46,.5],[.18,0,0,.5]]);
  fairing(0x118db7,[[-2.82,0,0,.28],[-1.4,.49,.44,.49],[-.58,.45,.44,.55],[-.27,0,0,.58]]);
  fairing(red,[[-.55,.46,.46,.53],[.36,.56,.32,.43],[1.8,.28,.12,.52]]);
  box(ship,black,0,.51,1.85,.55,.22,1.18);
  const flames = [], burners = [];
  for (const side of [-1,1]) {
    const pod = new T.Group();
    pod.scale.x = side;
    ship.add(pod);
    // Tapered swept wings with racing stripes and upturned tips.
    function wing(a,b,color) {
      const blade = new T.BufferGeometry();
      const points = [];
      for (const x of [a,b]) {
        const lead = -1.94 + x*.93, trail = 1.3 + x*.31;
        for (const [z,y] of [[lead,0],[lead+.18,.135],[trail,.06],[trail,-.12]]) {
          points.push(x,y-.04*x,z);
        }
      }
      blade.setAttribute('position',new T.Float32BufferAttribute(points,3));
      blade.setIndex([0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7,4,5,6,4,6,7]);
      blade.computeVertexNormals();
      part(pod,blade,color,0,0,0);
    }
    wing(.55,2.72,white); wing(2.72,3.16,red); wing(3.16,3.34,black);
    wing(3.34,3.99,white); wing(3.99,4.24,red);
    box(pod,iron,4.19,.04,2.15,.11,.56,1.12).rotation.x=-.36;
    box(pod,0xafffff,4.2,.34,2.36,.13,.07,.48,true);
    box(pod,black,.74,.05,.7,.63,.68,3.2);
    box(pod,red,.74,.41,.86,.37,.1,2.5);
    for(let i=0;i<5;i++) box(pod,iron,.74,.48,.45+i*.24,.32,.08,.12);
    function tube(z,r1,r2,length,color,glow=false) {
      const mesh=part(pod,new T.CylinderGeometry(r1,r2,length,12),color,1.36,.06,z,glow);
      mesh.rotation.x=Math.PI/2;
      return mesh;
    }
    tube(-1.28,.45,.16,1.6,iron);
    tube(-.58,.52,.44,.3,red);
    tube(.52,.62,.52,1.9,white);
    tube(.03,.56,.55,.09,iron);
    tube(1.22,.616,.61,.08,iron);
    for (let i=0; i<3; i++) {
      box(pod,black,1.36,.623,.68+i*.14,.32,.065,.065);
    }
    tube(1.64,.62,.62,.36,red);
    tube(2.06,.49,.61,.48,iron);
    tube(2.44,.55,.44,.36,black);
    burners.push({mesh:tube(2.66,.42,.42,.1,0x00dfff,true),boosted:0xff3a1c});
    tube(2.73,.32,.36,.08,0xe0ffff,true);
    for (const [radius,length,color,boosted] of [[.32,1.72,0x00bfff,0xff2412],[.265,1.28,0xf2ffff,0xffd9a0]]) {
      const mesh=tube(2.75,.001,radius,length,color,true);
      flames.push({mesh,length});
      burners.push({mesh,boosted});
    }
    const fin=box(pod,red,1.55,.92,1.68,.14,1.38,1.04);
    fin.rotation.set(.55,0,-.28);
    const cap=box(pod,white,1.76,1.51,2.04,.15,.23,1.05);
    cap.rotation.copy(fin.rotation);
    box(pod,iron,2.19,.09,1.21,.16,.17,1.55);
    box(pod,0xffb000,2.2,.19,1.3,.09,.04,.48,true);
  }
  return { ship, flames, burners };
};
