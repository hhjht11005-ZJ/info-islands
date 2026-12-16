import { Model, linear } from "./islandModel.js";
import { createIslandLife } from "./islandLife.js";

/**
 * 七座主島的地貌、植被與聚落。局部原點為草皮中心，+Z 朝向觀察者。
 * 保留中央、兩翼和前庭給課程建築，裝飾隨同一組 tier 群組顯示。
 */
const TAU = Math.PI * 2;
const palettes = {
  // 草地暗部、亮部、岸壁、沙灘、步道、亮色、樹冠
  sys:     [0x609eb4, 0xaadbdc, 0x7495a8, 0xf1dfbc, 0x6196af, 0xf2bd75, 0x69b5a7],
  citizen: [0xbc9c6f, 0xf3dbb2, 0xb49a85, 0xf5e4c1, 0xf6e7c9, 0x567ca7, 0xe49a72],
  create:  [0x9589bc, 0xdcd5ef, 0xa79abc, 0xf3e4d0, 0xf8ede1, 0xd5809b, 0xbaa3d9],
  code:    [0x549e7b, 0xb6dfac, 0x839c87, 0xefe0bb, 0xe2c99b, 0xb6ecc9, 0x60af82],
  algo:    [0xc08e55, 0xf5dd9f, 0xb88468, 0xf4dfb7, 0xb78561, 0xffebad, 0x91ad76],
  data:    [0x519fa5, 0xa2dacc, 0x799bac, 0xf4e5c2, 0xd3aa78, 0xe48a71, 0x71b99f],
  ai:      [0x7869ac, 0xc6b6e5, 0x756e9b, 0xe1d4dc, 0x9688be, 0x94e0ee, 0xc496d2]
};
const hex = n => "#" + n.toString(16).padStart(6, "0");
const noise = n => {
  const value = Math.sin(n * 74.23 + 1.85) * 14927.182;
  return value - Math.floor(value);
};

// 各島輪廓在水線處最明顯，往平台收斂，保留建築和角色活動的平面。
// 碼頭及兩條吊橋的接點不變形。
function coastProfile(id, angle) {
  const inward = angle + Math.PI;
  const bridge = Math.PI / 2 - Math.PI / 7;
  const offsets = {
    sys: a => 0.85 * Math.cos(4 * a) + 0.5 * Math.sin(8 * a),
    citizen: a => 1.25 * Math.cos(5 * a - 1.5),
    create: a => 1.42 * Math.sin(5 * a + 0.4),
    code: a => 1.25 * Math.sin(3 * a - 0.8) + 0.78 * Math.sin(7 * a),
    algo: a => 1.8 * Math.cos(3 * a - 0.6),
    data: a => 1.34 * Math.sin(4 * a) - 0.62 * Math.sin(a),
    ai: a => 0.84 * Math.cos(6 * a) + 0.38 * Math.cos(12 * a)
  };
  function clearance(a) {
    const delta = Math.acos(Math.cos(a - inward));
    return Math.min(delta, Math.abs(delta - bridge));
  }
  function offset(a) {
    const change = THREE.MathUtils.smoothstep(clearance(a), 0.16, 0.43);
    return change * (0.44 + offsets[id](a) + Math.sin(11 * a + angle) * 0.28);
  }
  return { offset, clearance, inward };
}

