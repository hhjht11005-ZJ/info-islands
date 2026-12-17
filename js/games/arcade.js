import "./arcade.css";
import { islandArt, mark } from "../voyageArt.js";
import { games } from "./missions.js";

export function play(id, title, trigger) {
  const dialog = document.createElement("dialog");
  dialog.className = "arcade";
  dialog.setAttribute("aria-labelledby", "gameTitle");
  dialog.innerHTML = `<header>${islandArt(id)}<div><small></small><h2 id="gameTitle">${title}</h2></div>
    <button data-key="exit" aria-label="關閉遊戲">✕</button></header>
    <section><h3></h3><div class="playfield"></div>
    <p role="status"></p><footer><button data-key="reset">重來</button>
    <button data-key="hint">提示</button><button class="gold" data-key="submit"></button></footer></section>`;
  const find = selector => dialog.querySelector(selector);
  const board = find(".playfield"), status = find("[role=status]"), submit = find(".gold");
  let round = 0, mission, passed, stars;
  function start() {
    if (!round) stars = 0;
    passed = false;
    mission = games[id](round);
    find("small").textContent = `第 ${round+1} 關 / 3　★ ${stars}`;
    find("h3").textContent = mission.goal;
    board.innerHTML = mission.draw();
    board.inert = false;
    status.textContent = mission.intro;
    status.classList.remove("won");
    submit.textContent = mission.action || "檢查答案";
    find('[data-key="hint"]').disabled = false;
    dialog.scrollTop = 0;
  }
  dialog.addEventListener("keydown", e => e.stopPropagation());
  dialog.addEventListener("close", () => { dialog.remove(); trigger.focus(); });
  dialog.onclick = e => {
    const button = e.target.closest("button");
    if (!button) return;
    const key = button.dataset.key;
    if (key === "exit") return dialog.close();
    if (key === "reset") {
      if (passed) stars--;
      start();
      return;
    }
    if (key === "hint") { status.textContent = mission.hint; return; }
    if (passed) {
      round = (round+1)%3;
      start();
      return;
    }
    if (key === "submit") {
      const problem = mission.check();
      if (problem) status.textContent = problem;
      else {
        passed = true;
        stars++;
        board.inert = true;
        find("small").textContent = `第 ${round+1} 關 / 3　★ ${stars}`;
        status.classList.add("won");
        status.innerHTML = mark("trophy") + (round===2 ? " 三星通關！" : " 成功！") + mission.lesson;
        submit.textContent = round===2 ? "再玩一次" : "下一關";
        find('[data-key="hint"]').disabled = true;
      }
    } else {
      status.textContent = mission.move(key) || mission.intro;
    }
    board.innerHTML = mission.draw();
    if (key !== "submit") board.querySelector(`[data-key="${key}"]`)?.focus({preventScroll:true});
  };
  start();
  document.body.append(dialog);
  dialog.showModal();
}
