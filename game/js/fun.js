// Big silly set pieces: chandelier crash, barrel bowling, human cannonball, rodeo, domino slaps,
// balloon deflation, pancake flattening, grandpa, karaoke and the boss on the bar.
import * as THREE from 'three';
import { rand, pick, chance, clamp } from './util.js';
import { Audio } from './audio.js';
import { NPC } from './npc.js';
import { applyPose, resetPose } from './character.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ================= level setup =================
export function funSetupLevel(g) {
  g.fun = { chandeliers: [], barrels: [], opa: null, opaDone: false };
  const W = g.world, b = W.bounds;
  // a chandelier in every room with a proper ceiling
  if (!['bucht', 'neonclub', 'supermarkt', 'wrestling', 'piratensturm', 'buero'].includes(g.mapDef.id)) {
    const h = W.ceilingY || 4;
    for (let k = 0, made = 0; k < 60 && made < 2; k++) {
      const x = rand(b.minX + 3, b.maxX - 3), z = rand(b.minZ + 3, b.maxZ - 3);
      if (W.pointInSolid(x, h - 1.2, z, 0.8) || W.pointInSolid(x, 1, z, 0.6)) continue;
      if (g.fun.chandeliers.some((c) => Math.hypot(c.x - x, c.z - z) < 6)) continue;
      g.fun.chandeliers.push(buildChandelier(g, x, z, h));
      made++;
    }
  }
  // two rollable beer barrels
  const spot = () => {
    for (let i = 0; i < 40; i++) {
      const x = rand(b.minX + 1.5, b.maxX - 1.5), z = rand(b.minZ + 1.5, b.maxZ - 1.5);
      const [ci, cj] = W.cellOf(x, z);
      if (W.walkable(ci, cj)) return [x, z];
    }
    return null;
  };
  for (let i = 0; i < 2; i++) {
    const s = spot();
    if (s) g.items.spawn('fass', s[0], 0, s[1]);
  }
  // grandpa: harmless-looking regular, secretly the toughest guy in the room
  const s = spot();
  if (s) {
    const opa = new NPC(g, {
      x: s[0], z: s[1], name: 'Opa Gustl', idle: 'drink', temper: 'neutral', hp: 230, dmg: 23, speed: 2.4, skill: 0.95, voice: 0.7, weapon: 'krueckstock',
      look: { skin: '#f1c9a5', hair: '#e8e8e8', hairStyle: 'bald', beard: 'long', glasses: 'glasses', build: 'thin', scale: 0.88, shirt: '#7a6a50', pants: '#4a4038', outfit: ['vest'], vestColor: '#3a3a3a' },
      lines: {
        aggro: ['Ich war schon in Kneipenschlägereien, da warst du noch Quark im Schaufenster!', 'Komm her, Bürschchen!', 'Früher hatten wir keine Fäuste! Nur Ellbogen!', 'Meine Hüfte ist aus Titan!'],
        hurt: ['Das spür ich nicht mal!', 'Ha! Kitzelt!', 'Mein Rücken... egal!'],
        taunt: ['Zu langsam!', 'Ich hab Socken, die härter zuschlagen!'],
      },
    });
    g.npcs.push(opa);
    g.fun.opa = opa;
  }
}

function buildChandelier(g, x, z, h) {
  const grp = new THREE.Group();
  const y = h - 1.25;
  grp.position.set(x, y, z);
  const gold = new THREE.MeshStandardMaterial({ color: 0xc8a040, metalness: 0.8, roughness: 0.3 });
  const chain = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.2, 0.04), gold);
  chain.position.y = 0.6;
  grp.add(chain);
  const hub = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.18), gold);
  grp.add(hub);
  const flameM = new THREE.MeshBasicMaterial({ color: 0xffd080 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.04), gold);
    arm.position.set(Math.cos(a) * 0.3, -0.05, Math.sin(a) * 0.3);
    arm.rotation.y = -a;
    grp.add(arm);
    const cup = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.08), gold);
    cup.position.set(Math.cos(a) * 0.6, -0.02, Math.sin(a) * 0.6);
    const candle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.045), new THREE.MeshStandardMaterial({ color: 0xf4ecd8 }));
    candle.position.set(Math.cos(a) * 0.6, 0.08, Math.sin(a) * 0.6);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 6), flameM);
    flame.position.set(Math.cos(a) * 0.6, 0.19, Math.sin(a) * 0.6);
    grp.add(cup, candle, flame);
  }
  // hanging crystals
  const crystal = new THREE.MeshStandardMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.75, roughness: 0.05, metalness: 0.1, emissive: 0x334455 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.04), crystal);
    c.position.set(Math.cos(a) * 0.45, -0.18, Math.sin(a) * 0.45);
    grp.add(c);
  }
  grp.traverse((o) => o.isMesh && (o.castShadow = true));
  const light = new THREE.PointLight(0xffc880, 4, 9, 1.7);
  light.position.y = -0.1;
  grp.add(light);
  g.world.addMesh(grp);
  return { grp, light, x, z, y, falling: false, down: false, vy: 0, swing: 0, sv: 0 };
}

