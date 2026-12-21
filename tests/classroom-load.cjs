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
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try {
  await wave('50 first PIN setups together',180);
  await wave('50 returning students together',180);
  await wave('50 returning students with slower backend',600);
  const output=process.argv[2];
  if(output)fs.writeFileSync(output,JSON.stringify({testType:'local HTTP simulation using real Store and GAS code, not deployed Google infrastructure',reports},null,2));
 }finally{server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
