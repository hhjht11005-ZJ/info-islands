/**
 * 資訊課程島 — Google Apps Script 多校／多師獨立管理版（方案 B ＋ 全國跨校總榜）
 * 安裝方式：在「總控主試算表」的「擴充功能 → Apps Script」貼上本檔，部署為網頁應用程式（執行身分：我；誰可以存取：所有人）。
 *
 * 教師帳號管理與獨立試算表架構：
 *   - 總控主試算表（Master Spreadsheet）內含：
 *       Teachers          : teacherId, schoolName, teacherName, account, passwordHash, sheetId, createdAt
 *       GlobalLeaderboard : globalKey, teacherId, schoolName, grade, className, seat, maskedName,
 *                           totalScore, crownCount, updatedAt, avatarLook(JSON)
 *   - 每位註冊教師皆自動建立一份獨立 Google 試算表（sheetId），內含：
 *       Leaderboard, WrongLogs, Roster, Config, 名冊, 紀錄(全部), 班級XXX...
 *
 * 教師管理使用註冊帳號與限時憑證，不接受預設管理密碼。
 */
var TZ = "Asia/Taipei";
var SHEET_ROSTER = "名冊";
var SHEET_TEACHER_ROSTER = "Roster";
var SHEET_LEADERBOARD = "Leaderboard";
var SHEET_WRONGLOGS = "WrongLogs";
var SHEET_CONFIG = "Config";
var SHEET_LOG = "紀錄(全部)";
var SHEET_TEACHERS = "Teachers";
var SHEET_GLOBAL_LB = "GlobalLeaderboard";

var ROSTER_HEADER = ["班級", "座號", "姓名", "首次登入", "最近登入"];
var TEACHER_ROSTER_HEADER = ["班級", "座號", "姓名"];
var LEADERBOARD_HEADER = [
  "studentKey", "年級", "班級", "座號", "姓名",
  "總積分", "皇冠數", "更新時間", "驗證碼", "角色外觀(JSON)", "完成明細(JSON)"
];
var WRONGLOGS_HEADER = ["時間", "年級", "班級", "座號", "姓名", "單元代碼", "難度", "錯題索引鍵"];
var CONFIG_HEADER = ["key", "value"];
var LOG_HEADER = ["時間", "紀錄編號", "班級", "座號", "姓名", "類型", "島嶼", "單元代碼", "單元名稱", "年級", "學期", "分數", "答對", "題數", "作答秒數", "詳細(JSON)", "難度"];
var CLASS_HEADER = ["時間", "班級", "座號", "姓名", "類型", "島嶼", "單元代碼", "單元名稱", "年級", "學期", "分數", "答對", "題數", "作答秒數", "詳細(JSON)", "難度"];
var TEACHERS_HEADER = ["teacherId", "schoolName", "teacherName", "account", "passwordHash", "sheetId", "createdAt"];
var GLOBAL_LB_HEADER = [
  "globalKey", "teacherId", "schoolName", "grade", "className", "seat",
  "maskedName", "totalScore", "crownCount", "updatedAt", "avatarLook(JSON)"
];

// 只快取公開的教師代碼與公告。改版號後，並行中的舊讀取也無法覆蓋新設定。
var BOOT_VERSION_KEY = "public-init-v2";
var LB_VERSION_KEY = "public-lb-v1";
function refreshBootVersion_(cache) {
  var version = Utilities.getUuid();
  cache.put(BOOT_VERSION_KEY, version, 21600);
  return version;
}
function refreshLeaderboardVersion_(cache) {
  var version = Utilities.getUuid();
  cache.put(LB_VERSION_KEY, version, 21600);
  return version;
}

function invalidatePublicBoot_() {
  SpreadsheetApp.flush();
  try {
    var cache = CacheService.getScriptCache();
    refreshBootVersion_(cache);
    refreshLeaderboardVersion_(cache);
  } catch (ignored) {}
}

function invalidatePublicLeaderboard_() {
  SpreadsheetApp.flush();
  try {
    refreshLeaderboardVersion_(CacheService.getScriptCache());
  } catch (ignored) {}
}

var STUDENT_AUTH_VER_PREFIX = "st-auth-v1:";
var STUDENT_ROSTER_VER_PREFIX = "st-roster-v1:";
var STUDENT_ACCESS_VER_PREFIX = "st-access-v1:";
var LOGIN_CACHE_MAX_BYTES = 90000;

function loginTeacherCacheId_(teacherId) {
  return String(teacherId || "").trim() || "DEFAULT";
}

function getScriptCacheSafe_() {
  try {
    if (typeof CacheService === "undefined" || !CacheService || !CacheService.getScriptCache) return null;
    return CacheService.getScriptCache() || null;
  } catch (ignored) {
    return null;
  }
}

function cacheGetMany_(cache, keys) {
  var out = {};
  if (!cache || !keys || !keys.length) return out;
  if (typeof cache.getAll === "function") {
    try { return cache.getAll(keys) || {}; } catch (ignored) {}
  }
  for (var i = 0; i < keys.length; i++) {
    try {
      var val = cache.get(keys[i]);
      if (val !== null && val !== undefined && val !== "") out[keys[i]] = val;
    } catch (ignored) {}
  }
  return out;
}

function cachePutMany_(cache, map, ttl) {
  if (!cache || !map) return;
  var keys = Object.keys(map);
  if (!keys.length) return;
  if (typeof cache.putAll === "function") {
    try { cache.putAll(map, ttl); return; } catch (ignored) {}
  }
  for (var i = 0; i < keys.length; i++) {
    try { cache.put(keys[i], map[keys[i]], ttl); } catch (ignored) {}
  }
}

function cacheRemoveKey_(cache, key) {
  if (!cache || !key) return;
  try {
    if (typeof cache.remove === "function") {
      cache.remove(key);
    } else {
      cache.put(key, "", 60);
    }
  } catch (ignored) {}
}

function getOrInitCacheVersion_(cache, verKey, forceRefresh) {
  if (!cache) return "";
  if (!forceRefresh) {
    try {
      var existing = cache.get(verKey);
      if (existing) return existing;
    } catch (ignored) {}
  }
  var nextVer = Utilities.getUuid();
  try { cache.put(verKey, nextVer, 21600); } catch (ignored) {}
  return nextVer;
}

function invalidateStudentLoginCache_(teacherId, studentKey, opts) {
  if (opts && opts.flush) SpreadsheetApp.flush();
  var cache = getScriptCacheSafe_();
  if (!cache) return;
  var tid = loginTeacherCacheId_(teacherId);
  if (opts && opts.allStudents) {
    getOrInitCacheVersion_(cache, STUDENT_AUTH_VER_PREFIX + tid, true);
  } else if (studentKey) {
    try {
      var authVer = cache.get(STUDENT_AUTH_VER_PREFIX + tid);
      if (authVer) cacheRemoveKey_(cache, authVer + ":st:" + studentKey);
    } catch (ignored) {}
  }
  if (opts && opts.access) {
    getOrInitCacheVersion_(cache, STUDENT_ACCESS_VER_PREFIX + tid, true);
  }
  if (opts && opts.roster) {
    getOrInitCacheVersion_(cache, STUDENT_ROSTER_VER_PREFIX + tid, true);
  }
}

function cacheTeacherRosterMap_(teacherId, rosterMap, forceRotate) {
  var cache = getScriptCacheSafe_();
  if (!cache) return;
  var tid = loginTeacherCacheId_(teacherId);
  var rosterVer = getOrInitCacheVersion_(cache, STUDENT_ROSTER_VER_PREFIX + tid, !!forceRotate);
  try {
    var serialized = JSON.stringify(rosterMap || {});
    if (serialized.length < LOGIN_CACHE_MAX_BYTES) {
      cache.put(rosterVer + ":roster", serialized, 21600);
    }
  } catch (ignored) {}
}

function readTeacherRosterMap_(ss, teacherId) {
  var cache = getScriptCacheSafe_();
  if (!cache) return null;
  var tid = loginTeacherCacheId_(teacherId);
  try {
    var rosterVer = cache.get(STUDENT_ROSTER_VER_PREFIX + tid);
    if (rosterVer) {
      var cached = cache.get(rosterVer + ":roster");
      if (cached) return JSON.parse(cached);
    }
  } catch (ignored) {}
  var map = {};
  var sh = ss.getSheetByName(SHEET_TEACHER_ROSTER);
  if (sh && sh.getLastRow() > 1) {
    var rows = sh.getDataRange().getValues();
    for (var i = 1; i < rows.length; i++) {
      var cls = normalizeRosterClass_("", rows[i][0]);
      var seat = Number(String(rows[i][1] || "").replace(/號/g, "").trim());
      var name = String(rows[i][2] || "").trim();
      if (!cls || !(seat >= 1 && seat <= 60) || seat % 1 !== 0 || !name) continue;
      map[cls + "_" + seat] = name;
    }
  }
  cacheTeacherRosterMap_(teacherId, map, false);
  return map;
}

function cacheStudentLoginRecord_(teacherId, student, pinHash) {
  var cache = getScriptCacheSafe_();
  if (!cache) return;
  if (!pinHash || pinHash.indexOf("pin-sha256:") !== 0) return;
  if (!student || !student.studentKey || !student.studentToken) return;
  try {
    var record = {
      studentKey: student.studentKey,
      name: String(student.name || "").trim(),
      pinHash: pinHash,
      studentToken: String(student.studentToken),
      totalScore: Number(student.totalScore) || 0,
      crownCount: Number(student.crownCount) || 0,
      avatar: student.avatar || null,
      progress: Array.isArray(student.progress) ? student.progress : [],
      quizEvents: Array.isArray(student.quizEvents) ? student.quizEvents : []
    };
    var serialized = JSON.stringify(record);
    if (serialized.length < LOGIN_CACHE_MAX_BYTES) {
      var tid = loginTeacherCacheId_(teacherId);
      var authVer = getOrInitCacheVersion_(cache, STUDENT_AUTH_VER_PREFIX + tid, false);
      cache.put(authVer + ":st:" + student.studentKey, serialized, 21600);
    }
  } catch (ignored) {}
}

function tryCachedStudentLogin_(req) {
  var className = String(req.className || req.cls || "").trim();
  var seatNum = Number(req.seat);
  var seat = String(seatNum || req.seat || "").trim();
  var name = String(req.name || "").trim();
  var pinCode = String(req.pinCode || "").trim();
  if (!/^[789]\d{2}$/.test(className)) return null;
  if (!(seatNum >= 1 && seatNum <= 60) || seatNum % 1 !== 0) return null;
  if (name.length < 1 || name.length > 20) return null;
  if (pinCode.length < 4 || pinCode.length > 6) return null;

  var cache = getScriptCacheSafe_();
  if (!cache) return null;
  var tid = loginTeacherCacheId_(req.teacherId);
  var authVerKey = STUDENT_AUTH_VER_PREFIX + tid;
  var rosterVerKey = STUDENT_ROSTER_VER_PREFIX + tid;
  var verMap = cacheGetMany_(cache, [authVerKey, rosterVerKey]);
  var authVer = verMap[authVerKey];
  var rosterVer = verMap[rosterVerKey];
  if (!authVer || !rosterVer) return null;

  var grade = parseGrade_(req.grade, className);
  var studentKey = grade + "_" + className + "_" + seat;
  var stCacheKey = authVer + ":st:" + studentKey;
  var rosterCacheKey = rosterVer + ":roster";
  var dataMap = cacheGetMany_(cache, [stCacheKey, rosterCacheKey]);
  var rawRecord = dataMap[stCacheKey];
  var rawRoster = dataMap[rosterCacheKey];
  if (!rawRecord || !rawRoster) return null;

  var record, rosterMap;
  try {
    record = JSON.parse(rawRecord);
    rosterMap = JSON.parse(rawRoster);
  } catch (ignored) {
    return null;
  }
  if (!record || !record.pinHash || record.pinHash.indexOf("pin-sha256:") !== 0 || !record.studentToken) {
    return null;
  }
  var officialRosterName = String((rosterMap && rosterMap[className + "_" + seatNum]) || "").trim();
  if (officialRosterName && normalizeNameCmp_(name) !== normalizeNameCmp_(officialRosterName)) {
    return {
      status: "error",
      message: "姓名與教師上傳的班級名冊不符，請確認班級、座號與真實姓名（該座號登記為：" + maskName_(officialRosterName) + "）"
    };
  }
  if (!verifyStudentPin_(pinCode, record.pinHash)) {
    return {
      status: "invalid_pin",
      message: "驗證碼錯誤！請輸入您初次設定的驗證碼（若忘記請洽資訊老師重設）"
    };
  }
  return {
    status: "ok",
    isNewPin: false,
    fromCache: true,
    student: {
      studentKey: studentKey,
      studentToken: record.studentToken,
      grade: grade,
      className: className,
      seat: seat,
      name: officialRosterName || String(record.name || "").trim() || name,
      totalScore: Number(record.totalScore) || 0,
      crownCount: Number(record.crownCount) || 0,
      avatar: record.avatar || null,
      progress: Array.isArray(record.progress) ? record.progress : [],
      quizEvents: Array.isArray(record.quizEvents) ? record.quizEvents : []
    }
  };
}

