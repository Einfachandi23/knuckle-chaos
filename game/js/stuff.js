// Slapstick: stuff a held item deep into someone's mouth ... or the other end.
// A short animated sequence (head back / bent over, three shoves), after that the victim is crippled for good.
import * as THREE from 'three';
import { rand, pick, chance, easeOut } from './util.js';
import { Audio } from './audio.js';
import { applyPose, resetPose } from './character.js';

export function canStuff(it) {
  return !!it && !it.def.hat; // everything goes in. Everything.
}

// who is in front of the player and close enough, and which end do we reach?
export function stuffTarget(player) {
  const g = player.game, eye = player.eyePos(), f = player.forward3();
  let best = null, bd = 1.9;
  for (const n of g.npcs) {
    if (n.stuffAnim || n.qteLock || n.grabbedBy || n.override) continue;
    const to = n.chestPos.sub(eye);
    if (n.koed || n.downT > 0) to.copy(n.pos).add(new THREE.Vector3(0, 0.3, 0)).sub(eye);
    const d = to.length();
    if (d > bd || to.normalize().dot(f) < 0.6) continue;
    best = n;
    bd = d;
  }
  if (!best) return null;
  let where;
  if (best.koed || best.downT > 0) {
    const aim = eye.clone().addScaledVector(f, bd);
    where = aim.distanceTo(best.headPos) < aim.distanceTo(best.pos.clone().setY(best.pos.y + 0.3)) * 0.9 ? 'mund' : 'po';
  } else {
    const toP = player.pos.clone().sub(best.pos).setY(0).normalize();
    where = best.forward().dot(toP) > -0.15 ? 'mund' : 'po';
  }
  const st = best.stuffed || {};
  if (!best.boss) {
    if (st[where]) where = where === 'mund' ? 'po' : 'mund'; // that end is taken, try the other one
    if (st[where]) return null;
  }
  if (where === 'mund' && best.severed?.head) return null;
  return { npc: best, where };
}

export const MUFFLE = ['MMMPF!!', 'Mmmpf mmf!', 'MMMHHH!?', 'Hmmpf mmm mmpf!', 'MMMMM!!!', 'Mpf.', 'Hmmmmm mm!'];
const BUTT_LINES = ['MEIN HINTERN!!', 'ES STECKT!!', 'HOL ES RAUS!!', 'WARUM?!', 'NICHT DA REIN!!', 'MAMAAA!', 'DAS MELDE ICH!', 'Ich kann nicht sitzen!', 'Es ist so tief...'];
const WATCH_LINES = ['HAHAHA!', 'Oh nein... HAHA!', 'Hab ich das gesehen?!', 'Volltreffer!', 'Der arme Kerl!', 'Das gibt Fotos!', 'Das geht nie wieder raus!'];
const THRUST_TXT = [['REIN!', 'UND...'], ['TIEFER!', 'NOCH!'], ['GANZ REIN!!', 'VERSENKT!', 'BIS ZUM ANSCHLAG!']];
const DUR = 1.55, THRUSTS = [0.45, 0.8, 1.15];

// begin the sequence (player input is locked until it ends)
export function stuff(player, n, where) {
  const g = player.game, it = player.held;
  if (!it || player.stuffSeq) return false;
  const parent = where === 'mund' ? n.c.head : n.c.hips;
  if (!parent) return false;
  player.held = null;
  g.items.attach(it, parent, n);
  it.stuckIn = n;
  it.obj.scale.setScalar(1 / (n.scale || 1));
  // put them on their feet for the show
  n.attack = null;
  n.downT = 0;
  n.stuffAnim = { where, t: 0 };
  n.vel.set(0, 0, 0);
  const toP = player.pos.clone().sub(n.pos).setY(0).normalize();
  const faceYaw = Math.atan2(toP.x, toP.z);
  n.stuffYaw = where === 'mund' ? faceYaw : faceYaw + Math.PI;
  const stand = n.pos.clone().addScaledVector(toP, where === 'mund' ? 0.85 : 0.8);
  stand.y = player.pos.y;
  g.world.resolveCircle(stand, player.radius, stand.y, player.height);
  player.stuffSeq = { npc: n, where, it, t: 0, from: player.pos.clone(), to: stand, hit: 0 };
  player.chargeKind = null;
  player.charge = -1;
  player.action = null;
  player.blocking = false;
  player.vel.set(0, 0, 0);
  g.timeScale = 0.6;
  g.slowT = 999;
  g.hud.cinema?.(true);
  Audio.play('whoosh', null, 1.6);
  g.bubble(n, where === 'mund' ? pick(['Was hast du vo- MMPF', 'Nein! Nicht in den M-', 'Ich hab keinen Hun-']) : pick(['Hey! Was machst du da hinten?!', 'Finger weg von meinem...', 'NEIN NEIN NEIN']));
  return true;
}

