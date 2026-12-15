// 音訊：真實樂器取樣（FluidR3 GM 音色庫，MIT 授權）＋合成音效。不使用任何歌曲錄音。
const SF = 'sounds/'; // 隨網站一起部署，見 sounds/README.md
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const noteName = m => NAMES[m % 12] + (Math.floor(m / 12) - 1);

// 每種樂器載入的音域與間隔（間隔內用變速補音）
const INSTRUMENTS = {
  piano: { file: 'acoustic_grand_piano', lo: 48, hi: 90, step: 2, gain: 1 },
  bass: { file: 'acoustic_bass', lo: 28, hi: 55, step: 3, gain: 0.9 },
  guitar: { file: 'acoustic_guitar_nylon', lo: 48, hi: 76, step: 3, gain: 0.45 },
};

// 原始音色庫缺這個檔，用相鄰音變速補
const MISSING = new Set(['acoustic_grand_piano/Bb3']);

let ctx = null;
let out = null;
const banks = {}; // 樂器 -> Map(midi -> AudioBuffer)

function getCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(comp).connect(ctx.destination);
  }
  return ctx;
}

// iPhone 靜音開關會讓網頁音效沒聲音：告訴系統這是「播放音樂」，靜音開關就不會擋
let sessionSet = false;
function playbackSession() {
  if (sessionSet) return;
  sessionSet = true;
  try {
    if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; }
    // 舊版 iOS：用手勢播放一段無聲音檔，也能切到播放模式
    const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=');
    a.loop = true;
    a.setAttribute('playsinline', '');
    a.volume = 0.01;
    a.play().catch(() => { sessionSet = false; });
  } catch { /* 不支援就算了 */ }
}

export function unlock() {
  try {
    playbackSession();
    getCtx();
    if (ctx.state !== 'running') ctx.resume();
  } catch { /* 無法啟用音訊時遊戲照常進行 */ }
  return ctx;
}

export const soundOn = () => !!ctx && ctx.state === 'running';

export const audioTime = () => (ctx ? ctx.currentTime : 0);
const ready = () => ctx && ctx.state === 'running';
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// 背景載入樂器取樣，載入失敗就用合成音
let loading = null;
export function loadInstruments() {
  if (loading) return loading;
  getCtx();
  const jobs = [];
  for (const [name, def] of Object.entries(INSTRUMENTS)) {
    banks[name] = new Map();
    for (let m = def.lo; m <= def.hi; m += def.step) {
      if (MISSING.has(`${def.file}/${noteName(m)}`)) continue;
      jobs.push(fetch(`${SF}${def.file}/${noteName(m)}.mp3`)
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
        .then(buf => banks[name].set(m, buf))
        .catch(() => {}));
    }
  }
  loading = Promise.all(jobs);
  return loading;
}

function nearest(name, midi) {
  const bank = banks[name];
  if (!bank || !bank.size) return null;
  let best = null;
  let bestD = Infinity;
  for (const m of bank.keys()) {
    const d = Math.abs(m - midi);
    if (d < bestD) { bestD = d; best = m; }
  }
  return bestD <= 6 ? [bank.get(best), best] : null;
}

// when：AudioContext 時間（0 表示現在）；dur：秒
export function play(name, midi, { when = 0, dur = 0.8, vel = 0.8 } = {}) {
  if (!ready() || midi == null) return;
  const t = Math.max(ctx.currentTime, when || 0);
  const hit = nearest(name, midi);
  if (!hit) return synth(midi, t, dur, vel * (name === 'piano' ? 1 : 0.5));
  const [buf, src] = hit;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = 2 ** ((midi - src) / 12);
  const g = ctx.createGain();
  const peak = vel * INSTRUMENTS[name].gain;
  g.gain.setValueAtTime(peak, t);
  g.gain.setValueAtTime(peak, t + dur);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.35);
  s.connect(g).connect(out);
  s.start(t);
  s.stop(t + dur + 0.4);
}

export function playNote(midi, { sustain = 0.9, vel = 0.8, when = 0 } = {}) {
  play('piano', midi, { when, dur: sustain, vel });
}

// 取樣還沒載好時的備用合成音
function synth(midi, t, sustain, vel) {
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
  for (const [mult, gain, type] of [[1, 1, 'triangle'], [2, 0.28, 'sine'], [3, 0.1, 'sine']]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = f * mult;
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
  click: () => blip(1200, { len: 0.04, vol: 0.06 }),
  join: () => { blip(hz(79), { type: 'triangle', len: 0.12, vol: 0.15 }); blip(hz(84), { type: 'triangle', len: 0.2, vol: 0.15, delay: 0.08 }); },
  fanfare: () => [60, 64, 67, 72, 67, 72, 76].forEach((m, i) => blip(hz(m), { type: 'triangle', len: i === 6 ? 0.8 : 0.16, vol: 0.2, delay: i * 0.13 })),
};

// 拍手：一群人隨機拍手，先變大再淡出（用雜訊合成，不用錄音）
let noise = null;
sfx.applause = (sec = 4) => {
  if (!ready()) return;
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime + 0.05;
  const claps = Math.round(sec * 55);
  for (let i = 0; i < claps; i++) {
    const at = Math.random() * sec;
    const swell = Math.min(1, at / 0.5) * Math.min(1, (sec - at) / (sec * 0.45));
    const t = t0 + at;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900 + Math.random() * 1600;
    bp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05 + 0.5 * swell * Math.random(), t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + Math.random() * 0.05);
    src.connect(bp).connect(g).connect(out);
    src.start(t, Math.random() * 0.4, 0.12);
  }
};

export function buzz(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* 部分瀏覽器不支援 */ }
}
