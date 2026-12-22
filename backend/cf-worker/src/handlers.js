import {
  MAP_SEASONS,
  acceptAvatar,
  advanceTeacherAvatarRevision,
  avatarConflict,
  defaultConfigObj,
  extractCitadelTokens,
  formatTaipeiNow,
  hashPassword,
  hashStudentPin,
  maskName,
  mergeProgress,
  normalizeNameCmp,
  normalizeRosterClass,
  parseGrade,
  safeJsonParse,
  sortPublicLeaderboardBuckets,
  teacherWalletFrom,
  validateWho,
  verifyPassword,
  verifyStudentPin
} from "./utils.js";

const DEFAULT_TEACHER_ID = "DEFAULT";
const TEACHER_SESSION_TTL_MS = 4 * 60 * 60 * 1000;

function dbTeacherId(teacherId) {
  return String(teacherId || "").trim() || DEFAULT_TEACHER_ID;
}

function mapTeacherRow(row) {
  if (!row) return null;
  return {
    teacherId: String(row.teacher_id || "").trim(),
    schoolName: String(row.school_name || "").trim(),
    teacherName: String(row.teacher_name || "").trim(),
    account: String(row.account || "").trim(),
    passwordHash: String(row.password_hash || "").trim(),
    createdAt: String(row.created_at || "").trim()
  };
}

function publicTeacher(teacher) {
  if (!teacher) return null;
  return {
    teacherId: teacher.teacherId,
    schoolName: teacher.schoolName,
    teacherName: teacher.teacherName,
    account: teacher.account
  };
}

async function findTeacherById(db, teacherId) {
  const target = String(teacherId || "").trim();
  if (!target) return null;
  const row = await db.prepare(
    "SELECT teacher_id, school_name, teacher_name, account, password_hash, created_at FROM teachers WHERE teacher_id = ?"
  ).bind(target).first();
  return mapTeacherRow(row);
}

async function findTeacherByAccount(db, account) {
  const target = String(account || "").trim();
  if (!target) return null;
  const row = await db.prepare(
    "SELECT teacher_id, school_name, teacher_name, account, password_hash, created_at FROM teachers WHERE account = ? COLLATE NOCASE"
  ).bind(target).first();
  return mapTeacherRow(row);
}

async function listPublicTeachers(db) {
  const { results } = await db.prepare(
    "SELECT teacher_id FROM teachers ORDER BY teacher_id ASC"
  ).all();
  return (results || []).map((r) => ({ teacherId: String(r.teacher_id || "").trim() })).filter((t) => t.teacherId);
}

