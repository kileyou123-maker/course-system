// 入口：首頁、加入房間、單人練習、玩家流程
import { songById } from './songs.js';
import { joinRoom, normalizeCode } from './net.js';
import { unlock, sfx, soundOn } from './audio.js';
import { $, show, screen, shake, spinnable, esc } from './ui.js';
import { renderShelf, endPreview } from './shelf.js';
import { runGame, stopGame, showResult, showRank } from './play.js';
import { openHost, closeHost } from './host.js';
import { renderFinal } from './final.js';
import './home.js';

const AVATARS = ['👵', '👴', '👧', '👦', '🧑', '🐱', '🐶', '🌸'];
let avatar = AVATARS[0];
let link = null;
let lastStats = null;
let current = null; // 玩家目前這局的歌

// 首頁
const pick = $('#avatarPick');
pick.innerHTML = AVATARS.map((a, i) => `<button type="button" role="radio" aria-checked="${i === 0}" aria-label="頭像 ${a}">${a}</button>`).join('');
pick.onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  avatar = b.textContent;
  for (const el of pick.children) el.setAttribute('aria-checked', String(el === b));
};
try { $('#joinName').value = localStorage.getItem('rr-name') || ''; } catch { /* 無痕模式 */ }
const roomParam = normalizeCode(new URLSearchParams(location.search).get('room'));
if (roomParam) {
  // 從邀請連結進來：代碼已帶入，只要填名字
  $('#joinCode').value = roomParam;
  $('#invitedCode').textContent = roomParam;
  $('#invited').hidden = false;
  $('#codeField').hidden = true;
  $('#choices').hidden = true;
  $('#joinForm').hidden = false;
  $('#joinBack').hidden = true;
}
$('#goJoin').onclick = () => {
  $('#choices').hidden = true;
  $('#joinForm').hidden = false;
  $('#joinCode').focus({ preventScroll: true });
};
$('#joinBack').onclick = () => {
  $('#joinForm').hidden = true;
  $('#choices').hidden = false;
  $('#homeStatus').textContent = '';
};
$('#joinCode').oninput = e => { e.target.value = normalizeCode(e.target.value); };
$('#goHost').onclick = openHost;
$('#goSolo').onclick = openSolo;
document.querySelectorAll('[data-back]').forEach(b => { b.onclick = home; });
show('home');
if (roomParam) $('#joinName').focus({ preventScroll: true });

function home() {
  stopGame();
  closeHost();
  link?.close();
  link = null;
  $('#homeStatus').textContent = '';
  show('home');
}

// 回到首頁的三個按鈕，清掉舊房間代碼
function resetHome() {
  history.replaceState(null, '', location.pathname);
  $('#joinCode').value = '';
  $('#codeField').hidden = false;
  $('#invited').hidden = true;
  $('#joinBack').hidden = false;
  $('#joinForm').hidden = true;
  $('#choices').hidden = false;
  $('#homeStatus').textContent = '';
  const btn = $('#joinForm button[type=submit]');
  btn.disabled = false;
  btn.classList.remove('busy');
  btn.textContent = '加入房間';
}

// 首頁上方的提示卡片（主持人離開等）
function notice(title, body) {
  $('#noticeTitle').textContent = title;
  $('#noticeBody').textContent = body;
  $('#homeNotice').hidden = false;
  $('#noticeOk').focus({ preventScroll: true });
}
$('#noticeOk').onclick = () => { $('#homeNotice').hidden = true; };

function fail(input, msg) {
  const card = $('#joinForm');
  input.setAttribute('aria-invalid', 'true');
  shake(card);
  $('#homeStatus').textContent = msg;
  input.focus();
  input.addEventListener('input', () => input.removeAttribute('aria-invalid'), { once: true });
}

// 加入房間
$('#joinForm').onsubmit = e => {
  e.preventDefault();
  unlock();
  const code = normalizeCode($('#joinCode').value);
  const name = $('#joinName').value.trim();
  if (code.length !== 5) { $('#codeField').hidden = false; return fail($('#joinCode'), '房間代碼是 5 個字，看一下主持人的螢幕'); }
  if (!name) return fail($('#joinName'), '寫個名字，主持人才認得你');
  try { localStorage.setItem('rr-name', name); } catch { /* 無痕模式 */ }
  const btn = $('#joinForm button[type=submit]');
  btn.disabled = true;
  btn.classList.add('busy');
  btn.textContent = '連線中';
  $('#homeStatus').textContent = '';
  // 直接連線不通時會自動改走備用連線，讓使用者知道還在努力
  const slow = setTimeout(() => { $('#homeStatus').textContent = '直接連線不通，正在改用備用連線…'; }, 3500);
  const reset = () => { clearTimeout(slow); btn.disabled = false; btn.classList.remove('busy'); btn.textContent = '加入房間'; };
  try {
    link = joinRoom(code, { t: 'hello', name, avatar }, {
      onOpen() {
        reset();
        $('#homeStatus').textContent = '';
        $('#waitMe').innerHTML = `<span class="check" aria-hidden="true"></span>${esc(avatar)} ${esc(name)}`;
        $('#waitSong').textContent = '等主持人選歌';
        $('#waitInfo').textContent = '主持人按下開始後，畫面會自動倒數。';
        show('wait');
      },
      onMessage,
      // 等待時長輩常把螢幕關掉，所以放寬；遊戲中要快一點發現
      graceMs: () => (screen() === 'game' ? 12000 : 45000),
      onClose(reason) {
        link = null;
        stopGame();
        endPreview();
        $('#pauseMenu').hidden = true;
        resetHome();
        show('home');
        if (reason === 'kick') notice('你斷線太久了', '手機螢幕關掉或切到別的 App 太久，就會離開房間。請再加入一次。');
        else notice('主持人已離開', '房間已關閉。可以請主持人重新開房間，再用新的代碼加入。');
      },
      onError(err) {
        reset();
        link?.close();
        link = null;
        if (screen() === 'home') fail($('#joinCode'), err.message || '連線失敗，請再試一次');
        else { show('home'); $('#homeStatus').textContent = '連線中斷了，請重新加入'; }
      },
    });
  } catch (err) {
    reset();
    fail($('#joinCode'), err.message);
  }
};

