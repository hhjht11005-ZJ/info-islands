export const linear = n => new THREE.Color(n).convertSRGBToLinear();

// 將同一階段的靜態零件合為一個帶頂點色的網格，活動零件保有自己的旋轉軸。
let skyFill;
const shapes = new Map();
function shape(key, make) {
  if (!shapes.has(key)) shapes.set(key, make());
  return shapes.get(key);
}

export class Model {
  constructor() {
    this.positions = [];
    this.colors = [];
    this.transform = new THREE.Object3D();
    this.point = new THREE.Vector3();
  }

  part(geometry, color, x, y, z, w, h, d, rotation) {
    const tr = this.transform;
    tr.position.set(x, y, z);
    tr.scale.set(w, h, d);
    if (rotation?.isQuaternion) tr.quaternion.copy(rotation);
    else tr.rotation.set(...(rotation || [0, 0, 0]));
    tr.updateMatrix();
    const vertices = geometry.attributes.position;
    const indices = geometry.index;
    // 讓聚落與居民的深色零件帶一點天空反光，保持造型輪廓。
    const tint = linear(color).lerp(skyFill ??= linear(0xbad5e2), 0.062);
    for (let i = 0; i < (indices ? indices.count : vertices.count); i++) {
      const v = this.point.fromBufferAttribute(vertices, indices ? indices.getX(i) : i).applyMatrix4(tr.matrix);
      this.positions.push(v.x, v.y, v.z);
      this.colors.push(tint.r, tint.g, tint.b);
    }
  }

  box(color, x, y, z, w, h, d, rotation) {
    this.part(shape("box", () => new THREE.BoxGeometry()), color, x, y, z, w, h, d, rotation);
  }

  drum(color, x, y, z, radius, h, topRatio = 1, sides = 8, rotation) {
    const geo = shape("drum-" + sides + "-" + topRatio, () => new THREE.CylinderGeometry(topRatio, 1, 1, sides));
    this.part(geo, color, x, y, z, radius, h, radius, rotation);
  }

  stone(color, x, y, z, w, h, d, yaw = 0) {
    this.part(shape("stone", () => new THREE.DodecahedronGeometry(1)), color, x, y, z, w, h, d, [0, yaw, 0]);
  }

  ring(color, x, y, z, radius, tube, rotation) {
    const geo = new THREE.TorusGeometry(radius, tube, 5, 24);
    this.part(geo, color, x, y, z, 1, 1, 1, rotation);
  }

  beam(color, start, end, width, depth = width) {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const dir = b.clone().sub(a);
    const length = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    a.lerp(b, 0.5);
    this.box(color, a.x, a.y, a.z, width, length, depth, q);
  }

  geometry() {
    if (!this.positions.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  mount(parent, material) {
    const mesh = new THREE.Mesh(this.geometry(), material);
    mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
    parent.add(mesh);
    return mesh;
  }
}
