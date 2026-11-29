// First-person player: movement, fists, kicks, weapons, throwing, blocking, rage
import * as THREE from 'three';
import { box, rand, clamp, lerp, damp, sampleKeys, easeOut, chance, pick, dampAngle } from './util.js';
import { Audio } from './audio.js';
import { canStuff, stuffTarget, stuff, updateStuffSeq } from './stuff.js';
import { grabTarget, grab, releaseGrab } from './grab.js';
import { hatTarget, putHatOn, wearHat, loseHat } from './hats.js';
import { kickBarrels, karaoke, endRodeo, nearCannon, loadCannon } from './fun.js';
import { bossStuffTarget, stuffBody } from './stuff.js';
import { tapBarrel, playerBurp, hangSpot, hangUp, tableSpot, slamIntoTable, bracesTarget, snapBraces, doorSpot, clampInDoor, clampedDoorNear, slamDoor } from './fun2.js';
import { useSpecial } from './special.js';

const V = () => new THREE.Vector3();

export class Player {
  constructor(game) {
    this.game = game;
    this.isPlayer = true;
    this.name = 'Du';
    this.pos = V();
    this.vel = V();
    this.yaw = 0;
    this.pitch = 0;
    this.radius = 0.32;
    this.height = 1.8;
    this.eye = 1.65;
    this.maxHp = 150;
    this.hp = 150;
    this.stamina = 100;
    this.rage = 0;
    this.rageT = 0;
    this.held = null;
    this.action = null;
    this.blocking = false;
    this.blockStart = 0;
    this.onGround = true;
    this.koed = false;
    this.combo = 0;
    this.comboT = 0;
    this.lastHurt = 99;
    this.staminaUse = 0;
    this.charge = -1;
    this.chargeKind = null;
    this.slapCombo = 0;
    this.slapT = 0;
    this.gloves = false;
    this.bob = 0;
    this.bobAmt = 0;
    this.landDip = 0;
    this.trauma = 0;
    this.hurtTilt = 0;
    this.canHold = true;
    this.knockT = 0;
    this.stunT = 0;
    this.time = 0;
    this.buildViewmodel();
  }

  get alive() {
    return !this.koed;
  }
  get chestPos() {
    return new THREE.Vector3(this.pos.x, this.pos.y + 1.2, this.pos.z);
  }
  get headPos() {
    return new THREE.Vector3(this.pos.x, this.pos.y + 1.6, this.pos.z);
  }
  forward3() {
    return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }
  forward2() {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
  right2() {
    return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }
  eyePos() {
    return new THREE.Vector3(this.pos.x, this.pos.y + this.eye, this.pos.z);
  }

  reset(x, z, yaw) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.hp = this.maxHp;
    this.stamina = 100;
    this.rage = 0;
    this.rageT = 0;
    this.koed = false;
    this.action = null;
    this.held = null;
    this.combo = 0;
    this.charge = -1;
    this.chargeKind = null;
    this.qte = null;
    this.finTarget = null;
    this.slapCombo = 0;
    this.setGloves(false);
    this.clearBlood();
    this.fovKick = 0;
    this.trauma = 0;
    this.hurtTilt = 0;
    this.knockT = 0;
    this.stunT = 0;
    this.vmHand.clear();
  }

  // --------------- viewmodel (first-person arms) ---------------
  buildViewmodel() {
    this.vm = new THREE.Group();
    const SKIN = '#e0ac7e';
    const mkArm = (side) => {
      const g = new THREE.Group();
      const sleeve = box(0.13, 0.13, 0.55, '#5b3a22', { cast: false });
      sleeve.position.set(0, 0, 0.3);
      const cuff = box(0.14, 0.14, 0.06, '#3d2716', { cast: false });
      cuff.position.set(0, 0, 0.04);
      const wrist = box(0.1, 0.1, 0.1, SKIN, { cast: false });
      wrist.position.set(0, 0, -0.02);
      g.add(sleeve, cuff, wrist);
      // hand pivot: all hand variants hang off this so they can squash on impact
      const hand = new THREE.Group();
      hand.position.set(0, 0, -0.06);
      g.add(hand);
      // bare fist
      const fist = new THREE.Group();
      const f1 = box(0.14, 0.13, 0.15, SKIN, { cast: false });
      f1.position.z = -0.06;
      const tape = box(0.145, 0.06, 0.1, '#f1f1f1', { cast: false });
      tape.position.set(0, 0.02, -0.05);
      const knuck = box(0.12, 0.04, 0.03, '#c98f63', { cast: false });
      knuck.position.set(0, 0.035, -0.14);
      const thumb = box(0.05, 0.05, 0.08, '#d9a271', { cast: false });
      thumb.position.set(-side * 0.075, -0.02, -0.06);
      fist.add(f1, tape, knuck, thumb);
      // boxing glove
      const glove = new THREE.Group();
      const gb = box(0.2, 0.19, 0.24, '#d61f1f', { cast: false, emissive: '#3a0000', ei: 0.4 });
      gb.position.set(0, 0.01, -0.08);
      const gt = box(0.18, 0.05, 0.2, '#ff4a4a', { cast: false });
      gt.position.set(0, 0.1, -0.09);
      const gth = box(0.07, 0.09, 0.12, '#c41818', { cast: false });
      gth.position.set(-side * 0.11, -0.02, -0.06);
      const gc = box(0.17, 0.17, 0.09, '#f4f4f4', { cast: false });
      gc.position.set(0, 0, 0.06);
      const lace = box(0.02, 0.02, 0.1, '#111', { cast: false });
      lace.position.set(0, 0.09, 0.06);
      const logo = box(0.1, 0.05, 0.01, '#ffd23b', { cast: false, emissive: '#ffb000', ei: 0.5 });
      logo.position.set(0, 0.02, -0.205);
      glove.add(gb, gt, gth, gc, lace, logo);
      glove.scale.setScalar(0.85);
      // open hand (for slaps): flat palm, spread fingers, thumb out
      const open = new THREE.Group();
      const palm = box(0.15, 0.045, 0.14, SKIN, { cast: false });
      palm.position.z = -0.06;
      const palmIn = box(0.12, 0.01, 0.11, '#e9a08a', { cast: false });
      palmIn.position.set(0, -0.026, -0.06);
      open.add(palm, palmIn);
      for (let i = 0; i < 4; i++) {
        const len = [0.09, 0.105, 0.1, 0.08][i];
        const fg = box(0.03, 0.035, len, SKIN, { cast: false });
        fg.position.set((i - 1.5) * 0.036 * side, 0, -0.13 - len / 2);
        fg.rotation.y = (i - 1.5) * 0.08 * side;
        const nail = box(0.022, 0.006, 0.02, '#f6d0c0', { cast: false });
        nail.position.set(fg.position.x, 0.02, fg.position.z - len / 2 + 0.012);
        open.add(fg, nail);
      }
      const th = box(0.035, 0.035, 0.08, '#d9a271', { cast: false });
      th.position.set(-side * 0.1, 0, -0.06);
      th.rotation.y = side * 0.7;
      open.add(th);
      open.scale.setScalar(1.25);
      hand.add(fist, glove, open);
      g.userData = { hand, fist, glove, open, gloveMat: gb.material, mode: 'fist' };
      return g;
    };
    this.armL = mkArm(-1);
    this.armR = mkArm(1);
    this.vm.add(this.armL, this.armR);
    this.vmHand = new THREE.Group();
    this.vmHand.position.set(0, 0, -0.06);
    this.armR.userData.hand.add(this.vmHand);
    // leg with knee joint
    this.leg = new THREE.Group();
    const thigh = box(0.21, 0.21, 0.48, '#3f5f8f', { cast: false });
    thigh.position.z = -0.24;
    this.knee = new THREE.Group();
    this.knee.position.z = -0.48;
    const kneeCap = box(0.2, 0.2, 0.12, '#36537d', { cast: false });
    const shin = box(0.18, 0.18, 0.42, '#3f5f8f', { cast: false });
    shin.position.z = -0.21;
    const boot = box(0.22, 0.26, 0.2, '#f2f2f2', { cast: false });
    boot.position.set(0, -0.03, -0.46);
    const toe = box(0.22, 0.12, 0.14, '#e8e8e8', { cast: false });
    const stripe = box(0.225, 0.06, 0.16, '#d61f1f', { cast: false });
    stripe.position.set(0, -0.02, -0.46);
    toe.position.set(0, -0.12, -0.5);
    const sole = box(0.23, 0.05, 0.24, '#d61f1f', { cast: false });
    sole.position.set(0, -0.03, -0.58);
    sole.rotation.x = Math.PI / 2;
    this.knee.add(kneeCap, shin, boot, toe, stripe, sole);
    this.leg.add(thigh, this.knee);
    this.leg.visible = false;
    this.vm.add(this.leg);
    this.restL = new THREE.Vector3(-0.27, -0.27, -0.5);
    this.restR = new THREE.Vector3(0.27, -0.27, -0.5);
    this.armL.position.copy(this.restL);
    this.armR.position.copy(this.restR);
    this.leg.position.set(0.08, -1.3, -0.2);
    this.sway = new THREE.Vector2();
    this.recoil = { L: 0, R: 0 };
    this.applyHandModes();
  }

  applyHandModes(slapArm = null) {
    for (const arm of [this.armL, this.armR]) {
      const u = arm.userData;
      if (!u.hand) continue;
      const mode = arm === slapArm ? 'open' : this.gloves ? 'glove' : 'fist';
      if (u.mode === mode) continue;
      u.mode = mode;
      u.fist.visible = mode === 'fist';
      u.glove.visible = mode === 'glove';
      u.open.visible = mode === 'open';
    }
  }

