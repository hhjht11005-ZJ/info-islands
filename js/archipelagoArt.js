// 地圖材質在初始化時繪製一次，所有島嶼共用。以旋轉和非同步潮汐打散重複感。
function paintTexture(size, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.translate(size / 2, size / 2);
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.encoding = THREE.sRGBEncoding;
  return texture;
}

function lagoon(ctx) {
  // 沙岸約在半徑 140，較深的藍綠色水域延伸到 256。
  const wash = ctx.createRadialGradient(0, 0, 112, 0, 0, 254);
  wash.addColorStop(0, "#244e62");
  wash.addColorStop(0.15, "#4eafa7");
  wash.addColorStop(0.24, "#bbe6df");
  wash.addColorStop(0.43, "#81cdd788");
  wash.addColorStop(0.76, "#0ac3c038");
  wash.addColorStop(1, "#10adbf00");
  ctx.fillStyle = wash;
  ctx.fillRect(-256, -256, 512, 512);

  // 透明度不同的水下礁群與細碎折光。
  for (let i = 0; i < 70; i++) {
    ctx.save();
    ctx.rotate(i * 2.4);
    ctx.translate(156 + (i * 29) % 59, 0);
    for (let j = 0; j < 5; j++) {
      const r = 1 + (i * 7 + j * 3) % 6;
      ctx.fillStyle = i % 4 === 0 ? "#075e7d35" : "#cbffdc26";
      ctx.beginPath();
      ctx.ellipse(Math.sin(j * 3 + i) * 6, j * 4, r, r * 1.4, j, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function foam(ctx) {
  ctx.lineCap = "round";
  ctx.fillStyle = ctx.strokeStyle = "white";
  for (let i = 0; i < 54; i++) {
    const a = i * 2.4;
    const r = 141 + (i * 11) % 26;
    const span = 0.04 + 0.24 * (0.5 + 0.5 * Math.sin(i * 7));
    ctx.lineWidth = 1.4 + (i % 4) * 0.9;
    ctx.globalAlpha = 0.95 - (r - 141) / 38;
    ctx.beginPath();
    for (let j = 0; j <= 12; j++) {
      const theta = a + span * j / 12;
      const radius = r + Math.sin(j * 0.45 + i) * 1.8;
      ctx.lineTo(Math.cos(theta) * radius, Math.sin(theta) * radius);
    }
    ctx.stroke();
    for (let j = 0; j < 6; j++) {
      const theta = a + j * span / 6;
      const radius = r + 4 + (i + j * 7) % 9;
      ctx.fillRect(Math.cos(theta) * radius, Math.sin(theta) * radius, 1 + j % 3, 1.8);
    }
  }
}

export function createShorelines() {
  const plane = new THREE.PlaneGeometry(2, 2);
  plane.rotateX(-Math.PI / 2);
  const makeMat = draw => new THREE.MeshBasicMaterial({
    map: paintTexture(512, draw), transparent: true, depthWrite: false, toneMapped: false
  });
  const shallows = makeMat(lagoon);
  const whitecaps = makeMat(foam);
  const tides = [];
  function add(parent, radius, phase, coastOffset) {
    const size = radius * 256 / 140;
    // 主島的水線與外緣浪花沿用地形輪廓，近岸漸層與碎浪共用幾何。
    let surface = plane;
    if (coastOffset) {
      surface = new THREE.CircleGeometry(1, 48);
      surface.rotateX(-Math.PI / 2);
      const pos = surface.attributes.position;
      for (let i = 1; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const scale = 1 + coastOffset(Math.atan2(z, x) - phase) / radius;
        pos.setXYZ(i, x * scale, 0, z * scale);
      }
    }
    const makeLayer = (mat, height, order) => {
      const mesh = new THREE.Mesh(surface, mat);
      mesh.position.y = height;
      mesh.scale.set(size, 1, size);
      mesh.rotation.y = phase;
      mesh.renderOrder = order;
      mesh.userData.skipDimClone = true;
      mesh.raycast = () => {}; // 淺灘的透明區域仍可用來操作海面
      parent.add(mesh);
      return mesh;
    };
    // 主島會浮沉 0.12，潮汐也必須高過海面的最大波高 0.157。
    const waterline = coastOffset ? 0.31 : 0.17;
    makeLayer(shallows, waterline, 1);
    const surf = makeLayer(whitecaps, waterline + 0.03, 2);
    tides.push({ surf, size, phase });
  }
  const moon = new THREE.Color(0x44acda);
  const plankton = new THREE.Color(0x60eaff);
  function update(time, night) {
    shallows.color.setHex(0xffffff).lerp(moon, night);
    shallows.opacity = 0.64 - night * 0.38;
    whitecaps.color.setHex(0xffffff).lerp(plankton, night);
    whitecaps.opacity = 0.68 - night * 0.26;
    for (const { surf, size, phase } of tides) {
      const t = time * 1.45 + phase;
      surf.scale.set(size * (1 + 0.028 * Math.sin(t)), 1, size * (1 + 0.023 * Math.cos(t)));
      surf.rotation.y = phase + 0.025 * Math.sin(t * 0.6);
    }
  }
  return { add, update };
}

// 封印遺跡與已解鎖的聖殿共用標高 5.6 的台地。靜態地貌依幾何形狀批次繪製。
export function buildSealedRuins(group) {
  const stone = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.86 });
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  function batch(geometry, specs) {
    const mesh = new THREE.InstancedMesh(geometry, stone, specs.length);
    specs.forEach(([color, x, y, z, w, h, d, yaw = 0, tilt = 0], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, tilt);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint.setHex(color).convertSRGBToLinear());
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  // 地板上的七道嵌線、殘缺石磚與日晷刻度對齊外圍石柱。
  const paving = paintTexture(512, ctx => {
    ctx.scale(12.8, 12.8);
    ctx.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const a = i * 2 * Math.PI / 7 - Math.PI / 2;
      ctx.save();
      ctx.rotate(a);
      for (const r of [13.4, 14, 16.2, 18.2]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0.09, 0.8);
        ctx.strokeStyle = r === 14 ? "#f9d07a94" : "#a3c5c677";
        ctx.lineWidth = r === 14 ? 0.19 : 0.1;
        ctx.stroke();
      }
      ctx.fillStyle = "#0a1d327a";
      ctx.beginPath();
      ctx.arc(16.2, 0, 1.55, 0, Math.PI * 2);
      ctx.fill();
      for (let j = 1; j < 12; j++) {
        ctx.rotate(Math.PI / 42);
        if (j < 2 || j > 10) continue;
        ctx.fillStyle = j % 3 === 0 ? "#eac88baf" : "#9fb3b2a0";
        ctx.fillRect(17, -0.09, j % 3 === 0 ? 1.05 : 0.5, 0.18);
        ctx.fillStyle = "#101e344d";
        ctx.fillRect(14.25, 0, 1.7, 0.13);
      }
      ctx.restore();
    }
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({
    map: paving, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.78
  }));
  floor.position.y = 5.615;
  floor.rotation.x = -Math.PI / 2;
  floor.raycast = () => {};
  group.add(floor);

  const crags = [], boulders = [], blocks = [];
  const cliffs = [
    [-2.6, -3, 5.5, 11.8], [4, -4, 5, 8.6], [-7.8, 0, 4.2, 7.5],
    [6.6, 1.4, 5.1, 6.8], [-5.2, 5.1, 3.1, 5.2], [5.4, 5, 3, 4.3],
    [-9, -6.7, 3.2, 4], [0, -9.6, 3.5, 5.6], [9.7, -4.8, 3.5, 4.9]
  ];
  cliffs.forEach(([x, z, r, h], i) => {
    const yaw = i * 2.4;
    const y = 5.25 + h / 2;
    crags.push([i % 2 ? 0x48556b : 0x526879, x, y, z, r, h, r, yaw]);
    // 岩柱側面覆有苔蘚和藤蔓，頂部以不等高的岩塊打破平頂輪廓。
    crags.push([0x60877c, x, y + h * 0.36, z, r * 0.77, h * 0.24, r * 0.77, yaw]);
    const summit = y + h * 0.48;
    boulders.push([0x526f66, x - r * 0.13, summit, z - r * 0.08, r * 0.45, r * 0.38, r * 0.48, yaw, 0.25]);
    boulders.push([0x77a968, x + r * 0.16, summit + 0.25, z + r * 0.17, r * 0.33, r * 0.22, r * 0.35, yaw]);
    crags.push([i % 3 ? 0x659879 : 0x96b661, x, y + h * 0.48, z, r * 0.69, 0.75, r * 0.69, yaw]);
    for (let j = 0; j < 4; j++) {
      const dx = Math.sin(yaw + j * 0.71), dz = Math.cos(yaw + j * 0.71);
      const len = 0.7 + ((i * 3 + j * 7) % 8) / 4;
      blocks.push([0x40725a, x + dx * r * 0.69, y + h * 0.49 - len / 2, z + dz * r * 0.69, 0.35, len, 0.43, yaw]);
    }
  });
  for (let i = 0; i < 42; i++) {
    const a = i * 2.4, r = 19.8 + Math.sin(i * 7.3) * 1.5;
    const s = 1.25 + i % 5 * 0.43;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    boulders.push([i % 2 ? 0x485b70 : 0x67818a, x, 2.3, z, s, s * 1.4, s, a]);
    if (i % 4 === 0) boulders.push([0x6f996e, x, 2.25 + s * 1.26, z, s * 0.65, 0.6, s * 0.65, a]);
    if (i % 3 === 1) {
      boulders.push([0x66a174, x * 0.92, 5.63, z * 0.92, 1.12, 0.65, 1.5, a]);
      boulders.push([0x92b860, x * 0.9 + 0.9, 5.63, z * 0.9, 0.75, 0.52, 0.84, a]);
    }
  }

  // 階梯、拱門與半埋於岩壁中的金色封印
  for (let i = 0; i < 6; i++) {
    blocks.push([0x879494, 0, 5.8 + i * 0.35, 12.1 - i * 0.8, 8 - i * 0.28, 0.45, 1.1]);
  }
  blocks.push([0x132842, 0, 9.2, 6.9, 5.8, 4.3, 1.5]);
  for (const side of [-1, 1]) {
    blocks.push([0xb4ae92, side * 3.1, 9.2, 7.4, 1.25, 4.2, 1.9]);
    blocks.push([0xd7c99b, side * 3.1, 11.1, 7.4, 1.75, 0.6, 2.15]);
    blocks.push([0x837d70, side * 3.1, 7.9, 7.4, 1.8, 1.1, 2.2]);
  }
  for (let i = -4; i <= 4; i++) {
    const a = i * Math.PI / 9;
    blocks.push([i === 0 ? 0xe4ba60 : 0xb4ae92, Math.sin(a)*3.05, 11.3 + Math.cos(a)*3.05, 7.4,
      1.04, i === 0 ? 1.96 : 1.32, 2, 0, -a]);
  }
  batch(new THREE.CylinderGeometry(0.65, 1.1, 1, 7), crags);
  batch(new THREE.DodecahedronGeometry(1), boulders);
  batch(new THREE.BoxGeometry(), blocks);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(2.65, 24), new THREE.MeshBasicMaterial({ color: 0x040b18 }));
  shadow.position.set(0, 11.1, 7.68);
  group.add(shadow);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffba52, emissive: 0xff8b16, emissiveIntensity: 0.6 });
  const seal = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.12, 6, 24), gold);
  seal.position.set(0, 10.75, 7.96);
  group.add(seal);
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.1), gold);
  crystal.scale.set(0.6, 1.2, 0.6);
  seal.add(crystal);
  return gold;
}
