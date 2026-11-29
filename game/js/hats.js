// Hats: knocked off by head hits, picked up, thrown like frisbees, put on other heads (or your own)
import * as THREE from 'three';
import { rand, pick, chance } from './util.js';
import { Audio } from './audio.js';
import { Item } from './items.js';

const HAT_NAMES = ['Hut', 'Mütze', 'Deckel', 'Kopfbedeckung'];

// turn a hat group that just flew off a head into a pickup item
export function spawnHatItem(game, hatG, wp, vel) {
  hatG.position.set(0, 0, 0);
  hatG.rotation.set(0, 0, 0);
  hatG.scale.setScalar(1);
  const def = {
    name: hatG.userData.name || pick(HAT_NAMES), hat: true, dmg: 2, throwDmg: 5, dur: 999, reach: 1.4, speed: 0.3, knock: 0.8,
    len: 0.22, r: 0.22, hitSfx: hatG.userData.bucket ? 'metal' : 'slap', debris: [0x444444], frisbee: true, bucket: !!hatG.userData.bucket, build: () => hatG,
  };
  const it = new Item('hut', def, {});
  it.uid = game.items.forceUid || ++game.items.uidSeq;
  it.pos.copy(wp);
  it.obj.rotation.order = 'YXZ';
  it.asleep = false;
  it.onGround = false;
  it.vel.copy(vel);
  it.angVel.set(rand(-3, 3), rand(-12, 12), rand(-3, 3));
  game.scene.add(it.obj);
  game.items.list.push(it);
  return it;
}

export function hatTarget(player) {
  const g = player.game, eye = player.eyePos(), f = player.forward3();
  let best = null, bd = 2;
  for (const n of g.npcs) {
    if (n.c.hat || n.severed?.head || n.grabbedBy || n.stuffAnim || n.qteLock) continue;
    const to = n.headPos.sub(eye);
    const d = to.length();
    if (d > bd || to.normalize().dot(f) < 0.6) continue;
    best = n;
    bd = d;
  }
  return best;
}

// place a hat item on an NPC's head
export function putHatOn(game, n, it, thrown = false) {
  const c = n.c;
  if (c.hat || !c.face) return false;
  if (it.holder?.isPlayer) it.holder.held = null;
  it.holder = null;
  it.flying = false;
  it.asleep = true;
  it.obj.parent && it.obj.parent.remove(it.obj);
  game.items.list.splice(game.items.list.indexOf(it), 1);
  const hatG = it.mesh;
  hatG.position.set(0, 0, 0);
  const holderG = new THREE.Group();
  holderG.add(hatG);
  const top = (c.headSize || 0.34) / 2;
  const bucket = it.def.bucket;
  const overEyes = bucket || chance(0.3);
  holderG.position.y = bucket ? top - 0.18 : overEyes ? top - 0.06 : top + 0.04;
  holderG.rotation.set(overEyes && !bucket ? 0.35 : 0, rand(-0.2, 0.2), rand(-0.1, 0.1));
  holderG.userData.name = it.def.name;
  holderG.userData.bucket = bucket;
  c.face.add(holderG);
  c.hat = holderG;
  game.onHatOn?.(n, it, holderG);
  const head = n.headPos.add(new THREE.Vector3(0, 0.6, 0));
  Audio.play(bucket ? 'metal' : 'pickup', n.pos, 1.2);
  Audio.play('boing', n.pos, 1);
  if (overEyes) {
    // can't see a thing: stumble around and hit whoever is closest
    n.blindT = bucket ? 7 : 4;
    n.stunT = Math.max(n.stunT, 0.6);
    n.setExpr?.('surprised', 1);
    game.bubble(n, bucket ? pick(['WER HAT DAS LICHT AUSGEMACHT?!', 'ICH SEH NIX!', 'Hallo? HALLO?!', 'Es hallt hier drin!']) : pick(['Ich seh nichts!', 'Wo bin ich?', 'Wer war das?!']));
    game.particles.text(head, bucket ? pick(['EIMERKOPF!', 'BLECHBIRNE!', 'DONG!']) : pick(['ÜBER DIE AUGEN!', 'BLIND!', 'MÜTZE AUF!']), '#ffe14a', 1.3);
    game.comedy?.bonus(bucket ? 'EIMERKOPF' : 'BLINDE KUH', bucket ? 90 : 60, 8);
    if (bucket) game.ach?.unlock('eimerkopf');
  } else {
    // style! they love it (for a moment)
    n.admireT = 3;
    n.attack = null;
    n.gesture?.('pump', 2);
    game.bubble(n, pick(['Oh! Steht mir das?', 'Danke! Sehr schick!', 'Endlich mal Stil hier!', 'Ich fühl mich wie neu!']));
    game.particles.text(head, pick(['MODEBERATER!', 'SCHICK!', 'STEHT IHM!', 'TRENDSETTER!']), '#7df3ff', 1.2);
    game.particles.spawn(head, { count: 14, colors: [0xffd23b, 0xffffff, 0x7df3ff], speed: 1.8, up: 1, size: 0.03, life: 1, glow: true, gravity: 0 });
    game.comedy?.bonus('MODEBERATER', 50, 5);
  }
  if (thrown) {
    game.particles.text(head.clone().add(new THREE.Vector3(0, 0.35, 0)), 'TREFFER AUF DEN KOPF!', '#ffd27a', 1.1);
    game.comedy?.bonus('HUTWURF', 80, 8);
    game.ach?.unlock('hutwurf');
  }
  game.stats.hats = (game.stats.hats || 0) + 1;
  if (game.stats.hats >= 4) game.ach?.unlock('hutmacher');
  return true;
}

