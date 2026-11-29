// Level definitions: four original brawl locations
import * as THREE from 'three';
import { Tex, mat, box, rand, randi, pick, chance, withOwnRandom } from './util.js';
import { SKINS, HAIRS } from './character.js';
import { Audio } from './audio.js';

// ---------- shared builders ----------
function room(ctx, w, d, h, { floor, wallLow, wallHigh, ceil, lowH = 1.2, floorUV = 0.5, wallUV = 0.5 }) {
  const W = ctx.world;
  W.bounds = { minX: -w / 2, maxX: w / 2, minZ: -d / 2, maxZ: d / 2 };
  W.ceilingY = h;
  W.addBox(0, -0.3, 0, w + 2, 0.3, d + 2, floor, { uv: floorUV, collide: false, cast: false });
  const t = 0.4;
  // walls (low + high band)
  const walls = [
    [0, -d / 2 - t / 2, w + 2 * t, t],
    [0, d / 2 + t / 2, w + 2 * t, t],
    [-w / 2 - t / 2, 0, t, d],
    [w / 2 + t / 2, 0, t, d],
  ];
  for (const [x, z, ww, dd] of walls) {
    W.addBox(x, 0, z, ww, lowH, dd, wallLow, { uv: wallUV, cast: false });
    W.addBox(x, lowH, z, ww, h - lowH, dd, wallHigh, { uv: wallUV, cast: false });
  }
  W.addBox(0, h, 0, w + 2, 0.3, d + 2, ceil, { uv: 0.5, cast: false, collide: true });
  // invisible outer safety walls
  W.addCollider(-w / 2 - 5, -1, -d / 2 - 5, w / 2 + 5, 20, -d / 2 - 0.05);
  W.addCollider(-w / 2 - 5, -1, d / 2 + 0.05, w / 2 + 5, 20, d / 2 + 5);
  W.addCollider(-w / 2 - 5, -1, -d / 2 - 5, -w / 2 - 0.05, 20, d / 2 + 5);
  W.addCollider(w / 2 + 0.05, -1, -d / 2 - 5, w / 2 + 5, 20, d / 2 + 5);
}

function pointLight(ctx, x, y, z, color, intensity = 6, dist = 12, lamp = true) {
  const l = new THREE.PointLight(color, intensity, dist, 1.6);
  l.position.set(x, y, z);
  ctx.world.addMesh(l);
  if (lamp) {
    // everything hangs from a pivot at the cord's top so the lamp can swing
    const pivot = new THREE.Group();
    pivot.position.set(x, y + 0.74, z);
    ctx.world.addMesh(pivot);
    l.position.set(0, -0.74, 0);
    pivot.add(l);
    const m = box(0.22, 0.28, 0.22, '#' + new THREE.Color(color).getHexString(), { emissive: color, ei: 2, cast: false });
    m.position.set(0, -0.74, 0);
    pivot.add(m);
    const cord = box(0.02, 0.6, 0.02, '#222', { cast: false });
    cord.position.set(0, -0.3, 0);
    pivot.add(cord);
    hangLamp(ctx.world, pivot, y);
    // soft volumetric light cone below the lamp
    const coneH = Math.min(y, 3.4);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(coneH * 0.55, coneH, 28, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.085, alphaMap: shaftTex(), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }));
    cone.position.set(0, -0.74 - coneH / 2 - 0.1, 0);
    cone.layers.set(1);
    pivot.add(cone);
  }
  return l;
}

let _shaft = null;
function shaftTex() {
  if (_shaft) return _shaft;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.5, '#555555');
  gr.addColorStop(1, '#000000');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 128);
  _shaft = new THREE.CanvasTexture(c);
  return _shaft;
}

// floating dust motes catching the light
export function addDust(world, color = 0xffe2b0, count = 450) {
  const b = world.bounds, h = world.ceilingY || 4;
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rand(b.minX, b.maxX);
    pos[i * 3 + 1] = rand(0.3, h - 0.3);
    pos[i * 3 + 2] = rand(b.minZ, b.maxZ);
    seed[i] = rand(0, 100);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.045, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.layers.set(1);
  world.addMesh(pts);
  world.animated.push((t, dt) => {
    const a = geo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      a[i * 3] += Math.sin(t * 0.3 + seed[i]) * dt * 0.05;
      a[i * 3 + 1] += Math.sin(t * 0.21 + seed[i] * 1.7) * dt * 0.03;
      a[i * 3 + 2] += Math.cos(t * 0.27 + seed[i]) * dt * 0.05;
    }
    geo.attributes.position.needsUpdate = true;
  });
}

function table(ctx, x, z, w, d, h = 0.78, top = '#6b4226', leg = '#3a2412', opts = {}) {
  const W = ctx.world;
  W.addBox(x, h - 0.07, z, w, 0.07, d, top, { collide: false });
  const lw = 0.08;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) W.addBox(x + sx * (w / 2 - 0.1), 0, z + sz * (d / 2 - 0.1), lw, h - 0.07, lw, leg, { collide: false });
  W.addCollider(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2);
  return h;
}

function scatterOnTable(ctx, x, z, w, d, h, ids, n) {
  for (let i = 0; i < n; i++) ctx.items.spawn(pick(ids), x + rand(-w / 2 + 0.15, w / 2 - 0.15), h, z + rand(-d / 2 + 0.15, d / 2 - 0.15));
}

const shirtCols = ['#3a6ea5', '#a53a3a', '#3aa55c', '#d9a62e', '#6b3aa5', '#2e8a8a', '#c25e1f', '#e6e6e6', '#333333'];

// ============== MAP 1: Hafenkneipe ==============
const hafen = {
  id: 'hafen',
  tint: [1.06, 0.98, 0.88],
  sat: 1.1,
  dust: 0xffd8a0,
  name: 'Zum Rostigen Anker',
  sub: 'Hafenkneipe · Nacht',
  desc: 'Salzige Seebären, Fischer und Hafenarbeiter. Und Kapitän Rumpel mit seinem Anker.',
  color: '#2a6f97',
  music: 'shanty',
  musicFile: 'audio/bar.mp3',
  musicGain: 0.9,
  fog: [0x0d1520, 14, 34],
  hemi: [0xffd2a0, 0x2a1a10, 0.75],
  sun: [0xffc890, 0.9],
  gravity: 16,
  player: [9, 6, Math.PI / 2],
  build(ctx) {
    const W = ctx.world;
    const plankDark = mat('#ffffff', { map: Tex.planks('#5a3a22', 'pd') });
    const plankWall = mat('#ffffff', { map: Tex.planks('#6b4a2e', 'pw') });
    const stone = mat('#ffffff', { map: Tex.stone('#5f6266') });
    room(ctx, 24, 18, 4.2, { floor: plankDark, wallLow: stone, wallHigh: plankWall, ceil: plankWall, lowH: 1.3 });
    // ceiling beams
    for (let x = -10; x <= 10; x += 4) W.addBox(x, 3.85, 0, 0.3, 0.35, 18, '#3a2412', { collide: false, cast: false });
    // pillars
    for (const [x, z] of [[-3, -2.2], [3.5, 2.8], [-8, 2.5]]) W.addBox(x, 0, z, 0.35, 4.2, 0.35, '#4a2f1a');
    // ---- bar ----
    W.addBox(-1, 0, -5.6, 12, 1.0, 0.8, '#4a2c17');
    W.addBox(-1, 1.0, -5.6, 12.2, 0.1, 1.0, '#7a4b2a', { collide: false });
    W.addCollider(-7.1, 0, -6.1, 5.1, 1.1, -5.1);
    W.addBox(-1, 0.05, -5.15, 12, 0.1, 0.1, '#c9a24a', { collide: false }); // brass foot rail
    // back shelves with bottles
    for (const y of [1.45, 2.1, 2.75]) {
      W.addBox(-1, y, -8.75, 10, 0.06, 0.45, '#3a2412');
      for (let i = 0; i < 9; i++) ctx.items.spawn('flasche', -5.5 + i * 1.1 + rand(-0.2, 0.2), y + 0.06, -8.75, { upright: true });
    }
    W.addBox(-1, 0, -8.75, 10, 1.0, 0.5, '#3a2412'); // back counter
    W.addBox(-1, 3.2, -8.95, 3, 0.7, 0.05, '#e8d9a8', { collide: false, emissive: '#5a4a20', ei: 0.3 });
    // bottles & mugs on bar
    for (let i = 0; i < 7; i++) ctx.items.spawn(pick(['flasche', 'krug', 'krug']), -6.5 + i * 1.7 + rand(-0.3, 0.3), 1.1, -5.6 + rand(-0.2, 0.2), { upright: true });
    // stools in front
    for (let x = -6; x <= 4; x += 1.6) ctx.items.spawn('hocker', x, 0, -4.7, { upright: true, rotY: 0 });
    // ---- tables ----
    const tables = [[-6, 0], [-1, 1.6], [4, -0.8], [7.5, 4.5], [-6.5, 5.5], [1, 6]];
    for (const [x, z] of tables) {
      const h = table(ctx, x, z, 1.4, 1.0);
      scatterOnTable(ctx, x, z, 1.4, 1.0, h, ['flasche', 'krug', 'krug', 'fisch'], 3);
      ctx.items.spawn('stuhl', x - 1.0, 0, z, { upright: true, rotY: Math.PI / 2 });
      ctx.items.spawn('stuhl', x + 1.0, 0, z, { upright: true, rotY: -Math.PI / 2 });
      if (chance(0.5)) ctx.items.spawn('stuhl', x, 0, z + 0.85, { upright: true, rotY: Math.PI });
    }
    // ---- stage with piano ----
    W.addBox(9.5, 0, -6.5, 5, 0.4, 5, mat('#ffffff', { map: Tex.planks('#7a5232', 'stage') }), { uv: 0.5 });
    W.addBox(10.6, 0.4, -8.2, 1.8, 1.25, 0.7, '#1e120a');
    W.addBox(10.6, 1.0, -7.75, 1.7, 0.08, 0.3, '#f4f4f4', { collide: false });
    W.addBox(9.5, 0.4, -5, 0.15, 0.15, 0.15, '#333', { collide: false });
    // ---- barrels corner ----
    for (const [x, z] of [[-11, -7.8], [-10.1, -7.9], [-11.1, -6.9], [-10.6, -7.4]]) {
      W.addBox(x, 0, z, 0.8, 1.1, 0.8, '#6b4226');
      W.addBox(x, 0.2, z, 0.84, 0.06, 0.84, '#444', { collide: false });
      W.addBox(x, 0.85, z, 0.84, 0.06, 0.84, '#444', { collide: false });
    }
    W.addBox(-10.6, 1.1, -7.4, 0.8, 1.0, 0.8, '#6b4226');
    for (let i = 0; i < 3; i++) ctx.items.spawn('fass', -10.8 + i * 0.6, 0, -5.6, { upright: true });
    // fish crate
    W.addBox(-10.8, 0, 7.6, 1.2, 0.6, 0.9, '#8a6a42');
    ctx.items.spawn('thunfisch', -10.8, 0.6, 7.6);
    for (let i = 0; i < 4; i++) ctx.items.spawn('fisch', -11.2 + i * 0.25, 0.6, 7.3 + rand(-0.1, 0.1));
    // ship wheel decor on west wall
    const wheel = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = box(0.08, 1.4, 0.08, '#7a4b2a', { cast: false });
      spoke.rotation.x = a;
      wheel.add(spoke);
      const seg = box(0.1, 0.36, 0.12, '#5a361d', { cast: false });
      seg.position.set(0, Math.cos(a) * 0.55, Math.sin(a) * 0.55);
      seg.rotation.x = a;
      wheel.add(seg);
    }
    wheel.position.set(-11.92, 2.5, -1);
    W.addMesh(wheel);
    W.animated.push((t) => (wheel.rotation.x = Math.sin(t * 0.3) * 0.2));
    // net on south wall
    const net = new THREE.Mesh(new THREE.PlaneGeometry(5, 2), new THREE.MeshLambertMaterial({ map: Tex.net(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
    net.material.map.repeat.set(5, 2);
    net.position.set(-4, 2.6, 8.95);
    net.rotation.y = Math.PI;
    W.addMesh(net);
    // windows (south) glowing moonlit sea
    for (const x of [2, 6, -8]) {
      W.addBox(x, 1.6, 8.98, 1.4, 1.2, 0.05, '#1d3d66', { collide: false, emissive: '#2a5a9a', ei: 0.9 });
      W.addBox(x, 2.18, 8.95, 1.5, 0.08, 0.08, '#3a2412', { collide: false });
      W.addBox(x, 1.6, 8.95, 0.08, 1.2, 0.08, '#3a2412', { collide: false });
    }
    // decorative anchor + life ring on east wall
    W.addBox(11.9, 1.6, 2, 0.1, 1.2, 0.12, '#4a4f55', { collide: false });
    W.addBox(11.9, 1.6, 2, 0.1, 0.12, 0.9, '#4a4f55', { collide: false });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      W.addBox(11.9, 2.8 + Math.cos(a) * 0.35, -2 + Math.sin(a) * 0.35, 0.1, 0.2, 0.2, i % 2 ? '#ffffff' : '#d62828', { collide: false });
    }
    // door
    W.addBox(11.95, 0, 6, 0.1, 2.3, 1.3, '#3a2412', { collide: false });
    // lights
    pointLight(ctx, -5, 3.2, -1, 0xffa040, 7, 13);
    pointLight(ctx, 3, 3.2, 2, 0xffa040, 7, 13);
    pointLight(ctx, -1, 3.2, -6.5, 0xffb060, 6, 10);
    pointLight(ctx, 9.5, 3.2, -6.5, 0xff8040, 5, 9);
    pointLight(ctx, -7, 3.2, 6, 0xffa040, 5, 10);
    // misc items
    ctx.items.spawn('besen', 10.6, 0, 7.8);
    ctx.items.spawn('pfanne', 2.5, 1.0, -8.75);
    ctx.items.spawn('gummihuhn', 10.6, 0.4, -5);
    ctx.items.spawn('saebel', -11.9, 0, 0.5);
    ctx.items.spawn('ruder', 11.4, 0, 4);

    // ---- NPCs ----
    const sailor = () => ({ skin: pick(SKINS), hair: pick(HAIRS), shirt: '#ffffff', stripe: '#1f3a6e', pants: '#1f2a44', hat: 'beanie', hatColor: pick(['#a52a2a', '#1f3a6e', '#2a2a2a']), hairStyle: pick(['short', 'bald']), beard: pick(['none', 'full', 'mustache']), sleeves: 'long' });
    const fisher = () => ({ skin: pick(SKINS), hair: '#c8c8c8', shirt: '#e8c020', pants: '#e8c020', outfit: ['raincoat'], hat: 'cap', hatColor: '#e8c020', beard: pick(['full', 'long']), hairStyle: 'short', shoes: '#1a1a1a' });
    const docker = () => ({ skin: pick(SKINS), hair: pick(HAIRS), shirt: '#b22222', stripe: '#2a0a0a', pants: '#3b4a6b', build: 'buff', hat: pick(['beanie', 'none']), hatColor: '#333', sleeves: 'long', beard: pick(['none', 'goatee', 'full']), hairStyle: pick(['short', 'bald', 'spiky']) });
    const old = () => ({ skin: pick(SKINS), hair: '#e0e0e0', shirt: '#4a3a2a', pants: '#2a2a2a', hat: 'bandana', hatColor: '#8a1a1a', beard: 'long', glasses: 'eyepatch', build: 'fat', hairStyle: 'bald' });
    const tourist = () => ({ skin: '#ffdbb5', hair: pick(HAIRS), shirt: pick(['#ff7ab6', '#3ad1c2', '#ffd23b']), stripe: '#ffffff', pants: '#d9c9a0', hat: 'cap', hatColor: '#ffffff', glasses: 'sunglasses', sleeves: 'short', build: pick(['thin', 'fat']) });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    add(-1, -7.2, { skin: '#e0ac7e', hair: '#6b4423', shirt: '#dcdcdc', pants: '#2a2a2a', outfit: ['apron', 'vest'], vestColor: '#3a2412', hairStyle: 'short', beard: 'mustache' }, { name: 'Wirt Heinz', idle: 'bartend', temper: 'neutral', hp: 70, span: 4, weapon: 'stuhlbein' });
    add(-5.6, -4.4, sailor(), { idle: 'lean', temper: 'aggro', yaw: Math.PI, faction: 'matrose' });
    add(-2.4, -4.4, docker(), { idle: 'drink', temper: 'aggro', yaw: Math.PI, weapon: 'krug', faction: 'hafen', hp: 80, dmg: 11 });
    add(1.8, -4.3, fisher(), { idle: 'drink', temper: 'normal', yaw: Math.PI, weapon: 'krug', faction: 'fischer' });
    add(-6, 1.0, sailor(), { idle: 'talk', temper: 'normal', yaw: Math.PI, faction: 'matrose' });
    add(-5.2, -0.9, old(), { idle: 'drink', temper: 'normal', yaw: -0.5, weapon: 'flasche', faction: 'matrose', hp: 70 });
    add(-1, 2.6, docker(), { idle: 'talk', temper: 'aggro', yaw: Math.PI, faction: 'hafen', hp: 80, dmg: 11 });
    add(0.2, 1.2, fisher(), { idle: 'drink', temper: 'normal', yaw: -Math.PI / 2, weapon: 'krug', faction: 'fischer' });
    add(4, 0.3, tourist(), { idle: 'talk', temper: 'coward', yaw: Math.PI, faction: 'tourist', hp: 45 });
    add(4.9, -1.5, tourist(), { idle: 'drink', temper: 'coward', yaw: -1, weapon: 'krug', faction: 'tourist', hp: 45 });
    add(7.5, 5.6, sailor(), { idle: 'drink', temper: 'normal', yaw: Math.PI, weapon: 'flasche', faction: 'matrose' });
    add(6.4, 4.5, docker(), { idle: 'talk', temper: 'aggro', yaw: Math.PI / 2, faction: 'hafen', hp: 80 });
    add(-6.5, 6.6, fisher(), { idle: 'talk', temper: 'normal', yaw: Math.PI, faction: 'fischer' });
    add(1, 7.2, sailor(), { idle: 'wander', temper: 'normal', faction: 'matrose' });
    add(9.6, -6.2, { ...old(), glasses: 'none', hat: 'captain', hatColor: '#1f2a44', build: 'normal', shirt: '#1f2a44' }, { name: 'Shanty-Sänger', idle: 'music', temper: 'neutral', yaw: Math.PI * 0.9, faction: 'matrose', weapon: 'fisch' });
    add(-9, 0, docker(), { idle: 'wander', temper: 'aggro', faction: 'hafen', hp: 85, dmg: 12 });
    // boss
    add(-9.5, -4.6, { skin: '#d9a066', hair: '#2a2a2a', shirt: '#1f2a44', pants: '#1f2a44', outfit: ['jacket', 'belt'], jacketColor: '#16203a', hat: 'captain', hatColor: '#16203a', beard: 'full', build: 'huge', scale: 1.38, hairStyle: 'short' }, { name: 'Kapitän Rumpel', boss: true, idle: 'lean', temper: 'aggro', hp: 330, dmg: 17, speed: 3.1, skill: 0.4, weapon: 'anker', yaw: 0.6, voice: 0.6 });
  },
};

// ============== MAP 2: Arcade ==============
const arcade = {
  id: 'arcade',
  tint: [1.0, 0.94, 1.1],
  sat: 1.28,
  dust: 0xd8a0ff,
  name: 'Pixelpalast',
  sub: '80er-Spielhalle · Neon',
  desc: 'Punks, Nerds, Rollschuh-Gangs und Türsteher. Highscore-Harry duldet keine Konkurrenz.',
  color: '#c03bd6',
  music: 'synth',
  musicFile: 'audio/disco.mp3',
  musicGain: 0.9,
  fog: [0x0a0618, 16, 36],
  hemi: [0x9a7aff, 0x100820, 0.55],
  sun: [0xb090ff, 0.35],
  gravity: 16,
  player: [0, 8.5, 0],
  build(ctx) {
    const W = ctx.world;
    const carpet = mat('#ffffff', { map: Tex.carpet() });
    const wall = mat('#2a1a4a');
    const wall2 = mat('#1a1030');
    room(ctx, 26, 20, 4, { floor: carpet, wallLow: wall2, wallHigh: wall, ceil: wall2, lowH: 1.0, floorUV: 0.8 });
    // neon stripes along walls
    const neonCols = ['#ff2bd6', '#2bf3ff'];
    neonCols.forEach((c, i) => {
      const y = 2.5 + i * 0.35;
      W.addBox(0, y, -9.97, 26, 0.06, 0.04, c, { collide: false, emissive: c, ei: 2.5, cast: false });
      W.addBox(0, y, 9.97, 26, 0.06, 0.04, c, { collide: false, emissive: c, ei: 2.5, cast: false });
      W.addBox(-12.97, y, 0, 0.04, 0.06, 20, c, { collide: false, emissive: c, ei: 2.5, cast: false });
      W.addBox(12.97, y, 0, 0.04, 0.06, 20, c, { collide: false, emissive: c, ei: 2.5, cast: false });
    });
    // big neon sign
    const sign = document.createElement('canvas');
    sign.width = 256;
    sign.height = 64;
    const sg = sign.getContext('2d');
    sg.fillStyle = '#000';
    sg.fillRect(0, 0, 256, 64);
    sg.font = '900 44px Impact, sans-serif';
    sg.textAlign = 'center';
    sg.fillStyle = '#ff4fd8';
    sg.shadowColor = '#ff4fd8';
    sg.shadowBlur = 12;
    sg.fillText('PIXELPALAST', 128, 48);
    const st = new THREE.CanvasTexture(sign);
    st.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshBasicMaterial({ map: st }));
    sm.position.set(0, 3.1, -9.95);
    W.addMesh(sm);
    // arcade screens: shared animated canvases
    const screens = [];
    for (let k = 0; k < 4; k++) {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 24;
      const tx = new THREE.CanvasTexture(c);
      tx.magFilter = THREE.NearestFilter;
      tx.colorSpace = THREE.SRGBColorSpace;
      screens.push({ c, g: c.getContext('2d'), tx, mat: new THREE.MeshBasicMaterial({ map: tx }), k });
    }
    let acc = 0;
    W.animated.push((t, dt) => {
      acc += dt;
      if (acc < 0.08) return;
      acc = 0;
      for (const s of screens) {
        const g = s.g;
        g.fillStyle = '#000';
        g.fillRect(0, 0, 32, 24);
        if (s.k === 0) {
          // invaders
          g.fillStyle = '#7dff3b';
          const off = Math.floor(Math.sin(t * 2) * 4);
          for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) g.fillRect(4 + i * 5 + off, 3 + r * 4, 3, 2);
          g.fillStyle = '#fff';
          g.fillRect(14 + Math.floor(Math.sin(t * 3) * 10), 21, 4, 2);
        } else if (s.k === 1) {
          // racer
          g.fillStyle = '#333';
          g.fillRect(8, 0, 16, 24);
          g.fillStyle = '#ffe14a';
          for (let y = 0; y < 24; y += 6) g.fillRect(15, (y + Math.floor(t * 30)) % 24, 2, 3);
          g.fillStyle = '#ff2b2b';
          g.fillRect(12 + Math.floor(Math.sin(t * 2.5) * 5), 18, 4, 4);
        } else if (s.k === 2) {
          // blocks
          g.fillStyle = '#2bf3ff';
          for (let i = 0; i < 6; i++) g.fillRect(6 + ((i * 7) % 20), 23 - ((i * 3 + Math.floor(t * 4)) % 20), 4, 2);
          g.fillStyle = '#ff4fd8';
          g.fillRect(10, (Math.floor(t * 8) % 20), 6, 2);
        } else {
          // pong
          g.fillStyle = '#fff';
          const bx = 16 + Math.sin(t * 3.1) * 13, by = 12 + Math.sin(t * 4.3) * 9;
          g.fillRect(bx, by, 2, 2);
          g.fillRect(1, by - 3, 2, 6);
          g.fillRect(29, 12 + Math.sin(t * 4.3 + 0.5) * 9 - 3, 2, 6);
        }
        s.tx.needsUpdate = true;
      }
    });
    const cabinet = (x, z, rotY, color, special = false) => {
      const grp = new THREE.Group();
      const body = box(0.8, 1.9, 0.8, color);
      body.position.y = 0.95;
      grp.add(body);
      const side = box(0.82, 1.6, 0.6, '#111');
      side.position.set(0, 0.8, -0.12);
      grp.add(side);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.45), pick(screens).mat);
      scr.position.set(0, 1.45, 0.405);
      scr.rotation.x = -0.15;
      grp.add(scr);
      const panel = box(0.8, 0.08, 0.3, '#222');
      panel.position.set(0, 1.05, 0.5);
      panel.rotation.x = 0.3;
      grp.add(panel);
      const marquee = box(0.8, 0.22, 0.1, special ? '#ffd23b' : '#fff', { emissive: special ? '#ffb000' : pick(['#ff2bd6', '#2bf3ff', '#ffe14a']), ei: 1.6 });
      marquee.position.set(0, 1.95, 0.36);
      grp.add(marquee);
      const btn = box(0.06, 0.04, 0.06, '#ff2b2b', { emissive: '#ff2b2b', ei: 1 });
      btn.position.set(0.15, 1.1, 0.52);
      grp.add(btn);
      grp.position.set(x, 0, z);
      grp.rotation.y = rotY;
      W.addMesh(grp);
      const hw = Math.abs(Math.sin(rotY)) > 0.5 ? 0.45 : 0.4, hd = Math.abs(Math.sin(rotY)) > 0.5 ? 0.4 : 0.45;
      W.addCollider(x - hw, 0, z - hd, x + hw, 1.9, z + hd);
    };
    const cabCols = ['#d62828', '#2a5d8f', '#7b2bff', '#1f8a4c', '#ff7a00'];
    // west wall row facing east
    for (let z = -8; z <= 6; z += 1.4) cabinet(-12.4, z, Math.PI / 2, pick(cabCols));
    // central back-to-back rows
    for (let z = -7; z <= 1; z += 1.4) {
      cabinet(-6.4, z, -Math.PI / 2, pick(cabCols));
      cabinet(-5.6, z, Math.PI / 2, pick(cabCols));
    }
    // north wall row facing south
    for (let x = -10.5; x <= -3; x += 1.4) cabinet(x, -9.4, 0, pick(cabCols));
    // golden cabinet for the boss
    cabinet(0, -9.4, 0, '#d4a017', true);
    // ---- pool table ----
    const px = 5, pz = -3.5;
    W.addBox(px, 0, pz, 2.6, 0.72, 1.5, '#3a2412');
    W.addBox(px, 0.72, pz, 2.6, 0.1, 1.5, '#1f7a3a', { collide: false });
    W.addBox(px, 0.72, pz - 0.75, 2.7, 0.14, 0.1, '#3a2412', { collide: false });
    W.addBox(px, 0.72, pz + 0.75, 2.7, 0.14, 0.1, '#3a2412', { collide: false });
    W.addCollider(px - 1.3, 0, pz - 0.75, px + 1.3, 0.82, pz + 0.75);
    for (let i = 0; i < 7; i++) ctx.items.spawn('kugel', px + rand(-1, 1), 0.82, pz + rand(-0.5, 0.5), { upright: true });
    ctx.items.spawn('queue', px, 0.82, pz + 0.3, { rotY: Math.PI / 2 });
    ctx.items.spawn('queue', px + 1.8, 0, pz - 1.2, { rotY: 0.3 });
    pointLight(ctx, px, 2.6, pz, 0xfff0c0, 6, 6);
    // ---- dance floor ----
    const tiles = [];
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 6; j++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.02, 0.96), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        m.position.set(3.5 + i, 0.01, 2.5 + j);
        m.receiveShadow = true;
        W.addMesh(m);
        tiles.push({ m, i, j });
      }
    const tileCols = [0xff2bd6, 0x2bf3ff, 0xffe14a, 0x7b2bff, 0x2bff8a];
    W.animated.push((t) => {
      const beat = Math.floor(t * 2.2);
      for (const tl of tiles) {
        const v = (tl.i * 3 + tl.j * 5 + beat) % 5;
        tl.m.material.color.setHex(tileCols[v]).multiplyScalar(0.55 + 0.45 * ((beat + tl.i + tl.j) % 2));
      }
    });
    const discoBall = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.2, flatShading: true, emissive: 0x333333 }));
    discoBall.position.set(7, 3.3, 5);
    W.addMesh(discoBall);
    const spotA = pointLight(ctx, 5, 3, 4, 0xff2bd6, 8, 9, false);
    const spotB = pointLight(ctx, 9, 3, 6, 0x2bf3ff, 8, 9, false);
    W.animated.push((t) => {
      discoBall.rotation.y = t;
      spotA.position.x = 7 + Math.sin(t * 1.3) * 3;
      spotB.position.z = 5 + Math.cos(t * 1.1) * 2.5;
    });
    // DJ booth
    W.addBox(7, 0, 9.1, 3, 1.0, 0.8, '#111');
    W.addBox(7, 1.0, 9.1, 3.1, 0.06, 0.9, '#2bf3ff', { collide: false, emissive: '#2bf3ff', ei: 1.2 });
    for (const x of [6.2, 7.8]) W.addBox(x, 1.06, 9.1, 0.5, 0.04, 0.5, '#333', { collide: false });
    // ---- snack bar ----
    W.addBox(9.5, 0, -8.7, 6, 1.05, 0.8, '#ff2bd6', { emissive: '#5a0050', ei: 0.4 });
    W.addBox(9.5, 1.05, -8.7, 6.1, 0.06, 0.9, '#eeeeee', { collide: false });
    W.addCollider(6.45, 0, -9.1, 12.55, 1.11, -8.3);
    for (let i = 0; i < 6; i++) ctx.items.spawn(pick(['pizza', 'flasche', 'flasche']), 7 + i * 0.9, 1.11, -8.7, { upright: true, color: pick(['#d62828', '#ff7a00', '#7b2bff']) });
    // ---- punk band corner ----
    W.addBox(-9.5, 0, 7.8, 5, 0.35, 4, '#1a1a1a', { uv: 0.5 });
    W.addBox(-11, 0.35, 9.2, 1, 1.4, 0.8, '#222'); // amp
    W.addBox(-11, 0.9, 8.79, 0.8, 0.8, 0.02, '#555', { collide: false });
    W.addBox(-8, 0.35, 9.2, 1, 1.4, 0.8, '#222');
    pointLight(ctx, -9.5, 3, 7.5, 0xff3b3b, 6, 8);
    // seating benches (low, steppable)
    for (const z of [-1, 1]) W.addBox(1, 0, z, 3, 0.42, 0.6, '#7b2bff');
    // lights
    pointLight(ctx, -9, 3.2, -3, 0x9a5aff, 6, 12);
    pointLight(ctx, -2, 3.2, -6, 0xff4fd8, 5, 10);
    pointLight(ctx, 0, 3.2, 3, 0x6a8aff, 5, 12);
    pointLight(ctx, 9, 3.2, -7, 0xffd0ff, 5, 9);
    // items
    ctx.items.spawn('skateboard', 2, 0, 6);
    ctx.items.spawn('skateboard', -3, 0, 8);
    ctx.items.spawn('neon', 12.5, 0, 2, { color: '#ff4fd8' });
    ctx.items.spawn('neon', 12.5, 0, 3, { color: '#2bf3ff' });
    ctx.items.spawn('neon', -2, 0, 4, { color: '#ffe14a' });
    ctx.items.spawn('joystick', -3.5, 0, -2);
    ctx.items.spawn('joystick', -8, 0, 3);
    ctx.items.spawn('gummihuhn', 7, 1.1, 9.1);
    ctx.items.spawn('besen', 12.3, 0, -6);
    ctx.items.spawn('baseball', 11.5, 0, 0);
    ctx.items.spawn('baseball', -3.5, 0, 6);
    ctx.items.spawn('pizza', 1, 0.42, -1);

    // ---- NPCs ----
    const punk = () => ({ skin: pick(SKINS), hair: pick(['#ff2bd6', '#2bff8a', '#2bf3ff', '#ff3b3b']), hairStyle: 'mohawk', shirt: '#222', pants: '#1a1a3a', outfit: ['jacket'], jacketColor: '#111', sleeves: 'long', glasses: pick(['none', 'sunglasses']), shoes: '#111' });
    const nerd = () => ({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: pick(['short', 'afro']), shirt: '#f1e6c8', pants: '#7a6a4a', outfit: ['vest', 'tie'], vestColor: '#9a2f12', glasses: 'glasses', build: 'thin' });
    const skater = () => ({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: 'ponytail', shirt: pick(['#ff7ab6', '#3ad1c2', '#ffd23b', '#9a5aff']), stripe: '#ffffff', pants: pick(['#2bf3ff', '#ff2bd6']), outfit: ['skirt', 'skates'], hat: 'headband', hatColor: '#ffe14a', build: 'thin' });
    const bouncer = () => ({ skin: pick(SKINS), hair: '#111', hairStyle: 'bald', shirt: '#111', pants: '#111', glasses: 'sunglasses', build: 'buff', outfit: ['tie'], accent: '#333' });
    const kid = () => ({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: pick(['spiky', 'short']), shirt: pick(shirtCols), pants: '#3b4a6b', hat: 'cap', hatColor: pick(['#d62828', '#2a5d8f']), outfit: ['neon'], accent: pick(['#2bf3ff', '#ff2bd6']) });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    add(-11.4, -6.6, nerd(), { idle: 'play', yaw: -Math.PI / 2, temper: 'coward', hp: 40, faction: 'nerd' });
    add(-11.4, -2.4, kid(), { idle: 'play', yaw: -Math.PI / 2, temper: 'normal', faction: 'kids' });
    add(-11.4, 1.8, nerd(), { idle: 'play', yaw: -Math.PI / 2, temper: 'coward', hp: 40, faction: 'nerd' });
    add(-7.4, -4.2, punk(), { idle: 'play', yaw: Math.PI / 2, temper: 'aggro', faction: 'punk' });
    add(-4.6, -1.4, kid(), { idle: 'play', yaw: -Math.PI / 2, temper: 'normal', faction: 'kids' });
    add(-4.6, -5.6, punk(), { idle: 'play', yaw: -Math.PI / 2, temper: 'aggro', faction: 'punk', weapon: 'flasche' });
    add(4.5, 3.5, skater(), { idle: 'dance', temper: 'normal', faction: 'roller' });
    add(6.5, 4.5, skater(), { idle: 'dance', temper: 'normal', faction: 'roller' });
    add(8.5, 3.2, kid(), { idle: 'dance', temper: 'normal', faction: 'kids' });
    add(5.5, 6.5, punk(), { idle: 'dance', temper: 'aggro', faction: 'punk' });
    add(9.5, 6.4, skater(), { idle: 'dance', temper: 'coward', faction: 'roller', hp: 45 });
    add(7, 8.3, { ...kid(), hat: 'headband', hatColor: '#2bf3ff', outfit: ['neon'], accent: '#ff2bd6' }, { name: 'DJ Laser', idle: 'music', yaw: Math.PI, temper: 'neutral', faction: 'dj' });
    add(3.2, -3.6, punk(), { idle: 'talk', yaw: Math.PI / 2, temper: 'aggro', faction: 'punk', weapon: 'queue' });
    add(6.6, -2.2, nerd(), { idle: 'talk', yaw: Math.PI, temper: 'coward', faction: 'nerd', hp: 40 });
    add(9.5, -7.6, kid(), { idle: 'lean', yaw: Math.PI, temper: 'normal', faction: 'kids' });
    add(-9.5, 8, punk(), { name: 'Punk-Gitarrist', idle: 'music', yaw: Math.PI, temper: 'aggro', faction: 'punk', weapon: 'gitarre' });
    add(-1.5, 9, bouncer(), { name: 'Türsteher', idle: 'lean', yaw: Math.PI, temper: 'aggro', faction: 'security', hp: 110, dmg: 13, skill: 0.5 });
    add(1.5, 9, bouncer(), { name: 'Türsteher', idle: 'lean', yaw: Math.PI, temper: 'aggro', faction: 'security', hp: 110, dmg: 13, skill: 0.5 });
    // boss
    add(0, -8.4, { skin: '#c68642', hair: '#111', hairStyle: 'afro', shirt: '#7b2bff', pants: '#111', outfit: ['jacket', 'neon', 'chestplate'], jacketColor: '#2a0a4a', accent: '#ffe14a', hat: 'crown', glasses: 'sunglasses', build: 'buff', scale: 1.28 }, { name: 'Highscore-Harry', boss: true, idle: 'play', yaw: Math.PI, temper: 'aggro', hp: 300, dmg: 16, speed: 3.6, skill: 0.55, voice: 0.8 });
  },
};

