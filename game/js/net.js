// ===================== Co-op multiplayer (2 players, online) =====================
// Concept
//  * The HOST runs the complete simulation (NPCs, items, physics, gore, all comedy systems).
//  * The CLIENT builds the very same level from a shared random seed, then only mirrors it:
//    20x per second the host sends a snapshot (NPC transforms + poses, items, both players)
//    plus a queue of effect events (particles, sounds, speech bubbles, banners, achievements).
//  * The client moves its own body locally (no input lag for walking/looking) and streams its
//    position + key presses to the host, where a second Player ("remote") fights with them.
//  * Co-op rules: NPCs target the nearest living player, the style score is shared, a knocked-out
//    player can be revived by the partner (hold E), the round is lost only if both are down.
import * as THREE from 'three';
import { Player } from './player.js';
import { ITEM_DEFS, Item } from './items.js';
import { Audio } from './audio.js';
import { basePose, applyPose } from './character.js';
import { setXray, pulseXray } from './xray.js';
import { createAvatar, updateAvatar, removeAvatar } from './avatar.js';
import { box } from './util.js';
import { openLobbyGame, watchLobby, joinLobbyGame } from './lobby.js';
import { NPC } from './npc.js';
import { highFiveCheck } from './team.js';
import { updateSpecialHud } from './special.js';
import { lookOf, loadProfile, sanitizeLook } from './profile.js';

export const NET = { role: null, ws: null, link: null, lobby: null, joinReq: null, watcher: null, peer: false, status: '', ips: [], port: 27015, snapT: 0, inT: 0, pressQ: new Set(), events: [], last: null, gotSnap: false };
const POSE_KEYS = Object.keys(basePose());
const SNAP_HZ = 20, IN_HZ = 30;
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ connection
function send(o) {
  const l = NET.link;
  if (!l || !(l.readyState === 1 || l.readyState === 'open')) return;
  // a slow line must not pile up old snapshots
  l.send(JSON.stringify(o));
}
function setStatus(txt, good = false) {
  NET.status = txt;
  const el = $('mpStatus');
  if (el) {
    el.textContent = txt;
    el.style.color = good ? '#7dff6a' : '#ffd27a';
  }
  const b = $('netBadge');
  if (b) {
    b.style.display = NET.role ? 'block' : 'none';
    b.textContent = NET.role === 'host' ? (NET.peer ? `MULTIPLAYER · ${NET.partner || 'Spieler 2'} ist dabei` : 'MULTIPLAYER · warte auf Mitspieler…') : NET.role === 'client' ? (NET.peer ? 'MULTIPLAYER · verbunden' : 'MULTIPLAYER · verbinde…') : '';
  }
}

export async function hostGame(game) {
  if (!window.knuckle?.host) return setStatus('Hosten geht nur in der Desktop-Version (EXE).');
  leave(game, true);
  try {
    const info = await window.knuckle.host();
    NET.ips = info.ips;
    NET.port = info.port;
    const ipsEl = $('mpIPs');
    if (ipsEl) ipsEl.innerHTML = info.ips.length ? `Deine Adresse für Spieler 2: <b>${info.ips.join('</b> oder <b>')}</b>` : 'Keine Netzwerkadresse gefunden.';
    const ws = new WebSocket(`ws://127.0.0.1:${info.port}/?role=host`);
    NET.ws = ws;
    NET.link = ws;
    NET.role = 'host';
    NET.peer = false;
    ws.onopen = () => setStatus('Gehostet. Warte auf Spieler 2…');
    ws.onmessage = (e) => onHostMsg(game, JSON.parse(e.data));
    ws.onclose = () => {
      if (NET.ws === ws) {
        setStatus('Verbindung beendet.');
        leave(game, true);
      }
    };
  } catch (err) {
    setStatus('Hosten fehlgeschlagen: ' + (err?.message || err));
  }
}

export function joinGame(game, ip) {
  leave(game, true);
  ip = (ip || '').trim() || '127.0.0.1';
  try {
    localStorage.setItem('kc_ip', ip);
  } catch {}
  const url = ip.includes(':') ? `ws://${ip}/?role=client` : `ws://${ip}:${NET.port}/?role=client`;
  setStatus('Verbinde mit ' + ip + ' …');
  let ws;
  try {
    ws = new WebSocket(url);
  } catch (err) {
    return setStatus('Ungültige Adresse.');
  }
  NET.ws = ws;
  NET.link = ws;
  NET.role = 'client';
  NET.peer = false;
  game.netClient = true;
  ws.onopen = () => {
    NET.peer = true;
    setStatus('Verbunden! Warte, bis der Host eine Location wählt…', true);
    send({ t: 'hello', name: playerName(), look: lookOf(loadProfile()) });
  };
  ws.onmessage = (e) => onClientMsg(game, JSON.parse(e.data));
  ws.onerror = () => setStatus('Keine Verbindung zu ' + ip + '. Läuft dort ein gehostetes Spiel? Firewall/Portfreigabe 27015 prüfen.');
  ws.onclose = () => {
    if (NET.ws !== ws) return;
    const wasIn = game.state === 'play' || game.state === 'end';
    leave(game, true);
    setStatus('Verbindung zum Host getrennt.');
    if (wasIn) {
      game.toMenu();
      game.hud.toast?.('Verbindung zum Host verloren.');
    }
  };
}

export function leave(game, quiet = false) {
  partnerHud(null);
  const ws = NET.ws;
  NET.ws = null;
  if (ws) try {
    ws.close();
  } catch {}
  const link = NET.link;
  NET.link = null;
  if (link && link !== ws) try {
    link.close();
  } catch {}
  NET.lobby?.close();
  NET.lobby = null;
  NET.joinReq?.cancel?.();
  NET.joinReq = null;
  NET.partner = null;
  if (game.remote) dropRemote(game);
  if (game.hostAvatar) removeAvatar(game.hostAvatar);
  game.hostAvatar = null;
  NET.role = null;
  NET.peer = false;
  game.netClient = false;
  game.netSeed = null;
  if (game.player) game.player.net = null;
  if (!quiet) setStatus('Nicht verbunden.');
  else setStatus(NET.status);
  const b = $('netBadge');
  if (b) b.style.display = 'none';
}


