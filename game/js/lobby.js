// Online server list without IPs or codes.
// A free public MQTT broker (over secure WebSocket) acts as the meeting point: open games announce
// themselves there, and the two PCs exchange their WebRTC connection offers through it. After that
// the game data flows directly between the two PCs (WebRTC data channel), not through the broker.
const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const BASE = 'knucklechaos/v2';
const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] },
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
];
const enc = new TextEncoder(), dec = new TextDecoder();
export const LOBBY_INFO = { broker: null };
const rid = (n = 10) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

// ------------------------------------------------------------- minimal MQTT 3.1.1 client
function varint(n) {
  const out = [];
  do {
    let b = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) b |= 128;
    out.push(b);
  } while (n > 0);
  return out;
}
function str(s) {
  const b = enc.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
}
function packet(type, body) {
  return new Uint8Array([type, ...varint(body.length), ...body]);
}

class Mqtt {
  constructor(clientId, will) {
    this.clientId = clientId;
    this.will = will; // {topic, payload}
    this.handlers = [];
    this.subs = [];
    this.pid = 1;
    this.buf = new Uint8Array(0);
    this.ready = false;
    this.closed = false;
  }
  async connect() {
    for (const url of BROKERS) {
      try {
        await this.tryUrl(url);
        return url;
      } catch (e) {}
    }
    throw new Error('Kein Multiplayer-Server erreichbar. Bist du online?');
  }
  tryUrl(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url, 'mqtt');
      ws.binaryType = 'arraybuffer';
      this.url = url;
      const to = setTimeout(() => {
        try {
          ws.close();
        } catch {}
        reject(new Error('timeout'));
      }, 6000);
      ws.onopen = () => {
        const flags = 0x02 | (this.will ? 0x04 | 0x20 : 0);
        const body = [...str('MQTT'), 4, flags, 0, 30, ...str(this.clientId)];
        if (this.will) body.push(...str(this.will.topic), ...str(this.will.payload));
        ws.send(packet(0x10, body));
      };
      ws.onmessage = (e) => {
        const d = new Uint8Array(e.data);
        const merged = new Uint8Array(this.buf.length + d.length);
        merged.set(this.buf);
        merged.set(d, this.buf.length);
        this.buf = merged;
        this.parse((type) => {
          if (type === 0x20 && !this.ready) {
            clearTimeout(to);
            this.ready = true;
            this.ws = ws;
            this.ping = setInterval(() => this.ws?.readyState === 1 && this.ws.send(new Uint8Array([0xc0, 0])), 20000);
            resolve();
          }
        });
      };
      ws.onerror = () => {
        clearTimeout(to);
        if (!this.ready) reject(new Error('error'));
      };
      ws.onclose = () => {
        clearTimeout(to);
        if (!this.ready) reject(new Error('closed'));
        else if (!this.closed) this.onLost?.();
        clearInterval(this.ping);
      };
    });
  }
  parse(onType) {
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      let mul = 1, len = 0, i = 1, byte;
      do {
        if (i >= b.length) return;
        byte = b[i++];
        len += (byte & 127) * mul;
        mul *= 128;
      } while (byte & 128);
      if (b.length < i + len) return;
      const type = b[0] & 0xf0, body = b.subarray(i, i + len);
      this.buf = b.slice(i + len);
      onType(type);
      if (type === 0x30) {
        const tl = (body[0] << 8) | body[1];
        const topic = dec.decode(body.subarray(2, 2 + tl));
        let off = 2 + tl;
        if ((b[0] & 0x06) !== 0) off += 2; // QoS>0 packet id
        const payload = dec.decode(body.subarray(off));
        for (const h of this.handlers) h(topic, payload);
      }
    }
  }
  subscribe(filter) {
    const id = this.pid++;
    this.ws.send(packet(0x82, [id >> 8, id & 255, ...str(filter), 0]));
  }
  publish(topic, payload, retain = false) {
    if (!this.ws || this.ws.readyState !== 1) return;
    this.ws.send(packet(0x30 | (retain ? 1 : 0), [...str(topic), ...enc.encode(payload)]));
  }
  on(h) {
    this.handlers.push(h);
  }
  close() {
    this.closed = true;
    clearInterval(this.ping);
    try {
      this.ws?.send(new Uint8Array([0xe0, 0]));
      this.ws?.close();
    } catch {}
  }
}


