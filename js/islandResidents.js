import { Model } from "./islandModel.js";
import { robotFace } from "./islandLife.js";

const smooth = (value, lo, hi) => THREE.MathUtils.smoothstep(value, lo, hi);
const blink = (t, phase) => 1 - 0.94 * Math.pow(Math.max(0, Math.cos(t * (1.45 + 0.1 * Math.sin(phase)) + phase)), 135);

// 對話、愛心和音符共用三張小圖；不建立 DOM 視窗，也不參與選島。
const icons = new Map();
function emotion(kind) {
  if (!icons.has(kind)) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const c = canvas.getContext("2d");
    c.fillStyle = "#fffaf1";
    c.strokeStyle = "#284258";
    c.lineWidth = 4;
    c.beginPath();
    c.ellipse(48, 42, 43, 34, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(30, 68); c.lineTo(24, 87); c.lineTo(49, 71); c.fill();
    if (kind === "heart") {
      c.fillStyle = "#f94a70";
      c.beginPath();
      c.moveTo(48, 63); c.bezierCurveTo(-8, 29, 38, 12, 48, 32);
      c.bezierCurveTo(58, 12, 104, 29, 48, 63); c.fill();
    } else if (kind === "note") {
      c.fillStyle = "#167b9e";
      c.fillRect(52, 21, 7, 33); c.fillRect(56, 21, 15, 9);
      c.beginPath(); c.ellipse(42, 54, 16, 11, -0.3, 0, Math.PI * 2); c.fill();
    } else {
      for (const x of [28, 48, 68]) {
        c.fillStyle = "#19637a";
        c.beginPath(); c.arc(x, 42, 6, 0, Math.PI * 2); c.fill();
      }
    }
    const map = new THREE.CanvasTexture(canvas);
    map.encoding = THREE.sRGBEncoding;
    icons.set(kind, new THREE.SpriteMaterial({ map, depthWrite: false, toneMapped: false }));
  }
  return icons.get(kind);
}

// 衣物跟著軀幹，帽子和臉部跟著頭骨。合併同一關節的零件，減少繪製次數。
export function dressGuardian(npc) {
  const { id, bodyPivot, headPivot, animRefs: refs } = npc;
  const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78 });
  const badge = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const body = new Model(), head = new Model();
  const gold = 0xffc64c, cream = 0xffeece;
  const scarf = { sys: 0x1468aa, citizen: 0x173978, create: 0xee405e, code: 0x03906c, algo: 0xb73123, data: 0xf27324, ai: 0x7340d8 }[id];
  const y = id === "algo" ? 0.91 : id === "ai" ? 0.52 : 0.62;
  const r = id === "algo" ? 0.252 : 0.335;
  body.drum(scarf, 0, y, 0, r, 0.12, 0.98, 12);
  body.drum(gold, 0, y - 0.05, 0, r + 0.006, 0.023, 1, 12);
  body.stone(gold, 0, y - 0.04, r, 0.067, 0.075, 0.036);
  if (id === "ai") {
    refs.face = robotFace(headPivot, badge);
    refs.face.mesh.scale.set(0.145, 0.102, 0.18);
    refs.face.mesh.position.set(0, 0.02, 0.312);
    for (const s of [-1, 1]) {
      head.drum(0x7240cd, s * 0.3, 0.034, 0, 0.133, 0.083, 1, 10, [0, 0, Math.PI / 2]);
      head.drum(0xff6bd3, s * 0.35, 0.034, 0, 0.084, 0.06, 1, 10, [0, 0, Math.PI / 2]);
    }
  } else {
    for (const s of [-1, 1]) {
      const crane = id === "algo";
      const z = { sys: 0.27, citizen: 0.262, create: 0.284, code: 0.29, algo: 0.178, data: 0.267 }[id];
      head.stone(0xff8794, s * (crane ? 0.132 : 0.222), crane ? 0.2 : -0.042, z, 0.068, 0.033, 0.036);
    }
    if (id === "data" || id === "create") {
      const hat = id === "data" ? gold : 0xe92c55;
      head.drum(hat, 0, 0.29, 0, 0.365, 0.065, 1, 14);
      head.drum(hat, 0, 0.38, 0, 0.325, 0.16, 0.65, 12);
      head.drum(id === "data" ? 0x146b86 : cream, 0, 0.337, 0, 0.331, 0.042, 0.99, 12);
      head.stone(hat, 0, 0.473, 0, 0.071, 0.064, 0.064);
    }
    if (id === "sys" || id === "citizen" || id === "code") {
      body.box(scarf, 0, 0.52, -0.34, 0.52, 0.52, 0.21);
      body.box(0x744028, 0, 0.56, -0.46, 0.46, 0.22, 0.055);
      for (const x of [-0.17, 0.17]) {
        body.box(gold, x, 0.49, -0.49, 0.06, 0.13, 0.035);
        body.beam(scarf, [x, 0.68, -0.29], [x, 0.42, 0.31], 0.071);
      }
    }
    if (id === "algo") {
      head.drum(0x9e3e20, 0, 0.48, 0.022, 0.33, 0.044, 0.87, 12);
      head.stone(gold, 0, 0.625, 0.02, 0.066, 0.08, 0.066);
    }
    if (id === "create" || id === "sys" || id === "code") {
      body.box(scarf, 0, 0.365, 0.345, 0.34, 0.29, 0.042);
      body.box(cream, 0, 0.36, 0.369, 0.235, 0.13, 0.025);
      for (let i = 0; i < 3; i++) body.box([0xfb5c4a, gold, 0x0ca3c2][i], (i - 1) * 0.067, 0.4, 0.39, 0.04, 0.077, 0.02);
    }
  }
  body.mount(bodyPivot, fabric);
  head.mount(headPivot, fabric);
  const glint = new THREE.SphereGeometry(0.014, 5, 4);
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const eye of refs.eyes) {
    const dot = new THREE.Mesh(glint, shine);
    dot.position.set(-0.009, 0.012, eye.geometry.parameters.radius * 0.88);
    eye.add(dot);
    eye.scale.set(1.15, 1.22, 1.1);
  }
  // 工作台上的工具、顏料和機件。
  if (refs.board) {
    const painting = new Model();
    painting.box(0x85dbee, 0, 0, 0.028, 0.48, 0.36, 0.014);
    painting.stone(gold, 0.12, 0.076, 0.049, 0.068, 0.067, 0.014);
    painting.stone(0x4c975b, -0.075, -0.068, 0.051, 0.168, 0.13, 0.022);
    painting.box(0x1e95ae, 0, -0.126, 0.074, 0.48, 0.1, 0.014);
    refs.paint = painting.mount(refs.board, badge);
  }
  if (refs.machine) {
    const unit = new Model();
    unit.box(0x164a65, 0, 0, 0, 0.53, 0.36, 0.39);
    unit.box(gold, 0, 0.17, 0, 0.58, 0.06, 0.42);
    unit.box(0x29ded3, -0.078, 0.02, 0.204, 0.27, 0.15, 0.02);
    for (const y of [0.07, -0.025]) unit.stone(gold, 0.151, y, 0.214, 0.039, 0.04, 0.027);
    unit.mount(refs.machine, fabric);
  }
  npc.blink = t => {
    const open = blink(t, npc.phase);
    for (const eye of refs.eyes) eye.scale.y = 1.22 * open;
    if (refs.face) refs.face.mesh.scale.y = 0.102 * open;
  };
}

