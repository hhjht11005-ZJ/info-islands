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
    loadScript("examples/js/controls/OrbitControls.js"),
    import("./island_3d.js")
  ]).then(([, , map]) => map).catch(error => {
    libraries = null;
    console.warn("3D 資源載入失敗，提供島嶼快捷入口。", error);
    return null;
  });
}

let confettiLoaded = false;
function loadConfettiIdle() {
  if (confettiLoaded || typeof window.confetti === "function") return;
  confettiLoaded = true;
  const run = () => {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.4/dist/confetti.browser.min.js";
    script.onerror = () => { confettiLoaded = false; };
    document.head.appendChild(script);
  };
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout: 2500 });
  } else {
    setTimeout(run, 1500);
  }
}

export function loadIslandMap() {
  return scene ??= (async () => {
    const map = await prepareLibraries();
    if (!map) {
      scene = null;
      showMapUnavailable();
      return;
    }
    try {
      map.initIslandMap();
      if (!window.__island3D) showMapUnavailable();
    } catch (error) {
      console.warn("3D 地圖暫時無法使用，提供島嶼快捷入口。", error);
      document.getElementById("island3dStyles")?.remove();
      document.getElementById("island3dStage")?.remove();
      showMapUnavailable();
    }
  })();
}

function showMapUnavailable() {
  const loading = document.getElementById("mapLoading");
  if (!loading) return;
  loading.hidden = false;
  document.querySelector("#viewMap .map-wrap")?.classList.remove("fallback-2d");
  document.querySelector("#viewMap .map-wrap")?.setAttribute("aria-busy", "false");
  const card = loading.querySelector(".map-loading-card");
  card.querySelector("h2").textContent = "選擇島嶼，繼續探索";
  card.querySelector("p").textContent = "立體地圖暫時無法載入，你仍可直接開啟課程。";
  card.querySelector(".map-loading-wave")?.remove();
  card.querySelector(".map-loading-links")?.remove();
  const links = document.createElement("div");
  links.className = "map-loading-links";
  for (const island of window.ISLANDS || []) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = island.name;
    button.onclick = () => window.openIsland(island.id);
    links.append(button);
  }
  card.append(links);
}

export function initMapLoading() {
  document.addEventListener("ii:map-ready", () => {
    document.getElementById("mapLoading").hidden = true;
    document.querySelector("#viewMap .map-wrap").setAttribute("aria-busy", "false");
    loadConfettiIdle();
  }, { once: true });
  const form = document.getElementById("loginForm");
  if (form) {
    const warm = () => { void prepareLibraries(); };
    form.addEventListener("input", warm, { once: true });
    form.addEventListener("change", warm, { once: true });
  }
  document.addEventListener("ii:login", () => {
    // 先讓登入畫面收起、新版載入畫面顯示，再建置立體場景。
    requestAnimationFrame(() => requestAnimationFrame(loadIslandMap));
  }, { once: true });
  // 重新整理時，已登入的學生或正在示範地圖的教師都不會再送出登入表單。
  if (document.getElementById("loginModal").hidden && !window.isTeacherCockpitOpen()) void loadIslandMap();
}