function warmTeacherLoginCache_(ss, teacherId, forceRotate) {
  var cache = getScriptCacheSafe_();
  if (!cache) return { warmedCount: 0, rosterCount: 0 };
  var tid = loginTeacherCacheId_(teacherId);
  var rosterVer = getOrInitCacheVersion_(cache, STUDENT_ROSTER_VER_PREFIX + tid, !!forceRotate);
  var authVer = getOrInitCacheVersion_(cache, STUDENT_AUTH_VER_PREFIX + tid, !!forceRotate);
  var accessVer = getOrInitCacheVersion_(cache, STUDENT_ACCESS_VER_PREFIX + tid, !!forceRotate);

  var rosterMap = {};
  var rosterCount = 0;
  var rSh = ss.getSheetByName(SHEET_TEACHER_ROSTER);
  if (rSh && rSh.getLastRow() > 1) {
    var rRows = rSh.getDataRange().getValues();
    for (var ri = 1; ri < rRows.length; ri++) {
      var rCls = normalizeRosterClass_("", rRows[ri][0]);
      var rSeat = Number(String(rRows[ri][1] || "").replace(/號/g, "").trim());
      var rName = String(rRows[ri][2] || "").trim();
      if (!rCls || !(rSeat >= 1 && rSeat <= 60) || rSeat % 1 !== 0 || !rName) continue;
      rosterMap[rCls + "_" + rSeat] = rName;
      rosterCount++;
    }
  }
  try {
    var rosterJson = JSON.stringify(rosterMap);
    if (rosterJson.length < LOGIN_CACHE_MAX_BYTES) {
      cache.put(rosterVer + ":roster", rosterJson, 21600);
    }
  } catch (ignored) {}

  var accessMap = {};
  var aSh = ss.getSheetByName("StudentAccess");
  if (aSh && aSh.getLastRow() > 1) {
    var aRows = aSh.getDataRange().getValues();
    for (var ai = 1; ai < aRows.length; ai++) {
      var aKey = String(aRows[ai][0] || "").trim();
      var aTok = String(aRows[ai][1] || "").trim();
      if (aKey && aTok) accessMap[aKey] = aTok;
    }
  }
  try {
    var accessJson = JSON.stringify(accessMap);
    if (accessJson.length < LOGIN_CACHE_MAX_BYTES) {
      cache.put(accessVer + ":access", accessJson, 21600);
    }
  } catch (ignored) {}

  var quizMap = {};
  var qSh = ss.getSheetByName("QuizHistory");
  if (qSh && qSh.getLastRow() > 1) {
    var qRows = qSh.getDataRange().getValues();
    for (var qi = 1; qi < qRows.length; qi++) {
      var qKey = String(qRows[qi][0] || "").trim() + "_" + Number(qRows[qi][1]);
      var ev = safeJsonParse_(String(qRows[qi][3] || ""), null);
      if (!ev) continue;
      if (!quizMap[qKey]) quizMap[qKey] = [];
      quizMap[qKey].push(ev);
    }
  }

  var warmedCount = 0;
  var lbSh = ss.getSheetByName(SHEET_LEADERBOARD);
  if (lbSh && lbSh.getLastRow() > 1) {
    var lbRows = lbSh.getDataRange().getValues();
    var batch = {};
    var batchSize = 0;
    for (var li = 1; li < lbRows.length; li++) {
      var row = lbRows[li];
      var sKey = String(row[0] || "").trim();
      var pinHash = String(row[8] || "").trim();
      var token = accessMap[sKey] || "";
      if (!sKey || pinHash.indexOf("pin-sha256:") !== 0 || !token) continue;
      var cls = String(row[2] || "").trim();
      var seatNum = Number(row[3]);
      var progress = safeJsonParse_(String(row[10] || "[]"), []);
      if (!Array.isArray(progress)) progress = [];
      var rec = {
        studentKey: sKey,
        name: String(row[4] || "").trim(),
        pinHash: pinHash,
        studentToken: token,
        totalScore: Number(row[5]) || 0,
        crownCount: Number(row[6]) || 0,
        avatar: safeJsonParse_(String(row[9] || ""), null),
        progress: progress,
        quizEvents: quizMap[cls + "_" + seatNum] || []
      };
      var recJson = JSON.stringify(rec);
      if (recJson.length >= LOGIN_CACHE_MAX_BYTES) continue;
      batch[authVer + ":st:" + sKey] = recJson;
      batchSize++;
      warmedCount++;
      if (batchSize >= 50) {
        cachePutMany_(cache, batch, 21600);
        batch = {};
        batchSize = 0;
      }
    }
    if (batchSize > 0) cachePutMany_(cache, batch, 21600);
  }
  return { warmedCount: warmedCount, rosterCount: rosterCount };
}

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var mode = params.mode ? String(params.mode).trim().toLowerCase() : "";
    var teacherId = String(params.teacherId || params.t || "").trim();

    var cache = null, cacheKey;
    if ((mode === "init" || mode === "boot") && teacherId.length <= 100) {
      try {
        cache = CacheService.getScriptCache();
        var version = cache.get(BOOT_VERSION_KEY) || refreshBootVersion_(cache);
        cacheKey = version + ":" + mode + ":" + teacherId;
        var cached = cache.get(cacheKey);
        if (cached) return jsonOut_(JSON.parse(cached));
      } catch (ignored) { cache = null; }
    } else if (!mode && teacherId.length <= 100) {
      try {
        cache = CacheService.getScriptCache();
        var lbVersion = cache.get(LB_VERSION_KEY) || refreshLeaderboardVersion_(cache);
        cacheKey = lbVersion + ":lb:" + teacherId;
        var lbCached = cache.get(cacheKey);
        if (lbCached) return jsonOut_(JSON.parse(lbCached));
      } catch (ignored) { cache = null; }
    }
    var masterSs = masterSs_();
    var allTeachers = listTeacherRecords_(masterSs);
    var teachersList = allTeachers.map(function (t) {
      return { teacherId: t.teacherId };
    });

    var currentTeacher = null;
    var found = null;
    if (teacherId) {
      for (var i = 0; i < allTeachers.length; i++) {
        if (allTeachers[i].teacherId === teacherId) {
          found = allTeachers[i];
          currentTeacher = { teacherId: found.teacherId };
          break;
        }
      }
    }

    var targetSs = masterSs;
    if (mode !== "boot" && teacherId) {
      targetSs = found ? openTeacherSpreadsheet_(found, masterSs) : null;
    }

    var config = mode === "boot" ? null : (targetSs ? getConfigData_(targetSs) : defaultConfigObj_());
    if (mode === "init" || mode === "boot") {
      var result = { status: "ok", mode: mode, teachersList: teachersList, currentTeacher: currentTeacher };
      if (mode === "init") result.config = config;
      if (cache && (!teacherId || found)) {
        try { cache.put(cacheKey, JSON.stringify(result), 60); } catch (ignored) {}
      }
      return jsonOut_(result);
    }
    var data = targetSs ? getLeaderboardPublicData_(targetSs) : { "7": [], "8": [], "9": [] };
    var globalData = getGlobalLeaderboardData_(masterSs);
    var fullResult = {
      status: "ok",
      data: data,
      globalData: globalData,
      teachersList: teachersList,
      currentTeacher: currentTeacher,
      config: config
    };
    if (cache && !mode && (!teacherId || found)) {
      try {
        var serialized = JSON.stringify(fullResult);
        if (serialized.length < 95000) cache.put(cacheKey, serialized, 60);
      } catch (ignored) {}
    }

    return jsonOut_(fullResult);
  } catch (err) {
    return jsonOut_({ status: "error", message: "讀取失敗:" + err });
  }
}

function withWriteLock_(run, quick) {
  if (typeof LockService === "undefined") return run();
  var lock = LockService.getScriptLock();
  if (quick) {
    if (!lock.tryLock(200)) return { status: "busy", message: "多人同時登入，正在安排重試" };
  } else lock.waitLock(25000);
  try {
    return run();
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}

function doPost(e) {
  var out;
  try {
    var req = JSON.parse(e.postData.contents);
    // 教師登入只有核發憑證需要寫入。學生查找所屬試算表時先讓其他班級繼續作業。
    if (req.action === "teacher_login" || req.action === "teacher_dashboard" || req.action === "warm_login_cache") {
      out = dispatchPost_(req);
    } else if (req.action === "student_login") {
      out = tryCachedStudentLogin_(req);
      if (!out) {
        var context = resolveStudentContext_(req);
        context.deferHistory = true;
        out = studentLogin_(req, context);
        // 作答紀錄在身分驗證成功及釋放寫入鎖後讀取，不佔用下一位學生的時段。
        if (out.status === "ok") {
          out.student.quizEvents = quizHistory_(context.targetSs, out.student.className, out.student.seat, null, true);
          if (context.verifiedPinHash) {
            cacheStudentLoginRecord_(context.teacherId, out.student, context.verifiedPinHash);
          }
        }
      }
    } else {
      out = withWriteLock_(function () { return dispatchPost_(req); });
    }
  } catch (err) {
    out = { ok: false, status: "error", message: "伺服器錯誤:" + err, error: "伺服器錯誤:" + err };
  }
  return jsonOut_(out);
}

/* A token is issued only after PIN verification and revoked by teacher deletion. */
function studentAccess_(ss, key, issue, teacherId) {
  if (!issue && teacherId !== undefined) {
    var cache = getScriptCacheSafe_();
    if (cache) {
      var tid = loginTeacherCacheId_(teacherId);
      try {
        var accessVer = cache.get(STUDENT_ACCESS_VER_PREFIX + tid);
        if (accessVer) {
          var cached = cache.get(accessVer + ":access");
          if (cached) {
            var cachedMap = JSON.parse(cached);
            return String((cachedMap && cachedMap[key]) || "");
          }
        }
      } catch (ignored) {}
      var rSh = ss.getSheetByName("StudentAccess");
      if (!rSh) return "";
      var rRows = rSh.getDataRange().getValues();
      var accessMap = {};
      for (var ri = 1; ri < rRows.length; ri++) {
        var rKey = String(rRows[ri][0] || "").trim();
        var rTok = String(rRows[ri][1] || "").trim();
        if (rKey && rTok) accessMap[rKey] = rTok;
      }
      try {
        var serialized = JSON.stringify(accessMap);
        if (serialized.length < LOGIN_CACHE_MAX_BYTES) {
          var nextVer = getOrInitCacheVersion_(cache, STUDENT_ACCESS_VER_PREFIX + tid, false);
          cache.put(nextVer + ":access", serialized, 21600);
        }
      } catch (ignored) {}
      return String(accessMap[key] || "");
    }
  }
  var sh = issue ? sheetOn_(ss, "StudentAccess", ["學生識別鍵", "登入憑證"]) : ss.getSheetByName("StudentAccess");
  if (!sh) return "";
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) if (String(rows[i][0]) === key) return String(rows[i][1]);
  if (!issue) return "";
  var token = Utilities.getUuid();
  sh.appendRow([key, token]);
  if (teacherId !== undefined) invalidateStudentLoginCache_(teacherId, null, { access: true });
  return token;
}
function authorizeStudentWrite_(req) {
  var ctx = resolveStudentContext_(req);
  if (ctx.error) return { status: "error", message: ctx.error };
  var cls = String(req.className || req.cls || "").trim();
  var key = parseGrade_(req.grade, cls) + "_" + cls + "_" + Number(req.seat);
  var token = studentAccess_(ctx.targetSs, key, false, ctx.teacherId);
  if (!token || !req.studentToken || String(req.studentToken) !== token) {
    return { ok: false, status: "student_session_expired", message: "學生資料已重設或登入已失效，請重新登入" };
  }
  return null;
}