export function restPose(npc, t) {
  const cycle = (t + npc.phase * 2.8) % 17;
  const look = smooth(cycle, 10, 11) - smooth(cycle, 13.5, 14.5);
  const stretch = smooth(cycle, 14.5, 15.5) - smooth(cycle, 16, 17);
  npc.headPivot.rotation.y += look * 0.61 * Math.sin((cycle - 10) * 1.51);
  npc.headPivot.rotation.x -= 0.24 + stretch * 0.18;
  npc.bodyPivot.rotation.x -= stretch * 0.14;
  npc.rightArm.rotation.z += stretch * 1.92;
  npc.leftArm.rotation.z -= stretch * 1.92;
}

// 遠景用一個網格取代眼睛、四肢等小於一個像素的細節。
function distantFigure(kind, root, color) {
  const m = new Model();
  const fur = { bunny: 0xffefe6, duck: 0xffc72f, villager: 0xffc97e, penguin: 0x364a61, bear: 0xb87a54, cat: 0xf2b676, chibi: 0xf9c792 }[kind];
  m.stone(kind === "chibi" || kind === "villager" ? color : fur, 0, 0.17, 0, 0.17, 0.19, 0.19);
  m.stone(fur, 0, 0.36, 0.05, 0.17, 0.16, 0.16);
  if (kind === "bunny") {
    for (const s of [-1, 1]) m.box(fur, s * 0.062, 0.49, 0.05, 0.06, 0.18, 0.058);
  } else if (kind === "villager" || kind === "chibi") {
    m.drum(0xffb734, 0, 0.49, 0.05, 0.18, 0.16, 0.45);
  } else if (kind === "cat" || kind === "bear") {
    for (const s of [-1, 1]) m.stone(fur, s * 0.125, 0.48, 0.05, 0.058, 0.075, 0.058);
  }
  const mesh = m.mount(root, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = "distant-" + kind;
  return mesh;
}

export function prepareResident(resident, life, color) {
  const { root, headPivot, bodyPivot, species, kind } = resident;
  const type = species || kind;
  const far = distantFigure(type, root, color);
  const detail = new Model();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true });
  if (kind === "bunny" || kind === "villager") {
    const face = new Model();
    for (const s of [-1, 1]) {
      face.stone(0x221a2c, 0.057 * s, 0.027, 0.12, 0.02, 0.026, 0.021);
      face.stone(0xff8799, 0.086 * s, -0.012, 0.102, 0.025, 0.018, 0.018);
    }
    face.mount(headPivot, material);
  }
  if (species === "chibi" || type === "villager") {
    detail.box(color, 0, 0.18, -0.15, 0.22, 0.24, 0.108);
    detail.box(0xffbd50, 0, 0.21, -0.212, 0.222, 0.061, 0.02);
  } else {
    detail.drum(color, 0, type === "duck" ? 0.225 : 0.26, 0.05, 0.15, 0.055, 1, 10);
    detail.stone(0xffc137, 0, 0.22, 0.19, 0.038, 0.046, 0.031);
  }
  detail.mount(bodyPivot, material);
  const signal = new THREE.Sprite(emotion("heart"));
  signal.position.y = 0.91;
  signal.visible = false;
  signal.raycast = () => {};
  root.add(signal);
  let tap = -Infinity;
  const trigger = life.register(root, type, t => { tap = t; }, [0.37, 0.45, 0.37]);
  trigger.position.y = 0.3;
  resident.react = (t, near, chatting = false) => {
    const elapsed = t - tap;
    const active = elapsed >= 0 && elapsed < 1.6;
    bodyPivot.visible = near || active;
    far.visible = !bodyPivot.visible;
    signal.visible = active || (near && chatting);
    if (signal.visible) {
      signal.material = emotion(!active ? "chat" : type === "duck" || type === "penguin" ? "note" : "heart");
      const pop = active ? Math.min(1, elapsed * 6, (1.6 - elapsed) * 4) : 0.85;
      signal.scale.setScalar(pop * 0.68);
      signal.position.y = 0.92 + Math.sin(t * 6) * 0.046;
    }
    bodyPivot.rotation.y = 0;
    bodyPivot.position.y = 0;
    if (!active) return;
    const u = Math.min(1, elapsed / 1.15);
    const hop = Math.abs(Math.sin(u * Math.PI * (type === "bunny" ? 3 : 2)));
    bodyPivot.position.y = hop * (type === "bunny" ? 0.48 : 0.29);
    if (type === "duck" || type === "cat" || type === "penguin") bodyPivot.rotation.y = smooth(u, 0, 1) * Math.PI * 2;
    if (resident.armR) resident.armR.rotation.z = 1.55 + 0.6 * Math.sin(u * 24);
    headPivot.rotation.x = -0.27 * hop;
  };
}

