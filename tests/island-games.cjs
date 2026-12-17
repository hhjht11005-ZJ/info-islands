const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const source = readFileSync("js/games/missions.js", "utf8");
const paths = {
  sys: [[7],[1,4,7],[4,8]],
  citizen: [[0,2],[1,3],[0,2]],
  create: [["100","110","111","110","100"],["010","111","101","110","100"],["101","010","111","010","101"]]
    .map(rows=>rows.flatMap((s,i)=>[...s].flatMap((v,j)=>v==="1"?[i*6+3+j]:[]))),
  code: ["111","212211","12232"].map(s=>[...s]),
  algo: [[3,5],[5,2,0,1],[7,11,9,10]],
  data: ["HI","SEA","SHIP"].map(s=>[...s]),
  ai: [3,5,3].map(n=>Array(n).fill("plus"))
};
module.exports = paths;
if (require.main===module) import("data:text/javascript;base64,"+Buffer.from(source).toString("base64")).then(({games})=>{
  for (const [id, rounds] of Object.entries(paths)) {
    for (const [level, actions] of rounds.entries()) {
      const m=games[id](level);
      assert.ok(m.check(), id+" must require interaction");
      for(const key of actions) {
        assert(m.draw().includes('data-key="'+key+'"'), id+" unavailable move "+key);
        m.move(String(key));
      }
      assert(!m.check(),id+" "+level+" "+m.check());
    }
  }
  const robot = games.code(0);
  robot.move("3");
  assert.match(robot.check(),/撞/);
  const classifier=games.ai(2);
  for(let i=0;i<10;i++){
    assert(!classifier.draw().includes("答對 6 / 6"));
    classifier.move("plus");
  }
  console.log("PASS 21 island challenges, robot boundaries and ambiguous bird samples");
}).catch(e=>{console.error(e);process.exitCode=1;});
