const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
 const source = fs.readFileSync('js/animationModels.js', 'utf8');
 const {sortFrames,codeFrames,binaryValue,lessons} = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 for(const values of [[9,1,4,1],[1,2,3],[3,2,1],[5,5]]) {
  const frames=sortFrames(values);
  assert.deepEqual(frames.at(-1).values,[...values].sort((a,b)=>a-b));
  for(const f of frames)assert.deepEqual([...f.values].sort((a,b)=>a-b),[...values].sort((a,b)=>a-b));
  assert.equal(frames.at(-1).count,values.length*(values.length-1)/2);
  assert.deepEqual(frames[0].values,values);
 }
 for(let n=0;n<256;n++)assert.equal(binaryValue(n.toString(2).padStart(8,'0').split('').map(Number)),n);
 for(let n=1;n<=9;n++) {
  const frames=codeFrames(n);
  assert.equal(frames.at(-1).total,n*(n+1)/2);
  assert.equal(frames.filter(f=>f.line===2).length,n);
 }
 assert.equal(lessons.cpu.frames.at(-1)[3],'暫存器 A＝5');
 console.log('PASS animation sorting preserves values, binary covers all bytes and loop trace matches sums');
})().catch(error=>{console.error(error);process.exitCode=1;});
