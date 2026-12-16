import { Model, linear } from "./islandModel.js";

const TAU = Math.PI * 2;
const flowers = {
  sys: [0xffbc48, 0x72ffdd], citizen: [0xf34842, 0xffc235], create: [0xff557a, 0xffec65],
  code: [0x7fffe5, 0xc680ff], algo: [0xff6538, 0xffeb88], data: [0x48e6e0, 0xf98455],
  ai: [0xf662ff, 0x5ff7ff]
};

// 連續按下時重新加速，角度從上一幀接續，避免葉片瞬間倒轉。
function windmillMotion(blades, register) {
  let start = -Infinity;
  const spin = t => { start = t; };
  register(blades, "windmill", spin, [3.14, 3.14, 0.68]);
  const house = register(blades.parent, "studio", spin, [1.94, 3.54, 1.94]);
  house.position.set(4.83, 3.14, -4.35);
  return (t, dt) => {
    const boost = t < start ? 0 : Math.max(0, 1 - (t - start) / 3);
    blades.rotation.z += dt * (0.56 + 6 * boost * boost);
  };
}

// 小助理與實驗室機器人共用三種像素表情。只切換預製網格。
const faces = [];
export function robotFace(parent, material) {
  if (!faces.length) {
    for (let mood = 0; mood < 3; mood++) {
      const m = new Model();
      for (const side of [-1, 1]) {
        const x = side * 0.71;
        if (mood === 0) {
          m.box(0x48ffff, x, 0.21, 0, 0.39, 0.71, 0.12);
        } else if (mood === 1) {
          for (const dir of [-1, 1]) m.box(0xffe65c, x + dir * 0.17, 0.24, 0, 0.18, 0.63, 0.12, [0, 0, dir * 0.69]);
        } else {
          for (const [dx, y, w] of [[-0.19, 0.51, 0.25], [0.19, 0.51, 0.25], [0, 0.31, 0.81], [0, 0.12, 0.53], [0, -0.07, 0.22]]) {
            m.box(0xff5282, x + dx, y, 0, w, 0.21, 0.13);
          }
        }
        m.box(0xff94be, side * 1.08, -0.33, 0, 0.31, 0.12, 0.12);
        if (mood) m.box(0xffe4ec, side * 0.31, -0.36, 0, 0.16, 0.23, 0.13);
      }
      m.box(0xffd3ed, 0, -0.52, 0, 0.52, 0.14, 0.13);
      faces.push(m.geometry());
    }
  }
  const mesh = new THREE.Mesh(faces[0], material);
  let index = 0;
  mesh.name = "pixel-face";
  parent.add(mesh);
  return {
    mesh,
    next() {
      index = (index + 1) % faces.length;
      mesh.geometry = faces[index];
    }
  };
}

