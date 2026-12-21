const fs=require('fs'),vm=require('vm'), assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8');
class Sheet{
 constructor(){this.rows=[[]];}
 getLastRow(){return this.rows.length}
 getRange(row,col,height=1,width=1){return {
  getValues:()=>this.rows.slice(row-1,row-1+height).map(r=>structuredClone(r.slice(col-1,col-1+width))),
  clearContent:()=>{for(let i=row-1;i<row-1+height;i++)this.rows[i].fill("",col-1,col-1+width)},setNumberFormat(){return this},setValue:(v)=>{this.rows[row-1]??=[];this.rows[row-1][col-1]=v},setValues:arr=>{for(const [i,rr] of arr.entries()){this.rows[row-1+i]??=[];for(const [j,v] of rr.entries())this.rows[row-1+i][col-1+j]=v}}}}
 getDataRange(){return {getValues:()=>structuredClone(this.rows)}}
 deleteRow(i){this.rows.splice(i-1,1)}
 deleteRows(i,count){this.rows.splice(i-1,count)}
 appendRow(row){this.rows.push(row)}
}
let count=0;
function system() {
 const db=new Map(), ss={getSheetByName:n=>{if(!db.has(n))db.set(n,new Sheet());return db.get(n)}};
 const teachers=new Map([['A',ss]]);
 const teacherSs=id=>{if(!teachers.has(id)) {const sheets=new Map();teachers.set(id,{getSheetByName:n=>{if(!sheets.has(n))sheets.set(n,new Sheet());return sheets.get(n)}})}return teachers.get(id)};
 const gas=vm.createContext({console,Utilities:{getUuid:()=>require('node:crypto').randomUUID(),DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,value)=>Array.from(require('node:crypto').createHash('sha256').update(value).digest())},SpreadsheetApp:{flush(){}}});
 vm.runInContext(read('backend/gas_code.js'),gas);
 const realAuthenticateTeacher = gas.authenticateTeacher_;
 Object.assign(gas,{sheetOn_:(s,n)=>s.getSheetByName(n),masterSs_:()=>ss,leaderboardSheetOn_:target=>target.getSheetByName('Leaderboard'),now_:()=>new Date().toISOString(),resolveStudentContext_:req=>({targetSs:teacherSs(req.teacherId||'A'),teacherId:req.teacherId||'A'}),authenticateTeacher_:req=>({ok:true,targetSs:teacherSs(req.teacherId||'A'),teacher:{teacherId:req.teacherId||'A'}}),upsertGlobalLeaderboard_:()=>{}});
 const store=new Map([['island_teacher_id','A']]);
 const storageFor=store=>({getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),key:i=>[...store.keys()][i],get length(){return store.size},removeItem:k=>store.delete(k)});
 const localStorage=storageFor(store);
 const args={grade:7,room:1,seat:3,name:'模擬學生',pinCode:'mock',isConfirmSetup:true};
 const key={grade:7,className:'701',seat:3,studentKey:'7_701_3',name:args.name};
 const post=req=>gas.dispatchPost_(structuredClone(req));
 const requests=[];
 let drop=false,hold=false,previous=null;
 const load=(search='',isolatedStorage,transport)=>{
 const window={location:{search},APP_CONFIG:{API_URL:'',LEADERBOARD_URL:'local_mock'}};
 const ctx=vm.createContext({window,console:{log(){},warn(){},error:console.error},localStorage:isolatedStorage?storageFor(isolatedStorage):localStorage,document:new EventTarget(),CustomEvent,setTimeout,clearTimeout,URLSearchParams,AbortController,fetch:async(_u,opt)=>{
 if(transport)return transport(_u,opt);
 const req=JSON.parse(opt.body);requests.push(req);
 if(drop && (!req.action || req.action === 'save_avatar'))throw Error('offline');
 if(hold && !req.action){previous=req;return {ok:true,json:async()=>({status:'ok'})}}
 const res=post(req);return {ok:true,json:async()=>structuredClone(res)}
 }});
 const files=['js/studentStorage.js', ...require('../tools/content-files.cjs').all,
  'js/completion.js','js/store.js','js/avatarGearCatalog.js','js/avatarSystem.js'];
 for(const f of files) vm.runInContext(read(f).replace(/^export function /gm,'function '),ctx,{filename:f});
 const S=window.Store,A=window.AvatarSystem;
 const login=async()=>{const res=await S.login(args);assert.ok(res.ok,res.msg)};
 const quiz=async (u='sys-1',d='easy',n=3)=>{
 const total=window.CONTENT[u].quiz.levels[d].questions.length, score=Math.round(n/total*100), island=u.split('-')[0];
 const ev={ts:Date.now()+(++count),type:'quiz',unit:u,unitId:u,island,difficulty:d,quizDifficulty:d,score,total,correct:n,wrongQuestions: n<total?[u+'::'+d+'::'+n]:[]};
 const stageToken=u+':'+d;
 if(score>=60&&A.isAvatarLocked()&&!window.CompletionCenter.extractPassedStageSet(S.events()).has(stageToken))A.recordQuizVoucher(stageToken);
 const result=S.addEvent(ev, {deferLeaderboard:true});A.evaluateBonusRewards({kind:'quiz',unitId:u,difficulty:d,stageToken,score,islandId:island,events:S.events()});
 await result; await S.uploadLeaderboardScore(S.profile, {unitId:u,difficulty:d,wrongQuestions:ev.wrongQuestions,quizAttemptId:ev.eid},{force:true});
 };
 const state=()=>JSON.parse(JSON.stringify({score:A.quizStats().totalScore,coins:A.wallet().coins,tickets:A.wallet().avail,progress:S.collectCompletedProgress(S.profile),history:S.events().map(e=>e.unit+' '+e.difficulty+' '+e.correct+'/'+e.total+'='+e.score)}));
 return {window,A,S,quiz,login,state,document:ctx.document};
 };
 return {db,ss,gas,load,post,requests,key,teacherSs,realAuthenticateTeacher,setDrop:v=>drop=v,setHold:v=>hold=v,resume:()=>post(previous),avatar:()=>JSON.parse(ss.getSheetByName('Leaderboard').rows[1][9])};
}

