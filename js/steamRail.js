// 七島依地圖方位環行。累計里程不歸零，跨圈時車輪與連桿才會連續。
const {sin, cos, PI} = Math;
export const ids = ["data", "algo", "code", "create", "citizen", "sys", "ai"];
const names = ["資料海灣", "演算法山", "程式森林島", "創作協作島", "數位公民島", "電腦探險島", "AI 智慧島"];
const pierSide = [1,-1,1,-1,1,-1,1];
const radius = 35, length = 2*PI*radius;
const spacing = length/ids.length;
const stops = ids.map((_,i)=>i*spacing);
const crossingS = 1.5*spacing; // 演算法山與程式森林島之間
const dwell = 5, travel = 6, period = dwell + travel;
const ease = u => {
  u = Math.min(1, Math.max(0,u));
  return u*u*(3-2*u);
};

export function railPoint(s, out = {}) {
  const yaw = (s-crossingS)/radius;
  out.x = radius*sin(yaw);
  out.z = radius*cos(yaw);
  out.yaw = yaw;
  return out;
}

export function timetable(seconds, out = {}) {
  const leg = Math.floor(seconds/period);
  const current = leg % ids.length, next = (current+1) % ids.length;
  const phase = seconds % period;
  out.station = phase < dwell ? current : -1;
  out.next = next;
  out.phase = phase;
  out.current = current;
  out.s = spacing*(leg+ease((phase-dwell)/travel));
  const distance = Math.abs(out.s%length-crossingS);
  out.red = distance < 13.8;
  out.gate = ease((distance-9.6)/3.8);
  out.door = ease((phase-.1)/.55) * ease((dwell-.1-phase)/.55);
  return out;
}