// ============== MAP 3: Festzelt ==============
const festzelt = {
  id: 'festzelt',
  tint: [1.05, 1.0, 0.93],
  sat: 1.15,
  dust: 0xfff0c8,
  name: 'Festzelt Goldene Brezel',
  sub: 'Volksfest · Blasmusik',
  desc: 'Lange Bierbänke, volle Maßkrüge, eine Blaskapelle und Bierkönig Sepp.',
  color: '#2a7fd4',
  music: 'polka',
  musicFile: 'audio/festzelt.mp3',
  babble: 'babble_festzelt',
  fog: [0x2a2014, 20, 44],
  hemi: [0xfff0d0, 0x5a4020, 0.95],
  sun: [0xfff0d0, 0.8],
  gravity: 16,
  player: [0, 9.5, 0],
  build(ctx) {
    const W = ctx.world;
    const floor = mat('#ffffff', { map: Tex.planks('#b88a5a', 'fz'), rough: 0.55 });
    const low = mat('#ffffff', { map: Tex.lozenge() });
    const high = mat('#ffffff', { map: Tex.tentStripes() });
    room(ctx, 30, 22, 5, { floor, wallLow: low, wallHigh: high, ceil: high, lowH: 1.4, wallUV: 0.6 });
    // tent poles
    for (const [x, z] of [[-7.2, -2], [6.2, -2], [-7.2, 6], [6.2, 6]]) W.addBox(x, 0, z, 0.3, 5, 0.3, '#e8e2d0');
    // garlands
    const gcols = ['#2a7fd4', '#ffffff', '#ffd23b', '#d62828', '#2f9a4a'];
    for (let z = -9; z <= 9; z += 3)
      for (let x = -14; x <= 14; x += 0.7) {
        const sag = Math.cos((x / 14) * Math.PI * 0.5) * 0.6;
        W.addBox(x, 4.2 - sag, z, 0.14, 0.18, 0.02, gcols[Math.abs(Math.round(x / 0.7)) % gcols.length], { collide: false, cast: false });
      }
    // ---- long tables with benches ----
    for (const x of [-10.5, -4, 2.5, 9]) {
      for (const [z0, z1] of [[-6, 0], [2, 8]]) {
        const zc = (z0 + z1) / 2, len = z1 - z0;
        const h = table(ctx, x, zc, 0.9, len, 0.78, '#c8955a', '#7a5232');
        W.addBox(x - 0.85, 0, zc, 0.35, 0.45, len, '#a87a48');
        W.addBox(x + 0.85, 0, zc, 0.35, 0.45, len, '#a87a48');
        for (let i = 0; i < 6; i++) ctx.items.spawn(pick(['mass', 'mass', 'mass', 'brezel', 'wurst']), x + rand(-0.3, 0.3), h, z0 + 0.4 + i * (len - 0.8) / 5, { upright: true });
      }
    }
    // ---- stage ----
    W.addBox(0, 0, -9.5, 12, 0.6, 3, mat('#ffffff', { map: Tex.planks('#8a5a32', 'st2') }), { uv: 0.5 });
    W.addBox(-6.4, 0, -9.5, 0.8, 0.3, 3, '#8a5a32');
    W.addBox(6.4, 0, -9.5, 0.8, 0.3, 3, '#8a5a32');
    W.addBox(0, 0.6, -10.9, 12, 3, 0.1, '#2a7fd4', { collide: false, emissive: '#0a2a5a', ei: 0.3 });
    const banner = document.createElement('canvas');
    banner.width = 256;
    banner.height = 48;
    const bg = banner.getContext('2d');
    bg.fillStyle = '#ffd23b';
    bg.fillRect(0, 0, 256, 48);
    bg.font = '900 30px Georgia, serif';
    bg.textAlign = 'center';
    bg.fillStyle = '#7a3a00';
    bg.fillText('ZUR GOLDENEN BREZEL', 128, 34);
    const bt = new THREE.CanvasTexture(banner);
    bt.colorSpace = THREE.SRGBColorSpace;
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3), new THREE.MeshLambertMaterial({ map: bt }));
    bm.position.set(0, 3.9, -10.8);
    W.addMesh(bm);
    // ---- Ausschank (bar) ----
    W.addBox(12.6, 0, 0, 0.9, 1.1, 10, '#7a4b2a');
    W.addBox(12.6, 1.1, 0, 1.0, 0.07, 10.1, '#c8955a', { collide: false });
    for (let i = 0; i < 4; i++) {
      W.addBox(14.4, 0, -3.6 + i * 2.4, 1.0, 1.3, 1.6, '#6b4226');
      W.addBox(14.4, 0.3, -3.6 + i * 2.4, 1.04, 0.07, 1.64, '#444', { collide: false });
      W.addBox(14.4, 1.0, -3.6 + i * 2.4, 1.04, 0.07, 1.64, '#444', { collide: false });
    }
    for (let i = 0; i < 8; i++) ctx.items.spawn('mass', 12.6, 1.17, -4.2 + i * 1.2, { upright: true });
    for (let i = 0; i < 4; i++) ctx.items.spawn('fass', 11.2 + (i % 2) * 0.6, 0, 7.5 + Math.floor(i / 2) * 0.6, { upright: true });
    // gingerbread hearts stand
    W.addBox(-13.5, 0, 7, 1.6, 1.0, 2.5, '#d62828');
    W.addBox(-13.5, 1.0, 7, 1.7, 0.06, 2.6, '#ffffff', { collide: false });
    for (let i = 0; i < 5; i++) ctx.items.spawn('herz', -13.5 + rand(-0.4, 0.4), 1.06, 6 + i * 0.5);
    // pretzel stand
    W.addBox(-13.5, 0, -3, 1.6, 1.0, 2.5, '#2a7fd4');
    W.addBox(-13.5, 1.0, -3, 1.7, 0.06, 2.6, '#ffffff', { collide: false });
    for (let i = 0; i < 6; i++) ctx.items.spawn(pick(['brezel', 'wurst']), -13.5 + rand(-0.4, 0.4), 1.06, -4 + i * 0.4);
    // lights (lantern strings)
    pointLight(ctx, -7, 3.8, -4, 0xffd08a, 8, 14);
    pointLight(ctx, 6, 3.8, -4, 0xffd08a, 8, 14);
    pointLight(ctx, -6, 3.8, 5, 0xffd08a, 8, 14);
    pointLight(ctx, 6, 3.8, 5, 0xffd08a, 8, 14);
    pointLight(ctx, 0, 3.6, -9, 0xfff0c0, 6, 10);
    pointLight(ctx, 12, 3.6, 0, 0xffd08a, 5, 10);
    ctx.items.spawn('gummihuhn', 0, 0.6, -10.4);
    ctx.items.spawn('besen', 13.5, 0, 9.5);
    ctx.items.spawn('baseball', -13, 0, 9);

    // ---- NPCs ----
    const bursch = () => ({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: pick(['short', 'spiky', 'bald']), shirt: '#ffffff', stripe: pick([null, '#d62828', '#2a7fd4']), pants: '#5a3a1a', outfit: ['lederhose', 'suspenders'], hat: pick(['tyrolean', 'none', 'none']), hatColor: '#2f4a2a', beard: pick(['none', 'mustache', 'full']), sleeves: 'short', shoes: '#3a2412' });
    const madl = () => ({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: 'braids', shirt: '#ffffff', sleeves: 'short', pants: pick(['#2a7fd4', '#2f7d32', '#a52a5a', '#7a1a1a']), outfit: ['dirndl'], apronColor: pick(['#f4e3ff', '#ffe0a0', '#d8f0ff']) });
    const musiker = () => ({ skin: pick(SKINS), hair: '#8a8a8a', hairStyle: 'short', shirt: '#ffffff', pants: '#3a2a1a', outfit: ['lederhose', 'vest'], vestColor: '#a52a2a', hat: 'feather', hatColor: '#2f9a4a', beard: pick(['mustache', 'full']), build: pick(['fat', 'normal']) });
    const tourist = () => ({ skin: '#ffdbb5', hair: pick(HAIRS), shirt: pick(['#ff7ab6', '#3ad1c2']), stripe: '#ffffff', pants: '#d9c9a0', hat: 'cap', hatColor: '#ffffff', glasses: 'sunglasses', sleeves: 'short' });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    // band on stage
    add(-3, -9.6, musiker(), { name: 'Tubist', idle: 'music', y: 0.6, yaw: 0, temper: 'neutral', faction: 'kapelle', weapon: 'tuba', hp: 70 });
    add(-1, -9.6, musiker(), { name: 'Trompeter', idle: 'music', y: 0.6, yaw: 0, temper: 'neutral', faction: 'kapelle', weapon: 'trompete' });
    add(1, -9.6, musiker(), { name: 'Trompeter', idle: 'music', y: 0.6, yaw: 0, temper: 'normal', faction: 'kapelle', weapon: 'trompete' });
    add(3, -9.6, musiker(), { name: 'Tubist', idle: 'music', y: 0.6, yaw: 0, temper: 'normal', faction: 'kapelle', weapon: 'tuba', hp: 70 });
    // guests on benches (standing by tables, toasting)
    const seats = [];
    for (const x of [-10.5, -4, 2.5, 9]) for (const z of [-5, -2.5, 3, 6]) seats.push([x, z]);
    const looks = [bursch, bursch, madl, bursch, madl, tourist];
    let n = 0;
    for (const [x, z] of seats) {
      if (n >= 14) break;
      if (chance(0.15)) continue;
      const side = chance(0.5) ? -1 : 1;
      const lf = pick(looks);
      const isT = lf === tourist;
      add(x + side * 1.35, z + rand(-0.6, 0.6), lf(), { idle: pick(['drink', 'drink', 'talk']), yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, temper: isT ? 'coward' : pick(['normal', 'normal', 'aggro']), faction: isT ? 'tourist' : pick(['stammtisch', 'jungvolk']), weapon: chance(0.6) ? 'mass' : null, hp: isT ? 45 : 60 });
      n++;
    }
    // dancers in front of stage
    add(-2, -6.8, madl(), { idle: 'dance', temper: 'normal', faction: 'jungvolk' });
    add(1.5, -7, bursch(), { idle: 'dance', temper: 'aggro', faction: 'jungvolk' });
    add(0, -6.2, madl(), { idle: 'dance', temper: 'coward', faction: 'jungvolk' });
    // waitresses
    add(11.5, -2, { ...madl(), outfit: ['dirndl', 'apron'] }, { name: 'Kellnerin Vroni', idle: 'bartend', spanAxis: 'z', temper: 'aggro', faction: 'personal', weapon: 'mass', hp: 75, dmg: 12, span: 4 });
    add(-1, 1, { ...madl(), outfit: ['dirndl', 'apron'] }, { name: 'Kellnerin Resi', idle: 'wander', temper: 'normal', faction: 'personal', weapon: 'mass' });
    // brawlers
    add(5.7, 1, { ...bursch(), build: 'buff' }, { name: 'Raufbold', idle: 'talk', temper: 'aggro', faction: 'jungvolk', hp: 95, dmg: 12 });
    add(-7.2, 1, { ...bursch(), build: 'buff' }, { name: 'Raufbold', idle: 'drink', temper: 'aggro', faction: 'stammtisch', hp: 95, dmg: 12, weapon: 'mass' });
    // boss
    add(9, 9.6, { skin: '#f1c9a5', hair: '#6b4423', hairStyle: 'short', shirt: '#ffffff', stripe: '#2a7fd4', pants: '#4a2a10', outfit: ['lederhose', 'suspenders'], hat: 'crown', beard: 'mustache', build: 'huge', scale: 1.42, sleeves: 'short' }, { name: 'Bierkönig Sepp', boss: true, idle: 'drink', temper: 'aggro', hp: 360, dmg: 18, speed: 2.9, skill: 0.3, weapon: 'mass', yaw: Math.PI, voice: 0.55 });
  },
};

