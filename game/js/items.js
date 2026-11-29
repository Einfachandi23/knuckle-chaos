// Pick-up-able, throwable, breakable items
import * as THREE from 'three';
import { box, rand, pick, clamp } from './util.js';
import { Audio } from './audio.js';

const G = () => new THREE.Group();
const glass = (c) => ({ transparent: true, opacity: 0.75 });

// Build convention: grip end at y=0, striking end towards +y. len = total length along y.
export const ITEM_DEFS = {
  flasche: {
    name: 'Flasche', dmg: 16, throwDmg: 20, dur: 1, reach: 1.7, speed: 0.38, knock: 1.1, len: 0.34, r: 0.08, fragile: true,
    breakInto: ['scherbe'], breakSfx: 'glass', hitSfx: 'bonk', debris: [0x2f7d32, 0x6dbb6f, 0xd9ffe0], upright: true,
    build(o = {}) {
      const g = G(), col = o.color || pick(['#2f7d32', '#6b3d12', '#2a5d8f']);
      g.add(box(0.035, 0.11, 0.035, col).translateY(0.055));
      g.add(box(0.09, 0.22, 0.09, col).translateY(0.22));
      g.add(box(0.092, 0.08, 0.092, '#efe6c8').translateY(0.22));
      return g;
    },
  },
  scherbe: {
    name: 'Zerbrochene Flasche', dmg: 22, throwDmg: 12, dur: 4, reach: 1.6, speed: 0.32, knock: 0.8, len: 0.2, r: 0.06, sharp: true,
    breakSfx: 'glass', hitSfx: 'slap', debris: [0x2f7d32, 0xd9ffe0],
    build() {
      const g = G();
      g.add(box(0.035, 0.11, 0.035, '#2f7d32').translateY(0.055));
      g.add(box(0.07, 0.05, 0.07, '#2f7d32').translateY(0.13));
      for (let i = 0; i < 3; i++) g.add(box(0.02, rand(0.04, 0.08), 0.03, '#4c9a4f').translateY(0.18).translateX(-0.025 + i * 0.025));
      return g;
    },
  },
  krug: {
    name: 'Bierkrug', dmg: 18, throwDmg: 20, dur: 2, reach: 1.6, speed: 0.4, knock: 1.2, len: 0.2, r: 0.09, fragile: true,
    breakSfx: 'glass', hitSfx: 'bonk', debris: [0xf2c14e, 0xffffff, 0xd9ffe0], upright: true, flipUp: true,
    build() {
      const g = G();
      g.add(box(0.12, 0.16, 0.12, '#cfe9f5', glass()).translateY(0.1));
      g.add(box(0.11, 0.12, 0.11, '#f2b33a').translateY(0.08));
      g.add(box(0.125, 0.03, 0.125, '#ffffff').translateY(0.17));
      g.add(box(0.03, 0.1, 0.04, '#cfe9f5').translateX(0.08).translateY(0.1));
      return g;
    },
  },
  mass: {
    name: 'Maßkrug', dmg: 23, throwDmg: 24, dur: 3, reach: 1.6, speed: 0.45, knock: 1.4, len: 0.26, r: 0.1, fragile: true,
    breakSfx: 'glass', hitSfx: 'bonk', debris: [0xf2c14e, 0xffffff, 0xd9ffe0], upright: true, flipUp: true,
    build() {
      const g = G();
      g.add(box(0.15, 0.22, 0.15, '#dff3fb', glass()).translateY(0.12));
      g.add(box(0.14, 0.17, 0.14, '#f2a91f').translateY(0.1));
      g.add(box(0.155, 0.05, 0.155, '#ffffff').translateY(0.21));
      g.add(box(0.035, 0.14, 0.05, '#dff3fb').translateX(0.1).translateY(0.12));
      return g;
    },
  },
  stuhl: {
    name: 'Stuhl', dmg: 30, throwDmg: 30, dur: 3, reach: 1.9, speed: 0.7, knock: 2.2, len: 0.95, r: 0.32, twoHand: true, heavy: true,
    breakInto: ['stuhlbein', 'stuhlbein'], breakSfx: 'wood', hitSfx: 'wood', debris: [0x7a4b2a, 0x5a361d], upright: true,
    build(o = {}) {
      const g = G(), c = o.color || '#7a4b2a';
      // upside-down chair: backrest top at y=0
      g.add(box(0.42, 0.06, 0.05, c).translateY(0.03).translateZ(-0.19));
      g.add(box(0.05, 0.5, 0.05, c).translateY(0.25).translateZ(-0.19).translateX(-0.18));
      g.add(box(0.05, 0.5, 0.05, c).translateY(0.25).translateZ(-0.19).translateX(0.18));
      g.add(box(0.36, 0.05, 0.03, c).translateY(0.22).translateZ(-0.19));
      g.add(box(0.44, 0.05, 0.44, c).translateY(0.52));
      for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) g.add(box(0.05, 0.42, 0.05, c).translateY(0.75).translateX(x).translateZ(z));
      return g;
    },
  },
  hocker: {
    name: 'Barhocker', dmg: 26, throwDmg: 26, dur: 3, reach: 1.8, speed: 0.6, knock: 2.0, len: 0.75, r: 0.25, twoHand: true, heavy: true,
    breakInto: ['stuhlbein'], breakSfx: 'wood', hitSfx: 'wood', debris: [0x5a361d, 0xa33b2b], upright: true,
    build(o = {}) {
      const g = G();
      for (const [x, z] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) g.add(box(0.04, 0.68, 0.04, '#3a2412').translateY(0.34).translateX(x).translateZ(z));
      g.add(box(0.2, 0.03, 0.03, '#3a2412').translateY(0.3).translateZ(0.12));
      g.add(box(0.36, 0.07, 0.36, o.color || '#a33b2b').translateY(0.71));
      return g;
    },
  },
  stuhlbein: {
    name: 'Stuhlbein', dmg: 14, throwDmg: 12, dur: 5, reach: 1.8, speed: 0.36, knock: 1.0, len: 0.45, r: 0.05,
    breakSfx: 'wood', hitSfx: 'wood', debris: [0x7a4b2a],
    build() {
      const g = G();
      g.add(box(0.05, 0.45, 0.05, '#7a4b2a').translateY(0.225));
      return g;
    },
  },
  pfanne: {
    name: 'Bratpfanne', dmg: 24, throwDmg: 22, dur: 60, reach: 1.8, speed: 0.48, knock: 1.7, len: 0.55, r: 0.17,
    hitSfx: 'bonk', debris: [0x333333],
    build() {
      const g = G();
      g.add(box(0.04, 0.25, 0.03, '#3a2412').translateY(0.125));
      g.add(box(0.3, 0.3, 0.04, '#2b2b2b').translateY(0.4));
      g.add(box(0.32, 0.03, 0.08, '#3b3b3b').translateY(0.25));
      g.add(box(0.32, 0.03, 0.08, '#3b3b3b').translateY(0.55));
      return g;
    },
  },
  queue: {
    name: 'Billardqueue', dmg: 15, throwDmg: 14, dur: 3, reach: 2.4, speed: 0.42, knock: 1.1, len: 1.4, r: 0.05,
    breakInto: ['queuehalb', 'queuehalb'], breakSfx: 'wood', hitSfx: 'wood', debris: [0xd9b77a, 0x3a2412],
    build() {
      const g = G();
      g.add(box(0.045, 0.6, 0.045, '#3a2412').translateY(0.3));
      g.add(box(0.03, 0.78, 0.03, '#d9b77a').translateY(0.99));
      g.add(box(0.032, 0.03, 0.032, '#4fa3ff').translateY(1.39));
      return g;
    },
  },
  queuehalb: {
    name: 'Halbe Queue', dmg: 12, throwDmg: 10, dur: 3, reach: 1.9, speed: 0.34, knock: 0.9, len: 0.7, r: 0.04,
    breakSfx: 'wood', hitSfx: 'wood', debris: [0xd9b77a],
    build() {
      const g = G();
      g.add(box(0.04, 0.7, 0.04, '#d9b77a').translateY(0.35));
      return g;
    },
  },
  fisch: {
    name: 'Hering', dmg: 9, throwDmg: 10, dur: 999, reach: 1.7, speed: 0.34, knock: 2.6, len: 0.5, r: 0.07,
    hitSfx: 'slap', debris: [0x9fb8c9],
    build(o = {}) {
      const g = G(), c = o.color || '#8fb3c9';
      g.add(box(0.16, 0.08, 0.02, c).translateY(0.04));
      g.add(box(0.06, 0.1, 0.04, c).translateY(0.12));
      g.add(box(0.12, 0.32, 0.06, c).translateY(0.3));
      g.add(box(0.1, 0.1, 0.055, '#c9dbe6').translateY(0.4));
      g.add(box(0.02, 0.02, 0.07, '#111').translateY(0.42).translateX(0.03));
      return g;
    },
  },
  thunfisch: {
    name: 'Thunfisch', dmg: 20, throwDmg: 24, dur: 999, reach: 1.9, speed: 0.62, knock: 3.2, len: 0.95, r: 0.18, twoHand: true, heavy: true,
    hitSfx: 'slap', debris: [0x4a6b8a],
    build() {
      const g = G();
      g.add(box(0.32, 0.14, 0.04, '#3d5a75').translateY(0.07));
      g.add(box(0.1, 0.15, 0.08, '#3d5a75').translateY(0.2));
      g.add(box(0.26, 0.6, 0.16, '#3d5a75').translateY(0.55));
      g.add(box(0.2, 0.5, 0.165, '#c0ccd6').translateY(0.55).translateX(0.04));
      g.add(box(0.2, 0.16, 0.14, '#3d5a75').translateY(0.88));
      g.add(box(0.03, 0.03, 0.17, '#111').translateY(0.9).translateX(0.06));
      return g;
    },
  },
  besen: {
    name: 'Besen', dmg: 12, throwDmg: 10, dur: 5, reach: 2.2, speed: 0.48, knock: 1.6, len: 1.45, r: 0.12,
    breakInto: ['stuhlbein'], breakSfx: 'wood', hitSfx: 'wood', debris: [0xd8b75a, 0x7a4b2a],
    build() {
      const g = G();
      g.add(box(0.04, 1.2, 0.04, '#9a6a3a').translateY(0.6));
      g.add(box(0.28, 0.25, 0.08, '#d8b75a').translateY(1.32));
      return g;
    },
  },
  anker: {
    name: 'Anker', dmg: 55, throwDmg: 50, dur: 999, reach: 2.1, speed: 1.0, knock: 3.8, len: 1.1, r: 0.3, twoHand: true, heavy: true, superHeavy: true,
    hitSfx: 'metal', debris: [0x444444],
    build() {
      const g = G(), c = '#4a4f55';
      g.add(box(0.2, 0.06, 0.06, c).translateY(0.03));
      g.add(box(0.08, 1.0, 0.08, c).translateY(0.5));
      g.add(box(0.5, 0.08, 0.08, c).translateY(0.92));
      g.add(box(0.08, 0.2, 0.08, c).translateY(0.84).translateX(0.25));
      g.add(box(0.08, 0.2, 0.08, c).translateY(0.84).translateX(-0.25));
      g.add(box(0.36, 0.06, 0.06, c).translateY(0.18));
      return g;
    },
  },
  brezel: {
    name: 'Brezel', dmg: 4, throwDmg: 4, dur: 999, reach: 1.5, speed: 0.3, knock: 0.4, len: 0.2, r: 0.1, food: 20,
    hitSfx: 'slap', debris: [0x9a5a20],
    build() {
      const g = G(), c = '#9a5a20';
      g.add(box(0.24, 0.05, 0.05, c).translateY(0.02));
      g.add(box(0.05, 0.05, 0.18, c).translateY(0.02).translateX(-0.1));
      g.add(box(0.05, 0.05, 0.18, c).translateY(0.02).translateX(0.1));
      g.add(box(0.2, 0.05, 0.05, c).translateY(0.02).translateZ(0.09));
      g.add(box(0.03, 0.055, 0.03, '#ffffff').translateY(0.025).translateX(0.05));
      return g;
    },
  },
  wurst: {
    name: 'Weißwurst', dmg: 3, throwDmg: 4, dur: 999, reach: 1.5, speed: 0.3, knock: 0.3, len: 0.26, r: 0.05, food: 15,
    hitSfx: 'slap', debris: [0xe9e2cf],
    build() {
      const g = G();
      g.add(box(0.06, 0.26, 0.06, '#efe8d6').translateY(0.13));
      return g;
    },
  },
  herz: {
    name: 'Lebkuchenherz', dmg: 5, throwDmg: 6, dur: 999, reach: 1.5, speed: 0.3, knock: 0.6, len: 0.3, r: 0.15, food: 30,
    hitSfx: 'slap', debris: [0x8a4a1c],
    build() {
      const g = G();
      g.add(box(0.12, 0.2, 0.03, '#8a4a1c').translateY(0.12).translateX(-0.05).rotateZ(0.5));
      g.add(box(0.12, 0.2, 0.03, '#8a4a1c').translateY(0.12).translateX(0.05).rotateZ(-0.5));
      g.add(box(0.2, 0.02, 0.035, '#ff5fa2').translateY(0.16));
      return g;
    },
  },
  pizza: {
    name: 'Pizzastück', dmg: 3, throwDmg: 4, dur: 999, reach: 1.5, speed: 0.3, knock: 0.4, len: 0.25, r: 0.1, food: 15,
    hitSfx: 'slap', debris: [0xf2c14e, 0xc0392b],
    build() {
      const g = G();
      g.add(box(0.16, 0.25, 0.02, '#f2c14e').translateY(0.125));
      g.add(box(0.03, 0.03, 0.025, '#c0392b').translateY(0.12).translateX(0.03));
      g.add(box(0.03, 0.03, 0.025, '#c0392b').translateY(0.18).translateX(-0.03));
      g.add(box(0.18, 0.04, 0.03, '#b07b2a').translateY(0.24));
      return g;
    },
  },
  tube: {
    name: 'Astronautennahrung', dmg: 3, throwDmg: 4, dur: 999, reach: 1.5, speed: 0.3, knock: 0.3, len: 0.24, r: 0.05, food: 20,
    hitSfx: 'slap', debris: [0xcccccc],
    build() {
      const g = G();
      g.add(box(0.08, 0.2, 0.04, '#e6e6e6').translateY(0.12));
      g.add(box(0.03, 0.04, 0.03, '#ff7a00').translateY(0.02));
      g.add(box(0.082, 0.06, 0.042, '#3aa0ff').translateY(0.14));
      return g;
    },
  },
  fass: {
    name: 'Fässchen', dmg: 28, throwDmg: 34, dur: 2, reach: 1.7, speed: 0.75, knock: 2.6, len: 0.6, r: 0.27, twoHand: true, heavy: true, fragile: true,
    breakInto: ['stuhlbein'], breakSfx: 'wood', hitSfx: 'wood', debris: [0x7a4b2a, 0x5a361d, 0xf2c14e], upright: true,
    build() {
      const g = G();
      g.add(box(0.42, 0.6, 0.42, '#7a4b2a').translateY(0.3));
      g.add(box(0.44, 0.04, 0.44, '#555').translateY(0.1));
      g.add(box(0.44, 0.04, 0.44, '#555').translateY(0.5));
      g.add(box(0.46, 0.14, 0.46, '#7a4b2a').translateY(0.3));
      return g;
    },
  },
  gitarre: {
    name: 'E-Gitarre', dmg: 28, throwDmg: 22, dur: 2, reach: 1.9, speed: 0.6, knock: 2.0, len: 0.95, r: 0.2, twoHand: true,
    breakInto: ['stuhlbein'], breakSfx: 'twang', hitSfx: 'twang', debris: [0xd62828, 0x222222, 0xffffff],
    build() {
      const g = G();
      g.add(box(0.08, 0.06, 0.03, '#222').translateY(0.03));
      g.add(box(0.05, 0.52, 0.03, '#3a2412').translateY(0.3));
      g.add(box(0.3, 0.36, 0.07, '#d62828').translateY(0.72));
      g.add(box(0.2, 0.12, 0.072, '#ffffff').translateY(0.66));
      return g;
    },
  },
  skateboard: {
    name: 'Skateboard', dmg: 20, throwDmg: 22, dur: 6, reach: 1.8, speed: 0.5, knock: 1.8, len: 0.8, r: 0.18,
    breakSfx: 'wood', hitSfx: 'wood', debris: [0x2bf3ff, 0x222222],
    build() {
      const g = G();
      g.add(box(0.2, 0.8, 0.03, '#2bf3ff').translateY(0.4));
      g.add(box(0.202, 0.6, 0.032, '#222').translateY(0.4));
      for (const y of [0.15, 0.65]) for (const x of [-0.08, 0.08]) g.add(box(0.05, 0.05, 0.05, '#ffe14a').translateY(y).translateX(x).translateZ(0.04));
      return g;
    },
  },
  neon: {
    name: 'Neonröhre', dmg: 20, throwDmg: 22, dur: 1, reach: 2.0, speed: 0.42, knock: 1.2, len: 1.0, r: 0.05, fragile: true,
    breakSfx: 'spark', hitSfx: 'glass', debris: [0xff4fd8, 0xffffff], glowDebris: true,
    build(o = {}) {
      const g = G(), c = o.color || pick(['#ff4fd8', '#2bf3ff', '#ffe14a']);
      g.add(box(0.04, 1.0, 0.04, c, { emissive: c, ei: 2.5, cast: false }).translateY(0.5));
      g.add(box(0.05, 0.05, 0.05, '#888').translateY(0.02));
      g.add(box(0.05, 0.05, 0.05, '#888').translateY(0.98));
      return g;
    },
  },
  kugel: {
    name: 'Billardkugel', dmg: 10, throwDmg: 18, dur: 999, reach: 1.5, speed: 0.32, knock: 1.2, len: 0.1, r: 0.06, small: true,
    hitSfx: 'bonk', debris: [0xffffff],
    build(o = {}) {
      const g = G(), c = o.color || pick(['#d62828', '#ffe14a', '#2a5d8f', '#7b2bff', '#111111', '#2f7d32', '#ff7a00']);
      g.add(box(0.1, 0.1, 0.1, c).translateY(0.05));
      g.add(box(0.045, 0.045, 0.102, '#ffffff').translateY(0.05));
      return g;
    },
  },
  tablett: {
    name: 'Tablett', dmg: 13, throwDmg: 16, dur: 8, reach: 1.7, speed: 0.4, knock: 1.4, len: 0.4, r: 0.18,
    hitSfx: 'metal', breakSfx: 'metal', debris: [0xcccccc],
    build() {
      const g = G();
      g.add(box(0.3, 0.4, 0.02, '#c9d1d9').translateY(0.2));
      g.add(box(0.32, 0.02, 0.03, '#8b949e').translateY(0.39));
      return g;
    },
  },
  schluessel: {
    name: 'Schraubenschlüssel', dmg: 22, throwDmg: 20, dur: 40, reach: 1.7, speed: 0.42, knock: 1.4, len: 0.48, r: 0.07,
    hitSfx: 'metal', debris: [0x888888],
    build() {
      const g = G();
      g.add(box(0.05, 0.4, 0.03, '#9aa3ad').translateY(0.2));
      g.add(box(0.15, 0.08, 0.035, '#9aa3ad').translateY(0.42));
      g.add(box(0.05, 0.05, 0.036, '#333').translateY(0.44));
      g.add(box(0.055, 0.14, 0.035, '#ff7a00').translateY(0.07));
      return g;
    },
  },
  rohr: {
    name: 'Rohr', dmg: 24, throwDmg: 20, dur: 20, reach: 2.0, speed: 0.5, knock: 1.6, len: 0.95, r: 0.06,
    hitSfx: 'metal', debris: [0x777777],
    build(o = {}) {
      const g = G();
      g.add(box(0.06, 0.95, 0.06, o.color || '#6d7680').translateY(0.475));
      g.add(box(0.08, 0.06, 0.08, '#4a4f55').translateY(0.9));
      return g;
    },
  },
  glibber: {
    name: 'Glibber-Becher', dmg: 6, throwDmg: 8, dur: 1, reach: 1.5, speed: 0.3, knock: 0.6, len: 0.16, r: 0.07, fragile: true, stun: 2.0,
    breakSfx: 'goo', hitSfx: 'goo', debris: [0x7dff3b, 0x3bff8a], upright: true, flipUp: true, splat: 0x5dd62a,
    build() {
      const g = G();
      g.add(box(0.1, 0.14, 0.1, '#e6e6e6', { transparent: true, opacity: 0.6 }).translateY(0.07));
      g.add(box(0.09, 0.1, 0.09, '#7dff3b', { emissive: '#4fd81a', ei: 0.8 }).translateY(0.06));
      return g;
    },
  },
  loescher: {
    name: 'Feuerlöscher', dmg: 30, throwDmg: 30, dur: 6, reach: 1.7, speed: 0.7, knock: 2.4, len: 0.55, r: 0.12, twoHand: true, heavy: true,
    breakSfx: 'metal', hitSfx: 'metal', debris: [0xd62828, 0xffffff], cloud: true,
    build() {
      const g = G();
      g.add(box(0.16, 0.42, 0.16, '#d62828').translateY(0.21));
      g.add(box(0.08, 0.08, 0.08, '#222').translateY(0.46));
      g.add(box(0.04, 0.04, 0.16, '#222').translateY(0.48).translateZ(0.08));
      return g;
    },
  },
  gummihuhn: {
    name: 'Gummihuhn', dmg: 5, throwDmg: 6, dur: 999, reach: 1.7, speed: 0.3, knock: 4.5, len: 0.45, r: 0.08,
    hitSfx: 'squeak', debris: [0xffe14a],
    build() {
      const g = G();
      g.add(box(0.05, 0.12, 0.05, '#ff9a1f').translateY(0.06));
      g.add(box(0.1, 0.26, 0.08, '#ffe14a').translateY(0.24));
      g.add(box(0.09, 0.09, 0.08, '#ffe14a').translateY(0.41));
      g.add(box(0.025, 0.06, 0.06, '#e01e1e').translateY(0.47));
      g.add(box(0.04, 0.025, 0.06, '#ff9a1f').translateY(0.4).translateZ(0.06));
      return g;
    },
  },
  tuba: {
    name: 'Tuba', dmg: 32, throwDmg: 30, dur: 3, reach: 1.9, speed: 0.75, knock: 2.8, len: 0.9, r: 0.3, twoHand: true, heavy: true,
    breakSfx: 'metal', hitSfx: 'metal', debris: [0xd4a017],
    build() {
      const g = G(), c = '#d4a017';
      g.add(box(0.08, 0.5, 0.08, c, { emissive: '#7a5a00', ei: 0.3 }).translateY(0.25));
      g.add(box(0.2, 0.25, 0.14, c, { emissive: '#7a5a00', ei: 0.3 }).translateY(0.45));
      g.add(box(0.42, 0.25, 0.42, c, { emissive: '#7a5a00', ei: 0.3 }).translateY(0.78));
      g.add(box(0.36, 0.02, 0.36, '#3a2a00').translateY(0.905));
      return g;
    },
  },
  trompete: {
    name: 'Trompete', dmg: 15, throwDmg: 14, dur: 4, reach: 1.6, speed: 0.36, knock: 1.2, len: 0.5, r: 0.08,
    breakSfx: 'metal', hitSfx: 'metal', debris: [0xd4a017],
    build() {
      const g = G(), c = '#e0b02a';
      g.add(box(0.04, 0.4, 0.04, c, { emissive: '#7a5a00', ei: 0.3 }).translateY(0.2));
      g.add(box(0.14, 0.12, 0.14, c, { emissive: '#7a5a00', ei: 0.3 }).translateY(0.44));
      g.add(box(0.06, 0.1, 0.06, c).translateY(0.2).translateZ(0.05));
      return g;
    },
  },
  joystick: {
    name: 'Arcade-Joystick', dmg: 14, throwDmg: 16, dur: 4, reach: 1.6, speed: 0.36, knock: 1.1, len: 0.4, r: 0.1,
    breakSfx: 'spark', hitSfx: 'bonk', debris: [0x222222, 0xff2b2b], glowDebris: true,
    build() {
      const g = G();
      g.add(box(0.2, 0.08, 0.2, '#222').translateY(0.04));
      g.add(box(0.03, 0.22, 0.03, '#888').translateY(0.18));
      g.add(box(0.08, 0.08, 0.08, '#ff2b2b').translateY(0.32));
      return g;
    },
  },
  laserschwert: {
    name: 'Leuchtstab', dmg: 26, throwDmg: 18, dur: 25, reach: 2.1, speed: 0.38, knock: 1.6, len: 1.05, r: 0.06,
    breakSfx: 'spark', hitSfx: 'spark', debris: [0x3bf3ff], glowDebris: true,
    build() {
      const g = G();
      g.add(box(0.06, 0.22, 0.06, '#555').translateY(0.11));
      g.add(box(0.05, 0.8, 0.05, '#3bf3ff', { emissive: '#3bf3ff', ei: 3, cast: false }).translateY(0.62));
      return g;
    },
  },
  saebel: {
    name: 'Säbel', dmg: 30, throwDmg: 22, dur: 30, reach: 2.0, speed: 0.42, knock: 1.4, len: 0.95, r: 0.06, sharp: true,
    hitSfx: 'metal', breakSfx: 'metal', debris: [0xcfd6dd],
    build() {
      const g = G();
      g.add(box(0.04, 0.16, 0.04, '#3a2412').translateY(0.08));
      g.add(box(0.16, 0.04, 0.05, '#d4a017', { emissive: '#7a5a00', ei: 0.3, metal: 0.8, rough: 0.3 }).translateY(0.17));
      g.add(box(0.05, 0.72, 0.012, '#dfe6ee', { metal: 0.9, rough: 0.2 }).translateY(0.55).rotateZ(0.06));
      g.add(box(0.03, 0.1, 0.013, '#dfe6ee', { metal: 0.9, rough: 0.2 }).translateY(0.92).translateX(0.03).rotateZ(0.35));
      return g;
    },
  },
  machete: {
    name: 'Machete', dmg: 32, throwDmg: 20, dur: 30, reach: 1.9, speed: 0.4, knock: 1.3, len: 0.75, r: 0.06, sharp: true,
    hitSfx: 'metal', breakSfx: 'metal', debris: [0xcfd6dd],
    build() {
      const g = G();
      g.add(box(0.045, 0.18, 0.04, '#2a2a2a').translateY(0.09));
      g.add(box(0.09, 0.55, 0.012, '#c9d1d9', { metal: 0.85, rough: 0.3 }).translateY(0.46));
      g.add(box(0.11, 0.08, 0.013, '#c9d1d9', { metal: 0.85, rough: 0.3 }).translateY(0.72).translateX(0.01));
      return g;
    },
  },
  kanonenkugel: {
    name: 'Kanonenkugel', dmg: 22, throwDmg: 44, dur: 999, reach: 1.5, speed: 0.55, knock: 3.5, len: 0.24, r: 0.12, heavy: true,
    hitSfx: 'metal', debris: [0x222222],
    build() {
      const g = G();
      g.add(box(0.22, 0.22, 0.22, '#1c1c1c', { metal: 0.7, rough: 0.5 }).translateY(0.11));
      return g;
    },
  },
  papagei: {
    name: 'Papagei (ausgestopft)', dmg: 7, throwDmg: 9, dur: 999, reach: 1.6, speed: 0.3, knock: 3.2, len: 0.4, r: 0.1,
    hitSfx: 'squeak', debris: [0xd62828, 0x2f9a4a, 0xffd23b],
    build() {
      const g = G();
      g.add(box(0.12, 0.22, 0.12, '#d62828').translateY(0.15));
      g.add(box(0.1, 0.1, 0.1, '#d62828').translateY(0.31));
      g.add(box(0.05, 0.05, 0.06, '#ffd23b').translateY(0.3).translateZ(0.07));
      g.add(box(0.03, 0.18, 0.13, '#2f9a4a').translateY(0.15).translateX(0.07));
      g.add(box(0.03, 0.18, 0.13, '#2a5d8f').translateY(0.15).translateX(-0.07));
      g.add(box(0.06, 0.14, 0.03, '#2a5d8f').translateY(0.02));
      return g;
    },
  },
  ruder: {
    name: 'Ruder', dmg: 22, throwDmg: 18, dur: 6, reach: 2.4, speed: 0.6, knock: 2.4, len: 1.6, r: 0.12, twoHand: true,
    breakInto: ['stuhlbein'], breakSfx: 'wood', hitSfx: 'wood', debris: [0x9a6a3a],
    build() {
      const g = G();
      g.add(box(0.05, 1.15, 0.05, '#9a6a3a').translateY(0.575));
      g.add(box(0.2, 0.45, 0.04, '#8a5a2a').translateY(1.36));
      return g;
    },
  },
  goldtruhe: {
    name: 'Schatztruhe', dmg: 30, throwDmg: 38, dur: 1, reach: 1.6, speed: 0.8, knock: 3, len: 0.45, r: 0.28, twoHand: true, heavy: true, fragile: true,
    breakInto: ['stuhlbein'], breakSfx: 'wood', hitSfx: 'wood', debris: [0xffd23b, 0xffe98a, 0x7a4b2a], glowDebris: true,
    build() {
      const g = G();
      g.add(box(0.5, 0.3, 0.34, '#6b3d1a').translateY(0.15));
      g.add(box(0.52, 0.14, 0.36, '#7a4b2a').translateY(0.37));
      g.add(box(0.53, 0.04, 0.37, '#d4a017', { metal: 0.8, rough: 0.3 }).translateY(0.3));
      g.add(box(0.08, 0.1, 0.02, '#d4a017', { metal: 0.8, rough: 0.3 }).translateY(0.3).translateZ(0.18));
      return g;
    },
  },
  pinata: {
    name: 'Piñata', dmg: 10, throwDmg: 14, dur: 2, reach: 1.7, speed: 0.45, knock: 2.2, len: 0.6, r: 0.22, fragile: true,
    breakSfx: 'wood', hitSfx: 'slap', debris: [0xff3b6b, 0xffd23b, 0x3bd1ff, 0x7dff3b, 0xc33bff], glowDebris: true, candy: true,
    build() {
      const g = G(), cs = ['#ff3b6b', '#ffd23b', '#3bd1ff', '#7dff3b', '#c33bff'];
      for (let i = 0; i < 4; i++) g.add(box(0.36, 0.08, 0.2, cs[i]).translateY(0.12 + i * 0.08));
      g.add(box(0.14, 0.14, 0.14, cs[4]).translateY(0.5).translateZ(0.12));
      for (let i = 0; i < 4; i++) g.add(box(0.05, 0.14, 0.05, cs[i]).translateY(0.02).translateX(-0.12 + i * 0.08));
      return g;
    },
  },
  kaktus: {
    name: 'Topfkaktus', dmg: 18, throwDmg: 20, dur: 2, reach: 1.6, speed: 0.5, knock: 1.6, len: 0.6, r: 0.15, fragile: true, sharp: true,
    breakSfx: 'glass', hitSfx: 'slap', debris: [0x2f7d32, 0xb8583a],
    build() {
      const g = G();
      g.add(box(0.2, 0.16, 0.2, '#b8583a').translateY(0.08));
      g.add(box(0.1, 0.4, 0.1, '#2f7d32').translateY(0.36));
      g.add(box(0.06, 0.14, 0.06, '#2f7d32').translateY(0.42).translateX(0.08));
      g.add(box(0.06, 0.1, 0.06, '#2f7d32').translateY(0.34).translateX(-0.08));
      g.add(box(0.05, 0.05, 0.05, '#ff5fa2').translateY(0.58));
      return g;
    },
  },
  baseball: {
    name: 'Baseballschläger', dmg: 26, throwDmg: 20, dur: 10, reach: 2.0, speed: 0.5, knock: 2.4, len: 0.9, r: 0.06,
    breakInto: ['stuhlbein'], breakSfx: 'wood', hitSfx: 'wood', debris: [0xd9b77a],
    build() {
      const g = G();
      g.add(box(0.04, 0.3, 0.04, '#2a2a2a').translateY(0.15));
      g.add(box(0.055, 0.3, 0.055, '#d9b77a').translateY(0.45));
      g.add(box(0.075, 0.3, 0.075, '#d9b77a').translateY(0.75));
      return g;
    },
  },
  goldschlaeger: {
    name: 'Goldener Schläger', dmg: 34, throwDmg: 26, dur: 999, reach: 2.0, speed: 0.5, knock: 3.2, len: 0.9, r: 0.06,
    hitSfx: 'bonk', debris: [0xffd23b],
    build() {
      const g = G(), m = { emissive: '#7a5a00', ei: 0.4, metal: 1, rough: 0.25 };
      g.add(box(0.04, 0.3, 0.04, '#1a1a1a').translateY(0.15));
      g.add(box(0.055, 0.3, 0.055, '#ffcf33', m).translateY(0.45));
      g.add(box(0.075, 0.3, 0.075, '#ffcf33', m).translateY(0.75));
      return g;
    },
  },
  riesenwurst: {
    name: 'Riesensalami', dmg: 22, throwDmg: 20, dur: 999, reach: 2.6, speed: 0.6, knock: 3.4, len: 1.9, r: 0.08, twoHand: true,
    hitSfx: 'slap', debris: [0xa0522d, 0xf4e0d0],
    build() {
      const g = G();
      g.add(box(0.14, 1.8, 0.14, '#9a4a2a').translateY(0.92));
      for (let i = 0; i < 9; i++) g.add(box(0.03, 0.03, 0.02, '#f4e0d0').translateY(0.15 + i * 0.19).translateZ(0.075).translateX((i % 2) * 0.04 - 0.02));
      g.add(box(0.05, 0.08, 0.05, '#d8c8a0').translateY(1.86));
      g.add(box(0.05, 0.08, 0.05, '#d8c8a0').translateY(0.0));
      return g;
    },
  },
  schuh: {
    name: 'Schuh', dmg: 5, throwDmg: 9, dur: 999, reach: 1.4, speed: 0.3, knock: 1.2, len: 0.28, r: 0.08,
    hitSfx: 'slap', debris: [0x2a1d14],
    build() {
      const g = G();
      g.add(box(0.11, 0.08, 0.28, '#2a1d14').translateY(0.05));
      g.add(box(0.12, 0.025, 0.29, '#111').translateY(0.0125));
      g.add(box(0.1, 0.06, 0.1, '#2a1d14').translateY(0.11).translateZ(-0.08));
      return g;
    },
  },
  dose: {
    name: 'Konservendose', dmg: 8, throwDmg: 13, dur: 999, reach: 1.4, speed: 0.3, knock: 1.1, len: 0.14, r: 0.06,
    hitSfx: 'metal', debris: [0xb0b8c0], upright: true, flipUp: true,
    build(o = {}) {
      const g = G();
      const c = o.color || ['#c0392b', '#2a7fd4', '#2f9a4a', '#ffd23b'][Math.floor(Math.random() * 4)];
      g.add(box(0.1, 0.13, 0.1, '#b0b8c0', { metal: 0.7, rough: 0.3 }).translateY(0.065));
      g.add(box(0.105, 0.08, 0.105, c).translateY(0.065));
      return g;
    },
  },
  wagen: {
    name: 'Einkaufswagen', dmg: 24, throwDmg: 28, dur: 6, reach: 1.9, speed: 0.75, knock: 3.0, len: 1.0, r: 0.4, twoHand: true, heavy: true,
    hitSfx: 'metal', breakSfx: 'metal', debris: [0xb0b8c0, 0x2a7fd4], upright: true, flipUp: true,
    build() {
      const g = G();
      const m = { metal: 0.8, rough: 0.35 };
      g.add(box(0.55, 0.04, 0.8, '#b0b8c0', m).translateY(0.42));
      g.add(box(0.04, 0.45, 0.8, '#b0b8c0', m).translateY(0.65).translateX(0.27));
      g.add(box(0.04, 0.45, 0.8, '#b0b8c0', m).translateY(0.65).translateX(-0.27));
      g.add(box(0.55, 0.45, 0.04, '#b0b8c0', m).translateY(0.65).translateZ(0.4));
      g.add(box(0.55, 0.38, 0.04, '#b0b8c0', m).translateY(0.62).translateZ(-0.4));
      g.add(box(0.6, 0.05, 0.05, '#2a7fd4').translateY(0.95).translateZ(0.48));
      for (const [x, z] of [[-0.22, -0.32], [0.22, -0.32], [-0.22, 0.32], [0.22, 0.32]]) g.add(box(0.06, 0.12, 0.12, '#222').translateY(0.06).translateX(x).translateZ(z));
      return g;
    },
  },
  torte: {
    name: 'Tortenstück', dmg: 4, throwDmg: 6, dur: 1, reach: 1.4, speed: 0.3, knock: 0.6, len: 0.16, r: 0.1, food: 20, fragile: true,
    hitSfx: 'slap', breakSfx: 'slap', debris: [0xfff4f0, 0xff9ac0, 0xf2c14e], splat: 0xfff0f4,
    build() {
      const g = G();
      g.add(box(0.16, 0.1, 0.12, '#f2c14e').translateY(0.05));
      g.add(box(0.17, 0.04, 0.13, '#fff4f0').translateY(0.12));
      g.add(box(0.05, 0.04, 0.05, '#d62828').translateY(0.16));
      return g;
    },
  },
  sektglas: {
    name: 'Sektglas', dmg: 10, throwDmg: 14, dur: 1, reach: 1.4, speed: 0.3, knock: 0.8, len: 0.2, r: 0.05, fragile: true,
    breakInto: ['scherbe'], breakSfx: 'glass', hitSfx: 'bonk', debris: [0xffffff, 0xf2e3a0, 0xd9ffe0], upright: true, flipUp: true,
    build() {
      const g = G();
      g.add(box(0.07, 0.01, 0.07, '#e8f6ff', glass()).translateY(0.005));
      g.add(box(0.015, 0.08, 0.015, '#e8f6ff', glass()).translateY(0.05));
      g.add(box(0.06, 0.1, 0.06, '#e8f6ff', glass()).translateY(0.14));
      g.add(box(0.05, 0.07, 0.05, '#f2e3a0').translateY(0.13));
      return g;
    },
  },
  krueckstock: {
    name: 'Krückstock', dmg: 15, throwDmg: 12, dur: 999, reach: 2.0, speed: 0.34, knock: 2.2, len: 0.9, r: 0.04,
    hitSfx: 'wood', debris: [0x5a3a1a],
    build() {
      const g = G();
      g.add(box(0.04, 0.82, 0.04, '#5a3a1a').translateY(0.41));
      g.add(box(0.04, 0.04, 0.16, '#5a3a1a').translateY(0.84).translateZ(0.06));
      g.add(box(0.05, 0.03, 0.05, '#222').translateY(0.01));
      return g;
    },
  },
  eimer: {
    name: 'Blecheimer', hat: true, bucket: true, dmg: 6, throwDmg: 9, dur: 999, reach: 1.4, speed: 0.35, knock: 1.6, len: 0.3, r: 0.18,
    hitSfx: 'metal', debris: [0x9aa3ad],
    build() {
      const g = G();
      g.add(box(0.3, 0.3, 0.3, '#9aa3ad').translateY(0.15));
      g.add(box(0.33, 0.03, 0.33, '#c0c8d0').translateY(0.01));
      g.add(box(0.31, 0.025, 0.31, '#6a737d').translateY(0.2));
      g.add(box(0.02, 0.18, 0.02, '#444').translateY(0.34).translateX(0.15).rotateZ(-0.6));
      g.add(box(0.02, 0.18, 0.02, '#444').translateY(0.34).translateX(-0.15).rotateZ(0.6));
      return g;
    },
  },
  sombrero: {
    name: 'Sombrero', hat: true, dmg: 4, throwDmg: 8, dur: 999, reach: 1.6, speed: 0.3, knock: 1.6, len: 0.2, r: 0.3,
    hitSfx: 'slap', debris: [0xe8c66a],
    build() {
      const g = G();
      g.add(box(0.7, 0.04, 0.7, '#e8c66a').translateY(0.02));
      g.add(box(0.28, 0.18, 0.28, '#e8c66a').translateY(0.12));
      g.add(box(0.29, 0.05, 0.29, '#d62828').translateY(0.06));
      return g;
    },
  },
  tequila: {
    name: 'Tequila', dmg: 17, throwDmg: 22, dur: 1, reach: 1.7, speed: 0.38, knock: 1.1, len: 0.34, r: 0.08, fragile: true,
    breakInto: ['scherbe'], breakSfx: 'glass', hitSfx: 'bonk', debris: [0xf2d06a, 0xffffff], upright: true,
    build() {
      const g = G();
      g.add(box(0.04, 0.1, 0.04, '#2a2a2a').translateY(0.05));
      g.add(box(0.1, 0.22, 0.06, '#f2e6b0', { transparent: true, opacity: 0.8 }).translateY(0.21));
      g.add(box(0.102, 0.08, 0.062, '#d62828').translateY(0.2));
      return g;
    },
  },
  herz: {
    name: 'Herz (schlägt noch)', dmg: 8, throwDmg: 14, dur: 3, reach: 1.5, speed: 0.32, knock: 1.2, len: 0.22, r: 0.09, fragile: true, beat: true,
    breakSfx: 'goo', hitSfx: 'slap', debris: [0x9a0d0d, 0xb81a1a], splat: 0x6a0404,
    build() {
      const g = G();
      g.add(box(0.16, 0.17, 0.13, '#a3121a', { rough: 0.35 }).translateY(0.1));
      g.add(box(0.1, 0.1, 0.1, '#8a0d14', { rough: 0.35 }).translateY(0.05).translateX(0.03));
      g.add(box(0.045, 0.09, 0.045, '#c23a3a').translateY(0.22).translateX(-0.03));
      g.add(box(0.04, 0.07, 0.04, '#5a1a6a').translateY(0.21).translateX(0.04));
      return g;
    },
  },
  roboherz: {
    name: 'Roboter-Kern', dmg: 10, throwDmg: 16, dur: 3, reach: 1.5, speed: 0.32, knock: 1.4, len: 0.2, r: 0.09, fragile: true, beat: true,
    breakSfx: 'spark', hitSfx: 'metal', debris: [0x3bff6a, 0xffd23b], glowDebris: true,
    build() {
      const g = G();
      g.add(box(0.15, 0.15, 0.15, '#3bff6a', { emissive: '#3bff6a', ei: 2 }).translateY(0.1));
      g.add(box(0.17, 0.04, 0.17, '#444').translateY(0.1));
      return g;
    },
  },
  banane: {
    name: 'Banane', dmg: 3, throwDmg: 4, dur: 999, reach: 1.5, speed: 0.3, knock: 0.4, len: 0.24, r: 0.06, food: 10,
    hitSfx: 'slap', debris: [0xffe14a],
    build() {
      const g = G();
      g.add(box(0.05, 0.2, 0.05, '#ffe14a').translateY(0.11).rotateZ(0.25));
      g.add(box(0.03, 0.04, 0.03, '#5a3a1a').translateY(0.22).translateX(-0.03));
      return g;
    },
  },
  schale: {
    name: 'Bananenschale', dmg: 1, throwDmg: 2, dur: 999, reach: 1.4, speed: 0.3, knock: 0.2, len: 0.08, r: 0.08, slippery: true,
    hitSfx: 'slap', debris: [0xffe14a],
    build() {
      const g = G();
      g.add(box(0.07, 0.03, 0.07, '#f2cf3a').translateY(0.02));
      for (let i = 0; i < 3; i++) g.add(box(0.035, 0.02, 0.12, '#ffe14a').translateY(0.015).rotateY((i / 3) * Math.PI * 2).translateZ(0.06));
      return g;
    },
  },
  kissen: {
    name: 'Sofakissen', dmg: 1, throwDmg: 2, dur: 999, reach: 1.7, speed: 0.32, knock: 3.6, len: 0.4, r: 0.2,
    hitSfx: 'slap', debris: [0xffffff], feathers: true, blockBonus: true,
    build() {
      const g = G();
      g.add(box(0.42, 0.42, 0.14, '#c23a8a').translateY(0.21));
      g.add(box(0.1, 0.1, 0.15, '#ffd23b').translateY(0.21));
      return g;
    },
  },
  gartenzwerg: {
    name: 'Gartenzwerg', dmg: 18, throwDmg: 26, dur: 6, reach: 1.6, speed: 0.45, knock: 2.0, len: 0.45, r: 0.12, fragile: false,
    breakSfx: 'glass', hitSfx: 'bonk', debris: [0xd62828, 0x2f7d32, 0xf1c9a5],
    build() {
      const g = G();
      g.add(box(0.16, 0.18, 0.14, '#2f7d32').translateY(0.09));
      g.add(box(0.14, 0.12, 0.12, '#f1c9a5').translateY(0.24));
      g.add(box(0.14, 0.08, 0.1, '#efefef').translateY(0.2).translateZ(0.03));
      g.add(box(0.1, 0.14, 0.1, '#d62828').translateY(0.37));
      return g;
    },
  },
  forelle: {
    name: 'Riesige Forelle', dmg: 22, throwDmg: 26, dur: 999, reach: 2.0, speed: 0.6, knock: 3.8, len: 1.15, r: 0.18, twoHand: true, heavy: true,
    hitSfx: 'slap', debris: [0x9ab8a0],
    build() {
      const g = G();
      g.add(box(0.36, 0.16, 0.05, '#7a9a6a').translateY(0.08));
      g.add(box(0.12, 0.16, 0.09, '#8aa87a').translateY(0.22));
      g.add(box(0.3, 0.7, 0.18, '#8aa87a').translateY(0.62));
      g.add(box(0.31, 0.5, 0.185, '#e8a0a0').translateY(0.62).translateX(0.03));
      g.add(box(0.26, 0.2, 0.16, '#8aa87a').translateY(1.04));
      g.add(box(0.03, 0.03, 0.19, '#111').translateY(1.06).translateX(0.07));
      return g;
    },
  },
  konfetti: {
    name: 'Konfettikanone', dmg: 6, throwDmg: 10, dur: 5, reach: 1.6, speed: 0.4, knock: 0.6, len: 0.55, r: 0.08, use: 'confetti',
    hitSfx: 'bonk', breakSfx: 'wood', debris: [0xff3b6b, 0xffd23b, 0x3bd1ff],
    build() {
      const g = G();
      g.add(box(0.06, 0.18, 0.06, '#333').translateY(0.09));
      g.add(box(0.12, 0.38, 0.12, '#ff3b6b').translateY(0.36));
      g.add(box(0.13, 0.05, 0.13, '#ffd23b').translateY(0.52));
      return g;
    },
  },
  mikrofon: {
    name: 'Mikrofon', dmg: 8, throwDmg: 12, dur: 3, reach: 1.5, speed: 0.35, knock: 1, len: 0.32, r: 0.05, use: 'scream',
    hitSfx: 'metal', breakSfx: 'spark', debris: [0x222222, 0xcccccc],
    build() {
      const g = G();
      g.add(box(0.04, 0.24, 0.04, '#222').translateY(0.12));
      g.add(box(0.08, 0.09, 0.08, '#b9c2cc', { metal: 0.7 }).translateY(0.28));
      return g;
    },
  },
};

