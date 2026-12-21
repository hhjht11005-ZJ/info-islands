// 每格為八分音符，0 留白。用 MIDI 音高記譜，時間交給 AudioContext 排程。
// 聖誕版先播放試聽時的編曲。無法取得或解碼音檔時，改用同一首的主旋律。
function carol(url, bpm, melody, roots) {
  return {
    url,
    step: 30 / bpm,
    play(i, time, tone) {
      const beat = i % melody.length;
      const note = melody[beat];
      if (note) {
        const f = hz(note);
        tone(f, time, .86, .078);
        tone(f * 2.01, time, .41, .023);
        tone(f * 3.97, time, .19, .009);
      }
      const bassNote = roots[beat];
      if (bassNote) tone(hz(bassNote), time, .94, .065, "triangle");
    }
  };
}

const jingle = [
  69,69,69,0, 69,69,69,0, 69,72,65,67, 69,0,0,0,
  70,70,70,70, 70,69,69,69
];
const day = carol(new URL("./music/jingle-bells.mp3", import.meta.url).href, 116, [
  ...jingle, 69,67,67,69,67,0,72,0,
  ...jingle, 72,72,70,67,65,0,0,0
], { 0:41, 4:48, 8:41, 12:48, 16:46, 20:41, 24:43, 28:48,
     32:41, 36:48, 40:41, 44:45, 48:46, 52:41, 56:48, 60:41 });
const night = carol(new URL("./music/we-wish-you-a-merry-christmas.mp3", import.meta.url).href, 138, [
  62,0, 67,0,67,67,69,67, 66,0,64,0,64,0,
  69,0,69,69,71,69, 67,0,66,0,62,0,
  71,0,71,71,72,71, 69,0,67,0,64,64,
  62,0,62,0,69,0, 66,0,67,0,0,0
], { 2:43, 8:36, 14:45, 20:38, 26:47, 32:40, 38:38, 46:43 });

// D 宮五聲音階。高低兩句互答，末句以小鼓收尾。
const parade = [
  [74, 78, 81, 0, 81, 83, 81, 78], [76, 0, 74, 76, 78, 0, 0, 0],
  [71, 74, 76, 0, 78, 81, 78, 76], [74, 0, 69, 71, 74, 0, 0, 0],
  [81, 0, 83, 81, 86, 0, 83, 81], [78, 81, 76, 78, 74, 0, 69, 0],
  [71, 0, 74, 76, 78, 0, 76, 71], [74, 0, 0, 0, 0, 0, 69, 71],
  [74, 0, 69, 0, 71, 74, 76, 78], [81, 0, 0, 83, 81, 0, 78, 0],
  [76, 78, 81, 76, 78, 0, 74, 71], [69, 0, 0, 0, 71, 74, 76, 0],
  [78, 0, 81, 83, 86, 0, 81, 83], [81, 78, 76, 74, 76, 0, 78, 0],
  [71, 74, 69, 71, 74, 76, 78, 76], [74, 0, 0, 0, 0, 0, 0, 0]
];
const bass = [50,45,47,50,47,50,45,50,50,47,50,45,47,45,45,50];
const hz = note => 440 * 2 ** ((note - 69) / 12);

export const scores = {
  christmas: { ...day, night },
  lunarNewYear: {
    step: 30 / 114,
    play(i, time, tone) {
      const bar = Math.floor(i / 8) % parade.length, beat = i % 8;
      const note = parade[bar][beat];
      if (note) {
        const f = hz(note);
        tone(f, time, .53, .082, "triangle", beat === 0 ? f * .925 : f);
        tone(f * 2, time, .16, .029);
      }
      if (beat === 0 || beat === 4) tone(hz(bass[bar] + (beat ? 7 : 0)), time, .72, .065);
      // 帶下滑音的鼓面、句首小鑼與句尾連鼓。
      if (beat === 0 || beat === 4 || (bar % 2 && beat === 3) || (bar % 4 === 3 && beat >= 6)) {
        tone(beat % 4 ? 145 : 89, time, .24, beat % 4 ? .06 : .108, "sine", 265);
      }
      if (i % 32 === 0) {
        tone(294, time, 1.26, .038, "sine", 336);
        tone(444, time, .91, .026);
        tone(853, time, .6, .012);
      }
    }
  }
};
