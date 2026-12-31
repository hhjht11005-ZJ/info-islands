const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { system } = require('./student-records.cjs');

async function run() {
  /* ========================================================================
   * 1. Loading optimization checks
   * ======================================================================== */
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(html.includes('rel="preconnect" href="https://cdn.jsdelivr.net"'), 'preconnect cdn.jsdelivr.net');
  assert.ok(!html.includes('css/print.css'), 'print.css should be lazy-loaded via js/print.js');
  assert.ok(!html.includes('canvas-confetti'), 'canvas-confetti should be lazy-loaded after map-ready');
  assert.ok(html.includes('name="name" type="text" maxlength="20"'), 'login name maxlength should match 20 chars');
  assert.ok(!fs.readFileSync('js/user.js', 'utf8').includes('opt(1, 50,'), 'seat selector fallback should support 1-60');
  assert.ok(fs.readFileSync('js/user.js', 'utf8').includes('opt(1, 60,'), 'seat selector should support 1-60');
  assert.ok(fs.readFileSync('js/print.js', 'utf8').startsWith('import "../css/print.css";'), 'print.js imports print.css');

  // islandModel.js must load as ESM without global THREE defined
  const prevTHREE = globalThis.THREE;
  delete globalThis.THREE;
  try {
    const src = fs.readFileSync('js/islandModel.js', 'utf8');
    const mod = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
    assert.equal(typeof mod.Model, 'function');
    assert.equal(typeof mod.linear, 'function');
  } finally {
    if (prevTHREE !== undefined) globalThis.THREE = prevTHREE;
  }

  // mapLoader.js starts three.js, OrbitControls, and island_3d.js in parallel & recovers after error
  {
    const started = [];
    let failOnce = true;
    let initCalls = 0;
    const makeEl = (id = '') => ({
      id, hidden: false, textContent: '',
      classList: { add() {}, remove() {} },
      setAttribute() {},
      addEventListener() {},
      remove() {},
      append() {},
      querySelector: () => makeEl(),
      querySelectorAll: () => []
    });
    const fakeDoc = Object.assign(new EventTarget(), {
      head: {
        appendChild(script) {
          started.push(script.src);
          queueMicrotask(() => {
            if (failOnce && script.src.includes('three.min.js')) {
              failOnce = false;
              script.onerror?.(new Error('network blip'));
            } else {
              script.onload?.();
            }
          });
        }
      },
      createElement: (tag) => makeEl(tag),
      getElementById: (id) => makeEl(id),
      querySelector: () => makeEl()
    });
    const stats = { initCalls: 0 };
    const mapSrc = fs.readFileSync('js/mapLoader.js', 'utf8')
      .replace('import("./island_3d.js")', '(started.push("island_3d.js"), Promise.resolve({ initIslandMap: () => { stats.initCalls++; window.__island3D = {}; } }))')
      .replace(/^export /gm, '');
    const ctx = vm.createContext({
      document: fakeDoc,
      window: { ISLANDS: [{ id: 'sys', name: '電腦探險島' }], isTeacherCockpitOpen: () => false },
      console: { warn() {} },
      started,
      stats,
      requestAnimationFrame: (fn) => fn(),
      setTimeout, clearTimeout
    });
    vm.runInContext(mapSrc, ctx, { filename: 'js/mapLoader.js' });
    await ctx.loadIslandMap();
    // All 3 started on first attempt before onload resolved
    assert.ok(started.some(s => s.includes('three.min.js')));
    assert.ok(started.some(s => s.includes('OrbitControls.js')));
    assert.ok(started.includes('island_3d.js'));
    assert.equal(stats.initCalls, 0);
    // Retry succeeds because libraries/scene reset on failure
    await ctx.loadIslandMap();
    assert.equal(stats.initCalls, 1);
  }
  console.log('PASS loading optimizations: HTML, islandModel without THREE, parallel mapLoader with retry');

  /* ========================================================================
   * 2. GAS public leaderboard cache hit, isolation, invalidation & fallback
   * ======================================================================== */
  {
    const { gas, teacherSs, post } = system();
    const cacheMap = new Map();
    let lbReads = 0;
    let globalReads = 0;
    gas.CacheService = {
      getScriptCache: () => ({
        get: (k) => cacheMap.get(k) || null,
        put: (k, v, ttl) => { assert.ok([60, 21600].includes(ttl), 'TTL must be 60 or 21600'); cacheMap.set(k, v); }
      })
    };
    const teachers = [{ teacherId: 'A', passwordHash: 'secret' }, { teacherId: 'B', passwordHash: 'secret' }];
    gas.listTeacherRecords_ = () => teachers;
    gas.openTeacherSpreadsheet_ = (t) => teacherSs(t.teacherId);
    gas.jsonOut_ = (v) => JSON.parse(JSON.stringify(v));
    const origGetLb = gas.getLeaderboardPublicData_;
    const origGetGlb = gas.getGlobalLeaderboardData_;
    gas.getLeaderboardPublicData_ = (ss) => { lbReads++; return origGetLb(ss); };
    gas.getGlobalLeaderboardData_ = (ss) => { globalReads++; return origGetGlb(ss); };

    const getLb = (t) => gas.doGet({ parameter: { teacherId: t } });
    assert.equal(getLb('A').status, 'ok');
    assert.equal(lbReads, 1);
    assert.equal(globalReads, 1);
    // Cache hit -> no extra sheet reads
    assert.equal(getLb('A').status, 'ok');
    assert.equal(lbReads, 1);
    assert.equal(globalReads, 1);
    // Different teacher isolated
    assert.equal(getLb('B').status, 'ok');
    assert.equal(lbReads, 2);
    // Config write invalidates cache
    post({ action: 'save_config', teacherId: 'A', config: { announcement: 'Hello' } });
    assert.equal(getLb('A').config.announcement, 'Hello');
    assert.equal(lbReads, 3);
    // Student login to obtain a valid studentToken
    const sLogin = post({ action: 'student_login', teacherId: 'A', grade: 7, className: '701', seat: '1', name: '小明', pinCode: '1234', isConfirmSetup: true });
    assert.equal(sLogin.status, 'ok');
    const sToken = sLogin.student.studentToken;
    // Quiz write invalidates cache
    post({
      teacherId: 'A', grade: 7, className: '701', seat: '1', name: '小明', studentToken: sToken,
      totalScore: 100, crownCount: 1, completedProgress: ['sys-1:easy']
    });
    assert.equal(getLb('A').data['7'].length, 1);
    assert.equal(lbReads, 4);
    // Avatar update invalidates cache
    const avState = {
      presetLocked: true, presetId: 'male_gojo', starCoins: 50,
      vouchers: { easy: 1, medium: 0, hard: 0 },
      look: { hair: 'male_gojo', hairColor: 'silver', face: 'calm' },
      syncWriter: 'w1', serverRevision: 0
    };
    const avRes = post({ action: 'save_avatar', teacherId: 'A', grade: 7, className: '701', seat: '1', name: '小明', studentToken: sToken, avatar: avState });
    assert.equal(avRes.status, 'ok');
    assert.equal(getLb('A').status, 'ok');
    assert.equal(lbReads, 5);
    // Student deletion invalidates cache
    post({ action: 'delete_student_data', teacherId: 'A', grade: 7, className: '701', seat: '1' });
    assert.equal(getLb('A').data['7'].length, 0);
    assert.equal(lbReads, 6);
    // CacheService failure falls back gracefully
    gas.CacheService.getScriptCache = () => { throw new Error('cache down'); };
    assert.equal(getLb('A').status, 'ok');
    assert.equal(lbReads, 7);
  }
  console.log('PASS GAS public leaderboard cache hit, isolation, invalidation and fallback');

  /* ========================================================================
   * 3. Full Teacher-Side & Student-Side Feature Matrix
   * ======================================================================== */
  {
    const sim = system();
    const { gas, ss, realAuthenticateTeacher } = sim;
    const tSheet = ss.getSheetByName('Teachers');
    tSheet.rows = [['teacherId', 'schoolName', 'teacherName', 'account', 'passwordHash', 'sheetId', 'createdAt']];
    const readTeachers = () => tSheet.rows.slice(1).filter(r => r && r[0]).map(r => ({
      teacherId: String(r[0]), schoolName: r[1], teacherName: r[2],
      account: r[3], passwordHash: r[4], sheetId: r[5], createdAt: r[6]
    }));
    gas.jsonOut_ = (v) => JSON.parse(JSON.stringify(v));
    gas.LockService = { getScriptLock: () => ({ tryLock() { return true; }, waitLock() {}, releaseLock() {} }) };
    const scriptCache = new Map();
    gas.CacheService = { getScriptCache: () => ({ get: (k) => scriptCache.get(k) || null, put: (k, v) => scriptCache.set(k, String(v)) }) };
    gas.SpreadsheetApp = {
      flush() {},
      create: () => {
        const nextId = gas.generateNextTeacherId_(ss);
        return { getId: () => 'sheet-' + nextId, getSheetByName: (n) => sim.teacherSs(nextId).getSheetByName(n) };
      },
      openById: () => ss
    };
    gas.initTeacherSpreadsheet_ = () => {};
    gas.listTeacherRecords_ = readTeachers;
    gas.findTeacherByAccount_ = (_, acct) => readTeachers().find(t => t.account === acct) || null;
    gas.openTeacherSpreadsheet_ = (t) => sim.teacherSs(t.teacherId);
    gas.teachersSheet_ = () => tSheet;
    gas.authenticateTeacher_ = realAuthenticateTeacher;
    const resolveMatch = fs.readFileSync('backend/gas_code.js', 'utf8').match(/function resolveStudentContext_\([\s\S]*?\n\}/);
    assert.ok(resolveMatch, 'resolveStudentContext_ found in gas_code.js');
    vm.runInContext(resolveMatch[0], gas);

    const api = (req) => gas.doPost({ postData: { contents: JSON.stringify(req) } });

    // 3a. Teacher registration + duplicate rejection
    const reg = api({ action: 'register_teacher', schoolName: '測試國中', teacherName: '王老師', account: 'demo_t', password: 'pw123456' });
    assert.equal(reg.status, 'ok', reg.message);
    assert.ok(reg.teacher.teacherId);
    const tid = reg.teacher.teacherId;
    assert.equal(api({ action: 'register_teacher', schoolName: '測試國中', teacherName: '王老師', account: 'demo_t', password: 'pw123456' }).status, 'error');

    // 3b. Teacher login (bad pw rejected, good pw succeeds with deferred wrongLogs)
    assert.equal(api({ action: 'teacher_login', account: 'demo_t', password: 'wrong' }).status, 'unauthorized');
    const loginRes = api({ action: 'teacher_login', account: 'demo_t', password: 'pw123456', includeWrongLogs: false });
    assert.equal(loginRes.status, 'ok');
    assert.equal(loginRes.wrongLogsDeferred, true);
    const sessionToken = loginRes.session.sessionToken;

    // 3c. Save roster (including seat 60)
    const rosterRes = api({
      action: 'save_roster', teacherId: tid, sessionToken,
      rosterList: [
        { grade: 7, className: '701', seat: '1', name: '測試小明' },
        { grade: 7, className: '701', seat: '60', name: '測試大華' }
      ]
    });
    assert.equal(rosterRes.status, 'ok', rosterRes.message);
    assert.equal(rosterRes.count, 2);

    // 3d. Student side: roster mismatch, need_pin_setup, first login, seat 60 login, wrong PIN
    const mismatch = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '冒名者', pinCode: '1234', isConfirmSetup: true });
    assert.equal(mismatch.status, 'error');
    const needSetup = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '測試小明', pinCode: '1234' });
    assert.equal(needSetup.status, 'need_pin_setup');
    const s1 = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '測試小明', pinCode: '1234', isConfirmSetup: true });
    assert.equal(s1.status, 'ok', s1.message || JSON.stringify(s1));
    assert.equal(s1.isNewPin, true);
    assert.equal(scriptCache.has('teacher-ctx-v1:' + tid), true);
    const cachedTeacher = JSON.parse(scriptCache.get('teacher-ctx-v1:' + tid));
    assert.equal('passwordHash' in cachedTeacher, false);
    assert.equal('account' in cachedTeacher, false);
    const tAuthById = gas.authenticateTeacher_({ teacherId: tid, password: 'pw123456' }, true);
    assert.equal(tAuthById.ok, true, tAuthById.message);
    assert.equal(tAuthById.teacher.account, 'demo_t');
    const tDash = api({ action: 'teacher_dashboard', teacherId: tid, sessionToken, includeWrongLogs: false });
    assert.equal(tDash.status, 'ok', tDash.message || JSON.stringify(tDash));
    assert.equal(tDash.teacher.account, 'demo_t');
    const s60 = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '60', name: '測試大華', pinCode: '6060', isConfirmSetup: true });
    assert.equal(s60.status, 'ok');
    assert.equal(api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '測試小明', pinCode: '9999' }).status, 'invalid_pin');

    // 3e. Student frontend full flow via real Store + AvatarSystem + CompletionCenter
    // Temporarily align gas auth for Store mock calls using real sessionToken
    const client = sim.load('?t=' + tid, new Map());
    const stLogin = await client.S.login({ grade: 7, room: 1, seat: 1, name: '測試小明', pinCode: '1234', isConfirmSetup: false });
    assert.equal(stLogin.ok, true);
    assert.equal(client.A.isAvatarLocked(), false);
    // Lock preset & test look selection
    const lockRes = client.A.lockPreset();
    assert.equal(lockRes.ok, true);
    assert.equal(client.A.isAvatarLocked(), true);
    // Quiz across easy (fail then pass), medium (silver), hard (gold)
    await client.quiz('sys-1', 'easy', 1); // fail (33%)
    assert.equal(client.window.calculateIslandCompletion('sys', client.S.events()).passedStages, 0);
    await client.quiz('sys-1', 'easy', 3); // pass (100%)
    await client.quiz('sys-1', 'medium', 4); // pass (100%)
    await client.quiz('sys-1', 'hard', 5); // pass (100%)
    // Also record a deliberate wrong answer for teacher wrongLogs test
    await client.quiz('sys-2', 'easy', 2);
    const sysComp = client.window.calculateIslandCompletion('sys', client.S.events());
    assert.equal(sysComp.passedStages, 4);
    assert.ok(sysComp.percentage > 0 && sysComp.percentage < 100);
    // NPC quiz & micro-lab completion & citadel token
    const npcQ = Object.values(client.A.NPC_QUIZ)[0][0];
    const coinsBeforeNpc = client.A.wallet().coins;
    assert.equal(client.A.answerNpc(npcQ.id).ok, true);
    assert.ok(client.A.wallet().coins > coinsBeforeNpc);
    const labRes = client.A.completeMicroLab('sys');
    assert.equal(labRes.ok, true);
    assert.equal(client.A.isMicroLabCompleted('sys'), true);
    const citadelRes = client.A.grantCitadelToken('dojo:fsm');
    assert.equal(citadelRes.ok, true);
    // 3f. Verify 99% cap before all stages passed, then 100% when all 15 stages of sys pass
    for (let u = 1; u <= 5; u++) {
      for (const d of ['easy', 'medium', 'hard']) {
        const len = client.window.CONTENT[`sys-${u}`].quiz.levels[d].questions.length;
        await client.quiz(`sys-${u}`, d, len);
      }
    }
    assert.equal(client.window.calculateIslandCompletion('sys', client.S.events()).percentage, 100);
    // Shop unlock & toggleEquip for first affordable universal item
    const affordable = client.A.ITEMS.find(it => !it.exclusiveFor && client.A.getItemCost(it).coins <= client.A.wallet().coins && (!client.A.getItemCost(it).voucherType || client.A.wallet().avail[client.A.getItemCost(it).voucherType] >= client.A.getItemCost(it).vouchers));
    assert.ok(affordable, `expected an affordable universal item (coins=${client.A.wallet().coins})`);
    assert.equal(client.A.unlock(affordable.id).ok, true);
    assert.equal(client.A.toggleEquip(affordable.id).equipped, false);
    assert.equal(client.A.toggleEquip(affordable.id).equipped, true);
    await client.S.saveAvatarToCloud(client.A.getState());

    // 3g. Teacher dashboard, wrongLogs, config save, wallet adjust, unlock avatar, reset PIN, delete student, logout
    const dash = api({ action: 'teacher_dashboard', teacherId: tid, sessionToken, includeWrongLogs: false });
    assert.equal(dash.status, 'ok');
    assert.equal(dash.students.length, 2);
    assert.equal(dash.roster.length, 2);
    const wl = api({ action: 'teacher_dashboard', teacherId: tid, sessionToken, section: 'wrongLogs' });
    assert.equal(wl.status, 'ok');
    assert.ok(wl.wrongLogs.length >= 2);
    assert.equal(api({ action: 'save_config', teacherId: tid, sessionToken, config: { announcement: '期中複習', targetIsland: 'sys', taskLinkTitle: '講義', taskLinkUrl: 'https://example.org', mapSeason: 'christmas', unlockCitadel: true } }).status, 'ok');
    assert.equal(api({ action: 'save_config', teacherId: tid, sessionToken, config: { mapSeason: 'invalid_season' } }).status, 'error');
    assert.equal(api({ action: 'adjust_student_wallet', teacherId: tid, sessionToken, grade: 7, className: '701', seat: '1', resource: 'coins', delta: 50 }).status, 'ok');
    assert.equal(api({ action: 'unlock_student_avatar', teacherId: tid, sessionToken, grade: 7, className: '701', seat: '1' }).status, 'ok');
    assert.equal(api({ action: 'reset_student_pin', teacherId: tid, sessionToken, grade: 7, className: '701', seat: '1' }).status, 'ok');
    assert.equal(api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '測試小明', pinCode: '5678' }).status, 'need_pin_setup');
    const del = api({ action: 'delete_student_data', teacherId: tid, sessionToken, grade: 7, className: '701', seat: '1' });
    assert.equal(del.status, 'ok');
    assert.equal(del.deleted, true);
    const tSs = sim.teacherSs(tid);
    assert.equal(tSs.getSheetByName('Leaderboard').getDataRange().getValues().filter(r => r[0] === '7_701_1').length, 0);
    assert.equal(tSs.getSheetByName('QuizHistory').getDataRange().getValues().filter(r => String(r[0]) === '701' && Number(r[1]) === 1).length, 0);
    assert.equal(tSs.getSheetByName('StudentAccess').getDataRange().getValues().filter(r => r[0] === '7_701_1').length, 0);
    assert.equal(tSs.getSheetByName('WrongLogs').getDataRange().getValues().filter(r => String(r[2]) === '701' && Number(r[3]) === 1).length, 0);
    // Logout revokes token
    assert.equal(api({ action: 'teacher_logout', teacherId: tid, sessionToken }).status, 'ok');
    assert.equal(api({ action: 'teacher_dashboard', teacherId: tid, sessionToken }).status, 'unauthorized');
  }
  console.log('PASS full teacher-side & student-side automated feature matrix');

  /* ========================================================================
   * 4. Route 1: pre-create accounts, ScriptCache zero-sheet login, invalidation,
   *    HTML overload retry (SyntaxError), and 5-min boot localStorage cache
   * ======================================================================== */
  {
    const sim = system();
    const { gas, ss, realAuthenticateTeacher } = sim;
    const tSheet = ss.getSheetByName('Teachers');
    tSheet.rows = [['teacherId', 'schoolName', 'teacherName', 'account', 'passwordHash', 'sheetId', 'createdAt']];
    const readTeachers = () => tSheet.rows.slice(1).filter(r => r && r[0]).map(r => ({
      teacherId: String(r[0]), schoolName: r[1], teacherName: r[2],
      account: r[3], passwordHash: r[4], sheetId: r[5], createdAt: r[6]
    }));
    const scriptCache = new Map();
    let openSheetCalls = 0;
    gas.jsonOut_ = (v) => JSON.parse(JSON.stringify(v));
    gas.LockService = { getScriptLock: () => ({ tryLock() { return true; }, waitLock() {}, releaseLock() {} }) };
    gas.CacheService = {
      getScriptCache: () => ({
        get: (k) => scriptCache.has(k) ? scriptCache.get(k) : null,
        put: (k, v, ttl) => { assert.ok([60, 21600].includes(ttl), `unexpected ttl ${ttl}`); scriptCache.set(k, String(v)); },
        getAll: (keys) => Object.fromEntries(keys.filter(k => scriptCache.has(k)).map(k => [k, scriptCache.get(k)])),
        putAll: (obj, ttl) => { assert.ok([60, 21600].includes(ttl), `unexpected ttl ${ttl}`); for (const [k, v] of Object.entries(obj)) scriptCache.set(k, String(v)); },
        remove: (k) => scriptCache.delete(k)
      })
    };
    gas.SpreadsheetApp = {
      flush() {},
      create: () => {
        const nextId = gas.generateNextTeacherId_(ss);
        return { getId: () => 'sheet-' + nextId, getSheetByName: (n) => sim.teacherSs(nextId).getSheetByName(n) };
      },
      openById: () => ss
    };
    gas.initTeacherSpreadsheet_ = () => {};
    gas.listTeacherRecords_ = readTeachers;
    gas.findTeacherByAccount_ = (_, acct) => readTeachers().find(t => t.account === acct) || null;
    gas.openTeacherSpreadsheet_ = (t) => { openSheetCalls++; return sim.teacherSs(t.teacherId); };
    gas.teachersSheet_ = () => tSheet;
    gas.authenticateTeacher_ = realAuthenticateTeacher;
    const resolveMatch = fs.readFileSync('backend/gas_code.js', 'utf8').match(/function resolveStudentContext_\([\s\S]*?\n\}/);
    assert.ok(resolveMatch, 'resolveStudentContext_ found in gas_code.js');
    vm.runInContext(resolveMatch[0], gas);

    const api = (req) => gas.doPost({ postData: { contents: JSON.stringify(req) } });
    const reg = api({ action: 'register_teacher', schoolName: '壓測國中', teacherName: '林老師', account: 'r1_teacher', password: 'pw123456' });
    assert.equal(reg.status, 'ok', reg.message);
    const tid = reg.teacher.teacherId;
    const sessionToken = reg.session.sessionToken;
    const trMockSh = sim.teacherSs(tid).getSheetByName('Roster');
    trMockSh.getLastColumn = () => 3;

    const rSave = api({
      action: 'save_roster', teacherId: tid, sessionToken,
      rosterList: [
        { grade: 7, className: '701', seat: '1', name: '預建小明' },
        { grade: 7, className: '701', seat: '2', name: '已有帳號' },
        { grade: 7, className: '701', seat: '60', name: '預建大華' }
      ]
    });
    assert.equal(rSave.status, 'ok', rSave.message);

    // Seat 2 already set custom PIN 8888 before precreate
    const existing = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '2', name: '已有帳號', pinCode: '8888', isConfirmSetup: true });
    assert.equal(existing.status, 'ok');

    const pre = api({ action: 'precreate_student_accounts', teacherId: tid, sessionToken, defaultPinMode: 'class_seat' });
    assert.equal(pre.status, 'ok', pre.message);
    assert.equal(pre.createdCount, 2);
    assert.equal(pre.skippedExistingCount, 1);
    assert.equal(pre.warmedCount, 3);

    // Zero-spreadsheet logins from ScriptCache
    openSheetCalls = 0;
    const c1 = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '預建小明', pinCode: '70101' });
    assert.equal(c1.status, 'ok', c1.message);
    assert.equal(c1.fromCache, true);
    const c60 = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '60', name: '預建大華', pinCode: '70160' });
    assert.equal(c60.status, 'ok', c60.message);
    assert.equal(c60.fromCache, true);
    const c2 = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '2', name: '已有帳號', pinCode: '8888' });
    assert.equal(c2.status, 'ok', c2.message);
    assert.equal(c2.fromCache, true);
    assert.equal(api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '預建小明', pinCode: '9999' }).status, 'invalid_pin');
    assert.equal(api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '冒名者', pinCode: '70101' }).status, 'error');
    assert.equal(openSheetCalls, 0, 'cached student logins must not open teacher spreadsheet');

    // Mutation invalidation: adjust_student_wallet
    assert.equal(api({ action: 'adjust_student_wallet', teacherId: tid, sessionToken, grade: 7, className: '701', seat: '1', resource: 'coins', delta: 50 }).status, 'ok');
    const afterWallet = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '預建小明', pinCode: '70101' });
    assert.equal(afterWallet.status, 'ok');
    assert.equal(afterWallet.fromCache, undefined);
    assert.equal(afterWallet.student.avatar.starCoins, 50);

    // Mutation invalidation: save_roster rename immediately enforced
    assert.equal(api({
      action: 'save_roster', teacherId: tid, sessionToken, mode: 'merge',
      rosterList: [{ grade: 7, className: '701', seat: '1', name: '改名小明' }]
    }).status, 'ok');
    assert.equal(api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '預建小明', pinCode: '70101' }).status, 'error');
    const renamed = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '改名小明', pinCode: '70101' });
    assert.equal(renamed.status, 'ok');
    assert.equal(renamed.student.name, '改名小明');

    // Mutation invalidation: reset_student_pin revokes both PIN and cached StudentAccess token
    assert.equal(api({ action: 'reset_student_pin', teacherId: tid, sessionToken, grade: 7, className: '701', seat: '1' }).status, 'ok');
    assert.equal(api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '1', name: '改名小明', pinCode: '70101' }).status, 'need_pin_setup');
    assert.equal(api({ action: 'save_avatar', teacherId: tid, grade: 7, className: '701', seat: '1', name: '改名小明', studentToken: c1.student.studentToken, avatar: { presetLocked: true } }).status, 'student_session_expired');

    // Mutation invalidation: delete_student_data revokes cached token and requires setup
    assert.equal(api({ action: 'delete_student_data', teacherId: tid, sessionToken, grade: 7, className: '701', seat: '60' }).status, 'ok');
    assert.equal(api({ action: 'save_avatar', teacherId: tid, grade: 7, className: '701', seat: '60', name: '預建大華', studentToken: c60.student.studentToken, avatar: { presetLocked: true } }).status, 'student_session_expired');
    assert.equal(api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '60', name: '預建大華', pinCode: '70160' }).status, 'need_pin_setup');

    // warm_login_cache runs lock-free and populates cache
    const warm = api({ action: 'warm_login_cache', teacherId: tid, sessionToken });
    assert.equal(warm.status, 'ok');
    assert.equal(warm.ttlSeconds, 21600);
    assert.equal(warm.warmedCount, 1);

    // Frontend: postStudentLogin recovers from HTML SyntaxError (GAS overload) and HTTP 500
    let attempt = 0;
    const retryEvents = [];
    const retryClient = sim.load('?t=' + tid, new Map(), async (_u, opt) => {
      attempt++;
      if (attempt === 1) return { ok: true, json: async () => { throw new SyntaxError('Unexpected token <'); } };
      if (attempt === 2) return { ok: false, status: 500, json: async () => ({}) };
      const res = api(JSON.parse(opt.body));
      return { ok: true, json: async () => structuredClone(res) };
    });
    retryClient.document.addEventListener('ii:login-retry', (e) => retryEvents.push(e.detail.attempt));
    const retryLogin = await retryClient.S.login({ grade: 7, room: 1, seat: 2, name: '已有帳號', pinCode: '8888' });
    assert.equal(retryLogin.ok, true, retryLogin.msg);
    assert.deepEqual(retryEvents, [1, 2]);
    assert.equal(attempt, 3);

    // GAS + Store: change_student_pin rotates token, invalidates cache, rejects old PIN
    const oldTok = retryClient.S.profile.studentToken;
    assert.equal((await retryClient.S.changeStudentPin({ currentPin: '0000', newPin: '9876' })).ok, false);
    assert.equal((await retryClient.S.changeStudentPin({ currentPin: '8888', newPin: '8888' })).ok, false);
    const chg = await retryClient.S.changeStudentPin({ currentPin: '8888', newPin: '9876' });
    assert.equal(chg.ok, true, chg.msg);
    assert.notEqual(retryClient.S.profile.studentToken, oldTok);
    assert.equal(api({ action: 'save_avatar', teacherId: tid, grade: 7, className: '701', seat: '2', name: '已有帳號', studentToken: oldTok, avatar: { presetLocked: true } }).status, 'student_session_expired');
    assert.equal(api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '2', name: '已有帳號', pinCode: '8888' }).status, 'invalid_pin');
    const afterPinChange = api({ action: 'student_login', teacherId: tid, grade: 7, className: '701', seat: '2', name: '已有帳號', pinCode: '9876' });
    assert.equal(afterPinChange.status, 'ok');
    assert.equal(afterPinChange.student.studentToken, retryClient.S.profile.studentToken);

    // Frontend: fetchGasBoot caches in localStorage for 5 min and bypasses on force: true
    const bootStorage = new Map([['island_teacher_id', tid]]);
    let bootFetchCalls = 0;
    const bootTransport = async () => {
      bootFetchCalls++;
      return {
        ok: true,
        json: async () => ({
          status: 'ok', mode: 'init',
          teachersList: [{ teacherId: tid }],
          currentTeacher: { teacherId: tid, schoolName: '壓測國中', teacherName: '林老師' },
          config: { announcement: '測試公告' }
        })
      };
    };
    const tab1 = sim.load('?t=' + tid, bootStorage, bootTransport);
    await tab1.S.fetchGasBoot(tid);
    assert.equal(bootFetchCalls, 1);
    const tab2 = sim.load('?t=' + tid, bootStorage, bootTransport);
    const cachedBoot = await tab2.S.fetchGasBoot(tid);
    assert.equal(cachedBoot.config.announcement, '測試公告');
    assert.equal(bootFetchCalls, 1, 'second tab should reuse 5-min localStorage boot cache');
    await tab2.S.fetchGasBoot(tid, { force: true });
    assert.equal(bootFetchCalls, 2, 'force: true should bypass localStorage boot cache');
  }
  console.log('PASS Route 1 precreate, zero-sheet ScriptCache login, invalidation, SyntaxError/500 retry and boot cache');

  /* ========================================================================
   * Maintenance mode gate check
   * ======================================================================== */
  {
    const mainSrc = fs.readFileSync('main.js', 'utf8')
      .replace(/import\s+["']\.\/config\.js["'];?/, '')
      .replace('import("./bootstrap.js")', 'loadBootstrap()');
    const makeNode = (tag) => {
      const node = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        textContent: '',
        attrs: {},
        children: [],
        setAttribute(k, v) { this.attrs[k] = String(v); },
        append(...items) { this.children.push(...items); },
        replaceChildren(...items) { this.children = [...items]; }
      };
      return node;
    };
    const collectText = (node) => [node.textContent || '', ...(node.children || []).map(collectText)].join(' ');

    const runMain = (appConfig) => {
      let bootstrapLoads = 0;
      const body = makeNode('body');
      const document = {
        title: '資訊課程島',
        body,
        createElement: (tag) => makeNode(tag)
      };
      const ctx = vm.createContext({
        window: { APP_CONFIG: appConfig },
        document,
        loadBootstrap: () => { bootstrapLoads++; return Promise.resolve(); }
      });
      vm.runInContext(mainSrc, ctx, { filename: 'main.js' });
      return { bootstrapLoads, document };
    };

    const customNotice = '目前正在更新七大島教材內容。';
    const locked = runMain({ MAINTENANCE_MODE: true, MAINTENANCE_NOTICE: customNotice });
    assert.equal(locked.bootstrapLoads, 0, 'maintenance mode must not load bootstrap.js');
    assert.equal(locked.document.title, '資訊課程島｜網站維護中');
    assert.equal(locked.document.body.className, 'maintenance-mode');
    assert.equal(locked.document.body.children.length, 1);
    assert.equal(locked.document.body.children[0].tagName, 'MAIN');
    assert.equal(locked.document.body.children[0].className, 'maintenance-screen');
    assert.ok(collectText(locked.document.body).includes(customNotice), 'maintenance notice should render in DOM');

    const open = runMain({ MAINTENANCE_MODE: false });
    assert.equal(open.bootstrapLoads, 1, 'normal mode must load bootstrap.js');
    assert.notEqual(open.document.body.className, 'maintenance-mode');
  }
  console.log('PASS maintenance mode gate locks down UI when enabled and loads bootstrap.js when disabled');
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
