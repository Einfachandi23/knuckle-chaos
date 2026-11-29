// Tiny WebSocket relay for 2-player co-op. The host's game and the joining game both connect here;
// every text message from one side is forwarded to the other. No external packages needed.
const http = require('http');
const crypto = require('crypto');
const os = require('os');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function frame(payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  const len = data.length;
  let hdr;
  if (len < 126) hdr = Buffer.from([0x81, len]);
  else if (len < 65536) {
    hdr = Buffer.alloc(4);
    hdr[0] = 0x81;
    hdr[1] = 126;
    hdr.writeUInt16BE(len, 2);
  } else {
    hdr = Buffer.alloc(10);
    hdr[0] = 0x81;
    hdr[1] = 127;
    hdr.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([hdr, data]);
}

function localIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  return out;
}

function startRelay(port = 27015) {
  return new Promise((resolve, reject) => {
    const peers = { host: null, client: null };
    const send = (peer, data) => {
      if (peer && !peer.sock.destroyed) peer.sock.write(frame(data));
    };
    const srv = http.createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('Knuckle Chaos relay');
    });
    srv.on('upgrade', (req, sock) => {
      const key = req.headers['sec-websocket-key'];
      if (!key) return sock.destroy();
      const role = new URL(req.url, 'http://x').searchParams.get('role') === 'host' ? 'host' : 'client';
      // only one of each; a second client is turned away
      if (peers[role]) {
        if (role === 'client') {
          sock.end('HTTP/1.1 409 Conflict\r\n\r\n');
          return;
        }
        try {
          peers.host.sock.destroy();
        } catch {}
      }
      const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
      sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
      sock.setNoDelay(true);
      const peer = { sock, buf: Buffer.alloc(0), parts: [] };
      peers[role] = peer;
      const other = () => peers[role === 'host' ? 'client' : 'host'];
      if (role === 'client') send(peers.host, JSON.stringify({ t: 'peer', on: true }));
      if (role === 'host' && peers.client) send(peer, JSON.stringify({ t: 'peer', on: true }));
      const drop = () => {
        if (peers[role] !== peer) return;
        peers[role] = null;
        send(other(), JSON.stringify(role === 'client' ? { t: 'peer', on: false } : { t: 'hostgone' }));
      };
      sock.on('close', drop);
      sock.on('error', drop);
      sock.on('data', (chunk) => {
        peer.buf = Buffer.concat([peer.buf, chunk]);
        for (;;) {
          const b = peer.buf;
          if (b.length < 2) break;
          const fin = (b[0] & 0x80) !== 0, op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
          let len = b[1] & 0x7f, off = 2;
          if (len === 126) {
            if (b.length < 4) break;
            len = b.readUInt16BE(2);
            off = 4;
          } else if (len === 127) {
            if (b.length < 10) break;
            len = Number(b.readBigUInt64BE(2));
            off = 10;
          }
          const maskOff = off;
          if (masked) off += 4;
          if (b.length < off + len) break;
          const payload = Buffer.from(b.subarray(off, off + len));
          if (masked) for (let i = 0; i < len; i++) payload[i] ^= b[maskOff + (i & 3)];
          peer.buf = b.subarray(off + len);
          if (op === 8) {
            sock.end();
            return;
          }
          if (op === 9) {
            sock.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload]));
            continue;
          }
          if (op === 1 || op === 2 || op === 0) {
            peer.parts.push(payload);
            if (fin) {
              const msg = Buffer.concat(peer.parts);
              peer.parts = [];
              send(other(), msg);
            }
          }
        }
      });
    });
    srv.on('error', reject);
    srv.listen(port, '0.0.0.0', () => resolve({ port, ips: localIPs(), close: () => srv.close() }));
  });
}

module.exports = { startRelay, localIPs };
