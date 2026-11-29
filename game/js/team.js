// Multiplayer team moves: two players working on the same victim hit harder and score more.
import * as THREE from 'three';
import { pick } from './util.js';
import { Audio } from './audio.js';

// called before damage is applied; may boost info.dmg. Returns a description for the effects.
export function teamMove(G, target, info) {
  const atk = info.attacker;
  if (!G.remote || !atk?.isPlayer || !target?.c || target.koed) return null;
  const now = G.time;
  let kind = null;
  // partner is holding this guy by the collar
  if (target.grabbedBy && target.grabbedBy !== atk && target.grabbedBy.isPlayer) {
    info.dmg *= 1.6;
    info.knock = (info.knock || 1) * 0.6; // stays in the grip
    kind = 'hold';
  } else {
    const last = target.lastPlayerHit;
    if (last && last.who !== atk && now - last.t < 1.6) {
      info.dmg *= 1.3;
      kind = 'double';
    }
  }
  target.lastPlayerHit = { who: atk, t: now };
  return kind;
}

export function teamMoveFx(G, target, kind, point) {
  const p = (point || target.chestPos).clone().add(new THREE.Vector3(0, 0.6, 0));
  if (kind === 'hold') {
    G.particles.text(p, pick(['FESTHALTEN & DRAUF!', 'TEAMWORK!', 'HALT IHN!']), '#7ab8ff', 1.3);
    G.comedy?.bonus('FESTHALTEN & DRAUF', 70, 7);
  } else {
    G.particles.text(p, pick(['DOPPELSCHLAG!', 'ZU ZWEIT!', 'TAG-TEAM!']), '#7ab8ff', 1.2);
    G.comedy?.bonus('DOPPELSCHLAG', 50, 5);
  }
  G.particles.ring?.(p, 0.9, 0x7ab8ff);
  Audio.play('ding', p, 1.5);
  G.stats.team = (G.stats.team || 0) + 1;
  if (G.stats.team >= 10) G.ach?.unlock('tagteam');
}

// high five: both players press H close together within a second
export function highFiveCheck(G, a, b, aPressed, bPressed) {
  const now = G.time;
  if (aPressed) a.hfT = now;
  if (bPressed) b.hfT = now;
  if (!a.hfT || !b.hfT || a.koed || b.koed) return;
  if (Math.abs(a.hfT - b.hfT) > 1.0 || a.pos.distanceTo(b.pos) > 3.2) return;
  a.hfT = b.hfT = 0;
  const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5).add(new THREE.Vector3(0, 1.9, 0));
  G.particles.spawn(mid, { count: 60, colors: [0xff3b6b, 0xffd23b, 0x3bd1ff, 0x7dff3b, 0xffffff], speed: 4, up: 3, size: 0.04, life: 2, glow: true, gravity: 5 });
  G.particles.ring?.(mid, 1.2, 0xffd23b);
  G.particles.text(mid.clone().add(new THREE.Vector3(0, 0.4, 0)), 'HIGH FIVE!', '#ffd23b', 1.6);
  Audio.play('clap', mid, 1.6);
  Audio.play('crowd', null, 1.2);
  for (const p of [a, b]) {
    p.rage = Math.min(100, (p.rage || 0) + 25);
    p.stamina = 100;
  }
  G.hud.banner('HIGH FIVE! +RAUSCH', '#ffd23b', 1.3);
  if (G.remote) G.remote.game.hud.banner('HIGH FIVE! +RAUSCH', '#ffd23b', 1.3);
  G.comedy?.bonus('HIGH FIVE', 40, 10);
  G.ach?.unlock('highfive');
}