// 以同一張地表貼圖繪製路徑、碎石和柔邊接觸陰影。每島只在建立時繪製一次。
function paintGround(id, shadows, inward) {
  const [dark, light, , , trail, accent] = palettes[id];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.translate(256, 256);
  ctx.scale(512 / 24, 512 / 24);
  const wash = ctx.createRadialGradient(-1, 1, 1, 0, 0, 10);
  wash.addColorStop(0, hex(light));
  wash.addColorStop(1, hex(dark));
  ctx.fillStyle = wash;
  ctx.fillRect(-12, -12, 24, 24);
  const line = (color, width, pts) => {
    ctx.beginPath();
    for (const [x, z] of pts) ctx.lineTo(x, z);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  const dot = (color, x, z, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, z, r, 0, TAU);
    ctx.fill();
  };
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (id === "sys" || id === "ai") {
    for (let i = 0; i < 16; i++) {
      ctx.save();
      ctx.rotate(i * TAU / 16);
      const r = 2.5 + noise(i) * 2.8;
      const path = [[10, 0], [6, 0], [5.2, 0.78], [r, 0.78]];
      line(hex(trail), 0.32, path);
      line(hex(accent), 0.092, path);
      dot(hex(accent), r, 0.78, 0.23);
      dot(hex(dark), r, 0.78, 0.11);
      ctx.restore();
    }
  } else if (id === "data") {
    for (let i = -24; i <= 24; i++) {
      const z = i * 0.46;
      const x = (i % 2) * 0.55;
      line("#643b25", 0.49, [[-7 + x, z], [7 - x, z]]);
      line(i % 2 ? "#efb579" : hex(trail), 0.4, [[-7 + x, z], [7 - x, z]]);
      for (const sign of [-1, 1]) dot("#6d4f42", (6.8 - x) * sign, z, 0.055);
    }
  } else {
    // 從碼頭向四個建築區展開，保留中央守護島民的活動空間。
    for (const [x, z] of [[0, -3.5], [-6, 1], [6, 1], [0, 6], [10 * Math.cos(inward), 10 * Math.sin(inward)]]) {
      const path = [[0, 0], [x * 0.68 + z * 0.08, z * 0.42 - x * 0.06], [x, z]];
      line("#39220936", 1.36, path);
      line(hex(trail), 1.13, path);
      line("#fff4bd88", 0.12, path);
    }
    if (id === "algo" || id === "citizen") {
      for (let i = 0; i < 48; i++) {
        ctx.rotate(TAU / 48);
        line(i % 4 ? "#ffedbb99" : hex(accent), 0.65, [[6.65, 0], [6.92, 0]]);
      }
    }
    if (id === "create") {
      const ink = ["#ffdc46", "#ff567a", "#55e0cf", "#9760fa"];
      for (let i = 0; i < 12; i++) {
        ctx.rotate(TAU / 12);
        dot(ink[i % ink.length], 6.8, 0, 0.55 + noise(i) * 0.46);
        dot(ink[i % ink.length], 5.7, -0.58, 0.21);
        dot(ink[i % ink.length], 7.3, 1.15, 0.28);
      }
    }
  }
  for (let i = 0; i < 620; i++) {
    const r = Math.sqrt(noise(i)) * 11;
    ctx.fillStyle = i % 4 ? "#fffee534" : "#0c24352a";
    ctx.fillRect(Math.cos(i) * r, Math.sin(i) * r, 0.08 + noise(i + 8) * 0.21, 0.085);
  }
  // 中央建築的基座在尚未動工時是帶方位刻度的小廣場。
  dot("#15374759", 0, -3.5, 2.14);
  dot("#ffeac1bd", 0, -3.5, 1.96);
  dot(hex(trail), 0, -3.5, 1.73);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    const len = i % 2 ? 0.82 : 1.48;
    line("#fff3ca", 0.18, [[0, -3.5], [len * Math.cos(a), -3.5 + len * Math.sin(a)]]);
  }
  dot(hex(accent), 0, -3.5, 0.55);
  for (const [x, z, r] of shadows) {
    const ao = ctx.createRadialGradient(x, z, 0, x, z, r);
    ao.addColorStop(0, "#041d34a1");
    ao.addColorStop(1, "#041d3400");
    dot(ao, x, z, r);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.encoding = THREE.sRGBEncoding;
  return map;
}

function addTerrain(parent, wall, id, coast, groundMap) {
  const [dark, , rock, sand] = palettes[id];
  const count = 48;
  const top = new THREE.CircleGeometry(1, count);
  const { position, uv } = top.attributes;
  top.rotateX(-Math.PI / 2);
  const positionAt = (i, radius, y, variation, notch) => {
    const a = -i * TAU / count;
    // 碼頭木階下方的沙岸稍微退縮，最後一階接到原有登島位置。
    const alongDock = THREE.MathUtils.smoothstep(Math.cos(a - coast.inward), 0.97, 0.995);
    const r = radius + coast.offset(a) * variation - notch * alongDock;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  // 每圈從下往上，最上圈和草皮共用輪廓。y=0 即主題建築腳底。
  const sections = [
    [12.34, -3.76, 1, rock], [11.75, -2.65, 1, sand], [11, -1.47, 0.94, sand, 0.78],
    [10.64, -1.24, 0.86, sand, 0.73], [9.86, -1.24, 0.74, rock, 0.19],
    [9.51, -0.4, 0.66, rock], [9.42, -0.2, 0.63, dark], [9.03, 0, 0.55, dark]
  ];
  const rings = sections.map(([r, h, variation, , notch = 0]) =>
    Array.from({ length: count }, (_, i) => positionAt(i, r, h, variation, notch)));
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    for (let k = 1; k < rings.length; k++) {
      const lo = rings[k - 1], hi = rings[k];
      const c = linear(sections[k][3]).multiplyScalar(0.82 + noise(i + 2 * k) * 0.3);
      for (const point of [lo[i], lo[j], hi[i], hi[i], lo[j], hi[j]]) {
        wall.positions.push(...point);
        wall.colors.push(c.r, c.g, c.b);
      }
    }
    const [x, y, z] = rings[rings.length - 1][i];
    position.setXYZ(i + 1, x, y, z);
    uv.setXY(i + 1, 0.5 + x / 24, 0.5 - z / 24);
  }
  position.setXYZ(count + 1, position.getX(1), 0, position.getZ(1));
  uv.setXY(count + 1, uv.getX(1), uv.getY(1));
  const turf = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ map: groundMap, roughness: 0.88 }));
  turf.receiveShadow = true;
  parent.add(turf);
}