// ------------------------------------------------------------------ online server list (no IP, no code)
export function playerName() {
  const el = $('mpName');
  let n = (el?.value || '').trim().slice(0, 18);
  if (!n) n = 'Spieler' + Math.floor(Math.random() * 900 + 100);
  try {
    localStorage.setItem('kc_name', n);
  } catch {}
  NET.myName = n;
  return n;
}
export async function hostOnline(game) {
  leave(game, true);
  stopWatch();
  NET.role = 'host';
  NET.peer = false;
  setStatus('Erstelle Spiel…');
  try {
    NET.lobby = await openLobbyGame(playerName(), {
      onOpen: (ch, pname) => {
        NET.link = ch;
        NET.partner = pname;
        ch.onmessage = (e) => onHostMsg(game, JSON.parse(e.data));
        onHostMsg(game, { t: 'peer', on: true });
      },
      onClose: () => {
        NET.link = null;
        onHostMsg(game, { t: 'peer', on: false });
      },
      onStatus: (t) => setStatus(t),
    });
    setStatus('Dein Spiel ist online und steht in der Liste. Warte auf einen Mitspieler…', true);
    if (game.state !== 'menu' && game.mapDef) NET.lobby.setMap(game.mapDef.name);
  } catch (err) {
    NET.role = null;
    setStatus(err.message || 'Multiplayer-Server nicht erreichbar.');
  }
}
export async function joinOnline(game, entry) {
  leave(game, true);
  stopWatch();
  NET.role = 'client';
  NET.peer = false;
  game.netClient = true;
  setStatus(`Verbinde mit ${entry.name}s Spiel…`);
  const lost = () => {
    const wasIn = game.state === 'play' || game.state === 'end';
    leave(game, true);
    setStatus('Verbindung zum Host getrennt.');
    if (wasIn) {
      game.toMenu();
      game.hud.toast?.('Verbindung zum Host verloren.');
    }
  };
  try {
    NET.joinReq = await joinLobbyGame(entry.id, playerName(), {
      onOpen: (ch) => {
        NET.joinReq = null;
        NET.link = ch;
        NET.peer = true;
        ch.onmessage = (e) => onClientMsg(game, JSON.parse(e.data));
        ch.onclose = lost;
        setStatus(`Verbunden mit ${entry.name}! Warte, bis der Host eine Location wählt…`, true);
        send({ t: 'hello', name: playerName(), look: lookOf(loadProfile()) });
      },
      onClose: lost,
      onStatus: (t) => setStatus(t),
      onFail: (t) => {
        leave(game, true);
        setStatus(t);
        startWatch(game);
      },
    });
  } catch (err) {
    leave(game, true);
    setStatus(err.message || 'Multiplayer-Server nicht erreichbar.');
  }
}
function renderList(game, list) {
  const box = $('mpList');
  if (!box) return;
  if (!list.length) {
    box.innerHTML = '<div class="mpEmpty">Gerade ist kein Spiel offen. Erstell selbst eins, dein Mitspieler sieht es dann hier.</div>';
    return;
  }
  box.innerHTML = '';
  const cnt = $('mpCount');
  if (cnt) cnt.textContent = `${list.filter((x) => !x.full).length} offen`;
  for (const g of list) {
    const row = document.createElement('div');
    row.className = 'mpRow' + (g.full ? ' full' : '');
    const nm = String(g.name).replace(/[<>&]/g, '');
    row.innerHTML = `<div class="av">${nm.charAt(0).toUpperCase() || '?'}</div><div class="info"><b>${nm}s Spiel</b><span class="chip"><span class="dot"></span>${String(g.map || '').replace(/[<>&]/g, '')} · ${g.full ? '2/2 voll' : '1/2 Spieler'}</span></div>`;
    const b = document.createElement('button');
    b.className = 'big';
    b.textContent = g.full ? 'Voll' : 'Beitreten';
    b.disabled = !!g.full;
    b.onclick = () => joinOnline(game, g);
    row.appendChild(b);
    box.appendChild(row);
  }
}
async function startWatch(game) {
  if (NET.watcher || NET.role) return;
  const box = $('mpList');
  if (box) box.innerHTML = '<div class="mpEmpty">Suche offene Spiele…</div>';
  try {
    NET.watcher = await watchLobby((list) => renderList(game, list));
  } catch (err) {
    if (box) box.innerHTML = `<div class="mpEmpty">${err.message}</div>`;
  }
}
function stopWatch() {
  NET.watcher?.close();
  NET.watcher = null;
}

// ------------------------------------------------------------------ host side
function onHostMsg(game, m) {
  if (m.t === 'peer') {
    NET.peer = m.on;
    if (m.on) {
      setStatus('Spieler 2 ist verbunden! Wähl eine Location.', true);
      game.hud.toast?.('Spieler 2 ist beigetreten!');
      Audio.play('ding', null, 1.4);
      // already in a round? bring them in
      if (game.state === 'play' || game.state === 'end') {
        send({ t: 'start', map: game.mapIndex, seed: game.netSeed, host: myName(), gore: game.particles.gore, look: lookOf(loadProfile()) });
        ensureRemote(game);
      }
    } else {
      setStatus('Spieler 2 hat das Spiel verlassen. Warte auf Spieler 2…');
      game.hud.toast?.('Spieler 2 hat das Spiel verlassen.');
      if (game.remote) dropRemote(game);
    }
  } else if (m.t === 'in') onRemoteInput(game, m);
  else if (m.t === 'ping') send({ t: 'pong', ts: m.ts });
  else if (m.t === 'pong') NET.ping = Math.round(performance.now() - m.ts);
  else if (m.t === 'hello') {
    if (m.name) NET.partner = String(m.name).slice(0, 18);
    NET.partnerLook = sanitizeLook(m.look);
    if (game.remote) game.remote.name = NET.partner;
    setStatus(`${NET.partner || 'Spieler 2'} ist verbunden! Wähl eine Location.`, true);
  } else if (m.t === 'chat') showChat(game, NET.partner || 'Partner', m.text, false);
}

// fake input device for the remote player, fed by network packets
class RemoteInput {
  constructor() {
    this.keys = new Set();
    this.press = new Set();
    this.mouse = [false, false, false];
    this.mdx = this.mdy = 0;
  }
  down(c) {
    return this.keys.has(c);
  }
  pressed(c) {
    return this.press.has(c);
  }
  endFrame() {
    this.press.clear();
  }
  reset() {
    this.keys.clear();
    this.press.clear();
  }
}

let GAME = null;
const RH_SKIP = new Set(['showQTE', 'hideQTE', 'update', 'setPrompt', 'show', 'setMap', 'cinema']);
const NULL_HUD = new Proxy({}, {
  get: (t, k) => (...args) => {
    if (GAME && !RH_SKIP.has(k) && recording(GAME)) pushEvent('rh', [k, ser(args, GAME)]);
  },
});

function ensureRemote(game) {
  if (game.remote || !NET.peer || game.state === 'menu') return;
  const input = new RemoteInput();
  let remote = null;
  const proxy = new Proxy(game, {
    get(t, k) {
      if (k === 'hud') return NULL_HUD;
      if (k === 'player') return remote;
      if (k === 'input') return input;
      return Reflect.get(t, k);
    },
    set(t, k, v) {
      return Reflect.set(t, k, v);
    },
  });
  remote = new Player(proxy);
  remote.net = 'remote';
  remote.name = NET.partner || 'Spieler 2';
  remote.slot = 2;
  remote.netInput = input;
  game.remote = remote;
  game.remoteAvatar = createAvatar(game.scene, 2, remote.name, NET.partnerLook);
  game.remoteAvatarObj = { pos: game.remoteAvatar.pos, height: 1.8, koed: false };
  remote.vmHand = game.remoteAvatar.hand; // held items show in the avatar's hand
  const [px, pz, pyaw] = game.mapDef.player;
  remote.reset(px + 1.2, pz, pyaw);
  remote.netState = null;
  // knockback and damage must reach the other PC
  const orig = remote.receiveHit.bind(remote);
  remote.receiveHit = (info) => {
    const v0 = remote.vel.clone(), hp0 = remote.hp;
    const res = orig(info);
    const dv = remote.vel.clone().sub(v0);
    if (dv.lengthSq() > 0.01 || remote.hp < hp0) pushEvent('kb', [r2(dv.x), r2(dv.y), r2(dv.z), r2(hp0 - remote.hp), info.dir ? [r2(info.dir.x), r2(info.dir.z)] : null]);
    remote.vel.copy(v0);
    return res;
  };
}
function dropRemote(game) {
  const r = game.remote;
  if (r?.held) {
    try {
      r.dropHeld(false);
    } catch {}
  }
  removeAvatar(game.remoteAvatar);
  game.remoteAvatar = null;
  game.remote = null;
}

function onRemoteInput(game, m) {
  const r = game.remote;
  if (!r) return;
  r.netState = m.s;
  const inp = r.netInput;
  inp.keys = new Set(m.d);
  for (const c of m.p) inp.press.add(c);
  inp.mouse = m.m;
}

