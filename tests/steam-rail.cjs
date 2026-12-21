const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');

(async () => {
  const src = readFileSync('js/steamRail.js','utf8');
  const {railPoint,timetable,ids} = await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
  const stops = [], signals = [];
  let last;
  for (let tick=0;tick<=15400;tick++) {
    const t=tick/100;
    const state=timetable(t);
    const {s,station,red,door,gate}=state;
    if(station>=0 && station!==stops.at(-1)) stops.push(station);
    if(red!==signals.at(-1)) signals.push(red);
    if(door>0) assert(station>=0 && last.s===s);
    if(last) assert(s>=last.s && s-last.s<.09);
    const p=railPoint(s);
    const tangent=railPoint(s+.001);
    assert(Math.abs(tangent.x-p.x-.001*Math.cos(p.yaw))<1e-6);
    assert(Math.abs(tangent.z-p.z+.001*Math.sin(p.yaw))<1e-6);
    if(p.z>0 && Math.abs(p.x)<9.4) assert(red && gate===0);
    if(!red) assert.equal(gate,1);
    for(const offset of [-5.08,0,5.08]) {
      const car=railPoint(s+offset);
      for(let i=0;i<7;i++) {
        const a=i*Math.PI*2/7-Math.PI/2;
        assert(Math.hypot(car.x-49*Math.cos(a),car.z-49*Math.sin(a))>12);
      }
    }
    last=state;
  }
  assert.deepEqual(stops,[0,1,2,3,4,5,6,0,1,2,3,4,5,6,0]);
  assert.deepEqual(signals,[false,true,false,true,false]);
  assert.deepEqual(ids,['data','algo','code','create','citizen','sys','ai']);
  const map=['sys','citizen','create','code','algo','data','ai'];
  for(let i=0;i<7;i++) {
    const stop=timetable(i*11+2);
    assert.equal(stop.station,i);
    assert.equal(stop.next,(i+1)%7);
    assert.equal(stop.door,1);
    const p=railPoint(stop.s);
    const a=map.indexOf(ids[i])*Math.PI*2/7-Math.PI/2;
    assert(Math.hypot(p.x-49*Math.cos(a),p.z-49*Math.sin(a))<14.01);
  }
  for(const offset of [-5.08,0,5.08]) {
    const a=railPoint(offset), b=railPoint(timetable(77).s+offset);
    assert(Math.hypot(a.x-b.x,a.z-b.z)<1e-8);
  }
  console.log('PASS steam railway two full laps, station doors, island clearance and crossing safety');
})().catch(error=>{console.error(error);process.exitCode=1});
