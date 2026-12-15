// PeerJS 連線：主持人為中心，玩家各自連線。訊息皆為小型 JSON。
const PREFIX = 'ntunhs-retro-rhythm-v2-';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ALPHABET[b % ALPHABET.length]).join('');
export const normalizeCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

function needPeer() {
  if (!window.Peer) throw new Error('連線元件載入失敗，請確認網路後重新整理');
}

// timeoutMs：多久沒收到玩家消息就當離線（大廳可以寬鬆，遊戲中要快）
export function hostRoom({ onOpen, onJoin, onLeave, onMessage, onError, timeoutMs = () => 15000 }) {
  needPeer();
  const conns = new Map();
  const seen = new Map(); // 玩家 id -> 最後收到訊息的時間
  let peer = null;
  const attach = tries => {
    const code = makeCode();
    peer = new window.Peer(PREFIX + code);
    peer.on('open', () => onOpen(code));
    peer.on('error', e => {
      if (e.type === 'unavailable-id' && tries < 3) { peer.destroy(); attach(tries + 1); return; }
      onError(e);
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* 忽略 */ } });
    peer.on('connection', c => {
      c.on('data', m => {
        if (!m || typeof m !== 'object') return;
        seen.set(c.peer, Date.now());
        if (m.t === 'hb') return;
        if (m.t === 'ping') return c.send({ t: 'pong', sent: m.sent, now: Date.now() });
        if (m.t === 'hello') { conns.set(c.peer, c); return onJoin(c.peer, m); }
        if (conns.has(c.peer)) onMessage(c.peer, m);
      });
      const drop = () => { seen.delete(c.peer); if (conns.delete(c.peer)) { try { c.close(); } catch { /* 忽略 */ } onLeave(c.peer); } };
      c._drop = drop;
      c.on('close', drop);
      c.on('error', drop);
    });
  };
  attach(0);
  const broadcast = m => { for (const c of conns.values()) if (c.open) try { c.send(m); } catch { /* 對方剛斷線 */ } };
  // 心跳：玩家靠它判斷主持人是否還在（直接關分頁時 WebRTC 可能很久才發現斷線）
  const beat = setInterval(() => {
    broadcast({ t: 'hb' });
    // 玩家直接關掉分頁或手機睡著太久，就當離線，並告訴對方原因
    const limit = timeoutMs();
    for (const [id, c] of conns) {
      if (Date.now() - (seen.get(id) ?? Date.now()) <= limit) continue;
      if (c._kicked) continue;
      c._kicked = true;
      try { c.send({ t: 'kick' }); } catch { /* 可能已斷 */ }
      setTimeout(() => c._drop?.(), 400); // 先讓通知送出去再斷線
    }
  }, 2000);
  const bye = () => broadcast({ t: 'bye' });
  addEventListener('pagehide', bye);
  return {
    send(id, m) { const c = conns.get(id); if (c?.open) try { c.send(m); } catch { /* 對方剛斷線 */ } },
    broadcast,
    close() {
      clearInterval(beat);
      removeEventListener('pagehide', bye);
      bye();
      const p = peer;
      setTimeout(() => p?.destroy(), 300); // 讓道別訊息送出去
    },
  };
}

// graceMs：多久沒收到主持人消息就當主持人離開
export function joinRoom(code, hello, { onOpen, onMessage, onClose, onError, graceMs = () => 12000 }) {
  needPeer();
  const peer = new window.Peer();
  let conn = null;
  let offset = 0;
  let bestRtt = Infinity;
  let lastSeen = Date.now();
  let closed = false;
  let watchdog = null;
  const hostGone = reason => {
    if (closed) return;
    closed = true;
    clearInterval(watchdog);
    peer.destroy();
    onClose(reason);
  };
  const timeout = setTimeout(() => { if (!conn?.open) onError(new Error('找不到這個房間，請確認代碼')); }, 12000);
  peer.on('error', e => {
    clearTimeout(timeout);
    onError(e.type === 'peer-unavailable' ? new Error('找不到這個房間，請確認代碼') : e);
  });
  peer.on('open', () => {
    conn = peer.connect(PREFIX + code, { reliable: true });
    conn.on('open', () => {
      clearTimeout(timeout);
      conn.send(hello);
      // 多次量測取來回最短的一次，估算與主持人的時鐘差
      for (let i = 0; i < 6; i++) setTimeout(() => conn.open && conn.send({ t: 'ping', sent: Date.now() }), i * 250);
      lastSeen = Date.now();
      let n = 0;
      watchdog = setInterval(() => {
        if (Date.now() - lastSeen > graceMs()) return hostGone('timeout');
        if (++n % 2 === 0 && conn.open) try { conn.send({ t: 'hb' }); } catch { /* 忽略 */ }
      }, 1000);
      onOpen();
    });
    conn.on('data', m => {
      lastSeen = Date.now();
      if (m?.t === 'hb') return;
      if (m?.t === 'bye') return hostGone('bye');
      if (m?.t === 'kick') return hostGone('kick');
      if (m?.t === 'pong') {
        const now = Date.now();
        const rtt = now - m.sent;
        if (rtt < bestRtt) { bestRtt = rtt; offset = m.now - (m.sent + now) / 2; }
        return;
      }
      onMessage(m);
    });
    conn.on('close', () => hostGone('close'));
  });
  return {
    send(m) { if (conn?.open) try { conn.send(m); } catch { /* 連線剛斷 */ } },
    hostToLocal(hostMs) { return hostMs - offset; },
    close() { closed = true; clearInterval(watchdog); peer.destroy(); },
  };
}