// one logical connection over every reachable broker, so all players always meet somewhere
class Hub {
  constructor(clientId, will) {
    this.clientId = clientId;
    this.will = will;
    this.conns = [];
    this.handlers = [];
    this.subs = [];
    this.retained = new Map();
    this.closed = false;
  }
  connect() {
    return new Promise((resolve, reject) => {
      let pending = BROKERS.length, first = false;
      BROKERS.forEach((url, i) => {
        const m = new Mqtt(this.clientId + '-' + i, this.will);
        m.on((t, p) => {
          for (const h of this.handlers) h(t, p, i);
        });
        m.tryUrl(url)
          .then(() => {
            if (this.closed) return m.close();
            this.conns.push(m);
            for (const f of this.subs) m.subscribe(f);
            for (const [t, pl] of this.retained) m.publish(t, pl, true);
            LOBBY_INFO.brokers = this.conns.map((c) => c.url);
            if (!first) {
              first = true;
              resolve();
            }
          })
          .catch(() => {})
          .finally(() => {
            if (--pending === 0 && !first) reject(new Error('Kein Multiplayer-Server erreichbar. Bist du online?'));
          });
      });
    });
  }
  subscribe(f) {
    this.subs.push(f);
    for (const m of this.conns) m.subscribe(f);
  }
  publish(t, p, retain = false) {
    if (retain) {
      if (p) this.retained.set(t, p);
      else this.retained.delete(t);
    }
    for (const m of this.conns) m.publish(t, p, retain);
  }
  on(h) {
    this.handlers.push(h);
  }
  close() {
    this.closed = true;
    for (const m of this.conns) m.close();
  }
}

// ------------------------------------------------------------- WebRTC helpers
function waitIce(pc) {
  return new Promise((res) => {
    if (pc.iceGatheringState === 'complete') return res();
    const done = () => pc.iceGatheringState === 'complete' && res();
    pc.addEventListener('icegatheringstatechange', done);
    setTimeout(res, 3500); // good enough: send what we have
  });
}

// ------------------------------------------------------------- public API
// Host: announce a game and wait for one partner. cb: onOpen(channel), onClose(), onStatus(text)
export async function openLobbyGame(name, cb) {
  const id = rid();
  const lobbyTopic = `${BASE}/lobby/${id}`;
  const mq = new Hub('kc-' + id, { topic: lobbyTopic, payload: '' });
  await mq.connect();
  let joiner = null, full = false, pc = null, mapName = 'Hauptmenü', info = () => JSON.stringify({ id, name, map: mapName, full, v: 2 });
  mq.publish(lobbyTopic, info(), true);
  const refresh = setInterval(() => mq.publish(lobbyTopic, info(), true), 15000);
  mq.subscribe(`${BASE}/sig/${id}`);
  mq.on(async (topic, payload) => {
    if (topic !== `${BASE}/sig/${id}` || !payload) return;
    let m;
    try {
      m = JSON.parse(payload);
    } catch {
      return;
    }
    if (m.type === 'join') {
      if (m.from === joiner) return; // same request via another broker
      if (full) {
        mq.publish(`${BASE}/sig/${m.from}`, JSON.stringify({ type: 'full' }));
        return;
      }
      full = true;
      joiner = m.from;
      mq.publish(lobbyTopic, info(), true);
      cb.onStatus?.(`${m.name || 'Spieler 2'} verbindet sich…`);
      pc = new RTCPeerConnection({ iceServers: ICE });
      const ch = pc.createDataChannel('game', { ordered: true });
      ch.onopen = () => cb.onOpen(ch, m.name || 'Spieler 2');
      ch.onclose = () => {
        full = false;
        joiner = null;
        mq.publish(lobbyTopic, info(), true);
        cb.onClose?.();
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          full = false;
          joiner = null;
          mq.publish(lobbyTopic, info(), true);
          cb.onStatus?.('Verbindung mit Spieler 2 fehlgeschlagen. Das Spiel bleibt offen.');
        }
      };
      await pc.setLocalDescription(await pc.createOffer());
      await waitIce(pc);
      mq.publish(`${BASE}/sig/${m.from}`, JSON.stringify({ type: 'offer', sdp: pc.localDescription.sdp }));
    } else if (m.type === 'answer' && pc) {
      try {
        await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
      } catch {}
    }
  });
  return {
    id,
    setMap(n) {
      mapName = n;
      mq.publish(lobbyTopic, info(), true);
    },
    close() {
      clearInterval(refresh);
      mq.publish(lobbyTopic, '', true); // remove from the list
      setTimeout(() => mq.close(), 200);
      try {
        pc?.close();
      } catch {}
    },
  };
}

