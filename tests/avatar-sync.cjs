const assert = require('node:assert/strict');
const { system } = require('./student-records.cjs');

async function run() {
  const sim = system();
  const a = sim.load('?t=A', new Map());
  const bStorage = new Map();
  const b = sim.load('?t=A', bStorage);
  await a.login();
  a.A.lockPreset();
  await a.quiz('sys-1', 'easy', 3);
  await a.S.saveAvatarToCloud(a.A.getState());
  await b.login();
  const stale = structuredClone(b.A.getState());
  assert.ok(stale.serverRevision > 0, 'login preserves the server revision');

  await a.quiz('sys-1', 'medium', 4);
  await a.quiz('sys-1', 'hard', 5);
  await a.S.saveAvatarToCloud(a.A.getState());
  const latest = sim.avatar();
  assert.ok(latest.starCoins > stale.starCoins);
  let conflicts = 0;
  b.document.addEventListener('ii:avatar-sync-conflict', () => conflicts++);
  // A later device clock must not turn an old snapshot into the newest state.
  stale.syncVersion = Date.now() + 86400000;
  assert.equal((await b.S.saveAvatarToCloud(stale)).ok, false);
  assert.deepEqual(sim.avatar(), latest);
  assert.equal(conflicts, 1);
  assert.deepEqual(JSON.parse(bStorage.get('ii:tenant:A:ii:avatar:pending:v1')), {});
  assert.equal((await b.S.saveAvatarToCloud(stale)).status, 'avatar_conflict');

  // A quiz from the conflicting device is still saved, with its own history.
  await b.quiz('code-1', 'easy', 3);
  assert.deepEqual(sim.avatar(), latest);
  assert.ok(sim.ss.getSheetByName('QuizHistory').rows.some(r => String(r[3]).includes('code-1')));
  await b.login();
  assert.equal(b.A.getState().serverRevision, latest.serverRevision);
  assert.equal((await b.S.saveAvatarToCloud(b.A.getState())).ok, true);
  console.log('PASS independent devices, clock skew, conflict notice, queue cleanup, quiz preservation and relogin');

  const reloaded = sim.load('?t=A', bStorage);
  assert.equal((await reloaded.S.saveAvatarToCloud(reloaded.A.getState())).ok, true);
  console.log('PASS browser reload retains its writer and can continue syncing');

  // Teacher updates terminate the current writer's baseline, including a
  // writer that keeps sending newer local timestamps after a wallet deduction.
  const teacherKey = { teacherId: 'A', grade: 7, className: '701', seat: 3 };
  assert.equal(sim.post({ action: 'adjust_student_wallet', resource: 'easy', delta: -1, ...teacherKey }).status, 'ok');
  const adjusted = sim.avatar();
  assert.equal((await b.S.saveAvatarToCloud(b.A.getState())).ok, false);
  assert.deepEqual(sim.avatar(), adjusted);
  await b.login();
  assert.equal((await b.S.saveAvatarToCloud(b.A.getState())).ok, true);
  assert.equal(sim.avatar().vouchers.easy, adjusted.vouchers.easy);
  console.log('PASS teacher deduction cannot be undone by a stale active device');

  // Legacy clients have no revision metadata; they must never overwrite the
  // new record. The leaderboard route still accepts their quiz history.
  const req = structuredClone(sim.requests.filter(r => r.action === 'save_avatar').at(-1));
  delete req.avatar.syncWriter;
  delete req.avatar.serverRevision;
  const beforeLegacy = sim.avatar();
  assert.equal(sim.post(req).status, 'avatar_conflict');
  const result = sim.post({ ...req, action: undefined, totalScore: 300, crownCount: 1 });
  assert.equal(result.status, 'ok');
  assert.equal(result.avatarConflict, true);
  assert.deepEqual(sim.avatar(), beforeLegacy);
  console.log('PASS both write routes reject legacy avatar snapshots');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
