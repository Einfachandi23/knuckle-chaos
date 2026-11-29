// DOM heads-up display
import { fmtTime } from './util.js';

const $ = (id) => document.getElementById(id);

export class HUD {
  constructor() {
    this.el = $('hud');
    this.hp = $('hpFill');
    this.hpGhost = $('hpGhost');
    this.st = $('stFill');
    this.rage = $('rageFill');
    this.rageWrap = $('rageWrap');
    this.ko = $('koCount');
    this.timer = $('timer');
    this.mapName = $('hudMap');
    this.prompt = $('prompt');
    this.held = $('held');
    this.heldName = $('heldName');
    this.heldDur = $('heldDurFill');
    this.combo = $('combo');
    this.bannerEl = $('banner');
    this.toastEl = $('toast');
    this.feed = $('feed');
    this.vignette = $('vignette');
    this.rageVig = $('rageVig');
    this.hitmark = $('hitmark');
    this.dmgDir = $('dmgDir');
    this.bossBar = $('bossBar');
    this.bossName = $('bossName');
    this.bossFill = $('bossFill');
    this.crosshair = $('crosshair');
    this.ring = $('chargeRing');
    this.ringLbl = $('chargeLbl');
    this.ghostHp = 100;
    this.hurtAmt = 0;
    this.bannerT = 0;
    this.toastT = 0;
    this.hitT = 0;
    this.dirT = 0;
  }
  show(v) {
    this.el.style.display = v ? 'block' : 'none';
  }
  setMap(name) {
    this.mapName.textContent = name;
    this.feed.innerHTML = '';
  }
  banner(text, color = '#ffe14a', dur = 1.1) {
    this.bannerEl.textContent = text;
    this.bannerEl.style.color = color;
    this.bannerEl.classList.remove('pop');
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add('pop');
    this.bannerT = dur;
    this.bannerEl.style.opacity = 1;
  }
  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = 1;
    this.toastT = 1.6;
  }
  feedMsg(html, cls = '') {
    const d = document.createElement('div');
    d.className = 'feedItem ' + cls;
    d.innerHTML = html;
    this.feed.prepend(d);
    while (this.feed.children.length > 6) this.feed.lastChild.remove();
    setTimeout(() => d.classList.add('fade'), 4000);
    setTimeout(() => d.remove(), 5000);
  }
  hurt(dmg) {
    this.hurtAmt = Math.min(1, this.hurtAmt + dmg / 40);
  }
  hitmarker(head) {
    this.hitT = 0.18;
    this.hitmark.classList.toggle('head', !!head);
  }
  damageDir(srcPos, player) {
    const dx = srcPos.x - player.pos.x, dz = srcPos.z - player.pos.z;
    // angle relative to camera forward
    const ang = Math.atan2(dx, dz) - Math.atan2(-Math.sin(player.yaw), -Math.cos(player.yaw));
    this.dmgDir.style.transform = `translate(-50%,-50%) rotate(${-ang}rad)`;
    this.dirT = 0.8;
  }
  update(dt, g) {
    const p = g.player;
    const hpPct = Math.max(0, p.hp / p.maxHp) * 100;
    this.hp.style.width = hpPct + '%';
    this.ghostHp += (hpPct - this.ghostHp) * Math.min(1, dt * (this.ghostHp > hpPct ? 2 : 20));
    this.hpGhost.style.width = this.ghostHp + '%';
    this.hp.classList.toggle('low', hpPct < 30);
    this.st.style.width = p.stamina + '%';
    this.rage.style.width = (p.rageT > 0 ? (p.rageT / 10) * 100 : p.rage) + '%';
    this.rageWrap.classList.toggle('full', p.rage >= 100 && p.rageT <= 0);
    this.rageWrap.classList.toggle('active', p.rageT > 0);
    if (g.comedy) {
      const hf = document.getElementById('hypeFill');
      if (hf) {
        hf.style.width = g.comedy.hype + '%';
        hf.parentElement.parentElement.classList.toggle('hot', g.comedy.hype >= 80);
        hf.parentElement.parentElement.classList.toggle('cold', g.comedy.hype <= 12);
      }
      const sc = document.getElementById('styleScore');
      if (sc) sc.textContent = `STIL ${g.comedy.score} · ${g.comedy.rank()}`;
    }
    const total = g.npcs.length, down = g.npcs.filter((n) => n.koed).length;
    this.ko.textContent = `${down} / ${total}`;
    this.timer.textContent = fmtTime(g.stats.time);
    // held item
    if (p.held) {
      this.held.style.display = 'block';
      this.heldName.textContent = p.held.def.name + (p.held.def.food ? '  (Linksklick: essen)' : '');
      const d = p.held.def.dur;
      this.heldDur.parentElement.style.display = d < 100 ? 'block' : 'none';
      this.heldDur.style.width = (p.held.durability / d) * 100 + '%';
    } else this.held.style.display = 'none';
    // combo
    if (p.combo >= 2) {
      this.combo.style.opacity = 1;
      this.combo.textContent = `${p.combo}x KOMBO`;
      this.combo.style.transform = `scale(${1 + Math.min(p.combo, 20) * 0.03})`;
    } else this.combo.style.opacity = 0;
    // timers
    this.bannerT -= dt;
    if (this.bannerT <= 0) this.bannerEl.style.opacity = 0;
    this.toastT -= dt;
    if (this.toastT <= 0) this.toastEl.style.opacity = 0;
    this.hitT -= dt;
    this.hitmark.style.opacity = this.hitT > 0 ? 1 : 0;
    this.dirT -= dt;
    this.dmgDir.style.opacity = Math.max(0, this.dirT);
    this.hurtAmt = Math.max(0, this.hurtAmt - dt * 0.8);
    const low = hpPct < 30 ? 0.25 + Math.sin(g.time * 6) * 0.1 : 0;
    this.vignette.style.opacity = Math.min(1, this.hurtAmt + low);
    this.rageVig.style.opacity = p.rageT > 0 ? 0.55 + Math.sin(g.time * 10) * 0.15 : 0;
    const sl = document.getElementById('speedLines');
    if (sl) {
      const fast = p.sprinting || p.action?.type === 'jumpkick' || p.action?.type === 'powerkick' || p.rageT > 0;
      sl.style.opacity = fast ? (p.rageT > 0 ? 0.45 : 0.25) : 0;
      sl.classList.toggle('rage', p.rageT > 0);
    }
    this.crosshair.classList.toggle('charge', p.chargeKind !== null && p.chargePower() > 0);
    const cp = p.chargeKind !== null ? p.chargePower() : 0;
    this.ring.style.opacity = cp > 0 ? 1 : 0;
    this.ring.style.setProperty('--p', (cp * 100).toFixed(1));
    this.ring.classList.toggle('full', cp >= 1);
    this.ringLbl.style.opacity = cp > 0 ? 1 : 0;
    this.ringLbl.textContent = { L: 'HAMMERSCHLAG', R: 'UPPERCUT', F: 'SPARTA-TRITT', T: 'WURF', S: 'WUCHTSCHLAG' }[p.chargeKind] || '';
    // boss
    const boss = g.npcs.find((n) => n.boss && !n.koed && n.state === 'fight');
    if (boss) {
      this.bossBar.style.display = 'block';
      this.bossName.textContent = boss.name;
      this.bossFill.style.width = Math.max(0, (boss.hp / boss.maxHp) * 100) + '%';
    } else this.bossBar.style.display = 'none';
  }
  // blood splatter on the screen
  splat(n = 1) {
    const box = document.getElementById('splats');
    if (!box) return;
    for (let i = 0; i < n; i++) {
      const d = document.createElement('div');
      d.className = 'splat';
      const s = 60 + Math.random() * 160;
      const edge = Math.random() < 0.7;
      const x = edge ? (Math.random() < 0.5 ? Math.random() * 25 : 75 + Math.random() * 25) : 20 + Math.random() * 60;
      d.style.cssText = `left:${x}vw;top:${Math.random() * 85}vh;width:${s}px;height:${s * (0.7 + Math.random() * 0.6)}px;transform:translate(-50%,-50%) rotate(${Math.random() * 360}deg)`;
      for (let k = 0; k < 4; k++) {
        const dr = document.createElement('i');
        dr.style.cssText = `left:${20 + Math.random() * 60}%;top:${50 + Math.random() * 30}%;height:${20 + Math.random() * 60}px`;
        d.appendChild(dr);
      }
      box.appendChild(d);
      setTimeout(() => d.classList.add('fade'), 900 + Math.random() * 600);
      setTimeout(() => d.remove(), 3200);
    }
    while (box.children.length > 14) box.firstChild.remove();
  }
  // Spider-Man style: one big letter, a shrinking ring, random spot on screen
  showQTE(title, keys, idx, frac, spot = [0, 0]) {
    const el = document.getElementById('qte');
    if (!el) return;
    el.style.display = 'block';
    document.getElementById('qteTitle').textContent = title;
    const big = document.getElementById('qteBig');
    const key = (keys[idx] || '').replace('Key', '');
    if (big.dataset.k !== key + idx) {
      big.dataset.k = key + idx;
      big.querySelector('b').textContent = key;
      big.style.left = `calc(50% + ${spot[0]}vw)`;
      big.style.top = `calc(46% + ${spot[1]}vh)`;
      big.classList.remove('in');
      void big.offsetWidth;
      big.classList.add('in');
      document.getElementById('qteDots').innerHTML = keys.map((_, i) => `<i class="${i < idx ? 'done' : i === idx ? 'now' : ''}"></i>`).join('');
    }
    const f = Math.max(0, Math.min(1, frac));
    big.style.setProperty('--p', (f * 100).toFixed(1));
    big.classList.toggle('hurry', f < 0.35);
  }
  qtePop(ok) {
    const big = document.getElementById('qteBig');
    if (!big) return;
    const b = document.createElement('div');
    b.className = 'qburst ' + (ok ? 'ok' : 'bad');
    b.style.left = big.style.left;
    b.style.top = big.style.top;
    document.getElementById('hud').appendChild(b);
    setTimeout(() => b.remove(), 500);
    if (!ok) {
      big.classList.remove('shake');
      void big.offsetWidth;
      big.classList.add('shake');
    }
  }
  hideQTE() {
    const el = document.getElementById('qte');
    if (el) el.style.display = 'none';
  }
  cinema(on) {
    document.body.classList.toggle('cinema', on);
  }
  // style points ticker
  style(text, bad = false) {
    const box = document.getElementById('styleFeed');
    if (!box) return;
    const d = document.createElement('div');
    d.className = 'styleItem' + (bad ? ' bad' : '');
    d.textContent = text;
    box.prepend(d);
    while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => d.classList.add('fade'), 1400);
    setTimeout(() => d.remove(), 2200);
  }
  // achievement popup (queued)
  achievement(a) {
    this.achQ = this.achQ || [];
    this.achQ.push(a);
    if (this.achQ.length === 1) this._showAch();
  }
  _showAch() {
    const a = this.achQ[0];
    if (!a) return;
    const el = document.getElementById('achPop');
    el.querySelector('.n').textContent = a.name;
    el.querySelector('.d').textContent = a.desc;
    el.className = 'show t-' + a.tier;
    setTimeout(() => {
      el.className = '';
      setTimeout(() => {
        this.achQ.shift();
        this._showAch();
      }, 400);
    }, 3200);
  }
  impactFrame(word, color) {
    const el = document.getElementById('impact');
    if (!el) return;
    el.querySelector('b').textContent = word;
    el.querySelector('b').style.color = color;
    el.style.setProperty('--rot', (Math.random() * 16 - 8).toFixed(1) + 'deg');
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    clearTimeout(this._impT);
    this._impT = setTimeout(() => el.classList.remove('on'), 190);
  }
  crack() {
    const el = document.getElementById('crack');
    if (!el) return;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }
  setPrompt(text) {
    if (text) {
      this.prompt.style.display = 'block';
      this.prompt.innerHTML = text;
    } else this.prompt.style.display = 'none';
  }
}