function garden(root, id, solid, phase) {
  const greens = new Model(), petals = new Model();
  const pots = ["sys", "data", "ai"].includes(id);
  const patches = [[-3.55, 3.52], [3.85, 3.92], [-3.7, -1.34], [3.26, -1.67]];
  if (!pots) patches.push([-2.02, 7.34], [2, 7.35]);
  for (const [x, z] of patches) {
    if (pots) {
      greens.box(0x37546a, x, 0.16, z, 1.56, 0.33, 0.76);
      greens.box(0xefc07a, x, 0.32, z, 1.64, 0.1, 0.81);
      greens.box(0x553639, x, 0.38, z, 1.51, 0.04, 0.7);
    }
    for (let i = 0; i < 7; i++) {
      const u = phase + 2.4 * i + x;
      const px = x + (i - 3) * 0.2, pz = z + Math.sin(u) * 0.19;
      const y = pots ? 0.38 : 0;
      const h = 0.46 + 0.12 * Math.cos(u);
      for (const s of [-1, 1]) {
        greens.drum(s > 0 ? 0x50bd59 : 0x1b8d60, px + 0.09 * s, y + 0.14, pz, 0.12, h, 0, 4, [0.27 * Math.cos(u), u, s * 0.63]);
      }
      if (i % 2) continue;
      greens.drum(0x298056, px, y + h / 2, pz, 0.037, h, 1, 4);
      const color = flowers[id][(i / 2) % 2];
      for (let j = 0; j < 5; j++) {
        const a = j * TAU / 5;
        petals.drum(color, px + Math.sin(a) * 0.13, y + h, pz + Math.cos(a) * 0.13, 0.069, 0.085, 1.4, 5);
      }
      petals.drum(0xffeb94, px, y + h + 0.04, pz, 0.094, 0.13, 0.8, 6);
    }
  }
  const bed = greens.mount(root, solid);
  const blooms = petals.mount(root, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  bed.name = "flower-beds";
  blooms.name = "night-blossoms";
  bed.castShadow = false;
  return (t, night) => {
    blooms.material.color.setScalar(0.83 + night * (0.46 + 0.26 * Math.sin(t * 1.8 + phase)));
  };
}

const insectShapes = new Map();
function insectShape(bee, color) {
  if (insectShapes.has(color)) return insectShapes.get(color);
  const body = new Model();
  body.stone(0x38233c, 0, 0, 0, 0.09, 0.105, 0.26);
  if (bee) {
    for (const z of [-0.12, 0.05]) body.drum(0xffc322, 0, 0, z, 0.119, 0.1, 1, 7, [Math.PI / 2, 0, 0]);
  } else {
    for (const s of [-1, 1]) body.beam(0x44245f, [0, 0, 0.16], [0.12 * s, 0.14, 0.33], 0.025);
  }
  const wing = new Model();
  if (bee) {
    wing.stone(0xd4fcff, 0.19, 0, 0, 0.22, 0.04, 0.12);
  } else {
    wing.stone(0x332958, 0.26, 0, 0.11, 0.31, 0.057, 0.23);
    wing.stone(color, 0.25, 0.02, 0.11, 0.264, 0.05, 0.19);
    wing.stone(color, 0.21, 0, -0.15, 0.22, 0.048, 0.16);
    wing.stone(0xfff6c3, 0.36, 0.075, 0.14, 0.059, 0.018, 0.064);
  }
  const pair = [body.geometry(), wing.geometry()];
  insectShapes.set(color, pair);
  return pair;
}

function pollinators(root, solid, phase) {
  const swarm = new THREE.Group();
  swarm.name = "pollinators";
  root.add(swarm);
  const bugs = [0xff893b, 0xffc322, 0x4df0ff, 0xf761bf].map((color, i) => {
    const bee = i === 1;
    const [body, wing] = insectShape(bee, color);
    const bug = new THREE.Mesh(body, solid);
    bug.name = bee ? "bee" : "butterfly";
    const left = new THREE.Mesh(wing, solid), right = new THREE.Mesh(wing, solid);
    left.scale.x = -1;
    bug.add(left, right);
    swarm.add(bug);
    return { bug, left, right, bee };
  });
  return (t, near, small, night) => {
    swarm.visible = near && night < 0.65;
    if (!swarm.visible) return;
    bugs.forEach(({ bug, left, right, bee }, i) => {
      bug.visible = !small || i < 2;
      if (!bug.visible) return;
      const u = t * (bee ? 1.02 : 0.74) + phase + i * 2.1;
      const x = (i % 2 ? 3.75 : -3.57) + Math.sin(u) * 0.98;
      const z = (i > 1 ? -1.5 : 3.72) + Math.sin(2 * u) * 0.66;
      bug.position.set(x, 1.48 + 0.5 * Math.sin(u * 1.67) + 0.12 * Math.sin(5 * u), z);
      bug.rotation.y = Math.atan2(0.98 * Math.cos(u), 1.32 * Math.cos(2 * u));
      bug.scale.setScalar(1 - THREE.MathUtils.smoothstep(night, 0.3, 0.65));
      right.rotation.z = 0.45 + 0.69 * Math.sin(t * (bee ? 34 : 15) + i);
      left.rotation.z = -right.rotation.z;
    });
  };
}

// 同一座島重用一組落葉，點擊樹冠時增加落葉數，平時偶爾落下一兩片。
function fallingLeaves(root, trees, phase) {
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshLambertMaterial(), 18);
  mesh.name = "falling-leaves";
  mesh.setColorAt(0, trees[0].color);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.raycast = () => {};
  const dummy = new THREE.Object3D();
  root.add(mesh);
  let clicked = null;
  return {
    shake(tree) { clicked = tree; },
    update(t, near, small) {
      if (clicked && (t < clicked.start || t - clicked.start > 2.7)) clicked = null;
      const cycle = t + phase + 8;
      const age = clicked ? t - clicked.start : cycle % 5;
      mesh.visible = !!clicked || (near && !small && age < 2.2);
      if (!mesh.visible) return;
      const tree = clicked || trees[Math.floor(cycle / 5) % trees.length];
      const pos = tree.mesh.position;
      mesh.count = clicked ? (small ? 9 : 18) : 2;
      for (let i = 0; i < mesh.count; i++) {
        const u = Math.min(1, Math.max(0, (age - (i % 5) * 0.074) / (1.65 + i % 4 * 0.21)));
        const a = i * 2.4 + phase;
        const r = 0.68 + 1.1 * Math.sin(u * Math.PI * 0.7);
        dummy.position.set(pos.x + r * Math.cos(a) + u * 0.61, (pos.y + tree.height) * (1 - u * u) + 0.09,
          pos.z + r * Math.sin(a) + Math.sin(u * 5 + a) * 0.34);
        dummy.rotation.set(u * 5.6, a + u * 3, u * 7);
        const size = Math.min(1, 10 * u, 9 * (1 - u));
        dummy.scale.set(0.21 * size, 0.045 * size, 0.108 * size);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, i % 3 ? tree.color : tree.tip);
      }
      mesh.instanceColor.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

export function createIslandLife(root, id, solid, glow, phase) {
  const targets = [], trees = [], actions = [];
  const flowersAtNight = garden(root, id, solid, phase);
  const insects = pollinators(root, solid, phase);
  let leaves;
  const targetShape = new THREE.SphereGeometry(1, 10, 7);
  const targetMaterial = new THREE.MeshBasicMaterial({ visible: false });
  // 點擊代理只收集可互動部分，沿用原本的選島判斷和年級限制。
  function register(mesh, kind, play, radii) {
    let target = mesh;
    if (radii) {
      target = new THREE.Mesh(targetShape, targetMaterial);
      target.scale.set(...radii);
      mesh.add(target);
    }
    target.name = "play-" + kind;
    target.userData.play = play;
    targets.push(target);
    return target;
  }
  return {
    register,
    pick(raycaster) {
      const hit = raycaster.intersectObjects(targets, false)[0];
      return hit?.object.userData.play;
    },
    tree(mesh, height, color) {
      const tree = { mesh, height, color: linear(color), tip: linear(id === "create" ? 0xffc6cf : 0xffda68), start: -Infinity };
      trees.push(tree);
      if (!leaves) leaves = fallingLeaves(root, trees, phase);
      register(mesh, "tree", t => { tree.start = t; leaves.shake(tree); });
    },
    windmill(mesh) { actions.push(windmillMotion(mesh, register)); },
    robot(mesh) {
      const face = robotFace(mesh, glow);
      face.mesh.position.z = 1.39;
      let start = -Infinity;
      register(mesh, "robot", t => { face.next(); start = t; });
      actions.push(t => {
        const age = t - start;
        const hop = age >= 0 && age < 0.68 ? Math.sin(Math.PI * age / 0.68) : 0;
        mesh.position.y = 4.27 + Math.sin(t * 1.56) * 0.43 + hop * 1.12;
        mesh.rotation.set(0, 0.19 + Math.sin(t * 0.82) * 0.29, hop * 0.23);
        face.mesh.scale.y = 1 - 0.9 * Math.pow(Math.max(0, Math.cos(t * 1.6)), 120);
      });
    },
    update(t, dt, night, near, small) {
      flowersAtNight(t, night);
      insects(t, near, small, night);
      for (const run of actions) run(t, dt);
      for (const { mesh, start } of trees) {
        const age = t - start;
        const sway = t * 1.34 + mesh.position.x * 0.29 + phase;
        const shake = age >= 0 && age < 1.35 ? 0.23 * Math.sin(age * 17) * Math.exp(-age * 2.5) : 0;
        mesh.rotation.z = Math.sin(sway) * 0.031 + shake;
        mesh.rotation.x = Math.cos(sway * 0.7) * 0.014;
      }
      if (leaves) leaves.update(t, near, small);
    }
  };
}
