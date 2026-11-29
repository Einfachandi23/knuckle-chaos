// Klotzkopf Krawall — game orchestration
import * as THREE from 'three';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from '../vendor/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from '../vendor/jsm/shaders/FXAAShader.js';
import { GTAOPass } from '../vendor/jsm/postprocessing/GTAOPass.js';
import { SMAAPass } from '../vendor/jsm/postprocessing/SMAAPass.js';
import { BokehPass } from '../vendor/jsm/postprocessing/BokehPass.js';
import { RoomEnvironment } from '../vendor/jsm/environments/RoomEnvironment.js';
import { World } from './world.js';
import { Comedy, SILLY_FINISH, SMALL_SILLY } from './comedy.js';
import { Achievements, ACHIEVEMENTS } from './achievements.js';
import { STYLE, MAT_ARGS, setStyle, mat as mkMat } from './util.js';
import { Particles } from './particles.js';
import { ItemManager } from './items.js';
import { NPC } from './npc.js';
import { Player } from './player.js';
import { HUD } from './hud.js';
import { MAPS, addDust, decorateLevel, updateProps } from './maps.js';
import { canStuff, stuffTarget } from './stuff.js';
import { grabTarget, releaseGrab, updateThrown } from './grab.js';
import { hatTarget, updateFlyingHats } from './hats.js';
import { funSetupLevel, funUpdate, funPreHit, funOnHit, nearCannon } from './fun.js';
import { fun2Setup, fun2Update, fun2OnHit, fun2OnKO, hangSpot, tableSpot, bracesTarget, doorSpot, clampedDoorNear } from './fun2.js';
import { bossStuffTarget } from './stuff.js';
import { Audio } from './audio.js';
import { rand, pick, clamp, fmtTime, chance, seedRandom, unseedRandom } from './util.js';
import { teamMove, teamMoveFx } from './team.js';
import { gainSpecial, updateSpecials } from './special.js';
import { setupEditor, grantXP, applyViewmodelLook } from './profile.js';
import { NET, netHostUpdate, netClientUpdate, netOnBuild, netInstallHooks, netOnStartMap, netOnFinish, netOnMenu, netPlayerDown, netNewSeed, setupLobby, leave as netLeave, netFeed, myName, setupUpdater, setupChat } from './net.js';

const $ = (id) => document.getElementById(id);

// ---------------- input ----------------
class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.press = new Set();
    this.mouse = [false, false, false];
    this.mdx = 0;
    this.mdy = 0;
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (!this.keys.has(e.code)) this.press.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.mouse[e.button] = true;
      this.press.add('Mouse' + e.button);
    });
    addEventListener('mouseup', (e) => (this.mouse[e.button] = false));
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.mdx += e.movementX;
      this.mdy += e.movementY;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => {
      this.keys.clear();
      this.mouse = [false, false, false];
    });
  }
  down(c) {
    return this.keys.has(c);
  }
  pressed(c) {
    return this.press.has(c);
  }
  endFrame() {
    this.press.clear();
    this.mdx = 0;
    this.mdy = 0;
  }
  reset() {
    this.keys.clear();
    this.press.clear();
    this.mouse = [false, false, false];
    this.mdx = this.mdy = 0;
  }
}

const COMIC = ['BAM!', 'WUMMS!', 'KLONK!', 'ZACK!', 'PENG!', 'BOING!', 'KRACH!', 'PAFF!', 'RUMMS!'];

