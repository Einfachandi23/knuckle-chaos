// Fully synthesized sound effects + tiny procedural music sequencer (no audio files needed)
import { rand, clamp } from './util.js';

class AudioSys {
  constructor() {
    this.ctx = null;
    this.listener = { x: 0, z: 0, yaw: 0 };
    this.musicTimer = null;
    this.sfxVol = 0.8;
    this.musicVol = 0.25;
    this.musicScale = 0.6; // overall music level relative to the slider
  }
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.bassF = this.ctx.createBiquadFilter();
    this.bassF.type = 'lowshelf';
    this.bassF.frequency.value = 160;
    this.bassF.gain.value = 0;
    this.master.connect(this.bassF).connect(comp).connect(this.ctx.destination);
    // recorded samples (fall back to synth sounds if a file is missing)
    this.samples = {};
    for (const [k, url] of Object.entries({ cheer: 'audio/cheer.mp3', boo: 'audio/boo.mp3', babble: 'audio/babble.mp3', babble_festzelt: 'audio/festzelt_babble.mp3', slip: encodeURI('audio/Banane ausrutschen.mp3'), glass: encodeURI('audio/Glasflasche zerstört.mp3') })) {
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
        .then((b) => this.ctx.decodeAudioData(b))
        .then((buf) => {
          this.samples[k] = buf;
          if (k === (this.babbleKey || 'babble')) this.startBabble();
        })
        .catch(() => {});
    }
    this.sfx = this.ctx.createGain();
    this.sfx.gain.value = this.sfxVol;
    this.sfx.connect(this.master);
    this.music = this.ctx.createGain();
    this.music.gain.value = this.musicVol * this.musicScale;
    this.music.connect(this.master);
    // shared noise buffer
    const len = this.ctx.sampleRate * 1.5;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // ambient crowd murmur bed
    this.ambGain = this.ctx.createGain();
    this.ambGain.gain.value = 0;
    this.ambGain.connect(this.sfx); // crowd murmur follows the effects volume
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    n.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 450;
    bp.Q.value = 0.6;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.31;
    const lfoG = this.ctx.createGain();
    lfoG.gain.value = 140;
    lfo.connect(lfoG).connect(bp.frequency);
    lfo.start();
    n.connect(bp).connect(this.ambGain);
    n.start();
    this.noiseBed = bp;
    this.ambScale = 0.05;
  }
  // in a level the music has fixed, gentle levels: quiet before the brawl, a bit louder during it
  musicTarget() {
    if (this.levelMode === 'calm') return 0.07;
    if (this.levelMode === 'fight') return 0.14;
    return this.musicVol * this.musicScale;
  }
  setLevelMusic(mode) {
    this.levelMode = mode; // null (menu) | 'calm' | 'fight'
    this.applyMusicVolume(mode === 'fight' ? 2.5 : 0.3);
  }
  applyMusicVolume(fade = 0) {
    const target = this.musicTarget();
    if (this.ctx) this.music.gain.setTargetAtTime(target, this.ctx.currentTime, Math.max(0.01, fade / 3));
    if (!this.fileEl) return;
    const el = this.fileEl;
    const tv = Math.min(1, target * (this.levelMode ? 1 : this.fileGain || 1));
    clearInterval(this._fadeI);
    if (!fade) {
      el.volume = tv;
      return;
    }
    const from = el.volume, steps = Math.max(1, Math.round(fade * 20));
    let i = 0;
    this._fadeI = setInterval(() => {
      i++;
      el.volume = Math.max(0, Math.min(1, from + (tv - from) * (i / steps)));
      if (i >= steps) clearInterval(this._fadeI);
    }, 50);
  }
  setVolumes(sfx, music) {
    this.sfxVol = sfx;
    this.musicVol = music;
    if (this.ctx) this.sfx.gain.value = sfx;
    this.applyMusicVolume(0);
  }
  setAmbient(v) {
    if (!this.ctx) return;
    this.ambGain.gain.setTargetAtTime(v * (this.ambScale || 0.05), this.ctx.currentTime, 0.5);
  }
  // looped bar chatter replaces the synthetic murmur once loaded
  startBabble() {
    const buf = this.samples[this.babbleKey || 'babble'] || this.samples.babble;
    if (this.babbleSrc || !buf) return;
    try {
      this.noiseBed.disconnect();
    } catch {}
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.ambGain);
    src.start();
    this.babbleSrc = src;
    this.ambScale = 0.55;
  }
  // each level can bring its own crowd murmur
  useBabble(key = 'babble') {
    if (this.babbleKey === key && this.babbleSrc) return;
    this.babbleKey = key;
    if (!this.ctx || !this.samples?.[key]) return;
    if (this.babbleSrc) {
      try {
        this.babbleSrc.stop();
      } catch {}
      this.babbleSrc = null;
    }
    this.startBabble();
  }
  sample(name, vol = 1, rate = 1, pos = null) {
    const buf = this.samples?.[name];
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = pos ? this.out(pos, vol) : this.ctx.createGain();
    if (!pos) {
      g.gain.value = vol;
      g.connect(this.sfx);
    }
    src.connect(g);
    src.start();
    return true;
  }
  // combat aura: fatter bass
  setBass(db) {
    if (!this.ctx) return;
    this.bassF.gain.setTargetAtTime(db, this.ctx.currentTime, 0.2);
  }
  // comic silence: music and murmur drop away for a moment
  // new round: cut every effect still ringing from the last one (crowd roars, karaoke, burps...)
  cutEffects() {
    if (!this.ctx) return;
    const old = this.sfx, t = this.ctx.currentTime;
    old.gain.cancelScheduledValues(t);
    old.gain.setTargetAtTime(0, t, 0.02);
    setTimeout(() => {
      try {
        old.disconnect();
      } catch {}
    }, 250);
    this.sfx = this.ctx.createGain();
    this.sfx.gain.value = this.sfxVol;
    this.sfx.connect(this.master);
    try {
      this.ambGain.disconnect();
    } catch {}
    this.ambGain.connect(this.sfx);
    this.music.gain.cancelScheduledValues(t); // a finisher may have ducked the music
  }
  duck(sec = 1.2) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setTargetAtTime(0.0001, t, 0.05);
    this.music.gain.setTargetAtTime(this.musicTarget(), t + sec, 0.3);
    if (this.fileEl) {
      const v = this.fileEl.volume;
      this.fileEl.volume = 0;
      clearTimeout(this._duckT);
      this._duckT = setTimeout(() => this.applyMusicVolume(0.4), sec * 1000);
    }
    this.ambGain.gain.setTargetAtTime(0.0001, t, 0.05);
  }
  // returns output node routed through spatial gain/pan
  out(pos, vol = 1) {
    const g = this.ctx.createGain();
    let v = vol;
    let pan = 0;
    if (pos) {
      const dx = pos.x - this.listener.x;
      const dz = pos.z - this.listener.z;
      const dist = Math.hypot(dx, dz);
      v *= 1 / (1 + dist * 0.12);
      // listener right vector
      // camera convention: forward = (-sin yaw, -cos yaw), right = (cos yaw, -sin yaw)
      const rx = Math.cos(this.listener.yaw);
      const rz = -Math.sin(this.listener.yaw);
      pan = dist > 0.01 ? clamp((dx * rx + dz * rz) / dist, -1, 1) * 0.8 : 0;
    }
    g.gain.value = v;
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(this.sfx);
    } else g.connect(this.sfx);
    return g;
  }
  noise(dest, t, dur, { type = 'lowpass', freq = 1000, freq2 = null, q = 1, vol = 1, attack = 0.002 } = {}) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.playbackRate.value = rand(0.8, 1.2);
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freq2) f.frequency.exponentialRampToValueAtTime(freq2, t + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, rand(0, 1));
    s.stop(t + dur + 0.05);
  }
  tone(dest, t, dur, { type = 'sine', f0 = 440, f1 = null, vol = 0.5, attack = 0.004 } = {}) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  play(name, pos = null, strength = 1) {
    if (!this.ctx) return;
    if (!pos && this.defaultPos) pos = this.defaultPos;
    const t = this.ctx.currentTime;
    const S = clamp(strength, 0.2, 2.5);
    const o = this.out(pos, 1);
    switch (name) {
      case 'punch':
        this.tone(o, t, 0.12 + 0.05 * S, { f0: 150 * rand(0.85, 1.15), f1: 45, vol: 0.9 * Math.min(S, 1.4) });
        this.noise(o, t, 0.08 + 0.03 * S, { freq: 2200, freq2: 400, vol: 0.6 * S });
        if (S > 1.3) this.noise(o, t, 0.25, { freq: 700, freq2: 80, vol: 0.5 });
        break;
      case 'whoosh':
        this.noise(o, t, 0.18, { type: 'bandpass', freq: 500, freq2: 2500 * S, q: 1.5, vol: 0.18 * S, attack: 0.06 });
        break;
      case 'glass':
        if (this.sample('glass', 0.9 * Math.min(1.3, strength), rand(0.92, 1.08), pos)) break;
        this.noise(o, t, 0.35, { type: 'highpass', freq: 3000, vol: 0.6 });
        for (let i = 0; i < 6; i++) this.tone(o, t + rand(0, 0.12), rand(0.08, 0.3), { f0: rand(2500, 6000), vol: 0.12 });
        break;
      case 'wood':
        this.noise(o, t, 0.2, { type: 'bandpass', freq: 600, q: 2, vol: 0.9 });
        this.tone(o, t, 0.12, { type: 'triangle', f0: 220, f1: 90, vol: 0.4 });
        for (let i = 0; i < 3; i++) this.noise(o, t + rand(0.02, 0.15), 0.06, { type: 'bandpass', freq: rand(800, 1500), q: 3, vol: 0.4 });
        break;
      case 'bonk':
        [520, 1240, 1980].forEach((f, i) => this.tone(o, t, 0.6 - i * 0.15, { type: 'sine', f0: f * rand(0.97, 1.03), vol: 0.35 / (i + 1) }));
        this.noise(o, t, 0.05, { freq: 3000, vol: 0.4 });
        break;
      case 'metal':
        [310, 777, 1310, 2100].forEach((f, i) => this.tone(o, t, 0.5, { type: 'square', f0: f * rand(0.95, 1.05), vol: 0.06 }));
        this.noise(o, t, 0.15, { type: 'highpass', freq: 2000, vol: 0.4 });
        break;
      case 'slap':
        this.noise(o, t, 0.09, { type: 'highpass', freq: 1200, vol: 1.0, attack: 0.001 });
        this.tone(o, t, 0.08, { f0: 300, f1: 120, vol: 0.3 });
        break;
      case 'squeak':
        this.tone(o, t, 0.25, { type: 'square', f0: 900, f1: 1800, vol: 0.18 });
        this.tone(o, t + 0.12, 0.25, { type: 'square', f0: 1500, f1: 700, vol: 0.15 });
        break;
      case 'twang':
        [110, 165, 220, 330].forEach((f) => this.tone(o, t, 1.2, { type: 'sawtooth', f0: f, f1: f * 0.7, vol: 0.07 }));
        this.noise(o, t, 0.2, { freq: 1500, vol: 0.4 });
        break;
      case 'grunt': {
        const f = rand(90, 150) * (strength || 1);
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f * 1.3, t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.25);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'bandpass';
        lp.frequency.value = rand(500, 900);
        lp.Q.value = 3;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        osc.connect(lp).connect(g).connect(o);
        osc.start(t);
        osc.stop(t + 0.3);
        break;
      }
      case 'scream': {
        const f = rand(260, 420) * (strength || 1);
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.linearRampToValueAtTime(f * 1.15, t + 0.2);
        osc.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.9);
        const vib = this.ctx.createOscillator();
        vib.frequency.value = 7;
        const vg = this.ctx.createGain();
        vg.gain.value = 14;
        vib.connect(vg).connect(osc.frequency);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 900;
        bp.Q.value = 2.5;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.28, t + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
        osc.connect(bp).connect(g).connect(o);
        osc.start(t);
        vib.start(t);
        osc.stop(t + 1);
        vib.stop(t + 1);
        break;
      }
      case 'slip':
        if (this.sample('slip', 1, rand(0.95, 1.05), pos)) break;
        this.play('boing', pos, strength);
        break;
      case 'boo':
        if (this.sample('boo', 0.9 * strength, rand(0.95, 1.05))) break;
        for (let v = 0; v < 6; v++) this.tone(o, t + rand(0, 0.1), 1.1, { type: 'sawtooth', f0: rand(120, 200), f1: rand(70, 110), vol: 0.05 });
        break;
      case 'whistle_up':
        this.tone(o, t, 0.55, { type: 'sine', f0: 380, f1: 1700, vol: 0.22, attack: 0.02 });
        break;
      case 'whistle_down':
        this.tone(o, t, 0.6, { type: 'sine', f0: 1500, f1: 300, vol: 0.2, attack: 0.02 });
        break;
      case 'ding':
        [1046, 2093, 3140].forEach((f, i) => this.tone(o, t, 1.4 - i * 0.3, { type: 'sine', f0: f, vol: 0.22 / (i + 1) }));
        break;
      case 'honk':
        this.tone(o, t, 0.22, { type: 'square', f0: 330, f1: 300, vol: 0.12 });
        this.tone(o, t, 0.22, { type: 'square', f0: 415, f1: 380, vol: 0.08 });
        break;
      case 'crickets':
        for (let k = 0; k < 6; k++) for (let j = 0; j < 3; j++) this.tone(o, t + k * 0.32 + j * 0.05, 0.035, { type: 'sine', f0: 4200, vol: 0.06 });
        break;
      case 'clap':
        this.noise(o, t, 0.08, { type: 'bandpass', freq: 1400, q: 1.2, vol: 0.6, attack: 0.001 });
        break;
      case 'roar': {
        // deliberately silly boss roar: wobbly sawtooth that cracks at the end
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(110, t);
        osc.frequency.linearRampToValueAtTime(70, t + 0.9);
        osc.frequency.linearRampToValueAtTime(420, t + 1.1);
        const vib = this.ctx.createOscillator();
        vib.frequency.value = 11;
        const vg = this.ctx.createGain();
        vg.gain.value = 25;
        vib.connect(vg).connect(osc.frequency);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 600;
        bp.Q.value = 1.5;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.5, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
        osc.connect(bp).connect(g).connect(o);
        osc.start(t);
        vib.start(t);
        osc.stop(t + 1.25);
        vib.stop(t + 1.25);
        break;
      }
      case 'spring':
        this.tone(o, t, 0.4, { type: 'triangle', f0: 200, f1: 600, vol: 0.18 });
        this.tone(o, t + 0.05, 0.35, { type: 'triangle', f0: 600, f1: 220, vol: 0.12 });
        break;
      case 'crowd': {
        if (this.sample('cheer', 0.75 * Math.min(1.4, strength), rand(0.95, 1.06))) break;
        // a swell of many voices going "ooooh!"
        for (let v = 0; v < 7; v++) {
          const f = rand(140, 320);
          const osc = this.ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, t);
          osc.frequency.linearRampToValueAtTime(f * rand(1.05, 1.25), t + 0.35);
          osc.frequency.linearRampToValueAtTime(f * 0.9, t + 1.2);
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = rand(450, 750);
          bp.Q.value = 4;
          const g = this.ctx.createGain();
          const st = t + rand(0, 0.12);
          g.gain.setValueAtTime(0.0001, st);
          g.gain.exponentialRampToValueAtTime(0.05 * strength, st + 0.25);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 1.3);
          osc.connect(bp).connect(g).connect(o);
          osc.start(st);
          osc.stop(st + 1.4);
        }
        this.noise(o, t, 1.2, { type: 'bandpass', freq: 600, q: 0.8, vol: 0.12 * strength, attack: 0.3 });
        break;
      }
      case 'boing': {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(rand(180, 240), t);
        osc.frequency.exponentialRampToValueAtTime(rand(700, 950), t + 0.12);
        osc.frequency.exponentialRampToValueAtTime(rand(260, 320), t + 0.5);
        const vib = this.ctx.createOscillator();
        vib.frequency.value = 18;
        const vg = this.ctx.createGain();
        vg.gain.setValueAtTime(60, t);
        vg.gain.exponentialRampToValueAtTime(1, t + 0.5);
        vib.connect(vg).connect(osc.frequency);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.32, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        osc.connect(g).connect(o);
        osc.start(t);
        vib.start(t);
        osc.stop(t + 0.6);
        vib.stop(t + 0.6);
        break;
      }
      case 'crack':
        for (let i = 0; i < 4; i++) this.noise(o, t + i * 0.025, 0.05, { type: 'highpass', freq: 2500 + i * 600, vol: 0.7 });
        this.tone(o, t, 0.12, { type: 'square', f0: 180, f1: 60, vol: 0.35 });
        break;
      case 'heartbeat':
        this.tone(o, t, 0.18, { f0: 70, f1: 40, vol: 0.9 });
        this.tone(o, t + 0.22, 0.22, { f0: 62, f1: 36, vol: 0.7 });
        break;
      case 'ko':
        this.tone(o, t, 0.5, { type: 'triangle', f0: 400, f1: 60, vol: 0.4 });
        this.noise(o, t + 0.05, 0.3, { freq: 400, freq2: 60, vol: 0.7 });
        break;
      case 'thud':
        this.tone(o, t, 0.2, { f0: 90, f1: 35, vol: 0.8 * S });
        this.noise(o, t, 0.15, { freq: 500, freq2: 100, vol: 0.5 * S });
        break;
      case 'block':
        this.noise(o, t, 0.06, { type: 'bandpass', freq: 1200, q: 2, vol: 0.6 });
        this.tone(o, t, 0.1, { type: 'square', f0: 200, f1: 150, vol: 0.12 });
        break;
      case 'parry':
        this.tone(o, t, 0.4, { type: 'triangle', f0: 1400, f1: 1900, vol: 0.25 });
        this.noise(o, t, 0.08, { type: 'highpass', freq: 3000, vol: 0.5 });
        break;
      case 'pickup':
        this.tone(o, t, 0.08, { type: 'square', f0: 500, f1: 900, vol: 0.08 });
        break;
      case 'eat':
        for (let i = 0; i < 3; i++) this.noise(o, t + i * 0.1, 0.06, { type: 'bandpass', freq: 900, q: 1, vol: 0.4 });
        this.tone(o, t + 0.3, 0.2, { type: 'sine', f0: 600, f1: 1200, vol: 0.15 });
        break;
      case 'hurt':
        this.tone(o, t, 0.15, { f0: 120, f1: 50, vol: 0.9 });
        this.noise(o, t, 0.12, { freq: 1500, freq2: 300, vol: 0.6 });
        break;
      case 'rage':
        this.tone(o, t, 1.2, { type: 'sawtooth', f0: 55, f1: 110, vol: 0.3, attack: 0.1 });
        this.tone(o, t, 1.2, { type: 'sawtooth', f0: 82, f1: 165, vol: 0.2, attack: 0.1 });
        this.noise(o, t, 1.0, { freq: 200, freq2: 3000, vol: 0.3, attack: 0.3 });
        break;
      case 'bell':
        [880, 1320, 1760].forEach((f, i) => this.tone(o, t + i * 0.12, 0.8, { type: 'sine', f0: f, vol: 0.25 }));
        break;
      case 'lose':
        [392, 330, 262, 196].forEach((f, i) => this.tone(o, t + i * 0.22, 0.4, { type: 'triangle', f0: f, vol: 0.3 }));
        break;
      case 'win':
        [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(o, t + i * 0.12, 0.3, { type: 'square', f0: f, vol: 0.12 }));
        break;
      case 'spark':
        this.noise(o, t, 0.2, { type: 'highpass', freq: 5000, vol: 0.5 });
        this.tone(o, t, 0.15, { type: 'square', f0: 2000, f1: 200, vol: 0.08 });
        break;
      case 'goo':
        this.tone(o, t, 0.3, { type: 'sine', f0: 300, f1: 80, vol: 0.4 });
        this.noise(o, t, 0.2, { type: 'lowpass', freq: 600, vol: 0.5 });
        break;
      case 'step':
        this.noise(o, t, 0.05, { type: 'lowpass', freq: 500, vol: 0.12 * S });
        break;
      case 'land':
        this.noise(o, t, 0.1, { type: 'lowpass', freq: 400, vol: 0.4 });
        break;
      case 'robot':
        this.tone(o, t, 0.25, { type: 'square', f0: rand(180, 260), f1: rand(80, 120), vol: 0.12 });
        this.tone(o, t + 0.1, 0.15, { type: 'square', f0: rand(400, 700), vol: 0.08 });
        break;
    }
  }

  // ------------- music -------------
  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    if (this.fileEl) this.fileEl.pause();
  }
  // real music tracks (mp3) with the synth tune as fallback if the file is missing
  startMusic(style, file = null, gain = 1) {
    if (!this.ctx) return;
    if (!file) return this.startSynth(style);
    this.stopMusic();
    if (!this.fileEl) {
      this.fileEl = new window.Audio();
      this.fileEl.loop = true;
      this.fileEl.preload = 'auto';
    }
    const el = this.fileEl;
    this.fileGain = gain;
    el.volume = Math.min(1, this.levelMode ? this.musicTarget() : this.musicVol * this.musicScale * gain);
    el.onerror = () => {
      if (this.fileEl.dataset.want === file) this.startSynth(style);
    };
    el.dataset.want = file;
    if (!el.src.endsWith(file)) el.src = file;
    const pr = el.play();
    if (pr && pr.catch) pr.catch(() => this.startSynth(style));
  }
  startSynth(style) {
    if (this.fileEl) this.fileEl.pause();
    if (!this.ctx) return;
    this.stopMusic();
    const songs = {
      // [bpm, bass pattern (semitones from root or null), lead pattern, root freq, wave types]
      shanty: { bpm: 112, root: 98, bass: [0, null, 7, null, 0, null, 7, null, 5, null, 0, null, 7, null, 3, null], lead: [12, 15, 17, 15, 12, null, 10, 12, 15, null, 17, 19, 17, 15, 12, null], bw: 'triangle', lw: 'square', swing: 0 },
      synth: { bpm: 122, root: 110, bass: [0, 0, 12, 0, 0, 0, 12, 0, -2, -2, 10, -2, 3, 3, 15, 3], lead: [24, 19, 15, 19, 24, 19, 15, 12, 22, 19, 15, 19, 27, 22, 19, 15], bw: 'sawtooth', lw: 'square', swing: 0 },
      polka: { bpm: 136, root: 87.3, bass: [0, null, 7, null, 0, null, 7, null, 5, null, 12, null, 7, null, 2, null], lead: [16, 16, 19, 16, 14, 12, 14, null, 17, 17, 21, 17, 16, 14, 12, null], bw: 'square', lw: 'triangle', swing: 0 },
      mariachi: { bpm: 152, root: 130.8, bass: [0, null, 7, null, 0, null, 7, null, 5, null, 0, null, 7, null, 4, null], lead: [12, 16, 19, 16, 24, null, 19, 16, 17, 21, 24, 21, 19, null, 16, null], bw: 'triangle', lw: 'square', swing: 0 },
      space: { bpm: 96, root: 82.4, bass: [0, null, null, null, 7, null, null, null, 5, null, null, null, 3, null, 2, null], lead: [19, null, 22, null, 26, null, 24, 22, 19, null, 17, null, 15, null, null, null], bw: 'sine', lw: 'triangle', swing: 0 },
    };
    const s = songs[style] || songs.shanty;
    const stepDur = 60 / s.bpm / 2;
    let step = 0;
    let next = this.ctx.currentTime + 0.1;
    const sched = () => {
      while (next < this.ctx.currentTime + 0.3) {
        const i = step % 16;
        const bar = Math.floor(step / 16) % 4;
        const transpose = [0, 0, 5, 7][bar];
        const b = s.bass[i];
        if (b !== null) this.tone(this.music, next, stepDur * 1.6, { type: s.bw, f0: s.root * Math.pow(2, (b + transpose) / 12), vol: 0.22 });
        const l = s.lead[i];
        if (l !== null && bar !== 3) this.tone(this.music, next, stepDur * 0.9, { type: s.lw, f0: s.root * Math.pow(2, (l + transpose) / 12), vol: 0.07 });
        // drums
        if (i % 4 === 0) this.tone(this.music, next, 0.15, { f0: 120, f1: 40, vol: 0.4 });
        if (i % 4 === 2) this.noise(this.music, next, 0.06, { type: 'highpass', freq: 6000, vol: 0.12 });
        if (i % 8 === 4) this.noise(this.music, next, 0.12, { type: 'bandpass', freq: 1800, vol: 0.25 });
        next += stepDur;
        step++;
      }
    };
    sched();
    this.musicTimer = setInterval(sched, 80);
  }
}

export const Audio = new AudioSys();
