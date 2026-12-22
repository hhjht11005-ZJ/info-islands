# Cloudflare Workers + D1 部署指南

本專案的 `backend/cf-worker/` 提供與原有 Google Apps Script 100% 相容的 JSON API，並使用 Cloudflare D1（SQLite）取代試算表，解決 GAS 同時 30 執行緒上限、校園共用 IP 限流與寫入鎖排隊問題。

- **免費額度（無須綁信用卡）**：Workers 每日 100,000 次請求、D1 每日 5,000,000 次讀取 / 100,000 次寫入（百人同時上課遠低於上限）。
- **免預建／免預熱**：100 位新生可於同一秒自由設定個人驗證碼登入，且支援學生登入後自行修改驗證碼。
- **空白資料庫啟動**：本設定會建立全新空白 D1 資料庫。

---

## 步驟 1：註冊免費 Cloudflare 帳號

1. 前往 https://dash.cloudflare.com/sign-up 建立免費帳號並完成信箱驗證。
2. 免費方案**不需要綁定信用卡**。

---

## 步驟 2：安裝 Wrangler 工具並登入

在專案根目錄開啟終端機執行：

```bash
cd backend/cf-worker
npm install
npx wrangler login
```

瀏覽器會跳出授權畫面，點選「Allow」完成登入。

---

## 步驟 3：建立亞太區（靠近台灣）D1 資料庫

```bash
npx wrangler d1 create info-islands-db --location apac
```

終端機輸出會包含一段 `database_id`（UUID 格式），請複製它並貼回 [backend/cf-worker/wrangler.toml](../backend/cf-worker/wrangler.toml) 的 `database_id` 欄位：

```toml
[[d1_databases]]
binding = "DB"
database_name = "info-islands-db"
database_id = "填入剛剛取得的 UUID"
migrations_dir = "migrations"
```

---

## 步驟 4：建立資料庫表格（Migration）

```bash
npm run db:migrate:remote
```

確認所有 `0001_init.sql` 語句執行成功即可。

> 本機測試開發可改用 `npm run db:migrate:local` 與 `npm run dev`。

---

## 步驟 5：部署 Worker 並確認健康檢查

```bash
npm run deploy
```

部署完成後會印出正式網址，例如：

```text
https://info-islands-api.<你的子網域>.workers.dev
```

在瀏覽器開啟 `https://info-islands-api.<你的子網域>.workers.dev/health`，若看到以下 JSON 即表示成功：

```json
{ "status": "ok", "service": "info-islands-api" }
```

---

## 步驟 6：切換前端網址並上線

開啟根目錄的 [config.js](../config.js)，將 `GAS_LEADERBOARD_URL` 換成剛剛取得的 Worker 網址（**不要加結尾斜線**）：

```js
const GAS_LEADERBOARD_URL = "https://info-islands-api.<你的子網域>.workers.dev";
```

提交並推回 GitHub `main` 分支，GitHub Pages 自動部署完成後即正式切換完成。

### 第一次啟用教師帳號

新 D1 資料庫為空白狀態，切換網址後請開啟：

```text
https://hhjht11005-zj.github.io/info-islands/?teacher=1
```

重新註冊教師帳號（會自動核發 `T1001`），並依序上傳班級名冊、分享專屬學生連結即可。

---

## 一分鐘退回 Google Apps Script

若臨時需要切回舊版 GAS 後端，只要將 [config.js](../config.js) 的網址改回原本的 `https://script.google.com/macros/s/.../exec` 並推回 `main` 即可，前端協定完全相容。