// 電腦探險島 · 銅管、齒輪和蒸汽工坊
function workshop({ base, one, two, three, lights, motion, shade, tree }) {
  const brass = 0xf3a741, copper = 0xc65e28, steel = 0x243e50;
  shade(-5.5, -4, 3.4);
  base.drum(steel, -5.5, 0.38, -4, 2.27, 0.85, 0.94);
  base.drum(copper, -5.5, 2.4, -4, 1.64, 3.6);
  for (const y of [0.86, 2.5, 4.2]) base.drum(brass, -5.5, y, -4, 1.77, 0.26);
  base.drum(steel, -5.5, 4.6, -4, 1.75, 0.68, 0.55);
  for (const [x, h] of [[-6.25, 6.4], [-5, 5.7]]) {
    base.drum(steel, x, h / 2, -4.4, 0.49, h);
    base.drum(brass, x, h, -4.4, 0.64, 0.35);
    base.drum(0x102d3d, x, h + 0.19, -4.4, 0.35, 0.04);
  }
  motion(-5.5, 2.45, -2.19, (m) => {
    m.ring(brass, 0, 0, 0, 1.4, 0.34);
    for (let i = 0; i < 12; i++) {
      const a = TAU * i / 12;
      m.box(brass, Math.sin(a) * 1.82, Math.cos(a) * 1.82, 0, 0.51, 0.55, 0.48, [0, 0, -a]);
      if (i % 2) m.box(brass, 0, 0, 0, 0.22, 2.7, 0.24, [0, 0, -a]);
    }
    m.drum(steel, 0, 0, 0.1, 0.51, 0.55, 1, 8, [Math.PI / 2, 0, 0]);
  }, (m, t) => { m.rotation.z = -t * 0.52; });
  lights.drum(0x79fafa, -5.5, 2.45, -1.75, 0.29, 0.13, 1, 8, [Math.PI / 2, 0, 0]);

  // 電容和銅管沿後側佈線，課程推進時接通第二座動力站。
  for (let i = 0; i < 3; i++) {
    const x = 3.5 + 1.32 * i, h = 2.35 + i * 0.6;
    base.drum(steel, x, h / 2, -4.2, 0.58, h);
    lights.drum(0x40ede9, x, h - 0.28, -4.2, 0.6, 0.31);
    base.drum(brass, x, h + 0.06, -4.2, 0.49, 0.12);
    one.drum(copper, x, 0.32, -4.2, 0.72, 0.62);
  }
  for (const x of [-4.5, 4.5]) {
    one.beam(brass, [x, 0.32, -4.6], [x * 0.4, 0.32, -4.6], 0.36);
    two.beam(copper, [x, 0.35, -3], [x * 1.35, 0.35, 0.4], 0.38);
  }
  tree(2.5, -6.9, 1.1);
  // 巡檢小機器人
  three.box(steel, 4.8, 0.6, 4.8, 1.5, 1, 1.1);
  three.box(brass, 4.8, 1.55, 4.8, 1.8, 1.1, 1.3);
  three.box(steel, 4.8, 1.55, 5.5, 1.4, 0.68, 0.13);
  for (const x of [4.42, 5.18]) three.box(0x72ffff, x, 1.55, 5.59, 0.22, 0.32, 0.08);
}