// host: called every simulation frame right after the local player
export function netHostUpdate(game, dt) {
  if (NET.role !== 'host') return;
  const r = game.remote;
  if (r) {
    const locked = r.qte || r.stuffSeq || r.rodeo || r.koed;
    const s = r.netState;
    if (s && !locked) {
      r.pos.set(s[0], s[1], s[2]);
      r.vel.set(s[3], s[4], s[5]);
      r.yaw = s[6];
      r.pitch = s[7];
      r.onGround = !!s[8];
    } else if (s && r.koed) {
      r.yaw = s[6];
      r.pitch = s[7];
    }
    Audio.defaultPos = r.pos;
    try {
      r.update(dt, r.netInput);
    } finally {
      Audio.defaultPos = null;
    }
    highFiveCheck(game, game.player, r, game.input.pressed('KeyH'), r.netInput.pressed('KeyH'));
    r.netInput.endFrame();
    r.prompt = game.promptFor(r);
    const kd = Math.exp(-6 * dt);
    r.fovKick = (r.fovKick || 0) * kd;
    if (r.recoil) {
      r.recoil.L *= kd;
      r.recoil.R *= kd;
    }
    revive(game, game.player, r, r.netInput.down('KeyE'));
    revive(game, r, game.player, game.input.down('KeyE'));
    updateAvatar(game.remoteAvatar, avatarState(r), dt, true);
    game.remoteAvatarObj.koed = r.koed;
    partnerHud(r.name, (r.hp / r.maxHp) * 100, r.koed);
  }
  NET.snapT += game.rawDt || dt;
  if (NET.snapT >= 1 / SNAP_HZ && NET.peer) {
    // on a congested line wait instead of dropping: events (severed limbs, hats...) must never get lost
    const l = NET.link;
    if (!l || l.bufferedAmount < 200000) {
      NET.snapT = 0;
      send(buildSnapshot(game));
    }
  }
}

// hold E next to a knocked-out partner to pull them back up
function revive(game, down, helper, holding) {
  if (!down || !helper || !down.koed || helper.koed) {
    if (down) down.reviveT = 0;
    return;
  }
  const near = down.pos.distanceTo(helper.pos) < 1.9;
  if (near && holding) {
    down.reviveT = (down.reviveT || 0) + (game.rawDt || 0.016);
    const pct = Math.min(100, Math.round((down.reviveT / 2.2) * 100));
    const txt = `<b>[E] halten</b> · Partner aufhelfen ${pct}%`;
    if (helper === game.player) game.hud.setPrompt(txt);
    else helper.prompt = txt;
    if (down.reviveT >= 2.2) {
      down.reviveT = 0;
      down.koed = false;
      down.hp = Math.round(down.maxHp * 0.45);
      down.invulnT = 2;
      game.particles.text(down.pos.clone().add(new THREE.Vector3(0, 2, 0)), 'WIEDER DA!', '#7dff6a', 1.5);
      game.particles.spawn(down.pos.clone().add(new THREE.Vector3(0, 1, 0)), { count: 30, colors: [0x7dff6a, 0xffffff, 0xffd23b], speed: 3, up: 3, size: 0.05, life: 1.4, glow: true });
      Audio.play('win', down.pos, 1);
      game.hud.banner('PARTNER WIEDERBELEBT!', '#7dff6a', 1.5);
      game.comedy?.bonus('TEAMWORK', 150, 15);
      game.ach?.unlock('teamwork');
    }
  } else {
    down.reviveT = Math.max(0, (down.reviveT || 0) - (game.rawDt || 0.016));
    if (near && helper === game.player) game.hud.setPrompt(`<b>[E] halten</b> · Partner aufhelfen`);
    else if (near) helper.prompt = `<b>[E] halten</b> · Partner aufhelfen`;
  }
}

function avatarState(p) {
  const a = p.action;
  return {
    x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch,
    speed: Math.hypot(p.vel.x, p.vel.z), ground: p.onGround,
    act: a ? [a.type, a.t, a.dur] : null, koed: p.koed, holding: !!p.held, block: p.blocking,
    hf: p.hfT && p.game && p.game.time - p.hfT < 1 ? 1 : 0,
  };
}
function packAvatar(p) {
  const a = p.action;
  return [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r3(p.yaw), r3(p.pitch), r2(Math.hypot(p.vel.x, p.vel.z)), p.onGround ? 1 : 0, a ? [a.type, r2(a.t), r2(a.dur)] : 0, p.koed ? 1 : 0, p.held ? 1 : 0, p.blocking ? 1 : 0, Math.round((p.hp / p.maxHp) * 100), p.hfT && p.game.time - p.hfT < 1 ? 1 : 0];
}
function unpackAvatar(a) {
  return { x: a[0], y: a[1], z: a[2], yaw: a[3], pitch: a[4], speed: a[5], ground: !!a[6], act: a[7] || null, koed: !!a[8], holding: !!a[9], block: !!a[10], hp: a[11] ?? 100, hf: !!a[12] };
}

const _m = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
function buildSnapshot(game) {
  const n = [];
  for (const npc of game.npcs) {
    const c = npc.c, rt = c.root, q = rt.quaternion, bs = c.body.scale;
    let flags = 0;
    if (npc.koed) flags |= 1;
    if (rt.visible) flags |= 2;
    if (c.hat) flags |= 4;
    if (c.xr?.on) flags |= 8;
    if (npc.state === 'fight') flags |= 16;
    const sv = npc.severed || {};
    if (sv.armL) flags |= 32;
    if (sv.armR) flags |= 64;
    if (sv.legL) flags |= 128;
    if (sv.legR) flags |= 256;
    if (sv.head) flags |= 512;
    if (c.stars?.visible) flags |= 1024;
    const row = [r2(rt.position.x), r2(rt.position.y), r2(rt.position.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w), r2(rt.scale.x), r2(bs.x), r2(bs.y), r2(bs.z), flags, Math.max(0, Math.round(npc.hp)), r2(c.mouth ? c.mouth.scale.y : 1)];
    for (const k of POSE_KEYS) row.push(r2(c.pose[k]));
    row.push(npc.netExpr || 'neutral');
    n.push(row);
  }
  const it = [];
  const r = game.remote;
  for (const item of game.items.list) {
    if (item.dead) continue;
    let hold = 0;
    if (r && r.held === item) hold = 1;
    else if (game.player.held === item) hold = 2;
    if (hold) {
      it.push([item.uid, item.id, 0, 0, 0, 0, 0, 0, 1, 1, 0, hold, item.durability]);
      continue;
    }
    item.obj.updateWorldMatrix(true, false);
    item.obj.matrixWorld.decompose(_m, _q, _s);
    it.push([item.uid, item.id, r2(_m.x), r2(_m.y), r2(_m.z), r3(_q.x), r3(_q.y), r3(_q.z), r3(_q.w), r2(_s.x), r2(item.mesh.position.y), 0, item.def.len]);
  }
  const ev = NET.events;
  NET.events = [];
  const snap = {
    t: 'snap', time: r2(game.stats.time), score: game.comedy.score, hype: Math.round(game.comedy.hype),
    n, it, ev, p1: packAvatar(game.player), pr: packProps(game), mf: game.mapFx,
  };
  if (r) {
    snap.p2 = {
      hp: Math.round(r.hp), maxHp: r.maxHp, st: Math.round(r.stamina), rage: Math.round(r.rage), rageT: r2(r.rageT), koed: r.koed ? 1 : 0,
      act: r.action ? [r.action.type, r2(r.action.t), r2(r.action.dur)] : 0, combo: r.combo, charge: r.chargeKind ? [r.chargeKind, r2(r.charge)] : 0,
      prompt: r.prompt || null, gloves: r.gloves ? 1 : 0, revive: r2(r.reviveT || 0),
      lock: r.qte || r.stuffSeq || r.rodeo ? [r2(r.pos.x), r2(r.pos.y), r2(r.pos.z), r3(r.yaw), r3(r.pitch)] : 0,
      qte: r.qte && r.qte.phase === 'input' ? [r.qte.type, r.qte.keys, r.qte.idx, r2(1 - r.qte.keyT / r.qte.per), r.qte.spots[r.qte.idx] || [0, 0]] : 0,
      cine: r.qte || r.stuffSeq ? 1 : 0,
      sp: Math.round(r.sp || 0),
      fx: [r2(r.trauma || 0), r2(r.fovKick || 0), r2(r.recoil?.L || 0), r2(r.recoil?.R || 0), r2(r.hurtTilt || 0)],
    };
  }
  return snap;
}