async function generateNextTeacherId(db) {
  const { results } = await db.prepare("SELECT teacher_id FROM teachers").all();
  let maxNum = 1000;
  for (const row of results || []) {
    const m = /^T(\d+)$/i.exec(String(row.teacher_id || "").trim());
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return "T" + (maxNum + 1);
}

async function getConfigData(db, teacherId) {
  const tid = dbTeacherId(teacherId);
  const row = await db.prepare(
    "SELECT announcement, target_island, task_link_title, task_link_url, map_season, unlock_citadel FROM teacher_configs WHERE teacher_id = ?"
  ).bind(tid).first();
  const cfg = defaultConfigObj();
  if (!row) return cfg;
  cfg.announcement = String(row.announcement || "");
  cfg.targetIsland = String(row.target_island || "");
  cfg.taskLinkTitle = String(row.task_link_title || "");
  cfg.taskLinkUrl = String(row.task_link_url || "");
  cfg.mapSeason = MAP_SEASONS.includes(row.map_season) ? row.map_season : "standard";
  cfg.unlockCitadel = String(row.unlock_citadel || "false") === "true" ? "true" : "false";
  return cfg;
}

async function readRosterList(db, teacherId) {
  const tid = dbTeacherId(teacherId);
  const { results } = await db.prepare(
    "SELECT class_name, seat, name FROM rosters WHERE teacher_id = ? ORDER BY class_name ASC, seat ASC"
  ).bind(tid).all();
  return (results || []).map((r) => {
    const cls = String(r.class_name || "").trim();
    const name = String(r.name || "").trim();
    return {
      grade: parseGrade("", cls),
      className: cls,
      seat: String(r.seat),
      name,
      realName: name
    };
  });
}

async function findOfficialRosterName(db, teacherId, className, seatNum) {
  const tid = dbTeacherId(teacherId);
  const row = await db.prepare(
    "SELECT name FROM rosters WHERE teacher_id = ? AND class_name = ? AND seat = ?"
  ).bind(tid, className, seatNum).first();
  return row ? String(row.name || "").trim() : "";
}

async function readQuizHistory(db, teacherId, className, seatNum) {
  const tid = dbTeacherId(teacherId);
  const { results } = await db.prepare(
    "SELECT event_json FROM quiz_history WHERE teacher_id = ? AND class_name = ? AND seat = ? ORDER BY rowid ASC"
  ).bind(tid, String(className), Number(seatNum)).all();
  const out = [];
  for (const r of results || []) {
    const ev = safeJsonParse(String(r.event_json || ""), null);
    if (ev) out.push(ev);
  }
  return out;
}

async function readWrongLogs(db, teacherId) {
  const tid = dbTeacherId(teacherId);
  const { results } = await db.prepare(
    "SELECT timestamp, grade, class_name, seat, name, unit_id, difficulty, question_key FROM wrong_logs WHERE teacher_id = ? ORDER BY id ASC"
  ).bind(tid).all();
  return (results || []).map((w) => ({
    timestamp: String(w.timestamp || ""),
    grade: String(w.grade || ""),
    className: String(w.class_name || "").trim(),
    seat: String(w.seat || "").trim(),
    name: String(w.name || "").trim(),
    unitId: String(w.unit_id || "").trim(),
    difficulty: String(w.difficulty || "").trim(),
    questionKey: String(w.question_key || "").trim()
  })).filter((w) => w.questionKey);
}

async function getLeaderboardPublicData(db, teacherId) {
  const out = { "7": [], "8": [], "9": [] };
  const tid = dbTeacherId(teacherId);
  const { results } = await db.prepare(
    "SELECT student_key, grade, class_name, seat, name, total_score, crown_count, updated_at, avatar_json, progress_json FROM students WHERE teacher_id = ?"
  ).bind(tid).all();
  for (const r of results || []) {
    const cls = String(r.class_name || "").trim();
    if (!cls) continue;
    const g = parseGrade(r.grade, cls);
    if (!out[g]) out[g] = [];
    const avatarObj = safeJsonParse(String(r.avatar_json || ""), null);
    const publicLook = (avatarObj && avatarObj.look && typeof avatarObj.look === "object") ? avatarObj.look : null;
    const progressArr = safeJsonParse(String(r.progress_json || "[]"), []);
    out[g].push({
      studentKey: String(r.student_key || ""),
      grade: g,
      className: cls,
      seat: String(r.seat || "").trim(),
      maskedName: maskName(r.name),
      totalScore: Number(r.total_score) || 0,
      crownCount: Number(r.crown_count) || 0,
      updatedAt: String(r.updated_at || ""),
      avatarLook: publicLook,
      citadelTokens: extractCitadelTokens(avatarObj, progressArr)
    });
  }
  return sortPublicLeaderboardBuckets(out);
}

async function getGlobalLeaderboardData(db) {
  const out = { "7": [], "8": [], "9": [] };
  for (const g of ["7", "8", "9"]) {
    const { results } = await db.prepare(
      `SELECT teacher_id, student_key, grade, class_name, seat, name, total_score, crown_count, updated_at, avatar_json
       FROM students
       WHERE grade = ? AND (total_score > 0 OR crown_count > 0)
       ORDER BY total_score DESC, crown_count DESC, seat ASC
       LIMIT 50`
    ).bind(g).all();
    out[g] = (results || []).map((r) => {
      const tid = String(r.teacher_id || "").trim();
      const sKey = String(r.student_key || "").trim();
      const avatarObj = safeJsonParse(String(r.avatar_json || ""), null);
      const lookObj = (avatarObj && avatarObj.look && typeof avatarObj.look === "object") ? avatarObj.look : null;
      return {
        globalKey: `${tid}__${sKey}`,
        studentKey: sKey,
        teacherId: tid,
        schoolName: "教師代碼 " + tid,
        grade: g,
        className: String(r.class_name || "").trim(),
        seat: String(r.seat || "").trim(),
        maskedName: maskName(r.name),
        totalScore: Number(r.total_score) || 0,
        crownCount: Number(r.crown_count) || 0,
        updatedAt: String(r.updated_at || ""),
        avatarLook: lookObj
      };
    });
  }
  return out;
}

export async function handleGet(url, db) {
  const mode = String(url.searchParams.get("mode") || "").trim().toLowerCase();
  const teacherId = String(url.searchParams.get("teacherId") || url.searchParams.get("t") || "").trim();

  const teachersList = await listPublicTeachers(db);
  const found = teacherId ? await findTeacherById(db, teacherId) : null;
  const currentTeacher = found ? { teacherId: found.teacherId } : null;

  let config = null;
  if (mode !== "boot") {
    config = (!teacherId || found) ? await getConfigData(db, teacherId) : defaultConfigObj();
  }
  if (mode === "init" || mode === "boot") {
    const result = { status: "ok", mode, teachersList, currentTeacher };
    if (mode === "init") result.config = config;
    return result;
  }

  const data = (!teacherId || found)
    ? await getLeaderboardPublicData(db, teacherId)
    : { "7": [], "8": [], "9": [] };
  const globalData = await getGlobalLeaderboardData(db);
  return {
    status: "ok",
    data,
    globalData,
    teachersList,
    currentTeacher,
    config
  };
}

async function resolveStudentContext(req, db) {
  const teacherId = String((req && req.teacherId) || "").trim();
  if (!teacherId) {
    return { teacherId: "", dbTeacherId: DEFAULT_TEACHER_ID, schoolName: "", teacherName: "" };
  }
  const teacher = await findTeacherById(db, teacherId);
  if (!teacher) {
    return { error: `找不到指定的教師或學校代碼（${teacherId}），請重新選擇所屬學校與老師` };
  }
  return {
    teacherId: teacher.teacherId,
    dbTeacherId: teacher.teacherId,
    schoolName: teacher.schoolName,
    teacherName: teacher.teacherName
  };
}

async function issueTeacherSession(teacher, db) {
  const token = crypto.randomUUID();
  const expiresAt = Date.now() + TEACHER_SESSION_TTL_MS;
  const tokenHash = await hashPassword(token);
  await db.batch([
    db.prepare("DELETE FROM teacher_sessions WHERE expires_at <= ?").bind(Date.now()),
    db.prepare("INSERT INTO teacher_sessions (token_hash, teacher_id, expires_at) VALUES (?, ?, ?)").bind(tokenHash, teacher.teacherId, expiresAt)
  ]);
  return { sessionToken: token, expiresAt };
}

async function authenticateTeacherSession(req, db) {
  const rawToken = String(req.sessionToken || "").trim();
  if (!rawToken) return { ok: false, message: "教師登入已失效，請重新登入" };
  const tokenHash = await hashPassword(rawToken);
  const row = await db.prepare(
    "SELECT teacher_id, expires_at FROM teacher_sessions WHERE token_hash = ?"
  ).bind(tokenHash).first();
  if (!row || Number(row.expires_at) <= Date.now()) {
    return { ok: false, message: "教師登入已失效，請重新登入" };
  }
  const sessTid = String(row.teacher_id || "").trim();
  if (req.teacherId && String(req.teacherId).trim() !== sessTid) {
    return { ok: false, message: "教師憑證不符" };
  }
  const teacher = await findTeacherById(db, sessTid);
  if (!teacher) return { ok: false, message: "教師登入已失效，請重新登入" };
  return { ok: true, teacher: publicTeacher(teacher) };
}

async function authenticateTeacher(req, db, allowPassword = false) {
  if (req && req.sessionToken) return authenticateTeacherSession(req, db);
  if (allowPassword !== true) return { ok: false, message: "請重新登入教師帳號" };
  const teacherId = String((req && req.teacherId) || "").trim();
  const account = String((req && req.account) || "").trim();
  const password = String((req && req.password) || "").trim();
  if (!teacherId && !account) return { ok: false, message: "請使用已註冊的教師帳號登入" };
  const teacher = teacherId ? await findTeacherById(db, teacherId) : await findTeacherByAccount(db, account);
  if (!teacher) return { ok: false, message: "找不到此教師帳號，請重新登入" };
  if (!(await verifyPassword(password, teacher.passwordHash))) {
    return { ok: false, message: "教師密碼錯誤，請重新輸入" };
  }
  return { ok: true, teacher: publicTeacher(teacher) };
}

async function buildTeacherDashboardPayload(db, teacherPublic, includeWrongLogs) {
  const tid = teacherPublic ? teacherPublic.teacherId : DEFAULT_TEACHER_ID;
  const roster = await readRosterList(db, tid);
  const { results } = await db.prepare(
    "SELECT student_key, grade, class_name, seat, name, total_score, crown_count, updated_at, pin_hash, avatar_json, progress_json FROM students WHERE teacher_id = ? ORDER BY class_name ASC, seat ASC"
  ).bind(tid).all();

  const students = (results || []).map((row) => {
    const cls = String(row.class_name || "").trim();
    const avatarObj = safeJsonParse(String(row.avatar_json || ""), null);
    const progressArr = safeJsonParse(String(row.progress_json || "[]"), []);
    return {
      studentKey: String(row.student_key || ""),
      grade: parseGrade(row.grade, cls),
      className: cls,
      seat: String(row.seat || "").trim(),
      name: String(row.name || "").trim(),
      totalScore: Number(row.total_score) || 0,
      crownCount: Number(row.crown_count) || 0,
      updatedAt: String(row.updated_at || ""),
      hasPin: Boolean(String(row.pin_hash || "").trim()),
      avatar: avatarObj,
      completedProgress: Array.isArray(progressArr) ? progressArr : []
    };
  }).filter((s) => s.className);

  const dashboard = {
    status: "ok",
    teacher: teacherPublic || null,
    roster,
    students,
    supportedMapSeasons: MAP_SEASONS.slice(),
    config: await getConfigData(db, tid)
  };
  if (includeWrongLogs === false) dashboard.wrongLogsDeferred = true;
  else dashboard.wrongLogs = await readWrongLogs(db, tid);
  return dashboard;
}

async function registerTeacher(req, db) {
  const schoolName = String(req.schoolName || "").trim();
  const teacherName = String(req.teacherName || "").trim();
  const account = String(req.account || "").trim();
  const password = String(req.password || "").trim();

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
  if (await findTeacherByAccount(db, account)) {
    return { status: "error", message: "此登入帳號已被註冊，請改用「教師登入」或更換其他帳號" };
  }

  const teacherId = await generateNextTeacherId(db);
  const passwordHash = await hashPassword(password);
  const ts = formatTaipeiNow();
  await db.batch([
    db.prepare(
      "INSERT INTO teachers (teacher_id, school_name, teacher_name, account, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(teacherId, schoolName, teacherName, account, passwordHash, ts),
    db.prepare(
      "INSERT OR IGNORE INTO teacher_configs (teacher_id, updated_at) VALUES (?, ?)"
    ).bind(teacherId, ts)
  ]);

  const teacherPublic = { teacherId, schoolName, teacherName, account };
  const payload = await buildTeacherDashboardPayload(db, teacherPublic, req.includeWrongLogs);
  payload.isNewTeacher = true;
  payload.session = await issueTeacherSession(teacherPublic, db);
  return payload;
}

async function teacherLogin(req, db) {
  const account = String(req.account || "").trim();
  const password = String(req.password || "").trim();
  if (!account) return { status: "unauthorized", message: "請輸入教師帳號" };
  if (!password) return { status: "unauthorized", message: "請輸入密碼" };
  const auth = await authenticateTeacher({ account, password }, db, true);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "帳號或密碼錯誤" };
  const payload = await buildTeacherDashboardPayload(db, auth.teacher, req.includeWrongLogs);
  payload.session = await issueTeacherSession(auth.teacher, db);
  return payload;
}

async function teacherLogout(req, db) {
  const auth = await authenticateTeacher(req, db);
  if (!auth.ok) return { status: "unauthorized" };
  const digest = await hashPassword(String(req.sessionToken || "").trim());
  await db.prepare("DELETE FROM teacher_sessions WHERE token_hash = ?").bind(digest).run();
  return { status: "ok" };
}

async function teacherDashboard(req, db) {
  const auth = await authenticateTeacher(req, db);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  if (req.section === "wrongLogs") {
    return { status: "ok", wrongLogs: await readWrongLogs(db, auth.teacher.teacherId) };
  }
  return buildTeacherDashboardPayload(db, auth.teacher, req.includeWrongLogs);
}

async function saveRoster(req, db) {
  const auth = await authenticateTeacher(req, db);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  const mode = String(req.mode || "merge").trim().toLowerCase() === "overwrite" ? "overwrite" : "merge";
  const entries = Array.isArray(req.rosterList)
    ? req.rosterList
    : (Array.isArray(req.entries) ? req.entries : []);
  if (entries.length === 0) {
    return { status: "error", message: "請提供至少一筆有效的班級名冊資料" };
  }

  const map = new Map();
  for (const item of entries) {
    if (!item || typeof item !== "object") continue;
    const cls = normalizeRosterClass(item.grade, item.className || item.cls);
    const seat = Number(String(item.seat || "").replace(/號/g, "").trim());
    const rawName = item.realName !== undefined ? item.realName : item.name;
    const name = String(rawName || "").trim();
    if (!cls || !(seat >= 1 && seat <= 60) || seat % 1 !== 0 || !name) continue;
    map.set(`${cls}__${seat}`, { className: cls, seat, name: name.slice(0, 20) });
  }
  if (map.size === 0) {
    return { status: "error", message: "沒有可寫入的有效名冊資料（請確認班級、座號 1~60 與姓名格式）" };
  }

  const tid = auth.teacher.teacherId;
  const stmts = [];
  if (mode === "overwrite") {
    stmts.push(db.prepare("DELETE FROM rosters WHERE teacher_id = ?").bind(tid));
  }
  for (const entry of map.values()) {
    stmts.push(
      db.prepare(
        `INSERT INTO rosters (teacher_id, class_name, seat, name) VALUES (?, ?, ?, ?)
         ON CONFLICT (teacher_id, class_name, seat) DO UPDATE SET name = excluded.name`
      ).bind(tid, entry.className, entry.seat, entry.name)
    );
  }
  await db.batch(stmts);
  const rosterOut = await readRosterList(db, tid);
  return { status: "ok", mode, count: rosterOut.length, roster: rosterOut };
}

async function precreateStudentAccounts(req, db) {
  const auth = await authenticateTeacher(req, db);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  const defaultPinMode = String(req.defaultPinMode || "class_seat").trim() === "custom" ? "custom" : "class_seat";
  const customPin = String(req.customPin || "").trim();
  if (defaultPinMode === "custom" && (customPin.length < 4 || customPin.length > 6)) {
    return { status: "error", message: "請輸入 4~6 碼自訂初始驗證碼" };
  }
  const targetClass = String(req.targetClass || "").trim();
  const tid = auth.teacher.teacherId;

  const roster = await readRosterList(db, tid);
  const targets = roster.filter((r) => !targetClass || r.className === targetClass);
  if (!targets.length) {
    return {
      status: "error",
      message: targetClass ? `找不到 ${targetClass} 班的名冊資料` : "尚未匯入班級名冊，請先上傳名冊後再預建帳號"
    };
  }

  const { results: existingRows } = await db.prepare(
    "SELECT student_key, pin_hash, student_token FROM students WHERE teacher_id = ?"
  ).bind(tid).all();
  const existingMap = new Map();
  for (const r of existingRows || []) existingMap.set(String(r.student_key), r);

  const ts = formatTaipeiNow();
  const stmts = [];
  let createdCount = 0;
  let updatedPinCount = 0;
  let skippedExistingCount = 0;

  for (const item of targets) {
    const seatNum = Number(item.seat);
    const grade = parseGrade("", item.className);
    const studentKey = `${grade}_${item.className}_${seatNum}`;
    const pin = defaultPinMode === "custom"
      ? customPin
      : `${item.className}${seatNum < 10 ? "0" + seatNum : String(seatNum)}`;
    const existing = existingMap.get(studentKey);
    if (existing) {
      const hasPin = Boolean(String(existing.pin_hash || "").trim());
      const token = String(existing.student_token || "").trim() || crypto.randomUUID();
      if (hasPin) {
        skippedExistingCount++;
        if (!existing.student_token) {
          stmts.push(db.prepare("UPDATE students SET student_token = ? WHERE teacher_id = ? AND student_key = ?").bind(token, tid, studentKey));
        }
      } else {
        const pinHash = await hashStudentPin(pin);
        stmts.push(db.prepare(
          "UPDATE students SET name = ?, pin_hash = ?, student_token = ?, updated_at = ? WHERE teacher_id = ? AND student_key = ?"
        ).bind(item.name, pinHash, token, ts, tid, studentKey));
        updatedPinCount++;
      }
    } else {
      const pinHash = await hashStudentPin(pin);
      const token = crypto.randomUUID();
      stmts.push(db.prepare(
        `INSERT INTO students (teacher_id, student_key, grade, class_name, seat, name, total_score, crown_count, pin_hash, student_token, avatar_json, progress_json, first_login_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, '', '[]', ?, ?)`
      ).bind(tid, studentKey, grade, item.className, seatNum, item.name, pinHash, token, ts, ts));
      createdCount++;
    }
  }
  if (stmts.length > 0) await db.batch(stmts);
  const warmedRow = await db.prepare(
    "SELECT COUNT(*) AS cnt FROM students WHERE teacher_id = ? AND pin_hash LIKE 'pin-sha256:%' AND student_token != ''"
  ).bind(tid).first();
  return {
    status: "ok",
    defaultPinMode,
    createdCount,
    updatedPinCount,
    skippedExistingCount,
    warmedCount: Number(warmedRow && warmedRow.cnt) || 0,
    rosterCount: roster.length
  };
}

async function warmLoginCache(req, db) {
  const auth = await authenticateTeacher(req, db);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  const tid = auth.teacher.teacherId;
  const stRow = await db.prepare(
    "SELECT COUNT(*) AS cnt FROM students WHERE teacher_id = ? AND pin_hash LIKE 'pin-sha256:%' AND student_token != ''"
  ).bind(tid).first();
  const rRow = await db.prepare(
    "SELECT COUNT(*) AS cnt FROM rosters WHERE teacher_id = ?"
  ).bind(tid).first();
  return {
    status: "ok",
    warmedCount: Number(stRow && stRow.cnt) || 0,
    rosterCount: Number(rRow && rRow.cnt) || 0,
    ttlSeconds: 21600
  };
}

async function resetStudentPin(req, db) {
  const auth = await authenticateTeacher(req, db);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  const className = String(req.className || "").trim();
  const seat = String(req.seat || "").trim();
  const grade = parseGrade(req.grade, className);
  const studentKey = String(req.studentKey || `${grade}_${className}_${seat}`).trim();
  if (!studentKey) return { status: "error", message: "缺少學生識別鍵" };

  const tid = auth.teacher.teacherId;
  const existing = await db.prepare(
    "SELECT student_key FROM students WHERE teacher_id = ? AND student_key = ?"
  ).bind(tid, studentKey).first();
  if (!existing) return { status: "ok", cleared: false, message: "該生尚無雲端登入紀錄" };

  await db.prepare(
    "UPDATE students SET pin_hash = '', student_token = '' WHERE teacher_id = ? AND student_key = ?"
  ).bind(tid, studentKey).run();
  return { status: "ok", cleared: true, studentKey };
}

async function unlockStudentAvatar(req, db) {
  const auth = await authenticateTeacher(req, db);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  const className = String(req.className || "").trim();
  const seat = String(req.seat || "").trim();
  const grade = parseGrade(req.grade, className);
  const studentKey = String(req.studentKey || `${grade}_${className}_${seat}`).trim();
  if (!studentKey) return { status: "error", message: "缺少學生識別鍵" };

  const tid = auth.teacher.teacherId;
  const hit = await db.prepare(
    "SELECT avatar_json FROM students WHERE teacher_id = ? AND student_key = ?"
  ).bind(tid, studentKey).first();
  if (!hit) return { status: "ok", unlocked: false, message: "該生尚無雲端角色資料" };

  let avatarObj = safeJsonParse(String(hit.avatar_json || ""), null);
  if (!avatarObj || typeof avatarObj !== "object") avatarObj = {};
  avatarObj.reselectAllowed = true;
  advanceTeacherAvatarRevision(avatarObj);
  avatarObj.syncVersion = Math.max(Date.now(), (Number(avatarObj.syncVersion) || 0) + 1);
  await db.prepare(
    "UPDATE students SET avatar_json = ? WHERE teacher_id = ? AND student_key = ?"
  ).bind(JSON.stringify(avatarObj), tid, studentKey).run();
  return { status: "ok", unlocked: true, studentKey, avatar: avatarObj };
}

async function deleteStudentData(req, db) {
  const auth = await authenticateTeacher(req, db);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "密碼錯誤" };

  const className = String(req.className || "").trim();
  const seatRaw = String(req.seat || "").trim();
  const seatNum = Number(seatRaw);
  const grade = parseGrade(req.grade, className);
  const studentKey = String(req.studentKey || `${grade}_${className}_${seatRaw}`).trim();
  if (!/^[789]\d{2}$/.test(className) || !Number.isInteger(seatNum) || seatNum < 1 || seatNum > 60 || studentKey !== `${grade}_${className}_${seatNum}`) {
    return { status: "error", message: "缺少學生識別鍵" };
  }

  const tid = auth.teacher.teacherId;
  const res = await db.batch([
    db.prepare("DELETE FROM wrong_attempts WHERE teacher_id = ? AND student_key = ?").bind(tid, studentKey),
    db.prepare("DELETE FROM students WHERE teacher_id = ? AND (student_key = ? OR (class_name = ? AND seat = ?))").bind(tid, studentKey, className, seatNum),
    db.prepare("DELETE FROM wrong_logs WHERE teacher_id = ? AND class_name = ? AND seat = ?").bind(tid, className, seatNum),
    db.prepare("DELETE FROM quiz_history WHERE teacher_id = ? AND class_name = ? AND seat = ?").bind(tid, className, seatNum),
    db.prepare("DELETE FROM activity_logs WHERE teacher_id = ? AND class_name = ? AND seat = ?").bind(tid, className, seatNum)
  ]);

  const lbRemoved = Number(res[1]?.meta?.changes) || 0;
  const wlRemoved = Number(res[2]?.meta?.changes) || 0;
  const logRemoved = Number(res[4]?.meta?.changes) || 0;
  return {
    status: "ok",
    deleted: (lbRemoved + wlRemoved + logRemoved) > 0,
    studentKey,
    deletedCounts: {
      leaderboard: lbRemoved,
      globalLeaderboard: lbRemoved,
      wrongLogs: wlRemoved,
      rosterLogs: lbRemoved,
      logs: logRemoved,
      classLogs: logRemoved
    }
  };
}