function dispatchPost_(req) {
  if (!req || typeof req !== "object") return { ok: false, status: "error", message: "無效的請求" };
  if (req.action === "register_teacher") return registerTeacher_(req);
  if (req.action === "teacher_logout") {
    var auth = authenticateTeacher_(req);
    if (!auth.ok) return { status: "unauthorized" };
    deleteMatchingRowsReverse_(masterSs_().getSheetByName("TeacherSessions"), function (row) { return String(row[0]) === hashPassword_(req.sessionToken); });
    return { status: "ok" };
  }
  if (req.action === "teacher_login") return teacherLogin_(req);
  if (req.action === "teacher_dashboard") return teacherDashboard_(req);
  if (req.action === "save_roster") return saveRoster_(req);
  if (req.action === "precreate_student_accounts") return precreateStudentAccounts_(req);
  if (req.action === "warm_login_cache") return warmLoginCache_(req);
  if (req.action === "reset_student_pin") return resetStudentPin_(req);
  if (req.action === "unlock_student_avatar") return unlockStudentAvatar_(req);
  if (req.action === "delete_student_data") return deleteStudentData_(req);
  if (req.action === "adjust_student_wallet") return adjustStudentWallet_(req);
  if (req.action === "save_config") return saveConfig_(req);

  if (req.action === "student_login") return studentLogin_(req);
  var isStudentWrite = req.action === "change_student_pin" || req.action === "save_avatar" || req.action === "login" || req.action === "submit" || (req.className !== undefined && req.seat !== undefined && req.name !== undefined);
  if (isStudentWrite) {
    var denied = authorizeStudentWrite_(req);
    if (denied) return denied;
  }
  if (req.action === "change_student_pin") return changeStudentPin_(req);
  if (req.action === "save_avatar") return saveStudentAvatar_(req);
  if (req.action === "login" || req.action === "submit") return route_(req);
  if (req.className !== undefined && req.seat !== undefined && req.name !== undefined) {
    return recordLeaderboardAndWrongLogs_(req);
  }
  return { ok: false, status: "error", error: "未知的動作", message: "未知的動作" };
}

function route_(req) {
  var who = validateWho_(req);
  if (who.error) return { ok: false, error: who.error };
  var ctx = resolveStudentContext_(req);
  if (ctx.error) return { ok: false, status: "error", error: ctx.error, message: ctx.error };
  if (req.action === "login") return login_(who, ctx.targetSs);
  if (req.action === "submit") return submit_(who, req.event, ctx.targetSs);
  return { ok: false, error: "未知的動作" };
}

/* ---------- 基礎工具 ---------- */
function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function masterSs_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheetOn_(ss, name, header) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(header);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, header.length).setFontWeight("bold").setBackground("#d9ead3");
  }
  return sh;
}
function ensureLeaderboardSchema_(sh) {
  if (!sh) return;
  var curCols = sh.getLastColumn();
  if (curCols < LEADERBOARD_HEADER.length) {
    for (var c = curCols + 1; c <= LEADERBOARD_HEADER.length; c++) {
      sh.getRange(1, c).setValue(LEADERBOARD_HEADER[c - 1]).setFontWeight("bold").setBackground("#d9ead3");
    }
  }
  // 首次設定驗證碼時只格式化該筆儲存格，不在每次登入或存檔時重設整欄。
}
function ensureTeachersSchema_(sh) {
  if (!sh) return;
  var curCols = sh.getLastColumn();
  if (curCols < TEACHERS_HEADER.length) {
    for (var c = curCols + 1; c <= TEACHERS_HEADER.length; c++) {
      sh.getRange(1, c).setValue(TEACHERS_HEADER[c - 1]).setFontWeight("bold").setBackground("#d9ead3");
    }
  }
  // 強制將 Teachers 密碼欄（第 5 欄 E:E）設為純文字格式，避免 0 開頭密碼被自動轉為數字
  sh.getRange("E:E").setNumberFormat("@");
}
function leaderboardSheetOn_(ss) {
  var sh = sheetOn_(ss, SHEET_LEADERBOARD, LEADERBOARD_HEADER);
  ensureLeaderboardSchema_(sh);
  return sh;
}
function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm:ss"); }
function num_(v) { return (v === undefined || v === null || v === "") ? "" : Number(v); }
function parseGrade_(grade, className) {
  var g = Number(grade);
  if (g === 7 || g === 8 || g === 9) return String(g);
  var s = String(className || "").trim();
  if (/^8/.test(s)) return "8";
  if (/^9/.test(s)) return "9";
  return "7";
}
function maskName_(name) {
  var chars = String(name || "").trim().split("");
  if (chars.length === 0) return "匿名";
  if (chars.length <= 2) return chars[0] + "○";
  if (chars.length === 3) return chars[0] + "○" + chars[2];
  return chars[0] + "○" + chars.slice(2).join("");
}
function safeJsonParse_(raw, fallback) {
  if (!raw || typeof raw !== "string") {
    return (raw && typeof raw === "object") ? raw : fallback;
  }
  try {
    var parsed = JSON.parse(raw);
    return parsed == null ? fallback : parsed;
  } catch (e) {
    return fallback;
  }
}
function mergeProgress_(arrA, arrB) {
  var map = {};
  var out = [];
  var addList = function (list) {
    if (!Array.isArray(list)) return;
    for (var i = 0; i < list.length; i++) {
      var item = String(list[i] || "").trim();
      if (item && !map[item]) {
        map[item] = true;
        out.push(item);
      }
    }
  };
  addList(arrA);
  addList(arrB);
  out.sort();
  return out;
}
function validateWho_(r) {
  var cls = String(r.cls || "");
  if (!/^[789]\d{2}$/.test(cls)) return { error: "班級格式不正確(應為 701、802 這類三碼)" };
  var seat = Number(r.seat);
  if (!(seat >= 1 && seat <= 60) || seat % 1 !== 0) return { error: "座號不正確" };
  var name = String(r.name || "").trim();
  if (name.length < 1 || name.length > 20) return { error: "姓名不正確" };
  return { cls: cls, seat: seat, name: name };
}

/* ---------- 密碼雜湊與教師目錄管理（Teachers 分頁） ---------- */
function hashPassword_(plain) {
  var raw = String(plain || "");
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, "II_SALT_2026::" + raw, Utilities.Charset.UTF_8);
  var hex = "";
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i];
    if (b < 0) b += 256;
    var h = b.toString(16);
    if (h.length === 1) h = "0" + h;
    hex += h;
  }
  return "sha256:" + hex;
}
function verifyPassword_(plain, stored) {
  var s = String(stored || "").trim();
  if (!s) return false;
  if (s.indexOf("sha256:") === 0) {
    return hashPassword_(plain) === s;
  }
  return String(plain || "") === s;
}

function teachersSheet_(masterSs) {
  var sh = sheetOn_(masterSs || masterSs_(), SHEET_TEACHERS, TEACHERS_HEADER);
  ensureTeachersSchema_(sh);
  return sh;
}

function listTeacherRecords_(masterSs) {
  var sh = (masterSs || masterSs_()).getSheetByName(SHEET_TEACHERS);
  if (!sh || sh.getLastRow() <= 1) return [];
  var rows = sh.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var tid = String(r[0] || "").trim();
    if (!tid) continue;
    out.push({
      rowNum: i + 1,
      teacherId: tid,
      schoolName: String(r[1] || "").trim(),
      teacherName: String(r[2] || "").trim(),
      account: String(r[3] || "").trim(),
      passwordHash: String(r[4] || "").trim(),
      sheetId: String(r[5] || "").trim(),
      createdAt: String(r[6] || "").trim()
    });
  }
  return out;
}

function getPublicTeachersList_(masterSs) {
  return listTeacherRecords_(masterSs).map(function (t) {
    return { teacherId: t.teacherId };
  });
}

function findTeacherById_(masterSs, teacherId) {
  var target = String(teacherId || "").trim();
  if (!target) return null;
  var list = listTeacherRecords_(masterSs);
  for (var i = 0; i < list.length; i++) {
    if (list[i].teacherId === target) return list[i];
  }
  return null;
}

function findTeacherByAccount_(masterSs, account) {
  var target = String(account || "").trim().toLowerCase();
  if (!target) return null;
  var list = listTeacherRecords_(masterSs);
  for (var i = 0; i < list.length; i++) {
    if (list[i].account.toLowerCase() === target) return list[i];
  }
  return null;
}

function generateNextTeacherId_(masterSs) {
  var list = listTeacherRecords_(masterSs);
  var maxNum = 1000;
  for (var i = 0; i < list.length; i++) {
    var m = /^T(\d+)$/i.exec(list[i].teacherId);
    if (m) {
      var n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return "T" + (maxNum + 1);
}

function initTeacherSpreadsheet_(newSs) {
  leaderboardSheetOn_(newSs);
  sheetOn_(newSs, SHEET_WRONGLOGS, WRONGLOGS_HEADER);
  sheetOn_(newSs, SHEET_TEACHER_ROSTER, TEACHER_ROSTER_HEADER);
  sheetOn_(newSs, SHEET_CONFIG, CONFIG_HEADER);
  sheetOn_(newSs, SHEET_ROSTER, ROSTER_HEADER);
  sheetOn_(newSs, SHEET_LOG, LOG_HEADER);
  var defaultNames = ["工作表1", "Sheet1"];
  for (var i = 0; i < defaultNames.length; i++) {
    var defSh = newSs.getSheetByName(defaultNames[i]);
    if (defSh && newSs.getSheets().length > 1) {
      try { newSs.deleteSheet(defSh); } catch (e) {}
    }
  }
}

function openTeacherSpreadsheet_(teacher, masterSs) {
  var fallback = masterSs || masterSs_();
  if (!teacher || !teacher.sheetId) return fallback;
  try {
    return SpreadsheetApp.openById(teacher.sheetId);
  } catch (err) {
    throw new Error("無法開啟該教師專屬試算表（" + teacher.teacherId + "）：" + err);
  }
}

function resolveStudentContext_(req) {
  var masterSs = masterSs_();
  var teacherId = String((req && req.teacherId) || "").trim();
  if (!teacherId) {
    return {
      teacherId: "",
      schoolName: "",
      teacherName: "",
      targetSs: masterSs
    };
  }
  var cache = null;
  var cacheKey = "teacher-ctx-v1:" + teacherId;
  var teacher = null;
  try {
    cache = CacheService.getScriptCache();
    var raw = cache.get(cacheKey);
    if (raw) teacher = JSON.parse(raw);
  } catch (ignored) {}
  if (!teacher) {
    teacher = findTeacherById_(masterSs, teacherId);
    if (!teacher) {
      return { error: "找不到指定的教師或學校代碼（" + teacherId + "），請重新選擇所屬學校與老師" };
    }
    if (cache) {
      try {
        cache.put(cacheKey, JSON.stringify({
          teacherId: teacher.teacherId,
          schoolName: teacher.schoolName,
          teacherName: teacher.teacherName,
          sheetId: teacher.sheetId
        }), 60);
      } catch (ignored) {}
    }
  }
  return {
    teacherId: teacher.teacherId,
    schoolName: teacher.schoolName,
    teacherName: teacher.teacherName,
    targetSs: openTeacherSpreadsheet_(teacher, masterSs)
  };
}

function issueTeacherSession_(teacher) {
  var token = Utilities.getUuid();
  var expiresAt = Date.now() + 4 * 60 * 60 * 1000;
  var sh = sheetOn_(masterSs_(), "TeacherSessions", ["憑證雜湊", "教師代碼", "期限"]);
  var rows = sh.getDataRange().getValues();
  // 連續過期的登入紀錄一次刪除，避免逐列向試算表發出指令。
  var now = Date.now();
  for (var i = rows.length - 1; i >= 1;) {
    if (!(Number(rows[i][2]) < now)) { i--; continue; }
    var end = i;
    while (i >= 1 && Number(rows[i][2]) < now) i--;
    sh.deleteRows(i + 2, end - i);
  }
  sh.appendRow([hashPassword_(token), teacher.teacherId, expiresAt]);
  return { sessionToken: token, expiresAt: expiresAt };
}
function authenticateTeacherSession_(req) {
  var sh = masterSs_().getSheetByName("TeacherSessions");
  if (!sh) return { ok: false, message: "教師登入已失效，請重新登入" };
  var rows = sh.getDataRange().getValues();
  var digest = hashPassword_(req.sessionToken);
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) !== digest || Number(rows[i][2]) <= Date.now()) continue;
    if (req.teacherId && String(req.teacherId) !== String(rows[i][1])) return { ok: false, message: "教師憑證不符" };
    var teacher = findTeacherById_(masterSs_(), String(rows[i][1]));
    if (!teacher) break;
    return { ok: true, teacher: { teacherId: teacher.teacherId, schoolName: teacher.schoolName, teacherName: teacher.teacherName, account: teacher.account }, targetSs: openTeacherSpreadsheet_(teacher, masterSs_()) };
  }
  return { ok: false, message: "教師登入已失效，請重新登入" };
}
function hashStudentPin_(pin) {
  var salt = Utilities.getUuid();
  return "pin-sha256:" + salt + ":" + hashPassword_(salt + pin);
}
function verifyStudentPin_(pin, stored) {
  if (stored.indexOf("pin-sha256:") !== 0) return pin === stored;
  var pieces = stored.split(":");
  return hashPassword_(pieces[1] + pin) === pieces.slice(2).join(":");
}
function authenticateTeacher_(req, allowPassword) {
  if (req.sessionToken) return authenticateTeacherSession_(req);
  if (allowPassword !== true) return { ok: false, message: "請重新登入教師帳號" };
  var masterSs = masterSs_();
  var teacherId = String((req && req.teacherId) || "").trim();
  var account = String((req && req.account) || "").trim();
  var password = String((req && req.password) || "").trim();

  if (teacherId || account) {
    var teacher = teacherId ? findTeacherById_(masterSs, teacherId) : findTeacherByAccount_(masterSs, account);
    if (!teacher) {
      return { ok: false, message: "找不到此教師帳號，請重新登入" };
    }
    if (!verifyPassword_(password, teacher.passwordHash)) {
      return { ok: false, message: "教師密碼錯誤，請重新輸入" };
    }
    return {
      ok: true,
      teacher: {
        teacherId: teacher.teacherId,
        schoolName: teacher.schoolName,
        teacherName: teacher.teacherName,
        account: teacher.account
      },
      targetSs: openTeacherSpreadsheet_(teacher, masterSs)
    };
  }

  return { ok: false, message: "請使用已註冊的教師帳號登入" };
}

