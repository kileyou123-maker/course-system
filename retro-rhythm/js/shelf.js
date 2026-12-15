// 選歌架：唱片封套，選中時唱片從封套滑出
import { SONGS } from './songs.js';
import { esc, stars } from './ui.js';
import { playNote, unlock } from './audio.js';
import { parseMelody } from './songs.js';

let preview = null;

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
      playIntro(s);
    };
    box.append(b);
  }
}

// 選歌時試聽開頭幾個音
function playIntro(song) {
  clearTimeout(preview);
  const notes = parseMelody(song.melody, song.key).filter(n => n.midi != null).slice(0, 6);
  const beat = 60000 / song.bpm;
  let t = 0;
  const step = i => {
    if (i >= notes.length) return;
    playNote(notes[i].midi, { sustain: 0.4, vel: 0.6 });
    preview = setTimeout(() => step(i + 1), Math.min(notes[i].beats, 1) * beat);
  };
  preview = setTimeout(() => step(0), t);
}
