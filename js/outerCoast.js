import { mapSeasons, seasonId } from "./mapSeasons.js";
import { createSeasonLayers } from "./seasonLayers.js";
import { steamRail } from "./steamRail.js";
// 每次只建置一小組模型。靜態零件合併為單一網格，不另開動畫迴圈。
export function makeCoast({ THREE:T, root, camera, mergeParts, toyMaterial, pickGeo, pickMaterial, targets, spawnSplash, islandRecords }) {
  const coast = new T.Group();
  coast.name = "outer-coast";
  root.add(coast);
  const small = innerWidth < 720 || navigator.hardwareConcurrency <= 4;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pi = Math.PI, tau = 2*pi, {sin,cos} = Math;
  const cream=0xfff5cf, red=0xf44651, gold=0xffb521, jade=0x17c492, blue=0x146ec1,
    teal=0x19d5e1, pink=0xff78ad, plum=0x724dc9, ink=0x113656, wood=0xa45939, grass=0x91de47;
  const cube = new T.BoxGeometry(), sphere = new T.SphereGeometry(1,small?7:8,small?4:5);
  const part = (geo,color,pos,scale,rot) => ({geo,color,pos,scale,rot,disposeSource:false});
  const box = (c,x,y,z,w,h,d,rot) => part(cube,c,[x,y,z],[w,h,d],rot);
  const egg = (c,x,y,z,w,h=w,d=w,rot) => part(sphere,c,[x,y,z],[w,h,d],rot);
  const cone = (c,x,y,z,top,base,h) => ({geo:new T.CylinderGeometry(top,base,h,10),color:c,pos:[x,y,z]});
  const ring = (c,r,width,arc=tau) => ({geo:new T.TorusGeometry(r,width,5,32,arc),color:c});
  const mesh = (parent,parts,x=0,y=0,z=0,mat=toyMaterial) => {
    const m=new T.Mesh(mergeParts(parts),mat);
    m.position.set(x,y,z);
    parent.add(m);
    return m;
  };
  const glow = new T.MeshBasicMaterial({vertexColors:true});
  const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(tau*i/n,i)).flat();
  const island = (r) => [cone(0xffcd7d,0,.5,0,r-.3,r,1.6),cone(grass,0,1.4,0,r-.7,r-.3,.5)];
  const pine = (x,z) => [cone(wood,x,2.4,z,.23,.28,2),cone(jade,x,3.6,z,0,1.1,3.3)];
  // 小型配飾直接合併進原本的模型，避免每扇窗或每根欄杆各自繪製。
  const sides=[-1,1];
  const row=(n,step,fn)=>Array.from({length:n},(_,i)=>fn((i-(n-1)/2)*step,i)).flat();
  const pennant=(x,y,z,c)=>[box(wood,x,y,z,.12,2,.12),box(c,x+.68,y+.67,z,1.35,.66,.13)];
  const actors=[];
  let time=0;
  // 點擊範圍為橢球，第四個數值是中心相對水面的高度。
  function actor(name,x,y,z,r,animate,onTap) {
    const group=new T.Group();
    group.name=name;
    group.visible=false;
    group.position.set(x,y,z);
    coast.add(group);
    let start=-100;
    if (r) {
      const pick=new T.Mesh(pickGeo,pickMaterial);
      pick.scale.set(r[0],r[1],r[2]);
      pick.position.y=r[3] || 0;
      pick.name="coast-"+name;
      pick.userData.kind="coast";
      pick.userData.play=()=>{
        start=time;
        onTap?.(group);
      };
      group.add(pick);
      targets.push(pick);
    }
    actors.push((t,night,dist)=>{
      const u=Math.min(1,Math.max(0,(t-start)/2.5));
      group.visible=true;
      animate(group,t,sin(pi*u),night,u,dist);
    });
    return group;
  }
  const jobs=[];
  jobs.push(()=>{
    // 西岸的遊樂碼頭
    const harbour=actor("harbour",-75,0,-6,[7,8,7,5],(_,t,p,n,u)=>{
      wheel.rotation.z=t*.21+tau*T.MathUtils.smoothstep(u,0,1);
      lamps.visible=n>.35 || p>.2;
    });
    mesh(harbour,[...island(7),...pine(-4,-2),...pine(4,-2),box(wood,0,1,6,4,1,5),
      ...row(8,.61,z=>box(0xd99155,0,1.56,6+z,4,.14,.54)),
      ...sides.flatMap(k=>[box(cream,k*1.86,2.18,6,.14,.13,4.8),
        ...row(4,1.52,z=>box(wood,k*1.86,1.67,6+z,.23,1.65,.23)),
        ...pennant(k*4.85,2.65,1,k>0?red:blue)]),
      ...[-1,1].map(s=>box(cream,s*1.25,4,0,.42,6,.5,[0,0,s*.49]))]);
    const spokes=repeat(8,(a,i)=>[box(cream,2*cos(a),2*sin(a),0,4,.16,.18,[0,0,a]),
      egg([red,gold,teal,pink][i%4],4*cos(a),4*sin(a),.1,.82,.75,.65),
      egg(cream,4*cos(a),4*sin(a),.65,.45,.45,.3),
      ...[-1,1].map(s=>egg(ink,4*cos(a)+s*.17,4*sin(a),.94,.085))]);
    const wheel=mesh(harbour,[ring(gold,4,.21),...spokes,egg(red,0,0,0,.8)],0,7,0);
    const lamps=mesh(wheel,repeat(16,a=>egg(cream,3.35*cos(a),3.35*sin(a),.74,.2)),0,0,0,glow);
    const farm=actor("pasture",-69,0,22,[6,7,6,4],(_,t,p,n,u)=>{sails.rotation.z=-t*.6-tau*2*T.MathUtils.smoothstep(u,0,1);});
    mesh(farm,[...island(6),
      ...row(8,1,x=>box(cream,x,2.16,3.56,.16,1.14,.19)),
      box(wood,0,2.23,3.56,7.5,.17,.15),box(blue,0,4.72,1.62,.75,.86,.2),
      ...sides.flatMap(k=>row(4,.55,x=>egg(k<0?pink:gold,k*2.15+x,1.78,3,.2))),
      ...pine(-3,-1),...pine(3,-2),cone(cream,0,4,0,1.3,2,5),
      cone(red,0,7.5,0,0,2,2.6),box(wood,0,2.6,1.85,.95,2,.2),
      ...[-3,3].flatMap(x=>[egg(cream,x,2.35,2,.85,.7,.6),egg(ink,x+.55,2.4,2.32,.45)])]);
    const sails=mesh(farm,[egg(gold,0,0,.2,.52),...repeat(4,a=>box(red,3.5*cos(a),3.5*sin(a),.12,.48,.66,.08,[0,0,a])),...repeat(4,a=>box(cream,2*cos(a),2*sin(a),0,3.8,.65,.2,[0,0,a]))],0,6.2,2);
  });
  jobs.push(()=>{
    const castle=actor("cloud-castle",-35,0,-63,[10,10,7,7],(g,t,p,n,u)=>{
      g.position.y=.4*sin(t)+p*2;
      clouds.scale.x=1+.6*p;
      rainbow.rotation.z=.06*sin(t*2)*p;
      spark.position.set(9*cos(pi*u),9*sin(pi*u),.2);
      spark.visible=p>.01;
      birds.visible=p>.01;
      birds.position.set(-12*u,7+7*p,4);
      water.position.y=2.5-.7*((t*2)%1);
    });
    mesh(castle,[...pennant(0,15.82,0,gold),
      ...row(5,1.65,x=>box(cream,x,7,2.5,1.15,1.34,.75)),
      box(cream,0,6.3,2.52,8.1,.81,.86),box(wood,0,7.05,2.97,1.25,1.94,.16),
      ...sides.map(k=>box(gold,k*2.65,8.32,1.48,.59,.93,.19)),
      cone(0x596895,0,3.5,0,5,2,5),cone(grass,0,6,0,5,5,.65),
      ...[-3,0,3].flatMap(x=>{
        const h=x?4:6;
        return [cone(cream,x,6+h/2,0,1.38,1.5,h),cone(x?blue:red,x,7.5+h,0,0,1.85,3),
          box(ink,x,5+h,1.36,.54,1.25,.12),egg(gold,x,9+h,0,.29)];
      })]);
    const birds=mesh(castle,repeat(3,(_,i)=>[-1,1].map(s=>
      box(cream,i*2+s*.4,i%2,i,.94,.18,.32,[0,0,s*.48]))));
    const clouds=mesh(castle,repeat(9,a=>egg(cream,5*cos(a),5.2,4*sin(a),2,1.1,1.6)));
    const rainbow=mesh(castle,[red,gold,grass,teal,plum].map((c,i)=>ring(c,10-i*.5,.27,pi)),0,6,-2);
    const spark=mesh(rainbow,[egg(cream,0,0,0,.65)],0,0,0,glow);
    const water=mesh(castle,[box(teal,0,0,4,2.2,7,.7),box(cream,.5,0,4.4,.25,6,.2),
      ...row(5,1.23,(y,i)=>egg(cream,i%2?.71:-.78,y,4.48,.17,.39,.13))]);
    mesh(coast,[egg(cream,-35,.1,-59,2.8,.55,1.9)]);
  });
  jobs.push(()=>{
    // 只在本次地圖探索中記錄進度，不影響課程或成績。
    const clues = ["先點冒出彩煙的火山。", "再點紅白帆的海盜船。", "最後回到寶箱，看看找到了什麼！"];
    let step = -1, reward = false;
    function hunt(action) {
      if (action === "chest") {
        reward = step === 2;
        if (reward) {
          step = -1;
          window.AvatarSystem?.toast("找到金幣了！你依序執行了三個步驟。到演算法山挑戰二分搜尋吧！","info",4800);
          return;
        }
        if (step < 0) step = 0;
      } else if (step < 0) return;
      else if ((step === 0 && action === "volcano") || (step === 1 && action === "ship")) step++;
      window.AvatarSystem?.toast("尋寶任務："+clues[step],"info",4200);
    }
    const volcano=actor("volcano",71,0,-12,[7,7,7,3],(_,t,p)=>{
      smoke.visible=p>.01;
      smoke.position.y=8+7*p;
      smoke.scale.setScalar(p);
      smoke.rotation.y=t;
    },()=>hunt("volcano"));
    mesh(volcano,[...island(7),
      ...repeat(7,(a,i)=>box(i%2?red:gold,3.78*sin(a),4.23,3.78*cos(a),.41,5.55,.23,[-.5*cos(a),0,.5*sin(a)])),
      ...repeat(11,(a,i)=>egg(i%2?ink:0xad6849,5.65*sin(a),1.8,5.65*cos(a),.6,.76,.64)),cone(0x874554,0,4,0,2,5.4,6),cone(red,0,7,0,1.8,2.5,1.3),
      cone(gold,0,7.7,0,1.4,1.5,.2),...pine(4,2),...pine(-4,2)]);
    const smoke=mesh(volcano,repeat(6,(a,i)=>egg([pink,gold,teal][i%3],2*cos(a),i*.75,2*sin(a),1.35)));
    const treasure=actor("treasure",70,0,17,[5,5,5,2],(_,t,p)=>{
      lid.rotation.x=-1.55*p;
      coins.position.y=3.8+3*p;
      coins.visible=reward && p>.1;
    },()=>hunt("chest"));
    mesh(treasure,[...island(5),...pennant(-3,2.55,0,plum),
      box(ink,0,3,1.5,.23,.44,.12),...row(4,.88,x=>egg(gold,x,1.84,2.37,.32,.11,.32)),
      ...sides.map(k=>box(gold,k*1.56,2.7,0,.28,1.94,2.88)),...pine(-2,-2),...pine(2,-2),box(wood,0,2.6,0,4,1.9,2.6),
      box(gold,0,3,1.34,.9,.85,.2),...[-1,1].map(s=>box(gold,s*1.5,2.6,0,.25,2,2.7))]);
    const lid=mesh(treasure,[box(red,0,.38,1.3,4.1,.85,2.7),box(gold,0,.8,1.3,4.2,.16,2.8)],0,3.5,-1.3);
    const coins=mesh(treasure,repeat(5,(a,i)=>egg(gold,cos(a),i*.32,sin(a),.42,.42,.12)),0,0,0,glow);
    const ship=actor("pirate",65,0,33,[6,6,4,4],(g,t,p)=>{
      g.rotation.z=.08*sin(t*1.7);
      flag.scale.x=.4+p;
      sail.position.y=4.3+p;
      ribbons.visible=p>.01;
      ribbons.position.y=6+4*p;
      ribbons.scale.setScalar(p);
    },()=>hunt("ship"));
    mesh(ship,[...row(5,1.28,x=>[egg(gold,x,.75,1.8,.37,.37,.2),egg(ink,x,.75,1.98,.25,.25,.08)]),
      box(0xe89e54,0,1.82,0,8.2,.26,2.6),box(red,-2.8,2.16,0,1.75,.57,1.8),
      ...sides.map(k=>box(cream,1.48,7.53,.19,1.65,.14,.09,[0,0,k*.48])),
      egg(wood,0,.55,0,5,1.55,2),box(wood,0,4,0,.3,8,.3)]);
    const sail=mesh(ship,[box(cream,0,0,0,4.6,4,.3),
      box(red,0,0,.18,.65,4,.15),box(red,0,0,.18,4.6,.65,.15)]);
    const flag=mesh(ship,[box(ink,1.5,0,0,3,1.6,.15),egg(cream,1.5,0,.08,.58,.5,.1)],0,7.5,0);
    const ribbons=mesh(ship,repeat(14,(a,i)=>box([red,gold,jade][i%3],5*cos(a),i%3,4*sin(a),.27,1,.2,[0,0,a])));
  });
  // 南側礁湖
  jobs.push(()=>{
    const whaleParts = color=>[egg(color,0,1,0,4.5,2.55,2.9),egg(cream,0,.3,.38,4.1,1.88,2.68),
      egg(color,-4,1,0,2.6,1.26,1.46),...[-1,1].flatMap(s=>[
        egg(ink,2.32,1.65,2.35*s,.29),egg(cream,2.44,1.77,2.6*s,.09),
        egg(pink,2,1.15,2.63*s,.43,.17,.12),egg(cream,-1.6,2.79,1.47*s,.48,.17,.27),
        egg(cream,-2.38,2.52,1.38*s,.24,.15,.21),egg(color,-6,2,s*1.12,1.08,.38,1.85,[0,-s*.62,0]),
        egg(color,0,1,s*2.84,1.67,.41,1.12,[.35*s,0,.13])])];
    const whale=actor("lagoon-whale",-56,0,43,[6,3,3],(g,t,p)=>{
      g.position.y=.38*sin(t*1.65)+p;
      g.rotation.z=.09*sin(t*2)+p*.25;
      jet.visible=p>.01;
      jet.scale.setScalar(p);
    },g=>spawnSplash(g.position.x,g.position.z,1));
    mesh(whale,whaleParts(blue));
    const jet=mesh(whale,[cone(teal,0,2,0,.5,.22,4),...repeat(10,(a,i)=>egg(cream,2*cos(a),4+sin(i*3),2*sin(a),.4,.7,.4))],0,3,0);
    const sky=actor("sky-whale",0,0,0,[6,3,3],(g,t,p,n,u,dist)=>{
      const a=t*.065;
      g.visible=dist>70;
      g.position.set(74*sin(a),17+1.6*sin(t)+6*p,69*cos(a));
      g.rotation.set(0,Math.atan2(69*sin(a),74*cos(a)),.09*sin(t)+.25*p,"YXZ");
    });
    mesh(sky,[...whaleParts(plum),...[-1,1].flatMap(s=>[egg(cream,-1,2,s*4,2,.45,3,[s*-.38,0,0]),
      egg(gold,-2,2,s*5,1.3,.35,2,[s*-.4,0,0])])]);
    const pod=actor("dolphin-pod",48,0,52,[6,3,4],(g,t,p)=>{
      g.position.y=.55*sin(t*2)+4.6*p;
      g.rotation.z=.2*cos(t*2)+.55*p;
    },g=>spawnSplash(g.position.x,g.position.z,1));
    mesh(pod,[-1,0,1].flatMap(i=>{
      const x=i*3.25,z=i*2;
      return [egg(0x659bcd,x,0,z,2.12,1,.93),egg(cream,x+.25,-.25,z,1.88,.79,.88),
        ...sides.map(k=>egg(blue,x-.24,-.05,z+k*.92,.74,.16,.42,[0,-.47*k,0])),egg(cream,x+1.9,-.1,z,.86,.26,.35),
        cone(blue,x,1,z,0,.46,1.3),egg(blue,x-2,0,z,.6,.22,1),egg(ink,x+1,.3,z+.72,.17)];
    }));
    const reef=actor("coral",25,0,69,[6,4,5],(_,t,p)=>{
      school.scale.setScalar(1+1.6*p);
      school.rotation.y=t*.46;
    });
    mesh(reef,[...repeat(10,(a,i)=>egg(i%2?teal:plum,3.8*cos(a),.72,3*sin(a),.52,.68,.5)),egg(0x397b94,0,-.15,0,5,1,4),...repeat(7,(a,i)=>{
      const x=3*cos(a),z=2*sin(a), c=[red,pink,gold][i%3];
      return [egg(c,x,1,z,.38,2,.4),...[-1,1].map(s=>egg(c,x+.62*s,1.7,z,.33,1.15,.33,[0,0,-.65*s]))];
    })]);
    const school=mesh(reef,repeat(5,a=>[
      egg(gold,4*cos(a),.52,4*sin(a),.32,.31,.68,[0,-a,0]),
      egg(red,4*cos(a)+.73*sin(a),.52,4*sin(a)-.73*cos(a),.1,.37,.26,[0,-a,0]),
      egg(cream,4*cos(a),.52,4*sin(a),.34,.33,.13,[0,-a,0])]));
    const cave=actor("sea-cave",-24,0,69,[5,5,4],(_,t,p)=>{
      bubbles.visible=p>.01;
      bubbles.position.y=5*p;
      bubbles.rotation.y=t;
    });
    mesh(cave,[...row(7,.39,a=>egg(teal,3.28*sin(a),3.28*cos(a),1.5,.21)),
      ...sides.flatMap(k=>[cone(plum,k*3.52,1.33,1.2,.06,.71,2.8),cone(teal,k*4.35,1.13,.74,0,.5,1.94)]),
      ring(0x486799,3,1.5,pi),egg(ink,0,0,0,2.5,2.6,1),egg(grass,0,4,0,2.6,.67,1.5)]);
    const bubbles=mesh(cave,repeat(9,(a,i)=>egg(teal,cos(a)*2,i*.45,2+sin(a),.34)),0,0,0,glow);
    const jelly=actor("jellies",0,0,73,[6,4,4],(g,t,p,n)=>{
      g.position.y=.75+.42*sin(t*2)+3*p;
      g.scale.y=1+.12*sin(t*3);
      lights.material=n>.4?glow:toyMaterial;
    });
    const lights=mesh(jelly,[-1,0,1].flatMap(i=>{
      const c=[teal,pink,plum][i+1];
      return [egg(c,i*3,1,i,1.3,1,1.3),egg(cream,i*3-.39,1.75,i+.46,.29,.18,.25),
        ...sides.map(k=>egg(ink,i*3+.37*k,1,i+1.22,.11,.15,.11)),...[-1,0,1].map(s=>egg(c,i*3+.6*s,0,i,.15,1.2,.2))];
    }));
    let fact=0;
    const facts=["1 Byte（位元組）等於 8 bits（位元）。","螢幕上的顏色可以用紅、綠、藍三個色光通道表示。","二分搜尋需要先把資料排好順序。"];
    const bottle=actor("message",-73,0,-26,[3,3,3],(g,t,p)=>{
      g.position.y=.68+.28*sin(t*2)+2*p;
      g.rotation.z=-.61+.12*sin(t);
    },()=>window.AvatarSystem?.toast(facts[fact++%facts.length],"info",4500));
    mesh(bottle,[cone(gold,0,2.12,0,.74,.73,.27),egg(cream,-.59,.98,.9,.16,.54,.15),
      ...sides.map(k=>box(wood,k*.36,.09,1.32,.93,.09,.11,[0,0,.48*k])),egg(teal,0,0,0,1.25,1.8,1.25),cone(teal,0,1.6,0,.6,.63,1.6),
      cone(wood,0,2.6,0,.55,.5,.6),box(cream,0,0,1.16,1.6,1.46,.2),box(red,0,0,1.32,1,.22,.1)]);
  });

  let updateRail;
  jobs.push(()=>{
    updateRail=steamRail({T,root,box,egg,cone,mesh,glow,repeat,pickGeo,pickMaterial,targets,small,reduced});
  });
  jobs.push(()=>{
    // 海上纜車
    mesh(coast,[-1,1].map(s=>cone(ink,s*21,6,-71,.31,.55,12)).concat(box(ink,0,12,-71,43,.13,.13)));
    const cable=actor("cable-car",0,10,-71,[3,3,2],(g,t,p)=>{
      g.position.x=20*sin(t*.23);
      g.rotation.z=.09*cos(t*.23)+.27*p*sin(t*8);
    });
    mesh(cable,[box(cream,0,-1.22,0,4.13,.21,2.87),
      ...sides.map(k=>egg(ink,k*.46,1.85,0,.34,.34,.29)),box(ink,0,1,0,.2,2,.2),box(red,0,-1,0,4,1.32,2.8),box(gold,0,.84,0,4.3,.44,3),
      ...[-1,1].flatMap(s=>[box(ink,s*1.8,0,0,.23,2,2.6),egg(cream,s*.87,.1,.5,.65),
        ...[-1,1].map(d=>egg(ink,s*.87+d*.21,.18,1.12,.087))])]);
    const liner=actor("liner",-65,0,-37,[6,4,3,2],(g,t,p)=>{
      g.position.x=-65+5*sin(t*.22);g.position.y=.2*cos(t*2)+p;
      g.rotation.z=.08*p*sin(6*t);
    });
    mesh(liner,[box(0xfb5652,0,.32,0,10.2,.33,4.14),...pennant(0,4.46,0,red),
      ...row(5,1,x=>box(blue,x,3,1.54,.75,.63,.11)),
      ...sides.flatMap(k=>[cone(ink,k*1.6,5.14,0,.61,.61,.34),egg(gold,k*3.64,1.11,1.86,.82,.32,.38)]),egg(blue,0,0,0,6,1.6,2.3),box(cream,0,1.7,0,9,2,3.3),box(cream,0,3,0,6,1.25,3),
      ...[-1,1].map(s=>cone(red,s*1.6,4.4,0,.55,.64,1.8)),...repeat(7,(_,i)=>box(ink,i*1.22-3.66,1.7,1.68,.72,.76,.13))]);
    const sub=actor("submarine",73,0,-31,[5,3,3],(g,t,p)=>{
      g.position.y=.3+.42*sin(t)-3*p;
      g.position.z=-31+3*cos(t*.44);
    },g=>spawnSplash(g.position.x,g.position.z,1));
    mesh(sub,[box(blue,-3.7,.51,0,1.18,1.81,.26),box(blue,-3.7,.51,0,1.2,.22,2.94),
      ...row(3,1.64,x=>egg(cream,x,.34,1.43,.7,.7,.21)),egg(cream,3.71,.45,.4,.43),
      egg(gold,0,0,0,4.4,1.52,1.7),box(gold,0,1.4,0,2,1.5,1.4),
      box(ink,0,2.2,0,.36,2,.4),box(red,.36,3.1,0,1,.48,.5),
      ...[-1,0,1].map(s=>egg(blue,s*1.64,.34,1.52,.57,.57,.22))]);
  });
  jobs.push(()=>{
    const airport=actor("seaplane",53,0,-47,[6,4,5,1],(g,t,p,n,u)=>{
      g.position.x=53+7*sin(t*.36)+5*sin(tau*u);
      g.position.y=1+7*p;
      g.rotation.z=.35*sin(tau*u);
      prop.rotation.x=t*21;
    });
    mesh(coast,[...pennant(47,5.39,-52,red),...row(4,2,x=>box(cream,55+x,1,-51,1,.12,.3)),box(wood,53,.45,-51,17,1,2),box(cream,47,2,-52,4,4,4),
      box(red,47,4.2,-52,5,.6,5),box(blue,47,3,-49.98,3,1,.2)]);
    mesh(airport,[...sides.flatMap(k=>[box(red,0,2.45,k*4.28,1.9,.29,.57),
      box(ink,0,1,k*2.16,.14,3,.18,[k*.51,0,0]),box(teal,0,-.38,k*1.35,4,.23,1.06)]),egg(red,0,1,0,3.32,1,1),egg(ink,.55,1.83,0,1.36,.67,.8),
      box(gold,0,2.42,0,1.85,.25,10),box(red,-2.7,2,0,1.3,2,.29),
      ...[-1,1].map(s=>egg(cream,0,-.4,s*1.33,2.75,.48,.55))]);
    const prop=mesh(airport,[box(ink,0,0,0,.18,3,.23)],3.34,1,0);
    const vessel=actor("airship",0,0,0,[7,4,3],(g,t,p,n,u,dist)=>{
      g.visible=dist>70;
      g.position.set(60*sin(t*.052+1),18+sin(t)+4*p,-62+8*cos(t*.052+1));
      g.rotation.z=.1*cos(t*.8)+.17*p;
      passenger.position.y=-3.2+p;
    });
    mesh(vessel,[...sides.flatMap(k=>[egg(cream,k*3.6,0,0,.53,2.45,2.47),
      box(ink,k*1.42,-2.9,0,.11,2.24,.1,[0,0,k*.36])]),
      ...row(5,1,x=>box(gold,x,-4,.57,.16,1.04,.1)),
      box(red,-5.66,0,0,2,.29,4.9),egg(gold,0,0,0,6.5,2.8,2.8),egg(red,0,0,0,2.4,2.92,2.92),
      box(red,-5.6,0,0,2,4,.4),box(wood,0,-4,0,5,1.1,2),
      ...[-1,1].map(s=>box(wood,s*2,-3,0,.15,2,.2))]);
    const passenger=mesh(vessel,[-1,1].flatMap(s=>[egg(cream,s,0,.5,.68),...sides.map(k=>egg(ink,s+.21*k,.1,1.14,.095)),egg(blue,s,.53,.53,.69,.24,.71)]));
    const aurora = new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
    const ribbons=[];
    for(let i=0;i<3;i++) {
      const geo=new T.PlaneGeometry(100,3,44,1);
      const pos=geo.attributes.position;
      for(let k=0;k<pos.count;k++)pos.setY(k,pos.getY(k)+3*sin(pos.getX(k)*.13+i*.55));
      ribbons.push({geo,color:[0x63ffbd,teal,plum][i],pos:[0,i*3,0]});
    }
    const sky=actor("aurora",0,18,-114,null,(g,t,p,n)=>{
      g.visible=n>.1;
      aurora.opacity=n*(.38+.13*sin(t));
      g.rotation.z=.06*sin(t*.36);
      stars.visible=!reduced && t%9<2.5;
      stars.position.set(46-(t%9)*28,12-(t%9)*7,2);
    });
    mesh(sky,ribbons,0,0,0,aurora);
    mesh(sky,repeat(small?15:30,(a,i)=>box(cream,49*cos(a),7+sin(i*14)*8,1,.19,.26,.18)),0,0,0,glow);
    const stars=mesh(sky,repeat(small?2:5,(_,i)=>[
      egg(cream,i*9,i%2*5,0,.47),box(gold,i*9+3,i%2*5+.8,0,6,.16,.13,[0,0,.26])
    ]),0,0,0,glow);
  });

  let previous=-1;
  const idle=fn=>window.requestIdleCallback ? requestIdleCallback(fn,{timeout:250}) : setTimeout(fn,32);
  function build(queue,optional=false) {
    return new Promise((resolve,reject)=>{
      function step(deadline) {
        const start=performance.now();
        while (queue.length) {
          try { queue.shift()(); }
          catch(error) {
            if (optional) return reject(error);
            console.warn("外海景物未能完成",error);
          }
          if (!deadline || deadline.timeRemaining()<=4 || performance.now()-start>=4) break;
        }
        if (queue.length) idle(step);
        else resolve();
      }
      idle(step);
    });
  }

  // 等基本場景與列車就緒後才載入所選節慶，不增加原版地圖的模型下載。
  const seasons=createSeasonLayers({
    catalog:mapSeasons,
    context:{T,root,camera,box,egg,cone,mesh,mergeParts,toyMaterial,glow,
      repeat,pickGeo,pickMaterial,targets,islandRecords,small,reduced},
    build:queue=>build(queue,true)
  });
  build(jobs).then(()=>{
    coast.userData.ready=true;
    const sync=cfg=>seasons.select(seasonId(cfg?.mapSeason));
    document.addEventListener("ii:config-updated",e=>sync(e.detail));
    sync(window.CloudConfig?.get());
  });
  return (t,night,dist)=>{
    // 近看中央或主島時收起遠景。外海地標放大時保留。
    const farFromCoast = dist<58 && Math.hypot(camera.position.x,camera.position.z)<56;
    coast.visible=!farFromCoast;
    if (t-previous < 1/(small?24:40)) return;
    updateRail?.(Math.min(.5,t-previous));
    seasons.update(t,night,dist);
    previous=t;
    time=t;
    if (!farFromCoast) for (const update of actors) update(t,night,dist);
  };
}
