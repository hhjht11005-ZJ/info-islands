// 與海洋共用材質、時間和點擊判定。所有模型朝本地 +Z 前進。
export function createParkVisitors({
  THREE, root, walkers, mergeParts, oval, bar, toyMaterial, seaFriend, polar,
  waveY, spawnSplash, helicopter, pickGeo, pickMaterial, targets
}) {
  const ink = 0x102540, milk = 0xfff4d4, mango = 0xffb627, mint = 0x20e5be;
  const red = 0xf84456, blue = 0x2479cd, sides = [-1, 1];
  const mesh = parts => new THREE.Mesh(mergeParts(parts), toyMaterial);
  const tau = Math.PI * 2;
  let now = 0;
  function register(group, name, radius, height, type) {
    const hit = new THREE.Mesh(pickGeo, pickMaterial);
    hit.name = name;
    hit.position.y = height;
    hit.scale.set(...radius);
    hit.userData.kind = type;
    hit.userData.play = () => { group.userData.tapped = now; };
    group.add(hit);
    targets.push(hit);
  }
  const age = group => now - (group.userData.tapped ?? -Infinity);
  const pulse = (group, seconds) => Math.sin(Math.PI * Math.min(1, age(group) / seconds));

  // 兩隻小鳥各自在半座吊橋上活動，與沿全橋走動的旅客錯開。
  function bird(color) {
    const parts = [
      oval(color,[0,.51,0],[.52,.54,.51]),
      oval(milk,[0,.38,.24],[.4,.36,.33]),
      oval(0xff7521,[0,.6,.51],[.2,.09,.16]),
      oval(blue,[0,.28,0],[.54,.09,.51]),
      oval(color,[0,1,-.05],[.1,.22,.1],[-.4,0,0])
    ];
    for (const s of sides) {
      parts.push(oval(ink,[.21*s,.72,.43],[.064,.09,.06]),
        oval(milk,[.21*s,.76,.48],[.025,.03,.024]),
        oval(0xff9782,[.32*s,.61,.38],[.08,.04,.05]),
        oval(color,[.47*s,.45,-.04],[.14,.24,.32],[.5,0,.25*s]),
        oval(0xff7928,[.21*s,.07,.05],[.16,.085,.22]));
    }
    return mesh(parts);
  }
  const birds = [bird(mango), bird(0xff8195)];
  const chicks = [];
  walkers.forEach(({root:traveller,pA,pB,bridgeYaw}, i) => {
    register(traveller,"bridge-traveller",[.78,1.05,.78],.92,"walker");
    birds.forEach((model,j) => {
      const group = model.clone();
      traveller.parent.add(group);
      register(group,"bridge-chick",[.7,.76,.7],.51,"walker");
      chicks.push({group,pA,pB,bridgeYaw,j,phase:i*1.9+j*2.2});
    });
  });
  function walk(t) {
    for (const {group,pA,pB,bridgeYaw,j,phase} of chicks) {
      const cycle=t*.45+phase, u=.26+.48*j+.17*Math.sin(cycle);
      const step=Math.sin(9*t+phase), jump=pulse(group,1.15);
      group.position.lerpVectors(pA,pB,u);
      group.position.x+=.58*Math.cos(bridgeYaw);
      group.position.z-=.58*Math.sin(bridgeYaw);
      group.position.y=2.89-2.88*u*(1-u)+.12*Math.abs(step)+2.6*jump;
      group.rotation.set(-.12*jump,bridgeYaw+Math.PI*THREE.MathUtils.smoothstep(-Math.cos(cycle),-.16,.16)
        +tau*THREE.MathUtils.smoothstep(age(group),0,1.15),step*.13,"YXZ");
    }
  }

  const sealParts = [
    oval(0x80b7d5,[0,.22,-.36],[1,.84,1.58]),
    oval(0xb2def1,[0,.88,.55],[1.03,1,.97]),
    oval(milk,[0,.7,1.3],[.7,.45,.33]),
    oval(ink,[0,.92,1.61],[.18,.12,.1]),
    oval(red,[0,.35,.46],[1.06,.2,.97])
  ];
  for (const s of sides) {
    sealParts.push(bar(milk,[s*.29,.41,1.37],[.46,.11,.08]),
      bar(ink,[s*.57,.7,1.55],[.48,.03,.036],[0,0,s*.12]),
      oval(ink,[s*.46,1.15,1.36],[.125,.16,.1]),
      oval(milk,[s*.44,1.22,1.44],[.04,.05,.035]),
      oval(0xff8793,[s*.7,.87,1.23],[.15,.09,.08]),
      oval(0x6b9aba,[s*.98,.24,-.2],[.36,.18,.85],[0,-.64*s,0]),
      oval(0x6b9aba,[s*.33,.35,-1.78],[.36,.14,.64],[.35,-.55*s,0]));
  }
  const seal = mesh(sealParts);
  const seals = [1,2,4,6].map((gap,i)=>{
    // 南側兩隻留在鐵路內灣，避開橋下、平交道及主島標籤。
    const home = gap===2 || gap===4
      ? new THREE.Vector3(gap===2 ? 12 : -12,0,23)
      : polar(gap===1 ? 10 : (gap+.5)*360/7-90,26);
    const friend=seaFriend("play-seal",home,i*1.61,1.8);
    friend.group.add(seal.clone());
    return friend;
  });
  function swim(t) {
    for (const f of seals) {
      const {group,home,phase,tapTime}=f;
      const a=t*.47+phase, x=home.x+2.6*Math.sin(a), z=home.z+2*Math.cos(a);
      const u=Math.min(1,(t-tapTime)/2.5);
      const dive=Math.sin(tau*u);
      group.position.set(x,waveY(x,z,t)*.3+.13*Math.sin(t*3+phase)+3*dive,z);
      group.rotation.set(-.13+.94*Math.sin(Math.PI*u)*(-Math.cos(tau*u)),
        Math.atan2(2.6*Math.cos(a),-2*Math.sin(a)),.13*Math.sin(a*4),"YXZ");
      if (u < .5) f.splash = true;
      if (f.splash && u >= .5) {
        spawnSplash(x,z,.85);
        f.splash = false;
      }
    }
  }

  // 滑翔機的白翼、珊瑚紅翼尖與尾翼合併為單一網格。
  const sail = [
    oval(milk,[0,0,0],[.46,.49,2.9]),
    oval(ink,[0,.32,1.5],[.42,.4,1.05]),
    bar(red,[0,.51,-2.5],[.16,1.16,.85],[.28,0,0]),
    bar(mango,[0,.44,-1.25],[.21,.18,1.24]),
    bar(milk,[0,.83,-2.54],[2.55,.14,.56])
  ];
  const craft = [bar(ink,[0,-.67,.31],[.73,.64,.7]),oval(blue,[0,-.69,.69],[.26,.26,.14]),oval(mint,[0,0,0],[1.1,.69,.96]), oval(ink,[0,.07,.65],[.9,.48,.54]),
    oval(milk,[0,-.51,0],[.83,.34,.78])];
  const propellers=[];
  for (const s of sides) {
    sail.push(oval(s>0?mint:red,[s*5.23,.59,-.06],[.14,.12,.18]),bar(milk,[2.4*s,.29,.25],[4.88,.16,1.16],[0,s*.12,s*.09]),
      bar(red,[4.97*s,.57,-.07],[.6,.19,1.17],[0,s*.12,s*.09]),
      bar(mango,[4.32*s,.48,0],[.34,.2,1.18],[0,s*.12,s*.09]));
    craft.push(bar(ink,[s*.87,-.68,0],[.15,.64,.15]),bar(ink,[s*.87,-1,0],[.15,.14,1.38]),oval(mint,[.33*s,.13,1.15],[.105,.15,.08]),
      bar(ink,[0,.04,0],[4.2,.18,.23],[0,s*.69,0]));
    for (const d of sides) {
      craft.push(oval(mango,[s*1.6,.16,d*1.3],[.37,.32,.37]));
      const rotor=mesh([bar(milk,[0,0,0],[1.96,.075,.16]),bar(ink,[0,0,0],[.16,.08,1.96])]);
      rotor.position.set(s*1.6,.52,d*1.3);
      propellers.push(rotor);
    }
  }
  const glider=mesh(sail), drone=mesh(craft);
  drone.add(...propellers);
  root.add(glider,drone);
  register(glider,"sky-glider",[5.3,.75,1.32],.25,"air");
  register(drone,"sky-drone",[2.55,1.12,2.2],0,"air");
  register(helicopter,"sky-helicopter",[1.65,1.6,2.17],0,"air");
  function fly(t,scale) {
    glider.visible=drone.visible=scale>.12;
    if (!glider.visible) return;
    glider.scale.setScalar(scale);
    drone.scale.setScalar(scale);
    const a=-.107*t+2.3, b=.16*t+.29;
    const roll=THREE.MathUtils.smoothstep(age(glider),0,2.5);
    glider.position.set(51*Math.cos(a),24+1.7*Math.sin(2*a)+5*pulse(glider,2.5),39*Math.sin(a));
    glider.rotation.set(-.07,Math.atan2(51*Math.sin(a),-39*Math.cos(a)),.21+tau*roll,"YXZ");
    const lift=pulse(drone,1.7);
    drone.position.set(29*Math.cos(b),12+.5*Math.sin(3*t)+6*lift,27*Math.sin(2*b));
    drone.rotation.set(.08,b+tau*THREE.MathUtils.smoothstep(age(drone),0,1.7),.12*Math.cos(b),"YXZ");
    propellers.forEach((prop,i)=>{prop.rotation.y=t*(i%2?24:-24);});
    const hello=pulse(helicopter,1.8);
    helicopter.position.y+=4*hello;
    helicopter.rotation.z+=.58*hello*Math.sin(9*t);
  }
  return (t,scale) => {
    now=t;
    walk(t);
    swim(t);
    fly(t,scale);
  };
}
