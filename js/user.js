/* 學員登入彈窗（動森登島船票/冒險護照風格＋個人驗證碼雙階段設定）+ 右上角學員資訊 */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const opt = (from, to, fmt = v => v) => Array.from({ length: to - from + 1 }, (_, k) => `<option value="${from + k}">${fmt(from + k)}</option>`).join("");

  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  let modal = $("#loginModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "loginModal"; modal.className = "modal-wrap"; modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true");
    modal.innerHTML = `
      <form class="modal login passport-ticket" id="loginForm" data-scrollable="true" novalidate>
        <div class="passport-stub">
          <div class="stub-ribbon">✈️ ISLAND AIRWAYS · BOARDING PASS</div>
          <div class="stub-emblem"><span class="emoji-big">🏝️</span><span class="stub-compass">🧭</span></div>
          <h2 id="loginPassportTitle">歡迎登島！</h2>
          <p class="sub" id="loginSchoolSub">請先辦理探險護照，測驗成績才會記到你的名下</p>
          <div class="vintage-stamp" aria-hidden="true">
            <div class="stamp-ring">
              <span class="stamp-top">INFO ISLANDS · CUSTOMS</span>
              <strong class="stamp-main">准予登島</strong>
              <span class="stamp-bot">STAGE IV · APPROVED</span>
            </div>
          </div>
          <div class="stub-barcode" aria-hidden="true"><div class="bars"></div><span>PASS NO. II-107-ADVENTURE</span></div>
        </div>
        <div class="passport-perf" aria-hidden="true"></div>
        <div class="passport-body">
          <div class="passport-body-head">
            <span class="pass-tag">🛂 ADVENTURER PASSPORT · 探險家登島登記</span>
            <span class="pass-gate">GATE 01</span>
          </div>
          <div class="login-teacher-bar" id="loginTeacherBar">
            <div class="login-teacher-status" id="loginTeacherStatus" hidden>
              <span class="login-teacher-badge" id="loginTeacherBadge"></span>
              <button type="button" class="login-teacher-switch-btn" id="loginSwitchTeacherBtn" title="切換教師代碼">切換</button>
            </div>
            <label class="login-teacher-picker" id="loginTeacherPickerWrap" hidden>
              <span class="lbl-ico">🏫 選擇教師代碼（請向老師確認）</span>
              <select id="loginTeacherSelect" name="teacherIdSelect">
                <option value="">⏳ 正在載入教師代碼…</option>
              </select>
            </label>
          </div>
          <div class="row3">
            <label><span class="lbl-ico">🏫 年級</span><select name="grade" required><option value="">選擇</option>${opt(7, 9, v => ["", "", "", "", "", "", "", "七年級", "八年級", "九年級"][v])}</select></label>
            <label><span class="lbl-ico">🚩 班級</span><select name="room" id="loginRoomSelect" required><option value="">選擇</option>${opt(1, 30, v => v + " 班")}</select></label>
            <label><span class="lbl-ico">🪑 座號</span><select name="seat" id="loginSeatSelect" required><option value="">選擇</option>${opt(1, 60, v => v + " 號")}</select></label>
          </div>
          <div class="row2-passport">
            <label><span class="lbl-ico">🧭 探險者姓名</span><input name="name" type="text" maxlength="20" autocomplete="off" placeholder="請輸入真實姓名" required /></label>
            <label><span class="lbl-ico">🔑 驗證碼</span>
              <div class="pin-input-wrap">
                <input name="pinCode" id="loginPinInput" type="password" inputMode="text" maxlength="6" autocomplete="off" placeholder="請輸入 4~6 碼個人驗證碼" required />
                <button type="button" class="pin-eye-btn" id="loginPinEye" aria-label="顯示或隱藏驗證碼" title="顯示／隱藏驗證碼">👁️</button>
              </div>
            </label>
          </div>
          <div class="pin-setup-box" id="loginPinSetupBox" hidden>
            <p class="pin-setup-tip" id="loginPinSetupTip">🌟 歡迎首次登入！請設定您的專屬個人驗證碼（下次登入需輸入此碼）</p>
            <label><span class="lbl-ico">🔐 再次輸入確認驗證碼</span>
              <div class="pin-input-wrap">
                <input name="pinConfirm" id="loginPinConfirmInput" type="password" inputMode="text" maxlength="6" autocomplete="off" placeholder="請再次輸入相同的 4~6 碼驗證碼" />
                <button type="button" class="pin-eye-btn" id="loginPinConfirmEye" aria-label="顯示或隱藏確認驗證碼" title="顯示／隱藏確認驗證碼">👁️</button>
              </div>
            </label>
          </div>
          <p class="err" id="loginErr" role="alert"></p>
          <button class="btn-primary btn-boarding" id="loginBtn" type="submit">🎒 領取裝備，即刻登島！</button>
          <p class="privacy">🔒 系統保存姓名、班級、座號、驗證碼雜湊、學習紀錄與角色資料。教師可管理紀錄，公開榜單顯示教師代碼、班級、座號與遮罩姓名。</p>
          <div class="login-footer-row">
            <p class="mode" id="loginMode"></p>
            <button type="button" id="loginTeacherEntryBtn" class="login-teacher-link">🧑🏫 教師入口</button>
          </div>
        </div>
      </form>`;
    document.body.appendChild(modal);
  } else {
    const roomSel = $("#loginRoomSelect", modal);
    if (roomSel && roomSel.options.length <= 1) {
      roomSel.insertAdjacentHTML("beforeend", opt(1, 30, v => v + " 班"));
    }
    const seatSel = $("#loginSeatSelect", modal);
    if (seatSel && seatSel.options.length <= 1) {
      seatSel.insertAdjacentHTML("beforeend", opt(1, 60, v => v + " 號"));
    }
  }

  const form = $("#loginForm");
  if (form) form.setAttribute("data-scrollable", "true");
  const err = $("#loginErr");
  const btn = $("#loginBtn");
  const pinInput = $("#loginPinInput", form);
  const pinConfirmInput = $("#loginPinConfirmInput", form);
  const setupBox = $("#loginPinSetupBox", form);
  const setupTip = $("#loginPinSetupTip", form);
  const teacherStatusEl = $("#loginTeacherStatus", form);
  const teacherBadgeEl = $("#loginTeacherBadge", form);
  const switchTeacherBtn = $("#loginSwitchTeacherBtn", form);
  const teacherPickerWrap = $("#loginTeacherPickerWrap", form);
  const teacherSelect = $("#loginTeacherSelect", form);
  const schoolSubEl = $("#loginSchoolSub", form);

  let pendingSetup = false;
  let isSwitchingTeacher = false;
  let isSubmitting = false;
  const LOGIN_TIMEOUT_MS = 125000;
  let directoryLoaded = false;
  let directorySyncState = "idle"; // "idle" | "syncing" | "ok" | "error"
  let lastTeacherOptionsSig = "";
  let bootSyncPromise = null;

  const hasLbSync = typeof Store.hasLeaderboardSync === "function" && Store.hasLeaderboardSync();
  $("#loginMode").textContent = Store.online()
    ? ""
    : (hasLbSync
      ? "已連線雲端驗證與年級風雲榜資料庫（更換電腦也能還原造型與進度）。"
      : "目前為離線體驗模式：成績只會儲存在這台電腦。");

  function renderTeacherConnectionUI() {
    if (!teacherSelect || !teacherStatusEl || !teacherPickerWrap || !teacherBadgeEl) return;
    const tid = typeof Store.getTeacherId === "function" ? Store.getTeacherId() : "";
    const list = typeof Store.getTeachersList === "function" ? Store.getTeachersList() : [];
    const cur = (typeof Store.getCurrentTeacher === "function" ? Store.getCurrentTeacher() : null)
      || list.find((t) => t && t.teacherId === tid)
      || null;
    if (schoolSubEl) schoolSubEl.textContent = "請先辦理探險護照，測驗成績才會記到你的名下";

    // 渲染學校與教師下拉選單（SWR：有快取立即完整呈現；僅在清單或狀態變更時更新 DOM，不打斷打字與點選）
    let nextSig = "";
    let nextHtml = "";
    if (list.length > 0) {
      nextSig = `list:${tid}:${list.map((t) => t.teacherId).join(";")}`;
      nextHtml = [
        `<option value="">-- 請選擇老師提供的教師代碼 --</option>`,
        ...list.map((t) => {
          const label = `教師代碼 ${t.teacherId}`;
          return `<option value="${esc(t.teacherId)}"${t.teacherId === tid ? " selected" : ""}>${esc(label)}</option>`;
        })
      ].join("");
    } else if (!directoryLoaded && directorySyncState === "syncing") {
      nextSig = "syncing";
      nextHtml = `<option value="">⏳ 背景同步教師代碼中…</option>`;
    } else if (directorySyncState === "error") {
      nextSig = "error";
      nextHtml = `<option value="">（名單背景更新失敗，可直接登入或稍後重試）</option>`;
    } else {
      nextSig = "empty";
      nextHtml = `<option value="">（尚無已開通教師，請點右下角教師入口註冊）</option>`;
    }

    if (nextSig !== lastTeacherOptionsSig) {
      teacherSelect.innerHTML = nextHtml;
      lastTeacherOptionsSig = nextSig;
    } else if (list.length > 0 && teacherSelect.value !== tid) {
      teacherSelect.value = tid;
    }

    if (tid && !isSwitchingTeacher) {
      const invalidBound = directoryLoaded && list.length > 0 && !cur;
      teacherStatusEl.hidden = false;
      teacherStatusEl.classList.toggle("is-warn", !!invalidBound);
      if (invalidBound) {
        teacherBadgeEl.textContent = `⚠️ 找不到教師代碼（${tid}），請重新選擇`;
        teacherPickerWrap.hidden = false;
      } else if (cur) {
        teacherBadgeEl.textContent = `🏫 已連線教師代碼：${tid}`;
        teacherPickerWrap.hidden = true;
      } else {
        teacherBadgeEl.textContent = `🏫 已鎖定教師代碼：${tid}（背景確認中…）`;
        teacherPickerWrap.hidden = true;
      }
      if (switchTeacherBtn) switchTeacherBtn.textContent = "切換";
    } else {
      if (tid && isSwitchingTeacher) {
        teacherStatusEl.hidden = false;
        teacherBadgeEl.textContent = `🏫 目前教師代碼：${tid}`;
        if (switchTeacherBtn) switchTeacherBtn.textContent = "取消";
      } else {
        teacherStatusEl.hidden = true;
      }
      teacherPickerWrap.hidden = false;
      if (schoolSubEl && !tid) schoolSubEl.textContent = "請先選擇教師代碼並辦理探險護照，測驗成績才會記到你的名下";
    }
  }

  if (switchTeacherBtn) {
    switchTeacherBtn.addEventListener("click", () => {
      isSwitchingTeacher = !isSwitchingTeacher;
      err.textContent = "";
      renderTeacherConnectionUI();
      if (isSwitchingTeacher && teacherSelect) {
        setTimeout(() => teacherSelect.focus(), 40);
      }
    });
  }

  if (teacherSelect) {
    teacherSelect.addEventListener("change", () => {
      const picked = String(teacherSelect.value || "").trim();
      err.textContent = "";
      if (!picked) return;
      isSwitchingTeacher = false;
      const list = typeof Store.getTeachersList === "function" ? Store.getTeachersList() : [];
      const found = list.find((t) => t && t.teacherId === picked) || null;
      if (typeof Store.setTeacherId === "function") {
        Store.setTeacherId(picked, found);
      }
      renderTeacherConnectionUI();
    });
  }

  document.addEventListener("ii:gas-boot", () => {
    directoryLoaded = true;
    directorySyncState = "ok";
    renderTeacherConnectionUI();
  });
  document.addEventListener("ii:gas-snapshot", () => {
    directoryLoaded = true;
    directorySyncState = "ok";
    renderTeacherConnectionUI();
  });
  document.addEventListener("ii:teacher-changed", () => {
    renderChip();
    if (!Store.profile) show();
    renderTeacherConnectionUI();
  });
  document.addEventListener("ii:login-retry", (ev) => {
    if (!isSubmitting || !btn) return;
    const attempt = Number(ev && ev.detail && ev.detail.attempt) || 1;
    btn.textContent = `⏳ 登入人潮較多，自動排隊重試中（第 ${attempt} 次）...`;
  });

  // 與公告共用同一份啟動請求。排行榜等學生打開時才讀取。
  if (hasLbSync) {
    directorySyncState = "syncing";
    bootSyncPromise = Store.fetchGasBoot().catch(() => {
      if (!directoryLoaded) {
        directorySyncState = "error";
        directoryLoaded = true;
        renderTeacherConnectionUI();
      }
    });
  } else {
    directoryLoaded = true;
    directorySyncState = "ok";
  }
  renderTeacherConnectionUI();

  function bindEyeToggle(eyeSelector, inputEl) {
    const eyeBtn = $(eyeSelector, form);
    if (!eyeBtn || !inputEl) return;
    eyeBtn.addEventListener("click", () => {
      const showPlain = inputEl.type === "password";
      inputEl.type = showPlain ? "text" : "password";
      eyeBtn.textContent = showPlain ? "🙈" : "👁️";
      eyeBtn.setAttribute("aria-pressed", String(showPlain));
    });
  }
  bindEyeToggle("#loginPinEye", pinInput);
  bindEyeToggle("#loginPinConfirmEye", pinConfirmInput);

  function resetPinSetupState() {
    pendingSetup = false;
    if (setupBox) setupBox.hidden = true;
    if (pinConfirmInput) {
      pinConfirmInput.value = "";
      pinConfirmInput.type = "password";
    }
    if (btn) btn.textContent = "🎒 領取裝備，即刻登島！";
  }

  ["grade", "room", "seat", "name"].forEach((fieldName) => {
    const el = form.elements[fieldName];
    if (!el) return;
    const handler = () => {
      err.textContent = "";
      if (pendingSetup) resetPinSetupState();
    };
    el.addEventListener("change", handler);
    el.addEventListener("input", handler);
  });

  function show() {
    resetPinSetupState();
    isSwitchingTeacher = false;
    renderTeacherConnectionUI();
    err.textContent = "";
    modal.hidden = false;
    modal.classList.remove("hidden", "pointer-events-none");
    modal.classList.add("show");
    setTimeout(() => {
      const tid = typeof Store.getTeacherId === "function" ? Store.getTeacherId() : "";
      if (!tid && teacherSelect && !teacherPickerWrap.hidden) teacherSelect.focus();
      else form.grade.focus();
    }, 50);
  }
  function hide() {
    modal.classList.remove("show");
    modal.classList.add("hidden", "pointer-events-none");
    modal.hidden = true;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    err.textContent = "";
    const v = Object.fromEntries(new FormData(form));
    v.name = String(v.name ?? "").trim();
    v.pinCode = String(v.pinCode ?? "").trim();
    v.pinConfirm = String(v.pinConfirm ?? "").trim();

    let boundTid = typeof Store.getTeacherId === "function" ? Store.getTeacherId() : "";
    let knownTeachers = typeof Store.getTeachersList === "function" ? Store.getTeachersList() : [];
    if (hasLbSync && knownTeachers.length > 0 && !boundTid) {
      err.textContent = "請先選擇老師提供的教師代碼";
      if (teacherPickerWrap) teacherPickerWrap.hidden = false;
      if (teacherSelect) teacherSelect.focus();
      return;
    }

    if (!v.grade || !v.room || !v.seat) {
      err.textContent = "請選擇年級、班級與座號";
      return;
    }
    if (v.name.length < 1 || v.name.length > 20 || /[<>\x00-\x1f]/.test(v.name)) {
      err.textContent = "請輸入 1–20 字的真實姓名";
      return;
    }
    if (v.pinCode.length < 4 || v.pinCode.length > 6) {
      err.textContent = "請輸入 4~6 碼個人驗證碼";
      if (pinInput) pinInput.focus();
      return;
    }

    if (pendingSetup) {
      if (!v.pinConfirm) {
        err.textContent = "請再次輸入確認驗證碼";
        if (pinConfirmInput) pinConfirmInput.focus();
        return;
      }
      if (v.pinConfirm !== v.pinCode) {
        err.textContent = "❌ 兩次輸入的驗證碼不一致，請重新確認！";
        if (pinConfirmInput) {
          pinConfirmInput.focus();
          pinConfirmInput.select();
        }
        return;
      }
    }

    isSubmitting = true;
    btn.classList.add("is-pressing");
    setTimeout(() => btn.classList.remove("is-pressing"), 240);
    btn.disabled = true;
    btn.textContent = "⏳ 驗證連線中（人多時會自動排隊，請稍候）...";

    let loginGuardTimer = null;
    const submitStartAt = Date.now();
    try {
      // 若瀏覽器尚無本地教師名單快取且 boot 同步仍在進行中，短暫等候最多 3 秒以確保不會漏選學校
      if (hasLbSync && !boundTid && knownTeachers.length === 0 && !directoryLoaded && bootSyncPromise) {
        await Promise.race([
          bootSyncPromise.catch(() => {}),
          new Promise((resolve) => setTimeout(resolve, 3000))
        ]);
        boundTid = typeof Store.getTeacherId === "function" ? Store.getTeacherId() : "";
        knownTeachers = typeof Store.getTeachersList === "function" ? Store.getTeachersList() : [];
        if (knownTeachers.length > 0 && !boundTid) {
          err.textContent = "請先選擇老師提供的教師代碼";
          if (teacherPickerWrap) teacherPickerWrap.hidden = false;
          if (teacherSelect) teacherSelect.focus();
          btn.textContent = pendingSetup ? "✅ 確認設定並登入" : "🎒 領取裝備，即刻登島！";
          return;
        }
      }

      const remainingTimeoutMs = Math.max(5000, LOGIN_TIMEOUT_MS - (Date.now() - submitStartAt));
      const timeoutPromise = new Promise((resolve) => {
        loginGuardTimer = setTimeout(() => {
          resolve({
            ok: false,
            status: "timeout",
            msg: "⏳ 雲端伺服器目前較忙碌，請確認網路連線後再點擊一次重試！"
          });
        }, remainingTimeoutMs);
      });

      const r = await Promise.race([
        Store.login({
          grade: v.grade,
          room: v.room,
          seat: v.seat,
          name: v.name,
          pinCode: v.pinCode,
          isConfirmSetup: pendingSetup
        }),
        timeoutPromise
      ]);

      if (r && r.status === "need_pin_setup") {
        // Store.login 已清理該學生的舊資料。
        renderChip();
        if (typeof window.updateAllIslandArchitectures === "function") {
          window.updateAllIslandArchitectures({ animateUpgrade: false });
        }
        pendingSetup = true;
        if (setupTip) {
          setupTip.textContent = (r.hasRosterMatch && r.maskedName)
            ? `🌟 歡迎 ${r.maskedName} 同學首次登入！請設定您的專屬個人驗證碼（下次登入需輸入此碼）`
            : "🌟 歡迎首次登入！請設定您的專屬個人驗證碼（下次登入需輸入此碼）";
        }
        if (setupBox) setupBox.hidden = false;
        btn.textContent = "✅ 確認設定並登入";
        if (pinConfirmInput) {
          pinConfirmInput.value = "";
          setTimeout(() => pinConfirmInput.focus(), 40);
        }
        return;
      }

      if (!r || !r.ok) {
        btn.textContent = pendingSetup ? "✅ 確認設定並登入" : "🎒 領取裝備，即刻登島！";
        err.textContent = (r && r.msg) || "登入失敗，請稍後再試";
        if (r && r.status === "invalid_pin" && pinInput) {
          pinInput.focus();
          pinInput.select();
        }
        return;
      }

      resetPinSetupState();
      if (pinInput) pinInput.value = "";
      hide();
      renderChip();
      if (window.AudioManager && typeof window.AudioManager.startBGM === "function") {
        window.AudioManager.startBGM();
      }
      document.dispatchEvent(new CustomEvent("ii:login"));
      if (window.AvatarSystem && typeof window.AvatarSystem.toast === "function") {
        window.AvatarSystem.toast(
          r.isNewPin
            ? "🔑 專屬驗證碼設定成功！歡迎登島冒險！"
            : "☁️ 驗證成功！已同步載入你的角色外觀與學習進度。",
          "ok",
          3000
        );
      }
    } catch (submitErr) {
      btn.textContent = pendingSetup ? "✅ 確認設定並登入" : "🎒 領取裝備，即刻登島！";
      err.textContent = (submitErr && submitErr.message) || "登入連線異常，請稍後再點擊一次重試！";
    } finally {
      if (loginGuardTimer) clearTimeout(loginGuardTimer);
      isSubmitting = false;
      btn.disabled = false;
    }
  });

  /* 右上角學員資訊（主畫面個人名片：即時連動紙娃娃裝備頭像） */
  const chip = $("#userChip");
  function renderChip() {
    const p = Store.profile;
    if (!p) { chip.innerHTML = ""; return; }
    const pend = Store.pending();
    const AV = window.AvatarSystem;
    const miniSvg = (AV && typeof AV.renderMiniAvatar === "function" && typeof AV.getState === "function")
      ? `<span class="user-chip-avatar" aria-hidden="true">${AV.renderMiniAvatar(AV.getState(), { label: p.name })}</span>`
      : `👤`;
    chip.innerHTML = `<span class="who" id="userChipProfile" title="點擊開啟角色更衣室與學習成果">${miniSvg} <span class="who-txt"><b>${esc(p.name)}</b> <small>${p.cls[0] === "7" ? "七" : p.cls[0] === "8" ? "八" : "九"}年${+p.cls.slice(1)}班 ${p.seat}號</small></span></span>
      ${pend ? `<span class="pend" title="有 ${pend} 筆成績尚未同步,稍後會自動補送">⏳${pend}</span>` : ""}
      ${hasLbSync ? `<button type="button" class="link" id="changePinBtn" title="修改個人驗證碼">🔑改密碼</button>` : ""}
      <button class="link" id="logoutBtn">登出</button>`;
    const profileEl = $("#userChipProfile", chip);
    if (profileEl) {
      profileEl.onclick = () => {
        if (window.Results && typeof window.Results.open === "function") window.Results.open();
      };
    }
    const changePinBtn = $("#changePinBtn", chip);
    if (changePinBtn) {
      changePinBtn.onclick = () => openChangePinModal();
    }
    $("#logoutBtn").onclick = () => {
      Store.logout();
      renderChip();
      form.reset();
      resetPinSetupState();
      closeChangePinModal();
      show();
      document.dispatchEvent(new CustomEvent("ii:logout"));
    };
  }

  const changePinModal = document.createElement("div");
  changePinModal.id = "changePinModal";
  changePinModal.className = "modal-wrap";
  changePinModal.innerHTML = `
    <div class="modal change-pin-modal" role="dialog" aria-modal="true" aria-labelledby="changePinTitle">
      <button type="button" class="close" id="changePinClose" aria-label="關閉">✕</button>
      <h2 id="changePinTitle">🔑 修改個人驗證碼</h2>
      <p class="sub" id="changePinSub"></p>
      <form id="changePinForm" novalidate>
        <label class="cp-field">
          <span>目前驗證碼</span>
          <div class="pin-input-wrap">
            <input type="password" id="cpCurrentPin" maxlength="6" autocomplete="current-password" placeholder="輸入目前的 4~6 碼驗證碼" required />
            <button type="button" class="pin-eye-btn" id="cpCurrentEye" aria-label="顯示或隱藏目前驗證碼" aria-pressed="false">👁️</button>
          </div>
        </label>
        <label class="cp-field">
          <span>新驗證碼（4~6 碼）</span>
          <div class="pin-input-wrap">
            <input type="password" id="cpNewPin" maxlength="6" autocomplete="new-password" placeholder="輸入 4~6 碼新驗證碼" required />
            <button type="button" class="pin-eye-btn" id="cpNewEye" aria-label="顯示或隱藏新驗證碼" aria-pressed="false">👁️</button>
          </div>
        </label>
        <label class="cp-field">
          <span>確認新驗證碼</span>
          <div class="pin-input-wrap">
            <input type="password" id="cpConfirmPin" maxlength="6" autocomplete="new-password" placeholder="再次輸入新驗證碼" required />
            <button type="button" class="pin-eye-btn" id="cpConfirmEye" aria-label="顯示或隱藏確認驗證碼" aria-pressed="false">👁️</button>
          </div>
        </label>
        <p class="cp-err" id="cpErr" role="alert"></p>
        <div class="cp-actions">
          <button type="button" class="btn-ghost" id="cpCancelBtn">取消</button>
          <button type="submit" class="btn-primary" id="cpSubmitBtn">✅ 確認修改</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(changePinModal);

  const cpForm = $("#changePinForm", changePinModal);
  const cpSub = $("#changePinSub", changePinModal);
  const cpCurrent = $("#cpCurrentPin", changePinModal);
  const cpNew = $("#cpNewPin", changePinModal);
  const cpConfirm = $("#cpConfirmPin", changePinModal);
  const cpErr = $("#cpErr", changePinModal);
  const cpSubmit = $("#cpSubmitBtn", changePinModal);
  let cpBusy = false;

  bindEyeToggle("#cpCurrentEye", cpCurrent);
  bindEyeToggle("#cpNewEye", cpNew);
  bindEyeToggle("#cpConfirmEye", cpConfirm);

  function closeChangePinModal() {
    changePinModal.classList.remove("show");
    if (cpForm) cpForm.reset();
    if (cpErr) cpErr.textContent = "";
    [cpCurrent, cpNew, cpConfirm].forEach((el) => { if (el) el.type = "password"; });
    ["#cpCurrentEye", "#cpNewEye", "#cpConfirmEye"].forEach((sel) => {
      const eye = $(sel, changePinModal);
      if (eye) {
        eye.textContent = "👁️";
        eye.setAttribute("aria-pressed", "false");
      }
    });
  }

  function openChangePinModal() {
    const p = Store.profile;
    if (!p) { show(); return; }
    if (cpSub) {
      cpSub.textContent = `${p.cls} 班 ${p.seat} 號 ${p.name}（修改後，下次登入請使用新驗證碼）`;
    }
    if (cpErr) cpErr.textContent = "";
    changePinModal.classList.add("show");
    setTimeout(() => { if (cpCurrent) cpCurrent.focus(); }, 40);
  }

  $("#changePinClose", changePinModal).onclick = closeChangePinModal;
  $("#cpCancelBtn", changePinModal).onclick = closeChangePinModal;
  changePinModal.addEventListener("click", (ev) => {
    if (ev.target === changePinModal) closeChangePinModal();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && changePinModal.classList.contains("show")) closeChangePinModal();
  });
  document.addEventListener("ii:logout", closeChangePinModal);

  cpForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (cpBusy) return;
    const currentPin = String(cpCurrent.value || "").trim();
    const newPin = String(cpNew.value || "").trim();
    const confirmPin = String(cpConfirm.value || "").trim();
    cpErr.textContent = "";

    if (currentPin.length < 4 || currentPin.length > 6) {
      cpErr.textContent = "請輸入 4~6 碼目前的驗證碼";
      cpCurrent.focus();
      return;
    }
    if (newPin.length < 4 || newPin.length > 6) {
      cpErr.textContent = "新驗證碼長度須為 4~6 碼";
      cpNew.focus();
      return;
    }
    if (newPin !== confirmPin) {
      cpErr.textContent = "兩次輸入的新驗證碼不一致";
      cpConfirm.focus();
      return;
    }
    if (currentPin === newPin) {
      cpErr.textContent = "新驗證碼不可與原本相同";
      cpNew.focus();
      return;
    }

    cpBusy = true;
    cpSubmit.disabled = true;
    cpSubmit.textContent = "⏳ 更新中...";
    try {
      const res = await Store.changeStudentPin({ currentPin, newPin });
      if (res && res.ok) {
        closeChangePinModal();
        if (window.AvatarSystem && typeof window.AvatarSystem.toast === "function") {
          window.AvatarSystem.toast("🔑 個人驗證碼已修改成功！下次登入請使用新驗證碼。", "ok", 3200);
        }
        return;
      }
      if (res && res.status === "student_session_expired") {
        closeChangePinModal();
        Store.logout();
        renderChip();
        show();
        if (err) err.textContent = res.msg || "登入已失效，請重新登入";
        return;
      }
      cpErr.textContent = (res && res.msg) || "修改驗證碼失敗，請稍後再試";
      if (res && res.status === "invalid_pin") {
        cpCurrent.focus();
        cpCurrent.select();
      }
    } finally {
      cpBusy = false;
      cpSubmit.disabled = false;
      cpSubmit.textContent = "✅ 確認修改";
    }
  });

  document.addEventListener("ii:synced", renderChip);
  document.addEventListener("ii:avatar-changed", renderChip);
  document.addEventListener("ii:login", renderChip);
  document.addEventListener("ii:citadel-updated", renderChip);

  const syncNotice = document.createElement("aside");
  syncNotice.className = "avatar-sync-notice";
  syncNotice.hidden = true;
  syncNotice.setAttribute("role", "alert");
  const syncMessage = document.createElement("span");
  const syncLogin = document.createElement("button");
  syncLogin.type = "button";
  syncLogin.textContent = "重新登入";
  syncLogin.onclick = () => show();
  syncNotice.append(syncMessage, syncLogin);
  document.body.appendChild(syncNotice);
  document.addEventListener("ii:avatar-sync-conflict", ({ detail }) => {
    syncMessage.textContent = detail.message;
    syncNotice.hidden = false;
  });
  for (const event of ["ii:login", "ii:logout", "ii:teacher-changed"]) {
    document.addEventListener(event, () => { syncNotice.hidden = true; });
  }

  const teacherEntryBtn = $("#loginTeacherEntryBtn", modal);
  if (teacherEntryBtn) {
    teacherEntryBtn.addEventListener("click", () => {
      if (window.TeacherCockpit && typeof window.TeacherCockpit.open === "function") {
        window.TeacherCockpit.open();
      }
    });
  }

  function hasActiveTeacherSession() {
    try {
      for (const key of ["ii_teacher_session", "island_teacher_session"]) {
        const raw = sessionStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || !parsed.sessionToken) continue;
        const exp = Number(parsed.expiresAt);
        if (Number.isFinite(exp) && exp > 0 && Date.now() > exp) continue;
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  renderChip();
  if (!Store.profile && !hasActiveTeacherSession()) show();    // 初次入島自動跳出（教師演示工作階段除外）
  else hide();
  window.Auth = { show, hide, requireLogin: () => { if (!Store.profile) { show(); return false; } return true; }, renderChip };
})();
