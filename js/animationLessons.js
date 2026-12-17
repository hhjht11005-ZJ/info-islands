import "./animationLessons.css";
import {lessons, sortFrames, codeFrames, binaryValue} from "./animationModels.js";
export function openAnimationLesson(kind, trigger) {
 const lesson=lessons[kind];if(!lesson)return;
 const dialog=document.createElement("dialog");
 dialog.className="animation-lesson";
 dialog.setAttribute("aria-labelledby","animation-title");
 let index=0,timer=null,values=[7,3,8,2,5],bits=Array(8).fill(false),limit=3,ownsFullscreen=false;
 let frames=kind==="sorting"?sortFrames(values):kind==="code"?codeFrames(limit):lesson.frames;
 dialog.innerHTML=`<header><span class="anim-kicker">互動動畫教室</span><h2 id="animation-title">${lesson.title}</h2><p>${lesson.question}</p></header>
 <div class="anim-controls"><button data-action="close" autofocus>關閉</button><button data-action="fullscreen">全螢幕</button></div>
 <p class="anim-prompt">${lesson.prompt}</p><div class="anim-input"></div><div class="anim-stage"></div>
 <p class="anim-status" aria-live="polite" aria-atomic="true"></p>
 <div class="anim-controls"><button data-action="back">上一步</button><button data-action="play">播放</button><button data-action="next">下一步</button><button data-action="reset">重播</button>
 <label>播放速度 <select aria-label="播放速度"><option value="1600">慢</option><option value="1000" selected>中</option><option value="500">快</option></select></label></div>
 <p class="anim-note">${lesson.note}</p>`;
 document.body.append(dialog);
 const stage=dialog.querySelector(".anim-stage"),status=dialog.querySelector(".anim-status");
 function stop(){clearInterval(timer);timer=null;dialog.querySelector('[data-action="play"]').textContent="播放";}
 function render(){
 const previousHeights=Array.from(stage.querySelectorAll(".anim-bars>div"),el=>el.getBoundingClientRect().height);
 if(kind==="binary"){
 stage.innerHTML=`<div class="anim-bits">${bits.map((b,i)=>`<button data-bit="${i}" aria-label="權重 ${2**(7-i)}" aria-pressed="${b}"><small>${2**(7-i)}</small><b>${b?1:0}</b></button>`).join("")}</div><div class="anim-result">${bits.map(Number).join("")}₂ ＝ ${binaryValue(bits)}₁₀</div>`;
 status.textContent="點亮的權重相加："+(bits.map((b,i)=>b?2**(7-i):0).filter(Boolean).join("＋")||"0");
 }else{
 const f=frames[index];
 if(kind==="sorting")stage.innerHTML=`<div class="anim-bars">${f.values.map((v,i)=>`<div class="${f.pair.includes(i)?"on":""}" style="height:${v*8+24}px"><b>${v}</b></div>`).join("")}</div><p>相鄰比較 ${f.count} 次</p>`;
 else if(kind==="code")stage.innerHTML=`<ol class="anim-code">${["total = 0",`for i in range(1, ${limit+1}):`,"    total += i","print(total)"].map((line,i)=>`<li class="${f.line===i?"on":""}"><code>${line}</code></li>`).join("")}</ol><div class="anim-result">i＝${f.i}　total＝${f.total}</div>`;
 else stage.innerHTML=`<div class="anim-nodes">${lesson.nodes.map((n,i)=>`<div class="${f[0]===i?"on":""}"><span>${i+1}</span><b>${n}</b></div>`).join("")}</div><h3>${f[1]}</h3><p>${f[2]}</p><div class="anim-result">${f[3]}</div>`;
 status.textContent=`第 ${index+1} / ${frames.length} 步　${f.text||f[1]}`;
 }
 if(kind==="sorting"&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
 stage.querySelectorAll(".anim-bars>div").forEach((bar,i)=>{if(previousHeights[i])bar.animate([{height:previousHeights[i]+"px"},{height:bar.style.height}],{duration:350,easing:"ease-in-out"});});
 }
 for(const action of ["play","next","back"])dialog.querySelector(`[data-action="${action}"]`).disabled=kind==="binary"||(action==="back"?index===0:index===frames.length-1);
 }
 function next(){if(index<frames.length-1)index++;if(index===frames.length-1)stop();render();}
 function play(){timer=setInterval(next,Number(dialog.querySelector("select").value));dialog.querySelector('[data-action="play"]').textContent="暫停";}
 function reset(){stop();index=0;if(kind==="binary")bits.fill(false);render();}
 function close(){stop();if(ownsFullscreen&&document.fullscreenElement===dialog)void document.exitFullscreen();dialog.close();dialog.remove();trigger?.focus();}
 dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
 dialog.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();e.preventDefault();close();}});
 dialog.addEventListener("click",async e=>{
 const bit=e.target.closest("[data-bit]");if(bit){bits[Number(bit.dataset.bit)]=!bits[Number(bit.dataset.bit)];render();return;}
 const action=e.target.closest("[data-action]")?.dataset.action;
 if(action==="close")close();
 if(action==="reset")reset();
 if(action==="back"){stop();index=Math.max(0,index-1);render();}
 if(action==="next"){stop();next();}
 if(action==="play"){if(timer)stop();else play();}
 if(action==="fullscreen"){
 if(document.fullscreenElement===dialog){await document.exitFullscreen();ownsFullscreen=false;return;}
 try{await dialog.requestFullscreen();ownsFullscreen=true;}catch{dialog.classList.toggle("anim-expanded");}
 }
 });
 dialog.querySelector("select").onchange=()=>{if(timer){stop();play();}};
 const input=dialog.querySelector(".anim-input");
 if(kind==="sorting"){
 input.innerHTML='<label>數字順序（2 至 8 個，用逗號分隔，每個介於 1 至 20）<input value="7,3,8,2,5" inputmode="decimal"></label><button>套用</button><p role="alert"></p>';
 input.querySelector("button").onclick=()=>{
 const raw=input.querySelector("input").value.split(/[,，]/).map(s=>s.trim()),nums=raw.map(Number);
 if(nums.length<2||nums.length>8||raw.some(s=>!s)||nums.some(n=>!Number.isInteger(n)||n<1||n>20)){input.querySelector("p").textContent="請輸入 2 至 8 個介於 1 至 20 的整數。";return;}
 input.querySelector("p").textContent="";values=nums;frames=sortFrames(values);reset();
 };
 }
 if(kind==="code"){
 input.innerHTML='<label>累加到 <input type="number" min="1" max="9" value="3"></label><button>套用</button><p role="alert"></p>';
 input.querySelector("button").onclick=()=>{
 const n=Number(input.querySelector("input").value);
 if(!Number.isInteger(n)||n<1||n>9){input.querySelector("p").textContent="請輸入 1 至 9 的整數。";return;}
 input.querySelector("p").textContent="";limit=n;frames=codeFrames(limit);reset();
 };
 }
 dialog.addEventListener("fullscreenchange",()=>{dialog.querySelector('[data-action="fullscreen"]').textContent=document.fullscreenElement===dialog?"退出全螢幕":"全螢幕";});
 document.addEventListener("visibilitychange",function hidden(){if(!dialog.isConnected){document.removeEventListener("visibilitychange",hidden);return;}if(document.hidden)stop();},{signal:(()=>{const c=new AbortController();dialog.addEventListener("close",()=>c.abort(),{once:true});return c.signal;})()});
 dialog.showModal();render();
}
