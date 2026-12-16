// Validate the curriculum actually imported by the application.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..'), ctx = vm.createContext({window:{}});
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const files = [...read('main.js').matchAll(/import "\.\/(data\/[^\"]+)"/g)].map(match => match[1]);
for (const file of files) vm.runInContext(read(file),ctx,{filename:file});
const {ISLANDS,CONTENT,CURRICULUM_STANDARDS} = ctx.window;
const selected = process.argv[2] || 'all', errors = [], usedKeys = new Set(), questionIds = new Set();
const distribution = {easy:[0,0,0,0],medium:[0,0,0,0],hard:[0,0,0,0]};
const check = (condition, message) => {if(!condition)errors.push(message)};
let units=0,stages=0,questions=0;
check(selected === 'all' || ISLANDS.some(i=>i.id===selected),'Unknown island '+selected);
for(const island of ISLANDS){
 if(selected !== 'all' && selected !== island.id)continue;
 island.sequence.forEach((unit,index)=>{
  const key=island.id+'-'+(index+1), content=CONTENT[key];usedKeys.add(key);units++;
  check(content,'Missing unit '+key);if(!content)return;
  check(content.study?.html?.trim(),key+' missing study');
  const lesson=content.lesson, ws=content.worksheet;
  for(const field of ['overview','standards','objectives','prep','flow','differentiation','assessmentFocus','extension'])check(lesson?.[field]?.length,key+' missing lesson '+field);
  check(lesson.flow.reduce((n,p)=>n+p.min,0)===unit.hours*45,key+' lesson minutes mismatch');
  for(const phase of lesson.flow)check(phase.min>0&&phase.phase&&phase.teacher&&phase.student,key+' incomplete phase');
  for(const code of lesson.standards)check(CURRICULUM_STANDARDS[code],key+' unknown standard '+code);
  check(ws?.title&&ws?.intro&&ws.sections?.length,key+' missing worksheet');
  for(const section of ws?.sections||[])for(const item of section.items||[])check(item.q&&item.answer,key+' incomplete worksheet item');
  for(const [difficulty,count] of Object.entries({easy:3,medium:4,hard:5})){
   const qs=content.quiz?.levels?.[difficulty]?.questions;stages++;
   check(qs?.length===count,key+':'+difficulty+' expected '+count+' questions');
   for(const q of qs||[]){
    questions++;
    check(q.id&&!questionIds.has(q.id),key+' duplicate/missing question id '+q.id);questionIds.add(q.id);
    check(q.q&&q.explain,key+' incomplete question '+q.id);
    check(['記憶','理解','應用','分析','綜合','評鑑'].includes(q.level),key+' invalid level '+q.id);
    check(q.type==='single',key+' unexpected question type '+q.id);
    check(q.options?.length===4&&new Set(q.options).size===4,key+' invalid options '+q.id);
    check(Number.isInteger(q.answer)&&q.answer>=0&&q.answer<4,key+' invalid answer '+q.id);
    if(distribution[difficulty][q.answer]!==undefined)distribution[difficulty][q.answer]++;
   }
  }
 });
}
if(selected==='all'){
 check(units===31&&stages===93&&questions===372,'Unexpected curriculum totals');
 for(const [difficulty,counts] of Object.entries(distribution))check(Math.max(...counts)-Math.min(...counts)<=1,difficulty+' unbalanced answer positions');
 for(const key of Object.keys(CONTENT))if(/^(sys|citizen|create|code|algo|data|ai)-\d+$/.test(key))check(usedKeys.has(key),'Unexpected unit '+key);
}
if(errors.length){console.error(errors.join('\n'));process.exitCode=1}else console.log(`PASS curriculum ${units} units, ${stages} stages, ${questions} questions; minutes, standards, worksheets and answer positions`);
