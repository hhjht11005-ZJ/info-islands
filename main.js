// Vite ES Module 入口：依既有全域載入順序匯入設定、教材資料、3D 場景與各功能模組
import "./config.js";
import "./js/studentStorage.js";
import "./data/islands.js";
import "./data/units/island-hardware.js";
import "./data/units/island-security.js";
import "./data/units/island-creative.js";
import "./data/units/island-programming.js";
import "./data/units/island-algo.js";
import "./data/units/island-data.js";
import "./data/units/island-ai.js";
import "./data/curriculum.js";
import "./js/completion.js";
import "./js/store.js";
import "./js/avatarGearCatalog.js";
import "./js/avatarSystem.js";
import "./js/audio_manager.js";
import "./js/cloud_task.js";
import { startTheme } from "./js/theme.js";

startTheme().then(() => import("./interface.js"));
