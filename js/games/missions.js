// 遊戲內容只有固定題材、按鈕識別碼和本局數值，沒有外部輸入。
const button = (key, label, selected) =>
  `<button data-key="${key}" ${selected == null ? "" : `aria-pressed="${selected}"`}>${label}</button>`;
const row = html => `<div class="row">${html}</div>`;
const tiles = (cols, html, style="") => `<div class="tiles ${style}" style="--cols:${cols}">${html}</div>`;
const out = text => `<output>${text}</output>`;
const range = n => Array.from({length:n}, (_,i)=>i);

function sys(level) {
  const [job, cpu, ram, disk, budget] = [
    ["文書教室",2,8,512,8],["影片剪輯",4,16,512,12],["相片典藏",2,16,1024,12]
  ][level];
  const parts = [["CPU 核心",2,4,8],["記憶體 GB",8,16,32],["硬碟 GB",256,512,1024]];
  const picks = [0,0,0];
  const cost = () => picks.reduce((sum,i)=>sum+[2,4,6][i],0);
  return {
    goal:`${job}需要至少 ${cpu} 核心、${ram} GB 記憶體和 ${disk} GB 硬碟。預算 ${budget} 點。`,
    intro:"每列選一件零件，讓電腦能在預算內開機。",action:"組裝測試",
    hint:"先選每項符合最低需求的規格，再加總花費。",
    draw:()=>parts.map(([name,...sizes],i)=>name+row(sizes.map((v,j)=>button(i*3+j,`${v} · ${2*j+2} 點`,picks[i]===j)).join(""))).join("")+out(`花費 ${cost()} / ${budget} 點`),
    move(k){picks[Math.floor(+k/3)]=+k%3;},
    check(){
      const i=[cpu,ram,disk].findIndex((min,i)=>parts[i][picks[i]+1]<min);
      if(i>=0)return parts[i][0]+" 不足，請提高這項規格。";
      if(cost()>budget)return "超出預算，試著降低超過需求的規格。";
    },
    lesson:"依照工作需求分配預算。記憶體處理暫存資料，硬碟負責長期保存。"
  };
}

function citizen(level) {
  const [post,clues,why]=[
    ["「明天全市停課！」群組瘋傳一張公告截圖。",["市府網站的最新公告","朋友按讚的人數","截圖上的日期與地區","轉傳次數"],"截圖可能過期，先查日期、地區和原始公告。"],
    ["「這是今天校門口的淹水照片！」",["相片獲得的愛心數","反向搜圖找到的首發時間","照片是否夠清晰","比對現場地標與校方通報"],"照片即使真實，也可能在錯誤的時間和地點被使用。"],
    ["「九成同學都支持取消午休！」",["原始問卷的提問方式","標題用了幾個驚嘆號","樣本數與抽樣對象","發文者的粉絲數"],"統計數字需要有代表性的樣本和中立的問法。"]
  ][level];
  const evidence=new Set();
  return {
    goal:"請為校刊挑出兩項能查證這則消息的證據。",intro:"點選兩張證據卡，再交給編輯審核。",
    hint:"想想哪兩項能核對來源或支持這個說法。",action:"提交查核",
    draw:()=>out(post)+clues.map((c,i)=>button(i,c,evidence.has(i))).join(""),
    move(k){if(evidence.has(+k))evidence.delete(+k);else if(evidence.size<2)evidence.add(+k);else return "已選兩項，點一下已選證據可以取消。";},
    check(){if(evidence.size!==2)return "還需要兩項證據，請選滿兩張。";
      if([...evidence].some(i=>i%2!==level%2))return "人氣、清晰度或語氣都不能證明消息屬實。再找一項能核對事實的證據。";},
    lesson:why
  };
}

