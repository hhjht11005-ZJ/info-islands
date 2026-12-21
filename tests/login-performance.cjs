const assert = require('node:assert/strict');
const { system } = require('./student-records.cjs');

const { gas, ss, realAuthenticateTeacher } = system();
const sheet = name => ss.getSheetByName(name);
let locked = false;
gas.LockService = { getScriptLock: () => ({
  tryLock() { if (locked) return false; locked = true; return true; },
  waitLock() { assert.equal(locked, false); locked = true; },
  releaseLock() { locked = false; }
}) };
gas.jsonOut_ = value => JSON.parse(JSON.stringify(value));
function post(req) {
  const result = gas.doPost({ postData: { contents: JSON.stringify(req) } });
  assert.equal(locked, false);
  assert.notEqual(result.status, 'error', result.message);
  return result;
}
const teacher = { teacherId: 'A', account: 'example', passwordHash: gas.hashPassword_('test') };
gas.listTeacherRecords_ = () => [teacher];
gas.openTeacherSpreadsheet_ = () => ss;
gas.authenticateTeacher_ = realAuthenticateTeacher;
sheet('Config').appendRow(['announcement', '測試']);
const boot = gas.doGet({ parameter: { t: 'A', mode: 'init' } });
assert.equal(boot.status, 'ok');
assert.equal(boot.currentTeacher.teacherId, 'A');
assert.equal(boot.config.announcement, '測試');
assert(!('data' in boot || 'globalData' in boot));
assert('globalData' in gas.doGet({ parameter: { teacherId: 'A' } }));
console.log('PASS lightweight startup includes config and leaves both leaderboards on demand');

const sessions = sheet('TeacherSessions');
for (const expiry of [1, 2, Date.now() + 60000, 3]) sessions.appendRow(['old', 'A', expiry]);
const wrong = sheet('WrongLogs');
wrong.appendRow(['', '7', '701', 3, 'student', 'sys-1', 'easy', 'q1']);
let logReads = 0;
const read = wrong.getDataRange.bind(wrong);
wrong.getDataRange = () => { logReads++; return read(); };
const login = {action: 'teacher_login', account: teacher.account, password: 'test'};
const dashboard = post({ ...login, includeWrongLogs: false });
assert.equal(dashboard.status, 'ok');
assert.equal(dashboard.wrongLogsDeferred, true);
assert.equal(logReads, 0);
assert.equal(sessions.getLastRow(), 3);
const details = { action: 'teacher_dashboard', section: 'wrongLogs', sessionToken: dashboard.session.sessionToken };
assert.equal(post({ ...details, teacherId: 'B' }).status, 'unauthorized');
assert.equal(logReads, 0);
const logs = post({ ...details, teacherId: 'A' });
assert.equal(logs.wrongLogs.length, 1);
assert(!('students' in logs));
assert.equal(post(login).wrongLogs.length, 1);
console.log('PASS teacher login skips wrong logs, checks credentials on demand and supports earlier clients');

const student = {action:'student_login', teacherId:'A', className:'701', grade:'7', seat:'3', name:'模擬學生', pinCode:'mock'};
const first = post({ ...student, isConfirmSetup:true });
assert.equal(first.status, 'ok');
const history = sheet('QuizHistory');
const leaderboard = sheet('Leaderboard');
for (let i = 0; i < 600; i++) {
  history.appendRow(['702', 3, i, '{"eid":"other"}']);
  if (i < 100) leaderboard.appendRow(['other-' + i, 7, '702', 1, 'other']);
}
history.appendRow(['701', 3, 'a', '{"eid":"a"}']);
history.appendRow(['701', 4, 'b', '{"eid":"b"}']);
history.appendRow(['701', 3, 'c', '{"eid":"c"}']);
for (const table of [leaderboard, history]) {
  table.getDataRange = () => { throw Error('unexpected full sheet read'); };
}
let historyReads = 0;
const range = history.getRange.bind(history);
history.getRange = (...args) => { historyReads++; return range(...args); };
assert.equal(post({ ...student, pinCode: 'wrong' }).status,'invalid_pin');
assert.equal(historyReads, 0);
const back = post(student);
assert.equal(back.student.studentToken, first.student.studentToken);
assert.deepEqual(back.student.quizEvents.map(event => event.eid), ['a','c']);
assert.equal(historyReads, 2);
console.log('PASS returning student reads bounded ranges and only restores matching class and seat after PIN verification');

async function sharedComputer() {
  const sim = system();
  const client = sim.load('?t=A');
  await client.login();
  sim.setDrop(true);
  client.A.lockPreset();
  await client.quiz();
  await client.S.saveAvatarToCloud(client.A.getState());
  client.S.logout();
  sim.setDrop(false);
  sim.requests.length = 0;
  const result = await client.S.login({ grade:7, room:1, seat:4, name:'另一位學生', pinCode:'test', isConfirmSetup:true });
  assert.equal(result.ok, true);
  assert.equal(sim.requests[0].action, 'student_login');
  assert.equal(Number(sim.requests[0].seat), 4);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(sim.requests.some(r => r.action === 'save_avatar' && Number(r.seat) === 3));
  assert.ok(sim.ss.getSheetByName('QuizHistory').rows.some(r => Number(r[1]) === 3));
  assert.equal(client.S.events().length, 0);
  console.log('PASS shared computer starts next login before retrying another student’s uploads');
}
sharedComputer().catch(error => { console.error(error); process.exitCode = 1; });

{
  const { gas, post } = system();
  const entries = new Map();
  let reads = 0;
  gas.jsonOut_ = v => JSON.parse(JSON.stringify(v));
  gas.CacheService = { getScriptCache: () => ({
    get: k => entries.get(k),
    put: (k,v,ttl) => { assert([60,21600].includes(ttl)); entries.set(k,v); }
  }) };
  gas.listTeacherRecords_ = () => {
    reads++;
    return ['A','B'].map(teacherId => ({ teacherId, passwordHash:'private' }));
  };
  gas.openTeacherSpreadsheet_ = teacher => gas.authenticateTeacher_(teacher).targetSs;
  const init = (t,mode='init') => gas.doGet({parameter:{mode,t}});
  const save = (teacherId,announcement) => post({action:'save_config',teacherId,config:{announcement}});
  save('A','A1'); save('B','B1');
  assert.equal(init('A').config.announcement,'A1');
  assert.equal(init('A').config.announcement,'A1');
  assert.equal(reads,1);
  assert.equal(init('B').config.announcement,'B1');
  assert.equal(init('A','boot').config,undefined);
  assert(![...entries.values()].some(v=>v.includes('private')));
  save('A','A2');
  assert.equal(init('A').config.announcement,'A2');
  assert.equal(init('B').config.announcement,'B1');
  gas.CacheService.getScriptCache = () => {throw Error('unavailable')};
  assert.equal(init('A').config.announcement,'A2');
  console.log('PASS public boot cache hit, isolation, invalidation and service fallback');
}