// 數位公民島 · 城垛、守衛塔與金色城徽
function fortress({ base, one, two, three, lights, tree, shade }) {
  const limestone = 0xffe7ba, eaves = 0x26459e, trim = 0xd68131;
  for (const x of [-4.4, 4.4]) {
    shade(x, -4.9, 2.57);
    base.drum(0xb67d53, x, 0.49, -4.9, 1.57, 1.05, 0.88);
    base.drum(limestone, x, 2.05, -4.9, 1.29, 3.64);
    base.drum(trim, x, 3.82, -4.9, 1.55, 0.34);
    base.drum(eaves, x, 5.1, -4.9, 1.9, 2.42, 0);
    base.drum(0xefd05a, x, 6.27, -4.9, 0.21, 0.68, 0.5);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const px = x + 1.28 * Math.sin(a), pz = -4.9 + 1.28 * Math.cos(a);
      base.box(0x442f36, px, 2.24, pz, 0.46, 1.28, 0.16, [0, a, 0]);
      lights.box(0xffb74c, px, 2.3, pz, 0.2, 0.72, 0.22, [0, a, 0]);
    }
    one.drum(0x78432f, x, 7.2, -4.9, 0.077, 2.1);
    one.box(0xf24045, x + 0.72, 7.88, -4.9, 1.48, 0.81, 0.15);
    one.box(0xffd65c, x + 0.45, 7.9, -4.8, 0.36, 0.36, 0.07, [0, 0, 0.78]);
    two.beam(limestone, [x, 0.8, -4.9], [x * 1.54, 0.8, -1.68], 0.95, 1.63);
    two.drum(limestone, x * 1.54, 1.04, -1.68, 0.75, 2.1);
    two.drum(eaves, x * 1.54, 2.62, -1.68, 1, 1.19, 0);
  }
  base.box(0xd4a376, 0, 1.06, -6.06, 8.9, 2.12, 1.1);
  for (let i = -3; i <= 3; i++) base.box(limestone, i, 2.35, -6.06, 0.64, 0.62, 1.14);
  tree(7.28, 3.4, 1.04);
  tree(5.85, 5.2, 0.76, 0xeebc35);
  tree(-6.65, 4.15, 0.87);
  for (const x of [-4.2, 4.2]) {
    three.drum(trim, x, 1.1, 5.6, 0.22, 2.35);
    three.box(eaves, x, 2.48, 5.6, 1.16, 1.45, 0.25);
    three.box(0xffd257, x, 2.5, 5.78, 0.76, 0.76, 0.16, [0, 0, 0.78]);
  }
}

// 創作協作島 · 風車畫室與彩虹
function studios({ base, one, two, three, lights, tree, motion, shade, life }) {
  const inks = [0xf84462, 0xff9238, 0xffda46, 0x45d7a3, 0x348ce5, 0x914cee];
  shade(4.83, -4.35, 2.67);
  base.drum(0xffeac1, 4.83, 2.35, -4.35, 1.92, 4.7, 0.64, 10);
  base.drum(0xd4444c, 4.83, 5.58, -4.35, 1.92, 2.14, 0.07, 10);
  base.drum(0xe26039, 4.83, 0.38, -4.35, 1.97, 0.78, 0.95, 10);
  base.box(0x70404b, 4.83, 0.94, -2.55, 0.97, 1.95, 0.31);
  const blades = motion(4.83, 4.49, -2.38, m => {
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      m.box(0xfff0d7, 1.58 * Math.sin(a), 1.58 * Math.cos(a), 0, 0.24, 3.36, 0.16, [0, 0, -a]);
      m.box(inks[i], 2.26 * Math.sin(a), 2.26 * Math.cos(a), 0.1, 0.92, 1.61, 0.17, [0, 0, -a]);
    }
    m.stone(0xffb727, 0, 0, 0.27, 0.56, 0.56, 0.56);
  });
  life.windmill(blades);
  tree(-5.1, -4.8, 1.32);
  tree(-6.85, -3.38, 0.92, 0xffa454);
  tree(5.4, 5.2, 1.12);
  // 戶外畫架
  for (const x of [-5.1, -3.4]) base.beam(0x925137, [x, 0, 4.98], [-4.25, 2.83, 4.8], 0.18);
  base.box(0xfff5cf, -4.25, 1.8, 5.02, 2.2, 1.6, 0.15);
  base.stone(inks[1], -3.8, 2.12, 5.13, 0.33, 0.32, 0.06);
  base.box(inks[3], -4.25, 1.36, 5.14, 1.7, 0.41, 0.06);
  inks.forEach((color, i) => {
    one.drum(color, -5.72 + 0.57 * i, 0.24, 5.73, 0.26, 0.5);
    lights.stone(color, -4.3 + i * 1.28, 0.2, -6.7, 0.28, 0.28, 0.28);
    const radius = 4.3 + i * 0.34;
    const point = k => [radius * Math.cos(k * Math.PI / 12), 0.38 + radius * Math.sin(k * Math.PI / 12), -6.38];
    for (let j = 0; j < 12; j++) {
      three.beam(color, point(j), point(j + 1), 0.36, 0.38);
    }
  });
  for (const x of [-7.52, 7.52]) {
    two.box(0xffedbc, x, 0.78, -1.6, 1.68, 1.65, 1.7);
    two.drum(x < 0 ? inks[4] : inks[0], x, 2.17, -1.6, 1.63, 1.26, 0, 4, [0, Math.PI / 4, 0]);
    two.box(0x7e4155, x, 0.58, -0.74, 0.62, 1.18, 0.15);
  }
}

