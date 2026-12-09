/* 地圖趣味互動：所有遊戲僅供探索，不修改正式學習成績與獎勵。 */
(() => {
  const button = document.getElementById("playfulWorldBtn");
  if (!button) return;
  let ocean = null;
  let shots = 3;
  let hits = 0;
  let birdTimer = null;
  const wrap = document.createElement("div");
  wrap.id = "playfulWorldModal";
  wrap.className = "playful-world-modal";
  wrap.hidden = true;
  wrap.innerHTML = `<section class="playful-world-card" role="dialog" aria-modal="true" aria-labelledby="playfulWorldTitle"><button type="button" class="playful-close" aria-label="關閉趣味互動">✕</button><div id="playfulWorldBody"></div></section>`;
  document.body.appendChild(wrap);
  const body = wrap.querySelector("#playfulWorldBody");
  const close = () => { wrap.hidden = true; clearTimeout(birdTimer); };
  const show = (html) => { body.innerHTML = html; wrap.hidden = false; };
  const openMenu = () => show(`<p class="playful-kicker">課間探索 · 不計分</p><h2 id="playfulWorldTitle">🎮 地圖趣味互動</h2><p>在 3D 地圖也能直接點小鴨、海鷗和守護 NPC。</p><div class="playful-menu"><button type="button" data-play="duck">🫧 小鴨泡泡砲</button><button type="button" data-play="gull">🐦 海鷗安全降落</button><button type="button" data-play="npc">🧑‍🔧 島民跌坐彩蛋</button></div>`);
  function renderDuck(message = "瞄準移動的小鴨，點擊牠發射泡泡！") {
    show(`<p class="playful-kicker">海上 · 泡泡砲</p><h2 id="playfulWorldTitle">🫧 小鴨泡泡砲</h2><p id="playfulStatus" role="status">${message}</p><div class="playful-duck-arena" id="playfulDuckArena"><button type="button" id="playfulDuckTarget" aria-label="瞄準黃色小鴨">🦆</button></div><p class="playful-counter">剩餘泡泡：<b>${shots}</b>　命中：<b>${hits}</b></p><div class="playful-actions"><button type="button" data-play="duck">再玩一次</button><button type="button" data-play="menu">返回選單</button></div>`);
    const arena = document.getElementById("playfulDuckArena");
    const target = document.getElementById("playfulDuckTarget");
    const shoot = (hit) => {
      if (shots <= 0) return;
      shots--;
      if (hit) { hits++; ocean?.triggerDuckCry?.(); }
      target.textContent = hit ? "🦆💧" : "🦆";
      target.classList.toggle("is-crying", hit);
      document.querySelector(".playful-counter").innerHTML = `剩餘泡泡：<b>${shots}</b>　命中：<b>${hits}</b>`;
      document.getElementById("playfulStatus").textContent = shots
        ? (hit ? "噗！小鴨哭哭一下，馬上又會笑了。" : "泡泡飛過去了，再試一次！")
        : `遊戲結束，命中 ${hits} 次！小鴨會自己恢復元氣。`;
      if (!shots) target.disabled = true;
      if (hit) setTimeout(() => { if (target.isConnected) { target.textContent = "🦆"; target.classList.remove("is-crying"); } }, 1100);
    };
    arena.addEventListener("click", (e) => shoot(e.target === target));
  }
  function openDuck() { shots = 3; hits = 0; renderDuck(); }
  function openGull(index = 0) {
    ocean?.triggerGullFall?.(index);
    show(`<p class="playful-kicker">空中 · 安全降落</p><h2 id="playfulWorldTitle">🐦 海鷗失去平衡！</h2><div class="playful-bird-scene"><span class="playful-bird">🐦</span><span class="playful-canopy">🪂</span></div><p role="status">海鷗張開降落傘，安全落下後又飛回天空。</p><div class="playful-actions"><button type="button" data-play="gull">再看一次</button><button type="button" data-play="menu">返回選單</button></div>`);
  }
  function openNpc() {
    show(`<p class="playful-kicker">島上 · 搞笑彩蛋</p><h2 id="playfulWorldTitle">🧑‍🔧 阿水跌坐了！</h2><div class="playful-npc-scene">🦦</div><p role="status">「哎呀！沒事沒事，我只是和地板打招呼！」</p><div class="playful-actions"><button type="button" data-play="npc">再看一次</button><button type="button" data-play="menu">返回選單</button></div>`);
  }
  button.addEventListener("click", openMenu);
  wrap.querySelector(".playful-close").addEventListener("click", close);
  wrap.addEventListener("click", (e) => {
    if (e.target === wrap) { close(); return; }
    const action = e.target.closest("[data-play]")?.dataset.play;
    if (action === "duck") openDuck();
    if (action === "gull") openGull();
    if (action === "npc") openNpc();
    if (action === "menu") openMenu();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !wrap.hidden) close(); });
  window.PlayfulWorld = { openDuck, openGull, openMenu, setOceanEnvironment: (env) => { ocean = env; } };
})();