// 每對島民共用一個時鐘，輪流說話，並沿著廣場走回原位。
export function updateBuddy(bd, t, rec) {
  const p = (t + bd.islandIndex * 3.7) % 21;
  const { root, headPivot, bodyPivot, armL, armR, tailPivot } = bd;
  const left = bd.seat;
  const visit = smooth(p, 2, 6) - smooth(p, 11, 15);
  const rest = left ? smooth(p, 15, 16) - smooth(p, 19, 20.5) : 0;
  const walking = visit > 0 && visit < 1;
  const chat = p >= 6 && p < 11;
  const talking = chat && (Math.floor((p - 6) / 1.25) % 2 === (left ? 0 : 1));
  const greet = t >= bd.greetStart && t - bd.greetStart < 1.65;
  const x = THREE.MathUtils.lerp(bd.homeX, left ? -2.2 : -1.04, visit);
  const z = bd.homeZ - (left ? 1.87 : 0.18) * visit - rest * 0.59;
  const stride = Math.sin(t * 7.4 + bd.phase);
  const bob = walking ? 0.105 * Math.abs(stride) : (1 + Math.sin(t * 3 + bd.phase)) * 0.028;
  root.position.set(x, bd.baseY + bob + 0.26 * rest, z);
  let yaw = bd.baseYaw;
  if (walking) yaw = Math.atan2((left ? -0.15 : -3.59) * (p < 6 ? 1 : -1), (left ? -1.87 : -0.18) * (p < 6 ? 1 : -1));
  if (chat) yaw = left ? 1.32 : -1.32;
  if (greet) yaw = Math.atan2(rec.dockPos.x - rec.group.position.x - x, rec.dockPos.z - rec.group.position.z - z);
  const diff = yaw - root.rotation.y;
  root.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * 0.19;
  headPivot.rotation.set(-0.24 - rest * 0.25 + (talking ? stride * 0.18 : 0), 0.27 * Math.sin(t * 1.95 + bd.phase), 0);
  bodyPivot.rotation.z = walking ? stride * 0.07 : 0;
  const stretch = (smooth(p, 16, 17.3) - smooth(p, 18, 19)) * rest;
  armL.rotation.z = -stretch * 1.9;
  armR.rotation.z = greet || talking ? 1.74 + stride * 0.56 : stretch * 1.9;
  if (tailPivot) tailPivot.rotation.y = Math.sin(t * 4.2 + bd.phase) * 0.36;
  bd.react(t, rec.nearby, talking);
}