/* ---------- 教師註冊開通與登入 ---------- */
function registerTeacher_(req) {
  var schoolName = String(req.schoolName || "").trim();
  var teacherName = String(req.teacherName || "").trim();
  var account = String(req.account || "").trim();
  var password = String(req.password || "").trim();

  if (schoolName.length < 2 || schoolName.length > 40) {
    return { status: "error", message: "請輸入有效的學校名稱（2~40 字）" };
  }
  if (teacherName.length < 1 || teacherName.length > 20) {
    return { status: "error", message: "請輸入教師姓名（1~20 字）" };
  }
  if (account.length < 3 || account.length > 80) {
    return { status: "error", message: "請輸入有效的登入帳號（3~80 字）" };
  }
  if (password.length < 4 || password.length > 64) {
    return { status: "error", message: "請設定至少 4 碼的登入密碼" };
  }

  var masterSs = masterSs_();
  var tSh = teachersSheet_(masterSs);
  if (findTeacherByAccount_(masterSs, account)) {
    return { status: "error", message: "此登入帳號已被註冊，請改用「教師登入」或更換其他帳號" };
  }

  var teacherId = generateNextTeacherId_(masterSs);
  var newSs = SpreadsheetApp.create("資訊課程島 - " + schoolName + " - " + teacherName);
  initTeacherSpreadsheet_(newSs);

  var sheetId = newSs.getId();
  var passwordHash = String(hashPassword_(password));
  var ts = now_();

  var nextRow = tSh.getLastRow() + 1;
  tSh.getRange(nextRow, 5).setNumberFormat("@");
  tSh.getRange(nextRow, 1, 1, TEACHERS_HEADER.length).setValues([[
    teacherId, schoolName, teacherName, account, passwordHash, sheetId, ts
  ]]);

  invalidatePublicBoot_();
  var teacherPublic = {
    teacherId: teacherId,
    schoolName: schoolName,
    teacherName: teacherName,
    account: account
  };
  var payload = buildTeacherDashboardPayload_(newSs, teacherPublic);
  payload.isNewTeacher = true;
  payload.session = issueTeacherSession_(teacherPublic);
  return payload;
}

function teacherLogin_(req) {
  var account = String(req.account || "").trim();
  var password = String(req.password || "").trim();
  if (!account) {
    return { status: "unauthorized", message: "請輸入教師帳號" };
  }
  if (!password) {
    return { status: "unauthorized", message: "請輸入密碼" };
  }
  var auth = authenticateTeacher_({ account: account, password: password }, true);
  if (!auth.ok) {
    return { status: "unauthorized", message: auth.message || "帳號或密碼錯誤" };
  }
  var payload = buildTeacherDashboardPayload_(auth.targetSs, auth.teacher, req.includeWrongLogs);
  payload.session = withWriteLock_(function () { return issueTeacherSession_(auth.teacher); });
  return payload;
}

/* ---------- 名冊與學生列查詢 ---------- */
function normalizeNameCmp_(name) {
  return String(name || "").replace(/[\s\u3000]+/g, "").trim();
}

function findSheetStudentName_(ss, sheetName, className, seat) {
  var targetCls = normalizeRosterClass_("", className);
  var targetSeat = Number(String(seat || "").replace(/號/g, "").trim());
  if (!targetCls || !(targetSeat >= 1 && targetSeat <= 60)) return "";
  var sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() <= 1) return "";
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var rCls = normalizeRosterClass_("", rows[i][0]);
    var rSeat = Number(String(rows[i][1] || "").replace(/號/g, "").trim());
    var rName = String(rows[i][2] || "").trim();
    if (rCls === targetCls && rSeat === targetSeat && rName) {
      return rName;
    }
  }
  return "";
}

function findRosterStudentName_(ss, className, seat) {
  return findSheetStudentName_(ss, SHEET_TEACHER_ROSTER, className, seat)
    || findSheetStudentName_(ss, SHEET_ROSTER, className, seat);
}

function findLeaderboardRowByKey_(sh, studentKey) {
  // 角色與進度 JSON 可能很大。大班級只掃描識別鍵，再取該生一列。
  var count = sh.getLastRow() - 1;
  if (count > 50) {
    var keys = sh.getRange(2, 1, count, 1).getValues();
    for (var j = 0; j < count; j++) {
      if (String(keys[j][0] || "").trim() === studentKey) {
        return { rowNum: j + 2, row: sh.getRange(j + 2, 1, 1, LEADERBOARD_HEADER.length).getValues()[0] };
      }
    }
    return null;
  }
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || "").trim() === studentKey) {
      return { rowNum: i + 1, row: rows[i] };
    }
  }
  return null;
}

/* ---------- 學生驗證碼首次設定與登入驗證 ---------- */
function studentLogin_(req, context) {
  var className = String(req.className || req.cls || "").trim();
  var seatNum = Number(req.seat);
  var seat = String(seatNum || req.seat || "").trim();
  var name = String(req.name || "").trim();
  var pinCode = String(req.pinCode || "").trim();
  var isConfirmSetup = !!req.isConfirmSetup;

  if (!/^[789]\d{2}$/.test(className)) {
    return { status: "error", message: "班級格式不正確" };
  }
  if (!(seatNum >= 1 && seatNum <= 60) || seatNum % 1 !== 0) {
    return { status: "error", message: "座號不正確" };
  }
  if (name.length < 1 || name.length > 20) {
    return { status: "error", message: "姓名格式不正確" };
  }
  if (pinCode.length < 4 || pinCode.length > 6) {
    return { status: "error", message: "請輸入 4~6 碼個人驗證碼" };
  }

  var ctx = context || resolveStudentContext_(req);
  if (ctx.error) {
    return { status: "error", message: ctx.error };
  }
  var ss = ctx.targetSs;

  var grade = parseGrade_(req.grade, className);
  var studentKey = grade + "_" + className + "_" + seat;
  var rosterMap = readTeacherRosterMap_(ss, ctx.teacherId);
  var officialRosterName = rosterMap
    ? String(rosterMap[className + "_" + seatNum] || "").trim()
    : findSheetStudentName_(ss, SHEET_TEACHER_ROSTER, className, seatNum);
  if (officialRosterName && normalizeNameCmp_(name) !== normalizeNameCmp_(officialRosterName)) {
    return {
      status: "error",
      message: "姓名與教師上傳的班級名冊不符，請確認班級、座號與真實姓名（該座號登記為：" + maskName_(officialRosterName) + "）"
    };
  }
  var canonicalName = officialRosterName || name;
  var lbSh = ss.getSheetByName(SHEET_LEADERBOARD);
  var hit = lbSh ? findLeaderboardRowByKey_(lbSh, studentKey) : null;
  var existingPin = hit ? String(hit.row[8] || "").trim() : "";

  // 尚未設定驗證碼且尚未確認送出 -> 純讀取檢查，不需寫入鎖
  if (!existingPin && !isConfirmSetup) {
    var rosterName = officialRosterName || findSheetStudentName_(ss, SHEET_ROSTER, className, seatNum);
    return {
      status: "need_pin_setup",
      maskedName: maskName_(rosterName || name),
      hasRosterMatch: !!rosterName
    };
  }

  // 已設定過驗證碼 -> 先在鎖外核對驗證碼，錯誤立即回覆
  if (existingPin && !verifyStudentPin_(pinCode, existingPin)) {
    return {
      status: "invalid_pin",
      message: "驗證碼錯誤！請輸入您初次設定的驗證碼（若忘記請洽資訊老師重設）"
    };
  }

  // 舊生快速路徑：PIN 已是雜湊格式且已有登入憑證 -> 完全免鎖直接回傳，讓全班可並行登入
  var existingToken = existingPin ? studentAccess_(ss, studentKey, false, ctx.teacherId) : "";
  if (existingPin && existingToken && existingPin.indexOf("pin-sha256:") === 0) {
    ctx.verifiedPinHash = existingPin;
    var fastName = officialRosterName || String(hit.row[4] || "").trim() || canonicalName;
    var fastAvatar = safeJsonParse_(String(hit.row[9] || ""), null);
    var fastProgress = safeJsonParse_(String(hit.row[10] || "[]"), []);
    if (!Array.isArray(fastProgress)) fastProgress = [];
    return {
      status: "ok",
      isNewPin: false,
      student: {
        studentKey: studentKey,
        studentToken: existingToken,
        grade: grade,
        className: className,
        seat: seat,
        name: fastName,
        totalScore: Number(hit.row[5]) || 0,
        crownCount: Number(hit.row[6]) || 0,
        avatar: fastAvatar,
        progress: fastProgress,
        quizEvents: ctx.deferHistory ? [] : quizHistory_(ss, className, seat)
      }
    };
  }

  // 需要寫入（首次設定 PIN、補發 token、或升級舊版明文 PIN）才取寫入鎖
  return withWriteLock_(function () {
    var writeLbSh = lbSh || leaderboardSheetOn_(ss);
    var writeHit = findLeaderboardRowByKey_(writeLbSh, studentKey);
    var writeExistingPin = writeHit ? String(writeHit.row[8] || "").trim() : "";
    var ts = now_();

    if (!writeExistingPin) {
      if (!isConfirmSetup) {
        var rName = officialRosterName || findSheetStudentName_(ss, SHEET_ROSTER, className, seatNum);
        return {
          status: "need_pin_setup",
          maskedName: maskName_(rName || name),
          hasRosterMatch: !!rName
        };
      }

      var avatarObj = writeHit ? safeJsonParse_(String(writeHit.row[9] || ""), null) : null;
      var progressArr = writeHit ? safeJsonParse_(String(writeHit.row[10] || "[]"), []) : [];
      if (!Array.isArray(progressArr)) progressArr = [];
      var newPinHash = hashStudentPin_(pinCode);

      if (writeHit) {
        var rowName = officialRosterName || String(writeHit.row[4] || "").trim() || canonicalName;
        writeLbSh.getRange(writeHit.rowNum, 9).setNumberFormat("@");
        writeLbSh.getRange(writeHit.rowNum, 5, 1, 5).setValues([[rowName, writeHit.row[5], writeHit.row[6], ts, newPinHash]]);
      } else {
        var nextLbRow = writeLbSh.getLastRow() + 1;
        writeLbSh.getRange(nextLbRow, 9).setNumberFormat("@");
        writeLbSh.getRange(nextLbRow, 1, 1, LEADERBOARD_HEADER.length).setValues([[
          studentKey, grade, className, seat, canonicalName, 0, 0, ts, newPinHash, "", "[]"
        ]]);
      }

      if (!officialRosterName) {
        login_({ cls: className, seat: seatNum, name: canonicalName }, ss);
      }

      var newToken = studentAccess_(ss, studentKey, true, ctx.teacherId);
      ctx.verifiedPinHash = newPinHash;
      invalidateStudentLoginCache_(ctx.teacherId, studentKey);

      return {
        status: "ok",
        isNewPin: true,
        student: {
          studentKey: studentKey,
          studentToken: newToken,
          grade: grade,
          className: className,
          seat: seat,
          name: writeHit ? (officialRosterName || String(writeHit.row[4] || "").trim() || canonicalName) : canonicalName,
          totalScore: writeHit ? (Number(writeHit.row[5]) || 0) : 0,
          crownCount: writeHit ? (Number(writeHit.row[6]) || 0) : 0,
          avatar: avatarObj,
          progress: progressArr,
          quizEvents: ctx.deferHistory ? [] : quizHistory_(ss, className, seat)
        }
      };
    }

    if (!verifyStudentPin_(pinCode, writeExistingPin)) {
      return {
        status: "invalid_pin",
        message: "驗證碼錯誤！請輸入您初次設定的驗證碼（若忘記請洽資訊老師重設）"
      };
    }

    var history = ctx.deferHistory ? [] : quizHistory_(ss, className, seat);
    var token = studentAccess_(ss, studentKey, true, ctx.teacherId);
    var savedName = officialRosterName || String(writeHit.row[4] || "").trim() || canonicalName;
    var savedAvatar = safeJsonParse_(String(writeHit.row[9] || ""), null);
    var savedProgress = safeJsonParse_(String(writeHit.row[10] || "[]"), []);
    if (!Array.isArray(savedProgress)) savedProgress = [];

    var finalPinHash = writeExistingPin.indexOf("pin-sha256:") !== 0 ? hashStudentPin_(pinCode) : writeExistingPin;
    if (writeExistingPin.indexOf("pin-sha256:") !== 0) {
      writeLbSh.getRange(writeHit.rowNum, 8, 1, 2).setValues([[ts, finalPinHash]]);
    } else {
      writeLbSh.getRange(writeHit.rowNum, 8).setValue(ts);
    }
    ctx.verifiedPinHash = finalPinHash;
    invalidateStudentLoginCache_(ctx.teacherId, studentKey);

    return {
      status: "ok",
      isNewPin: false,
      student: {
        studentKey: studentKey,
        studentToken: token,
        grade: grade,
        className: className,
        seat: seat,
        name: savedName,
        totalScore: Number(writeHit.row[5]) || 0,
        crownCount: Number(writeHit.row[6]) || 0,
        avatar: savedAvatar,
        progress: savedProgress,
        quizEvents: history
      }
    };
  }, true);
}