// Browser: live list of open games. onList(array)
export async function watchLobby(onList) {
  const me = rid();
  const mq = new Hub('kc-w-' + me);
  await mq.connect();
  const games = new Map();
  const emit = () => onList([...games.values()].sort((a, b) => (a.full - b.full) || a.name.localeCompare(b.name)));
  mq.subscribe(`${BASE}/lobby/+`);
  mq.on((topic, payload) => {
    if (!topic.startsWith(`${BASE}/lobby/`)) return;
    const id = topic.split('/').pop();
    if (!payload) games.delete(id);
    else
      try {
        const g = JSON.parse(payload);
        if (g.v === 2) games.set(id, { ...g, seen: Date.now() });
      } catch {}
    emit();
  });
  emit();
  return { close: () => mq.close() };
}

// Client: join a listed game. cb: onOpen(channel), onClose(), onStatus(text), onFail(text)
export async function joinLobbyGame(gameId, name, cb) {
  const me = rid();
  const mq = new Hub('kc-j-' + me);
  await mq.connect();
  mq.subscribe(`${BASE}/sig/${me}`);
  let pc = null, done = false;
  const fail = (t) => {
    if (done) return;
    done = true;
    cb.onFail?.(t);
    mq.close();
    try {
      pc?.close();
    } catch {}
  };
  const timer = setTimeout(() => fail('Keine Antwort vom Spiel. Vielleicht wurde es gerade geschlossen.'), 20000);
  mq.on(async (topic, payload) => {
    if (topic !== `${BASE}/sig/${me}` || !payload) return;
    let m;
    try {
      m = JSON.parse(payload);
    } catch {
      return;
    }
    if (m.type === 'full' && !pc) return fail('Das Spiel ist schon voll.');
    if (m.type === 'offer') {
      if (pc) return; // duplicate via another broker
      cb.onStatus?.('Verbinde direkt mit dem Host…');
      pc = new RTCPeerConnection({ iceServers: ICE });
      pc.ondatachannel = (e) => {
        const ch = e.channel;
        ch.onopen = () => {
          done = true;
          clearTimeout(timer);
          mq.close(); // broker no longer needed
          cb.onOpen(ch);
        };
        ch.onclose = () => cb.onClose?.();
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') fail('Direktverbindung nicht möglich (sehr strenges Netzwerk). Probiert ein anderes Netz oder „Erweitert: per IP“.');
      };
      await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await waitIce(pc);
      mq.publish(`${BASE}/sig/${gameId}`, JSON.stringify({ type: 'answer', from: me, sdp: pc.localDescription.sdp }));
    }
  });
  // ask again every 2s until the host answers (brokers may come online one after another)
  const ask = () => !pc && !done && mq.publish(`${BASE}/sig/${gameId}`, JSON.stringify({ type: 'join', from: me, name }));
  ask();
  const again = setInterval(() => (pc || done ? clearInterval(again) : ask()), 2000);
  cb.onStatus?.('Frage beim Host an…');
  return { cancel: () => fail('Abgebrochen.') };
}
