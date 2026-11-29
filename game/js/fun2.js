// Round two of silliness: boss devours people, beer shower, hanging guests, braces snap, head-in-table,
// giant sausage butcher, burp chains, clumsy waiter, disco slow-mo, shoe throwing, boss piñata, extra juice.
import * as THREE from 'three';
import { rand, pick, chance, clamp, easeOut, easeInOut } from './util.js';
import { Audio } from './audio.js';
import { NPC } from './npc.js';
import { applyPose, resetPose } from './character.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// ================= setup =================
export function fun2Setup(g) {
  g.fun2 = { burpT: rand(20, 35), discoT: 0, discoCD: 0, disco: null, waiter: null, butcher: null };
  const W = g.world, b = W.bounds;
  const spot = () => {
    for (let i = 0; i < 40; i++) {
      const x = rand(b.minX + 1.5, b.maxX - 1.5), z = rand(b.minZ + 1.5, b.maxZ - 1.5);
      const [ci, cj] = W.cellOf(x, z);
      if (W.walkable(ci, cj)) return [x, z];
    }
    return null;
  };
  // the waiter with a full tray
  let s = spot();
  if (s) {
    const w = new NPC(g, {
      x: s[0], z: s[1], name: 'Kellner Kurt', idle: 'lean', temper: 'coward', hp: 55, voice: 1.2,
      look: { skin: pick(['#f1c9a5', '#e0ac7e', '#c68642']), hair: '#2a2a2a', hairStyle: 'short', beard: 'mustache', shirt: '#ffffff', pants: '#151515', outfit: ['vest', 'tie'], vestColor: '#151515', accent: '#b0172a' },
      lines: { flee: ['NICHT DAS TABLETT!', 'Ich hab Feierabend!', 'Trinkgeld ist das nicht!'], hurt: ['Meine Gläser!', 'AUA! Das zieh ich vom Lohn ab!'] },
    });
    g.npcs.push(w);
    g.fun2.waiter = w;
    giveTray(g, w);
  }
  // the butcher with a two-metre salami
  if (g.mapDef.id === 'festzelt' || chance(0.5)) {
    s = spot();
    if (s) {
      const m = new NPC(g, {
        x: s[0], z: s[1], name: 'Metzger Manni', idle: 'drink', temper: 'neutral', hp: 160, dmg: 21, speed: 2.7, skill: 0.6, voice: 0.75, weapon: 'riesenwurst',
        look: { skin: '#f1b9a0', hair: '#6b4423', hairStyle: 'bald', beard: 'full', shirt: '#ffffff', pants: '#3a3a3a', outfit: ['apron'], build: 'fat', scale: 1.08, sleeves: 'short' },
        lines: { aggro: ['Jetzt gibt es Wurst!', 'Ich mach dich zu Hackfleisch!', 'Frisch vom Metzger!'], hurt: ['Meine Wurst bleibt ganz!', 'Das gibt Aufschnitt!'] },
      });
      g.npcs.push(m);
      g.fun2.butcher = m;
    }
  }
  for (const n of g.npcs) if (n.boss) n.eatT = rand(14, 24);
  if (!document.getElementById('comboPop')) {
    const d = document.createElement('div');
    d.id = 'comboPop';
    d.style.cssText = "position:fixed;right:5vw;top:42vh;font:900 64px 'Impact','Arial Black',sans-serif;color:#ffe14a;-webkit-text-stroke:3px #000;text-shadow:5px 5px 0 #000;pointer-events:none;z-index:6;opacity:0;transform-origin:center;transition:opacity .25s";
    document.body.appendChild(d);
  }
}

function giveTray(g, w) {
  const tray = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.32), new THREE.MeshStandardMaterial({ color: 0xc0c8d0, metalness: 0.7, roughness: 0.3 }));
  tray.add(plate);
  const glassM = new THREE.MeshStandardMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.85, roughness: 0.1 });
  const foamM = new THREE.MeshStandardMaterial({ color: 0xffffff });
  for (let i = 0; i < 4; i++) {
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.08), glassM);
    gl.position.set(-0.12 + (i % 2) * 0.24, 0.09, -0.07 + Math.floor(i / 2) * 0.14);
    const foam = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.03, 0.085), foamM);
    foam.position.copy(gl.position).add(V(0, 0.09, 0));
    tray.add(gl, foam);
  }
  tray.position.set(0, -0.02, 0.12);
  w.c.armR.hand.add(tray);
  w.tray = tray;
  let goal = null, goalT = 0;
  w.aiOverride = (dt, p) => {
    goalT -= dt;
    if (!goal || goalT <= 0 || w.pos.distanceTo(goal) < 0.6) {
      goalT = rand(4, 8);
      const b = g.world.bounds;
      for (let i = 0; i < 20; i++) {
        const x = rand(b.minX + 1, b.maxX - 1), z = rand(b.minZ + 1, b.maxZ - 1);
        const [ci, cj] = g.world.cellOf(x, z);
        if (g.world.walkable(ci, cj)) {
          goal = V(x, 0, z);
          break;
        }
      }
    }
    if (goal) w.moveTo(goal.x, goal.z, 1.6, dt);
    // tray held high, balancing
    p.rsx = -1.55;
    p.rex = -1.45;
    p.rsz = -0.1;
    p.nx = -0.1;
    p.lsx = -0.2;
    return 1.6;
  };
}
function dropTray(g, w, dir) {
  if (!w.tray) return;
  const wp = w.tray.getWorldPosition(V());
  w.tray.parent.remove(w.tray);
  g.addDebris(w.tray, wp, V(rand(-2, 2), 4, rand(-2, 2)));
  w.tray = null;
  w.aiOverride = null;
  for (let i = 0; i < 4; i++) {
    const it = g.items.spawn('krug', wp.x, wp.y + 0.2, wp.z);
    if (!it) continue;
    it.asleep = false;
    it.onGround = false;
    it.vel.set(rand(-3, 3), rand(3, 6), rand(-3, 3));
    it.angVel.set(rand(-10, 10), rand(-10, 10), rand(-10, 10));
  }
  for (let i = 0; i < 3; i++) g.comedy?.puddle(wp.clone().add(V(rand(-1.2, 1.2), 0, rand(-1.2, 1.2))));
  g.particles.spawn(wp, { count: 40, colors: [0xf2c14e, 0xffffff, 0xffe9a0], speed: 4, up: 3, size: 0.05, life: 1.6, bounce: 0.2 });
  Audio.play('glass', wp, 1.8);
  Audio.play('metal', wp, 1.2);
  g.particles.text(wp.clone().add(V(0, 1, 0)), pick(['TABLETT-CRASH!', 'SCHERBENREGEN!', 'DAS GEHT AUFS HAUS!']), '#f2c14e', 1.5);
  if (w.lastHitBy?.isPlayer || w.grabbedBy) {
    g.comedy?.bonus('KELLNER-CRASH', 120, 12);
    g.ach?.unlock('kellner');
  }
}

