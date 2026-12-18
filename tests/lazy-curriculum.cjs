// Compare a reverse-order, one-island-at-a-time visit with the published sequence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(file, 'utf8');
const { startup, units } = require('../tools/content-files.cjs');
const context = vm.createContext({window:{}});
for (const file of startup) vm.runInContext(read(file), context);
const {ISLANDS, CONTENT, prepareCurriculum} = context.window;
assert.deepEqual(Object.keys(CONTENT), []);
assert.equal(units.size, ISLANDS.length);
for (const island of [...ISLANDS].reverse()) {
  assert(!CONTENT[island.id+'-1']);
  vm.runInContext(read(units.get(island.id)), context);
  prepareCurriculum(island.id);
  const snapshot = JSON.stringify(CONTENT);
  prepareCurriculum(island.id);
  assert.equal(JSON.stringify(CONTENT), snapshot);
}
const next = {easy:0, medium:0, hard:0};
for (const island of ISLANDS) {
  island.sequence.forEach((unit, index) => {
    const {quiz, lesson} = CONTENT[island.id+'-'+(index+1)];
    assert.equal(lesson.flow.reduce((sum, item) => sum + item.min, 0), unit.hours*45);
    assert.equal(quiz.passScore || 60, 60);
    for (const [diff, {questions}] of Object.entries(quiz.levels)) {
      for (const q of questions) assert.equal(q.answer, next[diff]++ % q.options.length);
    }
  });
}
assert.deepEqual(next,{easy:93,medium:124,hard:155});
console.log('PASS reverse island loads preserve all 372 answer positions and lesson times');
