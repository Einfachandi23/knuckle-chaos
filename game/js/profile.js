// Player profile: chosen look + experience points / level with unlockable cosmetics.
import * as THREE from 'three';
import { buildCharacter, applyPose, resetPose } from './character.js';
import { MAT_ARGS, mat } from './util.js';

const KEY = 'kc_profile';
export const OPTIONS = {
  build: { label: 'Statur', items: [['normal', 'Normal'], ['thin', 'Schmal'], ['buff', 'Muskelpaket', 3], ['fat', 'Bierbauch', 5], ['huge', 'Schrank', 10]] },
  skin: { label: 'Hautfarbe', items: [['#f1c9a5', 'Hell'], ['#ffdbb5', 'Sehr hell'], ['#e0ac7e', 'Mittel'], ['#d9a066', 'Sonnengebräunt'], ['#c68642', 'Bronze'], ['#8d5524', 'Dunkel'], ['#5c3a1e', 'Sehr dunkel'], ['#7ec850', 'Alien-Grün', 12]] },
  hairStyle: { label: 'Frisur', items: [['short', 'Kurz'], ['spiky', 'Stachelig'], ['long', 'Lang'], ['bald', 'Glatze'], ['ponytail', 'Pferdeschwanz', 3], ['mohawk', 'Irokese', 4], ['afro', 'Afro', 6], ['braids', 'Zöpfe', 8]] },
  hair: { label: 'Haarfarbe', items: [['#1c1209', 'Schwarz'], ['#3b2414', 'Dunkelbraun'], ['#6b4423', 'Braun'], ['#b5895b', 'Hellbraun'], ['#e8c66a', 'Blond'], ['#9a2f12', 'Rot'], ['#d8d8d8', 'Grau'], ['#2bf3ff', 'Neonblau', 5], ['#ff3fa4', 'Pink', 7], ['#7dff3b', 'Giftgrün', 9]] },
  beard: { label: 'Bart', items: [['none', 'Kein Bart'], ['mustache', 'Schnauzer'], ['goatee', 'Kinnbart', 2], ['full', 'Vollbart', 3], ['long', 'Rauschebart', 7]] },
  glasses: { label: 'Brille', items: [['none', 'Keine'], ['glasses', 'Brille'], ['sunglasses', 'Sonnenbrille', 5], ['eyepatch', 'Augenklappe', 9]] },
  hat: { label: 'Kopfbedeckung', items: [['none', 'Nichts'], ['cap', 'Mütze'], ['beanie', 'Wollmütze', 2], ['bandana', 'Bandana', 3], ['headband', 'Stirnband', 4], ['cowboy', 'Cowboyhut', 5], ['tricorn', 'Dreispitz', 6], ['captain', 'Kapitänsmütze', 7], ['tophat', 'Zylinder', 8], ['chef', 'Kochmütze', 9], ['sombrero', 'Sombrero', 10], ['helmet', 'Helm', 11], ['crown', 'Krone', 13]] },
  shirt: { label: 'Shirt', items: [['#c0392b', 'Rot'], ['#2a7fd4', 'Blau'], ['#2f9a4a', 'Grün'], ['#f1f1f1', 'Weiß'], ['#222222', 'Schwarz'], ['#ffd23b', 'Gelb', 2], ['#8e44ad', 'Lila', 4], ['#ff7a3b', 'Orange', 6], ['#ff3fa4', 'Pink', 8]] },
  outfit: { label: 'Outfit', items: [['', 'Nur Shirt'], ['jacket', 'Lederjacke', 2], ['vest', 'Weste', 3], ['suspenders', 'Hosenträger', 4], ['tie', 'Krawatte', 5], ['apron', 'Schürze', 6], ['lederhose', 'Lederhose', 8], ['neon', 'Neonstreifen', 11]] },
  pants: { label: 'Hose', items: [['#2b2b33', 'Anthrazit'], ['#3b5a8a', 'Jeans'], ['#5a3a1a', 'Braun'], ['#1a1a1a', 'Schwarz'], ['#6b6b60', 'Khaki', 3], ['#a01818', 'Rot', 6]] },
};