// ================= per frame =================
export function fun2Update(g, dt) {
  const F = g.fun2;
  if (!F) return;
  // waiter loses the tray on the first knock
  const w = F.waiter;
  if (w && w.tray && (w.hp < w.maxHp || w.koed || w.downT > 0 || w.grabbedBy)) dropTray(g, w);
  if (F.butcher && !F.butcherDone && F.butcher.koed) {
    F.butcherDone = true;
    g.ach?.unlock('metzger');
    g.particles.text(F.butcher.headPos.add(V(0, 0.6, 0)), 'WURST-KÖNIG BESIEGT!', '#ffb13b', 1.4);
  }
  // random burp chains among the drinkers
  F.burpT -= dt;
  if (F.burpT <= 0) {
    F.burpT = rand(25, 45);
    const cands = g.npcs.filter((n) => !n.koed && !n.override && n.pos.distanceTo(g.player.pos) < 14);
    if (cands.length) burp(g, pick(cands), new Set(), 0);
  }
  // wet people slip
  for (const n of g.npcs) {
    if (n.wetT > 0) {
      n.wetT -= dt;
      const nearP = [g.player, g.remote].some((q) => q && q.pos.distanceTo(n.pos) < 7);
      if (nearP && !n.koed && n.onGround && !(n.downT > 0) && Math.hypot(n.vel.x, n.vel.z) > 3 && Math.random() < dt * 0.35) g.comedy?.slip(n, {});
      if (Math.random() < dt * 4) g.particles.spawn(n.pos.clone().add(V(0, rand(0.5, 1.6), 0)), { count: 1, color: 0xf2c14e, speed: 0.3, size: 0.03, life: 0.6 });
    }
  }
  updateTaps(g, dt);
  updateDisco(g, dt);
  // bosses get hungry
  for (const n of g.npcs) {
    if (!n.boss) continue;
    if (n.eat) updateEating(g, n, dt);
    else if (!n.koed && !n.tresen && !n.override && !n.stuffAnim && !n.grabbedBy && !n.qteLock && !(n.downT > 0) && g.state === 'play') {
      n.eatT = (n.eatT ?? 20) - dt;
      if (n.eatT <= 0) {
        n.eatT = rand(20, 32);
        startEating(g, n);
      }
    }
    if ((n.stuffCount || 0) >= 5 && !n.pinataDone) pinata(g, n);
  }
  // combo popup fades
  const cp = document.getElementById('comboPop');
  if (cp && F.comboShowT > 0) {
    F.comboShowT -= dt;
    if (F.comboShowT <= 0) cp.style.opacity = '0';
  }
}