// the player puts it on: worn hat = more style; flies off when you get clobbered
export function wearHat(player, it) {
  const g = player.game;
  player.held = null;
  g.items.remove(it);
  player.hatItem = it;
  player.hatName = it.def.name;
  Audio.play('pickup', null, 1.3);
  g.hud.toast(`Du trägst jetzt: ${it.def.name} (+ Stil)`);
  g.comedy?.bonus('SCHICK GEMACHT', 30, 3);
  const el = document.getElementById('hatIcon');
  if (el) {
    el.textContent = '🎩 ' + it.def.name;
    el.style.display = 'block';
  }
}
export function loseHat(player, dir) {
  const g = player.game, it = player.hatItem;
  if (!it) return;
  player.hatItem = null;
  player.hatName = null;
  const wp = player.eyePos().add(new THREE.Vector3(0, 0.2, 0));
  it.dead = false;
  it.holder = null;
  it.obj.position.copy(wp);
  g.scene.add(it.obj);
  g.items.list.push(it);
  it.asleep = false;
  it.onGround = false;
  it.vel.copy(dir || new THREE.Vector3()).multiplyScalar(2).add(new THREE.Vector3(rand(-1, 1), 4, rand(-1, 1)));
  it.angVel.set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
  g.hud.toast('Dein Hut ist weg!');
  const el = document.getElementById('hatIcon');
  if (el) el.style.display = 'none';
}

// thrown hats land on heads they hit
export function updateFlyingHats(game) {
  for (const it of game.items.list.slice()) {
    if (!it.flying || !it.def.hat) continue;
    for (const n of game.npcs) {
      if (n.c.hat || n.koed || n.severed?.head || it.thrownBy === n) continue;
      if (it.pos.distanceTo(n.headPos) < 0.42) {
        putHatOn(game, n, it, true);
        break;
      }
    }
  }
}

// blind or admiring NPCs
export function hatBehaviour(n, p, dt) {
  if (n.admireT > 0) {
    n.admireT -= dt;
    n.attack = null;
    n.desired.multiplyScalar(0.2);
  }
  if (n.blindT > 0) {
    n.blindT -= dt;
    n.attack = null;
    // arms out, groping around, walking in random directions
    p.lsx = -1.5 + Math.sin(n.t * 4) * 0.2;
    p.rsx = -1.5 - Math.sin(n.t * 4) * 0.2;
    p.lex = -0.1;
    p.rex = -0.1;
    p.nz = Math.sin(n.t * 2) * 0.25;
    const a = n.t * 0.9 + n.id;
    n.desired.set(Math.cos(a) * 1.2, 0, Math.sin(a * 1.3) * 1.2);
    n.yaw = Math.atan2(n.desired.x, n.desired.z);
    // swing blindly at whoever bumps into them
    n.blindSwingT = (n.blindSwingT || 0) - dt;
    if (n.blindSwingT <= 0) {
      n.blindSwingT = rand(1, 2);
      const g = n.game;
      for (const o of g.npcs) {
        if (o === n || o.koed || o.pos.distanceTo(n.pos) > 1.4) continue;
        g.hit(o, { dmg: 8, dir: o.pos.clone().sub(n.pos).setY(0).normalize(), knock: 2, attacker: n, point: o.chestPos });
        o.provoke?.(n);
        g.particles.text(o.headPos.add(new THREE.Vector3(0, 0.4, 0)), pick(['FALSCHER!', 'UPS!', 'DAS WAR ICH NICHT!']), '#ffffff', 0.9);
        break;
      }
    }
    if (n.blindT <= 0 && n.c.hat?.userData.bucket && chance(0.6)) n.knockHatOff?.(n.forward());
  }
}
