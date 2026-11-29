// Grab someone by the collar: hold them up, punch them in the face, throw them like a bowling ball
import * as THREE from 'three';
import { rand, pick, chance, clamp } from './util.js';
import { Audio } from './audio.js';

export function grabTarget(player) {
  const g = player.game, eye = player.eyePos(), f = player.forward3();
  let best = null, bd = 1.7;
  for (const n of g.npcs) {
    if (n.qteLock || n.stuffAnim || n.grabbedBy || n.override) continue;
    const to = (n.koed || n.downT > 0 ? n.pos.clone().setY(n.pos.y + 0.3) : n.chestPos).sub(eye);
    const d = to.length();
    if (d > bd || to.normalize().dot(f) < 0.55) continue;
    // bosses only when they are dazed or down
    if (n.boss && !(n.stunT > 0 || n.koed || n.downT > 0)) continue;
    best = n;
    bd = d;
  }
  return best;
}

export function grab(player, n) {
  const g = player.game;
  player.grab = n;
  n.grabbedBy = player;
  n.grabT = 0;
  n.grabMax = n.koed ? 999 : n.boss ? 1.6 : n.stunT > 0 ? 4.5 : 3.2;
  n.attack = null;
  n.downT = 0;
  n.vel.set(0, 0, 0);
  if (n.held) n.drop();
  player.recoil.L = 1;
  Audio.play('grunt', null, 1.1);
  Audio.play('whoosh', null, 1.2);
  g.particles.text(n.headPos.add(new THREE.Vector3(0, 0.5, 0)), pick(['GEPACKT!', 'AM KRAGEN!', 'KOMM HER!', 'HAB DICH!']), '#ffd27a', 1.1);
  if (!n.koed) g.bubble(n, pick(['HEY! Lass los!', 'Mein Hemd!', 'Nicht am Kragen!', 'Ich kann nicht atmen!', 'Runter mit mir!']));
  g.comedy?.bonus('GEPACKT', 30, 4);
}

export function releaseGrab(player, mode = 'drop', power = 1) {
  const g = player.game, n = player.grab;
  if (!n) return;
  player.grab = null;
  n.grabbedBy = null;
  const f = player.forward3();
  f.y = 0;
  f.normalize();
  if (mode === 'drop') {
    n.vel.set(f.x * 1.5, 1, f.z * 1.5);
    n.onGround = false;
    return;
  }
  // throw / kick away
  const sp = (mode === 'kick' ? 11 : 15) * power * (player.rageT > 0 ? 1.35 : 1);
  if (!n.koed) n.knockDown({ dir: f, knock: 3, attacker: player });
  n.vel.set(f.x * sp, mode === 'kick' ? 2.5 : 4, f.z * sp);
  n.onGround = false;
  n.knockT = 0.9;
  n.tossSpin = rand(-8, 8);
  n.thrownT = 1.4;
  n.thrownBy = player;
  n.bowled = new Set([n]);
  n.lastHitBy = player;
  n.hp -= mode === 'kick' ? 10 : 6;
  if (n.hp <= 0 && !n.koed) n.knockOut({ dir: f, knock: 3, attacker: player });
  player.recoil.R = 1;
  player.trauma = Math.max(player.trauma, 0.3);
  g.hitstop = Math.max(g.hitstop || 0, 0.05);
  Audio.play('whoosh', null, 2.2);
  Audio.play(mode === 'kick' ? 'punch' : 'grunt', null, 1.4);
  Audio.play('scream', n.pos, (n.c.spec.voice || 1) * 1.3);
  g.particles.text(n.headPos.add(new THREE.Vector3(0, 0.5, 0)), mode === 'kick' ? pick(['WEGGETRETEN!', 'TSCHÜSS!', 'ABFLUG!']) : pick(['WURF!', 'MENSCHEN-BOWLING!', 'FLIEG!', 'LUFTPOST!']), '#7df3ff', 1.3);
  g.comedy?.bonus(mode === 'kick' ? 'TRITT WEG' : 'WURF', 60, 6);
  g.stats.thrown = (g.stats.thrown || 0) + 1;
}