// ================= per frame =================
export function funUpdate(g, dt) {
  const F = g.fun;
  if (!F) return;
  updateChandeliers(g, dt);
  updateBarrels(g, dt);
  updateRodeo(g, dt);
  if (g.remote) updateRodeo(g, dt, g.remote);
  // stuffed NPCs slowly blow up like balloons
  for (const n of g.npcs) {
    if (n.crippled && !n.koed && !n.balloonT) n.inflate = Math.min(0.55, (n.inflate || 0) + dt * 0.022);
  }
  if (F.opa && !F.opaDone && F.opa.koed) {
    F.opaDone = true;
    g.ach?.unlock('opa');
    g.hud.banner('OPA IST IN RENTE!', '#e8e8e8', 1.8);
    g.comedy?.bonus('OPA BESIEGT', 300, 25);
  }
  // boss on the bar
  for (const n of g.npcs) if (n.tresen) updateTresenBoss(g, n, dt);
}

// ================= chandelier =================
function updateChandeliers(g, dt) {
  for (const c of g.fun.chandeliers) {
    if (c.down) continue;
    if (!c.falling) {
      c.sv += (-12 * c.swing - 1 * c.sv) * dt;
      c.swing += c.sv * dt;
      c.grp.rotation.z = c.swing;
      // hit by something flying? the chain snaps
      for (const it of g.items.list) {
        if (!it.flying) continue;
        if (Math.hypot(it.pos.x - c.x, it.pos.z - c.z) < 0.85 && it.pos.y > c.y - 0.5 && it.pos.y < c.y + 1.3) {
          c.hits = (c.hits || 0) + 1;
          c.sv += 3;
          Audio.play('metal', it.pos, 1.2);
          if (c.hits >= (it.def.heavy ? 1 : 2)) dropChandelier(g, c, it.thrownBy);
          it.vel.multiplyScalar(-0.3);
          break;
        }
      }
      continue;
    }
    c.vy -= g.gravity * dt;
    c.grp.position.y += c.vy * dt;
    c.grp.rotation.z += dt * 2;
    if (c.grp.position.y <= 0.32) crashChandelier(g, c);
  }
}
function dropChandelier(g, c, by) {
  c.falling = true;
  c.by = by;
  Audio.play('twang', V(c.x, c.y + 1, c.z), 1.5);
  g.particles.text(V(c.x, c.y + 0.8, c.z), 'KNACK!', '#ffffff', 1);
  g.slowmo?.(0.35, 0.5);
}
function crashChandelier(g, c) {
  c.down = true;
  c.grp.position.y = 0.3;
  c.grp.rotation.set(0.4, c.grp.rotation.y, 0.3);
  c.light.intensity = 0.6;
  const p = V(c.x, 0.4, c.z);
  Audio.play('glass', p, 2.2);
  Audio.play('metal', p, 1.6);
  Audio.play('thud', p, 1.8);
  g.particles.spawn(p, { count: 80, colors: [0xffffff, 0xdff4ff, 0xffd080, 0xc8a040], speed: 6, up: 3, size: 0.04, sizeVar: 0.8, life: 2.4, glow: true, bounce: 0.3 });
  g.shockwave?.(p, 3.2, null);
  g.shakeAt?.(p, 0.6);
  g.particles.text(p.clone().setY(2.2), 'KRONLEUCHTER!!', '#ffd23b', 1.7);
  let n = 0;
  for (const o of g.npcs) {
    if (o.koed || o.grabbedBy) continue;
    if (Math.hypot(o.pos.x - c.x, o.pos.z - c.z) > 1.9) continue;
    n++;
    o.hp -= 45;
    o.lastHitBy = c.by || g.player;
    flatten(g, o, 3.2);
    if (o.hp <= 0) o.knockOut({ dir: V(0, 0, 1), knock: 0.2, attacker: c.by || g.player });
  }
  if (Math.hypot(g.player.pos.x - c.x, g.player.pos.z - c.z) < 1.2) g.player.receiveHit?.({ dmg: 20, dir: V(0, 0, 1), knock: 1, attacker: null, point: g.player.eyePos() });
  g.comedy?.bonus('KRONLEUCHTER', 150 + n * 80, 15 + n * 5);
  if (n >= 2) g.ach?.unlock('kronleuchter');
  g.crowdMoment?.(pick(['OHHHH!', '10!', 'WOW']));
}