function create(level) {
  const pattern=[["001","011","111","011","001"],["010","111","101","011","001"],["101","010","111","010","101"]][level];
  const ink=new Set();
  const target=i=>pattern[Math.floor(i/6)][5-i%6]==="1";
  return {
    goal:"和設計夥伴合作，補完右半面左右對稱的像素旗。",
    intro:"左半面已鎖定。點右半面上色，再點可擦除。",hint:"第 3 欄對應第 4 欄，第 2 欄對應第 5 欄。",
    draw:()=>tiles(6,range(30).map(i=>{
      const filled=pattern[Math.floor(i/6)][i%6]==="1";
      return i%6<3 ? `<span class="${filled?"lit":""}">${filled?"◆":"·"}</span>` :
        button(i,`<span aria-label="第 ${Math.floor(i/6)+1} 列第 ${i%6+1} 欄">${ink.has(i)?"◆":"·"}</span>`,ink.has(i));
    }).join(""),"matrix"),
    move(k){if(ink.has(+k))ink.delete(+k);else ink.add(+k);},
    check(){const miss=range(30).find(i=>i%6>=3&&ink.has(i)!==target(i));
      if(miss!=null)return `第 ${Math.floor(miss/6)+1} 列還不對稱，從中心往外比對。`;},
    lesson:"水平翻轉會顛倒每列像素的左右順序，列的位置保持不變。"
  };
}

function code(level) {
  const [walls,goal]=[[[5,6,9],3],[[1,6,8,10],15],[[2,4,10,14],12]][level];
  const arrows=["↑","→","↓","←"], path=[];
  let pos=0;
  return {
    goal:"編排指令，讓機器人從左上角出發，避開礁石抵達星星。",
    intro:"按方向鍵排好路線，再按執行。斜紋格是礁石。",action:"執行",hint:"每個箭頭只走一格。執行出錯時，從出錯的指令往回修正。",
    draw:()=>tiles(4,range(16).map(i=>`<span class="${i===pos?"bot":walls.includes(i)?"rock":""}">${i===pos?"◉":i===goal?"⭐":walls.includes(i)?"×":"·"}</span>`).join(""),"matrix")
      +out(path.map(i=>arrows[i]).join(" ")||"等待指令")+row(arrows.map((a,i)=>button(i,a)).join("")+button("undo","撤銷")),
    move(k){pos=0;if(k==="undo")path.pop();else if(path.length<16)path.push(+k);else return "指令上限 16 步，請撤銷多餘的步驟。";},
    check(){
      pos=0;
      for(const [i,d] of path.entries()){
        const next=pos+[-4,1,4,-1][d];
        if(next<0||next>15||(d===1&&pos%4===3)||(d===3&&pos%4===0)||walls.includes(next))
          return `第 ${i+1} 步撞到邊界或礁石，機器人停在最後的安全位置。`;
        pos=next;
      }
      if(pos!==goal)return "還沒抵達星星，看看停在哪裡，再補上指令。";
    },
    lesson:"指令依序執行。從第一個錯誤開始檢查，就能縮小除錯範圍。"
  };
}

function algo(level) {
  const n=[7,11,15][level], target=[5,1,10][level];
  let low=0,high=n-1,found=false,attempts=0,log="選擇中間的寶箱";
  return {
    goal:`寶箱由小到大排列。每次選剩餘範圍的中點，找出藏寶箱。`,
    intro:"依照提示排除一半範圍。若有兩個中點，選靠左的。",hint:"把範圍的首尾編號相加，除以 2 後無條件捨去。",action:"領取寶藏",
    draw:()=>out(log)+tiles(5,range(n).map(i=>i<low||i>high?`<span>×</span>`:button(i,found?"★":i+1,found)).join(""))+out(`搜尋範圍 ${low+1} ～ ${high+1}　已查 ${attempts} 次`),
    move(k){
      if(found)return "找到了！按領取寶藏。";
      const guess=+k;
      if(guess!==Math.floor((low+high)/2))return "這一格沒有平分範圍，再數一次中點。";
      attempts++;
      if(guess===target){found=true;low=high=guess;log="找到寶藏！";return "按領取寶藏，完成這一關。";}
      if(guess<target)low=guess+1;else high=guess-1;
      log=`寶藏編號比 ${guess+1} ${guess<target?"大":"小"}`;
    },
    check:()=>found?null:"依照提示繼續搜尋，直到找到星星。",
    lesson:"有序資料能用二分搜尋，每次排除約一半的候選位置。"
  };
}