// ================= boss eats someone =================
function startEating(g, boss) {
  let victim = null, bd = 8;
  for (const n of g.npcs) {
    if (n === boss || n.boss || !n.koed || n.override || n.eaten || n.grabbedBy || n.stuckIn) continue;
    const d = n.pos.distanceTo(boss.pos);
    if (d < bd) {
      victim = n;
      bd = d;
    }
  }
  if (!victim) {
    bd = 3.5;
    for (const n of g.npcs) {
      if (n === boss || n.boss || n.koed || n.override || n.grabbedBy || n.stuffAnim || n === g.fun?.opa) continue;
      const d = n.pos.distanceTo(boss.pos);
      if (d < bd) {
        victim = n;
        bd = d;
      }
    }
  }
  if (!victim) return;
  boss.eat = { victim, phase: 'walk', t: 0, hp0: boss.hp, chompT: 0 };
  boss.attack = null;
  g.bubble(boss, pick(['Ich hab Hunger...', 'Zeit für einen Snack!', 'Mmmh... Mittagessen!', 'Das sieht lecker aus!']));
  boss.aiOverride = (dt, p) => eatPose(g, boss, dt, p);
}
function eatPose(g, boss, dt, p) {
  const E = boss.eat;
  if (!E) return 0;
  const v = E.victim;
  if (E.phase === 'walk') {
    const d = boss.moveTo(v.pos.x, v.pos.z, 3.2, dt);
    p.brow = 1;
    if (Math.hypot(v.pos.x - boss.pos.x, v.pos.z - boss.pos.z) < 1.15 || d < 1.15) {
      E.phase = 'eat';
      E.t = 0;
      boss.desired.set(0, 0, 0);
      boss.yaw = Math.atan2(v.pos.x - boss.pos.x, v.pos.z - boss.pos.z);
      E.yaw = boss.yaw;
      E.start = v.pos.clone();
      E.startQ = v.c.root.quaternion.clone();
      v.override = () => true; // frozen, we place it from here
      if (!v.koed) {
        g.bubble(v, pick(['NEIN! NICHT FRESSEN!', 'Ich bin zäh! Wirklich!', 'HILFEEEE!', 'Ich schmeck nach Füßen!']));
        Audio.play('scream', v.pos, (v.c.spec.voice || 1) * 1.4);
      }
      g.hud.banner?.(pick(['DER BOSS FRISST!', 'BUFFET ERÖFFNET!', 'MAHLZEIT!']), '#ff7a3b', 1.6);
    }
    return 3.2;
  }
  boss.desired.set(0, 0, 0);
  boss.yaw = E.yaw;
  const t = E.t;
  const pump = Math.sin(t * 11);
  if (t < 0.9) {
    // squat down and reach for the body
    const k = easeOut(t / 0.9);
    p.sx = 0.95 * k;
    p.hy = -0.32 * k;
    p.lhx = p.rhx = -0.75 * k;
    p.lkx = p.rkx = 1.2 * k;
    p.lsx = p.rsx = -1.1 * k;
    p.lex = p.rex = -0.3;
    p.nx = 0.3 * k;
  } else if (t < 1.8) {
    // haul it up over the head, mouth wide open
    const k = easeInOut((t - 0.9) / 0.9);
    p.sx = 0.95 * (1 - k) - 0.25 * k;
    p.hy = -0.32 * (1 - k);
    p.lkx = p.rkx = 1.2 * (1 - k);
    p.lhx = p.rhx = -0.75 * (1 - k);
    p.lsx = p.rsx = -1.1 - 1.8 * k;
    p.lex = p.rex = -0.3 - 0.4 * k;
    p.nx = 0.3 * (1 - k) - 0.85 * k;
    if (boss.c.mouth) boss.c.mouth.scale.set(1.8, 1 + 3 * k, 1);
  } else if (t < 4.8) {
    // shove it in with both hands, chomping
    p.sx = -0.25;
    p.nx = -0.95 + pump * 0.06;
    p.lsx = -2.75 + pump * 0.45;
    p.rsx = -2.75 - pump * 0.45;
    p.lex = -0.9 - Math.abs(pump) * 0.5;
    p.rex = -0.9 - Math.abs(pump) * 0.5;
    p.lsz = -0.15;
    p.rsz = 0.15;
    p.by = Math.abs(pump) * 0.03;
    if (boss.c.mouth) boss.c.mouth.scale.set(1.9, 3.6 + pump * 0.8, 1);
  } else {
    // pat the belly, satisfied
    p.lsx = p.rsx = -0.55;
    p.lex = p.rex = -1.6;
    p.lsz = 0.25;
    p.rsz = -0.25;
    p.sx = -0.2;
    p.nx = -0.15;
    p.by = Math.abs(Math.sin(t * 5)) * 0.03;
  }
  return 0;
}
function updateEating(g, boss, dt) {
  const E = boss.eat, v = E.victim;
  if (boss.koed || boss.downT > 0 || boss.grabbedBy || boss.override || boss.hp < E.hp0 - 35 || !g.npcs.includes(v)) return abortEating(g, boss, true);
  if (E.phase !== 'eat') {
    E.t += dt;
    if (E.t > 8 || v.grabbedBy || v.override) return abortEating(g, boss, false);
    return;
  }
  E.t += dt;
  const t = E.t;
  // where the mouth is right now
  boss.c.root.updateMatrixWorld(true);
  const head = boss.c.head.getWorldPosition(V());
  const fwd = boss.forward();
  const hs = (boss.c.headSize || 0.34) * boss.scale;
  const mouth = head.clone().addScaledVector(fwd, hs * 0.45).addScaledVector(UP, hs * 0.15);
  const s = Math.min(1, (0.75 * v.scale) / Math.max(1, boss.scale * 0.8));
  const H = 1.85 * v.scale * s;
  const upside = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, E.yaw, 0, 'YXZ'));
  const r = v.c.root;
  if (t < 0.9) {
    r.position.copy(E.start);
  } else if (t < 1.8) {
    const k = easeInOut((t - 0.9) / 0.9);
    const top = mouth.clone().addScaledVector(UP, H + 0.1);
    r.position.lerpVectors(E.start, top, k);
    r.quaternion.slerpQuaternions(E.startQ, upside, k);
    r.scale.setScalar(v.scale * (1 + (s - 1) * k));
  } else if (t < 4.8) {
    // goes down the hatch in gulps
    const raw = (t - 1.8) / 3;
    const gulps = Math.floor(raw * 6);
    const depth = clamp((gulps + easeOut((raw * 6) % 1)) / 6, 0, 1);
    r.quaternion.copy(upside);
    r.scale.setScalar(v.scale * s * (1 - depth * 0.25));
    r.position.copy(mouth).addScaledVector(UP, (H + 0.1) * (1 - depth) - 0.05 * depth);
    E.chompT -= dt;
    if (E.chompT <= 0) {
      E.chompT = 0.36;
      Audio.play('eat', mouth, 1.3);
      Audio.play('slap', mouth, 0.5);
      g.particles.spawn(mouth, { count: 6, colors: [0xb81a1a, 0x9a0d0d, 0xffe0c0], speed: 2, up: 1.5, size: 0.035, life: 1.2, bounce: 0.2 });
      if (chance(0.35)) g.particles.text(mouth.clone().add(V(rand(-0.4, 0.4), 0.5, 0)), pick(['MAMPF!', 'SCHMATZ!', 'NOM NOM!', 'KNIRPS!']), '#ffb13b', 0.9);
      boss.squashHit?.(0.25);
    }
    // still wriggling legs sticking out
    const p = resetPose(v.c.pose);
    const w = t * 16;
    p.lhx = Math.sin(w) * 0.9;
    p.rhx = -Math.sin(w) * 0.9;
    p.lkx = 0.6 + Math.cos(w) * 0.5;
    p.rkx = 0.6 - Math.cos(w) * 0.5;
    p.lsx = -2.6 + Math.sin(w * 1.2) * 0.6;
    p.rsx = -2.6 - Math.sin(w * 1.2) * 0.6;
    applyPose(v.c, dt, 20);
    if (raw > 0.25 && !E.muffled) {
      E.muffled = true;
      g.bubble(v, pick(['HMMMPF!!', 'Mmmmh... dunkel hier!', 'HILFMMMPF!']));
    }
  } else if (!E.gone) {
    E.gone = true;
    r.visible = false;
    v.eaten = true;
    v.override = () => true;
    if (!v.koed) {
      v.hp = 0;
      v.knockOut({ dir: fwd, knock: 0, attacker: boss });
    }
    Audio.play('eat', mouth, 0.7);
    g.particles.text(mouth.clone().add(V(0, 0.6, 0)), 'SCHLUCK!', '#ffffff', 1.5);
    boss.fat = Math.min(0.45, (boss.fat || 0) + 0.15);
    boss.squashHit?.(1);
    boss.hp = Math.min(boss.maxHp, boss.hp + 40);
    g.ach?.unlock('buffet');
    setTimeout(() => {
      if (g.state !== 'play' || boss.koed) return;
      burp(g, boss, new Set(), 0, 1.6);
      g.bubble(boss, pick(['Lecker!', 'Der war ein bisschen zäh.', 'Nachschlag?', 'Du bist der Nachtisch!']));
    }, 700);
  } else if (t > 6.2) {
    boss.eat = null;
    boss.aiOverride = null;
  }
}
function abortEating(g, boss, spit) {
  const E = boss.eat;
  boss.eat = null;
  boss.aiOverride = null;
  if (!E) return;
  const v = E.victim;
  if (E.phase === 'eat' && !E.gone) {
    v.override = null;
    const r = v.c.root;
    r.quaternion.identity();
    r.rotation.set(0, v.yaw, 0);
    r.scale.setScalar(v.scale);
    r.visible = true;
    v.vel.set(rand(-2, 2), 3, rand(-2, 2));
    v.onGround = false;
    if (spit) {
      g.particles.text(v.headPos.add(V(0, 0.6, 0)), pick(['AUSGESPUCKT!', 'RETTUNG!', 'PTUI!']), '#7df3ff', 1.3);
      Audio.play('boing', v.pos, 1.2);
      g.comedy?.bonus('LEBENSRETTER', 120, 10);
      if (!v.koed) {
        g.bubble(v, pick(['Ich lebe! ICH LEBE!', 'Danke! Du hast was gut!', 'Es war so feucht da drin...']));
        v.setState?.('flee');
        v.fleeFrom = boss;
      }
    }
  }
}

