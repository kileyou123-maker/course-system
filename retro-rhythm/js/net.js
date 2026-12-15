// PeerJS 連線：主辦人為中心，玩家各自連線。訊息皆為小型 JSON。
const PREFIX = 'ntunhs-retro-rhythm-v2-';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ALPHABET[b % ALPHABET.length]).join('');
export const normalizeCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

function needPeer() {
  if (!window.Peer) throw new Error('連線元件載入失敗，請確認網路後重新整理');
}

export function hostRoom({ onOpen, onJoin, onLeave, onMessage, onError }) {
  needPeer();
  const conns = new Map();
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
        if (m.t === 'ping') return c.send({ t: 'pong', sent: m.sent, now: Date.now() });
        if (m.t === 'hello') { conns.set(c.peer, c); return onJoin(c.peer, m); }
        if (conns.has(c.peer)) onMessage(c.peer, m);
      });
      const drop = () => { if (conns.delete(c.peer)) onLeave(c.peer); };
      c.on('close', drop);
      c.on('error', drop);
    });
  };
  attach(0);
  return {
    send(id, m) { const c = conns.get(id); if (c?.open) c.send(m); },
    broadcast(m) { for (const c of conns.values()) if (c.open) c.send(m); },
    close() { peer?.destroy(); },
  };
}

export function joinRoom(code, hello, { onOpen, onMessage, onClose, onError }) {
  needPeer();
  const peer = new window.Peer();
  let conn = null;
  let offset = 0;
  let bestRtt = Infinity;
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
      // 多次量測取來回最短的一次，估算與主辦人的時鐘差
      for (let i = 0; i < 6; i++) setTimeout(() => conn.open && conn.send({ t: 'ping', sent: Date.now() }), i * 250);
      onOpen();
    });
    conn.on('data', m => {
      if (m?.t === 'pong') {
        const now = Date.now();
        const rtt = now - m.sent;
        if (rtt < bestRtt) { bestRtt = rtt; offset = m.now - (m.sent + now) / 2; }
        return;
      }
      onMessage(m);
    });
    conn.on('close', onClose);
  });
  return {
    send(m) { if (conn?.open) conn.send(m); },
    hostToLocal(hostMs) { return hostMs - offset; },
    close() { peer.destroy(); },
  };
}
