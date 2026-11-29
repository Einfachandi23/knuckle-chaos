// Comedy systems: style score, crowd hype, slip traps, chain reactions, bloody footprints
import * as THREE from 'three';
import { rand, pick, chance, clamp, box } from './util.js';
import { Audio } from './audio.js';

const MOVE_PTS = { jab: 10, hook: 15, upper: 30, haymaker: 35, kick: 20, powerkick: 35, jumpkick: 40, schelle: 12, kopfnuss: 25, swing: 20, throw: 20, use: 25 };
export const KITCHEN = ['pfanne', 'machete', 'tablett', 'fisch', 'thunfisch', 'forelle', 'wurst', 'brezel', 'pizza', 'banane', 'herz', 'mass', 'krug'];
export const SMALL_SILLY = ['brezel', 'wurst', 'herz', 'kugel', 'gummihuhn', 'pizza', 'tube', 'sombrero', 'kissen', 'banane', 'schale'];
export const SILLY_FINISH = ['forelle', 'kissen', 'gartenzwerg', 'gummihuhn'];
export const BOTTLES = ['flasche', 'scherbe', 'mass', 'krug', 'tequila'];
export const FURNITURE = ['stuhl', 'hocker', 'fass', 'goldtruhe'];
const RANKS = [[0, 'D'], [800, 'C'], [2000, 'B'], [4000, 'A'], [7000, 'S'], [11000, 'CHAOS-GOTT']];

export class Comedy {
  constructor(game) {
    this.g = game;
    this.reset();
  }
  reset() {
    this.hype = 30;
    this.score = 0;
    this.moves = [];
    this.boringT = 0;
    this.idleT = 0;
    this.giftT = 8;
    this.booT = 0;
    this.puddles = [];
    this.feet = new Map();
    this.chain = { n: 0, t: -99 };
    this.wakeWin = [];
    this.lvl = { fistAttacks: 0, nonKitchen: false, kitchenUsed: false, bottlesBroken: 0, headbuttKOs: 0, fled: 0, dizzies: 0, lavaKOs: 0, dmgFromBoss: 0, finFailStreak: 0, planned: false, maxHype: 30 };
  }
  rank() {
    let r = 'D';
    for (const [min, name] of RANKS) if (this.score >= min) r = name;
    return r;
  }

  // ---------- style ----------
  styleHit(move, info) {
    const g = this.g;
    const recent = this.moves.slice(-3);
    const fresh = !recent.includes(move);
    const same = this.moves.length >= 4 && this.moves.slice(-4).every((m) => m === move);
    let mult = fresh ? 1.6 : 1;
    if (same) {
      mult = 0.3;
      this.boring();
    }
    this.moves.push(move);
    if (this.moves.length > 10) this.moves.shift();
    const pts = Math.round((MOVE_PTS[move] || 10) * mult * (info.head ? 1.3 : 1) * (info.heavy ? 1.2 : 1));
    this.score += pts;
    this.addHype((fresh ? 2.5 : 0.8) * (same ? -1 : 1) + (info.heavy ? 2 : 0));
    this.idleT = 0;
    if (fresh && pts >= 40) g.hud.style(`+${pts} ABWECHSLUNG`);
  }
  boring() {
    const g = this.g;
    if (this.boringT > 0) return;
    this.boringT = 5;
    g.hud.style('LANGWEILIG! Mal was anderes probieren', true);
    Audio.play('boo', null, 0.7);
    g.particles.text(g.player.eyePos().add(g.player.forward3().multiplyScalar(2)), 'GÄHN...', '#9aa3ad', 1);
    this.addHype(-8);
  }
  bonus(label, pts, hype = 0) {
    if (this.g.player?.hatItem) pts = Math.round(pts * 1.25); // style counts double with a hat on
    this.score += pts;
    this.addHype(hype);
    this.g.hud.style(`+${pts} ${label}`);
    this.idleT = 0;
  }
  addHype(v) {
    this.hype = clamp(this.hype + v, 0, 100);
    this.lvl.maxHype = Math.max(this.lvl.maxHype, this.hype);
    if (this.hype >= 100) this.g.ach.unlock('applaus');
  }