async function adjustStudentWallet(req, db) {
  const auth = await authenticateTeacher(req, db);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "密碼錯誤" };

  const className = String(req.className || "").trim();
  const seat = Number(req.seat);
  const grade = parseGrade(req.grade, className);
  const studentKey = `${grade}_${className}_${seat}`;
  const resource = String(req.resource || "").trim();
  const delta = Number(req.delta);
  if (!className || !Number.isInteger(seat) || seat < 1 || seat > 60 ||
      (req.studentKey && String(req.studentKey) !== studentKey) ||
      !["coins", "easy", "medium", "hard"].includes(resource) ||
      (resource === "coins" ? Math.abs(delta) !== 50 : Math.abs(delta) !== 1)) {
    return { status: "error", message: "學生或獎勵調整資料無效" };
  }

  const tid = auth.teacher.teacherId;
  const hit = await db.prepare(
    "SELECT avatar_json FROM students WHERE teacher_id = ? AND student_key = ?"
  ).bind(tid, studentKey).first();
  let avatar = hit ? safeJsonParse(String(hit.avatar_json || ""), null) : null;
  if (!avatar || typeof avatar !== "object") avatar = {};
  const adjustments = teacherWalletFrom(avatar);
  const current = resource === "coins"
    ? Number(avatar.starCoins) || 0
    : Number(avatar.vouchers && avatar.vouchers[resource]) || 0;
  if (delta < 0 && current + delta < 0) {
    return { status: "error", message: "可用餘額不足，無法扣除" };
  }
  adjustments[resource] += delta;
  advanceTeacherAvatarRevision(avatar);
  avatar.teacherWallet = adjustments;
  if (resource === "coins") {
    avatar.starCoins = current + delta;
  } else {
    if (!avatar.vouchers || typeof avatar.vouchers !== "object") avatar.vouchers = {};
    avatar.vouchers[resource] = current + delta;
  }

  const ts = formatTaipeiNow();
  if (hit) {
    await db.prepare(
      "UPDATE students SET updated_at = ?, avatar_json = ? WHERE teacher_id = ? AND student_key = ?"
    ).bind(ts, JSON.stringify(avatar), tid, studentKey).run();
  } else {
    const name = (await findOfficialRosterName(db, tid, className, seat)) || String(req.name || "").trim();
    await db.prepare(
      `INSERT INTO students (teacher_id, student_key, grade, class_name, seat, name, total_score, crown_count, pin_hash, student_token, avatar_json, progress_json, first_login_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0, '', '', ?, '[]', ?, ?)`
    ).bind(tid, studentKey, grade, className, seat, name, JSON.stringify(avatar), ts, ts).run();
  }
  return { status: "ok", studentKey, avatar, updatedAt: ts };
}

