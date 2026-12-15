// 連線：主持人為中心。兩條路同時準備：
// 1. PeerJS 點對點（最快），但學校 Wi-Fi、行動網路常常打不通
// 2. 公共 MQTT 伺服器轉送（走一般 WebSocket，幾乎都能通）
// 玩家先試點對點，3 秒內沒成功就改走 MQTT。訊息皆為小型 JSON。
const PREFIX = 'ntunhs-retro-rhythm-v2-';
const TOPIC = 'ntunhs-retro-rhythm-v2';
const BROKERS = [
  'wss://public:public@public.cloud.shiftr.io', // 443 port，最不容易被擋
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ALPHABET[b % ALPHABET.length]).join('');
export const normalizeCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const hostTopic = code => `${TOPIC}/${code}/host`;
const playerTopic = (code, uid) => `${TOPIC}/${code}/p/${uid}`;

function needLibs() {
  if (!window.Peer && !window.mqtt) throw new Error('連線元件載入失敗，請確認網路後重新整理');
}

function connectBroker(url, onMessage) {
  if (!window.mqtt) return null;
  const c = window.mqtt.connect(url, { connectTimeout: 8000, reconnectPeriod: 3000, keepalive: 30, clean: true });
  c.on('message', (topic, buf) => {
    let m;
    try { m = JSON.parse(buf.toString()); } catch { return; }
    if (m && typeof m === 'object') onMessage(m, topic);
  });
  c.on('error', () => { /* 這台伺服器不通，靠其他台 */ });
  return c;
}

// timeoutMs：多久沒收到玩家消息就當離線（大廳可以寬鬆，遊戲中要快）
export function hostRoom({ onOpen, onJoin, onLeave, onMessage, onError, timeoutMs = () => 15000 }) {
  needLibs();
  const code = makeCode();
  const links = new Map(); // uid -> { send(m), close() }
  const seen = new Map(); // uid -> 最後收到訊息的時間
  let opened = false;
  const ready = () => { if (!opened) { opened = true; onOpen(code); } };

  const drop = uid => {
    seen.delete(uid);
    const l = links.get(uid);
    if (!l) return;
    links.delete(uid);
    try { l.close(); } catch { /* 忽略 */ }
    onLeave(uid);
  };

  // 兩條路收到的訊息都走這裡
  const receive = (uid, m, link) => {
    if (!uid) return;
    if (m.t === 'hello') {
      if (links.has(uid)) return; // 另一條路已經先到了
      links.set(uid, link);
      seen.set(uid, Date.now());
      return onJoin(uid, m);
    }
    if (links.get(uid) !== link) return;
    seen.set(uid, Date.now());
    if (m.t === 'hb') return;
    if (m.t === 'ping') return link.send({ t: 'pong', sent: m.sent, now: Date.now() });
    onMessage(uid, m);
  };

  // 1. PeerJS
  let peer = null;
  if (window.Peer) {
    peer = new window.Peer(PREFIX + code);
    peer.on('open', ready);
    peer.on('error', e => { if (e.type === 'unavailable-id') { peer.destroy(); peer = null; } });
    peer.on('disconnected', () => { try { peer?.reconnect(); } catch { /* 忽略 */ } });
    peer.on('connection', c => {
      let uid = null;
      const link = {
        send(m) { if (c.open) try { c.send(m); } catch { /* 對方剛斷線 */ } },
        close() { try { c.close(); } catch { /* 忽略 */ } },
      };
      c.on('data', m => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'hello') uid = String(m.uid || c.peer).slice(0, 64);
        receive(uid, m, link);
      });
      const gone = () => { if (uid && links.get(uid) === link) drop(uid); };
      c.on('close', gone);
      c.on('error', gone);
    });
  }

  // 2. MQTT：連上所有伺服器，玩家從哪台來就從哪台回
  const brokers = BROKERS.map(url => {
    const b = connectBroker(url, m => {
      const uid = String(m.from || '').slice(0, 64);
      if (!uid) return;
      const link = b._links.get(uid) || {
        send(x) { if (b.connected) b.publish(playerTopic(code, uid), JSON.stringify(x)); },
        close() { b._links.delete(uid); },
      };
      b._links.set(uid, link);
      receive(uid, m, link);
    });
    if (!b) return null;
    b._links = new Map();
    b.on('connect', () => { b.subscribe(hostTopic(code)); ready(); });
    return b;
  }).filter(Boolean);

  const failTimer = setTimeout(() => { if (!opened) onError(new Error('連不上任何連線伺服器，請確認網路')); }, 15000);

  const broadcast = m => { for (const l of links.values()) l.send(m); };
  // 心跳：玩家靠它判斷主持人是否還在（直接關分頁時可能很久才發現斷線）
  const kicked = new Set();
  const beat = setInterval(() => {
    broadcast({ t: 'hb' });
    // 玩家直接關掉分頁或手機睡著太久，就當離線，並告訴對方原因
    const limit = timeoutMs();
    for (const [uid, l] of links) {
      if (Date.now() - (seen.get(uid) ?? Date.now()) <= limit || kicked.has(uid)) continue;
      kicked.add(uid);
      l.send({ t: 'kick' });
      setTimeout(() => { kicked.delete(uid); drop(uid); }, 400); // 先讓通知送出去再斷線
    }
  }, 2000);
  const bye = () => broadcast({ t: 'bye' });
  addEventListener('pagehide', bye);
  return {
    send(uid, m) { links.get(uid)?.send(m); },
    broadcast,
    close() {
      clearInterval(beat);
      clearTimeout(failTimer);
      removeEventListener('pagehide', bye);
      bye();
      const p = peer;
      setTimeout(() => { p?.destroy(); brokers.forEach(b => b.end(true)); }, 400); // 讓道別訊息送出去
    },
  };
}

