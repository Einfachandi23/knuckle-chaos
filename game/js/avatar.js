// Third-person body for the other human player (seen by your partner), plus a floating name tag
import * as THREE from 'three';
import { buildCharacter, applyPose, resetPose } from './character.js';

function nameTag(text, color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.font = "900 34px 'Arial Black', Impact, sans-serif";
  g.textAlign = 'center';
  g.lineWidth = 7;
  g.strokeStyle = '#000';
  g.strokeText(text, 128, 44);
  g.fillStyle = color;
  g.fillText(text, 128, 44);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  sp.scale.set(1.1, 0.28, 1);
  sp.position.y = 2.25;
  sp.renderOrder = 30;
  sp.layers.set(1);
  return sp;
}

export const P_LOOKS = {
  1: { skin: '#e0ac7e', hair: '#3b2414', hairStyle: 'short', shirt: '#c0392b', pants: '#2b2b33', shoes: '#1a1a1a', outfit: ['jacket'], jacketColor: '#7a1f17', sleeves: 'long', build: 'buff' },
  2: { skin: '#c68642', hair: '#1c1209', hairStyle: 'spiky', shirt: '#2a7fd4', pants: '#2b2b33', shoes: '#1a1a1a', outfit: ['vest'], vestColor: '#1a3f6b', sleeves: 'short', build: 'buff', beard: 'goatee' },
};

export function createAvatar(scene, slot, name, look) {
  const c = buildCharacter(look || P_LOOKS[slot]);
  c.root.add(nameTag((name || (slot === 1 ? 'Spieler 1' : 'Spieler 2')).toUpperCase().slice(0, 14), slot === 1 ? '#ff7a6a' : '#7ab8ff'));
  scene.add(c.root);
  return { c, slot, phase: 0, pos: c.root.position, target: new THREE.Vector3(), yaw: 0, pitch: 0, hand: c.armR.hand };
}

// st: { x,y,z, yaw, pitch, speed, ground, act:[type,t,dur]|null, koed, holding, block }
export function updateAvatar(av, st, dt, snap = true) {
  if (!st) return;
  const c = av.c;
  av.target.set(st.x, st.y, st.z);
  if (snap) av.pos.copy(av.target);
  else av.pos.lerp(av.target, Math.min(1, dt * 16));
  let dy = st.yaw + Math.PI - av.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  av.yaw += dy * Math.min(1, dt * 16);
  c.root.rotation.set(0, av.yaw, 0);
  const p = resetPose(c.pose);
  const sp = st.speed || 0;
  av.phase += dt * sp * 2.2;
  const k = Math.min(1, sp / 4);
  if (st.koed) {
    p.bx = -1.45;
    p.by = 0.12;
    p.lsx = -0.3;
    p.rsx = -0.3;
    p.lsz = -0.9;
    p.rsz = 0.9;
    p.lkx = 0.3;
    p.rkx = 0.5;
  } else {
    p.lhx = Math.sin(av.phase) * 0.65 * k;
    p.rhx = -Math.sin(av.phase) * 0.65 * k;
    p.lkx = Math.max(0, -Math.sin(av.phase)) * 0.8 * k;
    p.rkx = Math.max(0, Math.sin(av.phase)) * 0.8 * k;
    p.lsx = -Math.sin(av.phase) * 0.5 * k;
    p.rsx = Math.sin(av.phase) * 0.5 * k;
    p.nx = -(st.pitch || 0) * 0.6;
    p.by = Math.abs(Math.sin(av.phase)) * 0.04 * k;
    if (!st.ground) {
      p.lkx = p.rkx = 0.6;
      p.lsx = p.rsx = -0.6;
    }
    // guard up
    p.lsx = Math.min(p.lsx, -0.9);
    p.lex = -1.9;
    p.rex = -1.7;
    p.rsx = Math.min(p.rsx, -0.8);
    if (st.holding) {
      p.rsx = -1.2;
      p.rex = -0.6;
    }
    if (st.hf) {
      // hand up for a high five
      p.rsx = -2.95;
      p.rex = -0.15;
      p.rsz = 0.25;
    }
    if (st.block) {
      p.lsx = p.rsx = -2.2;
      p.lex = p.rex = -2.2;
    }
    const a = st.act;
    if (a) {
      const [type, t, dur] = a;
      const u = Math.min(1, t / Math.max(0.05, dur));
      const hit = Math.sin(Math.min(1, u * 1.6) * Math.PI); // extend then retract
      if (type === 'jab' || type === 'haymaker') {
        p.lsx = -1.55 * hit - 0.9 * (1 - hit);
        p.lex = -0.1 * hit - 1.9 * (1 - hit);
        p.sy = 0.35 * hit;
      } else if (type === 'hook' || type === 'upper') {
        p.rsx = type === 'upper' ? -2.6 * hit : -1.5 * hit;
        p.rex = -0.3 * hit - 1.7 * (1 - hit);
        p.rsz = type === 'hook' ? 0.6 * hit : 0;
        p.sy = -0.35 * hit;
      } else if (type === 'kick' || type === 'powerkick' || type === 'jumpkick') {
        p.rhx = -1.5 * hit;
        p.rkx = 0.2;
        p.sx = -0.25 * hit;
      } else if (type === 'schelle') {
        p.rsx = -1.4;
        p.rsz = 1.2 - 2.2 * hit;
        p.rex = -0.2;
      } else if (type === 'kopfnuss') {
        p.sx = 0.6 * hit;
        p.nx = 0.5 * hit;
      } else if (type === 'swing' || type === 'throw') {
        p.rsx = -2.8 + 2.2 * u;
        p.rex = -0.3;
        p.sy = -0.4 + 0.8 * u;
      } else if (type === 'eat') {
        p.rsx = -2.2;
        p.rex = -2.3;
        p.rsz = -0.5;
      } else if (type === 'finisher') {
        p.rsx = p.lsx = -1.6 * hit;
        p.rex = p.lex = -0.2;
      }
    }
  }
  applyPose(c, dt, 18);
}

export function removeAvatar(av) {
  av?.c.root.parent?.remove(av.c.root);
}