async function saveConfig(req, db) {
  const auth = await authenticateTeacher(req, db);
  if (!auth.ok) return { status: "unauthorized", message: auth.message || "密碼錯誤" };
  const incoming = (req.config && typeof req.config === "object") ? req.config : {};
  if (incoming.mapSeason !== undefined && !MAP_SEASONS.includes(incoming.mapSeason)) {
    return { status: "error", message: "不支援此節慶布置" };
  }
  const tid = auth.teacher.teacherId;
  const prevCfg = await getConfigData(db, tid);
  const rawUnlock = incoming.unlockCitadel !== undefined ? incoming.unlockCitadel : prevCfg.unlockCitadel;
  const unlockFlag = (rawUnlock === true || String(rawUnlock || "").trim().toLowerCase() === "true" || String(rawUnlock || "").trim() === "1") ? "true" : "false";
  const nextCfg = {
    announcement: String(incoming.announcement !== undefined ? incoming.announcement : prevCfg.announcement || "").trim(),
    targetIsland: String(incoming.targetIsland !== undefined ? incoming.targetIsland : prevCfg.targetIsland || "").trim(),
    taskLinkTitle: String(incoming.taskLinkTitle !== undefined ? incoming.taskLinkTitle : prevCfg.taskLinkTitle || "").trim(),
    taskLinkUrl: String(incoming.taskLinkUrl !== undefined ? incoming.taskLinkUrl : prevCfg.taskLinkUrl || "").trim(),
    mapSeason: incoming.mapSeason !== undefined ? incoming.mapSeason : prevCfg.mapSeason,
    unlockCitadel: unlockFlag
  };
  await db.prepare(
    `INSERT INTO teacher_configs (teacher_id, announcement, target_island, task_link_title, task_link_url, map_season, unlock_citadel, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (teacher_id) DO UPDATE SET
       announcement = excluded.announcement,
       target_island = excluded.target_island,
       task_link_title = excluded.task_link_title,
       task_link_url = excluded.task_link_url,
       map_season = excluded.map_season,
       unlock_citadel = excluded.unlock_citadel,
       updated_at = excluded.updated_at`
  ).bind(
    tid,
    nextCfg.announcement,
    nextCfg.targetIsland,
    nextCfg.taskLinkTitle,
    nextCfg.taskLinkUrl,
    nextCfg.mapSeason,
    nextCfg.unlockCitadel,
    formatTaipeiNow()
  ).run();
  return { status: "ok", config: nextCfg };
}