function changeStudentPin_(req) {
  var currentPin = String(req.currentPin || "").trim();
  var newPin = String(req.newPin || "").trim();
  if (currentPin.length < 4 || currentPin.length > 6) {
    return { status: "error", message: "請輸入 4~6 碼原本的驗證碼" };
  }
  if (newPin.length < 4 || newPin.length > 6) {
    return { status: "error", message: "請輸入 4~6 碼新的驗證碼" };
  }
  if (currentPin === newPin) {
    return { status: "error", message: "新驗證碼不可與原本相同" };
  }

  var ctx = resolveStudentContext_(req);
  if (ctx.error) return { status: "error", message: ctx.error };
  var ss = ctx.targetSs;
  var className = String(req.className || req.cls || "").trim();
  var seatNum = Number(req.seat);
  var grade = parseGrade_(req.grade, className);
  var studentKey = grade + "_" + className + "_" + seatNum;

  var lbSh = leaderboardSheetOn_(ss);
  var hit = findLeaderboardRowByKey_(lbSh, studentKey);
  var existingPin = hit ? String(hit.row[8] || "").trim() : "";
  if (!hit || !existingPin) {
    return { status: "error", message: "找不到學生驗證碼資料，請重新登入" };
  }
  if (!verifyStudentPin_(currentPin, existingPin)) {
    return { status: "invalid_pin", message: "原本的驗證碼不正確，請重新輸入" };
  }

  var ts = now_();
  lbSh.getRange(hit.rowNum, 9).setNumberFormat("@");
  lbSh.getRange(hit.rowNum, 8, 1, 2).setValues([[ts, hashStudentPin_(newPin)]]);

  var aSh = sheetOn_(ss, "StudentAccess", ["學生識別鍵", "登入憑證"]);
  deleteMatchingRowsReverse_(aSh, function (row) { return String(row[0]) === studentKey; });
  var nextToken = Utilities.getUuid();
  aSh.appendRow([studentKey, nextToken]);

  invalidateStudentLoginCache_(ctx.teacherId, studentKey, { access: true, flush: true });
  return { status: "ok", studentToken: nextToken };
}

/* 每次測驗獨立保存，避免登入時推算分數。 */
function quizHistory_(ss, className, seat, events, readOnly) {
  if (readOnly && !ss.getSheetByName("QuizHistory")) return [];
  var sh = readOnly ? ss.getSheetByName("QuizHistory") : sheetOn_(ss, "QuizHistory", ["班級", "座號", "紀錄編號", "作答(JSON)"]);
  // 登入時只取個人的作答。大型試算表先讀班級與座號，再批次讀取涵蓋該生的區間。
  // 每段都核對班級與座號，保留相同座號、不同班級及交錯作答的隔離。
  if (!Array.isArray(events) || !events.length) {
    var history = [];
    var count = sh.getLastRow() - 1;
    if (count <= 0) return history;
    var large = count > 500;
    var index = large ? sh.getRange(2, 1, count, 2).getValues() : sh.getDataRange().getValues().slice(1);
    var matches = [];
    for (var i = 0; i < index.length; i++) {
      if (String(index[i][0]) === String(className) && Number(index[i][1]) === Number(seat)) matches.push(i);
    }
    if (!matches.length) return history;
    var first = matches[0];
    var values = large ? sh.getRange(first + 2, 4, matches[matches.length - 1] - first + 1, 1).getValues() : null;
    matches.forEach(function (row) {
      var event = safeJsonParse_(large ? values[row - first][0] : index[row][3], null);
      if (event) history.push(event);
    });
    return history;
  }
  var rows = sh.getDataRange().getValues();
  var seen = {};
  rows.slice(1).forEach(function (r) { seen[String(r[0]) + "_" + Number(r[1]) + "_" + r[2]] = true; });
  (Array.isArray(events) ? events : []).forEach(function (ev) {
    if (!ev || ev.type !== "quiz" || ev.legacyProgressOnly || !ev.eid || !ev.unit ||
        !isFinite(ev.score) || ev.score < 0 || ev.score > 100 || !(ev.total > 0) ||
        !(ev.correct >= 0 && ev.correct <= ev.total)) return;
    var key = className + "_" + Number(seat) + "_" + ev.eid;
    if (seen[key]) return;
    var json = JSON.stringify(ev);
    if (json.length > 45000) return;
    sh.appendRow([className, Number(seat), ev.eid, json]);
    rows.push([className, Number(seat), ev.eid, json]);
    seen[key] = true;
  });
  return rows.slice(1).filter(function (r) { return String(r[0]) === String(className) && Number(r[1]) === Number(seat); })
    .map(function (r) { return safeJsonParse_(r[3], null); }).filter(Boolean);
}
function acceptAvatar_(incoming, previous) {
  var revision = Number(previous && previous.serverRevision) || 0;
  var base = Number(incoming.serverRevision) || 0;
  var writer = String(incoming.syncWriter || "");
  // Only a writer based on the current server snapshot may take ownership.
  // Its subsequent queued writes retain that baseline until another writer or
  // a teacher changes the record. Device clocks never determine ownership.
  var continuing = previous && writer && writer === previous.syncWriter && base === previous.syncBaseRevision;
  if (!writer || (!continuing && base !== revision)) return null;
  if (continuing && (Number(incoming.syncVersion) || 0) < (Number(previous.syncVersion) || 0)) return previous;
  var next = mergeTeacherWallet_(incoming, previous);
  next.serverRevision = revision + 1;
  next.syncBaseRevision = base;
  return next;
}
function avatarConflict_() {
  return { status: "avatar_conflict", message: "角色資料已在其他裝置或由教師更新。雲端餘額已保留，請交卷後重新登入，再進行角色或獎勵操作。" };
}
function advanceTeacherAvatarRevision_(avatar) {
  avatar.serverRevision = (Number(avatar.serverRevision) || 0) + 1;
  avatar.syncWriter = "";
  delete avatar.syncBaseRevision;
}

/* ---------- 同步儲存學生角色外觀 / 鎖定狀態 ---------- */
function saveStudentAvatar_(req) {
  var className = String(req.className || req.cls || "").trim();
  var seatNum = Number(req.seat);
  var seat = String(seatNum || req.seat || "").trim();
  var name = String(req.name || "").trim();
  if (!className || !seat || !name) {
    return { status: "error", message: "缺少班級、座號或姓名" };
  }
  var avatarObj = (req.avatar && typeof req.avatar === "object") ? req.avatar : null;
  if (!avatarObj) {
    return { status: "error", message: "無效的角色外觀資料" };
  }

  var ctx = resolveStudentContext_(req);
  if (ctx.error) {
    return { status: "error", message: ctx.error };
  }
  var ss = ctx.targetSs;

  var grade = parseGrade_(req.grade, className);
  var studentKey = grade + "_" + className + "_" + seat;
  var lbSh = leaderboardSheetOn_(ss);
  var hit = findLeaderboardRowByKey_(lbSh, studentKey);
  avatarObj = acceptAvatar_(avatarObj, hit ? safeJsonParse_(String(hit.row[9] || ""), null) : null);
  if (!avatarObj) return avatarConflict_();
  var avatarJson = JSON.stringify(avatarObj);
  var ts = now_();

  var scoreVal = 0;
  var crownVal = 0;
  var finalName = name;
  if (hit) {
    lbSh.getRange(hit.rowNum, 10).setValue(avatarJson);
    scoreVal = Number(hit.row[5]) || 0;
    crownVal = Number(hit.row[6]) || 0;
    finalName = String(hit.row[4] || "").trim() || name;
  } else {
    lbSh.appendRow([studentKey, grade, className, seat, name, 0, 0, ts, "", avatarJson, "[]"]);
  }

  var publicLook = (avatarObj.look && typeof avatarObj.look === "object") ? avatarObj.look : null;
  upsertGlobalLeaderboard_({
    teacherId: ctx.teacherId || "DEFAULT",
    schoolName: ctx.schoolName || "資訊課程島",
    studentKey: studentKey,
    grade: grade,
    className: className,
    seat: seat,
    maskedName: maskName_(finalName),
    totalScore: scoreVal,
    crownCount: crownVal,
    updatedAt: ts,
    avatarLook: publicLook
  });
  invalidatePublicLeaderboard_();
  invalidateStudentLoginCache_(ctx.teacherId, studentKey);

  return { status: "ok" };
}

/* ---------- 教師戰情室 ---------- */
function readRosterList_(ss) {
  var roster = [];
  var rSh = ss.getSheetByName(SHEET_TEACHER_ROSTER);
  if (!rSh || rSh.getLastRow() <= 1) {
    rSh = ss.getSheetByName(SHEET_ROSTER);
  }
  if (rSh && rSh.getLastRow() > 1) {
    var rRows = rSh.getDataRange().getValues();
    for (var i = 1; i < rRows.length; i++) {
      var rCls = String(rRows[i][0] || "").trim();
      var rSeat = Number(String(rRows[i][1] || "").replace(/號/g, "").trim());
      var rName = String(rRows[i][2] || "").trim();
      if (!rCls || !(rSeat >= 1 && rSeat <= 60) || rSeat % 1 !== 0) continue;
      roster.push({
        grade: parseGrade_("", rCls),
        className: rCls,
        seat: String(rSeat),
        name: rName,
        realName: rName
      });
    }
    roster.sort(function (a, b) {
      if (a.className !== b.className) return a.className < b.className ? -1 : 1;
      return Number(a.seat) - Number(b.seat);
    });
  }
  return roster;
}

function buildTeacherDashboardPayload_(ss, teacherPublic, includeWrongLogs) {
  var roster = readRosterList_(ss);

  var students = [];
  var lbSh = ss.getSheetByName(SHEET_LEADERBOARD);
  if (lbSh && lbSh.getLastRow() > 1) {
    var lbRows = lbSh.getDataRange().getValues();
    for (var j = 1; j < lbRows.length; j++) {
      var row = lbRows[j];
      var cls = String(row[2] || "").trim();
      if (!cls) continue;
      var avatarObj = safeJsonParse_(String(row[9] || ""), null);
      var progressArr = safeJsonParse_(String(row[10] || "[]"), []);
      if (!Array.isArray(progressArr)) progressArr = [];
      students.push({
        studentKey: String(row[0] || ""),
        grade: parseGrade_(row[1], cls),
        className: cls,
        seat: String(row[3] || "").trim(),
        name: String(row[4] || "").trim(),
        totalScore: Number(row[5]) || 0,
        crownCount: Number(row[6]) || 0,
        updatedAt: String(row[7] || ""),
        hasPin: Boolean(String(row[8] || "").trim()),
        avatar: avatarObj,
        completedProgress: progressArr
      });
    }
  }

  var dashboard = {
    status: "ok",
    teacher: teacherPublic || null,
    roster: roster,
    students: students,
    supportedMapSeasons: MAP_SEASONS.slice(),
    config: getConfigData_(ss)
  };
  if (includeWrongLogs === false) dashboard.wrongLogsDeferred = true;
  else dashboard.wrongLogs = readWrongLogs_(ss);
  return dashboard;
}

