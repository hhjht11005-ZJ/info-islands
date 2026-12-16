// 島外的月光水波。所有波紋共用一次繪製，島嶼浮沉時仍貼著海面。
function moonRings(scene, islands, islets) {
  const rings = [];
  for (const { group } of islands) rings.push([group, 13.3, 5.9], [group, 13.3, 5.9]);
  for (const { group, id } of islets) rings.push([group, id === "quantum-cafe" ? 5 : 4.3, 2.7]);
  const geo = new THREE.RingGeometry(0.86, 1, 80);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { intensity: { value: 0 } },
    vertexShader: `
      varying float light;
      varying vec2 offset;
      void main() {
        offset = position.xz;
        light = instanceColor.r;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float intensity;
      varying float light;
      varying vec2 offset;
      void main() {
        float d = abs(length(offset) - .93);
        float glow = .24 * (1. - smoothstep(0., .07, d));
        float line = 1. - smoothstep(.002, .013, d);
        gl_FragColor = vec4(.32, .83, 1., (line + glow) * light * intensity);
      }`
  });
  const mesh = new THREE.InstancedMesh(geo, mat, rings.length);
  mesh.name = "moon-rings";
  mesh.raycast = () => {};
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const matrix = new THREE.Matrix4(), tint = new THREE.Color();
  return (t, night) => {
    mesh.visible = night > 0.01;
    if (!mesh.visible) return;
    mat.uniforms.intensity.value = night * 0.4;
    for (let i = 0; i < rings.length; i++) {
      const [group, start, span] = rings[i];
      const { x, z } = group.position;
      const phase = THREE.MathUtils.euclideanModulo(t / 7 + x * 0.037 + z * 0.023 + (i % 2) * 0.5, 1);
      const radius = (start + phase * span) * group.scale.x;
      mesh.setMatrixAt(i, matrix.makeScale(radius, 1, radius).setPosition(x, 0.24, z));
      mesh.setColorAt(i, tint.setScalar(Math.sin(phase * Math.PI) ** 2));
    }
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  };
}

// 流星沿螢幕上方劃過，避開選單、島名和觸控事件。
function shootingStar(scene) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
    uniforms: { head: { value: new THREE.Vector2() }, aspect: { value: 1 }, fade: { value: 0 } },
    vertexShader: `
      uniform vec2 head;
      uniform float aspect;
      varying vec2 p;
      void main() {
        p = vec2(uv.x * .42 - .05, (uv.y - .5) * .12);
        vec2 delta = mat2(.94, .342, -.342, .94) * p;
        gl_Position = vec4(head + delta / vec2(aspect, 1.), 0., 1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float fade;
      void main() {
        float r = length(p);
        float trail = smoothstep(-.004, .008, p.x) * (1. - smoothstep(.0, .36, p.x));
        float tail = trail * (.76 * exp(-abs(p.y)*440.) + .18 * exp(-abs(p.y)*95.));
        float core = 1. - smoothstep(.003, .009, r);
        float halo = .64 * exp(-95.*r);
        gl_FragColor = vec4(vec3(.52,.8,1.) + core*.48, fade * (tail + halo + core));
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.name = "shooting-star";
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.renderOrder = 8;
  mesh.visible = false;
  scene.add(mesh);
  let start = null, index = 0;
  return (t, night, aspect) => {
    mesh.visible = false;
    if (night < 0.85 || reduced.matches) { start = null; return; }
    if (start === null) start = t + 2.4;
    const progress = (t - start) / 1.45;
    if (progress < 0) return;
    if (progress >= 1) {
      start = t + 16 + Math.random() * 12;
      index = (index + 1) % 3;
      return;
    }
    mesh.visible = true;
    const travel = Math.min(1.3, 1.2 * aspect);
    const x = [0.79, 0.22, 0.55][index];
    mat.uniforms.aspect.value = aspect;
    mat.uniforms.head.value.set(x - travel * progress / aspect, 0.78 - travel * progress * 0.364);
    mat.uniforms.fade.value = Math.sin(Math.PI * progress) ** 0.6 * night;
  };
}

export function createNightSea(scene, islands, islets, ocean, camera) {
  const rings = moonRings(scene, islands, islets);
  const meteor = shootingStar(scene);
  const blend = { value: 0 };
  // 水面固定在世界座標，沿遠海加入藍紫反光。日間混合量為零。
  ocean.onBeforeCompile = shader => {
    shader.uniforms.moonlight = blend;
    shader.vertexShader = "varying float violet;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      violet = smoothstep(12., 110., -position.z + 14. * sin(position.x * .045));`);
    shader.fragmentShader = "uniform float moonlight; varying float violet;\n" +
      shader.fragmentShader.replace("#include <emissivemap_fragment>", `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += moonlight * mix(vec3(.001,.016,.026),vec3(.027,.009,.065),violet);`);
  };
  return (t, night) => {
    blend.value = night;
    rings(t, night);
    meteor(t, night, camera.aspect);
  };
}