// ================= pancake =================
export function flatten(g, n, dur = 3) {
  if (n.flatT > 0) return;
  n.flatT = dur;
  n.stunT = Math.max(n.stunT, dur);
  n.attack = null;
  Audio.play('honk', n.pos, 0.8);
  Audio.play('slap', n.pos, 1.3);
  g.particles.text(n.headPos.add(V(0, -0.6, 0)), pick(['PFANNKUCHEN!', 'PLATT!', 'FLUNDER!', 'BIERDECKEL!']), '#ffe14a', 1.3);
  g.comedy?.bonus('PLATTGEMACHT', 80, 8);
  g.ach?.unlock('pfannkuchen');
}

// ================= barrel bowling =================
export function kickBarrels(player) {
  const g = player.game, f = player.forward3();
  f.y = 0;
  f.normalize();
  for (const it of g.items.list) {
    if ((it.id !== 'fass' && it.id !== 'wagen') || it.holder || it.rolling || it.dead) continue;
    const to = it.pos.clone().sub(player.pos).setY(0);
    const d = to.length();
    if (d > 1.7 || to.normalize().dot(f) < 0.3) continue;
    it.rolling = { dir: f.clone(), sp: it.id === 'wagen' ? 12 : 10, roll: 0, t: 0, hit: new Set(), heading: Math.atan2(f.x, f.z), cart: it.id === 'wagen' };
    it.asleep = true;
    it.flying = false;
    it.pos.y = 0.27;
    Audio.play('wood', it.pos, 1.3);
    Audio.play('whoosh', it.pos, 1);
    g.particles.text(it.pos.clone().setY(1.2), pick(['ROLL!', 'FASS AB!', 'BAHN FREI!']), '#ffd27a', 1);
    return true;
  }
  return false;
}
function updateBarrels(g, dt) {
  for (const it of g.items.list.slice()) {
    const r = it.rolling;
    if (!r || it.dead) continue;
    if (it.holder) {
      it.rolling = null;
      continue;
    }
    r.t += dt;
    r.sp *= Math.exp(-0.35 * dt);
    it.pos.addScaledVector(r.dir, r.sp * dt);
    it.obj.rotation.order = 'YXZ';
    if (r.cart) {
      it.pos.y = it.def.len / 2;
      it.mesh.position.y = -it.def.len / 2;
      it.obj.rotation.set(0, r.heading, 0);
    } else {
      it.pos.y = 0.27;
      r.roll += (r.sp / 0.27) * dt;
      it.obj.rotation.set(r.roll, r.heading, Math.PI / 2);
    }
    if (Math.random() < dt * 8) g.particles.spawn(it.pos.clone().setY(0.05), { count: 2, color: 0xb8a68a, speed: 0.6, size: 0.05, life: 0.4 });
    // bowl over everyone in the lane
    for (const n of g.npcs) {
      if (r.hit.has(n) || n.grabbedBy || n.stuffAnim) continue;
      if (Math.hypot(n.pos.x - it.pos.x, n.pos.z - it.pos.z) > n.radius + 0.35 || n.pos.y > 0.8) continue;
      r.hit.add(n);
      if (!n.koed) n.knockDown({ dir: r.dir, knock: 2, attacker: g.player });
      n.vel.addScaledVector(r.dir, r.sp * 0.5);
      n.vel.y = 4;
      n.tossSpin = rand(-8, 8);
      n.hp -= 14;
      n.lastHitBy = g.player;
      if (n.hp <= 0 && !n.koed) n.knockOut({ dir: r.dir, knock: 1, attacker: g.player });
      Audio.play('bonk', n.pos, 1.3);
      const k = r.hit.size;
      g.particles.text(n.headPos.add(V(0, 0.5, 0)), k >= 3 ? 'STRIKE!!!' : k === 2 ? 'DOPPEL-KEGEL!' : 'KEGEL!', '#ffe14a', 1 + k * 0.15);
      g.comedy?.bonus(k >= 3 ? 'FASS-STRIKE' : 'FASS-KEGEL', 60 * k, 6 * k);
      if (k >= 3) g.ach?.unlock('fassbowling');
    }
    const wall = g.world.pointInSolid(it.pos.x + r.dir.x * 0.3, 0.3, it.pos.z + r.dir.z * 0.3, 0.05);
    if (wall || r.sp < 1 || r.t > 5) {
      it.rolling = null;
      if (wall && r.sp > 4) g.items.breakItem(it, r.dir);
      else {
        it.asleep = false;
        it.onGround = false;
      }
    }
  }
}

