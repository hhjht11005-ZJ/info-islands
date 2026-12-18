// 題庫與教材共用，同島同時開啟只等待一次。
const loaders = {
  sys: () => import("../data/units/island-hardware.js"),
  citizen: () => import("../data/units/island-security.js"),
  create: () => import("../data/units/island-creative.js"),
  code: () => import("../data/units/island-programming.js"),
  algo: () => import("../data/units/island-algo.js"),
  data: () => import("../data/units/island-data.js"),
  ai: () => import("../data/units/island-ai.js")
};
const pending = new Map();

export function loadContent(id) {
  if (!pending.has(id)) {
    const task = loaders[id]().then(() => window.prepareCurriculum(id)).catch(error => {
      pending.delete(id);
      throw error;
    });
    pending.set(id, task);
  }
  return pending.get(id);
}