export function steamRail({T,root,box,egg,cone,mesh,glow,repeat,pickGeo,pickMaterial,targets,small,reduced}) {
  const rail = new T.Group();
  rail.name = "steam-rail";
  const navy=0x153654, black=0x203044, red=0xe63238, cream=0xfff2cf, brass=0xffb838,
    wood=0xbb7044, mint=0x19bb9a, glass=0x65dcf9, white=0xffffff, blue=0x2382d4;
  const sides=[-1,1], palette=[blue,brass,mint,red,0xff8a65,0x4fb3ff,0xff6fb5];
  const state=timetable(0), point={};
  const group=(parent,name,x=0,y=0,z=0)=>{
    const g=new T.Group();
    g.name=name;
    g.position.set(x,y,z);
    parent.add(g);
    return g;
  };
  function place(g,s) {
    const {x,z,yaw}=railPoint(s,point);
    g.position.set(x,2,z);
    g.rotation.y=yaw;
  }
  function pick(g,name,x,y,z,w,h,d,play) {
    const hit=new T.Mesh(pickGeo,pickMaterial);
    hit.name="coast-"+name;
    hit.position.set(x,y,z);
    hit.scale.set(w,h,d);
    hit.userData={kind:"rail",play};
    g.add(hit);
    targets.push(hit);
  }

  // 木枕、雙鋼軌和海中橋墩共用一次繪製。
  const track=[];
  const count = Math.ceil(length/1.12);
  for(let i=0;i<count;i++) {
    const {x,z,yaw}=railPoint((i+.5)*length/count,point);
    const rot=[0,yaw,0];
    track.push(box(wood,x,1.77,z,.42,.18,2.26,rot),
      box(navy,x,1.56,z,1.2,.23,1.7,rot));
    for(const k of sides) track.push(box(0x91acbd,x+k*.7*sin(yaw),1.91,z+k*.7*cos(yaw),1.2,.18,.15,rot));
    if(i%5===1) track.push(box(0x50788d,x,.58,z,.55,1.85,1.42,rot),box(cream,x,1.31,z,.88,.24,2.1,rot));
  }
  mesh(rail,track);

  // 車站的 +Z 面朝島岸，候車區與車門同高。
  const platforms=stops.map((s,i)=>{
    const g=group(rail,"platform-"+ids[i]);
    place(g,s);
    const trim=palette[i], sign=pierSide[i];
    const parts=[box(wood,0,.62,2.83,8,.5,3.5),box(cream,0,.94,2.83,8,.16,3.5),
      box(brass,0,1.04,1.34,7.9,.05,.18),box(wood,sign*2.7,.73,5.74,1.8,.28,3.3),
      box(trim,0,3.39,3.94,4,.22,1.05),box(navy,0,3.15,3.94,3.8,.26,.92),
      box(wood,0,1.47,3.67,2.5,.2,.5),box(wood,0,1.82,3.98,2.5,.58,.13)];
    for(const k of sides) {
      parts.push(box(white,k*1.68,2.09,3.9,.21,2.35,.21),
        ...[0,1,2,3].map(j=>box(red,k*1.68,1.29+j*.5,3.9,.23,.24,.23)),box(brass,k*1.68,2.92,3.42,.23,.26,.26),
        box(navy,k*3.4,-.77,3,.48,2.6,1.4),box(wood,k*.91,1.25,3.67,.17,.46,.34),
        box(wood,sign*2.7+k*.87,1.4,5.74,.09,.1,3.2));
      for(const z of [4.4,6.9]) parts.push(box(wood,sign*2.7+k*.87,1.12,z,.1,.64,.1));
    }
    for(let j=-2;j<=2;j++) parts.push(box(cream,j*.8,3.52,3.94,.39,.06,1.05));
    // 棚頂積雪、金鈴及冬青緞帶。
    parts.push(box(white,0,3.61,3.94,4.11,.16,1.19),
      ...sides.map(k=>box(red,k*.33,3.93,3.78,.71,.51,.44,[0,0,k*.39])),
      cone(brass,0,3.71,3.42,.16,.32,.52));
    // 站牌以一至七顆鉚釘標記站序。
    parts.push(box(navy,-sign*3.45,1.84,3,.12,1.7,.12),box(trim,-sign*3.45,2.65,3,1.4,.73,.19));
    for(let j=0;j<=i;j++) parts.push(egg(cream,-sign*3.45+(j-i/2)*.18,2.67,3.12,.075));
    for(let j=0;j<6;j++) parts.push(box(0xe29458,sign*2.7,.92,4.6+j*.46,1.69,.13,.39));
    mesh(g,parts);
    pick(g,"station-"+ids[i],0,2,3,4.3,1.8,2,()=>show(i));
    return g;
  });

  // 中段平交道，兩側護欄先降下，末節車通過才放行。
  const crossing=group(rail,"crossing",0,2,radius);
  const boardwalk=[box(wood,0,-.22,0,2.5,.39,11),box(wood,0,-.22,-6,4,.4,2.4),
    box(wood,0,-.22,6,4,.4,2.4)];
  for(const k of sides) {
    boardwalk.push(box(navy,k*1.38,1.23,k*2, .2,2.7,.2),box(black,k*1.38,1.96,k*2,.76,1.42,.55),
      box(navy,0,-1,k*5.5,.55,2,.68),box(brass,k*1.38,.45,k*2,.38,.87,.4));
    for(const d of sides) boardwalk.push(box(cream,k*1.38,2.98,k*2,1.35,.19,.13,[0,0,d*.68]),
      box(cream,d*.75,.02,k*3.7,.16,.05,2.7));
  }
  for(const k of sides) {
    boardwalk.push(box(wood,0,.63,k*7.07,3.91,.14,.16));
    for(const d of sides) boardwalk.push(box(navy,d*1.78,.42,k*7,.19,1.09,.19),
      egg(brass,d*1.78,1,k*7,.23));
  }
  mesh(crossing,boardwalk);
  const gates=sides.map(k=>{
    const g=group(crossing,"barrier",k*1.38,.76,k*2.31);
    mesh(g,Array.from({length:8},(_,i)=>box(i%2?black:brass,-k*(i+.5)*.335,0,0,.335,.15,.15)));
    return g;
  });
  const lamps=[red,0x28ff8b].map((c,i)=>mesh(crossing,sides.flatMap(k=>sides.map(d=>
    egg(c,k*1.38,2.27-i*.62,k*2+d*.29,.25,.25,.1))),0,0,0,glow));

  // 以本地 X 軸為車頭方向。車廂在彎道上各自循軌道轉向。
  const coach=group(rail,"train"), engine=group(rail,"locomotive"), rear=group(rail,"mail-coach");
  const cylinder=(c,x,y,z,r,h,rot)=>({geo:new T.CylinderGeometry(r,r,h,12),color:c,pos:[x,y,z],rot});
  const boiler=(c,x,r,w)=>cylinder(c,x,1.75,0,r,w,[0,0,PI/2]);
  mesh(engine,[box(red,0,.97,0,5.1,.35,1.88),boiler(navy,.57,.74,3.36),boiler(black,2.26,.77,.18),
    boiler(brass,2.38,.49,.08),boiler(red,2.44,.31,.08),...[-.83,.58,1.96].map(x=>boiler(brass,x,.77,.11)),
    cone(black,1.61,2.9,0,.39,.24,1.19),cone(brass,1.61,3.43,0,.45,.43,.18),
    cone(brass,.15,2.55,0,.32,.32,.48),egg(brass,.15,2.8,0,.32,.24,.32),
    box(red,-1.7,1.89,0,1.54,1.95,1.75),box(black,-1.7,3,0,1.97,.26,2.1),
    box(brass,-1.7,2.85,0,1.89,.12,2),box(red,2.56,.62,0,.46,.41,2),
    ...sides.flatMap(k=>[box(cream,-1.7,2.24,k*.884,1.08,.93,.06),
      box(glass,-1.7,2.25,k*.93,.88,.72,.06),box(brass,.56,1.57,k*.77,3.19,.1,.1)]),
    ...[-2,-1,0,1,2].map(i=>box(brass,2.66,.61,i*.37,.15,.68,.09,[0,0,.42]))]);
  // 車頭花圈與燈共用一次繪製。
  mesh(engine,[egg(0xfff593,2.36,2.48,0,.24),
    ...repeat(12,(a,i)=>egg(i%3?0x00783c:0xdb0006,2.52,1.75+.56*cos(a),.56*sin(a),.18)),
    ...sides.map(k=>box(0xff0000,2.67,1.25,k*.19,.18,.26,.37,[k*.45,0,0]))],0,0,0,glow);
  const doors=[];
  for(const car of [coach,rear]) {
    const paint=car===coach?mint:blue;
    const parts=[box(black,0,.76,0,5.13,.26,1.53),box(paint,0,1.25,0,4.65,.81,1.86),
      box(cream,0,2.13,0,4.65,1.08,1.79),box(red,0,2.77,0,4.94,.27,2.04),
      box(brass,0,2.59,0,4.79,.12,1.99),box(black,0,1.76,.948,1.02,1.65,.04)];
    for(const k of sides) {
      parts.push(box(brass,0,1.38,k*.94,4.61,.09,.08));
      for(const x of [-1.83,-.96,.96,1.83]) parts.push(box(navy,x,2.08,k*.91,.72,.78,.07),
        egg(cream,x,2,k*.95,.26,.26,.14),egg(black,x+.08,2.03,k*1.09,.045));
    }
    parts.push(box(white,0,2.94,0,4.81,.11,1.89));
    if(car===rear) {
      for(const j of [-1,0,1]) {
        const x=j*1.27, h=j===0?1.25:.89;
        parts.push(box([red,mint,blue][j+1],x,3+h/2,0,1.16,h,1.18),
          box(brass,x,3+h/2,0,1.19,h+.05,.19),box(brass,x,3+h/2,0,.19,h+.05,1.21));
      }
    }
    mesh(car,parts);
    doors.push(mesh(car,[box(paint,0,0,0,.98,1.64,.07),box(glass,0,.32,.05,.62,.65,.04),box(brass,.34,0,.05,.08,.22,.04)],0,1.78,1));
  }
  const wheels=[];
  for(const car of [engine,coach,rear]) {
    const drive=car===engine, r=drive ? .63 : .45;
    for(const x of drive?[-1.42,0,1.42]:[-1.54,1.54]) {
      const parts=[cylinder(black,0,0,0,r,1.58,[PI/2,0,0])];
      for(const k of sides) parts.push(cylinder(red,0,0,k*.81,r*.84,.09,[PI/2,0,0]),
        ...repeat(4,a=>box(brass,0,0,k*.87,1.45*r,.066,.06,[0,0,a/2])),
        cylinder(cream,0,0,k*.9,.12,.1,[PI/2,0,0]));
      wheels.push({m:mesh(car,parts,x,r,0),r});
    }
  }
  const rods=mesh(engine,sides.flatMap(k=>[box(cream,0,0,k*.99,2.87,.15,.1),
    ...[-1.42,0,1.42].map(x=>egg(brass,x,0,k*1.05,.13,.13,.07))]));
  const steam=Array.from({length:small?4:7},(_,i)=>mesh(rail,[egg(i%2?white:0xdbe6eb,0,0,0,1)]));
  for(const car of [coach,rear,engine]) pick(car,car.name,0,1.65,0,2.65,1.65,1.35,()=>show(-1));

  // 月台乘客先下後上，待車門完全閉合才發車。
  function passenger(g,c) {
    return mesh(g,[egg(c,0,.36,0,.32,.38,.28),egg(cream,0,.88,0,.43,.39,.39),
      box(c,0,1.17,0,.82,.14,.81),egg(c,0,1.24,0,.36,.16,.36),
      ...sides.flatMap(k=>[egg(black,k*.15,.9,.36,.056,.075,.045),
        box(navy,k*.15,.08,0,.2,.15,.26),egg(cream,k*.34,.44,0,.1,.14,.11)])]);
  }
  const waiting=platforms.map((p,i)=>passenger(p,palette[i]));
  const arriving=passenger(rail,red);
  const walker=passenger(crossing,blue);
  const rider=passenger(coach,brass);
  rider.scale.setScalar(.68);
  rider.position.set(-1.8,1.55,.99);
  rider.visible=false;
  let selected=null, riding=false, previous="", elapsed=0, burst=0;
  const panel=document.createElement("div");
  panel.id="steamTicket";
  panel.style.cssText="display:none;position:absolute;bottom:max(72px,10%);left:50%;transform:translateX(-50%);width:max-content;max-width:94%;background:#113656f5;border:2px solid #ffe3a2;border-radius:20px;padding:9px 12px;box-shadow:0 6px 18px #00255455;color:white;font:bold 14px system-ui;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;pointer-events:auto;z-index:5";
  const label=document.createElement("span");
  label.setAttribute("role","status");
  panel.append(label);
  function button(title,click) {
    const b=document.createElement("button");
    b.type="button";
    b.textContent=title;
    b.style.cssText="cursor:pointer;background:#ffd369;color:#163551;border:0;border-radius:14px;padding:8px 13px;font:inherit;min-height:38px";
    b.onclick=click;
    panel.append(b);
    return b;
  }
  const action=button("上車",()=>{
    const i=state.station;
    if(i<0 || state.door<.99 || (selected!==-1 && selected!==i)) return;
    if(riding) {
      close();
      window.focusIsland(ids[i],"順序");
    } else {
      riding=true;
      selected=-1;
      refresh();
    }
  });
  const cancel=button("關閉",()=>{close();window.resetCameraToPanorama();});
  cancel.style.background="#fff4d9";
  function close() {
    selected=null;
    rider.visible=riding=false;
    panel.style.display="none";
    previous="";
  }
  function show(i) {
    if (!riding) selected=i;
    burst=elapsed;
    panel.style.display="flex";
    refresh();
  }
  function refresh() {
    if(selected===null) return;
    const i=state.station;
    const key=[selected,riding,i,state.next,state.door>=.99].join("/");
    if(key===previous) return;
    previous=key;
    const available=i>=0 && (selected===-1 || selected===i);
    label.textContent="🚂 "+(available?names[i]+"站 · 往"+names[state.next]:
      (selected>=0?names[selected]+"站候車 · ":"")+"下一站 "+names[state.next]);
    action.hidden=!available || state.door<.99;
    action.textContent=riding?"下車進島":"上車";
    cancel.textContent=riding?"結束搭乘":"關閉";
    rider.visible=riding;
  }
  const stage=document.getElementById("island3dStage");
  stage.append(panel);
  document.addEventListener("ii:logout",close);
  document.addEventListener("keydown",e=>{if(selected!==null && e.key==="Escape") cancel.click();});
  const look=new T.Vector3(), eye=new T.Vector3();
  root.userData.followTrain=(camera,controls,dt,interrupted)=>{
    if(selected===null) return;
    if(interrupted) {close();return;}
    const target=selected<0?coach:platforms[selected];
    look.copy(target.position);
    look.y+=1.2;
    // 固定鏡頭在月台一側，轉彎時緩慢跟隨。
    const yaw=target.rotation.y+.27;
    eye.set(sin(yaw),.92,cos(yaw)).setLength(Math.max(23,16/camera.aspect)).add(look);
    const a=1-Math.exp(-dt*(reduced?3:6));
    controls.target.lerp(look,a);
    camera.position.lerp(eye,a);
  };
  root.userData.endTrainRide=close;
  root.add(rail);

  let smokePhase=0, drift=0;
  return (dt)=>{
    elapsed+=dt;
    timetable(elapsed,state);
    const {s,station,phase,red:stop,gate,door}=state;
    place(engine,s+5.08);
    place(coach,s);
    place(rear,s-5.08);
    for(const {m,r} of wheels) m.rotation.z=-s/r;
    rods.position.set(.33*cos(s/.63),.63-.33*sin(s/.63),0);
    doors[0].position.x=door;
    gates[0].rotation.z=gate*1.46;
    gates[1].rotation.z=-gate*1.46;
    lamps[0].visible=stop;
    lamps[1].visible=!stop;
    // 列車離開平交道後，小旅客在綠燈期間往返。
    const leg=state.current;
    const across = leg===2 ? ease((phase-.2)/4.4) : leg===3 ? 1 : leg===4 ? 1-ease((phase-.2)/4.4) : 0;
    walker.position.set(.23,.08+.08*Math.abs(sin(elapsed*9)),10*across-5);
    walker.rotation.y=leg===4 || leg===3 ? PI : 0;
    smokePhase+=dt*(station<0 ? .78 : .49);
    const wind=station<0 ? 3.6 : .65;
    drift+=(wind-drift)*(1-Math.exp(-3*dt));
    for(let i=0;i<steam.length;i++) {
      const u=(smokePhase+i/steam.length)%1;
      const puff=steam[i];
      const trail=1.61-u*drift;
      puff.position.set(engine.position.x+trail*cos(engine.rotation.y)+u*.6,
        5.6+u*(elapsed-burst<1.5?5.8:3.7),engine.position.z-trail*sin(engine.rotation.y)+u*.3*sin(i));
      puff.scale.setScalar((.24+.69*u)*Math.min(1,(1-u)*5,u*9));
    }
    for(let i=0;i<waiting.length;i++) {
      const u=station===i?ease((phase-2.5)/1.75):0;
      const v=station===-1?ease((phase-dwell)/1.6):1;
      const npc=waiting[i];
      npc.visible=u<1;
      npc.position.set(-pierSide[i]*1.32*(1-ease(u*1.7)),1.04+.09*Math.abs(sin(phase*10))*sin(PI*u),2.38-1.86*ease((u-.35)/.65));
      npc.rotation.y=PI;
      // 下一位乘客從棧橋走來。
      if(station===-1 && i===leg) {
        npc.position.set(pierSide[i]*(2.7-4.02*ease((v-.54)/.46)),1.04,5.5-3.12*ease(v/.54));
      }
    }
    arriving.visible=station>=0 && phase>.67 && phase<4.7;
    if(arriving.visible) {
      const u=ease((phase-.67)/3.7), sign=pierSide[station];
      arriving.position.set(sign*2.7*ease((u-.23)/.39),1.04+.08*Math.abs(sin(phase*10)),.72+1.66*ease(u/.25)+4.22*ease((u-.62)/.38));
      arriving.position.applyQuaternion(coach.quaternion).add(coach.position);
      arriving.rotation.y=coach.rotation.y;
      arriving.scale.setScalar(Math.min(1,(4.7-phase)*4));
    }
    refresh();
  };
}
