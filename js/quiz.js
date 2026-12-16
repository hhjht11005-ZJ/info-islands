import { dream } from './theme.js';
import { islandArt, emblem } from "./voyageArt.js";

/* 單元線上測驗:(難度選擇) → 作答 → 批改 → 本機記錄 / 徽章 → 送到 Google 試算表 */
(() => {
  const ISLANDS = window.ISLANDS;
  const SITE = window.SITE;
  const unitInfo = (key) => {
    const [iid, n] = key.split("-"); const isl = ISLANDS.find(i => i.id === iid);
    const s = isl && isl.sequence[+n - 1]; return s ? { isl, s } : null;
  };
  const termLabel = (g, t) => ({ 7: "七", 8: "八", 9: "九" }[g]) + (t === 1 ? "上" : "下");
  const hasQuiz = (key) => !!(window.CONTENT && window.CONTENT[key] && window.CONTENT[key].quiz);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const L = "ABCDE";
  const DIFFS = ["easy", "medium", "hard"];
  const DIFF_NAME = { easy: "易", medium: "中", hard: "難" };
  const BADGES = {
    silver: { icon: "🧭", name: "銀色羅盤徽章", from: "進階挑戰者(中)" },
    gold: { icon: "👑", name: "金色大師徽章", from: "大師領航員(難)" }
  };

  /** 取得某單元(某難度)的題庫設定;無分級題庫的單元維持原本單一題庫 */
  function cfgOf(key, diff) {
    const Q = window.CONTENT[key].quiz;
    const lv = diff && Q.levels && Q.levels[diff];
    const questions = lv && Array.isArray(lv.questions) ? lv.questions : (Array.isArray(Q.questions) ? Q.questions : []);
    return { passScore: Number(Q.passScore) || 60, questions, diff: lv ? diff : null, lv: lv || null };
  }
  const hasLevels = (key) => !!(window.CONTENT[key].quiz.levels);

  const wrap = document.createElement("div");
  wrap.id = "quizModal"; wrap.className = "modal-wrap";
  wrap.innerHTML = `<div class="modal quiz" role="dialog" aria-modal="true" aria-labelledby="quizTitle"><button class="close" id="quizClose" aria-label="關閉">✕</button><div id="quizBody"></div></div>`;
  document.body.appendChild(wrap);
  const body = wrap.querySelector("#quizBody");
  wrap.querySelector("#quizClose").onclick = close;
  wrap.addEventListener("click", e => { if (e.target === wrap) close(); });
  document.addEventListener("keydown", e => {
    if (window.shouldSkipGlobalEvent && window.shouldSkipGlobalEvent(e)) return;
    if (e.key === "Escape" && wrap.classList.contains("show")) close();
  });
  let quizCompletedInSession = false;
  function close() {
    if (!wrap.classList.contains("show")) return;
    wrap.classList.remove("show");
    const completed = quizCompletedInSession;
    quizCompletedInSession = false;
    document.dispatchEvent(new CustomEvent("ii:quizclosed", { detail: { completed } }));
  }

  /* ---- 批改 ---- */
  const norm = s => String(s).trim().toLowerCase().replace(/\s+/g, "").replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 65248));
  function isCorrect(q, a) {
    if (isBlank(a)) return false;
    switch (q.type) {
      case "single": return a === q.answer;
      case "tf": return a === q.answer;
      case "multi": return Array.isArray(a) && a.length === q.answer.length && [...a].sort().join() === [...q.answer].sort().join();
      case "fill": return q.answer.some(x => norm(x) === norm(a));
    }
    return false;
  }
  const showAns = (q) => q.type === "single" ? `${L[q.answer]}. ${q.options[q.answer]}` :
    q.type === "tf" ? (q.answer ? "○ 正確" : "✕ 錯誤") :
    q.type === "multi" ? q.answer.map(i => `${L[i]}. ${q.options[i]}`).join("、") : q.answer[0];
  const isBlank = a => a == null || (typeof a === "string" && !a.trim()) || (Array.isArray(a) && !a.length);
  const showMine = (q, a) => isBlank(a) ? "(未作答)" :
    q.type === "single" ? `${L[a]}. ${q.options[a]}` : q.type === "tf" ? (a ? "○ 正確" : "✕ 錯誤") :
    q.type === "multi" ? a.map(i => L[i]).join("、") : a;

  function avatarReminder() {
    const AV = window.AvatarSystem;
    if (!AV || (typeof AV.isAvatarLocked === "function" && AV.isAvatarLocked(AV.getState()))) return "";
    return `<div class="q-avatar-reminder"><div><b>先鎖定角色，才能累積獎勵</b><p>現在作答仍會記錄進度與徽章，星幣與兌換券不補發。</p></div><button type="button" data-quiz-choose-avatar>設定角色</button></div>`;
  }
  wrap.addEventListener("click", (event) => {
    if (!event.target.closest("[data-quiz-choose-avatar]")) return;
    close();
    window.Results?.open("look");
  });

  /* ---- 畫面 ---- */
  /** open(key) 先顯示難度選擇;open(key, diff) 直接開始該難度 */
  function open(key, diff) {
    if (!window.Auth.requireLogin()) return;       // 未登入先跳出登入視窗
    const info = unitInfo(key); if (!info || !hasQuiz(key)) return;
    if (window.Store && typeof window.Store.setActiveIslandId === "function") {
      window.Store.setActiveIslandId(info.isl.id);
    }
    quizCompletedInSession = false;
    wrap.classList.add("show");
    if (diff && hasLevels(key) && window.CONTENT[key].quiz.levels[diff]) run(key, info, diff);
    else intro(key, info);
  }
  function head(info, diff) {
    const lv = diff && window.CONTENT[info.isl.id + "-" + (info.isl.sequence.indexOf(info.s) + 1)].quiz.levels;
    if (dream) {
      const tag = lv && lv[diff] ? `<span class="badge">${lv[diff].label} · ${DIFF_NAME[diff]}</span>` : "";
      return `<div class="q-head" style="--c:${info.isl.color}"><div>
        <span class="voy-kicker">${info.isl.name} · ${termLabel(info.s.grade, info.s.term)}</span> ${tag}
        <h2 id="quizTitle">${esc(info.s.unit)} · 單元測驗</h2></div>${islandArt(info.isl.id)}</div>`;
    }
    const tag = lv && lv[diff] ? `<span class="badge">${lv[diff].icon} ${lv[diff].label}（${DIFF_NAME[diff]} · ${lv[diff].questions.length} 題）</span>` : "";
    return `<div class="q-head" style="--c:${info.isl.color}"><span class="badge">${info.isl.emoji} ${info.isl.name}</span>
      <span class="badge">${termLabel(info.s.grade, info.s.term)}</span>${tag}<h2 id="quizTitle">${esc(info.s.unit)} · 單元測驗</h2></div>`;
  }
  const histRows = (allHist) => { const hist = allHist.filter(e => !e.legacyProgressOnly); return hist.length ? `<div class="hist"><b>我的紀錄</b>(最佳 ${Math.max(...hist.map(e => e.score))} 分)<ul>${hist.slice(-5).reverse().map(e => `<li>${new Date(e.ts).toLocaleString("zh-TW", { hour12: false })}${e.difficulty ? ` [${DIFF_NAME[e.difficulty]}]` : ""} — <b>${e.score}</b> 分(${e.correct}/${e.total})</li>`).join("")}</ul></div>` : `<p class="hist">已有過關紀錄，舊版未保存作答明細。</p>`; };

  function intro(key, info) {
    const Q = window.CONTENT[key].quiz, hist = Store.quizEvents(key);
    const passTarget = Number(Q.passScore) || 60;
    if (hasLevels(key)) {
      const badges = Store.badges().filter(b => b.unit === key).map(b => b.type);
      body.innerHTML = head(info) + `<div class="q-pad">${avatarReminder()}
    ${dream ? `<div class="voy-section"><h3>選擇挑戰難度</h3><span>挑戰者　${esc(Store.profile.name)}</span></div>
        <p class="q-guide">每關達 ${passTarget} 分即通過，首次過關會增加島嶼完成度。</p>` : `<p>請選擇挑戰難度。<b>任何難度達 ${passTarget} 分以上</b>都算通過本單元(島嶼建築會升級);挑戰「中」與「難」還能獲得徽章!成績會記到「${esc(Store.profile.name)}」名下。</p>`}

        <div class="diff-cards">${DIFFS.filter(d => Q.levels[d]).map(d => {
          const lv = Q.levels[d], mine = hist.filter(e => !e.legacyProgressOnly && e.difficulty === d);
          const best = mine.length ? Math.max(...mine.map(e => e.score)) : null;
          const got = lv.badge && badges.includes(lv.badge);
          const qCount = Array.isArray(lv.questions) ? lv.questions.length : 0;
          return `<button type="button" class="diff-card d-${d}" data-d="${d}">
            <span class="dc-ico">${dream ? emblem(d) : lv.icon}</span><span class="dc-lv">${DIFF_NAME[d]}</span>
            <b>${lv.label}</b><span class="dc-desc">${esc(lv.desc)}</span>
            <span class="dc-meta">${qCount} 題 · ${passTarget} 分及格</span>
            ${lv.badge ? `<span class="dc-badge${got ? " got" : ""}">${BADGES[lv.badge].icon} ${BADGES[lv.badge].name}${got ? " ✔" : "(未獲得)"}</span>` : `<span class="dc-badge none">入門練習</span>`}
            <span class="dc-best">${best === null ? "尚未挑戰" : `最佳 ${best} 分`}</span></button>`;
        }).join("")}</div>
        ${hist.length ? histRows(hist) : ""}</div>`;
      body.querySelectorAll(".diff-card").forEach(c => c.onclick = () => run(key, info, c.dataset.d));
      return;
    }
    const questions = Array.isArray(Q.questions) ? Q.questions : [];
    body.innerHTML = head(info) + `<div class="q-pad">${avatarReminder()}
      <p>共 <b>${questions.length}</b> 題,及格分數 <b>${passTarget}</b> 分。作答後會立刻顯示解析,成績會記到「${esc(Store.profile.name)}」名下。</p>
      ${hist.length ? histRows(hist) : ""}
      <button class="btn-primary" id="qStart">${hist.length ? "再測一次" : "開始測驗"}</button></div>`;
    body.querySelector("#qStart").onclick = () => run(key, info, null);
  }
  function run(key, info, diff) {
    const C = cfgOf(key, diff), t0 = Date.now();
    const questions = C.questions;
    body.innerHTML = head(info, C.diff) + `<form class="q-pad" id="qForm">${avatarReminder()}
      <div class="q-progress-wrap">
        <div class="q-meter">
          <div class="q-progress-info" aria-live="polite">
            <span id="qProgressText"></span><span class="q-progress-pct" id="qProgressPct"></span>
          </div>
          <div class="q-progress-track" role="progressbar" aria-label="已答題數" aria-valuemin="0" aria-valuemax="${questions.length}">
            <div class="q-progress-bar" id="qProgressBar"></div>
          </div>
        </div>
        <div class="q-jumps" role="group" aria-label="跳到指定題目">
          ${questions.map((_, n) => `<button type="button" data-jump="${n}">${n + 1}</button>`).join("")}
        </div>
      </div>
      ${questions.map((q, n) => `<fieldset class="qq${n === 0 ? " active-q" : ""}" data-id="${q.id}" data-idx="${n}" tabindex="-1"><legend><span class="qn">${n + 1}</span> ${esc(q.q).replace(/\n/g, "<br>")} <span class="lv">${q.level}${q.type === "multi" ? " · 多選" : ""}</span></legend>
        ${q.type === "tf" ? `<label class="opt"><input type="radio" name="${q.id}" value="true"> ○ 正確</label><label class="opt"><input type="radio" name="${q.id}" value="false"> ✕ 錯誤</label>` : ""}
        ${q.type === "single" ? q.options.map((o, i) => `<label class="opt"><input type="radio" name="${q.id}" value="${i}"> <b>${L[i]}.</b> ${esc(o)}</label>`).join("") : ""}
        ${q.type === "multi" ? q.options.map((o, i) => `<label class="opt"><input type="checkbox" name="${q.id}" value="${i}"> <b>${L[i]}.</b> ${esc(o)}</label>`).join("") : ""}
        ${q.type === "fill" ? `<input class="fillin" type="text" name="${q.id}" autocomplete="off" placeholder="請輸入答案">` : ""}
      </fieldset>`).join("")}
      <p class="err" id="qErr" role="alert"></p>
      <button class="btn-primary" id="qSubmitBtn" type="submit">交卷</button>
      ${C.diff ? ` <button class="btn-ghost" type="button" id="qBack">← 重選難度</button>` : ""}</form>`;
    const form = body.querySelector("#qForm");
    const errEl = form.querySelector("#qErr");
    const submitBtn = form.querySelector("#qSubmitBtn");
    let submitArmed = false;
    const resetSubmitConfirm = () => {
      if (!submitArmed) return;
      submitArmed = false;
      if (errEl) errEl.textContent = "";
      if (submitBtn) submitBtn.textContent = "交卷";
    };
    const back = body.querySelector("#qBack"); if (back) back.onclick = () => intro(key, info);
    const fields = [...form.querySelectorAll(".qq")];
    const jumps = [...form.querySelectorAll("[data-jump]")];
    // 進度、漏答提醒和交卷共用同一份讀值，判斷題的 false 與選項 0 都是有效答案。
    const readAnswers = () => questions.map((q, i) => {
      const selected = fields[i].querySelector("input:checked");
      if (q.type === "single") return selected ? +selected.value : null;
      if (q.type === "tf") return selected ? selected.value === "true" : null;
      if (q.type === "multi") return [...fields[i].querySelectorAll(":checked")].map(el => +el.value);
      return fields[i].querySelector(".fillin").value;
    });
    const updateProgress = () => {
      const answers = readAnswers();
      const count = answers.filter(a => !isBlank(a)).length;
      const pct = questions.length ? Math.round(count * 100 / questions.length) : 0;
      form.querySelector("#qProgressText").textContent = `已答 ${count} / ${questions.length} 題`;
      form.querySelector("#qProgressPct").textContent = pct + "%";
      form.querySelector("#qProgressBar").style.width = pct + "%";
      form.querySelector(".q-progress-track").setAttribute("aria-valuenow", count);
      jumps.forEach((button, i) => {
        const answered = !isBlank(answers[i]);
        button.classList.toggle("answered", answered);
        button.setAttribute("aria-label", `第 ${i + 1} 題，${answered ? "已答" : "未答"}`);
      });
    };
    fields.forEach((field, index) => {
      field.addEventListener("focusin", () => {
        fields.forEach((el, i) => el.classList.toggle("active-q", i === index));
      });
      jumps[index].onclick = () => {
        field.focus({ preventScroll: true });
        field.scrollIntoView({ block: "start" });
      };
    });
    form.addEventListener("input", () => { resetSubmitConfirm(); updateProgress(); });
    updateProgress();
    form.onsubmit = (e) => {
      e.preventDefault();
      const answers = readAnswers();
      const blank = answers.filter(isBlank).length;
      if (blank && !submitArmed) {
        submitArmed = true;
        if (errEl) errEl.textContent = `還有 ${blank} 題未作答。可點上方題號補答，或再按一次確認交卷。`;
        if (submitBtn) submitBtn.textContent = `確定交卷（尚有 ${blank} 題未答）`;
        return;
      }
      resetSubmitConfirm();
      finish(key, info, C, answers, Math.round((Date.now() - t0) / 1000));
    };
  }
  async function finish(key, info, C, answers, sec) {
    const questions = C.questions;
    const marks = questions.map((q, i) => isCorrect(q, answers[i]));
    const correctCount = marks.filter(Boolean).length;
    const total = questions.length;
    const score = Math.round((correctCount / questions.length) * 100);
    const pass = score >= (Number(C.passScore) || 60);
    const quizDiff = C.diff || "single";
    const wrongQuestions = [];
    questions.forEach((q, idx) => {
      if (!marks[idx]) wrongQuestions.push(`${key}::${quizDiff}::${idx}`);
    });
    const ev = {
      ts: Date.now(), type: "quiz", island: info.isl.id, unit: key, unitName: info.s.unit,
      grade: info.s.grade, term: info.s.term, score, correct: correctCount, total: questions.length, sec,
      unitId: key,
      curriculumVersion: window.CONTENT[key].curriculumVersion,
      quizDifficulty: quizDiff,
      wrongQuestions,
      detail: {
        difficulty: C.diff || null,
        totalQuestions: questions.length,
        correctCount,
        answers: questions.map((q, i) => ({ index: i + 1, id: q.id, question: q.q, options: q.options, a: answers[i], ok: marks[i] }))
      }
    };
    if (C.diff) ev.difficulty = C.diff;      // 送往 GAS 的 payload 追加 difficulty 欄位
    // 徽章:通過中等 → 銀色羅盤;通過困難 → 金色大師(同時存入 localStorage，不受選角鎖定影響)
    let newBadge = null;
    if (pass && C.lv && C.lv.badge) newBadge = Store.awardBadge({ unit: key, island: info.isl.id, unitName: info.s.unit, type: C.lv.badge, ts: ev.ts });
    const badgeInfo = pass && C.lv && C.lv.badge ? BADGES[C.lv.badge] : null;

    // 角色鎖定守衛：僅在已選定並鎖定專屬角色後，首次通過該關卡才發放對應難度兌換券
    const AV = window.AvatarSystem;
    const avatarLocked = !!(AV && typeof AV.isAvatarLocked === "function" && AV.isAvatarLocked());
    const cc = window.CompletionCenter;
    const canonUnit = cc && typeof cc.canonicalizeUnitId === "function" ? cc.canonicalizeUnitId(key) : key;
    const normDiff = quizDiff === "single" ? "easy" : quizDiff;
    const stageToken = `${canonUnit}:${normDiff}`;
    const prevPassed = cc && typeof cc.extractPassedStageSet === "function"
      ? cc.extractPassedStageSet(Store.events()).has(stageToken)
      : false;
    let voucherRes = null;
    if (pass && avatarLocked && !prevPassed && AV && typeof AV.recordQuizVoucher === "function") {
      voucherRes = AV.recordQuizVoucher(stageToken);
    }

    const addEventPromise = Store.addEvent(ev, { deferLeaderboard: true });
    let bonusRes = null;
    if (AV && typeof AV.evaluateBonusRewards === "function") {
      bonusRes = AV.evaluateBonusRewards({
        kind: "quiz",
        unitId: canonUnit,
        difficulty: normDiff,
        stageToken,
        score,
        islandId: info.isl.id,
        events: Store.events()
      });
    }
    const leaderboardSyncPromise = Store.uploadLeaderboardScore(Store.profile, { quizAttemptId: ev.eid, unitId: key, difficulty: quizDiff, wrongQuestions }, { force: true });
    const bonusAchs = (bonusRes && Array.isArray(bonusRes.achievements)) ? bonusRes.achievements : [];
    const bonusCelebrateHtml = (avatarLocked && bonusAchs.length > 0)
      ? `<div class="q-bonus-celebrate" id="qBonusCelebrate" role="status">
           <div class="q-bc-head">
             <span class="q-bc-spark">✨</span>
             <b>🎉 觸發額外榮譽獎勵！</b>
             <span class="q-bc-total">+${bonusRes.coinsAdded} ⭐${bonusRes.hardVouchersAdded > 0 ? ` ＋ ${bonusRes.hardVouchersAdded} 🎟️ 大師券` : ""}</span>
           </div>
           <ul class="q-bc-list">
             ${bonusAchs.map((a) => `<li>
               <span class="q-bc-ico">${a.icon || "🏆"}</span>
               <span class="q-bc-txt"><b>${esc(a.title)}</b>${a.detail ? ` <small>（${esc(a.detail)}）</small>` : ""}</span>
               <span class="q-bc-gain">+${a.coins} ⭐${a.hardVouchers > 0 ? ` + ${a.hardVouchers} 大師券` : ""}</span>
             </li>`).join("")}
           </ul>
         </div>`
      : (!avatarLocked && bonusAchs.length > 0
          ? `<div class="q-bonus-lock-hint" role="status">🏅 本次達成「${bonusAchs.map((a) => esc(a.title)).join("、")}」條件（鎖定角色後新完成關卡才累計額外星幣與大師券）</div>`
          : "");

    const rewardNoticeHtml = pass
      ? (!avatarLocked
          ? `<div class="q-avatar-lock-card" id="qAvatarLockCard" role="status">
               <div class="q-alc-msg">本次進度已記錄。到「學習成果 → 基礎造型」鎖定角色，往後的挑戰才能累積星幣與兌換券。</div>
               <button type="button" class="btn-primary q-alc-btn" id="qGoAvatarBtn">🧙 前往選角</button>
             </div>`
          : (voucherRes && voucherRes.gained
              ? `<div class="q-reward-award">🎟️<div><b>獲得 1 張${esc(voucherRes.ticket)}</b><br><small>到「學習成果 → 神裝商店」兌換裝備。</small></div></div>`
              : ""))
      : "";

    body.innerHTML = head(info, C.diff) + `<div class="q-pad"><div class="result ${pass ? "pass" : "fail"}">
    ${dream ? `<div class="score" style="--score:${score}%"><span>${score}<small> 分</small></span></div>
        <div><b>${pass ? "挑戰成功！" : "再接再厲！"}</b><br>答對 ${correctCount} / ${questions.length} 題 · 用時 ${sec} 秒</div></div>
      ${badgeInfo ? `<div class="badge-award">${badgeInfo.icon}<div><b>${newBadge ? "獲得" : "已擁有"}「${badgeInfo.name}」</b><br><small>到「學習成果 → 成果徽章」查看徽章牆。</small></div></div>` : ""}` : `<div class="score">${score}<small>分</small></div>
        <div>${pass ? "🎉 通過!" : "💪 再接再厲!"} 答對 ${correctCount} / ${questions.length} 題 · 用時 ${sec} 秒${pass && C.diff ? "<br>本單元已累計通過,島嶼繁榮度會跟著提升!" : ""}</div></div>
      ${badgeInfo ? `<div class="badge-award">${badgeInfo.icon}<div><b>${newBadge ? "獲得" : "已擁有"}「${badgeInfo.name}」</b><br><small>可在「📈 學習成果」查看你的徽章牆</small></div></div>` : ""}`}

      ${rewardNoticeHtml}
      ${bonusCelebrateHtml}
      <p class="sync" id="qSync">⏳ 正在記錄成績…</p>
      <h3>答題解析</h3>
      ${questions.map((q, i) => `<div class="review ${marks[i] ? "ok" : "no"}"><b>${marks[i] ? "✔" : "✘"} 第 ${i + 1} / ${questions.length} 題</b> ${esc(q.q).replace(/\n/g, "<br>")}
        <div class="ans">你的答案　${esc(showMine(q, answers[i]))}${marks[i] ? "" : `<br>正確答案　<b>${esc(showAns(q))}</b>`}</div>
        <div class="exp">💡 ${esc(q.explain)}</div></div>`).join("")}
      <button class="btn-primary" id="qAgain">再測一次</button> ${C.diff ? `<button class="btn-ghost" id="qLevel">換難度</button> ` : ""}<button class="btn-ghost" id="qDone">完成</button></div>`;
    body.querySelector("#qAgain").onclick = () => run(key, info, C.diff);
    const lvBtn = body.querySelector("#qLevel"); if (lvBtn) lvBtn.onclick = () => intro(key, info);
    body.querySelector("#qDone").onclick = close;
    const goAvatarBtn = body.querySelector("#qGoAvatarBtn");
    if (goAvatarBtn) {
      goAvatarBtn.onclick = () => {
        close();
        if (window.Results && typeof window.Results.open === "function") {
          window.Results.open("look");
        } else {
          const rb = document.getElementById("resultBtn");
          if (rb) rb.click();
        }
      };
    }
    const r = await addEventPromise;
    r.leaderboardSyncPromise = leaderboardSyncPromise;
    const el = body.querySelector("#qSync");
    const hasLb = !!(r && r.leaderboardSyncPromise);
    if (el) {
      if (r.synced) {
        el.textContent = hasLb ? "✅ 成績已寫入 Google 試算表，風雲榜背景同步中…" : "✅ 成績已記錄,並已寫入 Google 試算表。";
      } else if (hasLb) {
        el.textContent = "✅ 成績已存於本機，⏳ 正在背景同步至年級風雲榜…";
      } else if (r.offline || (r.local && !Store.online())) {
        el.textContent = "✅ 成績已記錄在這台電腦(離線體驗模式,尚未連接試算表)。";
      } else {
        el.textContent = "✅ 成績已存在這台電腦;⚠ 暫時無法連線到試算表,稍後會自動補送。";
      }
    }
    if (hasLb) {
      r.leaderboardSyncPromise.then((lbRes) => {
        if (el && el.isConnected) {
          if (lbRes && lbRes.ok) {
            el.textContent = r.synced
              ? "✅ 成績已寫入 Google 試算表，並已同步至年級風雲榜！"
              : "✅ 成績已存於本機，並已背景同步至年級風雲榜！";
          } else {
            el.textContent = r.synced
              ? "✅ 成績已寫入 Google 試算表；⚠ 風雲榜雲端同步暫時失敗，稍後會自動補送。"
              : "✅ 成績已存於本機（⚠ 風雲榜暫時無法連線，已保留本機備份並將於下次自動補送）。";
          }
        }
        if (lbRes && lbRes.ok) {
          document.dispatchEvent(new CustomEvent("ii:leaderboard-synced"));
        }
      });
    }
    quizCompletedInSession = true;
    document.dispatchEvent(new CustomEvent("ii:synced"));
    document.dispatchEvent(new CustomEvent("ii:quizdone", { detail: { key, island: info.isl.id, score, difficulty: C.diff } }));
  }

  document.addEventListener("ii:logout", close);
  window.Quiz = { open, hasQuiz, hasLevels: (k) => hasQuiz(k) && hasLevels(k), BADGES, DIFF_NAME };
})();
