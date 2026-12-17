export const lessons = {
 cpu: { title: "CPU 指令的一趟旅程", question: "CPU 如何把記憶體中的指令變成計算結果？", prompt: "觀察 ADD 指令在哪一步改變暫存器。", nodes: ["記憶體", "控制單元", "算術邏輯單元", "暫存器"],
 frames: [
 [0,"取指令","程式計數器指向記憶體中的 ADD 3 指令。","指令：ADD 3　｜　暫存器 A＝2"],
 [1,"解碼","控制單元辨識 ADD，決定執行加法。","操作：加法　｜　暫存器 A＝2"],
 [2,"執行","算術邏輯單元計算 2＋3。","ALU 輸出＝5　｜　暫存器 A＝2"],
 [3,"寫回","把結果 5 寫回暫存器，準備處理下一個指令。","暫存器 A＝5"]
 ], note:"這是簡化的指令週期，實際處理器可能使用管線化，讓多個指令的階段重疊。"},
 network: { title:"跟著封包去旅行", question:"網頁資料如何從你的裝置抵達伺服器？", prompt:"下一步會抵達哪個節點？試著說明交換器與路由器的差別。", nodes:["你的裝置","交換器","路由器","伺服器"],
 frames:[[0,"準備傳送","裝置把要送出的資料封裝為封包。","來源：用戶端　→　目的地：伺服器"],
 [1,"區域網路","交換器把訊框轉送到通往閘道器的連線。","封包內容保持不變"],
 [2,"跨網路","路由器依目的 IP 位址與路由表決定下一跳。","實際網際網路可能經過多個路由器"],
 [3,"抵達目的地","伺服器收到請求，接著會產生回應。","這段動畫展示的是請求的去程"]],
 note:"簡化示意省略 DNS、TCP 握手、網路位址轉換與傳輸延遲。"},
 binary:{title:"八盞燈的二進位",question:"如何用八個開關表示 0 到 255？",prompt:"先預測十進位 13 需要亮起哪幾盞燈，再操作驗證。",note:"每盞燈代表一個位元。亮起為 1，熄滅為 0，從左到右的權重依序為 128 到 1。"},
 sorting:{title:"看見氣泡排序",question:"只比較相鄰兩個數字，也能完成排序嗎？",prompt:"播放前先預測第一輪結束後，最大的數字會在哪裡？",note:"氣泡排序比較相鄰元素並視需要交換。這裡完成每一輪比較，方便觀察比較次數。"},
 code:{title:"逐行追蹤程式",question:"迴圈執行時，變數是如何一步步改變的？",prompt:"先猜 total 的最後結果，再用下一步驗證。",note:"示範 Python 的 range(1, 4)，依序產生 1、2、3，包含起點而不包含終點。"}
};
export function sortFrames(input) {
 const values=[...input], frames=[{values:[...values],pair:[],text:"準備比較相鄰元素",count:0}], n=values.length;
 let count=0;
 for(let end=n-1;end>0;end--)for(let i=0;i<end;i++){
  const swap=values[i]>values[i+1];
  frames.push({values:[...values],pair:[i,i+1],text:`比較 ${values[i]} 和 ${values[i+1]}，${swap?"需要交換":"維持順序"}`,count:++count});
  if(swap){[values[i],values[i+1]]=[values[i+1],values[i]];frames.push({values:[...values],pair:[i,i+1],text:"交換完成",count});}
 }
 frames.push({values:[...values],pair:[],text:"排序完成",count});return frames;
}
export function codeFrames(limit) {
 const frames=[{line:0,total:0,i:"—",text:"初始化 total＝0"}];let total=0;
 for(let i=1;i<=limit;i++){
 frames.push({line:1,total,i,text:`取出下一個數字 i＝${i}`});
 total+=i;frames.push({line:2,total,i,text:`累加後 total＝${total}`});
 }
 frames.push({line:3,total,i:limit,text:`迴圈結束，印出 ${total}`});return frames;
}
export const binaryValue = bits => bits.reduce((value,bit) => value * 2 + Number(bit),0);