async function authorizeStudentWrite(req, db) {
  const ctx = await resolveStudentContext(req, db);
  if (ctx.error) return { status: "error", message: ctx.error };
  const cls = String(req.className || req.cls || "").trim();
  const key = `${parseGrade(req.grade, cls)}_${cls}_${Number(req.seat)}`;
  const row = await db.prepare(
    "SELECT student_token FROM students WHERE teacher_id = ? AND student_key = ?"
  ).bind(ctx.dbTeacherId, key).first();
  const token = row ? String(row.student_token || "") : "";
  if (!token || !req.studentToken || String(req.studentToken) !== token) {
    return { ok: false, status: "student_session_expired", message: "學生資料已重設或登入已失效，請重新登入" };
  }
  return null;
}

async function studentLogin(req, db) {
  const className = String(req.className || req.cls || "").trim();
  const seatNum = Number(req.seat);
  const seat = String(seatNum || req.seat || "").trim();
  const name = String(req.name || "").trim();
  const pinCode = String(req.pinCode || "").trim();
  const isConfirmSetup = !!req.isConfirmSetup;

  if (!/^[789]\d{2}$/.test(className)) return { status: "error", message: "班級格式不正確" };
  if (!(seatNum >= 1 && seatNum <= 60) || seatNum % 1 !== 0) return { status: "error", message: "座號不正確" };
  if (name.length < 1 || name.length > 20) return { status: "error", message: "姓名格式不正確" };
  if (pinCode.length < 4 || pinCode.length > 6) return { status: "error", message: "請輸入 4~6 碼個人驗證碼" };

  const ctx = await resolveStudentContext(req, db);
  if (ctx.error) return { status: "error", message: ctx.error };
  const tid = ctx.dbTeacherId;

  const grade = parseGrade(req.grade, className);
  const studentKey = `${grade}_${className}_${seat}`;
  const officialRosterName = await findOfficialRosterName(db, tid, className, seatNum);
  if (officialRosterName && normalizeNameCmp(name) !== normalizeNameCmp(officialRosterName)) {
    return {
      status: "error",
      message: `姓名與教師上傳的班級名冊不符，請確認班級、座號與真實姓名（該座號登記為：${maskName(officialRosterName)}）`
    };
  }
  const canonicalName = officialRosterName || name;
  const hit = await db.prepare(
    "SELECT name, total_score, crown_count, pin_hash, student_token, avatar_json, progress_json FROM students WHERE teacher_id = ? AND student_key = ?"
  ).bind(tid, studentKey).first();
  const existingPin = hit ? String(hit.pin_hash || "").trim() : "";
  const ts = formatTaipeiNow();

  if (!existingPin) {
    if (!isConfirmSetup) {
      const rosterDisplay = officialRosterName || (hit ? String(hit.name || "").trim() : "");
      return {
        status: "need_pin_setup",
        maskedName: maskName(rosterDisplay || name),
        hasRosterMatch: !!rosterDisplay
      };
    }

    const newPinHash = await hashStudentPin(pinCode);
    const token = crypto.randomUUID();
    const savedName = hit ? (officialRosterName || String(hit.name || "").trim() || canonicalName) : canonicalName;
    const avatarObj = hit ? safeJsonParse(String(hit.avatar_json || ""), null) : null;
    const rawProg = hit ? safeJsonParse(String(hit.progress_json || "[]"), []) : [];
    const progressArr = Array.isArray(rawProg) ? rawProg : [];

    if (hit) {
      await db.prepare(
        "UPDATE students SET name = ?, pin_hash = ?, student_token = ?, updated_at = ? WHERE teacher_id = ? AND student_key = ?"
      ).bind(savedName, newPinHash, token, ts, tid, studentKey).run();
    } else {
      await db.prepare(
        `INSERT INTO students (teacher_id, student_key, grade, class_name, seat, name, total_score, crown_count, pin_hash, student_token, avatar_json, progress_json, first_login_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, '', '[]', ?, ?)`
      ).bind(tid, studentKey, grade, className, seatNum, savedName, newPinHash, token, ts, ts).run();
    }

    return {
      status: "ok",
      isNewPin: true,
      student: {
        studentKey,
        studentToken: token,
        grade,
        className,
        seat,
        name: savedName,
        totalScore: hit ? (Number(hit.total_score) || 0) : 0,
        crownCount: hit ? (Number(hit.crown_count) || 0) : 0,
        avatar: avatarObj,
        progress: progressArr,
        quizEvents: await readQuizHistory(db, tid, className, seatNum)
      }
    };
  }

  if (!(await verifyStudentPin(pinCode, existingPin))) {
    return {
      status: "invalid_pin",
      message: "驗證碼錯誤！請輸入您初次設定的驗證碼（若忘記請洽資訊老師重設）"
    };
  }

  let token = String(hit.student_token || "").trim();
  let nextPinHash = existingPin;
  let needUpdate = false;
  if (!token) {
    token = crypto.randomUUID();
    needUpdate = true;
  }
  if (!existingPin.startsWith("pin-sha256:")) {
    nextPinHash = await hashStudentPin(pinCode);
    needUpdate = true;
  }
  if (needUpdate) {
    await db.prepare(
      "UPDATE students SET pin_hash = ?, student_token = ?, updated_at = ? WHERE teacher_id = ? AND student_key = ?"
    ).bind(nextPinHash, token, ts, tid, studentKey).run();
  }

  const savedName = officialRosterName || String(hit.name || "").trim() || canonicalName;
  const savedAvatar = safeJsonParse(String(hit.avatar_json || ""), null);
  const rawSavedProgress = safeJsonParse(String(hit.progress_json || "[]"), []);
  const savedProgress = Array.isArray(rawSavedProgress) ? rawSavedProgress : [];
  return {
    status: "ok",
    isNewPin: false,
    student: {
      studentKey,
      studentToken: token,
      grade,
      className,
      seat,
      name: savedName,
      totalScore: Number(hit.total_score) || 0,
      crownCount: Number(hit.crown_count) || 0,
      avatar: savedAvatar,
      progress: savedProgress,
      quizEvents: await readQuizHistory(db, tid, className, seatNum)
    }
  };
}

