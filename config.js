/**
 * 網站設定
 * API_URL:Google Apps Script 部署後的「網頁應用程式網址」(結尾為 /exec)。
 *         留空 = 離線體驗模式(詳細測驗紀錄只存在這台電腦的瀏覽器,不會寫入個人明細試算表)。
 *         部署步驟見 docs/SETUP.md
 * GAS_LEADERBOARD_URL: 年級風雲榜 Google Apps Script 跨電腦即時排行榜端點。
 * 部署 Cloudflare Workers + D1 後，將下方網址換成 Worker 網址即可切換（見 docs/CLOUDFLARE_DEPLOY.md）。
 */
// 原 GAS 備援網址（需要退回時換回即可）：
// const GAS_LEADERBOARD_URL = "https://script.google.com/macros/s/AKfycbwctpDZWbnaWoAT6cyRSR6sSTxSRMbZ-7-sxlhfCOycoxhMziCZ3gF5BRkHPNCRb21U/exec";
const GAS_LEADERBOARD_URL = "https://info-islands-api.zj507.workers.dev";

window.APP_CONFIG = {
  API_URL: "",
  LEADERBOARD_URL: GAS_LEADERBOARD_URL,
  SCHOOL: "",   // 例如「○○國中」,會顯示在登入畫面
  // 網站維護開關：設為 true 時全面鎖定並顯示維護公告頁；更新完成後改回 false 即可重新開放
  MAINTENANCE_MODE: true,
  MAINTENANCE_NOTICE: "資訊課程島正在進行教材與題庫內容更新，暫時停止開放登入與測驗，更新完成後將重新開放，敬請期待！"
};
