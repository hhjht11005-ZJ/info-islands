// 保留教師登入按鈕、標題連點、專用網址與已登入的教師工作階段。
let cockpit;
function prepareCockpit() {
  return cockpit ??= import("./teacher_cockpit.js").catch(error => {
    cockpit = null;
    throw error;
  });
}
window.TeacherCockpit = {
  async open() {
    try {
      await prepareCockpit();
      return window.TeacherCockpit.open();
    } catch {
      window.alert("無法載入教師管理，請檢查連線後再試。");
    }
  }
};
for (const key of ["ii_teacher_session", "island_teacher_session", "ii:teacher_cockpit_pwd", "ii:teacher_cockpit_session_v2", "ii:teacher_session", "ii:teacher_pwd", "ii:teacher_password", "island_teacher_password"]) {
  try { const value = sessionStorage.getItem(key); if (value && (value.includes('"password"') || !value.startsWith("{"))) sessionStorage.removeItem(key); } catch {}
}

try {
  if (["ii_teacher_session", "island_teacher_session", "ii:teacher_cockpit_session_v2"].some(key => sessionStorage.getItem(key))) {
    prepareCockpit().catch(() => {});
  }
} catch {}
/* ---- 隱藏觸發入口 1：3 秒內連續點擊左上角標題 5 下 ---- */
let titleClicks = [];
const brandEl = document.querySelector(".brand") || document.getElementById("siteTitle");
if (brandEl) {
  brandEl.style.cursor = "pointer";
  brandEl.addEventListener("click", () => {
    const now = Date.now();
    titleClicks = titleClicks.filter((t) => now - t <= 3000);
    titleClicks.push(now);
    if (titleClicks.length >= 5) {
      titleClicks = [];
      window.TeacherCockpit.open();
    }
  });
}

/* ---- 隱藏觸發入口 2：網址列 ?teacher=1 ---- */
try {
  const params = new URLSearchParams(window.location.search);
  if (params.get("teacher") === "1") {
    setTimeout(() => window.TeacherCockpit.open(), 120);
  }
} catch {}
