import "./app.js";
import "./js/npc_islands_ui.js";
import "./js/oceanEnvironment.js";
// 3D loading is optional. Login and teaching tools initialize independently.
const showMapFallback = () => {
  document.getElementById("island3dStyles")?.remove();
  document.getElementById("island3dStage")?.remove();
  document.querySelector("#viewMap .map-wrap")?.classList.add("fallback-2d");
};
import("./js/island_3d.js").catch(error => {
  console.warn("3D 地圖暫時無法使用，已切換平面地圖。", error);
  showMapFallback();
});
import "./js/quiz.js";
import "./js/user.js";
import "./js/results.js";
import "./js/leaderboard.js";
import "./js/print.js";
import "./js/teacher_cockpit.js";
import "./js/studentGuide.js";
