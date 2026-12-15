// 主持人：開房、選歌、即時看板、頒獎
import { songById } from './songs.js';
import { hostRoom } from './net.js';
import { sfx, unlock } from './audio.js';
import { $, show, tweenNumber, flip, pulse, esc } from './ui.js';
import { renderRound, renderFinal } from './final.js';
import { renderShelf } from './shelf.js';

const players = new Map(); // id -> { id, name, avatar, online, playing, s, done, el }
let room = null;
let songId = null;
let duration = 45;
let round = null; // { song, startAt, dur, timer }

export function openHost() {
  unlock();
  show('hostLobby');
  // 電腦上邀請區直接展開；手機收起來，讓選歌在第一屏
  $('#roomMore').open = matchMedia('(min-width: 761px)').matches;
  $('#roomCode').textContent = '·····';
  $('#hostStatus').textContent = '正在建立房間…';
  $('#qr').innerHTML = '<div class="loading"></div>';
  try {
    room = hostRoom({ onOpen, onJoin, onLeave, onMessage, timeoutMs: () => (round ? 15000 : 60000), onError: e => { $('#hostStatus').textContent = '連線出了問題：' + (e.type || e.message) + '，請重新整理'; } });
  } catch (e) {
    $('#hostStatus').textContent = e.message;
  }
  renderShelf($('#hostShelf'), songId, id => { songId = id; setDuration(songById(id).duration); lobbyChanged(); });
  const range = $('#hostDur');
  range.oninput = () => setDuration(+range.value, false);
  range.onchange = lobbyChanged;
  setDuration(duration);
  $('#hostStart').onclick = start;
  $('#hostStop').onclick = () => finish(true);
  $('#hostAgain').onclick = backToLobby;
  $('#hostFinal').onclick = finale;
  refreshLobby();
}

export function closeHost() {
  room?.close();
  room = null;
  clearInterval(round?.timer);
  round = null;
  players.clear();
}

function setDuration(v, sync = true) {
  duration = v;
  $('#hostDur').value = v;
  $('#hostDurOut').textContent = v;
  if (sync) lobbyChanged();
}

function onOpen(code) {
  $('#roomCode').textContent = code;
  $('#hostStatus').textContent = '';
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', code);
  $('#inviteLink').href = url.href;
  $('#inviteLink').textContent = url.href;
  const copy = $('#copyInvite');
  copy.disabled = false;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      copy.textContent = '已複製';
      copy.classList.add('done');
    } catch {
      copy.textContent = '請長按下方連結複製';
    }
    setTimeout(() => { copy.textContent = '複製邀請連結'; copy.classList.remove('done'); }, 2000);
  };
  const share = $('#shareInvite');
  share.hidden = !navigator.share;
  share.onclick = () => navigator.share({ title: '活力節拍', text: `一起來玩活力節拍！房間代碼 ${code}`, url: url.href }).catch(() => {});
  const qr = $('#qr');
  qr.innerHTML = '';
  if (window.QRCode) new window.QRCode(qr, { text: url.href, width: 200, height: 200, colorDark: '#1f4e4a', colorLight: '#ffffff' });
  else qr.textContent = '無法產生 QR code，請改用代碼';
}

function onJoin(id, m) {
  const name = String(m.name || '玩家').slice(0, 10);
  const avatar = String(m.avatar || '🎵').slice(0, 4);
  const p = players.get(id) || { id, s: null, done: false };
  Object.assign(p, { name, avatar, online: true, playing: false });
  players.set(id, p);
  room.send(id, { t: 'welcome' });
  room.send(id, lobbyMsg());
  sfx.join();
  refreshLobby(id);
}

function onLeave(id) {
  const p = players.get(id);
  if (!p) return;
  p.online = false;
  if (!round) players.delete(id);
  refreshLobby();
  updateCard(p);
}