// world props: lamps, saloon doors, glass panes, chandeliers, disco
function packProps(game) {
  const P = game.world.props || {}, out = {};
  out.l = (P.lamps || []).map((L) => [r3(L.pivot.rotation.x), r3(L.pivot.rotation.z)]);
  out.d = (P.doors || []).map((d) => [r3(d.o || 0), d.broken ? 1 : 0]);
  const all = P.glassAll || [];
  out.g = all.map((G) => ((P.glass || []).includes(G) ? 1 : 0));
  out.c = (game.fun?.chandeliers || []).map((c) => [r2(c.grp.position.y), r3(c.grp.rotation.x), r3(c.grp.rotation.z), c.down ? 1 : 0]);
  const D = game.fun2?.disco;
  out.disco = D ? [r2(D.grp.position.x), r2(D.grp.position.y), r2(D.grp.position.z)] : 0;
  return out;
}
function applyProps(game, pr) {
  if (!pr) return;
  const P = game.world.props || {};
  (P.lamps || []).forEach((L, i) => {
    const v = pr.l?.[i];
    if (!v) return;
    L.netRot = v;
  });
  (P.doors || []).forEach((d, i) => {
    const v = pr.d?.[i];
    if (!v) return;
    d.netO = v[0];
    if (v[1] && !d.broken) {
      d.broken = true;
      for (const leaf of [d.L, d.R]) {
        const wp = leaf.getWorldPosition(new THREE.Vector3());
        const wq = leaf.getWorldQuaternion(new THREE.Quaternion());
        leaf.parent.remove(leaf);
        game.scene.add(leaf);
        leaf.position.copy(wp);
        leaf.quaternion.copy(wq);
        game.debris.push({ obj: leaf, vel: new THREE.Vector3(Math.random() * 6 - 3, 3, Math.random() * 6 - 3), ang: new THREE.Vector3(Math.random() * 10 - 5, 0, Math.random() * 10 - 5) });
      }
    }
  });
  (P.glassAll || []).forEach((G, i) => {
    if (pr.g?.[i] === 0 && !G.netGone) {
      G.netGone = true;
      G.g.remove(G.pane, G.streak, G.top);
      G.col.maxY = 0.5;
    }
  });
  (game.fun?.chandeliers || []).forEach((c, i) => {
    const v = pr.c?.[i];
    if (!v) return;
    c.netV = v;
    if (v[3] && !c.down) {
      c.down = true;
      c.light.intensity = 0.6;
    }
  });
  const F = game.fun2;
  if (F) {
    if (pr.disco && !F.disco) {
      const grp = new THREE.Group();
      grp.position.set(pr.disco[0], pr.disco[1], pr.disco[2]);
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.15, flatShading: true, emissive: 0x222222 }));
      grp.add(ball);
      const lights = [0xff3b6b, 0x3bd1ff, 0x7dff3b, 0xffd23b].map((c) => {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: c }));
        grp.add(l);
        return l;
      });
      game.world.addMesh(grp);
      F.disco = { grp, ball, lights, net: true };
    } else if (!pr.disco && F.disco?.net) {
      F.disco.grp.parent?.remove(F.disco.grp);
      F.disco = null;
    }
  }
}
function animateProps(game, dt) {
  const P = game.world.props || {}, k = Math.min(1, dt * 12);
  for (const L of P.lamps || []) {
    if (!L.netRot) continue;
    L.pivot.rotation.x += (L.netRot[0] - L.pivot.rotation.x) * k;
    L.pivot.rotation.z += (L.netRot[1] - L.pivot.rotation.z) * k;
  }
  for (const d of P.doors || []) {
    if (d.broken || d.netO === undefined) continue;
    d.o = (d.o || 0) + (d.netO - (d.o || 0)) * k;
    d.L.rotation.y = d.baseL + d.o;
    d.R.rotation.y = d.baseR - d.o;
  }
  for (const c of game.fun?.chandeliers || []) {
    if (!c.netV) continue;
    c.grp.position.y += (c.netV[0] - c.grp.position.y) * k;
    c.grp.rotation.x += (c.netV[1] - c.grp.rotation.x) * k;
    c.grp.rotation.z += (c.netV[2] - c.grp.rotation.z) * k;
  }
  const D = game.fun2?.disco;
  if (D?.net) {
    D.ball.rotation.y += dt * 2;
    D.lights.forEach((l, i) => {
      const a = game.time * 2.5 + (i / 4) * Math.PI * 2;
      l.position.set(Math.cos(a) * 3, -1.5, Math.sin(a) * 3);
    });
  }
}
// run something on the client without it spawning its own particles/sounds/bubbles
const MUTE_FNS = ['spawn', 'blood', 'wallSplat', 'decal', 'text', 'shockRing', 'wallSilhouette', 'burst', 'ring', 'sign'];
function muted(game, fn) {
  const P = game.particles, saved = {};
  for (const f of MUTE_FNS) {
    saved[f] = P[f];
    P[f] = () => {};
  }
  const ap = Audio.play, as = Audio.sample, bub = game.bubble, hs = game.hud.style, hb = game.hud.banner, ach = game.ach?.unlock;
  Audio.play = () => {};
  Audio.sample = () => {};
  game.bubble = () => {};
  game.hud.style = () => {};
  game.hud.banner = () => {};
  if (game.ach) game.ach.unlock = () => {};
  try {
    return fn();
  } catch (e) {
  } finally {
    for (const f of MUTE_FNS) P[f] = saved[f];
    Audio.play = ap;
    Audio.sample = as;
    game.bubble = bub;
    game.hud.style = hs;
    game.hud.banner = hb;
    if (game.ach) game.ach.unlock = ach;
  }
}

