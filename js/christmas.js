// 和外海共用閒置建模佇列、時鐘、選取系統及材質。所有飾品只出現在 3D 地圖。
const { sin, cos, PI } = Math;
const tau = PI * 2;
const red=0xe5020c, berry=0x8e0010, gold=0xffa007, cream=0xffefac, snow=0xf7ffff,
  pine=0x00482e, mint=0x00ab65, ice=0x51c8ff, ink=0x080f21, rose=0xff3656, wood=0x69270b;
const bulbs=[0xff1723,0xffd62d,0x21ffb6,0xffefff,0x64afff];
const sides=[-1,1];

// 六角雪晶與近遠景雪點共用一張小貼圖、一次繪製。用螢幕座標避免鏡頭跟車時雪花橫飛。
function snowfall(T,root,small) {
  const image=document.createElement("canvas");
  image.width=image.height=64;
  const ctx=image.getContext("2d");
  ctx.translate(32,32);
  ctx.strokeStyle="white";
  ctx.lineWidth=3.4;
  ctx.lineCap="round";
  for(let i=0;i<6;i++) {
    ctx.rotate(PI/3);
    ctx.beginPath();
    ctx.moveTo(0,0); ctx.lineTo(0,29);
    for(const d of sides) {
      ctx.moveTo(0,15); ctx.lineTo(d*8,22);
      ctx.moveTo(0,10); ctx.lineTo(d*8.66,5);
    }
    ctx.stroke();
  }
  const geo=new T.BufferGeometry();
  const count=small ? 114 : 246;
  const seed=new Float32Array(count*3);
  for(let i=0;i<count;i++) {
    seed[i*3]=(i*.754877666)%1;
    seed[i*3+1]=(i*.569840296)%1;
    seed[i*3+2]=(i*.381966011)%1;
  }
  geo.setAttribute("position",new T.BufferAttribute(seed,3));
  const uniforms={flake:{value:new T.CanvasTexture(image)},time:{value:0},scale:{value:1}};
  const points=new T.Points(geo,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,depthTest:false,
    vertexShader:`
      uniform float time,scale;
      varying float layer,alpha;
      void main(){
        float d=position.z;
        float y=fract(position.y-time*(.022+.046*d));
        float x=fract(position.x+.016*sin(7.*position.y+time*(.4+.4*d))+time*.006);
        layer=step(.91,d);
        alpha=(.36+.53*d)*smoothstep(0.,.12,min(y,1.-y));
        gl_Position=vec4(x*2.-1.,y*2.-1.,0.,1.);
        gl_PointSize=scale*mix(1.6+3.6*d,11.+95.*(d-.91),layer);
      }`,
    fragmentShader:`
      uniform sampler2D flake;
      varying float layer,alpha;
      void main(){
        float a=1.-smoothstep(.18,.5,length(gl_PointCoord-.5));
        if(layer>.5) a=texture2D(flake,gl_PointCoord).a;
        gl_FragColor=vec4(.96,1.,1.,a*alpha);
      }`
  }));
  points.name="holiday-snow";
  points.frustumCulled=false;
  points.renderOrder=7; // 雪花在島名與操作提示下方。
  root.add(points);
  return t=>{
    uniforms.time.value=t;
    uniforms.scale.value=Math.min(1.6,window.devicePixelRatio || 1)*(small ? .84 : 1);
  };
}