function readWrongLogs_(ss) {
  var wrongLogs = [];
  var wlSh = ss.getSheetByName(SHEET_WRONGLOGS);
  if (wlSh && wlSh.getLastRow() > 1) {
    var wlRows = wlSh.getDataRange().getValues();
    for (var k = 1; k < wlRows.length; k++) {
      var w = wlRows[k];
      var qKey = String(w[7] || "").trim();
      if (!qKey) continue;
      wrongLogs.push({
        timestamp: String(w[0] || ""),
        grade: String(w[1] || ""),
        className: String(w[2] || "").trim(),
        seat: String(w[3] || "").trim(),
        name: String(w[4] || "").trim(),
        unitId: String(w[5] || "").trim(),
        difficulty: String(w[6] || "").trim(),
        questionKey: qKey
      });
    }
  }

  return wrongLogs;
}

function teacherDashboard_(req) {
  var auth = authenticateTeacher_(req);
  if (!auth.ok) {
    return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  }
  if (req.section === "wrongLogs") {
    return { status: "ok", wrongLogs: readWrongLogs_(auth.targetSs) };
  }
  return buildTeacherDashboardPayload_(auth.targetSs, auth.teacher, req.includeWrongLogs);
}

function normalizeRosterClass_(rawGrade, rawClass) {
  var c = String(rawClass || "").trim().replace(/班$/, "");
  var digits = c.replace(/\D/g, "");
  if (/^[789]\d{2}$/.test(digits)) return digits;
  var g = String(rawGrade || "").trim();
  if (/^[789]$/.test(g) && /^\d{1,2}$/.test(digits)) {
    return g + (digits.length === 1 ? "0" + digits : digits);
  }
  return c;
}

function saveRoster_(req) {
  var auth = authenticateTeacher_(req);
  if (!auth.ok) {
    return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  }
  var mode = String(req.mode || "merge").trim().toLowerCase();
  if (mode !== "overwrite") mode = "merge";
  var entries = Array.isArray(req.rosterList)
    ? req.rosterList
    : (Array.isArray(req.entries) ? req.entries : []);
  if (entries.length === 0) {
    return { status: "error", message: "請提供至少一筆有效的班級名冊資料" };
  }

  var ss = auth.targetSs;
  var sh = sheetOn_(ss, SHEET_TEACHER_ROSTER, TEACHER_ROSTER_HEADER);
  var map = {};

  if (mode === "merge" && sh.getLastRow() > 1) {
    var existing = sh.getDataRange().getValues();
    for (var i = 1; i < existing.length; i++) {
      var eCls = String(existing[i][0] || "").trim();
      var eSeat = Number(String(existing[i][1] || "").replace(/號/g, "").trim());
      var eName = String(existing[i][2] || "").trim();
      if (!eCls || !(eSeat >= 1 && eSeat <= 60) || eSeat % 1 !== 0) continue;
      map[eCls + "__" + eSeat] = { className: eCls, seat: eSeat, name: eName };
    }
  }

  var incomingCount = 0;
  for (var j = 0; j < entries.length; j++) {
    var item = entries[j];
    if (!item || typeof item !== "object") continue;
    var cls = normalizeRosterClass_(item.grade, item.className || item.cls);
    var seat = Number(String(item.seat || "").replace(/號/g, "").trim());
    var rawName = item.realName !== undefined ? item.realName : item.name;
    var name = String(rawName || "").trim();
    if (!cls || !(seat >= 1 && seat <= 60) || seat % 1 !== 0 || !name) continue;
    map[cls + "__" + seat] = { className: cls, seat: seat, name: name.slice(0, 20) };
    incomingCount++;
  }

  if (incomingCount === 0) {
    return { status: "error", message: "沒有可寫入的有效名冊資料（請確認班級、座號 1~60 與姓名格式）" };
  }

  var list = Object.keys(map).map(function (k) { return map[k]; });
  list.sort(function (a, b) {
    if (a.className !== b.className) return a.className < b.className ? -1 : 1;
    return a.seat - b.seat;
  });

  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(3, sh.getLastColumn())).clearContent();
  }
  if (list.length > 0) {
    var rowsToWrite = list.map(function (it) {
      return [it.className, it.seat, it.name];
    });
    sh.getRange("A:A").setNumberFormat("@");
    sh.getRange(2, 1, rowsToWrite.length, 3).setValues(rowsToWrite);
  }
  SpreadsheetApp.flush();

  var rosterMap = {};
  for (var m = 0; m < list.length; m++) {
    rosterMap[list[m].className + "_" + list[m].seat] = list[m].name;
  }
  cacheTeacherRosterMap_((auth.teacher && auth.teacher.teacherId) || req.teacherId, rosterMap, true);

  var rosterOut = list.map(function (it) {
    return {
      grade: parseGrade_("", it.className),
      className: it.className,
      seat: String(it.seat),
      name: it.name,
      realName: it.name
    };
  });
  return { status: "ok", mode: mode, count: rosterOut.length, roster: rosterOut };
}

function precreateStudentAccounts_(req) {
  var auth = authenticateTeacher_(req);
  if (!auth.ok) {
    return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  }
  var defaultPinMode = String(req.defaultPinMode || "class_seat").trim();
  if (defaultPinMode !== "custom") defaultPinMode = "class_seat";
  var customPin = String(req.customPin || "").trim();
  if (defaultPinMode === "custom" && (customPin.length < 4 || customPin.length > 6)) {
    return { status: "error", message: "請輸入 4~6 碼自訂初始驗證碼" };
  }
  var targetClass = String(req.targetClass || "").trim();

  var ss = auth.targetSs;
  var trSh = ss.getSheetByName(SHEET_TEACHER_ROSTER);
  if (!trSh || trSh.getLastRow() <= 1) {
    return { status: "error", message: "尚未匯入班級名冊，請先上傳名冊後再預建帳號" };
  }
  var trRows = trSh.getDataRange().getValues();
  var seen = {};
  var targets = [];
  for (var i = 1; i < trRows.length; i++) {
    var cls = normalizeRosterClass_("", trRows[i][0]);
    var seat = Number(String(trRows[i][1] || "").replace(/號/g, "").trim());
    var name = String(trRows[i][2] || "").trim().slice(0, 20);
    if (!cls || !(seat >= 1 && seat <= 60) || seat % 1 !== 0 || !name) continue;
    if (targetClass && cls !== targetClass) continue;
    var dedupeKey = cls + "_" + seat;
    if (seen[dedupeKey]) continue;
    seen[dedupeKey] = true;
    targets.push({ className: cls, seat: seat, name: name });
  }
  if (!targets.length) {
    return { status: "error", message: targetClass ? ("找不到 " + targetClass + " 班的名冊資料") : "班級名冊中沒有有效的學生資料" };
  }

  var lbSh = leaderboardSheetOn_(ss);
  var lbMap = {};
  if (lbSh.getLastRow() > 1) {
    var lbRows = lbSh.getDataRange().getValues();
    for (var li = 1; li < lbRows.length; li++) {
      var k = String(lbRows[li][0] || "").trim();
      if (k) lbMap[k] = { rowNum: li + 1, row: lbRows[li] };
    }
  }

  var aSh = sheetOn_(ss, "StudentAccess", ["學生識別鍵", "登入憑證"]);
  var accessMap = {};
  if (aSh.getLastRow() > 1) {
    var aRows = aSh.getDataRange().getValues();
    for (var ai = 1; ai < aRows.length; ai++) {
      var ak = String(aRows[ai][0] || "").trim();
      var at = String(aRows[ai][1] || "").trim();
      if (ak && at) accessMap[ak] = at;
    }
  }

  var rLogSh = sheetOn_(ss, SHEET_ROSTER, ROSTER_HEADER);
  var rosterLogMap = {};
  if (rLogSh.getLastRow() > 1) {
    var rlRows = rLogSh.getDataRange().getValues();
    for (var rli = 1; rli < rlRows.length; rli++) {
      var rlc = String(rlRows[rli][0] || "").trim();
      var rls = Number(rlRows[rli][1]);
      if (rlc && rls >= 1) rosterLogMap[rlc + "_" + rls] = true;
    }
  }

  var ts = now_();
  var newLbRows = [];
  var newAccessRows = [];
  var newRosterRows = [];
  var createdCount = 0;
  var updatedPinCount = 0;
  var skippedExistingCount = 0;

  for (var ti = 0; ti < targets.length; ti++) {
    var item = targets[ti];
    var grade = parseGrade_("", item.className);
    var seatStr = String(item.seat);
    var studentKey = grade + "_" + item.className + "_" + seatStr;
    var pin = defaultPinMode === "custom"
      ? customPin
      : (item.className + (item.seat < 10 ? "0" + item.seat : seatStr));
    var existing = lbMap[studentKey];
    if (existing) {
      var curPin = String(existing.row[8] || "").trim();
      if (curPin) {
        skippedExistingCount++;
      } else {
        var newHash = hashStudentPin_(pin);
        lbSh.getRange(existing.rowNum, 9).setNumberFormat("@");
        lbSh.getRange(existing.rowNum, 5, 1, 5).setValues([[
          item.name, existing.row[5], existing.row[6], ts, newHash
        ]]);
        updatedPinCount++;
      }
    } else {
      newLbRows.push([
        studentKey, grade, item.className, seatStr, item.name, 0, 0, ts, hashStudentPin_(pin), "", "[]"
      ]);
      createdCount++;
    }
    if (!accessMap[studentKey]) {
      var tok = Utilities.getUuid();
      accessMap[studentKey] = tok;
      newAccessRows.push([studentKey, tok]);
    }
    if (!rosterLogMap[item.className + "_" + item.seat]) {
      rosterLogMap[item.className + "_" + item.seat] = true;
      newRosterRows.push([item.className, item.seat, item.name, ts, ts]);
    }
  }

  if (newLbRows.length > 0) {
    var startLb = lbSh.getLastRow() + 1;
    lbSh.getRange(startLb, 9, newLbRows.length, 1).setNumberFormat("@");
    lbSh.getRange(startLb, 1, newLbRows.length, LEADERBOARD_HEADER.length).setValues(newLbRows);
  }
  if (newAccessRows.length > 0) {
    aSh.getRange(aSh.getLastRow() + 1, 1, newAccessRows.length, 2).setValues(newAccessRows);
  }
  if (newRosterRows.length > 0) {
    rLogSh.getRange(rLogSh.getLastRow() + 1, 1, newRosterRows.length, ROSTER_HEADER.length).setValues(newRosterRows);
  }

  SpreadsheetApp.flush();
  invalidatePublicLeaderboard_();
  var warm = warmTeacherLoginCache_(ss, auth.teacher.teacherId, true);
  return {
    status: "ok",
    defaultPinMode: defaultPinMode,
    createdCount: createdCount,
    updatedPinCount: updatedPinCount,
    skippedExistingCount: skippedExistingCount,
    warmedCount: warm.warmedCount,
    rosterCount: warm.rosterCount
  };
}

function warmLoginCache_(req) {
  var auth = authenticateTeacher_(req);
  if (!auth.ok) {
    return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  }
  var warm = warmTeacherLoginCache_(auth.targetSs, auth.teacher.teacherId, true);
  return {
    status: "ok",
    warmedCount: warm.warmedCount,
    rosterCount: warm.rosterCount,
    ttlSeconds: 21600
  };
}

function resetStudentPin_(req) {
  var auth = authenticateTeacher_(req);
  if (!auth.ok) {
    return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  }
  var className = String(req.className || "").trim();
  var seat = String(req.seat || "").trim();
  var grade = parseGrade_(req.grade, className);
  var studentKey = String(req.studentKey || (grade + "_" + className + "_" + seat)).trim();
  if (!studentKey) return { status: "error", message: "缺少學生識別鍵" };

  var lbSh = leaderboardSheetOn_(auth.targetSs);
  var hit = findLeaderboardRowByKey_(lbSh, studentKey);
  if (!hit) {
    return { status: "ok", cleared: false, message: "該生尚無雲端登入紀錄" };
  }
  deleteMatchingRowsReverse_(auth.targetSs.getSheetByName("StudentAccess"), function (row) { return String(row[0]) === studentKey; });
  lbSh.getRange(hit.rowNum, 9).setNumberFormat("@").setValue("");
  invalidateStudentLoginCache_((auth.teacher && auth.teacher.teacherId) || req.teacherId, studentKey, { access: true, flush: true });
  return { status: "ok", cleared: true, studentKey: studentKey };
}

