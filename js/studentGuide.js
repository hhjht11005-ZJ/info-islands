import { dream } from './theme.js';
import { islandArt } from "./voyageArt.js";

/* 學生首次登島引導與可重看的使用說明 */
(() => {
  const Store = window.Store;
  const AV = window.AvatarSystem;
  const helpButton = document.getElementById("studentHelpBtn");
  if (!Store || !helpButton) return;

  const VERSION = "1";
  const seenKey = () => {
    const p = Store.profile;
    if (!p) return "";
    const teacher = typeof Store.getTeacherId === "function" ? Store.getTeacherId() : "";
    return `ii:student-guide:${VERSION}:${teacher}:${p.cls}:${p.seat}:${p.name}`;
  };
  const isLocked = () => !!(AV && typeof AV.isAvatarLocked === "function" && AV.isAvatarLocked(AV.getState()));
  const remember = () => {
    const key = seenKey();
    if (key) try { (window.StudentStorage || localStorage).setItem(key, "seen"); } catch {}
  };

  const welcome = document.createElement("div");
  welcome.className = "student-guide-overlay";
  welcome.id = "studentWelcome";
  welcome.hidden = true;
  welcome.innerHTML = `<section class="student-guide-card" role="dialog" aria-modal="true" aria-labelledby="studentWelcomeTitle">
    <div class="student-guide-icon" aria-hidden="true">${dream ? islandArt("create") : "🏝️"}</div>
    <p class="student-guide-kicker">你的冒險從這裡開始</p>
    <h2 id="studentWelcomeTitle">歡迎來到資訊課程島！</h2>
    <p>先選定自己的角色，再挑選島嶼、學習課程並完成挑戰。</p>
    <p class="student-guide-important">⭐ 鎖定角色後，新完成的任務才會累積星幣與兌換券；鎖定前的獎勵不補發。</p>
    <div class="student-guide-actions">
      <button type="button" class="student-guide-primary" data-guide="start">開始新手教學</button>
      <button type="button" class="student-guide-secondary" data-guide="later">稍後再看</button>
    </div>
    <small>教學可隨時從「❔ 使用說明」重看。</small>
  </section>`;

  const help = document.createElement("div");
  help.className = "student-guide-overlay";
  help.id = "studentHelp";
  help.hidden = true;
  help.innerHTML = `<section class="student-guide-card student-help-card" role="dialog" aria-modal="true" aria-labelledby="studentHelpTitle">
    <header class="student-help-head"><div><p class="student-guide-kicker">資訊課程島 · 操作指南</p><h2 id="studentHelpTitle">❔ 使用說明</h2></div><button type="button" class="student-help-close" data-guide="close-help" aria-label="關閉使用說明">✕</button></header>
    <div class="student-help-scroll">
      <p>第一次使用，建議先完成角色設定，再開始學習。</p>
      <button type="button" class="student-guide-primary" data-guide="start">▶ 重看新手教學</button>
      <details open><summary>① 登入與角色設定</summary><p>選擇老師、班級、座號並輸入真實姓名及驗證碼。首次登入須設定驗證碼；忘記時請找老師重設。</p><p>開啟「學習成果 → 基礎造型」，預覽角色並確認鎖定。基礎角色鎖定後不能更換；裝備、表情等仍可變更。鎖定前完成的任務不補發星幣與兌換券。</p><button type="button" data-guide="results">前往角色設定</button></details>
      <details><summary>② 找課程與開始挑戰</summary><p>在島嶼地圖點選主題，也可以切換「學期航程」或「清單」。開啟島嶼後，到「課程內容」閱讀教材、使用學習單並進入單元測驗。測驗可選易、中、難，達及格分數才算通關。點選進度條旁的題號可以跳題，打勾表示已作答。</p><button type="button" data-guide="map">查看島嶼地圖</button><button type="button" data-guide="list">查看課程清單</button></details>
      <details><summary>③ 星幣、兌換券與裝備</summary><p>鎖定角色後，完成符合條件的挑戰可取得獎勵。到「學習成果 → 神裝商店」查看星幣與初階、進階、大師券的餘額，點選裝備後再點一次確認兌換。從「已擁有」可以穿戴或卸下裝備。</p><button type="button" data-guide="shop">前往神裝商店</button></details>
      <details><summary>④ 成果、徽章與排行榜</summary><p>到「學習成果 → 成果徽章」查看雷達圖、各島進度與徽章。「年級風雲榜」可切換本校／全國及年級。榜單會隱藏部分姓名，保護學生隱私。</p><button type="button" data-guide="progress">查看成果徽章</button><button type="button" data-guide="leaderboard">查看年級風雲榜</button></details>
      <details><summary>⑤ 島嶼實作與進階挑戰</summary><p>部分島嶼提供微實作、島嶼任務及進階試煉。先閱讀該頁的任務說明，完成後再查看成果與獎勵；解鎖條件會在畫面中提示。</p></details>
      <details><summary>⑥ 地圖角色互動</summary><p>在 3D 地圖點海鷗，牠會短暫下墜後飛起。點主題島守護 NPC，牠會高興地跳起來並與你說話。點黃色小鴨會加速，快速點兩下會繞圈噴水。${dream ? "還可以點樹冠、風車、機器人和小動物，看看牠們的反應。" : ""}這些互動不影響測驗成績及星幣。</p></details>
      <details><summary>⑦ 教師使用</summary><p>老師可從登入頁的「教師入口」進入教師戰情室，查看班級進度、名冊、錯題與任務派發。帳號或密碼問題請由任課教師處理。</p></details>
    </div>
  </section>`;

  const tour = document.createElement("div");
  tour.className = "student-tour";
  tour.id = "studentTour";
  tour.hidden = true;
  tour.innerHTML = `<section class="student-tour-card" aria-live="polite"><div class="student-tour-heading"><b id="studentTourStep"></b><button type="button" data-guide="stop" aria-label="結束新手教學">✕</button></div><h2 id="studentTourTitle"></h2><p id="studentTourText"></p><div class="student-guide-actions"><button type="button" class="student-guide-primary" id="studentTourNext"></button><button type="button" class="student-guide-secondary" data-guide="stop">結束教學</button></div></section>`;
  document.body.append(welcome, help, tour);
  let step = 0;
  let previousFocus = null;
  let pendingStart = false;

  function closeOverlay(el) {
    el.hidden = true;
    if (previousFocus && previousFocus.isConnected) previousFocus.focus();
    previousFocus = null;
  }
  function showOverlay(el, focusSelector) {
    previousFocus = document.activeElement;
    welcome.hidden = true;
    help.hidden = true;
    el.hidden = false;
    el.querySelector(focusSelector)?.focus();
  }
  function stopTour() { tour.hidden = true; step = 0; }
  function showStep(next) {
    step = next;
    tour.hidden = false;
    tour.classList.toggle("is-in-results", next === 2);
    document.getElementById("studentTourStep").textContent = `新手教學 ${step} / 3`;
    const title = document.getElementById("studentTourTitle");
    const body = document.getElementById("studentTourText");
    const button = document.getElementById("studentTourNext");
    if (step === 1) {
      title.textContent = "先開啟自己的角色";
      body.textContent = "點下方按鈕，前往「學習成果 → 基礎造型」。手機也可以隨時用左下角的使用說明重看。";
      button.textContent = "開啟角色設定";
    } else if (step === 2) {
      title.textContent = isLocked() ? "角色設定完成！" : "預覽並選定基礎角色";
      body.textContent = isLocked()
        ? "現在開始完成的新挑戰，會依規則累積星幣與兌換券。"
        : "可先試穿，再按「確定選定此造型」鎖定。這項選擇不能更改；鎖定前完成的挑戰不補發星幣或兌換券。";
      button.textContent = "下一步：認識島嶼地圖";
    } else {
      title.textContent = "選一座島開始學習";
      body.textContent = "點地圖上的島嶼，開啟「課程內容」閱讀教材與參加測驗；也可以切換到「清單」找課程。";
      button.textContent = "完成教學，開始探索";
    }
  }
  function startTour() {
    if (!Store.profile) { pendingStart = true; help.hidden = true; window.Auth?.show(); return; }
    pendingStart = false;
    remember();
    welcome.hidden = true;
    help.hidden = true;
    showStep(1);
  }
  function nextStep() {
    if (step === 1) {
      window.Results?.open("look");
      showStep(2);
    } else if (step === 2) {
      window.Results?.close();
      document.querySelector('[data-view="map"]')?.click();
      showStep(3);
    } else stopTour();
  }
  function openHelp() {
    stopTour();
    showOverlay(help, ".student-help-close");
  }
  function guideAction(action) {
    if (action === "start") { startTour(); return; }
    if (action === "later") { remember(); closeOverlay(welcome); return; }
    if (action === "close-help") { closeOverlay(help); return; }
    if (action === "stop") { stopTour(); return; }
    if (!Store.profile && action !== "map" && action !== "list") {
      closeOverlay(help);
      window.Auth?.show();
      return;
    }
    closeOverlay(help);
    if (action === "results") window.Results?.open("look");
    if (action === "shop" || action === "progress") window.Results?.open(action);
    if (action === "leaderboard") document.getElementById("leaderboardBtn")?.click();
    if (action === "map" || action === "list") document.querySelector(`[data-view="${action}"]`)?.click();
  }
  [welcome, help, tour].forEach((el) => el.addEventListener("click", (event) => {
    const action = event.target.closest("[data-guide]")?.dataset.guide;
    if (action) guideAction(action);
    else if (event.target === el && el !== tour) {
      if (el === welcome) remember();
      closeOverlay(el);
    }
  }));
  document.getElementById("studentTourNext").addEventListener("click", nextStep);
  helpButton.addEventListener("click", openHelp);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!help.hidden) { event.stopImmediatePropagation(); closeOverlay(help); }
    else if (!welcome.hidden) { event.stopImmediatePropagation(); remember(); closeOverlay(welcome); }
    else if (!tour.hidden) stopTour();
  }, true);
  function scheduleWelcome(delay) {
    const key = seenKey();
    try { if (!key || (window.StudentStorage || localStorage).getItem(key)) return; } catch { return; }
    setTimeout(() => {
      let wasSeen = false;
      try { wasSeen = !!(window.StudentStorage || localStorage).getItem(key); } catch { return; }
      if (!wasSeen && Store.profile && seenKey() === key && tour.hidden && help.hidden && welcome.hidden &&
          !document.querySelector(".modal-wrap.show, #drawer.open") && !window.isTeacherCockpitOpen?.()) {
        showOverlay(welcome, '[data-guide="start"]');
      }
    }, delay);
  }
  document.addEventListener("ii:login", () => {
    if (pendingStart) startTour();
    else scheduleWelcome(450);
  });
  if (Store.profile) {
    let teacherSession = false;
    try { teacherSession = ["ii_teacher_session", "island_teacher_session"].some((key) => !!sessionStorage.getItem(key)); } catch {}
    if (!teacherSession) scheduleWelcome(800);
  }
  document.addEventListener("ii:avatar-changed", () => { if (step === 2) showStep(2); });
  document.addEventListener("ii:logout", () => { welcome.hidden = true; help.hidden = true; pendingStart = false; stopTour(); });
  window.StudentGuide = { openHelp, startTour };
})();
