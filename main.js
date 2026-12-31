// Vite ES Module 入口：先載入設定，若開啟維護模式則全面鎖定並顯示維護公告頁
import "./config.js";

function renderMaintenancePage(notice) {
  document.title = "資訊課程島｜網站維護中";
  document.body.className = "maintenance-mode";

  const screen = document.createElement("main");
  screen.className = "maintenance-screen";
  screen.setAttribute("role", "main");
  screen.setAttribute("aria-labelledby", "maintenanceTitle");

  const card = document.createElement("section");
  card.className = "maintenance-card";

  const badge = document.createElement("div");
  badge.className = "maintenance-badge";
  badge.setAttribute("aria-hidden", "true");
  badge.textContent = "🚧";

  const eyebrow = document.createElement("p");
  eyebrow.className = "maintenance-eyebrow";
  eyebrow.textContent = "🏝️ 資訊課程島 · 維護公告";

  const title = document.createElement("h1");
  title.id = "maintenanceTitle";
  title.className = "maintenance-title";
  title.textContent = "網站維護更新中";

  const desc = document.createElement("p");
  desc.className = "maintenance-desc";
  desc.textContent = notice || "資訊課程島正在進行內容更新與維護，目前暫停開放使用，請稍後再訪。";

  const statusPill = document.createElement("div");
  statusPill.className = "maintenance-pill";
  statusPill.setAttribute("role", "status");
  statusPill.textContent = "🔒 系統目前暫停登入、測驗與教師管理功能";

  const tip = document.createElement("p");
  tip.className = "maintenance-tip";
  tip.textContent = "維護完成後重新整理此頁面即可恢復使用，感謝您的耐心等候。";

  card.append(badge, eyebrow, title, desc, statusPill, tip);
  screen.append(card);
  document.body.replaceChildren(screen);
}

const appConfig = window.APP_CONFIG || {};
if (appConfig.MAINTENANCE_MODE) {
  renderMaintenancePage(appConfig.MAINTENANCE_NOTICE);
} else {
  import("./bootstrap.js");
}