  // ---------- crowd ----------
  crowdGift() {
    const g = this.g, p = g.player;
    const fans = g.npcs.filter((n) => !n.koed && (n.state === 'cheer' || n.state === 'idle' || n.state === 'cower') && n.pos.distanceTo(p.pos) < 14);
    const from = fans.length ? pick(fans).pos.clone().setY(1.6) : p.pos.clone().add(new THREE.Vector3(rand(-5, 5), 2.5, rand(-5, 5)));
    const id = pick(['stuhl', 'flasche', 'pfanne', 'kissen', 'gartenzwerg', 'forelle', 'banane', 'baseball', 'konfetti', 'mikrofon', 'mass']);
    const it = g.items.spawn(id, from.x, from.y, from.z);
    if (!it) return;
    const to = p.pos.clone().add(p.forward2().multiplyScalar(1.2));
    const d = to.clone().sub(from);
    const flat = Math.hypot(d.x, d.z);
    const T = clamp(flat / 7, 0.4, 1.2);
    it.asleep = false;
    it.onGround = false;
    it.vel.set(d.x / T, (d.y + 0.5 * g.gravity * T * T) / T, d.z / T);
    it.angVel.set(rand(-6, 6), rand(-6, 6), rand(-6, 6));
    g.hud.toast(`Das Publikum wirft dir etwas zu: ${it.def.name}!`);
    Audio.play('crowd', from, 1);
  }
  crowdTurns() {
    const g = this.g;
    const n = g.npcs.find((x) => !x.koed && (x.state === 'cheer' || x.state === 'idle') && x.temper !== 'coward');
    if (!n) return;
    Audio.play('boo', null, 1);
    g.bubble(n, pick(['Buuuh! Langweilig!', 'Mach mal was Spektakuläres!', 'Das kann ich auch!', 'Gähn!']));
    n.gesture?.('laugh', 1.4);
    n.hatesPlayer = true;
    n.provoke(g.player, true);
  }

