// 每個節慶只在第一次使用時建模。離開後連同車廂掛件一起隱藏，停止動畫並移除點擊目標。
export function createSeasonLayers({ catalog, context, build }) {
  const { T, root, targets } = context;
  const layers = new Map();
  let selected, active;

  function activate(layer) {
    if (active === layer) return;
    if (active) {
      for (const node of active.nodes) node.visible = false;
      for (const target of active.targets) {
        const i = targets.indexOf(target);
        if (i >= 0) targets.splice(i, 1);
      }
    }
    active = layer;
    if (active) {
      for (const node of active.nodes) node.visible = true;
      targets.push(...active.targets);
    }
  }

  async function select(id) {
    selected = id;
    const load = catalog[id]?.load;
    if (!load) return activate(null);
    const existing = layers.get(id);
    if (existing) return activate(existing.ready ? existing : null);

    activate(null);
    const layer = { nodes: [], targets: [], ready: false };
    layers.set(id, layer);
    function mount(parent) {
      const node = new T.Group();
      node.visible = false;
      parent.add(node);
      layer.nodes.push(node);
      return node;
    }
    try {
      const create = await load();
      const jobs = [];
      layer.update = create({ ...context, root: mount(root), mount, jobs, targets: layer.targets });
      await build(jobs);
      layer.ready = true;
      // 慢速裝置可能在模型完成前已切回原版。
      if (selected === id) activate(layer);
    } catch (error) {
      for (const node of layer.nodes) node.parent.remove(node);
      layers.delete(id);
      console.warn("節慶布置載入失敗，保留原版地圖", error);
    }
  }

  return { select, update: (t, night, dist) => active?.update(t, night, dist) };
}
