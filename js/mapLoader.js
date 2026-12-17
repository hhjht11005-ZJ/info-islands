// 登入表單與教師戰情室不必等待 WebGL。學生開始填表時先並行下載相依檔，依序執行。
let libraries;
let scene;
function loadScript(path) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.async = false;
    script.src = "https://cdn.jsdelivr.net/npm/three@0.128.0/" + path;
    script.onload = resolve;
    script.onerror = () => reject(new Error("無法載入 " + path));
    document.head.appendChild(script);
  });
}

function prepareLibraries() {
  return libraries ??= Promise.all([
    loadScript("build/three.min.js"),
    loadScript("examples/js/controls/OrbitControls.js")
  ]).then(() => import("./island_3d.js")).catch(error => {
    console.warn("3D 資源載入失敗，保留平面地圖。", error);
    return null;
  });
}

export function loadIslandMap() {
  return scene ??= (async () => {
    const map = await prepareLibraries();
    if (!map) return;
    const wrap = document.querySelector("#viewMap .map-wrap");
    try {
      map.initIslandMap();
      if (window.__island3D) wrap.classList.remove("fallback-2d");
    } catch (error) {
      console.warn("3D 地圖暫時無法使用，已切換平面地圖。", error);
      document.getElementById("island3dStyles")?.remove();
      document.getElementById("island3dStage")?.remove();
    }
  })();
}

export function initMapLoading() {
  document.getElementById("loginForm").addEventListener("input", prepareLibraries, { once: true });
  document.addEventListener("ii:login", () => {
    // 先讓登入畫面收起、平面地圖可操作，再建置立體場景。
    requestAnimationFrame(() => requestAnimationFrame(loadIslandMap));
  }, { once: true });
  // 重新整理時，已登入的學生或正在示範地圖的教師都不會再送出登入表單。
  if (document.getElementById("loginModal").hidden && !window.isTeacherCockpitOpen()) void loadIslandMap();
}
