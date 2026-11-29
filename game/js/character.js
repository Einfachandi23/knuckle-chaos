// Voxel humanoid builder + pose-based procedural animation
import * as THREE from 'three';
import { box, mat, Tex, damp, pick, STYLE } from './util.js';

const G = () => new THREE.Group();

export function buildCharacter(spec) {
  const s = {
    skin: '#e0ac7e', shirt: '#3a6ea5', pants: '#3b3b46', shoes: '#2a1d14', hair: '#3b2414',
    hairStyle: 'short', hat: 'none', hatColor: '#333', beard: 'none', glasses: 'none',
    outfit: [], build: 'normal', scale: 1, sleeves: 'long', stripe: null, robot: false, alien: false,
    eyeColor: '#1a1a1a', ...spec,
  };
  const bw = { thin: 0.42, normal: 0.5, fat: 0.6, buff: 0.62, huge: 0.72 }[s.build] ?? 0.5;
  const bd = { thin: 0.24, normal: 0.28, fat: 0.36, buff: 0.32, huge: 0.4 }[s.build] ?? 0.28;
  const armT = s.build === 'buff' || s.build === 'huge' ? 1.25 : s.build === 'thin' ? 0.85 : 1;

  const shirtMat = s.stripe ? mat('#ffffff', { map: Tex.stripes(s.shirt, s.stripe) }) : mat(s.shirt);
  const skin = s.skin, pants = s.pants;
  const c = {};
  c.root = G();
  c.body = G();
  c.root.add(c.body);
  c.hips = G();
  c.hips.position.y = 0.9;
  c.body.add(c.hips);
  c.parts = [];
  const add = (parent, mesh, x = 0, y = 0, z = 0) => {
    mesh.position.set(x, y, z);
    parent.add(mesh);
    c.parts.push(mesh);
    return mesh;
  };
  // pelvis
  add(c.hips, box(bw * 0.92, 0.2, bd * 0.95, pants), 0, 0, 0);
  // legs
  const mkLeg = (side) => {
    const hip = G();
    hip.position.set(side * bw * 0.24, -0.05, 0);
    c.hips.add(hip);
    add(hip, box(0.19 * armT * 0.95, 0.44, 0.21, pants), 0, -0.21, 0);
    const knee = G();
    knee.position.y = -0.42;
    hip.add(knee);
    add(knee, box(0.17 * armT * 0.95, 0.4, 0.19, s.outfit.includes('lederhose') ? skin : pants), 0, -0.19, 0);
    if (s.outfit.includes('lederhose')) add(knee, box(0.18, 0.18, 0.2, '#e8e2d0'), 0, -0.3, 0); // wool socks
    add(knee, box(0.19, 0.1, 0.3, s.shoes), 0, -0.37, 0.05);
    add(knee, box(0.2, 0.035, 0.31, '#1a1410', { cast: false }), 0, -0.43, 0.05);
    add(knee, box(0.17, 0.06, 0.06, new THREE.Color(s.shoes).offsetHSL(0, 0, 0.06).getStyle(), { cast: false }), 0, -0.35, 0.2);
    if (s.outfit.includes('skates')) {
      add(knee, box(0.16, 0.05, 0.3, '#ff3fa4'), 0, -0.45, 0.05);
      [-0.08, 0.16].forEach((zz) => add(knee, box(0.14, 0.05, 0.05, '#fff'), 0, -0.48, zz));
    }
    return { hip, knee };
  };
  c.legL = mkLeg(-1);
  c.legR = mkLeg(1);
  if (s.outfit.includes('lederhose')) add(c.hips, box(bw * 0.95, 0.32, bd * 1.0, s.pants), 0, -0.1, 0);
  // spine/torso
  c.spine = G();
  c.spine.position.y = 0.06;
  c.hips.add(c.spine);
  const torso = add(c.spine, new THREE.Mesh(box(bw, 0.62, bd, s.shirt).geometry, shirtMat), 0, 0.3, 0);
  torso.castShadow = torso.receiveShadow = true;
  if (s.build === 'fat' || s.build === 'huge') add(c.spine, new THREE.Mesh(box(bw * 0.8, 0.36, 0.14, s.shirt).geometry, shirtMat), 0, 0.2, bd / 2 + 0.05).castShadow = true;
  if (s.outfit.includes('apron')) add(c.spine, box(bw * 0.8, 0.72, 0.03, '#f1efe6'), 0, 0.22, bd / 2 + (s.build === 'fat' || s.build === 'huge' ? 0.13 : 0.02));
  if (s.outfit.includes('suspenders')) {
    [-1, 1].forEach((sd) => {
      add(c.spine, box(0.06, 0.62, 0.02, s.pants), sd * bw * 0.25, 0.3, bd / 2 + 0.012);
      add(c.spine, box(0.06, 0.62, 0.02, s.pants), sd * bw * 0.25, 0.3, -bd / 2 - 0.012);
    });
    add(c.spine, box(bw * 0.55, 0.06, 0.02, s.pants), 0, 0.4, bd / 2 + 0.014);
  }
  if (s.outfit.includes('vest')) {
    [-1, 1].forEach((sd) => add(c.spine, box(bw * 0.36, 0.6, bd + 0.03, s.vestColor || '#2b2b2b'), sd * bw * 0.33, 0.3, 0));
  }
  if (s.outfit.includes('jacket')) {
    [-1, 1].forEach((sd) => add(c.spine, box(bw * 0.4, 0.64, bd + 0.04, s.jacketColor || '#1d1d1d'), sd * bw * 0.31, 0.3, 0));
    add(c.spine, box(bw + 0.04, 0.64, 0.1, s.jacketColor || '#1d1d1d'), 0, 0.3, -bd / 2);
    add(c.spine, box(bw * 0.9, 0.08, bd + 0.08, s.jacketColor || '#1d1d1d'), 0, 0.6, 0);
  }
  if (s.outfit.includes('dirndl')) {
    add(c.hips, box(bw + 0.16, 0.55, bd + 0.16, s.pants), 0, -0.22, 0);
    add(c.hips, box(bw * 0.7, 0.5, 0.03, s.apronColor || '#f4e3ff'), 0, -0.2, (bd + 0.16) / 2 + 0.01);
    add(c.spine, box(bw + 0.02, 0.2, bd + 0.02, '#ffffff'), 0, 0.55, 0);
  }
  if (s.outfit.includes('skirt')) add(c.hips, box(bw + 0.14, 0.34, bd + 0.14, s.pants), 0, -0.12, 0);
  if (s.outfit.includes('raincoat')) add(c.hips, box(bw + 0.08, 0.36, bd + 0.08, s.shirt), 0, -0.15, 0);
  if (s.outfit.includes('belt')) add(c.hips, box(bw * 0.95, 0.06, bd + 0.02, '#1c120a'), 0, 0.08, 0);
  if (s.outfit.includes('chestplate')) add(c.spine, box(bw * 0.7, 0.3, 0.04, s.accent || '#ffcc00', { emissive: s.accent || '#ffcc00', ei: 0.6 }), 0, 0.38, bd / 2 + 0.02);
  if (s.outfit.includes('tie')) add(c.spine, box(0.07, 0.36, 0.02, s.accent || '#b0172a'), 0, 0.38, bd / 2 + 0.012);
  if (s.outfit.includes('neon')) {
    add(c.spine, box(bw + 0.01, 0.04, bd + 0.01, s.accent || '#2bf3ff', { emissive: s.accent || '#2bf3ff', ei: 1.2 }), 0, 0.15, 0);
    add(c.spine, box(bw + 0.01, 0.04, bd + 0.01, s.accent || '#2bf3ff', { emissive: s.accent || '#2bf3ff', ei: 1.2 }), 0, 0.45, 0);
  }
  // chest + arms
  c.chest = G();
  c.chest.position.y = 0.6;
  c.spine.add(c.chest);
  const sleeveColor = s.sleeves === 'none' ? skin : s.sleeves === 'short' ? null : s.shirt;
  const mkArm = (side) => {
    const sh = G();
    sh.position.set(side * (bw / 2 + 0.08 * armT), -0.03, 0);
    c.chest.add(sh);
    const upperMat = s.sleeves === 'none' ? mat(skin) : shirtMat;
    add(sh, new THREE.Mesh(box(0.15 * armT, 0.34, 0.15 * armT, '#fff').geometry, upperMat), 0, -0.16, 0).castShadow = true;
    const el = G();
    el.position.y = -0.33;
    sh.add(el);
    add(el, box(0.14 * armT, 0.3, 0.14 * armT, sleeveColor && s.sleeves === 'long' ? s.shirt : skin), 0, -0.15, 0);
    if (s.sleeves === 'long' && s.stripe) el.children[el.children.length - 1].material = shirtMat;
    const fist = add(el, box(0.15 * armT, 0.15, 0.16 * armT, s.gloves || skin), 0, -0.34, 0);
    add(el, box(0.05, 0.08, 0.05, s.gloves || skin, { cast: false }), side * -0.085 * armT, -0.31, 0.05);
    add(el, box(0.13 * armT, 0.035, 0.035, new THREE.Color(s.gloves || skin).offsetHSL(0, 0, -0.06).getStyle(), { cast: false }), 0, -0.4, 0.075 * armT);
    const hand = G();
    hand.position.set(0, -0.36, 0.02);
    el.add(hand);
    return { sh, el, fist, hand };
  };
  c.armL = mkArm(-1);
  c.armR = mkArm(1);
  // head
  c.neck = G();
  c.neck.position.y = 0.0;
  if (!s.robot) add(c.neck, box(0.13, 0.1, 0.13, skin), 0, 0.02, 0);
  add(c.chest, box(bw * 0.55, 0.05, bd * 0.75, new THREE.Color(s.shirt).offsetHSL(0, 0, -0.08).getStyle(), { cast: false }), 0, -0.01, 0);
  for (const sd of [-1, 1]) add(c.chest, box(0.17 * armT, 0.12, 0.2 * armT, s.sleeves === 'none' ? skin : s.shirt), sd * (bw / 2 + 0.04), -0.06, 0);
  c.chest.add(c.neck);
  const hs = s.alien ? 0.42 : 0.34;
  c.headSize = hs;
  const headMat = s.robot ? mat(s.skin, { map: Tex.panel(s.skin) }) : mat(skin);
  c.head = add(c.neck, new THREE.Mesh(box(hs, hs, hs, skin).geometry, headMat), 0, 0.04 + hs / 2, 0);
  c.head.castShadow = true;
  const hy = 0.04 + hs / 2; // head center height (relative neck)
  const fz = hs / 2 + 0.008;
  c.face = G();
  c.face.position.set(0, hy, 0);
  c.neck.add(c.face);
  c.eyes = [];
  c.brows = [];
  if (s.robot) {
    const visor = box(hs * 0.8, 0.08, 0.02, s.eyeColor, { emissive: s.eyeColor, ei: 2, cast: false });
    add(c.face, visor, 0, 0.03, fz);
    c.eyes.push(visor);
    add(c.face, box(0.03, 0.18, 0.03, '#888'), 0.08, hs / 2 + 0.09, 0);
    add(c.face, box(0.06, 0.06, 0.06, '#ff3030', { emissive: '#ff3030', ei: 1.5 }), 0.08, hs / 2 + 0.2, 0);
    add(c.face, box(hs * 0.5, 0.04, 0.02, '#222'), 0, -0.09, fz);
  } else {
    const eyeXs = s.alien ? [-0.11, 0, 0.11] : [-0.075, 0.075];
    for (const ex of eyeXs) {
      const ew = s.alien ? 0.08 : 0.055;
      const white = add(c.face, box(ew + 0.02, ew + 0.02, 0.012, s.alien ? '#111' : '#f4f4f4', { cast: false }), ex, 0.04, fz);
      const irisCol = s.alien ? '#9cff3a' : s.eyeColor !== '#1a1a1a' ? s.eyeColor : pick(['#5a3a1e', '#3a6ea5', '#4a7a3a', '#6b4a2a', '#2a2a2a']);
      const pupil = add(c.face, box(ew * 0.66, ew * 0.8, 0.01, irisCol, { cast: false, emissive: s.alien ? '#9cff3a' : undefined, ei: 0.8, rough: 0.3 }), ex, 0.04, fz + 0.008);
      if (!s.alien) {
        const pp = box(ew * 0.32, ew * 0.4, 0.006, '#050505', { cast: false, rough: 0.2 });
        pp.position.z = 0.006;
        pupil.add(pp);
        const hl = box(ew * 0.16, ew * 0.16, 0.004, '#ffffff', { cast: false, emissive: '#ffffff', ei: 1.2 });
        hl.position.set(ew * 0.12, ew * 0.14, 0.009);
        pupil.add(hl);
      }
      c.eyes.push(pupil, white);
    }
    if (!s.alien) {
      for (const sd of [-1, 1]) {
        const brow = add(c.face, box(0.085, 0.022, 0.015, s.hair === 'none' ? '#3b2414' : s.hair, { cast: false }), sd * 0.075, 0.1, fz + 0.005);
        brow.userData.side = sd;
        c.brows.push(brow);
      }
      add(c.face, box(0.06, 0.08, 0.06, skin), 0, -0.01, fz + 0.025); // nose
      for (const sd of [-1, 1]) add(c.face, box(0.04, 0.09, 0.06, skin), sd * (hs / 2 + 0.015), 0.01, -0.01); // ears
      add(c.face, box(0.11, 0.02, 0.012, new THREE.Color(skin).offsetHSL(0, 0.1, -0.12).getStyle(), { cast: false }), 0, -0.075, fz - 0.002); // upper lip
    }
    c.mouth = add(c.face, box(0.1, 0.025, 0.012, '#5a1e1e', { cast: false }), 0, -0.09, fz);
  }
  if (s.alien) {
    add(c.face, box(0.03, 0.2, 0.03, s.skin), -0.12, hs / 2 + 0.1, 0);
    add(c.face, box(0.07, 0.07, 0.07, '#ff4fd8', { emissive: '#ff4fd8', ei: 1.2 }), -0.12, hs / 2 + 0.22, 0);
    add(c.face, box(0.03, 0.16, 0.03, s.skin), 0.12, hs / 2 + 0.08, 0);
    add(c.face, box(0.07, 0.07, 0.07, '#ff4fd8', { emissive: '#ff4fd8', ei: 1.2 }), 0.12, hs / 2 + 0.17, 0);
  }
  // hair
  const H = s.hair;
  const top = hs / 2;
  switch (s.hairStyle) {
    case 'short':
      add(c.face, box(hs + 0.02, 0.09, hs + 0.02, H), 0, top + 0.02, 0);
      add(c.face, box(hs + 0.02, 0.2, 0.06, H), 0, top - 0.1, -hs / 2 - 0.01);
      break;
    case 'long':
      add(c.face, box(hs + 0.03, 0.1, hs + 0.03, H), 0, top + 0.02, 0);
      add(c.face, box(hs + 0.04, 0.5, 0.08, H), 0, top - 0.24, -hs / 2 - 0.02);
      add(c.face, box(0.05, 0.36, hs * 0.8, H), -hs / 2 - 0.02, top - 0.17, -0.03);
      add(c.face, box(0.05, 0.36, hs * 0.8, H), hs / 2 + 0.02, top - 0.17, -0.03);
      break;
    case 'ponytail':
      add(c.face, box(hs + 0.02, 0.09, hs + 0.02, H), 0, top + 0.02, 0);
      add(c.face, box(hs + 0.02, 0.2, 0.06, H), 0, top - 0.1, -hs / 2 - 0.01);
      add(c.face, box(0.11, 0.3, 0.11, H), 0, top - 0.12, -hs / 2 - 0.09);
      break;
    case 'braids':
      add(c.face, box(hs + 0.02, 0.09, hs + 0.02, H), 0, top + 0.02, 0);
      add(c.face, box(hs + 0.02, 0.2, 0.06, H), 0, top - 0.1, -hs / 2 - 0.01);
      add(c.face, box(0.09, 0.42, 0.09, H), -hs / 2 - 0.02, top - 0.32, 0.02);
      add(c.face, box(0.09, 0.42, 0.09, H), hs / 2 + 0.02, top - 0.32, 0.02);
      break;
    case 'mohawk':
      add(c.face, box(0.08, 0.2, hs + 0.04, H, { emissive: H, ei: 0.25 }), 0, top + 0.1, 0);
      break;
    case 'afro':
      add(c.face, box(hs + 0.14, 0.26, hs + 0.12, H), 0, top + 0.06, -0.02);
      break;
    case 'spiky':
      add(c.face, box(hs + 0.02, 0.07, hs + 0.02, H), 0, top + 0.01, 0);
      for (let i = 0; i < 5; i++) add(c.face, box(0.07, 0.12, 0.07, H), -0.12 + i * 0.06, top + 0.08, (i % 2) * 0.06 - 0.03);
      break;
    case 'bald':
    default:
      break;
  }
  // facial hair
  if (s.beard === 'full') {
    add(c.face, box(hs + 0.02, 0.17, 0.08, H), 0, -0.1, hs / 2 - 0.02);
    add(c.face, box(0.06, 0.2, hs * 0.7, H), -hs / 2, -0.06, 0);
    add(c.face, box(0.06, 0.2, hs * 0.7, H), hs / 2, -0.06, 0);
  } else if (s.beard === 'long') {
    add(c.face, box(hs, 0.34, 0.09, H), 0, -0.2, hs / 2 - 0.02);
  } else if (s.beard === 'mustache') {
    add(c.face, box(0.2, 0.045, 0.04, H), 0, -0.055, fz + 0.01);
  } else if (s.beard === 'goatee') add(c.face, box(0.1, 0.1, 0.05, H), 0, -0.14, fz - 0.01);
  if (s.glasses === 'glasses') {
    add(c.face, box(0.28, 0.025, 0.02, '#222', { cast: false }), 0, 0.075, fz + 0.012);
    for (const sd of [-1, 1]) add(c.face, box(0.085, 0.075, 0.01, '#bfe7ff', { transparent: true, opacity: 0.35, cast: false }), sd * 0.075, 0.04, fz + 0.016);
  } else if (s.glasses === 'sunglasses') {
    add(c.face, box(0.3, 0.07, 0.02, '#0b0b0b', { cast: false }), 0, 0.04, fz + 0.014);
  } else if (s.glasses === 'eyepatch') {
    add(c.face, box(0.08, 0.08, 0.02, '#0b0b0b', { cast: false }), 0.075, 0.04, fz + 0.016);
    add(c.face, box(hs + 0.02, 0.02, hs + 0.02, '#0b0b0b', { cast: false }), 0, 0.08, 0);
  }
  // hats (stored to allow knocking off)
  c.hat = null;
  const hatG = G();
  const hc = s.hatColor;
  switch (s.hat) {
    case 'beanie':
      hatG.add(box(hs + 0.04, 0.14, hs + 0.04, hc));
      hatG.add(box(hs + 0.06, 0.05, hs + 0.06, hc).translateY(-0.06));
      hatG.position.y = top + 0.05;
      break;
    case 'cap':
      hatG.add(box(hs + 0.03, 0.1, hs + 0.03, hc));
      hatG.add(box(hs * 0.8, 0.025, 0.18, hc).translateZ(hs / 2 + 0.06).translateY(-0.04));
      hatG.position.y = top + 0.05;
      break;
    case 'captain':
      hatG.add(box(hs + 0.08, 0.12, hs + 0.08, hc));
      hatG.add(box(hs * 0.9, 0.025, 0.14, '#111').translateZ(hs / 2 + 0.06).translateY(-0.05));
      hatG.add(box(0.08, 0.06, 0.02, '#ffcc33', { emissive: '#ffcc33', ei: 0.3 }).translateZ(hs / 2 + 0.05).translateY(0.01));
      hatG.position.y = top + 0.07;
      break;
    case 'tyrolean':
      hatG.add(box(hs + 0.02, 0.14, hs - 0.02, hc));
      hatG.add(box(hs + 0.16, 0.025, hs + 0.12, hc).translateY(-0.06));
      hatG.add(box(0.025, 0.24, 0.05, '#f5f0e0').translateX(0.16).translateY(0.08).translateZ(-0.05));
      hatG.add(box(hs + 0.04, 0.03, hs, '#2a5a2a').translateY(-0.03));
      hatG.position.y = top + 0.07;
      break;
    case 'headband':
      hatG.add(box(hs + 0.02, 0.05, hs + 0.02, hc, { emissive: hc, ei: 0.3 }));
      hatG.position.y = top - 0.05;
      break;
    case 'bandana':
      hatG.add(box(hs + 0.03, 0.1, hs + 0.03, hc));
      hatG.add(box(0.08, 0.08, 0.1, hc).translateZ(-hs / 2 - 0.05));
      hatG.position.y = top + 0.0;
      break;
    case 'chef':
      hatG.add(box(hs + 0.02, 0.06, hs + 0.02, '#fff'));
      hatG.add(box(hs + 0.08, 0.26, hs + 0.08, '#fff').translateY(0.15));
      hatG.position.y = top + 0.04;
      break;
    case 'crown':
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        hatG.add(box(0.06, 0.12, 0.06, '#ffd23b', { emissive: '#ffb000', ei: 0.4 }).translateX(Math.sin(a) * 0.13).translateZ(Math.cos(a) * 0.13).translateY(0.06));
      }
      hatG.add(box(hs, 0.06, hs, '#ffd23b', { emissive: '#ffb000', ei: 0.4 }));
      hatG.position.y = top + 0.04;
      break;
    case 'tophat':
      hatG.add(box(hs, 0.3, hs, hc).translateY(0.12));
      hatG.add(box(hs + 0.14, 0.03, hs + 0.14, hc));
      hatG.position.y = top + 0.03;
      break;
    case 'helmet':
      hatG.add(box(hs + 0.06, 0.16, hs + 0.06, hc));
      hatG.position.y = top + 0.0;
      break;
    case 'tricorn':
      hatG.add(box(hs + 0.06, 0.12, hs + 0.02, hc));
      hatG.add(box(hs + 0.26, 0.05, 0.14, hc).translateZ(hs / 2 + 0.02).translateY(-0.02).rotateX(-0.4));
      hatG.add(box(0.14, 0.05, hs + 0.2, hc).translateX(hs / 2 + 0.06).translateY(-0.01).rotateZ(-0.4));
      hatG.add(box(0.14, 0.05, hs + 0.2, hc).translateX(-hs / 2 - 0.06).translateY(-0.01).rotateZ(0.4));
      hatG.add(box(hs + 0.08, 0.025, hs + 0.04, '#d4a017', { emissive: '#7a5a00', ei: 0.3 }).translateY(-0.045));
      hatG.add(box(0.07, 0.07, 0.02, '#ffffff').translateZ(hs / 2 + 0.06).translateY(0.02));
      hatG.position.y = top + 0.07;
      break;
    case 'sombrero':
      hatG.add(box(hs * 0.8, 0.22, hs * 0.8, hc).translateY(0.1));
      hatG.add(box(hs + 0.5, 0.04, hs + 0.5, hc));
      hatG.add(box(hs + 0.54, 0.06, 0.06, '#d4a017').translateZ(hs / 2 + 0.25).translateY(0.02));
      hatG.add(box(hs + 0.54, 0.06, 0.06, '#d4a017').translateZ(-hs / 2 - 0.25).translateY(0.02));
      hatG.add(box(hs * 0.82, 0.05, hs * 0.82, '#d62828').translateY(0.03));
      hatG.position.y = top + 0.06;
      break;
    case 'cowboy':
      hatG.add(box(hs - 0.02, 0.16, hs - 0.04, hc).translateY(0.07));
      hatG.add(box(hs + 0.24, 0.03, hs + 0.2, hc));
      hatG.add(box(hs, 0.03, hs - 0.02, '#3a2412').translateY(0.02));
      hatG.position.y = top + 0.05;
      break;
    case 'feather':
      hatG.add(box(hs + 0.03, 0.06, hs + 0.03, '#2b2b2b'));
      hatG.add(box(0.03, 0.22, 0.06, hc, { emissive: hc, ei: 0.4 }).translateY(0.12).translateZ(-0.1));
      hatG.position.y = top + 0.02;
      break;
  }
  if (hatG.children.length) {
    hatG.userData.name = { cap: 'Mütze', tophat: 'Zylinder', sombrero: 'Sombrero', cowboy: 'Cowboyhut', feather: 'Federhut', chef: 'Kochmütze', crown: 'Krone', pirate: 'Piratenhut', beanie: 'Wollmütze', police: 'Polizeimütze', tyrolean: 'Tirolerhut', bowler: 'Melone' }[s.hat] || 'Hut';
    hatG.children.forEach((m) => (m.castShadow = true));
    c.face.add(hatG);
    c.hat = hatG;
  }
  // stars for dizziness
  c.stars = G();
  for (let i = 0; i < 3; i++) {
    const st = box(0.07, 0.07, 0.07, '#ffe14a', { emissive: '#ffd000', ei: 1.5, cast: false });
    st.userData.a = (i / 3) * Math.PI * 2;
    c.stars.add(st);
  }
  c.stars.position.y = hy + hs / 2 + 0.15;
  c.stars.visible = false;
  c.neck.add(c.stars);
  // softer, slightly glossy skin
  const skinHex = new THREE.Color(skin).getHexString();
  for (const m of c.parts) if (m.material?.color && m.material.color.getHexString() === skinHex && m.material.roughness > 0.6) m.material.roughness = 0.52;
  c.root.scale.setScalar(s.scale);
  c.spec = s;
  c.pose = basePose();
  c.cur = basePose();
  return c;
}