// ================= human cannonball =================
export function nearCannon(player) {
  const C = player.game.world.cannons;
  if (!C) return null;
  let best = null, bd = 2.6;
  for (const c of C) {
    const d = c.pos.distanceTo(player.pos.clone().setY(c.pos.y));
    if (d < bd) {
      best = c;
      bd = d;
    }
  }
  return best;
}
export function loadCannon(player, cannon) {
  const g = player.game, n = player.grab;
  if (!n || cannon.busy) return;
  player.grab = null;
  n.grabbedBy = null;
  cannon.busy = true;
  n.attack = null;
  let t = 0;
  const yaw = Math.atan2(cannon.dir.x, cannon.dir.z);
  Audio.play('slap', cannon.pos, 1);
  g.bubble(n, pick(['NICHT DIE KANONE!', 'Ich hab Höhenangst!', 'Das ist gegen die Genfer Konvention!', 'MAMAAA!']));
  g.particles.text(cannon.pos.clone().add(V(0, 0.8, 0)), 'GELADEN!', '#ffd27a', 1.1);
  n.override = (dt) => {
    t += dt;
    // stuffed head-first into the barrel, legs kicking out the back
    n.pos.copy(cannon.pos).addScaledVector(cannon.dir, -0.15);
    n.c.root.rotation.set(0, 0, 0);
    n.c.root.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, yaw, 0, 'YXZ'));
    n.c.root.scale.setScalar(n.scale * 0.6);
    const p = resetPose(n.c.pose);
    p.lhx = Math.sin(t * 18) * 0.8;
    p.rhx = -Math.sin(t * 18) * 0.8;
    p.lkx = 0.6 + Math.cos(t * 18) * 0.4;
    p.rkx = 0.6 - Math.cos(t * 18) * 0.4;
    applyPose(n.c, dt, 20);
    if (Math.random() < dt * 30) g.particles.spawn(cannon.pos.clone().addScaledVector(cannon.dir, -0.6).add(V(0, 0.15, 0)), { count: 2, colors: [0xffd23b, 0xff7a3b], speed: 1.2, size: 0.025, life: 0.3, glow: true });
    if (t > 1.3) fireCannon(g, n, cannon);
    return true;
  };
  Audio.play('spark', cannon.pos, 1.2);
}
function fireCannon(g, n, cannon) {
  n.override = null;
  cannon.busy = false;
  n.c.root.quaternion.identity();
  n.c.root.scale.setScalar(n.scale);
  n.yaw = Math.atan2(cannon.dir.x, cannon.dir.z);
  n.pos.copy(cannon.pos).addScaledVector(cannon.dir, 0.8);
  if (!n.koed) n.knockDown({ dir: cannon.dir, knock: 4, attacker: g.player });
  n.vel.copy(cannon.dir).multiplyScalar(22).add(V(0, 5.5, 0));
  n.onGround = false;
  n.knockT = 1.5;
  n.thrownT = 2.5;
  n.thrownBy = g.player;
  n.bowled = new Set([n]);
  n.tossSpin = rand(-10, 10);
  n.hp -= 30;
  n.lastHitBy = g.player;
  const m = cannon.pos.clone().addScaledVector(cannon.dir, 0.7);
  Audio.play('thud', m, 2.5);
  Audio.play('crack', m, 1.8);
  Audio.play('scream', n.pos, (n.c.spec.voice || 1) * 1.5);
  g.particles.spawn(m, { count: 50, colors: [0xdddddd, 0xaaaaaa, 0x777777], speed: 4, up: 1, size: 0.25, sizeVar: 0.7, life: 1.6, dir: cannon.dir, spread: 0.5, gravity: -0.4 });
  g.particles.spawn(m, { count: 25, colors: [0xffd23b, 0xff7a3b], speed: 6, size: 0.05, life: 0.5, glow: true, dir: cannon.dir, spread: 0.4 });
  g.shakeAt?.(m, 0.5);
  g.particles.text(m.clone().add(V(0, 1, 0)), pick(['KANONENFUTTER!', 'BUMM!!', 'MENSCHLICHE KANONENKUGEL!']), '#ff7a3b', 1.6);
  g.comedy?.bonus('KANONENKUGEL', 200, 20);
  g.ach?.unlock('kanone');
  g.crowdMoment?.('10!');
}

