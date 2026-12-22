const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { DatabaseSync } = require('node:sqlite');
const { system } = require('./student-records.cjs');

function createD1Adapter(dbPath = ':memory:') {
  const sqlite = new DatabaseSync(dbPath);
  const schema = fs.readFileSync(path.join('backend', 'cf-worker', 'migrations', '0001_init.sql'), 'utf8');
  sqlite.exec(schema);
  const makeStmt = (sql, params = []) => ({
    sql,
    params,
    bind(...args) {
      return makeStmt(sql, args);
    },
    async first() {
      return sqlite.prepare(sql).get(...params) ?? null;
    },
    async all() {
      return { results: sqlite.prepare(sql).all(...params), success: true, meta: { changes: 0 } };
    },
    async run() {
      const res = sqlite.prepare(sql).run(...params);
      return { success: true, meta: { changes: Number(res.changes) || 0, last_row_id: Number(res.lastInsertRowid) || 0 } };
    }
  });
  return {
    sqlite,
    prepare(sql) {
      return makeStmt(sql);
    },
    async batch(stmts) {
      const out = [];
      sqlite.exec('BEGIN');
      try {
        for (const st of stmts) {
          out.push(await st.run());
        }
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    }
  };
}

async function run() {
  const workerMod = await import(pathToFileURL(path.resolve('backend/cf-worker/src/index.js')).href);
  const worker = workerMod.default;
  const DB = createD1Adapter();
  const env = { DB };
  const baseUrl = 'https://info-islands-api.local';

  const callGet = async (qs = '') => {
    const res = await worker.fetch(new Request(`${baseUrl}${qs}`), env);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    return res.json();
  };
  const callPost = async (body) => {
    const res = await worker.fetch(new Request(baseUrl, {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    }), env);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    return res.json();
  };

  // CORS preflight & health
  const optRes = await worker.fetch(new Request(baseUrl, { method: 'OPTIONS' }), env);
  assert.equal(optRes.status, 204);
  assert.equal(optRes.headers.get('access-control-allow-origin'), '*');
  const health = await callGet('/health');
  assert.equal(health.status, 'ok');
  assert.equal(health.service, 'info-islands-api');

  // Register two teachers for multi-teacher isolation
  const regA = await callPost({ action: 'register_teacher', schoolName: '台北國中', teacherName: '王老師', account: 'teacher_a', password: 'pw_a' });
  assert.equal(regA.status, 'ok', regA.message);
  assert.equal(regA.teacher.teacherId, 'T1001');
  assert.equal(regA.isNewTeacher, true);
  assert.equal((await callPost({ action: 'register_teacher', schoolName: '台北國中', teacherName: '王老師', account: 'TEACHER_A', password: 'pw_a' })).status, 'error');

  const regB = await callPost({ action: 'register_teacher', schoolName: '台中國中', teacherName: '李老師', account: 'teacher_b', password: 'pw_b' });
  assert.equal(regB.status, 'ok');
  assert.equal(regB.teacher.teacherId, 'T1002');
  const tidA = regA.teacher.teacherId, tokA = regA.session.sessionToken;
  const tidB = regB.teacher.teacherId, tokB = regB.session.sessionToken;

  // Teacher login & wrong password
  assert.equal((await callPost({ action: 'teacher_login', account: 'teacher_a', password: 'wrong' })).status, 'unauthorized');
  const tLogin = await callPost({ action: 'teacher_login', account: 'teacher_a', password: 'pw_a', includeWrongLogs: false });
  assert.equal(tLogin.status, 'ok');
  assert.equal(tLogin.wrongLogsDeferred, true);

  // Config isolation & GET boot/init
  assert.equal((await callPost({ action: 'save_config', teacherId: tidA, sessionToken: tokA, config: { announcement: 'A公告', mapSeason: 'lunarNewYear', unlockCitadel: true } })).status, 'ok');
  assert.equal((await callPost({ action: 'save_config', teacherId: tidA, sessionToken: tokA, config: { mapSeason: 'bad' } })).status, 'error');
  assert.equal((await callPost({ action: 'save_config', teacherId: tidA, sessionToken: tokB, config: { announcement: 'hack' } })).status, 'unauthorized');
  const bootA = await callGet(`?mode=boot&t=${tidA}`);
  assert.equal(bootA.status, 'ok');
  assert.equal(bootA.teachersList.length, 2);
  assert.equal('config' in bootA, false);
  const initA = await callGet(`?mode=init&t=${tidA}`);
  assert.equal(initA.config.announcement, 'A公告');
  assert.equal(initA.config.mapSeason, 'lunarNewYear');
  assert.equal(initA.config.unlockCitadel, 'true');
  const initB = await callGet(`?mode=init&t=${tidB}`);
  assert.equal(initB.config.announcement, '');

  // Roster merge & overwrite
  const saveR1 = await callPost({
    action: 'save_roster', teacherId: tidA, sessionToken: tokA,
    rosterList: [
      { grade: 7, className: '701', seat: '1', name: '王小明' },
      { grade: 7, className: '701', seat: '2', name: '林小華' }
    ]
  });
  assert.equal(saveR1.count, 2);
  const saveR2 = await callPost({
    action: 'save_roster', teacherId: tidA, sessionToken: tokA, mode: 'merge',
    rosterList: [{ grade: 7, className: '701', seat: '60', name: '大座號' }]
  });
  assert.equal(saveR2.count, 3);
  assert.equal((await callPost({ action: 'save_roster', teacherId: tidA, sessionToken: tokA, mode: 'overwrite', rosterList: [{ grade: 7, className: '701', seat: '1', name: '王小明' }, { grade: 7, className: '701', seat: '2', name: '林小華' }, { grade: 7, className: '701', seat: '60', name: '大座號' }] })).count, 3);

  // Student roster mismatch, need_pin_setup, first PIN setup, wrong PIN
  assert.equal((await callPost({ action: 'student_login', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '冒名者', pinCode: '1234', isConfirmSetup: true })).status, 'error');
  assert.equal((await callPost({ action: 'student_login', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '王小明', pinCode: '1234' })).status, 'need_pin_setup');
  const s1 = await callPost({ action: 'student_login', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '王小明', pinCode: '1234', isConfirmSetup: true });
  assert.equal(s1.status, 'ok');
  assert.equal(s1.isNewPin, true);
  assert.equal((await callPost({ action: 'student_login', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '王小明', pinCode: '9999' })).status, 'invalid_pin');

  // Precreate preserves existing seat 1 PIN and warms seat 2 & 60
  const pre = await callPost({ action: 'precreate_student_accounts', teacherId: tidA, sessionToken: tokA, defaultPinMode: 'class_seat' });
  assert.equal(pre.status, 'ok');
  assert.equal(pre.createdCount, 2);
  assert.equal(pre.skippedExistingCount, 1);
  assert.equal(pre.warmedCount, 3);
  assert.equal((await callPost({ action: 'warm_login_cache', teacherId: tidA, sessionToken: tokA })).warmedCount, 3);
  assert.equal((await callPost({ action: 'student_login', teacherId: tidA, grade: 7, className: '701', seat: '60', name: '大座號', pinCode: '70160' })).status, 'ok');

  // Cross-teacher token rejection
  assert.equal((await callPost({ action: 'save_avatar', teacherId: tidB, grade: 7, className: '701', seat: '1', name: '王小明', studentToken: s1.student.studentToken, avatar: { syncWriter: 'w1', serverRevision: 0 } })).status, 'student_session_expired');

  // Student self-service change PIN
  assert.equal((await callPost({ action: 'change_student_pin', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '王小明', studentToken: s1.student.studentToken, currentPin: '0000', newPin: '5678' })).status, 'invalid_pin');
  assert.equal((await callPost({ action: 'change_student_pin', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '王小明', studentToken: s1.student.studentToken, currentPin: '1234', newPin: '1234' })).status, 'error');
  const changed = await callPost({ action: 'change_student_pin', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '王小明', studentToken: s1.student.studentToken, currentPin: '1234', newPin: '5678' });
  assert.equal(changed.status, 'ok', changed.message);
  assert.ok(changed.studentToken && changed.studentToken !== s1.student.studentToken);
  // Old token revoked, old PIN rejected, new PIN accepted
  assert.equal((await callPost({ action: 'save_avatar', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '王小明', studentToken: s1.student.studentToken, avatar: { syncWriter: 'w1', serverRevision: 0 } })).status, 'student_session_expired');
  assert.equal((await callPost({ action: 'student_login', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '王小明', pinCode: '1234' })).status, 'invalid_pin');
  const reLogin = await callPost({ action: 'student_login', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '王小明', pinCode: '5678' });
  assert.equal(reLogin.status, 'ok');
  assert.equal(reLogin.student.studentToken, changed.studentToken);

  // Full frontend Store + AvatarSystem integration against Worker (including changeStudentPin, quiz, avatar conflict, wallet adjust)
  const makeTransport = () => async (url, opt = {}) => {
    const reqUrl = String(url).startsWith('http') ? String(url) : `${baseUrl}${url}`;
    const res = await worker.fetch(new Request(reqUrl, {
      method: opt.method || 'GET',
      headers: opt.headers,
      body: opt.body
    }), env);
    return { ok: res.ok, status: res.status, json: () => res.json() };
  };
  const sim = system();
  const c1 = sim.load(`?t=${tidA}`, new Map([['island_teacher_id', tidA]]), makeTransport());
  const c1Login = await c1.S.login({ grade: 7, room: 1, seat: 1, name: '王小明', pinCode: '5678' });
  assert.equal(c1Login.ok, true, c1Login.msg);
  c1.A.lockPreset();
  await c1.quiz('sys-1', 'easy', 2);
  await c1.S.saveAvatarToCloud(c1.A.getState());
  const oldTokBeforeChange = c1.S.profile.studentToken;
  const feChange = await c1.S.changeStudentPin({ currentPin: '5678', newPin: '4321' });
  assert.equal(feChange.ok, true, feChange.msg);
  assert.notEqual(c1.S.profile.studentToken, oldTokBeforeChange);

  // Two-device avatar conflict + teacher wallet adjustment merge
  const c2 = sim.load(`?t=${tidA}`, new Map([['island_teacher_id', tidA]]), makeTransport());
  assert.equal((await c2.S.login({ grade: 7, room: 1, seat: 1, name: '王小明', pinCode: '4321' })).ok, true);
  assert.equal((await callPost({ action: 'adjust_student_wallet', teacherId: tidA, sessionToken: tokA, grade: 7, className: '701', seat: '1', resource: 'coins', delta: 50 })).status, 'ok');
  const conflictSave = await callPost({
    action: 'save_avatar', teacherId: tidA, grade: 7, className: '701', seat: '1', name: '王小明',
    studentToken: c2.S.profile.studentToken,
    avatar: { ...c2.A.getState(), serverRevision: 0, syncWriter: 'stale-device', syncVersion: 1 }
  });
  assert.equal(conflictSave.status, 'avatar_conflict');
  assert.equal((await callPost({ action: 'unlock_student_avatar', teacherId: tidA, sessionToken: tokA, grade: 7, className: '701', seat: '1' })).status, 'ok');

  // Legacy submit dedup
  const sub1 = await callPost({ action: 'submit', teacherId: tidA, cls: '701', seat: 1, name: '王小明', studentToken: c2.S.profile.studentToken, event: { eid: 'sub-1', type: 'quiz', island: 'sys', unit: 'sys-1', score: 80, correct: 4, total: 5, sec: 12 } });
  const sub2 = await callPost({ action: 'submit', teacherId: tidA, cls: '701', seat: 1, name: '王小明', studentToken: c2.S.profile.studentToken, event: { eid: 'sub-1', type: 'quiz', island: 'sys', unit: 'sys-1', score: 80, correct: 4, total: 5, sec: 12 } });
  assert.equal(sub1.ok, true);
  assert.equal(sub2.duplicate, true);

  // Leaderboard & global leaderboard top-50
  const snap = await callGet(`?teacherId=${tidA}`);
  assert.equal(snap.status, 'ok');
  assert.equal(snap.data['7'].length, 3);
  assert.ok(snap.globalData['7'].length >= 1);
  assert.equal(snap.globalData['7'][0].teacherId, tidA);

  // Wrong logs lazy fetch, reset PIN, delete student (preserving rosters), logout
  const wl = await callPost({ action: 'teacher_dashboard', teacherId: tidA, sessionToken: tokA, section: 'wrongLogs' });
  assert.equal(wl.status, 'ok');
  assert.ok(wl.wrongLogs.length >= 1);
  assert.equal((await callPost({ action: 'reset_student_pin', teacherId: tidA, sessionToken: tokA, grade: 7, className: '701', seat: '2' })).cleared, true);
  assert.equal((await callPost({ action: 'student_login', teacherId: tidA, grade: 7, className: '701', seat: '2', name: '林小華', pinCode: '70102' })).status, 'need_pin_setup');
  const del = await callPost({ action: 'delete_student_data', teacherId: tidA, sessionToken: tokA, grade: 7, className: '701', seat: '1' });
  assert.equal(del.status, 'ok');
  assert.equal(del.deleted, true);
  assert.equal((await callPost({ action: 'teacher_dashboard', teacherId: tidA, sessionToken: tokA })).roster.length, 3, 'roster preserved after student delete');
  assert.equal((await callPost({ action: 'teacher_logout', teacherId: tidA, sessionToken: tokA })).status, 'ok');
  assert.equal((await callPost({ action: 'teacher_dashboard', teacherId: tidA, sessionToken: tokA })).status, 'unauthorized');

  console.log('PASS Cloudflare Worker + D1 full API, isolation, change PIN, wallet merge, dedup and Store integration');
}

module.exports = { createD1Adapter };

if (require.main === module) {
  run().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
