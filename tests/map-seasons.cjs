const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { system } = require('./student-records.cjs');

async function run() {
  const { gas, teacherSs, post } = system();
  const cache = new Map();
  gas.CacheService = { getScriptCache: () => ({
    get: key => cache.get(key), put: (k,v) => cache.set(k,v)
  }) };
  gas.listTeacherRecords_ = () => [{teacherId:'A'}, {teacherId:'B'}];
  gas.openTeacherSpreadsheet_ = teacher => teacherSs(teacher.teacherId);
  gas.jsonOut_ = value => JSON.parse(JSON.stringify(value));
  const init = t => gas.doGet({parameter:{mode:'init',t}}).config;
  const save = config => post({action:'save_config',teacherId:'A',config});
  const moduleFrom = async path => import('data:text/javascript;base64,'+readFileSync(path).toString('base64'));
  const {mapSeasons,seasonId} = await moduleFrom('js/mapSeasons.js');
  assert.deepEqual(Array.from(gas.MAP_SEASONS),Object.keys(mapSeasons));
  assert.deepEqual(Array.from(gas.buildTeacherDashboardPayload_(teacherSs('A'),{},false).supportedMapSeasons),Object.keys(mapSeasons));
  assert.equal(seasonId('__proto__'),'standard');
  assert.equal(seasonId(null),'standard');
  assert.equal(init('A').mapSeason,'standard');
  save({announcement:'七年級',targetIsland:'sys',taskLinkUrl:'https://example.org',unlockCitadel:true});
  const previous = init('A');
  assert.equal(save({mapSeason:'christmas'}).status,'ok');
  assert.deepEqual(init('A'),{...previous,mapSeason:'christmas'});
  assert.equal(save({mapSeason:'lunarNewYear'}).status,'ok');
  assert.deepEqual(init('A'),{...previous,mapSeason:'lunarNewYear'});
  assert.equal(init('B').mapSeason,'standard');
  assert.equal(save({mapSeason:'not-supported'}).status,'error');
  assert.equal(save({announcement:'更新公告'}).config.mapSeason,'lunarNewYear');
  assert.equal(save({unlockCitadel:false}).config.mapSeason,'lunarNewYear');
  assert.equal(save({mapSeason:'standard'}).status,'ok');
  assert.equal(init('A').mapSeason,'standard');
  gas.authenticateTeacher_ = () => ({ok:false});
  assert.equal(save({mapSeason:'christmas'}).status,'unauthorized');
  assert.equal(init('A').mapSeason,'standard');
  console.log('PASS seasonal config persistence, cache refresh, isolation and teacher authorization');

  // 模擬慢速載入與多次來回切換。既有火車、命中物件與節慶掛件皆不得重複建立。
  const {createSeasonLayers} = await moduleFrom('js/seasonLayers.js');
  class Group {
    children = [];
    add(node) { this.children.push(node); node.parent=this; }
  }
  const root=new Group(), car=new Group(), hit={}, targets=[hit];
  let frames=0, loads=0, resolve;
  const pending=new Promise(done=>{resolve=done;});
  const layers=createSeasonLayers({
    catalog:{standard:{},christmas:{load(){ loads++; return pending; }}},
    context:{T:{Group},root,targets},
    build:async jobs=>jobs.forEach(job=>job())
  });
  await layers.select('standard');
  assert.equal(loads,0);
  const waiting=layers.select('christmas');
  await layers.select('standard');
  resolve(({jobs,targets,mount})=>{
    jobs.push(()=>{mount(car);targets.push({});});
    return ()=>frames++;
  });
  await waiting;
  for(let i=0;i<5;i++) {
    layers.update();
    assert.equal(frames,i);
    assert.equal(root.children[0].visible,false);
    assert.equal(car.children[0].visible,false);
    assert.deepEqual(targets,[hit]);
    await layers.select('christmas');
    await layers.select('christmas');
    assert.equal(root.children[0].visible,true);
    assert.equal(car.children[0].visible,true);
    assert.equal(targets.length,2);
    layers.update();
    assert.equal(frames,i+1);
    await layers.select('standard');
  }
  assert.equal(loads,1);
  assert.equal(car.children.length,1);
  console.log('PASS lazy holiday layers, switching during loading, picking and train decorations');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