// ---- effect events recorded on the host and replayed on the client
function ser(v, game) {
  if (v === null || v === undefined) return v;
  if (typeof v === 'number') return r3(v);
  if (typeof v !== 'object') return v;
  if (v.isVector3) return { _v: [r2(v.x), r2(v.y), r2(v.z)] };
  if (v.isColor) return v.getHex();
  if (v.c && v.spec) return { _n: game.npcs.indexOf(v) };
  if (v.isPlayer) return { _p: v === game.player ? 1 : 2 };
  if (Array.isArray(v)) return v.map((x) => ser(x, game));
  const o = {};
  for (const k in v) o[k] = ser(v[k], game);
  return o;
}
function deser(v, game) {
  if (v === null || v === undefined || typeof v !== 'object') return v;
  if (v._v) return new THREE.Vector3(v._v[0], v._v[1], v._v[2]);
  if (v._n !== undefined) return game.npcs[v._n] || null;
  if (v._p) return v._p === 2 ? game.player : game.hostAvatarObj || null;
  if (Array.isArray(v)) return v.map((x) => deser(x, game));
  const o = {};
  for (const k in v) o[k] = deser(v[k], game);
  return o;
}
function recording(game) {
  return NET.role === 'host' && NET.peer && (game.state === 'play' || game.state === 'end');
}
function pushEvent(f, a) {
  NET.events.push([f, a]);
  if (NET.events.length > 400) NET.events.splice(0, NET.events.length - 400);
}
const PARTICLE_FNS = ['spawn', 'blood', 'wallSplat', 'decal', 'text', 'shockRing', 'wallSilhouette', 'burst', 'ring'];
// wrap the per-level particle system (called after every level build on the host)
export function netOnBuild(game) {
  if (game.world.props) game.world.props.glassAll = [...(game.world.props.glass || [])];
  if (NET.role !== 'host') return;
  const P = game.particles;
  for (const f of PARTICLE_FNS) {
    const orig = P[f]?.bind(P);
    if (!orig) continue;
    P[f] = (...args) => {
      if (recording(game)) pushEvent('p.' + f, ser(args, game));
      return orig(...args);
    };
  }
}
// one-time wrappers for audio, bubbles, banners, style feed, achievements
export function netInstallHooks(game) {
  GAME = game;
  const NP = NPC.prototype;
  let woundDepth = 0;
  const aw = NP.addWound;
  NP.addWound = function (point, info = {}) {
    if (recording(game) && point) pushEvent('nw', [game.npcs.indexOf(this), ser(point, game), r2(info.dmg || 0), info.dir ? ser(info.dir, game) : null, info.head ? 1 : 0, info.item?.def?.sharp ? 1 : 0]);
    woundDepth++;
    try {
      return aw.call(this, point, info);
    } finally {
      woundDepth--;
    }
  };
  const gl = NP.goreLayer;
  NP.goreLayer = function (mesh, sp, ...rest) {
    if (recording(game) && !woundDepth) {
      const pi = this.c.parts.indexOf(mesh);
      if (pi >= 0) pushEvent('gl', [game.npcs.indexOf(this), pi, ser(sp, game), ser(rest, game)]);
    }
    return gl.call(this, mesh, sp, ...rest);
  };
  const sm = NP.stampMark;
  NP.stampMark = function (mesh, point, kind) {
    if (recording(game) && point) {
      const pi = this.c.parts.indexOf(mesh);
      if (pi >= 0) pushEvent('st', [game.npcs.indexOf(this), pi, ser(point, game), kind]);
    }
    return sm.call(this, mesh, point, kind);
  };
  const sv = NP.sever;
  NP.sever = function (key, info = {}) {
    const before = this.lastPart;
    const r = sv.call(this, key, info);
    if (recording(game) && r && this.lastPart && this.lastPart !== before) pushEvent('sv', [game.npcs.indexOf(this), key, this.lastPart.uid, info.dir ? ser(info.dir, game) : null]);
    return r;
  };
  const kh = NP.knockHatOff;
  NP.knockHatOff = function (dir) {
    const had = !!this.c.hat;
    const n0 = game.items.list.length;
    const r = kh.call(this, dir);
    const it = game.items.list.length > n0 ? game.items.list[game.items.list.length - 1] : null;
    if (recording(game) && had && it) pushEvent('hk', [game.npcs.indexOf(this), it.uid, dir ? ser(dir, game) : null]);
    return r;
  };
  game.onHatOn = (n, it, h) => {
    if (recording(game)) pushEvent('ho', [game.npcs.indexOf(n), it.id, it.uid, r2(h.position.y), r3(h.rotation.x), r3(h.rotation.y), r3(h.rotation.z)]);
  };
  const ap = Audio.play.bind(Audio);
  Audio.play = (name, pos = null, strength = 1) => {
    if (recording(game)) {
      const self = !pos && Audio.defaultPos; // sound of the remote player itself
      const where = pos || Audio.defaultPos || game.player.pos;
      pushEvent('a', [name, self ? null : ser(where, game), r2(strength)]);
    }
    return ap(name, pos, strength);
  };
  const as = Audio.sample.bind(Audio);
  Audio.sample = (name, vol = 1, rate = 1, pos = null) => {
    if (recording(game)) pushEvent('s', [name, r2(vol), r2(rate), ser(pos || game.player.pos, game)]);
    return as(name, vol, rate, pos);
  };
  const bub = game.bubble.bind(game);
  game.bubble = (npc, text) => {
    if (recording(game) && npc?.c) pushEvent('b', [game.npcs.indexOf(npc), text]);
    return bub(npc, text);
  };
  const ban = game.hud.banner.bind(game.hud);
  game.hud.banner = (text, color, dur) => {
    if (recording(game)) pushEvent('hb', [text, color, dur]);
    return ban(text, color, dur);
  };
  const sty = game.hud.style.bind(game.hud);
  game.hud.style = (text, bad) => {
    if (recording(game)) pushEvent('hs', [text, bad]);
    return sty(text, bad);
  };
  if (game.ach) {
    const un = game.ach.unlock.bind(game.ach);
    game.ach.unlock = (id) => {
      if (recording(game)) pushEvent('ach', [id]);
      return un(id);
    };
  }
}

// host: a new round started (seeded build already done)
export function netOnStartMap(game) {
  if (NET.role === 'host') {
    NET.lobby?.setMap(game.mapDef.name);
    if (game.remote) {
      removeAvatar(game.remoteAvatar);
      game.remote = null;
    }
    NET.events = [];
    if (NET.peer) {
      send({ t: 'start', map: game.mapIndex, seed: game.netSeed, host: myName(), gore: game.particles.gore, look: lookOf(loadProfile()) });
      ensureRemote(game);
    }
  } else if (NET.role === 'client') {
    clientSetupLevel(game);
  }
}
export function netOnFinish(game) {
  if (NET.role === 'host' && NET.peer) send({ t: 'end', won: game.won, stats: game.stats, score: game.comedy.score, maxHype: game.comedy.lvl.maxHype });
}
export function netOnMenu(game) {
  if (NET.role === 'host') {
    NET.lobby?.setMap('Hauptmenü');
    if (NET.peer) send({ t: 'menu' });
    if (game.remote) dropRemote(game);
  }
}
// co-op death: only lost when both players are down
export function netPlayerDown(game, who) {
  if (NET.role !== 'host' || !game.remote) return false;
  const other = who === game.remote ? game.player : game.remote;
  if (other.koed) return false;
  game.hud.banner(who === game.remote ? 'SPIELER 2 IST K.O.! HILF IHM HOCH (E)' : 'DU BIST K.O.! SPIELER 2 KANN DICH RETTEN', '#ff4f4f', 2.5);
  Audio.play('lose', who.pos, 0.8);
  who.reviveT = 0;
  return true;
}
export function netNewSeed(game) {
  game.netSeed = NET.role === 'host' ? (Math.random() * 2 ** 31) | 0 : game.netSeed;
}