function data(level) {
  const words=["HI","SEA","SHIP"], word=words[level];
  const numbers=[...word].map(c=>c.charCodeAt(0));
  const decoded=Array(word.length).fill("·");
  let cursor=0;
  return {
    goal:"把燈塔傳來的二進位電報解碼成英文單字。",
    intro:"每組 8 位元代表一個 ASCII 字元。選擇對應字母後會自動前進。",hint:"由左至右的權重為 128、64、32、16、8、4、2、1。把值為 1 的權重加總。",
    draw:()=>out(numbers[cursor].toString(2).padStart(8,"0").split("").join(" "))
      +row(decoded.map((v,i)=>button("p"+i,v,i===cursor)).join(""))
      +tiles(3,["A","E","H","I","O","P","S","T","Y"].map(c=>button(c,c+" · "+c.charCodeAt(0))).join("")),
    move(k){if(k.startsWith("p"))cursor=Number(k.slice(1));else{decoded[cursor]=k;cursor=(cursor+1)%word.length;}},
    check(){const i=decoded.findIndex((v,i)=>v!==word[i]);if(i>=0){cursor=i;return `再看第 ${i+1} 組訊號，先算出十進位，再查字母表。`;}},
    lesson:`電報是 ${word}。雙方使用相同編碼，就能把位元還原成文字。`
  };
}

function ai(level) {
  // 相同翼長可能對應兩種鳥，第三關刻意保留不可分的樣本。
  const samples=[[[2,3,4],[6,7,8]],[[2,4,6],[7,8,9]],[[2,3,5],[5,6,8]]][level];
  let threshold=2;
  const mistakes=()=>samples.flatMap((group,i)=>group.filter(v=>Number(v>=threshold)!==i)).length;
  const best=Math.min(...range(9).map(t=>samples[0].filter(v=>v>=t+1).length+samples[1].filter(v=>v<t+1).length));
  return {
    goal:`調整分類門檻，讓模型在六筆訓練資料中至少判對 ${6-best} 筆。`,
    intro:"翼長達到門檻就預測為乙鳥，低於門檻則預測為甲鳥。數字為模擬翼長。",hint:level===2?"兩種鳥都有翼長 5 的樣本。只有翼長這個特徵，能完全分開嗎？":"找到甲鳥最長和乙鳥最短的翅膀，試著在兩者之間劃界。",
    action:"評估模型",
    draw:()=>samples.map((group,i)=>`實際為${i?"乙":"甲"}鳥`+tiles(3,group.map(v=>`<span class="${Number(v>=threshold)===i?"lit":""}">${v} → ${v>=threshold?"乙":"甲"} ${Number(v>=threshold)===i?"✓":"×"}</span>`).join(""))).join("")
      +row(button("minus","－")+out("門檻 "+threshold)+button("plus","＋"))+out(`訓練資料答對 ${6-mistakes()} / 6`),
    move(k){threshold=Math.min(9,Math.max(1,threshold+(k==="plus"?1:-1)));},
    check:()=>mistakes()>best?"觀察標有 × 的鳥，調整門檻讓錯誤更少。":null,
    lesson:level===2?"翼長相同的兩種鳥無法只靠翼長區分。可以再觀察喙形等特徵。":"這是訓練資料的成績。要評估模型遇到新鳥的表現，還需要另外的測試資料。"
  };
}

export const games = {sys,citizen,create,code,algo,data,ai};