// ============== MAP 4: Raumstation ==============
const orbit = {
  id: 'orbit',
  tint: [0.94, 1.0, 1.07],
  sat: 1.05,
  dust: 0xc8f0ff,
  name: 'Kantine Orbit-9',
  sub: 'Raumstation · Schwerelos-ish',
  desc: 'Niedrige Schwerkraft! Crew, Roboter und Aliens beim Mittagessen. Der Koch-Bot 3000 hasst Reklamationen.',
  color: '#2bd6a0',
  music: 'space',
  musicFile: 'audio/orbit.mp3',
  fog: [0x050a14, 18, 40],
  hemi: [0xcfe8ff, 0x101a2a, 0.8],
  sun: [0xddeeff, 0.7],
  gravity: 6.5,
  player: [0, 8.5, 0],
  build(ctx) {
    const W = ctx.world;
    const floor = mat('#ffffff', { map: Tex.metalFloor(), rough: 0.32, metal: 0.45 });
    const panel = mat('#ffffff', { map: Tex.panel('#b9c2cc') });
    const panelDark = mat('#ffffff', { map: Tex.panel('#5d6670') });
    room(ctx, 24, 20, 4, { floor, wallLow: panelDark, wallHigh: panel, ceil: panelDark, lowH: 0.9, floorUV: 0.7, wallUV: 0.7 });
    // space windows (starfield texture)
    const sc = document.createElement('canvas');
    sc.width = 256;
    sc.height = 128;
    const sg = sc.getContext('2d');
    sg.fillStyle = '#02040c';
    sg.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 220; i++) {
      const b = Math.random();
      sg.fillStyle = `rgba(255,255,255,${0.3 + b * 0.7})`;
      sg.fillRect(Math.random() * 256, Math.random() * 128, b > 0.9 ? 2 : 1, b > 0.9 ? 2 : 1);
    }
    const grd = sg.createRadialGradient(190, 80, 5, 190, 80, 60);
    grd.addColorStop(0, '#ff9a4a');
    grd.addColorStop(0.6, '#a03a6a');
    grd.addColorStop(1, 'rgba(40,10,60,0)');
    sg.fillStyle = grd;
    sg.beginPath();
    sg.arc(190, 80, 60, 0, Math.PI * 2);
    sg.fill();
    const stex = new THREE.CanvasTexture(sc);
    stex.colorSpace = THREE.SRGBColorSpace;
    const smat = new THREE.MeshBasicMaterial({ map: stex });
    const win = (x, z, rotY, w = 4) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.7), smat);
      m.position.set(x, 2.1, z);
      m.rotation.y = rotY;
      W.addMesh(m);
      const f = box(w + 0.2, 0.12, 0.12, '#dfe6ee', { cast: false });
      f.position.set(x, 3.0, z);
      f.rotation.y = rotY;
      W.addMesh(f);
      const f2 = f.clone();
      f2.position.y = 1.2;
      W.addMesh(f2);
    };
    win(-6, -9.97, 0);
    win(0, -9.97, 0);
    win(6, -9.97, 0);
    win(-11.97, -3, Math.PI / 2);
    win(-11.97, 3, Math.PI / 2);
    // ceiling light strips
    for (let x = -9; x <= 9; x += 6) W.addBox(x, 3.94, 0, 0.3, 0.05, 16, '#ffffff', { collide: false, emissive: '#e0f0ff', ei: 1.5, cast: false });
    // floor guide lights
    for (let z = -8; z <= 8; z += 2) {
      W.addBox(-11.6, 0, z, 0.2, 0.03, 0.6, '#2bd6a0', { collide: false, emissive: '#2bd6a0', ei: 2, cast: false });
      W.addBox(11.6, 0, z, 0.2, 0.03, 0.6, '#2bd6a0', { collide: false, emissive: '#2bd6a0', ei: 2, cast: false });
    }
    // central reactor column
    W.addBox(0, 0, -1, 1.4, 4, 1.4, '#8a95a0');
    const core = box(0.9, 3.2, 0.9, '#3bf3ff', { emissive: '#3bf3ff', ei: 2, cast: false });
    core.position.set(0, 2, -1);
    W.addMesh(core);
    for (const [dx, dz] of [[-0.75, 0], [0.75, 0], [0, -0.75], [0, 0.75]]) W.addBox(dx, 0, -1 + dz, dx ? 0.1 : 1.5, 4, dz ? 0.1 : 1.5, '#5d6670', { collide: false });
    const coreLight = pointLight(ctx, 0, 2, 0.2, 0x3bf3ff, 6, 9, false);
    W.animated.push((t) => {
      core.material.emissiveIntensity = 1.6 + Math.sin(t * 3) * 0.6;
      coreLight.intensity = 5 + Math.sin(t * 3) * 1.5;
    });
    // tables
    const tbls = [[-7, -5], [-7, 1], [-7, 6], [-2.5, 5], [4.5, 5], [5, -1], [5, -6]];
    for (const [x, z] of tbls) {
      const h = table(ctx, x, z, 1.4, 1.4, 0.75, '#e6ecf2', '#8a95a0');
      scatterOnTable(ctx, x, z, 1.4, 1.4, h, ['tablett', 'glibber', 'tube', 'glibber'], 3);
      ctx.items.spawn('hocker', x - 1.0, 0, z, { upright: true, color: '#2bd6a0' });
      ctx.items.spawn('hocker', x + 1.0, 0, z, { upright: true, color: '#2bd6a0' });
    }
    // food counter (east)
    W.addBox(10.0, 0, 0, 1.2, 1.05, 12, '#c9d1d9');
    W.addBox(10.0, 1.05, 0, 1.3, 0.06, 12.1, '#3bf3ff', { collide: false, emissive: '#1a7a8a', ei: 0.6 });
    for (let i = 0; i < 5; i++) W.addBox(10.0, 1.11, -4 + i * 2, 0.9, 0.12, 0.7, '#8a95a0', { collide: false });
    for (let i = 0; i < 6; i++) ctx.items.spawn(pick(['tube', 'glibber', 'tablett']), 10.0, 1.11, -5 + i * 2, { upright: true });
    // machinery along north
    for (let x = -10; x <= 10; x += 10) {
      W.addBox(x, 0, -9.4, 1.6, 2.2, 1.0, '#6d7680');
      W.addBox(x, 1.2, -8.88, 1.0, 0.5, 0.02, '#2bd6a0', { collide: false, emissive: '#2bd6a0', ei: 1.4 });
    }
    // pipes on walls
    for (const y of [3.2, 3.45]) W.addBox(-11.85, y, 0, 0.12, 0.12, 20, '#ff7a00', { collide: false, cast: false });
    // crates
    for (const [x, z] of [[-10.5, 8.5], [-9.6, 8.6], [-10.2, 7.6]]) W.addBox(x, 0, z, 0.8, 0.8, 0.8, mat('#ffffff', { map: Tex.panel('#c9a227') }));
    W.addBox(-10.2, 0.8, 8.2, 0.8, 0.8, 0.8, mat('#ffffff', { map: Tex.panel('#c9a227') }));
    // items
    ctx.items.spawn('schluessel', -10, 1.6, 8.2);
    ctx.items.spawn('schluessel', 3, 0, -8.5);
    ctx.items.spawn('rohr', 11.4, 0, 8.5);
    ctx.items.spawn('rohr', -11.4, 0, -8.6, { color: '#ff7a00' });
    ctx.items.spawn('loescher', 11.5, 0, -8.5, { upright: true });
    ctx.items.spawn('loescher', -11.5, 0, 0, { upright: true });
    ctx.items.spawn('laserschwert', 0, 0, 3);
    ctx.items.spawn('gummihuhn', -9.6, 0.8, 8.6);
    pointLight(ctx, -6, 3.5, -3, 0xdff0ff, 5, 12, false);
    pointLight(ctx, 6, 3.5, 3, 0xdff0ff, 5, 12, false);
    pointLight(ctx, -6, 3.5, 5, 0xdff0ff, 5, 12, false);
    pointLight(ctx, 9, 3.2, -5, 0x9affd8, 4, 9, false);

    // ---- NPCs ----
    const crew = (c) => ({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: pick(['short', 'ponytail', 'bald', 'afro']), shirt: c, pants: c, outfit: ['belt', 'chestplate'], accent: '#ffd23b', sleeves: 'long', shoes: '#222' });
    const robot = () => ({ robot: true, skin: pick(['#9aa3ad', '#c9a227', '#6d7680']), shirt: '#6d7680', pants: '#4a4f55', hairStyle: 'bald', eyeColor: pick(['#3bf3ff', '#ff3b3b', '#7dff3b']), shoes: '#333', gloves: '#4a4f55' });
    const alien = () => ({ alien: true, skin: pick(['#6fcf4a', '#9a5aff', '#4ac6cf']), hairStyle: 'bald', shirt: pick(['#2a2a4a', '#4a2a4a']), pants: '#1a1a2a', sleeves: 'none' });
    const sci = () => ({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: pick(['short', 'afro', 'long']), shirt: '#f4f4f4', pants: '#4a5a6a', glasses: 'glasses', outfit: ['tie'], accent: '#2a5d8f', build: 'thin' });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    add(-8.3, -5, crew('#b22222'), { idle: 'talk', yaw: Math.PI / 2, temper: 'aggro', faction: 'sicherheit' });
    add(-5.7, -5, crew('#2a5d8f'), { idle: 'talk', yaw: -Math.PI / 2, temper: 'normal', faction: 'wissenschaft' });
    add(-8.3, 1, alien(), { idle: 'drink', yaw: Math.PI / 2, temper: 'normal', faction: 'alien', weapon: 'glibber', voice: 1.6 });
    add(-5.7, 1, alien(), { idle: 'talk', yaw: -Math.PI / 2, temper: 'aggro', faction: 'alien', voice: 1.6 });
    add(-7, 7.3, robot(), { idle: 'wander', temper: 'neutral', faction: 'robot', hp: 80, voice: 0.7 });
    add(-2.5, 6.3, sci(), { idle: 'talk', yaw: Math.PI, temper: 'coward', faction: 'wissenschaft', hp: 45 });
    add(-3.8, 5, crew('#d4a017'), { idle: 'drink', yaw: Math.PI / 2, temper: 'normal', faction: 'technik', weapon: 'tube' });
    add(4.5, 6.3, crew('#b22222'), { idle: 'talk', yaw: Math.PI, temper: 'aggro', faction: 'sicherheit', hp: 75 });
    add(3.2, 5, alien(), { idle: 'talk', yaw: Math.PI / 2, temper: 'normal', faction: 'alien', voice: 1.6 });
    add(5, 0.3, robot(), { idle: 'talk', yaw: Math.PI, temper: 'aggro', faction: 'robot', hp: 85, dmg: 11, voice: 0.7 });
    add(3.7, -1, sci(), { idle: 'drink', yaw: Math.PI / 2, temper: 'coward', faction: 'wissenschaft', weapon: 'glibber', hp: 45 });
    add(5, -7.3, crew('#d4a017'), { idle: 'talk', yaw: 0, temper: 'normal', faction: 'technik', weapon: 'schluessel' });
    add(3.7, -6, alien(), { idle: 'drink', yaw: Math.PI / 2, temper: 'aggro', faction: 'alien', weapon: 'glibber', voice: 1.6 });
    add(-10, -8.2, robot(), { idle: 'play', yaw: Math.PI, temper: 'neutral', faction: 'robot', hp: 80, voice: 0.7 });
    add(8.6, 6, crew('#2a5d8f'), { idle: 'lean', yaw: -Math.PI / 2, temper: 'normal', faction: 'wissenschaft' });
    add(-1, -6, crew('#b22222'), { idle: 'wander', temper: 'aggro', faction: 'sicherheit', hp: 75 });
    // boss: robot chef behind the counter
    add(11.3, 0, { robot: true, skin: '#dfe6ee', shirt: '#f4f4f4', pants: '#9aa3ad', outfit: ['apron'], hat: 'chef', eyeColor: '#ff3b3b', build: 'huge', scale: 1.4, gloves: '#6d7680' }, { name: 'Koch-Bot 3000', boss: true, idle: 'bartend', spanAxis: 'z', span: 4, temper: 'aggro', hp: 340, dmg: 17, speed: 3.2, skill: 0.45, weapon: 'pfanne', yaw: -Math.PI / 2, voice: 0.5 });
  },
};


// ---------- helpers for multi-room maps ----------
function wallX(ctx, x0, x1, z, h, material, doors = [], t = 0.3) {
  const W = ctx.world;
  let cur = x0;
  const ds = doors.map(([c, w]) => [c - w / 2, c + w / 2]).sort((a, b) => a[0] - b[0]);
  for (const [a, b] of ds) {
    if (a > cur) W.addBox((cur + a) / 2, 0, z, a - cur, h, t, material, { uv: 0.5 });
    W.addBox((a + b) / 2, 2.4, z, b - a, h - 2.4, t, material, { uv: 0.5 });
    saloonDoors(W, (a + b) / 2, z, b - a, 'x');
    cur = b;
  }
  if (x1 > cur) W.addBox((cur + x1) / 2, 0, z, x1 - cur, h, t, material, { uv: 0.5 });
}
function wallZ(ctx, z0, z1, x, h, material, doors = [], t = 0.3) {
  const W = ctx.world;
  let cur = z0;
  const ds = doors.map(([c, w]) => [c - w / 2, c + w / 2]).sort((a, b) => a[0] - b[0]);
  for (const [a, b] of ds) {
    if (a > cur) W.addBox(x, 0, (cur + a) / 2, t, h, a - cur, material, { uv: 0.5 });
    W.addBox(x, 2.4, (a + b) / 2, t, h - 2.4, b - a, material, { uv: 0.5 });
    saloonDoors(W, (a + b) / 2, x, b - a, 'z');
    cur = b;
  }
  if (z1 > cur) W.addBox(x, 0, (cur + z1) / 2, t, h, z1 - cur, material, { uv: 0.5 });
}
function flicker(ctx, light, base) {
  const seed = Math.random() * 10;
  ctx.world.animated.push((t) => (light.intensity = base * (0.85 + Math.sin(t * 9 + seed) * 0.06 + Math.sin(t * 23 + seed * 2) * 0.05 + (Math.random() - 0.5) * 0.06)));
}
function fire(ctx, x, z, scale = 1) {
  const W = ctx.world;
  for (let i = 0; i < 4; i++) W.addBox(x + Math.cos(i * 1.6) * 0.3 * scale, 0, z + Math.sin(i * 1.6) * 0.3 * scale, 0.7 * scale, 0.14, 0.14, '#4a2a12', { collide: false, rotY: i * 0.8 });
  const flames = [];
  for (let i = 0; i < 6; i++) {
    const f = box(0.18 * scale, 0.35 * scale, 0.18 * scale, i % 2 ? '#ff9a1f' : '#ffd23b', { emissive: i % 2 ? '#ff6a00' : '#ffb000', ei: 2.5, cast: false });
    f.position.set(x + (Math.random() - 0.5) * 0.35 * scale, 0.25 * scale, z + (Math.random() - 0.5) * 0.35 * scale);
    W.addMesh(f);
    flames.push({ f, s: Math.random() * 10 });
  }
  W.animated.push((t) => {
    for (const { f, s } of flames) {
      const k = 0.7 + Math.abs(Math.sin(t * 8 + s)) * 0.6;
      f.scale.set(1, k, 1);
      f.position.y = 0.12 * scale + 0.18 * scale * k;
    }
  });
  W.addCollider(x - 0.5 * scale, 0, z - 0.5 * scale, x + 0.5 * scale, 0.6, z + 0.5 * scale);
  const l = pointLight(ctx, x, 1.0, z, 0xff8a30, 9, 14, false);
  flicker(ctx, l, 9);
  return l;
}

// ============== MAP 5: Piratenbucht ==============
const bucht = {
  id: 'bucht',
  tint: [1.04, 0.98, 0.92],
  sat: 1.15,
  dust: 0xffd8a0,
  envI: 0.22,
  name: 'Piratenbucht',
  sub: 'Grotte · Schiff · Taverne',
  desc: 'Riesige Höhle mit gestrandetem Piratenschiff, Taverne, Lagerfeuer und Schatzkammer. Kapitänin Blutbart wacht über das Gold.',
  color: '#1d6a8a',
  music: 'shanty',
  musicFile: 'audio/bucht.mp3',
  fog: [0x0a1218, 18, 52],
  hemi: [0xffc890, 0x1a2a30, 0.6],
  sun: [0xffd0a0, 0.35],
  gravity: 16,
  player: [-4, 14.5, 0],
  build(ctx) {
    const W = ctx.world;
    const sand = mat('#ffffff', { map: Tex.sand() });
    const rock = mat('#ffffff', { map: Tex.rock('#5a5550') });
    const rockD = mat('#ffffff', { map: Tex.rock('#3e3a36') });
    const plank = mat('#ffffff', { map: Tex.planks('#5a3a22', 'shipP') });
    const plankL = mat('#ffffff', { map: Tex.planks('#7a5232', 'dockP') });
    room(ctx, 44, 34, 7, { floor: sand, wallLow: rockD, wallHigh: rock, ceil: rockD, lowH: 2, floorUV: 0.4, wallUV: 0.35 });
    // stalactites
    for (let i = 0; i < 40; i++) {
      const h = rand(0.4, 1.8), s = rand(0.25, 0.7);
      W.addBox(rand(-21, 21), 7 - h, rand(-16, 16), s, h, s, rock, { collide: false, uv: 0.5 });
    }
    // rock pillars & boulders
    for (const [x, z, w, h, d] of [[-6, -9, 1.6, 7, 1.4], [1.5, -14, 2, 7, 1.8], [-11, 3, 1.4, 7, 1.6], [3, 9, 1.2, 2.2, 1.0], [-17, 1, 2.2, 1.6, 1.8], [11.5, 6, 1.4, 1.2, 1.2], [-3, -15.5, 3, 2.5, 1.4]])
      W.addBox(x, 0, z, w, h, d, rock, { uv: 0.5 });
    // ---- lagoon (east) ----
    const water = mat('#ffffff', { map: Tex.water(), emissive: '#0a3a5a', ei: 0.35, rough: 0.15 });
    const wm = W.addBox(17.5, -0.25, 0, 9, 0.3, 34, water, { collide: false, uv: 0.25, cast: false, dynamic: true });
    W.animated.push((t) => {
      water.map.offset.set(t * 0.02, Math.sin(t * 0.3) * 0.05);
      wm.position.y = -0.12 + Math.sin(t * 0.8) * 0.03;
    });
    W.addCollider(13, -1, -17, 22, 4, 17); // can't walk into the water
    for (let z = -16; z <= 16; z += 2.3) W.addBox(13 + rand(-0.3, 0.3), 0, z + rand(-0.5, 0.5), rand(0.6, 1.2), rand(0.3, 0.8), rand(0.6, 1.2), rock, { uv: 0.5 });
    const lagoonLight = pointLight(ctx, 17, 3, -4, 0x3ab8ff, 6, 16, false);
    flicker(ctx, lagoonLight, 6);
    // ---- beached pirate ship ----
    const sx = 8.5, sz = -6;
    W.addBox(sx, 0, sz, 7, 1.5, 16, plank, { uv: 0.5 });
    W.addBox(sx, 0, sz + 9, 4, 1.5, 2, plank, { uv: 0.5 }); // bow
    W.addBox(sx, 0.2, sz, 7.2, 0.12, 16.2, '#d4a017', { collide: false }); // gold trim
    // rails with a gap for the stairs
    const rail = (x, z, w, d) => W.addBox(x, 1.5, z, w, 0.6, d, '#3a2412');
    rail(sx - 3.4, sz - 4.5, 0.2, 7);
    rail(sx - 3.4, sz + 5, 0.2, 6);
    rail(sx + 3.4, sz, 0.2, 16);
    // stairs up the west side
    [[4.6, 1.125], [3.8, 0.75], [3.0, 0.375]].forEach(([x, h]) => W.addBox(x, 0, sz, 0.8, h, 2, plankL, { uv: 0.5 }));
    // masts + sails
    for (const mz of [sz - 3, sz + 4]) {
      W.addBox(sx, 1.5, mz, 0.35, 5.4, 0.35, '#4a2f1a');
      W.addBox(sx, 4.2, mz, 5, 0.15, 0.15, '#4a2f1a', { collide: false });
      W.addBox(sx, 2.6, mz + 0.15, 4.6, 2.6, 0.06, '#efe6d0', { collide: false });
      W.addBox(sx, 3.4, mz + 0.22, 1.2, 1.0, 0.07, '#111111', { collide: false }); // jolly roger
      W.addBox(sx, 3.55, mz + 0.26, 0.5, 0.4, 0.02, '#ffffff', { collide: false });
    }
    // captain's cabin at the stern
    W.addBox(sx, 1.5, sz - 6.5, 6.4, 2.2, 3, plank, { uv: 0.5 });
    W.addBox(sx, 1.5, sz - 4.98, 1.0, 1.8, 0.05, '#2a1a0a', { collide: false });
    pointLight(ctx, sx + 1.2, 3.3, sz - 4.7, 0xffb060, 5, 10);
    // cannons
    for (const cz of [sz - 2, sz + 1, sz + 4]) {
      for (const side of [-1, 1]) {
        W.addBox(sx + side * 2.6, 1.5, cz, 0.9, 0.35, 0.45, '#5a3a22');
        W.addBox(sx + side * 3.1, 1.75, cz, 1.0, 0.24, 0.24, '#1c1c1c', { metal: 0.6 });
        (W.cannons || (W.cannons = [])).push({ pos: new THREE.Vector3(sx + side * 3.1, 1.87, cz), dir: new THREE.Vector3(side, 0.08, 0).normalize() });
        ctx.items.spawn('kanonenkugel', sx + side * 1.7, 1.5, cz + 0.4);
      }
    }
    for (let i = 0; i < 4; i++) ctx.items.spawn(pick(['flasche', 'flasche', 'saebel', 'ruder']), sx + rand(-2, 2), 1.5, sz + rand(-3, 6), { color: '#6b3d12' });
    // ---- tavern hut (north-west) ----
    const hutM = mat('#ffffff', { map: Tex.planks('#6b4a2e', 'hut') });
    wallX(ctx, -22, -8, -5, 3.2, hutM, [[-15, 2.2]]);
    wallZ(ctx, -17, -5, -8, 3.2, hutM, [[-11, 2.2]]);
    W.addBox(-15, 3.2, -11, 14.6, 0.25, 12.6, '#3a2412', { collide: false }); // roof
    W.addBox(-16, 0, -15.6, 8, 1.05, 0.8, '#4a2c17');
    W.addBox(-16, 1.05, -15.6, 8.2, 0.08, 1.0, '#7a4b2a', { collide: false });
    for (let i = 0; i < 6; i++) ctx.items.spawn(pick(['flasche', 'krug', 'krug']), -19.5 + i * 1.3, 1.13, -15.6, { upright: true, color: '#6b3d12' });
    for (const [x, z] of [[-19, -9], [-13, -8], [-11, -13.5]]) {
      const h = table(ctx, x, z, 1.3, 1.0);
      scatterOnTable(ctx, x, z, 1.3, 1.0, h, ['flasche', 'krug', 'fisch'], 3);
      ctx.items.spawn('hocker', x - 0.95, 0, z, { upright: true });
      ctx.items.spawn('hocker', x + 0.95, 0, z, { upright: true });
    }
    for (let i = 0; i < 3; i++) ctx.items.spawn('fass', -21 + i * 0.65, 0, -6, { upright: true });
    pointLight(ctx, -15, 2.7, -11, 0xffa040, 7, 11);
    // ---- campfire ----
    fire(ctx, -2, 3, 1.2);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      W.addBox(-2 + Math.cos(a) * 2.4, 0, 3 + Math.sin(a) * 2.4, 1.3, 0.4, 0.35, '#5a361d', { rotY: a + Math.PI / 2 });
    }
    // roast spit
    W.addBox(-2, 1.0, 3, 0.05, 0.05, 1.8, '#333', { collide: false });
    W.addBox(-2, 0.95, 3, 0.4, 0.3, 0.7, '#c87a4a', { collide: false });
    // ---- treasure cove (south-west) ----
    for (let i = 0; i < 9; i++) W.addBox(-18 + rand(-3, 3), 0, 12 + rand(-3, 3), rand(0.6, 1.4), rand(0.15, 0.5), rand(0.6, 1.4), '#ffcf33', { emissive: '#a07000', ei: 0.6, metal: 1, rough: 0.3 });
    for (let i = 0; i < 4; i++) ctx.items.spawn('goldtruhe', -19 + i * 1.6, 0, 8.5 + (i % 2) * 1.2, { upright: true });
    const gl = pointLight(ctx, -18, 1.5, 12, 0xffcf33, 6, 9, false);
    flicker(ctx, gl, 6);
    // skeleton sitting against the wall
    W.addBox(-21.4, 0, 15, 0.3, 0.6, 0.4, '#efe6d0', { collide: false });
    W.addBox(-21.4, 0.6, 15, 0.26, 0.26, 0.26, '#efe6d0', { collide: false });
    // ---- dock (south-east) ----
    W.addBox(9.5, 0, 11, 7, 0.3, 6, plankL, { uv: 0.5 });
    for (const [x, z] of [[6.2, 8.2], [12.8, 8.2], [6.2, 13.8], [12.8, 13.8]]) W.addBox(x, 0, z, 0.3, 1.4, 0.3, '#3a2412');
    W.addBox(14.8, -0.1, 11, 1.6, 0.6, 3.6, '#6b4226', { collide: false }); // rowboat
    for (let i = 0; i < 3; i++) ctx.items.spawn('ruder', 8 + i, 0.3, 12.5);
    ctx.items.spawn('papagei', 11, 0.3, 9.5);
    ctx.items.spawn('papagei', -16, 1.13, -15.4);
    for (let i = 0; i < 3; i++) ctx.items.spawn('fisch', 10 + rand(-1, 1), 0.3, 10 + rand(-1, 1));
    ctx.items.spawn('thunfisch', 12, 0.3, 13);
    pointLight(ctx, 9.5, 3, 11, 0xffb060, 5, 10);
    // torches on walls
    for (const [x, z] of [[-21.6, -2], [0, 16.6], [-8, 16.6]]) {
      W.addBox(x, 2.2, z, 0.12, 0.5, 0.12, '#3a2412', { collide: false });
      const fl = box(0.16, 0.22, 0.16, '#ffb000', { emissive: '#ff7a00', ei: 3, cast: false });
      fl.position.set(x, 2.85, z);
      W.addMesh(fl);
    }
    const tl = pointLight(ctx, -6, 3, 15.5, 0xff8a30, 5, 10, false);
    flicker(ctx, tl, 5);
    ctx.items.spawn('gummihuhn', -21, 0, 16);
    for (let i = 0; i < 4; i++) ctx.items.spawn(pick(['saebel', 'flasche', 'kanonenkugel', 'stuhlbein']), rand(-10, 4), 0, rand(-2, 12), { color: '#6b3d12' });

    // ---- NPCs ----
    const pirate = (o = {}) => ({ skin: pick(SKINS), hair: pick(HAIRS), shirt: pick(['#ffffff', '#efe6d0', '#8a1a1a', '#2a3a5a']), stripe: chance(0.4) ? pick(['#8a1a1a', '#1f2a44']) : null, pants: pick(['#2a2a2a', '#4a3a2a', '#1f2a44']), hat: pick(['bandana', 'bandana', 'tricorn', 'none']), hatColor: pick(['#8a1a1a', '#1a1a1a', '#2a5d8f', '#5a3a1a']), beard: pick(['none', 'full', 'long', 'goatee', 'mustache']), glasses: chance(0.3) ? 'eyepatch' : 'none', sleeves: pick(['long', 'short', 'none']), outfit: pick([['belt'], ['vest', 'belt'], ['belt']]), vestColor: '#3a2412', hairStyle: pick(['short', 'long', 'bald', 'ponytail', 'braids']), build: pick(['normal', 'normal', 'buff', 'fat', 'thin']), ...o });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, faction: 'pirat', ...o });
    // tavern
    add(-16, -16.6, pirate({ outfit: ['apron'], hat: 'none' }), { name: 'Wirt Einauge', idle: 'bartend', span: 3, temper: 'neutral', weapon: 'flasche' });
    add(-19, -10.2, pirate(), { idle: 'drink', yaw: 0, temper: 'normal', weapon: 'krug' });
    add(-13, -9.2, pirate(), { idle: 'talk', yaw: 0, temper: 'aggro' });
    add(-12, -6.8, pirate(), { idle: 'drink', yaw: Math.PI, temper: 'normal', weapon: 'krug' });
    add(-11, -12.2, pirate(), { idle: 'talk', yaw: Math.PI, temper: 'aggro' });
    add(-17, -14.2, pirate({ build: 'fat' }), { idle: 'lean', yaw: Math.PI, temper: 'normal' });
    // ship deck
    add(7.5, -7.5, pirate(), { y: 1.5, idle: 'talk', yaw: 0.5, temper: 'aggro', weapon: 'saebel' });
    add(9.6, -6.5, pirate(), { y: 1.5, idle: 'talk', yaw: -2.5, temper: 'normal' });
    add(10.5, -1, pirate({ build: 'buff' }), { y: 1.5, idle: 'lean', yaw: Math.PI / 2, temper: 'aggro', hp: 90 });
    add(7, 1.5, pirate(), { y: 1.5, idle: 'music', yaw: Math.PI, temper: 'neutral', weapon: 'gitarre' });
    add(8.5, -10.5, pirate(), { y: 1.5, idle: 'wander', temper: 'normal' });
    add(9.5, 3, pirate({ hat: 'tricorn' }), { y: 1.5, idle: 'drink', yaw: 0, temper: 'aggro', weapon: 'flasche' });
    // campfire
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      add(-2 + Math.cos(a) * 1.75, 3 + Math.sin(a) * 1.75, pirate(), { idle: i % 2 ? 'drink' : 'talk', yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), temper: pick(['normal', 'aggro', 'normal']), weapon: i % 3 === 0 ? 'krug' : null });
    }
    // dock
    add(8, 10, pirate({ shirt: '#e8c020', hat: 'cap', hatColor: '#e8c020' }), { idle: 'talk', yaw: 0.4, temper: 'normal', faction: 'fischer' });
    add(10.8, 12.4, pirate(), { idle: 'lean', yaw: -2.4, temper: 'coward', faction: 'fischer' });
    add(12, 9, pirate({ build: 'thin', hat: 'none' }), { name: 'Schiffsjunge', idle: 'wander', temper: 'coward', hp: 40 });
    // treasure guards
    add(-15, 10, pirate({ build: 'buff' }), { idle: 'lean', yaw: 1, temper: 'aggro', hp: 100, dmg: 12, weapon: 'saebel' });
    add(-15.5, 14, pirate({ build: 'buff' }), { idle: 'talk', yaw: 2, temper: 'aggro', hp: 100, dmg: 12 });
    add(-12.5, 12.5, pirate(), { idle: 'talk', yaw: -2, temper: 'aggro', weapon: 'ruder' });
    // wanderers
    add(2, 6, pirate(), { idle: 'wander', temper: 'normal' });
    add(-7, -2, pirate(), { idle: 'wander', temper: 'aggro' });
    add(4, -4, pirate(), { idle: 'wander', temper: 'normal' });
    add(-4, 11, pirate({ build: 'thin' }), { idle: 'wander', temper: 'coward', hp: 45 });
    // boss
    add(-18.5, 13.5, { skin: '#e0ac7e', hair: '#8a1a1a', hairStyle: 'long', shirt: '#efe6d0', pants: '#1a1a1a', outfit: ['jacket', 'belt'], jacketColor: '#6a0a0a', hat: 'tricorn', hatColor: '#1a1a1a', glasses: 'eyepatch', build: 'buff', scale: 1.32, sleeves: 'long' }, { name: 'Kapitänin Blutbart', boss: true, idle: 'lean', temper: 'aggro', hp: 380, dmg: 18, speed: 3.4, skill: 0.5, weapon: 'saebel', yaw: 0.8, voice: 1.2 });
  },
};