const DEFAULT = { build: 'normal', skin: '#e0ac7e', hairStyle: 'short', hair: '#3b2414', beard: 'none', glasses: 'none', hat: 'none', shirt: '#c0392b', outfit: '', pants: '#2b2b33', xp: 0 };

export function loadProfile() {
  try {
    return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULT };
  }
}
export function saveProfile(p) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {}
}
export const levelOf = (xp) => Math.floor(Math.sqrt((xp || 0) / 120)) + 1;
export const xpFor = (lvl) => (lvl - 1) * (lvl - 1) * 120;

// the look object character.js understands (also sent to the multiplayer partner)
export function lookOf(p) {
  const outfit = p.outfit === 'lederhose' ? ['lederhose', 'suspenders'] : p.outfit ? [p.outfit] : [];
  return {
    build: p.build, skin: p.skin, hairStyle: p.hairStyle, hair: p.hair, beard: p.beard, glasses: p.glasses,
    hat: p.hat, hatColor: '#2a2a2a', shirt: p.shirt, pants: p.pants, outfit, jacketColor: '#3a2416', vestColor: '#1d1d1d',
    sleeves: p.outfit === 'lederhose' ? 'short' : 'long', shoes: '#1a1a1a',
  };
}
// only accept known keys/values from the network
export function sanitizeLook(l) {
  if (!l || typeof l !== 'object') return null;
  const p = { ...DEFAULT };
  for (const k of Object.keys(OPTIONS)) {
    if (k === 'outfit') continue;
    if (OPTIONS[k].items.some((it) => it[0] === l[k])) p[k] = l[k];
  }
  const o = Array.isArray(l.outfit) ? l.outfit[0] || '' : '';
  if (OPTIONS.outfit.items.some((it) => it[0] === o)) p.outfit = o;
  return lookOf(p);
}

// experience after a round; returns { gained, before, after, unlocked: [names] }
export function grantXP(stats, score, won) {
  const p = loadProfile();
  const gained = Math.round((stats.kos || 0) * 15 + (score || 0) / 15 + (stats.finishers || 0) * 25 + (won ? 150 : 40));
  const before = levelOf(p.xp);
  p.xp = (p.xp || 0) + gained;
  const after = levelOf(p.xp);
  saveProfile(p);
  const unlocked = [];
  if (after > before)
    for (const [k, o] of Object.entries(OPTIONS)) for (const it of o.items) if (it[2] && it[2] > before && it[2] <= after) unlocked.push(`${it[1]} (${o.label})`);
  return { gained, before, after, unlocked, xp: p.xp };
}

// first-person arms in the chosen skin and shirt colour
const VM_MAP = { '#e0ac7e': 'skin', '#c98f63': 'skinD', '#d9a271': 'skinD', '#5b3a22': 'shirt', '#3d2716': 'shirtD' };
export function applyViewmodelLook(player, p = loadProfile()) {
  const shade = (c, d) => '#' + new THREE.Color(c).offsetHSL(0, 0, d).getHexString();
  const cols = { skin: p.skin, skinD: shade(p.skin, -0.08), shirt: p.shirt, shirtD: shade(p.shirt, -0.12) };
  player.vm?.traverse((o) => {
    if (!o.isMesh) return;
    const a = MAT_ARGS.get(o.material);
    const base = o.userData.vmBase || (a && VM_MAP[a[0]] ? a[0] : null);
    if (!base) return;
    o.userData.vmBase = base;
    o.material = mat(cols[VM_MAP[base]], a ? a[1] : {});
  });
}

