import { lights } from "./seasonLights.js";

const { sin, cos, PI } = Math;
const tau = PI*2, sides = [-1,1];
const red=0xf60006, ruby=0x970013, coral=0xff2711, gold=0xffa100, honey=0xffdf38,
  ivory=0xfff2bc, snow=0xfffaf1, ink=0x090923, skin=0xff9766, pink=0xff3360,
  jade=0x009978, teal=0x003b4b, turquoise=0x00d991, wood=0x78241a;
const pairs = fn => sides.flatMap(fn);

// 只在選到春節時繪製門聯與斗方。整座園區共用同一張字畫。
function paper(T, width, height, paint) {
  const canvas=document.createElement("canvas");
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext("2d");
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.font='bold 80px "BiauKai","DFKai-SB","KaiTi","Noto Serif CJK TC",serif';
  paint(ctx);
  const map=new T.CanvasTexture(canvas);
  map.encoding=T.sRGBEncoding;
  return new T.MeshBasicMaterial({map,transparent:true,alphaTest:.35,toneMapped:false});
}
function square(T, text, size) {
  const mat=paper(T,256,256,ctx=>{
    ctx.translate(128,128);
    ctx.rotate(PI/4);
    ctx.fillStyle="#d30612";
    ctx.fillRect(-90,-90,180,180);
    ctx.strokeStyle="#ffca32";
    ctx.lineWidth=5;
    ctx.strokeRect(-81,-81,162,162);
    ctx.rotate(-PI/4);
    ctx.scale(1.69,1.69);
    ctx.fillStyle="#ffe87d";
    ctx.fillText(text,0,6);
  });
  return new T.Mesh(new T.PlaneGeometry(size,size),mat);
}