// ============== MAP 6: Kartell-Bar ==============
const cantina = {
  id: 'cantina',
  tint: [1.07, 0.98, 0.88],
  sat: 1.2,
  dust: 0xffe0a0,
  name: 'Cantina El Toro Loco',
  sub: 'Kartell-Bar · Büro · Küche · Lager',
  desc: 'Mariachis, Kartell-Schläger, eine Küche voller Macheten und das Büro von El Jefe mit seinem goldenen Schläger.',
  color: '#c2571f',
  music: 'mariachi',
  musicFile: 'audio/cantina.mp3',
  fog: [0x1a0e06, 18, 46],
  hemi: [0xffd8a0, 0x4a2a10, 0.8],
  sun: [0xffe0b0, 0.55],
  gravity: 16,
  player: [-10, 4.2, 0],
  build(ctx) {
    const W = ctx.world;
    const tiles = mat('#ffffff', { map: Tex.terracotta(), rough: 0.42 });
    const adobe = mat('#ffffff', { map: Tex.adobe('#d9925a') });
    const adobeD = mat('#ffffff', { map: Tex.adobe('#a8603a') });
    const beam = mat('#ffffff', { map: Tex.planks('#4a2c17', 'beam') });
    room(ctx, 40, 30, 4.5, { floor: tiles, wallLow: adobeD, wallHigh: adobe, ceil: beam, lowH: 1.1, floorUV: 0.6, wallUV: 0.5 });
    for (let x = -18; x <= 18; x += 3) W.addBox(x, 4.2, 0, 0.3, 0.3, 30, '#3a2412', { collide: false, cast: false });
    // interior walls
    wallZ(ctx, -15, 6, 6, 4.5, adobe, [[-9, 2.2], [2, 2.2]]);
    wallX(ctx, -20, 20, 6, 4.5, adobe, [[-12, 2.4], [0, 2.4], [13, 2.4]]);
    wallX(ctx, 6, 20, -2, 4.5, adobe, [[13, 2.2]]);
    // ---- main cantina ----
    W.addBox(-10, 0, -13.6, 14, 1.05, 0.8, '#5a2a12');
    W.addBox(-10, 1.05, -13.6, 14.2, 0.08, 1.0, '#c8955a', { collide: false });
    W.addBox(-10, 0, -14.75, 12, 1.0, 0.45, '#3a2412');
    for (const y of [1.6, 2.3]) {
      W.addBox(-10, y, -14.75, 12, 0.06, 0.45, '#3a2412');
      for (let i = 0; i < 10; i++) ctx.items.spawn(pick(['tequila', 'flasche']), -15 + i * 1.1, y + 0.06, -14.75, { upright: true, color: '#2f7d32' });
    }
    for (let i = 0; i < 6; i++) ctx.items.spawn(pick(['tequila', 'krug']), -16 + i * 2.2, 1.13, -13.6, { upright: true });
    for (let x = -16; x <= -4; x += 2) ctx.items.spawn('hocker', x, 0, -12.7, { upright: true, color: '#d62828' });
    const tbl = [[-14, -7], [-9, -8], [-4, -7], [-13, -2], [-7, -3], [-2, -1], [1.5, -8]];
    for (const [x, z] of tbl) {
      const h = table(ctx, x, z, 1.2, 1.2, 0.78, '#8a5a32', '#3a2412');
      scatterOnTable(ctx, x, z, 1.2, 1.2, h, ['tequila', 'krug', 'pizza'], 3);
      ctx.items.spawn('stuhl', x - 0.95, 0, z, { upright: true, rotY: Math.PI / 2, color: '#a8603a' });
      ctx.items.spawn('stuhl', x + 0.95, 0, z, { upright: true, rotY: -Math.PI / 2, color: '#a8603a' });
    }
    // mariachi stage
    W.addBox(-18, 0, 0, 4, 0.4, 8, mat('#ffffff', { map: Tex.planks('#7a4b2a', 'stg') }), { uv: 0.5 });
    W.addBox(-19.9, 0.4, 0, 0.1, 3, 6, '#d62828', { collide: false, emissive: '#3a0000', ei: 0.3 });
    // neon sign
    const sc = document.createElement('canvas');
    sc.width = 256;
    sc.height = 64;
    const sg = sc.getContext('2d');
    sg.fillStyle = '#100800';
    sg.fillRect(0, 0, 256, 64);
    sg.font = '900 40px Impact, sans-serif';
    sg.textAlign = 'center';
    sg.shadowColor = '#ff7a1f';
    sg.shadowBlur = 14;
    sg.fillStyle = '#ffb04a';
    sg.fillText('EL TORO LOCO', 128, 46);
    const stx = new THREE.CanvasTexture(sc);
    stx.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.25), new THREE.MeshBasicMaterial({ map: stx }));
    sm.position.set(-10, 3.4, -14.95);
    W.addMesh(sm);
    // piñatas hanging from the beams
    const pcols = ['#ff3b6b', '#ffd23b', '#3bd1ff', '#7dff3b'];
    for (const [x, z] of [[-12, -5], [-6, -5], [-2, -10], [-15, 0]]) {
      W.addBox(x, 3.4, z, 0.02, 0.9, 0.02, '#ddd', { collide: false });
      for (let i = 0; i < 3; i++) W.addBox(x, 2.7 + i * 0.12, z, 0.5, 0.12, 0.3, pcols[(i + Math.abs(x)) % 4], { collide: false });
    }
    // jukebox
    W.addBox(4.5, 0, -14.3, 1.2, 1.8, 0.8, '#7a1a1a');
    W.addBox(4.5, 1.0, -13.89, 0.9, 0.6, 0.02, '#ffd23b', { collide: false, emissive: '#ff9a1f', ei: 1.5 });
    ctx.items.spawn('kaktus', -19.3, 0, -14.3, { upright: true });
    ctx.items.spawn('kaktus', 5.2, 0, 5.2, { upright: true });
    ctx.items.spawn('kaktus', -19.3, 0, 5.2, { upright: true });
    ctx.items.spawn('pinata', -5, 0, 2);
    ctx.items.spawn('sombrero', -16.5, 0.4, 3);
    pointLight(ctx, -12, 3.6, -9, 0xffb060, 8, 14);
    pointLight(ctx, -4, 3.6, -3, 0xffb060, 8, 14);
    pointLight(ctx, -18, 3.4, 0, 0xff6a3a, 5, 8);
    // ---- El Jefe's office ----
    W.addBox(13, 0, -11.5, 6, 0.02, 4, '#7a0a0a', { collide: false }); // carpet
    W.addBox(13, 0, -10, 2.6, 0.82, 1.1, '#3a1a0a');
    for (let i = 0; i < 4; i++) W.addBox(12.2 + i * 0.5, 0.82, -10 + rand(-0.2, 0.2), 0.3, 0.15, 0.18, '#2f7d32', { collide: false });
    W.addBox(18.8, 0, -14, 1.4, 1.6, 1.2, '#5d6670', { metal: 0.6 }); // safe
    W.addBox(18.8, 0.7, -13.39, 0.3, 0.3, 0.02, '#d4a017', { collide: false, metal: 1 });
    W.addBox(7.5, 0, -14, 1.2, 0.9, 1.2, '#3a2412');
    W.addBox(7.5, 0.9, -14, 0.8, 0.5, 0.4, '#ffcf33', { emissive: '#7a5a00', ei: 0.5, metal: 1, rough: 0.3 }); // golden bull
    W.addBox(7.5, 1.25, -14, 0.3, 0.3, 0.3, '#ffcf33', { emissive: '#7a5a00', ei: 0.5, metal: 1, rough: 0.3 });
    ctx.items.spawn('goldtruhe', 17, 0, -7, { upright: true });
    pointLight(ctx, 13, 3.6, -9, 0xffe0a0, 7, 11);
    // ---- kitchen ----
    W.addBox(18.8, 0, 2, 1.2, 0.95, 7, '#8a95a0');
    for (let i = 0; i < 4; i++) W.addBox(18.8, 0.95, -0.5 + i * 1.6, 0.6, 0.03, 0.6, '#ff3b1f', { collide: false, emissive: '#ff2000', ei: 1.4 });
    W.addBox(12, 0, 2, 3.2, 0.9, 1.4, '#c9d1d9');
    for (let i = 0; i < 4; i++) ctx.items.spawn(pick(['machete', 'pfanne', 'machete', 'tequila']), 11 + i * 0.7, 0.9, 2 + rand(-0.3, 0.3));
    for (let i = 0; i < 5; i++) W.addBox(7 + (i % 3) * 0.7, 0, -1 + Math.floor(i / 3) * 0.7, 0.6, 0.5, 0.6, '#b81a1a');
    pointLight(ctx, 13, 3.6, 2, 0xfff0d0, 6, 10);
    // ---- storage / garage ----
    for (const [x, z, h] of [[-18, 13, 2.4], [-16.8, 13, 1.6], [-18, 10.6, 1.2], [-6, 13.5, 1.6], [-4.8, 13.5, 2.4], [3, 9, 1.2], [17.5, 13.5, 2.4], [16.3, 13.5, 1.2]]) W.addBox(x, 0, z, 1.1, h, 1.1, mat('#ffffff', { map: Tex.planks('#a87a48', 'crate') }), { uv: 0.6 });
    // pickup truck
    W.addBox(10, 0.5, 11, 2.2, 1.0, 5, '#2a5d8f');
    W.addBox(10, 1.5, 9.8, 2.1, 0.9, 1.8, '#2a5d8f');
    W.addBox(10, 1.6, 8.85, 1.9, 0.6, 0.05, '#9fd8ff', { collide: false, transparent: true, opacity: 0.6 });
    for (const [dx, dz] of [[-1.1, -1.6], [1.1, -1.6], [-1.1, 1.6], [1.1, 1.6]]) W.addBox(10 + dx, 0, 11 + dz, 0.3, 0.7, 0.7, '#111', { collide: false });
    for (let i = 0; i < 3; i++) ctx.items.spawn('baseball', -10 + i * 0.6, 0, 10);
    ctx.items.spawn('pinata', -2, 0, 10);
    ctx.items.spawn('pinata', 14, 0, 8);
    ctx.items.spawn('sombrero', 0, 0, 13);
    for (let i = 0; i < 3; i++) ctx.items.spawn('fass', 18 + (i % 2) * 0.6, 0, 8 + i * 0.6, { upright: true });
    const pk = table(ctx, -10, 12.5, 1.6, 1.2, 0.78, '#2f7d32', '#3a2412'); // poker table
    scatterOnTable(ctx, -10, 12.5, 1.6, 1.2, pk, ['tequila', 'krug'], 2);
    pointLight(ctx, -10, 3.6, 11, 0xffd890, 6, 11);
    pointLight(ctx, 10, 3.6, 11, 0xd0e0ff, 5, 11);
    ctx.items.spawn('gummihuhn', 18.5, 0.95, 5);

    // ---- NPCs ----
    const thug = (o = {}) => ({ skin: pick(SKINS.slice(1, 5)), hair: '#1c1209', hairStyle: pick(['short', 'bald', 'spiky']), shirt: pick(['#f4f4f4', '#1a1a1a', '#7a1a1a']), sleeves: 'none', pants: pick(['#2a3a5a', '#1a1a1a', '#5a4a3a']), glasses: pick(['sunglasses', 'sunglasses', 'none']), beard: pick(['mustache', 'goatee', 'mustache', 'none']), outfit: ['chestplate'], accent: '#ffcf33', build: pick(['buff', 'normal', 'buff']), ...o });
    const mariachi = () => ({ skin: pick(SKINS.slice(1, 5)), hair: '#1c1209', shirt: '#1a1a1a', pants: '#1a1a1a', outfit: ['jacket', 'tie'], jacketColor: '#141414', accent: '#d62828', hat: 'sombrero', hatColor: '#1a1a1a', beard: 'mustache', hairStyle: 'short' });
    const local = () => ({ skin: pick(SKINS.slice(1, 6)), hair: pick(HAIRS), hairStyle: pick(['short', 'long', 'ponytail', 'braids']), shirt: pick(['#d62828', '#2f9a4a', '#ffd23b', '#3ad1c2', '#f4f4f4']), stripe: chance(0.3) ? '#ffffff' : null, pants: pick(['#2a3a5a', '#5a4a3a']), hat: pick(['cowboy', 'none', 'sombrero', 'none']), hatColor: pick(['#8a5a2a', '#e8c66a', '#2a2a2a']), beard: pick(['none', 'mustache']), outfit: chance(0.3) ? ['skirt'] : ['belt'] });
    const tourist = () => ({ skin: '#ffdbb5', hair: pick(HAIRS), shirt: pick(['#ff7ab6', '#3ad1c2']), stripe: '#ffffff', pants: '#d9c9a0', hat: 'sombrero', hatColor: '#e8c66a', glasses: 'sunglasses', sleeves: 'short', build: pick(['fat', 'thin']) });
    const cook = () => ({ skin: pick(SKINS), hair: pick(HAIRS), shirt: '#f4f4f4', pants: '#2a2a2a', outfit: ['apron'], hat: 'chef', beard: pick(['mustache', 'none']), build: pick(['fat', 'normal']) });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    add(-10, -14.4, { ...local(), outfit: ['apron', 'vest'], vestColor: '#3a1a0a', hat: 'none' }, { name: 'Barkeeper Paco', idle: 'bartend', span: 5, temper: 'neutral', weapon: 'tequila', faction: 'bar' });
    add(-18.5, -2, mariachi(), { name: 'Mariachi', idle: 'music', y: 0.4, yaw: Math.PI / 2, temper: 'neutral', weapon: 'gitarre', faction: 'mariachi' });
    add(-18.5, 0, mariachi(), { name: 'Mariachi', idle: 'music', y: 0.4, yaw: Math.PI / 2, temper: 'neutral', weapon: 'trompete', faction: 'mariachi' });
    add(-18.5, 2, mariachi(), { name: 'Mariachi', idle: 'music', y: 0.4, yaw: Math.PI / 2, temper: 'normal', weapon: 'gitarre', faction: 'mariachi' });
    // guests
    const seats = [[-14, -5.8], [-9, -6.8], [-4, -5.8], [-13, -0.8], [-7, -1.8], [-2, 0.2], [1.5, -6.8], [-14, -8.2], [-9, -9.2]];
    seats.forEach(([x, z], i) => {
      const t = i % 4 === 3;
      add(x, z, t ? tourist() : local(), { idle: pick(['drink', 'talk']), yaw: z < -6.5 || (z > -6 && z < -1 && i % 2) ? Math.PI : 0, temper: t ? 'coward' : pick(['normal', 'aggro', 'normal']), weapon: chance(0.5) ? pick(['tequila', 'krug']) : null, faction: 'gast', hp: t ? 45 : 60 });
    });
    // dancers in front of the stage
    add(-14.5, 1.5, local(), { idle: 'dance', temper: 'normal', faction: 'gast' });
    add(-14, -1.5, local(), { idle: 'dance', temper: 'coward', faction: 'gast' });
    add(-12.5, 0.5, local(), { idle: 'dance', temper: 'normal', faction: 'gast' });
    // cartel thugs in the bar
    add(-16, -12.6, thug(), { idle: 'lean', yaw: Math.PI, temper: 'aggro', faction: 'kartell', hp: 85, dmg: 12 });
    add(-5, -12.6, thug(), { idle: 'drink', yaw: Math.PI, temper: 'aggro', faction: 'kartell', weapon: 'tequila', hp: 85 });
    add(2.5, -3, thug(), { idle: 'talk', yaw: -Math.PI / 2, temper: 'aggro', faction: 'kartell', hp: 85, weapon: 'baseball' });
    add(1, -4, thug(), { idle: 'talk', yaw: Math.PI / 2, temper: 'aggro', faction: 'kartell', hp: 85 });
    add(5, -9, thug({ build: 'buff' }), { name: 'Türsteher', idle: 'lean', yaw: -Math.PI / 2, temper: 'aggro', faction: 'kartell', hp: 110, dmg: 13, skill: 0.5 });
    // office
    add(9, -6, thug({ shirt: '#1a1a1a', sleeves: 'long', outfit: ['jacket', 'tie'], jacketColor: '#141414', accent: '#d62828' }), { name: 'Leibwächter', idle: 'lean', yaw: Math.PI, temper: 'aggro', faction: 'jefe', hp: 120, dmg: 14, skill: 0.55 });
    add(17, -11, thug({ shirt: '#1a1a1a', sleeves: 'long', outfit: ['jacket', 'tie'], jacketColor: '#141414', accent: '#d62828' }), { name: 'Leibwächter', idle: 'lean', yaw: -Math.PI / 2, temper: 'aggro', faction: 'jefe', hp: 120, dmg: 14, skill: 0.55 });
    add(10, -12, local(), { name: 'Buchhalter', idle: 'talk', yaw: Math.PI / 2, temper: 'coward', faction: 'jefe', hp: 40 });
    // kitchen
    add(17.6, 0.5, cook(), { name: 'Koch', idle: 'bartend', spanAxis: 'z', span: 2.5, temper: 'normal', faction: 'kueche', weapon: 'pfanne' });
    add(12, 0.9, cook(), { name: 'Koch', idle: 'play', yaw: 0, temper: 'aggro', faction: 'kueche', weapon: 'machete' });
    add(10, 4.5, cook(), { name: 'Küchenhilfe', idle: 'wander', temper: 'coward', faction: 'kueche', hp: 45 });
    // storage
    add(-11.3, 12.5, thug(), { idle: 'talk', yaw: Math.PI / 2, temper: 'aggro', faction: 'kartell' });
    add(-8.7, 12.5, thug(), { idle: 'talk', yaw: -Math.PI / 2, temper: 'aggro', faction: 'kartell' });
    add(-10, 13.9, thug(), { idle: 'drink', yaw: Math.PI, temper: 'normal', faction: 'kartell', weapon: 'tequila' });
    add(10, 7.5, thug({ shirt: '#2a5d8f' }), { name: 'Mechaniker', idle: 'play', yaw: Math.PI, temper: 'normal', faction: 'kartell' });
    add(2, 12, local(), { idle: 'wander', temper: 'normal', faction: 'gast' });
    add(15, 11, thug(), { idle: 'wander', temper: 'aggro', faction: 'kartell', weapon: 'baseball' });
    // boss
    add(13, -12, { skin: '#c68642', hair: '#1c1209', hairStyle: 'short', shirt: '#f4f4f4', pants: '#f4f4f4', outfit: ['jacket', 'chestplate'], jacketColor: '#efefef', accent: '#ffcf33', hat: 'cowboy', hatColor: '#efefef', beard: 'mustache', glasses: 'sunglasses', build: 'huge', scale: 1.36, sleeves: 'long' }, { name: 'El Jefe', boss: true, idle: 'talk', yaw: Math.PI, temper: 'aggro', hp: 400, dmg: 19, speed: 3.2, skill: 0.5, weapon: 'goldschlaeger', voice: 0.6, faction: 'jefe' });
  },
};


// =====================================================================================
// shared helpers for the dynamic locations
const person = (o = {}) => ({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: pick(['short', 'long', 'spiky', 'ponytail', 'bald', 'afro', 'mohawk']), shirt: pick(['#c0392b', '#2a7fd4', '#2f9a4a', '#f1f1f1', '#222', '#ffd23b', '#8e44ad', '#ff7a3b']), pants: pick(['#2b2b33', '#3b5a8a', '#5a3a1a', '#1a1a1a']), beard: pick(['none', 'none', 'mustache', 'goatee', 'full']), ...o });
function lightsOf(g) {
  // remember the original brightness once, so events can dim and restore
  const C = g.world.custom || (g.world.custom = {});
  if (!C.lights) {
    C.lights = [];
    g.scene.traverse((o) => {
      if (o.isLight && !o.isDirectionalLight) {
        o.userData.baseI = o.intensity;
        C.lights.push(o);
      }
    });
  }
  return C.lights;
}
function anim(ctx, fn) {
  ctx.world.animated.push(fn);
}
function neonSign(ctx, text, x, y, z, w, color, rotY = 0) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#05020a';
  g.fillRect(0, 0, 512, 128);
  g.font = '900 72px Impact, sans-serif';
  g.textAlign = 'center';
  g.shadowColor = color;
  g.shadowBlur = 22;
  g.fillStyle = color;
  g.fillText(text, 256, 92);
  g.fillText(text, 256, 92);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t }));
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  ctx.world.addMesh(m);
  return m;
}