function onMessage(id, m) {
  const p = players.get(id);
  if (!p || !round || !p.playing) return;
  if (m.t === 'stats' || m.t === 'done') {
    const prev = p.s;
    p.s = sanitize(m.s);
    if (m.t === 'done') p.done = true;
    updateCard(p, prev);
    if (m.t === 'done' && [...players.values()].every(q => !q.playing || q.done || !q.online)) finish();
  }
}

const num = v => (Number.isFinite(+v) ? Math.max(0, +v) : 0);
function sanitize(s = {}) {
  const o = {};
  for (const k of ['score', 'combo', 'maxCombo', 'perfect', 'great', 'good', 'miss', 'judged']) o[k] = Math.floor(num(s[k]));
  o.acc = Math.min(1, num(s.acc));
  o.progress = Math.min(1, num(s.progress));
  return o;
}

const lobbyMsg = () => ({ t: 'lobby', song: songId, dur: duration, live: !!round });
function lobbyChanged() {
  room?.broadcast(lobbyMsg());
  refreshLobby();
}

function refreshLobby(newId) {
  const list = $('#lobbyPlayers');
  const all = [...players.values()];
  list.innerHTML = all.map(p => `<li data-id="${esc(p.id)}" class="${p.online ? '' : 'gone'}" style="${p.id === newId ? '' : 'animation:none'}">${esc(p.avatar)} ${esc(p.name)}</li>`).join('');
  $('#playerCount2').textContent = all.length;
  $('#emptyHint').hidden = all.length > 0;
  const count = $('#playerCount');
  if (+count.textContent !== all.length) { count.textContent = all.length; pulse(count.parentElement, 'bump', 400); }
  const ready = all.some(p => p.online) && songId;
  const btn = $('#hostStart');
  btn.disabled = !ready;
  btn.classList.toggle('ready', !!ready);
  btn.textContent = !songId ? '先選一首歌' : !all.length ? '等玩家加入' : '開始遊戲';
}

function start() {
  const song = songById(songId);
  if (!song || round) return;
  unlock();
  const dur = duration * 1000;
  const startAt = Date.now() + 4000;
  round = { song, startAt, dur, timer: null, ended: false };
  for (const p of players.values()) {
    p.playing = p.online;
    p.done = false;
    p.s = sanitize({});
  }
  room.broadcast({ t: 'start', song: song.id, dur, startAt });
  $('#liveSong').textContent = song.title;
  $('#liveMeta').textContent = `${song.composer}・${song.year} 年・難度 ${song.level}`;
  buildBoard();
  show('hostLive');
  const clock = $('#liveClock');
  const fill = $('#liveFill');
  let lastSec = null;
  round.timer = setInterval(() => {
    const t = Date.now() - startAt;
    const left = Math.ceil((dur - Math.max(0, t)) / 1000);
    const label = t < 0 ? '準備' : String(Math.max(0, left));
    if (label !== lastSec) {
      lastSec = label;
      clock.textContent = label;
      clock.classList.toggle('urgent', t >= 0 && left <= 5);
      if (t >= 0 && left <= 5 && left > 0) sfx.tick();
    }
    fill.style.transform = `scaleX(${Math.max(0, 1 - Math.max(0, t) / dur)})`;
    if (t > dur + 3000) finish(); // 留一點時間等最後的分數
  }, 100);
}

function ranked() {
  return [...players.values()].filter(p => p.playing).sort((a, b) => (b.s?.score || 0) - (a.s?.score || 0) || (b.s?.maxCombo || 0) - (a.s?.maxCombo || 0));
}

function buildBoard() {
  const board = $('#board');
  board.innerHTML = '';
  for (const p of ranked()) {
    const li = document.createElement('li');
    li.className = 'pc';
    li.dataset.id = p.id;
    li.innerHTML = `
      <span class="pos"></span>
      <span class="name">${esc(p.avatar)} ${esc(p.name)}</span>
      <span class="score">0</span>
      <svg class="ring" viewBox="0 0 60 60" aria-hidden="true"><circle class="bg" cx="30" cy="30" r="25"/><circle class="fg" cx="30" cy="30" r="25" stroke-dasharray="157.1" stroke-dashoffset="0"/><text x="30" y="30">100</text></svg>
      <div class="meta"><span>連擊 <b class="c">0</b></span><span>失誤 <span class="m">0</span></span><span class="st">準備中</span></div>
      <div class="prog"><i></i></div>`;
    p.el = li;
    board.append(li);
  }
  reorder();
}

