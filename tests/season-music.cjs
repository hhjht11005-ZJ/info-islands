const assert = require("node:assert/strict");

// 人工時鐘驗證排程與音量路徑，不需要聲卡或網路。
const intervals = new Set(), notes = [], settings = new Map();
let clock, lastVoice;
function param(value = 1) {
  return {
    value,
    setValueAtTime(n) { this.value = n; },
    setTargetAtTime(n) { this.value = n; },
    linearRampToValueAtTime(n) { this.value = n; },
    exponentialRampToValueAtTime(n) { this.value = n; }
  };
}
class AudioContext {
  currentTime = 0;
  state = "running";
  constructor() { clock = this; }
  createGain() { return { gain: param(), connect(node) { this.output = node; } }; }
  createBiquadFilter() { return { frequency: param(), connect() {} }; }
  createOscillator() {
    return {
      frequency: param(), connect(gain) { this.gain = gain; },
      start(t) { lastVoice = this; notes.push([this.frequency.value, t]); },
      stop(t) { assert(t > notes.at(-1)[1]); }
    };
  }
}
global.window = Object.assign(new EventTarget(), { AudioContext });
global.document = Object.assign(new EventTarget(), { getElementById() {} });
global.localStorage = { getItem:k=>settings.get(k), setItem:(k,v)=>settings.set(k,v) };
global.setInterval = callback => { intervals.add(callback); return callback; };
global.clearInterval = callback => intervals.delete(callback);
const select = mapSeason => document.dispatchEvent(new CustomEvent("ii:config-updated", { detail:{mapSeason} }));
const advance = seconds => {
  clock.currentTime += seconds;
  for(const tick of intervals) tick();
};

async function run() {
  const { mapSeasons } = await import("../js/mapSeasons.js");
  const { scores } = await import("../js/seasonScores.js");
  const tracks = new Set();
  for (const [id, season] of Object.entries(mapSeasons)) {
    assert(season.music);
    tracks.add(season.music);
    if (id !== "standard") {
      assert.equal(typeof await season.load(), "function");
      assert(scores[id].step > 0);
      assert.equal(typeof scores[id].play, "function");
    }
    const bytes = require("node:fs").readFileSync("js/seasonPreviews/" + id + ".webp");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  }
  assert.equal(tracks.size, Object.keys(mapSeasons).length);
  await import("../js/audio_manager.js");
  const audio = window.AudioManager;
  select("christmas");
  assert.equal(intervals.size, 0);
  document.dispatchEvent(new Event("ii:login"));
  const bells = notes[0][0], firstGain = lastVoice.gain.output;
  assert.equal(intervals.size, 1);
  select("christmas");
  audio.startBGM();
  assert.equal(notes.filter(n=>n[0]===bells).length,1);
  for(let i=0;i<320;i++) advance(.1);
  select("lunarNewYear");
  assert.equal(firstGain.gain.value, 0);
  assert.equal(intervals.size, 1);
  const parade = notes.at(-1)[0];
  assert.notEqual(bells, parade);
  for(let i=0;i<360;i++) advance(.1);
  assert(notes.every(([freq,t])=>Number.isFinite(freq) && freq>0 && Number.isFinite(t)));
  const n = notes.length;
  advance(150);
  assert(notes.length - n <= 8);
  audio.setMuted(true);
  select("christmas");
  select("lunarNewYear");
  assert.equal(intervals.size,0);
  assert.equal(settings.get("ii:audio_muted"),"1");
  audio.toggleMute();
  assert.equal(notes.at(-1)[0],parade);
  audio.playLevelUp();
  const master = lastVoice.gain.output.output;
  select("standard");
  assert.equal(master.gain.value,.65);
  assert.equal(notes.at(-1)[0],1046.5);
  assert.equal(intervals.size,1);
  document.dispatchEvent(new Event("ii:logout"));
  select("lunarNewYear");
  assert.equal(intervals.size,0);
  console.log("PASS three seasonal scores, mute, effects, background resume and single scheduler");
}
run().catch(error=>{console.error(error);process.exitCode=1;});
