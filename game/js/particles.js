import * as THREE from 'three';
import { rand, pick, box, STYLE } from './util.js';

const MAX = 2500;
const MAX_DECALS = 350;

const TEXT_CACHE = new Map();
function makeTextTex(str, color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.font = '900 72px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 12;
  g.strokeStyle = '#111';
  g.strokeText(str, 128, 64);
  g.fillStyle = color;
  g.fillText(str, 128, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Particles {
  constructor(scene, world) {
    this.world = world;
    this.scene = scene;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, m, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    scene.add(this.mesh);
    // glowing particles (sparks, stars) — unlit
    const gm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.glow = new THREE.InstancedMesh(geo, gm, 600);
    this.glow.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(600 * 3), 3);
    this.glow.layers.set(1);
    this.glow.count = 0;
    this.glow.frustumCulled = false;
    scene.add(this.glow);
    this.list = [];
    this.glist = [];
    // decals
    const dg = new THREE.BoxGeometry(1, 0.01, 1);
    this.decals = new THREE.InstancedMesh(dg, new THREE.MeshLambertMaterial({ color: 0xffffff }), MAX_DECALS);
    this.decals.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DECALS * 3), 3);
    this.decals.count = 0;
    this.decals.receiveShadow = true;
    this.decals.frustumCulled = false;
    scene.add(this.decals);
    this.decalIdx = 0;
    this.dummy = new THREE.Object3D();
    this.col = new THREE.Color();
    this.texts = [];
    this.wallDecals = [];
    this.gore = 'blut'; // 'blut' | 'konfetti' | 'aus'
  }
  clear() {
    this.list.length = 0;
    this.glist.length = 0;
    this.mesh.count = 0;
    this.glow.count = 0;
    this.decals.count = 0;
    this.decalIdx = 0;
    for (const t of this.texts) this.scene.remove(t.sprite);
    for (const w of this.wallDecals) this.scene.remove(w);
    this.wallDecals.length = 0;
    this.texts.length = 0;
  }
  spawn(pos, { count = 8, color = 0xffffff, colors = null, speed = 3, up = 2, size = 0.06, sizeVar = 0.5, life = 1.2, gravity = 14, glow = false, spread = 1, dir = null, bounce = 0.3 } = {}) {
    const arr = glow ? this.glist : this.list;
    const cap = glow ? 600 : MAX;
    for (let i = 0; i < count; i++) {
      if (arr.length >= cap) arr.shift();
      const v = new THREE.Vector3(rand(-1, 1) * spread, rand(0.2, 1), rand(-1, 1) * spread).normalize().multiplyScalar(speed * rand(0.4, 1));
      v.y += up * rand(0.5, 1);
      if (dir) v.addScaledVector(dir, speed * rand(0.3, 1));
      arr.push({
        p: pos.clone().add(new THREE.Vector3(rand(-0.08, 0.08), rand(-0.08, 0.08), rand(-0.08, 0.08))),
        v,
        r: new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)),
        rv: new THREE.Vector3(rand(-10, 10), rand(-10, 10), rand(-10, 10)),
        s: size * (1 + rand(-sizeVar, sizeVar)),
        life: life * rand(0.6, 1.2),
        max: life,
        c: new THREE.Color(colors ? pick(colors) : color),
        g: gravity,
        b: bounce,
        rest: false,
      });
    }
  }
  // gore-aware hit spray
  blood(pos, dir, amount = 1) {
    if (STYLE.voxel) amount *= 1.6; // cartoon-sized cube gore
    if (this.gore === 'aus') {
      this.spawn(pos, { count: Math.round(5 * amount), color: 0xffffff, speed: 2, size: 0.04, life: 0.4, glow: true, gravity: 2 });
      return;
    }
    const konf = this.gore === 'konfetti';
    const colors = konf ? [0xff3b6b, 0xffd23b, 0x3bd1ff, 0x7dff3b, 0xc33bff] : [0x9a0e0e, 0xb31616, 0x7a0a0a];
    this.spawn(pos, { count: Math.round(18 * amount), colors, speed: 3.8 * amount, up: 1.6, size: konf ? 0.05 : 0.055, life: 2.2, dir, bounce: 0.1 });
    // fine mist
    this.spawn(pos, { count: Math.round(10 * amount), colors, speed: 2.2, up: 0.8, size: 0.022, life: 0.7, dir, gravity: 6 });
    if (Math.random() < 0.6 * amount) this.decal(pos.x + dir.x * 0.5 + rand(-0.3, 0.3), pos.z + dir.z * 0.5 + rand(-0.3, 0.3), rand(0.25, 0.6) * amount);
  }
  // blood that lands on walls and furniture in the direction of the hit
  wallSplat(p, dir, size = 1, color = null) {
    if ((this.gore !== 'blut' && this.gore !== 'konfetti') || !dir) return;
    const d = dir.clone().setY(0);
    if (d.lengthSq() < 0.01) return;
    d.normalize();
    const q = p.clone();
    for (let s = 0; s < 32; s++) {
      q.addScaledVector(d, 0.1);
      const c = this.world.pointInSolid(q.x, q.y, q.z, 0);
      if (!c) continue;
      const dx1 = q.x - c.minX, dx2 = c.maxX - q.x, dz1 = q.z - c.minZ, dz2 = c.maxZ - q.z;
      const m = Math.min(dx1, dx2, dz1, dz2);
      let px = q.x, pz = q.z, alongX = true;
      if (m === dx1) { px = c.minX - 0.006; alongX = false; }
      else if (m === dx2) { px = c.maxX + 0.006; alongX = false; }
      else if (m === dz1) pz = c.minZ - 0.006;
      else pz = c.maxZ + 0.006;
      const konf = this.gore === 'konfetti';
      const cols = konf ? ['#ff3b6b', '#ffd23b', '#3bd1ff', '#7dff3b'] : color ? ['#' + new THREE.Color(color).getHexString()] : ['#7a0606', '#9a0d0d', '#5a0404'];
      const n = Math.round(3 + size * 4);
      for (let k = 0; k < n; k++) {
        const w = rand(0.06, 0.22) * size, h = w * rand(0.6, 1.3);
        const off = rand(-0.35, 0.35) * size, oy = rand(-0.3, 0.3) * size;
        const y = Math.max(c.minY + h / 2, Math.min(c.maxY - h / 2, q.y + oy));
        const col = pick(cols);
        const m1 = box(alongX ? w : 0.008, h, alongX ? 0.008 : w, col, { cast: false, receive: false });
        m1.position.set(alongX ? px + off : px, y, alongX ? pz : pz + off);
        this.scene.add(m1);
        this.wallDecals.push(m1);
        if (!konf && Math.random() < 0.6) {
          const dl = rand(0.12, 0.45) * size;
          const dr = box(alongX ? 0.018 : 0.008, dl, alongX ? 0.008 : 0.018, col, { cast: false, receive: false });
          dr.position.set(m1.position.x, Math.max(c.minY + dl / 2, y - dl / 2), m1.position.z);
          this.scene.add(dr);
          this.wallDecals.push(dr);
        }
      }
      while (this.wallDecals.length > 220) this.scene.remove(this.wallDecals.shift());
      return;
    }
  }
  decal(x, z, size, color = null) {
    if (this.gore === 'aus') return;
    const konf = this.gore === 'konfetti';
    const y = this.world.groundHeight(x, z, 0.1, 5, 10) + 0.006 + this.decalIdx * 0.00002;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, rand(0, 6.28), 0);
    this.dummy.scale.set(size, 1, size * rand(0.6, 1));
    this.dummy.updateMatrix();
    const i = this.decalIdx % MAX_DECALS;
    this.decals.setMatrixAt(i, this.dummy.matrix);
    this.col.set(color ?? (konf ? pick([0xff3b6b, 0xffd23b, 0x3bd1ff, 0x7dff3b]) : 0x6a0808));
    this.decals.setColorAt(i, this.col);
    this.decalIdx++;
    this.decals.count = Math.min(this.decalIdx, MAX_DECALS);
    this.decals.instanceMatrix.needsUpdate = true;
    this.decals.instanceColor.needsUpdate = true;
  }
  // comic onomatopoeia
  text(pos, str, color = '#ffe14a', scale = 1) {
    const key = str + '|' + color;
    let tex = TEXT_CACHE.get(key);
    if (tex) {
      TEXT_CACHE.delete(key);
      TEXT_CACHE.set(key, tex); // most recently used goes to the end
    } else {
      tex = makeTextTex(str, color);
      TEXT_CACHE.set(key, tex);
      if (TEXT_CACHE.size > 96) {
        const [oldKey, old] = TEXT_CACHE.entries().next().value;
        TEXT_CACHE.delete(oldKey);
        old.userData.evicted = true;
        if (!old.userData.users) old.dispose();
      }
    }
    tex.userData.users = (tex.userData.users || 0) + 1;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.renderOrder = 999;
    sp.position.copy(pos);
    sp.scale.set(0.9 * scale, 0.45 * scale, 1);
    sp.material.rotation = rand(-0.3, 0.3);
    sp.layers.set(1); // FX layer: invisible to the ambient-occlusion pass
    this.scene.add(sp);
    this.texts.push({ sprite: sp, life: 0.7, max: 0.7, s: scale, cached: true });
  }
  textOld(pos, str, color = '#ffe14a', scale = 1) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d');
    g.font = '900 72px Impact, "Arial Black", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 12;
    g.strokeStyle = '#111';
    g.strokeText(str, 128, 64);
    g.fillStyle = color;
    g.fillText(str, 128, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.renderOrder = 999;
    sp.position.copy(pos);
    sp.scale.set(0.9 * scale, 0.45 * scale, 1);
    sp.material.rotation = rand(-0.3, 0.3);
    sp.layers.set(1); // FX layer: invisible to the ambient-occlusion pass
    this.scene.add(sp);
    this.texts.push({ sprite: sp, life: 0.7, max: 0.7, s: scale });
  }
  // flat pressure ring across the floor
  shockRing(pos, radius = 3) {
    const geo = new THREE.RingGeometry(0.8, 1, 40);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.layers.set(1);
    const y = this.world.groundHeight(pos.x, pos.z, 0.1, pos.y + 0.3, 1) + 0.03;
    m.position.set(pos.x, y, pos.z);
    this.scene.add(m);
    this.texts.push({ sprite: m, life: 0.45, max: 0.45, s: radius, shock: true });
  }
  // dark body-shaped dent where someone hit the wall
  wallSilhouette(p, dir) {
    if (!dir) return;
    const d = dir.clone().setY(0);
    if (d.lengthSq() < 0.01) return;
    d.normalize();
    const q = p.clone();
    for (let s = 0; s < 14; s++) {
      q.addScaledVector(d, 0.1);
      const c = this.world.pointInSolid(q.x, q.y, q.z, 0);
      if (!c) continue;
      const dx1 = q.x - c.minX, dx2 = c.maxX - q.x, dz1 = q.z - c.minZ, dz2 = c.maxZ - q.z;
      const mn = Math.min(dx1, dx2, dz1, dz2);
      let px = q.x, pz = q.z, alongX = true;
      if (mn === dx1) { px = c.minX - 0.007; alongX = false; }
      else if (mn === dx2) { px = c.maxX + 0.007; alongX = false; }
      else if (mn === dz1) pz = c.minZ - 0.007;
      else pz = c.maxZ + 0.007;
      const col = '#2a1c14';
      const mk = (w, h, y, off = 0) => {
        const m = box(alongX ? w : 0.01, h, alongX ? 0.01 : w, col, { cast: false, receive: false, round: false });
        m.position.set(alongX ? px + off : px, Math.max(c.minY + h / 2, Math.min(c.maxY - h / 2, y)), alongX ? pz : pz + off);
        this.scene.add(m);
        this.wallDecals.push(m);
      };
      const y0 = p.y + 0.25;
      mk(0.28, 0.3, y0 + 0.3);
      mk(0.62, 0.28, y0);
      mk(0.12, 0.45, y0 - 0.2, -0.3);
      mk(0.12, 0.45, y0 - 0.2, 0.3);
      return;
    }
  }
  // spectator score board ("10!") following a character
  sign(target, text) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = '#fffaf0';
    g.fillRect(6, 6, 116, 64);
    g.lineWidth = 6;
    g.strokeStyle = '#111';
    g.strokeRect(6, 6, 116, 64);
    g.fillStyle = '#111';
    g.fillRect(60, 70, 8, 26);
    g.font = '900 46px Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#d61f1f';
    g.fillText(text, 64, 40);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sp.scale.set(0.7, 0.52, 1);
    sp.layers.set(1); // FX layer: invisible to the ambient-occlusion pass
    this.scene.add(sp);
    this.texts.push({ sprite: sp, life: 2.6, max: 2.6, s: 1, follow: target });
  }

  // jagged comic impact star
  burst(pos, size = 1) {
    if (!this.burstTex) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const star = (r0, r1, n, fill, stroke) => {
        g.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const a = (i / (n * 2)) * Math.PI * 2;
          const r = i % 2 ? r0 : r1 * (0.85 + Math.random() * 0.3);
          g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
        }
        g.closePath();
        g.fillStyle = fill;
        g.fill();
        if (stroke) {
          g.lineWidth = 5;
          g.strokeStyle = stroke;
          g.stroke();
        }
      };
      star(30, 60, 11, '#ff3b1f', '#140808');
      star(18, 40, 9, '#ffd23b', null);
      star(8, 18, 7, '#ffffff', null);
      this.burstTex = new THREE.CanvasTexture(c);
      this.burstTex.colorSpace = THREE.SRGBColorSpace;
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.burstTex, transparent: true, depthTest: false }));
    sp.position.copy(pos);
    sp.material.rotation = Math.random() * 6.28;
    sp.renderOrder = 997;
    sp.layers.set(1); // FX layer: invisible to the ambient-occlusion pass
    this.scene.add(sp);
    this.texts.push({ sprite: sp, life: 0.16, max: 0.16, s: size * 0.9, ring: true });
  }

  // expanding impact ring (sprite)
  ring(pos, size = 1, color = 0xffffff) {
    if (!this.ringTex) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 30, 64, 64, 62);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.7, 'rgba(255,255,255,0.9)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
      this.ringTex = new THREE.CanvasTexture(c);
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ringTex, color, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
    sp.position.copy(pos);
    sp.renderOrder = 998;
    sp.layers.set(1); // FX layer: invisible to the ambient-occlusion pass
    this.scene.add(sp);
    this.texts.push({ sprite: sp, life: 0.22, max: 0.22, s: size, ring: true });
  }
  update(dt) {
    const d = this.dummy;
    const upd = (arr, mesh) => {
      let n = 0;
      for (let i = arr.length - 1; i >= 0; i--) {
        const p = arr[i];
        p.life -= dt;
        if (p.life <= 0) {
          arr.splice(i, 1);
          continue;
        }
        if (!p.rest) {
          p.v.y -= p.g * dt;
          p.p.addScaledVector(p.v, dt);
          p.r.x += p.rv.x * dt;
          p.r.y += p.rv.y * dt;
          p.r.z += p.rv.z * dt;
          const gh = this.world.groundHeight(p.p.x, p.p.z, 0.02, p.p.y + 0.05, 0.3);
          if (p.p.y < gh + p.s * 0.5) {
            p.p.y = gh + p.s * 0.5;
            if (Math.abs(p.v.y) < 1.2) {
              p.rest = true;
              p.r.x = 0;
              p.r.z = 0;
            } else {
              p.v.y *= -p.b;
              p.v.x *= 0.6;
              p.v.z *= 0.6;
            }
          }
        }
      }
      for (const p of arr) {
        if (n >= mesh.instanceMatrix.count) break;
        const fade = Math.min(1, p.life / 0.3);
        d.position.copy(p.p);
        d.rotation.copy(p.r);
        d.scale.setScalar(p.s * fade);
        d.updateMatrix();
        mesh.setMatrixAt(n, d.matrix);
        mesh.setColorAt(n, p.c);
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    upd(this.list, this.mesh);
    upd(this.glist, this.glow);
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      const k = 1 - t.life / t.max;
      t.sprite.position.y += dt * 0.8;
      if (t.shock) {
        const s = 0.3 + k * t.s;
        t.sprite.scale.set(s, s, 1);
        t.sprite.material.opacity = 0.7 * (1 - k);
        if (t.life <= 0) {
          this.scene.remove(t.sprite);
          t.sprite.geometry.dispose();
          t.sprite.material.dispose();
          this.texts.splice(i, 1);
        }
        continue;
      }
      if (t.follow) {
        t.sprite.position.copy(t.follow.pos).add(new THREE.Vector3(0, t.follow.height + 0.55 + Math.sin(k * 30) * 0.03, 0));
        t.sprite.material.opacity = Math.min(1, t.life * 3);
        if (t.life <= 0) {
          this.scene.remove(t.sprite);
          t.sprite.material.map.dispose();
          t.sprite.material.dispose();
          this.texts.splice(i, 1);
        }
        continue;
      }
      if (t.ring) {
        const s = (0.15 + k * 1.1) * t.s;
        t.sprite.scale.set(s, s, 1);
        t.sprite.material.opacity = 1 - k;
        t.sprite.position.y -= dt * 0.8;
        if (t.life <= 0) {
          this.scene.remove(t.sprite);
          t.sprite.material.dispose();
          this.texts.splice(i, 1);
        }
        continue;
      }
      const pop = k < 0.15 ? k / 0.15 * 1.3 : 1.3 - (k - 0.15) * 0.4;
      t.sprite.scale.set(0.9 * t.s * pop, 0.45 * t.s * pop, 1);
      t.sprite.material.opacity = Math.min(1, t.life / 0.25);
      if (t.life <= 0) {
        this.scene.remove(t.sprite);
        const tx = t.sprite.material.map;
        if (t.cached) {
          tx.userData.users--;
          if (tx.userData.evicted && tx.userData.users <= 0) tx.dispose();
        } else tx.dispose();
        t.sprite.material.dispose();
        this.texts.splice(i, 1);
      }
    }
  }
}