// ------------------------------------------------------------------ client side
function onClientMsg(game, m) {
  if (m.t === 'chat') return showChat(game, NET.partner || 'Host', m.text, false);
  if (m.t === 'ping') return send({ t: 'pong', ts: m.ts });
  if (m.t === 'pong') {
    NET.ping = Math.round(performance.now() - m.ts);
    return;
  }
  if (m.t === 'feed') return game.hud.feedMsg(m.html, m.cls || '');
  if (m.t === 'start') {
    if (m.host) NET.partner = String(m.host).slice(0, 18);
    NET.partnerLook = sanitizeLook(m.look);
    NET.hostGore = m.gore || 'blut';
    game.netSeed = m.seed;
    game.player.net = 'puppet';
    NET.last = null;
    NET.gotSnap = false;
    game.startMap(m.map);
  } else if (m.t === 'snap') {
    if (game.state !== 'play' && game.state !== 'end') return;
    NET.last = m;
    applySnapshot(game, m);
  } else if (m.t === 'end') {
    game.won = m.won;
    Object.assign(game.stats, m.stats);
    const mine = m.stats.kos2 || 0;
    game.stats.kos2 = m.stats.kos;
    game.stats.kos = mine;
    game.comedy.score = m.score;
    if (game.comedy.lvl) game.comedy.lvl.maxHype = m.maxHype;
    game.finish();
    const nb = $('btnNext'), rb = $('btnRetry');
    if (nb) nb.style.display = 'none';
    if (rb) rb.style.display = 'none';
    game.hud.toast?.('Der Host wählt, wie es weitergeht…');
  } else if (m.t === 'menu') {
    game.toMenu();
    setStatus('Verbunden! Warte, bis der Host eine Location wählt…', true);
  } else if (m.t === 'hostgone') {
    leave(game, true);
    setStatus('Der Host hat das Spiel beendet.');
    if (game.state !== 'menu') game.toMenu();
  }
}

function clientSetupLevel(game) {
  game.player.net = 'puppet';
  if (NET.hostGore) game.particles.gore = NET.hostGore; // everyone sees the host's gore setting
  const [px, pz, pyaw] = game.mapDef.player;
  game.player.reset(px + 1.2, pz, pyaw);
  if (game.hostAvatar) removeAvatar(game.hostAvatar);
  game.hostAvatar = createAvatar(game.scene, 1, NET.partner, NET.partnerLook);
  game.hostAvatarObj = { pos: game.hostAvatar.pos, isPlayer: true, headPos: game.hostAvatar.pos, height: 1.8, koed: false };
  for (const n of game.npcs) n.net = { pos: n.pos.clone(), q: n.c.root.quaternion.clone(), s: n.c.root.scale.x, bs: new THREE.Vector3(1, 1, 1), pose: { ...n.c.pose }, mouth: 1 };
  for (const it of game.items.list) it.net = null;
  NET.itemMap = new Map(game.items.list.map((i) => [i.uid, i]));
  NET.qteOn = false;
}

function placeholderDef(id, len) {
  return {
    name: id.startsWith('part_') ? 'Körperteil' : id === 'hut' ? 'Hut' : 'Ding', dmg: 1, throwDmg: 1, dur: 999, len: len || 0.3, r: 0.1,
    build: () => {
      const g = new THREE.Group();
      g.add(box(id === 'hut' ? 0.32 : 0.12, id === 'hut' ? 0.12 : (len || 0.3), id === 'hut' ? 0.32 : 0.12, id.startsWith('part_') ? '#d9a066' : '#333').translateY((len || 0.3) / 2));
      return g;
    },
  };
}

function applySnapshot(game, m) {
  NET.gotSnap = true;
  const p = game.player;
  // NPC targets
  m.n.forEach((row, i) => {
    const n = game.npcs[i];
    if (!n || !n.net) return;
    const N = n.net;
    N.pos.set(row[0], row[1], row[2]);
    N.q.set(row[3], row[4], row[5], row[6]);
    N.s = row[7];
    N.bs.set(row[8], row[9], row[10]);
    const f = row[11];
    n.koed = !!(f & 1);
    n.c.root.visible = !!(f & 2);
    if (n.c.hat) n.c.hat.visible = !!(f & 4);
    const xr = !!(f & 8);
    if (xr !== !!n.c.xr?.on) setXray(n.c, xr);
    n.state = f & 16 ? 'fight' : n.koed ? 'ko' : 'idle';
    if (f & 32) n.c.armL.sh.visible = false;
    if (f & 64) n.c.armR.sh.visible = false;
    if (f & 128) n.c.legL.hip.visible = false;
    if (f & 256) n.c.legR.hip.visible = false;
    if (f & 512) n.c.neck.visible = false;
    n.hp = row[12];
    N.mouth = row[13];
    POSE_KEYS.forEach((k, j) => (N.pose[k] = row[14 + j]));
    N.expr = row[14 + POSE_KEYS.length] || 'neutral';
    if (n.c.stars) n.c.stars.visible = !!(f & 1024);
    if (!N.init) {
      N.init = true;
      n.c.root.position.copy(N.pos);
      n.c.root.quaternion.copy(N.q);
    }
  });
  // replay effects first (they may create items the snapshot already lists)
  for (const [f, a] of m.ev || []) {
    try {
      replay(game, f, a);
    } catch (err) {}
  }
  // items
  const seen = new Set();
  for (const row of m.it) {
    const [uid, id] = row;
    seen.add(uid);
    let it = NET.itemMap.get(uid);
    if (!it) {
      const def = ITEM_DEFS[id] || placeholderDef(id, row[12]);
      it = new Item(id, def, {});
      it.uid = uid;
      game.scene.add(it.obj);
      game.items.list.push(it);
      NET.itemMap.set(uid, it);
    }
    const hold = row[11];
    if (hold === 1) {
      // my own held item, shown in first person
      if (p.held !== it) {
        if (p.held && p.held !== it) p.held = null;
        p.held = it;
        game.items.attach(it, p.vmHand, p);
        it.obj.rotation.set(-Math.PI / 2 + 0.5, 0, 0);
        if (it.def.food || it.def.upright) it.obj.rotation.set(0, 0, 0);
        if (it.def.twoHand) it.obj.rotation.set(-Math.PI / 2 + 0.9, 0, 0.2);
      }
      it.durability = row[12];
      it.net = null;
      continue;
    }
    if (p.held === it) p.held = null;
    if (hold === 2) {
      // in the host's hand
      if (game.hostAvatar && it.obj.parent !== game.hostAvatar.hand) {
        game.items.attach(it, game.hostAvatar.hand, null);
        it.obj.rotation.set(Math.PI / 2, 0, 0);
      }
      it.net = null;
      continue;
    }
    if (it.obj.parent !== game.scene) {
      it.obj.parent?.remove(it.obj);
      game.scene.add(it.obj);
      it.holder = null;
    }
    it.mesh.position.y = row[10];
    const tgt = it.net || (it.net = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), first: true });
    tgt.pos.set(row[2], row[3], row[4]);
    tgt.q.set(row[5], row[6], row[7], row[8]);
    it.obj.scale.setScalar(row[9]);
    if (tgt.first) {
      tgt.first = false;
      it.obj.position.copy(tgt.pos);
      it.obj.quaternion.copy(tgt.q);
    }
  }
  for (const it of game.items.list.slice()) {
    if (!seen.has(it.uid)) {
      if (p.held === it) p.held = null;
      game.items.remove(it);
      NET.itemMap.delete(it.uid);
      (NET.grave || (NET.grave = new Map())).set(it.uid, it);
    }
  }
  if (NET.grave && NET.grave.size > 60) NET.grave = new Map([...NET.grave].slice(-30));
  applyProps(game, m.pr);
  if (m.mf) game.mapFx = m.mf;
  // host avatar
  NET.p1 = unpackAvatar(m.p1);
  // shared numbers
  game.stats.time = m.time;
  game.comedy.score = m.score;
  game.comedy.hype = m.hype;
  // me, as decided by the host
  const s = m.p2;
  if (s) {
    if (s.hp < p.hp - 0.5) p.lastHurt = 0; // the red flash itself comes via the partner-HUD events
    p.hp = s.hp;
    p.maxHp = s.maxHp;
    p.stamina = s.st;
    p.rage = s.rage;
    p.rageT = s.rageT;
    if (!p.koed && s.koed) Audio.play('ko', null, 1);
    p.koed = !!s.koed;
    p.combo = s.combo;
    p.sp = s.sp || 0;
    p.chargeKind = s.charge ? s.charge[0] : null;
    p.charge = s.charge ? s.charge[1] : -1;
    if (s.gloves && !p.gloves) p.setGloves(true);
    if (s.fx) {
      p.trauma = Math.max(p.trauma || 0, s.fx[0]);
      p.fovKick = Math.max(p.fovKick || 0, s.fx[1]);
      if (p.recoil) {
        p.recoil.L = Math.max(p.recoil.L, s.fx[2]);
        p.recoil.R = Math.max(p.recoil.R, s.fx[3]);
      }
      if (Math.abs(s.fx[4]) > Math.abs(p.hurtTilt || 0)) p.hurtTilt = s.fx[4];
    }
    if (s.act) {
      if (!p.action || p.action.type !== s.act[0] || Math.abs(p.action.t - s.act[1]) > 0.2) p.action = { type: s.act[0], t: s.act[1], dur: s.act[2] };
    } else if (p.action && p.action.t > 0.15) p.action = null;
    if (s.lock) {
      p.pos.set(s.lock[0], s.lock[1], s.lock[2]);
      p.yaw = s.lock[3];
      p.pitch = s.lock[4];
      p.vel.set(0, 0, 0);
    }
    game.hud.setPrompt(s.prompt);
    if (s.qte) {
      const titles = { herz: 'HERZ RAUSREISSEN', arm: 'ARM ABREISSEN', kopf: 'KOPF ABREISSEN', wumms: 'MEGA-UPPERCUT', wand: 'GEGEN DIE WAND KLATSCHEN' };
      game.hud.showQTE(titles[s.qte[0]] || 'FINISHER', s.qte[1], s.qte[2], s.qte[3], s.qte[4]);
      NET.qteOn = true;
    } else if (NET.qteOn) {
      game.hud.hideQTE();
      NET.qteOn = false;
    }
    if (!!s.cine !== !!NET.cine) {
      NET.cine = !!s.cine;
      game.hud.cinema(NET.cine);
    }
  }
}