// ============== MAP 7: Nachtclub Neon Panic ==============
const neonclub = {
  id: 'neonclub',
  tint: [1.0, 0.9, 1.12],
  sat: 1.3,
  dust: 0xff8aff,
  name: 'Neon Panic',
  sub: 'Nachtclub · Tanzfläche · DJ-Pult · VIP',
  desc: 'Bass, Nebel, Laser. Beim Bass-Drop bebt die Tanzfläche, und wenn die Party eskaliert, fliegt die Sicherung raus: Prügelei im Stroboskop.',
  color: '#c23bff',
  music: 'synth',
  musicFile: 'audio/disco.mp3',
  fog: [0x0a0414, 14, 40],
  hemi: [0xa88aff, 0x1a0a2a, 0.6],
  sun: [0xc0a0ff, 0.25],
  envI: 0.25,
  gravity: 16,
  player: [0, 9.5, 0],
  build(ctx) {
    const W = ctx.world;
    const floor = mat('#ffffff', { map: Tex.checker('#16121e', '#221a2e', 4, 'clubfloor') });
    const wall = mat('#ffffff', { map: Tex.panel('#1c1428') });
    const wallLow = mat('#ffffff', { map: Tex.panel('#120c1c') });
    room(ctx, 30, 24, 5, { floor, wallLow, wallHigh: wall, ceil: wallLow, lowH: 1.2, floorUV: 0.6, wallUV: 0.6 });
    // neon strips along the walls
    const neonCols = ['#ff2bd6', '#2bf3ff', '#ffe14a'];
    neonCols.forEach((c, i) => {
      for (const z of [-11.85, 11.85]) W.addBox(0, 1.6 + i * 0.9, z, 29, 0.05, 0.04, c, { collide: false, emissive: c, ei: 2, cast: false });
      for (const x of [-14.85, 14.85]) W.addBox(x, 1.6 + i * 0.9, 0, 0.04, 0.05, 23, c, { collide: false, emissive: c, ei: 2, cast: false });
    });
    neonSign(ctx, 'NEON PANIC', 0, 3.9, -11.9, 7, '#ff2bd6');
    // DJ stage
    W.addBox(0, 0, -10.4, 8, 0.45, 3, mat('#ffffff', { map: Tex.panel('#2a2038') }), { uv: 0.5 });
    W.addBox(0, 0.45, -9.6, 3.2, 0.95, 0.9, '#111');
    W.addBox(0, 1.4, -9.6, 3.2, 0.05, 0.9, '#2bf3ff', { collide: false, emissive: '#2bf3ff', ei: 1.2 });
    for (const x of [-1, 1]) W.addBox(x, 1.42, -9.6, 0.6, 0.05, 0.6, '#333', { collide: false });
    for (const x of [-3.4, 3.4]) {
      W.addBox(x, 0.45, -10.6, 1.2, 2.6, 1.0, '#141018');
      for (let i = 0; i < 3; i++) W.addBox(x, 0.9 + i * 0.8, -10.08, 0.7, 0.7, 0.04, '#333', { collide: false });
    }
    // LED wall behind the DJ
    const led = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.4), new THREE.MeshBasicMaterial({ color: 0xff2bd6 }));
    led.position.set(0, 2.6, -11.88);
    W.addMesh(led);
    // dance floor
    const tiles = [];
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 6; j++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.02, 0.96), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        m.position.set(-3.5 + i, 0.01, -5 + j);
        W.addMesh(m);
        tiles.push({ m, i, j });
      }
    const tileCols = [0xff2bd6, 0x2bf3ff, 0xffe14a, 0x7b2bff, 0x2bff8a];
    anim(ctx, (t) => {
      const beat = Math.floor(t * 2.3);
      for (const tl of tiles) tl.m.material.color.setHex(tileCols[(tl.i * 3 + tl.j * 5 + beat) % 5]).multiplyScalar(0.5 + 0.5 * ((beat + tl.i + tl.j) % 2));
      led.material.color.setHSL((t * 0.15) % 1, 1, 0.5);
    });
    // bar on the right
    W.addBox(12.6, 0, 0, 0.9, 1.05, 12, '#1a1424');
    W.addBox(12.6, 1.05, 0, 1.1, 0.06, 12.2, '#2bf3ff', { collide: false, emissive: '#2bf3ff', ei: 0.8 });
    W.addBox(14.6, 0, 0, 0.5, 2.6, 11, '#120c1c');
    for (const y of [1.2, 1.9]) for (let i = 0; i < 9; i++) ctx.items.spawn(pick(['flasche', 'sektglas', 'flasche']), 14.6, y, -4.5 + i * 1.1, { upright: true });
    for (let z = -5; z <= 5; z += 1.6) ctx.items.spawn('hocker', 11.6, 0, z, { upright: true, color: '#2bf3ff' });
    // VIP lounge on the left
    W.addBox(-12, 0, -2, 4.5, 0.3, 8, '#2a0a2a');
    for (const z of [-5, -2, 1]) {
      W.addBox(-13.6, 0.3, z, 1.0, 0.5, 2.2, '#7b2bff');
      W.addBox(-14.1, 0.8, z, 0.3, 0.6, 2.2, '#5a1ab0');
      table(ctx, -12, z, 1.0, 1.4, 0.45, '#111', '#222');
      ctx.items.spawn('sektglas', -12, 0.45, z, { upright: true });
    }
    W.addBox(-9.6, 0.3, -2, 0.08, 1.0, 8, '#ffd23b', { collide: false, emissive: '#ffb000', ei: 0.6 });
    // fog layer that drifts over the floor
    const fogM = new THREE.MeshBasicMaterial({ map: blotchTex(), transparent: true, depthWrite: false, opacity: 0.18, color: 0xc8a0ff, blending: THREE.AdditiveBlending });
    const fogs = [];
    for (let i = 0; i < 10; i++) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), fogM);
      f.rotation.x = -Math.PI / 2;
      f.position.set(rand(-9, 9), 0.25 + i * 0.03, rand(-8, 6));
      f.layers.set(1);
      W.addMesh(f);
      fogs.push({ f, s: rand(0, 10) });
    }
    anim(ctx, (t) => {
      for (const { f, s } of fogs) {
        f.position.x += Math.sin(t * 0.2 + s) * 0.004;
        f.rotation.z = t * 0.05 + s;
      }
    });
    // moving coloured lights over the floor
    const movers = [0xff2bd6, 0x2bf3ff, 0x7b2bff].map((c, i) => pointLight(ctx, i * 3 - 3, 3.6, -2, c, 9, 10, false));
    anim(ctx, (t) => movers.forEach((l, i) => l.position.set(Math.sin(t * (0.9 + i * 0.3) + i * 2) * 4, 3.6, -2 + Math.cos(t * (0.7 + i * 0.2) + i) * 3)));
    pointLight(ctx, 12.6, 3.4, -2, 0x2bf3ff, 6, 10);
    pointLight(ctx, -12, 3.4, -2, 0xff2bd6, 5, 9);
    W.custom = { tiles, led, movers, floorC: new THREE.Vector3(0, 0, -2) };
    // ---- NPCs ----
    const clubber = () => person({ shirt: pick(['#ff2bd6', '#2bf3ff', '#ffe14a', '#111', '#f1f1f1', '#7b2bff']), outfit: chance(0.3) ? ['neon'] : [], accent: pick(['#2bf3ff', '#ff2bd6']), glasses: pick(['none', 'sunglasses', 'none']), hat: pick(['none', 'none', 'cap', 'headband']), hatColor: pick(['#ff2bd6', '#111']) });
    const bouncer = () => person({ shirt: '#111', pants: '#111', build: 'huge', hairStyle: 'bald', glasses: 'sunglasses', beard: pick(['none', 'goatee']) });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    for (let i = 0; i < 9; i++) add(-3 + (i % 3) * 2.5 + rand(-0.4, 0.4), -4.5 + Math.floor(i / 3) * 2 + rand(-0.4, 0.4), clubber(), { idle: 'dance', temper: pick(['normal', 'aggro', 'coward', 'normal']), faction: 'tanz' });
    add(12.6, 3.5, person({ shirt: '#111', outfit: ['vest'], vestColor: '#2bf3ff' }), { name: 'Barkeeperin Jojo', idle: 'bartend', spanAxis: 'z', span: 4, temper: 'neutral', weapon: 'flasche', faction: 'bar' });
    for (const z of [-4, -0.8, 2.4]) add(10.8, z, clubber(), { idle: 'drink', yaw: -Math.PI / 2, temper: pick(['normal', 'aggro']), weapon: chance(0.5) ? 'flasche' : null, faction: 'gast' });
    add(-12.4, -5, clubber(), { idle: 'talk', yaw: Math.PI / 2, temper: 'aggro', faction: 'vip', weapon: 'sektglas' });
    add(-12.4, 1, clubber(), { idle: 'talk', yaw: Math.PI / 2, temper: 'normal', faction: 'vip' });
    add(-8.5, 2.6, bouncer(), { name: 'Türsteher', idle: 'lean', yaw: -Math.PI / 2, temper: 'aggro', faction: 'security', hp: 120, dmg: 14, skill: 0.5 });
    add(6, 10.5, bouncer(), { name: 'Türsteher', idle: 'lean', yaw: Math.PI, temper: 'aggro', faction: 'security', hp: 120, dmg: 14, skill: 0.5 });
    add(-6, 9, clubber(), { idle: 'wander', temper: 'normal', faction: 'gast' });
    add(6, 6, clubber(), { idle: 'talk', temper: 'coward', faction: 'gast' });
    add(0, -9.2, person({ shirt: '#111', hat: 'cap', hatColor: '#ff2bd6', glasses: 'sunglasses', build: 'fat', outfit: ['neon'], accent: '#2bf3ff', beard: 'goatee', scale: 1.32 }), { name: 'DJ Bassbirne', boss: true, idle: 'music', y: 0.45, yaw: 0, temper: 'aggro', hp: 360, dmg: 18, speed: 3.1, skill: 0.45, weapon: 'mikrofon', voice: 0.6, faction: 'dj' });
  },
  onBrawl(g) {
    g.mapFx.outT = g.time + 9;
  },
  update(g, dt) {
    const F = g.mapFx;
    if (g.brawlStarted && !F.dark) {
      F.dropT = (F.dropT ?? 10) - dt;
      if (F.dropT <= 0) {
        F.dropT = 16;
        // bass drop: the whole dance floor jumps
        const c = g.world.custom.floorC;
        g.particles.shockRing?.(c, 5);
        g.particles.text(c.clone().add(new THREE.Vector3(0, 2.5, 0)), 'BASS DROP!', '#ff2bd6', 1.8);
        Audio.play('thud', c, 2.5);
        Audio.play('boing', c, 0.8);
        for (const n of g.npcs) {
          if (n.koed || n.override || n.pos.distanceTo(c) > 5) continue;
          n.vel.y = 4.5;
          n.onGround = false;
          n.knockT = 0.4;
          n.vel.addScaledVector(n.pos.clone().sub(c).setY(0).normalize(), 3);
        }
        for (const p of [g.player, g.remote]) if (p && p.pos.distanceTo(c) < 6) p.trauma = Math.min(1, (p.trauma || 0) + 0.4);
      }
    }
    if (F.outT && !F.dark && g.time > F.outT) {
      F.dark = 1;
      Audio.play('thud', null, 2.2);
      Audio.play('crack', null, 1.4);
      g.hud.banner('STROMAUSFALL!', '#ff3b3b', 2.2);
      g.remote?.game.hud.banner('STROMAUSFALL!', '#ff3b3b', 2.2);
      for (const n of g.npcs) if (!n.koed && chance(0.4)) setTimeout(() => !n.koed && g.bubble(n, pick(['Wer hat das Licht aus?!', 'ICH SEH NIX!', 'Hau einfach irgendwen!', 'Wo ist die Tür?!'])), rand(200, 2500));
    }
  },
  fx(g) {
    const F = g.mapFx, C = g.world.custom;
    if (!C?.tiles) return;
    const lights = lightsOf(g);
    if (!F.dark) return;
    // darkness, broken only by the strobe and a red emergency glow
    const on = Math.floor(g.time * 9) % 3 === 0;
    for (const l of lights) l.intensity = 0;
    if (C.movers[0]) {
      C.movers[0].intensity = on ? 30 : 0;
      C.movers[0].color.setHex(0xffffff);
      C.movers[0].position.set(0, 4, 0);
      C.movers[0].distance = 30;
    }
    if (C.movers[1]) {
      C.movers[1].intensity = 3 + Math.sin(g.time * 3) * 2;
      C.movers[1].color.setHex(0xff2020);
      C.movers[1].position.set(12, 3.5, 8);
    }
    g.scene.traverse((o) => {
      if (o.isHemisphereLight) o.intensity = on ? 1.6 : 0.04;
      else if (o.isAmbientLight) o.intensity = on ? 0.3 : 0.01;
      else if (o.isDirectionalLight) o.intensity = on ? 0.8 : 0.0;
    });
    for (const tl of C.tiles) tl.m.material.color.setHex(on ? 0x666666 : 0x050505);
    C.led.material.color.setHex(on ? 0xffffff : 0x000000);
  },
};

// ============== MAP 8: Luxushochzeit ==============
const hochzeit = {
  id: 'hochzeit',
  tint: [1.05, 1.0, 0.96],
  sat: 1.15,
  dust: 0xfff0d0,
  name: 'Luxushochzeit',
  sub: 'Ballsaal · Torte · Champagnerturm · Band',
  desc: 'Champagner, peinliche Verwandte und eine fünfstöckige Torte. Fliegt die Torte, brennt bald die Deko, und alle rennen um ihr Leben.',
  color: '#e8a0c0',
  music: 'polka',
  musicFile: 'audio/festzelt.mp3',
  fog: [0x2a1a14, 22, 52],
  hemi: [0xfff0dc, 0x6a4a3a, 0.9],
  sun: [0xfff0d8, 0.6],
  envI: 0.4,
  gravity: 16,
  player: [0, 11, 0],
  build(ctx) {
    const W = ctx.world;
    const floor = mat('#ffffff', { map: Tex.planks('#c8955a', 'parkett') });
    const wall = mat('#ffffff', { map: Tex.panel('#f1e6d0') });
    const wallLow = mat('#ffffff', { map: Tex.panel('#c8a87a') });
    room(ctx, 34, 26, 6, { floor, wallLow, wallHigh: wall, ceil: wall, lowH: 1.3, floorUV: 0.5, wallUV: 0.5 });
    for (const x of [-14, -7, 0, 7, 14]) for (const z of [-12.7, 12.7]) W.addBox(x, 0, z, 0.6, 6, 0.4, '#f8f2e6'); // columns
    // head table
    const hh = table(ctx, 0, -10.5, 9, 1.2, 0.78, '#f8f6f0', '#d4a017');
    scatterOnTable(ctx, 0, -10.5, 9, 1.2, hh, ['sektglas', 'sektglas', 'torte'], 6);
    // the cake
    const cake = new THREE.Group();
    cake.position.set(0, 0, -7.6);
    const tiersC = [['#fff8f2', 1.3, 0.45], ['#ffd8e8', 1.0, 0.4], ['#fff8f2', 0.75, 0.38], ['#ffd8e8', 0.5, 0.34], ['#fff8f2', 0.32, 0.3]];
    let y = 0.8;
    cake.add(box(1.6, 0.8, 1.6, '#d4a017').translateY(0.4));
    for (const [c, w, h] of tiersC) {
      cake.add(box(w, h, w, c).translateY(y + h / 2));
      cake.add(box(w + 0.04, 0.05, w + 0.04, '#ff9ac0').translateY(y + h - 0.02));
      y += h;
    }
    cake.add(box(0.1, 0.2, 0.06, '#222').translateY(y + 0.1).translateX(-0.06));
    cake.add(box(0.1, 0.2, 0.06, '#ffffff').translateY(y + 0.1).translateX(0.06));
    W.addMesh(cake);
    W.addCollider(-0.8, 0, -8.4, 0.8, 1.4, -6.8);
    // champagne tower
    const ct = table(ctx, 5, -7.6, 1.6, 1.6, 0.8, '#f8f6f0', '#d4a017');
    for (let lvl = 0; lvl < 4; lvl++) {
      const n = 4 - lvl;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) ctx.items.spawn('sektglas', 5 - (n - 1) * 0.11 + i * 0.22, ct + lvl * 0.2, -7.6 - (n - 1) * 0.11 + j * 0.22, { upright: true });
    }
    // guest tables
    const tbls = [[-11, -3], [-5, -4], [5, -4], [11, -3], [-11, 4], [-5, 5], [5, 5], [11, 4]];
    for (const [x, z] of tbls) {
      const h = table(ctx, x, z, 1.8, 1.8, 0.78, '#f8f6f0', '#d4a017');
      scatterOnTable(ctx, x, z, 1.8, 1.8, h, ['sektglas', 'torte', 'sektglas', 'flasche'], 4);
      W.addBox(x, h, z, 0.2, 0.4, 0.2, '#ff9ac0', { collide: false });
      for (const [dx, dz, ry] of [[-1.3, 0, Math.PI / 2], [1.3, 0, -Math.PI / 2], [0, 1.3, Math.PI], [0, -1.3, 0]]) ctx.items.spawn('stuhl', x + dx, 0, z + dz, { upright: true, rotY: ry, color: '#f8f2e6' });
    }
    // dance floor and band
    W.addBox(0, 0, 1, 7, 0.02, 5, mat('#ffffff', { map: Tex.checker('#f4f4f4', '#202020', 6, 'wedfloor') }), { collide: false, uv: 0.5 });
    W.addBox(-15, 0, 1, 3.5, 0.45, 7, mat('#ffffff', { map: Tex.planks('#7a4b2a', 'wedstage') }), { uv: 0.5 });
    // flower arches (these catch fire later)
    const fireSpots = [];
    const arch = (x, z, ry) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      const fl = ['#ff9ac0', '#ffffff', '#ff5a8a', '#f8f2e6'];
      for (let i = 0; i < 9; i++) {
        const a = (i / 8) * Math.PI;
        g.add(box(0.35, 0.35, 0.35, fl[i % 4]).translateX(Math.cos(a) * 1.5).translateY(Math.sin(a) * 2.2 + 0.2));
        g.add(box(0.2, 0.2, 0.2, '#3a8a3a').translateX(Math.cos(a) * 1.5 + 0.1).translateY(Math.sin(a) * 2.2 + 0.05));
      }
      W.addMesh(g);
      fireSpots.push(new THREE.Vector3(x, 0, z));
    };
    arch(0, 11.8, 0);
    arch(-15, -4, Math.PI / 2);
    arch(0, -12.4, 0);
    for (const [x, z] of tbls) fireSpots.push(new THREE.Vector3(x, 0, z));
    pointLight(ctx, -8, 5, 0, 0xffe0b0, 7, 16);
    pointLight(ctx, 8, 5, 0, 0xffe0b0, 7, 16);
    pointLight(ctx, 0, 5, -9, 0xfff0d0, 6, 12);
    W.custom = { cake, cakeAlive: true, fireSpots, flames: [] };
    // ---- NPCs ----
    const guest = (o = {}) => person({ shirt: pick(['#f1f1f1', '#222', '#1a2a5a', '#5a1a2a']), outfit: chance(0.6) ? ['jacket', 'tie'] : ['skirt'], jacketColor: pick(['#141414', '#2a2a3a', '#4a2a4a']), accent: pick(['#d62828', '#d4a017', '#2a7fd4']), pants: pick(['#141414', '#2a2a3a']), ...o });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    add(-1.2, -11.2, guest({ shirt: '#f1f1f1', outfit: ['jacket', 'tie'], jacketColor: '#111', hairStyle: 'short' }), { name: 'Bräutigam Kevin', idle: 'talk', yaw: 0, temper: 'normal', faction: 'paar', hp: 70 });
    add(1.2, -11.2, guest({ shirt: '#ffffff', outfit: ['dirndl'], pants: '#ffffff', apronColor: '#ffe8f0', hairStyle: 'long', hair: '#e8c66a', beard: 'none' }), { name: 'Braut Chantal', idle: 'talk', yaw: 0, temper: 'normal', faction: 'paar', hp: 70 });
    tbls.forEach(([x, z], i) => {
      add(x - 1.3, z, guest(), { idle: pick(['drink', 'talk']), yaw: Math.PI / 2, temper: pick(['normal', 'coward', 'aggro', 'normal']), weapon: chance(0.4) ? 'sektglas' : null, faction: i < 4 ? 'braut' : 'braeutigam' });
      if (i % 2 === 0) add(x + 1.3, z, guest(), { idle: 'talk', yaw: -Math.PI / 2, temper: pick(['normal', 'aggro']), faction: i < 4 ? 'braut' : 'braeutigam' });
    });
    for (let i = 0; i < 4; i++) add(-2 + i * 1.3, 1 + (i % 2), guest(), { idle: 'dance', temper: pick(['normal', 'coward']), faction: 'tanz' });
    add(-15.5, -1, guest({ outfit: ['vest'], vestColor: '#d4a017' }), { name: 'Bandleader', idle: 'music', y: 0.45, yaw: Math.PI / 2, temper: 'neutral', weapon: 'gitarre', faction: 'band' });
    add(-15.5, 1, guest({ outfit: ['vest'], vestColor: '#d4a017' }), { name: 'Trompeter', idle: 'music', y: 0.45, yaw: Math.PI / 2, temper: 'neutral', weapon: 'trompete', faction: 'band' });
    add(-15.5, 3, guest({ outfit: ['vest'], vestColor: '#d4a017', build: 'fat' }), { name: 'Tubist', idle: 'music', y: 0.45, yaw: Math.PI / 2, temper: 'normal', weapon: 'tuba', faction: 'band' });
    add(8, 9, guest({ hairStyle: 'bald', beard: 'full', build: 'fat' }), { name: 'Onkel Horst', idle: 'drink', temper: 'aggro', weapon: 'flasche', faction: 'braut', hp: 90 });
    add(-8, 9, person({ shirt: '#f1f1f1', outfit: ['vest', 'tie'], vestColor: '#111', accent: '#111' }), { name: 'Kellner', idle: 'wander', temper: 'coward', faction: 'personal', weapon: 'tablett' });
    add(3, -12, guest({ skin: '#f1c9a5', hair: '#d8d8d8', hairStyle: 'long', shirt: '#8e44ad', outfit: ['dirndl'], pants: '#8e44ad', apronColor: '#d4a0ff', hat: 'feather', hatColor: '#8e44ad', glasses: 'glasses', beard: 'none', build: 'fat', scale: 1.3 }), { name: 'Brautmutter Gertrud', boss: true, idle: 'talk', yaw: 0, temper: 'aggro', hp: 380, dmg: 18, speed: 3.0, skill: 0.5, weapon: 'tablett', voice: 1.25, faction: 'braut' });
  },
  update(g, dt) {
    const C = g.world.custom, F = g.mapFx;
    if (!C?.cake) return;
    // the cake goes when anything flies into it (or eventually someone stumbles in)
    if (C.cakeAlive) {
      const cp = C.cake.position;
      let hit = null;
      for (const it of g.items.list) if (it.flying && Math.hypot(it.pos.x - cp.x, it.pos.z - cp.z) < 0.95 && it.pos.y < 2.6) hit = it.thrownBy;
      for (const n of g.npcs) if (!hit && Math.hypot(n.vel.x, n.vel.z) > 4 && Math.hypot(n.pos.x - cp.x, n.pos.z - cp.z) < 1.1) hit = n.lastHitBy || n;
      if (!hit && g.brawlStarted && (F.cakeT ??= g.time + 30) < g.time) hit = g.npcs.find((n) => !n.koed) || null;
      if (hit) destroyCake(g, C, F, hit);
    }
    if (F.fireAt && g.time > F.fireAt && !F.burning) {
      F.burning = 1;
      F.fires = [0];
      g.hud.banner('FEUER! DIE DEKO BRENNT!', '#ff7a1f', 2.2);
      g.remote?.game.hud.banner('FEUER! DIE DEKO BRENNT!', '#ff7a1f', 2.2);
      Audio.play('roar', null, 0.7);
      for (const n of g.npcs) {
        if (n.koed || n.boss) continue;
        n.temper = 'coward';
        n.setState?.('flee');
        n.fleeFrom = g.player;
        if (chance(0.35)) setTimeout(() => !n.koed && g.bubble(n, pick(['FEUER!!', 'RETTE SICH, WER KANN!', 'MEIN KLEID!', 'Die Versicherung zahlt das nicht!', 'Ich wusste, dass das passiert!'])), rand(100, 2000));
      }
    }
    if (F.burning) {
      // fire spreads from decoration to decoration
      F.spreadT = (F.spreadT ?? 4) - dt;
      if (F.spreadT <= 0 && F.fires.length < C.fireSpots.length) {
        F.spreadT = 3.5;
        F.fires = [...F.fires, F.fires.length];
        Audio.play('roar', C.fireSpots[F.fires.length - 1], 0.5);
      }
      for (const i of F.fires) {
        const s = C.fireSpots[i];
        if (Math.random() < dt * 6) g.particles.spawn(s.clone().add(new THREE.Vector3(rand(-0.6, 0.6), 1.2, rand(-0.6, 0.6))), { count: 2, colors: [0x444444, 0x222222, 0x666666], speed: 0.6, up: 1.5, size: 0.25, life: 2, gravity: -1 });
        for (const n of g.npcs) {
          if (n.koed || n.pos.distanceTo(s) > 1.2) continue;
          n.hp -= 14 * dt;
          if (!n.burnMsgT || g.time - n.burnMsgT > 2) {
            n.burnMsgT = g.time;
            g.particles.text(n.headPos.add(new THREE.Vector3(0, 0.5, 0)), pick(['HEISS!', 'AUA FEUER!', 'MEIN HINTERN BRENNT!']), '#ff7a1f', 1);
          }
          if (n.hp <= 0) n.knockOut({ dir: new THREE.Vector3(0, 0, 1), knock: 0.5, attacker: g.player });
        }
      }
    }
  },
  fx(g) {
    const C = g.world.custom, F = g.mapFx;
    if (!C?.cake) return;
    C.cake.visible = !F.cakeGone;
    // flames grow on every lit decoration
    for (const i of F.fires || []) {
      if (C.flames[i]) continue;
      const s = C.fireSpots[i], grp = new THREE.Group();
      grp.position.copy(s);
      for (let k = 0; k < 10; k++) {
        const f = box(0.22, 0.5, 0.22, k % 2 ? '#ff9a1f' : '#ffd23b', { emissive: k % 2 ? '#ff6a00' : '#ffb000', ei: 2.5, cast: false });
        f.position.set(rand(-0.8, 0.8), 0.6 + rand(0, 1.4), rand(-0.8, 0.8));
        f.userData.s = rand(0, 10);
        grp.add(f);
      }
      g.world.addMesh(grp);
      C.flames[i] = grp;
    }
    for (const grp of C.flames) {
      if (!grp) continue;
      for (const f of grp.children) {
        const k = 0.6 + Math.abs(Math.sin(g.time * 9 + f.userData.s)) * 0.8;
        f.scale.set(1, k, 1);
      }
    }
    if (F.burning) g.scene.traverse((o) => o.isHemisphereLight && o.color.setHex(Math.random() < 0.5 ? 0xffc890 : 0xffb070));
  },
};
function destroyCake(g, C, F, by) {
  C.cakeAlive = false;
  F.cakeGone = 1;
  F.fireAt = g.time + 4;
  const p = C.cake.position.clone().add(new THREE.Vector3(0, 1.4, 0));
  g.particles.spawn(p, { count: 120, colors: [0xfff4f0, 0xffd8e8, 0xff9ac0, 0xf2c14e], speed: 7, up: 4, size: 0.08, sizeVar: 0.7, life: 2.5, bounce: 0.2 });
  for (let i = 0; i < 6; i++) g.particles.decal(p.x + rand(-2, 2), p.z + rand(-2, 2), rand(0.5, 1.1), 0xfff0f4);
  for (let i = 0; i < 6; i++) {
    const it = g.items.spawn('torte', p.x, p.y, p.z);
    if (!it) continue;
    it.asleep = false;
    it.onGround = false;
    it.vel.set(rand(-5, 5), rand(3, 6), rand(-5, 5));
  }
  Audio.play('slap', p, 2.2);
  Audio.play('goo', p, 1.5);
  g.particles.text(p.clone().add(new THREE.Vector3(0, 1, 0)), 'DIE TORTE!!!', '#ff9ac0', 1.9);
  g.hud.banner('DIE TORTE IST HIN!', '#ff9ac0', 2);
  g.remote?.game.hud.banner('DIE TORTE IST HIN!', '#ff9ac0', 2);
  const bride = g.npcs.find((n) => n.name === 'Braut Chantal');
  if (bride && !bride.koed) g.bubble(bride, 'MEINE TORTE!!! DAS WAR DER SCHÖNSTE TAG MEINES LEBENS!');
  if (by?.isPlayer) {
    g.comedy?.bonus('TORTENSCHLACHT', 200, 20);
    g.ach?.unlock('torte');
  }
}