// ================= rodeo =================
function updateRodeo(g, dt, p = g.player) {
  if (!p || p.koed) return;
  if (!p.rodeo) {
    if (p.onGround || p.vel.y > 0 || p.qte || p.stuffSeq || p.grab) return;
    for (const n of g.npcs) {
      if (n.koed || n.boss || n.grabbedBy || n.override || n.stuffAnim || n.downT > 0) continue;
      const back = n.pos.y + n.height * (n.crippled?.po ? 0.5 : 0.62);
      if (Math.hypot(p.pos.x - n.pos.x, p.pos.z - n.pos.z) > 0.6) continue;
      if (p.pos.y < back - 0.35 || p.pos.y > back + 0.7) continue;
      startRodeo(g, p, n);
      break;
    }
    return;
  }
  const R = p.rodeo, n = R.npc;
  R.t += dt;
  if (n.koed || n.grabbedBy || !g.npcs.includes(n)) return endRodeo(g, false, p);
  const back = n.pos.y + n.height * (n.crippled?.po ? 0.5 : 0.62);
  p.pos.set(n.pos.x, back, n.pos.z);
  p.vel.set(0, 0, 0);
  p.onGround = true;
  p.trauma = Math.max(p.trauma, 0.15 + Math.abs(Math.sin(R.t * 9)) * 0.1);
  const sec = Math.floor(R.t);
  if (sec !== R.sec && sec > 0) {
    R.sec = sec;
    g.particles.text(n.headPos.add(V(0, 0.9, 0)), sec >= 8 ? '8 SEKUNDEN! YEEHAW!' : sec + '!', sec >= 8 ? '#ffd23b' : '#ffffff', sec >= 8 ? 1.6 : 1);
    Audio.play('ding', null, 1 + sec * 0.1);
  }
  if (R.t >= 8) {
    g.ach?.unlock('rodeo');
    g.comedy?.bonus('RODEO-KÖNIG', 300, 25);
    endRodeo(g, true, p);
  }
}
function startRodeo(g, p, n) {
  p.rodeo = { npc: n, t: 0, sec: 0 };
  n.stunT = 0;
  n.staggerT = 0;
  n.attack = null;
  let dirT = 0, dir = rand(0, 6.28);
  n.aiOverride = (dt, pose) => {
    dirT -= dt;
    if (dirT <= 0) {
      dirT = rand(0.4, 0.9);
      dir += rand(-2, 2);
      if (chance(0.5) && n.onGround) n.vel.y = 3.2; // buck!
    }
    const sp = 6.2;
    n.desired.set(Math.sin(dir) * sp, 0, Math.cos(dir) * sp);
    n.yaw = dir;
    pose.sx = 1.0;
    pose.nx = -0.6;
    pose.lsx = -2.6 + Math.sin(n.t * 20) * 0.5;
    pose.rsx = -2.6 - Math.sin(n.t * 20) * 0.5;
    pose.lkx = pose.rkx = 0.4;
    pose.brow = 2;
    // everyone in the way gets mowed down
    n.thrownT = 0.3;
    n.thrownBy = p;
    if (!n.bowled || Math.random() < dt) n.bowled = new Set([n]);
    if (Math.random() < dt * 0.7) g.bubble(n, pick(['RUNTER VON MIR!', 'ICH BIN KEIN PFERD!', 'HÜÜÜ- NEIN!', 'MEIN RÜCKEN!']));
    return sp;
  };
  Audio.play('whistle_up', n.pos, 1);
  g.particles.text(n.headPos.add(V(0, 0.8, 0)), pick(['RODEO!', 'YEEHAW!', 'HÜH!']), '#ffd27a', 1.4);
  if (p === g.player) g.hud.toast?.('RODEO! Leertaste = abspringen');
  g.comedy?.bonus('AUFGESATTELT', 60, 6);
}
export function endRodeo(g, collapse, p = g.player) {
  const R = p.rodeo;
  if (!R) return;
  p.rodeo = null;
  const n = R.npc;
  n.aiOverride = null;
  n.thrownT = 0;
  p.vel.set(rand(-2, 2), 6, rand(-2, 2));
  p.onGround = false;
  if (collapse && !n.koed) {
    n.knockDown({ dir: n.forward(), knock: 1, attacker: p });
    n.downT = 3.5;
    g.bubble(n, 'Nie... wieder... Pony...');
  }
}

