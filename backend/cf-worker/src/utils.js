// 純 Web 標準工具函式，可在 Cloudflare Workers 與 Node.js 22 共用。
export const MAP_SEASONS = ["standard", "christmas", "lunarNewYear"];

export function defaultConfigObj() {
  return {
    announcement: "",
    targetIsland: "",
    taskLinkTitle: "",
    taskLinkUrl: "",
    mapSeason: "standard",
    unlockCitadel: "false"
  };
}

export function formatTaipeiNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(date);
  const map = {};
  for (const part of parts) map[part.type] = part.value;
  const hh = map.hour === "24" ? "00" : map.hour;
  return `${map.year}-${map.month}-${map.day} ${hh}:${map.minute}:${map.second}`;
}

export async function hashPassword(plain) {
  const raw = String(plain || "");
  const data = new TextEncoder().encode("II_SALT_2026::" + raw);
  const buf = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(buf);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return "sha256:" + hex;
}

export async function verifyPassword(plain, stored) {
  const s = String(stored || "").trim();
  if (!s) return false;
  if (s.startsWith("sha256:")) {
    return (await hashPassword(plain)) === s;
  }
  return String(plain || "") === s;
}

export async function hashStudentPin(pin) {
  const salt = crypto.randomUUID();
  return `pin-sha256:${salt}:${await hashPassword(salt + String(pin || ""))}`;
}

export async function verifyStudentPin(pin, stored) {
  const s = String(stored || "");
  const p = String(pin || "");
  if (!s) return false;
  if (!s.startsWith("pin-sha256:")) return p === s;
  const pieces = s.split(":");
  const salt = pieces[1] || "";
  const expected = pieces.slice(2).join(":");
  return (await hashPassword(salt + p)) === expected;
}

export function parseGrade(grade, className) {
  const g = Number(grade);
  if (g === 7 || g === 8 || g === 9) return String(g);
  const s = String(className || "").trim();
  if (/^8/.test(s)) return "8";
  if (/^9/.test(s)) return "9";
  return "7";
}

export function maskName(name) {
  const chars = Array.from(String(name || "").trim());
  if (chars.length === 0) return "匿名";
  if (chars.length <= 2) return chars[0] + "○";
  if (chars.length === 3) return chars[0] + "○" + chars[2];
  return chars[0] + "○" + chars.slice(2).join("");
}

export function safeJsonParse(raw, fallback) {
  if (!raw || typeof raw !== "string") {
    return (raw && typeof raw === "object") ? raw : fallback;
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed == null ? fallback : parsed;
  } catch {
    return fallback;
  }
}

export function mergeProgress(arrA, arrB) {
  const seen = new Set();
  const out = [];
  for (const list of [arrA, arrB]) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const item = String(raw || "").trim();
      if (item && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
  }
  out.sort();
  return out;
}

export function normalizeNameCmp(name) {
  return String(name || "").replace(/[\s\u3000]+/g, "").trim();
}

export function normalizeRosterClass(rawGrade, rawClass) {
  const c = String(rawClass || "").trim().replace(/班$/, "");
  const digits = c.replace(/\D/g, "");
  if (/^[789]\d{2}$/.test(digits)) return digits;
  const g = String(rawGrade || "").trim();
  if (/^[789]$/.test(g) && /^\d{1,2}$/.test(digits)) {
    return g + (digits.length === 1 ? "0" + digits : digits);
  }
  return c;
}

export function validateWho(r) {
  const cls = String((r && (r.cls || r.className)) || "");
  if (!/^[789]\d{2}$/.test(cls)) return { error: "班級格式不正確(應為 701、802 這類三碼)" };
  const seat = Number(r && r.seat);
  if (!(seat >= 1 && seat <= 60) || seat % 1 !== 0) return { error: "座號不正確" };
  const name = String((r && r.name) || "").trim();
  if (name.length < 1 || name.length > 20) return { error: "姓名不正確" };
  return { cls, seat, name };
}

export function teacherWalletFrom(avatar) {
  const source = avatar && avatar.teacherWallet && typeof avatar.teacherWallet === "object" ? avatar.teacherWallet : {};
  const result = {};
  for (const field of ["coins", "easy", "medium", "hard"]) {
    const value = Number(source[field]);
    result[field] = Number.isFinite(value) && value % 1 === 0 ? value : 0;
  }
  return result;
}

export function mergeTeacherWallet(incoming, previous) {
  if (!incoming || typeof incoming !== "object") return incoming;
  const oldAdjustment = teacherWalletFrom(incoming);
  const adjustment = teacherWalletFrom(previous);
  incoming.teacherWallet = adjustment;
  incoming.starCoins = Math.max(0, (Number(incoming.starCoins) || 0) + adjustment.coins - oldAdjustment.coins);
  if (!incoming.vouchers || typeof incoming.vouchers !== "object") incoming.vouchers = {};
  for (const field of ["easy", "medium", "hard"]) {
    incoming.vouchers[field] = Math.max(0, (Number(incoming.vouchers[field]) || 0) + adjustment[field] - oldAdjustment[field]);
  }
  return incoming;
}

export function acceptAvatar(incoming, previous) {
  if (!incoming || typeof incoming !== "object") return null;
  const revision = Number(previous && previous.serverRevision) || 0;
  const base = Number(incoming.serverRevision) || 0;
  const writer = String(incoming.syncWriter || "");
  const continuing = previous && writer && writer === previous.syncWriter && base === previous.syncBaseRevision;
  if (!writer || (!continuing && base !== revision)) return null;
  if (continuing && (Number(incoming.syncVersion) || 0) < (Number(previous.syncVersion) || 0)) return previous;
  const next = mergeTeacherWallet({ ...incoming }, previous);
  next.serverRevision = revision + 1;
  next.syncBaseRevision = base;
  return next;
}

export function avatarConflict() {
  return {
    status: "avatar_conflict",
    message: "角色資料已在其他裝置或由教師更新。雲端餘額已保留，請交卷後重新登入，再進行角色或獎勵操作。"
  };
}

export function advanceTeacherAvatarRevision(avatar) {
  avatar.serverRevision = (Number(avatar.serverRevision) || 0) + 1;
  avatar.syncWriter = "";
  delete avatar.syncBaseRevision;
}

export function extractCitadelTokens(avatarObj, progressArr) {
  const out = [];
  if (Array.isArray(progressArr)) {
    for (const raw of progressArr) {
      const tok = String(raw || "").trim().toLowerCase();
      if ((tok.startsWith("dojo:") || tok.startsWith("capstone:") || tok === "citadel:unlocked") && !out.includes(tok)) {
        out.push(tok);
      }
    }
  }
  if (avatarObj && Array.isArray(avatarObj.citadelTokens)) {
    for (const raw of avatarObj.citadelTokens) {
      const ct = String(raw || "").trim().toLowerCase();
      if (ct && !out.includes(ct)) out.push(ct);
    }
  }
  return out;
}

export function sortPublicLeaderboardBuckets(out) {
  for (const g of ["7", "8", "9"]) {
    out[g].sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      if (b.crownCount !== a.crownCount) return b.crownCount - a.crownCount;
      return (Number(a.seat) || 0) - (Number(b.seat) || 0);
    });
  }
  return out;
}