// NPC side while dangling in the player's fist
export function updateGrabbed(n, dt, applyPose, resetPose) {
  const pl = n.grabbedBy, g = n.game;
  n.t += dt;
  n.grabT += dt;
  const f = pl.forward3();
  f.y = 0;
  f.normalize();
  const want = pl.pos.clone().addScaledVector(f, 0.85);
  want.y = pl.pos.y + (n.koed ? 0.55 : 0.32) + Math.sin(n.t * 9) * 0.02;
  n.pos.lerp(want, Math.min(1, dt * 18));
  g.world.resolveCircle(n.pos, n.radius * 0.8, n.pos.y, n.height * 0.8);
  n.yaw = Math.atan2(pl.pos.x - n.pos.x, pl.pos.z - n.pos.z);
  n.c.root.rotation.y = n.yaw;
  n.vel.set(0, 0, 0);
  const p = resetPose(n.c.pose);
  if (n.koed) {
    // limp rag
    p.sx = 0.35;
    p.nx = 0.9;
    p.lsx = 0.2;
    p.rsx = 0.2;
    p.lsz = -0.2;
    p.rsz = 0.2;
    p.lkx = 0.3;
    p.rkx = 0.5;
    p.bz = Math.sin(n.t * 2) * 0.1;
  } else {
    // kicking legs, flailing arms
    const w = n.t * 16;
    p.lhx = -0.4 + Math.sin(w) * 0.6;
    p.rhx = -0.4 - Math.sin(w) * 0.6;
    p.lkx = 0.6 + Math.cos(w) * 0.4;
    p.rkx = 0.6 - Math.cos(w) * 0.4;
    p.lsx = -1.4 + Math.sin(w * 1.3) * 0.5;
    p.rsx = -1.4 - Math.sin(w * 1.3) * 0.5;
    p.lex = -1.2;
    p.rex = -1.2;
    p.nx = -0.3;
    p.sz = Math.sin(w * 0.5) * 0.08;
    p.brow = 2;
    n.applyExpr?.('terror', dt, p);
    // wriggles free after a while
    if (n.grabT > n.grabMax) {
      pl.grab = null;
      n.grabbedBy = null;
      n.vel.set(-f.x * 2, 2, -f.z * 2);
      n.onGround = false;
      n.staggerT = 0.4;
      pl.vel.addScaledVector(f, -3);
      pl.trauma = Math.max(pl.trauma, 0.2);
      g.bubble(n, pick(['HA! Losgerissen!', 'Fass mich nicht an!', 'Jetzt bist DU dran!']));
      Audio.play('slap', n.pos, 0.8);
      n.provoke?.(pl);
    }
  }
  applyPose(n.c, dt, 18);
}

// thrown bodies bowl over whoever they hit
export function updateThrown(g, dt) {
  for (const n of g.npcs) {
    if (!(n.thrownT > 0)) continue;
    n.thrownT -= dt;
    const sp = Math.hypot(n.vel.x, n.vel.z);
    if (sp < 4) continue;
    for (const o of g.npcs) {
      if (n.bowled.has(o) || o.grabbedBy || o.qteLock || o.stuffAnim) continue;
      if (o.pos.distanceTo(n.pos) > o.radius + n.radius + 0.25 || Math.abs(o.pos.y - n.pos.y) > 1.2) continue;
      n.bowled.add(o);
      const dir = new THREE.Vector3(n.vel.x, 0, n.vel.z).normalize();
      if (!o.koed) {
        o.knockDown({ dir, knock: 2.5, attacker: n.thrownBy });
        o.provoke?.(n.thrownBy);
      }
      o.vel.addScaledVector(dir, sp * 0.6);
      o.vel.y = Math.max(o.vel.y, 3);
      o.hp -= 8;
      o.lastHitBy = n.thrownBy;
      if (o.hp <= 0 && !o.koed) o.knockOut({ dir, knock: 2, attacker: n.thrownBy });
      n.vel.multiplyScalar(0.75);
      Audio.play('bonk', o.pos, 1.3);
      Audio.play('thud', o.pos, 1);
      g.particles.ring?.(o.chestPos, 0.8, 0xffd27a);
      const strikes = n.bowled.size - 1;
      g.particles.text(o.headPos.add(new THREE.Vector3(0, 0.5, 0)), strikes >= 3 ? 'STRIKE!!!' : strikes === 2 ? 'DOPPEL-KEGEL!' : pick(['KEGEL!', 'BOWLING!', 'UMGEMÄHT!']), '#ffe14a', 1 + strikes * 0.2);
      g.comedy?.bonus(strikes >= 3 ? 'STRIKE' : 'KEGEL', 50 * strikes, 5 * strikes);
      if (strikes >= 3) {
        g.ach?.unlock('strike');
        g.crowdMoment?.('STRIKE!');
        Audio.play('crowd', null, 1.5);
      }
    }
  }
}