// ================= burps =================
function burpSound(pos, deep = 1) {
  const A = Audio;
  if (!A.ctx) return;
  const t0 = A.ctx.currentTime;
  const o = A.ctx.createOscillator(), f = A.ctx.createBiquadFilter(), gn = A.ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(110 / deep, t0);
  for (let i = 1; i < 10; i++) o.frequency.linearRampToValueAtTime((70 + Math.random() * 50) / deep, t0 + i * 0.07);
  f.type = 'lowpass';
  f.frequency.value = 700;
  gn.gain.setValueAtTime(0, t0);
  gn.gain.linearRampToValueAtTime(0.35, t0 + 0.05);
  gn.gain.exponentialRampToValueAtTime(0.001, t0 + 0.75);
  o.connect(f).connect(gn).connect(A.sfx);
  o.start(t0);
  o.stop(t0 + 0.8);
}
export function burp(g, who, chain, depth, power = 1) {
  const pos = who.pos.clone().add(V(0, (who.height || 1.8) * 0.85, 0));
  chain.add(who);
  burpSound(pos, power > 1.2 ? 1.6 : 1 + Math.random() * 0.3);
  g.particles.spawn(pos, { count: 22, colors: [0x9acd32, 0xc8e070, 0xe8f0a0], speed: 2.2, up: 0.5, size: 0.18, sizeVar: 0.6, life: 1.2, gravity: -0.3 });
  g.particles.ring?.(pos, 1.2 * power, 0x9acd32);
  g.particles.text(pos.clone().add(V(0, 0.5, 0)), pick(['BÖÖÖRPS!', 'RÜLPS!', 'BUUUURP!', 'ÖÖÖRGH!']), '#b8e050', 0.9 + depth * 0.1 + (power - 1) * 0.4);
  g.items.wakeNear(pos, 2.2 * power, 2.5 * power);
  for (const o of g.npcs) {
    if (o === who || o.koed || o.override) continue;
    const d = o.pos.distanceTo(who.pos);
    if (d > 2.4 * power) continue;
    const dir = o.pos.clone().sub(who.pos).setY(0).normalize();
    o.vel.addScaledVector(dir, (who.isPlayer ? 3 : 1.6) * power);
    o.knockT = Math.max(o.knockT, who.isPlayer ? 0.25 : 0.12);
    o.staggerT = Math.max(o.staggerT, 0.4);
    if (who.isPlayer) {
      o.knockDown({ dir, knock: 2.5, attacker: who });
      o.hp -= 8;
    }
  }
  if (!who.isPlayer && g.player.pos.distanceTo(who.pos) < 2.4 * power) {
    g.player.vel.addScaledVector(g.player.pos.clone().sub(who.pos).setY(0).normalize(), 4 * power);
    g.player.trauma = Math.max(g.player.trauma, 0.25);
  }
  if (depth >= 3) g.ach?.unlock('ruelpser');
  if (depth > 5) return;
  // contagious
  for (const o of g.npcs) {
    if (chain.has(o) || o.koed || o.override || o.eaten || o.pos.distanceTo(who.pos) > 5.5) continue;
    if (!chance(0.7)) continue;
    chain.add(o);
    setTimeout(() => g.state === 'play' && !o.koed && burp(g, o, chain, depth + 1), 380 + Math.random() * 200); // same Set keeps byPlayer
    break;
  }
  if (depth > 0 && depth % 2 === 0 && chain.byPlayer) g.comedy?.bonus('RÜLPS-KETTE', 30 * depth, 3);
}
export function playerBurp(player) {
  const g = player.game;
  const chain = new Set();
  chain.byPlayer = true;
  burp(g, player, chain, 0, 1.25);
  g.comedy?.bonus('KAMPFRÜLPSER', 60, 6);
}

// ================= beer shower =================
export function tapBarrel(player) {
  const g = player.game, f = player.forward3();
  f.y = 0;
  f.normalize();
  for (const it of g.items.list) {
    if (it.id !== 'fass' || it.holder || it.dead || it.tap || it.tapped) continue;
    const to = it.pos.clone().sub(player.pos).setY(0);
    const d = to.length();
    if (d > 1.9 || to.normalize().dot(f) < 0.4) continue;
    it.tap = { t: 3.2, dir: f.clone(), puddleT: 0 };
    it.tapped = true;
    it.asleep = true;
    Audio.play('wood', it.pos, 1.2);
    Audio.play('goo', it.pos, 1.6);
    g.particles.text(it.pos.clone().add(V(0, 1, 0)), pick(['O\'ZAPFT IS!', 'BIERDUSCHE!', 'FREIBIER!']), '#f2c14e', 1.4);
    g.comedy?.bonus('ANGESTOCHEN', 60, 6);
    return true;
  }
  return false;
}
function updateTaps(g, dt) {
  for (const it of g.items.list) {
    const T = it.tap;
    if (!T || it.dead) continue;
    if (it.holder) {
      it.tap = null;
      continue;
    }
    T.t -= dt;
    const src = it.pos.clone().add(V(0, 0.35, 0)).addScaledVector(T.dir, 0.3);
    g.particles.spawn(src, { count: 4, colors: [0xf2c14e, 0xffd27a, 0xffffff], speed: 9, up: 1.2, size: 0.045, life: 0.7, dir: T.dir, spread: 0.12, gravity: 6 });
    // the jet blasts everyone in its path
    for (const n of g.npcs) {
      if (n.koed || n.override) continue;
      const rel = n.pos.clone().sub(it.pos).setY(0);
      const along = rel.dot(T.dir);
      if (along < 0.2 || along > 4.5) continue;
      const side = rel.clone().addScaledVector(T.dir, -along).length();
      if (side > 0.6) continue;
      n.vel.addScaledVector(T.dir, 14 * dt);
      n.knockT = Math.max(n.knockT, 0.1);
      if (!(n.wetT > 0)) {
        g.particles.text(n.headPos.add(V(0, 0.5, 0)), pick(['PLATSCH!', 'NASS!', 'PROST!']), '#f2c14e', 0.9);
        n.setExpr?.('surprised', 1);
        if (chance(0.5)) g.bubble(n, pick(['MEIN HEMD!', 'Ist das... Freibier?', 'Ich bin nass!']));
      }
      n.wetT = 8;
      g.ach?.unlock('bierdusche');
    }
    T.puddleT -= dt;
    if (T.puddleT <= 0) {
      T.puddleT = 0.45;
      g.comedy?.puddle(it.pos.clone().addScaledVector(T.dir, rand(1, 3.5)));
    }
    if (T.t <= 0) {
      it.tap = null;
      it.asleep = false;
    }
  }
}