const UP = new THREE.Vector3(0, 1, 0);

export class Item {
  constructor(id, def, opts) {
    this.id = id;
    this.def = def;
    this.obj = new THREE.Group();
    this.mesh = def.build(opts || {});
    this.mesh.traverse((m) => {
      if (m.isMesh) m.castShadow = true;
    });
    this.obj.add(this.mesh);
    this.mesh.position.y = -def.len / 2;
    this.pos = this.obj.position;
    this.vel = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.durability = def.dur;
    this.holder = null;
    this.asleep = true;
    this.onGround = true;
    this.thrownBy = null;
    this.flying = false;
    this.dead = false;
    this.age = 0;
  }
}

export class ItemManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.uidSeq = 0;
  }
  get scene() {
    return this.game.scene;
  }
  clear() {
    for (const it of this.list) it.obj.parent && it.obj.parent.remove(it.obj);
    this.list.length = 0;
  }
  spawn(id, x, y, z, opts = {}) {
    const def = ITEM_DEFS[id];
    if (!def) {
      console.warn('unknown item', id);
      return null;
    }
    const it = new Item(id, def, opts);
    it.uid = ++this.uidSeq;
    it.pos.set(x, y, z);
    // y is the bottom of the item when placed
    if (opts.upright ?? def.upright) {
      it.obj.rotation.set(def.flipUp ? 0 : Math.PI, opts.rotY ?? rand(0, 6.28), 0, 'YXZ');
      it.pos.y = y + def.len / 2;
    } else {
      it.obj.rotation.set(Math.PI / 2, opts.rotY ?? rand(0, 6.28), 0, 'YXZ');
      it.obj.rotation.order = 'YXZ';
      it.pos.y = y + Math.max(def.r * 0.6, 0.03);
    }
    it.obj.rotation.order = 'YXZ';
    this.scene.add(it.obj);
    this.list.push(it);
    return it;
  }
  // a severed body part becomes a (gross) club
  spawnPart(key, mesh, pos, alien, robot) {
    const names = { armL: 'Arm', armR: 'Arm', legL: 'Bein', legR: 'Bein', head: 'Kopf' };
    const leg = key.startsWith('leg'), head = key === 'head';
    const def = {
      name: (robot ? 'Roboter-' : '') + names[key],
      dmg: leg ? 20 : head ? 16 : 15, throwDmg: head ? 22 : 18, dur: 8, reach: leg ? 2.0 : 1.8, speed: leg ? 0.55 : 0.45,
      knock: leg ? 2.4 : 1.8, len: leg ? 0.95 : head ? 0.42 : 0.75, r: head ? 0.18 : 0.12, twoHand: leg,
      hitSfx: robot ? 'metal' : 'slap', breakSfx: robot ? 'metal' : 'slap',
      debris: robot ? [0x555555, 0xffd23b] : alien ? [0x6fcf3a, 0x3a8a1a] : [0x9a0d0d, 0xb81a1a, 0xd9605a], bloody: !robot,
      build: () => mesh,
    };
    const it = new Item('part_' + key, def, {});
    it.uid = this.forceUid || ++this.uidSeq;
    it.pos.copy(pos);
    it.obj.rotation.order = 'YXZ';
    it.asleep = false;
    it.onGround = false;
    this.scene.add(it.obj);
    this.list.push(it);
    return it;
  }

  // attach item to a hand Object3D
  attach(it, hand, holder) {
    it.holder = holder;
    it.flying = false;
    it.asleep = true;
    it.thrownBy = null;
    hand.add(it.obj);
    it.obj.position.set(0, 0, 0);
    it.obj.rotation.set(0, 0, 0);
    it.mesh.position.y = 0;
  }
  detach(it, worldPos) {
    const wp = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    it.obj.getWorldPosition(wp);
    it.obj.getWorldQuaternion(wq);
    it.obj.parent && it.obj.parent.remove(it.obj);
    this.scene.add(it.obj);
    it.obj.position.copy(worldPos || wp);
    it.obj.quaternion.copy(wq);
    it.obj.rotation.order = 'YXZ';
    it.obj.scale.setScalar(1);
    it.mesh.position.y = -it.def.len / 2;
    // shift so the center stays where the visual center was
    it.holder = null;
    it.asleep = false;
    it.onGround = false;
  }
  throwItem(it, from, dir, speed, thrower) {
    this.detach(it, from);
    it.vel.copy(dir).multiplyScalar(speed);
    it.vel.y += 1.2;
    const axis = new THREE.Vector3().crossVectors(dir, UP).normalize();
    it.angVel.copy(axis).multiplyScalar(-rand(10, 16));
    it.thrownBy = thrower;
    it.flying = true;
    it.flyTime = 0;
    it.hitSet = new Set();
  }
  wakeNear(p, radius, power) {
    let woke = 0;
    for (const it of this.list) {
      if (it.holder || it.dead) continue;
      const d = it.pos.distanceTo(p);
      if (d < radius) {
        if (it.asleep) woke++;
        it.asleep = false;
        it.onGround = false;
        const k = (1 - d / radius) * power;
        it.vel.add(new THREE.Vector3(rand(-1, 1) * k, rand(0.5, 1.2) * k, rand(-1, 1) * k));
        it.angVel.set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
      }
    }
    this.game.comedy?.wakeCount(woke);
    this.game.world?.pokeLamps?.(p, radius * 1.6, power);
  }
  breakItem(it, hitDir = null) {
    if (it.dead) return;
    const g = this.game;
    const wp = new THREE.Vector3();
    it.obj.getWorldPosition(wp);
    if (it.holder && it.holder.isPlayer) wp.copy(it.holder.eyePos().add(it.holder.forward3().multiplyScalar(0.9)));
    else if (it.mesh.position.y === 0) wp.add(new THREE.Vector3(0, it.def.len / 2, 0).applyQuaternion(it.obj.getWorldQuaternion(new THREE.Quaternion())));
    Audio.play(it.def.breakSfx || 'wood', wp, 1);
    g.particles.spawn(wp, { count: 22, colors: it.def.debris, speed: 3.5, up: 2, size: 0.05, life: 2.5, glow: !!it.def.glowDebris });
    if (it.def.candy) {
      g.particles.spawn(wp, { count: 60, colors: [0xff3b6b, 0xffd23b, 0x3bd1ff, 0x7dff3b, 0xc33bff], speed: 5, up: 4, size: 0.04, life: 4, glow: true });
      g.particles.text(wp.clone().add(new THREE.Vector3(0, 0.6, 0)), '¡OLÉ!', '#ffd23b', 1.2);
    }
    if (it.def.breakSfx === 'glass') g.particles.spawn(wp, { count: 18, colors: [0xffffff, 0xd9ffe0, 0xbfe7ff], speed: 3, up: 2, size: 0.025, life: 1.4, glow: true });
    if (it.def.cloud) g.particles.spawn(wp, { count: 40, colors: [0xffffff, 0xe0e0e0], speed: 2.5, up: 1, size: 0.25, life: 1.5, gravity: -0.5 });
    if (it.def.splat) for (let i = 0; i < 3; i++) g.particles.decal(wp.x + rand(-0.5, 0.5), wp.z + rand(-0.5, 0.5), rand(0.4, 0.8), it.def.splat);
    if (it.def.fragile && it.id !== 'fass' && it.def.breakSfx === 'glass') g.particles.decal(wp.x, wp.z, 0.5, 0xcfa64a);
    g.stats.smashed++;
    if (g.comedy) {
      if (['mass', 'krug', 'fass', 'tequila', 'flasche'].includes(it.id)) g.comedy.puddle(wp);
      if (['flasche', 'scherbe', 'mass', 'krug', 'tequila'].includes(it.id)) g.comedy.lvl.bottlesBroken++;
      if (['stuhl', 'hocker', 'fass', 'goldtruhe'].includes(it.id)) g.ach?.unlock('einrichtung');
    }
    const holder = it.holder;
    this.remove(it);
    if (holder && holder.onItemBroken) holder.onItemBroken(it);
    if (it.def.breakInto) {
      let first = true;
      for (const id of it.def.breakInto) {
        if (holder && first && holder.canHold) {
          const n = this.spawn(id, wp.x, wp.y, wp.z);
          holder.equip(n);
          first = false;
          continue;
        }
        const n = this.spawn(id, wp.x, wp.y, wp.z);
        n.asleep = false;
        n.onGround = false;
        n.vel.set(rand(-2, 2), rand(1, 3), rand(-2, 2));
        n.angVel.set(rand(-10, 10), rand(-10, 10), rand(-10, 10));
        first = false;
      }
    }
  }
  remove(it) {
    it.dead = true;
    it.obj.parent && it.obj.parent.remove(it.obj);
    const i = this.list.indexOf(it);
    if (i >= 0) this.list.splice(i, 1);
  }
  update(dt) {
    const g = this.game;
    const world = g.world;
    const grav = g.gravity;
    for (let idx = this.list.length - 1; idx >= 0; idx--) {
      const it = this.list[idx];
      if (!it.uid) it.uid = ++this.uidSeq;
      if (it.def.beat) it.mesh.scale.setScalar(1 + Math.max(0, Math.sin(performance.now() * 0.011)) * 0.16);
      if (it.holder || it.asleep) continue;
      it.age += dt;
      const r = it.def.r;
      it.vel.y -= grav * dt;
      const sub = it.flying ? 3 : 1;
      for (let s = 0; s < sub; s++) {
        const h = dt / sub;
        const prev = it.pos.clone();
        it.pos.addScaledVector(it.vel, h);
        // walls
        const hitWall = world.resolveCircle(it.pos, r * 0.8, it.pos.y - r * 0.5, r, 0.0);
        if (hitWall) {
          const sp = it.vel.length();
          if (it.flying && sp > 7 && it.def.fragile) {
            this.breakItem(it);
            break;
          }
          const n = it.pos.clone().sub(prev).setY(0);
          it.vel.x *= -0.35;
          it.vel.z *= -0.35;
          if (sp > 3) Audio.play(it.def.hitSfx === 'metal' ? 'metal' : 'thud', it.pos, 0.3);
          it.flying = false;
        }
        // floor / surfaces
        const gh = world.groundHeight(it.pos.x, it.pos.z, r * 0.6, prev.y - r * 0.4, 0.35);
        const bottom = it.pos.y - Math.max(r * 0.5, 0.03);
        if (bottom < gh) {
          it.pos.y = gh + Math.max(r * 0.5, 0.03);
          const impact = -it.vel.y;
          if (it.flying && it.def.fragile && impact > 5) {
            this.breakItem(it);
            break;
          }
          if (it.def.heavy && impact > 8 && it.thrownBy) g.shockwave?.(it.pos, 2.5);
          if (impact > 2.5) Audio.play(it.def.hitSfx === 'metal' ? 'metal' : it.def.hitSfx === 'bonk' ? 'bonk' : 'thud', it.pos, Math.min(impact / 10, 0.6));
          it.vel.y = impact > 1.5 ? impact * 0.3 : 0;
          it.vel.x *= 0.7;
          it.vel.z *= 0.7;
          it.angVel.multiplyScalar(0.6);
          it.flying = false;
          it.onGround = true;
        } else it.onGround = false;
        // character hits while flying
        if (it.flying && it.vel.lengthSq() > 25) {
          for (const c of g.characters()) {
            if (c === it.thrownBy || it.hitSet.has(c) || c.koed) continue;
            const dx = c.pos.x - it.pos.x, dz = c.pos.z - it.pos.z;
            const rr = c.radius + r;
            if (dx * dx + dz * dz > rr * rr) continue;
            if (it.pos.y < c.pos.y - 0.1 || it.pos.y > c.pos.y + c.height + 0.15) continue;
            it.hitSet.add(c);
            const sp = it.vel.length();
            const head = it.pos.y > c.pos.y + c.height - 0.38;
            const dir = it.vel.clone().setY(0).normalize();
            g.hit(c, {
              dmg: it.def.throwDmg * clamp(sp / 14, 0.6, 1.6) * (head ? 1.4 : 1),
              dir,
              knock: 1.2 + (it.def.heavy ? 2 : 0.5),
              attacker: it.thrownBy,
              head,
              item: it,
              thrown: true,
              stun: it.def.stun,
              point: it.pos.clone(),
            });
            if (it.def.fragile) {
              this.breakItem(it);
              break;
            }
            if (it.def.dur < 100) {
              it.durability -= 1;
              if (it.durability <= 0) {
                this.breakItem(it);
                break;
              }
            }
            it.vel.multiplyScalar(-0.25);
            it.vel.y = 2;
            it.flying = false;
          }
          if (it.dead) break;
        }
      }
      if (it.dead) continue;
      it.flyTime += dt;
      // cartoon dashed flight path for thrown things
      if (it.trail && it.flying) {
        it.trailAcc = (it.trailAcc || 0) + dt;
        if (it.trailAcc > 0.045) {
          it.trailAcc = 0;
          g.particles.spawn(it.pos, { count: 1, color: 0xffffff, speed: 0, up: 0, size: 0.04, sizeVar: 0, life: 0.7, glow: true, gravity: 0 });
        }
      } else if (it.trail && !it.flying) it.trail = false;
      // spin
      if (!it.onGround || it.vel.lengthSq() > 0.5) {
        it.obj.rotation.x += it.angVel.x * dt;
        it.obj.rotation.y += it.angVel.y * dt;
        it.obj.rotation.z += it.angVel.z * dt;
        it.angVel.multiplyScalar(Math.exp(-0.8 * dt));
      }
      if (it.onGround) {
        // settle lying flat
        it.vel.x *= Math.exp(-6 * dt);
        it.vel.z *= Math.exp(-6 * dt);
        const rx = Math.round((it.obj.rotation.x - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;
        it.obj.rotation.x += (rx - it.obj.rotation.x) * Math.min(1, dt * 8);
        it.obj.rotation.z += (0 - it.obj.rotation.z) * Math.min(1, dt * 8);
        it.angVel.multiplyScalar(Math.exp(-6 * dt));
        if (it.vel.lengthSq() < 0.02 && Math.abs(it.vel.y) < 0.1) {
          it.asleep = true;
          it.vel.set(0, 0, 0);
        }
      }
      // keep items inside the room
      const B = world.bounds;
      it.pos.x = clamp(it.pos.x, B.minX + r, B.maxX - r);
      it.pos.z = clamp(it.pos.z, B.minZ + r, B.maxZ - r);
      if (world.ceilingY && it.pos.y > world.ceilingY - r) {
        it.pos.y = world.ceilingY - r;
        it.vel.y = -Math.abs(it.vel.y) * 0.3;
      }
      if (it.pos.y < -5) this.remove(it);
    }
  }
  // find best item for pick-up in front of a viewpoint
  findPickup(eye, dir, maxDist = 2.4) {
    let best = null, bestScore = -Infinity;
    const v = new THREE.Vector3();
    for (const it of this.list) {
      if (it.holder || it.dead || it.flying) continue;
      v.copy(it.pos).sub(eye);
      const d = v.length();
      if (d > maxDist) continue;
      v.divideScalar(d || 1);
      const dot = v.dot(dir);
      if (dot < 0.82) continue;
      const score = dot * 3 - d * 0.6;
      if (score > bestScore) {
        bestScore = score;
        best = it;
      }
    }
    return best;
  }
  nearestFree(p, maxDist, filter) {
    let best = null, bd = maxDist * maxDist;
    for (const it of this.list) {
      if (it.holder || it.dead || it.flying || it.reserved) continue;
      if (it.pos.y > 1.4) continue; // NPCs only take items they can reach
      if (filter && !filter(it)) continue;
      const dx = it.pos.x - p.x, dz = it.pos.z - p.z;
      const d = dx * dx + dz * dz;
      if (d < bd) {
        bd = d;
        best = it;
      }
    }
    return best;
  }
}