// ================= domino slap =================
function chainSlap(g, from, dir, atk, count, hitSet) {
  if (count > 5) return;
  let best = null, bd = 2.8;
  for (const o of g.npcs) {
    if (hitSet.has(o) || o.koed || o.grabbedBy) continue;
    const to = o.pos.clone().sub(from.pos).setY(0);
    const d = to.length();
    if (d > bd || to.normalize().dot(dir) < -0.2) continue;
    best = o;
    bd = d;
  }
  if (!best) return;
  hitSet.add(best);
  const d2 = best.pos.clone().sub(from.pos).setY(0).normalize();
  setTimeout(() => {
    if (g.state !== 'play' || best.koed) return;
    g.hit(best, { dmg: 9, dir: d2, knock: 2, slap: true, chain: count, attacker: atk, head: true, point: best.headPos });
    g.particles.text(best.headPos.add(V(0, 0.65, 0)), `DOMINO x${count + 1}!`, '#ff8ab0', 1 + count * 0.12);
    Audio.play('slap', best.pos, 1 + count * 0.15);
    g.comedy?.bonus('DOMINO-SCHELLE', 40 * (count + 1), 4);
    if (count + 1 >= 4) g.ach?.unlock('domino');
    chainSlap(g, best, d2, atk, count + 1, hitSet);
  }, 150);
}

// ================= balloon =================
function balloon(g, n) {
  n.balloonT = 2.8;
  n.attack = null;
  let dir = V(rand(-1, 1), rand(0.3, 1), rand(-1, 1)).normalize(), turnT = 0, spin = 0;
  g.particles.text(n.headPos.add(V(0, 0.6, 0)), pick(['PFFFFFFT!', 'LUFT RAUS!', 'FFFFFFFFFF!']), '#ffffff', 1.4);
  g.comedy?.bonus('LUFTBALLON', 150, 15);
  g.ach?.unlock('ballon');
  n.override = (dt) => {
    n.balloonT -= dt;
    turnT -= dt;
    if (turnT <= 0) {
      turnT = rand(0.15, 0.35);
      dir.add(V(rand(-1.2, 1.2), rand(-0.8, 0.8), rand(-1.2, 1.2))).normalize();
      Audio.play('whistle_down', n.pos, 0.6);
    }
    const sp = 9 * (0.4 + n.balloonT / 2.8);
    n.pos.addScaledVector(dir, sp * dt);
    const B = g.world.bounds, ceil = (g.world.ceilingY || 5) - 1;
    if (n.pos.x < B.minX + 0.5 || n.pos.x > B.maxX - 0.5) dir.x *= -1;
    if (n.pos.z < B.minZ + 0.5 || n.pos.z > B.maxZ - 0.5) dir.z *= -1;
    if (n.pos.y < 0.3 || n.pos.y > ceil) dir.y *= -1;
    n.pos.x = clamp(n.pos.x, B.minX + 0.5, B.maxX - 0.5);
    n.pos.z = clamp(n.pos.z, B.minZ + 0.5, B.maxZ - 0.5);
    n.pos.y = clamp(n.pos.y, 0.3, ceil);
    spin += dt * 14;
    n.c.root.rotation.set(Math.sin(spin) * 0.8, spin, Math.cos(spin * 0.7) * 0.6);
    n.inflate = Math.max(0, (n.inflate || 0) - dt * 0.2);
    if (Math.random() < dt * 25) g.particles.spawn(n.pos.clone().add(V(0, 0.8, 0)), { count: 1, color: 0xffffff, speed: 0.5, size: 0.08, life: 0.5, gravity: 0 });
    const p = resetPose(n.c.pose);
    p.lsx = p.rsx = -3;
    p.lhx = Math.sin(spin * 2) * 0.6;
    p.rhx = -p.lhx;
    applyPose(n.c, dt, 20);
    if (n.balloonT <= 0) {
      n.override = null;
      n.balloonT = 0;
      n.inflate = 0;
      n.c.root.rotation.set(0, n.yaw, 0);
      n.vel.set(0, -2, 0);
      n.onGround = false;
      n.hp = 0;
      n.knockOut({ dir: V(0, 0, 1), knock: 0.5, attacker: g.player });
      Audio.play('thud', n.pos, 1.4);
    }
    return true;
  };
}