// ================= grab actions: hang, table =================
export function hangSpot(player) {
  const g = player.game, P = g.world.props;
  let best = null, bd = 2.2;
  for (const L of P?.lamps || []) {
    const lp = L.pivot.position;
    const d = Math.hypot(lp.x - player.pos.x, lp.z - player.pos.z);
    if (d < bd && lp.y - 0.74 > 1.9) {
      best = { anchor: lp.clone().add(V(0, -0.74, 0)), lamp: L };
      bd = d;
    }
  }
  for (const c of g.fun?.chandeliers || []) {
    if (c.down || c.falling) continue;
    const d = Math.hypot(c.x - player.pos.x, c.z - player.pos.z);
    if (d < bd) {
      best = { anchor: V(c.x, c.y - 0.1, c.z), chand: c };
      bd = d;
    }
  }
  return best;
}
export function hangUp(player, spot) {
  const g = player.game, n = player.grab;
  if (!n) return;
  player.grab = null;
  n.grabbedBy = null;
  const H = { ax: 0, az: 0, vx: rand(-1, 1), vz: rand(-1, 1), t: 0, life: 14, bumped: new Set() };
  n.hang = H;
  Audio.play('twang', spot.anchor, 1.2);
  g.particles.text(spot.anchor.clone().add(V(0, 0.3, 0)), pick(['AUFGEHÄNGT!', 'ABHÄNGEN!', 'KRONLEUCHTER-DEKO!']), '#ffd27a', 1.3);
  if (!n.koed) g.bubble(n, pick(['LASS MICH RUNTER!', 'Mein Kragen reißt gleich!', 'Ich hab Höhenangst!']));
  g.comedy?.bonus('AUFGEHÄNGT', 90, 9);
  n.override = (dt) => {
    H.t += dt;
    H.vx += (-9 * Math.sin(H.ax) - 0.25 * H.vx) * dt;
    H.vz += (-9 * Math.sin(H.az) - 0.25 * H.vz) * dt;
    H.ax += H.vx * dt;
    H.az += H.vz * dt;
    const L = (n.height * 0.92);
    const off = V(Math.sin(H.az) * L, -Math.cos(H.az) * Math.cos(H.ax) * L, -Math.sin(H.ax) * L);
    n.pos.copy(spot.anchor).add(off);
    n.c.root.rotation.set(H.ax, n.yaw, -H.az, 'YXZ');
    n.vel.set(0, 0, 0);
    const p = resetPose(n.c.pose);
    const w = H.t * (n.koed ? 2 : 12);
    p.lhx = Math.sin(w) * (n.koed ? 0.1 : 0.7);
    p.rhx = -Math.sin(w) * (n.koed ? 0.1 : 0.7);
    p.lkx = n.koed ? 0.3 : 0.5 + Math.cos(w) * 0.4;
    p.rkx = n.koed ? 0.2 : 0.5 - Math.cos(w) * 0.4;
    p.lsx = n.koed ? 0.1 : -2.9;
    p.rsx = n.koed ? 0.1 : -2.9;
    p.nx = n.koed ? 0.8 : -0.2;
    applyPose(n.c, dt, 16);
    // a wrecking ball for everyone below
    const sp = Math.hypot(H.vx, H.vz) * L;
    if (sp > 2.5)
      for (const o of g.npcs) {
        if (o === n || o.koed || o.override || H.bumped.has(o)) continue;
        if (o.pos.distanceTo(n.pos.clone().setY(o.pos.y)) > 0.75) continue;
        H.bumped.add(o);
        setTimeout(() => H.bumped.delete(o), 800);
        const dir = o.pos.clone().sub(n.pos).setY(0).normalize();
        o.knockDown({ dir, knock: 2.5, attacker: g.player });
        o.vel.addScaledVector(dir, sp * 1.2);
        o.hp -= 12;
        if (o.hp <= 0) o.knockOut({ dir, knock: 1, attacker: g.player });
        Audio.play('bonk', o.pos, 1.3);
        g.particles.text(o.headPos.add(V(0, 0.5, 0)), pick(['ABRISSBIRNE!', 'BONK!', 'PENDEL-PRANKE!']), '#ffe14a', 1.1);
        g.comedy?.bonus('ABRISSBIRNE', 80, 8);
        g.ach?.unlock('abrissbirne');
      }
    if (spot.lamp) {
      spot.lamp.vx += H.vz * 0.02;
      spot.lamp.vz -= H.vx * 0.02;
    }
    if (H.t > H.life) {
      n.override = null;
      n.hang = null;
      n.c.root.rotation.set(0, n.yaw, 0);
      n.vel.set(0, -1, 0);
      n.onGround = false;
      if (!n.koed) n.knockDown({ dir: V(0, 0, 1), knock: 0.5, attacker: g.player });
      Audio.play('thud', n.pos, 1);
    }
    return true;
  };
}
export function tableSpot(player) {
  const g = player.game, f = player.forward3();
  f.y = 0;
  f.normalize();
  for (const d of [0.9, 1.2, 1.5]) {
    const x = player.pos.x + f.x * d, z = player.pos.z + f.z * d;
    const h = g.world.groundHeight(x, z, 0.15, 2);
    if (h < 0.6 || h > 1.3) continue;
    if (g.world.pointInSolid(x, h + 0.6, z, 0.15)) continue;
    return V(x, h, z);
  }
  return null;
}
export function slamIntoTable(player, spot) {
  const g = player.game, n = player.grab;
  if (!n) return;
  player.grab = null;
  n.grabbedBy = null;
  const yaw = player.yaw;
  let t = 0;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, yaw, 0, 'YXZ'));
  n.hp -= 25;
  n.lastHitBy = player;
  Audio.play('wood', spot, 2);
  Audio.play('crack', spot, 1.3);
  Audio.play('bonk', spot, 1.4);
  g.particles.spawn(spot.clone().add(V(0, 0.05, 0)), { count: 30, colors: [0x7a4b2a, 0x5a3a1a, 0xffffff], speed: 4, up: 3, size: 0.05, life: 1.6 });
  g.shakeAt?.(spot, 0.4);
  g.hitstop = Math.max(g.hitstop || 0, 0.08);
  g.particles.text(spot.clone().add(V(0, 1.6, 0)), pick(['KOPF IM TISCH!', 'EINGETOPFT!', 'TISCHMANIEREN!', 'STECKT FEST!']), '#ffd27a', 1.5);
  g.comedy?.bonus('KOPFÜBER', 130, 12);
  g.ach?.unlock('tischkopf');
  const H = 1.85 * n.scale;
  n.override = (dt) => {
    t += dt;
    n.c.root.quaternion.copy(q);
    n.pos.set(spot.x, spot.y + H * 0.72, spot.z);
    n.vel.set(0, 0, 0);
    const p = resetPose(n.c.pose);
    const w = t * (n.koed ? 3 : 15);
    p.lhx = Math.sin(w) * (n.koed ? 0.1 : 0.8);
    p.rhx = -Math.sin(w) * (n.koed ? 0.1 : 0.8);
    p.lkx = n.koed ? 0.1 : 0.4 + Math.cos(w) * 0.5;
    p.rkx = n.koed ? 0.2 : 0.4 - Math.cos(w) * 0.5;
    p.lsx = -0.3 + Math.sin(w * 1.3) * 0.4;
    p.rsx = -0.3 - Math.sin(w * 1.3) * 0.4;
    applyPose(n.c, dt, 18);
    if (t > 6) {
      n.override = null;
      n.c.root.quaternion.identity();
      n.c.root.rotation.set(0, n.yaw, 0);
      n.pos.y = spot.y + 0.05;
      n.vel.set(rand(-2, 2), 3, rand(-2, 2));
      n.onGround = false;
      if (n.hp <= 0 && !n.koed) n.knockOut({ dir: V(0, 0, 1), knock: 0.5, attacker: player });
      else if (!n.koed) n.knockDown({ dir: V(0, 0, 1), knock: 0.5, attacker: player });
      Audio.play('spring', n.pos, 1.2);
      g.particles.text(n.headPos.add(V(0, 0.4, 0)), 'PLOPP!', '#ffffff', 1);
    }
    return true;
  };
}

