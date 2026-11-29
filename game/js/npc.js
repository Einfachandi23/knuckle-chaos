// NPC brain + body: idle activities, brawling AI, KO ragdoll-lite
import * as THREE from 'three';
import { buildCharacter, applyPose, resetPose } from './character.js';
import { rand, pick, chance, clamp, angleDiff, dampAngle, box, linkMat } from './util.js';
import { Audio } from './audio.js';
import { ITEM_DEFS } from './items.js';
import { poseStuffAnim, applyCripple } from './stuff.js';
import { updateGrabbed } from './grab.js';
import { spawnHatItem, hatBehaviour } from './hats.js';
import { setXray, pulseXray, removeXrayHeart } from './xray.js';

const LINES = {
  aggro: ['Was guckst du?!', 'Na warte!', 'Komm her!', 'Dir zeig ich\'s!', 'Schlägerei!!', 'Jetzt gibt\'s Saures!', 'Du schon wieder!', 'Ärmel hoch!'],
  hurt: ['Aua!', 'Uff!', 'Mein Zahn!', 'Autsch!', 'Hey!', 'Meine Nase!', 'Das gibt Rache!'],
  flee: ['Hilfe!!', 'Nicht ins Gesicht!', 'Ich will nach Hause!', 'Mama!', 'Ohne mich!'],
  cheer: ['Hau drauf!', 'Ja! Ja! Ja!', 'Prügelei!', 'Gib\'s ihm!', 'Uuuh!'],
  item: ['Mein Bier!', 'Das war meins!', 'Na toll!'],
  taunt: ['Ist das alles?', 'Komm runter da!', 'Feigling!', 'Lahm!'],
  dizzy: ['Alles dreht sich...', 'Wo bin ich?', 'Mama, sind das Sterne?', 'Mir ist so schlecht...', 'Welcher Tag ist heute?'],
  dodge: ['Zu langsam!', 'Olé!', 'Daneben!', 'Hihi!', 'Tanz mit mir!'],
  peinlich: ['Nicht vor allen Leuten!', 'Mama!', 'Das bleibt unter uns!', 'Meine Ehre!'],
  flex: ['Pfff!', 'War das alles?', 'Kitzelt!', 'Schwach!'],
  fake: ['Ich lebe noch!!', 'Okay, okay, ich bin wach!', 'Erwischt...'],
  fakeWin: ['Hehe, reingelegt!', 'Tschüssi!', 'Bin dann mal weg!'],
  lastBreath: ['LETZTER ATEMZUG!', 'Wenn ich gehe, nehm ich dich mit!', 'NIEMALS AUFGEBEN!'],
  wipe: ['Jetzt bin ich sauer!', 'Mein schönes Gesicht!', 'Das wirst du bereuen!'],
  post: ['Ich hab dich gewinnen lassen!', 'Wo ist meine Brille?', 'Respekt... glaube ich.', 'Nochmal! Nochmal!', 'Mir tut alles weh.', 'Das war unfair!'],
  arm: ['MEIN ARM!!', 'Wo ist mein Arm?!', 'Das wächst nicht nach!', 'AAAAH!', 'Ich brauch den noch!'],
  slap: ['Hast du mich gerade GESCHELLT?!', 'Meine Backe!', 'Unverschämtheit!', 'Wie bitte?!', 'Das brennt!'],
  brawl: ['Endlich Action!', 'Jetzt kracht\'s!', 'Wer will was?!', 'Du hast mein Bier verschüttet!', 'Auf in den Kampf!', 'Dich wollt ich schon lang!'],
};

let NPC_ID = 0;
// exaggerated body language layered over whatever the NPC is doing; k = 0..1 progress, t = time
const W = (t, f) => Math.sin(t * f);
const GESTURES = {
  beckon: (p, k, t) => { p.rsx = -1.35; p.rsz = 0.15; p.rex = -1.0 - Math.abs(W(t, 9)) * 1.1; p.sx = 0.12; p.nx = -0.15; p.ny = 0.15; },
  fistshake: (p, k, t) => { p.rsx = -2.7 + W(t, 26) * 0.28; p.rex = -0.6; p.rsz = 0.35; p.lsx = -0.3; p.sx = 0.15; p.brow = 2; p.nx = 0.1 + W(t, 26) * 0.05; },
  chest: (p, k, t) => { const a = W(t, 13) > 0 ? 1 : 0; p.lsx = -1.0 - a * 0.45; p.rsx = -1.0 - (1 - a) * 0.45; p.lex = -2.3; p.rex = -2.3; p.lsz = 0.25; p.rsz = -0.25; p.sx = -0.22; p.nx = -0.35; p.by = Math.abs(W(t, 13)) * 0.04; },
  laugh: (p, k, t) => { p.lsx = -0.35; p.rsx = -0.35; p.lex = -1.7; p.rex = -1.7; p.lsz = -0.75; p.rsz = 0.75; p.sx = -0.32 + W(t, 17) * 0.09; p.nx = -0.45 + W(t, 17) * 0.06; p.by = Math.abs(W(t, 17)) * 0.03; },
  point: (p, k, t) => { p.rsx = -1.62; p.rex = -0.05; p.rsz = 0.05; p.lsx = -0.2; p.sx = 0.12; p.nx = -0.1; p.sy = -0.2 + W(t, 6) * 0.05; },
  shrug: (p, k, t) => { const u = Math.sin(Math.min(1, k * 2) * Math.PI * 0.5); p.lsz = -0.55 * u; p.rsz = 0.55 * u; p.lsx = -0.7 * u; p.rsx = -0.7 * u; p.lex = -1.5 * u; p.rex = -1.5 * u; p.nz = 0.25 * u; p.nx = -0.1; p.brow = -0.8; },
  facepalm: (p, k, t) => { p.rsx = -2.25; p.rex = -2.35; p.rsz = -0.25; p.nx = 0.4; p.sx = 0.2; p.ny = W(t, 3) * 0.15; },
  clutch: (p, k, t) => { p.lsx = -2.35; p.rsx = -2.35; p.lex = -2.45; p.rex = -2.45; p.lsz = 0.3; p.rsz = -0.3; p.sx = 0.35; p.nx = 0.35; p.sz = W(t, 20) * 0.06; },
  cheek: (p, k, t) => { p.rsx = -2.05; p.rex = -2.5; p.rsz = 0.35; p.ny = 0.45; p.nz = -0.15; p.sz = -0.1; },
  panic: (p, k, t) => { p.lsx = -3.0 + W(t, 19) * 0.55; p.rsx = -3.0 + Math.cos(t * 19) * 0.55; p.lex = -0.25; p.rex = -0.25; p.lsz = -0.35; p.rsz = 0.35; p.nx = -0.3; },
  pump: (p, k, t) => { p.rsx = -3.0 + Math.abs(W(t, 12)) * 0.7; p.rex = -0.35; p.lsx = -0.5; p.lex = -1.2; p.by = Math.abs(W(t, 12)) * 0.07; p.nx = -0.25; },
  wave: (p, k, t) => { p.rsx = -2.9; p.rex = -0.4; p.rsz = 0.35 + W(t, 10) * 0.4; p.ny = 0.1; },
  cheers: (p, k, t) => { p.rsx = -2.4 + Math.max(0, W(t, 4)) * 0.4; p.rex = -1.2; p.nx = -0.2; p.sx = -0.1; },
  wipe: (p, k, t) => { p.rsx = -2.1; p.rex = -2.2; p.rsy = Math.sin(k * Math.PI) * 0.9 - 0.45; p.nx = 0.2; p.brow = 2; },
  slowclap: (p, k, t) => { const c = Math.abs(Math.sin(t * 6)); p.lsx = -1.25; p.rsx = -1.25; p.lex = -1.3; p.rex = -1.3; p.lsz = 0.2 - c * 0.3; p.rsz = -0.2 + c * 0.3; p.nx = 0.1; p.brow = -0.5; },
  gag: (p, k, t) => { p.lsx = -2.0; p.rsx = -2.0; p.lex = -2.4; p.rex = -2.4; p.lsz = 0.45; p.rsz = -0.45; p.nx = -0.35 + W(t, 15) * 0.1; p.sx = 0.15; p.brow = 2; },
  buttgrab: (p, k, t) => { p.lsx = 0.9; p.rsx = 0.9; p.lex = -1.3; p.rex = -1.3; p.lsz = -0.35; p.rsz = 0.35; p.sx = -0.3; p.nx = -0.4; p.by = Math.abs(W(t, 14)) * 0.08; p.brow = 2; },
  wobble: (p, k, t) => { p.lsz = -0.9 + W(t, 3) * 0.4; p.rsz = 0.9 + W(t, 3.4) * 0.4; p.lsx = -0.4; p.rsx = -0.4; p.nz = W(t, 2.5) * 0.35; p.sz = W(t, 2) * 0.2; },
};
const GESTURE_FOR = {
  aggro: ['beckon', 'fistshake', 'chest', 'point'],
  taunt: ['laugh', 'beckon', 'chest', 'point'],
  brawl: ['chest', 'fistshake', 'beckon'],
  hurt: ['clutch', 'clutch', 'cheek'],
  slap: ['cheek', 'cheek', 'clutch'],
  flee: ['panic'],
  cheer: ['pump', 'pump', 'cheers'],
  dizzy: ['wobble'],
  item: ['facepalm', 'shrug'],
};
// face targets per mood: eye = eyeball size, pupil = pupil size, lid = how open, brow = anger tilt, browY = brow height
const EXPRESSIONS = {
  neutral: { eye: 1, pupil: 1, lid: 1, brow: 0, browY: 0, mouth: [1, 1] },
  angry: { eye: 1, pupil: 0.9, lid: 0.62, brow: 1.4, browY: -0.012, mouth: [1.25, 0.8] },
  rage: { eye: 1.12, pupil: 0.65, lid: 0.55, brow: 1.9, browY: -0.018, mouth: [1.35, 2.6], jitter: 0.5 },
  surprised: { pop: 0.17, eye: 1.55, iris: 0.55, pupil: 0.75, lid: 1.25, brow: -0.7, browY: 0.038, mouth: [0.6, 3.6] },
  fear: { eye: 1.35, iris: 0.42, pupil: 0.5, lid: 1.2, brow: -1.3, browY: 0.026, mouth: [0.85, 1.7], jitter: 1.2 },
  terror: { pop: 0.1, eye: 1.7, iris: 0.34, pupil: 0.45, lid: 1.3, brow: -1.6, browY: 0.034, mouth: [1.05, 4.2], jitter: 2.2 },
  pain: { eye: 1, pupil: 1, lid: 0.14, brow: 0.9, browY: -0.012, mouth: [1.45, 2.7] },
  happy: { eye: 1, pupil: 1.1, lid: 0.55, brow: -0.35, browY: 0.012, mouth: [1.6, 1.7] },
  dizzy: { eye: 1.15, iris: 0.7, pupil: 0.6, lid: 0.9, brow: -0.4, browY: 0.01, mouth: [0.9, 1.6] },
  drunk: { eye: 1, pupil: 1.1, lid: 0.42, brow: -0.25, browY: 0.004, mouth: [1.25, 0.9] },
  popeyes: { pop: 0.3, eye: 1.75, iris: 0.42, pupil: 0.7, lid: 1.3, brow: -1, browY: 0.04, mouth: [0.7, 4] },
  ko: { eye: 1, pupil: 1, lid: 0.12, brow: 0, browY: 0, mouth: [0.6, 3] },
};
const NAMES = ['Klaus', 'Uwe', 'Jürgen', 'Hannes', 'Birgit', 'Sabine', 'Dieter', 'Günther', 'Heike', 'Bernd', 'Ute', 'Kalle', 'Detlef', 'Moni', 'Ralf', 'Gabi', 'Horst', 'Petra', 'Olli', 'Jens', 'Steffi', 'Manni', 'Rudi', 'Elke', 'Toni', 'Franzi', 'Sepp', 'Vroni', 'Kevin', 'Chantal'];
const ALIEN_NAMES = ['Zorg', 'Blib', 'Xu-Xu', 'Glorp', 'Mxyl', 'Qwib'];
const ROBOT_NAMES = ['RX-7', 'Blechle', 'K-9000', 'Schraubi', 'Unit 42', 'B0RIS'];

