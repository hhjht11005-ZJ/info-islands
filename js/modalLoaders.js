// 按需載入非啟動階段的互動視窗，縮短首頁與登入畫面初始 JS 體積。
const emitMounted = () => document.dispatchEvent(new CustomEvent("ii:modal-mounted"));

let npcPending = null;
const loadNpcUi = () => (npcPending ??= import("./npc_islands_ui.js").then(() => {
  emitMounted();
  return window.openNpcIslandModal;
}).catch(err => {
  npcPending = null;
  throw err;
}));
window.openNpcIslandModal = async (islandId) => {
  const realOpen = await loadNpcUi();
  if (typeof realOpen === "function" && realOpen !== window.__lazyNpcOpen) {
    return realOpen(islandId);
  }
};
window.__lazyNpcOpen = window.openNpcIslandModal;

let printPending = null;
const loadPrint = () => (printPending ??= import("./print.js").then(() => {
  emitMounted();
  return window.Print;
}).catch(err => {
  printPending = null;
  throw err;
}));
window.Print = {
  async open(key, mode) {
    try {
      const real = await loadPrint();
      if (real && real !== lazyPrint) return real.open(key, mode);
    } catch (err) {
      console.warn("無法載入列印預覽模組:", err);
    }
  },
  close() {}
};
const lazyPrint = window.Print;

let quizPending = null;
const loadQuiz = () => (quizPending ??= import("./quiz.js").then(() => {
  emitMounted();
  return window.Quiz;
}).catch(err => {
  quizPending = null;
  throw err;
}));
const lazyQuiz = {
  BADGES: {
    silver: { icon: "🧭", name: "銀色羅盤徽章", from: "進階挑戰者(中)" },
    gold: { icon: "👑", name: "金色大師徽章", from: "大師領航員(難)" }
  },
  DIFF_NAME: { easy: "易", medium: "中", hard: "難" },
  hasQuiz: (key) => !!(window.CONTENT && window.CONTENT[key] && window.CONTENT[key].quiz),
  hasLevels: (key) => !!(window.CONTENT && window.CONTENT[key] && window.CONTENT[key].quiz && window.CONTENT[key].quiz.levels),
  prefetch: () => { void loadQuiz().catch(() => {}); },
  async open(key, diff) {
    if (window.Auth && !window.Auth.requireLogin()) return;
    try {
      const real = await loadQuiz();
      if (real && real !== lazyQuiz) return real.open(key, diff);
    } catch (err) {
      console.warn("無法載入測驗模組:", err);
    }
  }
};
window.Quiz = lazyQuiz;

let resultsLoaded = false;
let resultsPending = null;
const loadResults = () => (resultsPending ??= import("./results.js").then(() => {
  resultsLoaded = true;
  emitMounted();
  return window.Results;
}).catch(err => {
  resultsPending = null;
  throw err;
}));
const lazyResults = {
  prefetch: () => { void loadResults().catch(() => {}); },
  async open(initialTab) {
    if (window.Auth && !window.Auth.requireLogin()) return;
    try {
      const real = await loadResults();
      if (real && real !== lazyResults) return real.open(initialTab);
    } catch (err) {
      console.warn("無法載入學習成果模組:", err);
    }
  },
  close() {}
};
window.Results = lazyResults;
const resultBtn = document.getElementById("resultBtn");
if (resultBtn) {
  resultBtn.addEventListener("click", () => {
    if (resultsLoaded) return;
    void lazyResults.open();
  });
}

let pendingRemoteProvider = undefined;
let lbLoaded = false;
let lbPending = null;
const maskFallback = (name) => {
  const chars = Array.from(String(name || "").trim());
  if (!chars.length) return "匿名";
  if (chars.length <= 2) return `${chars[0]}○`;
  if (chars.length === 3) return `${chars[0]}○${chars[2]}`;
  return `${chars[0]}○${chars.slice(2).join("")}`;
};
const parseGradeFallback = (profileOrCls) => {
  if (window.Store && typeof window.Store.parseGradeFromCls === "function") {
    return window.Store.parseGradeFromCls(profileOrCls);
  }
  const raw = (profileOrCls && typeof profileOrCls === "object")
    ? (profileOrCls.grade || profileOrCls.cls || profileOrCls.className || "")
    : (profileOrCls || "");
  const s = String(raw).trim();
  if (/^[8]|八|^(?:國)?二/.test(s)) return 8;
  if (/^[9]|九|^(?:國)?三/.test(s)) return 9;
  return 7;
};
const loadLeaderboard = () => (lbPending ??= import("./leaderboard.js").then(() => {
  lbLoaded = true;
  if (pendingRemoteProvider !== undefined && window.Leaderboard && window.Leaderboard !== lazyLeaderboard) {
    window.Leaderboard.setRemoteProvider(pendingRemoteProvider);
  }
  emitMounted();
  return window.Leaderboard;
}).catch(err => {
  lbPending = null;
  throw err;
}));
const lazyLeaderboard = {
  maskStudentName: maskFallback,
  parseStudentGrade: parseGradeFallback,
  getGradeLeaderboard: () => [],
  prefetch: () => { void loadLeaderboard().catch(() => {}); },
  setRemoteProvider: (fn) => {
    pendingRemoteProvider = fn;
    if (window.Store && typeof window.Store.setRemoteLeaderboardFetcher === "function") {
      window.Store.setRemoteLeaderboardFetcher(typeof fn === "function" ? fn : null);
    }
  },
  async open(grade) {
    if (window.Auth && !window.Auth.requireLogin()) return;
    try {
      const real = await loadLeaderboard();
      if (real && real !== lazyLeaderboard) return real.open(grade);
    } catch (err) {
      console.warn("無法載入排行榜模組:", err);
    }
  },
  close() {},
  refresh() {
    if (lbLoaded && window.Leaderboard && window.Leaderboard !== lazyLeaderboard) {
      return window.Leaderboard.refresh();
    }
  }
};
window.maskStudentName = maskFallback;
window.Leaderboard = lazyLeaderboard;
const leaderboardBtn = document.getElementById("leaderboardBtn");
if (leaderboardBtn) {
  leaderboardBtn.addEventListener("click", () => {
    if (lbLoaded) return;
    void lazyLeaderboard.open();
  });
}

let guideLoaded = false;
let guidePending = null;
const loadStudentGuide = () => (guidePending ??= import("./studentGuide.js").then(() => {
  guideLoaded = true;
  return window.StudentGuide;
}).catch(err => {
  guidePending = null;
  throw err;
}));
window.StudentGuide = {
  async openHelp() {
    try {
      const real = await loadStudentGuide();
      real?.openHelp?.();
    } catch (err) {
      console.warn("無法載入使用說明:", err);
    }
  },
  async startTour() {
    try {
      const real = await loadStudentGuide();
      real?.startTour?.();
    } catch (err) {
      console.warn("無法載入新手教學:", err);
    }
  }
};
const helpBtn = document.getElementById("studentHelpBtn");
if (helpBtn) {
  helpBtn.addEventListener("click", () => {
    if (guideLoaded) return;
    void window.StudentGuide.openHelp();
  });
}
document.addEventListener("ii:login", () => {
  void loadStudentGuide().catch(() => {});
}, { once: true });
if (window.Store?.profile) {
  setTimeout(() => { void loadStudentGuide().catch(() => {}); }, 600);
}