function placeItem(n, where, it, depth) {
  // depth 0 = just touching, 1 = almost all the way in
  const len = it.def.len;
  if (where === 'mund') {
    const hs = n.c.headSize || 0.34;
    // item grows outward from its origin, so the origin is the end that goes in first
    it.obj.rotation.set(Math.PI / 2 + 0.3, 0, Math.sin(depth * 9) * 0.05);
    it.obj.position.set(0, -hs * 0.2, hs / 2 + 0.01 - depth * Math.min(len * 0.75, 0.3));
  } else {
    it.obj.rotation.set(-Math.PI / 2 - 0.2, 0, Math.sin(depth * 9) * 0.05);
    it.obj.position.set(0, -0.07, -0.15 + depth * Math.min(len * 0.75, 0.32));
  }
}

// player side: glide in, look at the target, shove three times
export function updateStuffSeq(player, dt) {
  const s = player.stuffSeq, g = player.game, n = s.npc;
  s.t += dt;
  const k = Math.min(1, s.t * 5);
  player.pos.lerpVectors(s.from, s.to, easeOut(k));
  const aimAt = s.where === 'mund' ? n.headPos.add(new THREE.Vector3(0, -0.1, 0)) : n.pos.clone().setY(n.pos.y + 0.75 * (n.scale || 1));
  const dx = aimAt.x - player.pos.x, dz = aimAt.z - player.pos.z;
  const yaw = Math.atan2(dx, dz) + Math.PI;
  let dy = yaw - player.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  player.yaw += dy * Math.min(1, dt * 12);
  const pitch = Math.atan2(aimAt.y - (player.pos.y + player.eye), Math.hypot(dx, dz));
  player.pitch += (pitch - player.pitch) * Math.min(1, dt * 12);
  player.fovKick = Math.max(player.fovKick || 0, 9);
  // depth follows the shoves
  let depth = 0;
  for (let i = 0; i < THRUSTS.length; i++) {
    const tt = s.t - THRUSTS[i];
    if (tt > 0) depth = (i + Math.min(1, tt * 9)) / THRUSTS.length;
    else if (tt > -0.12) depth = (i + (tt + 0.12) / 0.12 * -0.15) / THRUSTS.length; // wind-up pulls back a little
  }
  if (s.it) placeItem(n, s.where, s.it, Math.max(0, depth));
  else s.body.stuckIn.depth = Math.max(0, depth);
  while (s.hit < THRUSTS.length && s.t >= THRUSTS[s.hit]) thrust(player, s, s.hit++);
  if (s.t >= DUR) finishStuff(player);
}

function thrust(player, s, i) {
  const g = player.game, n = s.npc;
  const p = s.where === 'mund' ? n.headPos : n.pos.clone().setY(n.pos.y + 0.75);
  player.recoil.R = 1;
  player.trauma = Math.max(player.trauma, 0.25 + i * 0.12);
  g.hitstop = Math.max(g.hitstop || 0, 0.04 + i * 0.02);
  n.stuffAnim.jolt = 1;
  Audio.play(i === 2 ? 'goo' : 'squeak', p, 1 + i * 0.25);
  Audio.play('slap', p, 0.6 + i * 0.3);
  Audio.play(s.where === 'mund' ? 'grunt' : 'scream', n.pos, (n.c.spec.voice || 1) * (1.2 + i * 0.25));
  g.particles.text(p.clone().add(new THREE.Vector3(rand(-0.3, 0.3), 0.55 + i * 0.12, 0)), pick(THRUST_TXT[i]), i === 2 ? '#ff8ab0' : '#ffe14a', 0.9 + i * 0.25);
  g.particles.ring?.(p, 0.4 + i * 0.2, s.where === 'mund' ? 0xffe14a : 0xff8ab0);
  if (s.where === 'mund') for (const e of n.c.eyes || []) e.scale.setScalar(1.3 + i * 0.25);
  if (i === 2) {
    g.particles.spawn(p, { count: 18, colors: [0xffffff, 0xffe14a, 0xff8ab0], speed: 3, up: 2, size: 0.04, life: 1, glow: true });
    g.crowdMoment?.(pick(['OHHHH!', '10!', 'AUTSCH', 'HAHA']));
    Audio.play('crowd', null, 1.4);
  }
}