// ================= karaoke =================
export function karaoke(player) {
  const g = player.game, A = Audio;
  const pos = player.pos.clone();
  g.particles.text(player.eyePos().add(player.forward3().multiplyScalar(1.5)), pick(['♪ LAAAAA ♪', '♪ ICH WAR NOCH NIEMALS... ♪', '♪ HEY BAAABY ♪']), '#ff8ab0', 1.4);
  if (A.ctx) {
    const t0 = A.ctx.currentTime;
    const o = A.ctx.createOscillator(), gn = A.ctx.createGain(), vib = A.ctx.createOscillator(), vg = A.ctx.createGain();
    o.type = 'sawtooth';
    vib.frequency.value = 7;
    vg.gain.value = 18;
    vib.connect(vg).connect(o.frequency);
    for (let i = 0; i < 14; i++) o.frequency.setValueAtTime(rand(220, 720) * (chance(0.3) ? 1.06 : 1), t0 + i * 0.17);
    gn.gain.setValueAtTime(0, t0);
    gn.gain.linearRampToValueAtTime(0.18, t0 + 0.05);
    gn.gain.setValueAtTime(0.18, t0 + 2.3);
    gn.gain.linearRampToValueAtTime(0, t0 + 2.5);
    o.connect(gn).connect(A.sfx);
    o.start(t0);
    vib.start(t0);
    o.stop(t0 + 2.55);
    vib.stop(t0 + 2.55);
  }
  for (let i = 0; i < 10; i++)
    setTimeout(() => g.state === 'play' && g.particles.text(player.eyePos().add(V(rand(-1.2, 1.2), rand(0, 0.8), rand(-1.2, 1.2))), pick(['♪', '♫', '♬']), pick(['#ff8ab0', '#7df3ff', '#ffe14a']), 1), i * 230);
  let n = 0;
  for (const o of g.npcs) {
    if (o.koed || o.pos.distanceTo(pos) > 7) continue;
    n++;
    o.stunT = Math.max(o.stunT, 2.8);
    o.attack = null;
    o.gesture?.('clutch', 2.6);
    if (chance(0.5)) setTimeout(() => g.bubble(o, pick(['MEINE OHREN!', 'AUFHÖREN!!', 'Das ist Folter!', 'Bitte nicht der Refrain!'])), rand(200, 1200));
  }
  // glasses burst one after another
  const glass = g.items.list.filter((it) => !it.holder && it.def.breakSfx === 'glass' && it.pos.distanceTo(pos) < 7);
  glass.slice(0, 8).forEach((it, i) => setTimeout(() => !it.dead && g.items.breakItem(it), 300 + i * 220));
  g.comedy?.bonus('KARAOKE-TERROR', 40 + n * 25, 4 + n * 2);
  if (glass.length >= 3) g.ach?.unlock('karaoke');
}

