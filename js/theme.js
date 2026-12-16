// 一次載入固定使用一套外觀，避免更換場景時中斷作答或重複註冊事件。
export let dream = false;

export async function startTheme() {
  const { Store, CloudConfig } = window;
  const teacherId = Store.getTeacherId();
  const key = "ii:artTheme";
  const storage = window.StudentStorage;
  let cached;
  try { cached = storage.getItem(key); } catch {}
  // 首次開啟教師連結給雲端設定短暫的載入時間，離線仍可使用教材。
  if (teacherId) {
    await Promise.race([CloudConfig.ready, new Promise(resolve => setTimeout(resolve, 1800))]);
  }
  const preferred = teacherId ? Store.getCachedConfig()?.artTheme ?? cached : "classic";
  dream = preferred === "dream";
  if (dream) {
    try { await import("../css/voyage.css"); }
    catch (error) {
      console.warn("無法載入夢幻版樣式，暫用經典版。", error);
      dream = false;
    }
  }
  const active = dream ? "dream" : "classic";
  document.documentElement.dataset.theme = active;

  const apply = document.createElement("a");
  apply.id = "themeReload";
  apply.hidden = true;
  document.body.appendChild(apply);
  function remember(theme) {
    if (!Store.getTeacherId()) theme = "classic";
    if (theme !== "dream" && theme !== "classic") return;
    try { storage.setItem(key, theme); } catch {}
    apply.hidden = theme === active;
    const url = new URL(location.href);
    if (Store.getTeacherId()) url.searchParams.set("t", Store.getTeacherId());
    else url.searchParams.delete("t");
    apply.href = url.href;
    apply.textContent = theme === "dream" ? "重新載入夢幻版" : "重新載入經典版";
  }
  document.addEventListener("ii:gas-snapshot", ({ detail }) => {
    if (detail.teacherId === Store.getTeacherId()) remember(detail.snapshot.config?.artTheme);
  });
  document.addEventListener("ii:teacher-changed", () => {
    let selected;
    try { selected = storage.getItem(key); } catch {}
    remember(selected ?? "classic");
  });
  document.addEventListener("ii:theme-saved", ({detail}) => {
    if (detail.teacherId === Store.getTeacherId()) remember(detail.artTheme);
  });
  remember(Store.getCachedConfig()?.artTheme ?? preferred);
}