  setGloves(on) {
    this.gloves = on;
    this.gloveAnim = on ? 0 : -1;
    if (this.armL) {
      this.armL.userData.mode = this.armR.userData.mode = null;
      this.applyHandModes();
    }
  }
  // blood specks collect on the hitting hand
  bloodyHand(side) {
    const arm = side === 'L' ? this.armL : this.armR;
    const u = arm.userData;
    u.blood = u.blood || 0;
    if (u.blood > 18) return;
    u.blood++;
    for (const [host, top, front, hw] of [[u.glove, 0.105, -0.205, 0.09], [u.fist, 0.07, -0.14, 0.06]]) {
      const s = rand(0.025, 0.055);
      const onTop = chance(0.5);
      const m = box(s, onTop ? 0.008 : s * rand(0.6, 1.2), onTop ? s : 0.008, chance(0.3) ? '#5a0606' : '#9a0d0d', { cast: false });
      m.position.set(rand(-hw, hw), onTop ? top : rand(-0.06, 0.08), onTop ? rand(-0.17, 0.0) : front);
      host.add(m);
      (u.bloodBits = u.bloodBits || []).push(m);
    }
  }
  clearBlood() {
    for (const arm of [this.armL, this.armR]) {
      const u = arm.userData;
      (u.bloodBits || []).forEach((m) => m.parent && m.parent.remove(m));
      u.bloodBits = [];
      u.blood = 0;
    }
  }
  // directional camera recoil when a hit lands
  camKick(move, strong) {
    const k = strong ? 0.5 : 0.25;
    this.kick = this.kick || { x: 0, y: 0, z: 0 };
    if (move === 'upper') this.kick.x += 0.05 * k;
    else if (move === 'hook') this.kick.y += 0.04 * k;
    else if (move === 'haymaker' || move === 'jab') this.kick.y -= 0.03 * k;
    else if (move === 'schelle') this.kick.z += (this.altSlap ? 0.05 : -0.05);
    else if (move === 'kopfnuss') this.kick.x -= 0.06;
    else this.kick.x -= 0.025 * k;
    this.kick.z += (Math.random() - 0.5) * 0.04 * k;
  }

  putOnGloves() {
    if (this.gloves) return;
    this.setGloves(true);
    Audio.play('bell');
    Audio.play('punch', null, 1.5);
    this.game.hud.banner('BOXHANDSCHUHE AN!', '#ff4a4a', 1.4);
  }

  equip(it) {
    if (this.held) this.dropHeld();
    this.held = it;
    it.reserved = false;
    this.game.items.attach(it, this.vmHand, this);
    // point item forward/up in view
    it.obj.rotation.set(-Math.PI / 2 + 0.5, 0, 0);
    if (it.def.food || it.def.upright) it.obj.rotation.set(0, 0, 0);
    if (it.def.twoHand) it.obj.rotation.set(-Math.PI / 2 + 0.9, 0, 0.2);
    if (it.def.beat) {
      it.obj.rotation.set(0.35, 0.4, 0);
      it.obj.scale.setScalar(1.8);
    }
    Audio.play('pickup');
    this.game.hud.toast(`${it.def.name}`);
  }
  onItemBroken(it) {
    if (this.held === it) this.held = null;
  }
  dropHeld(throwIt = false) {
    const it = this.held;
    if (!it) return;
    this.held = null;
    const f = this.forward3();
    const from = this.eyePos().add(f.clone().multiplyScalar(0.6)).add(this.right2().multiplyScalar(0.2));
    from.y -= 0.2;
    // keep out of walls
    const w = this.game.world.pointInSolid(from.x, from.y, from.z, 0.05);
    if (w) from.copy(this.eyePos()).add(new THREE.Vector3(0, -0.3, 0));
    if (throwIt) {
      const pw = this.action?.power ?? 0.5;
      const sp = (it.def.superHeavy ? 9 : it.def.heavy ? 13 : 19) * (0.55 + pw * 0.95) * (this.rageT > 0 ? 1.4 : 1);
      if (pw > 0.9) this.game.particles.text(from.clone().add(f.clone().multiplyScalar(1.5)), pick(['VOLLGAS!', 'ZIIIEL!', 'HUI!']), '#7df3ff', 0.8);
      this.game.items.throwItem(it, from, f, sp, this);
      it.trail = true;
      const cm = this.game.comedy;
      if (cm) {
        if (['pfanne', 'machete', 'tablett', 'fisch', 'thunfisch', 'forelle', 'wurst', 'brezel', 'pizza', 'banane', 'herz', 'mass', 'krug'].includes(it.id)) cm.lvl.kitchenUsed = true;
        else cm.lvl.nonKitchen = true;
      }
      it.vel.add(new THREE.Vector3(this.vel.x, 0, this.vel.z).multiplyScalar(0.5));
      Audio.play('whoosh', null, 1.5);
    } else {
      this.game.items.detach(it, from);
      it.vel.copy(f).multiplyScalar(2).add(new THREE.Vector3(0, 1, 0));
    }
  }