export function lunarNewYear({T,root,mount,glow,camera,jobs,box,egg,cone,mesh,mergeParts,
    toyMaterial,repeat,pickGeo,pickMaterial,targets,islandRecords,small,reduced}) {
  root.name="lunar-new-year";
  const updates=[], light={time:{value:0},night:{value:0},screen:{value:1}};
  const bead=new T.IcosahedronGeometry(1);
  const gem=(color,x,y,z,w,h=w,d=w,rot)=>({
    geo:bead,color,pos:[x,y,z],scale:[w,h,d],rot,disposeSource:false
  });
  let now=0, celebrate=()=>{};
  const group=(parent,name,x=0,y=0,z=0)=>{
    const g=new T.Group();
    g.name=name;
    g.position.set(x,y,z);
    parent.add(g);
    return g;
  };
  function instances(parent,geo,material,count) {
    const m=new T.InstancedMesh(geo,material,count);
    m.frustumCulled=false;
    parent.add(m);
    return m;
  }
  // 點擊只播放本機動畫並送出祝福，不改變任何學習或獎勵紀錄。
  function tap(parent,name,x,y,z,w,h,d,blessing,action) {
    const target=new T.Mesh(pickGeo,pickMaterial);
    target.name="lunar-"+name;
    target.scale.set(w,h,d);
    target.position.set(x,y,z);
    let last=-10;
    target.userData={kind:"holiday",play(){
      if(now-last<.65) return;
      last=now;
      action();
      const text=typeof blessing==="function" ? blessing() : blessing;
      window.AvatarSystem?.toast(text,"info",3000);
    }};
    targets.push(target);
    parent.add(target);
  }
  // 縮小遠景燈籠的幾何成本，橋上與車站都用同一個低面數球體。
  const lantern=(x,y,z,r)=>[
    gem(red,x,y,z,r,1.09*r,r),
    ...pairs(k=>[
      box(gold,x,y+k*r*.91,z,r*.91,r*.22,r*.91),
      box(coral,x+k*r*.36,y,z+r*.73,.16*r,1.29*r,.19*r)]),
    box(gold,x,y-r*1.38,z,.29*r,.93*r,.29*r)];
  const ingot=(x,y,z,r)=>[
    egg(gold,x,y,z,1.39*r,.59*r,.8*r),egg(honey,x,y+.34*r,z,.76*r,.68*r,.72*r),
    ...pairs(k=>egg(gold,x+k*1.09*r,y+.3*r,z,.74*r,.39*r,.81*r,[0,0,k*.68]))];
  function drum(x,z,size=1) {
    const base=group(root,"festival-drum",x,0,z);
    mesh(base,[
      cone(ruby,0,.25,0,4.72,4.28,1.54),cone(gold,0,.99,0,4.65,4.73,.23),
      cone(red,0,1.19,0,4.4,4.6,.22),cone(ivory,0,1.34,0,4.15,4.31,.16),
      ...repeat(18,a=>gem(gold,4.57*cos(a),.54,4.57*sin(a),.22))]).scale.set(size,1,size);
    return base;
  }

  // 燕尾脊門樓、紅燈籠與梅枝。七座島只有三次繪製，位置隨島嶼上下浮動。
  jobs.push(()=>{
    const offsets=[[7.1,-1],[6.8,2.2],[6.5,3.6],[5.8,5],[-6,4.6],[-6.8,3.2],[-6.8,-.6]];
    const parts=[
      box(ruby,0,4.79,0,6,.58,1.2),box(gold,0,5.16,0,6.9,.17,2.34),
      box(teal,0,5.39,0,6.63,.39,2.31),box(jade,0,5.74,0,5.84,.34,1.51),
      box(teal,0,6,0,5.56,.3,.82),box(gold,0,6.22,0,5.8,.17,.39),
      ...pairs(k=>[
        box(red,k*1.68,2.44,0,.82,4.82,.74),box(teal,k*1.68,.22,0,1.14,.65,1.09),
        box(gold,k*1.68,.65,0,.95,.22,.94),box(gold,k*1.68,4.3,0,.98,.24,.98),
        box(teal,k*3.46,5.61,0,1.31,.47,2.33,[0,0,k*.43]),
        box(gold,k*3.36,5.27,0,1.36,.16,2.34,[0,0,k*.43]),
        gem(gold,k*3.93,6.07,0,.24,.52,.23),gem(gold,k*2.82,6.41,0,.25,.46,.26),
        ...lantern(k*2.95,4.12,.67,.79),
        box(wood,k*2.47,1.16,-.21,.2,2.58,.17,[0,0,-k*.53]),
        ...repeat(6,(a,i)=>gem(i%2?pink:0xff87a6,k*(2.86+.69*cos(a)),1.96+.63*sin(a),.32*sin(i*4),.46))
      ])
    ];
    const gates=instances(root,mergeParts(parts),toyMaterial,islandRecords.length);
    const signs=paper(T,512,512,c=>{
      c.fillStyle="#ba0012";
      c.fillRect(11,17,100,478); c.fillRect(401,17,100,478); c.fillRect(124,2,264,93);
      c.fillStyle="#ffde69";
      c.fillText("迎 春",256,54);
      for(let i=0;i<4;i++) {
        c.fillText("春回大地"[i],451,91+i*114);
        c.fillText("福滿人間"[i],61,91+i*114);
      }
    });
    const words=instances(root,new T.PlaneGeometry(4.42,4.35),signs,islandRecords.length);
    const local=new T.Object3D(), dots=[], colors=[];
    for(const {index,group:g} of islandRecords) {
      for(const k of sides) {
        dots.push(g.position.x+offsets[index][0]+k*2.95,7.22,g.position.z+offsets[index][1]+1.41);
        colors.push(0xffb120);
      }
    }
    lights(T,root,dots,colors,2.18,light);
    updates.push(()=>{
      for(const {index,group:g} of islandRecords) {
        const [x,z]=offsets[index];
        local.position.set(g.position.x+x,g.position.y+3.04,g.position.z+z);
        local.updateMatrix();
        gates.setMatrixAt(index,local.matrix);
        local.position.y+=2.89; local.position.z+=.62;
        local.updateMatrix();
        words.setMatrixAt(index,local.matrix);
      }
      gates.instanceMatrix.needsUpdate=words.instanceMatrix.needsUpdate=true;
    });
  });

  jobs.push(()=>{
    const posts=[], colors=[], dots=[];
    const count=small?4:6;
    const lanterns=instances(root,mergeParts(lantern(0,0,0,.69)),toyMaterial,2*islandRecords.length*count);
    const local=new T.Object3D();
    let n=0;
    for(const {index,group:g} of islandRecords) {
      const a=g.position, b=islandRecords[(index+1)%islandRecords.length].group.position;
      const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      for(const k of sides) for(let j=0;j<count;j++) {
        const u=j/(count-1), f=(9.8+(len-19.6)*u)/len;
        const x=a.x+dx*f-k*1.44*dz/len, z=a.z+dz*f+k*1.44*dx/len, y=5.52-4.6*u*(1-u);
        posts.push(box(wood,x,y-1.12,z,.11,1.28,.11));
        local.position.set(x,y,z);
        local.updateMatrix();
        lanterns.setMatrixAt(n++,local.matrix);
        dots.push(x,y+.18,z+.45);
        colors.push(0xffae13);
      }
    }
    mesh(root,posts);
    lights(T,root,dots,colors,1.56,light);
  });

  jobs.push(()=>{
    const rail=root.parent.getObjectByName("steam-rail");
    if(!rail) return;
    const canopy=new T.Mesh(mergeParts([
      box(red,0,3.61,3.94,4.22,.16,1.2),
      ...pairs(k=>[box(gold,0,3.66,3.94+k*.57,4.2,.11,.09),
        box(ruby,k*1.68,2.1,3.9,.25,2.32,.25),...lantern(k*1.43,3.01,4.67,.42)])
    ]),toyMaterial);
    for(const rec of islandRecords) {
      const station=rail.getObjectByName("platform-"+rec.id);
      if(station) mount(station).add(canopy.clone());
    }
    mesh(mount(rail.getObjectByName("locomotive")),[
      ...repeat(9,a=>gem(red,2.58,1.67+.53*sin(a),.53*cos(a),.31)),
      egg(gold,2.83,1.67,0,.19,.38,.38)]);
    for(const name of ["train","mail-coach"]) {
      mesh(mount(rail.getObjectByName(name)),[
        box(ruby,0,2.95,0,4.81,.15,1.9),
        ...pairs(k=>[box(gold,0,3.03,k*.9,4.86,.08,.12),
          ...pairs(j=>lantern(j*1.84,2.53,k*1.09,.32))]),
        ...(name==="mail-coach"?ingot(0,3.34,0,.94):[])]);
    }
  });

  jobs.push(()=>{
    const base=drum(-21.6,7);
    const god=group(base,"caishen",0,1.41,0);
    god.rotation.y=.21;
    // 官帽兩側烏紗翅、玉石、金邊紅袍、鬍鬚和捧元寶的雙手。
    mesh(god,[
      ...pairs(k=>[egg(ink,k*1.36,.53,.36,1.04,.62,1.55),
        egg(ruby,k*2.24,2.85,1.14,1.44,1.71,1.25,[0,0,k*.45]),
        egg(gold,k*2.38,3.28,2.03,1.18,1.04,.63),
        egg(skin,k*2.11,3.39,2.36,.89,.87,.86)]),
      cone(red,0,2.67,0,1.96,2.96,4.12),cone(gold,0,.8,0,2.94,3.03,.33),
      cone(ink,0,1.78,0,2.74,2.84,.52),box(gold,0,1.86,2.75,1.16,.89,.25),
      egg(jade,0,1.86,2.94,.33,.32,.17)]);
    const head=group(god,"official-hat",0,6.94,-.28);
    mesh(head,[
      egg(ink,0,.28,-.51,3.58,3.28,2.85),egg(skin,0,0,.29,3.39,2.99,2.94),
      egg(red,0,2.54,-.28,3.75,2.34,3.13),cone(ruby,0,4.07,-.38,1.91,2.24,1.53),
      cone(gold,0,4.89,-.38,1.9,1.93,.27),egg(jade,0,5.23,-.38,.73,.62,.73),
      cone(gold,0,1.76,-.12,3.74,3.7,.4),cone(ruby,0,2.15,-.12,3.68,3.75,.56),
      egg(gold,0,2.49,3.37,.97,1.01,.42),egg(turquoise,0,2.49,3.67,.64,.7,.31),
      egg(ink,0,-2.2,2.13,1.31,1.53,.66),egg(ruby,0,-1.47,2.83,.67,.55,.29),
      egg(pink,0,-1.67,3.02,.43,.21,.19),
      ...pairs(k=>[
        egg(ink,k*4.32,2.21,-.34,1.9,.56,.61,[0,0,k*.25]),
        egg(gold,k*5.48,2.48,.13,.51,.33,.21),egg(red,k*5.52,1.89,.1,.26,.49,.23),
        egg(skin,k*3.28,-.23,.51,.66,.82,.53),
        egg(gold,k*1.72,2.54,2.68,.54,.23,.46,[0,0,k*.53]),
        egg(ink,k*1.24,1,2.94,.63,.15,.16,[0,0,k*.16]),
        egg(ink,k*1.29,.27,3,.28,.39,.23),egg(snow,k*1.27+.05,.39,3.18,.095),
        egg(pink,k*2,-.32,2.65,.47,.27,.17),
        egg(ink,k*.74,-.87,3.19,.98,.38,.33,[0,0,-k*.29]),
        egg(ink,k*1.51,-.94,3.01,.48,.22,.19,[0,0,k*.59])]),
      egg(0xff7945,0,-.46,3.34,.47,.39,.37)
    ]);
    const treasure=mesh(god,ingot(0,0,0,1.41),0,3.65,3.13);
    const coins=instances(god,mergeParts([egg(honey,0,0,0,.6,.6,.14),box(ruby,0,0,0,.36,.36,.32)]),glow,8);
    const coin=new T.Object3D();
    let tapped=-10;
    tap(god,"caishen",0,5,0,4.48,6.13,4.3,"財神爺送福！祝你新的一年，知識滿滿、靈感多多！",()=>{tapped=now;});
    updates.push(t=>{
      const u=Math.min(1,(t-tapped)/2.38), joy=sin(PI*u);
      head.rotation.x=-.48+(reduced?0:.06*sin(2*t)+.43*joy*sin(tau*u));
      head.rotation.z=reduced?0:.075*cos(1.8*t);
      treasure.position.y=3.47+(reduced?0:.17*cos(2*t)+1.26*joy);
      coins.visible=u<1;
      if(!coins.visible) return;
      for(let i=0;i<8;i++) {
        const a=i*tau/8;
        coin.position.set(6.44*cos(a)*joy,4+joy*(5+5*sin(a)),4+joy*cos(2*a));
        coin.rotation.set(-.6,reduced?0:4*tau*u+a,PI/4);
        coin.scale.setScalar(joy);
        coin.updateMatrix();
        coins.setMatrixAt(i,coin.matrix);
      }
      coins.instanceMatrix.needsUpdate=true;
    });
  });

  jobs.push(()=>{
    const base=drum(21.6,7);
    const lion=group(base,"dancing-lion",0,1.4,0);
    mesh(lion,[
      egg(red,0,3.11,-1.28,3.09,2.82,3.22),
      ...pairs(k=>[
        egg(gold,k*2.35,3.57,-1.98,1.03,1.79,1.91),
        ...pairs(j=>[egg(red,k*1.87,1.64,j*1.92,.96,1.54,.93),egg(gold,k*1.87,.59,j*1.92+.27,1.05,.58,1.22),
          egg(snow,k*1.87,1.12,j*1.92,1.14,.53,1.21)])]),
      ...repeat(14,a=>gem(snow,2.99*cos(a),2.51+.39*sin(a*4),3.06*sin(a)-1.22,.81))
    ]);
    const head=group(lion,"lion-head",0,6.96,.52);
    mesh(head,[
      egg(red,0,.24,-.3,4.23,3.59,3.14),
      ...repeat(18,a=>egg(snow,3.92*cos(a),3.13*sin(a)+.27,.89,.87,.86,.86)),
      egg(gold,0,2.88,1.91,1.35,1.37,.73),egg(jade,0,2.89,2.5,.89,.89,.31),
      egg(honey,0,2.94,2.82,.5,.51,.22),cone(gold,0,4.08,0,.21,.79,2.16),
      egg(pink,0,5.09,0,.69),
      ...pairs(k=>[
        egg(red,k*3.65,2.48,-.12,1.49,1.17,.89,[0,0,k*.78]),
        egg(gold,k*3.91,2.66,.55,.88,.78,.39),
        egg(gold,k*1.86,.82,2.54,1.79,1.83,.7),
        egg(ink,k*1.86,.82,2.89,1.59,1.56,.67),
        egg(snow,k*1.86,.82,3.22,1.34,1.34,.53),
        egg(jade,k*1.71,.85,3.49,1.05,1.08,.48),
        egg(ink,k*1.69,.84,3.74,.83,.89,.42),
        egg(snow,k*1.69-.24,1.16,4.12,.31),egg(snow,k*1.69+.21,.63,4.12,.14),
        ...[0,1,2,3].map(i=>egg(snow,k*(.97+i*.81),2.06+.53*sin(i*1.44),3.02,.74,.62,.61)),
        egg(snow,k*2.63,-1.27,2.07,1.36,1.07,1.08),
        egg(pink,k*3.07,-.96,2.84,.64,.54,.41),
        egg(red,k*.73,-.73,3.68,1.01,.72,.75),
        egg(ruby,k*.73,-.61,4.32,.47,.29,.2)]),
      egg(gold,0,-1.57,2.94,2.96,.53,1.54),
      box(snow,0,-1.95,3.64,3.67,.58,.74)
    ]);
    const jaw=mesh(head,[
      egg(ink,0,0,1.47,2.86,.48,1.52),egg(red,0,-.2,2.13,2.69,.42,1.29),
      egg(gold,0,-.48,1.73,2.87,.41,1.53),
      ...[-3,-2,-1,0,1,2,3].map(i=>egg(snow,i*.64,-1.28+.1*i*i,2.48-.07*i*i,.56,1.21,.55))
    ],0,-2.14,1);
    const ball=mesh(base,[
      egg(red,0,0,0,1.04),...repeat(6,a=>gem(gold,.82*sin(a),.82*cos(a),0,.41,.41,.85)),
      ...pairs(k=>egg(pink,k*1.16,0,0,.65,.28,.41,[0,0,k*.64]))]);
    let tapped=-10;
    tap(lion,"lion",0,5.49,0,4.77,6.3,4.2,"醒獅跳樁接繡球！祝你步步高升，闖關順利！",()=>{tapped=now;});
    updates.push(t=>{
      const u=Math.min(1,(t-tapped)/2.48), hop=Math.abs(sin(3*PI*u))*(1-u*.6);
      const beat=reduced?0:t*3.4;
      lion.position.y=1.41+(reduced?0:hop*5.22);
      lion.rotation.y=-.28+(reduced?0:.18*sin(beat*.55)+sin(2*tau*u)*.49);
      head.rotation.x=-.49+.09*cos(beat);
      head.rotation.z=.14*sin(beat*.58)+(reduced?0:.33*sin(tau*u));
      jaw.rotation.x=.11+.16*sin(beat*1.6)+hop*.34;
      ball.position.set(-3.24+(reduced?0:6.48*sin(tau*u)),2.44+(reduced?0:11*sin(PI*u)),3.29);
      ball.rotation.z=reduced?0:tau*3*u;
    });
  });

  // 舞龍隊踏雲巡遊。每節龍身取樣同一條路徑，舞者與手上的竿子跟著龍身的波形移動。
  jobs.push(()=>{
    const flight=group(root,"dragon-dance");
    flight.visible=false;
    const head=group(flight,"dragon-head");
    const pearl=mesh(flight,[egg(honey,0,0,0,1.28),egg(ivory,0,0,1.09,.53),
      ...repeat(8,a=>gem(red,1.24*cos(a),1.24*sin(a),0,.43,.45,.63))],0,0,0,glow);
    mesh(head,[
      egg(jade,0,0,0,2.58,2.31,2.69),
      egg(ruby,0,-1.36,2.44,1.48,.62,1.99),egg(honey,0,-1.74,2.74,1.53,.36,1.86),
      egg(turquoise,0,-.45,2.79,1.65,.86,1.84),egg(gold,0,-.36,4.05,1.64,.77,.83),
      egg(red,0,1.91,1.27,.64,.74,.82),
      ...repeat(12,a=>gem(red,2.41*cos(a),2.41*sin(a),-.71,.95,1.02,1.91,[-.67*sin(a),.67*cos(a),0])),
      ...pairs(k=>[
        egg(gold,k*1.61,2.2,-1.34,.34,1.67,.38,[-.63,0,-k*.28]),
        egg(honey,k*2.01,2.83,-1.56,.3,.9,.26,[.54,0,-k*.59]),
        egg(gold,k*2.38,1.16,-.72,.69,.43,1.65,[.51,-k*.38,0]),
        egg(ink,k*1.38,.67,1.93,1.04,1.11,.72),egg(snow,k*1.36,.69,2.26,.87,.95,.67),
        egg(ink,k*1.28,.68,2.73,.55,.66,.43),egg(ivory,k*1.3,.93,3.07,.21),
        egg(red,k*1.64,1.67,2.08,1.34,.37,.54,[0,0,k*.41]),
        egg(ruby,k*.71,-.05,4.68,.39,.27,.2),cone(snow,k*1.1,-1.27,3.86,.24,.02,.88),
        egg(gold,k*2.27,-.53,3.94,1.63,.13,.14,[0,0,k*.16]),
        egg(gold,k*3.79,.02,3.94,.15,.49,.16,[0,0,-k*.45]),
        gem(coral,k*.69,-2.41,3.41,.42,1.22,.47,[-.4,0,k*.28])]),
      gem(red,0,-2.64,3.66,.57,1.52,.58,[-.49,0,0])
    ]);
    const count=14, dancers=5;
    const scales=instances(flight,mergeParts([
      egg(jade,0,0,0,1.59,1.42,1.48),egg(gold,.59,0,0,.57,1.5,1.56),
      egg(honey,0,-.76,0,1.29,.75,1.13),
      ...pairs(k=>gem(turquoise,-.36,0,k*1.23,.87,.7,.41)),
      gem(red,0,1.43,0,.69,1.04,.55,[0,0,.54])]),toyMaterial,count);
    const troupe=instances(flight,mergeParts([
      egg(snow,0,-1.29,0,1.59,.44,.91),
      ...pairs(k=>[gem(snow,k*1.03,-1.22,0,.94,.64,.67),
        gem(ink,k*.31,-.99,0,.29,.46,.41),gem(red,k*.56,.17,.41,.31,.47,.44)]),
      box(wood,0,1.36,.72,.13,3.24,.13),cone(red,0,-.37,0,.49,.68,1.02),
      egg(skin,0,.59,0,.66,.68,.67),egg(red,0,.99,0,.75,.51,.73),
      cone(gold,0,.99,0,.76,.81,.14),...pairs(k=>gem(ink,k*.24,.57,.61,.084,.12,.1))
    ]),toyMaterial,dancers);
    const tail=mesh(flight,[...pairs(k=>gem(red,-1.41,k*.71,0,2.36,.67,.67,[0,0,-k*.43])),
      gem(honey,-1.32,0,0,2.73,.64,.6)]);
    const local=new T.Object3D();
    let tapped=-10;
    function dance() {tapped=now;celebrate();}
    const blessing="金龍追珠，煙火齊放！祝你龍騰虎躍，創意無限！";
    tap(head,"dragon",0,0,1,3.52,3.51,3.87,blessing,dance);
    tap(pearl,"pearl",0,0,0,2.16,2.16,2.16,blessing,dance);
    updates.push((t,night,dist)=>{
      flight.visible=dist>56;
      if(!flight.visible) return;
      const time=reduced?0:t, u=Math.min(1,(t-tapped)/3.6), jump=reduced?0:sin(PI*u);
      const phase=time*.092+.33;
      for(let i=-1;i<=count;i++) {
        const a=phase-i*.053;
        const lift=camera.aspect<.95 ? Math.max(0,cos(a))*5 : 0;
        const wave=time*2.1-i*.68;
        const r=33+1.24*sin(wave*.78);
        const x=r*sin(a), y=18.9+lift+1.49*sin(wave)+jump*(7+3*cos(i*.64-tau*u)), z=r*cos(a);
        if(i===-1) {
          pearl.position.set(36*sin(a+.14),y+.3,36*cos(a+.14));
          pearl.rotation.y=a+.56;
          pearl.rotation.z=time*2;
        } else if(i===0) {
          head.position.set(x,y,z);
          head.rotation.set(-.48+.12*cos(wave),a+.56,.16*cos(wave*.72),"YXZ");
        } else {
          const rScale=1.09-.56*(i/count)**3;
          local.position.set(x,y,z);
          local.rotation.set(0,a,.29*cos(wave));
          local.scale.setScalar(rScale);
          local.updateMatrix();
          scales.setMatrixAt(i-1,local.matrix);
          if(i===count) {
            tail.position.copy(local.position);
            tail.rotation.copy(local.rotation);
          }
        }
        if(i>=0 && i%3===0) {
          local.position.set(x,y-3.65,z);
          local.rotation.set(0,a+.39,.09*sin(wave));
          local.scale.setScalar(1.15);
          local.updateMatrix();
          troupe.setMatrixAt(i/3,local.matrix);
        }
      }
      scales.instanceMatrix.needsUpdate=troupe.instanceMatrix.needsUpdate=true;
    });
  });

  jobs.push(()=>{
    const base=drum(-62.4,3,.91);
    base.rotation.y=.43;
    const packet=group(base,"lucky-envelope",0,5.76,0);
    packet.rotation.x=-.46;
    mesh(packet,[box(ruby,0,0,-.58,6.41,8.36,.88),box(red,0,-.64,.25,6.46,7.21,.55),
      ...pairs(k=>[box(honey,3.03*k,-.67,.55,.11,6.91,.07),box(gold,0,k*3.44-.67,.55,6.14,.11,.07),
        ...ingot(2.29*k,-3.64,1.26,.64)])]);
    const flap=mesh(packet,[box(coral,0,-1.09,.32,6.46,2.34,.77),
      egg(coral,0,-1.91,.38,3.22,1.27,.47),egg(gold,0,-3.04,.84,.69,.69,.19)],0,4.12,.25);
    const sign=square(T,"福",3.96);
    sign.position.set(0,-.99,.67);
    packet.add(sign);
    const prize=mesh(packet,ingot(0,0,0,1.39));
    const wishes=["新春大吉！願你每次除錯，都多學會一招。","福氣到！願你的每一行程式，都讓好點子成真。","好事成雙！和同學分享一個新發現吧！"];
    let tapped=-10, i=0;
    tap(packet,"envelope",0,0,0,4.52,5.46,2.27,()=>wishes[i++%wishes.length],()=>{tapped=now;});
    updates.push(t=>{
      const u=Math.min(1,(t-tapped)/3);
      const open=Math.min(1,2.73*sin(PI*u));
      flap.rotation.x=-(reduced?1.6:2.42)*open;
      prize.visible=open>.03;
      prize.position.y=3.11+4.57*open;
      prize.scale.setScalar(open);
      prize.rotation.y=reduced?0:tau*u;
    });
  });

  jobs.push(()=>{
    const base=drum(62.4,3,.91);
    base.rotation.y=-.44;
    mesh(base,[...pairs(k=>[box(wood,k*3.16,6.79,0,.39,11.09,.39),
      ...lantern(k*3.17,10.36,.81,.84),...ingot(k*2.73,1.86,1.02,.89)]),
      box(red,0,11.97,0,7.85,.52,.56),box(gold,0,12.31,0,8.23,.18,.71)]);
    const sign=square(T,"春",4.67);
    sign.position.set(0,11.88,.56);
    sign.rotation.x=-.41;
    base.add(sign);
    const fuse=group(base,"firecrackers",0,9.96,.39);
    const sticks=[box(ruby,0,-4,0,.27,8.14,.27)];
    for(let j=0;j<8;j++) {
      const y=-.64-.92*j;
      for(const k of sides) {
        const rot=[0,0,k*.93];
        sticks.push({...cone(j%2?coral:red,k*1.14,y,0,.49,.49,2.36),rot});
        for(const d of sides) sticks.push({...cone(gold,k*(1.14+d*.74),y-d*.55,0,.51,.51,.19),rot});
      }
    }
    mesh(fuse,sticks);
    const sparks=mesh(fuse,repeat(16,(a,i)=>gem(i%3?honey:pink,2.19*cos(a),1.62*sin(a),.21*cos(a*5),.19,.38,.19,[0,0,a])),0,0,1,glow);
    let tapped=-10;
    tap(base,"crackers",0,7.25,.47,4.39,6.69,3.42,"劈哩啪啦，迎新春！再點一次鞭炮，看看天空的煙火。",()=>{tapped=now;celebrate();});
    updates.push(t=>{
      const u=Math.min(1,(t-tapped)/2.19);
      fuse.rotation.z=reduced?0:.09*sin(t*1.7)+.14*sin(19*t)*sin(PI*u);
      sparks.visible=u<1;
      sparks.position.y=-8+7.7*u;
      sparks.rotation.z=reduced?0:u*9;
    });
  });

  jobs.push(()=>{
    const wish=square(T,"福",3.26);
    for(const k of sides) {
      const float=drum(k*37,54,.69);
      const lamp=group(float,"wish-lantern",0,7.63,0);
      lamp.rotation.order="YXZ";
      lamp.rotation.y=-k*.38;
      lamp.rotation.x=-.72;
      const core=mesh(lamp,[egg(red,0,0,0,2.76,2.79,2.76),
        ...repeat(12,a=>egg(coral,1.71*cos(a),0,1.71*sin(a),1.22,2.69,1.22)),
        ...pairs(j=>[cone(gold,0,j*2.58,0,1.41,1.41,.29),cone(ruby,0,j*2.92,0,1.21,1.21,.42)]),
        box(gold,0,-3.56,0,.23,1.14,.23),gem(honey,0,-3.99,0,.45),
        cone(red,0,-4.76,0,.29,.69,1.34)]);
      const seal=wish.clone();
      seal.position.set(0,.51,2.94);
      seal.rotation.x=-.17;
      lamp.add(seal);
      const shine=lights(T,lamp,[0,1.97,2.4],[0xffc020],2.6,light);
      let tapped=-10;
      tap(lamp,k===1?"luck":"peace",0,0,0,3.12,4.28,3.13,
        k===1?"福燈高照！願你和同學合作愉快。":"點亮平安燈，祝你新年平安健康！",()=>{tapped=now;});
      updates.push(t=>{
        const u=Math.min(1,(t-tapped)/3.24), rise=sin(PI*u);
        lamp.position.y=7.63+(reduced?0:.49*sin(t*1.41+k)+8*rise);
        lamp.rotation.z=reduced?0:.12*sin(t*1.61+k);
        core.rotation.y=reduced?0:tau*u;
        shine.material.uniforms.size.value=2.6+rise*5;
      });
    }
  });

  // 外海祈福天燈以一次繪製呈現。錯開高度，平緩上升，迴圈兩端縮小收起。
  jobs.push(()=>{
    const count=small?12:26;
    const local=new T.Object3D();
    const sky=instances(root,mergeParts([
      cone(0xff3b04,0,0,0,1.19,.89,2.45),cone(0xffae0b,0,-.81,0,1.02,.84,.96),
      cone(ruby,0,-1.27,0,.85,.83,.16),gem(honey,0,-1.28,0,.65,.42,.65),
      cone(0xff6813,0,1.31,0,.87,1.19,.21)
    ]),glow,count);
    updates.push((t,night,dist)=>{
      sky.visible=dist>66;
      if(!sky.visible) return;
      for(let i=0;i<count;i++) {
        const phase=(i*.382+(reduced?0:t/43))%1;
        const a=2.2*(2*i/count-1)+PI;
        const r=72+sin(i*17)*7;
        local.position.set(r*sin(a)+2*cos(tau*phase),3+phase*28,r*cos(a));
        local.rotation.z=.14*cos(i+tau*phase);
        local.scale.setScalar(Math.min(1,sin(PI*phase)*4)*(.85+.29*sin(i*7)));
        local.updateMatrix();
        sky.setMatrixAt(i,local.matrix);
      }
      sky.instanceMatrix.needsUpdate=true;
    });
  });

  jobs.push(()=>{
    const show=fireworks(T,root,small,reduced);
    celebrate=()=>show.launch(now);
    updates.push(show.update);
    bead.dispose();
  });

  return (t,night,dist)=>{
    now=t;
    light.night.value=night;
    light.time.value=reduced?0:t;
    light.screen.value=innerHeight*Math.min(1.6,window.devicePixelRatio || 1);
    for(const update of updates) update(t,night,dist);
  };
}

