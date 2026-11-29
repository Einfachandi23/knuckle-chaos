// Special attacks: a meter that fills while fighting. 1 = Schockwelle, 2 = Elektroschocker.
// Shocked enemies twitch with their skeleton flashing (x-ray) and are ripe for a finisher.
import * as THREE from 'three';
import { rand, pick } from './util.js';
import { Audio } from './audio.js';
import { setXray } from './xray.js';

export const SP_COST = 50;

export function gainSpecial(p, amount) {
  if (!p) return;
  const before = p.sp || 0;
  p.sp = Math.min(100, before + amount);
  if (Math.floor(before / SP_COST) < Math.floor(p.sp / SP_COST)) {
    p.game.hud.toast?.(p.sp >= 100 ? 'SPEZIAL VOLL! 1 = Schockwelle · 2 = Elektroschocker' : 'Spezial bereit! 1 = Schockwelle · 2 = Elektroschocker');
    Audio.play('ding', null, 1.8);
  }
}

export function useSpecial(p, kind) {
  const g = p.game;
  if ((p.sp || 0) < SP_COST || p.koed) {
    g.hud.toast?.('Spezial-Leiste noch nicht voll genug');
    return false;
  }
  p.sp -= SP_COST;
  if (kind === 'shock') shockwave(p);
  else taser(p);
  return true;
}

function shockwave(p) {
  const g = p.game, R = 6.5;
  const c = p.pos.clone().add(new THREE.Vector3(0, 0.2, 0));
  for (let i = 0; i < 3; i++) setTimeout(() => g.particles.shockRing?.(c, R * (0.6 + i * 0.25)), i * 90);
  g.particles.spawn(c, { count: 70, colors: [0xffffff, 0xffe9a0, 0xc8b89a], speed: 9, up: 1.5, size: 0.08, sizeVar: 0.7, life: 1.2, gravity: 4 });
  g.particles.text(c.clone().add(new THREE.Vector3(0, 2.4, 0)), 'SCHOCKWELLE!', '#ffd23b', 1.8);
  Audio.play('thud', c, 2.5);
  Audio.play('crack', c, 1.6);
  Audio.play('roar', c, 0.9);
  p.trauma = Math.min(1, (p.trauma || 0) + 0.8);
  p.fovKick = Math.max(p.fovKick || 0, 14);
  g.items.wakeNear(c, R, 7);
  let n = 0;
  for (const o of g.npcs) {
    if (o.koed || o.override) continue;
    const d = o.pos.distanceTo(p.pos);
    if (d > R) continue;
    const k = 1 - d / R;
    const dir = o.pos.clone().sub(p.pos).setY(0).normalize();
    o.knockDown({ dir, knock: 3, attacker: p });
    o.vel.addScaledVector(dir, 5 + k * 10);
    o.vel.y = Math.max(o.vel.y, 3 + k * 4);
    o.tossSpin = rand(-8, 8);
    o.hp -= 10 + k * 25;
    o.lastHitBy = p;
    o.provoke?.(p);
    if (o.hp <= 0) o.knockOut({ dir, knock: 2, attacker: p });
    n++;
  }
  g.comedy?.bonus('SCHOCKWELLE', 60 + n * 30, 10 + n * 2);
  g.ach?.unlock('schockwelle');
}

function taser(p) {
  const g = p.game, eye = p.eyePos(), f = p.forward3();
  let first = null, bd = 7;
  for (const o of g.npcs) {
    if (o.koed || o.override) continue;
    const to = o.chestPos.sub(eye);
    const d = to.length();
    if (d > bd || to.normalize().dot(f) < 0.8) continue;
    first = o;
    bd = d;
  }
  if (!first) {
    p.sp += SP_COST; // nothing in front: no charge wasted
    g.hud.toast?.('Kein Gegner vor dir für den Elektroschocker');
    return;
  }
  // chain lightning: jumps to two more nearby enemies
  const chain = [first];
  for (let k = 0; k < 2; k++) {
    const last = chain[chain.length - 1];
    let nx = null, nd = 3.8;
    for (const o of g.npcs) {
      if (o.koed || o.override || chain.includes(o)) continue;
      const d = o.pos.distanceTo(last.pos);
      if (d < nd) {
        nx = o;
        nd = d;
      }
    }
    if (nx) chain.push(nx);
  }
  let from = eye.clone().addScaledVector(f, 0.5).add(new THREE.Vector3(0, -0.25, 0));
  chain.forEach((o, i) => {
    const to = o.chestPos;
    bolt(g, from, to, i * 0.06);
    from = to;
    o.shockT = 2.6;
    o.stunT = Math.max(o.stunT, 3.2); // dazed long enough for a finisher (X)
    o.attack = null;
    o.hp -= 12;
    o.lastHitBy = p;
    o.provoke?.(p);
    o.setExpr?.('terror', 2.6);
    if (o.hp <= 0) o.knockOut({ dir: f, knock: 1, attacker: p });
    g.particles.spawn(to, { count: 24, colors: [0x7df3ff, 0xffffff, 0x3b8cff], speed: 4, up: 1, size: 0.035, life: 0.6, glow: true, gravity: 0 });
    g.particles.text(to.clone().add(new THREE.Vector3(0, 0.8, 0)), pick(['BZZZT!', 'ZAPP!', 'KRZZZ!']), '#7df3ff', 1.2);
  });
  crackle(first.pos);
  g.comedy?.bonus('ELEKTROSCHOCKER', 60 + chain.length * 40, 12);
  g.ach?.unlock('elektro');
}