function unlockStudentAvatar_(req) {
  var auth = authenticateTeacher_(req);
  if (!auth.ok) {
    return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  }
  var className = String(req.className || "").trim();
  var seat = String(req.seat || "").trim();
  var grade = parseGrade_(req.grade, className);
  var studentKey = String(req.studentKey || (grade + "_" + className + "_" + seat)).trim();
  if (!studentKey) return { status: "error", message: "缺少學生識別鍵" };

  var lbSh = leaderboardSheetOn_(auth.targetSs);
  var hit = findLeaderboardRowByKey_(lbSh, studentKey);
  if (!hit) {
    return { status: "ok", unlocked: false, message: "該生尚無雲端角色資料" };
  }
  var avatarObj = safeJsonParse_(String(hit.row[9] || ""), null);
  if (!avatarObj || typeof avatarObj !== "object") avatarObj = {};
  avatarObj.reselectAllowed = true;
  advanceTeacherAvatarRevision_(avatarObj);
  avatarObj.syncVersion = Math.max(Date.now(), (Number(avatarObj.syncVersion) || 0) + 1);
  lbSh.getRange(hit.rowNum, 10).setValue(JSON.stringify(avatarObj));
  invalidateStudentLoginCache_((auth.teacher && auth.teacher.teacherId) || req.teacherId, studentKey);
  return { status: "ok", unlocked: true, studentKey: studentKey, avatar: avatarObj };
}

function deleteMatchingRowsReverse_(sh, matchFn) {
  if (!sh || sh.getLastRow() <= 1) return 0;
  var rows = sh.getDataRange().getValues();
  var removed = 0;
  for (var i = rows.length - 1; i >= 1; i--) {
    if (matchFn(rows[i])) {
      sh.deleteRow(i + 1);
      removed++;
    }
  }
  return removed;
}

function deleteStudentData_(req) {
  var auth = authenticateTeacher_(req);
  if (!auth.ok) {
    return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  }

  var className = String(req.className || "").trim();
  var seatRaw = String(req.seat || "").trim();
  var seatNum = Number(seatRaw);
  var grade = parseGrade_(req.grade, className);
  var studentKey = String(req.studentKey || (grade + "_" + className + "_" + seatRaw)).trim();
  if (!/^[789]\d{2}$/.test(className) || !Number.isInteger(seatNum) || seatNum < 1 || seatNum > 60 || studentKey !== grade + "_" + className + "_" + seatNum) {
    return { status: "error", message: "缺少學生識別鍵" };
  }

  var ss = auth.targetSs;
  var masterSs = masterSs_();
  deleteMatchingRowsReverse_(ss.getSheetByName("WrongAttempts"), function (row) { return String(row[0]) === studentKey; });
  deleteMatchingRowsReverse_(ss.getSheetByName("StudentAccess"), function (row) { return String(row[0]) === studentKey; });
  var hasClsSeat = Boolean(className && seatNum >= 1 && seatNum <= 60 && seatNum % 1 === 0);

  // 1. 刪除教師獨立試算表 Leaderboard 中的學生列
  var lbSh = ss.getSheetByName(SHEET_LEADERBOARD);
  var lbRemoved = deleteMatchingRowsReverse_(lbSh, function (r) {
    if (studentKey && String(r[0] || "").trim() === studentKey) return true;
    return hasClsSeat && String(r[2] || "").trim() === className && Number(r[3]) === seatNum;
  });

  // 2. 刪除總控主試算表 GlobalLeaderboard 中的跨校總榜列
  var tid = String((auth.teacher && auth.teacher.teacherId) || "DEFAULT").trim();
  var globalKey = tid + "__" + studentKey;
  var gSh = masterSs.getSheetByName(SHEET_GLOBAL_LB);
  var globalRemoved = deleteMatchingRowsReverse_(gSh, function (r) {
    if (studentKey && String(r[0] || "").trim() === globalKey) return true;
    return hasClsSeat && String(r[1] || "").trim() === tid && String(r[4] || "").trim() === className && Number(r[5]) === seatNum;
  });

  // 3. 刪除 WrongLogs 錯題紀錄
  var wlRemoved = 0;
  if (hasClsSeat) {
    var wlSh = ss.getSheetByName(SHEET_WRONGLOGS);
    wlRemoved = deleteMatchingRowsReverse_(wlSh, function (r) {
      return String(r[2] || "").trim() === className && Number(r[3]) === seatNum;
    });
  }

  // 4. 刪除自動登入名冊「名冊」（保留教師匯入的正式班級名冊 Roster）
  var rosterLogRemoved = 0;
  if (hasClsSeat) {
    var rSh = ss.getSheetByName(SHEET_ROSTER);
    rosterLogRemoved = deleteMatchingRowsReverse_(rSh, function (r) {
      return String(r[0] || "").trim() === className && Number(r[1]) === seatNum;
    });
  }

  if (hasClsSeat) deleteMatchingRowsReverse_(ss.getSheetByName("QuizHistory"), function (r) {
    return String(r[0]) === className && Number(r[1]) === seatNum;
  });
  // 5. 刪除「紀錄(全部)」與「班級XXX」分頁內的歷史作答明細
  var logRemoved = 0;
  var classLogRemoved = 0;
  if (hasClsSeat) {
    var logSh = ss.getSheetByName(SHEET_LOG);
    logRemoved = deleteMatchingRowsReverse_(logSh, function (r) {
      return String(r[2] || "").trim() === className && Number(r[3]) === seatNum;
    });
    var clsSh = ss.getSheetByName("班級" + className);
    classLogRemoved = deleteMatchingRowsReverse_(clsSh, function (r) {
      return String(r[1] || "").trim() === className && Number(r[2]) === seatNum;
    });
  }

  invalidatePublicLeaderboard_();
  invalidateStudentLoginCache_((auth.teacher && auth.teacher.teacherId) || req.teacherId, studentKey, { access: true, flush: true });
  return {
    status: "ok",
    deleted: (lbRemoved + globalRemoved + wlRemoved + rosterLogRemoved + logRemoved + classLogRemoved) > 0,
    studentKey: studentKey,
    deletedCounts: {
      leaderboard: lbRemoved,
      globalLeaderboard: globalRemoved,
      wrongLogs: wlRemoved,
      rosterLogs: rosterLogRemoved,
      logs: logRemoved,
      classLogs: classLogRemoved
    }
  };
}

function teacherWalletFrom_(avatar) {
  var source = avatar && avatar.teacherWallet && typeof avatar.teacherWallet === "object" ? avatar.teacherWallet : {};
  var fields = ["coins", "easy", "medium", "hard"];
  var result = {};
  fields.forEach(function (field) {
    var value = Number(source[field]);
    result[field] = isFinite(value) && value % 1 === 0 ? value : 0;
  });
  return result;
}

function mergeTeacherWallet_(incoming, previous) {
  if (!incoming || typeof incoming !== "object") return incoming;
  var oldAdjustment = teacherWalletFrom_(incoming);
  var adjustment = teacherWalletFrom_(previous);
  incoming.teacherWallet = adjustment;
  incoming.starCoins = Math.max(0, (Number(incoming.starCoins) || 0) + adjustment.coins - oldAdjustment.coins);
  if (!incoming.vouchers || typeof incoming.vouchers !== "object") incoming.vouchers = {};
  ["easy", "medium", "hard"].forEach(function (field) {
    incoming.vouchers[field] = Math.max(0, (Number(incoming.vouchers[field]) || 0) + adjustment[field] - oldAdjustment[field]);
  });
  return incoming;
}

function adjustStudentWallet_(req) {
  var auth = authenticateTeacher_(req);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "密碼錯誤" };

  var className = String(req.className || "").trim();
  var seat = Number(req.seat);
  var grade = parseGrade_(req.grade, className);
  var studentKey = grade + "_" + className + "_" + seat;
  var resource = String(req.resource || "").trim();
  var delta = Number(req.delta);
  if (!className || !Number.isInteger(seat) || seat < 1 || seat > 60 ||
      (req.studentKey && String(req.studentKey) !== studentKey) ||
      !["coins", "easy", "medium", "hard"].includes(resource) ||
      (resource === "coins" ? Math.abs(delta) !== 50 : Math.abs(delta) !== 1)) {
    return { status: "error", message: "學生或獎勵調整資料無效" };
  }

  var sh = leaderboardSheetOn_(auth.targetSs);
  var hit = findLeaderboardRowByKey_(sh, studentKey);
  var avatar = hit ? safeJsonParse_(String(hit.row[9] || ""), null) : null;
  if (!avatar || typeof avatar !== "object") avatar = {};
  var adjustments = teacherWalletFrom_(avatar);
  var current = resource === "coins"
    ? Number(avatar.starCoins) || 0
    : Number(avatar.vouchers && avatar.vouchers[resource]) || 0;
  if (delta < 0 && current + delta < 0) {
    return { status: "error", message: "可用餘額不足，無法扣除" };
  }
  adjustments[resource] += delta;
  advanceTeacherAvatarRevision_(avatar);
  avatar.teacherWallet = adjustments;
  if (resource === "coins") {
    avatar.starCoins = current + delta;
  } else {
    if (!avatar.vouchers || typeof avatar.vouchers !== "object") avatar.vouchers = {};
    avatar.vouchers[resource] = current + delta;
  }

  var ts = now_();
  if (hit) {
    sh.getRange(hit.rowNum, 8).setValue(ts);
    sh.getRange(hit.rowNum, 10).setValue(JSON.stringify(avatar));
  } else {
    var name = findSheetStudentName_(auth.targetSs, SHEET_TEACHER_ROSTER, className, seat)
      || findSheetStudentName_(auth.targetSs, SHEET_ROSTER, className, seat)
      || String(req.name || "").trim();
    sh.appendRow([studentKey, grade, className, seat, name, 0, 0, ts, "", JSON.stringify(avatar), "[]"]);
  }
  invalidateStudentLoginCache_((auth.teacher && auth.teacher.teacherId) || req.teacherId, studentKey);
  return { status: "ok", studentKey: studentKey, avatar: avatar, updatedAt: ts };
}

/* ---------- 雲端動態公告與任務派發 (Config 分頁) ---------- */
// 教師手動選擇節慶，舊資料與未支援的版本一律顯示原版。
var MAP_SEASONS = ["standard", "christmas", "lunarNewYear"];

function defaultConfigObj_() {
  return {
    announcement: "",
    targetIsland: "",
    taskLinkTitle: "",
    taskLinkUrl: "",
    mapSeason: "standard",
    unlockCitadel: "false"
  };
}

function getConfigData_(ss) {
  var cfg = defaultConfigObj_();
  var sh = (ss || masterSs_()).getSheetByName(SHEET_CONFIG);
  if (!sh || sh.getLastRow() <= 1) return cfg;
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var k = String(rows[i][0] || "").trim();
    var v = String(rows[i][1] || "").trim();
    if (k === "mapSeason" && MAP_SEASONS.indexOf(v) !== -1) cfg.mapSeason = v;
    if (k === "announcement" || k === "targetIsland" || k === "taskLinkTitle" || k === "taskLinkUrl" || k === "unlockCitadel") {
      cfg[k] = v;
    }
  }
  return cfg;
}

function saveConfig_(req) {
  var auth = authenticateTeacher_(req);
  if (!auth.ok) {
    return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  }
  var incoming = (req.config && typeof req.config === "object") ? req.config : {};
  if (incoming.mapSeason !== undefined && MAP_SEASONS.indexOf(incoming.mapSeason) === -1) {
    return { status: "error", message: "不支援此節慶布置" };
  }
  var prevCfg = getConfigData_(auth.targetSs);
  var rawUnlock = incoming.unlockCitadel !== undefined ? incoming.unlockCitadel : prevCfg.unlockCitadel;
  var unlockFlag = (rawUnlock === true || String(rawUnlock || "").trim().toLowerCase() === "true" || String(rawUnlock || "").trim() === "1") ? "true" : "false";
  var nextCfg = {
    announcement: String(incoming.announcement !== undefined ? incoming.announcement : prevCfg.announcement || "").trim(),
    targetIsland: String(incoming.targetIsland !== undefined ? incoming.targetIsland : prevCfg.targetIsland || "").trim(),
    taskLinkTitle: String(incoming.taskLinkTitle !== undefined ? incoming.taskLinkTitle : prevCfg.taskLinkTitle || "").trim(),
    taskLinkUrl: String(incoming.taskLinkUrl !== undefined ? incoming.taskLinkUrl : prevCfg.taskLinkUrl || "").trim(),
    mapSeason: incoming.mapSeason !== undefined ? incoming.mapSeason : prevCfg.mapSeason,
    unlockCitadel: unlockFlag
  };

  var sh = sheetOn_(auth.targetSs, SHEET_CONFIG, CONFIG_HEADER);
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).clearContent();
  }
  var rows = [
    ["announcement", nextCfg.announcement],
    ["targetIsland", nextCfg.targetIsland],
    ["taskLinkTitle", nextCfg.taskLinkTitle],
    ["taskLinkUrl", nextCfg.taskLinkUrl],
    ["unlockCitadel", nextCfg.unlockCitadel],
    ["mapSeason", nextCfg.mapSeason]
  ];
  sh.getRange(2, 1, rows.length, 2).setValues(rows);
  invalidatePublicBoot_();
  return { status: "ok", config: nextCfg };
}

