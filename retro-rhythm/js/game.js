// 別踩白塊引擎：Canvas 繪製、多點觸控、判定、特效
import { playNote, audioTime, sfx, buzz } from './audio.js';
import { Backing } from './arrange.js';

const COLS = 4;
const KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
const KEY_LABELS = ['D', 'F', 'J', 'K'];
// 判定看點下去的時機和音樂拍子差多少（hitY 是對齊音樂的位置，畫面上不畫線，方塊到時會發光提示）
const JUDGE = [
  { name: '完美', beats: 0.25, min: 120, pts: 100, color: '#b8902e', key: 'perfect' },
  { name: '很好', beats: 0.5, min: 220, pts: 70, color: '#1f4e4a', key: 'great' },
  { name: '不錯', beats: Infinity, min: Infinity, pts: 40, color: '#5f6b63', key: 'good' },
];
const HIT = JUDGE[0];
// 分數達到門檻就加速（每階 +8%）
const SPEED_TIERS = [1500, 3500, 6000, 9000, 12500];
const SPEED_STEP = 0.08;
const C = {
  lane: '#f7f4ec', lane2: '#efebe0', divider: '#d9d6ca', key: '#000', keyEdge: '#b8902e',
  hit: '#e2c46e', miss: '#a61b29', line: '#b8902e', hold: '#143633',
};