// 程式森林島 · 林冠棧道、樹屋、菌菇與溪流
function forest({ base, one, two, three, lights, tree, shade, life, motion }) {
  const bark = 0x72422d, boards = 0xd88640;
  for (const [x, z, s] of [[-7.3, -3.5, 1.28], [-4, -5.8, 1.45], [-2.2, -6.9, 1.1],
    [0, -7.1, 1.36], [1.74, -6.92, 1.04], [7.25, 3.86, 0.87], [-7.3, 3.8, 0.88]]) {
    tree(x, z, s);
  }
  shade(5.25, -3.9, 3.3);
  base.drum(bark, 5.25, 2.9, -3.9, 1.06, 5.82, 0.65);
  for (const sign of [-1, 1]) {
    base.beam(bark, [5.25, 2, -3.9], [5.25 + 2 * sign, 5.18, -4], 0.71);
  }
  const crown = motion(5.25, 4.2, -4, m => {
    for (const sign of [-1, 1]) {
      m.stone(0x198348, sign * 1.56, 1.6, 0, 1.75, 1.72, 1.86);
      m.stone(0x51bc49, sign, 3.07, 0, 2.25, 1.93, 2.09);
    }
    m.stone(0x9edc52, 0, 4.29, 0, 1.8, 1.42, 1.75);
  });
  life.tree(crown, 4, 0xb3ee58);
  base.drum(boards, 5.25, 2.81, -3.32, 2.17, 0.36);
  for (const x of [4.77, 5.72]) base.beam(bark, [x, 0, -1.16], [x, 3.12, -1.63], 0.16);
  for (let i = 0; i < 6; i++) base.box(boards, 5.25, 0.22 + i * 0.47, -1.16 - i * 0.08, 1.02, 0.13, 0.19);
  one.box(0xf2bc6e, 5.25, 3.89, -2.88, 2.42, 1.88, 1.9);
  one.box(0x542e22, 5.25, 3.76, -1.85, 0.86, 1.56, 0.21);
  one.drum(0xa73332, 5.25, 5.34, -2.88, 2.48, 1.55, 0, 4, [0, Math.PI / 4, 0]);
  // 藍色菌蓋在夜間保留微光，位置避開正前方守護島民。
  for (let i = 0; i < 14; i++) {
    const x = (i % 2 ? -1 : 1) * (3.8 + noise(i + 5) * 2.26);
    const z = 3.96 + noise(i) * 1.88;
    const s = 0.42 + 0.65 * noise(i + 11);
    base.drum(0xf6dfb9, x, 0.38 * s, z, 0.15 * s, 0.8 * s, 0.7, 6);
    lights.drum(i % 3 ? 0x4dfce6 : 0xe592ff, x, 0.85 * s, z, 0.48 * s, 0.45 * s, 0.3);
  }
  for (let i = 0; i < 13; i++) {
    const x = 7.55 + 0.37 * Math.sin(i * 0.65), z = -2.3 + i * 0.47;
    base.stone(0x20aabe, x, 0.03, z, 0.69, 0.06, 0.67, i);
    if (i % 2) two.stone(0x97eaed, x, 0.09, z, 0.32, 0.05, 0.13);
  }
  for (let i = 0; i < 15; i++) {
    const x = -4.1 + 0.58 * i, y = 2.85 - 0.92 * Math.sin(i * Math.PI / 14);
    three.box(boards, x, y, -5.6, 0.5, 0.16, 0.96);
    for (const z of [-6.04, -5.16]) three.box(bark, x, y + 0.51, z, 0.66, 0.1, 0.1);
    if (i % 3 === 0) three.box(bark, x, y + 0.23, -5.16, 0.11, 0.69, 0.11);
  }
}