// ---------------------------------------------------------------- editor screen
let preview = null;
export function setupEditor(game) {
  const btn = document.getElementById('btnLook');
  if (!btn) return;
  btn.onclick = () => {
    game.showScreen('look');
    openEditor(game);
  };
  document.getElementById('btnLookBack').onclick = () => {
    closeEditor();
    game.showScreen('title');
  };
  document.getElementById('btnLookRandom').onclick = () => {
    const p = loadProfile(), lvl = levelOf(p.xp);
    for (const [k, o] of Object.entries(OPTIONS)) {
      const ok = o.items.filter((it) => !it[2] || it[2] <= lvl);
      p[k] = ok[Math.floor(Math.random() * ok.length)][0];
    }
    saveProfile(p);
    renderRows(game);
  };
}
function openEditor(game) {
  renderRows(game);
  const cv = document.getElementById('lookCanvas');
  if (!preview) {
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff2e0, 0x40304a, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(2, 4, 3);
    scene.add(sun);
    const cam = new THREE.PerspectiveCamera(32, cv.clientWidth / cv.clientHeight || 0.75, 0.1, 50);
    cam.position.set(0, 1.25, 4.6);
    cam.lookAt(0, 1.0, 0);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.08, 32), new THREE.MeshLambertMaterial({ color: 0x2c2438 }));
    floor.position.y = -0.04;
    scene.add(floor);
    preview = { r, scene, cam, char: null, t: 0, run: false };
  }
  preview.run = true;
  rebuildPreview();
  const loop = () => {
    if (!preview.run) return;
    requestAnimationFrame(loop);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.floor(w * preview.r.getPixelRatio()) || cv.height !== Math.floor(h * preview.r.getPixelRatio())) {
      preview.r.setSize(w, h, false);
      preview.cam.aspect = w / h;
      preview.cam.updateProjectionMatrix();
    }
    preview.t += 0.016;
    if (preview.char) {
      preview.char.root.rotation.y = Math.sin(preview.t * 0.6) * 0.9;
      const p = resetPose(preview.char.pose);
      p.lsx = -0.9;
      p.lex = -1.9;
      p.rsx = -0.8 + Math.sin(preview.t * 3) * 0.15;
      p.rex = -1.7;
      p.by = Math.abs(Math.sin(preview.t * 2)) * 0.02;
      applyPose(preview.char, 0.016);
    }
    preview.r.render(preview.scene, preview.cam);
  };
  loop();
}
function closeEditor() {
  if (preview) preview.run = false;
}
function rebuildPreview() {
  if (!preview) return;
  if (preview.char) preview.scene.remove(preview.char.root);
  preview.char = buildCharacter(lookOf(loadProfile()));
  preview.scene.add(preview.char.root);
}
function renderRows(game) {
  const p = loadProfile(), lvl = levelOf(p.xp);
  const next = xpFor(lvl + 1), cur = xpFor(lvl);
  document.getElementById('lookLevel').innerHTML = `LEVEL <b>${lvl}</b> <span style="opacity:.7">· ${p.xp} XP · nächstes Level bei ${next} XP</span>`;
  document.getElementById('lookXp').style.width = Math.min(100, ((p.xp - cur) / Math.max(1, next - cur)) * 100) + '%';
  const box = document.getElementById('lookRows');
  box.innerHTML = '';
  for (const [k, o] of Object.entries(OPTIONS)) {
    const items = o.items;
    const idx = Math.max(0, items.findIndex((it) => it[0] === p[k]));
    const unlockedCount = items.filter((it) => !it[2] || it[2] <= lvl).length;
    const row = document.createElement('div');
    row.className = 'lookRow';
    const isCol = String(items[idx][0]).startsWith('#');
    row.innerHTML = `<span class="ll">${o.label}</span><button class="la">◀</button><span class="lv">${isCol ? `<i style="background:${items[idx][0]}"></i>` : ''}${items[idx][1]}</span><button class="la">▶</button><span class="lc">${unlockedCount}/${items.length}</span>`;
    const [prev, nextB] = row.querySelectorAll('button');
    const step = (dir) => {
      let i = idx;
      for (let n = 0; n < items.length; n++) {
        i = (i + dir + items.length) % items.length;
        const it = items[i];
        if (!it[2] || it[2] <= lvl) break;
      }
      const pp = loadProfile();
      pp[k] = items[i][0];
      saveProfile(pp);
      renderRows(game);
    };
    prev.onclick = () => step(-1);
    nextB.onclick = () => step(1);
    // locked preview list
    const locked = items.filter((it) => it[2] && it[2] > lvl).slice(0, 3);
    if (locked.length) {
      const lk = document.createElement('div');
      lk.className = 'lookLocked';
      lk.textContent = '🔒 ' + locked.map((it) => `${it[1]} (Lv ${it[2]})`).join(' · ');
      row.appendChild(lk);
    }
    box.appendChild(row);
  }
  rebuildPreview();
  applyViewmodelLook(game.player);
}