async function changeStudentPin(req, db) {
  const currentPin = String(req.currentPin || "").trim();
  const newPin = String(req.newPin || "").trim();
  if (currentPin.length < 4 || currentPin.length > 6) {
    return { status: "error", message: "請輸入 4~6 碼原本的驗證碼" };
  }
  if (newPin.length < 4 || newPin.length > 6) {
    return { status: "error", message: "請輸入 4~6 碼新的驗證碼" };
  }
  if (currentPin === newPin) {
    return { status: "error", message: "新驗證碼不可與原本相同" };
  }

  const ctx = await resolveStudentContext(req, db);
  if (ctx.error) return { status: "error", message: ctx.error };
  const tid = ctx.dbTeacherId;
  const className = String(req.className || req.cls || "").trim();
  const seatNum = Number(req.seat);
  const grade = parseGrade(req.grade, className);
  const studentKey = `${grade}_${className}_${seatNum}`;

  const hit = await db.prepare(
    "SELECT pin_hash FROM students WHERE teacher_id = ? AND student_key = ?"
  ).bind(tid, studentKey).first();
  if (!hit || !hit.pin_hash) {
    return { status: "error", message: "找不到學生驗證碼資料，請重新登入" };
  }
  if (!(await verifyStudentPin(currentPin, String(hit.pin_hash)))) {
    return { status: "invalid_pin", message: "原本的驗證碼不正確，請重新輸入" };
  }

  const nextPinHash = await hashStudentPin(newPin);
  const nextToken = crypto.randomUUID();
  await db.prepare(
    "UPDATE students SET pin_hash = ?, student_token = ?, updated_at = ? WHERE teacher_id = ? AND student_key = ?"
  ).bind(nextPinHash, nextToken, formatTaipeiNow(), tid, studentKey).run();
  return { status: "ok", studentToken: nextToken };
}

