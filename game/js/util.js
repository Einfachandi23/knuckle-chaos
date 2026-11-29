import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const chance = (p) => Math.random() < p;
export const easeOut = (t) => 1 - (1 - t) * (1 - t);
export const easeIn = (t) => t * t;
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const angleDiff = (a, b) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
export const dampAngle = (a, b, rate, dt) => a + angleDiff(a, b) * (1 - Math.exp(-rate * dt));
// piecewise keyframe sampling: keys = [[t, value], ...] sorted by t, value number
export function sampleKeys(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1];
      const [t1, v1] = keys[i];
      const k = easeInOut((t - t0) / (t1 - t0));
      return v0 + (v1 - v0) * k;
    }
  }
  return keys[keys.length - 1][1];
}

// ---------- procedural pixel textures ----------
const texCache = new Map();
function canvasTex(key, size, draw, repeat = true) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const savedRandom = Math.random;
  {
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
    let a = h >>> 0;
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  draw(g, size);
  // smooth upscale + fine grain so surfaces look painted instead of pixelated
  const S = Math.max(128, size * 4);
  const c2 = document.createElement('canvas');
  c2.width = c2.height = S;
  const g2 = c2.getContext('2d');
  g2.imageSmoothingEnabled = true;
  g2.imageSmoothingQuality = 'high';
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) g2.drawImage(c, dx * S, dy * S, S, S);
  const id = g2.getImageData(0, 0, S, S);
  const px = id.data;
  for (let i = 0; i < px.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    px[i] = Math.max(0, Math.min(255, px[i] + n));
    px[i + 1] = Math.max(0, Math.min(255, px[i + 1] + n));
    px[i + 2] = Math.max(0, Math.min(255, px[i + 2] + n));
  }
  g2.putImageData(id, 0, 0);
  Math.random = savedRandom;
  const t = new THREE.CanvasTexture(c2);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}
const shade = (g, x, y, w, h, base, v) => {
  const c = new THREE.Color(base);
  c.offsetHSL(0, 0, v);
  g.fillStyle = '#' + c.getHexString();
  g.fillRect(x, y, w, h);
};