class Game {
  constructor() {
    this.canvas = $('c');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = STYLE.voxel ? 1.22 : STYLE.simple ? 1.3 : 1.35;
    if (STYLE.voxel) this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.autoClear = false;
    this.camera0 = null;
    this.camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.05, 120);
    this.camera.layers.enable(1);
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.01, 10);
    this.vmAmb = new THREE.HemisphereLight(0xffffff, 0x444444, 1.4);
    this.vmDir = new THREE.DirectionalLight(0xffffff, 1.4);
    this.vmDir.position.set(0.5, 1, 0.6);
    this.vmScene.add(this.vmAmb, this.vmDir);
    this.input = new Input(this.canvas);
    this.hud = new HUD();
    this.ach = new Achievements(this.hud);
    this.comedy = new Comedy(this);
    this.player = new Player(this);
    this.vmScene.add(this.player.vm);
    this.clock = new THREE.Clock();
    this.time = 0;
    this.state = 'menu'; // menu | play | pause | end
    this.timeScale = 1;
    this.slowT = 0;
    this.hitstop = 0;
    this.npcs = [];
    this.bubbles = [];
    this.debris = [];
    this.loadSettings();
    addEventListener('resize', () => this.onResize());
    document.addEventListener('pointerlockchange', () => this.onLockChange());
    this.setupMenus();
    // card thumbnails, then the live brawl behind the menu
    setTimeout(() => {
      try {
        const thumbs = this.makeThumbnails();
        document.querySelectorAll('.card .art').forEach((el, i) => (el.style.backgroundImage = `url(${thumbs[i]})`));
      } catch (e) {
        console.warn('thumbnails failed', e);
      }
      this.startAttract(Math.floor(rand(0, MAPS.length)));
      $('loading').style.display = 'none';
      document.body.classList.add('ready');
      this.loop();
    }, 30);
  }

  // ---------------- settings ----------------
  loadSettings() {
    const def = { diff: '1', gore: 'blut', sens: 1, fov: 80, music: 0.25, sfx: 0.8, shadows: '1', invertY: '0', gfx: 'hoch', style: 'voxel' };
    try {
      this.settings = { ...def, ...JSON.parse(localStorage.getItem('kk_settings') || '{}') };
    } catch {
      this.settings = def;
    }
    try {
      this.best = JSON.parse(localStorage.getItem('kk_best') || '{}');
    } catch {
      this.best = {};
    }
    if (this.settings.style === 'comic') this.settings.style = 'simple';
    this.applySettings();
  }
  saveSettings() {
    try {
      localStorage.setItem('kk_settings', JSON.stringify(this.settings));
    } catch {}
    this.applySettings();
  }
  applySettings() {
    const s = this.settings;
    s.invertY = s.invertY === '1' || s.invertY === true;
    // harder all round: faster attacks, more damage, tougher enemies, more of them at once
    this.difficulty = [1.0, 1.3, 1.6][+s.diff];
    this.dmgTaken = [0.8, 1.15, 1.65][+s.diff];
    this.npcHpScale = [1.0, 1.25, 1.5][+s.diff];
    this.regenCap = [110, 85, 55][+s.diff];
    this.renderer.shadowMap.enabled = s.shadows === '1';
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, s.gfx === 'hoch' ? 2 : 1.25));
    if (this.composer) this.onResize();
    Audio.setVolumes(+s.sfx, +s.music);
    if (this.particles) this.particles.gore = s.gore;
    // shadow toggle requires material recompile
    if (this.scene) this.scene.traverse((o) => o.material && (o.material.needsUpdate = true));
  }

  // ---------------- menus ----------------
  // swap every material to the newly chosen look without reloading anything
  applyGraphicsStyle() {
    setStyle(this.settings.style);
    const swap = (root) =>
      root?.traverse((o) => {
        if (!o.isMesh || Array.isArray(o.material)) return;
        const a = MAT_ARGS.get(o.material);
        if (!a) return;
        let m = mkMat(a[0], a[1]);
        if (o.userData.ownMat) {
          // parts that flash on hits keep a private copy
          const c = m.clone();
          MAT_ARGS.set(c, a);
          m = c;
        }
        o.material = m;
      });
    swap(this.scene);
    swap(this.vmScene);
    for (const it of this.items?.list || []) swap(it.obj);
    this.renderer.toneMappingExposure = STYLE.voxel ? 1.22 : STYLE.simple ? 1.3 : 1.35;
    this.renderer.shadowMap.type = STYLE.voxel ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.scene?.traverse((o) => {
      if (!o.isDirectionalLight) return;
      if (o.userData.baseI === undefined) o.userData.baseI = STYLE.voxel ? o.intensity / 1.25 : o.intensity;
      o.intensity = o.userData.baseI * (STYLE.voxel ? 1.25 : 1);
      o.shadow.radius = STYLE.voxel ? 1 : 3;
      if (o.shadow.map) {
        o.shadow.map.dispose();
        o.shadow.map = null;
      }
    });
    this.renderer.shadowMap.needsUpdate = true;
    this.hud.toast?.('Grafikstil: ' + ({ voxel: 'Voxel', simple: 'Simpel', real: 'Realistisch' }[this.settings.style] || this.settings.style));
  }
  showScreen(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('show', s.id === id));
  }
  setupMenus() {
    // logo letters
    const mkLetters = (el, text, off) =>
      [...text].forEach((ch, i) => {
        const sp = document.createElement('span');
        sp.textContent = ch;
        sp.style.setProperty('--i', i + off);
        sp.style.setProperty('--r', (Math.random() * 8 - 4).toFixed(1) + 'deg');
        el.appendChild(sp);
      });
    mkLetters(document.querySelector('#logo .l1'), 'KNUCKLE', 0);
    mkLetters(document.querySelector('#logo .l2'), 'CHAOS', 7);
    const logo = $('logo');
    const punchLogo = () => {
      logo.classList.remove('punch');
      void logo.offsetWidth;
      logo.classList.add('punch');
      Audio.play('punch', null, 1.4);
    };
    logo.style.cursor = 'pointer';
    logo.onclick = punchLogo;
    setInterval(() => {
      if (this.state === 'menu' && $('title').classList.contains('show')) {
        logo.classList.remove('punch');
        void logo.offsetWidth;
        logo.classList.add('punch');
      }
    }, 4200);
    // ticker
    const news = ['+++ Kapitän Rumpel vermisst seinen Anker – Finder bitte nicht damit zuschlagen', 'Hering zum Waffenstillstand erklärt, Gäste ignorieren es', 'Highscore-Harry: „Niemand schlägt meinen Rekord. Oder mich.“', 'Festzelt meldet Maßkrug-Engpass nach „Missverständnis“', 'Koch-Bot 3000 nimmt keine Reklamationen an, nur Kinnhaken', 'Gummihuhn in allen Locations gesichtet – Experten ratlos', 'Wirt Heinz: „Wer was kaputt macht, wischt auf!“', 'Türsteher bestätigen: Dein Name steht nicht auf der Liste', 'Orbit-9: Niedrige Schwerkraft sorgt für Rekord-Flugweiten'];
    $('ticker').textContent = news.join('   +++   ') + '   +++   ' + news.join('   +++   ');
    // first interaction enables sound
    const unlock = () => {
      Audio.init();
      $('soundHint').style.display = 'none';
      if (this.state === 'menu' && this.mapDef) {
        Audio.levelMode = null;
        Audio.startMusic('synth', 'audio/menu.mp3', 0.8);
        Audio.setVolumes(+this.settings.sfx * 0.35, +this.settings.music * 0.8);
      }
      removeEventListener('pointerdown', unlock);
      removeEventListener('keydown', unlock);
    };
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', unlock);
    const cards = $('cards');
    MAPS.forEach((m, i) => {
      const c = document.createElement('div');
      c.className = 'card';
      c.style.setProperty('--i', i);
      c.innerHTML = `<div class="art" style="background-color:${m.color}"><span class="tagNo comic">Location ${i + 1}</span><span class="stamp comic">Aufgeräumt</span></div>
        <div class="go comic outline">LOS!</div>
        <div class="body"><h3 class="comic">${m.name}</h3><div class="sub">${m.sub}</div><p>${m.desc}</p><div class="best" data-best="${m.id}"></div></div>`;
      c.onmouseenter = () => Audio.play('whoosh', null, 1.2);
      c.onmousemove = (e) => {
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        c.style.transform = `translateY(-8px) rotateY(${x * 18}deg) rotateX(${-y * 14}deg)`;
      };
      c.onmouseleave = () => (c.style.transform = '');
      c.onclick = () => {
        if (NET.role === 'client') {
          this.hud.toast?.('Der Host wählt die Location.');
          return;
        }
        Audio.init();
        Audio.setVolumes(+this.settings.sfx, +this.settings.music);
        Audio.play('punch', null, 2.2);
        Audio.play('bell');
        $('flash').classList.remove('go');
        void $('flash').offsetWidth;
        $('flash').classList.add('go');
        document.body.classList.add('shake');
        setTimeout(() => {
          document.body.classList.remove('shake');
          this.startMap(i);
        }, 260);
      };
      cards.appendChild(c);
    });
    document.querySelectorAll('button.big').forEach((b) => b.addEventListener('mouseenter', () => Audio.play('slap', null, 0.6)));
    this.refreshBest();
    let returnTo = 'title';
    const open = (id, from) => {
      returnTo = from;
      this.showScreen(id);
      this.syncSettingsUI();
    };
    $('btnControls').onclick = () => open('controls', 'title');
    $('btnSettings').onclick = () => open('settings', 'title');
    $('btnAch').onclick = () => {
      const tiers = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer', geheim: 'Geheim' };
      $('achList').innerHTML = Object.keys(tiers).map((t) => `<h3 class="comic">${tiers[t]}</h3>` + ACHIEVEMENTS.filter((a) => a.tier === t).map((a) => {
        const got = this.ach.has(a.id);
        const hide = a.secret && !got;
        return `<div class="ach ${got ? 'got' : ''} t-${t}"><b>${hide ? '???' : a.name}</b><span>${hide ? 'Geheimer Erfolg' : a.desc}</span></div>`;
      }).join('')).join('');
      $('achCount').textContent = `${this.ach.count()} / ${ACHIEVEMENTS.length} freigeschaltet`;
      open('achievements', 'title');
    };
    $('btnPauseSettings').onclick = () => open('settings', 'pause');
    $('btnPauseControls').onclick = () => open('controls', 'pause');
    document.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => this.showScreen(returnTo)));
    document.querySelectorAll('.seg').forEach((seg) => {
      seg.querySelectorAll('button').forEach((b) => {
        b.onclick = () => {
          const changedStyle = seg.dataset.set === 'style' && this.settings.style !== b.dataset.v;
          this.settings[seg.dataset.set] = b.dataset.v;
          this.saveSettings();
          if (changedStyle) this.applyGraphicsStyle(); // live, the level keeps running
          this.syncSettingsUI();
        };
      });
    });
    const sl = (id, key) => {
      $(id).oninput = (e) => {
        this.settings[key] = +e.target.value;
        this.saveSettings();
      };
    };
    sl('sSens', 'sens');
    sl('sFov', 'fov');
    sl('sMusic', 'music');
    sl('sSfx', 'sfx');
    $('btnResume').onclick = () => this.resume();
    $('btnRestart').onclick = () => this.startMap(this.mapIndex);
    $('btnMenu').onclick = () => {
      if (NET.role === 'client') netLeave(this);
      this.toMenu();
    };
    // quit: closes the desktop app; in a browser tab we can only ask
    const quit = () => {
      Audio.stopMusic?.();
      window.close();
      setTimeout(() => this.hud.toast?.('Im Browser bitte einfach den Tab schließen.'), 300);
    };
    $('btnQuit').onclick = quit;
    $('btnQuit2').onclick = quit;
    netInstallHooks(this);
    setupLobby(this);
    setupChat(this);
    setupUpdater(this);
    setupEditor(this);
    applyViewmodelLook(this.player);
    $('btnAgain').onclick = () => this.startMap(this.mapIndex);
    $('btnNext').onclick = () => this.startMap((this.mapIndex + 1) % MAPS.length);
    $('btnEndMenu').onclick = () => this.toMenu();
    $('clickToPlay').onclick = () => this.resume();
    this.canvas.addEventListener('click', () => {
      if (this.state === 'play' && document.pointerLockElement !== this.canvas) this.lock();
    });
  }
  syncSettingsUI() {
    const s = this.settings;
    document.querySelectorAll('.seg').forEach((seg) => {
      let v = s[seg.dataset.set];
      if (typeof v === 'boolean') v = v ? '1' : '0';
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
    });
    $('sSens').value = s.sens;
    $('sFov').value = s.fov;
    $('sMusic').value = s.music;
    $('sSfx').value = s.sfx;
  }
  refreshBest() {
    document.querySelectorAll('[data-best]').forEach((el) => {
      const b = this.best[el.dataset.best];
      el.closest('.card')?.classList.toggle('done', !!b);
      el.textContent = b ? `Bestzeit ${fmtTime(b.time)} · ${'★'.repeat(b.stars)}${'☆'.repeat(3 - b.stars)}` : 'Noch nicht aufgeräumt';
    });
  }
  lock() {
    Audio.init();
    // real fullscreen so nothing of the level gets cut off
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      const f = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (f && f.catch) f.catch(() => {});
    }
    const p = this.canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  }
  onLockChange() {
    const locked = document.pointerLockElement === this.canvas;
    if (locked) {
      $('clickToPlay').classList.remove('show');
      if (this.state === 'pause') {
        this.state = 'play';
        this.showScreen(null);
      }
    } else if (this.state === 'play') {
      this.input.reset();
      this.showScreen('pause');
      if (!NET.role) this.state = 'pause'; // in co-op the world keeps running
    }
  }
  resume() {
    this.showScreen(null);
    this.state = 'play';
    $('clickToPlay').classList.remove('show');
    this.lock();
  }
  toMenu() {
    netOnMenu(this);
    Audio.cutEffects();
    this.hud.cinema?.(false);
    this.hud.hideQTE?.();
    this.state = 'menu';
    if (document.pointerLockElement) document.exitPointerLock();
    this.hud.show(false);
    Audio.setAmbient(0);
    this.refreshBest();
    this.showScreen('title');
    this.startAttract(Math.floor(rand(0, MAPS.length)));
  }

  // ---------------- level loading ----------------
  startMap(i) {
    Audio.init();
    Audio.cutEffects();
    netNewSeed(this);
    this.buildLevel(i);
    const def = this.mapDef;
    // player
    const [px, pz, pyaw] = def.player;
    this.player.reset(px, pz, pyaw);
    this.camera.fov = this.settings.fov;
    this.hud.setMap(`${def.name} · ${def.sub}`);
    this.hud.show(true);
    this.input.reset();
    Audio.levelMode = 'calm';
    Audio.useBabble(def.babble || 'babble');
    Audio.startMusic(def.music, def.musicFile, def.musicGain);
    Audio.setAmbient(1);
    Audio.setVolumes(+this.settings.sfx, +this.settings.music);
    document.body.classList.remove('inMenu');
    this.showScreen(null);
    this.state = 'play';
    this.renderer.compile(this.scene, this.camera);
    if (document.pointerLockElement !== this.canvas) {
      this.lock();
      $('clickToPlay').classList.add('show');
    }
    netOnStartMap(this);
    setTimeout(() => this.hud.banner(def.name, '#ffd23b', 1.8), 200);
    setTimeout(() => this.hud.toast(NET.role ? 'MULTIPLAYER: Prügelt euch zu zweit durch! Liegt dein Partner, halte E neben ihm.' : 'Such dir einen Gegner aus. Oder warte, bis dich einer anpöbelt.'), 1500);
  }

  // ---------- attract mode: live brawl behind the main menu ----------
  startAttract(i) {
    this.buildLevel(i);
    this.state = 'menu';
    document.body.classList.add('inMenu');
    this.player.reset(0, 0, 0);
    this.player.koed = true; // NPCs ignore the (absent) player
    this.player.pos.set(0, -50, 0);
    this.attract = { t: 0, cut: 0, angle: rand(0, 6.28), focus: new THREE.Vector3(), endT: -1, kick: 1.5 };
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
    if (Audio.ctx) {
      Audio.levelMode = null;
        Audio.startMusic('synth', 'audio/menu.mp3', 0.8);
      Audio.setVolumes(+this.settings.sfx * 0.35, +this.settings.music * 0.8);
    }
  }
  attractKick(n = 3) {
    const alive = this.npcs.filter((x) => !x.koed && x.state !== 'fight' && x.temper !== 'coward');
    for (let k = 0; k < n && alive.length > 1; k++) {
      const a = alive.splice(Math.floor(rand(0, alive.length)), 1)[0];
      const b = this.randomNPCNear(a.pos, 8, a) || pick(alive);
      if (b) a.provoke(b, true);
    }
    this.chaos = Math.max(this.chaos, 0.5);
  }
  updateAttract(dt) {
    const A = this.attract;
    A.t += dt;
    A.kick -= dt;
    for (const n of this.npcs) n.update(dt);
    this.resolveCrowd();
    this.items.update(dt);
    this.particles.update(dt);
    this.world.update(this.time, dt);
    this.updateBubbles(dt);
    this.updateDebris(dt);
    updateProps(this, dt);
    const fighters = this.npcs.filter((n) => !n.koed && n.state === 'fight');
    if (A.kick <= 0) {
      A.kick = rand(3, 6);
      if (fighters.length < 4) this.attractKick(fighters.length === 0 ? 3 : 1);
    }
    // camera: orbit the centroid of the action, with occasional hard cuts
    const pts = fighters.length ? fighters : this.npcs.filter((n) => !n.koed);
    const c = new THREE.Vector3();
    pts.forEach((n) => c.add(n.pos));
    if (pts.length) c.divideScalar(pts.length);
    A.focus.lerp(c, 1 - Math.exp(-1.5 * dt));
    A.cut -= dt;
    if (A.cut <= 0) {
      A.cut = rand(5, 8);
      A.angle = rand(0, 6.28);
      A.focus.copy(c);
      A.dist = rand(4.5, 7);
      A.h = rand(1.6, 3.2);
    }
    A.angle += dt * 0.12;
    const b = this.world.bounds;
    const cx = clamp(A.focus.x + Math.sin(A.angle) * A.dist, b.minX + 0.6, b.maxX - 0.6);
    const cz = clamp(A.focus.z + Math.cos(A.angle) * A.dist, b.minZ + 0.6, b.maxZ - 0.6);
    this.camera.position.set(cx, A.h + Math.sin(A.t * 0.7) * 0.15, cz);
    this.camera.lookAt(A.focus.x, 1.1, A.focus.z);
    Audio.listener.x = cx;
    Audio.listener.z = cz;
    Audio.listener.yaw = this.camera.rotation.y;
    // everyone down -> next location
    const alive = this.npcs.filter((n) => !n.koed).length;
    if (alive <= 2 && A.endT < 0) A.endT = 4;
    if (A.endT > 0) {
      A.endT -= dt;
      if (A.endT <= 0) this.startAttract((this.mapIndex + 1) % MAPS.length);
    }
  }

  // render one still of every location for the menu cards
  makeThumbnails() {
    const out = [];
    const pr = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(480, 270, false);
    this.camera.aspect = 480 / 270;
    const w = 480, h = 270;
    const tc = document.createElement('canvas');
    tc.width = 480;
    tc.height = 270;
    const g2 = tc.getContext('2d');
    for (let i = 0; i < MAPS.length; i++) {
      this.buildLevel(i);
      const [px, pz] = MAPS[i].player;
      // warm up idle poses
      for (let k = 0; k < 30; k++) for (const n of this.npcs) n.update(1 / 30);
      this.camera.fov = 70;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(px * 0.85, 2.6, pz * 0.85);
      this.camera.lookAt(0, 0.9, 0);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);
      const s = Math.min(w / 480, h / 270);
      g2.drawImage(this.renderer.domElement, (w - 480 * s) / 2, (h - 270 * s) / 2, 480 * s, 270 * s, 0, 0, 480, 270);
      out.push(tc.toDataURL('image/jpeg', 0.82));
    }
    this.renderer.setPixelRatio(pr);
    this.onResize();
    return out;
  }

  buildLevel(i) {
    this.mapIndex = i;
    const def = MAPS[i];
    this.mapDef = def;
    // fresh scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(def.fog[0]);
    this.scene.fog = new THREE.Fog(def.fog[0], def.fog[1], def.fog[2]);
    const hemi = new THREE.HemisphereLight(def.hemi[0], def.hemi[1], def.hemi[2]);
    this.scene.add(hemi);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.12));
    if (!this.envTex) {
      const pm = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      pm.dispose();
      this.vmScene.environment = this.envTex;
      this.vmScene.environmentIntensity = 0.5;
    }
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = def.envI ?? 0.32;
    this.world = new World(this.scene);
    this.particles = new Particles(this.scene, this.world);
    this.particles.gore = this.settings.gore;
    this.items = new ItemManager(this);
    this.gravity = def.gravity;
    this.npcs = [];
    this.bubbles = [];
    this.debris = [];
    this.chaos = 0;
    this.playerAttackers = new Set();
    this.maxAttackers = [3, 4, 6][+this.settings.diff];
    this.peaceT = 0;
    this.brawlStarted = false;
    this.endT = -1;
    this.stats = { time: 0, kos: 0, smashed: 0, maxCombo: 0, dmg: 0, thrown: 0, hurt: 0 };
    this.comedy.reset();
    this.mapFx = {};
    // nothing from the previous round may leak into this one
    this.timeScale = 1;
    this.slowT = 0;
    this.hitstop = 0;
    this.caPulse = 0;
    this.hud.cinema?.(false);
    this.hud.hideQTE?.();
    this.hud.hurtAmt = 0;
    this.hud.ghostHp = 100;
    if (this.hud.vignette) this.hud.vignette.style.opacity = 0;
    const cp = document.getElementById('comboPop');
    if (cp) cp.style.opacity = '0';
    if (this.player) {
      this.player.stuffSeq = null;
      this.player.grab = null;
      this.player.rodeo = null;
      this.player.qte = null;
    }
    this.xrayT = 0;
    this.aura = false;
    this.cineT = 0;
    this.panelT = 0;
    document.body.classList.remove('aura');
    Audio.setBass(0);
    const specs = [];
    const ctx = { world: this.world, items: this.items, scene: this.scene, addNPC: (s) => specs.push(s) };
    const seed = (k) => this.netSeed != null && seedRandom(this.netSeed * 7 + k);
    seed(1);
    def.build(ctx);
    // sun for shadows
    const b = this.world.bounds;
    const sun = new THREE.DirectionalLight(def.sun[0], def.sun[1]);
    sun.position.set(4, 12, 6);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    const ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.62;
    Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 40 });
    const hi = this.settings.gfx === 'hoch';
    sun.shadow.mapSize.set(hi ? 4096 : 2048, hi ? 4096 : 2048);
    sun.shadow.radius = STYLE.voxel ? 1 : 3;
    if (STYLE.voxel) sun.intensity *= 1.25;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun, sun.target);
    seed(2);
    decorateLevel(this.world, def.id);
    this.world.buildNav();
    this.mergedStatic = this.world.mergeStatic();
    addDust(this.world, def.dust, this.settings.gfx === 'hoch' ? 600 : 250);
    seed(3);
    for (const s of specs) this.npcs.push(new NPC(this, s));
    for (const n of this.npcs) {
      n.maxHp = Math.round(n.maxHp * (this.npcHpScale || 1));
      n.hp = n.maxHp;
      n.skill = Math.min(0.95, (n.skill || 0.3) + [0, 0.12, 0.25][+this.settings.diff]);
    }
    seed(4);
    this.spawnComedyProps();
    seed(5);
    funSetupLevel(this);
    seed(6);
    fun2Setup(this);
    unseedRandom();
    netOnBuild(this);
    // viewmodel lighting matches the mood
    this.vmAmb.color.setHex(def.hemi[0]);
    this.vmAmb.groundColor.setHex(def.hemi[1]);
  }

  // bananas, peels and silly weapons scattered over walkable spots
  spawnComedyProps() {
    const W = this.world, b = W.bounds;
    const spot = () => {
      for (let i = 0; i < 40; i++) {
        const x = rand(b.minX + 1, b.maxX - 1), z = rand(b.minZ + 1, b.maxZ - 1);
        const [ci, cj] = W.cellOf(x, z);
        if (W.walkable(ci, cj)) return [x, z];
      }
      return null;
    };
    const list = ['banane', 'banane', 'schale', 'schale', 'schale', 'kissen', 'gartenzwerg', 'konfetti', 'mikrofon', 'eimer'];
    if (['hafen', 'bucht'].includes(this.mapDef.id)) list.push('forelle', 'forelle');
    else list.push('forelle');
    for (const id of list) {
      const s = spot();
      if (s) this.items.spawn(id, s[0], 0, s[1]);
    }
  }
  xray(t) {
    this.xrayT = Math.max(this.xrayT || 0, t);
  }
  // comic-panel freeze frame with a big word
  impactFrame(word, color = '#ffe14a') {
    if (this.state !== 'play') return;
    if (this.time - (this.lastPanel || -9) < 2.5) return;
    this.lastPanel = this.time;
    this.hitstop = Math.max(this.hitstop, 0.09);
    this.panelT = 0.12;
    this.hud.impactFrame(word, color);
  }
  // short cinematic slow-mo with zoom and blurred surroundings
  cine(target, dur = 0.45) {
    this.cineT = dur;
    this.cineTarget = target;
    this.slowmo(0.28, dur * 0.8);
    this.player.fovKick = Math.max(this.player.fovKick || 0, 7);
  }
  // pressure wave through items and bystanders
  shockwave(pos, radius = 3, src = null) {
    this.particles.shockRing(pos, radius);
    this.items.wakeNear(pos, radius, 2.2);
    for (const n of this.npcs) {
      if (n.koed || n === src) continue;
      const d = n.pos.distanceTo(pos);
      if (d < radius && d > 0.3) {
        const dir = n.pos.clone().sub(pos).setY(0).normalize();
        n.vel.addScaledVector(dir, 2.5 * (1 - d / radius));
        n.knockT = 0.25;
        n.staggerT = Math.max(n.staggerT, 0.35);
      }
    }
    this.shakeAt(pos, 0.15);
  }
  // missed big attack: awkward silence, crickets, a slow clap
  missFail() {
    if (this.time - (this.lastMissFail || -99) < 8 || this.state !== 'play') return;
    this.lastMissFail = this.time;
    Audio.duck(1.8);
    Audio.play('crickets', null, 1);
    this.hud.toast('*Grillenzirpen*');
    this.comedy.addHype(-3);
    const fan = this.npcs.filter((n) => !n.koed && n.pos.distanceTo(this.player.pos) < 10).sort((a, b) => a.pos.distanceTo(this.player.pos) - b.pos.distanceTo(this.player.pos))[0];
    if (fan) {
      fan.gesture?.('slowclap', 2.4);
      for (let i = 0; i < 4; i++) setTimeout(() => Audio.play('clap', fan.pos, 1), 500 + i * 520);
      setTimeout(() => this.bubble(fan, pick(['Bravo... wirklich...', 'Hast du die Luft getroffen?', 'Grandios.', 'Nochmal, bitte.'])), 400);
    }
  }
  // spectators react: phone flashes and score boards
  crowdMoment(score = null) {
    const fans = this.npcs.filter((n) => !n.koed && n.state !== 'fight' && n.pos.distanceTo(this.player.pos) < 16);
    for (const f of fans.slice(0, 4)) if (chance(0.6)) this.particles.spawn(f.headPos.add(new THREE.Vector3(0, 0.1, 0)), { count: 1, color: 0xffffff, speed: 0, up: 0, size: 0.18, life: 0.12, glow: true, gravity: 0 });
    if (score && fans.length) {
      const f = pick(fans);
      this.particles.sign(f, score);
      f.gesture?.('pump', 1.5);
    }
  }

  // ---------------- gameplay hooks ----------------
  characters() {
    return this.remote ? [this.player, this.remote, ...this.npcs] : [this.player, ...this.npcs];
  }
  randomNPCNear(p, r, except) {
    const c = this.npcs.filter((n) => n !== except && !n.koed && n.pos.distanceTo(p) < r);
    return c.length ? pick(c) : null;
  }
  shakeAt(pos, amount) {
    const d = pos.distanceTo(this.player.pos);
    this.player.trauma = Math.min(1, this.player.trauma + amount * Math.max(0, 1 - d / 12));
  }
  slowmo(scale, dur) {
    this.timeScale = scale;
    this.slowT = dur;
  }

  hit(target, info) {
    if (!target) return null;
    const atk = info.attacker;
    if (atk === target) return null;
    const pre = funPreHit(this, target, info);
    if (pre) return pre;
    const team = teamMove(window.game || this, target, info);
    const res = target.receiveHit(info);
    if (!res || res.ignored) return res;
    // big hits knock them right out of your grip
    if (target.grabbedBy && atk?.isPlayer && ((info.launch || 0) >= 3 || (info.knock || 0) >= 3.5 || info.kick)) releaseGrab(atk, 'throw', 0.7);
    const point = info.point || target.chestPos;
    if (res.blocked) {
      if (!res.parry) this.particles.spawn(point, { count: 6, color: 0xfff2a0, speed: 2.5, size: 0.04, life: 0.3, glow: true });
      return res;
    }
    const strong = info.dmg >= 20 || info.heavy;
    target.squashHit?.(clamp(info.dmg / 24, 0.3, 1));
    funOnHit(this, target, info, res);
    if (atk?.isPlayer && target !== atk && !target.isPlayer) gainSpecial(atk, info.dmg >= 20 ? 5 : 3);
    if (team) teamMoveFx(window.game || this, target, team, point);
    fun2OnHit(this, target, info, res);
    // floating damage numbers for your hits
    if (atk?.isPlayer && info.dmg >= 1) {
      const d = Math.round(info.dmg * (atk.rageT > 0 ? 2 : 1));
      this.particles.text(point.clone().add(new THREE.Vector3(rand(-0.25, 0.25), 0.25 + rand(0, 0.2), rand(-0.25, 0.25))), String(d), d >= 30 ? '#ff4a4a' : d >= 18 ? '#ffb13b' : '#ffffff', 0.45 + Math.min(0.5, d / 70));
    }
    let sfx = info.item ? info.item.def.hitSfx || 'punch' : info.slap ? 'slap' : info.gloves ? 'thud' : 'punch';
    Audio.play(sfx, point, clamp(info.dmg / 14, 0.5, 2.2));
    if (sfx !== 'punch') Audio.play('punch', point, 0.6);
    if (!res.corpse && (strong || info.dmg > 14) && chance(0.75)) this.particles.wallSplat(point, info.dir, clamp(info.dmg / 25, 0.5, 1.6));
    if (!res.corpse) this.particles.blood(point, info.dir || new THREE.Vector3(), clamp(info.dmg / 16, 0.4, 2) * (info.item?.def.sharp ? 1.6 : 1));
    else this.particles.blood(point, info.dir || new THREE.Vector3(), 0.4);
    this.particles.spawn(point, { count: strong ? 8 : 4, color: 0xffffff, speed: 3, size: 0.035, life: 0.25, glow: true, gravity: 0 });
    if (atk && atk.isPlayer) {
      if (!this.player.gloves) this.player.putOnGloves();
      if (this.particles.gore === 'blut' && !info.item && !res.corpse && chance(0.6)) this.player.bloodyHand(info.move === 'jab' || info.move === 'haymaker' || (info.move === 'schelle' && !this.player.altSlap) ? 'L' : 'R');
      if (strong && this.particles.gore === 'blut' && target.pos.distanceTo(this.player.pos) < 2.3 && chance(0.25)) this.hud.splat(1);
      this.player.fovKick = Math.max(this.player.fovKick || 0, strong ? 3 : 1);
      if (info.slap) sfx = 'slap';
      this.hitstop = Math.min(0.07, 0.02 + info.dmg * 0.0015);
      this.caPulse = Math.min(1, (this.caPulse || 0) + (strong ? 0.25 : 0.08));
      this.particles.ring(point, strong ? 0.9 : 0.5, info.slap ? 0xff9ac0 : strong ? 0xffd27a : 0xffffff);
      if (STYLE.comic && (strong || chance(0.35))) this.particles.burst(point, strong ? 1.1 : 0.7);
      this.player.camKick(info.move, strong);
      // goofy big-hit language
      const mv = info.move;
      if (!res.corpse && (info.dmg >= 40 || (strong && chance(0.08)))) {
        const words = { schelle: ['KLATSCH!', 'WATSCHN!', 'PATSCH!'], kopfnuss: ['BONK!', 'DONG!', 'KNOCK-KNOCK!'], upper: ['WUMMS!', 'ABFLUG!', 'KAWUMM!'], jumpkick: ['HIIIYAA!', 'ZONK!', 'FLATSCH!'] };
        this.impactFrame(pick(words[mv] || ['BAM!', 'BONK!', 'KRAWUMM!', 'SCHNITZEL!', 'KNÖDEL!', 'BRATZ!', 'OMA!', 'ZACK-BUMM!']), pick(['#ffe14a', '#ff7a3b', '#7df3ff', '#ff4fd8']));
      }
      if (!res.corpse && (info.dmg >= 48 || (strong && chance(0.03)))) {
        Audio.play('crack', point, 1.3);
        this.particles.spawn(point, { count: 14, color: 0xffe14a, speed: 2.5, up: 2, size: 0.05, life: 0.9, glow: true, gravity: 3 });
        this.particles.text(point.clone().add(new THREE.Vector3(0, 0.7, 0)), pick(['KNACKS!', 'KRRRK!', 'AUA-KNOCHEN!']), '#ffffff', 1.2);
      }
      if (!res.corpse && ((mv === 'upper' && (info.power || 0) > 0.8) || (mv === 'jumpkick' && chance(0.5))) && this.time - (this.lastCine || -99) > 3) {
        this.lastCine = this.time;
        this.cine(target, 0.4);
      }
      if (mv === 'kopfnuss') {
        this.hud.crack();
        for (let i = 0; i < 3; i++) setTimeout(() => this.particles.spawn(target.headPos.add(new THREE.Vector3(0, 1.4, 0)), { count: 8, color: 0xffe14a, speed: 0.6, up: 0, size: 0.06, life: 1.6, glow: true, gravity: 4 }), i * 120);
      }
      if (mv === 'upper' && !res.corpse) target.trailT = 0.7;
      if (info.slap) for (let i = 0; i < 3; i++) setTimeout(() => this.particles.ring(point, 0.6 + i * 0.5, 0xffb0c8), i * 90);
      if ((info.launch || 0) > 3.2 && !res.corpse) Audio.play('whistle_up', point, 1);
      if (strong && info.dmg > 30 && chance(0.2)) Audio.play('crowd', null, 0.8);
      this.player.trauma = Math.min(1, this.player.trauma + (strong ? 0.16 : 0.05));
      this.hud.hitmarker(info.head);
      this.stats.dmg += info.dmg;
      if ((strong && chance(0.5)) || chance(0.06)) this.particles.text(point.clone().add(new THREE.Vector3(0, 0.4, 0)), pick(COMIC), pick(['#ffe14a', '#ff7a3b', '#ffffff', '#7df3ff']), strong ? 1.2 : 0.8);
      if (info.item && info.item.def.hitSfx === 'squeak') this.particles.text(point.clone().add(new THREE.Vector3(0, 0.5, 0)), 'QUIETSCH!', '#ffe14a', 1);
    }
    if (!target.isPlayer && !res.corpse) target.typeFX?.(point, info);
    if (target.isPlayer) {
      this.stats.hurt += info.dmg;
      if (atk?.boss) this.comedy.lvl.dmgFromBoss += info.dmg;
    }
    if (this.state === 'menu' && strong && chance(0.5)) this.particles.text(point.clone().add(new THREE.Vector3(0, 0.4, 0)), pick(COMIC), pick(['#ffe14a', '#ff7a3b', '#ffffff', '#7df3ff']), 1);
    if (!res.corpse) {
      this.chaos = Math.min(1, this.chaos + 0.012);
      this.peaceT = 0;
      if (!this.brawlStarted && this.state !== 'menu') {
        this.brawlStarted = true;
        this.mapDef.onBrawl?.(this);
        this.massBrawl(atk, target);
        Audio.setLevelMusic('fight'); // murmur fades, fight music gets a bit louder
        this.hud.banner('SCHLÄGEREI!', '#ff4f4f', 1.4);
        Audio.play('bell');
      }
      for (const n of this.npcs) {
        if (n === target || n === atk || n.koed) continue;
        const d = n.pos.distanceTo(target.pos);
        if (d < 9 && chance(d < 4 ? 0.9 : 0.45)) n.witness(atk, target);
      }
    }
    return res;
  }

  // the first punch sets the whole place off: everyone picks a fight
  massBrawl(atk, victim) {
    this.chaos = 0.75;
    if (atk && atk.isPlayer) atk.putOnGloves();
    for (const n of this.npcs) {
      if (n.koed || n === victim || n === atk) continue;
      if (n.temper === 'coward') {
        n.setState(chance(0.5) ? 'flee' : 'cower');
        n.fleeFrom = atk || this.player;
        continue;
      }
      if (n.boss && chance(0.5)) continue; // bosses take their time
      n.joinT = rand(0.15, 2.8);
      // most go for each other, some go for the player
      const nearPlayer = n.pos.distanceTo(this.player.pos) < 7;
      if (atk && atk.isPlayer && nearPlayer && chance(0.3)) {
        n.joinTarget = this.player;
        n.hatesPlayer = true;
      } else {
        const others = this.npcs.filter((o) => o !== n && !o.koed && o.temper !== 'coward' && o.pos.distanceTo(n.pos) < 9);
        n.joinTarget = others.length ? pick(others) : null;
      }
      setTimeout(() => !n.koed && n.say('brawl', true), n.joinT * 1000);
    }
  }

  onGoreHit(level, wp) {
    if (this.state === 'menu') return;
    this.hitstop = Math.max(this.hitstop, 0.05);
    this.player.trauma = Math.min(1, this.player.trauma + 0.1);
    if (wp.distanceTo(this.player.pos) < 2.6) this.hud.splat(level + 1);
    if (level >= 2 && chance(0.3)) this.crowdMoment(pick(['IIIH!', '10!', 'OOOH!']));
    if (level >= 2) Audio.play('crowd', null, 1.2);
    if (level >= 2) this.particles.text(wp.clone().add(new THREE.Vector3(0, 0.6, 0)), pick(['KNACKS!', 'AUTSCH!!', 'KRRK!', 'OH NEIN!']), '#ff3b3b', 1.2);
  }

  // gore makes everyone nearby gasp; the faint-hearted run
  onSever(npc, key, wp) {
    for (const n of this.npcs) {
      if (n === npc || n.koed) continue;
      const d = n.pos.distanceTo(wp);
      if (d > 9) continue;
      n.setExpr('surprised', rand(0.6, 1.0));
      if ((n.temper === 'coward' || (d < 4 && chance(0.25))) && n.state !== 'flee') {
        setTimeout(() => {
          if (n.koed) return;
          n.setState('flee');
          n.fleeFrom = this.player;
          n.say('flee', true);
        }, 600);
      }
    }
  }

  onBrawlJoin(npc) {
    this.chaos = Math.min(1, this.chaos + 0.01);
  }

  onKO(npc, info) {
    const atk = info.attacker;
    if (this.state === 'menu') return;
    // arcade coin shower + K.O. star burst
    {
      const c = npc.chestPos;
      this.particles.spawn(c, { count: 14, colors: [0xffd23b, 0xffe98a, 0xffb000], speed: 3.5, up: 4, size: 0.06, life: 1.6, glow: true, gravity: 9, bounce: 0.4 });
      this.particles.ring?.(c, 1.1, 0xffd23b);
      for (let i = 0; i < 3; i++) setTimeout(() => Audio.play('ding', c, 1.2 + i * 0.25), i * 70);
      fun2OnKO(this, npc);
    }
    // the very last one goes down in glorious slow motion
    if (this.state === 'play' && !this.npcs.some((n) => !n.koed && n !== npc)) {
      this.lastCine = -99;
      this.cine(npc, 1.4);
      this.hud.banner(pick(['LETZTER MANN!', 'FEIERABEND!', 'SPERRSTUNDE!']), '#ffd23b', 2);
      Audio.play('crowd', null, 1.8);
      this.crowdMoment?.('10!');
    }
    if (atk && atk.isPlayer) {
      this.multiKO = this.time - (this.lastKO || -99) < 3 ? (this.multiKO || 1) + 1 : 1;
      this.lastKO = this.time;
      if (this.multiKO >= 2) {
        const txt = ['', '', 'DOPPEL-K.O.!', 'DREIFACH-K.O.!', 'VIERFACH-K.O.!', 'MASSAKER!'][Math.min(5, this.multiKO)] || 'MASSAKER!';
        setTimeout(() => this.hud.banner(txt, '#ff4fd8', 1.3), 450);
        Audio.play('crowd', null, 1.3);
        this.slowmo(0.3, 0.6);
      }
    }
    this.chaos = Math.min(1, this.chaos + 0.05);
    this.items.wakeNear(npc.pos, 1.0, 1.5);
    const byPlayer = atk && atk.isPlayer;
    const env = info.body || info.slip || info.wall || info.thrown || !byPlayer;
    if (info.body || info.slip) this.comedy.chainKO();
    if (byPlayer) {
      this.comedy.addHype(5);
      if (chance(0.2) || npc.boss) Audio.play('ding', npc.pos, 0.8);
      if (this.comedy.hype > 60 && chance(0.4)) this.crowdMoment(chance(0.3) ? pick(['10!', '9,5', '11!', '10/10', '7?', '100!']) : null);
      if (info.move === 'kopfnuss') {
        this.ach.unlock('nickerchen');
        if (++this.comedy.lvl.headbuttKOs >= 10) this.ach.unlock('kopfnuss_koenig');
      }
      if (info.item && SILLY_FINISH.includes(info.item.id)) this.ach.unlock('verdient');
      if (this.player.pos.y > 0.3) {
        if (++this.comedy.lvl.lavaKOs >= 5) this.ach.unlock('lava');
      }
      if (npc.lunging) this.ach.unlock('letzter_atem');
    }
    if (npc.boss && (byPlayer || env)) {
      if (this.comedy.lvl.dmgFromBoss === 0) this.ach.unlock('unberuehrbar');
      if (byPlayer && info.item && SMALL_SILLY.includes(info.item.id)) this.ach.unlock('wahrer_boss');
      if (env && !(byPlayer && !info.thrown)) this.ach.unlock('rache');
      if (npc.raged) this.ach.unlock('boss_rage');
    }
    if (atk?.isPlayer) gainSpecial(atk, npc.boss ? 30 : 12);
    if (atk && atk === this.remote) {
      this.stats.kos2 = (this.stats.kos2 || 0) + 1;
      atk.rage = Math.min(100, atk.rage + 12);
      this.hud.feedMsg(`<b>${atk.name}</b> hat <b>${npc.name}</b> umgehauen`, 'mate');
      netFeed(this, `Du hast <b>${npc.name}</b> umgehauen`, 'you');
      atk.game.hud.banner(npc.boss ? 'BOSS K.O.!' : pick(['K.O.!', 'AUSGEKNOCKT!', 'GUTE NACHT!', 'UMGEHAUEN!']), npc.boss ? '#ff4fd8' : '#ffe14a', 0.9);
    } else if (atk && atk.isPlayer) {
      this.stats.kos++;
      this.player.rage = Math.min(100, this.player.rage + 12);
      this.hud.feedMsg(`Du hast <b>${npc.name}</b> umgehauen`, 'you');
      netFeed(this, `<b>${myName()}</b> hat <b>${npc.name}</b> umgehauen`, 'mate');
      this.hud.banner(npc.boss ? 'BOSS K.O.!' : pick(['K.O.!', 'AUSGEKNOCKT!', 'GUTE NACHT!', 'UMGEHAUEN!']), npc.boss ? '#ff4fd8' : '#ffe14a', 0.9);
    } else if (atk) {
      this.hud.feedMsg(`${atk.name} hat ${npc.name} umgehauen`);
      netFeed(this, `${atk.name} hat ${npc.name} umgehauen`);
    } else {
      this.hud.feedMsg(`${npc.name} ist umgekippt`);
      netFeed(this, `${npc.name} ist umgekippt`);
    }
    const left = this.npcs.filter((n) => !n.koed).length;
    if (npc.boss) this.slowmo(0.2, 1.4);
    if (left === 0) {
      this.slowmo(0.15, 2);
      this.endT = 2.6;
      this.won = true;
      this.hud.banner('AUFGERÄUMT!', '#7dff6a', 3);
      Audio.play('win');
      const L = this.comedy.lvl, id = this.mapDef.id;
      if (L.kitchenUsed && !L.nonKitchen) this.ach.unlock('kochsendung');
      if (['bucht', 'cantina'].includes(id) && L.fistAttacks === 0) this.ach.unlock('ein_mann');
      if (['hafen', 'arcade', 'festzelt', 'cantina'].includes(id) && L.bottlesBroken === 0) this.ach.unlock('letzter_gast');
      if (L.fled === 0) this.ach.unlock('keine_zeugen');
      if (this.stats.smashed >= 35) this.ach.unlock('kunst');
      if (L.planned) this.ach.unlock('geplant');
      // a few of the knocked-out get up, dazed, and comment on their defeat
      const intact = this.npcs.filter((n) => !n.severed?.head && !n.severed?.legL && !n.severed?.legR && !n.boss);
      intact.sort(() => Math.random() - 0.5).slice(0, 3).forEach((n, i) => {
        setTimeout(() => {
          n.postT = 8;
          n.vel.y = 2;
          n.onGround = false;
          this.bubble(n, pick(['Ich hab dich gewinnen lassen!', 'Wo ist meine Brille?', 'Respekt... glaube ich.', 'Nochmal! Nochmal!', 'Mir tut alles weh.', 'Das war unfair!']));
        }, 1200 + i * 700);
      });
    } else if (left <= 3 && left > 0) this.hud.toast(`Noch ${left} ${left === 1 ? 'Gast steht' : 'Gäste stehen'}!`);
  }

  onPlayerDown(who) {
    const G = window.game || this; // may be called through the co-op proxy
    if (G.state === 'menu') return;
    if (netPlayerDown(G, who || G.player)) return;
    return G.onPlayerDownFinal();
  }
  onPlayerDownFinal() {
    if (this.state === 'menu') return;
    if (this.comedy.hype >= 70) {
      this.ach.unlock('favorit');
      Audio.play('crowd', null, 1.5);
    }
    this.slowmo(0.3, 1.5);
    this.endT = 2.4;
    this.won = false;
    this.hud.banner('AUSGEKNOCKT!', '#ff3b3b', 3);
    Audio.play('lose');
  }

  bubble(npc, text) {
    if (this.bubbles.length > 5) return;
    if (npc.crippled?.mund && !npc.stuffAnim) text = pick(['MMMPF!!', 'Mmmpf mmf!', 'MMMHHH!?', 'Hmmpf mmm mmpf!', 'Mpf.']);
    if (npc.pos.distanceTo(this.state === 'menu' ? this.camera.position : this.player.pos) > 16) return;
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 80;
    const g = c.getContext('2d');
    g.font = 'bold 30px "Segoe UI", sans-serif';
    const w = Math.min(310, g.measureText(text).width + 30);
    const x0 = (320 - w) / 2;
    g.fillStyle = '#fff';
    g.strokeStyle = '#111';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(x0, 4, w, 54, 16);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(150, 56);
    g.lineTo(160, 76);
    g.lineTo(172, 56);
    g.fill();
    g.fillStyle = '#111';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 160, 32, 290);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true }));
    sp.layers.set(1);
    sp.scale.set(1.6, 0.4, 1);
    this.scene.add(sp);
    this.bubbles.push({ sp, npc, life: 2.2 });
  }

  addDebris(obj, pos, vel) {
    this.scene.add(obj);
    obj.position.copy(pos);
    this.debris.push({ obj, vel, ang: new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), rest: false });
  }

  resolveCrowd() {
    const all = this.characters();
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      if (a.koed) continue;
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j];
        if (b.koed) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const r = a.radius + b.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r || d2 < 1e-6) continue;
        if (Math.abs(a.pos.y - b.pos.y) > (a.isPlayer || b.isPlayer ? 0.7 : 1.4)) continue; // player can drop onto backs (rodeo)
        if (a.override || b.override || (a.isPlayer && a.rodeo) || (b.isPlayer && b.rodeo)) continue;
        const d = Math.sqrt(d2);
        const push = (r - d) * 0.5;
        const nx = dx / d, nz = dz / d;
        const wa = a.isPlayer ? 0.35 : b.boss ? 0.8 : 0.5;
        const wb = 1 - wa;
        a.pos.x -= nx * push * 2 * wa;
        a.pos.z -= nz * push * 2 * wa;
        b.pos.x += nx * push * 2 * wb;
        b.pos.z += nz * push * 2 * wb;
      }
    }
  }

  // ---------------- main loop ----------------
  update(dt) {
    const p = this.player;
    this.time += dt;
    this.stats.time += this.endT < 0 ? dt : 0;
    Audio.listener.x = p.pos.x;
    Audio.listener.z = p.pos.z;
    Audio.listener.yaw = p.yaw;
    p.update(dt, this.input);
    for (const n of this.npcs) n.update(dt);
    this.resolveCrowd();
    this.items.update(dt);
    this.particles.update(dt);
    this.world.update(this.time, dt);
    // chaos decays; peaceful bars get provoked eventually
    this.chaos = Math.max(this.brawlStarted ? 0.08 : 0, this.chaos - dt * 0.006);
    this.peaceT += dt;
    if (this.peaceT > (this.brawlStarted ? 18 : 35) && !p.koed) {
      this.peaceT = 0;
      const cands = this.npcs.filter((n) => !n.koed && n.state !== 'fight' && n.temper !== 'coward');
      cands.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
      const n = cands[Math.floor(rand(0, Math.min(3, cands.length)))];
      if (n) {
        n.hatesPlayer = true;
        n.provoke(p, true);
        n.say('aggro', true);
      }
    }
    this.updateBubbles(dt);
    this.updateDebris(dt);
    updateProps(this, dt);
    updateThrown(this, dt);
    updateFlyingHats(this);
    funUpdate(this, dt);
    fun2Update(this, dt);
    this.mapDef.update?.(this, dt);
    updateSpecials(this, dt);
    this.comedy.update(dt);
    this.cineT = (this.cineT || 0) - dt;
    // combat aura when momentum (rausch bar) is full or rausch is active
    const aura = p.rage >= 100 || p.rageT > 0;
    if (aura !== this.aura) {
      this.aura = aura;
      Audio.setBass(aura ? 7 : 0);
      document.body.classList.toggle('aura', aura);
    }
    if (p.onGround && p.pos.y < 0.05) this.comedy.lvl.lavaKOs = 0;
    // pickup prompt
    this.hud.setPrompt(this.promptFor(p));
    netHostUpdate(this, dt);
    // ambient crowd
    const alive = this.npcs.filter((n) => !n.koed).length;
    Audio.setAmbient(this.brawlStarted ? 0 : 0.8);
    // end of round
    if (this.endT > 0) {
      this.endT -= dt / Math.max(this.timeScale, 0.15);
      if (this.endT <= 0) this.finish();
    }
  }

  // what the [key] hint at the bottom of the screen says for player p
  promptFor(p) {
    p.finTarget = p.findFinisher();
    if (p.finTarget) return (`<b>[X]</b> FINISHER · ${p.finTarget.name}`);
    else if (!p.koed) {
      const it = this.items.findPickup(p.eyePos(), p.forward3());
      p.hatTarget = p.held?.def.hat ? hatTarget(p) : null;
      const st = canStuff(p.held) && stuffTarget(p);
      const gt = !p.held && !p.grab && !st && grabTarget(p);
      const can = p.grab && nearCannon(p);
      const bst = p.grab?.koed && !can && bossStuffTarget(p);
      const dsp = p.grab && !can && !bst && doorSpot(p);
      const cdn = !p.held && !p.grab && clampedDoorNear(p);
      const hs = p.grab && !can && !bst && !dsp && hangSpot(p);
      const ts = p.grab && !can && !bst && !hs && tableSpot(p);
      const br = !p.held && !p.grab && bracesTarget(p);
      if (cdn) return (`<b>[B]</b> TÜR ZUKNALLEN! (${cdn.clamp.hits}/4)`);
      if (dsp) return (`<b>[B]</b> ${p.grab.name}s Kopf in die Tür klemmen · <b>[RMB]</b> Werfen`);
      if (hs) return (`<b>[B]</b> ${p.grab.name} an ${hs.chand ? 'den Kronleuchter' : 'die Lampe'} hängen · <b>[RMB]</b> Werfen`);
      else if (ts) return (`<b>[B]</b> ${p.grab.name} kopfüber in den Tisch rammen · <b>[RMB]</b> Werfen`);
      else if (br) return (`<b>[B]</b> Hosenträger schnalzen lassen · ${br.name}`);
      else if (p.grab && can) return (`<b>[B]</b> ${p.grab.name} in die KANONE stopfen · <b>[RMB]</b> Werfen`);
      else if (bst) return (`<b>[B]</b> ${p.grab.name} ${bst.where === 'mund' ? 'in den Mund stopfen' : 'hinten reinstecken'} · ${bst.npc.name}${bst.npc.boss ? ' (BOSS)' : ''}`);
      else if (p.grab) return (`<b>[RMB]</b> Werfen · <b>[F]</b> Wegtreten · <b>[LMB]</b> Ins Gesicht · <b>[G]</b> Loslassen`);
      else if (p.held?.def.hat && p.hatTarget) return (`<b>[B]</b> ${p.held.def.name} aufsetzen · ${p.hatTarget.name}`);
      else if (p.held?.def.hat && !it) return (`<b>[B]</b> ${p.held.def.name} selbst aufsetzen · <b>[RMB]</b> als Frisbee auf einen Kopf werfen`);
      else if (st) return (`<b>[B]</b> ${p.held.def.name} ${st.where === 'mund' ? 'in den Mund stopfen' : 'hinten reinstecken'} · ${st.npc.name}`);
      else if (gt && !it) return (`<b>[G]</b> ${gt.name} packen`);
      else if (it) return (`<b>[E]</b> ${it.def.name} ${p.held ? 'tauschen' : 'aufheben'}${it.def.food ? ' · Essen' : ''}`);
      else return (null);
    } else return (null);
    return null;
  }

  updateBubbles(dt) {
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.life -= dt;
      b.sp.position.copy(b.npc.pos).add(new THREE.Vector3(0, b.npc.height + 0.45, 0));
      b.sp.material.opacity = Math.min(1, b.life * 3);
      if (b.life <= 0 || b.npc.koed) {
        this.scene.remove(b.sp);
        b.sp.material.map.dispose();
        b.sp.material.dispose();
        this.bubbles.splice(i, 1);
      }
    }
  }
  updateDebris(dt) {
    for (const d of this.debris) {
      if (d.rest) continue;
      d.vel.y -= this.gravity * dt;
      d.obj.position.addScaledVector(d.vel, dt);
      d.obj.rotation.x += d.ang.x * dt;
      d.obj.rotation.z += d.ang.z * dt;
      this.world.resolveCircle(d.obj.position, 0.15, d.obj.position.y, 0.2, 0);
      const gh = this.world.groundHeight(d.obj.position.x, d.obj.position.z, 0.1, d.obj.position.y + 0.1);
      if (d.obj.position.y < gh + 0.05) {
        d.obj.position.y = gh + 0.05;
        if (Math.abs(d.vel.y) < 1.5) {
          d.rest = true;
          d.obj.rotation.set(0, d.obj.rotation.y, 0);
        } else {
          d.vel.y *= -0.3;
          d.vel.x *= 0.5;
          d.vel.z *= 0.5;
        }
      }
    }
  }

  finish() {
    netOnFinish(this);
    this.state = 'end';
    if (document.pointerLockElement) document.exitPointerLock();
    const s = this.stats;
    const def = this.mapDef;
    let stars = 0;
    if (this.won) {
      stars = 1;
      if (s.hurt < 120) stars++;
      if (s.time < 60 * (2 + this.npcs.length * 0.12)) stars++;
      const prev = this.best[def.id];
      if (!prev || s.time < prev.time || stars > prev.stars) {
        this.best[def.id] = { time: prev && prev.time < s.time ? prev.time : s.time, stars: Math.max(stars, prev?.stars || 0) };
        try {
          localStorage.setItem('kk_best', JSON.stringify(this.best));
        } catch {}
      }
    }
    $('endTitle').textContent = this.won ? 'Location aufgeräumt!' : 'Ausgeknockt!';
    $('endTitle').style.color = this.won ? '#7dff6a' : '#ff4f4f';
    $('endStars').innerHTML = this.won ? '★'.repeat(stars) + `<span class="off">${'★'.repeat(3 - stars)}</span>` : '';
    const down = this.npcs.filter((n) => n.koed).length;
    $('endStats').innerHTML = `Zeit: <b>${fmtTime(s.time)}</b> · K.O.: <b>${down}/${this.npcs.length}</b> (selbst: <b>${s.kos}</b>)<br>
      Schaden ausgeteilt: <b>${Math.round(s.dmg)}</b> · eingesteckt: <b>${Math.round(s.hurt)}</b><br>
      Höchste Kombo: <b>${s.maxCombo}x</b> · Zerdeppert: <b>${s.smashed}</b><br>
      Stil: <b>${this.comedy.score}</b> (Note <b>${this.comedy.rank()}</b>) · Publikum max.: <b>${Math.round(this.comedy.lvl.maxHype)}%</b>${NET.role ? `<br>K.O.s: <b>${myName()}</b> ${s.kos} · <b>${NET.partner || 'Partner'}</b> ${s.kos2 || 0}` : ''}`;
    // experience and unlocks
    const xp = grantXP(s, this.comedy.score, this.won);
    $('endStats').innerHTML += `<div class="xpLine">+${xp.gained} XP${xp.after > xp.before ? ` · <b class="lvUp">LEVEL ${xp.after}!</b>` : ` · Level ${xp.after}`}</div>${xp.unlocked.length ? `<div class="xpUnlock">Freigeschaltet: ${xp.unlocked.join(', ')}</div>` : ''}`;
    if (xp.after > xp.before) Audio.play('win', null, 1.2);
    $('btnNext').style.display = this.won ? '' : 'none';
    this.hud.show(false);
    Audio.setAmbient(0);
    this.showScreen('end');
  }

  setupComposer() {
    const r = this.renderer;
    this.composer = new EffectComposer(r);
    // comic ink: edges from depth jumps (silhouettes) plus strong colour edges
    this.inkPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        res: { value: new THREE.Vector2(innerWidth, innerHeight) },
        strength: { value: 1 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float strength; varying vec2 vUv;
        vec3 C(vec2 o){ return texture2D(tDiffuse, vUv + o).rgb; }
        void main(){
          vec4 col = texture2D(tDiffuse, vUv);
          vec2 px = 1.25 / res;
          // Sobel on colour: catches silhouettes between flat cel-shaded areas
          vec3 tl = C(vec2(-px.x, px.y)), t = C(vec2(0.0, px.y)), tr = C(px), l = C(vec2(-px.x, 0.0));
          vec3 r = C(vec2(px.x, 0.0)), bl = C(-px), b = C(vec2(0.0, -px.y)), br = C(vec2(px.x, -px.y));
          vec3 gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
          vec3 gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
          float g = length(gx) + length(gy);
          float lumC = dot(col.rgb, vec3(0.299, 0.587, 0.114));
          float e = smoothstep(0.55, 1.15, g / (0.3 + lumC)) * strength;
          gl_FragColor = vec4(mix(col.rgb, vec3(0.05, 0.03, 0.04), clamp(e, 0.0, 0.92)), col.a);
        }`,
    });
    this.worldPass = new RenderPass(null, this.camera);
    this.vmPass = new RenderPass(this.vmScene, this.vmCamera);
    this.vmPass.clear = false;
    this.vmPass.clearDepth = true;
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.55, 0.8);
    this.fxaaPass = new ShaderPass(FXAAShader);
    // AO sees only layer 0 (solid world + characters), not sprites/cones/dust on layer 1
    this.aoCam = this.camera.clone();
    this.aoCam.layers.set(0);
    this.aoPass = new GTAOPass(new THREE.Scene(), this.aoCam, innerWidth, innerHeight);
    this.aoPass.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1.4, scale: 1.25, samples: 16 });
    this.aoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    this.aoPass.blendIntensity = 1.2;
    this.bokehPass = new BokehPass(new THREE.Scene(), this.camera, { focus: 1.2, aperture: 0.0022, maxblur: 0.006 });
    this.bokehPass.enabled = false;
    this.smaaPass = new SMAAPass(innerWidth, innerHeight);
    this.gradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        time: { value: 0 },
        vign: { value: 0.55 },
        grain: { value: 0.035 },
        ca: { value: 0.004 },
        sat: { value: 1.12 },
        contrast: { value: 1.08 },
        tint: { value: new THREE.Vector3(1, 1, 1) },
        comic: { value: 1 },
        xray: { value: 0 },
        res: { value: new THREE.Vector2(innerWidth, innerHeight) },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time, vign, grain, ca, sat, contrast, comic, xray; uniform vec2 res; uniform vec3 tint; varying vec2 vUv;
        void main(){
          vec2 d = vUv - 0.5; float r = dot(d, d);
          vec2 off = d * ca * (0.4 + r * 4.0);
          vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(vec3(l), c, sat);
          c = (c - 0.5) * contrast + 0.5;
          c *= tint;
          if (comic > 0.5) {
            // posterize brightness into bands, keep the hue
            float L = max(0.0001, dot(c, vec3(0.299, 0.587, 0.114)));
            float Lq = floor(L * 6.0 + 0.5) / 6.0;
            c = mix(c, c * (Lq / L), 0.45);
            // halftone dots in the shadows
            vec2 p = vUv * res / 5.0;
            vec2 cell = fract(mat2(0.7071, -0.7071, 0.7071, 0.7071) * p) - 0.5;
            float dotR = clamp((0.42 - L) * 1.6, 0.0, 0.62);
            float dotM = 1.0 - smoothstep(dotR - 0.08, dotR, length(cell));
            c *= 1.0 - dotM * 0.38;
          }
          c *= 1.0 - vign * smoothstep(0.12, 0.75, r * 1.7);
          if (xray > 0.0) {
            // x-ray flash: inverted, cold blue, bones glow
            vec3 inv = vec3(1.0) - c;
            float lx = dot(inv, vec3(0.299, 0.587, 0.114));
            vec3 xr = vec3(0.55, 0.85, 1.2) * pow(lx, 1.6) * 1.4;
            c = mix(c, xr, xray);
          }
          float n = fract(sin(dot(vUv * (time + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
          c += (n - 0.5) * grain;
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        }`,
    });
    this.composer.addPass(this.worldPass);
    this.composer.addPass(this.inkPass);
    this.composer.addPass(this.aoPass);
    this.composer.addPass(this.bokehPass);
    this.composer.addPass(this.vmPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.gradePass);
    this.composer.addPass(this.smaaPass);
    this.caPulse = 0;
    this.onResize();
  }

  onResize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = this.vmCamera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.vmCamera.updateProjectionMatrix();
    if (this.composer) {
      const pr = this.renderer.getPixelRatio();
      this.composer.setPixelRatio(pr);
      this.composer.setSize(innerWidth, innerHeight);
      this.aoPass.setSize(innerWidth * pr * 0.5, innerHeight * pr * 0.5); // AO at half resolution is plenty
      this.inkPass.uniforms.res.value.set(innerWidth * pr, innerHeight * pr);
      this.gradePass.uniforms.res.value.set(innerWidth * pr, innerHeight * pr);
      this.fxaaPass.material.uniforms.resolution.value.set(1 / Math.max(1, innerWidth * pr), 1 / Math.max(1, innerHeight * pr));
    }
  }

  // keeps the frame rate smooth: drops the render resolution a bit when frames get slow
  adaptQuality(raw) {
    const A = this.adapt || (this.adapt = { acc: 0, n: 0, scale: 1, base: this.renderer.getPixelRatio() });
    A.acc += raw;
    A.n++;
    if (A.acc < 1.5) return;
    const avg = (A.acc / A.n) * 1000;
    A.acc = 0;
    A.n = 0;
    let s = A.scale;
    if (avg > 22 && s > 0.6) s = Math.max(0.6, s - 0.1);
    else if (avg < 13 && s < 1) s = Math.min(1, s + 0.05);
    if (s !== A.scale) {
      A.scale = s;
      this.renderer.setPixelRatio(A.base * s);
      this.onResize();
    }
  }
  loop() {
    requestAnimationFrame(() => this.loop());
    const raw = Math.min(this.clock.getDelta(), 0.05);
    this.rawDt = raw;
    if (this.state === 'play') this.adaptQuality(raw);
    if (!this.scene) {
      this.input.endFrame();
      return;
    }
    if (this.state === 'menu') {
      this.time += raw;
      this.updateAttract(raw);
      this.input.endFrame();
      this.render(false);
      return;
    }
    if (this.state === 'play' || this.state === 'end') {
      if (this.slowT > 0) {
        this.slowT -= raw;
        if (this.slowT <= 0) this.timeScale = 1;
      }
      // in multiplayer nobody's slow-mo may freeze the partner's game
      let dt = raw * (NET.role ? 1 : this.timeScale);
      if (this.hitstop > 0) {
        this.hitstop -= raw;
        if (!NET.role) dt *= 0.05;
      }
      if (NET.role === 'client') netClientUpdate(this, raw);
      else if (this.state === 'play') this.update(dt);
      else {
        // keep the world alive behind the end screen
        for (const n of this.npcs) n.update(dt);
        this.particles.update(dt);
        this.world.update(this.time, dt);
      }
      this.mapDef?.fx?.(this, raw);
      this.hud.update(raw, this);
      this.player.applyCamera(this.camera, raw);
      this.player.animateViewmodel(raw);
    }
    this.input.endFrame();
    this.render();
  }

  render(withVM = true) {
    const r = this.renderer;
    const showVM = withVM && !this.player.koed && this.state !== 'end' && this.state !== 'menu';
    if (this.settings.gfx === 'hoch') {
      if (!this.composer) this.setupComposer();
      this.worldPass.scene = this.scene;
      this.aoPass.scene = this.scene;
      this.aoCam.copy(this.camera);
      this.aoCam.layers.set(0);
      this.inkPass.enabled = STYLE.comic;
      this.aoPass.enabled = true;
      this.panelT = (this.panelT || 0) - 0.016;
      this.gradePass.uniforms.comic.value = STYLE.comic || this.panelT > 0 ? 1 : 0;
      // cinematic depth of field while a finisher plays
      const pl0 = this.player;
      const cine = !!(pl0.qte || pl0.action?.type === 'finisher' || this.cineT > 0);
      this.bokehPass.enabled = cine;
      if (cine) {
        this.bokehPass.scene = this.scene;
        const tgt = pl0.qte?.npc || (this.cineT > 0 ? this.cineTarget : null) || pl0.lastFinVictim;
        const d = tgt ? tgt.pos.distanceTo(pl0.pos) + 0.2 : 1.2;
        this.bokehPass.uniforms.focus.value = d;
      }
      this.vmPass.enabled = showVM;
      const u = this.gradePass.uniforms;
      const pl = this.player;
      u.time.value = (u.time.value + 0.016) % 100;
      this.xrayT = Math.max(0, (this.xrayT || 0) - 0.016);
      u.xray.value = Math.min(1, this.xrayT * 3);
      this.caPulse = Math.max(0, (this.caPulse || 0) - 0.04);
      const low = this.state === 'play' && pl.hp < pl.maxHp * 0.3;
      u.ca.value = 0.002 + this.caPulse * 0.008 + (pl.rageT > 0 ? 0.006 : 0);
      u.sat.value = (low ? 0.7 : pl.rageT > 0 ? 1.35 : this.mapDef?.sat ?? 1.12) * (STYLE.voxel ? 1.32 : STYLE.simple ? 1.15 : 1);
      this.aoPass.blendIntensity = STYLE.simple ? 0.75 : 1.2;
      u.grain.value = STYLE.simple ? 0.0 : 0.035;
      u.vign.value = STYLE.voxel ? 0.25 : STYLE.simple ? 0.35 : 0.55;
      const dt6 = this.time * 6;
      const tt = this.fun2?.disco ? [1 + 0.3 * Math.sin(dt6), 1 + 0.3 * Math.sin(dt6 + 2.1), 1 + 0.3 * Math.sin(dt6 + 4.2)] : pl.rageT > 0 ? [1.18, 0.9, 0.85] : this.mapDef?.tint || [1, 1, 1];
      u.tint.value.set(tt[0], tt[1], tt[2]);
      this.bloomPass.strength = this.player.rageT > 0 ? 0.8 : this.mapDef?.id === 'arcade' ? 0.6 : 0.42;
      this.composer.render();
      return;
    }
    r.clear();
    r.render(this.scene, this.camera);
    if (!this.player.koed && this.state !== 'end') {
      r.clearDepth();
      r.render(this.vmScene, this.vmCamera);
    }
  }

  renderMenuBackdrop(dt) {
    this.input.endFrame();
    if (!this.scene) {
      this.renderer.setClearColor(0x000000);
      this.renderer.clear();
      return;
    }
    // slow orbit over the last map
    this.time += dt;
    const t = this.time * 0.08;
    this.camera.position.set(Math.sin(t) * 8, 3, Math.cos(t) * 6);
    this.camera.lookAt(0, 1, 0);
    for (const n of this.npcs) n.update(dt);
    this.world.update(this.time, dt);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('error', (e) => {
  const l = document.getElementById('loading');
  if (l && l.style.display !== 'none') l.textContent = 'Fehler: ' + e.message;
});

window.game = new Game();
