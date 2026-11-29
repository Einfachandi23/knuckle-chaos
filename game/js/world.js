import * as THREE from 'three';
import { boxGeo, mat } from './util.js';

export const STEP = 0.45; // max step-up height for walking characters

export class World {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.colliders = [];
    this.animated = []; // {update(t,dt)}
    this.bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  }

  // x,z = center; y = bottom
  addBox(x, y, z, w, h, d, material, opts = {}) {
    const m = new THREE.Mesh(boxGeo(w, h, d, opts.uv || 0), material.isMaterial ? material : mat(material, opts));
    m.position.set(x, y + h / 2, z);
    if (opts.rotY) m.rotation.y = opts.rotY;
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.receive !== false;
    if (!opts.dynamic) m.userData.static = true;
    this.group.add(m);
    if (opts.collide !== false) {
      let hw = w / 2, hd = d / 2;
      if (opts.rotY && Math.abs(Math.sin(opts.rotY)) > 0.7) [hw, hd] = [hd, hw];
      this.colliders.push({ minX: x - hw, maxX: x + hw, minY: y, maxY: y + h, minZ: z - hd, maxZ: z + hd, nav: opts.nav !== false });
    }
    return m;
  }
  // fold all unmoving boxes that share a material into one mesh: far fewer draw calls
  mergeStatic() {
    const groups = new Map();
    for (const m of this.group.children) {
      if (!m.isMesh || !m.userData.static || !m.geometry?.index || Array.isArray(m.material)) continue;
      const k = m.material.uuid + (m.castShadow ? 'c' : '') + (m.receiveShadow ? 'r' : '');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(m);
    }
    let merged = 0;
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      let vCount = 0, iCount = 0;
      for (const m of list) {
        vCount += m.geometry.attributes.position.count;
        iCount += m.geometry.index.count;
      }
      const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), uv = new Float32Array(vCount * 2);
      const idx = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
      const v = new THREE.Vector3(), nm = new THREE.Matrix3();
      let vo = 0, io = 0;
      for (const m of list) {
        m.updateMatrix();
        nm.getNormalMatrix(m.matrix);
        const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(m.matrix);
          pos.set([v.x, v.y, v.z], (vo + i) * 3);
          v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
          nor.set([v.x, v.y, v.z], (vo + i) * 3);
          if (U) uv.set([U.getX(i), U.getY(i)], (vo + i) * 2);
        }
        for (let i = 0; i < I.count; i++) idx[io + i] = I.getX(i) + vo;
        vo += P.count;
        io += I.count;
        this.group.remove(m);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      const mm = new THREE.Mesh(geo, list[0].material);
      mm.castShadow = list[0].castShadow;
      mm.receiveShadow = list[0].receiveShadow;
      mm.matrixAutoUpdate = false;
      this.group.add(mm);
      merged += list.length;
    }
    return merged;
  }
  addMesh(obj) {
    this.group.add(obj);
    return obj;
  }
  addCollider(minX, minY, minZ, maxX, maxY, maxZ) {
    this.colliders.push({ minX, minY, minZ, maxX, maxY, maxZ, nav: true });
  }

  // highest walkable surface under circle (x,z,r) not higher than feetY + step
  groundHeight(x, z, r, feetY, step = STEP) {
    let h = 0;
    const lim = feetY + step;
    for (const c of this.colliders) {
      if (c.maxY > lim || c.maxY <= h) continue;
      if (x + r * 0.5 < c.minX || x - r * 0.5 > c.maxX || z + r * 0.5 < c.minZ || z - r * 0.5 > c.maxZ) continue;
      h = c.maxY;
    }
    return h;
  }

  // push a vertical cylinder out of solid boxes. returns true if collided
  resolveCircle(pos, r, feetY, height, step = STEP) {
    let hit = false;
    for (let iter = 0; iter < 2; iter++) {
      for (const c of this.colliders) {
        if (c.maxY <= feetY + step || c.minY >= feetY + height) continue;
        const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          pos.x += (dx / d) * (r - d);
          pos.z += (dz / d) * (r - d);
        } else {
          // center inside: push out along least penetration
          const pl = pos.x - c.minX + r, pr = c.maxX - pos.x + r, pb = pos.z - c.minZ + r, pf = c.maxZ - pos.z + r;
          const m = Math.min(pl, pr, pb, pf);
          if (m === pl) pos.x = c.minX - r;
          else if (m === pr) pos.x = c.maxX + r;
          else if (m === pb) pos.z = c.minZ - r;
          else pos.z = c.maxZ + r;
        }
      }
    }
    return hit;
  }

  // ceiling check for jumping into things
  ceilingAbove(x, z, r, headY) {
    let h = Infinity;
    for (const c of this.colliders) {
      if (c.minY < headY - 0.3) continue;
      if (x + r < c.minX || x - r > c.maxX || z + r < c.minZ || z - r > c.maxZ) continue;
      if (c.minY < h) h = c.minY;
    }
    return h;
  }

  // segment vs boxes (for line of sight/throw checks). 2D-ish sampling at given height
  lineBlocked(ax, az, bx, bz, y) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const steps = Math.ceil(len / 0.3);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = ax + dx * t, z = az + dz * t;
      for (const c of this.colliders) {
        if (y < c.minY || y > c.maxY) continue;
        if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) return true;
      }
    }
    return false;
  }

  pointInSolid(x, y, z, r = 0) {
    for (const c of this.colliders) {
      if (y + r < c.minY || y - r > c.maxY) continue;
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return c;
    }
    return null;
  }

  // ---------------- navigation grid ----------------
  buildNav(cell = 0.5, agentR = 0.32) {
    const b = this.bounds;
    this.navCell = cell;
    this.navW = Math.ceil((b.maxX - b.minX) / cell);
    this.navH = Math.ceil((b.maxZ - b.minZ) / cell);
    this.nav = new Uint8Array(this.navW * this.navH);
    for (let j = 0; j < this.navH; j++)
      for (let i = 0; i < this.navW; i++) {
        const x = b.minX + (i + 0.5) * cell, z = b.minZ + (j + 0.5) * cell;
        let blocked = 0;
        for (const c of this.colliders) {
          if (!c.nav || c.maxY <= STEP) continue;
          if (c.minY > 1.9) continue;
          if (x + agentR > c.minX && x - agentR < c.maxX && z + agentR > c.minZ && z - agentR < c.maxZ) {
            blocked = 1;
            break;
          }
        }
        this.nav[j * this.navW + i] = blocked;
      }
  }
  cellOf(x, z) {
    const b = this.bounds;
    return [Math.floor((x - b.minX) / this.navCell), Math.floor((z - b.minZ) / this.navCell)];
  }
  cellCenter(i, j) {
    const b = this.bounds;
    return [b.minX + (i + 0.5) * this.navCell, b.minZ + (j + 0.5) * this.navCell];
  }
  walkable(i, j) {
    return i >= 0 && j >= 0 && i < this.navW && j < this.navH && this.nav[j * this.navW + i] === 0;
  }
  nearestWalkable(i, j) {
    if (this.walkable(i, j)) return [i, j];
    for (let r = 1; r < 8; r++)
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
          if (this.walkable(i + di, j + dj)) return [i + di, j + dj];
        }
    return null;
  }
  // grid line of sight
  navLOS(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const steps = Math.ceil(len / (this.navCell * 0.5));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const [i, j] = this.cellOf(ax + dx * t, az + dz * t);
      if (!this.walkable(i, j)) return false;
    }
    return true;
  }
  findPath(ax, az, bx, bz) {
    let s = this.cellOf(ax, az), g = this.cellOf(bx, bz);
    s = this.nearestWalkable(s[0], s[1]);
    g = this.nearestWalkable(g[0], g[1]);
    if (!s || !g) return null;
    const W = this.navW, H = this.navH;
    const N = W * H;
    if (!this._g || this._g.length !== N) {
      this._g = new Float32Array(N);
      this._f = new Float32Array(N);
      this._p = new Int32Array(N);
      this._st = new Uint8Array(N);
    }
    const gS = this._g, fS = this._f, par = this._p, st = this._st;
    st.fill(0);
    const start = s[1] * W + s[0], goal = g[1] * W + g[0];
    const hfn = (i) => {
      const x = i % W, y = (i / W) | 0;
      const dx = Math.abs(x - g[0]), dy = Math.abs(y - g[1]);
      return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
    };
    // binary heap
    const heap = [];
    const push = (i) => {
      heap.push(i);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (fS[heap[p]] <= fS[heap[k]]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1, r = l + 1;
          let m = k;
          if (l < heap.length && fS[heap[l]] < fS[heap[m]]) m = l;
          if (r < heap.length && fS[heap[r]] < fS[heap[m]]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top;
    };
    gS[start] = 0;
    fS[start] = hfn(start);
    par[start] = -1;
    st[start] = 1;
    push(start);
    let iters = 0;
    const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (heap.length && iters++ < 14000) {
      const cur = pop();
      if (cur === goal) break;
      if (st[cur] === 2) continue;
      st[cur] = 2;
      const cx = cur % W, cy = (cur / W) | 0;
      for (const [dx, dy, cost] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (!this.walkable(nx, ny)) continue;
        if (dx && dy && (!this.walkable(cx + dx, cy) || !this.walkable(cx, cy + dy))) continue;
        const ni = ny * W + nx;
        if (st[ni] === 2) continue;
        const ng = gS[cur] + cost;
        if (st[ni] === 0 || ng < gS[ni]) {
          gS[ni] = ng;
          fS[ni] = ng + hfn(ni);
          par[ni] = cur;
          st[ni] = 1;
          push(ni);
        }
      }
    }
    if (st[goal] === 0) return null;
    const path = [];
    let c = goal;
    let guard = 0;
    while (c !== -1 && guard++ < N) {
      const [x, z] = this.cellCenter(c % W, (c / W) | 0);
      path.push({ x, z });
      if (c === start) break;
      c = par[c];
    }
    path.reverse();
    // string pulling
    const out = [];
    let i = 0;
    out.push(path[0]);
    while (i < path.length - 1) {
      let j = path.length - 1;
      while (j > i + 1 && !this.navLOS(path[i].x, path[i].z, path[j].x, path[j].z)) j--;
      out.push(path[j]);
      i = j;
    }
    return out;
  }

  update(t, dt) {
    for (const a of this.animated) a(t, dt);
  }
}