export const Tex = {
  grain() {
    return canvasTex('grain', 8, (g, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const v = 215 + Math.floor(Math.random() * 40);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(x, y, 1, 1);
        }
    });
  },
  planks(base = '#7a4b2a', key = 'planks') {
    return canvasTex(key + base + 'v2', 64, (g, s) => {
      const rows = 6, rh = s / rows;
      for (let row = 0; row < rows; row++) {
        const y0 = Math.round(row * rh), y1 = Math.round((row + 1) * rh);
        const tone = (Math.random() - 0.5) * 0.09;
        const cut = (row * 23 + 11) % s;
        const ph = Math.random() * 10;
        for (let y = y0; y < y1; y++)
          for (let x = 0; x < s; x++) {
            const grainV = Math.sin(x * 0.18 + Math.sin(y * 0.9 + ph) * 1.6 + ph) * 0.035 + Math.sin(x * 0.05 + y * 0.4) * 0.02;
            let v = tone + grainV + (Math.random() - 0.5) * 0.03;
            if (y === y1 - 1) v -= 0.16;
            if (y === y0) v += 0.05;
            if (x === cut) v -= 0.16;
            if (x === (cut + 1) % s) v += 0.05;
            shade(g, x, y, 1, 1, base, v);
          }
        if (Math.random() < 0.6) { // knot
          const kx = Math.random() * s, ky = y0 + rh / 2;
          for (let r = 3; r > 0; r--) { g.fillStyle = `rgba(40,20,5,${0.12 + (3 - r) * 0.08})`; g.beginPath(); g.ellipse(kx, ky, r * 1.6, r * 0.7, 0, 0, 7); g.fill(); }
        }
        g.fillStyle = 'rgba(20,10,0,0.5)';
        g.fillRect((cut + 3) % s, y0 + 2, 1, 1); g.fillRect((cut + 3) % s, y1 - 3, 1, 1);
      }
    });
  },
  checker(a = '#ddd', b = '#222', n = 2, key = 'checker') {
    return canvasTex(key + a + b + n, 16, (g, s) => {
      const cs = s / n;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          g.fillStyle = (x + y) % 2 ? a : b;
          g.fillRect(x * cs, y * cs, cs, cs);
        }
      for (let i = 0; i < 40; i++) shade(g, Math.random() * s | 0, Math.random() * s | 0, 1, 1, '#888888', 0.0);
    });
  },
  stone(base = '#6b6b70') {
    return canvasTex('stone' + base + 'v2', 64, (g, s) => {
      g.fillStyle = '#' + new THREE.Color(base).offsetHSL(0, 0, -0.18).getHexString();
      g.fillRect(0, 0, s, s);
      const rows = 4, rh = s / rows, bw = s / 2;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? 0 : bw / 2;
        for (let k = -1; k < 3; k++) {
          const x0 = k * bw + off + 1, y0 = r * rh + 1, w = bw - 2, h = rh - 2;
          const tone = (Math.random() - 0.5) * 0.12, hue = (Math.random() - 0.5) * 0.02;
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const px = ((x0 + x) % s + s) % s;
              const edge = (y === 0 || x === 0) ? 0.07 : (y === h - 1 || x === w - 1) ? -0.08 : 0;
              const c = new THREE.Color(base); c.offsetHSL(hue, 0, tone + edge + (Math.random() - 0.5) * 0.06);
              g.fillStyle = '#' + c.getHexString(); g.fillRect(px, y0 + y, 1, 1);
            }
          if (Math.random() < 0.35) { g.fillStyle = 'rgba(0,0,0,0.25)'; let cx = ((x0 + Math.random() * w) % s + s) % s, cy = y0 + 2; for (let i = 0; i < 8; i++) { g.fillRect(cx | 0, cy | 0, 1, 1); cx += Math.random() * 2 - 1; cy += 1; } }
        }
      }
    });
  },
  panel(base = '#9aa3ad') {
    return canvasTex('panel' + base, 32, (g, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) shade(g, x, y, 1, 1, base, (Math.random() - 0.5) * 0.03);
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(0, 0, s, 1);
      g.fillRect(0, 0, 1, s);
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(0, 1, s, 1);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      [[3, 3], [28, 3], [3, 28], [28, 28]].forEach(([x, y]) => g.fillRect(x, y, 1, 1));
    });
  },
  carpet() {
    return canvasTex('carpet', 32, (g, s) => {
      g.fillStyle = '#1a1030';
      g.fillRect(0, 0, s, s);
      const cols = ['#ff2bd6', '#2bf3ff', '#ffe02b', '#7b2bff'];
      for (let i = 0; i < 14; i++) {
        g.fillStyle = cols[i % 4];
        const x = Math.random() * s | 0, y = Math.random() * s | 0;
        g.fillRect(x, y, 2, 1);
        g.fillRect(x + 1, y + 1, 1, 2);
      }
    });
  },
  lozenge() {
    return canvasTex('lozenge', 32, (g, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const u = ((x + y) >> 3) & 1, v = ((x - y + 64) >> 3) & 1;
          g.fillStyle = u ^ v ? '#2a7fd4' : '#f2f6ff';
          g.fillRect(x, y, 1, 1);
        }
    });
  },
  stripes(a, b, key = '') {
    return canvasTex('stripes' + a + b + key, 8, (g, s) => {
      for (let y = 0; y < s; y++) {
        g.fillStyle = (y >> 1) % 2 ? a : b;
        g.fillRect(0, y, s, 1);
      }
    });
  },
  tentStripes() {
    return canvasTex('tent', 16, (g, s) => {
      for (let x = 0; x < s; x++) {
        g.fillStyle = (x >> 2) % 2 ? '#ffffff' : '#3a86e0';
        g.fillRect(x, 0, 1, s);
      }
    });
  },
  net() {
    return canvasTex('net', 16, (g, s) => {
      g.clearRect(0, 0, s, s);
      g.fillStyle = '#c8b48a';
      for (let i = 0; i < s; i += 4) {
        g.fillRect(i, 0, 1, s);
        g.fillRect(0, i, s, 1);
      }
    });
  },
  sand() {
    return canvasTex('sand', 32, (g, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) shade(g, x, y, 1, 1, '#d8b878', (Math.random() - 0.5) * 0.1 + Math.sin((x + y * 0.3) * 0.6) * 0.02);
      for (let i = 0; i < 18; i++) shade(g, Math.random() * s | 0, Math.random() * s | 0, 1, 1, '#a08050', 0);
    });
  },
  rock(base = '#5a5550') {
    return canvasTex('rock' + base, 32, (g, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) shade(g, x, y, 1, 1, base, (Math.random() - 0.5) * 0.12 + Math.sin(x * 0.21 + Math.cos(y * 0.17) * 1.3) * 0.015);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      for (let i = 0; i < 6; i++) {
        let x = Math.random() * s, y = Math.random() * s;
        for (let k = 0; k < 10; k++) {
          g.fillRect(x | 0, y | 0, 1, 1);
          x += Math.random() * 2 - 0.5;
          y += Math.random() * 2 - 1;
        }
      }
    });
  },
  adobe(base = '#d9925a') {
    return canvasTex('adobe' + base, 32, (g, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) shade(g, x, y, 1, 1, base, (Math.random() - 0.5) * 0.06 + Math.sin(x * 0.2 + y * 0.15) * 0.03);
      g.fillStyle = 'rgba(80,30,10,0.25)';
      for (let i = 0; i < 5; i++) g.fillRect(Math.random() * s | 0, Math.random() * s | 0, 2, 1);
    });
  },
  terracotta() {
    return canvasTex('terracotta', 32, (g, s) => {
      for (let ty = 0; ty < 2; ty++)
        for (let tx = 0; tx < 2; tx++) {
          const base = (tx + ty) % 2 ? '#b8583a' : '#a84a30';
          for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) shade(g, tx * 16 + x, ty * 16 + y, 1, 1, base, (Math.random() - 0.5) * 0.06);
        }
      g.fillStyle = 'rgba(40,20,10,0.6)';
      g.fillRect(0, 0, s, 1);
      g.fillRect(0, 16, s, 1);
      g.fillRect(0, 0, 1, s);
      g.fillRect(16, 0, 1, s);
    });
  },
  water() {
    return canvasTex('water', 32, (g, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) shade(g, x, y, 1, 1, '#1d6a8a', Math.sin(x * 0.5 + Math.sin(y * 0.4) * 2) * 0.06 + (Math.random() - 0.5) * 0.04);
      g.fillStyle = 'rgba(255,255,255,0.25)';
      for (let i = 0; i < 14; i++) g.fillRect(Math.random() * s | 0, Math.random() * s | 0, 3, 1);
    });
  },
  metalFloor() {
    return canvasTex('metalfloor', 32, (g, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) shade(g, x, y, 1, 1, '#5d6670', (Math.random() - 0.5) * 0.05);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      for (let y = 2; y < s; y += 6) for (let x = (y % 12 ? 2 : 5); x < s; x += 6) g.fillRect(x, y, 2, 1);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(0, 0, s, 1);
      g.fillRect(0, 0, 1, s);
    });
  },
};