async function saveStudentAvatar(req, db) {
  const className = String(req.className || req.cls || "").trim();
  const seatNum = Number(req.seat);
  const seat = String(seatNum || req.seat || "").trim();
  const name = String(req.name || "").trim();
  if (!className || !seat || !name) return { status: "error", message: "缺少班級、座號或姓名" };
  const avatarIn = (req.avatar && typeof req.avatar === "object") ? req.avatar : null;
  if (!avatarIn) return { status: "error", message: "無效的角色外觀資料" };

  const ctx = await resolveStudentContext(req, db);
  if (ctx.error) return { status: "error", message: ctx.error };
  const tid = ctx.dbTeacherId;
  const grade = parseGrade(req.grade, className);
  const studentKey = `${grade}_${className}_${seat}`;

  const hit = await db.prepare(
    "SELECT avatar_json FROM students WHERE teacher_id = ? AND student_key = ?"
  ).bind(tid, studentKey).first();
  const accepted = acceptAvatar(avatarIn, hit ? safeJsonParse(String(hit.avatar_json || ""), null) : null);
  if (!accepted) return avatarConflict();

  const ts = formatTaipeiNow();
  if (hit) {
    await db.prepare(
      "UPDATE students SET avatar_json = ?, updated_at = ? WHERE teacher_id = ? AND student_key = ?"
    ).bind(JSON.stringify(accepted), ts, tid, studentKey).run();
  } else {
    await db.prepare(
      `INSERT INTO students (teacher_id, student_key, grade, class_name, seat, name, total_score, crown_count, pin_hash, student_token, avatar_json, progress_json, first_login_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0, '', '', ?, '[]', ?, ?)`
    ).bind(tid, studentKey, grade, className, seatNum, name, JSON.stringify(accepted), ts, ts).run();
  }
  return { status: "ok" };
}

async function routeLogin(who, db, tid) {
  const grade = parseGrade("", who.cls);
  const studentKey = `${grade}_${who.cls}_${who.seat}`;
  const ts = formatTaipeiNow();
  const hit = await db.prepare(
    "SELECT name FROM students WHERE teacher_id = ? AND student_key = ?"
  ).bind(tid, studentKey).first();
  if (hit) {
    await db.prepare(
      "UPDATE students SET name = ?, updated_at = ? WHERE teacher_id = ? AND student_key = ?"
    ).bind(who.name, ts, tid, studentKey).run();
    return { ok: true, status: "returning" };
  }
  await db.prepare(
    `INSERT INTO students (teacher_id, student_key, grade, class_name, seat, name, total_score, crown_count, pin_hash, student_token, avatar_json, progress_json, first_login_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, 0, '', '', '', '[]', ?, ?)`
  ).bind(tid, studentKey, grade, who.cls, who.seat, who.name, ts, ts).run();
  return { ok: true, status: "new" };
}