// ============== MAP 9: Supermarkt nach Ladenschluss ==============
const supermarkt = {
  id: 'supermarkt',
  tint: [0.98, 1.02, 1.04],
  sat: 1.1,
  dust: 0xf0f8ff,
  name: 'SuperSpar nach Ladenschluss',
  sub: 'Regalgänge · Kühlregal · Kasse · Lager',
  desc: 'Einkaufswagen-Rammen, Konservenlawinen und ein Filialleiter, der das alles vom Lohn abzieht.',
  color: '#2a9fd4',
  music: 'synth',
  musicFile: 'audio/orbit.mp3',
  fog: [0x1a2024, 24, 54],
  hemi: [0xf0f8ff, 0x50586a, 0.95],
  sun: [0xf0f8ff, 0.55],
  envI: 0.4,
  gravity: 16,
  player: [0, 11, 0],
  build(ctx) {
    const W = ctx.world;
    const floor = mat('#ffffff', { map: Tex.checker('#e8e8e8', '#cfd4d8', 4, 'shopfloor') });
    const wall = mat('#ffffff', { map: Tex.panel('#e8eef2') });
    const wallLow = mat('#ffffff', { map: Tex.panel('#2a7fd4') });
    room(ctx, 36, 26, 5, { floor, wallLow, wallHigh: wall, ceil: wall, lowH: 1.0, floorUV: 0.8, wallUV: 0.5 });
    // fluorescent tubes
    for (let x = -14; x <= 14; x += 4) for (let z = -10; z <= 10; z += 5) W.addBox(x, 4.85, z, 0.25, 0.08, 2.2, '#ffffff', { collide: false, emissive: '#e8f4ff', ei: 1.6, cast: false });
    // shelf aisles packed with colourful products
    const prodCols = ['#c0392b', '#2a7fd4', '#2f9a4a', '#ffd23b', '#ff7a3b', '#8e44ad', '#f1f1f1', '#d4a017'];
    const shelves = [];
    for (const x of [-12, -7, -2, 3, 8]) {
      W.addBox(x, 0, -1, 1.0, 2.1, 12, '#c8ccd0', { metal: 0.3 });
      for (const y of [0.55, 1.15, 1.75]) {
        W.addBox(x, y, -1, 1.25, 0.05, 12.1, '#9aa3ad', { collide: false });
        for (let z = -6.8; z < 4.8; z += 0.42) {
          const c = pick(prodCols), h = rand(0.22, 0.42);
          for (const side of [-1, 1]) W.addBox(x + side * 0.5, y + 0.05, z + rand(-0.04, 0.04), 0.22, h, 0.34, c, { collide: false, cast: false });
        }
      }
      W.addBox(x, 2.25, -1, 1.1, 0.4, 0.06, prodCols[Math.abs(x) % 8], { collide: false, emissive: prodCols[Math.abs(x) % 8], ei: 0.4 });
      shelves.push({ x, z0: -7, z1: 5, cd: 0 });
    }
    // freezer wall
    for (let x = -15; x <= 15; x += 2.5) {
      W.addBox(x, 0, -12.3, 2.3, 2.0, 0.9, '#e8eef2');
      W.addBox(x, 0.25, -11.84, 2.1, 1.55, 0.03, '#a8e0ff', { collide: false, transparent: true, opacity: 0.55, emissive: '#3a7aaa', ei: 0.5 });
    }
    pointLight(ctx, -6, 3, -10.5, 0x9fd8ff, 6, 10, false);
    pointLight(ctx, 6, 3, -10.5, 0x9fd8ff, 6, 10, false);
    // checkouts
    for (const x of [-8, -2, 4]) {
      W.addBox(x, 0, 8.5, 3.2, 0.9, 0.9, '#3a4048');
      W.addBox(x, 0.9, 8.5, 2.4, 0.03, 0.6, '#111', { collide: false });
      W.addBox(x + 1.2, 0.9, 8.5, 0.5, 0.4, 0.5, '#2a2a2a', { collide: false });
      W.addBox(x + 1.2, 1.3, 8.6, 0.4, 0.25, 0.03, '#7dff6a', { collide: false, emissive: '#3a9a2a', ei: 1 });
      ctx.items.spawn('dose', x - 0.8, 0.93, 8.5, { upright: true });
    }
    // entrance with sliding doors
    const doorM = mat('#cfe9f5', { transparent: true, opacity: 0.45 });
    const dl = W.addBox(10.6, 0, 12.85, 1.6, 2.6, 0.08, doorM, { collide: false, dynamic: true });
    const dr = W.addBox(12.4, 0, 12.85, 1.6, 2.6, 0.08, doorM, { collide: false, dynamic: true });
    W.addBox(11.5, 2.6, 12.85, 3.6, 0.4, 0.2, '#2a7fd4', { collide: false });
    // stock room corner with pallets
    for (const [x, z] of [[14, 4], [14, 1.5], [12.5, 4]]) {
      W.addBox(x, 0, z, 1.2, 0.15, 1.2, '#a87a48');
      W.addBox(x, 0.15, z, 1.1, rand(0.6, 1.4), 1.1, mat('#ffffff', { map: Tex.planks('#c8a070', 'karton') }), { uv: 0.6 });
    }
    for (let i = 0; i < 6; i++) ctx.items.spawn('wagen', 9 + (i % 3) * 0.8, 0, 10.5 + Math.floor(i / 3) * 1.2, { upright: true, rotY: 0 });
    for (let i = 0; i < 14; i++) ctx.items.spawn('dose', rand(-14, 12), 0, rand(-7, 6), { upright: true });
    for (let i = 0; i < 3; i++) ctx.items.spawn('banane', rand(-12, 8), 0, rand(-6, 5));
    ctx.items.spawn('besen', 13, 0, -6);
    ctx.items.spawn('loescher', -15, 0, 6, { upright: true });
    pointLight(ctx, -8, 4.4, -2, 0xf0f8ff, 7, 18, false);
    pointLight(ctx, 6, 4.4, -2, 0xf0f8ff, 7, 18, false);
    pointLight(ctx, 0, 4.4, 8, 0xf0f8ff, 6, 14, false);
    W.custom = { shelves, doors: [dl, dr] };
    // ---- NPCs ----
    const staff = () => person({ shirt: '#f1f1f1', outfit: ['vest'], vestColor: '#2a7fd4', pants: '#2b2b33' });
    const shopper = () => person({ outfit: chance(0.3) ? ['jacket'] : [], jacketColor: pick(['#5a3a1a', '#2a3a5a']), hat: pick(['none', 'none', 'beanie', 'cap']), hatColor: pick(['#c0392b', '#2a2a2a']) });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    add(-8, 7.6, staff(), { name: 'Kassiererin', idle: 'bartend', span: 1, temper: 'neutral', faction: 'personal' });
    add(-2, 7.6, staff(), { name: 'Kassierer', idle: 'bartend', span: 1, temper: 'normal', faction: 'personal' });
    for (const x of [-9.5, -4.5, 0.5, 5.5]) add(x, rand(-6, 4), shopper(), { idle: 'wander', temper: pick(['normal', 'coward', 'aggro']), faction: 'kunde', weapon: chance(0.4) ? 'dose' : null });
    for (const x of [-9.5, 0.5, 10.5]) add(x, rand(-6, 4), staff(), { name: 'Regalauffüller', idle: 'play', temper: pick(['normal', 'aggro']), faction: 'personal', weapon: chance(0.5) ? 'besen' : null });
    add(-12, -10, person({ shirt: '#9fd8ff', outfit: ['apron'] }), { name: 'Fleischtheke', idle: 'bartend', temper: 'aggro', faction: 'personal', weapon: 'machete' });
    add(11.5, 10.5, person({ shirt: '#222', pants: '#222', hat: 'cap', hatColor: '#222', build: 'buff' }), { name: 'Wachmann', idle: 'lean', yaw: Math.PI, temper: 'aggro', faction: 'security', hp: 115, dmg: 14, skill: 0.5 });
    add(13.5, 7, shopper(), { idle: 'talk', temper: 'coward', faction: 'kunde' });
    add(-14, 2, shopper(), { idle: 'talk', temper: 'normal', faction: 'kunde' });
    add(14, -2, person({ shirt: '#f1f1f1', outfit: ['vest', 'tie'], vestColor: '#2a7fd4', accent: '#c0392b', glasses: 'glasses', hairStyle: 'short', beard: 'mustache', build: 'huge', scale: 1.3 }), { name: 'Filialleiter Krawuttke', boss: true, idle: 'talk', yaw: -Math.PI / 2, temper: 'aggro', hp: 370, dmg: 18, speed: 3.1, skill: 0.5, weapon: 'loescher', voice: 0.7, faction: 'personal' });
  },
  update(g, dt) {
    const C = g.world.custom;
    if (!C?.shelves) return;
    // bodies slammed into a shelf start a can avalanche
    for (const s of C.shelves) {
      s.cd -= dt;
      if (s.cd > 0) continue;
      for (const n of g.npcs) {
        if (!(g.time - (n.wallSlamT ?? -9) < 0.15) || n.pos.z < s.z0 - 0.5 || n.pos.z > s.z1 + 0.5 || Math.abs(n.pos.x - s.x) > 1.1) continue;
        s.cd = 5;
        for (let i = 0; i < 6; i++) {
          const it = g.items.spawn('dose', s.x + rand(-0.4, 0.4), 2.0, n.pos.z + rand(-0.8, 0.8));
          if (!it) continue;
          it.asleep = false;
          it.onGround = false;
          it.vel.set(rand(-2, 2), rand(0, 2), rand(-2, 2));
          it.angVel.set(rand(-10, 10), rand(-10, 10), rand(-10, 10));
        }
        Audio.play('metal', n.pos, 1.6);
        g.particles.text(n.headPos.add(new THREE.Vector3(0, 0.7, 0)), 'KONSERVEN-LAWINE!', '#ffd23b', 1.3);
        if (n.lastHitBy?.isPlayer) g.comedy?.bonus('KONSERVEN-LAWINE', 90, 9);
        break;
      }
    }
  },
  fx(g) {
    const C = g.world.custom;
    if (!C?.doors) return;
    // automatic doors slide open when someone comes close
    const near = [g.player, g.remote, ...g.npcs].some((q) => q?.pos && Math.hypot(q.pos.x - 11.5, q.pos.z - 12.3) < 2.6);
    C.doorOpen = (C.doorOpen || 0) + ((near ? 1 : 0) - (C.doorOpen || 0)) * 0.12;
    C.doors[0].position.x = 10.6 - C.doorOpen * 1.5;
    C.doors[1].position.x = 12.4 + C.doorOpen * 1.5;
  },
};

// ============== MAP 10: Wrestling-Arena ==============
const wrestling = {
  id: 'wrestling',
  tint: [1.06, 1.0, 0.95],
  sat: 1.25,
  dust: 0xfff0c0,
  name: 'Arena „Knochenbruch“',
  sub: 'Ring · Tribüne · Kommentatorentisch · Rampe',
  desc: 'Seile, die dich zurückschleudern, Pyrotechnik und Wrestler mit absurden Ring-Namen. Der Fleischberg wartet.',
  color: '#d4a017',
  music: 'synth',
  musicFile: 'audio/cantina.mp3',
  fog: [0x100a08, 20, 52],
  hemi: [0xffe0c0, 0x2a1a10, 0.55],
  sun: [0xffffff, 0.45],
  envI: 0.3,
  gravity: 16,
  player: [0, 12, 0],
  build(ctx) {
    const W = ctx.world;
    const floor = mat('#ffffff', { map: Tex.stone('#3a3a40') });
    const wall = mat('#ffffff', { map: Tex.panel('#1a1418') });
    room(ctx, 36, 30, 8, { floor, wallLow: wall, wallHigh: wall, ceil: wall, lowH: 2, floorUV: 0.5, wallUV: 0.4 });
    // the ring
    const R = 3.6;
    W.addBox(0, 0, 0, R * 2, 0.9, R * 2, mat('#ffffff', { map: Tex.panel('#e8e4dc') }), { uv: 0.4 });
    W.addBox(0, 0.9, 0, R * 2 - 0.1, 0.02, R * 2 - 0.1, '#2a5aa8', { collide: false });
    W.addBox(0, 0.92, 0, 2.2, 0.01, 2.2, '#ffffff', { collide: false });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      W.addBox(sx * R, 0.9, sz * R, 0.22, 1.5, 0.22, '#d4a017', { metal: 0.6 });
      W.addBox(sx * (R + 0.5), 0, sz * (R + 0.5), 1.0, 0.45, 1.0, '#555'); // corner steps
    }
    const ropeCols = ['#d62828', '#ffffff', '#2a5aa8'];
    for (let i = 0; i < 3; i++) {
      const y = 1.25 + i * 0.38;
      for (const s of [-1, 1]) {
        W.addBox(0, y, s * R, R * 2, 0.06, 0.06, ropeCols[i], { collide: false });
        W.addBox(s * R, y, 0, 0.06, 0.06, R * 2, ropeCols[i], { collide: false });
      }
    }
    // tribunes with a voxel crowd
    const crowdCols = ['#c0392b', '#2a7fd4', '#ffd23b', '#f1f1f1', '#222', '#2f9a4a', '#ff7a3b', '#e0ac7e'];
    for (const [cx, cz, w, d, ax] of [[0, -13.2, 30, 3, 'x'], [-16, 0, 3, 24, 'z'], [16, 0, 3, 24, 'z']]) {
      for (let r = 0; r < 3; r++) {
        const off = r * 0.9 * (ax === 'x' ? -1 : Math.sign(cx));
        const bx = ax === 'x' ? cx : cx + off, bz = ax === 'x' ? cz + off : cz;
        W.addBox(bx, 0, bz, ax === 'x' ? w : 0.9, 0.5 + r * 0.5, ax === 'x' ? 0.9 : d, '#2a2a30');
        const n = Math.floor((ax === 'x' ? w : d) / 0.7);
        for (let k = 0; k < n; k++) {
          const t = -((ax === 'x' ? w : d) / 2) + 0.35 + k * 0.7;
          const px = ax === 'x' ? bx + t : bx, pz = ax === 'x' ? bz : bz + t;
          W.addBox(px, 0.5 + r * 0.5, pz, 0.35, 0.5, 0.25, pick(crowdCols), { collide: false, cast: false });
          W.addBox(px, 1.0 + r * 0.5, pz, 0.22, 0.22, 0.22, pick(SKINS), { collide: false, cast: false });
        }
      }
    }
    W.addBox(0, 0, -10.8, 30, 1.1, 0.12, '#111'); // barrier
    // commentator table
    const ch = table(ctx, -6, -9.6, 3, 1, 0.78, '#1a1a1a', '#111');
    W.addBox(-6, ch, -9.4, 0.5, 0.35, 0.05, '#2bf3ff', { collide: false, emissive: '#2bf3ff', ei: 0.8 });
    // entrance ramp and screen
    W.addBox(0, 0, 13, 6, 0.45, 3, '#2a2a30');
    neonSign(ctx, 'KNOCHENBRUCH', 0, 4.5, 14.85, 9, '#ffd23b', Math.PI);
    for (const x of [-12, 12]) for (let i = 0; i < 4; i++) ctx.items.spawn(pick(['stuhl', 'stuhl', 'besen']), x + rand(-1, 1), 0, 9 + rand(-1, 1), { upright: true, color: '#9aa3ad' });
    for (let i = 0; i < 4; i++) ctx.items.spawn('stuhl', rand(-8, 8), 0, rand(5, 10), { upright: true, color: '#9aa3ad' });
    ctx.items.spawn('mikrofon', -6, ch, -9.6);
    // ring spotlights
    pointLight(ctx, 0, 6, 0, 0xffffff, 14, 14);
    pointLight(ctx, -4, 6, 4, 0xffd0a0, 6, 12, false);
    pointLight(ctx, 4, 6, -4, 0xa0d0ff, 6, 12, false);
    pointLight(ctx, 0, 4, 12, 0xffd23b, 6, 10, false);
    W.custom = { R, posts: [[-R, -R], [R, -R], [-R, R], [R, R]] };
    // ---- NPCs ----
    const wrestler = (o = {}) => person({ sleeves: 'none', shirt: pick(['#e0ac7e', '#c68642', '#f1c9a5']), pants: pick(['#d62828', '#2a5aa8', '#ffd23b', '#111']), build: pick(['buff', 'huge']), hat: pick(['headband', 'bandana', 'none']), hatColor: pick(['#d62828', '#ffd23b']), ...o });
    const fan = () => person({ hat: pick(['none', 'cap']), hatColor: '#d62828' });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    add(-1.5, 0.5, wrestler(), { name: 'El Gato Loco', idle: 'lean', y: 0.92, temper: 'aggro', faction: 'ring', hp: 130, dmg: 15, skill: 0.55 });
    add(1.5, -0.5, wrestler(), { name: 'Kalle Knochenbrecher', idle: 'lean', y: 0.92, temper: 'aggro', faction: 'ring', hp: 130, dmg: 15, skill: 0.55 });
    add(0, 2.2, person({ shirt: '#ffffff', stripe: '#111', pants: '#111' }), { name: 'Ringrichter', idle: 'talk', y: 0.92, temper: 'coward', faction: 'offiziell' });
    add(-7, -9.2, person({ outfit: ['jacket', 'tie'], jacketColor: '#141414', accent: '#d62828' }), { name: 'Kommentator Rolf', idle: 'talk', yaw: 0, temper: 'coward', faction: 'presse' });
    add(-5, -9.2, person({ outfit: ['jacket', 'tie'], jacketColor: '#141414', accent: '#2a7fd4' }), { name: 'Kommentator Uwe', idle: 'talk', yaw: 0, temper: 'normal', faction: 'presse' });
    for (let i = 0; i < 6; i++) add(rand(-10, 10), rand(-9, -6), fan(), { idle: 'dance', temper: pick(['normal', 'aggro', 'normal']), faction: 'fans', weapon: chance(0.3) ? 'flasche' : null });
    for (let i = 0; i < 3; i++) add(rand(-12, 12), rand(5, 9), fan(), { idle: 'talk', temper: pick(['normal', 'aggro']), faction: 'fans' });
    add(-13, 9, person({ shirt: '#222', pants: '#222', hat: 'cap', hatColor: '#ffd23b', build: 'buff' }), { name: 'Security', idle: 'lean', temper: 'aggro', faction: 'security', hp: 115, dmg: 14 });
    add(13, 9, person({ shirt: '#222', pants: '#222', hat: 'cap', hatColor: '#ffd23b', build: 'buff' }), { name: 'Security', idle: 'lean', temper: 'aggro', faction: 'security', hp: 115, dmg: 14 });
    add(0, 13, wrestler({ build: 'huge', scale: 1.45, hairStyle: 'bald', beard: 'long', pants: '#111', outfit: ['belt'], hat: 'none' }), { name: 'Der Fleischberg', boss: true, idle: 'lean', y: 0.45, yaw: Math.PI, temper: 'aggro', hp: 430, dmg: 20, speed: 3.0, skill: 0.5, voice: 0.5, faction: 'ring' });
  },
  update(g, dt) {
    const C = g.world.custom, F = g.mapFx;
    if (!C?.R) return;
    // the ropes throw you back into the ring
    for (const n of [...g.npcs]) {
      if (n.koed || n.override || n.pos.y < 0.8) continue;
      const out = Math.abs(n.pos.x) > C.R - 0.45 ? 'x' : Math.abs(n.pos.z) > C.R - 0.45 ? 'z' : null;
      if (!out) continue;
      const v = n.vel[out], s = Math.sign(n.pos[out]);
      if (v * s < 3 || n.ropeCD > g.time) continue;
      n.ropeCD = g.time + 0.6;
      n.vel[out] = -v * 1.25;
      n.vel.y = Math.max(n.vel.y, 2.2);
      n.knockT = Math.max(n.knockT, 0.4);
      Audio.play('twang', n.pos, 1.4);
      g.particles.text(n.headPos.add(new THREE.Vector3(0, 0.5, 0)), pick(['SEILE!', 'ZURÜCKGEFEDERT!', 'BOING!']), '#ffd23b', 1.1);
      if (n.lastHitBy?.isPlayer) g.comedy?.bonus('IN DIE SEILE', 70, 7);
    }
    // pyrotechnics when the crowd goes wild
    if (g.brawlStarted) {
      F.pyroT = (F.pyroT ?? 3) - dt;
      if (F.pyroT <= 0) {
        F.pyroT = 9;
        for (const [x, z] of C.posts) g.particles.spawn(new THREE.Vector3(x, 2.4, z), { count: 30, colors: [0xffd23b, 0xff7a1f, 0xffffff], speed: 3, up: 9, size: 0.06, life: 1.2, glow: true, gravity: 6, spread: 0.3 });
        Audio.play('thud', new THREE.Vector3(0, 2, 0), 2);
        Audio.play('crowd', null, 1.3);
      }
    }
  },
};