export function basePose() {
  return {
    bx: 0, bz: 0, by: 0, hy: 0,
    sx: 0, sy: 0, sz: 0, nx: 0, ny: 0, nz: 0,
    lsx: 0, lsy: 0, lsz: -0.08, lex: -0.15,
    rsx: 0, rsy: 0, rsz: 0.08, rex: -0.15,
    lhx: 0, lhz: 0, lkx: 0, rhx: 0, rhz: 0, rkx: 0,
    brow: 0, // anger
  };
}

const KEYS = Object.keys(basePose());
export function applyPose(c, dt, rate = 14) {
  if (STYLE.voxel) rate *= 1.7; // snappier, puppet-like motion
  const p = c.pose, q = c.cur;
  for (const k of KEYS) q[k] = damp(q[k], p[k], rate, dt);
  c.body.rotation.set(q.bx, 0, q.bz);
  c.body.position.y = q.by;
  c.hips.position.y = 0.9 + q.hy;
  c.spine.rotation.set(q.sx, q.sy, q.sz);
  c.neck.rotation.set(q.nx, q.ny, q.nz);
  c.armL.sh.rotation.set(q.lsx, q.lsy, q.lsz);
  c.armL.el.rotation.x = q.lex;
  c.armR.sh.rotation.set(q.rsx, q.rsy, q.rsz);
  c.armR.el.rotation.x = q.rex;
  c.legL.hip.rotation.set(q.lhx, 0, q.lhz);
  c.legL.knee.rotation.x = q.lkx;
  c.legR.hip.rotation.set(q.rhx, 0, q.rhz);
  c.legR.knee.rotation.x = q.rkx;
  for (const b of c.brows) b.rotation.z = -b.userData.side * q.brow * 0.5;
}

export function resetPose(p) {
  Object.assign(p, basePose());
  return p;
}

// ------- random NPC appearance helpers -------
export const SKINS = ['#f1c9a5', '#e0ac7e', '#c68642', '#8d5524', '#5c3a1e', '#ffdbb5', '#d9a066'];
export const HAIRS = ['#1c1209', '#3b2414', '#6b4423', '#b5895b', '#e8c66a', '#9a2f12', '#d8d8d8', '#2a2a2a'];
export const randomLook = () => ({ skin: pick(SKINS), hair: pick(HAIRS) });
