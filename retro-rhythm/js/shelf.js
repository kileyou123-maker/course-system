// 選歌架：唱片封套，選中時唱片從封套滑出並試聽原曲旋律＋伴奏
import { SONGS, songTiming } from './songs.js';
import { esc, stars } from './ui.js';
import { unlock, loadInstruments } from './audio.js';
import { startPreview } from './arrange.js';

let stopPreview = null;
export function endPreview() {
  stopPreview?.();
  stopPreview = null;
  document.querySelectorAll('.sleeve.playing').forEach(el => el.classList.remove('playing'));
}

export function renderShelf(box, selected, onPick) {
  box.innerHTML = '';
  if (!SONGS.length) { box.innerHTML = '<p class="muted">歌單尚未載入。</p>'; return; }
  for (const s of SONGS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sleeve';
    b.setAttribute('aria-pressed', String(s.id === selected));
    b.innerHTML = `<span class="disc"></span><span class="jacket">
      <span><h3>${esc(s.title)}</h3><span class="who">${esc(s.composer)}・${s.year}</span></span>
      ${stars(s.level)}</span>`;
    b.onclick = () => {
      unlock();
      for (const el of box.children) el.setAttribute('aria-pressed', String(el === b));
      onPick(s.id);
      preview(s, b);
    };
    box.append(b);
  }
}

// 試聽前 4 小節左右，約 12 秒
async function preview(song, el) {
  endPreview();
  el.classList.add('playing');
  await Promise.race([loadInstruments(), new Promise(r => setTimeout(r, 1500))]);
  if (!el.classList.contains('playing')) return;
  const timing = songTiming(song);
  const maxMs = Math.min(14000, timing.lead + timing.meter * 4 * timing.beatMs);
  stopPreview = startPreview(timing, {
    maxMs,
    onEnd: () => el.classList.remove('playing'),
  });
  // 離開這個畫面就停
  const watch = setInterval(() => {
    if (!el.isConnected || !el.offsetParent || !el.classList.contains('playing')) { clearInterval(watch); if (el.classList.contains('playing')) endPreview(); }
  }, 300);
}