// ================= braces snap =================
export function bracesTarget(player) {
  const g = player.game, eye = player.eyePos(), f = player.forward3();
  for (const n of g.npcs) {
    if (n.koed || n.override || n.grabbedBy) continue;
    const o = n.c.spec.outfit || [];
    if (!o.includes('suspenders') && !o.includes('lederhose')) continue;
    const to = n.chestPos.sub(eye);
    if (to.length() > 1.7 || to.normalize().dot(f) < 0.7) continue;
    if (n.snapCD > g.time) continue;
    return n;
  }
  return null;
}
export function snapBraces(player, n) {
  const g = player.game;
  n.snapCD = g.time + 1.5;
  player.recoil.L = 1;
  setTimeout(() => {
    if (g.state !== 'play') return;
    Audio.play('twang', n.pos, 1.6);
    Audio.play('slap', n.pos, 1.4);
    n.hp -= 14;
    n.lastHitBy = player;
    n.stunT = Math.max(n.stunT, 1.3);
    n.attack = null;
    n.vel.addScaledVector(n.pos.clone().sub(player.pos).setY(0).normalize(), 3);
    n.squashHit?.(1);
    n.setExpr?.('popeyes', 1.2);
    n.gesture?.('clutch', 1.4);
    g.particles.text(n.chestPos.add(V(0, 0.4, 0)), pick(['SCHNALZ!', 'FLATSCH!', 'GUMMIBAND!', 'AUTSCH-ZING!']), '#ff8ab0', 1.3);
    g.bubble(n, pick(['MEINE HOSENTRÄGER!', 'AAAH! DIE BRUST!', 'Das gibt einen Striemen!']));
    g.comedy?.bonus('HOSENTRÄGER-SCHNALZER', 70, 7);
    g.ach?.unlock('schnalz');
    if (n.hp <= 0) n.knockOut({ dir: player.forward3(), knock: 1, attacker: player });
  }, 280);
  Audio.play('squeak', n.pos, 0.7);
}

// ================= disco slow-mo =================
function startDisco(g) {
  const F = g.fun2, W = g.world, b = W.bounds;
  F.discoT = 6.5;
  F.discoCD = 35;
  const grp = new THREE.Group();
  const cx = g.player.pos.x, cz = g.player.pos.z, cy = (W.ceilingY || 4) - 0.6;
  grp.position.set(cx, cy, cz);
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.15, flatShading: true, emissive: 0x222222 }));
  grp.add(ball);
  // glowing coloured spots instead of real lights (new lights would make every shader recompile)
  const lights = [0xff3b6b, 0x3bd1ff, 0x7dff3b, 0xffd23b].map((c) => {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: c }));
    grp.add(l);
    return l;
  });
  W.addMesh(grp);
  F.disco = { grp, ball, lights };
  g.slowmo?.(0.55, 6);
  g.hud.banner?.('DISCO-FIEBER!', '#ff3b6b', 1.8);
  g.comedy?.bonus('DISCO', 150, 15);
  g.ach?.unlock('disco');
  for (let i = 0; i < 6; i++) setTimeout(() => Audio.play('ding', null, 1 + (i % 3) * 0.25), i * 220);
  for (const n of g.npcs) {
    if (n.koed || n.aiOverride || n.override) continue;
    n.discoDance = true;
    const ph = rand(0, 6);
    n.aiOverride = (dt, p) => {
      n.desired.set(0, 0, 0);
      const t = n.t * 7 + ph;
      p.lsx = -2.6 + Math.sin(t) * 0.6;
      p.rsx = -0.6 - Math.sin(t) * 0.6;
      p.lex = -0.4;
      p.rex = -1.2;
      p.bz = Math.sin(t * 0.5) * 0.15;
      p.by = Math.abs(Math.sin(t)) * 0.06;
      p.sz = Math.sin(t * 0.5) * 0.2;
      p.nz = Math.sin(t) * 0.2;
      p.lkx = Math.max(0, Math.sin(t)) * 0.5;
      p.rkx = Math.max(0, -Math.sin(t)) * 0.5;
      n.yaw += dt * 1.5;
      return 0;
    };
  }
}
function updateDisco(g, dt) {
  const F = g.fun2;
  F.discoCD -= dt;
  if (!F.disco) return;
  F.discoT -= g.rawDt || dt;
  const t = g.time;
  F.disco.ball.rotation.y += dt * 2;
  F.disco.lights.forEach((l, i) => {
    const a = t * 2.5 + (i / 4) * Math.PI * 2;
    l.position.set(Math.cos(a) * 3, -1.5, Math.sin(a) * 3);
  });
  if (F.discoT <= 0) {
    F.disco.grp.parent?.remove(F.disco.grp);
    F.disco = null;
    for (const n of g.npcs)
      if (n.discoDance) {
        n.discoDance = false;
        n.aiOverride = null;
      }
  }
}