async function run() {
 {
   const sim = system();
   const readConfig = id => sim.gas.getConfigData_(sim.teacherSs(id));
   const save = config => sim.post({ action: "save_config", teacherId: "A", config });
   // Existing Config sheets and older clients may still carry a retired appearance setting.
   sim.teacherSs("A").getSheetByName("Config").appendRow(["artTheme", "classic"]);
   assert.ok(!("artTheme" in readConfig("A")));
   const p = sim.load("?t=A");
   await p.login();
   p.A.lockPreset();
   await p.quiz("sys-1", "easy", 3);
   const before = p.state();
   save({ announcement: "test", unlockCitadel: "true" });
   assert.ok(!("artTheme" in save({ artTheme: "classic" }).config));
   assert.equal(readConfig("A").announcement, "test");
   assert.equal(readConfig("A").unlockCitadel, "true");
   assert.equal(readConfig("B").announcement, "");
   assert.equal(readConfig("B").unlockCitadel, "false");
   save({ announcement: "" });
   assert.equal(readConfig("A").announcement, "");
   assert.equal(readConfig("A").unlockCitadel, "true");
   p.S.logout();
   await p.login();
   assert.deepEqual(p.state(), before);
   sim.gas.authenticateTeacher_ = () => ({ ok: false });
   assert.equal(save({ unlockCitadel: "false" }).status, "unauthorized");
   assert.equal(readConfig("A").unlockCitadel, "true");
   console.log("PASS retired theme ignored, teacher config isolation and student progress");
 }

 const sim=system(), p=sim.load(); await p.login(); p.A.lockPreset();
 await p.quiz('sys-1','easy',2); await p.quiz('sys-2','hard',5); await p.quiz('code-1','medium',2);
 const before=p.state();p.S.logout();await p.login();assert.deepEqual(p.state(),before);
 // A fresh browser must restore failed attempts, answer detail, and original question counts.
 const fresh=sim.load();await fresh.login();assert.deepEqual(fresh.state(),before);
 assert.equal(fresh.state().score,217);
 // Repeated delivery is idempotent for attempt history.
 const req=sim.requests.filter(r=>!r.action).at(-1);sim.post(req);sim.post(req);
 assert.equal(sim.ss.getSheetByName('QuizHistory').rows.length-1,3);
 console.log('PASS exact history, failed attempt, fresh browser, duplicate delivery');
 {
 const sim=system(),p=sim.load();await p.login();p.A.lockPreset();
 for(const [d,n] of [['easy',3],['medium',4],['hard',5]])await p.quiz('sys-1',d,n);
 assert.equal(p.state().coins,85);
 const old=structuredClone(sim.requests.filter(r=>!r.action).at(-1));
 const before=p.state();p.S.logout();sim.post({action:'unlock_student_avatar',...sim.key});await p.login();
 const next=p.A.HAIR_STYLES.find(h=>h.id!==p.A.getState().presetId).id;
 assert.equal(p.A.setLook('hair',next).ok,true);assert.equal(p.A.lockPreset().ok,true);
 assert.equal(p.A.getState().presetId,next);assert.deepEqual(p.state(),before);
 await p.S.saveAvatarToCloud(p.A.getState()); sim.post(old);
 assert.equal(sim.avatar().presetId,next); assert.equal(sim.avatar().starCoins,85);
 assert.equal(sim.post({action:'adjust_student_wallet',resource:'easy',delta:-1,...sim.key}).status,'ok');
 p.S.logout();await p.login();assert.equal(p.state().coins,85);assert.equal(p.state().tickets.easy,0);
 console.log('PASS teacher reselection, retained rewards, stale write, teacher deduction');
 }
 {
 const sim=system(),p=sim.load();await p.login();p.A.lockPreset();
 sim.setDrop(true);p.A.answerNpc(Object.values(p.A.NPC_QUIZ)[0][0].id);
 await p.quiz('sys-1','easy',2);p.S.logout();sim.setDrop(false);await p.login();
 assert.equal(p.state().coins,25);assert.equal(p.state().history[0],'sys-1 easy 2/3=67');
 assert.equal(sim.avatar().starCoins,25);
 console.log('PASS offline attempt and avatar queue survive immediate logout');
 }
 {
 const sim=system(),p=sim.load();await p.login();p.A.lockPreset();await p.quiz('sys-1','easy',3);
 sim.ss.getSheetByName('QuizHistory').rows=[[]];p.S.logout();await p.login();
 assert.equal(p.state().score,100);assert.equal(p.S.events()[0].score,null);
 assert.equal(p.S.events()[0].legacyProgressOnly,true);assert.equal(p.state().tickets.easy,1);
 assert.equal(p.S.buildLeaderboardPayload(p.S.profile).payload.quizEvents.length,0);
 console.log('PASS legacy progress retains cloud totals without inventing scores');
 }
 {
 const sim=system(),a=sim.load('?t=A');await a.login();a.A.lockPreset();await a.quiz();
 const oldRequest=structuredClone(sim.requests.filter(r=>!r.action).at(-1));
 const oldAvatar=structuredClone(sim.requests.filter(r=>r.action==='save_avatar').at(-1));
 sim.ss.getSheetByName('Roster').appendRow(['701',3,'模擬學生']);
 assert.equal(sim.post({action:'delete_student_data',...sim.key,studentKey:'7_701_4'}).status,'error');
 assert.equal(sim.ss.getSheetByName('Leaderboard').rows.length,2);
 const result=sim.post({action:'delete_student_data',...sim.key});assert.equal(result.status,'ok');
 assert.equal(sim.ss.getSheetByName('QuizHistory').rows.length,1);
 assert.equal(sim.ss.getSheetByName('StudentAccess').rows.length,1);
 assert.equal(sim.ss.getSheetByName('Roster').rows.length,2);
 for(const req of [oldRequest,oldAvatar,{...oldRequest,studentToken:undefined}])assert.equal(sim.post(req).status,'student_session_expired');
 assert.equal(sim.ss.getSheetByName('Leaderboard').rows.length,1);
 await a.login();assert.notEqual(a.S.profile.studentToken,oldRequest.studentToken);
 assert.equal(a.state().history.length,0);
 assert.equal(sim.post(oldRequest).status,'student_session_expired');
 console.log('PASS deletion revokes stale/offline writes, fresh PIN setup, protected roster');
 }
 {
 const sim=system(),a=sim.load('?t=A');await a.login();a.A.lockPreset();await a.quiz();
 sim.setDrop(true);await a.quiz('sys-2');assert.ok(a.S.getPendingLeaderboardUploads().length);
 const before=a.state(), b=sim.load('?t=B');assert.equal(b.S.profile,null);
 sim.setDrop(false);await b.login();assert.equal(b.state().history.length,0);
 assert.equal(b.S.getPendingLeaderboardUploads().length,0);
 assert.equal(a.S.getTeacherId(),'A');assert.equal(b.S.getTeacherId(),'B');
 b.A.lockPreset();await b.quiz('data-1');
 await a.S.flushLeaderboardPending();assert.deepEqual(a.state(),before);
 assert.deepEqual(b.state().progress,['data-1:easy']);
 const req=sim.requests.find(r=>!r.action&&r.teacherId==='A');
 assert.equal(sim.post({...req,teacherId:'B'}).status,'student_session_expired');
 a.S.setTeacherId('B');assert.equal(a.S.profile,null);assert.equal(a.S.getTeacherId(),'B');
 console.log('PASS teacher namespaces, independent tabs, offline queue isolation, cross-teacher token rejection');
 }

 {
 const sim=system(),p=sim.load('?t=A');await p.login();p.A.lockPreset();sim.setDrop(true);await p.quiz('sys-1','easy',2);
 sim.setDrop(false);await Promise.all([p.S.flushLeaderboardPending(),p.S.flushLeaderboardPending()]);
 const req=sim.requests.filter(r=>!r.action).at(-1);sim.post(req);sim.post(req);
 assert.equal(sim.ss.getSheetByName('WrongLogs').rows.length-1,1);
 console.log('PASS concurrent retries and repeated delivery do not duplicate wrong answers');
 }

}
module.exports = { system };
if (require.main === module) run().catch(e=>{console.error(e);process.exitCode=1});