// jagged lightning line that flickers for a moment
function bolt(g, a, b, delay = 0) {
  setTimeout(() => {
    const pts = [];
    const N = 12;
    for (let i = 0; i <= N; i++) pts.push(new THREE.Vector3());
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x9ff8ff, transparent: true, opacity: 1, depthTest: false }));
    line.renderOrder = 998;
    line.layers.set(1);
    g.scene.add(line);
    let t = 0;
    const tick = () => {
      t += 0.016;
      const pos = geo.attributes.position;
      for (let i = 0; i <= N; i++) {
        const k = i / N;
        const v = a.clone().lerp(b, k);
        if (i > 0 && i < N) v.add(new THREE.Vector3(rand(-0.18, 0.18), rand(-0.18, 0.18), rand(-0.18, 0.18)));
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
      line.material.opacity = Math.random() < 0.3 ? 0.3 : 1;
      if (t < 0.4) requestAnimationFrame(tick);
      else {
        g.scene.remove(line);
        geo.dispose();
        line.material.dispose();
      }
    };
    tick();
  }, delay * 1000);
}

function crackle(pos) {
  const A = Audio;
  A.play('spark', pos, 1.5);
  if (!A.ctx || !A.noiseBuf) return;
  const t0 = A.ctx.currentTime;
  for (let i = 0; i < 9; i++) {
    const src = A.ctx.createBufferSource();
    src.buffer = A.noiseBuf;
    const f = A.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 2500 + Math.random() * 3000;
    const gn = A.ctx.createGain();
    const st = t0 + i * 0.07 + Math.random() * 0.03;
    gn.gain.setValueAtTime(0, st);
    gn.gain.linearRampToValueAtTime(0.25, st + 0.005);
    gn.gain.exponentialRampToValueAtTime(0.001, st + 0.06);
    src.connect(f).connect(gn).connect(A.sfx);
    src.start(st, Math.random());
    src.stop(st + 0.08);
  }
}

// per frame: shocked enemies twitch with flashing skeletons
export function updateSpecials(g, dt) {
  for (const n of g.npcs) {
    if (!(n.shockT > 0)) continue;
    n.shockT -= g.rawDt || dt;
    n.shockFlick = (n.shockFlick || 0) - (g.rawDt || dt);
    if (n.shockFlick <= 0) {
      n.shockFlick = 0.06 + Math.random() * 0.05;
      setXray(n.c, !n.c.xr?.on);
    }
    n.c.root.rotation.z = (Math.random() - 0.5) * 0.12;
    n.c.root.rotation.x = (Math.random() - 0.5) * 0.08;
    if (n.c.mouth) n.c.mouth.scale.set(1.5, 3 + Math.random(), 1);
    if (Math.random() < dt * 8) g.particles.spawn(n.chestPos, { count: 2, colors: [0x7df3ff, 0xffffff], speed: 2, size: 0.025, life: 0.25, glow: true, gravity: 0 });
    if (n.shockT <= 0) {
      if (!(n.xrayT > 0)) setXray(n.c, false);
      n.c.root.rotation.x = n.c.root.rotation.z = 0;
    }
  }
  updateSpecialHud(g.player);
}

export function updateSpecialHud(p) {
  const el = document.getElementById('spFill');
  if (!el || !p) return;
  const v = p.sp || 0;
  el.style.width = v + '%';
  const wrap = el.parentElement.parentElement;
  wrap.classList.toggle('ready', v >= SP_COST);
  wrap.classList.toggle('full', v >= 100);
}