// geometry with world-scaled UVs so textures tile
const geoCache = new Map();
export function boxGeo(w, h, d, uvScale = 0) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${uvScale}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const g = new THREE.BoxGeometry(w, h, d);
  if (uvScale) {
    const uv = g.attributes.uv;
    // faces: +x,-x,+y,-y,+z,-z, 4 verts each
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++)
      for (let i = 0; i < 4; i++) {
        const idx = f * 4 + i;
        uv.setXY(idx, uv.getX(idx) * dims[f][0] * uvScale, uv.getY(idx) * dims[f][1] * uvScale);
      }
    uv.needsUpdate = true;
  }
  geoCache.set(key, g);
  return g;
}

// visual style: 'comic' (cel shading + ink) or 'real' (PBR); read once at startup
// 'simple' = flat bright blocks, 'real' = PBR; comic mode was replaced by simple
export const STYLE = { comic: false, simple: true, voxel: false };
try {
  const st = JSON.parse(localStorage.getItem('kk_settings') || '{}');
  // the new voxel look gets tried once by everybody, after that the choice in the settings counts
  if (!localStorage.getItem('kc_voxel_try')) {
    st.style = 'voxel';
    localStorage.setItem('kk_settings', JSON.stringify(st));
    localStorage.setItem('kc_voxel_try', '1');
  }
  const style = st.style || 'voxel';
  STYLE.simple = style !== 'real';
  STYLE.voxel = style === 'voxel';
} catch {}

// voxel look: every surface reads as a grid of little cubes with crisp dark seams
let _voxTex = null;
function voxelTex() {
  if (_voxTex) return _voxTex;
  const N = 4, P = 16, S = N * P;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  let a = 1234567;
  const rnd = () => ((a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = 232 + Math.floor(rnd() * 23);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x * P, y * P, P, P);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(x * P, y * P, P, 1);
      g.fillRect(x * P, y * P, 1, P);
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(x * P, y * P + P - 1, P, 1);
      g.fillRect(x * P + P - 1, y * P, 1, P);
    }
  _voxTex = new THREE.CanvasTexture(c);
  _voxTex.magFilter = THREE.NearestFilter;
  _voxTex.minFilter = THREE.NearestMipmapLinearFilter;
  _voxTex.colorSpace = THREE.SRGBColorSpace;
  _voxTex.wrapS = _voxTex.wrapT = THREE.RepeatWrapping;
  _voxTex.anisotropy = 4;
  return _voxTex;
}
let _toonGrad = null;
function toonGradient() {
  if (_toonGrad) return _toonGrad;
  const data = new Uint8Array([55, 55, 55, 255, 115, 115, 115, 255, 175, 175, 175, 255, 230, 230, 230, 255]);
  _toonGrad = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  _toonGrad.minFilter = _toonGrad.magFilter = THREE.NearestFilter;
  _toonGrad.needsUpdate = true;
  return _toonGrad;
}