// ============== MAP 11: Piratenschiff im Sturm ==============
const piratensturm = {
  id: 'piratensturm',
  tint: [0.9, 0.98, 1.1],
  sat: 1.05,
  dust: 0xd0e8ff,
  name: 'Piratenschiff im Sturm',
  sub: 'Deck · Masten · Kapitänskajüte · Kanonen',
  desc: 'Blitze, Regen und ein Schiff, das Stück für Stück sinkt, während ihr euch prügelt. Masten brechen, das Wasser steigt.',
  color: '#3a6aa8',
  music: 'shanty',
  musicFile: 'audio/bucht.mp3',
  fog: [0x0a1220, 14, 44],
  hemi: [0x8aa8d8, 0x101a2a, 0.65],
  sun: [0xb0c8ff, 0.35],
  envI: 0.25,
  gravity: 16,
  player: [-10, 0, -Math.PI / 2],
  build(ctx) {
    const W = ctx.world;
    const deck = mat('#ffffff', { map: Tex.planks('#6b4a2e', 'deck') });
    const rail = mat('#ffffff', { map: Tex.planks('#4a2c17', 'rail') });
    const sky = mat('#0c1626', { emissive: '#0a1424', ei: 0.6 });
    room(ctx, 32, 16, 12, { floor: deck, wallLow: rail, wallHigh: sky, ceil: sky, lowH: 1.1, floorUV: 0.5, wallUV: 0.5 });
    // masts with sails
    const masts = [];
    for (const x of [-5, 5]) {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);
      g.add(box(0.45, 10, 0.45, '#4a2c17').translateY(5));
      g.add(box(0.2, 0.2, 7, '#4a2c17').translateY(8));
      g.add(box(0.2, 0.2, 5, '#4a2c17').translateY(4.2));
      const sail = box(0.05, 3.4, 6.4, '#e8e0cc', { cast: true });
      sail.position.set(0.2, 6.1, 0);
      g.add(sail);
      const top = box(0.6, 0.5, 0.6, '#3a2412');
      top.position.y = 9.4;
      g.add(top);
      W.addMesh(g);
      W.addCollider(x - 0.25, 0, -0.25, x + 0.25, 10, 0.25);
      masts.push({ g, x, fallen: false });
    }
    // quarterdeck and wheel
    W.addBox(12.5, 0, 0, 7, 0.45, 15, deck, { uv: 0.5 });
    W.addBox(9.1, 0.45, 0, 0.12, 0.9, 15, rail, { collide: false });
    W.addBox(13.5, 0.45, 0, 0.4, 1.2, 0.4, '#3a2412');
    const wheel = new THREE.Group();
    wheel.position.set(13.2, 1.6, 0);
    for (let i = 0; i < 4; i++) wheel.add(box(0.06, 1.2, 0.06, '#7a4b2a').rotateX((i / 4) * Math.PI));
    W.addMesh(wheel);
    anim(ctx, (t) => (wheel.rotation.x = Math.sin(t * 0.7) * 1.2));
    // captain's cabin
    W.addBox(-13.5, 0, 0, 3, 3, 8, rail);
    W.addBox(-11.98, 0.6, 0, 0.05, 1.8, 1.0, '#1a0e06', { collide: false });
    // cannons along both sides (stuffable!)
    for (const x of [-8, -2, 3, 8]) {
      for (const side of [-1, 1]) {
        W.addBox(x, 0, side * 6.9, 0.45, 0.35, 0.9, '#5a3a22');
        W.addBox(x, 0.25, side * 7.3, 0.24, 0.24, 1.0, '#1c1c1c', { metal: 0.6 });
        (W.cannons || (W.cannons = [])).push({ pos: new THREE.Vector3(x, 0.37, side * 7.3), dir: new THREE.Vector3(0, 0.12, side).normalize() });
      }
    }
    for (let i = 0; i < 6; i++) ctx.items.spawn('fass', rand(-10, 8), 0, rand(-6, 6), { upright: true });
    for (let i = 0; i < 5; i++) ctx.items.spawn(pick(['saebel', 'ruder', 'kanonenkugel', 'anker', 'flasche']), rand(-10, 8), 0, rand(-6, 6));
    for (let i = 0; i < 4; i++) W.addBox(rand(-10, 7), 0, rand(-5.5, 5.5), 1.0, 0.8, 1.0, mat('#ffffff', { map: Tex.planks('#8a5a32', 'kiste') }), { uv: 0.6 });
    // rising sea water
    const water = new THREE.Mesh(new THREE.PlaneGeometry(32, 16, 16, 8), new THREE.MeshStandardMaterial({ color: 0x1a4a7a, transparent: true, opacity: 0.72, roughness: 0.15, metalness: 0.1, emissive: 0x05182a }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.5;
    W.addMesh(water);
    // rain
    const N = 1400, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = rand(-16, 16);
      pos[i * 3 + 1] = rand(0, 11);
      pos[i * 3 + 2] = rand(-8, 8);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const rain = new THREE.Points(rg, new THREE.PointsMaterial({ color: 0xa8c8ff, size: 0.05, transparent: true, opacity: 0.6, depthWrite: false }));
    rain.layers.set(1);
    W.addMesh(rain);
    pointLight(ctx, -13, 3.4, 0, 0xffb060, 5, 9);
    pointLight(ctx, 0, 5, 0, 0x8ab0ff, 4, 16, false);
    pointLight(ctx, 12, 3, 0, 0xffb060, 5, 9);
    W.custom = { masts, water, rain, rg };
    // ---- NPCs ----
    const pirate = (o = {}) => person({ shirt: pick(['#f1e6d0', '#7a1a1a', '#1a1a1a']), stripe: chance(0.3) ? '#c0392b' : null, pants: pick(['#3a2a1a', '#2a2a3a']), hat: pick(['bandana', 'tricorn', 'none', 'bandana']), hatColor: pick(['#c0392b', '#1a1a1a']), glasses: pick(['none', 'eyepatch', 'none']), beard: pick(['full', 'long', 'mustache', 'goatee']), ...o });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    for (let i = 0; i < 12; i++) add(rand(-9, 8), rand(-5.5, 5.5), pirate(), { idle: pick(['drink', 'talk', 'lean']), temper: pick(['aggro', 'normal', 'aggro', 'coward']), faction: pick(['crew', 'meuterer']), weapon: chance(0.5) ? pick(['saebel', 'flasche', 'ruder']) : null });
    add(-12, -3, pirate({ outfit: ['apron'] }), { name: 'Smutje', idle: 'bartend', temper: 'normal', faction: 'crew', weapon: 'pfanne' });
    add(5, 2, pirate(), { name: 'Ausguck', idle: 'lean', temper: 'coward', faction: 'crew' });
    add(13, -2, pirate({ hat: 'tricorn', hatColor: '#111', outfit: ['jacket'], jacketColor: '#7a1a1a', beard: 'long', hair: '#1c1209', glasses: 'eyepatch', build: 'huge', scale: 1.35 }), { name: 'Käpt’n Sturmbart', boss: true, idle: 'talk', y: 0.45, yaw: -Math.PI / 2, temper: 'aggro', hp: 400, dmg: 19, speed: 3.0, skill: 0.5, weapon: 'saebel', voice: 0.55, faction: 'crew' });
  },
  onBrawl(g) {
    g.mapFx.sinking = 1;
    g.hud.banner('DAS SCHIFF LECKT!', '#7ab8ff', 2);
    g.remote?.game.hud.banner('DAS SCHIFF LECKT!', '#7ab8ff', 2);
  },
  update(g, dt) {
    const F = g.mapFx, C = g.world.custom;
    if (!C?.masts) return;
    // lightning with thunder
    F.boltT = (F.boltT ?? 4) - dt;
    if (F.boltT <= 0) {
      F.boltT = rand(5, 11);
      F.flashAt = g.time;
      setTimeout(() => Audio.play('thud', null, 2.4), rand(150, 700));
    }
    if (!F.sinking) return;
    F.sink = Math.min(1, (F.sink || 0) + dt / 110);
    const level = -0.5 + F.sink * 1.25;
    // the ship lists: loose things and people slide towards the low side
    const slide = F.sink * 2.2;
    for (const n of g.npcs) {
      if (n.koed || n.override || !n.onGround) continue;
      n.vel.z += slide * dt;
      if (level > n.pos.y + 0.15) n.wetT = 3;
    }
    for (const it of g.items.list) if (!it.holder && !it.dead && it.onGround && Math.random() < dt * slide) {
      it.asleep = false;
      it.vel.z += rand(1, 2.5);
    }
    // masts break at certain points
    for (const [i, at] of [[0, 0.35], [1, 0.7]]) {
      const m = C.masts[i];
      if (!m.fallen && F.sink >= at) {
        m.fallen = true;
        F['mast' + i] = g.time;
        Audio.play('crack', new THREE.Vector3(m.x, 6, 0), 2.5);
        g.hud.banner('DER MAST BRICHT!', '#ffd27a', 1.8);
        g.remote?.game.hud.banner('DER MAST BRICHT!', '#ffd27a', 1.8);
        setTimeout(() => {
          Audio.play('wood', new THREE.Vector3(m.x, 0, 4), 2.5);
          g.shakeAt?.(new THREE.Vector3(m.x, 0, 4), 0.8);
          for (const n of g.npcs) if (!n.koed && Math.abs(n.pos.x - m.x) < 0.9 && n.pos.z > 0) {
            n.hp -= 40;
            n.flatT = 2.5;
            n.stunT = Math.max(n.stunT, 2.5);
            if (n.hp <= 0) n.knockOut({ dir: new THREE.Vector3(0, 0, 1), knock: 0.5, attacker: g.player });
          }
        }, 1100);
      }
    }
    if (F.sink > 0.2 && Math.random() < dt * 2) g.particles.spawn(new THREE.Vector3(rand(-14, 14), level + 0.05, rand(-7, 7)), { count: 3, colors: [0xffffff, 0xa8d8ff], speed: 1.5, up: 2, size: 0.05, life: 0.8 });
  },
  fx(g, dt) {
    const F = g.mapFx, C = g.world.custom;
    if (!C?.water) return;
    const level = -0.5 + (F.sink || 0) * 1.25;
    C.water.position.y += (level - C.water.position.y) * 0.05;
    const wp = C.water.geometry.attributes.position;
    for (let i = 0; i < wp.count; i++) wp.setZ(i, Math.sin(g.time * 1.6 + wp.getX(i) * 0.6 + wp.getY(i) * 0.4) * 0.06);
    wp.needsUpdate = true;
    // falling rain
    const rp = C.rg.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      let y = rp.getY(i) - dt * 14;
      if (y < 0) y = 11;
      rp.setY(i, y);
      rp.setX(i, rp.getX(i) + dt * 2);
      if (rp.getX(i) > 16) rp.setX(i, -16);
    }
    rp.needsUpdate = true;
    // masts topple
    C.masts.forEach((m, i) => {
      if (!F['mast' + i]) return;
      m.t0 ??= g.time; // local clock (host and client clocks differ)
      const k = Math.min(1, (g.time - m.t0) / 1.1);
      m.g.rotation.x = (k * k) * 1.45;
    });
    // lightning flash
    if (F.flashAt !== C.lastFlash) {
      C.lastFlash = F.flashAt;
      C.flashLocal = g.time;
    }
    const fl = F.flashAt && g.time - (C.flashLocal ?? -9) < 0.18;
    g.scene.traverse((o) => o.isHemisphereLight && (o.intensity = fl ? 3.2 : 0.65 - (F.sink || 0) * 0.2));
  },
};

// ============== MAP 12: Bürokratie-Hölle ==============
const buero = {
  id: 'buero',
  tint: [0.98, 1.02, 1.0],
  sat: 1.05,
  dust: 0xf0f0e0,
  name: 'Bürokratie-Hölle',
  sub: 'Großraumbüro · Kopierer · Konferenzraum · Chefbüro',
  desc: 'Montagmorgen, der Kopierer streikt, und Dr. Stempel will den Bericht. Zeit für ein Meeting mit der Faust.',
  color: '#7a8a9a',
  music: 'synth',
  musicFile: 'audio/menu.mp3',
  fog: [0x1a1c20, 22, 50],
  hemi: [0xf0f4ff, 0x4a4a50, 0.95],
  sun: [0xfff8f0, 0.5],
  envI: 0.35,
  gravity: 16,
  player: [0, 10.5, 0],
  build(ctx) {
    const W = ctx.world;
    const floor = mat('#ffffff', { map: Tex.carpet() });
    const wall = mat('#ffffff', { map: Tex.panel('#dadde2') });
    room(ctx, 32, 24, 3.6, { floor, wallLow: wall, wallHigh: wall, ceil: mat('#ffffff', { map: Tex.panel('#f1f1f1') }), lowH: 1.0, floorUV: 0.7, wallUV: 0.5 });
    for (let x = -12; x <= 12; x += 4) for (let z = -9; z <= 9; z += 6) W.addBox(x, 3.48, z, 0.3, 0.06, 2.4, '#ffffff', { collide: false, emissive: '#f0f8ff', ei: 1.4, cast: false });
    // cubicles
    const part = '#8a96a8';
    for (const cx of [-6, -1, 4]) {
      for (const cz of [-4, 1, 6]) {
        W.addBox(cx, 0, cz - 1.5, 4, 1.3, 0.08, part);
        W.addBox(cx - 2, 0, cz, 0.08, 1.3, 3, part);
        const dh = table(ctx, cx - 0.6, cz - 0.9, 1.8, 0.8, 0.75, '#c8b08a', '#555');
        W.addBox(cx - 0.6, dh, cz - 1.15, 0.6, 0.4, 0.05, '#222', { collide: false });
        W.addBox(cx - 0.6, dh + 0.05, cz - 1.12, 0.52, 0.32, 0.02, '#4aa8ff', { collide: false, emissive: '#2a6aaa', ei: 1 });
        ctx.items.spawn(pick(['tablett', 'gummihuhn', 'schluessel', 'krug']), cx - 0.2, dh, cz - 0.8);
        ctx.items.spawn('stuhl', cx - 0.6, 0, cz - 0.1, { upright: true, rotY: Math.PI, color: '#222' });
      }
    }
    // copier and water cooler
    W.addBox(12.5, 0, -9.5, 1.4, 1.1, 0.9, '#e8e8e8');
    W.addBox(12.5, 1.1, -9.5, 1.2, 0.1, 0.8, '#bbb', { collide: false });
    W.addBox(12.9, 0.9, -9.04, 0.3, 0.15, 0.02, '#7dff6a', { collide: false, emissive: '#3a9a2a', ei: 1 });
    W.addBox(12.5, 0, -6.5, 0.5, 1.0, 0.5, '#f1f1f1');
    W.addBox(12.5, 1.0, -6.5, 0.4, 0.5, 0.4, '#4aa8ff', { collide: false, transparent: true, opacity: 0.6 });
    // file shelves
    for (let z = -10; z <= 10; z += 2.5) W.addBox(15.4, 0, z, 0.8, 2.2, 2.2, '#5a6470');
    // conference room with glass walls
    glassPane(W, -10, -6.2, 2.6, 0);
    glassPane(W, -13.6, -6.2, 2.6, 0);
    glassPane(W, -8.3, -8.6, 2.6, Math.PI / 2);
    const conf = table(ctx, -12, -9.2, 5, 1.6, 0.76, '#5a3a1a', '#222');
    scatterOnTable(ctx, -12, -9.2, 5, 1.6, conf, ['krug', 'tablett', 'flasche'], 4);
    W.addBox(-12, 1.0, -11.85, 3, 1.6, 0.05, '#f8f8f8', { collide: false }); // whiteboard
    // boss office
    W.addBox(11.5, 0, 8.8, 4.5, 0.02, 4, '#7a1a1a', { collide: false });
    const bd = table(ctx, 11.5, 8, 3, 1.2, 0.8, '#3a1a0a', '#2a1206');
    W.addBox(11.5, bd, 7.8, 0.4, 0.5, 0.05, '#111', { collide: false });
    ctx.items.spawn('gartenzwerg', 14.5, 0, 10.8, { upright: true });
    for (let i = 0; i < 3; i++) ctx.items.spawn(pick(['loescher', 'besen', 'tablett']), rand(-12, 10), 0, rand(-8, 9), { upright: false });
    pointLight(ctx, -8, 3.2, 0, 0xf0f8ff, 6, 15, false);
    pointLight(ctx, 6, 3.2, 0, 0xf0f8ff, 6, 15, false);
    pointLight(ctx, 11.5, 3.2, 8, 0xfff0d0, 5, 9, false);
    W.custom = { copier: new THREE.Vector3(12.5, 1.1, -9.5), cooler: new THREE.Vector3(12.5, 1.0, -6.5), cd: 0 };
    // ---- NPCs ----
    const worker = (o = {}) => person({ shirt: pick(['#f1f1f1', '#9fc8e8', '#e8d8c8', '#c8e8c8']), outfit: chance(0.5) ? ['tie'] : [], accent: pick(['#c0392b', '#2a3a5a', '#2f9a4a']), pants: pick(['#2b2b33', '#3a3a3a', '#5a4a3a']), glasses: pick(['none', 'glasses', 'none']), ...o });
    const add = (x, z, look, o) => ctx.addNPC({ x, z, look, ...o });
    for (const cx of [-6, -1, 4]) for (const cz of [-4, 1, 6]) if (chance(0.75)) add(cx - 0.6, cz - 0.1, worker(), { idle: 'play', yaw: Math.PI, temper: pick(['normal', 'coward', 'aggro', 'normal']), faction: pick(['vertrieb', 'it', 'buchhaltung']) });
    add(12, -8.3, worker(), { name: 'Praktikant', idle: 'talk', temper: 'coward', faction: 'it', hp: 40 });
    add(11.5, -5.8, worker(), { name: 'Klatsch-Tante', idle: 'talk', temper: 'normal', faction: 'buchhaltung' });
    add(-12, -8.2, worker({ outfit: ['jacket', 'tie'], jacketColor: '#2a2a3a' }), { name: 'Meeting-Mike', idle: 'talk', yaw: Math.PI, temper: 'aggro', faction: 'vertrieb' });
    add(-13.5, -10.2, worker({ outfit: ['jacket'], jacketColor: '#4a2a4a' }), { name: 'HR-Heike', idle: 'talk', yaw: 0, temper: 'aggro', faction: 'hr', weapon: 'tablett' });
    add(0, 10, person({ shirt: '#5a6a8a', outfit: ['apron'], hat: 'cap', hatColor: '#5a6a8a' }), { name: 'Hausmeister', idle: 'wander', temper: 'aggro', faction: 'technik', weapon: 'besen', hp: 90 });
    add(9, -2, worker({ shirt: '#111', glasses: 'glasses', hairStyle: 'long', beard: 'full' }), { name: 'IT-Ingo', idle: 'play', temper: 'normal', faction: 'it' });
    add(11.5, 9.4, worker({ outfit: ['jacket', 'tie'], jacketColor: '#141414', accent: '#d4a017', hairStyle: 'bald', beard: 'mustache', glasses: 'glasses', build: 'huge', scale: 1.3 }), { name: 'Chef Dr. Stempel', boss: true, idle: 'talk', yaw: Math.PI, temper: 'aggro', hp: 370, dmg: 18, speed: 3.0, skill: 0.5, weapon: 'tablett', voice: 0.75, faction: 'chef' });
  },
  update(g, dt) {
    const C = g.world.custom;
    if (!C?.copier) return;
    C.cd -= dt;
    if (C.cd > 0) return;
    // anything flying into the copier: paper storm; into the cooler: flood
    const hitNear = (p) => g.items.list.some((it) => it.flying && it.pos.distanceTo(p) < 0.9) || g.npcs.some((n) => Math.hypot(n.vel.x, n.vel.z) > 4 && n.pos.distanceTo(p.clone().setY(n.pos.y)) < 1.1);
    if (hitNear(C.copier)) {
      C.cd = 2;
      g.particles.spawn(C.copier.clone().add(new THREE.Vector3(0, 0.3, 0)), { count: 60, colors: [0xffffff, 0xf4f4f4, 0xe8e8e8], speed: 5, up: 4, size: 0.09, sizeVar: 0.5, life: 3, gravity: 2, bounce: 0.1 });
      g.particles.text(C.copier.clone().add(new THREE.Vector3(0, 1, 0)), pick(['PAPIERSTAU!', 'KOPIERER KAPUTT!', 'TONER!']), '#ffffff', 1.3);
      Audio.play('metal', C.copier, 1.5);
      g.comedy?.bonus('PAPIERSTURM', 60, 6);
    } else if (hitNear(C.cooler)) {
      C.cd = 2;
      g.comedy?.puddle?.(C.cooler.clone().setY(0));
      g.comedy?.puddle?.(C.cooler.clone().setY(0).add(new THREE.Vector3(-1, 0, 0)));
      g.particles.spawn(C.cooler, { count: 40, colors: [0x9fd8ff, 0xffffff], speed: 4, up: 3, size: 0.05, life: 1.5 });
      g.particles.text(C.cooler.clone().add(new THREE.Vector3(0, 1, 0)), 'GLUCK GLUCK!', '#9fd8ff', 1.2);
      Audio.play('glass', C.cooler, 1.3);
    }
  },
};

export const MAPS = [hafen, arcade, festzelt, orbit, bucht, cantina, neonclub, hochzeit, supermarkt, wrestling, piratensturm, buero];