export class TileGame {
  constructor(canvas, { chart, durationMs, startAt, onStats, onEnd, onCombo, onSpeed, onStar, reducedMotion = false }) {
    this.cv = canvas;
    this.g = canvas.getContext('2d');
    this.chart = chart; // { tiles, beatMs, visibleBeats }
    this.tiles = chart.tiles.map(t => ({ ...t, state: 'live', fx: 0, held: 0 }));
    this.durationMs = durationMs;
    // 歌曲時間會隨加速變快；遊戲長度以實際經過時間（扣掉暫停）計算
    this.songT = performance.now() - startAt;
    this.lastReal = performance.now();
    this.playT = 0;
    this.rate = 1;
    this.tier = 0;
    this.pausedSince = null;
    this.resumeAt = null;
    this.onSpeed = onSpeed;
    this.backing = new Backing(chart.arr, { beatMs: chart.beatMs, lead: chart.lead });
    this.onStar = onStar;
    this.beams = [];
    this.vignette = 0;
    // 三顆星門檻：依這首歌在遊戲時間內可彈的方塊數估算
    const reachable = chart.tiles.filter(t => t.t < durationMs).length;
    this.starAt = [0.3, 0.55, 0.8].map(k => Math.round(reachable * 100 * 1.35 * k / 50) * 50);
    this.stars = 0;
    this.onStats = onStats;
    this.onEnd = onEnd;
    this.onCombo = onCombo;
    this.rm = reducedMotion;
    this.stats = { score: 0, combo: 0, maxCombo: 0, perfect: 0, great: 0, good: 0, miss: 0, judged: 0 };
    this.fx = []; // 圈、粒子、文字
    this.flashes = [];
    this.holds = new Map(); // pointerId -> tile
    this.shake = 0;
    this.beatGlow = 0;
    this.lastBeat = -1;
    this.cursor = 0; // 第一個尚未處理的方塊
    this.ended = false;
    this.hintShown = false;
    this.resize = this.resize.bind(this);
    this.loop = this.loop.bind(this);
    this.down = this.down.bind(this);
    this.up = this.up.bind(this);
    this.keydown = this.keydown.bind(this);
    this.keyup = this.keyup.bind(this);
    this.showKeys = matchMedia('(pointer: fine)').matches;
    addEventListener('keydown', this.keydown);
    addEventListener('keyup', this.keyup);
    addEventListener('resize', this.resize);
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
    canvas.addEventListener('pointerleave', this.up);
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.resize);
    removeEventListener('keydown', this.keydown);
    removeEventListener('keyup', this.keyup);
    this.cv.removeEventListener('pointerdown', this.down);
    this.cv.removeEventListener('pointerup', this.up);
    this.cv.removeEventListener('pointercancel', this.up);
    this.cv.removeEventListener('pointerleave', this.up);
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2.5);
    const r = this.cv.getBoundingClientRect();
    this.W = r.width;
    this.H = r.height;
    this.cv.width = Math.round(r.width * dpr);
    this.cv.height = Math.round(r.height * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.colW = this.W / COLS;
    this.hitY = this.H * 0.8;
    this.speed = this.hitY / (this.chart.beatMs * this.chart.visibleBeats); // px / ms
  }

  now() { return this.songT; }

  // 倒數期間為負值，開始後為已玩的實際毫秒數
  clock() { return this.songT < 0 ? this.songT : this.playT; }

  get paused() { return this.pausedSince != null; }

  advance(real) {
    const dt = real - this.lastReal; // 照真實時間走，多人時才不會和主持人不同步
    this.lastReal = real;
    if (this.paused || this.ended) return;
    const before = this.songT;
    this.songT += dt * (before < 0 ? 1 : this.rate);
    if (this.songT >= 0) this.playT += before < 0 ? this.songT / this.rate : dt;
  }

  pause() {
    if (this.paused || this.ended) return;
    this.pausedSince = performance.now();
    this.resumeAt = null;
    for (const t of this.holds.values()) this.releaseHold(t, this.songT);
    this.holds.clear();
  }

  // 倒數後繼續
  resume(countdownMs = 2400) {
    if (!this.paused) return;
    this.resumeAt = performance.now() + countdownMs;
  }

  // 照原曲節奏彈出這塊的音：第一個音馬上響，後面的音對齊伴奏的拍子
  playTile(tile, now) {
    const at = audioTime();
    if (tile.hold) {
      const n = tile.notes[0];
      tile.noteIdx = 1;
      playNote(n.midi, { sustain: Math.max(0.3, n.dur / this.rate / 1000), vel: 0.9 });
      return;
    }
    tile.notes.forEach((n, i) => {
      const wait = i === 0 ? 0 : Math.max(0, tile.t + n.off - now) / this.rate / 1000;
      playNote(n.midi, { when: at + wait, sustain: Math.max(0.3, n.dur / this.rate / 1000), vel: i === 0 ? 0.9 : 0.75 });
    });
  }

  checkSpeed() {
    let tier = 0;
    while (tier < SPEED_TIERS.length && this.stats.score >= SPEED_TIERS[tier]) tier++;
    if (tier <= this.tier) return;
    this.tier = tier;
    this.rate = 1 + tier * SPEED_STEP;
    this.speedFx = performance.now();
    this.onSpeed?.(this.rate, tier);
  }

  // 方塊的上下緣（螢幕座標）
  span(t, now) {
    const bottom = this.hitY - (t.t - now) * this.speed;
    return [bottom - t.dur * this.speed, bottom];
  }

  keydown(e) {
    const col = KEYS[e.code];
    if (col == null || e.repeat || e.target.closest?.('input, button')) return;
    e.preventDefault();
    this.press(col, null, 'key' + col);
  }

  keyup(e) {
    const col = KEYS[e.code];
    if (col == null) return;
    this.up({ pointerId: 'key' + col });
  }

  down(e) {
    e.preventDefault();
    const r = this.cv.getBoundingClientRect();
    const col = Math.max(0, Math.min(COLS - 1, Math.floor((e.clientX - r.left) / this.colW)));
    if (this.press(col, e.clientY - r.top, e.pointerId)) {
      try { this.cv.setPointerCapture(e.pointerId); } catch { /* 忽略 */ }
    }
  }

  // 回傳 true 代表開始長按
  press(col, y, pointerId) {
    if (this.ended || this.paused) return false;
    const now = this.now();
    // 方塊只要還在畫面上，點到它就算數（y 為 null 表示鍵盤：打該欄最下面那塊）
    let target = null;
    for (let i = this.cursor; i < this.tiles.length; i++) {
      const t = this.tiles[i];
      if (t.t - now > this.earlyWindow()) break;
      if (t.state !== 'live' || t.col !== col) continue;
      const [visTop, bottom] = this.visSpan(t, now);
      if (bottom < 0) continue;
      if (y == null || (y >= visTop - 40 && y <= bottom + 60)) { target = t; break; }
    }
    if (!target) { this.wrongTap(col, y ?? this.H * 0.8); return false; }
    const j = this.judge(now - target.t);
    target.state = 'hit';
    target.fx = performance.now();
    this.stats[j.key]++;
    this.stats.judged++;
    this.stats.combo++;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.combo);
    const gained = Math.round(j.pts * this.multiplier());
    this.stats.score += gained;
    this.playTile(target, now);
    buzz(12);
    const cx = (col + 0.5) * this.colW;
    const [visTop, bottom] = this.visSpan(target, now);
    const cy = Math.min(Math.max(y ?? bottom - 20, visTop), Math.min(bottom, this.H - 10));
    this.burst(cx, cy, j);
    this.beams.push({ col, y: cy, at: performance.now(), color: j.color });
    this.fx.push({ kind: 'plus', x: cx + this.colW * 0.28, y: cy - 6, text: '+' + gained, at: performance.now() });
    this.afterHit();
    if (target.hold) {
      target.pressY = cy;
      target.holdT0 = target.t - (this.hitY - cy) / this.speed; // 方塊底部經過手指的時間
      target.holdPts = gained;
      target.held = 0;
      target.state = 'holding';
      this.holds.set(pointerId, target);
      return true;
    }
    return false;
  }

  up(e) {
    const t = this.holds.get(e.pointerId);
    if (!t) return;
    this.holds.delete(e.pointerId);
    this.releaseHold(t, this.now());
  }

  releaseHold(t, now) {
    if (t.state !== 'holding') return;
    const done = now >= t.holdT0 + t.dur - this.chart.beatMs * 0.3;
    t.state = 'hit';
    t.fx = performance.now();
    t.fill = done ? 1 : Math.min(1, Math.max(0.05, (now - t.holdT0) / t.dur));
    const cx = (t.col + 0.5) * this.colW;
    if (done) {
      const bonus = Math.round(60 * this.multiplier());
      this.stats.score += bonus;
      t.holdPts = (t.holdPts || 0) + bonus;
      this.floatText(cx, t.pressY - 70, `長按 +${t.holdPts}`, C.keyEdge, 1.15);
      this.burst(cx, t.pressY - 20, HIT);
      buzz(20);
    } else if (t.holdPts) {
      this.floatText(cx, t.pressY - 60, `+${t.holdPts}`, C.keyEdge);
    }
    this.pushStats();
  }

  wrongTap(col, y) {
    this.flashes.push({ col, y, at: performance.now() });
    this.registerMiss();
    this.floatText((col + 0.5) * this.colW, y, '點到白鍵', C.miss);
    buzz([30, 40, 30]);
  }

  registerMiss() {
    this.stats.miss++;
    this.stats.judged++;
    if (this.stats.combo >= 10) this.onCombo?.(-1);
    this.stats.combo = 0;
    this.vignette = 1;
    if (!this.rm) this.shake = 1;
    sfx.miss();
    this.pushStats(true);
  }

  afterHit(countCombo = true) {
    const c = this.stats.combo;
    if (countCombo && c > 0 && c % 25 === 0) { this.onCombo?.(c); sfx.milestone(); }
    while (this.stars < 3 && this.stats.score >= this.starAt[this.stars]) this.onStar?.(++this.stars);
    this.checkSpeed();
    this.pushStats();
  }

  multiplier() { return 1 + Math.min(10, Math.floor(this.stats.combo / 10)) * 0.1; }
  earlyWindow() { return this.hitY / this.speed; } // 方塊從畫面頂端進來起就能點

  judge(delta) {
    const d = Math.abs(delta);
    return JUDGE.find(j => d <= Math.max(j.min, j.beats * this.chart.beatMs));
  }

  // 畫面上看得到的上下緣（點擊方塊最高一拍）
  visSpan(t, now) {
    const [top, bottom] = this.span(t, now);
    return [t.hold ? top : bottom - this.chart.tapMs * this.speed, bottom];
  }

  pushStats(miss = false) {
    const s = this.stats;
    const acc = s.judged ? (s.perfect + s.great * 0.7 + s.good * 0.4) / s.judged : 1;
    this.onStats?.({ ...s, acc, stars: this.stars, progress: Math.min(1, this.playT / this.durationMs), speed: this.rate, miss });
  }

  burst(x, y, j) {
    const now = performance.now();
    this.fx.push({ kind: 'ring', x, y, at: now, color: j.color, size: j === HIT ? 1.4 : 1 });
    this.floatText(x, y - 30, j.name, j.color);
    if (this.rm) return;
    const n = j === HIT ? 14 : 8;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.25 + Math.random() * 0.45;
      this.fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.35, at: now, life: 500 + Math.random() * 300, color: Math.random() < 0.5 ? C.keyEdge : C.hit, s: 3 + Math.random() * 4, rot: Math.random() * 6 });
    }
    if (Math.random() < 0.5) this.fx.push({ kind: 'note', x, y, vx: (Math.random() - 0.5) * 0.15, vy: -0.18, at: now, life: 900, glyph: Math.random() < 0.5 ? '♪' : '♫' });
  }

  floatText(x, y, text, color, scale = 1) {
    this.fx.push({ kind: 'text', x, y, text, color, at: performance.now(), scale });
  }

  loop() {
    this.raf = requestAnimationFrame(this.loop);
    const real = performance.now();
    if (this.paused && this.resumeAt && real >= this.resumeAt) { this.pausedSince = null; this.resumeAt = null; }
    this.advance(real);
    if (this.paused) {
      this.draw(this.songT, real);
      if (this.resumeAt) this.drawResume(Math.ceil((this.resumeAt - real) / 800));
      return;
    }
    const now = this.now();
    if (!this.ended) this.backing.update(now, this.rate);
    // 方塊完全離開畫面底部才算漏掉（長按方塊是開頭離開畫面就來不及）
    while (this.cursor < this.tiles.length) {
      const t = this.tiles[this.cursor];
      if (t.state === 'live') {
        const [visTop, bottom] = this.visSpan(t, now);
        if (t.hold ? bottom > this.H + 10 : visTop > this.H) {
          t.state = 'missed';
          t.fx = real;
          this.registerMiss();
          this.floatText((t.col + 0.5) * this.colW, this.H - 50, '漏掉了', C.miss);
        }
      }
      if (t.state === 'live' || t.state === 'holding') break;
      this.cursor++;
    }
    // 長按進行中：加分與自動完成
    for (const [id, t] of this.holds) {
      if (now >= t.holdT0 + t.dur) { this.holds.delete(id); this.releaseHold(t, now); continue; }
      while (t.noteIdx < t.notes.length && now >= t.holdT0 + t.notes[t.noteIdx].off) {
        const n = t.notes[t.noteIdx++];
        playNote(n.midi, { sustain: Math.max(0.3, n.dur / this.rate / 1000), vel: 0.8 });
      }
      const beats = Math.floor((now - t.holdT0) / this.chart.beatMs);
      if (beats > t.held) {
        const pts = Math.round(20 * (beats - t.held) * this.multiplier());
        this.stats.score += pts;
        t.holdPts = (t.holdPts || 0) + pts;
        t.held = beats;
        this.fx.push({ kind: 'ring', x: (t.col + 0.5) * this.colW, y: t.pressY, at: real, color: C.keyEdge, size: 0.6 });
        buzz(6);
        this.afterHit(false);
      }
    }
    // 節拍脈動
    const beat = Math.floor(now / this.chart.beatMs);
    if (beat !== this.lastBeat) { this.lastBeat = beat; if (beat >= 0) this.beatGlow = 1; }
    this.beatGlow *= 0.9;
    this.shake *= 0.85;
    this.vignette *= 0.92;

    this.draw(now, real);

    if (!this.ended && this.playT >= this.durationMs) {
      this.ended = true;
      for (const t of this.holds.values()) this.releaseHold(t, now);
      this.holds.clear();
      this.pushStats();
      setTimeout(() => this.onEnd?.({ ...this.stats, stars: this.stars }), 600);
    }
  }

  draw(now, real) {
    const { g, W, H, colW, hitY } = this;
    g.save();
    if (this.shake > 0.02) g.translate((Math.random() - 0.5) * 14 * this.shake, (Math.random() - 0.5) * 8 * this.shake);
    // 白鍵欄
    for (let c = 0; c < COLS; c++) {
      g.fillStyle = c % 2 ? C.lane2 : C.lane;
      g.fillRect(c * colW, -20, colW, H + 40);
    }
    g.fillStyle = C.divider;
    for (let c = 1; c < COLS; c++) g.fillRect(c * colW - 1, -20, 2, H + 40);
    // 點中時該欄往上射出的光柱
    this.beams = this.beams.filter(b => real - b.at < 380);
    for (const b of this.beams) {
      const k = (real - b.at) / 380;
      const grad = g.createLinearGradient(0, b.y, 0, b.y - H * 0.6);
      grad.addColorStop(0, C.hit);
      grad.addColorStop(1, 'rgba(226,196,110,0)');
      g.globalAlpha = (1 - k) * 0.55;
      g.fillStyle = grad;
      g.fillRect(b.col * colW + colW * 0.1 * k, b.y - H * 0.6, colW * (1 - 0.2 * k), H * 0.6);
      g.globalAlpha = 1;
    }
    // 點錯閃紅
    this.flashes = this.flashes.filter(f => real - f.at < 350);
    for (const f of this.flashes) {
      g.globalAlpha = 1 - (real - f.at) / 350;
      g.fillStyle = C.miss;
      g.fillRect(f.col * colW, 0, colW, H);
      g.globalAlpha = 1;
    }
    if (this.showKeys) {
      g.font = '700 20px Huninn, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#b9b4a3';
      for (let c = 0; c < COLS; c++) g.fillText(KEY_LABELS[c], (c + 0.5) * colW, H - 24);
    }

    // 加速時的速度線
    if (this.speedFx && !this.rm) {
      const k = (real - this.speedFx) / 900;
      if (k < 1) {
        g.strokeStyle = C.keyEdge;
        g.globalAlpha = (1 - k) * 0.7;
        g.lineWidth = 3;
        for (let i = 0; i < 14; i++) {
          const x = ((i * 97) % 100) / 100 * W;
          const y = ((real * (1.6 + (i % 4) * 0.3) + i * 211) % (H + 200)) - 100;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x, y + 90);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    }

    // 方塊
    const pad = 3;
    for (let i = Math.max(0, this.cursor - 8); i < this.tiles.length; i++) {
      const t = this.tiles[i];
      const [top, bottom] = this.span(t, now);
      if (bottom < -10) break;
      if (top > H + 10) continue;
      const x = t.col * colW + pad;
      const w = colW - pad * 2;
      // 點擊方塊最高一拍，只有長按方塊會畫得長（跟別踩白塊一樣：長的就是要按住）
      const visTop = t.hold ? top : bottom - this.chart.tapMs * this.speed;
      const h = Math.max(8, bottom - visTop - pad * 2);
      const y = visTop + pad;
      if (t.hold && t.state !== 'missed') {
        const p = t.state === 'live' ? 0 : t.state === 'holding' ? Math.min(1, Math.max(0, (now - t.holdT0) / t.dur)) : t.fill ?? 1;
        this.drawHold(t, x, y, w, h, p, real);
        continue;
      }
      if (t.state === 'hit') {
        const k = Math.min(1, (real - t.fx) / 220);
        if (k >= 1) continue;
        g.globalAlpha = 1 - k;
        g.fillStyle = C.hit;
        const grow = k * 8;
        rr(g, x - grow, y - grow, w + grow * 2, h + grow * 2, 8);
        g.fill();
        g.globalAlpha = 1;
        continue;
      }
      if (t.state === 'missed') {
        const k = Math.min(1, (real - t.fx) / 600);
        g.globalAlpha = 1 - k * 0.7;
        g.fillStyle = (Math.floor((real - t.fx) / 100) % 2) ? C.miss : C.key;
        rr(g, x, y, w, h, 8);
        g.fill();
        g.globalAlpha = 1;
        continue;
      }
      g.fillStyle = C.key;
      rr(g, x, y, w, h, 8);
      g.fill();
      // 黃銅上緣
      g.fillStyle = C.keyEdge;
      rr(g, x + 6, y + 4, w - 12, 3, 2);
      g.fill();
      // 到了「完美」的時機就發光，提示現在點最好
      const d = Math.abs(now - t.t);
      const perfectMs = Math.max(JUDGE[0].min, JUDGE[0].beats * this.chart.beatMs);
      if (d <= perfectMs * 1.4) {
        const k = 1 - d / (perfectMs * 1.4);
        g.save();
        g.shadowColor = C.hit;
        g.shadowBlur = 24 * k;
        g.strokeStyle = C.hit;
        g.globalAlpha = 0.4 + 0.6 * k;
        g.lineWidth = 3 + 3 * k;
        rr(g, x + 1.5, y + 1.5, w - 3, h - 3, 8);
        g.stroke();
        g.restore();
      }
      // 導引：第一顆方塊的提示
      if (i === 0 && t.state === 'live' && now < t.t + 50) {
        const pulse = 0.5 + 0.5 * Math.sin(real / 160);
        g.strokeStyle = C.keyEdge;
        g.lineWidth = 3 + pulse * 3;
        rr(g, x - 4, y - 4, w + 8, h + 8, 12);
        g.stroke();
        g.fillStyle = C.keyEdge;
        g.font = '700 18px Huninn, sans-serif';
        g.textAlign = 'center';
        g.fillText('點這裡開始', x + w / 2, Math.max(28, y - 14));
      }
    }

    // 特效
    this.fx = this.fx.filter(f => {
      const age = real - f.at;
      if (f.kind === 'ring') {
        const k = age / 420;
        if (k >= 1) return false;
        g.strokeStyle = f.color;
        g.globalAlpha = 1 - k;
        for (const off of [0, 0.18]) {
          const kk = Math.max(0, k - off);
          g.lineWidth = 4 * (1 - kk);
          g.beginPath();
          g.arc(f.x, f.y, 14 + ease(kk) * colW * 0.6 * f.size, 0, Math.PI * 2);
          g.stroke();
        }
        g.globalAlpha = 1;
        return true;
      }
      if (f.kind === 'spark') {
        if (age > f.life) return false;
        const t = age;
        const x = f.x + f.vx * t;
        const y = f.y + f.vy * t + 0.0006 * t * t;
        g.globalAlpha = 1 - age / f.life;
        g.fillStyle = f.color;
        g.save();
        g.translate(x, y);
        g.rotate(f.rot + t / 120);
        g.fillRect(-f.s / 2, -f.s / 2, f.s, f.s);
        g.restore();
        g.globalAlpha = 1;
        return true;
      }
      if (f.kind === 'note') {
        if (age > f.life) return false;
        g.globalAlpha = 1 - age / f.life;
        g.fillStyle = C.keyEdge;
        g.font = '28px serif';
        g.textAlign = 'center';
        g.fillText(f.glyph, f.x + f.vx * age + Math.sin(age / 90) * 8, f.y + f.vy * age);
        g.globalAlpha = 1;
        return true;
      }
      if (f.kind === 'plus') {
        const k = age / 600;
        if (k >= 1) return false;
        g.globalAlpha = 1 - k;
        g.font = '700 18px Huninn, sans-serif';
        g.textAlign = 'center';
        g.fillStyle = C.keyEdge;
        g.fillText(f.text, f.x, f.y - ease(k) * 50);
        g.globalAlpha = 1;
        return true;
      }
      if (f.kind === 'text') {
        const k = age / 650;
        if (k >= 1) return false;
        const s = (k < 0.15 ? 0.6 + k / 0.15 * 0.6 : 1.2 - Math.min(0.2, (k - 0.15))) * f.scale;
        g.save();
        g.translate(f.x, f.y - ease(k) * 40);
        g.scale(s, s);
        g.globalAlpha = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
        g.font = '700 26px "LXGW WenKai TC", serif';
        g.textAlign = 'center';
        g.lineWidth = 5;
        g.strokeStyle = '#fff';
        g.strokeText(f.text, 0, 0);
        g.fillStyle = f.color;
        g.fillText(f.text, 0, 0);
        g.restore();
        g.globalAlpha = 1;
        return true;
      }
      return false;
    });
    if (this.vignette > 0.03) {
      const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      v.addColorStop(0, 'rgba(166,27,41,0)');
      v.addColorStop(1, `rgba(166,27,41,${0.55 * this.vignette})`);
      g.fillStyle = v;
      g.fillRect(0, 0, W, H);
    }
    g.restore();
  }
}