spinnable(document.querySelector('[data-screen=wait] .record'));

function onMessage(m) {
  if (m.t === 'lobby') {
    if (screen() === 'game') return;
    const s = songById(m.song);
    if (m.live) {
      $('#waitSong').textContent = '這一首正在進行中';
      $('#waitInfo').textContent = '下一首開始時，你會自動加入。';
    } else {
      $('#waitSong').textContent = s ? `下一首：${s.title}` : '等主持人選歌';
      $('#waitInfo').textContent = s ? `${s.composer}・難度 ${s.level}・${m.dur} 秒` : '主持人按下開始後，畫面會自動倒數。';
    }
    $('#waitLabel').innerHTML = s ? `<span>${s.title.slice(0, 2)}</span><span>${s.title.slice(2) || '♪'}</span>` : '<span>等待</span><span>開始</span>';
    if (screen() === 'final') return;
    if (screen() !== 'wait' && screen() !== 'result') show('wait');
    if (screen() === 'result' && !$('#resRank').textContent) show('wait');
  } else if (m.t === 'start') {
    const s = songById(m.song);
    if (!s) return;
    current = s;
    lastStats = null;
    const dur = Math.min(60000, Math.max(30000, +m.dur || 45000));
    const startPerf = performance.now() + (link.hostToLocal(+m.startAt) - Date.now());
    let lastSent = 0;
    runGame(s, dur, startPerf, {
      onStats(st) {
        lastStats = st;
        const now = performance.now();
        if (st.miss || now - lastSent > 150) { lastSent = now; link?.send({ t: 'stats', s: st }); }
      },
      onEnd(st) {
        lastStats = st;
        link?.send({ t: 'done', s: st });
        showResult(s, st, { waitingRank: true, actions: [['回到等待', () => show('wait')]] });
      },
      onQuit(st) {
        link?.send({ t: 'done', s: lastStats || st });
        $('#waitInfo').textContent = '你離開了這一局，下一首開始時會自動加入。';
        show('wait');
      },
    });
  } else if (m.t === 'stop') {
    if (screen() !== 'game') return;
    stopGame();
    const st = lastStats || { score: 0, combo: 0, maxCombo: 0, perfect: 0, great: 0, good: 0, miss: 0, judged: 0 };
    link?.send({ t: 'done', s: st });
    showResult(current, st, { waitingRank: true, actions: [['回到等待', () => show('wait')]] });
  } else if (m.t === 'final') {
    if (screen() === 'game') return;
    const board = Array.isArray(m.board) ? m.board : [];
    show('final');
    renderFinal(board.map((p, i) => ({ name: String(p.n || ''), avatar: String(p.a || ''), total: +p.T || 0, me: i + 1 === m.rank })), {
      mine: m.rank,
      actions: [['回到等待', () => show('wait'), true]],
    });
  } else if (m.t === 'result') {
    if (screen() !== 'result') return;
    showRank(m.rank, m.total, Array.isArray(m.board) ? m.board : []);
  }
}

// 單人練習
let soloSong = null;
function openSolo() {
  unlock();
  show('solo');
  const range = $('#soloDur');
  const setDur = v => { range.value = v; $('#soloDurOut').textContent = v; };
  renderShelf($('#soloShelf'), soloSong, id => { soloSong = id; setDur(songById(id).duration); $('#soloStart').disabled = false; });
  range.oninput = () => setDur(range.value);
  setDur(soloSong ? range.value : 45);
  $('#soloStart').disabled = !soloSong;
  $('#soloStart').onclick = playSolo;
}

const bestKey = id => 'rr-best-' + id;
function getBest(id) { try { return +localStorage.getItem(bestKey(id)) || 0; } catch { return 0; } }

function playSolo() {
  const s = songById(soloSong);
  if (!s) return;
  const dur = +$('#soloDur').value * 1000;
  runGame(s, dur, performance.now() + 3200, {
    canPause: true,
    onRestart: playSolo,
    onQuit: openSolo,
    onEnd(st) {
      sfx.fanfare();
      const best = getBest(s.id);
      if (st.score > best) try { localStorage.setItem(bestKey(s.id), st.score); } catch { /* 無痕模式 */ }
      showResult(s, st, { best, actions: [['再玩一次', playSolo, true], ['換一首', openSolo], ['回首頁', home]] });
    },
  });
}

// 任何點擊都順便把聲音打開（手機鎖屏或等太久，聲音會被系統暫停）
for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(type, () => unlock(), { capture: true, passive: true });

// 等待和遊戲時，聲音沒開就顯示提示按鈕
setInterval(() => {
  const need = ['wait', 'game'].includes(screen()) && !soundOn();
  $('#soundHint').hidden = !need;
}, 800);
$('#soundHint').onclick = () => { unlock(); $('#soundHint').hidden = true; };

// 介面按鈕的點擊聲
document.addEventListener('pointerdown', e => {
  if (e.target.closest('.btn, .sleeve, .avatars button')) { unlock(); sfx.click(); }
});
