// X-ray view of a single character: ghostly see-through body, glowing skeleton, beating heart
import * as THREE from 'three';

const ghost = new THREE.MeshBasicMaterial({ color: 0x2a6cc0, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const boneM = new THREE.MeshBasicMaterial({ color: 0xa9c4dc, fog: false });
const boneDim = new THREE.MeshBasicMaterial({ color: 0x6f90b0, fog: false });
const heartM = new THREE.MeshBasicMaterial({ color: 0xff2a3a, fog: false, depthTest: false });
const veinM = new THREE.MeshBasicMaterial({ color: 0xb0101c, fog: false, depthTest: false });
const geoCache = {};
const bx = (w, h, d) => {
  const k = w.toFixed(3) + h.toFixed(3) + d.toFixed(3);
  return geoCache[k] || (geoCache[k] = new THREE.BoxGeometry(w, h, d));
};

function buildSkeleton(c) {
  const s = c.spec || {};
  const bw = { thin: 0.42, normal: 0.5, fat: 0.6, buff: 0.62, huge: 0.72 }[s.build] ?? 0.5;
  const bd = { thin: 0.24, normal: 0.28, fat: 0.36, buff: 0.32, huge: 0.4 }[s.build] ?? 0.28;
  const bones = [];
  const B = (parent, w, h, d, x, y, z, m = boneM, rz = 0) => {
    if (!parent) return null;
    const o = new THREE.Mesh(bx(w, h, d), m);
    o.position.set(x, y, z);
    o.rotation.z = rz;
    o.renderOrder = 5;
    o.visible = false;
    o.layers.set(1);
    parent.add(o);
    bones.push(o);
    return o;
  };
  // pelvis
  B(c.hips, bw * 0.7, 0.08, 0.1, 0, 0, 0);
  B(c.hips, 0.12, 0.14, 0.08, -bw * 0.22, 0.03, 0, boneM, 0.4);
  B(c.hips, 0.12, 0.14, 0.08, bw * 0.22, 0.03, 0, boneM, -0.4);
  // legs: femur, knee cap, tibia, foot
  for (const L of [c.legL, c.legR]) {
    if (!L) continue;
    B(L.hip, 0.055, 0.4, 0.055, 0, -0.21, 0);
    B(L.hip, 0.08, 0.05, 0.08, 0, -0.03, 0);
    B(L.knee, 0.07, 0.06, 0.07, 0, 0, 0.03);
    B(L.knee, 0.05, 0.36, 0.05, 0, -0.19, 0);
    B(L.knee, 0.025, 0.34, 0.025, 0.035, -0.19, -0.01, boneDim);
    B(L.knee, 0.12, 0.04, 0.22, 0, -0.39, 0.05, boneDim);
  }
  // spine column
  for (let i = 0; i < 7; i++) B(c.spine, 0.06, 0.06, 0.06, 0, 0.04 + i * 0.085, -bd * 0.28);
  // rib cage
  for (let i = 0; i < 5; i++) {
    const y = 0.28 + i * 0.065, w = bw * (0.62 + Math.sin((i / 4) * Math.PI) * 0.14);
    B(c.spine, w, 0.025, 0.025, 0, y, bd * 0.32, boneM);
    B(c.spine, 0.025, 0.025, bd * 0.6, -w / 2, y, 0.02, boneDim);
    B(c.spine, 0.025, 0.025, bd * 0.6, w / 2, y, 0.02, boneDim);
  }
  B(c.spine, 0.04, 0.26, 0.03, 0, 0.42, bd * 0.34); // sternum
  // collar bones + shoulder blades
  B(c.chest, bw * 0.8, 0.03, 0.03, 0, -0.02, bd * 0.2);
  // arms
  for (const A of [c.armL, c.armR]) {
    if (!A) continue;
    B(A.sh, 0.08, 0.07, 0.08, 0, -0.02, 0);
    B(A.sh, 0.05, 0.3, 0.05, 0, -0.17, 0);
    B(A.el, 0.04, 0.28, 0.04, -0.015, -0.15, 0);
    B(A.el, 0.025, 0.28, 0.025, 0.025, -0.15, 0, boneDim);
    for (let f = 0; f < 4; f++) B(A.el, 0.018, 0.07, 0.018, -0.04 + f * 0.027, -0.37, 0.03, boneDim);
  }
  // skull: cranium, eye sockets, jaw, teeth
  if (c.head && !s.robot) {
    const hs = c.headSize || 0.34;
    const hy = c.head.position.y;
    B(c.neck, 0.05, 0.1, 0.05, 0, 0.0, -0.02);
    const sk = B(c.neck, hs * 0.78, hs * 0.66, hs * 0.82, 0, hy + hs * 0.08, 0);
    const sock = new THREE.MeshBasicMaterial({ color: 0x0a1a30, fog: false });
    B(c.neck, hs * 0.2, hs * 0.18, 0.02, -hs * 0.18, hy + hs * 0.06, hs * 0.42, sock);
    B(c.neck, hs * 0.2, hs * 0.18, 0.02, hs * 0.18, hy + hs * 0.06, hs * 0.42, sock);
    B(c.neck, hs * 0.08, hs * 0.1, 0.02, 0, hy - hs * 0.08, hs * 0.42, sock);
    B(c.neck, hs * 0.62, hs * 0.14, hs * 0.6, 0, hy - hs * 0.3, hs * 0.06);
    for (let t = 0; t < 5; t++) B(c.neck, hs * 0.07, hs * 0.07, 0.02, -hs * 0.2 + t * hs * 0.1, hy - hs * 0.2, hs * 0.38, boneM);
    if (sk) sk.userData.skull = true;
  }
  // heart with a couple of vessels
  let heart = null;
  if (c.spine) {
    heart = new THREE.Group();
    heart.position.set(-bw * 0.08, 0.4, bd * 0.12);
    heart.scale.setScalar(1.35);
    const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), heartM);
    h1.scale.set(1, 1.15, 0.9);
    const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), heartM);
    h2.position.set(0.055, 0.04, 0);
    const v1 = new THREE.Mesh(bx(0.03, 0.12, 0.03), veinM);
    v1.position.set(0.02, 0.12, 0);
    const v2 = new THREE.Mesh(bx(0.11, 0.025, 0.025), veinM);
    v2.position.set(0.05, 0.17, 0);
    for (const m of [h1, h2, v1, v2]) {
      m.renderOrder = 20;
      m.layers.set(1);
      heart.add(m);
    }
    heart.visible = false;
    c.spine.add(heart);
  }
  c.xr = { bones, heart, on: false };
}