function replay(game, f, a) {
  if (f.startsWith('p.')) {
    const fn = game.particles[f.slice(2)];
    if (fn) fn.apply(game.particles, deser(a, game));
  } else if (f === 'a') {
    Audio.play(a[0], a[1] ? deser(a[1], game) : null, a[2]);
  } else if (f === 's') {
    Audio.sample(a[0], a[1], a[2], deser(a[3], game));
  } else if (f === 'b') {
    const n = game.npcs[a[0]];
    if (n) game.bubble(n, a[1]);
  } else if (f === 'hb') game.hud.banner(a[0], a[1], a[2]);
  else if (f === 'hs') game.hud.style(a[0], a[1]);
  else if (f === 'ach') game.ach?.unlock(a[0]);
  else if (f === 'rh') {
    const fn = game.hud[a[0]];
    if (fn) fn.apply(game.hud, deser(a[1], game));
  } else if (f === 'nw') {
    const n = game.npcs[a[0]];
    if (!n) return;
    n.netNoSever = true;
    muted(game, () => n.addWound(deser(a[1], game), { dmg: a[2], dir: a[3] ? deser(a[3], game) : null, head: !!a[4], item: a[5] ? { def: { sharp: true } } : null }));
    n.netNoSever = false;
  } else if (f === 'gl') {
    const n = game.npcs[a[0]];
    const mesh = n?.c.parts[a[1]];
    if (mesh) muted(game, () => n.goreLayer(mesh, deser(a[2], game), ...deser(a[3], game)));
  } else if (f === 'st') {
    const n = game.npcs[a[0]];
    const mesh = n?.c.parts[a[1]];
    if (mesh) muted(game, () => n.stampMark(mesh, deser(a[2], game), a[3]));
  } else if (f === 'sv') {
    const n = game.npcs[a[0]];
    if (!n || n.severed?.[a[1]]) return;
    game.items.forceUid = a[2];
    const pg = game.particles.gore;
    game.particles.gore = 'blut'; // a limb the host tore off must come off here too
    muted(game, () => n.sever(a[1], { dir: a[3] ? deser(a[3], game) : null }));
    game.particles.gore = pg;
    game.items.forceUid = 0;
    const part = game.items.list.find((i) => i.uid === a[2]);
    if (part) {
      NET.itemMap.set(a[2], part);
      part.net = null;
    }
  } else if (f === 'hk') {
    const n = game.npcs[a[0]];
    if (!n || !n.c.hat) return;
    game.items.forceUid = a[1];
    muted(game, () => n.knockHatOff(a[2] ? deser(a[2], game) : new THREE.Vector3()));
    game.items.forceUid = 0;
    const hat = game.items.list.find((i) => i.uid === a[1]);
    if (hat) NET.itemMap.set(a[1], hat);
  } else if (f === 'ho') {
    const n = game.npcs[a[0]];
    if (!n || !n.c.face) return;
    const src = NET.itemMap.get(a[2]) || NET.grave?.get(a[2]);
    let mesh = src?.mesh;
    if (!mesh) mesh = (ITEM_DEFS[a[1]] || placeholderDef(a[1], 0.22)).build({});
    if (src) {
      game.items.remove(src);
      NET.itemMap.delete(a[2]);
    }
    mesh.position.set(0, 0, 0);
    const h = new THREE.Group();
    h.add(mesh);
    h.position.y = a[3];
    h.rotation.set(a[4], a[5], a[6]);
    if (n.c.hat) n.c.hat.visible = false;
    n.c.face.add(h);
    n.c.hat = h;
  }
  else if (f === 'kb') {
    // I got hit on the host: knockback + feedback
    const p = game.player;
    p.vel.add(new THREE.Vector3(a[0], a[1], a[2]));
    if (a[1] > 0.5) p.onGround = false;
    if (a[3] > 0) {
      p.trauma = Math.min(1, p.trauma + Math.min(0.6, a[3] / 40));
      p.hurtTilt = (Math.random() - 0.5) * 0.12;
    }
  }
}

