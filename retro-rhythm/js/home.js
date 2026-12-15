// 首頁互動：唱盤、會跳的標題字、按鈕水波
import { songById, parseMelody } from './songs.js';
import { playNote, unlock } from './audio.js';
import { $, spinnable, reducedMotion } from './ui.js';

const demoSong = songById('u-ia-hue');
const demo = demoSong ? parseMelody(demoSong.melody, demoSong.key).filter(n => n.midi != null) : [];
let step = 0;

// 唱盤：點唱片或唱臂放下唱針，自動播放旋律；再點一次抬起
const record = $('#homeRecord');
const deck = $('#deck');
const waves = $('#waves');
let playing = false;
let timer = null;
const spin = spinnable(record, { target: 0.25, onTap: toggle });
$('#tonearm').onclick = toggle;
record.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });

function toggle() {
  unlock();
  playing = !playing;
  deck.classList.toggle('playing', playing);
  $('#tonearm').setAttribute('aria-label', playing ? '抬起唱針' : '放下唱針');
  record.setAttribute('aria-label', playing ? '停止唱片' : '播放唱片');
  $('#deckHint').textContent = playing ? `正在播放〈${demoSong?.title ?? ''}〉，再點一下停止` : '點唱片，放一首老歌';
  spin.setTarget(playing ? 3.3 : 0.25);
  clearTimeout(timer);
  if (playing) timer = setTimeout(playStep, 650); // 等唱針落下
}

function playStep() {
  if (!playing || !demo.length) return;
  const n = demo[step % demo.length];
  step++;
  playNote(n.midi, { sustain: Math.min(1.2, n.beats * 0.6), vel: 0.7 });
  wave();
  if (Math.random() < 0.45) {
    const r = record.getBoundingClientRect();
    floatNote(r.left + r.width * (0.2 + Math.random() * 0.6), r.top + r.height * 0.3);
  }
  const beat = 60000 / (demoSong?.bpm || 88);
  timer = setTimeout(playStep, Math.max(0.5, n.beats) * beat);
}

function wave() {
  if (reducedMotion) return;
  const w = document.createElement('i');
  waves.append(w);
  w.addEventListener('animationend', () => w.remove());
}

function floatNote(x, y) {
  if (reducedMotion) return;
  const n = document.createElement('span');
  n.className = 'float-note';
  n.textContent = Math.random() < 0.5 ? '♪' : '♫';
  n.style.left = x + 'px';
  n.style.top = y + 'px';
  n.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px');
  document.body.append(n);
  n.addEventListener('animationend', () => n.remove());
}

document.addEventListener('click', e => {
  if (playing && e.target.closest('#goHost, #goSolo, #joinForm button[type=submit]')) toggle();
});

// 標題：每個字點了會跳並發出音階
const title = $('[data-screen=home] .title');
const scale = [72, 74, 76, 79];
title.innerHTML = [...title.textContent].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('');
title.addEventListener('pointerdown', e => {
  const s = e.target.closest('span');
  if (!s) return;
  unlock();
  const i = [...title.children].indexOf(s);
  playNote(scale[i % scale.length], { sustain: 0.4, vel: 0.6 });
  s.classList.remove('jump');
  void s.offsetWidth;
  s.classList.add('jump');
});

// 所有按鈕按下時的水波
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.btn');
  if (!b || b.disabled || reducedMotion) return;
  const r = b.getBoundingClientRect();
  const w = document.createElement('span');
  w.className = 'ripple';
  const size = Math.max(r.width, r.height) * 2;
  w.style.width = w.style.height = size + 'px';
  w.style.left = (e.clientX - r.left - size / 2) + 'px';
  w.style.top = (e.clientY - r.top - size / 2) + 'px';
  b.append(w);
  w.addEventListener('animationend', () => w.remove());
});