export function setXray(c, on) {
  if (!c.xr) buildSkeleton(c);
  if (c.xr.on === on) return;
  c.xr.on = on;
  c.root.traverse((o) => {
    if (!o.isMesh || o.userData.xrBone) return;
    if (c.xr.bones.includes(o) || (c.xr.heart && o.parent === c.xr.heart)) return;
    if (on) {
      if (o.userData.xrOrig) return;
      o.userData.xrOrig = o.material;
      o.userData.xrCast = o.castShadow;
      o.userData.xrLayers = o.layers.mask;
      o.material = ghost;
      o.castShadow = false;
      o.layers.set(1); // keep the ghost out of the AO pass
    } else if (o.userData.xrOrig) {
      o.material = o.userData.xrOrig;
      o.castShadow = o.userData.xrCast;
      o.layers.mask = o.userData.xrLayers ?? 1;
      delete o.userData.xrOrig;
    }
  });
  for (const b of c.xr.bones) b.visible = on;
  if (c.xr.heart) c.xr.heart.visible = on && !c.xr.heartGone;
}

// lub-dub: two quick beats, then a pause; faster when scared
export function pulseXray(c, t, bpm = 100) {
  if (!c.xr?.on || !c.xr.heart) return;
  const ph = (t * bpm) / 60 % 1;
  const beat = Math.exp(-((ph - 0.05) ** 2) / 0.002) + 0.7 * Math.exp(-((ph - 0.22) ** 2) / 0.002);
  c.xr.heart.scale.setScalar(1.35 * (1 + beat * 0.35));
  heartM.color.setRGB(0.75 + beat * 0.25, 0.06 + beat * 0.25, 0.1 + beat * 0.12);
}

export function removeXrayHeart(c) {
  if (!c.xr) return;
  c.xr.heartGone = true;
  if (c.xr.heart) c.xr.heart.visible = false;
}