function finishStuff(player) {
  const s = player.stuffSeq, g = player.game, n = s.npc, it = s.it;
  player.stuffSeq = null;
  g.timeScale = 1;
  g.slowT = 0;
  g.hud.cinema?.(false);
  player.invulnT = 0.5;
  n.stuffAnim = null;
  if (it) placeItem(n, s.where, it, 1);
  else {
    s.body.stuckIn.depth = 1;
    if (n.boss) g.ach?.unlock('bossstopfen');
    g.hud.banner(pick(['RUSSISCHE PUPPE!', 'MENSCH IM BOSS!', 'BOSS GEFÜLLT!']), '#ff8ab0', 2);
    g.comedy?.bonus('MENSCH REINGESTOPFT', 400, 30);
  }
  n.stuffed = n.stuffed || {};
  n.stuffed[s.where] = it || s.body;
  n.stuffCount = (n.stuffCount || 0) + 1;
  (n.stuffedAll || (n.stuffedAll = [])).push(it || s.body);
  if (n.boss) {
    // bosses take more and more... until they burst
    if (it && n.stuffCount > 1) {
      it.obj.position.x += (Math.random() - 0.5) * 0.12;
      it.obj.rotation.z += (Math.random() - 0.5) * 0.8;
    }
    g.particles.text(n.headPos.add(new THREE.Vector3(0, 1, 0)), `${Math.min(5, n.stuffCount)}/5 BIS ZUR PIÑATA`, '#ff3b6b', 1.1);
  }
  n.crippled = n.crippled || {};
  n.crippled[s.where] = true;
  n.attack = null;
  const head = n.headPos.add(new THREE.Vector3(0, 0.6, 0));
  const S = g.comedy;
  if (s.where === 'mund') {
    n.stunT = Math.max(n.stunT, 2);
    n.setExpr?.('popeyes', 1.5);
    g.bubble(n, pick(MUFFLE));
    g.particles.text(head, pick(['MAUL GESTOPFT!', 'SCHNABEL ZU!', 'HAPPS!', 'FÜR IMMER STILL!']), '#ffe14a', 1.4);
    Audio.play('honk', n.pos, 1.2);
    S?.bonus('MUNDVOLL', 120, 12);
    g.ach?.unlock('mundvoll');
  } else {
    if (!n.koed) {
      n.vel.y = 5;
      n.onGround = false;
      n.setExpr?.('popeyes', 2);
      Audio.play('whistle_up', n.pos, 1);
      Audio.play('scream', n.pos, (n.c.spec.voice || 1) * 1.8);
      g.bubble(n, pick(BUTT_LINES));
      if (!n.boss) {
        n.temper = 'coward';
        n.setState?.('flee');
        n.fleeFrom = player;
      }
    }
    g.particles.text(head, pick(['HINTERHALT!', 'VERSENKT!', 'POPO-POST!', 'ZUSTELLUNG!', 'EINGEPARKT!']), '#ff8ab0', 1.5);
    S?.bonus('HINTERHALT', 150, 16);
    g.ach?.unlock('hinterlader');
  }
  if (n.stuffed.mund && n.stuffed.po) {
    g.particles.text(head.clone().add(new THREE.Vector3(0, 0.4, 0)), 'DURCHGESTECKT!', '#7df3ff', 1.6);
    S?.bonus('BEIDE ENDEN', 200, 20);
    g.ach?.unlock('spiessbraten');
  }
  let watchers = 0;
  for (const o of g.npcs) {
    if (o === n || o.koed || o.pos.distanceTo(n.pos) > 8) continue;
    if (watchers++ > 4) break;
    setTimeout(() => {
      if (o.koed) return;
      o.gesture?.(chance(0.6) ? 'laugh' : 'point', 2);
      if (chance(0.45)) g.bubble(o, pick(WATCH_LINES));
    }, rand(150, 900));
  }
  g.stats.stuffed = (g.stats.stuffed || 0) + 1;
  if (g.stats.stuffed >= 5) g.ach?.unlock('postbote');
}