  // ---------- slip traps ----------
  puddle(pos, color = '#c9a23a') {
    const g = this.g;
    const y = g.world.groundHeight(pos.x, pos.z, 0.1, pos.y + 0.2, 0.6) + 0.008;
    const m = box(1, 0.012, 1, color, { cast: false, transparent: true, opacity: 0.6, round: false });
    const s = rand(0.7, 1.2);
    m.scale.set(s, 1, s * rand(0.7, 1));
    m.position.set(pos.x, y, pos.z);
    m.rotation.y = rand(0, 6);
    g.scene.add(m);
    this.puddles.push({ mesh: m, x: pos.x, z: pos.z, y, r: 0.45 * s, life: 50 });
    if (this.puddles.length > 25) {
      const o = this.puddles.shift();
      g.scene.remove(o.mesh);
    }
  }
  slipTargets() {
    // ground items that make you slip
    return this.g.items.list.filter((it) => !it.holder && !it.flying && it.onGround !== false && (it.def.slippery || it.id === 'kugel') && it.pos.y < 0.5);
  }
  updateTraps(dt) {
    const g = this.g;
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const p = this.puddles[i];
      p.life -= dt;
      if (p.life < 5) p.mesh.material.opacity = 0.12 * p.life;
      if (p.life <= 0) {
        g.scene.remove(p.mesh);
        this.puddles.splice(i, 1);
      }
    }
    const items = this.slipTargets();
    for (const n of g.npcs) {
      if (n.koed || !n.onGround || n.downT > 0 || n.fakeT > 0 || n.slipCD > 0) continue;
      // only where the action is: close to the player
      if (n.pos.distanceTo(g.player.pos) > 3) continue;
      const sp = Math.hypot(n.vel.x, n.vel.z);
      if (sp < 1.4) continue;
      let trap = null;
      for (const it of items) if (Math.abs(it.pos.x - n.pos.x) < 0.35 && Math.abs(it.pos.z - n.pos.z) < 0.35) trap = it;
      if (!trap) for (const p of this.puddles) if ((p.x - n.pos.x) ** 2 + (p.z - n.pos.z) ** 2 < p.r * p.r && chance(0.55)) trap = p;
      if (trap) this.slip(n, trap);
    }
  }
  slip(n, trap) {
    const g = this.g;
    n.slipCD = 2.5;
    const dir = new THREE.Vector3(n.vel.x, 0, n.vel.z).normalize();
    n.knockDown({ dir, knock: 1, attacker: n.lastHitBy || g.player, slip: true });
    n.vel.addScaledVector(dir, 2.5);
    n.vel.y = 4.5;
    n.tossSpin = rand(-6, 6);
    n.hp -= 6;
    n.say?.('hurt', true);
    g.particles.text(n.headPos.add(new THREE.Vector3(0, 0.5, 0)), pick(['FALLOBST!', 'HUIII!', 'AUSGERUTSCHT!', 'PLUMPS!']), '#ffe14a', 1.1);
    Audio.play('slip', n.pos, 1);
    Audio.play('slap', n.pos, 0.6);
    if (trap.vel) {
      trap.asleep = false;
      trap.onGround = false;
      trap.vel.set(-dir.x * 3 + rand(-1, 1), 2.5, -dir.z * 3 + rand(-1, 1));
    }
    // points only for slips that happen near a player
    if ([g.player, g.remote].some((q) => q && q.pos.distanceTo(n.pos) < 8)) {
      g.ach.unlock('fallobst');
      g.crowdMoment?.(pick(['10!', 'HAHA', '9,9']));
      this.bonus('AUSRUTSCHER', 60, 8);
    }
    if (n.hp <= 0) n.knockOut({ dir, knock: 1, attacker: n.lastHitBy || g.player, slip: true });
  }

  // ---------- chain reactions ----------
  chainKO() {
    const g = this.g;
    if (g.time - this.chain.t < 3) this.chain.n++;
    else this.chain.n = 1;
    this.chain.t = g.time;
    if (this.chain.n >= 2) {
      this.bonus(`KETTENREAKTION x${this.chain.n}`, 50 * this.chain.n, 5);
      g.particles.text(g.player.eyePos().add(g.player.forward3().multiplyScalar(2.5)), `KETTE x${this.chain.n}!`, '#7df3ff', 1.3);
    }
    if (this.chain.n >= 5) g.ach.unlock('nicht_mein_problem');
  }
  wakeCount(n) {
    if (n <= 0) return;
    const t = this.g.time;
    this.wakeWin.push({ t, n });
    this.wakeWin = this.wakeWin.filter((w) => t - w.t < 2);
    if (this.wakeWin.reduce((a, w) => a + w.n, 0) >= 10) this.g.ach.unlock('physik');
  }

  // ---------- bloody footprints ----------
  updateFootprints(dt) {
    const g = this.g;
    if (g.particles.gore !== 'blut') return;
    const pools = g.npcs.filter((n) => n.pool).map((n) => ({ x: n.pool.position.x, z: n.pool.position.z, r: n.pool.scale.x * 0.5 }));
    if (!pools.length) return;
    for (const c of g.characters()) {
      if (c.koed || !c.onGround) continue;
      let f = this.feet.get(c);
      if (!f) this.feet.set(c, (f = { steps: 0, last: c.pos.clone(), side: 1 }));
      for (const p of pools) if ((p.x - c.pos.x) ** 2 + (p.z - c.pos.z) ** 2 < p.r * p.r) f.steps = 12;
      if (f.steps > 0 && f.last.distanceTo(c.pos) > 0.55) {
        const dir = c.pos.clone().sub(f.last).setY(0).normalize();
        const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.11 * f.side);
        f.side *= -1;
        f.steps--;
        f.last.copy(c.pos);
        g.particles.decal(c.pos.x + side.x, c.pos.z + side.z, 0.13, 0x5a0606);
      } else if (f.steps <= 0) f.last.copy(c.pos);
    }
  }

  update(dt) {
    const g = this.g;
    if (g.state !== 'play') return;
    this.boringT -= dt;
    this.idleT += dt;
    if (g.brawlStarted && this.idleT > 5) this.addHype(-dt * 3);
    if (this.hype >= 80) {
      this.giftT -= dt;
      if (this.giftT <= 0) {
        this.giftT = rand(8, 12);
        this.crowdGift();
      }
    }
    if (g.brawlStarted && this.hype <= 12) {
      this.booT += dt;
      if (this.booT > 7) {
        this.booT = 0;
        this.crowdTurns();
      }
    } else this.booT = 0;
    for (const n of g.npcs) n.slipCD = (n.slipCD || 0) - dt;
    this.updateTraps(dt);
    this.updateFootprints(dt);
  }
}