// client: every rendered frame
export function netClientUpdate(game, dt) {
  const p = game.player;
  game.time += dt;
  Audio.listener.x = p.pos.x;
  Audio.listener.z = p.pos.z;
  Audio.listener.yaw = p.yaw;
  // collect key presses for the host before they are cleared
  for (const c of game.input.press) NET.pressQ.add(c);
  p.update(dt, game.input);
  // don't walk through the puppets
  for (const n of game.npcs) {
    if (n.koed || !n.c.root.visible) continue;
    const dx = p.pos.x - n.pos.x, dz = p.pos.z - n.pos.z, rr = p.radius + n.radius;
    const d2 = dx * dx + dz * dz;
    if (d2 < rr * rr && d2 > 1e-6 && Math.abs(p.pos.y - n.pos.y) < 1.2) {
      const d = Math.sqrt(d2), push = rr - d;
      p.pos.x += (dx / d) * push;
      p.pos.z += (dz / d) * push;
    }
  }
  // smooth puppets toward the latest snapshot
  const k = Math.min(1, dt * 14);
  for (const n of game.npcs) {
    const N = n.net;
    if (!N || !N.init) continue;
    n.c.root.position.lerp(N.pos, k);
    n.c.root.quaternion.slerp(N.q, k);
    const sc = n.c.root.scale.x + (N.s - n.c.root.scale.x) * k;
    n.c.root.scale.setScalar(sc);
    n.c.body.scale.lerp(N.bs, k);
    const pp = { ...N.pose };
    if (N.expr) n.applyExpr(N.expr, dt, pp);
    Object.assign(n.c.pose, pp);
    applyPose(n.c, dt, 16);
    if (n.c.stars?.visible) n.c.stars.rotation.y += dt * 5;
    if (n.c.mouth) n.c.mouth.scale.y += (N.mouth - n.c.mouth.scale.y) * k;
    n.yaw = new THREE.Euler().setFromQuaternion(n.c.root.quaternion, 'YXZ').y;
    if (n.c.xr?.on) pulseXray(n.c, game.time, 120);
  }
  for (const it of game.items.list) {
    if (!it.net || it.holder) continue;
    it.obj.position.lerp(it.net.pos, k);
    it.obj.quaternion.slerp(it.net.q, k);
  }
  if (game.hostAvatar && NET.p1) {
    updateAvatar(game.hostAvatar, NET.p1, dt, false);
    game.hostAvatarObj.koed = NET.p1.koed;
    partnerHud(NET.partner || 'Host', NET.p1.hp, NET.p1.koed);
  }
  animateProps(game, dt);
  updateSpecialHud(p);
  game.particles.update(dt);
  game.world.update(game.time, dt);
  game.updateBubbles(dt);
  game.updateDebris(dt);
  // stream my state + presses to the host
  NET.inT += dt;
  if (NET.inT >= 1 / IN_HZ) {
    NET.inT = 0;
    send({
      t: 'in',
      s: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.vel.x), r2(p.vel.y), r2(p.vel.z), r3(p.yaw), r3(p.pitch), p.onGround ? 1 : 0],
      d: [...game.input.keys],
      p: [...NET.pressQ],
      m: [...game.input.mouse],
    });
    NET.pressQ.clear();
  }
}


// ------------------------------------------------------------------ names, partner HUD, chat, kill feed
export function myName() {
  if (NET.myName) return NET.myName;
  try {
    return (localStorage.getItem('kc_name') || '').trim() || 'Spieler 1';
  } catch {
    return 'Spieler 1';
  }
}
export function netFeed(game, html, cls = '') {
  if (NET.role === 'host' && NET.peer) send({ t: 'feed', html, cls });
}
// round trip measurement every 2 seconds
setInterval(() => {
  if (NET.role && NET.peer) send({ t: 'ping', ts: performance.now() });
}, 2000);
function partnerHud(name, pct = 0, koed = false) {
  const el = $('partnerHud');
  if (!el) return;
  if (!name) {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'block';
  el.querySelector('.pn').textContent = name + (koed ? '  ·  K.O.! (E halten zum Aufhelfen)' : '');
  const pg = el.querySelector('.pp');
  if (pg && NET.ping != null) {
    pg.textContent = `${NET.ping} ms`;
    pg.style.color = NET.ping < 80 ? '#7dff6a' : NET.ping < 160 ? '#ffd27a' : '#ff4f4f';
  }
  const f = el.querySelector('.pf');
  f.style.width = Math.max(0, Math.min(100, pct)) + '%';
  f.style.background = koed ? '#666' : pct < 30 ? '#ff4f4f' : '#7ab8ff';
}
function showChat(game, name, text, mine) {
  text = String(text).slice(0, 120).replace(/[<>&]/g, '');
  game.hud.feedMsg(`<b style="color:${mine ? '#ffd27a' : '#7ab8ff'}">${String(name).replace(/[<>&]/g, '')}:</b> ${text}`, 'chat');
  if (!mine) {
    const av = NET.role === 'host' ? game.remoteAvatarObj : game.hostAvatarObj;
    if (av && (game.state === 'play' || game.state === 'end')) game.bubble(av, text);
    Audio.play('pickup', null, 0.8);
  }
}
export function setupChat(game) {
  const box = $('chatBox'), inp = $('chatInput');
  if (!box || !inp) return;
  const close = () => {
    box.style.display = 'none';
    inp.value = '';
    inp.blur();
    game.input.reset();
  };
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyT' && NET.role && NET.peer && game.state === 'play' && document.activeElement !== inp && !NET.qteOn && !game.player.qte && !game.player.stuffSeq) {
      e.preventDefault();
      box.style.display = 'block';
      setTimeout(() => inp.focus(), 0);
    }
  });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const t = inp.value.trim();
      if (t) {
        send({ t: 'chat', text: t.slice(0, 120) });
        showChat(game, myName(), t, true);
      }
      close();
    } else if (e.key === 'Escape') close();
    e.stopPropagation();
  });
}
// ------------------------------------------------------------------ auto-update (desktop EXE)
export async function setupUpdater(game) {
  const K = window.knuckle;
  const tag = $('verTag');
  if (!K?.version) return;
  try {
    const v = await K.version();
    if (tag) tag.textContent = 'Version ' + v;
    const up = await K.checkUpdate();
    if (!up) return;
    const box = $('updateBox');
    if (!box) return;
    box.style.display = 'block';
    box.querySelector('.uv').textContent = `Neue Version ${up.version} verfügbar!`;
    const btn = box.querySelector('button.ug');
    const later = box.querySelector('button.ul');
    later.onclick = () => (box.style.display = 'none');
    K.onUpdateProgress((p) => (btn.textContent = `Lade… ${Math.round(p * 100)}%`));
    btn.onclick = async () => {
      btn.disabled = true;
      later.style.display = 'none';
      btn.textContent = 'Lade…';
      const r = await K.installUpdate();
      if (r?.ok) btn.textContent = 'Starte neu…';
      else {
        btn.disabled = false;
        btn.textContent = 'Nochmal versuchen';
        box.querySelector('.uv').textContent = 'Update fehlgeschlagen: ' + (r?.error || '');
      }
    };
  } catch {}
}

// ------------------------------------------------------------------ lobby UI
export function setupLobby(game) {
  const btn = $('btnMP');
  if (!btn) return;
  const nameEl = $('mpName');
  try {
    if (nameEl) nameEl.value = localStorage.getItem('kc_name') || '';
  } catch {}
  btn.onclick = () => {
    game.showScreen('mp');
    const ip = $('mpIP');
    try {
      if (ip && !ip.value) ip.value = localStorage.getItem('kc_ip') || '';
    } catch {}
    if (!NET.role) {
      setStatus('Wähl ein offenes Spiel aus der Liste oder erstell selbst eins.');
      startWatch(game);
    }
  };
  $('btnMPCreate').onclick = () => hostOnline(game);
  $('btnMPRefresh').onclick = () => {
    stopWatch();
    startWatch(game);
  };
  $('btnMPHost').onclick = () => hostGame(game);
  $('btnMPJoin').onclick = () => joinGame(game, $('mpIP').value);
  $('btnMPLeave').onclick = () => {
    if (NET.role === 'host' && NET.peer) send({ t: 'menu' });
    leave(game);
    const ipsEl = $('mpIPs');
    if (ipsEl) ipsEl.innerHTML = '';
    startWatch(game);
  };
  $('btnMPBack').onclick = () => {
    stopWatch();
    game.showScreen('title');
  };
  $('mpIP').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') joinGame(game, $('mpIP').value);
  });
  $('mpAdvToggle').onclick = (e) => {
    e.preventDefault();
    const a = $('mpAdv');
    a.style.display = a.style.display === 'none' ? 'block' : 'none';
  };
}
