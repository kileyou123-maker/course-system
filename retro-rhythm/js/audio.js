// WebAudio 合成鋼琴音與音效，不使用任何錄音檔
let ctx = null;
let out = null;

export function unlock() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      out = ctx.createGain();
      out.gain.value = 0.9;
      out.connect(comp).connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { /* 無法啟用音訊時遊戲照常進行 */ }
  return ctx;
}

const ready = () => ctx && ctx.state === 'running';
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// 類鋼琴：基音 + 泛音，濾波器隨時間變暗
export function playNote(midi, { sustain = 0.9, vel = 0.8 } = {}) {
  if (!ready() || midi == null) return;
  const t = ctx.currentTime;
  const f = hz(midi);
  const len = Math.max(0.35, sustain) + 0.6;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(9000, f * 9), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 2), t + len);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.32 * vel, t + 0.006);
  env.gain.exponentialRampToValueAtTime(0.12 * vel, t + 0.25);
  env.gain.exponentialRampToValueAtTime(0.0001, t + len);
  lp.connect(env).connect(out);
  for (const [mult, gain, type] of [[1, 1, 'triangle'], [2, 0.28, 'sine'], [3, 0.1, 'sine'], [0.5, 0.12, 'sine']]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = f * mult;
    o.detune.value = (Math.random() - 0.5) * 4;
    g.gain.value = gain;
    o.connect(g).connect(lp);
    o.start(t);
    o.stop(t + len + 0.05);
  }
}

function blip(freq, { type = 'sine', len = 0.15, vol = 0.25, slide = 0, delay = 0 } = {}) {
  if (!ready()) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}

export const sfx = {
  miss: () => blip(140, { type: 'square', len: 0.18, vol: 0.12, slide: -80 }),
  tick: () => blip(880, { len: 0.08, vol: 0.18 }),
  go: () => { blip(660, { len: 0.12 }); blip(990, { len: 0.25, delay: 0.1 }); },
  milestone: () => [72, 76, 79, 84].forEach((m, i) => blip(hz(m), { type: 'triangle', len: 0.18, vol: 0.16, delay: i * 0.06 })),
  speed: () => { blip(300, { type: 'sawtooth', len: 0.35, vol: 0.08, slide: 600 }); blip(hz(84), { type: 'triangle', len: 0.2, vol: 0.15, delay: 0.25 }); },
  star: n => [84, 88, 91, 96].slice(0, n + 1).forEach((m, i) => blip(hz(m), { type: 'triangle', len: 0.25, vol: 0.14, delay: i * 0.07 })),
  fever: () => [67, 72, 76, 79, 84].forEach((m, i) => blip(hz(m), { type: 'square', len: 0.12, vol: 0.06, delay: i * 0.045 })),
  click: () => blip(1200, { len: 0.04, vol: 0.06 }),
  join: () => { blip(hz(79), { type: 'triangle', len: 0.12, vol: 0.15 }); blip(hz(84), { type: 'triangle', len: 0.2, vol: 0.15, delay: 0.08 }); },
  fanfare: () => [60, 64, 67, 72, 67, 72, 76].forEach((m, i) => blip(hz(m), { type: 'triangle', len: i === 6 ? 0.8 : 0.16, vol: 0.2, delay: i * 0.13 })),
};

export function buzz(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* 部分瀏覽器不支援 */ }
}