// ================= boss on the bar =================
function startTresen(g, n) {
  const W = g.world;
  let best = null, bd = 99;
  for (let a = 0; a < 24; a++) {
    for (const r of [1.6, 2.6, 3.6, 5]) {
      const x = n.pos.x + Math.cos((a / 24) * Math.PI * 2) * r, z = n.pos.z + Math.sin((a / 24) * Math.PI * 2) * r;
      const h = W.groundHeight(x, z, 0.35, 2);
      if (h < 0.6 || h > 1.4) continue;
      if (W.pointInSolid(x, h + 1, z, 0.35)) continue;
      if (r < bd) {
        best = V(x, h, z);
        bd = r;
      }
    }
  }
  if (!best) return false;
  n.tresen = { target: best, hits: 0, throwT: 1.2, t: 0, landed: false };
  // leap up in an arc
  const d = best.clone().sub(n.pos).setY(0), vy = 7.5, tf = (vy + Math.sqrt(Math.max(0, vy * vy - 2 * g.gravity * best.y))) / g.gravity;
  n.vel.set(d.x / tf, vy, d.z / tf);
  n.onGround = false;
  n.knockT = tf + 0.05;
  n.attack = null;
  g.bubble(n, pick(['AUF DEN TRESEN!', 'Von hier oben seh ich alles!', 'Komm doch hoch, wenn du dich traust!']));
  g.hud.banner('BOSS AUF DEM TRESEN! Bewirf ihn!', '#ff7a3b', 2);
  Audio.play('roar', n.pos, 1);
  n.aiOverride = (dt, p) => {
    n.desired.set(0, 0, 0);
    const pl = g.player;
    n.yaw = Math.atan2(pl.pos.x - n.pos.x, pl.pos.z - n.pos.z);
    p.rsx = -2.4 + Math.sin(n.t * 6) * 0.3;
    p.sx = -0.1;
    p.brow = 2;
    return 0;
  };
  return true;
}
function updateTresenBoss(g, n, dt) {
  const T = n.tresen;
  T.t += dt;
  if (n.koed || T.t > 25) return endTresen(g, n);
  if (!T.landed) {
    if (n.onGround && n.pos.y > 0.5) T.landed = true;
    else if (n.onGround && T.t > 2) return endTresen(g, n);
    return;
  }
  if (n.pos.y < 0.4) return endTresen(g, n);
  T.throwT -= dt;
  if (T.throwT <= 0) {
    T.throwT = rand(1.3, 2);
    const from = n.chestPos.add(V(0, 0.4, 0));
    const it = g.items.spawn(pick(['flasche', 'flasche', 'krug']) , from.x, from.y, from.z) || g.items.spawn('flasche', from.x, from.y, from.z);
    if (it) {
      const tgt = g.player.eyePos().add(V(0, -0.3, 0));
      const dir = tgt.sub(from).normalize();
      g.items.throwItem(it, from, dir, 15, n);
      n.gesture?.('fistshake', 0.6);
      Audio.play('whoosh', from, 1.2);
    }
  }
}
function endTresen(g, n) {
  n.tresen = null;
  n.aiOverride = null;
}

// ================= hit hooks =================
// before damage: the bar boss shrugs off melee
export function funPreHit(g, target, info) {
  if (target.tresen?.landed && !info.thrown && info.attacker?.isPlayer) {
    if (!target.tresenMsgT || g.time - target.tresenMsgT > 1) {
      target.tresenMsgT = g.time;
      g.particles.text(target.headPos.add(V(0, 0.5, 0)), pick(['ZU HOCH!', 'WIRF WAS!', 'HAHA, KOMM DOCH!']), '#ffffff', 1);
    }
    return { ignored: true };
  }
  return null;
}
// after a landed hit
export function funOnHit(g, target, info, res) {
  const atk = info.attacker;
  if (!target.c || res?.blocked) return;
  // bar boss: three thrown hits bring him down
  if (target.tresen?.landed && info.thrown) {
    target.tresen.hits++;
    g.particles.text(target.headPos.add(V(0, 0.7, 0)), `${target.tresen.hits}/3`, '#ffd23b', 1.3);
    if (target.tresen.hits >= 3) {
      const d = g.player.pos.clone().sub(target.pos).setY(0).normalize();
      endTresen(g, target);
      target.knockDown({ dir: d, knock: 3, attacker: atk });
      target.vel.set(d.x * 4, 3, d.z * 4);
      target.downT = 3;
      g.hud.banner('VOM TRESEN GEHOLT!', '#ffd23b', 1.6);
      g.comedy?.bonus('TRESEN-STURZ', 250, 20);
      g.ach?.unlock('tresen');
    }
  }
  // boss gets angry enough to climb the bar
  if (target.boss && !target.koed && !target.tresenDone && target.hp < target.maxHp * 0.55 && g.state === 'play') {
    target.tresenDone = true;
    startTresen(g, target);
  }
  // domino slaps
  if (info.slap && atk?.isPlayer && !info.chain && (atk.slapCombo >= 3 || chance(0.25))) chainSlap(g, target, info.dir || atk.forward3(), atk, 1, new Set([target]));
  // inflated victims go off like balloons
  // (only the players' own hits; NPC brawls must not launch balloons or hand out points)
  if (atk?.isPlayer && (target.inflate || 0) > 0.22 && !target.balloonT && !target.koed && !target.override) balloon(g, target);
  // heavy blows flatten
  else if (atk?.isPlayer && info.item?.def.heavy && info.dmg >= 24 && !target.koed && !target.override) flatten(g, target, 2.6);
}
