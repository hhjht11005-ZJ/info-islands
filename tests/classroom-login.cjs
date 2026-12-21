const assert = require('node:assert/strict');
const { system } = require('./student-records.cjs');
async function run() {
  const sim = system(), {gas} = sim;
  let held = true, flushes = 0;
  gas.jsonOut_ = v => JSON.parse(JSON.stringify(v));
  gas.SpreadsheetApp.flush = () => { flushes++; };
  gas.LockService = { getScriptLock: () => ({
    tryLock(ms) { assert.equal(ms,200); if(held) return false; held=true; return true; },
    releaseLock() { assert(held); held=false; },
    waitLock() { throw Error('Login must not wait on a long lock'); }
  }) };
  const req = seat => ({action:'student_login',teacherId:'A',grade:'7',className:'701',seat:String(seat),name:'學生'+seat,pinCode:'1234',isConfirmSetup:true});
  const post = data => gas.doPost({postData:{contents:JSON.stringify(data)}});
  for(let i=1;i<=30;i++) assert.equal(post(req(i)).status,'busy');
  assert.equal(flushes,0);
  held=false;
  const history=gas.quizHistory_;
  gas.quizHistory_=function(...args) {
    assert.equal(held,false,'History must be read after releasing the write lock');
    return history(...args);
  };
  const tokens=new Set();
  for(let i=1;i<=30;i++) {
    const data=post(req(i));
    assert.equal(data.status,'ok',data.message);
    tokens.add(data.student.studentToken);
    assert.equal(data.student.seat,String(i));
  }
  assert.equal(tokens.size,30);
  for(let i=1;i<=30;i++) assert.equal(post(req(i)).status,'ok');
  assert.equal(sim.ss.getSheetByName('Leaderboard').getLastRow(),31);
  assert.equal(sim.ss.getSheetByName('StudentAccess').getLastRow(),31);
  assert.equal(post({...req(1),pinCode:'4321'}).status,'invalid_pin');
  console.log('PASS 30 busy logins, released lock, unique accounts, idempotent retries and PIN validation');

  const clients=system(), original=clients.gas.dispatchPost_;
  const attempts=new Map();
  clients.gas.dispatchPost_=function(data) {
    if(data.action==='student_login') {
      const key=String(data.seat);
      const n=(attempts.get(key)||0)+1; attempts.set(key,n);
      if(n===1) return Number(key)%2
        ? {status:'busy'}
        : {status:'error',message:'伺服器錯誤:Exception: Lock timeout: another process was holding the lock for too long.'};
    }
    return original(data);
  };
  const browsers=Array.from({length:30},()=>clients.load('?t=A',new Map()));
  const results=await Promise.all(browsers.map((b,i)=>b.S.login({grade:7,room:1,seat:i+1,name:'學生'+(i+1),pinCode:'1234',isConfirmSetup:true})));
  assert(results.every(r=>r.ok),JSON.stringify(results));
  assert.equal(attempts.size,30);
  assert([...attempts.values()].every(n=>n===2));
  assert.equal(clients.ss.getSheetByName('Leaderboard').getLastRow(),31);
  assert.equal(new Set(browsers.map(b=>b.S.profile.studentToken)).size,30);
  console.log('PASS 30 independent browsers logging in together recover from busy or legacy lock timeout without duplicate students');
}
run().catch(e=>{console.error(e);process.exitCode=1});