// ---------- generic set dressing: trims, framed art, sconces, rugs ----------
const DECOR = {
  hafen: { trim: '#3a2412', art: 'sea', sconce: 0xffb060, rug: ['#7a2a20', '#d8b060'], rugs: 2, rail: 1.3 },
  arcade: { trim: '#1a1030', art: 'neon', sconce: 0xff40c0, rug: ['#2a1060', '#40e0ff'], rugs: 1, rail: 1.0, glow: true },
  festzelt: { glass: 1, trim: '#6b4226', art: 'alps', sconce: 0xffd080, rug: null, rugs: 0, rail: 1.4 },
  orbit: { trim: '#20262e', art: 'space', sconce: 0x60d0ff, rug: ['#2a3440', '#60d0ff'], rugs: 1, rail: 0.9, glow: true },
  bucht: { glass: 0, trim: null, art: 'pirate', sconce: 0xff8030, rug: ['#5a2a10', '#e0c070'], rugs: 1, torch: true },
  cantina: { trim: '#4a2a14', art: 'desert', sconce: 0xffa050, rug: ['#b03020', '#f0c040'], rugs: 3, rail: 1.1 },
  neonclub: { glass: 0, trim: '#1a0a2a', art: 'neon', sconce: 0xff40ff, rug: null, rugs: 0, rail: 1.2, glow: true },
  hochzeit: { glass: 0, trim: '#d4a017', art: 'alps', sconce: 0xffe0b0, rug: ['#7a1030', '#ffd23b'], rugs: 2, rail: 1.3 },
  supermarkt: { glass: 0, trim: '#2a7fd4', art: 'sea', sconce: 0xf0f8ff, rug: null, rugs: 0, rail: 1.0 },
  wrestling: { glass: 0, trim: null, art: 'neon', sconce: 0xffd23b, rug: null, rugs: 0, glow: true },
  piratensturm: { glass: 0, trim: null, art: 'pirate', sconce: 0xff8030, rug: null, rugs: 0, torch: true },
  buero: { glass: 0, trim: '#6a7280', art: 'sea', sconce: 0xf0f8ff, rug: ['#2a3a5a', '#9ab0c8'], rugs: 1, rail: 1.0 },
};
const artCache = {};
function paintingTex(kind, seed) {
  const key = kind + seed;
  if (artCache[key]) return artCache[key];
  return withOwnRandom('art' + key, () => paintingTexDraw(kind, seed, key));
}
function paintingTexDraw(kind, seed, key) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 72;
  const g = c.getContext('2d');
  const R = (a, b) => a + Math.random() * (b - a);
  const sky = { sea: ['#8fc4e8', '#f4d8a0'], neon: ['#1a0838', '#ff3090'], alps: ['#9ad0f0', '#ffffff'], space: ['#020410', '#101a40'], pirate: ['#f0a060', '#602030'], desert: ['#ffb060', '#ffe0a0'] }[kind];
  const gr = g.createLinearGradient(0, 0, 0, 72);
  gr.addColorStop(0, sky[0]);
  gr.addColorStop(1, sky[1]);
  g.fillStyle = gr;
  g.fillRect(0, 0, 96, 72);
  const v = seed % 3;
  if (kind === 'space') {
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(255,255,255,${R(0.3, 1)})`;
      g.fillRect(R(0, 96), R(0, 72), 1, 1);
    }
    g.fillStyle = ['#e07040', '#60a0e0', '#c0a0ff'][v];
    g.beginPath();
    g.arc(48, 36, R(10, 16), 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(255,230,180,0.7)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(48, 36, 30, 6, -0.3, 0, 7);
    g.stroke();
  } else if (kind === 'neon') {
    g.strokeStyle = ['#40f0ff', '#ffee40', '#80ff60'][v];
    g.lineWidth = 3;
    g.shadowColor = g.strokeStyle;
    g.shadowBlur = 8;
    g.strokeRect(16, 14, 64, 44);
    g.beginPath();
    g.arc(48, 36, 14, 0, 7);
    g.stroke();
    g.font = 'bold 14px sans-serif';
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.fillText(['ZAP!', 'HI-SCORE', '1UP'][v], 48, 40);
    g.shadowBlur = 0;
  } else {
    g.fillStyle = kind === 'desert' ? '#fff0a0' : '#fff6d0';
    g.beginPath();
    g.arc(R(15, 80), R(12, 24), 7, 0, 7);
    g.fill();
    g.fillStyle = { sea: '#2a6090', alps: '#6a8090', pirate: '#2a1830', desert: '#c07040' }[kind];
    g.beginPath();
    g.moveTo(0, 72);
    for (let x = 0; x <= 96; x += 8) g.lineTo(x, (kind === 'alps' ? 30 : 46) + Math.sin(x * 0.09 + seed) * (kind === 'alps' ? 14 : 5) + R(-2, 2));
    g.lineTo(96, 72);
    g.fill();
    if (kind === 'alps') {
      g.fillStyle = '#fff';
      for (let x = 10; x < 96; x += 28) {
        g.beginPath();
        g.moveTo(x - 6, 24);
        g.lineTo(x, 16);
        g.lineTo(x + 6, 24);
        g.fill();
      }
      g.fillStyle = '#3a7a30';
      g.fillRect(0, 56, 96, 16);
    }
    if (kind === 'sea' || kind === 'pirate') {
      g.fillStyle = '#3a2010';
      g.fillRect(36, 50, 26, 6);
      g.fillStyle = '#f4ecd8';
      g.beginPath();
      g.moveTo(48, 22);
      g.lineTo(48, 48);
      g.lineTo(62, 46);
      g.fill();
      if (kind === 'pirate') {
        g.fillStyle = '#111';
        g.fillRect(46, 18, 8, 5);
      }
    }
    if (kind === 'desert') {
      g.fillStyle = '#2a6a30';
      g.fillRect(70, 34, 5, 22);
      g.fillRect(64, 40, 6, 3);
      g.fillRect(64, 36, 3, 6);
      g.fillRect(75, 38, 5, 3);
      g.fillRect(78, 33, 3, 7);
    }
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
    g.fillRect(R(0, 96), R(0, 72), R(1, 4), 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (artCache[key] = t);
}
function rugTex(a, b) {
  const key = 'rug' + a + b;
  if (artCache[key]) return artCache[key];
  return withOwnRandom(key, () => rugTexDraw(a, b, key));
}
function rugTexDraw(a, b, key) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = a;
  g.fillRect(0, 0, 128, 80);
  g.strokeStyle = b;
  g.lineWidth = 4;
  g.strokeRect(6, 6, 116, 68);
  g.lineWidth = 2;
  g.strokeRect(14, 14, 100, 52);
  for (const [s, col] of [[24, b], [12, a]]) {
    g.fillStyle = col;
    g.save();
    g.translate(64, 40);
    g.rotate(Math.PI / 4);
    g.fillRect(-s / 2, -s / 2, s, s);
    g.restore();
  }
  g.fillStyle = b;
  for (let x = 22; x < 110; x += 12) {
    g.fillRect(x, 20, 3, 3);
    g.fillRect(x, 57, 3, 3);
  }
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
    g.fillRect(Math.random() * 128, Math.random() * 80, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (artCache[key] = t);
}
let _aoTex = null, _blotch = null;
function aoGradTex() {
  if (_aoTex) return _aoTex;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 64, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 64);
  _aoTex = new THREE.CanvasTexture(c);
  return _aoTex;
}
function blotchTex() {
  if (_blotch) return _blotch;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  _blotch = new THREE.CanvasTexture(c);
  return _blotch;
}
const _geoCache = {};
function bgeo(w, h, d) {
  const k = w.toFixed(2) + '|' + h + '|' + d;
  return _geoCache[k] || (_geoCache[k] = new THREE.BoxGeometry(w, h, d));
}
function sconceAt(world, x, y, z, nx, nz, color, light, torch = false) {
  const ry = nx ? Math.PI / 2 : 0;
  const base = new THREE.Mesh(bgeo(0.14, 0.24, 0.08), mat(torch ? '#3a2a1a' : '#2a2018'));
  base.position.set(x, y - 0.1, z);
  base.rotation.y = ry;
  world.addMesh(base);
  const arm = new THREE.Mesh(bgeo(0.04, 0.04, 0.22), mat('#2a2018'));
  arm.position.set(x + nx * 0.11, y, z + nz * 0.11);
  arm.rotation.y = ry;
  world.addMesh(arm);
  const bulb = new THREE.Mesh(torch ? new THREE.ConeGeometry(0.07, 0.2, 6) : new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color }));
  bulb.position.set(x + nx * 0.22, y + 0.08, z + nz * 0.22);
  world.addMesh(bulb);
  if (torch) world.animated.push((t) => bulb.scale.setScalar(1 + Math.sin(t * 13 + x) * 0.15 + Math.sin(t * 7.3 + z) * 0.1));
  if (light) {
    const l = new THREE.PointLight(color, torch ? 3 : 2, 5, 1.8);
    l.position.set(bulb.position.x + nx * 0.1, bulb.position.y, bulb.position.z + nz * 0.1);
    world.addMesh(l);
    if (torch) world.animated.push((t) => (l.intensity = 3 + Math.sin(t * 11 + x) * 0.5 + Math.sin(t * 17 + z) * 0.3));
  }
}

export function decorateLevel(world, id) {
  const D = DECOR[id];
  if (!D) return;
  const b = world.bounds, h = world.ceilingY || 4;
  // inner wall lines: x0,z0,x1,z1, inward normal
  const sides = [
    [b.minX, b.minZ, b.maxX, b.minZ, 0, 1],
    [b.minX, b.maxZ, b.maxX, b.maxZ, 0, -1],
    [b.minX, b.minZ, b.minX, b.maxZ, 1, 0],
    [b.maxX, b.minZ, b.maxX, b.maxZ, -1, 0],
  ];
  const add = (geo, m, x, y, z, ry = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    o.receiveShadow = true;
    world.addMesh(o);
    return o;
  };
  if (D.trim) {
    const tm = mat(D.trim, { map: Tex.planks(D.trim) });
    for (const [x0, z0, x1, z1, nx, nz] of sides) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const cx = (x0 + x1) / 2 + nx * 0.03, cz = (z0 + z1) / 2 + nz * 0.03, ry = nx ? Math.PI / 2 : 0;
      add(bgeo(len, 0.16, 0.06), tm, cx, 0.08, cz, ry); // baseboard
      add(bgeo(len, 0.12, 0.1), tm, cx, h - 0.06, cz, ry); // crown molding
      add(bgeo(len, 0.06, 0.05), tm, cx, D.rail, cz, ry); // rail where the wall material changes
    }
  }
  const free = (x, y, z, nx, nz) => !world.pointInSolid(x + nx * 0.35, y, z + nz * 0.35, 0.3) && !world.pointInSolid(x + nx * 0.35, 1.2, z + nz * 0.35, 0.3);
  const frameM = D.glow ? mat(id === 'arcade' ? '#ff40c0' : '#60d0ff', { emissive: id === 'arcade' ? 0xff40c0 : 0x60d0ff, ei: 1.1 }) : mat('#5a3a14', { map: Tex.planks('#5a3a14') });
  let seed = 0, sconces = 0;
  for (const [x0, z0, x1, z1, nx, nz] of sides) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ry = nx ? (nx > 0 ? Math.PI / 2 : -Math.PI / 2) : nz > 0 ? 0 : Math.PI;
    if (D.torch) {
      const n = Math.floor(len / 7);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        if (sconces >= 8 || !free(x, 2.2, z, nx, nz)) continue;
        sconceAt(world, x + nx * 0.1, 2.2, z + nz * 0.1, nx, nz, D.sconce, sconces < 4, true);
        sconces++;
      }
      continue;
    }
    const n = Math.floor(len / 4);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5 + rand(-0.12, 0.12)) / n;
      const x = x0 + (x1 - x0) * t + nx * 0.06, z = z0 + (z1 - z0) * t + nz * 0.06;
      const y = Math.min(h - 1, 2.15);
      if (!free(x, y, z, nx, nz)) continue;
      if (i % 2 === 0) {
        const fw = rand(0.9, 1.3), fh = fw * 0.75;
        add(bgeo(fw + 0.14, fh + 0.14, 0.06), frameM, x, y, z, ry);
        const tex = paintingTex(D.art, seed++ % 6);
        const art = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, emissive: D.glow ? 0xffffff : 0x000000, emissiveMap: D.glow ? tex : null, emissiveIntensity: 0.5 }));
        art.position.set(x + nx * 0.035, y, z + nz * 0.035);
        art.rotation.y = ry;
        world.addMesh(art);
      } else if (sconces < 6) {
        sconceAt(world, x, y + 0.1, z, nx, nz, D.sconce, sconces < 3);
        sconces++;
      }
    }
  }
  // depth: soft dark gradients where walls meet floor and ceiling, plus some grime on the floor
  const grad = aoGradTex();
  const aoM = new THREE.MeshBasicMaterial({ map: grad, transparent: true, depthWrite: false, color: 0x000000, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -1 });
  for (const [x0, z0, x1, z1, nx, nz] of sides) {
    const len = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const ry = nx ? (nx > 0 ? Math.PI / 2 : -Math.PI / 2) : nz > 0 ? 0 : Math.PI;
    const wallAO = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.9), aoM);
    wallAO.position.set(cx + nx * 0.02, 0.45, cz + nz * 0.02);
    wallAO.rotation.y = ry;
    world.addMesh(wallAO);
    const floorAO = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.1), aoM);
    floorAO.rotation.set(-Math.PI / 2, 0, ry);
    floorAO.position.set(cx + nx * 0.55, 0.015, cz + nz * 0.55);
    // gradient must run away from the wall
    floorAO.rotation.order = 'YXZ';
    floorAO.rotation.set(-Math.PI / 2, ry + Math.PI, 0);
    world.addMesh(floorAO);
    const ceilAO = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.7), aoM);
    ceilAO.position.set(cx + nx * 0.02, h - 0.35, cz + nz * 0.02);
    ceilAO.rotation.set(0, ry, Math.PI);
    world.addMesh(ceilAO);
  }
  const grime = new THREE.MeshBasicMaterial({ map: blotchTex(), transparent: true, depthWrite: false, color: 0x1a0f05, opacity: 0.32 });
  for (let k = 0; k < 14; k++) {
    const x = rand(b.minX + 1, b.maxX - 1), z = rand(b.minZ + 1, b.maxZ - 1), s = rand(0.6, 1.8);
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(s, s * rand(0.6, 1)), grime);
    gm.rotation.set(-Math.PI / 2, 0, rand(0, 6.28));
    gm.position.set(x, 0.012 + k * 0.0004, z);
    world.addMesh(gm);
  }
  // breakable glass dividers in open spots
  for (let k = 0, placed = 0; k < 120 && placed < (D.glass ?? 2); k++) {
    const len = rand(2, 2.8), rotY = chance(0.5) ? 0 : Math.PI / 2;
    const x = rand(b.minX + 3, b.maxX - 3), z = rand(b.minZ + 3, b.maxZ - 3);
    const ax = rotY ? 0.6 : len / 2 + 0.6, az = rotY ? len / 2 + 0.6 : 0.6;
    let ok = true;
    for (let dx = -1; dx <= 1 && ok; dx++) for (let dz = -1; dz <= 1 && ok; dz++) if (world.pointInSolid(x + dx * ax, 1, z + dz * az, 0.2) || world.pointInSolid(x + dx * ax, 0.2, z + dz * az, 0.2)) ok = false;
    if (!ok) continue;
    glassPane(world, x, z, len, rotY);
    placed++;
  }
  // rugs on open floor
  if (!D.rug) return;
  const rm = new THREE.MeshStandardMaterial({ map: rugTex(D.rug[0], D.rug[1]), roughness: 1 });
  for (let k = 0, placed = 0; k < 80 && placed < D.rugs; k++) {
    const rw = rand(2.4, 3.4), rd = rw * 0.62;
    const x = rand(b.minX + 2 + rw / 2, b.maxX - 2 - rw / 2), z = rand(b.minZ + 2 + rd / 2, b.maxZ - 2 - rd / 2);
    let ok = true;
    for (let dx = -1; dx <= 1 && ok; dx++)
      for (let dz = -1; dz <= 1 && ok; dz++) if (world.pointInSolid(x + (dx * rw) / 2, 0.3, z + (dz * rd) / 2, 0.15)) ok = false;
    if (!ok) continue;
    const r = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), rm);
    r.rotation.x = -Math.PI / 2;
    r.rotation.z = rand(-0.25, 0.25);
    r.position.set(x, 0.012, z);
    r.receiveShadow = true;
    world.addMesh(r);
    placed++;
  }
}

// ---------- interactive props: swinging lamps, saloon doors, breakable glass ----------
function propsOf(world) {
  return world.props || (world.props = { lamps: [], doors: [], glass: [] });
}
// lamps hang from a pivot so they can swing when things fly past
function hangLamp(world, pivot, y) {
  const P = propsOf(world);
  P.lamps.push({ pivot, ax: 0, az: 0, vx: 0, vz: 0, y, seed: rand(0, 10) });
  if (!world.pokeLamps)
    world.pokeLamps = (p, radius, power) => {
      for (const L of propsOf(world).lamps) {
        const dx = L.pivot.position.x - p.x, dz = L.pivot.position.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > radius) continue;
        const k = (1 - d / radius) * power * 1.6;
        L.vx += (dz / (d || 1)) * k + rand(-0.3, 0.3) * k;
        L.vz -= (dx / (d || 1)) * k + rand(-0.3, 0.3) * k;
      }
    };
}

const doorMat = () => mat('#7a4b2a', { map: Tex.planks('#7a4b2a') });
function doorLeaf(len) {
  const g = new THREE.Group();
  const m = doorMat();
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.05), m);
  frameTop.position.set(len / 2, 0.6, 0);
  const frameBot = frameTop.clone();
  frameBot.position.y = -0.6;
  const side = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.25, 0.06), m);
  side.position.set(len - 0.035, 0, 0);
  const hinge = side.clone();
  hinge.position.x = 0.035;
  g.add(frameTop, frameBot, side, hinge);
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(len - 0.14, 0.16, 0.025), m);
    slat.position.set(len / 2, -0.4 + i * 0.27, 0);
    slat.rotation.x = 0.35;
    g.add(slat);
  }
  // wavy saloon crest, iron hinges and a brass knob
  const crest = new THREE.Mesh(new THREE.BoxGeometry(len * 0.7, 0.12, 0.05), m);
  crest.position.set(len * 0.42, 0.7, 0);
  crest.rotation.z = -0.12;
  const iron = mat('#2a2a2e', { metal: 0.7, rough: 0.4 });
  for (const y of [0.45, -0.45]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.075), iron);
    h.position.set(0.08, y, 0);
    g.add(h);
  }
  const knob = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.1), mat('#d4a017', { metal: 0.8, rough: 0.3, emissive: '#3a2a00', ei: 0.4 }));
  knob.position.set(len - 0.12, 0.02, 0);
  g.add(crest, knob);
  g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  return g;
}
// swinging saloon doors in a doorway; axis 'x' = wall runs along x
function saloonDoors(world, c, along, w, axis) {
  const P = propsOf(world);
  const half = w / 2 - 0.04;
  const mk = (hingeOff, base) => {
    const pv = new THREE.Group();
    if (axis === 'x') pv.position.set(c + hingeOff, 1.15, along);
    else pv.position.set(along, 1.15, c + hingeOff);
    pv.rotation.y = base;
    pv.add(doorLeaf(half));
    world.addMesh(pv);
    return pv;
  };
  const d = axis === 'x'
    ? { L: mk(-w / 2, 0), R: mk(w / 2, Math.PI), baseL: 0, baseR: Math.PI, openDir: new THREE.Vector3(0, 0, -1) }
    : { L: mk(-w / 2, -Math.PI / 2), R: mk(w / 2, Math.PI / 2), baseL: -Math.PI / 2, baseR: Math.PI / 2, openDir: new THREE.Vector3(1, 0, 0) };
  d.center = axis === 'x' ? new THREE.Vector3(c, 0, along) : new THREE.Vector3(along, 0, c);
  d.lat = axis === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  d.w = w;
  d.o = 0;
  d.v = 0;
  P.doors.push(d);
}

const glassM = () => new THREE.MeshStandardMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2, envMapIntensity: 1.5, depthWrite: false, side: THREE.DoubleSide });
// free-standing glass divider on a wooden base
function glassPane(world, x, z, len, rotY) {
  const P = propsOf(world);
  const along = Math.abs(Math.sin(rotY)) > 0.5 ? 'z' : 'x';
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const wood = mat('#5a3a1a', { map: Tex.planks('#5a3a1a') });
  const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.5, 0.18), wood);
  base.position.y = 0.25;
  const top = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.1), wood);
  top.position.y = 2.1;
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.1, 0.1), wood);
  p1.position.set(-len / 2, 1.05, 0);
  const p2 = p1.clone();
  p2.position.x = len / 2;
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.08, 1.55), glassM());
  pane.position.y = 1.3;
  pane.renderOrder = 3;
  // light streak so the glass reads as glass
  const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
  streak.position.set(-len * 0.2, 1.3, 0.005);
  streak.rotation.z = 0.5;
  g.add(base, top, p1, p2, pane, streak);
  g.traverse((o) => o.isMesh && o !== pane && o !== streak && (o.castShadow = o.receiveShadow = true));
  world.addMesh(g);
  const hw = along === 'x' ? len / 2 : 0.09, hd = along === 'x' ? 0.09 : len / 2;
  const col = { minX: x - hw, maxX: x + hw, minY: 0, maxY: 2.15, minZ: z - hd, maxZ: z + hd, nav: true };
  world.colliders.push(col);
  P.glass.push({ g, pane, streak, top, col, len, along });
}

function shatter(game, G, pos, dir, who) {
  const W = game.world, P = propsOf(W);
  P.glass.splice(P.glass.indexOf(G), 1);
  G.g.remove(G.pane, G.streak, G.top);
  // keep only the low wooden base as an obstacle
  G.col.maxY = 0.5;
  const c = new THREE.Vector3(G.g.position.x, 1.3, G.g.position.z);
  game.particles.spawn(c, { count: 70, colors: [0xffffff, 0xd9f2ff, 0xbfe7ff], speed: 5, up: 2.5, size: 0.04, sizeVar: 0.8, life: 2.2, dir, spread: 0.9, glow: true, bounce: 0.3 });
  for (let i = 0; i < 6; i++) game.particles.decal(c.x + rand(-1, 1), c.z + rand(-1, 1), rand(0.2, 0.4), 0xdff4ff);
  Audio.play('glass', c, 2);
  Audio.play('crack', c, 1);
  game.particles.text(c.clone().add(new THREE.Vector3(0, 0.9, 0)), pick(['KLIRRRR!', 'DURCH DIE SCHEIBE!', 'SCHERBEN BRINGEN GLÜCK!', 'KLONK-KLIRR!']), '#bfe7ff', 1.3);
  game.comedy?.bonus('DURCH DIE SCHEIBE', 110, 12);
  game.items?.wakeNear(c, 2.5, 2);
  game.slowmo?.(0.35, 0.3);
  if (who && !who.isPlayer) {
    game.ach?.unlock('scheibe');
    who.hp -= 12;
  }
}

export function updateProps(game, dt) {
  const W = game.world, P = W.props;
  if (!P) return;
  const t = game.time;
  // lamps: damped pendulum + tiny idle sway
  for (const L of P.lamps) {
    L.vx += (-14 * L.ax - 0.9 * L.vx) * dt;
    L.vz += (-14 * L.az - 0.9 * L.vz) * dt;
    L.ax += L.vx * dt;
    L.az += L.vz * dt;
    L.ax = Math.max(-1.1, Math.min(1.1, L.ax));
    L.az = Math.max(-1.1, Math.min(1.1, L.az));
    L.pivot.rotation.x = L.ax + Math.sin(t * 0.7 + L.seed) * 0.015;
    L.pivot.rotation.z = L.az + Math.cos(t * 0.6 + L.seed) * 0.015;
  }
  const chars = [game.player, ...game.npcs];
  // flying stuff knocks lamps and breaks glass
  for (const it of game.items.list) {
    if (!it.flying) continue;
    for (const L of P.lamps) {
      const lp = L.pivot.position;
      if (Math.abs(it.pos.x - lp.x) < 0.5 && Math.abs(it.pos.z - lp.z) < 0.5 && Math.abs(it.pos.y - (lp.y - 0.74)) < 0.6) {
        L.vx += it.vel.z * 0.4;
        L.vz -= it.vel.x * 0.4;
        Audio.play('metal', lp, 0.6);
      }
    }
    for (const G of P.glass.slice()) {
      const c = G.col;
      if (it.pos.x > c.minX - 0.1 && it.pos.x < c.maxX + 0.1 && it.pos.z > c.minZ - 0.1 && it.pos.z < c.maxZ + 0.1 && it.pos.y > 0.5 && it.pos.y < 2.1) {
        shatter(game, G, it.pos.clone(), it.vel.clone().normalize(), it.thrownBy);
      }
    }
  }
  for (const n of chars) {
    if (!n || !n.pos) continue;
    const sp = Math.hypot(n.vel.x, n.vel.z);
    // airborne bodies brush past lamps
    if (!n.onGround && n !== game.player)
      for (const L of P.lamps) {
        const lp = L.pivot.position;
        if (Math.hypot(n.pos.x - lp.x, n.pos.z - lp.z) < 0.6 && n.pos.y + n.height > lp.y - 1.1) {
          L.vx += n.vel.z * 0.25;
          L.vz -= n.vel.x * 0.25;
        }
      }
    // knocked-back bodies go through glass
    if (n !== game.player && sp > 3.2 && (n.knockT > 0 || n.koed || !n.onGround))
      for (const G of P.glass.slice()) {
        const c = G.col, r = n.radius + 0.12;
        if (n.pos.x + r > c.minX && n.pos.x - r < c.maxX && n.pos.z + r > c.minZ && n.pos.z - r < c.maxZ) shatter(game, G, n.chestPos, new THREE.Vector3(n.vel.x, 0.3, n.vel.z).normalize(), n);
      }
  }
  // saloon doors
  for (const d of P.doors) {
    if (d.broken) continue;
    if (d.clamp) {
      // a head is stuck between the leaves: fun2 drives the angle
      d.L.rotation.y = d.baseL + d.o;
      d.R.rotation.y = d.baseR - d.o;
      continue;
    }
    let target = 0;
    for (const n of chars) {
      if (!n || !n.pos) continue;
      const rel = n.pos.clone().sub(d.center);
      const lat = Math.abs(rel.dot(d.lat)), s = rel.dot(d.openDir);
      if (lat > d.w / 2 + 0.25 || Math.abs(s) > 0.75) continue;
      const sp = Math.hypot(n.vel.x, n.vel.z);
      if (sp > 5.5 && n !== game.player && (n.knockT > 0 || n.koed)) {
        breakDoors(game, d, new THREE.Vector3(n.vel.x, 0, n.vel.z).normalize());
        break;
      }
      const amt = 1.45 * Math.min(1, (0.85 - Math.abs(s)) / 0.5);
      const want = s < 0 ? amt : -amt;
      if (Math.abs(want) > Math.abs(target)) target = want;
    }
    if (d.broken) continue;
    if (target && Math.abs(target) > Math.abs(d.o) * 0.98) {
      const before = d.o;
      d.o += (target - d.o) * Math.min(1, dt * 18);
      d.v = (d.o - before) / Math.max(dt, 1e-4);
      if (Math.abs(before) < 0.15 && Math.abs(d.o) >= 0.15) Audio.play('wood', d.center, 0.35);
    } else {
      const prevO = d.o;
      d.v += (-38 * d.o - 2.4 * d.v) * dt;
      d.o += d.v * dt;
      // the leaves clack against each other when they swing through the middle fast
      if (Math.sign(prevO) !== Math.sign(d.o) && Math.abs(d.v) > 3.5) Audio.play('wood', d.center, Math.min(1.4, Math.abs(d.v) / 8));
    }
    if (Math.abs(d.o) > 0.25 && !d.creaked) {
      d.creaked = true;
      Audio.play('squeak', d.center, 0.35);
    } else if (Math.abs(d.o) < 0.05) d.creaked = false;
    d.L.rotation.y = d.baseL + d.o;
    d.R.rotation.y = d.baseR - d.o;
  }
}

function breakDoors(game, d, dir) {
  d.broken = true;
  for (const leaf of [d.L, d.R]) {
    const wp = leaf.getWorldPosition(new THREE.Vector3());
    const wq = leaf.getWorldQuaternion(new THREE.Quaternion());
    leaf.parent.remove(leaf);
    game.scene.add(leaf);
    leaf.position.copy(wp);
    leaf.quaternion.copy(wq);
    game.debris.push({ obj: leaf, vel: dir.clone().multiplyScalar(rand(5, 8)).add(new THREE.Vector3(rand(-1, 1), rand(2, 4), rand(-1, 1))), ang: new THREE.Vector3(rand(-8, 8), 0, rand(-8, 8)) });
  }
  game.particles.spawn(d.center.clone().setY(1.2), { count: 30, colors: [0x7a4b2a, 0x5a3a1a, 0x9a6b3a], speed: 4, up: 2, size: 0.05, life: 2, dir });
  Audio.play('wood', d.center, 1.6);
  game.particles.text(d.center.clone().setY(2.3), pick(['KRAWUMM!', 'TÜR AUF!', 'ANGEKLOPFT!']), '#ffd27a', 1.3);
  game.comedy?.bonus('TÜRÖFFNER', 80, 8);
  game.ach?.unlock('tuer');
}