// 演算法山 · 層疊砂岩、分岔石階和山泉
function peaks({ base, one, two, three, lights, motion, tree, shade }) {
  for (const [x, z, h, r] of [[-4.8, -4.4, 8.4, 2.79], [-1.84, -6.5, 5.16, 2.16], [5.55, -4.33, 5.87, 2.18]]) {
    shade(x, z, r + 0.9);
    const strata = [0x9d4726, 0xe47b36, 0xb64d23, 0xe58734, 0xffbe51];
    strata.forEach((c, i) => {
      const radius = (1 - i * 0.14) * r;
      base.drum(c, x, h * (0.094 + i * 0.174), z, radius, h * 0.19, 0.84, 6, [0, x, 0]);
    });
    base.drum(0xffe8a4, x, h * 0.92, z, 0.41 * r, h * 0.13, 0.84, 6, [0, x, 0]);
  }
  base.beam(0x27b9c9, [-4.8, 7.57, -3.33], [-4.8, 0.22, -1.31], 1.33, 0.65);
  base.stone(0x21bad4, -4.78, 0.04, -1.17, 1.56, 0.18, 1.1);
  for (let i = 0; i < 8; i++) {
    base.stone(0xc1f6ee, -5.55 + i * 0.23, 0.29, -1.24 + noise(i) * 0.65, 0.25, 0.31, 0.3);
    one.box(0xffd172, 4.14 + i * 0.27, 0.24 + i * 0.29, -2.21 - i * 0.18, 1.28, 0.45, 0.62);
  }
  motion(-4.8, 0, -0.89, m => {
    for (let i = 0; i < 6; i++) m.box(0xaef8fb, (i % 3 - 1) * 0.4, i * 1.02, 0, 0.16, 0.66, 0.09);
  }, (m, t) => {
    const drop = 1.25 - (t * 2.85) % 1.02;
    m.rotation.x = -0.268;
    m.position.set(-4.8, drop, -0.89 - drop * 0.275);
  });
  tree(6.89, 4.17, 0.92);
  tree(-6.8, 4.11, 0.81);
  for (const x of [-4.75, 4.75]) {
    base.drum(0xad521c, x, 0.24, 5.6, 0.89, 0.48, 0.88, 4, [0, 0.78, 0]);
    base.box(0xffc05b, x, 1.33, 5.6, 0.86, 1.86, 0.86);
    lights.box(0xffed85, x, 1.52, 6.07, 0.42, 0.42, 0.08, [0, 0, 0.78]);
    two.drum(0xffdc55, x, 2.88, 5.6, 0.82, 1.34, 0, 4, [0, 0.78, 0]);
  }
  three.drum(0x984b2f, -4.8, 9.26, -4.4, 0.11, 2.13);
  three.box(0xe93e26, -4.07, 9.95, -4.4, 1.52, 0.85, 0.15);
}

