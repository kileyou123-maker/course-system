// 共用介面工具：換頁轉場、數字滾動、名次換位、彩帶、可拖曳唱片
export const $ = sel => document.querySelector(sel);
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let current = null;
let shown = null;
// 回傳在新畫面真正顯示後才完成的 Promise
export function show(name) {
  const next = document.querySelector(`[data-screen="${name}"]`);
  if (!next || next === current) return Promise.resolve();
  const prev = shown;
  current = next;
  const swap = () => {
    prev?.classList.remove('active');
    for (const el of document.querySelectorAll('.screen.active')) if (el !== next) el.classList.remove('active');
    next.classList.add('active');
    shown = next;
    scrollTo(0, 0);
  };
  if (document.startViewTransition && !reducedMotion) return document.startViewTransition(swap).updateCallbackDone.catch(() => {});
  swap();
  return Promise.resolve();
}
export const screen = () => current?.dataset.screen;

// 數字平滑滾到目標值
const tweens = new WeakMap();
export function tweenNumber(el, to, ms = 500) {
  const from = tweens.get(el)?.value ?? (+el.textContent.replace(/\D/g, '') || 0);
  const start = performance.now();
  const state = { value: from };
  tweens.set(el, state);
  const step = now => {
    if (tweens.get(el) !== state) return;
    const k = Math.min(1, (now - start) / ms);
    state.value = Math.round(from + (to - from) * (1 - (1 - k) ** 3));
    el.textContent = state.value.toLocaleString('zh-TW');
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// 重新排序後讓元素從舊位置滑到新位置
export function flip(container, reorder) {
  // 先停掉上一輪還沒跑完的動畫，否則量到的是半路的位置，卡片會疊在一起
  for (const el of container.children) el.getAnimations().forEach(a => a.cancel());
  const before = new Map([...container.children].map(el => [el, el.getBoundingClientRect()]));
  reorder();
  if (reducedMotion) return;
  for (const el of container.children) {
    const a = before.get(el);
    if (!a) continue;
    const b = el.getBoundingClientRect();
    const dx = a.left - b.left;
    const dy = a.top - b.top;
    if (!dx && !dy) continue;
    el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}

// 重新觸發一次 CSS 動畫 class
export function pulse(el, cls, ms = 400) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  clearTimeout(el['_t' + cls]);
  el['_t' + cls] = setTimeout(() => el.classList.remove(cls), ms);
}

export function shake(el) {
  if (reducedMotion) return;
  el.animate([{ transform: 'none' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
}

// 彩帶：簡單物理（重力、空氣阻力、翻轉）
export function confetti(canvas, ms = 4500) {
  if (reducedMotion) return;
  const g = canvas.getContext('2d');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  g.scale(dpr, dpr);
  const colors = ['#b8902e', '#e2c46e', '#a61b29', '#1f4e4a', '#f3eee2'];
  const bits = Array.from({ length: 160 }, (_, i) => ({
    x: innerWidth * (i % 2 ? 0.15 : 0.85), y: innerHeight * 0.75,
    vx: (i % 2 ? 1 : -1) * (2 + Math.random() * 6), vy: -(9 + Math.random() * 9),
    s: 6 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[i % colors.length],
  }));
  const start = performance.now();
  const frame = now => {
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) {
      b.vy += 0.28; b.vx *= 0.985; b.vy *= 0.985;
      b.x += b.vx; b.y += b.vy; b.r += b.vr;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.scale(1, Math.cos(b.r * 2));
      g.fillStyle = b.c;
      g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
      g.restore();
    }
    if (now - start < ms) requestAnimationFrame(frame);
    else g.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(frame);
}

// 等待時可以拖著轉的唱片：放手後依慣性慢慢停回原本轉速
export function spinnable(el, { onTap, target = 3.3 } = {}) {
  let angle = 0, vel = 0.2, dragging = false, last = 0, lastT = 0, moved = 0;
  const center = () => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const ang = e => { const [cx, cy] = center(); return Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI; };
  el.style.animation = 'none';
  el.style.touchAction = 'none';
  el.style.cursor = 'grab';
  el.addEventListener('pointerdown', e => { dragging = true; moved = 0; last = ang(e); lastT = performance.now(); el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
  el.addEventListener('pointermove', e => {
    if (!dragging) return;
    const a = ang(e);
    let d = a - last;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    const now = performance.now();
    angle += d;
    moved += Math.abs(d);
    vel = d / Math.max(1, now - lastT) * 16;
    last = a; lastT = now;
  });
  const end = () => { dragging = false; el.style.cursor = 'grab'; };
  el.addEventListener('pointerup', e => { if (dragging && moved < 6) { onTap?.(e); vel += 8; } end(); });
  el.addEventListener('pointercancel', end);
  const tick = () => {
    if (!el.isConnected) return;
    if (!dragging) { vel += (target - vel) * 0.03; angle += vel; }
    el.style.transform = `rotate(${angle}deg)`;
    requestAnimationFrame(tick);
  };
  if (!reducedMotion) requestAnimationFrame(tick);
  return { setTarget(v) { target = v; }, kick(v) { vel += v; } };
}

export function stars(level) {
  return `<span class="stars" aria-label="難度 ${level} / 10">${Array.from({ length: 10 }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>`;
}

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