// ================= piñata =================
function pinata(g, boss) {
  boss.pinataDone = true;
  const c = boss.chestPos;
  Audio.play('crack', c, 2);
  Audio.play('boing', c, 1.5);
  Audio.play('crowd', null, 1.8);
  g.particles.spawn(c, { count: 140, colors: [0xff3b6b, 0xffd23b, 0x3bd1ff, 0x7dff3b, 0xc33bff, 0xffffff], speed: 8, up: 5, size: 0.05, life: 3.5, glow: true, gravity: 5 });
  g.particles.spawn(c, { count: 30, colors: [0xffd23b, 0xffe98a], speed: 6, up: 6, size: 0.07, life: 2, glow: true, gravity: 9, bounce: 0.4 });
  g.shakeAt?.(c, 0.7);
  g.hud.banner?.('PIÑATA!!!', '#ff3b6b', 2.2);
  g.comedy?.bonus('BOSS-PIÑATA', 600, 40);
  g.ach?.unlock('pinata');
  for (const it of boss.stuffedAll || []) {
    if (it.isPlayer || it.c) {
      // a person
      it.override = null;
      it.stuckIn = null;
      it.c.root.quaternion.identity();
      it.c.root.rotation.set(0, it.yaw, 0);
      it.c.root.scale.setScalar(it.scale);
      it.vel.set(rand(-6, 6), rand(5, 8), rand(-6, 6));
      it.onGround = false;
      continue;
    }
    if (it.dead) continue;
    g.items.detach(it);
    it.obj.scale.setScalar(1);
    it.stuckIn = null;
    it.vel.set(rand(-7, 7), rand(5, 9), rand(-7, 7));
    it.angVel.set(rand(-14, 14), rand(-14, 14), rand(-14, 14));
  }
  boss.stuffedAll = [];
  boss.stuffed = {};
  boss.crippled = null;
  boss.fat = 0;
  boss.inflate = 0;
  boss.hp = 0;
  boss.knockOut({ dir: V(0, 0, 1), knock: 2, attacker: g.player });
  boss.vel.y = 7;
}

// ================= hit hooks =================
export function fun2OnHit(g, target, info, res) {
  if (!target.c || res?.blocked) return;
  const atk = info.attacker;
  // hanging guests swing harder when hit
  if (target.hang && info.dir) {
    target.hang.vx += info.dir.z * 2.5;
    target.hang.vz -= -info.dir.x * 2.5;
  }
  // a shoe in the face leaves a sole print
  if (info.item?.id === 'schuh' && info.thrown) {
    target.stampMark?.(target.c.head, info.point || target.headPos, 'shoe');
    g.particles.text(target.headPos.add(V(0, 0.55, 0)), pick(['SOHLENABDRUCK!', 'SCHUHWERK!', 'GRÖSSE 46!']), '#ffd27a', 1.2);
    g.comedy?.bonus('SCHUH INS GESICHT', 70, 7);
    g.ach?.unlock('sohle');
  }
  // strong hits knock shoes off
  if (info.dmg >= 18 && !target.shoeLost && chance(0.14) && !target.c.spec.robot) {
    target.shoeLost = true;
    const sp = target.pos.clone().add(V(0, 0.15, 0));
    const it = g.items.spawn('schuh', sp.x, sp.y, sp.z);
    if (it) {
      it.asleep = false;
      it.onGround = false;
      it.vel.set(rand(-2, 2) + (info.dir?.x || 0) * 3, rand(4, 6), rand(-2, 2) + (info.dir?.z || 0) * 3);
      it.angVel.set(rand(-12, 12), rand(-12, 12), rand(-12, 12));
      g.particles.text(sp.clone().add(V(0, 0.4, 0)), 'SCHUH WEG!', '#ffffff', 0.8);
    }
  }
  // teeth fly on hard head hits
  if (info.head && info.dmg >= 14 && chance(0.55)) {
    const hp = target.headPos;
    g.particles.spawn(hp, { count: 2 + Math.floor(Math.random() * 3), color: 0xfffff4, speed: 3, up: 3, size: 0.04, life: 2.2, bounce: 0.5, gravity: 9 });
  }
  if (atk && atk === (window.game?.player || g.player)) {
    // big bouncing combo counter (only for the player sitting at this screen)
    const c = atk.combo || 0;
    const cp = document.getElementById('comboPop');
    if (cp && c >= 3) {
      cp.textContent = c + 'x COMBO';
      cp.style.color = c >= 15 ? '#ff3b6b' : c >= 10 ? '#ff7a3b' : c >= 6 ? '#ffb13b' : '#ffe14a';
      cp.style.opacity = '1';
      cp.animate([{ transform: 'scale(1.6) rotate(-6deg)' }, { transform: 'scale(1) rotate(-3deg)' }], { duration: 180, easing: 'cubic-bezier(.2,1.6,.4,1)' });
      g.fun2.comboShowT = 1.6;
    }
    if (c >= 10 && g.fun2.discoCD <= 0 && !g.fun2.disco) startDisco(g);
  }
}
export function fun2OnKO(g, npc) {
  if (npc.eaten) return;
  const h = npc.headPos.add(V(0, 0.4, 0));
  setTimeout(() => g.state === 'play' && g.particles.text(h, pick(['👻', '👻 tschüss', '💫', '👻 Bye!']), '#ffffff', 1.1), 450);
}


