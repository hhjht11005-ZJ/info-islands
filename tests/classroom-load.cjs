const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
const {system}=require('./student-records.cjs');
const N=50, sim=system(),{gas}=sim, reports=[];
let reserved=false,held=false,serviceMs=180,counts={},responses={};
gas.jsonOut_=v=>JSON.parse(JSON.stringify(v));
gas.LockService={getScriptLock:()=>({
 tryLock(){if(held)return false;held=true;return true},
 releaseLock(){held=false}
})};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const server=http.createServer(async(req,res)=>{
 let body='';for await(const b of req)body+=b;
 const data=JSON.parse(body),key=data.seat;
 counts[key]=(counts[key]||0)+1;
 let result;
 if(reserved) {
   held=true;
   result=gas.doPost({postData:{contents:body}});
   held=false;
 } else {
   reserved=true;
   try {
     await delay(serviceMs);
     result=gas.doPost({postData:{contents:body}});
   } finally {reserved=false}
 }
 responses[result.status]=(responses[result.status]||0)+1;
 res.writeHead(200,{'content-type':'application/json'});
 res.end(JSON.stringify(result));
});
async function wave(name,ms) {
 serviceMs=ms;counts={};responses={};
 const endpoint='http://127.0.0.1:'+server.address().port;
 const browsers=Array.from({length:N},()=>sim.load('?t=A',new Map(),(_,options)=>fetch(endpoint,options)));
 const start=performance.now();
 const results=await Promise.all(browsers.map(async(b,i)=>{
  const t=performance.now();
  const r=await b.S.login({grade:7,room:1,seat:i+1,name:'負載測試'+(i+1),pinCode:'1234',isConfirmSetup:true});
  return {seat:i+1,ok:r.ok,status:r.status,ms:Math.round(performance.now()-t),attempts:counts[String(i+1)]};
 }));
 const times=results.map(r=>r.ms).sort((a,b)=>a-b);
 const report={scenario:name,clients:N,simulatedCriticalSectionMs:ms,success:results.filter(r=>r.ok).length,
  failed:results.filter(r=>!r.ok).length,elapsedMs:Math.round(performance.now()-start),
  medianMs:times[24],p95Ms:times[47],maxMs:times[49],responses,results};
 assert.equal(report.success,N,JSON.stringify(report));
 assert.equal(sim.ss.getSheetByName('Leaderboard').getLastRow(),N+1);
 assert.equal(sim.ss.getSheetByName('StudentAccess').getLastRow(),N+1);
 assert.equal(new Set(browsers.map(b=>b.S.profile.studentToken)).size,N);
 reports.push(report);
 console.log(JSON.stringify({...report,results:undefined}));
}
async function wave100() {
 const C=100, sim100=system(), g=sim100.gas;
 const tSheet=sim100.ss.getSheetByName('Teachers');
 tSheet.rows=[['teacherId','schoolName','teacherName','account','passwordHash','sheetId','createdAt']];
 const readTeachers=()=>tSheet.rows.slice(1).filter(r=>r&&r[0]).map(r=>({
  teacherId:String(r[0]),schoolName:r[1],teacherName:r[2],account:r[3],passwordHash:r[4],sheetId:r[5],createdAt:r[6]
 }));
 const cacheMap=new Map();
 let openCalls=0,inFlight=0,overloads=0;
 g.jsonOut_=v=>JSON.parse(JSON.stringify(v));
 g.LockService={getScriptLock:()=>({tryLock(){return true},waitLock(){},releaseLock(){}})};
 g.CacheService={getScriptCache:()=>({
  get:k=>cacheMap.has(k)?cacheMap.get(k):null,
  put:(k,v,ttl)=>{assert([60,21600].includes(ttl));cacheMap.set(k,String(v))},
  getAll:keys=>Object.fromEntries(keys.filter(k=>cacheMap.has(k)).map(k=>[k,cacheMap.get(k)])),
  putAll:(obj,ttl)=>{assert([60,21600].includes(ttl));for(const [k,v] of Object.entries(obj))cacheMap.set(k,String(v))},
  remove:k=>cacheMap.delete(k)
 })};
 g.SpreadsheetApp={flush(){},create:()=>({getId:()=>'sheet-T1001',getSheetByName:n=>sim100.teacherSs('T1001').getSheetByName(n)}),openById:()=>sim100.ss};
 g.initTeacherSpreadsheet_=()=>{};
 g.listTeacherRecords_=readTeachers;
 g.findTeacherByAccount_=(_,a)=>readTeachers().find(t=>t.account===a)||null;
 g.openTeacherSpreadsheet_=t=>{openCalls++;return sim100.teacherSs(t.teacherId)};
 g.teachersSheet_=()=>tSheet;
 g.authenticateTeacher_=sim100.realAuthenticateTeacher;
 const resolveMatch=fs.readFileSync('backend/gas_code.js','utf8').match(/function resolveStudentContext_\([\s\S]*?\n\}/);
 require('node:vm').runInContext(resolveMatch[0],g);
 const post=d=>g.doPost({postData:{contents:JSON.stringify(d)}});
 const reg=post({action:'register_teacher',schoolName:'百人國中',teacherName:'測試師',account:'load100',password:'pw123456'});
 assert.equal(reg.status,'ok',reg.message);
 const tid=reg.teacher.teacherId,sessionToken=reg.session.sessionToken;
 const rosterList=[];
 for(const cls of ['701','702']) for(let s=1;s<=50;s++) rosterList.push({grade:7,className:cls,seat:String(s),name:`學生${cls}-${s}`});
 assert.equal(post({action:'save_roster',teacherId:tid,sessionToken,rosterList}).status,'ok');
 const pre=post({action:'precreate_student_accounts',teacherId:tid,sessionToken,defaultPinMode:'class_seat'});
 assert.equal(pre.status,'ok',pre.message);
 assert.equal(pre.createdCount,C);
 assert.equal(pre.warmedCount,C);
 openCalls=0;
 const respCounts={};
 const srv100=http.createServer(async(req,res)=>{
  let body='';for await(const b of req)body+=b;
  if(inFlight>=30){
   overloads++;
   respCounts['html_overload']=(respCounts['html_overload']||0)+1;
   res.writeHead(200,{'content-type':'text/html'});
   res.end('<!DOCTYPE html>Too many simultaneous invocations');
   return;
  }
  inFlight++;
  try{
   await delay(120);
   const out=g.doPost({postData:{contents:body}});
   respCounts[out.fromCache?'ok_cache':out.status]=(respCounts[out.fromCache?'ok_cache':out.status]||0)+1;
   res.writeHead(200,{'content-type':'application/json'});
   res.end(JSON.stringify(out));
  }finally{inFlight--}
 });
 await new Promise(r=>srv100.listen(0,'127.0.0.1',r));
 try{
  const endpoint='http://127.0.0.1:'+srv100.address().port;
  const browsers=Array.from({length:C},()=>sim100.load('?t='+tid,new Map([['island_teacher_id',tid]]),(_,opt)=>fetch(endpoint,opt)));
  const start=performance.now();
  const results=await Promise.all(browsers.map(async(b,i)=>{
   const cls=i<50?'701':'702', room=i<50?1:2, seat=(i%50)+1;
   const pin=cls+(seat<10?'0'+seat:String(seat));
   const t=performance.now();
   const r=await b.S.login({grade:7,room,seat,name:`學生${cls}-${seat}`,pinCode:pin});
   return {cls,seat,ok:r.ok,status:r.status,ms:Math.round(performance.now()-t)};
  }));
  const times=results.map(r=>r.ms).sort((a,b)=>a-b);
  const report={scenario:'100 pre-created & cache-warmed students together (30-concurrency GAS cap)',clients:C,
   success:results.filter(r=>r.ok).length,failed:results.filter(r=>!r.ok).length,
   elapsedMs:Math.round(performance.now()-start),medianMs:times[49],p95Ms:times[94],maxMs:times[99],
   openSpreadsheetCalls:openCalls,overloads,responses:respCounts};
  assert.equal(report.success,C,JSON.stringify(report));
  assert.equal(openCalls,0,'all 100 warmed logins must skip opening teacher spreadsheet');
  assert.equal(new Set(browsers.map(b=>b.S.profile.studentToken)).size,C);
  reports.push(report);
  console.log(JSON.stringify(report));
 }finally{srv100.closeAllConnections();srv100.close()}
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try {
  await wave('50 first PIN setups together',180);
  await wave('50 returning students together',180);
  await wave('50 returning students with slower backend',600);
  await wave100();
  const output=process.argv[2];
  if(output)fs.writeFileSync(output,JSON.stringify({testType:'local HTTP simulation using real Store and GAS code, not deployed Google infrastructure',reports},null,2));
 }finally{server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
