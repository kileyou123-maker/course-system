// 玩家端：一局遊戲的畫面、HUD、倒數與結算
import { TileGame } from './game.js';
import { buildChart } from './songs.js';
import { endPreview } from './shelf.js';
import { sfx, unlock, buzz, loadInstruments } from './audio.js';
import { $, show, screen, tweenNumber, pulse, reducedMotion, esc } from './ui.js';

let game = null;
let wake = null;

export function stopGame() {
  closePause();
  removeEventListener('visibilitychange', autoPause);
  game?.destroy();
  game = null;
  wake?.release?.().catch(() => {});
  wake = null;
}

// startPerf：歌曲 0 秒對應的 performance.now()
// canPause：單人可暫停；多人大家共用時鐘，只能離開
export function runGame(song, durationMs, startPerf, { onStats, onEnd, canPause = false, onQuit, onRestart } = {}) {
  stopGame();
  endPreview();
  loadInstruments();
  setupPause({ canPause, onQuit, onRestart });
  const speed = $('#hudSpeed');
  speed.hidden = true;
  const stage = document.querySelector('.game-screen');
  stage.classList.remove('fever');
  const starEls = [...$('#hudStars').children];
  starEls.forEach(el => el.classList.remove('on'));
  unlock();
  const shown = show('game');
  navigator.wakeLock?.request('screen').then(w => { wake = w; }).catch(() => {});
  $('#hudSong').textContent = song.title;
  $('#hudScore').textContent = '0';
  const combo = $('#hudCombo');
  combo.classList.remove('on');
  combo.querySelector('b').textContent = '0';
  const fill = $('#timeFill');
  const cd = $('#countdown');
  cd.innerHTML = '';

  // 畫面切換完再建立 canvas，確保尺寸正確
  shown.then(() => {
    if (screen() !== 'game') return;
    game = new TileGame($('#stage'), {
      chart: buildChart(song, durationMs * 1.5), // 加速後歌曲時間會跑得比較快
      durationMs,
      startAt: startPerf,
      reducedMotion,
      onStats(s) {
        tweenNumber($('#hudScore'), s.score, 250);
        combo.classList.toggle('on', s.combo >= 3);
        if (s.combo >= 3) { combo.querySelector('b').textContent = s.combo; pulse(combo, 'bump', 230); }
        onStats?.(s);
      },
      onFever(on) {
        stage.classList.toggle('fever', on);
        if (on) { banner('狂熱模式！'); sfx.fever(); buzz([15, 25, 15, 25, 15]); }
      },
      onStar(n) {
        const el = starEls[n - 1];
        el.classList.add('on');
        pulse(el, 'pop', 600);
        sfx.star(n);
        buzz(25);
      },
      onSpeed(rate) {
        banner('加速！');
        sfx.speed();
        buzz([20, 30, 20]);
        speed.hidden = false;
        speed.textContent = `速度 ×${rate.toFixed(2).replace(/0$/, '')}`;
        pulse(speed, 'bump', 300);
      },
      onCombo(c) {
        if (c > 0) banner(`連擊 ${c}！`);
      },
      onEnd(s) {
        stopGame();
        onEnd?.(s);
      },
    });
    window.__rrGame = game; // 自動測試用
  });

  // 倒數與時間條
  let lastCount = null;
  const tick = () => {
    if (screen() !== 'game') return;
    const t = game ? game.clock() : performance.now() - startPerf;
    if (game?.paused) { cd.innerHTML = ''; requestAnimationFrame(tick); return; }
    if (t < 0) {
      const n = Math.ceil(-t / 1000);
      if (n !== lastCount && n <= 3) { lastCount = n; cd.innerHTML = `<span>${n}</span>`; sfx.tick(); }
    } else if (lastCount !== 'go' && lastCount !== 'done') {
      lastCount = 'go';
      cd.innerHTML = '<span>開始</span>';
      sfx.go();
      setTimeout(() => { cd.innerHTML = ''; }, 800);
    }
    fill.style.transform = `scaleX(${Math.max(0, 1 - Math.max(0, t) / durationMs)})`;
    fill.style.background = durationMs - t < 5000 ? 'var(--rouge)' : '';
    if (t >= durationMs) { lastCount = 'done'; return; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

let pauseOpts = {};
function autoPause() { if (document.hidden && pauseOpts.canPause && game && !game.paused) openPause(); }

function setupPause(opts) {
  pauseOpts = opts;
  const btn = $('#pauseBtn');
  btn.classList.toggle('quit', !opts.canPause);
  btn.setAttribute('aria-label', opts.canPause ? '暫停' : '離開這一局');
  btn.onclick = openPause;
  addEventListener('visibilitychange', autoPause);
}

function openPause() {
  if (!game || game.ended) return;
  const actions = [];
  if (pauseOpts.canPause) {
    game.pause();
    $('#pauseTitle').textContent = '暫停中';
    $('#pauseNote').textContent = '休息一下，準備好再繼續。';
    actions.push(['繼續', () => { closePause(); game?.resume(); }, true]);
    if (pauseOpts.onRestart) actions.push(['重新開始', () => { closePause(); pauseOpts.onRestart(); }]);
  } else {
    $('#pauseTitle').textContent = '要離開這一局嗎？';
    $('#pauseNote').textContent = '大家一起計時，所以不能暫停。離開後分數會停在現在。';
    actions.push(['繼續玩', closePause, true]);
  }
  actions.push(['離開', () => { const s = game && { ...game.stats, stars: game.stars }; stopGame(); pauseOpts.onQuit?.(s); }]);
  const box = $('#pauseActions');
  box.innerHTML = '';
  for (const [label, fn, primary] of actions) {
    const b = document.createElement('button');
    b.className = 'btn ' + (primary ? 'btn-primary' : 'btn-ghost');
    b.textContent = label;
    b.onclick = fn;
    box.append(b);
  }
  $('#pauseMenu').hidden = false;
  box.firstChild.focus();
}

function closePause() { $('#pauseMenu').hidden = true; }

addEventListener('keydown', e => {
  if (e.key !== 'Escape' || screen() !== 'game') return;
  if ($('#pauseMenu').hidden) openPause();
  else if (pauseOpts.canPause) { closePause(); game?.resume(); }
  else closePause();
});

function banner(text) {
  const b = $('#banner');
  b.textContent = text;
  pulse(b, 'show', 1100);
}

export function showResult(song, s, { waitingRank = false, actions = [], best = null } = {}) {
  show('result');
  // 星星依序跳出
  const stars = [...$('#resStars').children];
  stars.forEach(el => el.classList.remove('on', 'pop'));
  for (let i = 0; i < (s.stars || 0); i++) {
    setTimeout(() => { stars[i].classList.add('on', 'pop'); sfx.star(i + 1); }, 700 + i * 380);
  }
  const rec = $('#resRecord');
  rec.hidden = true;
  if (best != null && s.score > best && s.score > 0) setTimeout(() => { rec.hidden = false; pulse(rec, 'pop', 800); }, 700 + (s.stars || 0) * 380 + 200);
  $('#resSong').textContent = song.title;
  $('#resRank').textContent = '';
  $('#resRank').classList.remove('pop');
  $('#resBoard').innerHTML = '';
  $('#resScore').textContent = '0';
  setTimeout(() => tweenNumber($('#resScore'), s.score, 1200), 250);
  const acc = s.judged ? Math.round((s.perfect + s.great * 0.7 + s.good * 0.4) / s.judged * 100) : 0;
  $('#resStats').innerHTML = [
    ['完美', s.perfect], ['很好', s.great], ['不錯', s.good],
    ['失誤', s.miss], ['最高連擊', s.maxCombo], ['準確率', acc + '%'],
  ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('#resNote').textContent = waitingRank ? '等其他人打完，名次馬上公布' : '';
  const box = $('#resActions');
  box.innerHTML = '';
  for (const [label, fn, primary] of actions) {
    const b = document.createElement('button');
    b.className = 'btn ' + (primary ? 'btn-primary' : 'btn-ghost');
    b.textContent = label;
    b.onclick = fn;
    box.append(b);
  }
}

export function showRank(rank, total, board = []) {
  // 排行榜：前 10 名，自己那行標亮；10 名外補上自己
  const rows = board.slice(0, 10).map((p, i) => ({ ...p, pos: i + 1 }));
  if (rank > rows.length && board[rank - 1]) rows.push({ gap: true }, { ...board[rank - 1], pos: rank });
  $('#resBoard').innerHTML = rows.map((p, i) => p.gap ? '<li class="gap">⋯</li>' :
    `<li class="${p.pos === rank ? 'me' : ''}" style="--i:${i}"><span>${p.pos}</span><b>${esc(p.a || '')} ${esc(p.n || '')}</b><em>${(+p.s || 0).toLocaleString('zh-TW')}</em></li>`).join('');
  const r = $('#resRank');
  r.textContent = `第 ${rank} 名`;
  pulse(r, 'pop', 800);
  $('#resNote').textContent = `共 ${total} 位玩家`;
  if (rank === 1) sfx.fanfare();
}