// ================= head clamped in a saloon door =================
export function doorSpot(player) {
  const P = player.game.world.props;
  let best = null, bd = 1.9;
  for (const d of P?.doors || []) {
    if (d.broken || d.clamp) continue;
    const dd = Math.hypot(d.center.x - player.pos.x, d.center.z - player.pos.z);
    if (dd < bd) {
      best = d;
      bd = dd;
    }
  }
  return best;
}
export function clampedDoorNear(player) {
  const P = player.game.world.props;
  for (const d of P?.doors || []) if (d.clamp && Math.hypot(d.center.x - player.pos.x, d.center.z - player.pos.z) < 2.4) return d;
  return null;
}
export function clampInDoor(player, d) {
  const g = player.game, n = player.grab;
  if (!n) return;
  player.grab = null;
  n.grabbedBy = null;
  // victim stands on the player's side, bent over, head poking through the gap
  const side = Math.sign(player.pos.clone().sub(d.center).dot(d.openDir)) || -1;
  const C = { npc: n, hits: 0, t: 0, anim: -1, side };
  d.clamp = C;
  d.o = 0.32 * -side;
  n.attack = null;
  Audio.play('wood', d.center, 1);
  g.particles.text(d.center.clone().add(new THREE.Vector3(0, 1.9, 0)), pick(['EINGEKLEMMT!', 'KOPF REIN!', 'STECKT FEST!']), '#ffd27a', 1.3);
  if (!n.koed) g.bubble(n, pick(['MEIN KOPF STECKT!', 'NICHT DIE TÜR!', 'Mach auf! MACH AUF!']));
  g.comedy?.bonus('EINGEKLEMMT', 60, 6);
  const yaw = Math.atan2(-d.openDir.x * side, -d.openDir.z * side);
  n.override = (dt) => {
    C.t += dt;
    const sc = n.scale || 1;
    n.pos.copy(d.center).addScaledVector(d.openDir, side * 0.62 * sc);
    n.pos.y = 0;
    n.yaw = yaw;
    n.c.root.rotation.set(0, yaw, 0);
    n.vel.set(0, 0, 0);
    const p = resetPose(n.c.pose);
    const w = C.t * (n.koed ? 2 : 13);
    p.sx = 1.05;
    p.nx = -0.25;
    p.lkx = p.rkx = 0.35;
    p.lhx = p.rhx = -0.2;
    p.lsx = -1.0 + Math.sin(w) * 0.9;
    p.rsx = -1.0 - Math.sin(w) * 0.9;
    p.lsz = -0.5;
    p.rsz = 0.5;
    p.sz = Math.sin(w * 0.5) * 0.05;
    applyPose(n.c, dt, 18);
    // slam animation: door flies open, then crashes shut on the head
    if (C.anim >= 0) {
      C.anim += dt;
      const t = C.anim;
      if (t < 0.12) d.o = -side * (0.32 + (1.35 - 0.32) * (t / 0.12));
      else if (t < 0.24) d.o = -side * (1.35 - (1.35 - 0.2) * ((t - 0.12) / 0.12));
      else {
        if (!C.hitDone) doorImpact(g, player, d, n, C);
        d.o = -side * (0.2 + Math.sin((t - 0.24) * 30) * Math.exp(-(t - 0.24) * 8) * 0.12 + Math.min(0.12, (t - 0.24) * 0.6));
        if (t > 0.6) C.anim = -1;
      }
    }
    if (C.t > 12 || n.severed?.head) releaseDoor(g, d, n);
    return true;
  };
}
export function slamDoor(player, d) {
  const C = d.clamp;
  if (!C || C.anim >= 0) return;
  C.anim = 0;
  C.hitDone = false;
  C.slammer = player;
  player.recoil.R = 1;
  Audio.play('whoosh', d.center, 1.4);
}
function doorImpact(g, player, d, n, C) {
  C.hitDone = true;
  C.hits++;
  const head = n.headPos;
  n.hp -= 20;
  n.lastHitBy = player;
  n.squashHit?.(1);
  n.setExpr?.('popeyes', 1);
  n.stampMark?.(n.c.head, head, 'hand');
  Audio.play('wood', head, 2);
  Audio.play('bonk', head, 1.6);
  Audio.play('scream', n.pos, (n.c.spec.voice || 1) * 1.3);
  g.particles.blood(head, d.openDir.clone().multiplyScalar(-C.side), 1.4);
  g.particles.spawn(head, { count: 3, color: 0xfffff4, speed: 3, up: 3, size: 0.04, life: 2, bounce: 0.5, gravity: 9 });
  g.particles.spawn(head, { count: 16, colors: [0x7a4b2a, 0x5a3a1a], speed: 3, up: 2, size: 0.04, life: 1.2 });
  g.particles.text(head.clone().add(new THREE.Vector3(0, 0.6, 0)), pick(['KLONK!', 'TÜRKNALL!', 'BAMM!', 'AUA-TÜR!']), '#ffe14a', 1.1 + C.hits * 0.12);
  g.shakeAt?.(head, 0.35);
  player.trauma = Math.max(player.trauma || 0, 0.3);
  g.comedy?.bonus('TÜR ZU!', 40 + C.hits * 20, 5);
  if (C.hits >= 4) {
    const gore = g.particles.gore === 'blut';
    if (gore && !n.severed?.head && n.sever?.('head', { dir: d.openDir.clone().multiplyScalar(-C.side) })) {
      g.hud.banner?.('TÜRSTEHER-SPEZIAL!', '#ff3b3b', 1.8);
      g.particles.spawn(head, { count: 60, colors: [0x9a0d0d, 0xb81a1a, 0xd9605a], speed: 6, up: 3, size: 0.06, life: 2.5, bounce: 0.2 });
    } else {
      n.hp = 0;
      if (!n.koed) n.knockOut({ dir: d.openDir, knock: 1, attacker: player });
      g.hud.banner?.('AUSGESPERRT!', '#ffd23b', 1.6);
    }
    g.comedy?.bonus('TÜR-FINISHER', 250, 20);
    g.ach?.unlock('tuerknall');
    setTimeout(() => releaseDoor(g, d, n), 500);
  } else if (n.hp <= 0 && !n.koed) n.knockOut({ dir: d.openDir, knock: 0.5, attacker: player });
}
function releaseDoor(g, d, n) {
  if (!d.clamp) return;
  d.clamp = null;
  d.v = 6;
  n.override = null;
  n.c.root.rotation.set(0, n.yaw, 0);
  n.vel.set(0, 1, 0);
  n.onGround = false;
  if (!n.koed) n.knockDown({ dir: d.openDir, knock: 1, attacker: g.player });
}
