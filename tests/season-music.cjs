const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");

// 人工時鐘驗證排程與音量路徑，不需要聲卡或網路。
const intervals = new Set(), notes = [], settings = new Map();
const requests = [], recordings = [];
let clock, lastVoice;
const flush = () => new Promise(resolve => setImmediate(resolve));
global.fetch = url => new Promise(resolve => {
  const data = readFileSync(new URL(url));
  assert(data.length > 0);
  requests.push({ url, finish: () => resolve({ok:true, arrayBuffer:async()=>url}),
    fail: () => resolve({ok:false, status:404}) });
});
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
  async decodeAudioData(url) { return { url }; }
  createBufferSource() {
    return {
      connect(gain) { this.gain = gain; },
      start(time) { this.startTime = time; recordings.push(this); },
      stop(time) { this.stopTime = time; }
    };
  }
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
const setNight = isNight => document.dispatchEvent(new CustomEvent("ii:day-night-changed", {detail:{isNight}}));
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
    const bytes = readFileSync("js/seasonPreviews/" + id + ".webp");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  }
  assert.equal(tracks.size, Object.keys(mapSeasons).length);
  await import("../js/audio_manager.js");
  const audio = window.AudioManager;
  const day = scores.christmas.url, night = scores.christmas.night.url;
  assert.match(day,/jingle-bells\.mp3$/);
  assert.match(night,/we-wish-you-a-merry-christmas\.mp3$/);
  select("christmas");
  assert.equal(requests.length, 0);
  document.dispatchEvent(new Event("ii:login"));
  select("christmas");
  audio.startBGM();
  assert.deepEqual(requests.map(r=>r.url),[day]);
  setNight(true);
  setNight(false);
  assert.deepEqual(requests.map(r=>r.url),[day,night]);
  requests[1].finish();
  await flush();
  assert.equal(recordings.length,0);
  requests[0].finish();
  await flush();
  assert.equal(recordings.length,1);
  assert.equal(recordings[0].buffer.url,day);
  assert(recordings[0].loop);
  advance(20);
  setNight(true);
  setNight(true);
  await flush();
  assert.equal(recordings.length,2);
  assert.equal(recordings[1].buffer.url,night);
  assert(recordings[1].loop);
  assert(recordings[0].stopTime <= recordings[1].startTime);
  assert.equal(recordings[0].gain.gain.value,0);
  assert.equal(intervals.size,0);
  audio.setMuted(true);
  setNight(false);
  await flush();
  assert.equal(recordings.length,2);
  assert.equal(recordings[1].gain.gain.value,0);
  audio.setMuted(false);
  await flush();
  assert.equal(recordings.at(-1).buffer.url,day);
  assert.equal(requests.length,2);
  console.log("PASS Christmas day/night recordings, reordering, looping, mute and cache");

  select("lunarNewYear");
  assert.equal(recordings.at(-1).gain.gain.value,0);
  assert.equal(intervals.size, 1);
  const parade = notes.at(-1)[0], count = notes.length;
  setNight(true);
  assert.equal(notes.length,count);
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
  const nIsland = notes.length;
  setNight(false);
  setNight(true);
  assert.equal(notes.length,nIsland);
  select("christmas");
  await flush();
  assert.equal(recordings.at(-1).buffer.url,night);
  document.dispatchEvent(new Event("ii:logout"));
  assert.equal(recordings.at(-1).gain.gain.value,0);
  select("lunarNewYear");
  assert.equal(intervals.size,0);
  console.log("PASS three seasonal scores, mute, effects, background resume and single scheduler");

  select("christmas");
  const beforeLogout = recordings.length;
  audio.startBGM();
  document.dispatchEvent(new Event("ii:logout"));
  requests.at(-1).finish();
  await flush();
  assert.equal(recordings.length,beforeLogout);
  assert.equal(intervals.size,0);

  const warn = console.warn;
  const warnings = [];
  console.warn = text => warnings.push(text);
  audio.startBGM();
  for (const [url, firstNote] of [[night,293.66],[day,440]]) {
    if (url===day) setNight(false);
    assert.equal(requests.at(-1).url,url);
    const n = notes.length;
    requests.at(-1).fail();
    await flush();
    assert.equal(intervals.size,1);
    assert(Math.abs(notes[n][0]-firstNote)<.01);
    for (let i=0;i<210;i++) advance(.1);
  }
  console.warn = warn;
  assert.equal(warnings.length,2);
  assert.equal(recordings.length,beforeLogout);
  audio.stopBGM();
  assert.equal(intervals.size,0);
  console.log("PASS logout during load and matching synthesized carols on network failure");
}
run().catch(error=>{console.error(error);process.exitCode=1;});