// NPC side, while the sequence plays: head thrown back or bent over, jolting with every shove
export function poseStuffAnim(n, p, dt) {
  const a = n.stuffAnim;
  a.t += dt;
  a.jolt = Math.max(0, (a.jolt || 0) - dt * 5);
  const j = a.jolt;
  const k = Math.min(1, a.t * 4);
  n.yaw += ((n.stuffYaw ?? n.yaw) - n.yaw) * Math.min(1, dt * 10);
  if (a.where === 'mund') {
    p.nx = -1.05 * k - j * 0.25; // head thrown back, mouth up
    p.sx = -0.25 * k;
    p.lsx = -1.2 - j * 0.8;
    p.rsx = -1.2 - j * 0.8;
    p.lsz = -0.9;
    p.rsz = 0.9;
    p.lex = -0.5;
    p.rex = -0.5;
    p.lkx = p.rkx = 0.15 + j * 0.2;
    p.brow = 2;
    if (n.c.mouth) n.c.mouth.scale.set(1.6, 3.4 + j, 1);
  } else {
    p.sx = 1.25 * k + j * 0.15; // bent over
    p.nx = -0.75 * k - j * 0.3; // looking back up in horror
    p.lhx = p.rhx = -0.25 * k;
    p.lkx = p.rkx = 0.35 * k + j * 0.3;
    p.lsx = -0.6 - j;
    p.rsx = -0.6 - j;
    p.lsz = -0.5;
    p.rsz = 0.5;
    p.by = -j * 0.05;
    p.brow = 2;
    if (n.c.mouth) n.c.mouth.scale.set(1, 2.6 + j, 1);
  }
  p.sz = Math.sin(a.t * 45) * 0.03 * (1 + j * 3);
}

// afterwards: crippled for good. Bent-over waddle or head stuck back, slow and muffled.
export function applyCripple(n, p, dt) {
  const c = n.crippled;
  if (!c || n.koed || n.downT > 0 || n.stuffAnim) return;
  n.desired.multiplyScalar(c.po ? 0.3 : 0.45);
  const busyArms = !!n.attack;
  if (c.po) {
    p.sx = Math.max(p.sx, 0.95);
    p.nx = Math.min(p.nx, -0.45);
    p.lkx = Math.max(p.lkx, 0.55);
    p.rkx = Math.max(p.rkx, 0.55);
    p.lhx = Math.min(p.lhx, -0.35);
    p.rhx = Math.min(p.rhx, -0.35);
    p.bz = Math.sin(n.t * 9) * 0.13; // waddle
    p.by = -0.08 + Math.abs(Math.sin(n.t * 9)) * 0.03;
    if (!busyArms) {
      p.lsx = 0.9;
      p.rsx = 0.9;
      p.lex = -1.3;
      p.rex = -1.3;
      p.lsz = -0.35;
      p.rsz = 0.35;
    }
    p.brow = 2;
    if (n.stuffed?.po?.obj && !n.stuffed.po.dead) n.stuffed.po.obj.rotation.z = Math.sin(n.t * 18) * 0.12;
  }
  if (c.mund) {
    p.nx = Math.min(p.nx, -0.7); // head stuck tilted back
    p.sx = c.po ? p.sx : Math.max(p.sx, 0.2);
    if (!busyArms && !c.po && Math.sin(n.t * 1.3 + n.id) > 0.3) {
      p.lsx = -2.0;
      p.rsx = -2.0;
      p.lex = -2.3;
      p.rex = -2.3;
      p.lsz = 0.4;
      p.rsz = -0.4;
    }
    if (n.c.mouth) n.c.mouth.scale.set(1.4, 2.4, 1);
    n.crippleTalkT = (n.crippleTalkT ?? rand(1, 3)) - dt;
    if (n.crippleTalkT <= 0) {
      n.crippleTalkT = rand(3, 6);
      n.game.bubble(n, pick(MUFFLE));
      Audio.play('grunt', n.pos, (n.c.spec.voice || 1) * 1.4);
    }
  }
  if (c.po && !c.mund) {
    n.crippleTalkT = (n.crippleTalkT ?? rand(2, 4)) - dt;
    if (n.crippleTalkT <= 0) {
      n.crippleTalkT = rand(4, 8);
      n.game.bubble(n, pick(BUTT_LINES));
    }
  }
}

// ================= a beaten guy, head first into a boss =================
export function bossStuffTarget(player) {
  const g = player.game, eye = player.eyePos(), f = player.forward3();
  let best = null, bd = 2.4;
  for (const n of g.npcs) {
    if (n.koed || n.stuffAnim || n.qteLock || n.override || n.grabbedBy || n === player.grab) continue;
    const to = n.chestPos.sub(eye);
    const d = to.length();
    if (d > bd || to.normalize().dot(f) < 0.55) continue;
    best = n;
    bd = d;
  }
  if (!best) return null;
  const toP = player.pos.clone().sub(best.pos).setY(0).normalize();
  let where = best.forward().dot(toP) > -0.15 ? 'mund' : 'po';
  const st = best.stuffed || {};
  if (!best.boss) {
    if (st[where]) where = where === 'mund' ? 'po' : 'mund';
    if (st[where]) return null;
  }
  if (where === 'mund' && best.severed?.head) return null;
  return { npc: best, where };
}