export class NPC {
  constructor(game, spec) {
    this.game = game;
    this.id = NPC_ID++;
    this.spec = spec;
    this.name = spec.name || pick(spec.look?.alien ? ALIEN_NAMES : spec.look?.robot ? ROBOT_NAMES : NAMES);
    this.c = buildCharacter(spec.look || {});
    // performance: only the big body blocks cast shadows; tiny details get hidden when far away
    this.details = []; // [mesh, size]
    this.c.root.traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry?.parameters;
      const big = p ? Math.max(p.width || 0, p.height || 0, p.depth || 0) : 0;
      if (big < 0.2) o.castShadow = false;
      // the face stays readable a bit longer: eyes, mouth and brows only vanish when really far
      const face = this.c.eyes.includes(o) || o === this.c.mouth || this.c.brows.includes(o);
      if (big > 0 && big < 0.2) this.details.push([o, face ? 0.15 : big]);
    });
    this.lodT = Math.random() * 0.5;
    this.lodLevel = 0;
    this.scale = spec.look?.scale ?? 1;
    this.radius = 0.3 * this.scale;
    this.height = 1.85 * this.scale;
    this.pos = this.c.root.position;
    this.pos.set(spec.x, spec.y || 0, spec.z);
    this.home = new THREE.Vector3(spec.x, 0, spec.z);
    this.homeYaw = spec.yaw ?? rand(0, 6.28);
    this.yaw = this.homeYaw;
    this.vel = new THREE.Vector3();
    this.desired = new THREE.Vector3();
    this.maxHp = spec.hp ?? 60;
    this.hp = this.maxHp;
    this.dmg = spec.dmg ?? 9;
    this.speed = spec.speed ?? 3.6;
    this.skill = spec.skill ?? 0.3; // block / dodge likelihood
    this.temper = spec.temper || 'normal'; // aggro | normal | coward | neutral
    this.faction = spec.faction || 'gast';
    this.boss = !!spec.boss;
    this.idle = spec.idle || 'wander';
    this.state = 'idle';
    this.stateT = 0;
    this.t = rand(0, 10);
    this.target = null;
    this.hatesPlayer = false;
    this.held = null;
    this.path = null;
    this.pathT = 0;
    this.pathGoal = new THREE.Vector3();
    this.attack = null;
    this.cooldown = rand(0.5, 1.2);
    this.staggerT = 0;
    this.stunT = 0;
    this.knockT = 0;
    this.blockT = 0;
    this.koed = false;
    this.onGround = true;
    this.airTime = 0;
    this.walkPhase = rand(0, 6);
    this.speakT = rand(1, 4);
    this.decideT = rand(0.3, 1);
    this.wanderT = rand(1, 5);
    this.lastHitBy = null;
    this.alertT = 0;
    this.koDir = -1;
    this.tossSpin = 0;
    this.c.root.rotation.y = this.yaw;
    game.scene.add(this.c.root);
    this.c.root.traverse((m) => {
      if (m.isMesh) m.userData.npc = this;
    });
    this.canHold = true;
    // personality decides some comedy behaviour
    const bld = spec.look?.build;
    this.persona = spec.persona || (this.idle === 'dance' ? 'taenzer' : this.temper === 'coward' ? 'feigling' : this.idle === 'bartend' ? 'barkeeper' : !spec.boss && (bld === 'buff' || bld === 'huge') ? 'muskel' : this.temper === 'aggro' && Math.random() < 0.35 ? 'angeber' : null);
    this.wounds = [];
    this.popping = new Set();
    this.faceDmg = 0;
    this.goreBits = [];
    this.setupLimbs();
    this.downT = 0;
    if (spec.weapon) {
      const it = game.items.spawn(spec.weapon, spec.x, 0, spec.z);
      if (it) this.equip(it);
    }
  }

  get alive() {
    return !this.koed;
  }
  get headPos() {
    return new THREE.Vector3(this.pos.x, this.pos.y + this.height - 0.17 * this.scale, this.pos.z);
  }
  get chestPos() {
    return new THREE.Vector3(this.pos.x, this.pos.y + this.height * 0.68, this.pos.z);
  }
  forward() {
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  equip(it) {
    if (this.severed?.armR) return;
    if (this.held) this.drop();
    this.held = it;
    it.reserved = false;
    this.game.items.attach(it, this.c.armR.hand, this);
    it.obj.rotation.x = Math.PI / 2;
  }
  drop(throwVel = null) {
    const it = this.held;
    if (!it) return;
    this.held = null;
    this.game.items.detach(it);
    if (throwVel) it.vel.copy(throwVel);
    else it.vel.set(rand(-1.5, 1.5), rand(1, 3), rand(-1.5, 1.5));
    it.angVel.set(rand(-6, 6), rand(-6, 6), rand(-6, 6));
  }
  onItemBroken(it) {
    if (this.held === it) this.held = null;
  }

  say(kind, force = false) {
    if (!force && this.speakT > 0) return;
    this.speakT = rand(3, 6);
    const lines = (this.spec.lines && this.spec.lines[kind]) || LINES[kind];
    if (!lines) return;
    this.game.bubble(this, pick(lines));
    const g = GESTURE_FOR[kind];
    if (g) this.gesture(pick(g), kind === 'flee' ? 1.6 : 1.3);
  }

  gesture(name, dur = 1.3) {
    if (!GESTURES[name]) return;
    this.gest = name;
    this.gestT = dur;
    this.gestDur = dur;
  }

  // ---------------- reactions ----------------
  provoke(attacker, witnessed = false) {
    if (this.koed) return;
    if (attacker === this) return;
    if (this.temper === 'coward' && !(this.state === 'cower' && this.hp < this.maxHp)) {
      if (this.state !== 'flee') {
        this.setState('flee');
        this.fleeFrom = attacker;
        this.say('flee');
      }
      // cowards fight back when cornered/beaten
      if (!witnessed && this.hp < this.maxHp * 0.5 && chance(0.3)) {
        this.temper = 'normal';
      } else return;
    }
    if (attacker && attacker.isPlayer) this.hatesPlayer = true;
    if (this.state !== 'fight' || !this.target || this.target.koed || (!witnessed && chance(0.7))) {
      this.target = attacker;
      if (this.state !== 'fight') {
        this.setState('fight');
        this.cooldown = rand(0.3, 0.9);
        this.say('aggro');
        this.game.onBrawlJoin(this);
      }
    }
  }

  // called when a fight happens nearby
  witness(attacker, victim) {
    if (this.koed || this.state === 'fight' || this.state === 'flee') return;
    this.setExpr('surprised', rand(0.5, 0.9));
    if (victim === this) return;
    const chaos = this.game.chaos;
    if (this.temper === 'coward') {
      if (chance(0.6)) {
        this.setState(chance(0.5) ? 'cower' : 'flee');
        this.fleeFrom = attacker;
        this.say('flee');
      }
      return;
    }
    let pJoin = { aggro: 0.85, normal: 0.35, neutral: 0.08 }[this.temper] ?? 0.3;
    pJoin += chaos * 0.4;
    if (victim && victim.faction === this.faction && victim !== this) pJoin += 0.25;
    if (chance(pJoin)) {
      let t = attacker;
      // sometimes pick a fight with someone else entirely
      if (!attacker?.isPlayer && chance(0.5)) t = victim && !victim.koed ? victim : attacker;
      if (attacker?.isPlayer && chance(0.25)) {
        const other = this.game.randomNPCNear(this.pos, 6, this);
        if (other) t = other;
      }
      if (t) this.provoke(t, true);
    } else if (this.state !== 'cheer' && chance(0.5)) {
      this.setState('cheer');
      this.cheerAt = victim || attacker;
      this.say('cheer');
    }
  }

  setState(s) {
    if (s !== 'fight') this.game.playerAttackers?.delete(this);
    if (s === 'flee' && this.state !== 'flee' && this.game.brawlStarted && this.game.state === 'play' && this.game.comedy) this.game.comedy.lvl.fled++;
    this.state = s;
    this.stateT = 0;
    this.path = null;
    if (s !== 'fight') this.attack = null;
  }

  // ---------------- damage ----------------
  receiveHit(info) {
    const g = this.game;
    const fwd = this.forward();
    const fromFront = info.dir ? -fwd.dot(info.dir) > 0.3 : false;
    // block
    if (!this.koed && !info.thrown && !info.unblockable && this.state === 'fight' && fromFront && this.staggerT <= 0 && this.stunT <= 0 && (this.blockT > 0 || (!this.attack && chance(this.skill * 0.42)))) {
      this.blockT = 0.5;
      Audio.play('block', this.pos);
      if (info.dmg > 15) this.addWound(this.c.armL.fist.getWorldPosition(new THREE.Vector3()), { dmg: 6 });
      g.particles.spawn(this.chestPos.add(fwd.clone().multiplyScalar(0.3)), { count: 5, color: 0xffffff, speed: 2, size: 0.04, life: 0.3, glow: true });
      this.vel.addScaledVector(info.dir, (info.knock || 1) * 1.2);
      this.knockT = 0.15;
      this.hp -= info.dmg * 0.15;
      if (info.attacker) this.provoke(info.attacker);
      if (this.hp <= 0) this.knockOut(info);
      return { blocked: true };
    }
    // personality reactions before damage
    if (!this.koed && this.fakeT > 0) {
      this.fakeT = 0;
      this.say('fake', true);
      this.setState('flee');
      this.fleeFrom = info.attacker || g.player;
      this.setExpr('surprised', 0.8);
      g.particles.text(this.headPos.add(new THREE.Vector3(0, 0.5, 0)), 'ERWISCHT!', '#ffe14a', 1.1);
      if (info.attacker?.isPlayer) {
        g.ach?.unlock('totstellen');
        g.comedy?.bonus('ENTLARVT', 80, 6);
      }
    }
    if (!this.koed && this.persona === 'taenzer' && this.state === 'fight' && !info.thrown && !info.unblockable && this.staggerT <= 0 && chance(0.3)) {
      const side = new THREE.Vector3(-info.dir.z, 0, info.dir.x).multiplyScalar(chance(0.5) ? 4 : -4);
      this.vel.add(side);
      this.knockT = 0.2;
      this.spinT = 0.5;
      this.spinV = 12;
      this.say('dodge', true);
      g.particles.text(this.headPos.add(new THREE.Vector3(0, 0.5, 0)), 'AUSGEWICHEN!', '#7df3ff', 1);
      return { blocked: true, dodge: true };
    }
    if (!this.koed && this.persona === 'muskel' && !info.slap && !info.thrown && info.dmg < 11 && !(this.embarrassedT > 0)) {
      if (chance(0.5)) this.say('flex', true);
      this.gesture?.('chest', 1.1);
      g.particles.text(this.headPos.add(new THREE.Vector3(0, 0.5, 0)), 'PFFF!', '#cfd6dd', 0.9);
      return { blocked: true, flex: true };
    }
    if (!this.koed && this.persona === 'muskel' && info.slap) {
      this.embarrassedT = 6;
      this.say('peinlich', true);
      this.gesture?.('clutch', 1.5);
    }
    if (this.koed) {
      // corpse juggling
      this.addWound(info.point, info);
      const k = (info.knock || 1) * 2.2;
      this.vel.addScaledVector(info.dir, k);
      this.vel.y += 1.5 + (info.launch || 0) * 0.5;
      this.onGround = false;
      this.tossSpin = rand(-6, 6);
      return { corpse: true };
    }
    if (this.downT > 0) info.dmg *= 1.25;
    this.hp -= info.dmg;
    this.lastHitBy = info.attacker;
    this.addWound(info.point, info);
    if (info.head) this.faceDamage(info.dmg);
    // stylised hit marks
    if (info.point && info.attacker?.isPlayer) {
      if (info.slap) this.stampMark(this.c.head, info.point, 'hand');
      else if (info.gloves && info.head && info.dmg > 10) this.stampMark(this.c.head, info.point, 'fist');
      else if (info.kick && !fromFront) {
        const torso = this.c.spine.children.find((m) => m.isMesh);
        if (torso) this.stampMark(torso, this.chestPos.addScaledVector(info.dir, -0.5), 'shoe');
      }
    }
    if (info.head) this.faceWobble = 0.5;
    this.hitReact(info);
    const k = (info.knock || 1);
    this.vel.addScaledVector(info.dir, k * 2.3);
    if (info.launch) {
      this.vel.y += info.launch;
      this.onGround = false;
    }
    this.knockT = 0.2 + k * 0.08;
    this.staggerT = Math.max(this.staggerT, 0.25 + Math.min(info.dmg, 40) * 0.012) * (this.boss ? 0.4 : 1);
    if (this.attack && !this.boss) this.attack = null; // interrupted
    if (info.stun) this.stunT = Math.max(this.stunT, info.stun);
    if (info.spin) {
      this.spinT = 0.55;
      this.spinV = info.spin;
      // dizziness: every slap twirl adds up, too many turns and they're seeing stars
      this.spinAcc = (this.spinAcc || 0) + (Math.abs(info.spin) * 0.55) / (Math.PI * 2);
      if (this.spinAcc >= (this.boss ? 4.5 : 2.2) && !(this.stunT > 1.5)) this.makeDizzy(info.attacker);
      this.staggerT = Math.max(this.staggerT, 0.5);
      if (chance(0.5)) this.say('slap', true);
    }
    if ((info.launch || 0) > 3.2) {
      this.tossSpin = rand(-9, 9);
      if (chance(0.7)) Audio.play('scream', this.pos, this.spec.voice || 1);
    }
    if (info.head && info.dmg > 12 && this.c.hat && chance(0.55)) this.knockHatOff(info.dir);
    if (info.head && info.dmg > 14 && chance(0.4)) g.particles.spawn(this.headPos, { count: randTeeth(), color: 0xfafafa, speed: 3, size: 0.035, life: 2.5, dir: info.dir });
    if (this.held && (info.dmg > 18 || chance(0.15)) && !this.boss) this.drop();
    Audio.play('grunt', this.pos, (this.spec.voice || 1) * rand(0.9, 1.1));
    if (chance(0.3)) this.say('hurt');
    if (!fromFront && !info.thrown) this.setExpr('surprised', 0.45);
    if (info.head && info.dmg >= 16 && this.hp > 0 && chance(0.65)) this.setExpr('popeyes', 0.55);
    // cowards play dead when it gets tight
    if (this.persona === 'feigling' && !this.fakedOnce && this.hp > 0 && this.hp < this.maxHp * 0.4 && chance(0.8)) {
      this.fakedOnce = true;
      this.fakeT = rand(6, 10);
      this.attack = null;
      this.vel.y = 1.5;
      if (chance(0.5)) this.game.bubble(this, 'Uaargh... ich sterbe...');
      return { hit: true };
    }
    // last breath: one desperate lunge
    if (!this.boss && !this.lastBreathDone && this.hp > 0 && this.hp < this.maxHp * 0.16 && info.attacker && chance(0.65)) {
      this.lastBreathDone = true;
      this.pendingLunge = true;
    }
    // boss rage at half health
    if (this.boss && !this.raged && this.hp > 0 && this.hp < this.maxHp * 0.5) {
      this.raged = true;
      this.speed *= 1.3;
      this.dmg *= 1.25;
      this.skill += 0.15;
      g.hud?.banner(`${this.name.toUpperCase()} RASTET AUS!`, '#ff3b1f', 1.6);
      Audio.play('roar', this.pos, 1.3);
      g.shakeAt(this.pos, 0.8);
      for (let i = 0; i < this.c.eyes.length; i += 2) {
        const ir = this.c.eyes[i];
        if (!ir?.material) continue;
        ir.material = ir.material.clone();
        ir.material.color.set('#ff2a1a');
        if (ir.material.emissive) {
          ir.material.emissive.set('#ff2a1a');
          ir.material.emissiveIntensity = 2.5;
        }
      }
      Audio.play('rage', this.pos, 1);
      this.say('aggro', true);
    }
    // bleeding brawlers wipe their face and get angrier
    if (!this.wiped && this.hp > 0 && this.hp < this.maxHp * 0.5 && g.particles.gore === 'blut' && !this.c.spec.robot && chance(0.25)) {
      this.wiped = true;
      this.dmg *= 1.15;
      setTimeout(() => {
        if (this.koed) return;
        this.gesture?.('wipe', 1.2);
        this.say('wipe', true);
      }, 500);
    }
    if (info.move === 'upper' && info.attacker?.isPlayer) this.upperWatch = 1.6;
    if (info.attacker) this.provoke(info.attacker);
    if (this.hp <= 0) this.knockOut(info);
    else if ((info.kick || (info.launch || 0) >= 3.5 || (info.knock || 0) >= 4.5) && (!this.boss || (info.power || 0) > 0.85 || chance(0.25))) this.knockDown(info);
    return { hit: true };
  }

  // ---------------- cartoon hit marks ----------------
  stampMark(mesh, point, kind) {
    if (!mesh?.geometry?.parameters || this.marks > 14) return;
    this.marks = (this.marks || 0) + 1;
    const sp = this.surfacePoint(mesh, point);
    const other = [0, 1, 2].filter((i) => i !== sp.axis);
    const grp = new THREE.Group();
    const piece = (a, b, ox, oy, col) => {
      const d = [0, 0, 0];
      d[other[0]] = a;
      d[other[1]] = b;
      d[sp.axis] = 0.008;
      const m = box(d[0], d[1], d[2], col, { cast: false, receive: false, round: false });
      const pos = [0, 0, 0];
      pos[other[0]] = ox;
      pos[other[1]] = oy;
      m.position.set(pos[0], pos[1], pos[2]);
      grp.add(m);
    };
    if (kind === 'hand') {
      piece(0.09, 0.08, 0, -0.02, '#e0303a');
      for (let i = 0; i < 4; i++) piece(0.018, 0.075, -0.033 + i * 0.022, 0.055, '#e0303a');
      piece(0.016, 0.05, -0.06, -0.01, '#e0303a');
    } else if (kind === 'fist') {
      piece(0.1, 0.07, 0, 0, '#c8283a');
      for (let i = 0; i < 4; i++) piece(0.022, 0.022, -0.036 + i * 0.024, 0.045, '#8a1020');
    } else if (kind === 'shoe') {
      piece(0.1, 0.16, 0, 0.04, '#3a2a1a');
      piece(0.08, 0.06, 0, -0.1, '#3a2a1a');
      for (let i = 0; i < 3; i++) piece(0.09, 0.012, 0, 0.0 + i * 0.04, '#1a120a');
    }
    const pos = sp.v.slice();
    pos[sp.axis] = sp.sign * (sp.half[sp.axis] + 0.006);
    grp.position.set(pos[0], pos[1], pos[2]);
    mesh.add(grp);
    this.goreBits.push(grp);
  }

  // costume-specific hit particles
  typeFX(point, info) {
    const g = this.game, s = this.c.spec;
    const big = info.dmg > 14;
    if (s.outfit?.includes('tie')) {
      g.particles.spawn(point, { count: big ? 6 : 3, colors: [0xffffff, 0xf4f0e0], speed: 2.5, up: 2.5, size: 0.08, sizeVar: 0.3, life: 2.5, gravity: 1.6, bounce: 0 });
      g.particles.spawn(point, { count: big ? 5 : 2, colors: [0x5aa04a, 0x7ac06a], speed: 2.5, up: 2.5, size: 0.06, life: 2.5, gravity: 1.4, bounce: 0 });
    }
    if (s.hat === 'chef' || s.outfit?.includes('apron')) g.particles.spawn(point, { count: big ? 10 : 5, colors: [0xffffff, 0xf2f2f2], speed: 1.2, up: 1, size: 0.18, life: 1.4, gravity: -0.3 });
    if (this.faction === 'pirat') {
      g.particles.spawn(point, { count: big ? 6 : 3, colors: [0x8a4a12, 0xa0601a], speed: 3, up: 2, size: 0.04, life: 1.4 });
      if (chance(0.5)) g.particles.spawn(point, { count: 3, colors: [0xffffff, 0xf0e8d0], speed: 1.2, up: 1.5, size: 0.05, life: 3, gravity: 0.6, bounce: 0 });
    }
    if (this.persona === 'muskel') g.particles.spawn(point, { count: 8, colors: [0xbff3ff, 0xffffff], speed: 2, up: 1.5, size: 0.025, life: 0.8, glow: true });
    if (s.hat === 'sombrero' || this.faction === 'mariachi') g.particles.spawn(point, { count: 6, colors: [0xff3b6b, 0xffd23b, 0x3bd1ff, 0x7dff3b], speed: 2.5, up: 2, size: 0.035, life: 2, glow: true });
  }

  // ---------------- visible damage ----------------
  woundPalette(kind) {
    const gore = this.game.particles.gore;
    const s = this.c.spec;
    if (gore === 'konfetti') return ['#ff3b6b', '#ffd23b', '#3bd1ff', '#7dff3b', '#c33bff'];
    if (s.robot) return kind === 'bruise' ? ['#3a3f45', '#2a2d31', '#555b62'] : ['#111111', '#1c1c1c', '#3a2a10'];
    if (gore === 'aus' || kind === 'bruise') return s.alien ? ['#2f6a2a', '#3a7a30'] : ['#5b2a6e', '#4a2a5e', '#6a3a5a', '#3a2a5a'];
    return s.alien ? ['#4fd81a', '#3aa012', '#7dff3b'] : ['#8a0b0b', '#a51212', '#6a0707', '#b81a1a'];
  }

  // stick a voxel wound onto the body part closest to the hit point
  addWound(point, info) {
    if (!point) return;
    const c = this.c;
    const wp = new THREE.Vector3();
    let best = null, bd = Infinity;
    for (const m of c.parts) {
      if (m.userData.severed) continue;
      if (!m.visible || !m.geometry?.parameters?.width || m.userData.wound) continue;
      const g = m.geometry.parameters;
      if (g.width < 0.08 && g.height < 0.08) continue; // skip tiny details (eyes, nails)
      m.getWorldPosition(wp);
      let d = wp.distanceTo(point);
      if (info.head && m === c.head) d *= 0.4;
      if (d < bd) {
        bd = d;
        best = m;
      }
    }
    if (!best) return;
    const g = best.geometry.parameters;
    const half = [g.width / 2, g.height / 2, g.depth / 2];
    const sharp = info.item?.def.sharp;
    const blunt = !sharp && info.dmg < 14;
    const pal = this.woundPalette(blunt && chance(0.6) ? 'bruise' : 'blood');
    const n = info.dmg > 25 ? 3 : info.dmg > 12 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const lp = best.worldToLocal(point.clone());
      lp.x += rand(-0.06, 0.06);
      lp.y += rand(-0.06, 0.06);
      lp.z += rand(-0.06, 0.06);
      const v = [lp.x, lp.y, lp.z];
      // the face the point is closest to
      let axis = 0, bestR = -1;
      for (let i = 0; i < 3; i++) {
        const r = Math.abs(v[i]) / half[i];
        if (r > bestR) {
          bestR = r;
          axis = i;
        }
      }
      const sign = v[axis] >= 0 ? 1 : -1;
      for (let i = 0; i < 3; i++) v[i] = clamp(v[i], -half[i] * 0.85, half[i] * 0.85);
      const size = clamp(0.035 + info.dmg * 0.0028, 0.035, 0.12) * rand(0.7, 1.2);
      const thick = 0.012;
      const dims = [size, size * rand(0.6, 1.3), size];
      dims[axis] = thick;
      v[axis] = sign * (half[axis] + thick / 2 - 0.002 + this.wounds.length * 0.00015);
      const w = box(dims[0], dims[1], dims[2], pick(pal), { cast: false, receive: false });
      w.position.set(v[0], v[1], v[2]);
      w.userData.wound = true;
      best.add(w);
      this.wounds.push(w);
      // drip running down on bigger bloody hits
      if (!blunt && info.dmg > 16 && axis !== 1 && this.game.particles.gore === 'blut' && !c.spec.robot) {
        const dd = [0.025, rand(0.08, 0.18), 0.025];
        dd[axis] = thick;
        const drip = box(dd[0], dd[1], dd[2], pal[0], { cast: false, receive: false });
        drip.position.set(v[0], Math.max(-half[1] + dd[1] / 2, v[1] - dd[1] / 2), v[2]);
        drip.position.setComponent(axis, v[axis]);
        drip.userData.wound = true;
        best.add(drip);
        this.wounds.push(drip);
      }
    }
    this.tearCheck(best, point, info);
    while (this.wounds.length > 70) {
      const o = this.wounds.shift();
      o.parent && o.parent.remove(o);
    }
    // squash-pop + flash the hit part
    best.userData.pop = 1;
    if (!best.userData.ownMat) {
      best.material = linkMat(best.material, best.material.clone());
      best.userData.ownMat = true;
    }
    this.popping.add(best);
  }

  // project a world point onto the surface of a box-shaped body part
  surfacePoint(mesh, point) {
    const g = mesh.userData.dims || mesh.geometry.parameters;
    const half = [g.width / 2, g.height / 2, g.depth / 2];
    const lp = mesh.worldToLocal(point.clone());
    const v = [lp.x, lp.y, lp.z];
    let axis = 0, bestR = -1;
    for (let i = 0; i < 3; i++) {
      const r = Math.abs(v[i]) / half[i];
      if (r > bestR) {
        bestR = r;
        axis = i;
      }
    }
    const sign = v[axis] >= 0 ? 1 : -1;
    for (let i = 0; i < 3; i++) v[i] = clamp(v[i], -half[i] * 0.7, half[i] * 0.7);
    return { v, axis, sign, half };
  }

  // stack a layer on the part's surface: dims are [along-surface a, along-surface b], depth = protrusion
  goreLayer(mesh, sp, a, b, depth, color, offset = 0, opts = {}) {
    const dims = [a, b, a];
    const other = [0, 1, 2].filter((i) => i !== sp.axis);
    dims[other[0]] = a;
    dims[other[1]] = b;
    dims[sp.axis] = depth;
    const m = box(dims[0], dims[1], dims[2], color, { cast: false, receive: false, ...opts });
    const pos = sp.v.slice();
    pos[sp.axis] = sp.sign * (sp.half[sp.axis] + depth / 2 - 0.003 + offset);
    m.position.set(pos[0], pos[1], pos[2]);
    m.userData.wound = true;
    mesh.add(m);
    this.goreBits.push(m);
    return m;
  }

  // strong hits tear the skin open: flesh first, then bone
  tearCheck(mesh, point, info) {
    const g = this.game;
    const gore = g.particles.gore;
    const spec = this.c.spec;
    mesh.userData.dmgAcc = (mesh.userData.dmgAcc || 0) + info.dmg;
    const acc = mesh.userData.dmgAcc;
    const level = acc >= 60 || info.dmg >= 38 ? 2 : acc >= 30 || info.dmg >= 22 ? 1 : 0;
    const prev = mesh.userData.torn || 0;
    // limbs come off: from torn-to-the-bone parts on hard hits, sharp blades cut easier
    const limb = mesh.userData.limb;
    if (limb && this.canSever() && !this.qteLock && !this.netNoSever) {
      const sharp = info.item?.def.sharp;
      const pSever = (level >= 2 && info.dmg >= 20 ? 0.6 : 0) + (sharp && info.dmg >= 16 && acc >= 25 ? 0.55 : 0) + (acc >= 85 ? 0.5 : 0);
      if (limb === 'head' ? acc >= 90 && info.dmg >= 30 && chance(pSever * 0.7) : chance(pSever)) {
        if (this.sever(limb, info)) return;
      }
    }
    if (level <= prev || gore === 'aus' || gore === 'konfetti') return;
    if (mesh.userData.tornCount >= 3) return;
    mesh.userData.torn = level;
    if (mesh.userData.limb?.startsWith('leg')) this.limp = Math.max(this.limp || 0, level);
    if (mesh.userData.limb?.startsWith('arm')) {
      this.skill *= 0.5;
      if (mesh.userData.limb === 'armR' && this.held && level >= 2) this.drop();
    }
    mesh.userData.tornCount = (mesh.userData.tornCount || 0) + 1;
    const sp = this.surfacePoint(mesh, point);
    const dims = mesh.userData.dims || mesh.geometry.parameters;
    const faceA = [dims.width, dims.height, dims.depth].filter((_, i) => i !== sp.axis);
    const sz = Math.min(faceA[0], faceA[1]);
    const isHead = mesh === this.c.head;
    const isTorso = !isHead && dims.height > 0.5 && dims.width > 0.35;
    const wp = point.clone();
    if (spec.robot) {
      // exposed circuitry instead of flesh
      this.goreLayer(mesh, sp, sz * 0.7, sz * 0.6, 0.01, '#141414');
      this.goreLayer(mesh, sp, sz * 0.2, sz * 0.12, 0.02, '#3bff6a', 0, { emissive: '#3bff6a', ei: 1.5 });
      if (level >= 2) this.goreLayer(mesh, sp, sz * 0.08, sz * 0.5, 0.035, '#ffd23b', 0.01, { emissive: '#ffb000', ei: 1 });
      g.particles.spawn(wp, { count: 18, color: 0xffd23b, speed: 4, size: 0.03, life: 0.5, glow: true });
      Audio.play('spark', wp, 1);
      return;
    }
    const alien = spec.alien;
    const rim = alien ? '#2f6a1a' : '#5a0606';
    const flesh = alien ? '#6fcf3a' : '#b8322a';
    const meat = alien ? '#9aef6a' : '#d9605a';
    const bone = alien ? '#e8ffd0' : '#efe6d0';
    // ragged torn skin
    this.goreLayer(mesh, sp, sz * 0.62, sz * 0.5, 0.012, rim);
    this.goreLayer(mesh, sp, sz * 0.5, sz * 0.4, 0.022, flesh);
    this.goreLayer(mesh, sp, sz * 0.3, sz * 0.22, 0.03, meat);
    // skin flaps hanging at the edge
    for (let i = 0; i < 2; i++) {
      const f = this.goreLayer(mesh, sp, sz * 0.12, sz * 0.18, 0.014, spec.skin || '#e0ac7e', 0.004);
      f.position.x += rand(-0.3, 0.3) * sz;
      f.position.y += rand(-0.3, 0.3) * sz;
      f.rotation.set(rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.6, 0.6));
    }
    if (level >= 2) {
      if (isTorso) {
        // ribs
        for (let i = 0; i < 3; i++) {
          const rib = this.goreLayer(mesh, sp, sz * 0.42, 0.022, 0.04, bone, 0.002);
          rib.position.y += (i - 1) * 0.045;
        }
      } else if (isHead) {
        this.goreLayer(mesh, sp, sz * 0.32, sz * 0.26, 0.038, bone, 0.002); // skull
        this.goreLayer(mesh, sp, sz * 0.1, sz * 0.06, 0.044, '#c9b9a0', 0.004); // crack
      } else {
        this.goreLayer(mesh, sp, sz * 0.16, sz * 0.55, 0.04, bone, 0.002); // limb bone
        this.goreLayer(mesh, sp, sz * 0.24, sz * 0.12, 0.042, bone, 0.004); // joint knob
      }
    }
    // chunks and splinters fly off
    g.particles.spawn(wp, { count: 10 + level * 6, colors: alien ? [0x6fcf3a, 0x3a8a1a] : [0xb8322a, 0x8a0b0b, 0xd9605a], speed: 4.5, up: 2, size: 0.07, sizeVar: 0.6, life: 4, dir: info.dir, bounce: 0.15 });
    if (level >= 2) g.particles.spawn(wp, { count: 6, colors: [0xefe6d0, 0xffffff], speed: 4, up: 2, size: 0.035, life: 4, dir: info.dir });
    for (let i = 0; i < 2 + level; i++) g.particles.decal(wp.x + rand(-0.7, 0.7) + (info.dir?.x || 0) * 0.8, wp.z + rand(-0.7, 0.7) + (info.dir?.z || 0) * 0.8, rand(0.3, 0.7), alien ? 0x3a8a1a : null);
    Audio.play('slap', wp, 1.4);
    if (info.attacker?.isPlayer) g.onGoreHit?.(level, wp);
  }

  // the face gets more and more battered with head hits
  faceDamage(dmg) {
    const c = this.c;
    if (!c.face || c.spec.robot) {
      if (c.spec.robot && dmg > 10) this.game.particles.spawn(this.headPos, { count: 10, color: 0xffd23b, speed: 3, size: 0.03, life: 0.4, glow: true });
      return;
    }
    const before = this.faceDmg;
    this.faceDmg += dmg;
    const passed = (t) => before < t && this.faceDmg >= t;
    const hs = c.headSize, fz = hs / 2 + 0.008;
    const add = (m, x, y, z) => {
      m.position.set(x, y, z);
      m.userData.wound = true;
      c.face.add(m);
    };
    const whites = c.eyes.filter((_, i) => i % 2 === 1);
    const pupils = c.eyes.filter((_, i) => i % 2 === 0);
    const blackEye = (i) => {
      const wh = whites[i];
      if (!wh) return;
      add(box(0.1, 0.1, 0.012, c.spec.alien ? '#1f4a1a' : '#3a1f4a', { cast: false, receive: false }), wh.position.x, wh.position.y - 0.005, fz - 0.001);
    };
    if (passed(15)) blackEye(this.id % 2);
    if (passed(30) && !c.spec.alien) {
      const red = this.game.particles.gore === 'aus' ? '#7a3a5a' : '#a01010';
      add(box(0.06, 0.05, 0.02, red, { cast: false, receive: false }), 0, -0.065, fz + 0.03);
      add(box(0.025, 0.09, 0.012, red, { cast: false, receive: false }), 0.012, -0.1, fz + 0.008);
    }
    if (passed(45) && c.mouth) {
      c.mouth.scale.set(1.2, 2.2, 1);
      c.mouth.material = box(0.1, 0.1, 0.1, '#140606').material;
      add(box(0.025, 0.03, 0.014, '#f4f4f4', { cast: false, receive: false }), -0.025, -0.085, fz + 0.004);
      this.game.particles.spawn(this.headPos, { count: 2, color: 0xfafafa, speed: 2.5, size: 0.03, life: 2.5 });
    }
    if (passed(60)) {
      const lump = box(0.11, 0.08, 0.11, new THREE.Color(c.spec.skin).offsetHSL(0, 0.1, -0.05).getStyle(), { cast: false });
      add(lump, rand(-0.06, 0.06), hs / 2 + 0.03, rand(-0.05, 0.05));
      lump.userData.pop = 1;
      this.popping.add(lump);
    }
    if (passed(80)) {
      blackEye((this.id + 1) % 2);
      this.swollen = true; // swollen shut
    }
  }

  // snap the body away from the hit direction (springs back via pose damping)
  hitReact(info) {
    if (!info.dir) return;
    const q = this.c.cur;
    const fwd = this.forward();
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const f = info.dir.dot(fwd), s = info.dir.dot(right);
    const amt = clamp(info.dmg / 20, 0.25, 1.4) * (this.boss ? 0.5 : 1);
    if (info.slap) {
      q.ny += -s * 1.3 - (Math.abs(s) < 0.3 ? 1 : 0) * (info.spin > 0 ? 1 : -1);
      q.nz += s * 0.4;
      return;
    }
    q.sx += f * 0.55 * amt;
    q.sz += -s * 0.5 * amt;
    q.sy += s * 0.4 * amt;
    if (info.head) {
      q.nx += f * 0.9 * amt - (info.move === 'upper' ? 0.9 * amt : 0);
      q.ny += -s * 0.8 * amt;
    } else {
      q.nx += f * 0.4 * amt;
      if (info.kick) q.sx -= 0.5 * amt; // doubled over
    }
    q.lsx += rand(-0.8, 0.3) * amt;
    q.rsx += rand(-0.8, 0.3) * amt;
    q.lsz -= 0.4 * amt;
    q.rsz += 0.4 * amt;
  }

  makeDizzy(attacker) {
    const g = this.game;
    if (attacker?.isPlayer) {
      g.ach?.unlock('schwindel');
      g.comedy?.bonus('SCHWINDELIG', 70, 8);
    }
    this.spinAcc = 0;
    this.stunT = this.boss ? 2.6 : 4.2;
    this.staggerT = 0;
    this.attack = null;
    this.blockT = 0;
    this.c.stars.visible = true;
    this.say('dizzy', true);
    Audio.play('boing', this.pos, 1.2);
    Audio.play('spring', this.pos, 1);
    g.particles.text(this.headPos.add(new THREE.Vector3(0, 0.5, 0)), 'SCHWINDELIG!', '#b48aff', 1.2);
    if (chance(0.3)) g.crowdMoment?.(pick(['HAHA!', '10!', 'LOL']));
    if (attacker?.isPlayer) g.hud.toast('Schwindelig! [X] für einen Finisher');
  }

  knockHatOff(dir) {
    const hat = this.c.hat;
    if (!hat) return;
    this.c.hat = null;
    const wp = new THREE.Vector3();
    hat.getWorldPosition(wp);
    hat.parent.remove(hat);
    spawnHatItem(this.game, hat, wp, (dir || new THREE.Vector3()).clone().multiplyScalar(3).add(new THREE.Vector3(0, 4, 0)));
    this.blindT = 0;
  }

  knockDown(info) {
    const fwd = this.forward();
    this.downDir = info.dir && fwd.dot(info.dir) > 0 ? 1 : -1;
    this.downT = rand(1.7, 2.6) * (this.boss ? 0.55 : 1);
    this.downMax = this.downT;
    this.attack = null;
    this.blockT = 0;
    this.staggerT = 0;
    this.vel.y = Math.max(this.vel.y, 2.2);
    this.onGround = false;
    if (this.held && chance(0.6)) this.drop();
    if (chance(0.5)) this.say('hurt', true);
  }

  poseDown(p, dt) {
    const t = this.downT;
    const getUp = clamp(1 - t / 0.6, 0, 1); // last 0.6s: struggle back up
    const lie = 1 - getUp;
    p.bx = 1.5 * this.downDir * lie + (this.downDir < 0 ? -0.2 : 0.2) * getUp * (1 - getUp) * 4;
    p.by = 0.12 * lie;
    p.hy = -0.35 * getUp * (1 - getUp) * 4;
    p.lkx = 0.3 * lie + 1.2 * getUp * (1 - getUp) * 4;
    p.rkx = 0.5 * lie + 1.2 * getUp * (1 - getUp) * 4;
    p.lhx = -0.4 * lie - 0.9 * getUp * (1 - getUp) * 4;
    p.rhx = 0.2 * lie - 0.9 * getUp * (1 - getUp) * 4;
    // squirming on the floor
    const w = Math.sin(this.t * 9) * lie;
    p.lsz = -1.1 * lie + w * 0.3;
    p.rsz = 1.1 * lie - w * 0.3;
    p.lsx = -0.4 * lie - 1.2 * getUp;
    p.rsx = -0.6 * lie - 1.2 * getUp;
    p.nx = 0.3 * this.downDir * lie + Math.sin(this.t * 5) * 0.15 * lie;
    p.lhz = -0.2 * lie;
    p.rhz = 0.2 * lie + w * 0.15;
    p.brow = 1;
    this.c.stars.visible = lie > 0.5;
  }

  // ---------------- dismemberment ----------------
  setupLimbs() {
    const c = this.c;
    this.limbs = { armL: c.armL.sh, armR: c.armR.sh, legL: c.legL.hip, legR: c.legR.hip, head: c.neck };
    this.severed = {};
    this.bleeders = [];
    for (const [k, root] of Object.entries(this.limbs)) root.traverse((m) => m.isMesh && (m.userData.limb = k));
  }

  canSever() {
    const s = this.c.spec;
    return this.game.particles.gore === 'blut' || s.robot;
  }

  // rip a limb (or the head) off: it becomes a pick-up-able club
  sever(key, info = {}) {
    if (!this.limbs || this.severed[key] || !this.canSever()) return false;
    const g = this.game;
    const root = this.limbs[key];
    const parent = root.parent;
    if (!parent) return false;
    const spec = this.c.spec;
    const robot = spec.robot, alien = spec.alien;
    this.severed[key] = true;
    root.updateWorldMatrix(true, true);
    const wp = new THREE.Vector3();
    root.getWorldPosition(wp);
    const socket = root.position.clone();
    // stump on the body
    const red = robot ? '#1a1a1a' : alien ? '#3a8a1a' : '#7a0606';
    const meat = robot ? '#3bff6a' : alien ? '#6fcf3a' : '#b8322a';
    const bone = robot ? '#ffd23b' : '#efe6d0';
    const st = new THREE.Group();
    const isHead = key === 'head';
    const s1 = box(isHead ? 0.16 : 0.16, 0.05, isHead ? 0.16 : 0.16, red, { cast: false });
    const s2 = box(0.11, 0.07, 0.11, meat, { cast: false, emissive: robot ? '#3bff6a' : undefined, ei: 1 });
    const s3 = box(0.05, 0.1, 0.05, bone, { cast: false });
    s1.position.y = isHead ? 0.02 : -0.01;
    s2.position.y = isHead ? 0.04 : -0.02;
    s3.position.y = isHead ? 0.07 : -0.05;
    st.add(s1, s2, s3);
    st.position.copy(socket);
    parent.add(st);
    // detach + cap the severed end
    parent.remove(root);
    root.traverse((m) => (m.userData.severed = true));
    // the pose system keeps animating joints: point it at dummies from now on
    const G0 = () => new THREE.Group();
    if (key === 'armL' || key === 'armR') this.c[key] = { sh: G0(), el: G0(), fist: G0(), hand: G0() };
    else if (key === 'legL' || key === 'legR') this.c[key] = { hip: G0(), knee: G0() };
    else {
      this.c.stars.visible = false;
      const stars = G0();
      for (let i = 0; i < 3; i++) {
        const o = new THREE.Object3D();
        o.userData.a = i;
        stars.add(o);
      }
      this.c.stars = stars;
      this.c.neck = G0();
      this.c.brows = [];
    }
    if (key === 'armR') this.canHold = false;
    const cap = new THREE.Group();
    const c1 = box(0.15, 0.05, 0.15, red, { cast: false });
    const c2 = box(0.05, 0.08, 0.05, bone, { cast: false });
    c2.position.y = isHead ? -0.04 : 0.04;
    cap.add(c1, c2);
    root.add(cap);
    const wrap = new THREE.Group();
    root.position.set(0, 0, 0);
    root.rotation.set(isHead ? 0 : Math.PI, 0, 0);
    root.scale.setScalar(this.scale);
    wrap.add(root);
    if (key === 'armR' && this.held) this.drop();
    const it = g.items.spawnPart(key, wrap, wp, alien, robot);
    this.lastPart = it;
    if (it) {
      const dir = info.dir || new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize();
      it.vel.copy(dir).multiplyScalar(rand(4, 7)).add(new THREE.Vector3(0, rand(3, 5.5), 0));
      it.angVel.set(rand(-14, 14), rand(-14, 14), rand(-14, 14));
    }
    // fountain from the stump
    if (!robot) this.bleeders.push({ parent, local: socket.clone().add(new THREE.Vector3(0, isHead ? 0.05 : 0, 0)), t: 3.5, up: isHead });
    g.particles.spawn(wp, { count: 40, colors: robot ? [0xffd23b, 0x3bff6a] : alien ? [0x6fcf3a, 0x3a8a1a] : [0x9a0d0d, 0xb81a1a, 0x6a0707, 0xd9605a], speed: 6, up: 3, size: 0.06, sizeVar: 0.7, life: 3, glow: robot, bounce: 0.1 });
    for (let i = 0; i < 5; i++) g.particles.decal(wp.x + rand(-1.2, 1.2), wp.z + rand(-1.2, 1.2), rand(0.4, 1.0), alien ? 0x3a8a1a : robot ? 0x111111 : null);
    g.particles.wallSplat?.(wp, info.dir, 1.4, alien ? 0x3a8a1a : null);
    Audio.play(robot ? 'metal' : 'slap', wp, 2);
    Audio.play(robot ? 'spark' : 'wood', wp, 1.5);
    if (!isHead && !robot) Audio.play('scream', this.pos, (spec.voice || 1) * 1.2);
    g.onSever?.(this, key, wp, info);
    if (isHead && !this.koed && !this.c.spec.robot) {
      // the body keeps stumbling around for a moment
      this.headlessT = 2.6;
      this.headlessInfo = { ...info, dmg: 0, knock: 1, fromSever: true };
      this.attack = null;
      if (g.player.pos.distanceTo(this.pos) < 16) g.ach?.unlock('rumpf');
    } else if (isHead || key.startsWith('leg')) {
      if (!this.koed) this.knockOut({ ...info, dmg: 0, dir: info.dir, knock: 1, attacker: info.attacker, fromSever: true });
    } else if (!this.koed) {
      // lost an arm: panic
      this.temper = 'coward';
      this.setState('flee');
      this.fleeFrom = info.attacker || g.player;
      this.say('arm', true);
      this.staggerT = 1.2;
    }
    return true;
  }

  // every correct QTE key: a brutal tug with blood and screaming
  finisherTug(type, stage, player) {
    const g = this.game;
    this.c.root.updateMatrixWorld(true);
    const dir = this.pos.clone().sub(player.pos).setY(0).normalize();
    let point;
    if (type === 'herz') point = this.chestPos.addScaledVector(dir, -0.2);
    else if (type === 'kopf') point = this.headPos.addScaledVector(dir, -0.1).add(new THREE.Vector3(0, -0.15, 0));
    else {
      const key = !this.severed.armR ? 'armR' : 'armL';
      point = this.limbs[key].getWorldPosition(new THREE.Vector3());
    }
    if (type !== 'wumms') {
      this.addWound(point, { dmg: 18 + stage * 6, dir: dir.clone().negate(), attacker: player, head: type === 'kopf' });
      g.particles.blood(point, dir.clone().negate(), 1 + stage * 0.5);
      g.particles.spawn(point, { count: 10 + stage * 8, colors: [0x9a0d0d, 0xb81a1a, 0x6a0707], speed: 3 + stage, up: 2, size: 0.05, life: 2, dir: dir.clone().negate().add(new THREE.Vector3(0, 0.6, 0)), bounce: 0.1 });
      if (stage >= 2) g.particles.wallSplat(point, dir, 0.8 + stage * 0.2);
      g.particles.ring(point, 0.6 + stage * 0.25, 0xff4040);
      Audio.play('slap', point, 1 + stage * 0.3);
    } else Audio.play('whoosh', point || this.pos, 1.5);
    Audio.play(stage === 1 ? 'grunt' : 'scream', this.pos, (this.c.spec.voice || 1) * (1 + stage * 0.1));
    // head and body jerk with each tug
    const q = this.c.cur;
    q.nx += (Math.random() - 0.5) * 0.8;
    q.ny += (Math.random() - 0.5) * 1.0;
    q.sx += 0.25;
    q.sz += (Math.random() - 0.5) * 0.4;
    if (this.c.mouth) this.c.mouth.scale.set(0.8, 3.5, 1);
    for (const e of this.c.eyes) e.scale.y = 1.3;
  }

  // quick-time finisher results
  finisher(type, player) {
    const g = this.game;
    this.qteLock = false;
    const dir = this.pos.clone().sub(player.pos).setY(0).normalize();
    const hitInfo = { dmg: 60, dir, knock: 0.6, attacker: player, head: type === 'kopf', fromSever: true, point: this.chestPos };
    if (type === 'herz') {
      this.c.root.updateMatrixWorld(true);
      const torso = this.c.spine.children.find((m) => m.isMesh);
      const front = this.chestPos.addScaledVector(dir, -0.45);
      front.y += 0.05;
      if (torso) {
        const sp = this.surfacePoint(torso, front);
        sp.v[1] = Math.min(sp.v[1], 0.15);
        const alien = this.c.spec.alien, robot = this.c.spec.robot;
        this.goreLayer(torso, sp, 0.32, 0.3, 0.014, robot ? '#111' : alien ? '#2f6a1a' : '#4a0303');
        this.goreLayer(torso, sp, 0.26, 0.24, 0.026, robot ? '#3bff6a' : alien ? '#6fcf3a' : '#b8322a', 0, robot ? { emissive: '#3bff6a', ei: 1.5 } : {});
        for (let i = 0; i < 4; i++) {
          const rib = this.goreLayer(torso, sp, 0.3, 0.025, 0.042, robot ? '#ffd23b' : '#efe6d0', 0.002);
          rib.position.y += (i - 1.5) * 0.055;
        }
        this.goreLayer(torso, sp, 0.12, 0.12, 0.05, robot ? '#000' : '#1a0000', 0.004); // the hole where the heart was
        this.bleeders.push({ parent: torso, local: new THREE.Vector3(sp.v[0], sp.v[1], sp.v[2]), t: 4, up: false });
      }
      g.particles.spawn(front, { count: 50, colors: [0x9a0d0d, 0xb81a1a, 0x6a0707, 0xd9605a], speed: 5, up: 2, size: 0.06, sizeVar: 0.7, life: 3, dir: dir.clone().negate(), bounce: 0.1 });
      g.particles.wallSplat(front, dir, 1.6);
      for (let i = 0; i < 4; i++) g.particles.decal(this.pos.x + rand(-0.8, 0.8), this.pos.z + rand(-0.8, 0.8), rand(0.4, 0.9));
      Audio.play('slap', front, 2);
      Audio.play('scream', this.pos, (this.c.spec.voice || 1) * 1.3);
      const heart = g.items.spawn(this.c.spec.robot ? 'roboherz' : 'herz', front.x, front.y, front.z);
      removeXrayHeart(this.c);
      if (this.xrayT > 0) this.xrayT = Math.min(this.xrayT, 0.7);
      g.onSever?.(this, 'herz', front, hitInfo);
      if (!this.koed) this.knockOut(hitInfo);
      return heart;
    }
    if (type === 'wand') {
      const wd = this.wallDir || dir;
      // find the wall surface and plaster them against it
      const c = this.chestPos;
      let hitP = null;
      for (let s = 0; s < 20; s++) {
        const q = c.clone().addScaledVector(wd, s * 0.08);
        q.y = this.pos.y + 1.0;
        if (g.world.pointInSolid(q.x, q.y, q.z, 0)) {
          hitP = q;
          break;
        }
      }
      if (hitP) {
        this.pos.x = hitP.x - wd.x * 0.35;
        this.pos.z = hitP.z - wd.z * 0.35;
        // face-shaped dent in the wall
        const dent = box(Math.abs(wd.x) > 0.5 ? 0.02 : 0.34, 0.4, Math.abs(wd.x) > 0.5 ? 0.34 : 0.02, '#2a1a12', { cast: false, round: false });
        dent.position.copy(hitP).addScaledVector(wd, -0.07);
        g.scene.add(dent);
        g.particles.wallSplat(c, wd, 1.8);
        g.particles.spawn(hitP, { count: 30, colors: [0xc8b090, 0x8a7a60], speed: 3, up: 1, size: 0.06, life: 1.5 });
      }
      Audio.play('thud', this.pos, 2.4);
      Audio.play('wood', this.pos, 1.5);
      g.shakeAt(this.pos, 1);
      this.faceDamage(60);
      if (!this.koed) this.knockOut({ ...hitInfo, wall: true, dir: wd.clone().negate(), knock: 0.4 });
      this.vel.set(0, 0, 0);
      return null;
    }
    if (type === 'arm') {
      const key = !this.severed.armR ? 'armR' : 'armL';
      this.sever(key, { ...hitInfo, dir: dir.clone().negate() });
      const it = this.lastPart;
      if (!this.koed) this.knockOut(hitInfo);
      return it;
    }
    if (type === 'kopf') {
      this.sever('head', { ...hitInfo, dir: dir.clone().negate() });
      return this.lastPart;
    }
    g.hit(this, { dmg: 999, dir, knock: 7, launch: 9, attacker: player, heavy: true, unblockable: true, point: this.chestPos });
    return null;
  }

  updateBleeding(dt) {
    if (!this.bleeders?.length) return;
    const g = this.game;
    const col = this.c.spec.alien ? [0x6fcf3a, 0x3a8a1a] : [0x9a0d0d, 0xb81a1a, 0x7a0606];
    for (let i = this.bleeders.length - 1; i >= 0; i--) {
      const b = this.bleeders[i];
      b.t -= dt;
      if (b.t <= 0) {
        this.bleeders.splice(i, 1);
        continue;
      }
      if (!b.parent.parent) continue;
      const wp = b.parent.localToWorld(b.local.clone());
      const up = b.parent.localToWorld(b.local.clone().add(new THREE.Vector3(0, 1, 0))).sub(wp).normalize();
      const k = Math.min(1, b.t / 2);
      g.particles.spawn(wp, { count: 2, colors: col, speed: 3.2 * k + 0.5, up: 1.5 * k, size: 0.045, life: 1.6, dir: up, spread: 0.35, bounce: 0.05 });
      if (Math.random() < dt * 3) g.particles.decal(wp.x + rand(-0.5, 0.5), wp.z + rand(-0.5, 0.5), rand(0.15, 0.35), this.c.spec.alien ? 0x3a8a1a : null);
    }
  }

  knockOut(info) {
    if (this.koed) return;
    this.koed = true;
    this.hp = 0;
    this.game.playerAttackers.delete(this);
    this.state = 'ko';
    this.attack = null;
    this.blockT = 0;
    if (this.held) this.drop();
    const fwd = this.forward();
    this.koDir = info.dir && fwd.dot(info.dir) > 0 ? 1 : -1; // hit from behind -> fall forward
    this.koPose = pick(['back', 'back', 'face', 'butt', 'splits', 'starfish']);
    if (this.koPose === 'butt') this.koDir = 1;
    this.vel.addScaledVector(info.dir || fwd.negate(), 1.5 + (info.knock || 1) * 1.2);
    this.vel.y += 2 + (info.launch || 0) * 0.6;
    this.onGround = false;
    this.tossSpin = rand(-3, 3);
    this.c.stars.visible = true;
    this.starsT = 6;
    for (const e of this.c.eyes) e.scale.y = 0.25;
    if (this.c.mouth) this.c.mouth.scale.set(0.6, 3, 1);
    Audio.play('ko', this.pos);
    this.poolT = 0;
    if (!info.fromSever && (info.dmg || 0) >= 26 && this.canSever() && chance(0.5)) {
      const keys = info.head ? ['head', 'armL', 'armR'] : ['armL', 'armR', 'legL', 'legR'];
      setTimeout(() => this.sever(pick(keys), info), 0);
    }
    this.game.onKO(this, info);
  }

  // ---------------- facial expressions ----------------
  setExpr(name, dur = 0.7) {
    this.exprOverride = name;
    this.exprT = dur;
  }

  pickExpr() {
    if (this.koed) return 'ko';
    if (this.qteLock) return 'terror';
    if (this.exprT > 0) return this.exprOverride;
    if (this.stunT > 0 || this.downT > 0) return 'dizzy';
    if (this.staggerT > 0) return 'pain';
    if (this.state === 'flee' || this.state === 'cower') return 'fear';
    if (this.state === 'fight') return this.attack && this.attack.t < this.attack.windup ? 'rage' : this.hp < this.maxHp * 0.3 ? 'fear' : 'angry';
    if (this.state === 'cheer' || (this.state === 'idle' && this.idle === 'dance')) return 'happy';
    if (this.state === 'idle' && this.idle === 'drink' && this.t % 9 > 5.5) return 'drunk';
    if (this.state === 'idle' && this.idle === 'talk' && Math.sin(this.t * 0.7 + this.id) > 0.6) return 'happy';
    return 'neutral';
  }

  applyExpr(name, dt, pose) {
    this.netExpr = name;
    const c = this.c;
    if (c.spec.robot || !c.eyes.length) return;
    const E = EXPRESSIONS[name] || EXPRESSIONS.neutral;
    const cur = (this.ex = this.ex || { eye: 1, iris: 0.95, pupil: 1, lid: 1, browY: 0, mx: 1, my: 1, pop: 0, popV: 0 });
    const r = name === 'surprised' ? 30 : 12;
    const k = 1 - Math.exp(-r * dt);
    cur.eye += (E.eye - cur.eye) * k;
    cur.pupil += (E.pupil - cur.pupil) * k;
    cur.iris += ((E.iris ?? 0.95) - cur.iris) * k;
    // cartoon eyes: a stiff, under-damped spring so they shoot out and wobble
    const popT = E.pop || 0;
    const sdt = Math.min(dt, 1 / 30);
    cur.popV += ((popT - cur.pop) * 420 - cur.popV * 9) * sdt;
    cur.pop += cur.popV * sdt;
    if (cur.pop < 0) {
      cur.pop = 0;
      cur.popV *= -0.3;
    }
    if (popT > 0 && !this._popping) {
      this._popping = true;
      if (this.pos.distanceTo(this.game.player.pos) < 12) Audio.play('boing', this.pos, 1);
      if (name === 'popeyes' && this.game.state === 'play' && this.game.ach && this.game.ach.bump('eyes') >= 25) this.game.ach.unlock('glupsch');
    } else if (popT === 0) this._popping = false;
    cur.lid += (E.lid - cur.lid) * k;
    cur.browY += (E.browY - cur.browY) * k;
    cur.mx += (E.mouth[0] - cur.mx) * k;
    cur.my += (E.mouth[1] - cur.my) * k;
    pose.brow = E.brow;
    const jit = E.jitter || 0;
    for (let i = 0; i < c.eyes.length; i += 2) {
      const iris = c.eyes[i], white = c.eyes[i + 1];
      if (!iris || !white) continue;
      if (!iris.userData.base) iris.userData.base = iris.position.clone();
      const swollen = this.swollen && i === 0 ? 0.2 : 1;
      const lid = cur.lid * swollen;
      white.scale.set(cur.eye, cur.eye * lid, 1);
      iris.scale.set(cur.eye * cur.iris, cur.eye * lid * cur.iris, 1);
      const pp = iris.children[0];
      if (pp) pp.scale.set(cur.pupil, cur.pupil, 1);
      // eye movement: dizzy circles, frightened darting
      if (!white.userData.base) white.userData.base = white.position.clone();
      const wb = white.userData.base;
      const pop = cur.pop;
      const spread = Math.sign(wb.x || 1) * pop * 0.28;
      white.position.set(wb.x + spread, wb.y + pop * 0.08, wb.z + pop);
      // pink stalk connecting the eyeball to its socket
      if (!white.userData.stalk) {
        const st = box(0.03, 0.03, 1, '#e86a6a', { cast: false, round: false });
        st.visible = false;
        white.parent.add(st);
        white.userData.stalk = st;
      }
      const st = white.userData.stalk;
      st.visible = pop > 0.012;
      if (st.visible) {
        st.position.set(wb.x + spread / 2, wb.y + pop * 0.04, wb.z + pop / 2 - 0.005);
        st.rotation.y = Math.atan2(spread, pop);
        st.scale.set(1.2 + pop * 3, 1.2 + pop * 3, Math.max(0.01, Math.hypot(pop, spread)));
      }
      const b = iris.userData.base;
      let ox = 0, oy = 0;
      if (name === 'dizzy') {
        ox = Math.cos(this.t * 9 + i) * 0.014;
        oy = Math.sin(this.t * 9 + i) * 0.012;
      } else if (jit) {
        ox = (Math.random() - 0.5) * 0.008 * jit;
        oy = (Math.random() - 0.5) * 0.006 * jit;
      }
      iris.position.set(b.x + ox + spread, b.y + oy + pop * 0.08, b.z + pop);
    }
    for (const br of c.brows) {
      if (br.userData.baseY === undefined) br.userData.baseY = br.position.y;
      br.position.y = br.userData.baseY + cur.browY;
    }
    if (c.mouth) c.mouth.scale.set(cur.mx, cur.my, 1);
  }

  // ---------------- per frame ----------------
  // see-through x-ray body with skeleton and beating heart
  xrayView(dur) {
    this.xrayT = Math.max(this.xrayT || 0, dur);
    setXray(this.c, true);
  }
  updateXray() {
    if (!(this.xrayT > 0)) return;
    const raw = this.game.rawDt || 1 / 60;
    this.xrayT -= raw;
    this.xrayClock = (this.xrayClock || 0) + raw;
    pulseXray(this.c, this.xrayClock, this.qteLock ? 150 : 95);
    if (this.xrayT <= 0) setXray(this.c, false);
  }
  // whole-body jelly wobble after a hit
  squashHit(amount) {
    this.squashA = Math.min(1, (this.squashA || 0) * 0.5 + amount);
    this.squashT = 0;
  }
  updateSquash() {
    const raw = this.game.rawDt || 1 / 60;
    // base shape: pancake-flat or blown up like a balloon
    let bx = 1, by = 1;
    if (this.flatT > 0) {
      this.flatT -= raw;
      bx = 1.6;
      by = 0.16;
      if (this.flatT <= 0) {
        this.squashHit(1);
        Audio.play('spring', this.pos, 1.2);
        this.game.particles.text(this.headPos.add(new THREE.Vector3(0, 0.4, 0)), 'PLOPP!', '#ffffff', 1.1);
      }
    } else if (this.inflate > 0) {
      bx = 1 + this.inflate * 1.1;
      by = 1 + this.inflate * 0.35;
    }
    let v = 0;
    if (this.squashA) {
      this.squashT += raw;
      v = this.squashA * Math.exp(-7 * this.squashT) * Math.cos(26 * this.squashT);
      if (this.squashT > 0.8) this.squashA = 0;
    }
    if (this.fat) bx *= 1 + this.fat;
    this.c.body.scale.set(bx * (1 + 0.2 * v), by * (1 - 0.18 * v), bx * (1 + 0.2 * v));
  }
  updateLOD(dt) {
    this.lodT -= dt;
    if (this.lodT > 0) return;
    this.lodT = 0.4;
    const cam = this.game.camera;
    if (!cam) return;
    const d2 = cam.position.distanceToSquared(this.pos);
    const level = d2 > 16 * 16 ? 2 : d2 > 8 * 8 ? 1 : 0;
    if (level === this.lodLevel) return;
    this.lodLevel = level;
    const limit = level === 2 ? 0.2 : level === 1 ? 0.1 : 0;
    for (const [o, size] of this.details) o.visible = size >= limit;
  }
  update(dt) {
    this.updateLOD(this.game.rawDt || dt);
    this.updateSquash();
    if (this.override && this.override(dt)) return;
    this.qteCD = (this.qteCD || 0) - dt;
    this.updateXray();
    if (this.qteLock) {
      // frozen in the player's grip, trembling
      this.t += dt;
      const p = resetPose(this.c.pose);
      this.poseHit(p);
      p.sz = Math.sin(this.t * 40) * 0.06;
      p.lsx = -1.2;
      p.rsx = -1.0;
      p.brow = 2;
      this.applyExpr('terror', dt, p);
      applyPose(this.c, dt, 18);
      this.c.root.rotation.y = this.yaw = dampAngle(this.yaw, Math.atan2(this.game.player.pos.x - this.pos.x, this.game.player.pos.z - this.pos.z), 10, dt);
      return;
    }
    if (this.grabbedBy) {
      updateGrabbed(this, dt, applyPose, resetPose);
      return;
    }
    if (this.stuffAnim) {
      this.t += dt;
      const sp = resetPose(this.c.pose);
      poseStuffAnim(this, sp, dt);
      applyPose(this.c, dt, 20);
      this.c.root.rotation.y = this.yaw;
      return;
    }
    this.t += dt;
    this.stateT += dt;
    this.speakT -= dt;
    this.cooldown -= dt;
    this.staggerT -= dt;
    this.stunT -= dt;
    this.knockT -= dt;
    this.blockT -= dt;
    const g = this.game;
    const p = resetPose(this.c.pose);
    this.desired.set(0, 0, 0);
    let moveSpeed = 0;

    this.embarrassedT = (this.embarrassedT || 0) - dt;
    if (this.faceWobble > 0 && this.c.face) {
      this.faceWobble -= dt;
      const w = Math.max(0, this.faceWobble / 0.5);
      this.c.face.scale.set(1 + Math.sin(this.t * 45) * 0.16 * w, 1 - Math.sin(this.t * 45) * 0.13 * w, 1);
      if (this.faceWobble <= 0) this.c.face.scale.set(1, 1, 1);
    }
    if (this.trailT > 0) {
      this.trailT -= dt;
      this.trailAcc = (this.trailAcc || 0) + dt;
      if (this.trailAcc > 0.03) {
        this.trailAcc = 0;
        for (const y of [0.4, 1.0, 1.6]) g.particles.spawn(this.pos.clone().setY(this.pos.y + y * this.scale), { count: 1, color: 0xbfe7ff, speed: 0, up: 0, size: 0.32, sizeVar: 0, life: 0.25, glow: true, gravity: 0 });
      }
    }
    if (this.raged && !this.koed) {
      this.rageFxT = (this.rageFxT || 0) - dt;
      if (this.rageFxT <= 0) {
        this.rageFxT = rand(1.2, 2);
        g.shakeAt(this.pos, 0.22);
        g.items.wakeNear(this.pos, 3, 0.6);
        if (chance(0.25)) Audio.play('roar', this.pos, 1);
      }
    }
    // fear symbol over heads when the player radiates momentum
    if (g.aura && !this.koed && !this.boss && this.pos.distanceTo(g.player.pos) < 9) {
      if (!this.fearIcon) {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const x = c.getContext('2d');
        x.fillStyle = '#5ab8ff';
        x.beginPath();
        x.moveTo(32, 6);
        x.quadraticCurveTo(54, 36, 32, 58);
        x.quadraticCurveTo(10, 36, 32, 6);
        x.fill();
        x.lineWidth = 4;
        x.strokeStyle = '#123';
        x.stroke();
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
        sp.layers.set(1);
        sp.scale.set(0.25, 0.25, 1);
        sp.renderOrder = 996;
        g.scene.add(sp);
        this.fearIcon = sp;
      }
      this.fearIcon.visible = true;
      this.fearIcon.position.copy(this.pos).add(new THREE.Vector3(0.25, this.height + 0.2 + Math.abs(Math.sin(this.t * 6)) * 0.08, 0));
    } else if (this.fearIcon) this.fearIcon.visible = false;
    if (this.upperWatch > 0) {
      this.upperWatch -= dt;
      if (this.pos.y > 1.9) {
        this.upperWatch = 0;
        g.ach?.unlock('uppercut_air');
        g.comedy?.bonus('UPPERCUT AIRLINES', 120, 10);
        g.particles.text(this.headPos.add(new THREE.Vector3(0, 0.6, 0)), 'ABFLUG!', '#7df3ff', 1.3);
      }
    }
    if (!this.koed && this.headlessT > 0) {
      this.headlessT -= dt;
      p.lsx = -1.6 + Math.sin(this.t * 7) * 0.6;
      p.rsx = -1.6 + Math.cos(this.t * 7) * 0.6;
      p.lex = -0.3;
      p.rex = -0.3;
      p.sz = Math.sin(this.t * 4) * 0.25;
      p.lkx = 0.3;
      p.rkx = 0.3;
      if (this.onGround) {
        this.desired.set(Math.cos(this.t * 1.7 + this.id) * 1.6, 0, Math.sin(this.t * 1.3 + this.id) * 1.6);
        this.yaw += Math.sin(this.t * 2) * dt * 2;
      }
      if (this.headlessT <= 0) this.knockOut(this.headlessInfo || { dmg: 0, fromSever: true });
    } else if (!this.koed && this.fakeT > 0) {
      // lying still, peeking now and then
      this.fakeT -= dt;
      p.bx = -1.5;
      p.by = 0.12;
      p.lsz = -1.3;
      p.rsz = 1.3;
      p.lhz = -0.2;
      p.rhz = 0.2;
      p.ny = Math.sin(this.t * 0.6) > 0.8 ? 0.6 : 0;
      for (const e of this.c.eyes) e.scale.y = Math.sin(this.t * 0.6) > 0.8 ? 0.6 : 0.1;
      const far = this.pos.distanceTo(g.player.pos) > 6;
      if (this.fakeT <= 0 || (far && this.fakeT < 3)) {
        this.fakeT = 0;
        this.say('fakeWin', true);
        this.setState('flee');
        this.fleeFrom = g.player;
      }
    } else if (this.koed) {
      this.updateKO(dt, p);
    } else if (this.downT > 0) {
      this.downT -= dt;
      this.poseDown(p, dt);
      if (this.downT <= 0) this.c.stars.visible = false;
    } else {
      if (this.aiOverride && this.onGround) moveSpeed = this.aiOverride(dt, p);
      else if (this.staggerT <= 0 && this.stunT <= 0 && this.onGround) moveSpeed = this.think(dt, p);
      else if (this.stunT > 0) {
        this.poseStun(p);
        // stagger around in little circles
        if (this.onGround) {
          this.desired.set(Math.cos(this.t * 2.1 + this.id) * 0.7, 0, Math.sin(this.t * 1.6 + this.id) * 0.7);
          this.yaw += Math.sin(this.t * 1.3) * dt * 1.5;
        }
      }
      else this.poseHit(p);
    }
    applyCripple(this, p, dt);
    if (!this.koed && !(this.downT > 0)) hatBehaviour(this, p, dt);

    // physics
    const ctrl = this.knockT <= 0 && this.onGround && !this.koed && !(this.downT > 0);
    if (ctrl) {
      const k = 1 - Math.exp(-10 * dt);
      this.vel.x += (this.desired.x - this.vel.x) * k;
      this.vel.z += (this.desired.z - this.vel.z) * k;
    } else if (this.onGround) {
      const f = Math.exp(-(this.koed ? 3.5 : 5) * dt);
      this.vel.x *= f;
      this.vel.z *= f;
    }
    this.vel.y -= g.gravity * dt;
    // cap speed and move in small substeps so fast bodies can't tunnel through walls
    const hv = Math.hypot(this.vel.x, this.vel.z);
    if (hv > 22) {
      this.vel.x *= 22 / hv;
      this.vel.z *= 22 / hv;
    }
    if (this.vel.y > 14) this.vel.y = 14;
    const preSpeed = Math.hypot(this.vel.x, this.vel.z);
    const r = this.koed ? 0.35 : this.radius;
    const steps = Math.max(1, Math.ceil((preSpeed + Math.abs(this.vel.y)) * dt / 0.12));
    let hitWall = false;
    for (let s = 0; s < steps; s++) {
      this.pos.x += (this.vel.x * dt) / steps;
      this.pos.z += (this.vel.z * dt) / steps;
      this.pos.y += (this.vel.y * dt) / steps;
      if (g.world.resolveCircle(this.pos, r, this.pos.y, this.koed ? 0.4 : this.height)) hitWall = true;
    }
    // hard safety net: never leave the room
    const B = g.world.bounds;
    const px = this.pos.x, pz = this.pos.z;
    this.pos.x = clamp(this.pos.x, B.minX + r, B.maxX - r);
    this.pos.z = clamp(this.pos.z, B.minZ + r, B.maxZ - r);
    if (px !== this.pos.x || pz !== this.pos.z) hitWall = true;
    const ceil = (g.world.ceilingY || 6) - (this.koed ? 0.45 : this.height);
    if (this.pos.y > ceil) {
      this.pos.y = ceil;
      if (this.vel.y > 4) {
        Audio.play('thud', this.pos, 1.2);
        g.particles.spawn(this.pos.clone().setY(g.world.ceilingY - 0.05), { count: 12, color: 0xd8cbb0, speed: 2, size: 0.05, life: 1.2 });
        g.shakeAt(this.pos, 0.2);
      }
      this.vel.y = -Math.abs(this.vel.y) * 0.3;
    }
    if (this.pos.y < -0.5) this.pos.y = 0;
    if (hitWall && preSpeed > 5) {
      this.wallSlamT = g.time; // maps react to this (shelves, etc.)
      // slammed into wall/furniture
      Audio.play('thud', this.pos, 1);
      if (preSpeed > 7) {
        g.particles.wallSilhouette(this.pos.clone().setY(this.pos.y + 0.9), new THREE.Vector3(this.vel.x, 0, this.vel.z));
        g.shockwave?.(this.pos, 2.2, this);
        g.particles.text(this.headPos.add(new THREE.Vector3(0, 0.4, 0)), pick(['PLATSCH!', 'KLONK!', 'AUA WAND!', 'FLATSCH!']), '#ffe14a', 1);
      }
      g.items.wakeNear(this.pos.clone().setY(this.pos.y + 1), 1.5, 3);
      g.shakeAt(this.pos, 0.25);
      if (!this.koed && preSpeed > 7) {
        this.hp -= 10;
        this.staggerT = 0.8;
        if (this.hp <= 0) this.knockOut({ dir: this.vel.clone().setY(0).normalize().negate(), knock: 0.5, attacker: this.lastHitBy });
      }
      const bounce = this.koed ? -0.6 : -0.3;
      this.vel.x *= bounce;
      this.vel.z *= bounce;
    }
    const gh = g.world.groundHeight(this.pos.x, this.pos.z, r, this.pos.y);
    if (this.pos.y <= gh) {
      if (!this.onGround && this.vel.y < -6) {
        Audio.play('thud', this.pos, Math.min(-this.vel.y / 8, 1.5));
        if (this.vel.y < -9.5) g.shockwave?.(this.pos, 2.4, this);
        if (this.koed && this.koPose === 'butt') Audio.play('honk', this.pos, 1);
        g.particles.spawn(this.pos.clone().setY(gh + 0.05), { count: 6, color: 0xb8a68a, speed: 1.5, size: 0.06, life: 0.6 });
        if (this.koed) g.items.wakeNear(this.pos, 1.2, 2);
      }
      this.pos.y = gh;
      if (this.vel.y < 0) this.vel.y = 0;
      this.onGround = true;
      this.airTime = 0;
    } else {
      if (this.pos.y > gh + 0.05) this.onGround = false;
      this.airTime += dt;
    }
    // bodies flying into other people -> bowling
    if (!this.onGround || this.koed || this.knockT > 0) {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (sp > 5.5) {
        for (const o of g.npcs) {
          if (o === this || o.koed || o.bumpT > 0) continue;
          const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z;
          if (dx * dx + dz * dz < 0.6 * 0.6 && Math.abs(o.pos.y - this.pos.y) < 1.2) {
            o.bumpT = 0.6;
            const dir = new THREE.Vector3(this.vel.x, 0, this.vel.z).normalize();
            g.hit(o, { dmg: 8 + sp * 1.2, dir, knock: sp * 0.35, attacker: this.lastHitBy || null, body: true, point: o.chestPos, launch: 1.5 });
            this.vel.x *= 0.6;
            this.vel.z *= 0.6;
          }
        }
      }
    }
    this.bumpT = (this.bumpT || 0) - dt;
    if (this.spinAcc > 0) this.spinAcc = Math.max(0, this.spinAcc - dt * 0.45);
    this.updateBleeding(dt);
    // slap twirl & air spin
    if (this.spinT > 0) {
      this.spinT -= dt;
      this.yaw += this.spinV * dt;
    }
    if (!this.onGround && !this.koed && this.tossSpin) this.yaw += this.tossSpin * dt;
    if (this.onGround && !this.koed) this.tossSpin = 0;
    // delayed joining of the mass brawl
    if (this.joinT > 0 && !this.koed) {
      this.joinT -= dt;
      if (this.joinT <= 0) {
        const t = this.joinTarget && !this.joinTarget.koed ? this.joinTarget : this.game.randomNPCNear(this.pos, 10, this);
        if (t) this.provoke(t, true);
      }
    }

    // facing
    this.c.root.rotation.y = this.yaw;
    // walk animation
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (!this.koed && this.onGround && hs > 0.3 && this.staggerT <= 0) {
      this.walkPhase += dt * (4 + hs * 2.2);
      const a = Math.min(1, hs / 3.5);
      const s = Math.sin(this.walkPhase);
      p.lhx += s * 0.75 * a;
      p.rhx += -s * 0.75 * a;
      p.lkx += Math.max(0, -s) * 1.1 * a;
      p.rkx += Math.max(0, s) * 1.1 * a;
      if (!this.armsBusy) {
        p.lsx += -s * 0.6 * a;
        p.rsx += s * 0.6 * a;
      }
      p.by += Math.abs(Math.cos(this.walkPhase)) * 0.05 * a;
      if (this.limp) {
        p.sz += Math.sin(this.walkPhase) * 0.18;
        p.rkx += 0.4;
        p.by -= Math.max(0, Math.sin(this.walkPhase)) * 0.06;
      }
      p.sx += 0.08 * a;
      if (Math.floor(this.walkPhase / Math.PI) !== this._lastStep) {
        this._lastStep = Math.floor(this.walkPhase / Math.PI);
        if (hs > 2 && g.player && this.pos.distanceTo(g.player.pos) < 8) Audio.play('step', this.pos, 0.6);
      }
    }
    if (!this.onGround && !this.koed) {
      // flailing in the air
      p.lsx = -2.5 + Math.sin(this.t * 20) * 0.5;
      p.rsx = -2.5 + Math.cos(this.t * 20) * 0.5;
      p.lhx = -0.6;
      p.rkx = 0.8;
    }
    this.armsBusy = false;
    // gesture layer: only when free to move (not attacking, hurt, down or out)
    if (this.gestT > 0) {
      this.gestT -= dt;
      const free = !this.koed && !this.attack && this.staggerT <= 0 && !(this.downT > 0) && this.blockT <= 0 && this.onGround;
      if (free || (this.gest === 'wobble' && !this.koed) || (this.gest === 'panic' && !this.koed)) {
        const k = 1 - this.gestT / this.gestDur;
        const blend = Math.min(1, Math.min(k, 1 - k) * 6); // ease in/out
        const before = { ...p };
        GESTURES[this.gest](p, k, this.t);
        if (blend < 1) for (const key in p) p[key] = before[key] + (p[key] - before[key]) * blend;
      }
    }
    this.exprT = (this.exprT || 0) - dt;
    const exNow = this.pickExpr();
    this.applyExpr(exNow, dt, p);
    if (!this.koed && (this.raged || exNow === 'rage') && Math.random() < dt * (this.raged ? 10 : 3)) {
      const hp0 = this.headPos;
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(0.22 * this.scale);
      for (const sd of [-1, 1]) g.particles.spawn(hp0.clone().addScaledVector(right, sd), { count: 2, color: 0xf4f4f4, speed: 0.6, up: 1.2, size: 0.07, life: 0.7, gravity: -2 });
    }
    if (this.c.mouth && !this.c.spec.robot) {
      if (!this.c.teeth) {
        const t = box(0.09, 0.022, 0.014, '#f4f4f4', { cast: false, round: false });
        t.position.copy(this.c.mouth.position);
        t.position.z += 0.006;
        t.visible = false;
        this.c.mouth.parent.add(t);
        this.c.teeth = t;
      }
      const chatter = !this.koed && (exNow === 'fear' || exNow === 'terror');
      this.c.teeth.visible = chatter;
      if (chatter) this.c.teeth.position.y = this.c.mouth.position.y + (Math.random() - 0.5) * 0.02;
    }
    applyPose(this.c, dt, this.koed ? 9 : 16);
    for (const m of this.popping) {
      m.userData.pop -= dt * 6;
      if (m.userData.pop <= 0) {
        m.scale.setScalar(1);
        if (m.userData.ownMat && m.material.emissive) m.material.emissiveIntensity = 0;
        this.popping.delete(m);
      } else {
        const k = Math.sin(m.userData.pop * Math.PI) * 0.22;
        m.scale.set(1 + k, 1 - k * 0.6, 1 + k);
        if (m.userData.ownMat && m.material.emissive) {
          m.material.emissive.setRGB(1, 0.85, 0.8);
          m.material.emissiveIntensity = Math.max(0, m.userData.pop - 0.55) * 1.6;
        }
      }
    }
    // badly hurt people drip
    if (!this.koed && this.hp < this.maxHp * 0.4 && g.particles.gore === 'blut' && !this.c.spec.robot && chance(dt * 1.5)) {
      g.particles.spawn(this.headPos.add(new THREE.Vector3(0, -0.15, 0)), { count: 1, color: this.c.spec.alien ? 0x4fd81a : 0x8a0b0b, speed: 0.3, up: 0, size: 0.035, life: 2 });
    }
    // stars
    if (this.c.stars.visible) {
      this.c.stars.children.forEach((s, i) => {
        const a = this.t * 4 + s.userData.a;
        s.position.set(Math.cos(a) * 0.25, Math.sin(this.t * 6 + i) * 0.04, Math.sin(a) * 0.25);
      });
      if (this.koed) {
        this.starsT -= dt;
        if (this.starsT <= 0) this.c.stars.visible = false;
      } else if (this.stunT <= 0) this.c.stars.visible = false;
    }
  }

  updateKO(dt, p) {
    const g = this.game;
    if (this.postT > 0) {
      // after the fight: up again, dazed, grudging applause
      this.postT -= dt;
      this.c.stars.visible = true;
      p.sz = Math.sin(this.t * 2.5) * 0.12;
      p.nz = Math.sin(this.t * 2) * 0.2;
      const clap = Math.abs(Math.sin(this.t * 9));
      p.lsx = -1.3;
      p.rsx = -1.3;
      p.lex = -1.2;
      p.rex = -1.2;
      p.lsz = 0.25 - clap * 0.35;
      p.rsz = -0.25 + clap * 0.35;
      this.yaw = dampAngle(this.yaw, Math.atan2(g.player.pos.x - this.pos.x, g.player.pos.z - this.pos.z), 3, dt);
      return;
    }
    if (this.onGround && g.particles.gore !== 'aus' && !this.c.spec.robot && this.poolT !== undefined && this.poolT < 6) {
      if (!this.pool) {
        const col = g.particles.gore === 'konfetti' ? '#ff6fb0' : this.c.spec.alien ? '#3a8a1a' : '#4a0303';
        this.pool = box(1, 0.012, 1, col, { cast: false });
        this.pool.receiveShadow = true;
        g.scene.add(this.pool);
        this.poolBase = 0.15 + Math.min(1, (this.maxHp - this.hp + 60) / 160) * 0.6;
      }
      this.poolT += dt;
      const k = Math.min(1, this.poolT / 6);
      const s = (0.2 + k * 1.2) * this.poolBase * 1.6;
      const fwd = this.forward().multiplyScalar(0.55 * this.koDir);
      this.pool.position.set(this.pos.x + fwd.x, this.pos.y + 0.007, this.pos.z + fwd.z);
      this.pool.scale.set(s, 1, s * 0.8);
      this.pool.rotation.y = this.yaw;
    }
    p.bx = 1.5 * this.koDir;
    p.by = 0.12;
    p.lsz = -1.3;
    p.rsz = 1.3;
    p.lsx = -0.2;
    p.rsx = 0.3;
    p.lhz = -0.25;
    p.rhz = 0.25;
    p.lkx = 0.2;
    p.nx = 0.2 * this.koDir;
    if (this.koPose === 'butt') {
      // face down, behind up in the air
      p.bx = 1.2;
      p.hy = 0.12;
      p.lhx = -1.3;
      p.rhx = -1.3;
      p.lkx = 1.6;
      p.rkx = 1.6;
      p.sx = 0.9;
      p.lsx = -2.6;
      p.rsx = -2.6;
    } else if (this.koPose === 'splits') {
      p.lhz = -1.3;
      p.rhz = 1.3;
      p.lsx = -3.0;
      p.rsx = -3.0;
    } else if (this.koPose === 'starfish') {
      p.lhz = -0.8;
      p.rhz = 0.8;
      p.lsz = -2.4;
      p.rsz = 2.4;
    }
    if (!this.onGround) {
      this.yaw += this.tossSpin * dt;
      p.lsx = -2.6;
      p.rsx = -2.2;
    }
  }

  poseHit(p) {
    p.sx = -0.35;
    p.nx = -0.45;
    p.sz = Math.sin(this.t * 13) * 0.1;
    p.lsx = -0.8;
    p.rsx = -0.6;
    p.lsz = -0.6;
    p.rsz = 0.6;
    p.hy = -0.04;
    p.brow = 0.5;
  }
  poseStun(p) {
    this.c.stars.visible = true;
    p.sz = Math.sin(this.t * 3) * 0.18;
    p.sx = 0.1 + Math.sin(this.t * 2.3) * 0.1;
    p.nx = 0.2;
    p.nz = Math.sin(this.t * 3 + 1) * 0.25;
    p.lsx = 0.1;
    p.rsx = 0.1;
    p.lsz = -0.3;
    p.rsz = 0.3;
    p.lkx = 0.3;
    p.rkx = 0.2;
    p.hy = -0.06;
  }

  faceTowards(x, z, dt, rate = 10) {
    const want = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.yaw = dampAngle(this.yaw, want, rate, dt);
  }

  // navigate to point; returns distance remaining
  moveTo(x, z, speed, dt, face = true) {
    const g = this.game;
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.15) return dist;
    let tx = x, tz = z;
    if (!g.world.navLOS(this.pos.x, this.pos.z, x, z)) {
      this.pathT -= dt;
      if (!this.path || this.pathT <= 0 || this.pathGoal.distanceTo(new THREE.Vector3(x, 0, z)) > 1.2) {
        this.path = g.world.findPath(this.pos.x, this.pos.z, x, z);
        this.pathGoal.set(x, 0, z);
        this.pathT = rand(0.6, 1.2);
      }
      if (this.path && this.path.length) {
        while (this.path.length > 1 && Math.hypot(this.path[0].x - this.pos.x, this.path[0].z - this.pos.z) < 0.35) this.path.shift();
        // skip ahead when visible
        if (this.path.length > 1 && g.world.navLOS(this.pos.x, this.pos.z, this.path[1].x, this.path[1].z)) this.path.shift();
        tx = this.path[0].x;
        tz = this.path[0].z;
      }
    } else this.path = null;
    const ddx = tx - this.pos.x, ddz = tz - this.pos.z;
    const dd = Math.hypot(ddx, ddz) || 1;
    const limpK = this.limp ? (this.limp >= 2 ? 0.45 : 0.65) : 1;
    this.desired.set((ddx / dd) * speed * limpK, 0, (ddz / dd) * speed * limpK);
    if (face) this.faceTowards(tx, tz, dt, 9);
    return dist;
  }

  // returns nothing; sets desired velocity and pose
  think(dt, p) {
    switch (this.state) {
      case 'idle':
        return this.doIdle(dt, p);
      case 'fight':
        return this.doFight(dt, p);
      case 'flee':
        return this.doFlee(dt, p);
      case 'cower':
        return this.doCower(dt, p);
      case 'cheer':
        return this.doCheer(dt, p);
    }
  }

  doIdle(dt, p) {
    const t = this.t;
    switch (this.idle) {
      case 'drink': {
        this.returnHome(dt);
        this.idleGestT = (this.idleGestT ?? rand(3, 8)) - dt;
        if (this.idleGestT <= 0) {
          this.idleGestT = rand(6, 11);
          this.gesture(pick(['cheers', 'laugh']), 1.5);
        }
        const cyc = (t % 6) / 6;
        if (cyc > 0.75) {
          p.rsx = -1.2;
          p.rex = -2.3;
          p.nx = -0.35;
        } else {
          p.rsx = -0.4;
          p.rex = -1.3;
        }
        p.lsx = Math.sin(t * 0.7) * 0.1;
        this.armsBusy = true;
        break;
      }
      case 'talk': {
        this.returnHome(dt);
        this.idleGestT = (this.idleGestT ?? rand(1, 4)) - dt;
        if (this.idleGestT <= 0) {
          this.idleGestT = rand(2.5, 5.5);
          this.gesture(pick(['point', 'shrug', 'facepalm', 'laugh', 'wave']), rand(1.1, 1.8));
        }
        const k = Math.sin(t * 2.2), k2 = Math.sin(t * 1.7 + 1);
        p.lsx = -0.5 - Math.max(0, k) * 0.6;
        p.lex = -1.2;
        p.lsz = -0.2;
        p.rsx = -0.4 - Math.max(0, k2) * 0.7;
        p.rex = -1.3;
        p.ny = Math.sin(t * 0.6) * 0.3;
        p.nx = Math.sin(t * 3) * 0.05;
        p.sy = Math.sin(t * 0.8) * 0.1;
        this.armsBusy = true;
        break;
      }
      case 'dance': {
        this.returnHome(dt, 0.6);
        const b = t * 8;
        p.by = Math.abs(Math.sin(b * 0.5)) * 0.08;
        p.hy = -Math.abs(Math.sin(b * 0.5)) * 0.06;
        p.lkx = Math.abs(Math.sin(b * 0.5)) * 0.3;
        p.rkx = Math.abs(Math.sin(b * 0.5)) * 0.3;
        p.sz = Math.sin(b * 0.25) * 0.15;
        p.lsx = -1.5 - Math.sin(b * 0.5) * 1.2;
        p.rsx = -1.5 + Math.sin(b * 0.5) * 1.2;
        p.lsz = -0.4;
        p.rsz = 0.4;
        p.lex = -0.6;
        p.rex = -0.6;
        p.ny = Math.sin(b * 0.25) * 0.4;
        this.yaw += dt * Math.sin(t * 0.4) * 0.8;
        this.armsBusy = true;
        break;
      }
      case 'lean': {
        this.returnHome(dt);
        p.sx = 0.12;
        p.rsx = -0.9;
        p.rex = -1.4;
        p.lsx = -0.6;
        p.lex = -1.5;
        p.lhx = 0.15;
        p.rhx = -0.1;
        p.ny = Math.sin(t * 0.3) * 0.5;
        this.armsBusy = true;
        break;
      }
      case 'play': {
        this.returnHome(dt);
        p.lsx = -1.0;
        p.lex = -0.8 + Math.sin(t * 13) * 0.08;
        p.rsx = -1.0;
        p.rex = -0.8 + Math.sin(t * 17) * 0.1;
        p.sx = 0.15;
        p.nx = 0.1;
        this.armsBusy = true;
        break;
      }
      case 'music': {
        this.returnHome(dt);
        p.lsx = -1.0;
        p.lex = -1.4;
        p.rsx = -0.9;
        p.rex = -1.5;
        p.by = Math.abs(Math.sin(t * 4.5)) * 0.04;
        p.sz = Math.sin(t * 2.25) * 0.08;
        p.nx = Math.sin(t * 4.5) * 0.08;
        this.armsBusy = true;
        break;
      }
      case 'bartend': {
        this.wanderT -= dt;
        if (!this.wanderGoal || this.wanderT <= 0) {
          const span = this.spec.span || 3;
          this.wanderGoal = this.spec.spanAxis === 'z' ? new THREE.Vector3(this.home.x, 0, this.home.z + rand(-span, span)) : new THREE.Vector3(this.home.x + rand(-span, span), 0, this.home.z);
          this.wanderT = rand(2.5, 5);
        }
        const d = this.moveTo(this.wanderGoal.x, this.wanderGoal.z, 1.2, dt);
        if (d < 0.3) {
          if (this.spec.spanAxis === 'z') this.faceTowards(this.home.x - 5, this.pos.z, dt, 4);
          else this.faceTowards(this.pos.x, this.home.z + 5, dt, 4);
          p.rsx = -0.9;
          p.rex = -0.6;
          p.rsy = Math.sin(t * 6) * 0.4;
          this.armsBusy = true;
        }
        break;
      }
      case 'wander':
      default: {
        this.wanderT -= dt;
        if (!this.wanderGoal || this.wanderT <= 0) {
          const g = this.game;
          for (let i = 0; i < 6; i++) {
            const x = this.home.x + rand(-4, 4), z = this.home.z + rand(-4, 4);
            const [ci, cj] = g.world.cellOf(x, z);
            if (g.world.walkable(ci, cj)) {
              this.wanderGoal = new THREE.Vector3(x, 0, z);
              break;
            }
          }
          this.wanderT = rand(4, 9);
        }
        if (this.wanderGoal) {
          const d = this.moveTo(this.wanderGoal.x, this.wanderGoal.z, 1.1, dt);
          if (d < 0.3) {
            p.ny = Math.sin(t * 0.5) * 0.6;
            p.lsx = Math.sin(t) * 0.05;
          }
        }
        break;
      }
    }
    // breathing
    p.sx += Math.sin(this.t * 1.8) * 0.02;
    return 0;
  }

  returnHome(dt, tol = 0.25) {
    const d = Math.hypot(this.home.x - this.pos.x, this.home.z - this.pos.z);
    if (d > tol) this.moveTo(this.home.x, this.home.z, 1.3, dt);
    else this.yaw = dampAngle(this.yaw, this.homeYaw, 3, dt);
  }

  pickTarget() {
    const g = this.game;
    let pl = null;
    for (const q of [g.player, g.remote]) if (q && !q.koed && (!pl || q.pos.distanceToSquared(this.pos) < pl.pos.distanceToSquared(this.pos))) pl = q;
    if (this.hatesPlayer && pl && (chance(0.75) || this.boss)) return pl;
    // nearest hostile NPC currently fighting
    let best = null, bd = 64;
    for (const o of g.npcs) {
      if (o === this || o.koed) continue;
      if (o.state !== 'fight' && !chance(0.1)) continue;
      const d = o.pos.distanceToSquared(this.pos);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    if (best) return best;
    if (pl && (this.hatesPlayer || g.chaos > 0.4)) return pl;
    return null;
  }

  doFight(dt, p) {
    const g = this.game;
    if (!this.target || this.target.koed) {
      this.target = this.pickTarget();
      if (!this.target) {
        this.setState(chance(0.5) ? 'cheer' : 'idle');
        return;
      }
    }
    const tg = this.target;
    if (!tg.isPlayer) g.playerAttackers.delete(this);
    const dx = tg.pos.x - this.pos.x, dz = tg.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const heightDiff = tg.pos.y - this.pos.y;
    const reach = (this.held ? this.held.def.reach * 0.75 : 0.95) * Math.max(1, this.scale * 0.9) + tg.radius;
    p.brow = 1;
    // guard pose baseline
    if (!this.held) {
      p.lsx = -1.0;
      p.lex = -1.9;
      p.lsz = -0.15;
      p.rsx = -0.8;
      p.rex = -2.0;
      p.rsz = 0.15;
    } else {
      p.rsx = -0.9;
      p.rex = -0.9;
      p.lsx = -0.7;
      p.lex = -1.6;
    }
    p.sx = 0.15;
    p.hy = -0.05;
    p.lkx = 0.25;
    p.rkx = 0.25;
    p.lhx = -0.2;
    p.rhx = 0.05;
    this.armsBusy = true;
    if (this.blockT > 0) {
      p.lsx = -1.6;
      p.lex = -2.4;
      p.rsx = -1.6;
      p.rex = -2.4;
      p.lsz = 0.3;
      p.rsz = -0.3;
      p.nx = 0.3;
    }

    // a desperate last lunge
    if (this.pendingLunge && !this.attack && tg.isPlayer) {
      this.pendingLunge = false;
      this.startAttack('lunge');
      this.say('lastBreath', true);
      g.particles.text(this.headPos.add(new THREE.Vector3(0, 0.6, 0)), 'LETZTER ATEMZUG!', '#ff3b3b', 1.2);
      Audio.play('scream', this.pos, (this.spec.voice || 1) * 0.9);
    }
    // attack in progress
    if (this.attack) {
      this.faceTowards(tg.pos.x, tg.pos.z, dt, this.attack.t < this.attack.windup ? 8 : 2);
      this.runAttack(dt, p, tg, dist, reach);
      return;
    }

    // unreachable target (elevated) -> throw stuff
    const unreachable = heightDiff > 0.85;
    if (unreachable) {
      this.faceTowards(tg.pos.x, tg.pos.z, dt);
      if (this.held) {
        if (this.cooldown <= 0) this.startAttack('throw');
        else if (dist < 2) this.desired.set(-dx / dist, 0, -dz / dist).multiplyScalar(1.5);
      } else {
        const it = g.items.nearestFree(this.pos, 7);
        if (it) {
          it.reserved = true;
          this.fetch = it;
          const d = this.moveTo(it.pos.x, it.pos.z, this.speed * 0.9, dt);
          if (d < 0.6) {
            this.equip(it);
            this.cooldown = 0.4;
          }
        } else {
          if (dist > 1.6) this.moveTo(tg.pos.x, tg.pos.z, this.speed * 0.6, dt);
          if (chance(dt * 0.4)) this.say('taunt');
          p.rsx = -2.7 + Math.sin(this.t * 10) * 0.3; // shaking fist
          p.rex = -0.5;
        }
      }
      return;
    }
    if (this.fetch) {
      this.fetch.reserved = false;
      this.fetch = null;
    }

    // occasional weapon grab when starting a fight
    if (!this.held && this.stateT < 0.2 && this.temper === 'aggro' && chance(0.35)) {
      const it = g.items.nearestFree(this.pos, 4, (i) => !i.def.food);
      if (it) {
        it.reserved = true;
        this.fetch = it;
        this.grabbing = it;
      }
    }
    if (this.grabbing) {
      if (this.grabbing.holder || this.grabbing.dead) this.grabbing = null;
      else {
        const d = this.moveTo(this.grabbing.pos.x, this.grabbing.pos.z, this.speed, dt);
        if (d < 0.6) {
          this.equip(this.grabbing);
          this.grabbing = null;
          this.say('aggro');
        }
        if (this.stateT > 4) this.grabbing = null;
        return;
      }
    }

    // throw a held fragile/small item from range
    if (this.held && dist > 3.5 && dist < 11 && this.cooldown <= 0 && (this.held.def.fragile || this.held.def.food || this.held.def.small) && chance(dt * 0.45)) {
      this.faceTowards(tg.pos.x, tg.pos.z, dt, 20);
      this.startAttack('throw');
      return;
    }

    // attack tokens: only a few NPCs may actively press the player at once
    if (tg.isPlayer && !this.boss) {
      const tokens = g.playerAttackers;
      if (!tokens.has(this)) {
        if (tokens.size < g.maxAttackers && dist < 6) tokens.add(this);
        else {
          // hover around at a distance, taunting
          const want = 2.6 + (this.id % 3) * 0.4;
          const px = -dz / (dist || 1), pz = dx / (dist || 1);
          const side = Math.sin(this.t * 0.5 + this.id) > 0 ? 1 : -1;
          if (dist > want + 1.5) this.moveTo(tg.pos.x, tg.pos.z, this.speed * 0.8, dt, false);
          else {
            const back = dist < want ? -1 : 0.3;
            this.desired.set(px * side * 1.1 + (dx / dist) * back * 1.6, 0, pz * side * 1.1 + (dz / dist) * back * 1.6);
          }
          this.faceTowards(tg.pos.x, tg.pos.z, dt, 8);
          if (chance(dt * 0.15)) this.say('taunt');
          else if (!(this.gestT > 0) && chance(dt * 0.35)) this.gesture(pick(GESTURE_FOR.taunt), 1.3);
          return;
        }
      }
    }

    if (dist > reach + 0.15) {
      // approach (with a little flanking offset so groups surround)
      const off = ((this.id % 5) - 2) * 0.35;
      const px = -dz / (dist || 1), pz = dx / (dist || 1);
      const sp = dist > 4 ? this.speed : this.speed * 0.75;
      this.moveTo(tg.pos.x + px * off, tg.pos.z + pz * off, sp, dt, false);
      this.faceTowards(tg.pos.x, tg.pos.z, dt, 8);
    } else {
      this.faceTowards(tg.pos.x, tg.pos.z, dt, 10);
      // spacing / strafing
      const side = Math.sin(this.t * 0.9 + this.id) > 0 ? 1 : -1;
      const px = -dz / (dist || 1), pz = dx / (dist || 1);
      let back = dist < reach * 0.6 ? -1 : 0;
      this.desired.set(px * side * 0.8 + (dx / dist) * back * 1.5, 0, pz * side * 0.8 + (dz / dist) * back * 1.5);
      // react to player's attack with a block
      if (tg.isPlayer && tg.action && tg.action.t < 0.12 && this.blockT <= 0 && chance(this.skill * 0.5)) this.blockT = 0.45;
      if (this.cooldown <= 0 && this.blockT <= 0) {
        let kind;
        if (this.boss && chance(0.3)) kind = 'slam';
        else if (this.held) kind = chance(0.15) && dist > 1.5 ? 'throw' : 'swing';
        else kind = pick(['jab', 'jab', 'hook', 'hook', 'kick']);
        this.startAttack(kind);
      }
    }
    if (this.speakT < 0 && chance(dt * 0.25)) this.say(tg.isPlayer ? 'aggro' : 'aggro');
  }

  startAttack(kind) {
    const it = this.held;
    const spd = it ? it.def.speed / 0.45 : 1;
    const T = {
      jab: { windup: 0.3, strike: 0.1, recover: 0.3, dmg: this.dmg * 0.75, knock: 0.9 },
      hook: { windup: 0.5, strike: 0.12, recover: 0.38, dmg: this.dmg * 1.15, knock: 1.5 },
      kick: { windup: 0.45, strike: 0.14, recover: 0.42, dmg: this.dmg * 0.9, knock: 2.6 },
      swing: { windup: 0.55 * spd, strike: 0.12, recover: 0.45 * spd, dmg: it ? it.def.dmg * 0.75 + this.dmg * 0.3 : this.dmg, knock: it ? it.def.knock : 1 },
      throw: { windup: 0.5, strike: 0.08, recover: 0.4, dmg: 0, knock: 0 },
      slam: { windup: 0.95, strike: 0.15, recover: 0.8, dmg: this.dmg * 1.8, knock: 3.5 },
      lunge: { windup: 0.7, strike: 0.4, recover: 0.7, dmg: this.dmg * 1.9, knock: 3.4 },
    }[kind];
    this.attack = { kind, t: 0, done: false, ...T };
    if (this.boss) this.attack.windup *= 0.9;
  }

  runAttack(dt, p, tg, dist, reach) {
    const a = this.attack;
    a.t += dt;
    const g = this.game;
    const tw = a.windup, ts = tw + a.strike, te = ts + a.recover;
    const phase = a.t < tw ? 'wind' : a.t < ts ? 'strike' : 'recover';
    // poses
    switch (a.kind) {
      case 'jab':
        if (phase === 'wind') {
          p.lsx = -1.1;
          p.lex = -2.2;
          p.sy = -0.25;
        } else if (phase === 'strike') {
          p.lsx = -1.6;
          p.lex = -0.05;
          p.sy = 0.35;
          p.sx = 0.3;
        }
        break;
      case 'hook':
      case 'swing':
        if (phase === 'wind') {
          p.rsx = a.kind === 'swing' ? -2.9 : -0.5;
          p.rex = a.kind === 'swing' ? -0.6 : -1.9;
          p.rsz = 0.4;
          p.sy = 0.45;
          p.sx = -0.1;
          p.brow = 1.5;
        } else if (phase === 'strike') {
          p.rsx = a.kind === 'swing' ? -0.6 : -1.6;
          p.rex = -0.1;
          p.rsz = 0;
          p.sy = -0.5;
          p.sx = 0.35;
        }
        break;
      case 'kick':
        if (phase === 'wind') {
          p.rhx = -0.9;
          p.rkx = 1.6;
          p.sx = -0.15;
        } else if (phase === 'strike') {
          p.rhx = -1.55;
          p.rkx = 0.05;
          p.sx = -0.3;
          p.lsz = -0.8;
          p.rsz = 0.8;
        }
        break;
      case 'throw':
        if (phase === 'wind') {
          p.rsx = -2.7;
          p.rex = -1.3;
          p.rsz = 0.3;
          p.sy = 0.5;
        } else {
          p.rsx = -1.2;
          p.rex = -0.1;
          p.sy = -0.5;
        }
        break;
      case 'lunge':
        this.lunging = phase !== 'recover';
        if (phase === 'wind') {
          p.hy = -0.25;
          p.lkx = 0.9;
          p.rkx = 0.9;
          p.sx = 0.35;
          p.lsx = 0.6;
          p.rsx = 0.6;
          p.brow = 2;
          p.sz = Math.sin(this.t * 40) * 0.05;
        } else if (phase === 'strike') {
          const f = this.forward();
          this.vel.x = f.x * 7.5;
          this.vel.z = f.z * 7.5;
          this.knockT = 0.05;
          p.sx = 0.5;
          p.lsx = -1.6;
          p.rsx = -1.6;
          p.lex = -0.1;
          p.rex = -0.1;
        }
        break;
      case 'slam':
        if (phase === 'wind') {
          p.lsx = -3.0;
          p.rsx = -3.0;
          p.lex = -0.4;
          p.rex = -0.4;
          p.sx = -0.3;
          p.hy = 0.02;
          p.brow = 2;
          if (a.t < 0.05) this.say('aggro', true);
        } else {
          p.lsx = -0.9;
          p.rsx = -0.9;
          p.lex = -0.1;
          p.rex = -0.1;
          p.sx = 0.6;
          p.hy = -0.25;
          p.lkx = 0.7;
          p.rkx = 0.7;
        }
        break;
    }
    if (phase === 'wind' && a.t > tw - dt && a.kind !== 'throw') Audio.play('whoosh', this.pos, 0.8);
    if (a.kind === 'lunge' && phase === 'strike' && !a.done && dist < reach + 0.4) a.hitNow = true;
    if (phase !== 'wind' && !a.done && (a.kind !== 'lunge' || a.hitNow || phase === 'recover')) {
      a.done = true;
      if (a.kind === 'throw') {
        if (this.held) {
          const it = this.held;
          this.held = null;
          const from = this.chestPos.add(new THREE.Vector3(0, 0.3, 0)).add(this.forward().multiplyScalar(0.5));
          const aim = (tg.isPlayer ? tg.pos.clone().setY(tg.pos.y + 1.2) : tg.chestPos).sub(from);
          const d = aim.length();
          aim.normalize();
          aim.y += d * 0.02;
          aim.normalize();
          // lead slightly
          g.items.throwItem(it, from, aim, it.def.heavy ? 11 : 15, this);
          Audio.play('whoosh', this.pos, 1.2);
        }
      } else if (a.kind === 'slam') {
        g.shakeAt(this.pos, 0.9);
        Audio.play('thud', this.pos, 2.2);
        g.particles.spawn(this.pos.clone().add(this.forward().multiplyScalar(1)), { count: 30, color: 0xa08a6a, speed: 5, up: 3, size: 0.08, life: 1 });
        g.items.wakeNear(this.pos, 3.5, 5);
        for (const c of g.characters()) {
          if (c === this || c.koed) continue;
          const d = c.pos.distanceTo(this.pos);
          if (d < 2.6 && Math.abs(c.pos.y - this.pos.y) < 0.8) {
            const dir = c.pos.clone().sub(this.pos).setY(0).normalize();
            g.hit(c, { dmg: a.dmg * (1 - d / 3.2), dir, knock: a.knock, launch: 4, attacker: this, unblockable: d < 1.2, point: c.pos.clone().setY(c.pos.y + 1) });
          }
        }
      } else {
        const r = a.kind === 'kick' ? reach + 0.25 : reach + 0.1;
        const dx = tg.pos.x - this.pos.x, dz = tg.pos.z - this.pos.z;
        const fd = this.forward();
        const dd = Math.hypot(dx, dz) || 1;
        const facing = (dx / dd) * fd.x + (dz / dd) * fd.z;
        const hd = tg.pos.y - this.pos.y;
        if (dd < r && facing > 0.4 && hd < 0.9 && hd > -0.6) {
          g.hit(tg, {
            dmg: a.dmg * rand(0.85, 1.15),
            dir: new THREE.Vector3(dx / dd, 0, dz / dd),
            knock: a.knock,
            attacker: this,
            item: a.kind === 'swing' ? this.held : null,
            kick: a.kind === 'kick',
            point: tg.isPlayer ? tg.pos.clone().setY(tg.pos.y + 1.4) : tg.chestPos,
            launch: a.knock > 2.5 ? 2 : 0,
          });
          if (a.kind === 'swing' && this.held) {
            this.held.durability--;
            if (this.held.durability <= 0) g.items.breakItem(this.held);
          }
        } else {
          Audio.play('whoosh', this.pos, 1);
        }
      }
    }
    if (a.t >= te) {
      this.attack = null;
      this.lunging = false;
      // hand the token back now and then so others get a turn
      if (tg.isPlayer && chance(0.35)) g.playerAttackers.delete(this);
      const agg = this.boss ? 0.5 : this.temper === 'aggro' ? 0.7 : 1;
      this.cooldown = rand(0.5, 1.4) * agg * (2 - g.difficulty);
    }
  }

  doFlee(dt, p) {
    const g = this.game;
    const from = this.fleeFrom && !this.fleeFrom.koed ? this.fleeFrom : g.player;
    const dx = this.pos.x - from.pos.x, dz = this.pos.z - from.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d > 9 && this.stateT > 3) {
      this.setState('cower');
      return;
    }
    // pick a flee goal far away
    if (!this.fleeGoal || this.stateT % 2 < dt || Math.hypot(this.fleeGoal.x - this.pos.x, this.fleeGoal.z - this.pos.z) < 0.6) {
      let best = null, bs = -1;
      for (let i = 0; i < 10; i++) {
        const b = g.world.bounds;
        const x = rand(b.minX + 1, b.maxX - 1), z = rand(b.minZ + 1, b.maxZ - 1);
        const [ci, cj] = g.world.cellOf(x, z);
        if (!g.world.walkable(ci, cj)) continue;
        const s = Math.hypot(x - from.pos.x, z - from.pos.z);
        if (s > bs) {
          bs = s;
          best = new THREE.Vector3(x, 0, z);
        }
      }
      this.fleeGoal = best;
    }
    if (this.fleeGoal) this.moveTo(this.fleeGoal.x, this.fleeGoal.z, this.speed * 1.05, dt);
    p.lsx = -2.6 + Math.sin(this.t * 14) * 0.4;
    p.rsx = -2.6 + Math.cos(this.t * 14) * 0.4;
    p.lex = -0.3;
    p.rex = -0.3;
    this.armsBusy = true;
    if (chance(dt * 0.3)) this.say('flee');
  }

  doCower(dt, p) {
    const g = this.game;
    p.hy = -0.35;
    p.lkx = 1.3;
    p.rkx = 1.3;
    p.lhx = -1.0;
    p.rhx = -1.0;
    p.sx = 0.5;
    p.lsx = -2.6;
    p.rsx = -2.6;
    p.lex = -1.3;
    p.rex = -1.3;
    p.nx = 0.4;
    p.sz = Math.sin(this.t * 25) * 0.03;
    this.armsBusy = true;
    const pl = g.player;
    if (this.stateT > 6 && pl.pos.distanceTo(this.pos) > 6 && chance(dt * 0.3)) this.setState('idle');
    if (pl.pos.distanceTo(this.pos) < 2.2 && this.stateT > 1.5 && chance(dt * 0.8)) {
      this.setState('flee');
      this.fleeFrom = pl;
    }
  }

  doCheer(dt, p) {
    const g = this.game;
    const tgt = this.cheerAt && !this.cheerAt.koed ? this.cheerAt : g.player;
    const d = Math.hypot(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
    if (d > 5) this.moveTo(tgt.pos.x, tgt.pos.z, 1.8, dt);
    else if (d < 2.5) {
      const dx = this.pos.x - tgt.pos.x, dz = this.pos.z - tgt.pos.z;
      this.desired.set(dx / d, 0, dz / d).multiplyScalar(1.2);
    }
    this.faceTowards(tgt.pos.x, tgt.pos.z, dt, 6);
    const b = this.t * 9 + this.id;
    p.lsx = -2.8 + Math.sin(b) * 0.4;
    p.rsx = -2.8 + Math.sin(b + 1.5) * 0.4;
    p.lex = -0.4;
    p.rex = -0.4;
    p.by = Math.abs(Math.sin(b)) * 0.08;
    p.brow = 0.6;
    this.armsBusy = true;
    if (chance(dt * 0.25)) this.say('cheer');
    // eventually join
    if (this.stateT > 2 && chance(dt * (0.08 + g.chaos * 0.3))) {
      const t = this.pickTarget() || g.player;
      this.provoke(t, true);
    }
    if (this.stateT > 25 && g.chaos < 0.1) this.setState('idle');
  }
}

function randTeeth() {
  return Math.floor(rand(1, 3.99));
}