// 資料海灣 · 貨櫃碼頭與運轉中的吊車
function port({ base, one, two, three, lights, motion, shade }) {
  const orange = 0xff9826, navy = 0x1b3a55;
  const cargo = (model, x, y, z, color) => {
    model.box(color, x, y, z, 2.5, 1.18, 1.34);
    for (let i = -3; i <= 3; i++) model.box(navy, x + i * 0.34, y, z + 0.69, 0.08, 0.92, 0.06);
    model.box(0xfff0db, x + 0.94, y + 0.26, z + 0.72, 0.34, 0.29, 0.08);
  };
  shade(-5.93, -3.9, 2.6);
  base.box(navy, -5.93, 0.39, -3.9, 2.93, 0.82, 2.61);
  for (const x of [-6.62, -5.24]) {
    base.box(orange, x, 3.64, -3.9, 0.32, 6.24, 0.71);
    for (let i = 0; i < 4; i++) base.beam(orange, [x, 0.72 + i * 1.41, -3.9], [-11.86 - x, 2.13 + i * 1.41, -3.9], 0.17);
    base.beam(navy, [-5.93, 8.32, -3.9], [x < -6 ? -8.3 : -1.5, 6.51, -3.9], 0.13);
  }
  base.box(orange, -4.4, 6.45, -3.9, 8.55, 0.53, 1.1);
  base.box(navy, -5.93, 7.34, -3.9, 0.34, 2, 0.36);
  base.box(0xfdf1cf, -5.93, 5.36, -3.18, 1.98, 1.85, 1.34);
  base.box(0x144967, -5.93, 5.53, -2.48, 1.55, 0.75, 0.12);
  motion(-3.19, 4.46, -3.91, m => {
    m.box(navy, 0, 0.92, 0, 0.13, 2.22, 0.13);
    m.box(0xe84236, 0, -0.36, 0, 1.37, 1.18, 1.28);
    m.box(0xffdfa9, 0, -0.36, 0.66, 0.23, 1.2, 0.05);
  }, (m, t) => { m.position.x = -3.18 + Math.sin(t * 0.62) * 0.33; });
  cargo(base, 4.97, 0.6, -5.12, 0xe94e35);
  cargo(base, 5.5, 0.6, -3.47, 0x237cac);
  cargo(one, 5.36, 1.82, -4.72, 0xffbf38);
  cargo(two, -4.54, 0.59, 5.52, 0x27bc9b);
  for (let i = 0; i < 5; i++) base.drum(i % 2 ? 0xed3028 : 0xffefd5, -7.37, 0.49 + i * 0.74, 3.37, 1.18 - i * 0.1, 0.79, 0.91);
  base.drum(navy, -7.37, 3.99, 3.37, 1.12, 0.32);
  lights.drum(0xffef81, -7.37, 4.57, 3.37, 0.68, 0.88);
  base.drum(0xca3326, -7.37, 5.39, 3.37, 1.03, 0.92, 0);
  for (const x of [-1, 0, 1]) three.drum(orange, x, 0.55, -7.23, 0.37, 1.18, 1, 8);
}

// AI 智慧島 · 懸浮機器人與六角能源塔
function skyLab({ base, one, two, three, lights, motion, shade, life }) {
  const indigo = 0x32245f, pearl = 0xf3e8ff, aqua = 0x48ffff;
  shade(-5.04, -3.75, 3.44);
  base.drum(indigo, -5.04, 0.41, -3.75, 2.53, 0.86, 0.83, 6);
  lights.drum(aqua, -5.04, 0.87, -3.75, 1.75, 0.11, 1, 6);
  const robot = motion(-5.04, 4.27, -3.75, m => {
    m.box(pearl, 0, 0, 0, 3.53, 2.77, 2.45);
    m.box(0x151737, 0, 0, 1.2, 3.09, 2.06, 0.31);
    m.drum(indigo, 0, -1.44, 0, 1.1, 0.36, 1.3);
    for (const x of [-1.87, 1.87]) {
      m.drum(0xe650be, x, 0, 0, 0.87, 0.52, 1, 10, [0, 0, Math.PI / 2]);
      m.box(pearl, x, 1.49, 0, 0.26, 1.89, 0.3);
    }
  });
  const trim = motion(0, 0, 0, m => {
    for (const sign of [-1, 1]) {
      m.stone(aqua, sign * 1.87, 2.51, 0, 0.26, 0.26, 0.26);
    }
    m.ring(aqua, 0, -1.93, 0, 1.51, 0.081, [Math.PI / 2, 0, 0]);
  }, null, true);
  robot.add(trim);
  life.robot(robot);
  for (let i = 0; i < 6; i++) {
    const x = 1.65 + i * 1.13, z = -6.79 + i * 0.6;
    const h = [1.86, 3, 4.22, 6.68, 4.75, 3.33][i];
    shade(x, z, 1.32);
    base.drum(indigo, x, h / 2, z, 0.81, h, 1, 6);
    base.drum(pearl, x, h, z, 0.84, 0.34, 1, 6);
    lights.drum(i % 2 ? aqua : 0xff62d7, x, h - 0.45, z, 0.85, 0.29, 1, 6);
    one.box(0xd475f7, x, h * 0.41, z + 0.77, 0.16, h * 0.69, 0.13);
  }
  for (const x of [-4.85, 4.85]) {
    base.drum(indigo, x, 0.45, 4.3, 1.02, 0.9, 0.75, 6);
    two.drum(0xeb83f6, x, 1.67, 4.3, 0.63, 1.75, 0, 6);
    three.ring(aqua, x, 1.9, 4.3, 1.21, 0.085, [1.13, 0, 0]);
  }
}

const builders = { sys: workshop, citizen: fortress, create: studios, code: forest, algo: peaks, data: port, ai: skyLab };