async function routeSubmit(who, ev, db, tid) {
  if (!ev || !ev.eid || !/^(quiz|worksheet)$/.test(String(ev.type))) {
    return { ok: false, error: "紀錄格式不正確" };
  }
  let detail = JSON.stringify(ev.detail || {});
  if (detail.length > 45000) detail = detail.slice(0, 45000);
  const toNumOrNull = (v) => (v === undefined || v === null || v === "") ? null : Number(v);
  const res = await db.prepare(
    `INSERT OR IGNORE INTO activity_logs
      (teacher_id, eid, timestamp, class_name, seat, name, type, island, unit, unit_name, grade, term, score, correct, total, sec, detail_json, difficulty)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    tid,
    String(ev.eid),
    formatTaipeiNow(),
    who.cls,
    who.seat,
    who.name,
    String(ev.type),
    String(ev.island || ""),
    String(ev.unit || ""),
    String(ev.unitName || "").slice(0, 100),
    String(ev.grade ?? ""),
    String(ev.term ?? ""),
    toNumOrNull(ev.score),
    toNumOrNull(ev.correct),
    toNumOrNull(ev.total),
    toNumOrNull(ev.sec),
    detail,
    String(ev.difficulty || "")
  ).run();
  return Number(res?.meta?.changes) === 0 ? { ok: true, duplicate: true } : { ok: true };
}

async function recordLeaderboardAndWrongLogs(req, db) {
  const className = String(req.className || "").trim();
  const seatNum = Number(req.seat);
  const seat = String(seatNum || req.seat || "").trim();
  const name = String(req.name || "").trim();
  if (!className || !seat || !name) return { status: "error", message: "缺少班級、座號或姓名" };

  const ctx = await resolveStudentContext(req, db);
  if (ctx.error) return { status: "error", message: ctx.error };
  const tid = ctx.dbTeacherId;

  const grade = parseGrade(req.grade, className);
  const studentKey = `${grade}_${className}_${seat}`;
  const totalScore = Math.max(0, Math.round(Number(req.totalScore) || 0));
  const crownCount = Math.max(0, Math.round(Number(req.crownCount) || 0));
  const incomingProgress = Array.isArray(req.completedProgress) ? req.completedProgress : [];
  let avatarObj = (req.avatar && typeof req.avatar === "object") ? req.avatar : null;
  const ts = formatTaipeiNow();

  const hit = await db.prepare(
    "SELECT name, total_score, crown_count, avatar_json, progress_json FROM students WHERE teacher_id = ? AND student_key = ?"
  ).bind(tid, studentKey).first();

  let hasAvatarConflict = false;
  if (avatarObj) {
    avatarObj = acceptAvatar(avatarObj, hit ? safeJsonParse(String(hit.avatar_json || ""), null) : null);
    hasAvatarConflict = !avatarObj;
  }

  const stmts = [];
  if (Array.isArray(req.quizEvents) && req.quizEvents.length) {
    for (const ev of req.quizEvents) {
      if (!ev || ev.type !== "quiz" || ev.legacyProgressOnly || !ev.eid || !ev.unit ||
          !Number.isFinite(ev.score) || ev.score < 0 || ev.score > 100 || !(ev.total > 0) ||
          !(ev.correct >= 0 && ev.correct <= ev.total)) continue;
      const json = JSON.stringify(ev);
      if (json.length > 45000) continue;
      stmts.push(
        db.prepare(
          "INSERT OR IGNORE INTO quiz_history (teacher_id, class_name, seat, eid, event_json, created_at) VALUES (?, ?, ?, ?, ?, ?)"
        ).bind(tid, className, seatNum, String(ev.eid), json, ts)
      );
    }
  }

  const incomingAvatar = avatarObj ? JSON.stringify(avatarObj) : "";
  if (hit) {
    const prevProgress = safeJsonParse(String(hit.progress_json || "[]"), []);
    const mergedProgress = mergeProgress(prevProgress, incomingProgress);
    const finalScore = Math.max(Number(hit.total_score) || 0, totalScore);
    const finalCrowns = Math.max(Number(hit.crown_count) || 0, crownCount);
    if (incomingAvatar) {
      stmts.push(
        db.prepare(
          "UPDATE students SET name = ?, total_score = ?, crown_count = ?, updated_at = ?, avatar_json = ?, progress_json = ? WHERE teacher_id = ? AND student_key = ?"
        ).bind(name, finalScore, finalCrowns, ts, incomingAvatar, JSON.stringify(mergedProgress), tid, studentKey)
      );
    } else {
      stmts.push(
        db.prepare(
          "UPDATE students SET name = ?, total_score = ?, crown_count = ?, updated_at = ?, progress_json = ? WHERE teacher_id = ? AND student_key = ?"
        ).bind(name, finalScore, finalCrowns, ts, JSON.stringify(mergedProgress), tid, studentKey)
      );
    }
  } else {
    const cleanProgress = mergeProgress([], incomingProgress);
    stmts.push(
      db.prepare(
        `INSERT INTO students (teacher_id, student_key, grade, class_name, seat, name, total_score, crown_count, pin_hash, student_token, avatar_json, progress_json, first_login_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', '', ?, ?, ?, ?)`
      ).bind(tid, studentKey, grade, className, seatNum, name, totalScore, crownCount, incomingAvatar, JSON.stringify(cleanProgress), ts, ts)
    );
  }

  const attemptId = String(req.quizAttemptId || "").trim();
  if (Array.isArray(req.wrongQuestions) && req.wrongQuestions.length > 0) {
    let alreadyRecorded = false;
    if (attemptId) {
      const seenAttempt = await db.prepare(
        "SELECT 1 FROM wrong_attempts WHERE teacher_id = ? AND student_key = ? AND attempt_id = ?"
      ).bind(tid, studentKey, attemptId).first();
      alreadyRecorded = !!seenAttempt;
    }
    if (!alreadyRecorded) {
      const unitId = String(req.unitId || "").trim();
      const diff = String(req.difficulty || "").trim();
      let insertedWrong = 0;
      for (const rawKey of req.wrongQuestions) {
        const qKey = String(rawKey || "").trim();
        if (!qKey) continue;
        stmts.push(
          db.prepare(
            "INSERT INTO wrong_logs (teacher_id, timestamp, grade, class_name, seat, name, unit_id, difficulty, question_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
          ).bind(tid, ts, grade, className, seatNum, name, unitId, diff, qKey)
        );
        insertedWrong++;
      }
      if (insertedWrong > 0 && attemptId) {
        stmts.push(
          db.prepare(
            "INSERT OR IGNORE INTO wrong_attempts (teacher_id, student_key, attempt_id) VALUES (?, ?, ?)"
          ).bind(tid, studentKey, attemptId)
        );
      }
    }
  }

  if (stmts.length > 0) await db.batch(stmts);
  return hasAvatarConflict
    ? { status: "ok", avatarConflict: true, message: avatarConflict().message }
    : { status: "ok" };
}

export async function handlePost(req, db) {
  if (!req || typeof req !== "object") {
    return { ok: false, status: "error", message: "無效的請求" };
  }
  if (req.action === "register_teacher") return registerTeacher(req, db);
  if (req.action === "teacher_logout") return teacherLogout(req, db);
  if (req.action === "teacher_login") return teacherLogin(req, db);
  if (req.action === "teacher_dashboard") return teacherDashboard(req, db);
  if (req.action === "save_roster") return saveRoster(req, db);
  if (req.action === "precreate_student_accounts") return precreateStudentAccounts(req, db);
  if (req.action === "warm_login_cache") return warmLoginCache(req, db);
  if (req.action === "reset_student_pin") return resetStudentPin(req, db);
  if (req.action === "unlock_student_avatar") return unlockStudentAvatar(req, db);
  if (req.action === "delete_student_data") return deleteStudentData(req, db);
  if (req.action === "adjust_student_wallet") return adjustStudentWallet(req, db);
  if (req.action === "save_config") return saveConfig(req, db);
  if (req.action === "student_login") return studentLogin(req, db);

  const isStudentWrite = req.action === "change_student_pin" ||
    req.action === "save_avatar" ||
    req.action === "login" ||
    req.action === "submit" ||
    (req.className !== undefined && req.seat !== undefined && req.name !== undefined);
  if (isStudentWrite) {
    const denied = await authorizeStudentWrite(req, db);
    if (denied) return denied;
  }
  if (req.action === "change_student_pin") return changeStudentPin(req, db);
  if (req.action === "save_avatar") return saveStudentAvatar(req, db);
  if (req.action === "login" || req.action === "submit") {
    const who = validateWho(req);
    if (who.error) return { ok: false, error: who.error };
    const ctx = await resolveStudentContext(req, db);
    if (ctx.error) return { ok: false, status: "error", error: ctx.error, message: ctx.error };
    if (req.action === "login") return routeLogin(who, db, ctx.dbTeacherId);
    return routeSubmit(who, req.event, db, ctx.dbTeacherId);
  }
  if (req.className !== undefined && req.seat !== undefined && req.name !== undefined) {
    return recordLeaderboardAndWrongLogs(req, db);
  }
  return { ok: false, status: "error", error: "未知的動作", message: "未知的動作" };
}