TileGame.prototype.drawResume = function (n) {
  const g = this.g;
  g.fillStyle = '#f7f4ecb0';
  g.fillRect(0, 0, this.W, this.H);
  g.fillStyle = '#1f4e4a';
  g.font = `700 ${Math.min(this.W * 0.4, 200)}px "LXGW WenKai TC", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), this.W / 2, this.H * 0.45);
  g.textBaseline = 'alphabetic';
};

// 長按：黑色長條、中間細線、底部圓圈；按住時亮色從底部往上長，頂端有發光圓點
// 長按（仿別踩白塊）：黑色長條、中間細線、每拍一顆圓點、底部起點圓圈。
// 按住時亮色從底部往上長到判定線，經過的圓點亮起，頂端顯示累積分數。
TileGame.prototype.drawHold = function (t, x, y, w, h, p, real) {
  const g = this.g;
  const cx = x + w / 2;
  const holding = t.state === 'holding';
  const done = t.state === 'hit';
  const beatPx = this.chart.beatMs * this.speed;
  g.fillStyle = done && p < 1 ? '#3a3a3a' : C.key;
  rr(g, x, y, w, h, 8);
  g.fill();
  // 中間細線
  g.fillStyle = '#ffffff40';
  g.fillRect(cx - 1, y + 14, 2, Math.max(0, h - 28));
  // 亮色填滿
  const fh = p > 0 ? Math.max(12, h * p) : 0;
  const top = y + h - fh;
  if (fh > 0) {
    const grad = g.createLinearGradient(0, top, 0, y + h);
    grad.addColorStop(0, C.hit);
    grad.addColorStop(1, C.keyEdge);
    g.fillStyle = grad;
    g.globalAlpha = done && p >= 1 ? 0.75 + 0.25 * Math.sin(real / 90) : 1;
    rr(g, x, top, w, fh, 8);
    g.fill();
    g.globalAlpha = 1;
  }
  // 每拍的圓點：被填到的亮起
  for (let k = 1; k * beatPx < h - 10; k++) {
    const dy = y + h - k * beatPx;
    const lit = dy >= top - 1 && fh > 0;
    g.beginPath();
    g.arc(cx, dy, lit ? 6 : 5, 0, Math.PI * 2);
    if (lit) { g.fillStyle = '#fff'; g.fill(); } else { g.strokeStyle = '#ffffff66'; g.lineWidth = 2; g.stroke(); }
  }
  if (p <= 0) {
    // 起點圓圈：提示從這裡按住
    const r = Math.min(w * 0.18, 18);
    const pulse = 1 + 0.08 * Math.sin(real / 140);
    g.strokeStyle = C.keyEdge;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, y + h - r - 10, r * pulse, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = C.keyEdge;
    g.beginPath();
    g.arc(cx, y + h - r - 10, r * 0.35, 0, Math.PI * 2);
    g.fill();
    return;
  }
  if (holding) {
    // 頂端發光圓點與累積分數
    g.save();
    g.shadowColor = '#fff';
    g.shadowBlur = 18;
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(cx, top + 2, 10 + Math.sin(real / 70) * 2, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.font = '700 20px Huninn, sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.strokeStyle = '#000';
    g.strokeText(`+${t.holdPts || 0}`, cx, top - 16);
    g.fillStyle = C.hit;
    g.fillText(`+${t.holdPts || 0}`, cx, top - 16);
  }
};

function rr(g, x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  g.beginPath();
  g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h);
}
const ease = k => 1 - (1 - k) ** 3;
