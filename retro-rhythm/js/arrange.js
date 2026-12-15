// 伴奏編配：依旋律自動配和弦，產生低音＋吉他的「蹦恰」伴奏，並跟著遊戲時鐘排程播放
import { play, audioTime } from './audio.js';

// 大調常用和弦（相對主音的半音），w 為偏好權重
const CHORDS = [
  { root: 0, pcs: [0, 4, 7], w: 1 },
  { root: 5, pcs: [5, 9, 0], w: 0.92 },
  { root: 7, pcs: [7, 11, 2], w: 0.92 },
  { root: 9, pcs: [9, 0, 4], w: 0.7 },
  { root: 2, pcs: [2, 5, 9], w: 0.6 },
];

// notes: [{ midi, beats }]；回傳每小節的和弦與伴奏事件（拍為單位）
export function arrange(notes, keyRoot, meter) {
  const total = notes.reduce((a, n) => a + n.beats, 0);
  const bars = Math.max(1, Math.ceil(total / meter - 1e-6));
  const onsets = [];
  let b = 0;
  for (const n of notes) { onsets.push({ ...n, at: b }); b += n.beats; }

  const chords = [];
  for (let bar = 0; bar < bars; bar++) {
    const from = bar * meter;
    const to = from + meter;
    let best = CHORDS[0];
    let bestScore = -Infinity;
    for (const c of CHORDS) {
      let score = 0;
      for (const n of onsets) {
        if (n.midi == null) continue;
        const overlap = Math.min(to, n.at + n.beats) - Math.max(from, n.at);
        if (overlap <= 0) continue;
        const pc = (((n.midi - keyRoot) % 12) + 12) % 12;
        const strong = Math.abs(n.at - from) < 1e-6 ? 1.5 : 1;
        score += (c.pcs.includes(pc) ? 1 : -0.35) * overlap * strong;
      }
      score *= c.w;
      if (chords.length && chords[chords.length - 1] === c) score += 0.25;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    chords.push(bar === bars - 1 ? CHORDS[0] : best);
  }

  const events = [];
  chords.forEach((c, bar) => events.push(...barPattern(c, keyRoot, meter, bar * meter)));
  return { chords, events, lengthBeats: bars * meter, intro: barPattern(CHORDS[0], keyRoot, meter, -meter) };
}

const wrap = (m, lo) => lo + ((((m - lo) % 12) + 12) % 12);

function barPattern(c, keyRoot, meter, at) {
  const bassRoot = wrap(keyRoot + c.root, 36);
  const bassFifth = wrap(keyRoot + c.root + 7, 36);
  const chord = c.pcs.map(pc => wrap(keyRoot + pc, 55));
  const stab = beat => chord.map(m => ({ beat: at + beat, inst: 'guitar', midi: m, dur: 0.4, vel: 0.5 }));
  const bass = (beat, m, dur) => ({ beat: at + beat, inst: 'bass', midi: m, dur, vel: 0.85 });
  if (meter === 3) return [bass(0, bassRoot, 0.9), ...stab(1), ...stab(2)];
  if (meter === 2) return [bass(0, bassRoot, 0.9), ...stab(1)];
  return [bass(0, bassRoot, 0.9), ...stab(1), bass(2, bassFifth, 0.9), ...stab(3)];
}

// 依歌曲時間排程：songT 為毫秒，rate 為加速倍率
export class Backing {
  constructor({ events, intro, lengthBeats }, { beatMs, lead, melody = null }) {
    this.loopEvents = melody ? [...events, ...melody].sort((a, b) => a.beat - b.beat) : events;
    this.intro = intro;
    this.loopBeats = lengthBeats;
    this.beatMs = beatMs;
    this.lead = lead;
    this.introIdx = 0;
    this.loop = 0;
    this.idx = 0;
  }

  timeOf(e, loop) { return this.lead + (loop * this.loopBeats + e.beat) * this.beatMs; }

  update(songT, rate = 1, aheadMs = 220) {
    const horizon = songT + aheadMs * rate;
    const now = audioTime();
    const fire = (e, t) => {
      if (t < songT - 30) return; // 已經過了就不補
      play(e.inst, e.midi, { when: now + Math.max(0, t - songT) / rate / 1000, dur: e.dur * this.beatMs / rate / 1000, vel: e.vel });
    };
    while (this.introIdx < this.intro.length) {
      const e = this.intro[this.introIdx];
      const t = this.lead + e.beat * this.beatMs;
      if (t > horizon) return;
      fire(e, t);
      this.introIdx++;
    }
    for (let guard = 0; guard < 500; guard++) {
      const e = this.loopEvents[this.idx];
      const t = this.timeOf(e, this.loop);
      if (t > horizon) return;
      fire(e, t);
      if (++this.idx >= this.loopEvents.length) { this.idx = 0; this.loop++; }
    }
  }
}

// 試聽：旋律＋伴奏照原曲播放，回傳停止函式。onNote 在每個旋律音響起時呼叫。
export function startPreview({ notes, arr, beatMs, lead }, { maxMs = Infinity, onNote, onEnd } = {}) {
  const melody = [];
  let at = 0;
  for (const n of notes) {
    if (n.midi != null) melody.push({ beat: at, inst: 'piano', midi: n.midi, dur: n.beats, vel: 0.85, melody: true });
    at += n.beats;
  }
  const backing = new Backing(arr, { beatMs, lead, melody });
  const start = performance.now();
  let raf = 0;
  let next = 0;
  const tick = () => {
    const t = performance.now() - start;
    if (t > maxMs) { stop(); onEnd?.(); return; }
    backing.update(t);
    while (onNote && next < melody.length * 64) {
      const loop = Math.floor(next / melody.length);
      const e = melody[next % melody.length];
      if (lead + (loop * arr.lengthBeats + e.beat) * beatMs > t) break;
      onNote(e);
      next++;
    }
    raf = requestAnimationFrame(tick);
  };
  const stop = () => cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
  return stop;
}