// graceMs：多久沒收到主持人消息就當主持人離開
export function joinRoom(code, hello, { onOpen, onMessage, onClose, onError, graceMs = () => 12000 }) {
  needLibs();
  const uid = crypto.randomUUID();
  hello = { ...hello, uid };
  let chosen = null; // 最後用哪條路：{ kind, send, close }
  let offset = 0;
  let bestRtt = Infinity;
  let lastSeen = Date.now();
  let closed = false;
  let watchdog = null;
  let peerMissing = false;
  const attempts = [];

  const cleanup = () => {
    clearInterval(watchdog);
    clearTimeout(fallback);
    clearTimeout(giveUp);
    attempts.forEach(a => { try { a.close(); } catch { /* 忽略 */ } });
  };
  const hostGone = reason => {
    if (closed) return;
    closed = true;
    cleanup();
    onClose(reason);
  };

  const start = att => {
    chosen = att;
    attempts.filter(a => a !== att).forEach(a => { try { a.close(); } catch { /* 忽略 */ } });
    // 多次量測取來回最短的一次，估算與主持人的時鐘差
    for (let i = 0; i < 6; i++) setTimeout(() => att.send({ t: 'ping', sent: Date.now() }), i * 250);
    lastSeen = Date.now();
    let n = 0;
    watchdog = setInterval(() => {
      if (Date.now() - lastSeen > graceMs()) return hostGone('timeout');
      if (++n % 2 === 0) att.send({ t: 'hb' });
    }, 1000);
    clearTimeout(fallback);
    clearTimeout(giveUp);
    onOpen(att.kind);
  };

  const receive = (att, m) => {
    if (closed || !m || typeof m !== 'object') return;
    if (!chosen) {
      if (m.t !== 'welcome') return;
      return start(att);
    }
    if (att !== chosen) return;
    lastSeen = Date.now();
    if (m.t === 'hb') return;
    if (m.t === 'bye') return hostGone('bye');
    if (m.t === 'kick') return hostGone('kick');
    if (m.t === 'pong') {
      const now = Date.now();
      const rtt = now - m.sent;
      if (rtt < bestRtt) { bestRtt = rtt; offset = m.now - (m.sent + now) / 2; }
      return;
    }
    onMessage(m);
  };

  // 1. 點對點
  if (window.Peer) {
    const peer = new window.Peer();
    let conn = null;
    const att = {
      kind: 'p2p',
      send(m) { if (conn?.open) try { conn.send(m); } catch { /* 連線剛斷 */ } },
      close() { peer.destroy(); },
    };
    attempts.push(att);
    peer.on('error', e => { if (e.type === 'peer-unavailable') peerMissing = true; });
    peer.on('open', () => {
      conn = peer.connect(PREFIX + code, { reliable: true });
      conn.on('open', () => conn.send(hello));
      conn.on('data', m => receive(att, m));
      conn.on('close', () => { if (chosen === att) hostGone('close'); });
    });
  }

  // 2. 點對點 3 秒內沒成功（或根本沒有 PeerJS），改走 MQTT
  const tryBrokers = () => {
    if (chosen || closed) return;
    for (const url of BROKERS) {
      const b = connectBroker(url, m => receive(att, m));
      if (!b) return;
      const att = {
        kind: 'relay',
        send(m) { if (b.connected) b.publish(hostTopic(code), JSON.stringify({ ...m, from: uid })); },
        close() { b.end(true); },
      };
      attempts.push(att);
      b.on('connect', () => { b.subscribe(playerTopic(code, uid), () => att.send(hello)); });
    }
  };
  const fallback = setTimeout(tryBrokers, window.Peer ? 3000 : 0);
  const giveUp = setTimeout(() => {
    if (chosen || closed) return;
    closed = true;
    cleanup();
    onError(new Error(peerMissing ? '找不到這個房間，請確認代碼是否正確' : '連不到主持人。請確認代碼，或換個網路（Wi-Fi／行動網路）再試一次'));
  }, 15000);

  return {
    send(m) { chosen?.send(m); },
    hostToLocal(hostMs) { return hostMs - offset; },
    close() { closed = true; cleanup(); },
  };
}