function updateCard(p, prev) {
  const el = p.el;
  if (!el || !el.isConnected) return;
  const s = p.s || sanitize({});
  tweenNumber(el.querySelector('.score'), s.score, 350);
  el.querySelector('.c').textContent = s.combo;
  el.querySelector('.m').textContent = s.miss;
  el.querySelector('.prog i').style.width = (s.progress * 100).toFixed(1) + '%';
  const acc = s.judged ? s.acc : 1;
  el.querySelector('.fg').style.strokeDashoffset = (157.1 * (1 - acc)).toFixed(1);
  el.querySelector('.ring text').textContent = Math.round(acc * 100);
  el.querySelector('.st').textContent = !p.online ? '離線' : p.done ? '完成' : s.judged ? '遊戲中' : '準備中';
  el.classList.toggle('off', !p.online);
  el.classList.toggle('combo', s.combo >= 10);
  el.querySelector('.score').dataset.combo = s.combo >= 10 ? `×${s.combo}` : '';
  if (prev) {
    if (s.miss > prev.miss) pulse(el, 'miss', 350);
    else if (s.score > prev.score) pulse(el, 'hit', 350);
  }
  scheduleReorder();
}

let reorderPending = false;
function scheduleReorder() {
  if (reorderPending) return;
  reorderPending = true;
  setTimeout(() => { reorderPending = false; reorder(); }, 1200);
}

function reorder() {
  const board = $('#board');
  const order = ranked().map(p => p.el).filter(Boolean);
  const same = order.every((el, i) => board.children[i] === el);
  if (!same) flip(board, () => order.forEach(el => board.append(el)));
  order.forEach((el, i) => { el.querySelector('.pos').textContent = i + 1; });
}

function finish(early = false) {
  if (!round || round.ended) return;
  round.ended = true;
  clearInterval(round.timer);
  if (early) room.broadcast({ t: 'stop' });
  // 提前結束時等玩家送回最後分數
  setTimeout(awards, early ? 1200 : 0);
}

// 每首結束：這首的得分加進總分，像你畫我猜那樣列出「+分數」
function awards() {
  const list = ranked();
  for (const p of list) { p.gain = p.s?.score || 0; p.total = (p.total || 0) + p.gain; }
  const board = list.map(p => ({ n: p.name, a: p.avatar, s: p.gain, T: p.total }));
  list.forEach((p, i) => room.send(p.id, { t: 'result', rank: i + 1, total: list.length, board }));
  show('hostResult');
  $('#podiumSong').textContent = round.song.title + ' 結果';
  renderRound($('#roundList'), list.map(p => ({ name: p.name, avatar: p.avatar, gain: p.gain, total: p.total, gone: !p.online })));
  round = null;
  for (const [id, p] of players) if (!p.online) players.delete(id);
}

// 總結算：依累積總分頒獎，所有玩家同步看到
function finale() {
  const list = [...players.values()].filter(p => p.total != null).sort((a, b) => b.total - a.total);
  const board = list.map(p => ({ n: p.name, a: p.avatar, T: p.total }));
  list.forEach((p, i) => room.send(p.id, { t: 'final', rank: i + 1, count: list.length, board }));
  show('final');
  renderFinal(list.map(p => ({ name: p.name, avatar: p.avatar, total: p.total, gone: !p.online })), {
    actions: [
      ['再玩一輪', () => { for (const p of players.values()) p.total = null; backToLobby(); }, true],
      ['關閉房間', () => document.querySelector('[data-back]').click()],
    ],
  });
}

function backToLobby() {
  for (const p of players.values()) { p.playing = false; p.done = false; p.el = null; }
  show('hostLobby');
  room?.broadcast(lobbyMsg());
  refreshLobby();
}