// 兩側煙火共用一個點精靈批次。尾跡採樣同一顆火星稍早的位置，不逐幀生成粒子。
function fireworks(T,root,small,reduced) {
  const seeds=[], colors=[], origins=[];
  const palette=[[0xff3368,0xffd43c],[0xffbc13,0xff1762],[0x65ffff,0xff4696]];
  const bursts=small?2:3, rays=small?24:48, trail=small?4:7;
  for(let b=0;b<bursts;b++) {
    for(let j=0;j<rays;j++) {
      const angle=tau*j/rays;
      const speed=(j%3===1?6.4:10.4)+sin(j*13);
      const c=new T.Color(palette[b][j%3===1?1:0]);
      for(let i=0;i<trail;i++) {
        origins.push(b===2?0:(b?49:-49),b===2?40:36,b===2?-42:-36);
        seeds.push(cos(angle)*speed,sin(angle)*speed,i/trail,b*.23);
        colors.push(c.r,c.g,c.b);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(origins,3));
  geometry.setAttribute("seed",new T.Float32BufferAttribute(seeds,4));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const uniforms={age:{value:0},size:{value:1},night:{value:0},motion:{value:reduced?0:1}};
  const points=new T.Points(geometry,new T.ShaderMaterial({
    uniforms,vertexColors:true,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 seed;
      uniform float age,size,motion;
      varying vec4 light;
      void main() {
        float time=age-seed.w;
        float t=max(0.,time-.47-.28*seed.z);
        float reach=1.31*(1.-exp(-1.78*t));
        vec2 xy=seed.xy*mix(.8,reach,motion);
        xy.y-=2.31*t*t*motion;
        vec3 pos=position+vec3(xy.x,.7*xy.y,-.71*xy.y);
        float fade=smoothstep(0.,.08,t)*(1.-smoothstep(.92,1.95,t));
        if(time<.47 && motion>0.){
          pos.y+=42.*(time-.47-.25*seed.z);
          fade=step(0.,time)*step(9.0,seed.x)*step(abs(seed.y),.1);
        }
        light=vec4(mix(color,vec3(1.),.36*(1.-seed.z)),fade*(1.-seed.z));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
        gl_PointSize=size*(1.-.48*seed.z);
      }`,
    fragmentShader:`
      varying vec4 light;
      uniform float night;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(light.rgb,light.a*(1.-smoothstep(.21,.68+night*.3,r)));
      }`
  }));
  root.add(points);
  points.name="lunar-fireworks";
  points.frustumCulled=false;
  points.visible=false;
  let start=-100;
  return {
    launch(t){start=t;},
    update(t,night,dist){
      if(!reduced && dist>75 && t-start>(night>.5?8:19)) start=t;
      points.visible=dist>56 && t-start<3.6;
      uniforms.age.value=t-start;
      uniforms.night.value=night;
      uniforms.size.value=(small?5:6)*Math.min(1.6,window.devicePixelRatio||1);
    }
  };
}