/* ---------- 本校／教師獨立風雲榜 + 全國跨校總榜 ---------- */
function sortPublicLeaderboardBuckets_(out) {
  ["7", "8", "9"].forEach(function (g) {
    out[g].sort(function (a, b) {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      if (b.crownCount !== a.crownCount) return b.crownCount - a.crownCount;
      return (Number(a.seat) || 0) - (Number(b.seat) || 0);
    });
  });
  return out;
}

function getLeaderboardPublicData_(ss) {
  var out = { "7": [], "8": [], "9": [] };
  var sh = (ss || masterSs_()).getSheetByName(SHEET_LEADERBOARD);
  if (!sh || sh.getLastRow() <= 1) return out;
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var cls = String(r[2] || "").trim();
    if (!cls) continue;
    var g = parseGrade_(r[1], cls);
    if (!out[g]) out[g] = [];
    var avatarObj = safeJsonParse_(String(r[9] || ""), null);
    var publicLook = (avatarObj && avatarObj.look && typeof avatarObj.look === "object") ? avatarObj.look : null;
    var progressArr = safeJsonParse_(String(r[10] || "[]"), []);
    var citadelTokens = [];
    if (Array.isArray(progressArr)) {
      for (var p = 0; p < progressArr.length; p++) {
        var tok = String(progressArr[p] || "").trim().toLowerCase();
        if (tok.indexOf("dojo:") === 0 || tok.indexOf("capstone:") === 0 || tok === "citadel:unlocked") {
          if (citadelTokens.indexOf(tok) === -1) citadelTokens.push(tok);
        }
      }
    }
    if (avatarObj && Array.isArray(avatarObj.citadelTokens)) {
      for (var c = 0; c < avatarObj.citadelTokens.length; c++) {
        var ct = String(avatarObj.citadelTokens[c] || "").trim().toLowerCase();
        if (ct && citadelTokens.indexOf(ct) === -1) citadelTokens.push(ct);
      }
    }
    out[g].push({
      studentKey: String(r[0] || ""),
      grade: g,
      className: cls,
      seat: String(r[3] || "").trim(),
      maskedName: maskName_(r[4]),
      totalScore: Number(r[5]) || 0,
      crownCount: Number(r[6]) || 0,
      updatedAt: String(r[7] || ""),
      avatarLook: publicLook,
      citadelTokens: citadelTokens
    });
  }
  return sortPublicLeaderboardBuckets_(out);
}

function upsertGlobalLeaderboard_(entry) {
  if (!entry || !entry.studentKey || !entry.className) return;
  var masterSs = masterSs_();
  var gSh = sheetOn_(masterSs, SHEET_GLOBAL_LB, GLOBAL_LB_HEADER);
  var tid = String(entry.teacherId || "DEFAULT").trim();
  var globalKey = tid + "__" + entry.studentKey;
  var avatarLookJson = entry.avatarLook ? JSON.stringify(entry.avatarLook) : "";
  var score = Math.max(0, Math.round(Number(entry.totalScore) || 0));
  var crowns = Math.max(0, Math.round(Number(entry.crownCount) || 0));

  var rows = gSh.getDataRange().getValues();
  var hitRow = -1;
  var prevScore = 0;
  var prevCrowns = 0;
  var prevAvatarJson = "";
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || "").trim() === globalKey) {
      hitRow = i + 1;
      prevScore = Number(rows[i][7]) || 0;
      prevCrowns = Number(rows[i][8]) || 0;
      prevAvatarJson = String(rows[i][10] || "");
      break;
    }
  }

  var nextRow = [
    globalKey,
    tid,
    String(entry.schoolName || "").trim(),
    String(entry.grade || "7"),
    String(entry.className || "").trim(),
    String(entry.seat || "").trim(),
    String(entry.maskedName || "匿名"),
    Math.max(prevScore, score),
    Math.max(prevCrowns, crowns),
    String(entry.updatedAt || now_()),
    avatarLookJson || prevAvatarJson
  ];

  if (hitRow > 0) {
    gSh.getRange(hitRow, 1, 1, GLOBAL_LB_HEADER.length).setValues([nextRow]);
  } else {
    gSh.appendRow(nextRow);
  }
}

function getGlobalLeaderboardData_(masterSs) {
  var out = { "7": [], "8": [], "9": [] };
  var gSh = (masterSs || masterSs_()).getSheetByName(SHEET_GLOBAL_LB);
  if (!gSh || gSh.getLastRow() <= 1) return out;
  var rows = gSh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var cls = String(r[4] || "").trim();
    if (!cls) continue;
    var g = parseGrade_(r[3], cls);
    if (!out[g]) out[g] = [];
    var totalScore = Number(r[7]) || 0;
    var crownCount = Number(r[8]) || 0;
    if (totalScore <= 0 && crownCount <= 0) continue;
    var lookObj = safeJsonParse_(String(r[10] || ""), null);
    var globalKey = String(r[0] || "").trim();
    var parts = globalKey.split("__");
    var studentKey = parts.length > 1 ? parts.slice(1).join("__") : (g + "_" + cls + "_" + String(r[5] || "").trim());
    out[g].push({
      globalKey: globalKey,
      studentKey: studentKey,
      teacherId: String(r[1] || "").trim(),
      schoolName: "教師代碼 " + String(r[1] || "").trim(),
      grade: g,
      className: cls,
      seat: String(r[5] || "").trim(),
      maskedName: String(r[6] || "").trim() || "匿名",
      totalScore: totalScore,
      crownCount: crownCount,
      updatedAt: String(r[9] || ""),
      avatarLook: (lookObj && typeof lookObj === "object") ? lookObj : null
    });
  }
  sortPublicLeaderboardBuckets_(out);
  ["7", "8", "9"].forEach(function (g) {
    if (out[g].length > 50) out[g] = out[g].slice(0, 50);
  });
  return out;
}

function recordLeaderboardAndWrongLogs_(req) {
  var className = String(req.className || "").trim();
  var seat = String(req.seat || "").trim();
  var name = String(req.name || "").trim();
  if (!className || !seat || !name) {
    return { status: "error", message: "缺少班級、座號或姓名" };
  }

  var ctx = resolveStudentContext_(req);
  if (ctx.error) {
    return { status: "error", message: ctx.error };
  }
  var ss = ctx.targetSs;

  var grade = parseGrade_(req.grade, className);
  var studentKey = grade + "_" + className + "_" + seat;
  var totalScore = Math.max(0, Math.round(Number(req.totalScore) || 0));
  var crownCount = Math.max(0, Math.round(Number(req.crownCount) || 0));
  var incomingProgress = Array.isArray(req.completedProgress) ? req.completedProgress : [];
  var avatarObj = (req.avatar && typeof req.avatar === "object") ? req.avatar : null;
  var ts = now_();

  var lbSh = leaderboardSheetOn_(ss);
  var hit = findLeaderboardRowByKey_(lbSh, studentKey);
  var avatarConflict = false;
  if (avatarObj) {
    avatarObj = acceptAvatar_(avatarObj, hit ? safeJsonParse_(String(hit.row[9] || ""), null) : null);
    avatarConflict = !avatarObj;
  }
  if (Array.isArray(req.quizEvents) && req.quizEvents.length) quizHistory_(ss, className, seat, req.quizEvents);
  var incomingAvatar = avatarObj ? JSON.stringify(avatarObj) : "";
  var finalScore = totalScore;
  var finalCrowns = crownCount;
  var finalAvatarObj = avatarObj;

  if (hit) {
    var prevScore = Number(hit.row[5]) || 0;
    var prevCrowns = Number(hit.row[6]) || 0;
    var prevProgress = safeJsonParse_(String(hit.row[10] || "[]"), []);
    var mergedProgress = mergeProgress_(prevProgress, incomingProgress);
    finalScore = Math.max(prevScore, totalScore);
    finalCrowns = Math.max(prevCrowns, crownCount);
    lbSh.getRange(hit.rowNum, 5, 1, 4).setValues([[
      name,
      finalScore,
      finalCrowns,
      ts
    ]]);
    if (incomingAvatar) {
      lbSh.getRange(hit.rowNum, 10).setValue(incomingAvatar);
    } else {
      finalAvatarObj = safeJsonParse_(String(hit.row[9] || ""), null);
    }
    lbSh.getRange(hit.rowNum, 11).setValue(JSON.stringify(mergedProgress));
  } else {
    var cleanProgress = mergeProgress_([], incomingProgress);
    lbSh.appendRow([
      studentKey, grade, className, seat, name,
      totalScore, crownCount, ts, "", incomingAvatar, JSON.stringify(cleanProgress)
    ]);
  }

  var publicLook = (finalAvatarObj && finalAvatarObj.look && typeof finalAvatarObj.look === "object")
    ? finalAvatarObj.look
    : null;
  upsertGlobalLeaderboard_({
    teacherId: ctx.teacherId || "DEFAULT",
    schoolName: ctx.schoolName || "資訊課程島",
    studentKey: studentKey,
    grade: grade,
    className: className,
    seat: seat,
    maskedName: maskName_(name),
    totalScore: finalScore,
    crownCount: finalCrowns,
    updatedAt: ts,
    avatarLook: publicLook
  });

  // 記錄錯題索引鍵
  var attemptId = String(req.quizAttemptId || "");
  var attempts = sheetOn_(ss, "WrongAttempts", ["學生識別鍵", "作答編號"]);
  var alreadyRecorded = attemptId && attempts.getDataRange().getValues().some(function (r) { return String(r[0]) === studentKey && String(r[1]) === attemptId; });
  if (!alreadyRecorded && req.wrongQuestions && req.wrongQuestions.length > 0) {
    var wlSh = sheetOn_(ss, SHEET_WRONGLOGS, WRONGLOGS_HEADER);
    var unitId = String(req.unitId || "").trim();
    var diff = String(req.difficulty || "").trim();
    var toAppend = [];
    for (var w = 0; w < req.wrongQuestions.length; w++) {
      var qKey = String(req.wrongQuestions[w] || "").trim();
      if (!qKey) continue;
      toAppend.push([ts, grade, className, seat, name, unitId, diff, qKey]);
    }
    if (toAppend.length > 0) {
      wlSh.getRange(wlSh.getLastRow() + 1, 1, toAppend.length, WRONGLOGS_HEADER.length).setValues(toAppend);
      if (attemptId) attempts.appendRow([studentKey, attemptId]);
    }
  }

  invalidatePublicLeaderboard_();
  invalidateStudentLoginCache_(ctx.teacherId, studentKey);
  // Save quiz history, scores and progress even when the avatar snapshot is stale.
  return avatarConflict ? { status: "ok", avatarConflict: true, message: avatarConflict_().message } : { status: "ok" };
}

/* ---------- 登入:更新名冊 ---------- */
function login_(who, targetSs) {
  var ss = targetSs || masterSs_();
  var sh = sheetOn_(ss, SHEET_ROSTER, ROSTER_HEADER);
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === who.cls && Number(rows[i][1]) === who.seat) {
      if (String(rows[i][2]) !== who.name) sh.getRange(i + 1, 3).setValue(who.name);
      sh.getRange(i + 1, 5).setValue(now_());
      return { ok: true, status: "returning" };
    }
  }
  sh.appendRow([who.cls, who.seat, who.name, now_(), now_()]);
  return { ok: true, status: "new" };
}

/* ---------- 寫入成績:全部紀錄 + 該班級分頁 ---------- */
function submit_(who, ev, targetSs) {
  if (!ev || !ev.eid || !/^(quiz|worksheet)$/.test(String(ev.type))) return { ok: false, error: "紀錄格式不正確" };
  var ss = targetSs || masterSs_();
  var log = sheetOn_(ss, SHEET_LOG, LOG_HEADER);

  if (log.getLastRow() > 1) {
    var hit = log.getRange(2, 2, log.getLastRow() - 1, 1).createTextFinder(String(ev.eid)).matchEntireCell(true).findNext();
    if (hit) return { ok: true, duplicate: true };
  }

  var detail = JSON.stringify(ev.detail || {});
  if (detail.length > 45000) detail = detail.slice(0, 45000);
  var t = now_();
  var common = [
    String(ev.island || ""), String(ev.unit || ""), String(ev.unitName || "").slice(0, 100),
    num_(ev.grade), num_(ev.term), num_(ev.score), num_(ev.correct), num_(ev.total), num_(ev.sec)
  ];

  var diff = String(ev.difficulty || "");
  log.appendRow([t, String(ev.eid), who.cls, who.seat, who.name, ev.type].concat(common).concat([detail, diff]));
  sheetOn_(ss, "班級" + who.cls, CLASS_HEADER)
    .appendRow([t, who.cls, who.seat, who.name, ev.type].concat(common).concat([detail, diff]));
  return { ok: true };
}