  // --------------- input -> actions ---------------
  startAction(type, opts = {}) {
    const it = this.held;
    const tired = this.stamina < 10 ? 1.35 : 1;
    const p = opts.power || 0;
    const A = {
      jab: { dur: 0.3, hit: 0.09, cost: 5 },
      haymaker: { dur: 0.5, hit: 0.14, cost: 10 + 14 * p },
      hook: { dur: 0.44, hit: 0.15, cost: 8 },
      upper: { dur: 0.48, hit: 0.13, cost: 10 + 15 * (opts.charge || 0) },
      kick: { dur: 0.55, hit: 0.18, cost: 10 },
      powerkick: { dur: 0.62, hit: 0.16, cost: 14 + 12 * p },
      jumpkick: { dur: 0.7, hit: 0.1, cost: 14 },
      schelle: { dur: 0.24, hit: 0.07, cost: 3 },
      kopfnuss: { dur: 0.48, hit: 0.16, cost: 8 },
      swing: { dur: it ? it.def.speed * 1.15 + (it.def.twoHand ? 0.1 : 0) : 0.4, hit: 0, cost: (it?.def.heavy ? 14 : 8) + 8 * p },
      throw: { dur: 0.38, hit: 0.1, cost: 6 + 8 * p },
      use: { dur: 0.5, hit: 0.15, cost: 4 },
      eat: { dur: 0.85, hit: 0.5, cost: 0 },
    }[type];
    if (type === 'swing') A.hit = A.dur * 0.42;
    // the victim sees it coming: eyes go wide just before impact
    if (['jab', 'hook', 'upper', 'haymaker', 'kick', 'powerkick', 'jumpkick', 'kopfnuss', 'schelle', 'swing'].includes(type)) {
      const f2 = this.forward2();
      for (const n of this.game.npcs) {
        if (n.koed) continue;
        const dx = n.pos.x - this.pos.x, dz = n.pos.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d < 2.4 && (dx * f2.x + dz * f2.z) / (d || 1) > 0.75) n.setExpr?.('surprised', 0.25);
      }
    }
    if (['jab', 'hook', 'upper', 'haymaker'].includes(type) && this.game.comedy) this.game.comedy.lvl.fistAttacks++;
    this.action = { type, t: 0, done: false, ...A, ...opts };
    this.action.dur *= tired;
    this.action.hit *= tired;
    this.useStamina(A.cost);
    if (type !== 'eat' && type !== 'throw') Audio.play('whoosh', null, ['upper', 'swing', 'haymaker', 'powerkick', 'jumpkick'].includes(type) ? 1.4 + p : 0.9);
    if (type === 'jumpkick') {
      const f = this.forward2();
      this.vel.x += f.x * 6;
      this.vel.z += f.z * 6;
      this.vel.y = Math.max(this.vel.y, 2.5);
      Audio.play('grunt', null, 1.6);
    }
    if (type === 'schelle') {
      this.slapCombo = this.slapT > 0 ? this.slapCombo + 1 : 1;
      this.slapT = 0.8;
      this.altSlap = !this.altSlap;
    }
    this.altPunch = !this.altPunch;
  }
  useStamina(v) {
    this.stamina = Math.max(0, this.stamina - v);
    this.staminaUse = 0.7;
  }

  // charge power 0..1 for the active hold
  chargePower() {
    if (this.chargeKind === null) return 0;
    const th = { L: 0.18, R: 0.22, F: 0.2, T: 0.12, S: 0.15 }[this.chargeKind];
    return clamp((this.charge - th) / 0.85, 0, 1);
  }

  // ---------------- quick-time finishers ----------------
  findFinisher() {
    if (this.koed || this.qte || this.stuffSeq || this.action) return null;
    const f = this.forward2();
    let best = null, bd = 2.1;
    for (const n of this.game.npcs) {
      if (n.koed || n.qteCD > 0 || n.qteLock) continue;
      const weak = n.hp <= n.maxHp * (n.boss ? 0.15 : 0.32) || n.downT > 0 || n.stunT > 0.3;
      if (!weak) continue;
      const dx = n.pos.x - this.pos.x, dz = n.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > bd || Math.abs(n.pos.y - this.pos.y) > 1) continue;
      if ((dx * f.x + dz * f.z) / (d || 1) < 0.7) continue;
      best = n;
      bd = d;
    }
    return best;
  }

  startQTE(n) {
    const g = this.game;
    const letters = ['KeyQ', 'KeyE', 'KeyF', 'KeyR', 'KeyC', 'KeyV', 'KeyG', 'KeyH', 'KeyZ', 'KeyB'].sort(() => Math.random() - 0.5);
    const gore = g.particles.gore === 'blut';
    let types = gore ? ['herz', 'herz', 'arm', 'kopf'] : ['wumms'];
    if (n.severed?.head) types = types.filter((t) => t !== 'kopf');
    if (n.severed?.armL && n.severed?.armR) types = types.filter((t) => t !== 'arm');
    if (!types.length) types = ['herz'];
    // close to a wall or counter? slam them into it
    if (gore || true) {
      const c = n.chestPos;
      for (let a = 0; a < 8; a++) {
        const v = new THREE.Vector3(Math.cos((a / 8) * Math.PI * 2), 0, Math.sin((a / 8) * Math.PI * 2));
        const q = c.clone().addScaledVector(v, 1.1);
        q.y = n.pos.y + 1.0;
        if (g.world.pointInSolid(q.x, q.y, q.z, 0)) {
          types.push('wand', 'wand');
          n.wallDir = v;
          break;
        }
      }
    }
    // step right up to the victim
    const away = this.pos.clone().sub(n.pos).setY(0);
    if (away.lengthSq() < 0.01) away.set(0, 0, 1);
    away.normalize();
    const stand = n.pos.clone().addScaledVector(away, 0.9);
    stand.y = this.pos.y;
    g.world.resolveCircle(stand, this.radius, stand.y, this.height);
    this.qte = {
      npc: n, keys: letters.slice(0, n.boss ? 4 : 3), idx: 0, keyT: 0, per: n.boss ? 0.95 : 1.25, type: pick(types), phase: 'input',
      from: this.pos.clone(), to: stand, snapT: 0, spots: [0, 1, 2, 3].map(() => [rand(-16, 16), rand(-10, 8)]), shake: 0,
    };
    this.lastFinVictim = n;
    n.qteLock = true;
    n.attack = null;
    n.downT = 0;
    this.chargeKind = null;
    this.charge = -1;
    this.action = null;
    this.blocking = false;
    this.vel.set(0, 0, 0);
    g.timeScale = 0.08;
    g.slowT = 999;
    Audio.play('heartbeat');
    Audio.play('whoosh', null, 2);
    g.hud.cinema(true);
    // heart rip: the victim turns into a living x-ray, heart pounding inside
    if (this.qte.type === 'herz') {
      n.xrayView(30);
      Audio.play('crack', n.pos, 0.6);
    }
  }

  updateQTE(input) {
    const q = this.qte, g = this.game, n = q.npc;
    const dt = g.rawDt || 1 / 60;
    // glide in front of the victim and lock the view on them
    q.snapT = Math.min(1, q.snapT + dt * 6);
    this.pos.lerpVectors(q.from, q.to, easeOut(q.snapT));
    const h = q.type === 'kopf' ? n.headPos : n.chestPos;
    const dx = h.x - this.pos.x, dz = h.z - this.pos.z;
    this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz) + Math.PI, 14, dt);
    this.pitch = damp(this.pitch, Math.atan2(h.y - (this.pos.y + this.eye), Math.hypot(dx, dz)), 14, dt);
    this.fovKick = Math.max(this.fovKick || 0, 16);
    q.shake = Math.max(0, q.shake - dt * 3);
    this.trauma = Math.max(this.trauma, q.shake * 0.5);
    if (q.phase === 'input') {
      if (n.koed) return this.endQTE();
      q.keyT += dt;
      const titles = { herz: 'HERZ RAUSREISSEN', arm: 'ARM ABREISSEN', kopf: 'KOPF ABREISSEN', wumms: 'MEGA-UPPERCUT', wand: 'GEGEN DIE WAND KLATSCHEN' };
      g.hud.showQTE(titles[q.type], q.keys, q.idx, 1 - q.keyT / q.per, q.spots[q.idx]);
      if (Math.floor(q.keyT * 3) !== q.beat) {
        q.beat = Math.floor(q.keyT * 3);
        Audio.play('heartbeat');
      }
      for (const code of input.press) {
        if (!code.startsWith('Key') || ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) continue;
        if (code === q.keys[q.idx]) {
          q.idx++;
          q.keyT = 0;
          q.shake = 1;
          g.hud.qtePop(true);
          Audio.play('punch', null, 1 + q.idx * 0.35);
          n.finisherTug(q.type, q.idx, this);
          g.hitstop = 0.05;
          g.caPulse = 0.6;
          if (q.idx >= q.keys.length) return this.qteSuccess();
        } else return this.qteFail();
      }
      if (q.keyT > q.per) return this.qteFail();
    } else {
      if (!q.fired && this.action && this.action.t >= 0.3) {
        q.fired = true;
        const it = n.finisher(q.type, this);
        if (it) this.equip(it);
        const txt = { herz: 'HERZLOS!', arm: 'ARM AB!', kopf: 'KOPFLOS!', wumms: 'ABFLUG!', wand: 'WANDKLATSCHER!' }[q.type];
        if (q.type === 'herz') {
          g.ach?.unlock('herzlos');
          setTimeout(() => Audio.duck(1.3), 250);
          setTimeout(() => g.particles.text(this.eyePos().add(this.forward3().multiplyScalar(1.6)), '...', '#ffffff', 1.2), 400);
        }
        if (chance(0.4)) g.crowdMoment(pick(['10!', '11/10', 'WOW', '100!']));
        g.comedy?.bonus('FINISHER', 250, 25);
        g.hud.banner(txt, '#ff2a2a', 1.8);
        g.hud.splat(q.type === 'wumms' ? 0 : 3);
        g.hitstop = 0.12;
        g.caPulse = 0.5;
        q.shake = 0.9;
        this.fovKick = 14;
        this.recoil.R = 1;
        Audio.play('crowd', null, 1.6);
        g.stats.finishers = (g.stats.finishers || 0) + 1;
        this.rage = Math.min(100, this.rage + 30);
        g.timeScale = 0.3;
        g.slowT = 0.8;
      }
      if (!this.action || this.action.type !== 'finisher') this.endQTE();
    }
  }

  qteSuccess() {
    const q = this.qte, g = this.game;
    if (g.comedy) g.comedy.lvl.finFailStreak = 0;
    q.phase = 'exec';
    g.hud.hideQTE();
    if (this.held && q.type !== 'wumms') this.dropHeld(false);
    this.action = { type: 'finisher', ftype: q.type, t: 0, dur: 1.6, hit: 99, done: true };
    g.timeScale = 0.5;
    g.slowT = 999;
    Audio.play('heartbeat');
    Audio.play('whoosh', null, 2.4);
  }

  qteFail() {
    const q = this.qte, g = this.game, n = q.npc;
    g.hud.qtePop(false);
    this.endQTE();
    n.qteCD = 5;
    n.provoke(this);
    g.hud.banner(pick(['DANEBEN!', 'HOPPLA!', 'AUSGERUTSCHT!', 'PEINLICH!']), '#9aa3ad', 1.1);
    const dir = this.pos.clone().sub(n.pos).setY(0).normalize();
    this.invulnT = 0;
    // you trip over your own feet, the crowd loves it
    this.tripT = 1.1;
    this.vel.addScaledVector(dir, 3);
    this.vel.y = 3;
    this.trauma = Math.min(1, this.trauma + 0.5);
    Audio.play('boing', null, 1.2);
    Audio.play('crowd', null, 1);
    n.gesture?.('laugh', 1.6);
    n.say?.('taunt', true);
    if (g.comedy) {
      g.comedy.addHype(4);
      g.comedy.lvl.finFailStreak++;
      if (g.comedy.lvl.finFailStreak >= 3) g.comedy.lvl.planned = true;
    }
  }

  endQTE() {
    const g = this.game;
    if (this.qte?.npc) {
      this.qte.npc.qteLock = false;
      if (this.qte.npc.xrayT > 0.7) this.qte.npc.xrayT = 0.7;
    }
    this.qte = null;
    this.invulnT = 0.6; // short grace period after a finisher
    g.timeScale = 1;
    g.slowT = 0;
    g.hud.hideQTE();
    g.hud.cinema(false);
  }

  handleInput(input, dt) {
    if (this.koed) return;
    const g = this.game;
    if (this.qte) return this.updateQTE(input);
    if (this.stuffSeq) return updateStuffSeq(this, this.game.rawDt || dt);
    if (this.rodeo && input.pressed('Space')) return endRodeo(g, false);
    if (this.grab) {
      if (!g.npcs.includes(this.grab) || this.grab.grabbedBy !== this) this.grab = null;
      else if (input.pressed('KeyB')) {
        const can = nearCannon(this);
        if (can) return loadCannon(this, can);
        const bt = this.grab.koed && bossStuffTarget(this);
        if (bt) return stuffBody(this, bt.npc, bt.where);
        const ds = doorSpot(this);
        if (ds) return clampInDoor(this, ds);
        const hs = hangSpot(this);
        if (hs) return hangUp(this, hs);
        const ts = tableSpot(this);
        if (ts) return slamIntoTable(this, ts);
      }
      else if (input.pressed('KeyG') || input.pressed('KeyE')) return releaseGrab(this, 'drop');
      else if (input.pressed('Mouse2')) return releaseGrab(this, 'throw');
      else if (input.pressed('KeyF')) return releaseGrab(this, 'kick');
    }
    if (input.pressed('KeyX') && this.finTarget && !this.action) return this.startQTE(this.finTarget);
    const busy = this.action && this.action.t < this.action.dur * 0.75;
    this.slapT -= dt;
    // block
    const wantBlock = input.down('KeyQ') || input.mouse[1];
    if (wantBlock && !this.action && this.stamina > 2 && this.chargeKind === null) {
      if (!this.blocking) this.blockStart = this.time;
      this.blocking = true;
    } else this.blocking = false;
    if (this.blocking) {
      this.stamina = Math.max(0, this.stamina - 6 * dt);
      this.staminaUse = 0.4;
    }
    // ---- charged inputs: press starts, release fires ----
    const TH = { L: 0.18, R: 0.22, F: 0.2, T: 0.12, S: 0.15 };
    const holding = { L: () => input.mouse[0], S: () => input.mouse[0], R: () => input.mouse[2], T: () => input.mouse[2], F: () => input.down('KeyF') };
    if (this.chargeKind !== null) {
      if (holding[this.chargeKind]()) {
        const before = this.chargePower();
        this.charge += dt;
        if (before < 1 && this.chargePower() >= 1) {
          Audio.play('pickup');
          g.particles.spawn(this.eyePos().add(this.forward3().multiplyScalar(0.6)), { count: 8, color: 0xffd23b, speed: 1.5, size: 0.02, life: 0.3, glow: true, gravity: 0 });
        }
        if (this.chargePower() >= 1) this.trauma = Math.max(this.trauma, 0.12);
      } else {
        const kind = this.chargeKind, pw = this.chargePower(), tap = this.charge < TH[kind];
        this.chargeKind = null;
        this.charge = -1;
        if (kind === 'L') tap ? this.startAction('jab') : this.startAction('haymaker', { power: pw });
        else if (kind === 'R') tap ? this.startAction('hook') : this.startAction('upper', { charge: pw });
        else if (kind === 'F') tap ? this.startAction('kick') : this.startAction('powerkick', { power: pw });
        else if (kind === 'T' && this.held) this.startAction('throw', { power: tap ? 0.25 : 0.25 + pw * 0.75 });
        else if (kind === 'S' && this.held) this.startAction('swing', { power: tap ? 0 : pw });
      }
      return;
    }
    if (busy || this.blocking) return;
    const beginCharge = (k) => {
      this.chargeKind = k;
      this.charge = 0;
    };
    if (input.pressed('Mouse0')) {
      if (this.held) this.held.def.food ? this.startAction('eat') : this.held.def.use ? this.startAction('use') : beginCharge('S');
      else beginCharge('L');
    } else if (input.pressed('Mouse2')) {
      beginCharge(this.held ? 'T' : 'R');
    } else if (input.pressed('KeyF')) {
      if (!this.onGround) this.startAction('jumpkick');
      else beginCharge('F');
    } else if (input.pressed('KeyV')) {
      this.startAction('schelle');
    } else if (input.pressed('KeyC')) {
      this.startAction('kopfnuss');
    } else if (input.pressed('KeyE')) {
      const it = g.items.findPickup(this.eyePos(), this.forward3());
      if (it) this.equip(it);
      else if (this.held) this.dropHeld(false);
    } else if (input.pressed('Digit1')) {
      useSpecial(this, 'shock');
    } else if (input.pressed('Digit2')) {
      useSpecial(this, 'taser');
    } else if (input.pressed('KeyB') && !this.held && !this.grab && clampedDoorNear(this)) {
      slamDoor(this, clampedDoorNear(this));
    } else if (input.pressed('KeyB') && !this.held && !this.grab) {
      const bt = bracesTarget(this);
      if (bt) snapBraces(this, bt);
    } else if (input.pressed('KeyB') && this.held?.def.hat) {
      const ht = hatTarget(this);
      if (ht) {
        const it = this.held;
        this.held = null;
        putHatOn(g, ht, it);
        this.recoil.R = 1;
      } else wearHat(this, this.held);
    } else if (input.pressed('KeyB') && this.held) {
      const tg = canStuff(this.held) && stuffTarget(this);
      if (tg) {
        stuff(this, tg.npc, tg.where);
        this.recoil.R = 1;
        Audio.play('whoosh', null, 1.4);
      } else g.hud.toast(canStuff(this.held) ? 'Niemand in Reichweite' : 'Zu groß zum Reinstopfen');
    } else if (input.pressed('KeyG') && !this.held && !this.grab) {
      const tg = grabTarget(this);
      if (tg) grab(this, tg);
    } else if (input.pressed('KeyG') && this.held) {
      this.dropHeld(false);
    } else if (input.pressed('KeyR') && this.rage >= 100 && this.rageT <= 0) {
      this.rageT = 10;
      this.rage = 0;
      Audio.play('rage');
      g.hud.banner('RAUSCH!', '#ff3b3b');
      g.slowmo(0.35, 0.5);
      this.trauma = Math.min(1, this.trauma + 0.6);
    }
  }

  // --------------- melee resolution ---------------
  doMelee(kind) {
    const g = this.game;
    if ((kind === 'kick' || kind === 'powerkick') && kickBarrels(this)) return true;
    if (kind === 'swing' && this.held && tapBarrel(this)) return true;
    const eye = this.eyePos();
    const f = this.forward3();
    const it = kind === 'swing' ? this.held : null;
    const rage = this.rageT > 0;
    let reach = it ? it.def.reach : ['kick', 'powerkick', 'jumpkick'].includes(kind) ? 1.9 : kind === 'kopfnuss' ? 1.3 : 1.55;
    const maxTargets = it && it.def.twoHand ? 3 : 1;
    // candidates
    const cands = [];
    for (const n of g.npcs) {
      const pts = n.koed || n.downT > 0
        ? [{ p: n.pos.clone().setY(n.pos.y + 0.25), head: false, r: 0.5 }]
        : [
            { p: n.headPos, head: true, r: 0.22 * n.scale },
            { p: n.chestPos, head: false, r: 0.36 * n.scale },
            { p: n.pos.clone().setY(n.pos.y + 0.6 * n.scale), head: false, r: 0.3 * n.scale },
          ];
      let best = null;
      for (const pt of pts) {
        const to = pt.p.clone().sub(eye);
        const t = to.dot(f);
        if (t < 0 || t > reach + pt.r) continue;
        const closest = eye.clone().addScaledVector(f, t);
        const miss = closest.distanceTo(pt.p);
        const tol = pt.r + 0.22 + (['kick', 'powerkick', 'jumpkick'].includes(kind) ? 0.3 : 0) + (it && it.def.twoHand ? 0.25 : 0);
        if (miss > tol) continue;
        const score = miss / tol + t * 0.1 - (pt.head ? 0.15 : 0);
        if (!best || score < best.score) best = { npc: n, head: pt.head, t, score, point: pt.p.clone().lerp(closest, 0.5) };
      }
      if (best) cands.push(best);
    }
    cands.sort((a, b) => a.score - b.score);
    // prefer standing people over bodies
    cands.sort((a, b) => (a.npc.koed ? 1 : 0) - (b.npc.koed ? 1 : 0));
    const hits = cands.slice(0, maxTargets);
    const impact = eye.clone().addScaledVector(f, reach * 0.8);
    // world impact (walls / props)
    if (!hits.length) {
      if (g.world.pointInSolid(impact.x, impact.y, impact.z, 0.1)) {
        Audio.play(it ? it.def.hitSfx || 'wood' : 'thud', impact, 0.6);
        g.particles.spawn(impact, { count: 6, color: 0xc8b090, speed: 2, size: 0.04, life: 0.6 });
        this.trauma = Math.min(1, this.trauma + 0.1);
      }
      g.items.wakeNear(impact, 0.6, 2.5);
      if (kind === 'swing' && it && it.def.fragile && g.world.pointInSolid(impact.x, impact.y, impact.z, 0.15)) g.items.breakItem(it);
      if (['kick', 'powerkick', 'jumpkick', 'haymaker'].includes(kind) && chance(0.45)) g.missFail();
      return false;
    }
    g.items.wakeNear(impact, 0.5, 2);
    for (const h of hits) {
      let dmg, knock, launch = 0;
      switch (kind) {
        case 'jab':
          dmg = 9;
          knock = 0.9;
          break;
        case 'hook':
          dmg = 15;
          knock = 1.5;
          break;
        case 'upper': {
          const c = this.action.charge || 0;
          dmg = 13 + 30 * c;
          knock = 1.2 + 2.2 * c;
          launch = 2 + 6 * c;
          break;
        }
        case 'kick':
          dmg = 12;
          knock = 3.2;
          launch = 1;
          break;
        case 'jumpkick':
          dmg = 24;
          knock = 5.5;
          launch = 3.5;
          break;
        case 'haymaker': {
          const p = this.action.power || 0;
          dmg = 16 + 26 * p;
          knock = 1.8 + 3.8 * p;
          launch = 1 + 5 * p;
          break;
        }
        case 'powerkick': {
          const p = this.action.power || 0;
          dmg = 14 + 20 * p;
          knock = 4 + 6.5 * p;
          launch = 2 + 4 * p;
          break;
        }
        case 'schelle': {
          const fin = this.slapCombo >= 5;
          dmg = fin ? 24 : 4 + this.slapCombo;
          knock = fin ? 5 : 0.5;
          launch = fin ? 4 : 0;
          break;
        }
        case 'kopfnuss':
          dmg = 15;
          knock = 1.4;
          break;
        case 'swing': {
          const p = this.action.power || 0;
          dmg = it.def.dmg * (1 + 0.8 * p);
          knock = it.def.knock * (1 + p);
          launch = (it.def.heavy ? 2 : 0) + 3 * p;
          break;
        }
      }
      // boxing gloves: punches send people flying a bit further
      if (this.gloves && ['jab', 'hook', 'upper', 'haymaker'].includes(kind)) knock *= 1.35;
      if (this.stamina < 10) dmg *= 0.65;
      if (rage) {
        dmg *= 2;
        knock *= 2.5;
        launch += 3;
      }
      const isCounter = this.counterT > 0 && kind !== 'swing';
      if (isCounter) {
        dmg *= 2.5;
        knock *= 1.5;
        this.counterT = 0;
        this.knochenbrecher(h.npc, h.point);
      }
      const dir = h.npc.pos.clone().sub(this.pos).setY(0).normalize();
      if (dir.lengthSq() < 0.01) dir.copy(this.forward2());
      const res = g.hit(h.npc, {
        dmg: dmg * (h.head ? 1.5 : 1),
        dir,
        knock,
        launch,
        attacker: this,
        head: h.head,
        item: it,
        kick: ['kick', 'powerkick', 'jumpkick'].includes(kind),
        point: h.point,
        heavy: ['upper', 'haymaker', 'powerkick', 'jumpkick', 'kopfnuss'].includes(kind) || rage || (it && it.def.heavy),
        slap: kind === 'schelle',
        spin: kind === 'schelle' ? (this.altSlap ? 1 : -1) * (6 + this.slapCombo * 4) : 0,
        stun: kind === 'kopfnuss' ? 1.6 : kind === 'schelle' && this.slapCombo >= 3 ? 0.8 : undefined,
        gloves: this.gloves && !it,
        power: this.action.power || this.action.charge || 0,
        move: kind,
      });
      if (res && !res.blocked) {
        this.funText(kind, h.point, h.npc);
        g.comedy?.styleHit(it ? 'swing' : kind, { head: h.head, heavy: isCounter || ['upper', 'haymaker', 'powerkick', 'jumpkick'].includes(kind) });
        if (g.comedy) {
          if (it && ['pfanne', 'machete', 'tablett', 'fisch', 'thunfisch', 'forelle', 'wurst', 'brezel', 'pizza', 'banane', 'herz', 'mass', 'krug'].includes(it.id)) g.comedy.lvl.kitchenUsed = true;
          else g.comedy.lvl.nonKitchen = true;
        }
        if (kind === 'schelle') g.ach?.unlock('erste_schelle');
      }
      if (res) {
        const leftHand = kind === 'jab' || kind === 'haymaker' || (kind === 'schelle' && !this.altSlap);
        this.recoil[leftHand ? 'L' : 'R'] = res.blocked ? 0.6 : 1;
      }
      if (res && !res.blocked) {
        this.rage = Math.min(100, this.rage + (rage ? 0 : dmg * 0.55));
        this.combo++;
        this.comboT = 1.6;
        const callout = { 5: 'BRUTAL!', 10: 'GNADENLOS!', 15: 'CHAOS-KÖNIG!', 20: 'UNAUFHALTSAM!', 30: 'LEGENDÄR!' }[this.combo];
        if (callout) {
          g.hud.banner(callout, '#7df3ff', 1);
          Audio.play('crowd', null, 1);
        }
        g.stats.maxCombo = Math.max(g.stats.maxCombo, this.combo);
      }
    }
    // durability
    if (it) {
      it.durability -= 1;
      if (it.def.fragile || it.durability <= 0) g.items.breakItem(it);
      else if (it.def.hitSfx === 'squeak') Audio.play('squeak');
    }
    return true;
  }

  // perfect parry follow-up: x-ray flash, cracked jaw, disarmed
  knochenbrecher(npc, point) {
    const g = this.game;
    npc.xrayView(0.9);
    g.slowmo(0.2, 0.6);
    Audio.play('crack', point, 1.5);
    Audio.play('crowd', null, 1.3);
    g.particles.text(point.clone().add(new THREE.Vector3(0, 0.6, 0)), pick(['KNOCHENBRUCH!', 'KIEFER AB!', 'KNACKS!']), '#ffffff', 1.5);
    g.ach?.unlock('konter');
    g.comedy?.bonus('KNOCHENBRECHER', 150, 12);
    if (npc.c.mouth) {
      npc.c.mouth.rotation.z = 0.5;
      npc.c.mouth.position.x += 0.04;
    }
    if (npc.held) npc.drop();
    npc.canHold = false;
    npc.stunT = Math.max(npc.stunT, 1.5);
  }

  // special items: confetti cannon blinds, microphone screams
  useItem() {
    const g = this.game, it = this.held;
    if (!it) return;
    const eye = this.eyePos(), f = this.forward3();
    if (it.def.use === 'confetti') {
      g.particles.spawn(eye.clone().addScaledVector(f, 0.6), { count: 90, colors: [0xff3b6b, 0xffd23b, 0x3bd1ff, 0x7dff3b, 0xc33bff], speed: 7, up: 1, size: 0.04, life: 3, dir: f, spread: 0.5, glow: true, gravity: 4 });
      Audio.play('bonk', null, 1.2);
      Audio.play('crowd', null, 0.8);
      let n = 0;
      for (const npc of g.npcs) {
        if (npc.koed) continue;
        const to = npc.chestPos.sub(eye);
        const d = to.length();
        if (d < 4.5 && to.normalize().dot(f) > 0.7) {
          npc.stunT = Math.max(npc.stunT, 2.5);
          npc.attack = null;
          npc.setExpr('surprised', 0.8);
          g.particles.text(npc.headPos.add(new THREE.Vector3(0, 0.5, 0)), 'GEBLENDET!', '#ff8ab0', 1);
          n++;
        }
      }
      if (n) g.comedy?.bonus('KONFETTI', 40 * n, 4 + n * 2);
    } else if (it.def.use === 'scream') {
      karaoke(this);
    } else if (it.def.use === 'scream_old') {
      Audio.play('scream', null, 0.6);
      Audio.play('spark', null, 1);
      g.particles.ring(eye.clone().addScaledVector(f, 1), 3, 0xffffff);
      this.trauma = Math.min(1, this.trauma + 0.3);
      let n = 0;
      for (const npc of g.npcs) {
        if (npc.koed) continue;
        const d = npc.pos.distanceTo(this.pos);
        if (d < 5) {
          npc.stunT = Math.max(npc.stunT, 2);
          npc.attack = null;
          const dir = npc.pos.clone().sub(this.pos).setY(0).normalize();
          npc.vel.addScaledVector(dir, 3);
          npc.knockT = 0.3;
          npc.gesture?.('clutch', 1.6);
          n++;
        }
      }
      g.particles.text(eye.clone().addScaledVector(f, 2), 'AAAAAAAH!', '#ffffff', 1.4);
      if (n) g.comedy?.bonus('BRÜLLER', 35 * n, 3 + n * 2);
    }
    it.durability--;
    if (it.durability <= 0) g.items.breakItem(it);
  }

  funText(kind, point, npc) {
    const g = this.game;
    const p = this.action?.power || this.action?.charge || 0;
    const at = point.clone().add(new THREE.Vector3(0, 0.5, 0));
    let txt = null, col = '#ffe14a', sc = 1.1;
    if (kind === 'schelle') {
      txt = this.slapCombo >= 5 ? 'SCHELLEN-FINALE!' : pick(['KLATSCH!', 'PATSCH!', 'SCHELLE!', 'KLATSCH!']);
      col = '#ff8ab0';
      sc = this.slapCombo >= 5 ? 1.6 : 0.9 + this.slapCombo * 0.1;
      if (this.slapCombo >= 5) {
        this.slapCombo = 0;
        g.slowmo(0.3, 0.5);
      }
    } else if (kind === 'kopfnuss') txt = pick(['DONG!', 'KOPFNUSS!', 'BONK!']);
    else if (kind === 'jumpkick') txt = pick(['HIIIYAA!', 'FLUGTRITT!', 'KIAI!']);
    else if (kind === 'powerkick' && p > 0.85) {
      txt = pick(['SPARTA!', 'ABFLUG!', 'TSCHÜSS!']);
      sc = 1.3;
      g.slowmo(0.5, 0.2);
    } else if ((kind === 'haymaker' || kind === 'upper') && p > 0.85) {
      txt = pick(['MEGA-WUMMS!', 'HOMERUN!', 'AB IN DEN ORBIT!', 'GUTE REISE!']);
      sc = 1.5;
      col = '#ff7a3b';
      g.slowmo(0.5, 0.2);
    }
    if (txt) g.particles.text(at, txt, col, sc);
    if (kind === 'kopfnuss') Audio.play('bonk', point, 1.4);
    if (kind === 'schelle') Audio.play('slap', point, 1.6);
  }

  receiveHit(info) {
    const g = this.game;
    if (this.koed) return { ignored: true };
    if (this.qte || this.stuffSeq || this.action?.type === 'finisher' || this.invulnT > 0) return { ignored: true };
    const fwd = this.forward2();
    const facing = info.dir ? -fwd.dot(info.dir) : 0;
    if (this.blocking && facing > 0.25 && !info.unblockable && !info.thrown) {
      const perfect = this.time - this.blockStart < 0.2;
      if (perfect) {
        Audio.play('parry');
        g.hud.banner('PARADE!', '#4fd3ff', 0.6);
        if (info.attacker && !info.attacker.isPlayer) {
          info.attacker.staggerT = 1.2;
          info.attacker.stunT = 1.0;
          info.attacker.attack = null;
          info.attacker.vel.addScaledVector(info.dir, -3);
          info.attacker.knockT = 0.3;
        }
        this.rage = Math.min(100, this.rage + 12);
        this.counterT = 0.9;
        this.counterFoe = info.attacker;
        g.hud.toast('Jetzt zuschlagen für einen KNOCHENBRECHER!');
        g.slowmo(0.3, 0.35);
        return { blocked: true, parry: true };
      }
      Audio.play('block');
      this.hp -= info.dmg * 0.15;
      this.useStamina(info.dmg * 0.8);
      this.vel.addScaledVector(info.dir, (info.knock || 1) * 1.5);
      this.knockT = 0.15;
      this.trauma = Math.min(1, this.trauma + 0.15);
      if (this.stamina <= 0) this.blocking = false;
      if (this.hp <= 0) this.die();
      return { blocked: true };
    }
    const dmg = info.dmg * g.dmgTaken * (info.thrown ? 0.6 : 1);
    this.hp -= dmg;
    if (this.hatItem && dmg >= 15) loseHat(this, info.dir);
    this.lastHurt = 0;
    this.trauma = Math.min(1, this.trauma + 0.25 + dmg * 0.015);
    this.hurtTilt = (Math.random() < 0.5 ? -1 : 1) * Math.min(0.25, dmg * 0.012);
    const k = (info.knock || 1);
    this.vel.addScaledVector(info.dir, k * 2.4);
    if (info.launch) this.vel.y += info.launch * 0.6;
    this.knockT = 0.15 + k * 0.05;
    if (info.stun) this.stunT = info.stun;
    this.combo = 0;
    if (dmg > 9 && chance(0.35)) {
      this.charge = -1;
      this.chargeKind = null;
    }
    if (this.action && this.action.type !== 'eat' && chance(0.5)) this.action = null;
    Audio.play('hurt');
    g.hud.hurt(dmg);
    if (info.attacker && info.attacker.pos) g.hud.damageDir(info.attacker.pos, this);
    if (this.hp <= 0) this.die();
    return { hit: true };
  }

  die() {
    if (this.koed) return;
    this.koed = true;
    this.hp = 0;
    if (this.held) this.dropHeld(false);
    this.game.onPlayerDown(this);
  }

  // --------------- per frame ---------------
  update(dt, input) {
    const g = this.game;
    this.time += dt;
    this.lastHurt += dt;
    this.knockT -= dt;
    this.stunT -= dt;
    this.invulnT = (this.invulnT || 0) - dt;
    this.counterT = (this.counterT || 0) - dt;
    this.tripT = (this.tripT || 0) - dt;
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    if (this.rageT > 0) {
      this.rageT -= dt;
      if (this.rageT <= 0) g.hud.toast('Rausch vorbei');
    }
    // look (a networked remote player gets yaw/pitch from the other PC)
    if (!this.koed && this.net !== 'remote') {
      const sens = g.settings.sens * 0.0022;
      this.yaw -= input.mdx * sens;
      this.pitch -= input.mdy * sens * (g.settings.invertY ? -1 : 1);
      this.pitch = clamp(this.pitch, -1.45, 1.45);
      this.sway.x = damp(this.sway.x, clamp(input.mdx * 0.002, -0.06, 0.06), 10, dt);
      this.sway.y = damp(this.sway.y, clamp(input.mdy * 0.002, -0.06, 0.06), 10, dt);
    }
    if (this.net !== 'puppet') this.handleInput(input, dt);

    let sprint = false;
    if (this.net !== 'remote') {
    // movement
    let mx = 0, mz = 0;
    if (!this.koed && !this.qte && !this.stuffSeq && !(this.tripT > 0)) {
      if (input.down('KeyW') || input.down('ArrowUp')) mz += 1;
      if (input.down('KeyS') || input.down('ArrowDown')) mz -= 1;
      if (input.down('KeyD') || input.down('ArrowRight')) mx += 1;
      if (input.down('KeyA') || input.down('ArrowLeft')) mx -= 1;
    }
    const f = this.forward2(), r = this.right2();
    const wish = new THREE.Vector3().addScaledVector(f, mz).addScaledVector(r, mx);
    if (wish.lengthSq() > 0) wish.normalize();
    sprint = input.down('ShiftLeft') && mz > 0 && this.stamina > 1 && !this.blocking;
    let speed = sprint ? 6.8 : 4.3;
    if (this.blocking) speed = 2.2;
    if (this.charge > 0) speed *= 0.7;
    if (this.held?.def.superHeavy) speed *= 0.75;
    if (this.stunT > 0) speed *= 0.5;
    if (this.rageT > 0) speed *= 1.15;
    if (sprint && wish.lengthSq() > 0) {
      this.stamina = Math.max(0, this.stamina - 16 * dt);
      this.staminaUse = 0.5;
    }
    const accel = this.onGround ? (this.knockT > 0 ? 2 : 14) : 3;
    this.vel.x = damp(this.vel.x, wish.x * speed, accel, dt);
    this.vel.z = damp(this.vel.z, wish.z * speed, accel, dt);
    if (input.pressed('Space') && this.onGround && !this.koed) {
      this.vel.y = g.gravity < 12 ? 4.6 : 5.6;
      this.onGround = false;
    }
    if (this.action?.type === 'jumpkick' && this.action.t < 0.2) {
      this.vel.addScaledVector(f, 10 * dt);
    }
    this.vel.y -= g.gravity * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const prevY = this.pos.y;
    this.pos.y += this.vel.y * dt;
    g.world.resolveCircle(this.pos, this.radius, this.pos.y, this.height);
    const B = g.world.bounds;
    this.pos.x = clamp(this.pos.x, B.minX + this.radius, B.maxX - this.radius);
    this.pos.z = clamp(this.pos.z, B.minZ + this.radius, B.maxZ - this.radius);
    // ceiling
    const ceil = g.world.ceilingAbove(this.pos.x, this.pos.z, this.radius * 0.8, prevY + this.height);
    if (this.pos.y + this.height > ceil && this.vel.y > 0) {
      this.pos.y = ceil - this.height;
      this.vel.y = 0;
    }
    const gh = g.world.groundHeight(this.pos.x, this.pos.z, this.radius, Math.max(prevY, this.pos.y));
    if (this.pos.y <= gh) {
      if (!this.onGround && this.vel.y < -4) {
        this.landDip = Math.min(0.15, -this.vel.y * 0.015);
        if (this.vel.y < -5) this.game.particles.spawn(this.pos.clone().setY(this.pos.y + 0.05), { count: Math.min(16, Math.round(-this.vel.y)), color: 0xc8b89a, speed: 1.6, up: 0.4, size: 0.07, sizeVar: 0.6, life: 0.7, gravity: 0.5 });
        Audio.play('land');
      }
      this.pos.y = gh;
      if (this.vel.y < 0) this.vel.y = 0;
      this.onGround = true;
    } else if (this.pos.y > gh + 0.08) this.onGround = false;
    else if (this.vel.y <= 0) this.pos.y = damp(this.pos.y, gh, 25, dt); // step smoothing

    }
    // stamina regen
    this.staminaUse -= dt;
    if (this.staminaUse <= 0) this.stamina = Math.min(100, this.stamina + 30 * dt);
    // slow health regen when out of combat
    const cap = this.game.regenCap ?? 90;
    if (this.lastHurt > 5 && this.hp < cap && !this.koed) this.hp = Math.min(cap, this.hp + 3.5 * dt);

    // actions (the co-op client only mirrors what the host decides)
    if (this.action && this.net === 'puppet') {
      this.action.t += dt;
      if (this.action.t > this.action.dur) this.action = null;
    } else if (this.action) {
      const a = this.action;
      a.t += dt;
      if (!a.done && a.t >= a.hit) {
        a.done = true;
        switch (a.type) {
          case 'throw':
            this.dropHeld(true);
            break;
          case 'use':
            this.useItem();
            break;
          case 'eat':
            if (Math.random() < 0.45) setTimeout(() => this.game.state === 'play' && playerBurp(this), 650);
            if (this.held?.id === 'banane') {
              const f = this.forward2();
              const pe = g.items.spawn('schale', this.pos.x + f.x * 0.9, this.pos.y + 0.6, this.pos.z + f.z * 0.9);
              if (pe) {
                pe.asleep = false;
                pe.onGround = false;
                pe.vel.set(f.x * 2, 1.5, f.z * 2);
              }
            }
            if (this.held) {
              const heal = this.held.def.food;
              this.hp = Math.min(this.maxHp, this.hp + heal);
              Audio.play('eat');
              g.hud.toast(`+${heal} Gesundheit`);
              g.items.remove(this.held);
              this.held = null;
            }
            break;
          default: {
            const hit = this.doMelee(a.type);
            if (!hit && a.type !== 'swing') this.trauma = Math.min(1, this.trauma + 0.03);
          }
        }
      }
      if (a.t >= a.dur) this.action = null;
    }
    // walking bob
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 0.5) {
      const prev = this.bob;
      this.bob += dt * hs * 1.9;
      if (Math.floor(prev / Math.PI) !== Math.floor(this.bob / Math.PI)) Audio.play('step', null, sprint ? 1.2 : 0.7);
    }
    this.bobAmt = damp(this.bobAmt, this.onGround ? Math.min(hs / 5, 1.2) : 0, 8, dt);
    this.landDip = damp(this.landDip, 0, 6, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    this.hurtTilt = damp(this.hurtTilt, 0, 5, dt);
    this.sprinting = sprint && hs > 4;
  }

  applyCamera(cam, dt) {
    const shake = this.trauma * this.trauma;
    const t = this.time;
    const bx = Math.cos(this.bob) * 0.04 * this.bobAmt;
    const by = Math.abs(Math.sin(this.bob)) * 0.06 * this.bobAmt;
    const eyeH = this.koed ? 0.35 : this.eye - (this.blocking ? 0.05 : 0);
    cam.position.set(this.pos.x, this.pos.y + eyeH + by - this.landDip, this.pos.z);
    cam.position.addScaledVector(this.right2(), bx);
    cam.rotation.order = 'YXZ';
    cam.rotation.y = this.yaw + Math.sin(t * 37) * 0.04 * shake;
    let lunge = 0;
    const act = this.action;
    if (act && act.type === 'kopfnuss') {
      const k = Math.sin(Math.min(1, act.t / act.dur) * Math.PI);
      lunge = k;
      cam.position.addScaledVector(this.forward2(), k * 0.3);
      cam.position.y -= k * 0.12;
    } else if (act && ['haymaker', 'powerkick', 'jumpkick'].includes(act.type)) {
      const k = Math.sin(Math.min(1, act.t / act.dur) * Math.PI);
      cam.position.addScaledVector(this.forward2(), k * 0.15 * (0.5 + (act.power || 0.6)));
    }
    const kk = this.kick || { x: 0, y: 0, z: 0 };
    kk.x = damp(kk.x, 0, 12, dt);
    kk.y = damp(kk.y, 0, 12, dt);
    kk.z = damp(kk.z, 0, 10, dt);
    cam.rotation.x = this.pitch + Math.sin(t * 41 + 1) * 0.04 * shake - lunge * 0.35 + kk.x;
    cam.rotation.y += kk.y;
    const strafe = this.vel.dot(this.right2());
    cam.rotation.z = (this.tripT > 0 ? Math.sin(this.tripT * Math.PI) * 0.9 : 0) - strafe * 0.006 + (this.kick?.z || 0) + (this.qte || this.action?.type === 'finisher' ? 0.07 : 0) + this.hurtTilt + Math.sin(t * 29 + 2) * 0.05 * shake + (this.koed ? 0.6 : 0);
    const targetFov = this.game.settings.fov + (this.sprinting ? 6 : 0) + (this.rageT > 0 ? 8 : 0) + (this.charge > 0.3 ? -Math.min(6, (this.charge - 0.3) * 8) : 0);
    this.fovKick = Math.max(0, (this.fovKick || 0) - dt * 25);
    cam.fov = damp(cam.fov, targetFov - this.fovKick, 18, dt);
    cam.updateProjectionMatrix();
  }

  // --------------- viewmodel animation ---------------
  animateViewmodel(dt) {
    const L = this.armL, R = this.armR, Lg = this.leg, K = this.knee;
    const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    const bobX = Math.cos(this.bob) * 0.015 * this.bobAmt;
    const bobY = Math.abs(Math.sin(this.bob)) * 0.02 * this.bobAmt;
    const it = this.held;
    const fighting = this.gloves || this.game.brawlStarted;
    // boxer stance: fists up and bouncing once the brawl is on
    const bounce = fighting ? Math.sin(this.time * 5.5) * 0.012 : Math.sin(this.time * 1.6) * 0.006;
    const lp = fighting ? V3(-0.23, -0.22, -0.46) : this.restL.clone();
    const rp = fighting ? V3(0.25, -0.24, -0.44) : this.restR.clone();
    const lr = new THREE.Euler(fighting ? 0.35 : 0.1, 0.18, 0.1), rr = new THREE.Euler(fighting ? 0.3 : 0.1, -0.18, -0.1);
    lp.y += bounce - bobY;
    rp.y += bounce * 0.8 - bobY;
    lp.x += bobX - this.sway.x;
    rp.x += bobX - this.sway.x;
    lp.y += this.sway.y;
    rp.y += this.sway.y;
    let legOn = false;
    const legPos = V3(0.08, -1.2, -0.2), legRot = new THREE.Euler(0.6, 0, 0);
    let kneeBend = 1.6;
    // the free hand stays down and pulls back a little (natural counter-motion)
    const guardL = () => {
      lp.z += 0.08;
      lp.y -= 0.04;
      lp.x -= 0.03;
      lr.y += 0.15;
    };
    const guardR = () => {
      rp.z += 0.08;
      rp.y -= 0.04;
      rp.x += 0.03;
      rr.y -= 0.15;
    };
    let slapArm = null;
    if (it) {
      rp.set(0.24, -0.3, -0.42);
      rr.set(0.25, -0.1, 0);
      if (it.def.twoHand) {
        lp.set(0.02, -0.34, -0.42);
        lr.set(0.3, -0.4, 0);
        rp.set(0.22, -0.34, -0.38);
      } else lp.y -= 0.03;
    }
    if (this.blocking) {
      lp.set(-0.13, -0.08, -0.36);
      rp.set(0.13, -0.08, -0.36);
      lr.set(1.25, 0.25, 0.2);
      rr.set(1.25, -0.25, -0.2);
      if (it) {
        rp.set(0.12, -0.05, -0.42);
        rr.set(0.3, 0, 1.3);
      }
    }
    // ---- charging poses (wound-up, trembling with power) ----
    if (this.chargeKind !== null) {
      const c = this.chargePower();
      const sh = c > 0.4 ? (Math.random() - 0.5) * 0.024 * c : 0;
      switch (this.chargeKind) {
        case 'R':
          rp.set(0.32 + sh, -0.46 - c * 0.08 + sh, -0.3 + c * 0.06);
          rr.set(-0.5 - c * 0.4, -0.3, 0.2);
          guardL();
          break;
        case 'L':
          lp.set(-0.4 + sh, -0.24 + sh, -0.26 + c * 0.06);
          lr.set(0.3, 0.7 + c * 0.4, 0.4);
          guardR();
          break;
        case 'F':
          legOn = true;
          legPos.set(0.08 + sh, -0.95 + c * 0.08, -0.05);
          legRot.set(0.9 + c * 0.3, 0, 0);
          kneeBend = 2.0;
          lp.set(-0.36, -0.2 + sh, -0.4);
          rp.set(0.36, -0.2 + sh, -0.4);
          lr.set(0.4, 0.3, -0.4);
          rr.set(0.4, -0.3, 0.4);
          break;
        case 'T':
          rp.set(0.4 + sh, 0.04 + c * 0.06 + sh, -0.16 + c * 0.06);
          rr.set(1.1 + c * 0.5, -0.3, -0.4);
          lp.set(-0.1, -0.1, -0.58);
          lr.set(0.6, 0, 0);
          break;
        case 'S':
          rp.set(0.4 + sh, 0.06 + c * 0.05, -0.28);
          rr.set(1.1 + c * 0.35, -0.4, -0.6);
          if (it?.def.twoHand) {
            lp.copy(rp).add(V3(-0.16, -0.05, 0.08));
            lr.copy(rr);
          }
          break;
      }
    }
    // ---- attacks: anticipation -> strike -> hold -> recover ----
    const a = this.action;
    if (a) {
      const k = Math.min(1, a.t / a.dur);
      // 0 = rest, negative = wind-up, 1 = full extension (with slight overshoot)
      const curve = (wind, hit, hold) => sampleKeys([[0, 0], [wind, -0.25], [hit, 1.08], [hit + 0.06, 1], [hold, 1], [1, 0]], k);
      switch (a.type) {
        case 'jab': {
          const e = curve(0.1, 0.28, 0.42);
          const x = Math.max(0, e);
          lp.set(lerp(lp.x, -0.05, x), lerp(lp.y, -0.11, x), lerp(lp.z, -0.95, x) - Math.min(0, e) * 0.25);
          lr.set(lerp(lr.x, -0.02, x), lerp(lr.y, -0.1, x), lerp(lr.z, -0.7, x)); // corkscrew
          guardR();
          break;
        }
        case 'hook': {
          const e = curve(0.15, 0.4, 0.55);
          const x = Math.max(0, e), w = Math.max(0, -e) * 4;
          // wide horizontal arc from the right
          rp.set(lerp(0.42 + w * 0.08, -0.08, x) + Math.sin(x * Math.PI) * 0.22, lerp(-0.2, -0.1, x), lerp(-0.36, -0.78, x));
          rr.set(0.05, lerp(-0.5, 1.1, x), lerp(0.1, 1.45, x));
          guardL();
          break;
        }
        case 'upper': {
          const e = curve(0.18, 0.4, 0.55);
          const x = Math.max(0, e), w = Math.max(0, -e) * 4;
          rp.set(lerp(0.3, 0.05, x), lerp(-0.5 - w * 0.06, 0.04, x), lerp(-0.34, -0.8, x));
          rr.set(lerp(-0.9, 1.0, x), lerp(-0.2, 0.1, x), lerp(0.3, 0.1, x));
          guardL();
          break;
        }
        case 'haymaker': {
          const e = curve(0.06, 0.3, 0.48);
          const x = Math.max(0, e);
          lp.set(lerp(-0.42, 0.04, x) - Math.sin(x * Math.PI) * 0.12, lerp(-0.24, -0.06, x), lerp(-0.26, -1.02, x));
          lr.set(lerp(0.3, 0.0, x), lerp(0.8, -0.5, x), lerp(0.4, -0.9, x));
          guardR();
          break;
        }
        case 'schelle': {
          // open hand: wind out to the side, whip across, follow through
          const e = sampleKeys([[0, 0], [0.25, -1], [0.5, 1], [0.7, 1.15], [1, 0]], k);
          const s = this.altSlap ? 1 : -1;
          const P = this.altSlap ? rp : lp, Rr = this.altSlap ? rr : lr;
          if (e < 0) {
            const w = -e;
            P.set(s * lerp(0.3, 0.46, w), lerp(-0.24, -0.15, w), lerp(-0.45, -0.5, w));
            Rr.set(0.55, s * lerp(-0.1, -0.4, w), s * 1.15);
          } else {
            P.set(s * lerp(0.46, -0.06, e), lerp(-0.15, -0.19, e), lerp(-0.5, -0.72, Math.sin(Math.min(1, e) * Math.PI * 0.5)));
            Rr.set(0.55, s * lerp(-0.4, 0.3, Math.min(1, e)), s * 1.15);
          }
          slapArm = this.altSlap ? R : L;
          // the free hand drops out of the way so the slap stays visible
          const O = this.altSlap ? lp : rp, Or = this.altSlap ? lr : rr;
          O.set(-s * 0.34, -0.36, -0.42);
          Or.set(0.2, -s * 0.2, 0);
          break;
        }
        case 'kopfnuss': {
          // grab the head, pull it in
          const e = sampleKeys([[0, 0], [0.3, 1], [0.55, 1.1], [1, 0]], k);
          const pull = sampleKeys([[0, 0], [0.3, 0], [0.5, 1], [1, 0]], k);
          lp.set(lerp(-0.27, -0.24, e), lerp(-0.27, -0.02, e), lerp(-0.5, -0.78, e) + pull * 0.3);
          rp.set(lerp(0.27, 0.24, e), lerp(-0.27, -0.02, e), lerp(-0.5, -0.78, e) + pull * 0.3);
          lr.set(0.2, -0.5 * e, -1.2 * e);
          rr.set(0.2, 0.5 * e, 1.2 * e);
          break;
        }
        case 'finisher': {
          const sh = (Math.random() - 0.5) * 0.02 * (k < 0.5 ? 1 : 0.4);
          if (a.ftype === 'herz') {
            // rip the heart out, then hold it up in front of the camera
            const rip = sampleKeys([[0, 0], [0.18, 0], [0.3, 1], [1, 1]], k);
            const trophy = sampleKeys([[0, 0], [0.3, 0], [0.5, 1], [0.85, 1], [1, 0.3]], k);
            rp.set(lerp(0.02, 0.06, rip) + sh, lerp(-0.1, -0.06, trophy) + sh, lerp(-1.02, -0.4, rip));
            rr.set(lerp(0.15, 0.55, trophy), lerp(0, -0.3, trophy), lerp(0.3, 0, rip));
            if (k < 0.3) slapArm = R;
            lp.set(-0.3, -0.32, -0.5);
          } else if (a.ftype === 'wumms') {
            const e = sampleKeys([[0, 0], [0.3, 1], [0.5, 1.1], [1, 0]], k);
            rp.set(lerp(0.3, 0.04, e), lerp(-0.55, 0.1, e), lerp(-0.35, -0.85, e));
            rr.set(lerp(-0.9, 1.1, e), 0, 0.1);
          } else {
            // one last brutal yank, then show off the trophy
            const yank = sampleKeys([[0, 0], [0.22, 0.2], [0.32, 1], [1, 1]], k);
            const trophy = sampleKeys([[0, 0], [0.32, 0], [0.55, 1], [0.85, 1], [1, 0.3]], k);
            lp.set(lerp(-0.16, -0.36, yank) + sh, lerp(-0.06, -0.3, yank), lerp(-0.85, -0.42, yank));
            rp.set(lerp(0.16, 0.12, trophy) + sh, lerp(-0.06, -0.04, trophy), lerp(-0.85, -0.42, yank));
            lr.set(0.3, -0.4, -1.1 + yank * 0.6);
            rr.set(lerp(0.3, 0.6, trophy), lerp(0.4, -0.2, trophy), lerp(1.1, 0.1, trophy));
          }
          break;
        }
        case 'kick':
        case 'powerkick':
        case 'jumpkick': {
          legOn = true;
          const jk = a.type === 'jumpkick';
          const pk = a.type === 'powerkick' ? 1 + (a.power || 0) * 0.35 : 1;
          // chamber knee, snap out, hold, retract
          const lift = sampleKeys([[0, 0], [0.22, 1], [0.6, 1], [1, 0]], k);
          const ext = sampleKeys([[0, 0], [0.18, 0], [0.34, 1.05], [0.4, 1], [0.62, 1], [0.85, 0], [1, 0]], k);
          legPos.set(jk ? 0.02 : 0.1, lerp(-1.25, jk ? -0.4 : -0.5, lift), lerp(-0.1, -0.12, lift));
          legRot.set(lerp(0.4, jk ? 0.18 : 0.22, lift), 0, jk ? -0.15 * lift : 0);
          kneeBend = lerp(1.9, 0, ext);
          legPos.z -= ext * 0.15 * pk;
          // arms fly out for balance
          lp.set(-0.42, lerp(-0.2, -0.05, lift), -0.38);
          rp.set(0.42, lerp(-0.2, jk ? 0.0 : -0.1, lift), -0.38);
          lr.set(0.5, 0.4, -0.6 * lift);
          rr.set(0.5, -0.4, 0.6 * lift);
          break;
        }
        case 'swing': {
          const e = sampleKeys([[0, 0], [0.3, -1], [0.5, 1], [0.62, 1.15], [0.8, 1], [1, 0]], k);
          if (e < 0) {
            const w = -e;
            rp.lerp(V3(0.4, 0.06, -0.3), w);
            rr.set(lerp(rr.x, 1.2, w), lerp(rr.y, -0.4, w), lerp(rr.z, -0.7, w));
          } else {
            rp.lerp(V3(-0.26, -0.36, -0.62), Math.min(1, e));
            rr.set(lerp(rr.x, -0.7, e), lerp(rr.y, 0.9, e), lerp(rr.z, 1.0, e));
          }
          if (it?.def.twoHand) {
            lp.copy(rp).add(V3(-0.16, -0.05, 0.08));
            lr.copy(rr);
          } else guardL();
          break;
        }
        case 'throw': {
          const e = sampleKeys([[0, 0], [0.22, -1], [0.4, 1.1], [0.6, 1], [1, 0]], k);
          if (e < 0) {
            rp.lerp(V3(0.38, 0.08, -0.16), -e);
            rr.x = lerp(rr.x, 1.4, -e);
          } else {
            rp.lerp(V3(0.02, -0.18, -0.9), Math.min(1, e));
            rr.x = lerp(rr.x, -0.5, Math.min(1, e));
          }
          break;
        }
        case 'eat': {
          const e = sampleKeys([[0, 0], [0.3, 1], [0.75, 1], [1, 0]], k);
          rp.lerp(V3(0.04, -0.2, -0.22), e);
          rr.x += e * 0.5;
          rp.y += Math.sin(a.t * 30) * 0.01 * e;
          break;
        }
      }
    }
    // struggle poses while the QTE letters are being hit
    if (this.qte && this.qte.phase === 'input') {
      const q = this.qte, st = q.idx, n = q.keys.length;
      const sh = (Math.random() - 0.5) * (0.01 + q.shake * 0.04);
      const frac = st / n;
      if (q.type === 'herz') {
        // hand drawn back, then punched into the chest, digging deeper with every press
        if (st === 0) {
          rp.set(0.3 + sh, -0.2 + sh, -0.4);
          rr.set(0.1, -0.3, 0.2);
        } else {
          rp.set(0.02 + sh, -0.12 + sh, -0.88 - frac * 0.16);
          rr.set(0.15, 0, 0.25 * frac + Math.sin(this.time * 30) * 0.08);
        }
        slapArm = R;
        lp.set(-0.22 + sh, -0.16, -0.62); // other hand grabs the shoulder
        lr.set(0.4, 0.2, -0.3);
      } else if (q.type === 'wumms') {
        rp.set(0.32 + sh, -0.5 + sh, -0.32);
        rr.set(-0.8, -0.3, 0.2);
      } else {
        // both hands locked on, pulling harder with every press
        const pull = frac * 0.16;
        lp.set(-0.16 + sh, -0.06 + sh, -0.86 + pull);
        rp.set(0.16 - sh, -0.06 + sh, -0.86 + pull);
        lr.set(0.3, -0.4, -1.1 - frac * 0.3);
        rr.set(0.3, 0.4, 1.1 + frac * 0.3);
      }
    }
    this.applyHandModes(slapArm);
    if (this.koed) {
      lp.y -= 0.5;
      rp.y -= 0.5;
    }
    // impact recoil: the hitting arm bounces back and the hand squashes
    for (const side of ['L', 'R']) {
      const r = this.recoil[side];
      if (r <= 0.001) continue;
      const P = side === 'L' ? lp : rp;
      P.z += r * 0.12;
      P.y += r * 0.02;
      this.recoil[side] = Math.max(0, r - dt * 7);
    }
    for (const [arm, side] of [[L, 'L'], [R, 'R']]) {
      const r = this.recoil[side];
      const h = arm.userData.hand;
      h.scale.set(1 + r * 0.18, 1 + r * 0.18, 1 - r * 0.3);
    }
    // fast while attacking (snappy), smooth otherwise
    const rate = a ? 38 : 16;
    const kk = 1 - Math.exp(-rate * dt);
    L.position.lerp(lp, kk);
    R.position.lerp(rp, kk);
    L.rotation.set(damp(L.rotation.x, lr.x, rate, dt), damp(L.rotation.y, lr.y, rate, dt), damp(L.rotation.z, lr.z, rate, dt));
    R.rotation.set(damp(R.rotation.x, rr.x, rate, dt), damp(R.rotation.y, rr.y, rate, dt), damp(R.rotation.z, rr.z, rate, dt));
    // leg
    Lg.visible = legOn || (Lg.visible && Lg.position.y > -1.15);
    if (legOn) {
      Lg.position.lerp(legPos, 1 - Math.exp(-40 * dt));
      Lg.rotation.set(damp(Lg.rotation.x, legRot.x, 40, dt), 0, damp(Lg.rotation.z, legRot.z, 40, dt));
      K.rotation.x = damp(K.rotation.x, -kneeBend, 40, dt);
    } else {
      Lg.position.y = damp(Lg.position.y, -1.3, 20, dt);
      if (Lg.position.y < -1.15) Lg.visible = false;
    }
    // glove pop-in animation
    if (this.gloveAnim >= 0 && this.gloveAnim < 1) {
      this.gloveAnim = Math.min(1, this.gloveAnim + dt * 2.5);
      const g = this.gloveAnim;
      const sc = g < 0.6 ? 0.2 + g * 2.2 : 1.52 - (g - 0.6) * 1.3;
      for (const arm of [L, R]) arm.userData.glove.scale.setScalar(Math.max(0.2, sc) * 0.85);
    }
    // rage tint
    const hot = this.rageT > 0;
    if (this._hot !== hot) {
      this._hot = hot;
      for (const arm of [L, R]) {
        arm.userData.gloveMat.emissive.setHex(hot ? 0xff3000 : 0x3a0000);
        arm.userData.gloveMat.emissiveIntensity = hot ? 1.2 : 0.4;
      }
    }
  }
}
