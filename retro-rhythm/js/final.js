// 結算畫面：每首歌的「+得分」清單，以及總結算頒獎台（主持人和玩家共用）
import { $, esc, tweenNumber, confetti } from './ui.js';
import { sfx } from './audio.js';

const fmt = n => (+n || 0).toLocaleString('zh-TW');

// rows: [{ name, avatar, gain, total, gone, me }]，已依這首得分排好
export function renderRound(box, rows) {
  box.innerHTML = rows.map((p, i) => `
    <li class="${p.me ? 'me' : ''} ${p.gone ? 'gone' : ''}" style="--i:${i}">
      <span class="pos">${i + 1}</span>
      <span class="who">${esc(p.avatar)} ${esc(p.name)}${p.gone ? '<small>（離線）</small>' : ''}</span>
      <b class="gain">+${fmt(p.gain)}</b>
      <span class="tot">總分 <em>${fmt(p.total - p.gain)}</em></span>
    </li>`).join('');
  // 加分先跳出來，總分再滾上去
  [...box.children].forEach((li, i) => {
    setTimeout(() => tweenNumber(li.querySelector('em'), rows[i].total, 900), 500 + i * 90);
  });
  sfx.applause(2.6);
}

// rows: [{ name, avatar, total, gone, me }]，已依總分排好
export function renderFinal(rows, { mine = null, actions = [] } = {}) {
  const steps = [[1, 'second', 1.2], [0, 'first', 1.8], [2, 'third', 0.6]];
  $('#finalPodium').innerHTML = steps.map(([i, cls, d]) => {
    const p = rows[i];
    if (!p) return '<div class="step"></div>';
    return `<div class="step ${cls} ${p.me ? 'me' : ''}" style="--d:${d}s">
      <div class="who">${i === 0 ? '<i class="crown" aria-hidden="true"></i>' : ''}<span class="av">${esc(p.avatar)}</span>${esc(p.name)}${p.gone ? '<small>（離線）</small>' : ''}</div>
      <div class="pts">${fmt(p.total)} 分</div>
      <div class="block">${i + 1}</div></div>`;
  }).join('');
  $('#finalList').innerHTML = rows.slice(3).map((p, i) => `
    <li class="${p.me ? 'me' : ''} ${p.gone ? 'gone' : ''}" style="--i:${i}"><span>${i + 4}. ${esc(p.avatar)} ${esc(p.name)}${p.gone ? '（離線）' : ''}</span><b>${fmt(p.total)}</b></li>`).join('');
  $('#finalMine').textContent = mine ? `你是第 ${mine} 名` : '';
  const box = $('#finalActions');
  box.innerHTML = '';
  for (const [label, fn, primary] of actions) {
    const b = document.createElement('button');
    b.className = 'btn ' + (primary ? 'btn-primary' : 'btn-ghost');
    b.textContent = label;
    b.onclick = fn;
    box.append(b);
  }
  setTimeout(() => { confetti($('#confetti')); sfx.fanfare(); sfx.applause(5); }, 1900);
}