export function stuffBody(player, boss, where) {
  const g = player.game, body = player.grab;
  if (!body || player.stuffSeq) return false;
  player.grab = null;
  body.grabbedBy = null;
  body.stuckIn = { host: boss, where, depth: 0, t: 0, cryT: 0.8 };
  body.override = (dt) => updateStuckBody(body, dt);
  boss.attack = null;
  boss.downT = 0;
  boss.stuffAnim = { where, t: 0 };
  boss.vel.set(0, 0, 0);
  const toP = player.pos.clone().sub(boss.pos).setY(0).normalize();
  const faceYaw = Math.atan2(toP.x, toP.z);
  boss.stuffYaw = where === 'mund' ? faceYaw : faceYaw + Math.PI;
  const stand = boss.pos.clone().addScaledVector(toP, 1.3);
  stand.y = player.pos.y;
  g.world.resolveCircle(stand, player.radius, stand.y, player.height);
  player.stuffSeq = { npc: boss, where, it: null, body, t: 0, from: player.pos.clone(), to: stand, hit: 0 };
  player.chargeKind = null;
  player.charge = -1;
  player.action = null;
  player.vel.set(0, 0, 0);
  g.timeScale = 0.6;
  g.slowT = 999;
  g.hud.cinema?.(true);
  Audio.play('whoosh', null, 1.8);
  g.bubble(boss, where === 'mund' ? pick(['WAS?! Nein! Der passt nicht re-', 'Ich bin doch kein Mülleimer!']) : pick(['NICHT DEN GANZEN KERL!', 'DAS IST EIN MENSCH!', 'Der ist doch viel zu groß!']));
  return true;
}

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const BODY_CRIES = ['HMMMLFEEE!', 'Hmmpf! Es ist dunkel!', 'Hier drin riecht es!', 'HOLT MICH RAUS!', 'Mmmmh! Mama!', 'Ich seh Licht... nein, doch nicht.'];
// keeps the victim stuck in the boss, legs kicking and arms flailing
function updateStuckBody(b, dt) {
  const S = b.stuckIn, host = S.host;
  S.t += dt;
  const part = S.where === 'mund' ? host.c.head : host.c.hips;
  if (!part || !host.c.root.parent) {
    b.override = null;
    b.stuckIn = null;
    return false;
  }
  part.updateWorldMatrix(true, false);
  const s = (0.6 * b.scale) / (host.scale || 1);
  const H = 1.85 * s;
  const vis = 1 - 0.32 * S.depth; // head and shoulders inside, arms still out
  let off;
  if (S.where === 'mund') {
    const hs = host.c.headSize || 0.34;
    off = new THREE.Vector3(0, -hs * 0.15, hs / 2 + H * vis);
    _e.set(-Math.PI / 2 + Math.sin(S.t * 3) * 0.08, 0, Math.sin(S.t * 2.3) * 0.1);
  } else {
    off = new THREE.Vector3(0, -0.05, -(0.15 + H * vis));
    _e.set(Math.PI / 2 - 0.15 + Math.sin(S.t * 3) * 0.08, 0, Math.sin(S.t * 2.3) * 0.1);
  }
  _l.compose(off, _q.setFromEuler(_e), _s.set(s, s, s));
  _m.multiplyMatrices(part.matrixWorld, _l);
  _m.decompose(b.c.root.position, b.c.root.quaternion, b.c.root.scale);
  b.vel.set(0, 0, 0);
  // wriggle!
  const p = resetPose(b.c.pose);
  const w = S.t * 15;
  p.lhx = Math.sin(w) * 0.9;
  p.rhx = -Math.sin(w) * 0.9;
  p.lkx = 0.7 + Math.cos(w) * 0.6;
  p.rkx = 0.7 - Math.cos(w) * 0.6;
  p.lsx = -1.0 + Math.sin(w * 1.3) * 1.2;
  p.rsx = -1.0 - Math.sin(w * 1.3) * 1.2;
  p.lsz = -0.6 + Math.cos(w * 0.9) * 0.5;
  p.rsz = 0.6 - Math.cos(w * 0.9) * 0.5;
  p.lex = -0.8 + Math.sin(w * 1.7) * 0.6;
  p.rex = -0.8 - Math.sin(w * 1.7) * 0.6;
  p.sz = Math.sin(w * 0.5) * 0.15;
  applyPose(b.c, dt, 22);
  S.cryT -= dt;
  if (S.cryT <= 0 && S.depth >= 1) {
    S.cryT = rand(2.5, 4.5);
    b.game.bubble(b, pick(BODY_CRIES));
    Audio.play('grunt', b.pos, (b.c.spec.voice || 1) * 1.5);
  }
  return true;
}