const matCache = new Map();
// remembers how each material was made, so the graphics style can be swapped live
export const MAT_ARGS = new WeakMap();
export function linkMat(from, to) {
  const a = MAT_ARGS.get(from);
  if (a) MAT_ARGS.set(to, a);
  return to;
}
export function setStyle(name) {
  STYLE.simple = name !== 'real';
  STYLE.voxel = name === 'voxel';
}
export function mat(color, opts = {}) {
  const key = (STYLE.voxel ? 'v|' : STYLE.simple ? 's|' : 'r|') + color + JSON.stringify(opts, (k, v) => (v && v.isTexture ? v.uuid : v));
  if (matCache.has(key)) return matCache.get(key);
  const params = { color: new THREE.Color(color), map: opts.map === undefined ? (STYLE.voxel ? voxelTex() : Tex.grain()) : opts.map };
  if (STYLE.voxel && !opts.basic) params.color.offsetHSL(0, 0.14, 0.02); // punchier colours
  if (opts.emissive) {
    params.emissive = new THREE.Color(opts.emissive);
    params.emissiveIntensity = opts.ei ?? 1;
  }
  if (opts.transparent) {
    params.transparent = true;
    params.opacity = opts.opacity ?? 0.5;
    params.depthWrite = false;
  }
  if (opts.alphaTest) params.alphaTest = opts.alphaTest;
  if (opts.side) params.side = opts.side;
  let m;
  if (opts.basic) m = new THREE.MeshBasicMaterial(params);
  else if (STYLE.simple) {
    // simple look: flat, bright, no surface tricks
    params.flatShading = true;
    m = new THREE.MeshLambertMaterial(params);
  } else if (STYLE.comic) {
    // cel shading: light falls in hard steps
    if (params.map && !opts.transparent && params.map !== Tex.grain()) {
      params.bumpMap = params.map;
      params.bumpScale = 1.2;
    }
    params.gradientMap = toonGradient();
    m = new THREE.MeshToonMaterial(params);
  } else {
    // physically based look: texture doubles as bump map for surface relief
    const grain = params.map === Tex.grain();
    if (params.map && !opts.transparent) {
      params.bumpMap = params.map;
      params.bumpScale = grain ? 0.6 : 2.2;
    }
    params.roughness = opts.rough ?? (opts.emissive ? 0.5 : grain ? 0.82 : 0.72);
    params.metalness = opts.metal ?? 0;
    m = new THREE.MeshStandardMaterial(params);
  }
  MAT_ARGS.set(m, [color, opts]);
  matCache.set(key, m);
  return m;
}

// soft rounded boxes for characters, items and props (world geometry stays crisp)
export const ROUND = { on: !STYLE.simple }; // simple style keeps hard block edges
const rgeoCache = new Map();
export function roundGeo(w, h, d) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  if (rgeoCache.has(key)) return rgeoCache.get(key);
  const r = Math.min(0.035, Math.min(w, h, d) * 0.24);
  const g = new RoundedBoxGeometry(w, h, d, 2, r);
  g.parameters = { width: w, height: h, depth: d };
  rgeoCache.set(key, g);
  return g;
}

export function box(w, h, d, color, opts = {}) {
  const round = opts.round ?? (ROUND.on && !opts.uv && Math.min(w, h, d) >= 0.03 && Math.max(w, h, d) <= 2.2);
  const m = new THREE.Mesh(round ? roundGeo(w, h, d) : boxGeo(w, h, d, opts.uv || 0), color.isMaterial ? color : mat(color, opts));
  m.castShadow = opts.cast !== false;
  m.receiveShadow = opts.receive !== false;
  return m;
}

export function fmtTime(s) {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, '0')}`;
}

// ---------- deterministic random (co-op: both PCs build the exact same level) ----------
const _origRandom = Math.random;
export function seedRandom(seed) {
  let a = seed >>> 0;
  Math.random = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function unseedRandom() {
  Math.random = _origRandom;
}

// run fn with its own private random stream (texture generation must not eat the level's numbers)
export function withOwnRandom(key, fn) {
  const saved = Math.random;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  seedRandom(h);
  try {
    return fn();
  } finally {
    Math.random = saved;
  }
}