// 每顆彩燈的亮心與光暈在同一個點精靈中繪製，不使用即時點光源。
function lights(T,parent,positions,colors,size,uniforms) {
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(colors.flatMap(c=>new T.Color(c).toArray()),3));
  const points=new T.Points(geo,new T.ShaderMaterial({
    uniforms:{...uniforms,size:{value:size}},vertexColors:true,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time,size,night,screen;
      varying vec3 tint;
      varying float shine;
      void main(){
        tint=color;
        shine=.8+.2*sin(time*2.+dot(position,vec3(.7,1.,.5)));
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(screen*size*projectionMatrix[1][1]*length(modelMatrix[0].xyz)/max(1.,-eye.z),5.,54.);
      }`,
    fragmentShader:`
      uniform float night;
      varying vec3 tint;
      varying float shine;
      void main(){
        float r=2.*length(gl_PointCoord-.5);
        float core=1.-smoothstep(.21,.33,r);
        float halo=pow(max(0.,1.-r),2.)*(.38+night);
        gl_FragColor=vec4(mix(tint,vec3(1.),.45*night*core),max(core,halo)*shine);
      }`
  }));
  parent.add(points);
  return points;
}

export function christmas({T,root,mount,glow,camera,jobs,box,egg,cone,mesh,mergeParts,toyMaterial,repeat,
                           pickGeo,pickMaterial,targets,islandRecords,small,reduced}) {
  const park=new T.Group();
  park.name="christmas";
  root.add(park);
  const light={time:{value:0},night:{value:0},screen:{value:1}};
  const bright=new T.MeshBasicMaterial({vertexColors:true,fog:false,toneMapped:false});
  const updates=[];
  // 重複的小裝飾使用二十面體，保留大角色的圓潤輪廓。
  const bead=new T.IcosahedronGeometry(1);
  const gem=(color,x,y,z,w,h=w,d=w,rot)=>({
    geo:bead,color,pos:[x,y,z],scale:[w,h,d],rot,disposeSource:false
  });
  const tinyLights=[],tinyColors=[];
  let now=0;
  function group(parent,name,x=0,y=0,z=0) {
    const g=new T.Group();
    g.name=name;
    g.position.set(x,y,z);
    parent.add(g);
    return g;
  }
  function touch(parent,name,x,y,z,w,h,d,play) {
    const hit=new T.Mesh(pickGeo,pickMaterial);
    hit.name="holiday-"+name;
    hit.scale.set(w,h,d);
    hit.position.set(x,y,z);
    hit.userData={kind:"holiday",play};
    targets.push(hit);
    parent.add(hit);
  }
  const gift=(x,y,z,r,c,ribbon=gold)=>[
    box(c,x,y+.48*r,z,r,.96*r,r),box(ribbon,x,y+.49*r,z,.18*r,r,1.02*r),
    box(ribbon,x,y+.49*r,z,1.02*r,r,.18*r),
    ...sides.map(d=>gem(ribbon,x+d*.16*r,y+1.07*r,z,.23*r,.11*r,.12*r,[0,0,d*.45]))];
  function star(r) {
    const shape=new T.Shape();
    for(let i=0;i<10;i++) {
      const a=i*PI/5, s=i%2 ? .49*r : r;
      if(!i) shape.moveTo(0,r);
      else shape.lineTo(s*sin(a),s*cos(a));
    }
    shape.closePath();
    const geo=new T.ExtrudeGeometry(shape,{depth:r*.23,bevelSize:r*.08,bevelThickness:r*.13,bevelSegments:1});
    return {geo,color:gold,rot:[-.47,0,0]};
  }
  function floe(x,z) {
    const base=group(park,"snowbank",x,0,z);
    mesh(base,[cone(ice,0,.28,0,4.62,4.15,1.55),cone(snow,0,1.07,0,4.36,4.69,.57),
      ...repeat(10,(a,i)=>egg(snow,3.97*cos(a),1.18,3.97*sin(a),.82,.38+.2*sin(i),.82)),
      ...repeat(5,(a,i)=>egg(ice,5.25*cos(a),.1,5.25*sin(a),.64,.32,.48))]);
    return base;
  }
  // 所有火車與月台配件掛在獨立群組，切換時不重建行車狀態或車票。
  jobs.push(()=>{
    const rail=root.parent.getObjectByName("steam-rail");
    if(!rail) return;
    const trim=[];
    for(const k of sides) {
      trim.push(box(snow,k*1.68,2.09,3.9,.22,2.35,.22),
        ...[0,1,2,3].map(j=>box(red,k*1.68,1.29+j*.5,3.9,.24,.24,.24)),
        box(red,k*.33,3.93,3.78,.71,.51,.44,[0,0,k*.39]));
    }
    trim.push(box(snow,0,3.61,3.94,4.11,.16,1.19),cone(gold,0,3.71,3.42,.16,.32,.52));
    const canopy=new T.Mesh(mergeParts(trim),toyMaterial);
    for(const rec of islandRecords) {
      const station=rail.getObjectByName("platform-"+rec.id);
      if(station) mount(station).add(canopy.clone());
    }
    mesh(mount(rail.getObjectByName("locomotive")),[
      ...repeat(12,(a,i)=>egg(i%3?pine:red,2.52,1.75+.56*cos(a),.56*sin(a),.18)),
      ...sides.map(k=>box(red,2.67,1.25,k*.19,.18,.26,.37,[k*.45,0,0]))],0,0,0,glow);
    for(const name of ["train","mail-coach"]) {
      const parts=[box(snow,0,2.94,0,4.81,.11,1.89)];
      if(name==="mail-coach") {
        for(const j of [-1,0,1]) parts.push(...gift(j*1.27,3,0,j===0?1.23:1.03,[red,mint,0x2382d4][j+1]));
      }
      mesh(mount(rail.getObjectByName(name)),parts);
    }
  });

  jobs.push(()=>{
    const base=floe(-21.6,7);
    const tree=group(base,"christmas-tree",0,1.35,0);
    const branches=[cone(wood,0,1,0,.56,.73,2)];
    const pos=[],colors=[];
    for(let j=0;j<4;j++) {
      const y=1.45+2.43*j,r=4.13-j*.69,h=4.9-j*.38;
      branches.push(cone([pine,0x006537,0x00844c,mint][j],0,y+h/2,0,0,r,h),
        cone(snow,0,y+h*.69,0,0,r*.68,h*.66));
      for(let i=0;i<12-j*2;i++) {
        const a=i*tau/(12-j*2)+j;
        const height=.43+.26*sin(a*3);
        const rad=r*(1-height/h)+.09;
        const x=rad*sin(a),z=rad*cos(a);
        branches.push(gem([red,gold,ice,rose][(i+j)%4],x,y+height,z,.33));
        pos.push(x*1.03,y+height+.38,z*1.03);
        colors.push(bulbs[(i+j)%bulbs.length]);
      }
    }
    branches.push(...gift(-2.23,0,2.14,1.9,red),...gift(.39,0,3.25,1.38,ice,berry),...gift(2.31,0,1.95,1.62,gold,red));
    const body=mesh(tree,branches);
    const topper=mesh(tree,[star(1.72)],0,13.2,0,bright);
    const sparkle=lights(T,tree,pos,colors,1.4,light);
    let tapped=-10;
    touch(tree,"tree",0,6.5,0,4.3,7.5,4.3,()=>{tapped=now;});
    updates.push(t=>{
      const u=Math.min(1,(t-tapped)/2);
      const p=sin(PI*u);
      tree.rotation.y=reduced ? 0 : tau*u*u*(3-2*u);
      topper.scale.setScalar(1+p*.43);
      sparkle.material.uniforms.size.value=1.4+p*2;
    });

    // 七棵小樹共用主樹幾何。裝飾不放入島嶼的射線選取集合。
    const trees=new T.InstancedMesh(body.geometry,toyMaterial,islandRecords.length);
    const stars=new T.InstancedMesh(topper.geometry,bright,islandRecords.length);
    const drifts=mergeParts(repeat(16,(a,i)=>
      gem(snow,9.19*cos(a),-.09,9.19*sin(a),1+.27*sin(i*9),.39+.13*cos(i*3),2.29,[0,-a,0])));
    const banks=new T.InstancedMesh(drifts,toyMaterial,islandRecords.length);
    const instances=[trees,stars,banks];
    for(const m of instances) { m.frustumCulled=false; park.add(m); m.visible=false; }
    const local=new T.Object3D();
    const treeOffsets=[[7.1,-1],[6.8,2.2],[6.5,3.6],[5.8,5],[-6,4.6],[-6.8,3.2],[-6.8,-.6]];
    const scale=.66;
    for(const rec of islandRecords) {
      const [x,z]=treeOffsets[rec.index],p=rec.group.position;
      for(let j=0;j<colors.length;j+=2) {
        tinyLights.push(p.x+x+pos[j*3]*scale,3.04+pos[j*3+1]*scale,p.z+z+pos[j*3+2]*scale);
        tinyColors.push(colors[j]);
      }
    }
    updates.push(()=>{
      for(let i=0;i<islandRecords.length;i++) {
        const p=islandRecords[i].group.position;
        local.scale.setScalar(1);
        local.position.set(p.x,p.y+3.04,p.z);
        local.updateMatrix();
        banks.setMatrixAt(i,local.matrix);
        const [x,z]=treeOffsets[i];
        local.position.x+=x; local.position.z+=z;
        local.scale.setScalar(scale);
        local.updateMatrix();
        trees.setMatrixAt(i,local.matrix);
        local.position.y+=13.2*scale;
        local.updateMatrix();
        stars.setMatrixAt(i,local.matrix);
      }
      for(const m of instances) {
        m.instanceMatrix.needsUpdate=true;
        m.visible=true;
      }
    });
  });

  jobs.push(()=>{
    const base=floe(21.6,7);
    const man=group(base,"snowman",0,1.32,0);
    mesh(man,[egg(snow,0,2.4,0,3.13,2.93,3.13),egg(snow,0,6.58,0,2.63),
      cone(red,0,4.73,0,2.29,2.5,.86),box(red,-1.1,3.72,2.44,.88,2.27,.46,[0,0,-.23]),
      box(cream,-1.29,2.93,2.5,.91,.28,.5,[0,0,-.23]),
      ...[1.18,2.4,3.52].map(y=>egg(ink,0,y,y===2.4?3.09:2.84,.25)),
      ...sides.flatMap(k=>[box(wood,k*3.17,4,0,.28,3.86,.28,[0,0,-k*.87]),
        egg(red,k*4.54,5.22,0,.7,.88,.71,[0,0,-k*.6]),egg(red,k*3.97,5.58,.18,.32,.47,.33)])]);
    // 臉稍微仰起，從全景視角也能看見微笑。
    const head=group(man,"snowman-head",0,6.58,0);
    head.rotation.x=-.47;
    mesh(head,[
      cone(ink,0,8.75,0,2.63,2.68,.37),cone(ink,0,10,0,1.91,1.71,2.43),
      cone(red,0,9.34,0,1.84,1.79,.69),egg(snow,0,11.23,0,1.98,.35,1.98),
      ...sides.flatMap(k=>[egg(ink,k*.94,7.73,2.15,.29,.37,.24),egg(snow,k*.94+.08,7.87,2.36,.09),
        egg(rose,k*1.48,6.98,2.09,.46,.21,.2),egg(pine,1.34+k*.35,9.55,1.45,.28,.71,.23,[0,0,-k*.82])]),
      egg(red,1.35,9.4,1.68,.36),
      ...[-2,-1,0,1,2].map(i=>egg(ink,.43*i,5.97+.09*i*i,2.55-.045*i*i,.127)),
      {...cone(0xff4500,0,7,3.16,.04,.39,1.72),rot:[1.4,.38,0]}],0,-6.58,0);
    mesh(base,[...gift(2.9,1.36,1.74,1.72,mint,red),...gift(-2.8,1.36,2,1.42,red)]);
    let tapped=-10;
    touch(man,"snowman",0,5.7,0,3.6,6.1,3.6,()=>{tapped=now;});
    updates.push(t=>{
      const u=Math.min(1,(t-tapped)/1.85);
      const hop=Math.abs(sin(tau*u))*(1-u*.55);
      man.position.y=1.32+(reduced?0:hop*4);
      man.rotation.y=-.26+sin(PI*u)*sin(tau*u)*.76;
      man.rotation.z=sin(PI*u)*.24;
    });
  });

  jobs.push(()=>{
    const pos=tinyLights,colors=tinyColors,posts=[];
    // 沿每座吊橋的扶手曲線掛燈，兩端綁上緞帶。
    for(let i=0;i<islandRecords.length;i++) {
      const a=islandRecords[i].group.position,b=islandRecords[(i+1)%islandRecords.length].group.position;
      const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      for(const k of sides) {
        for(let j=0;j<=14;j++) {
          const u=j/14, f=(9.8+(len-19.6)*u)/len;
          const x=a.x+dx*f-k*1.32*dz/len,z=a.z+dz*f+k*1.32*dx/len;
          pos.push(x,4.2-4.6*u*(1-u),z);
          colors.push(bulbs[(j+i)%bulbs.length]);
          if(j===0 || j===14) {
            posts.push(gem(red,x,4.68,z,.48),gem(gold,x,4.7,z+.31,.23));
          }
        }
      }
    }
    mesh(park,posts);
    lights(T,park,pos,colors,1.26,light);
  });

  // 外海禮物盒。打開後星星升起，盒蓋隨後自動蓋回。
  jobs.push(()=>{
    for(const k of sides) {
      const base=floe(k*62.4,3);
      base.rotation.y=-k*.38;
      const color=k===1?mint:red;
      const ribbon=k===1?red:gold;
      const wrap=(c,w,h)=>[box(c,0,h/2,0,w,h,w),
        box(ribbon,0,h/2,0,w+.06,h+.05,1.06),box(ribbon,0,h/2,0,1.06,h+.05,w+.06)];
      const cane=[];
      for(let i=0;i<10;i++) {
        const a=i*PI/10;
        cane.push(box(i%2?red:snow,-3.54,1.69+i*.73,-1.23,.73,.75,.73),
          box(i%2?red:snow,-2.14-1.4*cos(a),8.62+1.4*sin(a),-1.23,.72,.52,.72,[0,0,-a]));
      }
      mesh(base,[...cane,...gift(2.75,0,1.7,1.7,gold,red),...wrap(color,4.6,3.82)],0,1.32,0);
      const lid=mesh(base,[...wrap(color,5.1,1.08),
        ...sides.map(d=>egg(ribbon,d*.87,1.56,0,1.19,.52,.6,[0,0,d*.46])),
        egg(ribbon,0,1.37,0,.64)],0,5.13,0);
      const prize=mesh(base,[star(1.9)],0,5,0,bright);
      let tapped=-10;
      touch(base,"parcel",0,4.4,0,4.5,4.9,4.5,()=>{if(now-tapped>=3) tapped=now;});
      updates.push(t=>{
        const u=Math.min(1,(t-tapped)/3);
        const p=Math.min(1,1.6*sin(PI*u));
        lid.position.y=5.13+p*2.4;
        lid.position.z=-3.3*p;
        lid.rotation.x=-1.15*p;
        prize.visible=p>.01;
        prize.position.y=4.73+p*5.6;
        prize.scale.setScalar(p);
        prize.rotation.y=reduced?0:tau*u;
      });
    }
  });

  jobs.push(()=>{
    // 雪橇本地 +X 為前進方向。兩頭麋鹿各有一組對角交替的腿。
    const flight=group(park,"santa-flight");
    flight.visible=false;
    const sled=group(flight,"sleigh",-5);
    const fur=0xa5450d, skin=0xff9655;
    const runner=[];
    for(const k of sides) {
      runner.push(box(gold,0,-1.52,1.56*k,7.1,.23,.25),
        box(gold,3.94,-1.1,1.56*k,1.36,.24,.25,[0,0,.8]),
        egg(gold,4.36,-.56,1.56*k,.31),
        box(red,-.33,.24,k*1.76,5.64,1.53,.36),
        box(gold,-.3,1,k*1.76,5.81,.21,.42),
        box(berry,-2.68,1.38,k*1.76,1.52,1.68,.41,[0,0,.32]),
        egg(gold,-3.18,2.16,k*1.76,.45),egg(gold,2.6,1.19,k*1.76,.49),
        ...sides.map(d=>box(gold,1.88*d,-.95,1.56*k,.32,1.28,.23,[0,0,-.48*d])),
        ...[-1,0,1].map(j=>egg(gold,j*1.28,.3,k*1.97,.23)));
    }
    mesh(sled,[...runner,box(berry,0,-.31,0,6.1,.62,3.55),box(red,2.68,.44,0,.59,1.72,3.66),
      box(red,-2.94,.9,0,.69,2.87,3.65),egg(gold,2.65,1.31,0,.28,.29,1.96),
      egg(berry,-2.34,1.95,0,1.62,1.77,1.55),...gift(-2.7,3,-.64,1.52,mint),
      ...gift(-2.41,2.62,.74,1.27,gold,red)]);
    const santa=group(sled,"santa",.56,0,0);
    santa.rotation.set(-.32,.54,0,"YXZ");
    mesh(santa,[egg(red,0,1.62,0,1.66,1.79,1.42),cone(ink,0,1.44,0,1.68,1.7,.49),
      box(gold,0,1.45,1.59,.76,.62,.22),egg(skin,0,4,0,1.66,1.55,1.48),
      egg(snow,0,3.11,.69,1.67,1.28,1.2),egg(berry,0,3.28,1.88,.32,.24,.12),
      ...sides.flatMap(k=>[egg(skin,k*1.59,4,.02,.31,.41,.3),egg(ink,k*.53,4.49,1.35,.16,.21,.14),
        egg(snow,k*.58,4.86,1.2,.37,.16,.2),egg(rose,k*1.06,4.03,1.15,.32,.18,.17),
        egg(snow,k*.5,3.68,1.8,.66,.32,.27,[0,0,-k*.28])]),
      egg(0xff5031,0,4.05,1.78,.41,.32,.34),egg(snow,0,5.14,0,1.93,.52,1.83),
      {...cone(red,-.37,6.15,0,.47,1.84,2.45),rot:[0,0,.33]},
      egg(red,-1.25,6.86,0,1.04,.58,.58,[0,0,.27]),egg(snow,-2.11,6.39,0,.7),
      egg(red,1.54,2.23,.67,.66,.66,1.28),egg(snow,1.57,2.24,1.55,.59,.59,.34),
      egg(mint,1.57,2.27,1.97,.52,.57,.62)]);
    const arm=mesh(santa,[egg(red,0,.85,0,.62,1.2,.62),cone(snow,0,1.72,0,.66,.68,.48),
      egg(mint,0,2.45,0,.62,.78,.62),egg(mint,.54,2.34,.14,.3,.45,.32)],-1.08,2.26,.64);

    const deer=group(flight,"reindeer",4,0,0);
    mesh(deer,[egg(fur,0,.12,0,1.85,1.07,1),egg(cream,.13,-.32,0,1.42,.76,.89),
      egg(snow,-1.76,.67,0,.56,.32,.37,[0,0,-.53]),egg(fur,1.16,1.09,0,.85,1.25,.81,[0,0,-.37]),
      cone(red,1.27,1.33,0,.91,.95,.46),egg(gold,2.07,1.06,0,.37),
      egg(fur,1.6,2.74,0,1.28,1.28,1.23),egg(cream,2.6,2.41,0,.92,.7,.98),egg(red,3.38,2.69,0,.52),
      ...sides.flatMap(k=>[egg(ink,2.25,3.07,k*.93,.24,.29,.2),egg(snow,2.34,3.19,k*1.04,.092),
        egg(rose,2.03,2.66,k*1.15,.25,.13,.12),egg(fur,.97,3.42,1.2*k,.42,.36,.87,[0,.41*k,0]),
        box(wood,1.43,4.34,k*.94,.29,2.34,.32,[k*.34,0,.18]),
        box(wood,.96,4.79,k*1.12,1.41,.29,.29,[0,0,-.39]),
        box(wood,1.74,4.52,k*1.01,1.18,.26,.29,[0,0,.41]),
        box(wood,.43,5.28,k*1.12,.26,.86,.26),egg(gold,1.44,1.22,k*.91,.2)])]);
    const lead=deer.clone();
    flight.add(lead);
    lead.position.x=10.4;
    const herd=[deer,lead];
    const legGeo=mergeParts([egg(fur,0,-.64,0,.29,.79,.29),egg(ink,0,-1.37,0,.38,.37,.33)]);
    const legs=herd.map(stag=>sides.flatMap(k=>sides.map(d=>{
      const leg=new T.Mesh(legGeo,toyMaterial);
      leg.position.set(d*1.04,-.35,k*.53);
      stag.add(leg);
      return {leg,dir:k*d};
    })));
    const reins=mesh(flight,sides.flatMap(k=>[
      box(gold,1.63,1.05,k*1.14,7.32,.115,.12,[0,.10*k,-.05]),
      box(gold,8.33,1.04,k*.89,6.63,.11,.11)]));
    let tapped=-10;
    const leap=()=>{if(now-tapped>=3) tapped=now;};
    touch(sled,"santa",0,2.45,0,4,4.55,2.6,leap);
    for(const stag of herd) touch(stag,"deer",.85,1.42,0,3,3.35,1.62,leap);
    const trail=group(sled,"stardust");
    const spark=star(1);
    mesh(trail,repeat(18,(a,i)=>{
      const s=i%3 ? .24 : .52;
      return {...spark,disposeSource:false,scale:[s,s,s],pos:[-4-i*.6,1.3*cos(a*4),1.6*sin(a*3)]};
    }),0,0,0,bright);
    spark.geo.dispose();
    updates.push((t,night,dist)=>{
      flight.visible=dist>56;
      if(!flight.visible) return;
      const time=reduced ? 0 : t;
      const u=Math.min(1,(t-tapped)/3), hop=sin(PI*u);
      const a=reduced ? 0 : time*.092-.07;
      const x=54*sin(a),z=32*cos(a);
      // 直向全景的南側島名較靠近航線，在飛到前方時提高雪橇。
      const lift=camera.aspect<.95 ? Math.max(0,cos(a))*6 : 0;
      flight.position.set(x,19+lift+sin(time*1.7)+(reduced?0:9*hop),z);
      flight.rotation.y=Math.atan2(32*sin(a),54*cos(a));
      flight.rotation.z=.05*cos(time*1.7)+(reduced?0:.26*sin(tau*u));
      flight.scale.setScalar(.96+hop*.12);
      arm.rotation.z=1.08+(.31+.48*hop)*sin(time*4);
      trail.scale.setScalar(.57+night*.21+hop*.74);
      trail.rotation.x=time*.73;
      reins.position.y=sin(time*5)*.14;
      for(let i=0;i<2;i++) {
        const stag=herd[i], beat=time*5+i*1.14;
        stag.position.y=.3*sin(beat);
        stag.rotation.z=.11*cos(beat);
        for(const {leg,dir} of legs[i]) leg.rotation.z=dir*.58*sin(beat);
      }
    });
  });

  jobs.push(()=>{
    bead.dispose();
    const fall=snowfall(T,park,small);
    updates.push(t=>fall(reduced?0:t));
  });
  return (t,night,dist)=>{
    now=t;
    light.night.value=night;
    light.time.value=reduced?0:t;
    light.screen.value=innerHeight*Math.min(1.6,window.devicePixelRatio || 1);
    for(const update of updates) update(t,night,dist);
  };
}