export function buildIslandLandscape(id, angle, groundY, stages) {
  const root = new THREE.Group();
  root.name = "landscape-" + id;
  root.position.y = groundY;
  const coast = coastProfile(id, angle);
  const [,, rock,,, accent, leaf] = palettes[id];
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.83 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const base = new Model(), lights = new Model();
  const one = new Model(), two = new Model(), three = new Model();
  const movements = [];
  const shadows = [];
  const treeCoords = [];
  const life = createIslandLife(root, id, solid, glow, angle);

  function motion(x, y, z, build, update, luminous = false) {
    const model = new Model();
    build(model);
    const mesh = model.mount(root, luminous ? glow : solid);
    mesh.position.set(x, y, z);
    if (update) movements.push(t => update(mesh, t));
    return mesh;
  }

  function shade(x, z, radius) {
    shadows.push([x, z, radius]);
  }

  function tree(x, z, s, color = leaf) {
    shade(x, z, 1.56 * s);
    treeCoords.push({ x, z, y: groundY + 2.6 * s });
    const crown = motion(x, 0, z, m => {
      m.drum(0x713e27, 0, 1, 0, 0.31, 2.05, 0.68, 6);
      if (id === "code") {
        for (let j = 0; j < 3; j++) {
          m.drum([0x09564b, 0x0a8e64, 0x57c960][j], 0, 2.07 + j, 0, 1.66 - j * 0.28, 2.7, 0, 7);
        }
      } else {
        m.stone(color, 0, 2.53, 0, 1.48, 1.39, 1.45);
        m.stone(id === "create" ? 0xdcc2e8 : color, -0.56, 3.36, 0, 1.03, 1, 1);
      }
    });
    crown.scale.setScalar(s);
    life.tree(crown, 3.36 * s, color);
  }

  builders[id]({ base, one, two, three, lights, motion, shade, tree, life });
  // 沿外緣堆疊礁石、草簇、沙灘碎石，刻意留下兩側吊橋與進港通道。
  for (let i = 0; i < 38; i++) {
    const a = TAU * i / 38 + angle;
    if (coast.clearance(a) < 0.24) continue;
    const x = Math.cos(a), z = Math.sin(a);
    const delta = coast.offset(a);
    const beach = 10.26 + delta * 0.83;
    const size = 0.28 + noise(i + angle) * 0.78;
    base.stone(rock, x * beach, -1.26, z * beach, size, size * 0.91, size * 0.83, a);
    base.stone(0xfdefc4, x * beach - z, -1.18, z * beach + x, 0.26, 0.15, 0.23, a);
    const edge = 8.38 + delta * 0.53;
    if (id === "sys" || id === "ai" || id === "data") {
      base.drum(rock, x * edge, 0.31, z * edge, 0.31, 0.68, 0.94, 6);
      lights.drum(accent, x * edge, 0.69, z * edge, 0.28, 0.11, 1, 6);
    } else {
      base.stone(leaf, x * edge, 0.21, z * edge, size, size * 0.77, size, a);
      base.stone(i % 3 ? 0xffce51 : 0xfff5de, x * edge, size * 0.84 + 0.21, z * edge, 0.2, 0.18, 0.19);
    }
  }

  // 前六階自高地下降至登船處，後面八片短木板沿用原碼頭的高度和方向。
  const yaw = Math.PI / 2 - coast.inward;
  for (let i = 0; i < 14; i++) {
    const r = i < 6 ? 9.15 + i * 0.34 : 11.26 + (i - 6) * 0.46;
    const y = i < 6 ? -0.16 - i * 0.325 : -1.96;
    base.box(i % 2 ? 0xca874e : 0xe6a86a, r * Math.sin(yaw), y, r * Math.cos(yaw),
      2.32, i < 6 ? 0.37 : 0.085, i < 6 ? 0.34 : 0.43, [0, yaw, 0]);
  }
  const map = paintGround(id, shadows, coast.inward);
  addTerrain(root, base, id, coast, map);
  base.mount(root, solid);
  lights.mount(root, glow);
  // 使用原本的分級建築群組，升級、重播、教師預覽、切換學生都共用一條顯示路徑。
  [one, two, three].forEach((detail, i) => {
    const mesh = detail.mount(stages[i], solid);
    mesh.name = "landscape-" + id + "-tier" + (i + 1);
  });
  return { root, life, treeCoords, coastOffset: coast.offset, animate: t => movements.forEach(f => f(t)) };
}
