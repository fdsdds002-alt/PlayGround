(() => {
'use strict';

/* =====================================================================
   SEA OF DARKNESS — Biển Bóng Đêm
   Một trò chơi hành động 2D tự chứa: Canvas 2D + WebAudio, không phụ thuộc.
   ===================================================================== */

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, p) => a + (b - a) * p;
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const chance = p => Math.random() < p;
const easeOutCubic = p => 1 - Math.pow(1 - p, 3);
const easeInQuad = p => p * p;
const easeOutQuad = p => 1 - (1 - p) * (1 - p);
const easeInOut = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const easeOutBack = p => 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2);
const smooth = p => p * p * (3 - 2 * p);
const fmt = n => Math.round(n).toLocaleString('vi-VN');

const D = id => document.getElementById(id);
const dom = {
  hud: D('hud'), left: document.querySelector('.hud-left'), right: document.querySelector('.hud-right'),
  shipNum: D('shipNum'), shipFill: D('shipFill'), shipMeter: document.querySelector('.ship-meter'),
  bossNum: D('bossNum'), bossFill: D('bossFill'), bossMeter: document.querySelector('.boss-meter'),
  crew: D('crew'), phaseLabel: D('phaseLabel'), phaseDots: D('phaseDots'),
  scoreVal: D('scoreVal'), comboPill: D('comboPill'),
  toast: D('toast'), toastTitle: document.querySelector('.toast-title'), toastSub: document.querySelector('.toast-sub'),
  hint: D('hint'), controls: D('controls'), sys: D('sys'), pauseBtn: D('pauseBtn'), muteBtn: D('muteBtn'),
  btnLeft: D('btnLeft'), btnRight: D('btnRight'), btnJump: D('btnJump'), btnSword: D('btnSword'), btnShoot: D('btnShoot'),
  titleScreen: D('titleScreen'), pauseScreen: D('pauseScreen'), resultScreen: D('resultScreen'),
  startBtn: D('startBtn'), titleBest: D('titleBest'),
  resumeBtn: D('resumeBtn'), restartBtn: D('restartBtn'), homeBtn: D('homeBtn'),
  againBtn: D('againBtn'), resultHomeBtn: D('resultHomeBtn'),
  resultCard: document.querySelector('.result-card'), resultKicker: D('resultKicker'), resultTitle: D('resultTitle'),
  resultDesc: D('resultDesc'), statScore: D('statScore'), statRecord: D('statRecord'), statTime: D('statTime'),
  statShip: D('statShip'), statCrew: D('statCrew'), statCombo: D('statCombo')
};

/* ------------------------------ Layout ------------------------------ */
let W = 0, H = 0, DPR = 1, k = 1, portrait = false;
let seaY = 0, shipScale = 1, bossScale = 1, shipBaseX = 0, bossHomeX = 0;
let moonX = 0, moonY = 0, moonR = 32;

function computeLayout() {
  portrait = W / H < 0.82;
  if (portrait) {
    k = clamp(W / 760, 0.5, 0.88);
    seaY = H * 0.62;
    shipScale = clamp(k * 0.74, 0.36, 0.68);
    bossScale = clamp(k * 1.12, 0.54, 0.98);
    shipBaseX = W * 0.34;
    const playerMaxX = shipBaseX + 272 * shipScale;
    bossHomeX = Math.min(W * 0.81, playerMaxX + 185 * k + 90 * bossScale);
    moonX = W * 0.74; moonY = H * 0.125;
  } else {
    k = clamp(Math.min(W / 980, H / 640), 0.5, 1.55);
    seaY = H * 0.66;
    shipScale = k;
    bossScale = k;
    shipBaseX = W * 0.34;
    const playerMaxX = shipBaseX + 272 * shipScale;
    bossHomeX = Math.min(W * 0.815, playerMaxX + 185 * k + 90 * bossScale);
    moonX = W * 0.79; moonY = H * 0.155;
  }
  moonR = clamp(Math.min(W, H) * 0.052, 22, 44);
  ship.x = shipBaseX;
  if (boss.x === undefined) boss.x = bossHomeX;
}

/* ------------------------------ Mutable world ------------------------------ */
let t = 0, lastTs = 0, state = 'title';
let stars = [], clouds = [], rainDrops = [], seaFlecks = [];
let particles = [], floats = [], bullets = [], globs = [], splats = [];
let shake = 0, hitPause = 0;
let screenFlash = { a: 0, r: 190, g: 220, b: 255 };
let lightning = { timer: 0, next: 4, bolt: null, seed: 1 };
let flashVeil = 0;

const ship = { x: 0, y: 0, rot: 0, rock: 0, rockV: 0, bobY: 0, hit: 0 };
let shipHP = 100;
let crew = 3;
let score = 0, displayScore = 0, combo = 0, comboTimer = 0, maxCombo = 0, gameTime = 0;
let resultBonus = 0, bestBefore = 0, bestScore = 0, newRecord = false;
let firstHints = { slam: false, spit: false, sweep: false };
let hintUntil = 0, toastTimer = 0, ending = null;

const player = {
  lx: 30, vx: 0, vy: 0, h: 0,
  swing: -1, swingBossHit: false, swingTipHit: false, swingId: 0,
  attackCd: 0, shootCd: 0, invuln: 0, hurt: 0, recoil: 0,
  walkT: 0, moving: false, wasAir: false, dustT: 0,
  shootFlash: 0, shootPose: 0, dead: false, glint: 0
};

const boss = {
  x: 0, vx: 0, vy: 0, hp: 240, maxHp: 240, phase: 1,
  state: 'idle', st: 0, cd: 1.8, slam: null, sweep: null,
  queue: [], queueIdx: 0, mouth: 0, hurt: 0, dyingT: 0,
  attackCount: 0, lastAttack: '', eyeBlink: 0, nextBlink: 2.2, roarA: 0,
  grip: 0, glowPulse: 0
};

const kb = { left: false, right: false, jump: false, sword: false, shoot: false };
const pad = { left: false, right: false, jump: false, sword: false, shoot: false };
const input = { left: false, right: false, jump: false, sword: false, shoot: false };

function syncInput() {
  input.left = kb.left || pad.left;
  input.right = kb.right || pad.right;
  input.jump = kb.jump || pad.jump;
  input.sword = kb.sword || pad.sword;
  input.shoot = kb.shoot || pad.shoot;
}
function clearInputs() {
  for (const key in kb) kb[key] = false;
  for (const key in pad) pad[key] = false;
  syncInput();
  document.querySelectorAll('.ctrl.is-down').forEach(el => el.classList.remove('is-down'));
}

/* ------------------------------ Utility ------------------------------ */
function playerWorldX() { return ship.x + player.lx * shipScale * Math.cos(ship.rot); }
function deckYAtLocal(lx) { return ship.y + lx * shipScale * Math.sin(ship.rot); }
function deckYAtWorld(x) {
  const lx = (x - ship.x) / (shipScale * Math.cos(ship.rot));
  return deckYAtLocal(lx);
}
function playerFootY() { return playerWorldX() !== null ? deckYAtWorld(playerWorldX()) - player.h : ship.y - player.h; }
function bossPos() { return { x: boss.x + boss.vx, y: boss.y + boss.vy }; }
function bossStunned() { return boss.state === 'slam' && !!boss.slam && boss.slam.hit && boss.st >= boss.slam.wind; }
function comboMult() { return 1 + Math.min(1.25, Math.floor(combo / 8) * 0.25); }
function deckMinWorldX() { return ship.x + (-196) * shipScale * Math.cos(ship.rot); }
function deckMaxWorldX() { return ship.x + 268 * shipScale * Math.cos(ship.rot); }

/* ------------------------------ Audio engine ------------------------------ */
const Sound = (() => {
  let ac = null, master = null, noiseBuf = null, ambienceStarted = false, muted = false;
  function ensure() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ac = new AC();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.62;
      master.connect(ac.destination);
      const len = Math.floor(ac.sampleRate * 2);
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (e) { ac = null; }
    return ac;
  }
  function resume() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }
  function envelope(g, t0, attack, dur, peak) {
    const p = Math.max(0.0002, peak);
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(p, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + dur);
  }
  function tone(o) {
    if (!ac) return;
    const { f = 220, f2 = null, d = 0.2, type = 'sine', v = 0.14, delay = 0, a = 0.006 } = o;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f), t0);
    if (f2 !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + d);
    envelope(g, t0, a, d, v);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + a + d + 0.04);
  }
  function noise(o) {
    if (!ac || !noiseBuf) return;
    const { d = 0.2, v = 0.14, delay = 0, type = 'bandpass', f = 1200, f2 = null, q = 1, a = 0.004 } = o;
    const t0 = ac.currentTime + delay;
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const flt = ac.createBiquadFilter(); flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(30, f), t0);
    if (f2 !== null) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + d);
    const g = ac.createGain(); envelope(g, t0, a, d, v);
    src.connect(flt); flt.connect(g); g.connect(master);
    src.start(t0, Math.random() * 1.4); src.stop(t0 + a + d + 0.06);
  }
  function startAmbience() {
    if (!ac || ambienceStarted) return;
    ambienceStarted = true;
    try {
      const wash = ac.createBufferSource(); wash.buffer = noiseBuf; wash.loop = true;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 430; lp.Q.value = 0.4;
      const wg = ac.createGain(); wg.gain.value = 0.055;
      const swell = ac.createOscillator(); swell.frequency.value = 0.11;
      const sg = ac.createGain(); sg.gain.value = 0.03;
      swell.connect(sg); sg.connect(wg.gain); swell.start();
      wash.connect(lp); lp.connect(wg); wg.connect(master); wash.start();
      [[49, 0.018, 'sine'], [73.4, 0.014, 'sine'], [98, 0.008, 'triangle']].forEach(([f, vol, type], i) => {
        const o = ac.createOscillator(); o.type = type; o.frequency.value = f;
        const g = ac.createGain(); g.gain.value = vol;
        const lfo = ac.createOscillator(); lfo.frequency.value = 0.05 + i * 0.017;
        const lg = ac.createGain(); lg.gain.value = vol * 0.4;
        lfo.connect(lg); lg.connect(g.gain); lfo.start();
        o.connect(g); g.connect(master); o.start();
      });
    } catch (e) { /* optional ambience */ }
  }
  function arpeggio(notes, step, dur, vol, type) {
    notes.forEach((f, i) => tone({ f, d: dur, v: vol, type, delay: i * step }));
  }
  const sfx = {
    start() { tone({ f: 110, f2: 55, d: 0.55, v: 0.15, type: 'sine' }); tone({ f: 220, f2: 340, d: 0.35, v: 0.06, type: 'triangle', delay: 0.06 }); noise({ d: 0.55, v: 0.1, type: 'lowpass', f: 650, f2: 160 }); },
    jump() { tone({ f: 250, f2: 430, d: 0.14, v: 0.06, type: 'triangle' }); noise({ d: 0.1, v: 0.035, type: 'highpass', f: 1300 }); },
    land() { noise({ d: 0.08, v: 0.055, type: 'lowpass', f: 320 }); tone({ f: 95, f2: 55, d: 0.09, v: 0.05, type: 'sine' }); },
    swing() { noise({ d: 0.14, v: 0.1, type: 'bandpass', f: 1900, f2: 480, q: 1.2 }); tone({ f: 940, f2: 380, d: 0.1, v: 0.025, type: 'triangle' }); },
    shoot() { noise({ d: 0.14, v: 0.2, type: 'bandpass', f: 1600, f2: 280, q: 0.7 }); tone({ f: 160, f2: 45, d: 0.16, v: 0.15, type: 'sawtooth' }); },
    hit() { tone({ f: 210, f2: 120, d: 0.07, v: 0.075, type: 'square' }); noise({ d: 0.05, v: 0.055, type: 'bandpass', f: 1400, q: 2 }); },
    slashHit() { noise({ d: 0.15, v: 0.17, type: 'bandpass', f: 900, f2: 230, q: 0.9 }); tone({ f: 150, f2: 58, d: 0.17, v: 0.15, type: 'triangle' }); tone({ f: 1250, f2: 700, d: 0.08, v: 0.045, type: 'triangle' }); },
    parry() { tone({ f: 1400, f2: 700, d: 0.09, v: 0.085, type: 'triangle' }); noise({ d: 0.07, v: 0.085, type: 'highpass', f: 2200 }); },
    hurt() { tone({ f: 320, f2: 80, d: 0.28, v: 0.16, type: 'sawtooth' }); noise({ d: 0.22, v: 0.13, type: 'lowpass', f: 900, f2: 240 }); },
    shipHit() { tone({ f: 76, f2: 38, d: 0.4, v: 0.24, type: 'square' }); noise({ d: 0.36, v: 0.18, type: 'lowpass', f: 520, f2: 110 }); },
    slam() { tone({ f: 98, f2: 30, d: 0.58, v: 0.35, type: 'sine' }); noise({ d: 0.55, v: 0.26, type: 'lowpass', f: 950, f2: 70 }); noise({ d: 0.3, v: 0.12, type: 'bandpass', f: 2100, f2: 600, q: 0.8, delay: 0.02 }); },
    splash() { noise({ d: 0.28, v: 0.12, type: 'bandpass', f: 850, f2: 250, q: 0.6 }); },
    globFire() { noise({ d: 0.2, v: 0.1, type: 'bandpass', f: 520, f2: 180, q: 1.4 }); tone({ f: 230, f2: 90, d: 0.22, v: 0.08, type: 'sawtooth' }); },
    globPop() { noise({ d: 0.16, v: 0.14, type: 'bandpass', f: 700, f2: 190, q: 0.9 }); tone({ f: 280, f2: 80, d: 0.13, v: 0.09, type: 'triangle' }); },
    roar() { tone({ f: 64, f2: 38, d: 0.95, v: 0.3, type: 'sawtooth' }); tone({ f: 96, f2: 54, d: 0.9, v: 0.16, type: 'square', delay: 0.04 }); noise({ d: 0.95, v: 0.22, type: 'lowpass', f: 420, f2: 110 }); },
    thunder() { noise({ d: 1.7, v: 0.3, type: 'lowpass', f: 520, f2: 70, q: 0.5, a: 0.03 }); noise({ d: 0.3, v: 0.13, type: 'highpass', f: 1600, delay: 0.02 }); },
    wave() { noise({ d: 0.8, v: 0.16, type: 'lowpass', f: 380, f2: 110, q: 0.6, a: 0.18 }); },
    victory() { arpeggio([392, 523.25, 659.25, 783.99, 1046.5], 0.11, 0.72, 0.1, 'triangle'); tone({ f: 196, d: 1.25, v: 0.08, type: 'sine', delay: 0.1 }); noise({ d: 0.8, v: 0.06, type: 'highpass', f: 2800, delay: 0.2 }); },
    defeat() { arpeggio([196, 164.8, 130.8, 98], 0.16, 0.66, 0.12, 'triangle'); tone({ f: 65, f2: 34, d: 1.1, v: 0.18, type: 'sine', delay: 0.2 }); },
    ui() { tone({ f: 520, f2: 660, d: 0.08, v: 0.05, type: 'triangle' }); }
  };
  return {
    resume, startAmbience,
    play(name) { if (!ensure()) return; resume(); if (sfx[name]) { try { sfx[name](); } catch (e) {} } },
    setMuted(v) {
      muted = !!v;
      if (ac && master) {
        const n = ac.currentTime;
        master.gain.cancelScheduledValues(n);
        master.gain.setTargetAtTime(muted ? 0 : 0.62, n, 0.04);
      }
    },
    isMuted() { return muted; }
  };
})();

/* ------------------------------ Persistence ------------------------------ */
function loadNumber(key, fallback = 0) {
  try { const v = Number(localStorage.getItem(key)); return Number.isFinite(v) ? v : fallback; } catch (e) { return fallback; }
}
function saveNumber(key, value) { try { localStorage.setItem(key, String(value)); } catch (e) {} }

/* ------------------------------ UI helpers ------------------------------ */
function showScreen(name) {
  const map = { title: dom.titleScreen, pause: dom.pauseScreen, result: dom.resultScreen };
  const active = document.activeElement;
  for (const key in map) {
    const el = map[key];
    const on = key === name;
    el.classList.toggle('is-hidden', !on);
    el.setAttribute('aria-hidden', on ? 'false' : 'true');
    // Never leave focus trapped on a button inside an overlay that just vanished.
    if (!on && active && active !== document.body && el.contains(active) && active.blur) active.blur();
  }
}
function focusPrimary(el) {
  if (!el) return;
  const screen = el.closest ? el.closest('.screen') : null;
  const apply = () => {
    if (!el.isConnected) return;
    if (screen && screen.classList.contains('is-hidden')) return;
    const ae = document.activeElement;
    // The user already moved focus inside the dialog (e.g. clicked another button).
    if (ae && ae !== el && screen && screen.contains(ae)) return;
    if (ae === el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
  };
  // .screen fades visibility in, so a synchronous focus() can land while it is still hidden.
  apply();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => { apply(); requestAnimationFrame(apply); });
  }
  setTimeout(apply, 80);
}
function hideToast() {
  clearTimeout(toastTimer);
  dom.toast.classList.remove('show');
}
function showToast(title, sub = '', tone = 'info', duration = 1900) {
  clearTimeout(toastTimer);
  dom.toast.className = 'toast ' + tone;
  dom.toastTitle.textContent = title;
  dom.toastSub.textContent = sub || '';
  dom.toastSub.style.display = sub ? '' : 'none';
  // restart CSS transition
  void dom.toast.offsetWidth;
  dom.toast.classList.add('show');
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), duration);
}
function setHudVisible(visible) {
  dom.hud.classList.toggle('is-hidden', !visible);
  dom.controls.classList.toggle('is-hidden', !visible);
  dom.sys.classList.toggle('is-hidden', !visible);
}
function updateMuteButton() {
  const muted = Sound.isMuted();
  dom.muteBtn.classList.toggle('muted', muted);
  dom.muteBtn.setAttribute('aria-label', muted ? 'Bật âm thanh' : 'Tắt âm thanh');
  dom.muteBtn.title = muted ? 'Bật âm thanh (M)' : 'Tắt âm thanh (M)';
}
function toggleMute() {
  const next = !Sound.isMuted();
  Sound.setMuted(next);
  saveNumber('sod_muted', next ? 1 : 0);
  updateMuteButton();
  if (!next) Sound.play('ui');
}

// Build crew pips once
const crewPips = [];
(function buildCrewPips() {
  const pipSvg = '<svg viewBox="0 0 14 16" fill="none" aria-hidden="true"><circle cx="7" cy="4.2" r="2.8" fill="currentColor"/><path d="M1.8 15c.3-4 2.2-6.2 5.2-6.2s4.9 2.2 5.2 6.2H1.8Z" fill="currentColor"/></svg>';
  for (let i = 0; i < 3; i++) {
    const s = document.createElement('span');
    s.className = 'crew-pip';
    s.innerHTML = pipSvg;
    dom.crew.appendChild(s);
    crewPips.push(s);
  }
})();

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

/* HUD sync (cached against DOM writes) */
const hudCache = {};
function syncHUD(force = false) {
  const sh = Math.max(0, Math.ceil(shipHP));
  const bh = Math.max(0, Math.ceil(boss.hp));
  const pctS = clamp(shipHP, 0, 100);
  const pctB = clamp((boss.hp / boss.maxHp) * 100, 0, 100);
  if (force || hudCache.ship !== sh) {
    hudCache.ship = sh;
    dom.shipNum.textContent = sh;
    dom.shipFill.style.width = pctS.toFixed(1) + '%';
    dom.shipMeter.setAttribute('aria-valuenow', sh);
    dom.shipFill.classList.toggle('low', pctS <= 30);
  }
  if (force || hudCache.boss !== bh) {
    hudCache.boss = bh;
    dom.bossNum.textContent = bh;
    dom.bossFill.style.width = pctB.toFixed(1) + '%';
    dom.bossMeter.setAttribute('aria-valuenow', Math.round(bh));
    dom.bossFill.classList.toggle('low', pctB <= 20);
  }
  if (force || hudCache.crew !== crew) {
    hudCache.crew = crew;
    crewPips.forEach((pip, i) => pip.classList.toggle('lost', i >= crew));
    dom.crew.setAttribute('aria-label', 'Thủy thủ còn lại: ' + crew + ' trên 3');
  }
  if (force || hudCache.phase !== boss.phase) {
    hudCache.phase = boss.phase;
    dom.phaseLabel.textContent = ['GIAI ĐOẠN I', 'GIAI ĐOẠN II', 'GIAI ĐOẠN III'][boss.phase - 1];
    dom.right.classList.toggle('phase-2', boss.phase === 2);
    dom.right.classList.toggle('phase-3', boss.phase === 3);
    [...dom.phaseDots.children].forEach((dot, i) => dot.classList.toggle('on', i < boss.phase));
  }
  if (force || hudCache.score !== score) {
    hudCache.score = score;
    displayScore = score;
    dom.scoreVal.textContent = fmt(score);
  }
  if (force || hudCache.combo !== combo || hudCache.mult !== comboMult()) {
    hudCache.combo = combo;
    hudCache.mult = comboMult();
    const show = combo >= 2;
    dom.comboPill.classList.toggle('show', show);
    dom.comboPill.textContent = 'COMBO ' + combo + '  ·  ×' + comboMult().toFixed(2).replace(/0$/, '');
  }
}

function bumpComboPill() {
  if (combo < 2 || !dom.comboPill.animate) return;
  try {
    dom.comboPill.animate(
      [{ transform: 'translateY(0) scale(1.22)' }, { transform: 'translateY(0) scale(1)' }],
      { duration: 190, easing: 'ease-out' }
    );
  } catch (e) {}
}

function refreshTitleBest() {
  dom.titleBest.textContent = fmt(bestScore);
}

/* ------------------------------ Environment data ------------------------------ */
function initEnvironment() {
  const starCount = clamp(Math.round(W / 13), 26, 150);
  stars = Array.from({ length: starCount }, () => ({
    x: Math.random(), y: Math.random() * 0.52, r: rand(0.5, 1.9), phase: rand(0, TAU), speed: rand(0.6, 2.4),
    hue: pick([200, 205, 40, 190, 220])
  }));
  const cloudCount = portrait ? 5 : 7;
  clouds = Array.from({ length: cloudCount }, (_, i) => ({
    x: rand(-0.15, 1.1), y: rand(0.06, 0.46), w: rand(0.2, 0.44) * (portrait ? 1.25 : 1),
    h: rand(0.055, 0.11), speed: rand(0.003, 0.010), alpha: rand(0.38, 0.78),
    dark: rand(0, 1) < 0.55, layer: i % 3, seed: rand(0, 10)
  }));
  rainDrops = Array.from({ length: 240 }, () => ({
    x: Math.random(), y: Math.random(), len: rand(9, 24), speed: rand(0.75, 1.35), alpha: rand(0.12, 0.4)
  }));
  seaFlecks = Array.from({ length: 34 }, () => ({
    x: Math.random(), y: rand(0.02, 0.42), len: rand(12, 52), speed: rand(0.3, 1.2), phase: rand(0, TAU), alpha: rand(0.1, 0.38)
  }));
}

/* ------------------------------ Resize ------------------------------ */
function resize() {
  W = Math.max(320, window.innerWidth);
  H = Math.max(320, window.innerHeight);
  DPR = clamp(window.devicePixelRatio || 1, 1, 2);
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  computeLayout();
  initEnvironment();
  // keep world entities sane after a rotation / resize
  if (boss.x !== bossHomeX && (state === 'title' || state === 'result')) boss.x = bossHomeX;
  if (state === 'title') { boss.x = bossHomeX; player.lx = 30; ship.rock = 0; }
  updateShipBob(0);
  boss.x = bossHomeX;
  boss.y = seaY - 32 * k;
  if (state === 'paused') drawWorld();
}

/* =====================================================================
   BACKGROUND ART — storm sky, abyss sea, lighthouse, lightning
   ===================================================================== */
function drawStars() {
  ctx.save();
  for (const s of stars) {
    const x = s.x * W, y = s.y * seaY;
    const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
    ctx.fillStyle = `hsla(${s.hue}, 80%, 86%, ${0.32 + tw * 0.58})`;
    ctx.beginPath();
    ctx.arc(x, y, s.r * (0.75 + tw * 0.3), 0, TAU);
    ctx.fill();
    if (s.r > 1.45) {
      ctx.strokeStyle = `hsla(${s.hue}, 85%, 92%, ${tw * 0.35})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x - s.r * 3, y); ctx.lineTo(x + s.r * 3, y);
      ctx.moveTo(x, y - s.r * 3); ctx.lineTo(x, y + s.r * 3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function cloudPath(c, cw, ch) {
  const lobes = [
    [-0.36, 0.06, 0.26, 0.34], [-0.18, -0.08, 0.28, 0.48], [0.04, -0.13, 0.3, 0.56],
    [0.24, -0.02, 0.28, 0.46], [0.44, 0.08, 0.2, 0.32], [-0.52, 0.12, 0.14, 0.22],
    [0.0, 0.1, 0.5, 0.28]
  ];
  ctx.beginPath();
  for (const [lx, ly, rx, ry] of lobes) {
    ctx.moveTo((lx + rx) * cw, ly * ch);
    ctx.ellipse(lx * cw, ly * ch, rx * cw, ry * ch, 0, 0, TAU);
  }
}
function drawCloudLayer(layer) {
  const span = 1.35;
  for (const c of clouds) {
    if (c.layer !== layer) continue;
    const x = (((c.x + t * c.speed) % span) + span) % span - 0.17;
    const cx = x * W, cy = c.y * H + Math.sin(t * 0.05 + c.seed) * 4 * k;
    const cw = c.w * W;
    const ch = Math.min(c.h * H * 1.35, cw * 0.3);
    ctx.save();
    ctx.translate(cx, cy);
    cloudPath(c, cw, ch);
    ctx.fillStyle = layer === 0
      ? `rgba(4,11,24,${c.alpha})`
      : `rgba(13,30,54,${c.alpha * 0.86})`;
    ctx.fill();
    // moonlit upper edge
    ctx.save();
    ctx.translate(-cw * 0.015, -ch * 0.16);
    cloudPath(c, cw * 0.9, ch * 0.72);
    ctx.fillStyle = `rgba(92,136,180,${c.alpha * (layer === 0 ? 0.12 : 0.2)})`;
    ctx.fill();
    ctx.restore();
    // deep underbelly
    ctx.beginPath();
    ctx.ellipse(cw * 0.04, ch * 0.3, cw * 0.44, ch * 0.24, 0, 0, TAU);
    ctx.fillStyle = `rgba(1,5,13,${c.alpha * 0.5})`;
    ctx.fill();
    ctx.restore();
  }
}

function makeLightning() {
  const startX = rand(W * 0.12, W * 0.9);
  const targetX = clamp(startX + rand(-0.13, 0.13) * W, W * 0.06, W * 0.94);
  const endY = seaY - rand(8, 46) * k;
  const pts = [[startX, -18]];
  const segs = 12;
  let prevX = startX, prevY = -18;
  for (let i = 1; i <= segs; i++) {
    const p = i / segs;
    const nx = lerp(startX, targetX, easeInQuad(p)) + rand(-1, 1) * W * 0.032 * (1 - p * 0.35);
    const ny = lerp(-18, endY, p);
    pts.push([nx, ny]);
    if (i === 4 || i === 6 || i === 8) {
      if (chance(0.8)) {
        const dir = chance(0.5) ? 1 : -1;
        const branch = [[nx, ny]];
        let bx = nx, by = ny;
        for (let b = 0; b < 4; b++) {
          bx += dir * rand(W * 0.012, W * 0.03) + rand(-6, 6);
          by += rand(H * 0.025, H * 0.05);
          branch.push([bx, by]);
        }
        pts.push({ branch });
      }
    }
    prevX = nx; prevY = ny;
  }
  const main = [pts[0]];
  const branches = [];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].branch) branches.push([main[main.length - 1], ...pts[i].branch]);
    else main.push(pts[i]);
  }
  return { main, branches };
}

function triggerLightning(force) {
  if (lightning.timer > 0.28 && !force) return;
  lightning.timer = 0.66;
  lightning.bolt = makeLightning();
  lightning.next = rand(4.8, 9.5) - (boss.phase - 1) * 1.15;
  screenFlash = { a: Math.max(screenFlash.a, 0.26), r: 175, g: 215, b: 255 };
  if (soundReady) Sound.play('thunder');
  // brief visual lift on distant clouds
  shake = Math.max(shake, 2.5 * k);
}

function drawLightningBolt() {
  if (lightning.timer <= 0 || !lightning.bolt) return;
  const life = lightning.timer;
  const flicker = life > 0.5 ? 1 : (life > 0.38 ? 0.35 : (life > 0.3 ? 0.85 : clamp(life / 0.3, 0, 1) * 0.45));
  const b = lightning.bolt;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const passes = [
    { w: 10 * k + 3, c: `rgba(90,150,255,${0.12 * flicker})`, blur: 26 * k },
    { w: 4.2 * k + 1, c: `rgba(150,205,255,${0.5 * flicker})`, blur: 14 * k },
    { w: 1.7 * k + 0.4, c: `rgba(240,250,255,${0.95 * flicker})`, blur: 5 }
  ];
  for (const pass of passes) {
    ctx.lineWidth = pass.w; ctx.strokeStyle = pass.c; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(150,205,255,.95)'; ctx.shadowBlur = pass.blur;
    ctx.beginPath();
    b.main.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    for (const br of b.branches) {
      ctx.beginPath();
      br.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, seaY + 2);
  g.addColorStop(0, '#01040c');
  g.addColorStop(0.3, '#051123');
  g.addColorStop(0.62, '#0c213b');
  g.addColorStop(0.86, '#173553');
  g.addColorStop(1, '#274966');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, seaY + 2);

  // faint horizon aurora / storm glow
  const hg = ctx.createRadialGradient(moonX, seaY, 10, moonX, seaY, W * 0.62);
  hg.addColorStop(0, 'rgba(85,140,195,.22)');
  hg.addColorStop(0.5, 'rgba(40,85,140,.09)');
  hg.addColorStop(1, 'rgba(10,25,50,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, seaY * 0.35, W, seaY * 0.65 + 2);

  drawStars();
  drawCloudLayer(0);

  // Moon halo
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glowR = moonR * 6.2;
  const mg = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, glowR);
  mg.addColorStop(0, 'rgba(185,222,255,.42)');
  mg.addColorStop(0.16, 'rgba(125,180,235,.22)');
  mg.addColorStop(0.46, 'rgba(75,125,190,.09)');
  mg.addColorStop(1, 'rgba(30,60,110,0)');
  ctx.fillStyle = mg;
  ctx.beginPath(); ctx.arc(moonX, moonY, glowR, 0, TAU); ctx.fill();
  ctx.restore();

  // Moon disc
  ctx.save();
  ctx.beginPath(); ctx.arc(moonX, moonY, moonR, 0, TAU); ctx.clip();
  const md = ctx.createRadialGradient(moonX - moonR * 0.35, moonY - moonR * 0.4, moonR * 0.1, moonX, moonY, moonR * 1.25);
  md.addColorStop(0, '#fffdf3');
  md.addColorStop(0.55, '#e9f0ef');
  md.addColorStop(1, '#a9c4dc');
  ctx.fillStyle = md; ctx.fillRect(moonX - moonR, moonY - moonR, moonR * 2, moonR * 2);
  const craters = [[-0.35, -0.18, 0.2], [0.22, -0.34, 0.13], [0.3, 0.24, 0.24], [-0.18, 0.36, 0.15], [-0.52, 0.25, 0.09], [0.05, 0.04, 0.1], [0.52, -0.1, 0.08]];
  for (const [cx, cy, cr] of craters) {
    ctx.fillStyle = 'rgba(96,128,160,.17)';
    ctx.beginPath(); ctx.arc(moonX + cx * moonR, moonY + cy * moonR, cr * moonR, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.beginPath(); ctx.arc(moonX + cx * moonR - cr * moonR * 0.25, moonY + cy * moonR - cr * moonR * 0.25, cr * moonR * 0.6, 0, TAU); ctx.fill();
  }
  // shadowed limb
  const limb = ctx.createLinearGradient(moonX - moonR, moonY, moonX + moonR, moonY);
  limb.addColorStop(0, 'rgba(25,48,82,0)');
  limb.addColorStop(0.62, 'rgba(25,48,82,.06)');
  limb.addColorStop(1, 'rgba(15,35,68,.45)');
  ctx.fillStyle = limb; ctx.fillRect(moonX - moonR, moonY - moonR, moonR * 2, moonR * 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(225,242,255,.22)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(moonX, moonY, moonR + 2.5, 0, TAU); ctx.stroke();

  drawCloudLayer(1);
  // wispy veil crossing the moon
  ctx.save();
  const veilX = ((t * 0.012 + 0.28) % 1.4) - 0.2;
  const vy = moonY + moonR * 0.25 + Math.sin(t * 0.1) * 3;
  ctx.fillStyle = 'rgba(9,22,41,.42)';
  ctx.beginPath();
  ctx.ellipse(W * veilX, vy, W * 0.2, moonR * 0.34, -0.04, 0, TAU);
  ctx.ellipse(W * (veilX + 0.06), vy + 6, W * 0.14, moonR * 0.28, 0.03, 0, TAU);
  ctx.fill();
  ctx.restore();

  // distant lightning glow behind horizon
  if (lightning.timer > 0) {
    const a = clamp(lightning.timer / 0.66, 0, 1);
    const pulse = 0.5 + 0.5 * Math.abs(Math.sin(lightning.timer * 26 + 1.3));
    const lg = ctx.createLinearGradient(0, 0, 0, seaY);
    lg.addColorStop(0, `rgba(150,200,255,${0.12 * a * pulse})`);
    lg.addColorStop(0.65, `rgba(170,215,255,${0.2 * a * pulse})`);
    lg.addColorStop(1, `rgba(200,230,255,${0.3 * a * pulse})`);
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, W, seaY + 2);
  }
  drawLightningBolt();
}

function drawDistant() {
  const base = seaY + 3;
  const kk = k;
  // left island mass
  ctx.save();
  ctx.fillStyle = '#04101d';
  ctx.beginPath();
  ctx.moveTo(-4, base);
  ctx.lineTo(-4, seaY - 28 * kk);
  ctx.lineTo(W * 0.022, seaY - 48 * kk);
  ctx.lineTo(W * 0.045, seaY - 38 * kk);
  ctx.lineTo(W * 0.076, seaY - 66 * kk);
  ctx.lineTo(W * 0.1, seaY - 44 * kk);
  ctx.lineTo(W * 0.135, seaY - 55 * kk);
  ctx.lineTo(W * 0.172, seaY - 25 * kk);
  ctx.lineTo(W * 0.205, base);
  ctx.closePath(); ctx.fill();
  // right cliffs
  ctx.beginPath();
  ctx.moveTo(W + 4, base);
  ctx.lineTo(W + 4, seaY - 42 * kk);
  ctx.lineTo(W * 0.972, seaY - 62 * kk);
  ctx.lineTo(W * 0.942, seaY - 40 * kk);
  ctx.lineTo(W * 0.912, seaY - 50 * kk);
  ctx.lineTo(W * 0.884, seaY - 22 * kk);
  ctx.lineTo(W * 0.85, base);
  ctx.closePath(); ctx.fill();

  // subtle rim light on peaks
  ctx.strokeStyle = 'rgba(95,150,200,.2)'; ctx.lineWidth = 1.3; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(W * 0.022, seaY - 48 * kk); ctx.lineTo(W * 0.045, seaY - 38 * kk);
  ctx.lineTo(W * 0.076, seaY - 66 * kk); ctx.lineTo(W * 0.1, seaY - 44 * kk); ctx.lineTo(W * 0.135, seaY - 55 * kk);
  ctx.stroke();

  // Lighthouse on the left island
  const lx = W * 0.061, ly = seaY - 46 * kk;
  const towerH = 86 * kk, twBottom = 15 * kk, twTop = 9.5 * kk;
  const topY = ly - towerH;
  // beam
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(lx, topY);
  const sweep = Math.sin(t * 0.33) * 0.62 - 0.1;
  ctx.rotate(sweep);
  const beamLen = Math.max(W * 0.3, 260);
  const bg = ctx.createLinearGradient(0, 0, beamLen, 0);
  bg.addColorStop(0, 'rgba(255,221,155,.2)');
  bg.addColorStop(0.45, 'rgba(255,214,140,.07)');
  bg.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(0, -2 * kk); ctx.lineTo(beamLen, -34 * kk); ctx.lineTo(beamLen, 27 * kk); ctx.lineTo(0, 2 * kk);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // lantern halo
  const hg = ctx.createRadialGradient(lx, topY - 6 * kk, 1, lx, topY - 6 * kk, 42 * kk);
  hg.addColorStop(0, 'rgba(255,226,160,.65)');
  hg.addColorStop(0.35, 'rgba(255,190,105,.22)');
  hg.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(lx, topY - 6 * kk, 42 * kk, 0, TAU); ctx.fill();
  // tower body
  ctx.fillStyle = '#071625';
  ctx.beginPath();
  ctx.moveTo(lx - twBottom, ly + 2);
  ctx.lineTo(lx - twTop, topY);
  ctx.lineTo(lx + twTop, topY);
  ctx.lineTo(lx + twBottom, ly + 2);
  ctx.closePath(); ctx.fill();
  // stripes
  ctx.fillStyle = 'rgba(90,130,165,.2)';
  for (let i = 0; i < 3; i++) {
    const p0 = 0.18 + i * 0.26, p1 = p0 + 0.11;
    const w0 = lerp(twBottom, twTop, p0), w1 = lerp(twBottom, twTop, p1);
    const y0 = lerp(ly + 2, topY, p0), y1 = lerp(ly + 2, topY, p1);
    ctx.beginPath();
    ctx.moveTo(lx - w0, y0); ctx.lineTo(lx - w1, y1); ctx.lineTo(lx + w1, y1); ctx.lineTo(lx + w0, y0);
    ctx.closePath(); ctx.fill();
  }
  // gallery + lantern room + roof
  ctx.fillStyle = '#0a1a2b';
  ctx.fillRect(lx - twTop - 3 * kk, topY - 2 * kk, (twTop + 3 * kk) * 2, 4 * kk);
  ctx.fillStyle = '#ffdf9e';
  ctx.fillRect(lx - 4 * kk, topY - 12 * kk, 8 * kk, 10 * kk);
  ctx.fillStyle = '#0a1a2b';
  ctx.beginPath();
  ctx.moveTo(lx - 7 * kk, topY - 12 * kk); ctx.lineTo(lx, topY - 22 * kk); ctx.lineTo(lx + 7 * kk, topY - 12 * kk);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // horizon mist band
  const mist = ctx.createLinearGradient(0, seaY - 30 * kk, 0, seaY + 14 * kk);
  mist.addColorStop(0, 'rgba(90,140,180,0)');
  mist.addColorStop(0.55, 'rgba(95,145,185,.13)');
  mist.addColorStop(1, 'rgba(60,105,150,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, seaY - 30 * kk, W, 44 * kk);
}

function swellHeight(x, yBase, amp, waveLen, speed, phase) {
  return yBase
    + Math.sin((x / waveLen) + t * speed + phase) * amp
    + Math.sin((x / (waveLen * 0.47)) - t * speed * 0.63 + phase * 1.7) * amp * 0.34
    + Math.sin((x / (waveLen * 0.21)) + t * speed * 1.2 + phase * 0.6) * amp * 0.12;
}

function drawSwell(yBase, amp, waveLen, speed, phase, topColor, bottomColor, alpha, stroke, fAlpha) {
  const step = Math.max(10, W / 72);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-24, H + 2);
  for (let x = -24; x <= W + 24; x += step) ctx.lineTo(x, swellHeight(x, yBase, amp, waveLen, speed, phase));
  ctx.lineTo(W + 24, H + 2);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, yBase - amp * 1.5, 0, H);
  g.addColorStop(0, topColor);
  g.addColorStop(0.45, bottomColor);
  g.addColorStop(1, '#01060d');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fill();
  ctx.globalAlpha = 1;
  // crest line
  ctx.beginPath();
  for (let x = -24; x <= W + 24; x += step) {
    const y = swellHeight(x, yBase, amp, waveLen, speed, phase);
    if (x === -24) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(1, 1.35 * k);
  ctx.stroke();
  // foamy luminous crest dashes
  if (fAlpha > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(150,205,235,${fAlpha})`;
    for (let x = -10; x <= W + 20; x += step * 2.7) {
      const wave = Math.sin((x / waveLen) + t * speed + phase);
      if (wave > 0.55) {
        const y = swellHeight(x, yBase, amp, waveLen, speed, phase);
        const len = (waveLen * 0.045) * (wave - 0.4) * 3.2;
        ctx.beginPath();
        ctx.ellipse(x, y + 1.2 * k, len, Math.max(1.2, 1.5 * k), -0.08, 0, TAU);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawSeaBase() {
  const g = ctx.createLinearGradient(0, seaY, 0, H);
  g.addColorStop(0, '#1a3d58');
  g.addColorStop(0.12, '#0f2c46');
  g.addColorStop(0.42, '#082035');
  g.addColorStop(0.78, '#041321');
  g.addColorStop(1, '#010810');
  ctx.fillStyle = g;
  ctx.fillRect(0, seaY, W, H - seaY);
  // horizon glow line
  const line = ctx.createLinearGradient(0, 0, W, 0);
  line.addColorStop(0, 'rgba(120,170,205,0)');
  line.addColorStop(0.5, 'rgba(165,210,235,.36)');
  line.addColorStop(1, 'rgba(120,170,205,.05)');
  ctx.fillStyle = line;
  ctx.fillRect(0, seaY - 1, W, 2);

  // Moon path on water
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const shimmer = 0.82 + 0.18 * Math.sin(t * 1.7);
  for (let i = 0; i < 26; i++) {
    const p = i / 25;
    const y = seaY + 4 * k + Math.pow(p, 1.28) * (H - seaY) * 0.92;
    const halfW = moonR * (0.85 + p * 2.9) * (0.78 + 0.22 * Math.sin(t * 1.15 + i * 1.9));
    const x = moonX + Math.sin(t * 0.62 + i * 1.7) * moonR * 0.55 * (0.3 + p);
    const a = (1 - p * 0.74) * 0.24 * shimmer * (0.68 + 0.32 * Math.sin(i * 2.1 + t * 1.3) ** 2);
    ctx.fillStyle = `rgba(188,225,255,${a})`;
    ctx.beginPath();
    ctx.ellipse(x, y, halfW * (0.62 + 0.38 * Math.sin(i * 1.31 + t * 0.35) ** 2), Math.max(1.2, (2.2 + p * 5.2) * k * 0.62), 0, 0, TAU);
    ctx.fill();
  }
  // soft vertical reflection glow
  const rg = ctx.createRadialGradient(moonX, seaY + 24 * k, 4, moonX, seaY + 24 * k, Math.max(W * 0.16, 150));
  rg.addColorStop(0, 'rgba(140,190,235,.16)');
  rg.addColorStop(0.45, 'rgba(90,140,190,.06)');
  rg.addColorStop(1, 'rgba(50,90,140,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(moonX - W * 0.2, seaY, W * 0.4, H - seaY);
  ctx.restore();

  drawSwell(seaY + 9 * k, 4.5 * k, W * 0.31, 0.95, 0.4, 'rgba(20,58,86,.88)', 'rgba(11,37,58,.92)', 0.86, 'rgba(128,192,225,.2)', 0.1);
  drawSwell(seaY + 31 * k, 6.5 * k, W * 0.235, 1.3, 2.2, 'rgba(14,46,72,.9)', 'rgba(7,26,44,.94)', 0.9, 'rgba(115,180,215,.2)', 0.12);
  drawSwell(seaY + 66 * k, 8.5 * k, W * 0.19, 1.62, 4.1, 'rgba(9,34,56,.94)', 'rgba(4,17,31,.97)', 0.95, 'rgba(95,160,200,.17)', 0.1);
  drawSwell(seaY + 112 * k, 10 * k, W * 0.24, 1.95, 1.3, 'rgba(6,24,42,.97)', 'rgba(2,10,20,1)', 1, 'rgba(80,140,180,.12)', 0.07);

  // drifting glitter flecks
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const f of seaFlecks) {
    const span = 1.1;
    const fx = (((f.x + t * f.speed * 0.006) % span) + span) % span - 0.05;
    const x = fx * W;
    const y = seaY + 22 * k + f.y * (H - seaY - 32 * k);
    const a = f.alpha * (0.5 + 0.5 * Math.sin(t * 1.2 + f.phase));
    ctx.strokeStyle = `rgba(160,210,240,${a})`;
    ctx.lineWidth = Math.max(1, 1.5 * k);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + f.len * 0.5, y - 2.5 * k, x + f.len, y);
    ctx.stroke();
  }
  ctx.restore();
}

// Drawn AFTER the ship and boss to tuck their roots below the waterline.
function drawForegroundSea() {
  drawSwell(seaY + 6 * k, 7 * k, W * 0.205, 1.45, 0.9, 'rgba(10,39,62,.95)', 'rgba(3,15,28,.99)', 1, 'rgba(130,195,230,.22)', 0.14);
  drawSwell(seaY + 24 * k, 9 * k, W * 0.27, 1.8, 3.4, 'rgba(5,25,44,.98)', 'rgba(1,8,17,1)', 1, 'rgba(110,175,210,.14)', 0.08);
}

function drawRain(intensity) {
  if (intensity <= 0) return;
  const count = Math.floor(rainDrops.length * clamp(intensity, 0, 1));
  ctx.save();
  ctx.strokeStyle = 'rgba(170,210,240,.32)';
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const d = rainDrops[i];
    const x = ((d.x + t * 0.035 * d.speed) % 1.08 - 0.04) * W;
    const y = ((d.y + t * 0.34 * d.speed) % 1.05) * H;
    const len = d.len * (0.7 + k * 0.45);
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.22, y + len);
  }
  ctx.stroke();
  ctx.restore();
}

/* =====================================================================
   SHIP, CREW & HERO ART
   ===================================================================== */
function rrect(x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
function glow(x, y, r, rgb = '255,210,140', a = 0.4, comp = 'lighter') {
  ctx.save();
  ctx.globalCompositeOperation = comp;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.38, `rgba(${rgb},${a * 0.42})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.restore();
}
function softEllipse(x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); ctx.fill();
}

function hullPath() {
  ctx.beginPath();
  ctx.moveTo(-300, -2);
  ctx.lineTo(304, -2);
  ctx.bezierCurveTo(324, 20, 326, 43, 298, 57);
  ctx.lineTo(240, 70);
  ctx.bezierCurveTo(140, 84, -160, 84, -246, 70);
  ctx.bezierCurveTo(-282, 58, -300, 34, -300, -2);
  ctx.closePath();
}

function drawShip() {
  const s = shipScale;
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.rot);
  ctx.scale(s, s);
  const sway = Math.sin(t * 1.1) * 1.5;

  /* --- Bowsprit & rigging behind sails --- */
  ctx.strokeStyle = 'rgba(200,220,235,.2)'; ctx.lineWidth = 1.25; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(444, -68); ctx.lineTo(322, -8);
  ctx.moveTo(432, -64); ctx.lineTo(306, 12);
  ctx.moveTo(344, -30); ctx.lineTo(302, -6);
  ctx.stroke();
  ctx.strokeStyle = '#4a2b17'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(356, -4); ctx.lineTo(446, -66); ctx.stroke();
  ctx.strokeStyle = 'rgba(190,130,80,.55)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(356, -6); ctx.lineTo(444, -67); ctx.stroke();

  /* --- Mizzen mast & small rear sail --- */
  ctx.save();
  ctx.translate(-206, 0);
  const mzGrad = ctx.createLinearGradient(-6, 0, 6, 0);
  mzGrad.addColorStop(0, '#1a0f0c'); mzGrad.addColorStop(0.5, '#5b3822'); mzGrad.addColorStop(1, '#8a5834');
  ctx.fillStyle = mzGrad;
  ctx.beginPath(); ctx.moveTo(-4.5, -2); ctx.lineTo(-3, -254); ctx.lineTo(2.2, -254); ctx.lineTo(5, -2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(15,32,48,.9)';
  ctx.beginPath();
  ctx.moveTo(-3, -242); ctx.quadraticCurveTo(-42, -226, -76, -164);
  ctx.quadraticCurveTo(-54, -132, -18, -120);
  ctx.lineTo(-10, -134); ctx.lineTo(-3, -112); ctx.closePath();
  const mzSailGrad = ctx.createLinearGradient(0, -240, 0, -110);
  mzSailGrad.addColorStop(0, 'rgba(86,112,130,.88)');
  mzSailGrad.addColorStop(1, 'rgba(24,44,62,.9)');
  ctx.fillStyle = mzSailGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(170,200,215,.24)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(7,16,28,.28)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-4, -232); ctx.quadraticCurveTo(-34, -196, -58, -156); ctx.stroke();
  ctx.fillStyle = '#c9a05d'; ctx.beginPath(); ctx.arc(-3, -256, 3.4, 0, TAU); ctx.fill();
  ctx.restore();

  /* --- Main mast --- */
  const mastGrad = ctx.createLinearGradient(-34, 0, -14, 0);
  mastGrad.addColorStop(0, '#170d0a'); mastGrad.addColorStop(0.45, '#5b3720'); mastGrad.addColorStop(0.8, '#925e38'); mastGrad.addColorStop(1, '#4b2c19');
  ctx.fillStyle = mastGrad;
  ctx.beginPath(); ctx.moveTo(-31, -2); ctx.lineTo(-29, -326); ctx.lineTo(-19, -326); ctx.lineTo(-15, -2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,210,150,.12)';
  ctx.fillRect(-23, -318, 2.2, 310);

  /* --- Flag pennant --- */
  const flagWave = Math.sin(t * 3.2) * 5, flagWave2 = Math.sin(t * 3.2 - 0.8) * 6;
  ctx.fillStyle = '#8f2334';
  ctx.beginPath();
  ctx.moveTo(-22, -322);
  ctx.bezierCurveTo(10, -326 + flagWave, 46, -336 + flagWave2, 84, -316 + flagWave);
  ctx.lineTo(64, -305 + flagWave * 0.7);
  ctx.bezierCurveTo(36, -318 + flagWave2, 6, -309 - flagWave, -22, -309);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,115,105,.35)';
  ctx.beginPath();
  ctx.moveTo(-22, -322); ctx.bezierCurveTo(10, -326 + flagWave, 46, -336 + flagWave2, 84, -316 + flagWave);
  ctx.lineTo(78, -312 + flagWave); ctx.bezierCurveTo(42, -330 + flagWave2, 10, -320 + flagWave, -22, -316); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d9a75d'; ctx.beginPath(); ctx.arc(-24, -326, 4, 0, TAU); ctx.fill();

  /* --- Crow's nest --- */
  ctx.fillStyle = '#2f1a10';
  ctx.beginPath(); ctx.moveTo(-60, -286); ctx.lineTo(-54, -264); ctx.lineTo(6, -264); ctx.lineTo(12, -286); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6e4427';
  ctx.fillRect(-62, -290, 76, 6);
  ctx.fillStyle = 'rgba(255,196,120,.2)';
  ctx.fillRect(-60, -288, 72, 1.8);
  ctx.strokeStyle = 'rgba(15,8,6,.55)'; ctx.lineWidth = 1.5;
  for (let x = -52; x < 4; x += 11) { ctx.beginPath(); ctx.moveTo(x, -283); ctx.lineTo(x + 2, -266); ctx.stroke(); }

  /* --- Jib sail in front of mast --- */
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-10, -266);
  ctx.quadraticCurveTo(150, -200, 424, -68);
  ctx.lineTo(334, -26);
  ctx.quadraticCurveTo(214, -86, 104, -148);
  ctx.lineTo(128, -162); ctx.lineTo(70, -190); ctx.closePath();
  const jg = ctx.createLinearGradient(0, -250, 300, -40);
  jg.addColorStop(0, 'rgba(120,150,170,.4)');
  jg.addColorStop(0.5, 'rgba(60,90,113,.38)');
  jg.addColorStop(1, 'rgba(26,48,68,.46)');
  ctx.fillStyle = jg; ctx.fill();
  ctx.strokeStyle = 'rgba(185,215,230,.32)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(8,18,30,.25)'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(6, -248); ctx.quadraticCurveTo(150, -176, 330, -64);
  ctx.moveTo(40, -224); ctx.quadraticCurveTo(170, -150, 300, -62);
  ctx.stroke();
  ctx.restore();

  /* --- Main yard & sail --- */
  const yardRot = -0.035;
  ctx.save();
  ctx.translate(-20, -236); ctx.rotate(yardRot);
  ctx.fillStyle = '#2a170e'; ctx.fillRect(-142, -4, 272, 8);
  ctx.fillStyle = '#7b4c2b'; ctx.fillRect(-142, -4, 272, 2.5);
  ctx.fillStyle = '#c8985c'; ctx.beginPath(); ctx.arc(-143, 0, 5.5, 0, TAU); ctx.arc(131, 0, 5.5, 0, TAU); ctx.fill();
  ctx.restore();

  const billow = Math.sin(t * 1.35) * 3.5;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-150, -230);
  ctx.quadraticCurveTo(-158, -178, -138, -124);
  ctx.lineTo(-112, -138); ctx.lineTo(-98, -104); ctx.lineTo(-73, -128);
  ctx.lineTo(-48, -108); ctx.lineTo(-34, -125);
  ctx.quadraticCurveTo(46 + billow, -104, 126 + billow, -130);
  ctx.bezierCurveTo(152 + billow, -165, 142 + billow, -206, 118, -232);
  ctx.closePath();
  const sg = ctx.createLinearGradient(-120, -236, 110, -104);
  sg.addColorStop(0, 'rgba(178,199,205,.95)');
  sg.addColorStop(0.32, 'rgba(112,139,155,.95)');
  sg.addColorStop(0.7, 'rgba(62,88,108,.96)');
  sg.addColorStop(1, 'rgba(33,56,76,.97)');
  ctx.fillStyle = sg; ctx.fill();
  ctx.strokeStyle = 'rgba(210,230,240,.38)'; ctx.lineWidth = 1.7; ctx.stroke();
  // cloth folds
  ctx.strokeStyle = 'rgba(10,23,36,.32)'; ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-106, -224); ctx.quadraticCurveTo(-112, -170, -84, -120);
  ctx.moveTo(-36, -228); ctx.quadraticCurveTo(-46, -170, -22, -112);
  ctx.moveTo(38, -228); ctx.quadraticCurveTo(44 + billow, -176, 58 + billow, -121);
  ctx.moveTo(98, -227); ctx.quadraticCurveTo(118 + billow, -180, 108 + billow, -132);
  ctx.stroke();
  // sewn patch
  ctx.save(); ctx.translate(-108, -162); ctx.rotate(-0.16);
  ctx.fillStyle = 'rgba(195,208,210,.28)'; rrect(0, 0, 25, 21, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(235,240,230,.35)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); rrect(0, 0, 25, 21, 3); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  // ragged hole with stars
  ctx.fillStyle = 'rgba(4,12,24,.88)';
  ctx.beginPath(); ctx.moveTo(64, -154); ctx.lineTo(82, -164); ctx.lineTo(94, -150); ctx.lineTo(83, -139); ctx.lineTo(68, -143); ctx.closePath(); ctx.fill();
  // golden nautical eye emblem
  const ex = -16, ey = -178;
  ctx.strokeStyle = 'rgba(248,213,150,.78)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(ex, ey, 23, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(ex, ey, 29, -0.55, 0.55); ctx.stroke(); ctx.beginPath(); ctx.arc(ex, ey, 29, Math.PI - 0.55, Math.PI + 0.55); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ex - 20, ey); ctx.quadraticCurveTo(ex, ey - 13, ex + 20, ey); ctx.quadraticCurveTo(ex, ey + 13, ex - 20, ey); ctx.stroke();
  ctx.fillStyle = 'rgba(248,213,150,.86)'; ctx.beginPath(); ctx.ellipse(ex, ey, 4.6, 8, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(36,38,42,.96)'; ctx.beginPath(); ctx.ellipse(ex, ey, 1.9, 6, 0, 0, TAU); ctx.fill();
  ctx.restore();

  /* --- Standing & running rigging --- */
  ctx.strokeStyle = 'rgba(198,218,232,.22)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, -318); ctx.lineTo(444, -68);
  ctx.moveTo(-26, -308); ctx.lineTo(-302, -56);
  ctx.moveTo(-28, -248); ctx.lineTo(-148, -4);
  ctx.moveTo(-17, -244); ctx.lineTo(136, -4);
  ctx.stroke();
  // rope ladder to crow's nest
  ctx.strokeStyle = 'rgba(205,188,150,.25)'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-52, -268); ctx.lineTo(-58, -8);
  ctx.moveTo(-36, -267); ctx.lineTo(-42, -8);
  for (let y = -256; y < -14; y += 20) {
    const p = (y + 256) / 242;
    ctx.moveTo(lerp(-52, -58, p), y); ctx.lineTo(lerp(-36, -42, p), y);
  }
  ctx.stroke();

  /* --- Hull --- */
  hullPath();
  const hg = ctx.createLinearGradient(0, -8, 0, 86);
  hg.addColorStop(0, '#7c4a2a'); hg.addColorStop(0.16, '#5a341d'); hg.addColorStop(0.44, '#372013');
  hg.addColorStop(0.78, '#1c110d'); hg.addColorStop(1, '#0b0708');
  ctx.fillStyle = hg; ctx.fill();
  ctx.save();
  hullPath(); ctx.clip();
  // planking
  ctx.strokeStyle = 'rgba(8,4,3,.36)'; ctx.lineWidth = 1.6;
  for (let y = 9; y < 80; y += 12) {
    ctx.beginPath(); ctx.moveTo(-310, y); ctx.quadraticCurveTo(20, y + 9, 335, y - 3); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(8,4,3,.22)'; ctx.lineWidth = 1.2;
  for (let x = -270; x < 320; x += 56) {
    const off = ((x + 600) % 112 < 56) ? 0 : 9;
    ctx.beginPath(); ctx.moveTo(x + off * 0.4, 2); ctx.lineTo(x - 2 + off * 0.2, 80); ctx.stroke();
  }
  // warm top reflection
  const rimG = ctx.createLinearGradient(0, 0, 0, 22);
  rimG.addColorStop(0, 'rgba(255,197,128,.24)'); rimG.addColorStop(1, 'rgba(255,180,100,0)');
  ctx.fillStyle = rimG; ctx.fillRect(-310, -2, 650, 25);
  // deep underside occlusion
  const botG = ctx.createLinearGradient(0, 42, 0, 84);
  botG.addColorStop(0, 'rgba(2,7,12,0)'); botG.addColorStop(1, 'rgba(1,5,10,.7)');
  ctx.fillStyle = botG; ctx.fillRect(-310, 40, 650, 48);
  if (ship.hit > 0) {
    ctx.fillStyle = `rgba(255,105,75,${0.32 * ship.hit})`;
    ctx.fillRect(-320, -10, 680, 110);
  }
  ctx.restore();
  // gilded gunwale
  ctx.strokeStyle = '#8f6238'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-298, -1.5); ctx.lineTo(303, -1.5); ctx.stroke();
  ctx.strokeStyle = '#f0c17e'; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(-296, -3); ctx.lineTo(302, -3); ctx.stroke();
  ctx.globalAlpha = 0.55; ctx.strokeStyle = '#5b3a22'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-294, 4.5); ctx.lineTo(304, 4.5); ctx.stroke(); ctx.globalAlpha = 1;

  /* --- Portholes --- */
  const ports = [[-86, 31], [-12, 33], [62, 33], [136, 32], [202, 29]];
  for (const [px, py] of ports) {
    ctx.save();
    ctx.strokeStyle = '#1a0f0b'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.arc(px, py, 11, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#7a5332'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(px, py, 13.4, 0, TAU); ctx.stroke();
    const pg = ctx.createRadialGradient(px - 2.5, py - 3, 1, px, py, 10);
    pg.addColorStop(0, '#fff3c4'); pg.addColorStop(0.45, '#ffc66e'); pg.addColorStop(1, '#b35423');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, 9.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(30,15,9,.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px - 9, py); ctx.lineTo(px + 9, py); ctx.moveTo(px, py - 9); ctx.lineTo(px, py + 9); ctx.stroke();
    ctx.restore();
  }

  /* --- Stern castle --- */
  ctx.beginPath();
  ctx.moveTo(-300, -1);
  ctx.lineTo(-306, -58);
  ctx.quadraticCurveTo(-291, -79, -252, -77);
  ctx.lineTo(-230, -68);
  ctx.lineTo(-227, -30);
  ctx.lineTo(-241, -15);
  ctx.lineTo(-235, -1);
  ctx.closePath();
  const cg = ctx.createLinearGradient(-310, -70, -230, 0);
  cg.addColorStop(0, '#1a0e0b'); cg.addColorStop(0.4, '#4b2a19'); cg.addColorStop(0.74, '#6c4125'); cg.addColorStop(1, '#321c12');
  ctx.fillStyle = cg; ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,130,.32)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-305, -58); ctx.quadraticCurveTo(-291, -78, -252, -76); ctx.lineTo(-231, -68); ctx.stroke();
  ctx.strokeStyle = '#9a6a3e'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-303, -57); ctx.lineTo(-300, -3); ctx.stroke();
  // cabin windows
  for (const wx of [-288, -266]) {
    ctx.save();
    rrect(wx, -57, 13, 19, 3);
    const wg = ctx.createLinearGradient(0, -57, 0, -38);
    wg.addColorStop(0, '#ffeab8'); wg.addColorStop(1, '#f29d4b'); ctx.fillStyle = wg; ctx.fill();
    ctx.strokeStyle = '#25140c'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wx + 6.5, -57); ctx.lineTo(wx + 6.5, -38); ctx.stroke();
    ctx.restore();
  }
  // stern lantern bracket
  ctx.strokeStyle = '#28160d'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-303, -66); ctx.lineTo(-318, -74); ctx.lineTo(-318, -84); ctx.stroke();
  ctx.fillStyle = '#1c100b'; rrect(-326, -86, 16, 20, 4); ctx.fill();
  const slg = ctx.createLinearGradient(0, -83, 0, -69); slg.addColorStop(0, '#fff0bc'); slg.addColorStop(1, '#f0903f');
  ctx.fillStyle = slg; rrect(-323, -83, 10, 14, 2); ctx.fill();
  ctx.fillStyle = '#1c100b'; ctx.fillRect(-328, -90, 20, 4);

  /* --- Rail (back) --- */
  ctx.strokeStyle = '#56331d'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-230, -15); ctx.lineTo(294, -15); ctx.stroke();
  ctx.strokeStyle = 'rgba(240,190,125,.5)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-230, -16.5); ctx.lineTo(294, -16.5); ctx.stroke();
  ctx.fillStyle = '#3a2113';
  for (let x = -222; x <= 292; x += 36) ctx.fillRect(x - 2, -15, 4, 15);

  /* --- Deck props --- */
  // barrel & crate at the stern
  ctx.save();
  ctx.translate(-214, -1);
  const barrelG = ctx.createLinearGradient(-13, 0, 13, 0);
  barrelG.addColorStop(0, '#1c110b'); barrelG.addColorStop(0.5, '#5c381f'); barrelG.addColorStop(1, '#2a180e');
  ctx.fillStyle = barrelG; rrect(-12, -31, 24, 31, 6); ctx.fill();
  ctx.strokeStyle = '#8f693e'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-11.5, -24); ctx.quadraticCurveTo(0, -21, 11.5, -24); ctx.moveTo(-11.5, -10); ctx.quadraticCurveTo(0, -7, 11.5, -10); ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(-176, -1); ctx.rotate(-0.05);
  ctx.fillStyle = '#4b2d18'; rrect(-17, -27, 34, 27, 2); ctx.fill();
  ctx.strokeStyle = '#8d6238'; ctx.lineWidth = 2; ctx.strokeRect(-14, -24, 28, 21);
  ctx.beginPath(); ctx.moveTo(-14, -13.5); ctx.lineTo(14, -13.5); ctx.moveTo(0, -24); ctx.lineTo(0, -3); ctx.stroke();
  ctx.fillStyle = '#3b2212'; rrect(-12, -43, 24, 17, 2); ctx.fill();
  ctx.strokeStyle = '#8d6238'; ctx.lineWidth = 1.6; ctx.strokeRect(-9, -40, 18, 11);
  ctx.restore();
  // coiled rope & bucket near the bow
  ctx.strokeStyle = '#9b7a4d'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(232, -6, 16, 6, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#c6a16b'; ctx.lineWidth = 2.3;
  ctx.beginPath(); ctx.ellipse(232, -9, 11, 4.5, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#402616'; rrect(254, -23, 17, 21, 3); ctx.fill();
  ctx.fillStyle = '#7f5732'; ctx.fillRect(253, -24, 19, 4);

  /* --- Deck edge highlight --- */
  ctx.strokeStyle = 'rgba(255,210,150,.34)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-228, -0.5); ctx.lineTo(296, -0.5); ctx.stroke();

  /* --- Bow lantern pole --- */
  ctx.strokeStyle = '#2a170e'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(280, -2); ctx.lineTo(280, -94); ctx.quadraticCurveTo(280, -102, 293, -102); ctx.stroke();
  ctx.fillStyle = '#21130d'; rrect(283, -99, 17, 22, 4); ctx.fill();
  ctx.fillStyle = '#1a0e09'; ctx.fillRect(279, -103, 25, 4);
  ctx.fillStyle = 'rgba(255,190,95,.25)'; rrect(286, -95, 11, 14, 2); ctx.fill();
  ctx.fillStyle = '#ffdf9f'; rrect(288, -95, 7, 14, 2); ctx.fill();

  /* --- Figurehead --- */
  ctx.save();
  ctx.strokeStyle = '#b3864d'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(304, -2); ctx.quadraticCurveTo(334, -8, 344, -32); ctx.quadraticCurveTo(348, -44, 337, -49); ctx.stroke();
  ctx.strokeStyle = '#e3ba7a'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(306, -4); ctx.quadraticCurveTo(331, -10, 340, -31); ctx.stroke();
  ctx.fillStyle = '#c79b5d';
  ctx.beginPath(); ctx.moveTo(337, -50); ctx.lineTo(329, -60); ctx.lineTo(332, -45); ctx.closePath(); ctx.fill();
  ctx.restore();

  /* --- Lantern glows --- */
  glow(290, -86, 74, '255,188,105', 0.4);
  glow(290, -86, 148, '255,160,80', 0.12);
  glow(-318, -77, 58, '255,180,95', 0.38);
  glow(-276, -47, 60, '255,170,85', 0.16);
  glow(-18, -282, 30, '255,196,120', 0.12);
  // warm reflection pools on deck
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  softEllipse(268, -1, 56, 8, 'rgba(255,170,95,.16)');
  softEllipse(-262, -1, 40, 7, 'rgba(255,165,90,.14)');
  ctx.restore();

  ctx.restore();
}

/* ---------- NPC crew ---------- */
const crewSlots = [
  { lx: -154, coat: '#27493f', coatDark: '#142a26', scarf: '#d9a253', skin: '#d7a47c', hat: 'bandana', phase: 0.4, hunch: 0.9 },
  { lx: -75, coat: '#3a3758', coatDark: '#1e1c33', scarf: '#b84a55', skin: '#c9956c', hat: 'cap', phase: 2.1, hunch: 1.0 }
];

function paintCrewFigure(opt, i) {
  const breathe = Math.sin(t * 1.7 + opt.phase) * 1.1;
  const cheer = (boss.state === 'dying' || (state === 'ending' && ending && ending.win));
  const raise = cheer ? 0.75 + Math.sin(t * 11 + i * 2) * 0.28 : 0;
  const sway = Math.sin(t * 1.2 + i) * 0.03;
  ctx.save();
  ctx.rotate(sway);
  // legs
  ctx.strokeStyle = '#131d2b'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-5, -30); ctx.lineTo(-7, -13); ctx.lineTo(-9, 0); ctx.moveTo(5, -30); ctx.lineTo(8, -14); ctx.lineTo(10, 0); ctx.stroke();
  ctx.strokeStyle = '#2e1c12'; ctx.lineWidth = 7.5;
  ctx.beginPath(); ctx.moveTo(-10, -2.5); ctx.lineTo(-2, -2); ctx.moveTo(8, -2.5); ctx.lineTo(16, -2); ctx.stroke();
  // back arm
  ctx.strokeStyle = opt.coatDark; ctx.lineWidth = 7.5;
  ctx.beginPath(); ctx.moveTo(-9, -58 + breathe); ctx.lineTo(-17, -44); ctx.lineTo(-14, -31); ctx.stroke();
  // coat
  ctx.beginPath();
  ctx.moveTo(-14, -68 + breathe);
  ctx.quadraticCurveTo(-20, -52, -15, -28);
  ctx.lineTo(-2, -34); ctx.lineTo(11, -28);
  ctx.quadraticCurveTo(19, -48, 13, -68 + breathe);
  ctx.quadraticCurveTo(0, -75 + breathe, -14, -68 + breathe);
  ctx.closePath();
  const cg = ctx.createLinearGradient(-16, -70, 16, -28);
  cg.addColorStop(0, opt.coatDark); cg.addColorStop(0.55, opt.coat); cg.addColorStop(1, 'rgba(140,180,190,.45)');
  ctx.fillStyle = cg; ctx.fill();
  ctx.strokeStyle = 'rgba(190,225,240,.22)'; ctx.lineWidth = 1.2; ctx.stroke();
  // scarf
  ctx.strokeStyle = opt.scarf; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-11, -69 + breathe); ctx.quadraticCurveTo(0, -64 + breathe, 11, -68 + breathe); ctx.stroke();
  // head
  const hx = 2, hy = -85 + breathe;
  ctx.fillStyle = '#1a1310'; ctx.beginPath(); ctx.arc(hx - 2, hy, 11.2, 0, TAU); ctx.fill();
  const fg = ctx.createRadialGradient(hx + 4, hy - 4, 1, hx + 2, hy, 12);
  fg.addColorStop(0, opt.skin); fg.addColorStop(1, 'rgba(120,80,60,.95)');
  ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(hx + 2, hy, 10.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#20130e'; ctx.beginPath(); ctx.arc(hx + 7.4, hy - 1, 1.35, 0, TAU); ctx.fill();
  if (opt.hat === 'bandana') {
    ctx.fillStyle = opt.scarf;
    ctx.beginPath(); ctx.arc(hx + 1, hy - 2, 11.3, Math.PI * 1.02, Math.PI * 2.02); ctx.quadraticCurveTo(hx + 6, hy - 7, hx - 10, hy - 1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = opt.scarf; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(hx - 9, hy - 6); ctx.quadraticCurveTo(hx - 20, hy - 4 + Math.sin(t * 4 + i) * 2, hx - 24, hy + 3); ctx.stroke();
  } else {
    ctx.fillStyle = opt.coatDark;
    ctx.beginPath(); ctx.ellipse(hx + 1, hy - 7.5, 15, 6.2, -0.06, Math.PI, TAU); ctx.closePath(); ctx.fill();
    ctx.fillRect(hx - 13, hy - 9.5, 30, 4);
    ctx.fillStyle = '#e2b36e'; ctx.beginPath(); ctx.arc(hx + 5, hy - 9, 2.4, 0, TAU); ctx.fill();
  }
  // front arm (raises to cheer)
  ctx.strokeStyle = opt.coat; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(9, -59 + breathe);
  ctx.lineTo(19, -46 - raise * 8);
  ctx.lineTo(27, -53 - raise * 26);
  ctx.stroke();
  ctx.fillStyle = opt.skin; ctx.beginPath(); ctx.arc(27, -54 - raise * 26, 3.8, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawCrew() {
  if (crew <= 1) return;
  const charLocal = k / shipScale;
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.rot);
  ctx.scale(shipScale, shipScale);
  for (let i = 0; i < Math.min(crew - 1, crewSlots.length); i++) {
    const slot = crewSlots[i];
    ctx.save();
    ctx.translate(slot.lx, 0);
    ctx.scale(charLocal, charLocal);
    ctx.globalAlpha = 0.92;
    paintCrewFigure(slot, i);
    ctx.restore();
  }
  ctx.restore();
}

/* ---------- Hero ---------- */
function playerSwordAngle() {
  if (player.swing >= 0) {
    const p = clamp(player.swing * 1.1, 0, 1);
    return lerp(-1.95, 0.72, easeOutCubic(p));
  }
  if (player.h > 2) return 0.55 + Math.sin(t * 6) * 0.03;
  return 0.96 + Math.sin(t * 2.1) * 0.045;
}

function drawHero() {
  const px = playerWorldX();
  const footY = playerFootY();
  const inv = player.invuln > 0 && state === 'playing' && !(ending && ending.win);
  if (inv && player.hurt <= 0 && Math.floor(t * 22) % 2 === 0) return;

  // Shadow on the deck
  const deckY = deckYAtWorld(px);
  const lift = player.h / k;
  ctx.save();
  ctx.translate(px, deckY);
  ctx.scale(k, k);
  const shA = 0.36 * clamp(1 - lift / 200, 0.22, 1);
  ctx.fillStyle = `rgba(0,0,0,${shA})`;
  ctx.beginPath(); ctx.ellipse(0, 0, 27 * clamp(1 - lift / 330, 0.52, 1), 6.2, 0, 0, TAU); ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(px, footY);
  ctx.scale(k, k);

  const grounded = player.h <= 1.2;
  const moving = player.moving && grounded;
  const run = player.walkT;
  const air = !grounded;
  const breathe = Math.sin(t * 2.2) * 1.1;
  const legSwing = moving ? Math.sin(run) : 0;
  const bob = grounded ? (moving ? -Math.abs(Math.sin(run)) * 2.2 : Math.sin(t * 2.2) * 0.7) : 0;
  const hurtTilt = player.hurt > 0 ? -0.08 * Math.sin((player.hurt / 0.3) * Math.PI) : 0;

  ctx.rotate(hurtTilt + (moving ? 0.045 : 0));

  /* --- Coat tail behind --- */
  const tailWave = Math.sin(t * 3.4 + run * 0.5) * 3.2 + (air ? 8 : 0) + (moving ? 6 : 0);
  ctx.beginPath();
  ctx.moveTo(-9, -43 + bob);
  ctx.quadraticCurveTo(-24 - tailWave * 0.4, -30 + bob, -31 - tailWave, -10 + bob + (air ? -4 : 0));
  ctx.lineTo(-20 - tailWave * 0.6, -5 + bob);
  ctx.lineTo(-12 - tailWave * 0.3, -17 + bob);
  ctx.lineTo(-2, -31 + bob);
  ctx.closePath();
  ctx.fillStyle = '#0c2033'; ctx.fill();
  ctx.strokeStyle = 'rgba(86,140,175,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  // crimson inner lining
  ctx.beginPath();
  ctx.moveTo(-12, -36 + bob); ctx.quadraticCurveTo(-22 - tailWave * 0.3, -24 + bob, -29 - tailWave, -12 + bob);
  ctx.lineTo(-22 - tailWave * 0.6, -8 + bob); ctx.closePath();
  ctx.fillStyle = 'rgba(190,50,70,.75)'; ctx.fill();

  /* --- Legs --- */
  function leg(hipX, angle, bend, pants, boot, far) {
    const hipY = -33 + bob;
    const kx = hipX + Math.sin(angle) * 15, ky = hipY + Math.cos(angle) * 15;
    const fx = kx + Math.sin(angle - bend) * 16, fy = ky + Math.cos(angle - bend) * 16;
    ctx.strokeStyle = pants; ctx.lineWidth = far ? 8.5 : 9.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    if (!far) {
      ctx.strokeStyle = 'rgba(110,160,195,.2)'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(hipX + 3, hipY + 2); ctx.lineTo(kx + 3, ky); ctx.stroke();
    }
    ctx.strokeStyle = boot; ctx.lineWidth = far ? 8 : 8.8;
    ctx.beginPath(); ctx.moveTo(fx - 2, fy); ctx.lineTo(fx + 8, fy + 0.5); ctx.stroke();
    ctx.fillStyle = '#c9995a'; ctx.beginPath(); ctx.arc(fx + 1.5, fy - 3.5, 1.6, 0, TAU); ctx.fill();
  }
  const backAng = air ? -0.38 : (-legSwing * 0.62 + 0.02);
  const frontAng = air ? 0.58 : (legSwing * 0.62 + 0.02);
  leg(-6, backAng, air ? 0.95 : 0.3 + Math.max(0, -legSwing) * 0.65, '#122033', '#1d100b', true);
  leg(5, frontAng, air ? 0.85 : 0.25 + Math.max(0, legSwing) * 0.65, '#1b2d44', '#321c12', false);

  /* --- Torso / coat --- */
  const bodyY = -36 + bob;
  ctx.beginPath();
  ctx.moveTo(-14, -67 + bob);
  ctx.quadraticCurveTo(-21, -55 + bob, -16, -39 + bob);
  ctx.lineTo(-20, -25 + bob);
  ctx.lineTo(-4, -31 + bob);
  ctx.lineTo(7, -24 + bob);
  ctx.lineTo(15, -35 + bob);
  ctx.quadraticCurveTo(21, -52 + bob, 15, -68 + bob);
  ctx.quadraticCurveTo(2, -76 + bob, -14, -67 + bob);
  ctx.closePath();
  const bg = ctx.createLinearGradient(-18, -72 + bob, 18, -28 + bob);
  bg.addColorStop(0, '#091a2c'); bg.addColorStop(0.48, '#163650'); bg.addColorStop(0.82, '#2b5d7a'); bg.addColorStop(1, '#3d7792');
  ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = 'rgba(190,225,245,.35)'; ctx.lineWidth = 1.3; ctx.stroke();
  // lapels & coat opening
  ctx.strokeStyle = '#d6a45d'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(4, -70 + bob); ctx.lineTo(12, -53 + bob); ctx.lineTo(6, -45 + bob); ctx.stroke();
  ctx.strokeStyle = 'rgba(225,240,250,.52)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(2, -65 + bob); ctx.lineTo(7, -57 + bob); ctx.lineTo(3, -48 + bob); ctx.stroke();
  // buttons
  ctx.fillStyle = '#f2c57c';
  for (const by of [-54, -45, -36]) { ctx.beginPath(); ctx.arc(10.5, by + bob, 1.8, 0, TAU); ctx.fill(); }
  // crimson sash + trailing ribbon
  ctx.strokeStyle = '#b62f45'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-14, -41 + bob); ctx.quadraticCurveTo(0, -36 + bob, 15, -41 + bob); ctx.stroke();
  ctx.strokeStyle = '#e55a65'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-12, -43 + bob); ctx.quadraticCurveTo(0, -38.5 + bob, 14, -43 + bob); ctx.stroke();
  const rib = Math.sin(t * 4.2 + run * 0.4) * 3.4;
  ctx.strokeStyle = '#a1273c'; ctx.lineWidth = 4.6;
  ctx.beginPath(); ctx.moveTo(-12, -40 + bob); ctx.quadraticCurveTo(-23, -37 + bob + rib, -33 - tailWave * 0.5, -25 + bob + rib); ctx.stroke();
  ctx.fillStyle = '#f0c17e'; ctx.beginPath(); ctx.arc(-13, -40 + bob, 3.2, 0, TAU); ctx.fill();

  /* --- Scarf --- */
  const scarfWave = Math.sin(t * 4.6 + run * 0.6) * 3.6 + (air ? 5 : 0) + (moving ? 3 : 0);
  ctx.strokeStyle = '#9d2639'; ctx.lineWidth = 6.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-11, -72 + bob); ctx.quadraticCurveTo(-25, -72 + bob + scarfWave, -39, -65 + bob + scarfWave * 1.4); ctx.stroke();
  ctx.strokeStyle = '#dc4e5c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-12, -74 + bob); ctx.quadraticCurveTo(-25, -74 + bob + scarfWave, -38, -67 + bob + scarfWave * 1.4); ctx.stroke();
  ctx.strokeStyle = '#b62f45'; ctx.lineWidth = 7.5;
  ctx.beginPath(); ctx.moveTo(-10, -72 + bob); ctx.quadraticCurveTo(1, -67 + bob, 11, -72 + bob); ctx.stroke();

  /* --- Head --- */
  const hx = 4, hy = -88 + bob;
  // hair / back of head
  ctx.fillStyle = '#1a120f'; ctx.beginPath(); ctx.arc(hx - 3.5, hy - 0.5, 12.4, 0, TAU); ctx.fill();
  // face
  const fg = ctx.createRadialGradient(hx + 5, hy - 4, 1, hx + 2, hy, 13);
  fg.addColorStop(0, '#f6d2ae'); fg.addColorStop(0.62, '#e2b086'); fg.addColorStop(1, '#b57d5a');
  ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(hx + 2.2, hy + 0.6, 11.2, 0, TAU); ctx.fill();
  // ear
  ctx.fillStyle = '#cf9872'; ctx.beginPath(); ctx.ellipse(hx - 6.5, hy + 1.2, 2.7, 3.8, 0, 0, TAU); ctx.fill();
  // sideburn / hair lock
  ctx.fillStyle = '#1a120f'; ctx.beginPath(); ctx.moveTo(hx - 8, hy - 5); ctx.quadraticCurveTo(hx - 6, hy + 1, hx - 8.5, hy + 6); ctx.lineTo(hx - 12, hy); ctx.closePath(); ctx.fill();
  // nose
  ctx.fillStyle = '#e9b68c'; ctx.beginPath(); ctx.moveTo(hx + 11.5, hy - 1); ctx.lineTo(hx + 16.5, hy + 3.4); ctx.lineTo(hx + 11, hy + 4.2); ctx.closePath(); ctx.fill();
  // eye + brow
  ctx.fillStyle = '#f7f7f2'; ctx.beginPath(); ctx.ellipse(hx + 8.6, hy - 0.8, 2.8, 1.9, -0.08, 0, TAU); ctx.fill();
  ctx.fillStyle = '#17222f'; ctx.beginPath(); ctx.arc(hx + 9.6, hy - 0.8, 1.45, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(hx + 10.2, hy - 1.4, 0.55, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx + 5.6, hy - 3.8); ctx.lineTo(hx + 12, hy - 3.1); ctx.stroke();
  // mouth (determined)
  ctx.strokeStyle = 'rgba(96,48,38,.8)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(hx + 8, hy + 6.4); ctx.lineTo(hx + 12, hy + 5.8); ctx.stroke();
  // jaw rim light
  ctx.strokeStyle = 'rgba(165,220,250,.32)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(hx + 2.2, hy + 0.6, 10.8, -0.55, 0.55); ctx.stroke();

  /* --- Tricorn hat --- */
  ctx.save();
  ctx.translate(hx + 1, hy - 8);
  // feather
  const fw = Math.sin(t * 2.6) * 2.4 + (moving ? 2 : 0);
  ctx.strokeStyle = '#a6273d'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-10, -4); ctx.quadraticCurveTo(-23, -17, -27 + fw, -27); ctx.stroke();
  ctx.strokeStyle = '#ef6b6f'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-10, -5); ctx.quadraticCurveTo(-22, -17, -26 + fw, -26); ctx.stroke();
  // brim
  ctx.beginPath();
  ctx.moveTo(-21, 2);
  ctx.quadraticCurveTo(-16, -5, -4, -5);
  ctx.quadraticCurveTo(9, -6, 25, 1);
  ctx.quadraticCurveTo(16, 4.5, 7, 3);
  ctx.quadraticCurveTo(-8, 6.5, -21, 2);
  ctx.closePath();
  ctx.fillStyle = '#0d1c2c'; ctx.fill();
  ctx.strokeStyle = '#d4a35c'; ctx.lineWidth = 1.4; ctx.stroke();
  // crown
  ctx.beginPath();
  ctx.moveTo(-12, -3);
  ctx.quadraticCurveTo(-12, -15, 0, -18);
  ctx.quadraticCurveTo(12, -16, 14, -3.5);
  ctx.quadraticCurveTo(1, -1, -12, -3);
  ctx.closePath();
  const hg2 = ctx.createLinearGradient(-12, -18, 14, -2);
  hg2.addColorStop(0, '#0c1b2b'); hg2.addColorStop(0.6, '#1d3b56'); hg2.addColorStop(1, '#355e79');
  ctx.fillStyle = hg2; ctx.fill();
  ctx.strokeStyle = '#d4a35c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-11, -4.5); ctx.quadraticCurveTo(1, -1.2, 13.5, -5); ctx.stroke();
  ctx.fillStyle = '#f1c57d'; rrect(2.5, -7, 5, 5, 1); ctx.fill();
  ctx.restore();

  /* --- Sword arm & cutlass --- */
  const shoulderX = 1, shoulderY = -64 + bob;
  const ang = playerSwordAngle();
  const handX = shoulderX + Math.cos(ang) * 22, handY = shoulderY + Math.sin(ang) * 22;
  const elbowX = shoulderX + Math.cos(ang - 0.35) * 11 + 2, elbowY = shoulderY + Math.sin(ang - 0.35) * 11 + 2;

  // blade behind hand details
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  const guardX = handX + dx * 6.5, guardY = handY + dy * 6.5;
  const bladeTipX = handX + dx * 60, bladeTipY = handY + dy * 60;
  const bladeCtrlX = handX + dx * 33 + nx * 9, bladeCtrlY = handY + dy * 33 + ny * 9;
  ctx.lineCap = 'round';
  // small glint trail at tip
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const tipGlow = 0.28 + 0.16 * Math.sin(t * 3.1);
  const tg = ctx.createRadialGradient(bladeTipX, bladeTipY, 0, bladeTipX, bladeTipY, 14);
  tg.addColorStop(0, `rgba(190,235,255,${tipGlow})`); tg.addColorStop(1, 'rgba(160,220,255,0)');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(bladeTipX, bladeTipY, 14, 0, TAU); ctx.fill();
  ctx.restore();
  // blade
  ctx.strokeStyle = 'rgba(8,22,36,.6)'; ctx.lineWidth = 6.6; ctx.beginPath(); ctx.moveTo(guardX, guardY); ctx.quadraticCurveTo(bladeCtrlX, bladeCtrlY, bladeTipX, bladeTipY); ctx.stroke();
  const bladeGrad = ctx.createLinearGradient(handX, handY, bladeTipX, bladeTipY);
  bladeGrad.addColorStop(0, '#c8d9e5'); bladeGrad.addColorStop(0.5, '#f6fbff'); bladeGrad.addColorStop(1, '#b7d5e8');
  ctx.strokeStyle = bladeGrad; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(guardX, guardY); ctx.quadraticCurveTo(bladeCtrlX, bladeCtrlY, bladeTipX, bladeTipY); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(guardX + nx * 1.2, guardY + ny * 1.2); ctx.quadraticCurveTo(bladeCtrlX + nx * 1.3, bladeCtrlY + ny * 1.3, bladeTipX, bladeTipY); ctx.stroke();
  // grip & guard
  ctx.strokeStyle = '#3b2415'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(handX - dx * 5, handY - dy * 5); ctx.lineTo(guardX - dx * 1, guardY - dy * 1); ctx.stroke();
  ctx.strokeStyle = '#e7b86e'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(guardX - nx * 9, guardY - ny * 9); ctx.quadraticCurveTo(guardX + dx * 3, guardY + dy * 3, guardX + nx * 8, guardY + ny * 8); ctx.stroke();
  ctx.fillStyle = '#ffe3a8'; ctx.beginPath(); ctx.arc(guardX - nx * 9, guardY - ny * 9, 2.4, 0, TAU); ctx.fill();
  // sword arm
  ctx.strokeStyle = '#132d44'; ctx.lineWidth = 8.5; ctx.beginPath(); ctx.moveTo(shoulderX, shoulderY); ctx.quadraticCurveTo(elbowX, elbowY, handX, handY); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,175,210,.3)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(shoulderX + 2, shoulderY - 2); ctx.quadraticCurveTo(elbowX + 2, elbowY - 3, handX, handY - 3); ctx.stroke();
  ctx.fillStyle = '#e8b86e'; ctx.beginPath(); ctx.arc(handX - dx * 3.5, handY - dy * 3.5, 4.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e9b990'; ctx.beginPath(); ctx.arc(handX, handY, 4.4, 0, TAU); ctx.fill();

  /* --- Slash trail & arc --- */
  if (player.swing >= 0) {
    const p = clamp(player.swing, 0, 1);
    const fa = clamp(player.swing / 0.25, 0, 1);
    const fb = 1 - clamp((p - 0.58) / 0.42, 0, 1);
    const life = fa * fb;
    const cx = 4, cy = -62 + bob;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(cx, cy);
    const grd = ctx.createRadialGradient(0, 0, 42, 0, 0, 98);
    grd.addColorStop(0, 'rgba(140,225,255,0)');
    grd.addColorStop(0.55, `rgba(150,235,255,${0.13 * life})`);
    grd.addColorStop(0.86, `rgba(225,250,255,${0.44 * life})`);
    grd.addColorStop(1, 'rgba(160,235,255,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(0, 0, 98, ang - 1.35, ang + 0.06);
    ctx.arc(0, 0, 44, ang + 0.06, ang - 1.35, true);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = `rgba(235,252,255,${0.8 * life})`;
    ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.shadowColor = 'rgba(140,230,255,.9)'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(0, 0, 89, ang - 0.25, ang + 0.05); ctx.stroke();
    ctx.strokeStyle = `rgba(255,220,155,${0.42 * life})`; ctx.lineWidth = 1.6; ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(0, 0, 78, ang - 0.9, ang - 0.2); ctx.stroke();
    ctx.restore();
  }

  /* --- Pistol arm --- */
  const sp = player.shootPose;
  const recoil = player.recoil;
  const shX = 10, shY = -63 + bob;
  const handPX = 27 + sp * 5 - recoil * 5, handPY = -57 + bob - sp * 4 - recoil * 3.2;
  const elbX = 20, elbY = -53 + bob;
  ctx.strokeStyle = '#183a55'; ctx.lineWidth = 8.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(shX, shY); ctx.quadraticCurveTo(elbX, elbY, handPX, handPY); ctx.stroke();
  ctx.strokeStyle = 'rgba(150,200,230,.34)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(shX + 2, shY - 2); ctx.quadraticCurveTo(elbX + 1, elbY - 3, handPX, handPY - 2.5); ctx.stroke();
  // cuff
  ctx.fillStyle = '#d9a760'; ctx.beginPath(); ctx.arc(handPX - 5, handPY + 1, 3.8, 0, TAU); ctx.fill();
  // flintlock pistol
  ctx.save();
  ctx.translate(handPX, handPY); ctx.rotate(-0.06 - recoil * 0.2);
  ctx.fillStyle = '#3a2214'; rrect(-3, -3.8, 15, 6.8, 2); ctx.fill();
  ctx.fillStyle = '#6c4425'; ctx.beginPath(); ctx.moveTo(-4, 1); ctx.lineTo(-9, 8); ctx.lineTo(-4, 8.2); ctx.lineTo(2, 2.4); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#b8c6d2'; ctx.lineWidth = 3.8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(10, -2.4); ctx.lineTo(25, -2.8); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(11, -3.9); ctx.lineTo(24, -4.2); ctx.stroke();
  ctx.fillStyle = '#e7b86e'; ctx.beginPath(); ctx.arc(11, 1.5, 2.4, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#edc09b'; ctx.beginPath(); ctx.arc(handPX + 1, handPY, 4.3, 0, TAU); ctx.fill();

  // muzzle flash
  if (player.shootFlash > 0) {
    const q = clamp(player.shootFlash / 0.09, 0, 1);
    ctx.save();
    ctx.translate(handPX + 28, handPY - 4 - recoil * 2);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = q;
    glow(0, 0, 34, '255,205,120', 0.6);
    glow(0, 0, 18, '255,248,220', 0.9);
    ctx.fillStyle = 'rgba(255,238,190,.95)';
    ctx.beginPath();
    const spikes = 7;
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * TAU + 0.3;
      const rr = i % 2 === 0 ? rand(16, 22) : rand(5, 8);
      const x = Math.cos(a) * rr * 1.25, y = Math.sin(a) * rr * 0.7;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

/* =====================================================================
   BOSS ART — Thủy Quái, limbs, target rings
   ===================================================================== */
const PALETTES = [
  {
    base: '#170c2d', mid: '#421d62', light: '#8a4494', deep: '#0a0618',
    tentacle: '#3a1957', tentacleHi: '#8a4a9a', fin: '#6d2f7e', finLight: '#d074c4',
    glow: '104,238,255', aura: '88,112,255', eye: '#ffe58f', iris: '#ff9d45', sucker: '#d795b0'
  },
  {
    base: '#1c0c2f', mid: '#5a2064', light: '#ad4b88', deep: '#10061c',
    tentacle: '#4c1a5e', tentacleHi: '#bd62a6', fin: '#8b2f73', finLight: '#ef82ab',
    glow: '255,193,110', aura: '255,110,140', eye: '#ffe27a', iris: '#ff733d', sucker: '#e5a19a'
  },
  {
    base: '#220a27', mid: '#6d1852', light: '#cf4365', deep: '#13051a',
    tentacle: '#5a1748', tentacleHi: '#dd6485', fin: '#a62d58', finLight: '#ff8d70',
    glow: '255,128,98', aura: '255,85,105', eye: '#fff2a8', iris: '#ff3b35', sucker: '#f0a48f'
  }
];
function phasePalette(phase) { return PALETTES[clamp(phase, 1, 3) - 1]; }

function limb(points, w0, w1, fill, opts = {}) {
  const { outline = null, hi = null, suckers = null, suckersSide = 1, sStart = 0.16, sEnd = 0.94, sGap = 3, ow = 1.7 } = opts;
  const segs = points.length - 1;
  const per = 5;
  const samples = [];
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < per; j++) {
      const p = j / per;
      samples.push({
        x: lerp(points[i][0], points[i + 1][0], p),
        y: lerp(points[i][1], points[i + 1][1], p),
        t: (i + p) / segs
      });
    }
  }
  samples.push({ x: points[segs][0], y: points[segs][1], t: 1 });
  const radius = tt => Math.max(0.4, lerp(w0, w1, Math.pow(tt, 0.82)));
  if (outline) {
    ctx.fillStyle = outline;
    for (const sp of samples) {
      ctx.beginPath(); ctx.arc(sp.x, sp.y, radius(sp.t) + ow, 0, TAU); ctx.fill();
    }
  }
  ctx.fillStyle = fill;
  for (const sp of samples) {
    ctx.beginPath(); ctx.arc(sp.x, sp.y, radius(sp.t), 0, TAU); ctx.fill();
  }
  if (hi) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = hi;
    for (const sp of samples) {
      const tt = sp.t; if (tt < 0.05) continue;
      const r = radius(tt);
      ctx.beginPath();
      ctx.arc(sp.x + r * 0.27, sp.y - r * 0.34, Math.max(0.4, r * 0.43), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
  if (suckers) {
    let nextIdx = 2;
    for (let i = 2; i < samples.length - 1; i++) {
      const sp = samples[i];
      if (sp.t < sStart) continue;
      if (sp.t > sEnd) break;
      if (i < nextIdx) continue;
      nextIdx = i + sGap;
      const prev = samples[i - 1], next = samples[i + 1];
      const tx = next.x - prev.x, ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = (-ty / len) * suckersSide, ny = (tx / len) * suckersSide;
      const r = radius(sp.t);
      const sx = sp.x + nx * r * 0.56, sy = sp.y + ny * r * 0.56;
      ctx.fillStyle = suckers;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.1, r * 0.3), 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(40,12,42,.5)';
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(0.5, r * 0.13), 0, TAU); ctx.fill();
    }
  }
}

function bossBodyPath() {
  ctx.beginPath();
  ctx.moveTo(-96, 34);
  ctx.bezierCurveTo(-116, 0, -108, -54, -64, -86);
  ctx.bezierCurveTo(-38, -108, 30, -110, 62, -88);
  ctx.bezierCurveTo(110, -58, 118, 0, 96, 34);
  ctx.bezierCurveTo(86, 70, 56, 96, 0, 100);
  ctx.bezierCurveTo(-56, 96, -86, 70, -96, 34);
  ctx.closePath();
}

function drawBossFin(side, pal, spread) {
  ctx.save();
  ctx.translate(side * 72, -44);
  ctx.scale(side, 1);
  ctx.rotate(-spread * 0.22 + Math.sin(t * 1.55 + side * 0.7) * 0.035);
  const g = ctx.createLinearGradient(-64, -80, 22, 22);
  g.addColorStop(0, pal.finLight); g.addColorStop(0.5, pal.fin); g.addColorStop(1, pal.deep);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(20, 24);
  ctx.quadraticCurveTo(-18, 8, -68, -38);
  ctx.quadraticCurveTo(-36, -33, -29, -18);
  ctx.quadraticCurveTo(-33, -50, -8, -80);
  ctx.quadraticCurveTo(-2, -45, 8, -25);
  ctx.quadraticCurveTo(12, -50, 27, -60);
  ctx.quadraticCurveTo(26, -24, 24, 24);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,238,.3)'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(20,6,32,.34)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-20, -20); ctx.quadraticCurveTo(-29, -32, -40, -36);
  ctx.moveTo(-2, -23); ctx.quadraticCurveTo(-8, -43, -11, -60);
  ctx.moveTo(11, -20); ctx.quadraticCurveTo(16, -34, 22, -47);
  ctx.stroke();
  ctx.fillStyle = `rgba(${pal.glow},.5)`;
  for (const [dx, dy, dr] of [[-49, -34, 1.8], [-19, -45, 1.6], [18, -39, 1.9], [-36, -17, 1.4]]) {
    ctx.beginPath(); ctx.arc(dx, dy, dr, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawBossFace(pal, bob, pos, dT) {
  const dyState = boss.state === 'dying' ? clamp(boss.dyingT / 1.2, 0, 1) : 0;
  const blink = boss.eyeBlink > 0 ? clamp(boss.eyeBlink / 0.15, 0, 1) : 0;
  const px = playerWorldX(), py = playerFootY();
  let lookX = clamp((px - pos.x) / (175 * Math.max(0.4, bossScale)), -1, 1);
  let lookY = clamp((py - pos.y) / (150 * Math.max(0.4, bossScale)), -1, 1);
  if (state === 'title') { lookX = 0.24; lookY = 0.22; }
  const eyes = [[-39, -20, 16.5, 17.5, -0.1], [40, -22, 18, 18.8, 0.12]];
  for (const [ex, ey, rx, ry, tilt] of eyes) {
    ctx.fillStyle = 'rgba(8,4,18,.55)';
    ctx.beginPath(); ctx.ellipse(ex, ey, rx + 6, ry + 5, tilt, 0, TAU); ctx.fill();
    glow(ex, ey, rx * 2.3, pal.glow, 0.18 + (boss.state === 'roar' ? 0.16 : 0) + boss.roarA * 0.08);
    const open = Math.max(0.07, 1 - blink * 0.92 - dyState * 0.5 - boss.hurt * 0.28 - (boss.state === 'roar' ? 0.12 : 0));
    ctx.save();
    ctx.translate(ex, ey); ctx.rotate(tilt); ctx.scale(1, open);
    const eg = ctx.createRadialGradient(-rx * 0.22, -ry * 0.26, 1, 0, 0, ry * 1.12);
    eg.addColorStop(0, '#fffbe4'); eg.addColorStop(0.5, pal.eye); eg.addColorStop(1, pal.iris);
    ctx.fillStyle = eg;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
    const ix = lookX * rx * 0.32, iy = lookY * ry * 0.23;
    ctx.fillStyle = pal.iris;
    ctx.beginPath(); ctx.ellipse(ix, iy, rx * 0.48, ry * 0.67, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(58,12,14,.55)';
    ctx.beginPath(); ctx.ellipse(ix, iy, rx * 0.31, ry * 0.59, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#07050b';
    ctx.beginPath(); ctx.ellipse(ix, iy, rx * 0.125, ry * 0.53, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath(); ctx.ellipse(ix - rx * 0.38, iy - ry * 0.36, rx * 0.145, ry * 0.175, -0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.36)';
    ctx.beginPath(); ctx.arc(ix + rx * 0.27, iy + ry * 0.32, rx * 0.07, 0, TAU); ctx.fill();
    const lid = ctx.createLinearGradient(0, -ry, 0, -ry * 0.18);
    lid.addColorStop(0, 'rgba(10,5,20,.55)'); lid.addColorStop(1, 'rgba(10,5,20,0)');
    ctx.fillStyle = lid;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // heavy, angry brow ridges
  ctx.fillStyle = 'rgba(18,8,33,.88)';
  ctx.beginPath();
  ctx.moveTo(-67, -47); ctx.quadraticCurveTo(-48, -44, -18, -28); ctx.lineTo(-16, -37);
  ctx.quadraticCurveTo(-40, -55, -63, -56); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(69, -50); ctx.quadraticCurveTo(50, -46, 18, -29); ctx.lineTo(16, -38);
  ctx.quadraticCurveTo(42, -57, 65, -59); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,222,238,.2)'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-59, -54); ctx.quadraticCurveTo(-40, -53, -23, -41);
  ctx.moveTo(61, -57); ctx.quadraticCurveTo(42, -55, 23, -41);
  ctx.stroke();
  // forehead creases
  ctx.strokeStyle = 'rgba(10,5,22,.4)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -54); ctx.quadraticCurveTo(2, -44, -1, -33);
  ctx.moveTo(11, -58); ctx.quadraticCurveTo(14, -49, 12, -40);
  ctx.stroke();
  // maw
  const open = clamp(boss.mouth + boss.roarA * 0.9 - dyState * 0.35, 0, 1.25);
  ctx.save();
  ctx.translate(1 + bob * 0.2, 32);
  if (open < 0.14) {
    ctx.strokeStyle = 'rgba(14,7,24,.88)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.quadraticCurveTo(-6, 6, 26, -1); ctx.stroke();
    ctx.fillStyle = '#f6ead9';
    ctx.beginPath(); ctx.moveTo(-14, 2); ctx.lineTo(-10, 9.5); ctx.lineTo(-6, 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(13, 8.5); ctx.lineTo(16.5, 1.5); ctx.closePath(); ctx.fill();
  } else {
    const mw = 25 + open * 12, mh = 7 + open * 18;
    ctx.fillStyle = 'rgba(8,3,14,.92)';
    ctx.beginPath(); ctx.ellipse(0, mh * 0.18, mw + 4, mh + 4, 0, 0, TAU); ctx.fill();
    const mg = ctx.createRadialGradient(0, mh * 0.4, 2, 0, mh * 0.2, mw);
    mg.addColorStop(0, '#64123b'); mg.addColorStop(0.55, '#290a28'); mg.addColorStop(1, '#0c0514');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.ellipse(0, mh * 0.18, mw, mh, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(176,54,100,.8)';
    ctx.beginPath(); ctx.ellipse(0, mh * 0.62, mw * 0.52, mh * 0.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f4e9d6';
    for (const tx of [-mw * 0.62, -mw * 0.22, mw * 0.18, mw * 0.58]) {
      const th = 8 + open * 5; const ty = -mh * 0.36 - (Math.abs(tx) < mw * 0.4 ? 2 : 0);
      ctx.beginPath(); ctx.moveTo(tx - 3.4, ty); ctx.lineTo(tx, ty + th); ctx.lineTo(tx + 3.6, ty); ctx.closePath(); ctx.fill();
    }
    for (const tx of [-mw * 0.4, mw * 0.36]) {
      ctx.beginPath(); ctx.moveTo(tx - 3, mh * 0.82); ctx.lineTo(tx, mh * 0.82 - 6); ctx.lineTo(tx + 3.4, mh * 0.82); ctx.closePath(); ctx.fill();
    }
  }
  ctx.strokeStyle = `rgba(${pal.glow},.22)`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, open < 0.14 ? 0 : open * 6, 29, open < 0.14 ? 4 : 5, 0, 0.25, Math.PI - 0.25); ctx.stroke();
  ctx.restore();
}

function drawBoss() {
  const pos = bossPos();
  const s = bossScale;
  const dying = boss.state === 'dying';
  const dT = clamp(boss.dyingT / 2.2, 0, 1);
  const sink = dying ? easeInQuad(dT) * 122 : 0;
  const pal = phasePalette(boss.phase);
  const bob = Math.sin(t * 1.25) * 2.6;
  const elsewhere = state === 'title' || state === 'result';

  ctx.save();
  ctx.translate(pos.x, pos.y + sink * s);
  ctx.scale(s, s);
  let rot = Math.sin(t * 0.92) * 0.035 + clamp(boss.vx / (36 * Math.max(0.5, k)), -1, 1) * 0.1;
  if (boss.state === 'roar') rot += Math.sin(t * 34) * 0.014 * Math.max(0, 1 - boss.st / 1.35);
  if (dying) rot += dT * 0.28;
  ctx.rotate(rot);

  // ambient aura
  glow(0, 4 + bob, 184, pal.aura, 0.11 + 0.03 * Math.sin(t * 2.3) + boss.roarA * 0.13 + (dying ? dT * 0.1 : 0));
  glow(0, 4 + bob, 255, pal.glow, 0.045 + boss.roarA * 0.04);

  // fins / crown behind body
  const finSpread = boss.roarA * 0.85 + clamp(boss.mouth * 0.22, 0, 0.22);
  drawBossFin(-1, pal, finSpread);
  drawBossFin(1, pal, finSpread);

  // tentacles behind
  limb([[-64, 50 + bob], [-112, 32 + bob], [-148, 4 + bob], [-168, 34 + bob], [-156, 80 + bob]], 27, 8, pal.tentacle,
    { outline: 'rgba(7,4,16,.78)', hi: pal.tentacleHi, suckers: pal.sucker, suckersSide: 1, sStart: 0.2 });
  limb([[68, 54 + bob], [118, 38 + bob], [152, 12 + bob], [176, 42 + bob], [164, 82 + bob]], 27, 8, pal.tentacle,
    { outline: 'rgba(7,4,16,.78)', hi: pal.tentacleHi, suckers: pal.sucker, suckersSide: -1, sStart: 0.2 });
  limb([[-46, 72 + bob], [-94, 76 + bob], [-136, 94 + bob], [-120, 114 + bob]], 22, 7, pal.base,
    { outline: 'rgba(5,3,12,.72)', hi: pal.mid });
  limb([[50, 74 + bob], [98, 80 + bob], [138, 98 + bob], [116, 114 + bob]], 22, 7, pal.base,
    { outline: 'rgba(5,3,12,.72)', hi: pal.mid });

  // body
  bossBodyPath();
  const bg = ctx.createRadialGradient(28, -52, 6, 0, -10, 168);
  bg.addColorStop(0, pal.light); bg.addColorStop(0.25, pal.mid); bg.addColorStop(0.66, pal.base); bg.addColorStop(1, pal.deep);
  ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,238,.2)'; ctx.lineWidth = 2; ctx.stroke();

  ctx.save();
  bossBodyPath(); ctx.clip();
  // underbelly glow
  const belly = ctx.createRadialGradient(0, 90, 4, 0, 64, 118);
  belly.addColorStop(0, `rgba(${pal.glow},.28)`); belly.addColorStop(0.55, `rgba(${pal.glow},.06)`); belly.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = belly; ctx.beginPath(); ctx.ellipse(0, 68, 114, 62, 0, 0, TAU); ctx.fill();
  // warts / glowing barnacles
  const spots = [[-70, -30, 9], [64, -48, 11], [-48, 34, 6], [34, 52, 8], [-84, 28, 5], [78, 10, 6], [-14, -83, 7], [22, -70, 4], [-28, 68, 5], [60, 66, 7], [88, -18, 4], [6, 86, 4]];
  for (const [sx, sy, sr] of spots) {
    ctx.fillStyle = 'rgba(14,7,28,.34)';
    ctx.beginPath(); ctx.ellipse(sx, sy, sr, sr * 0.74, 0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(${pal.glow},${0.28 + 0.15 * Math.sin(t * 2.1 + sx * 0.7)})`;
    ctx.beginPath(); ctx.arc(sx - 1, sy - 1, sr * 0.27, 0, TAU); ctx.fill();
  }
  if (boss.phase >= 2) {
    ctx.strokeStyle = `rgba(${pal.glow},${0.25 + 0.12 * Math.sin(t * 3)})`; ctx.lineWidth = 2.3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-82, -6); ctx.quadraticCurveTo(-96, 16, -82, 38);
    ctx.moveTo(-69, -15); ctx.quadraticCurveTo(-78, 10, -71, 30);
    ctx.moveTo(83, -8); ctx.quadraticCurveTo(98, 15, 84, 40);
    ctx.moveTo(72, -17); ctx.quadraticCurveTo(81, 8, 73, 30);
    ctx.stroke();
  }
  // top mantle luminous speckles
  for (let i = 0; i < 12; i++) {
    const a = -2.55 + i * 0.23;
    const rr = 80 + Math.sin(i * 2.1) * 9;
    ctx.fillStyle = `rgba(${pal.glow},${0.24 + 0.2 * Math.sin(t * 2.3 + i * 1.7)})`;
    ctx.beginPath(); ctx.arc(Math.cos(a) * rr + 4, Math.sin(a) * rr * 0.9 - 4, 1.5 + (i % 3) * 0.65, 0, TAU); ctx.fill();
  }
  // deep shadow at the bottom
  const depth = ctx.createLinearGradient(0, 38, 0, 102);
  depth.addColorStop(0, 'rgba(4,2,12,0)'); depth.addColorStop(1, 'rgba(4,2,12,.55)');
  ctx.fillStyle = depth; ctx.fillRect(-130, 36, 260, 70);
  ctx.restore();

  // mantle rim highlights
  ctx.strokeStyle = 'rgba(255,228,246,.22)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-52, -84); ctx.quadraticCurveTo(-8, -112, 45, -88); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,228,246,.1)'; ctx.lineWidth = 6.5;
  ctx.beginPath(); ctx.moveTo(-40, -91); ctx.quadraticCurveTo(-8, -108, 29, -95); ctx.stroke();

  drawBossFace(pal, bob, pos, dT);

  // front tentacles
  const sway = Math.sin(t * 1.4) * 6;
  limb([[-64, 78 + bob], [-100, 62 + bob], [-123 + sway * 0.3, 36 + bob], [-108 + sway * 0.5, 15 + bob], [-92, 34 + bob]], 24, 8, pal.tentacle,
    { outline: 'rgba(7,4,16,.72)', hi: pal.tentacleHi, suckers: pal.sucker, suckersSide: 1, sStart: 0.18 });
  limb([[68, 80 + bob], [108, 62 + bob], [136 - sway * 0.3, 34 + bob], [117 - sway * 0.5, 9 + bob], [99, 30 + bob]], 24, 8, pal.tentacle,
    { outline: 'rgba(7,4,16,.72)', hi: pal.tentacleHi, suckers: pal.sucker, suckersSide: -1, sStart: 0.18 });

  // hit flash
  if (boss.hurt > 0.01) {
    bossBodyPath();
    ctx.fillStyle = `rgba(255,232,244,${0.48 * boss.hurt})`;
    ctx.fill();
  }
  // resurrection flash while dying
  if (dying) {
    const fl = 0.5 + 0.5 * Math.sin(boss.dyingT * 22);
    glow(0, -10, 120, pal.glow, dT * 0.22 * fl);
  }
  ctx.restore();
}

/* ---------- Cubic sampling for attack tentacles ---------- */
function cubicAt(p0, p1, p2, p3, u) {
  const v = 1 - u;
  return v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3;
}
function slamTentacleCurve(bl, sl) {
  const pos = bossPos();
  const s = bossScale, kk = k;
  const targetDeckY = deckYAtWorld(sl.x);
  const rootX = pos.x - 66 * s, rootY = seaY + 18 * s;
  const tS = clamp(boss.st / sl.wind, 0, 1);
  let tipX, tipY;
  if (!sl.hit) {
    const apexX = sl.x + 44 * kk, apexY = targetDeckY - 410 * kk;
    if (tS < 0.5) {
      const q = easeOutCubic(tS / 0.5);
      tipX = lerp(rootX, apexX, q); tipY = lerp(rootY, apexY, q);
    } else {
      const q = easeInQuad((tS - 0.5) / 0.5);
      tipX = lerp(apexX, sl.x, q); tipY = lerp(apexY, targetDeckY + 2 * kk, q);
    }
  } else {
    const u = clamp((boss.st - sl.wind) / sl.stuck, 0, 1);
    const wob = Math.exp(-u * 8.5) * Math.sin(u * 24) * 11 * kk;
    tipX = sl.x + wob; tipY = targetDeckY + (3 + Math.min(1, u * 1.8) * 5) * kk;
  }
  const high = 215 * kk;
  const c1 = [lerp(rootX, tipX, 0.3) - 26 * kk, Math.min(rootY, tipY) - high];
  const c2 = [lerp(rootX, tipX, 0.72) + 24 * kk, Math.min(rootY, tipY) - high * 0.82];
  const pts = [];
  const N = 15;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    pts.push([cubicAt(rootX, c1[0], c2[0], tipX, u), cubicAt(rootY, c1[1], c2[1], tipY, u)]);
  }
  return { pts, tipX, tipY, rootX, rootY, tS };
}

function drawSlamTentacle() {
  if (!boss.slam) return;
  const sl = boss.slam;
  if (state !== 'playing' && state !== 'ending' && !(state === 'paused')) return;
  const pos = bossPos();
  const s = bossScale, pal = phasePalette(boss.phase);
  const curve = slamTentacleCurve(boss, sl);
  // draw thick tentacle
  ctx.save();
  limb(curve.pts, 36 * s, 9.5 * s, pal.tentacle, {
    outline: 'rgba(8,4,18,.86)', hi: pal.tentacleHi, suckers: pal.sucker,
    suckersSide: 1, sStart: 0.1, sEnd: 0.92, sGap: 2
  });
  // rim light along the top edge
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 1; i < curve.pts.length - 1; i++) {
    const [x, y] = curve.pts[i];
    const a = 0.12 + 0.12 * Math.sin(i * 0.9 + t * 4);
    ctx.fillStyle = `rgba(${pal.glow},${a})`;
    ctx.beginPath(); ctx.ellipse(x + 4 * s, y - 14 * s * (1 - i / curve.pts.length), 3.2 * s, 7 * s, 0.3, 0, TAU); ctx.fill();
  }
  ctx.restore();

  if (sl.hit) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 11);
    // crack / impact glow at the tip
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(curve.tipX, curve.tipY - 6 * k, (62 + pulse * 12) * k, pal.glow, 0.25 + pulse * 0.12);
    ctx.strokeStyle = `rgba(255,225,160,${0.55 + pulse * 0.3})`;
    ctx.lineWidth = Math.max(1.6, 2.4 * k);
    ctx.beginPath(); ctx.ellipse(curve.tipX, curve.tipY - 3 * k, (46 + pulse * 7) * k, 15 * k, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    // weak-point callout
    const label = 'SƠ HỞ!';
    const fs = Math.round(clamp(15 * k, 10, 21));
    ctx.save();
    ctx.globalAlpha = 0.72 + 0.28 * Math.sin(t * 9);
    ctx.font = `900 ${fs}px Lato, Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, fs * 0.28); ctx.strokeStyle = 'rgba(8,6,16,.85)'; ctx.lineJoin = 'round';
    ctx.strokeText(label, curve.tipX, curve.tipY - 78 * k);
    ctx.fillStyle = '#ffe2a0'; ctx.fillText(label, curve.tipX, curve.tipY - 78 * k);
    ctx.restore();
  } else {
    // descending streak just before impact
    const u = clamp((curve.tS - 0.55) / 0.45, 0, 1);
    if (u > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255,130,130,${0.24 + u * 0.3})`;
      ctx.lineWidth = Math.max(1.4, 2.2 * k); ctx.setLineDash([7 * k, 7 * k]);
      ctx.beginPath(); ctx.moveTo(curve.tipX, curve.tipY + 14 * k); ctx.lineTo(sl.x, deckYAtWorld(sl.x) - 4 * k); ctx.stroke();
      ctx.restore();
    }
  }
}

function drawSlamMarker(cs) {
  if (state !== 'playing' || boss.state !== 'slam' || !boss.slam) return;
  const sl = boss.slam;
  const lx = (sl.x - ship.x) / (shipScale * Math.cos(ship.rot));
  const stuck = boss.st >= sl.wind;
  const p = clamp(boss.st / sl.wind, 0, 1);
  const pulse = 0.5 + 0.5 * Math.sin(t * (stuck ? 9 : 10 + p * 8));
  if (!stuck) {
    const r = (60 + pulse * 4) * cs;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = `rgba(255,74,92,${0.08 + p * 0.2})`;
    ctx.beginPath(); ctx.ellipse(lx, 1, r, r * 0.34, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(255,112,124,${0.65 + pulse * 0.3})`;
    ctx.lineWidth = 2.6 * cs;
    ctx.beginPath(); ctx.ellipse(lx, 1, r, r * 0.34, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,180,.85)'; ctx.lineWidth = 2 * cs;
    ctx.setLineDash([9 * cs, 8 * cs]); ctx.lineDashOffset = -t * 55 * cs;
    ctx.beginPath(); ctx.ellipse(lx, 1, r * 0.66, r * 0.34 * 0.66, 0, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    // crosshair ticks
    ctx.strokeStyle = `rgba(255,170,150,${0.7 + pulse * 0.25})`; ctx.lineWidth = 2.2 * cs;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const x = Math.cos(a) * r * 1.16, y = Math.sin(a) * r * 0.34 * 1.16;
      ctx.beginPath(); ctx.moveTo(lx + x * 0.82, 1 + y * 0.82); ctx.lineTo(lx + x, 1 + y); ctx.stroke();
    }
    ctx.restore();
  } else {
    const r = (50 + pulse * 5) * cs;
    ctx.save();
    ctx.strokeStyle = `rgba(255,224,150,${0.55 + pulse * 0.35})`;
    ctx.lineWidth = 2.5 * cs;
    ctx.beginPath(); ctx.ellipse(lx, 2, r, r * 0.33, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = `rgba(130,244,236,${0.35 + pulse * 0.25})`; ctx.lineWidth = 1.6 * cs;
    ctx.setLineDash([5 * cs, 7 * cs]); ctx.lineDashOffset = t * 36 * cs;
    ctx.beginPath(); ctx.ellipse(lx, 2, r * 1.25, r * 0.33 * 1.25, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
}

/* ---------- Sweep tentacle ---------- */
function drawSweepTelegraph(cs) {
  if (state !== 'playing' || boss.state !== 'sweep' || !boss.sweep) return;
  const sw = boss.sweep;
  const p = clamp(sw.time / sw.wind, 0, 1);
  const active = sw.time >= sw.wind && sw.time <= sw.wind + sw.active;
  const pul = 0.5 + 0.5 * Math.sin(t * (active ? 16 : 11));
  const y = -10 * cs;
  ctx.save();
  const x0 = -238, x1 = 304;
  ctx.lineCap = 'round';
  // danger corridor
  const grad = ctx.createLinearGradient(x0, 0, x1, 0);
  grad.addColorStop(0, 'rgba(255,70,90,0)');
  grad.addColorStop(0.15, `rgba(255,80,95,${active ? 0.16 : 0.08 + p * 0.07})`);
  grad.addColorStop(0.85, `rgba(255,90,100,${active ? 0.16 : 0.08 + p * 0.07})`);
  grad.addColorStop(1, 'rgba(255,90,100,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(x0, y - 13 * cs, x1 - x0, 26 * cs);
  ctx.strokeStyle = `rgba(255,125,135,${active ? 0.9 : 0.45 + pul * 0.4})`;
  ctx.lineWidth = (active ? 3 : 2.2) * cs;
  ctx.setLineDash([14 * cs, 10 * cs]); ctx.lineDashOffset = -t * 70 * cs;
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  ctx.setLineDash([]);
  // chevrons pointing toward the stern (left)
  for (let i = 0; i < 5; i++) {
    const cx0 = 280 - i * 128 - ((t * 46) % 40) * cs;
    ctx.strokeStyle = `rgba(255,190,160,${0.35 + pul * 0.35})`; ctx.lineWidth = 2.6 * cs;
    ctx.beginPath(); ctx.moveTo(cx0 + 9 * cs, y - 8 * cs); ctx.lineTo(cx0, y); ctx.lineTo(cx0 + 9 * cs, y + 8 * cs); ctx.stroke();
  }
  ctx.restore();
}

function drawSweepTentacle() {
  if (!boss.sweep || (state !== 'playing' && state !== 'ending')) return;
  const sw = boss.sweep;
  const pos = bossPos();
  const s = bossScale, kk = k, pal = phasePalette(boss.phase);
  const t0 = sw.time;
  let progress = 0, tipX, tipY, lifted = false;
  const startX = sw.startX, endX = sw.endX;
  if (t0 < sw.wind) {
    progress = 0;
    const a = smooth(clamp(t0 / sw.wind, 0, 1));
    tipX = startX + Math.sin(t0 * 12) * 8 * kk;
    tipY = deckYAtWorld(startX) - lerp(30, 150, a) * kk + Math.sin(t0 * 7) * 9 * kk;
    lifted = true;
  } else if (t0 <= sw.wind + sw.active) {
    progress = (t0 - sw.wind) / sw.active;
    const curX = lerp(startX, endX, smooth(progress));
    tipX = curX;
    tipY = deckYAtWorld(curX) - 13 * kk;
  } else {
    progress = 1;
    const a = clamp((t0 - sw.wind - sw.active) / sw.recover, 0, 1);
    tipX = endX - a * 28 * kk;
    tipY = deckYAtWorld(endX) - lerp(13, 110, easeOutCubic(a)) * kk;
    lifted = true;
  }
  const rootX = pos.x - 52 * s, rootY = seaY + 20 * s;
  const high = (lifted && t0 < sw.wind ? 150 : 90) * kk;
  const c1 = [lerp(rootX, tipX, 0.3) - 10 * kk, Math.min(rootY, tipY) - high * 1.25];
  const c2 = [lerp(rootX, tipX, 0.72) + 30 * kk, Math.min(rootY, tipY) - high * 0.95];
  const pts = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    pts.push([cubicAt(rootX, c1[0], c2[0], tipX, u), cubicAt(rootY, c1[1], c2[1], tipY, u)]);
  }
  ctx.save();
  // ground shadow under the active sweep
  if (!lifted) {
    ctx.strokeStyle = 'rgba(4,3,10,.34)'; ctx.lineWidth = 20 * kk; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(tipX, deckYAtWorld(tipX) + 4 * kk); ctx.lineTo(tipX - 120 * kk, deckYAtWorld(tipX - 120 * kk) + 4 * kk); ctx.stroke();
  }
  limb(pts, 31 * s, 10 * s, pal.tentacle, {
    outline: 'rgba(8,4,18,.86)', hi: pal.tentacleHi, suckers: pal.sucker,
    suckersSide: -1, sStart: 0.1, sEnd: 0.92, sGap: 2
  });
  if (!lifted) {
    ctx.globalCompositeOperation = 'lighter';
    glow(tipX, tipY, 42 * kk, pal.glow, 0.24);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255,150,120,.45)';
    ctx.beginPath(); ctx.ellipse(tipX, deckYAtWorld(tipX) - 2 * kk, 34 * kk, 8 * kk, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/* ---------- Ink globs & bullets ---------- */
function drawGlob(g) {
  if (g.dead) return;
  const kk = k, pal = phasePalette(boss.phase);
  const r = 15 * kk;
  // shadow trail (motion smear)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = `rgba(${pal.aura},.16)`; ctx.lineWidth = r * 1.3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(g.px, g.py); ctx.lineTo(g.x, g.y); ctx.stroke();
  glow(g.x, g.y, r * 2.5, pal.aura, 0.22);
  ctx.restore();

  ctx.save();
  ctx.translate(g.x, g.y); ctx.rotate(g.rot);
  // orbiting droplets / spikes
  ctx.fillStyle = '#2a0d3d';
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + g.seed + t * 2.1;
    const rr = r * (1.28 + 0.12 * Math.sin(t * 6 + i));
    ctx.beginPath(); ctx.ellipse(Math.cos(a) * rr, Math.sin(a) * rr * 0.86, r * 0.3, r * 0.22, a, 0, TAU); ctx.fill();
  }
  // main blob
  const bg = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.35);
  bg.addColorStop(0, '#b243a8'); bg.addColorStop(0.45, '#6a2378'); bg.addColorStop(1, '#220a33');
  ctx.fillStyle = bg;
  ctx.beginPath();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * TAU;
    const rr = r * (1 + 0.1 * Math.sin(a * 3 + g.seed + t * 3.2));
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.9;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = `rgba(${pal.glow},.55)`; ctx.lineWidth = 1.8 * kk; ctx.stroke();
  // glossy highlights
  ctx.fillStyle = 'rgba(255,210,245,.55)';
  ctx.beginPath(); ctx.ellipse(-r * 0.34, -r * 0.38, r * 0.34, r * 0.2, -0.5, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,140,190,.35)';
  ctx.beginPath(); ctx.ellipse(r * 0.3, r * 0.3, r * 0.2, r * 0.12, 0.5, 0, TAU); ctx.fill();
  // angry little eye
  ctx.fillStyle = '#ffe9a6';
  ctx.beginPath(); ctx.ellipse(r * 0.12, -r * 0.02, r * 0.27, r * 0.2, 0.1, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2b0b1e';
  ctx.beginPath(); ctx.ellipse(r * 0.15, -r * 0.02, r * 0.09, r * 0.17, 0.1, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawBullet(b) {
  const kk = k;
  const ang = Math.atan2(b.vy, b.vx);
  const speed = Math.hypot(b.vx, b.vy) || 1;
  const len = 30 * kk;
  const tx = b.x - (b.vx / speed) * len, ty = b.y - (b.vy / speed) * len;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const tg = ctx.createLinearGradient(tx, ty, b.x, b.y);
  tg.addColorStop(0, 'rgba(255,170,80,0)'); tg.addColorStop(0.6, 'rgba(255,200,110,.45)'); tg.addColorStop(1, 'rgba(255,245,210,.95)');
  ctx.strokeStyle = tg; ctx.lineWidth = Math.max(2, 3.2 * kk); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(b.x, b.y); ctx.stroke();
  glow(b.x, b.y, 15 * kk, '255,205,110', 0.65);
  ctx.fillStyle = '#fff8e0';
  ctx.beginPath(); ctx.ellipse(b.x, b.y, 4.6 * kk, 3 * kk, ang, 0, TAU); ctx.fill();
  ctx.restore();
}

/* =====================================================================
   GAMEPLAY — effects, player physics, bullets, ink globs, boss AI & flow
   ===================================================================== */
let sinkT = 0, jumpHeld = false;
let pointerBindings = new Map();
const SHIP_HP_MAX = 100, BOSS_HP_MAX = 240, ROAR_TIME = 1.35;
const SHOT_CD = 0.30, SLASH_CD = 0.43, SLASH_TIME = 0.34;
const BULLET_DMG = 7, SWORD_DMG = 16, WEAK_DMG = 32, COMBO_TIME = 2.5;
const fpx = (n, min = 10, max = 34) => Math.round(clamp(n * k, min, max));

/* ------------------------------ FX: particles ------------------------------ */
function addP(p) {
  const cap = 440;
  if (particles.length >= cap) particles.splice(0, particles.length - cap + 1);
  p.max = p.life;
  p.rot = p.rot || 0; p.vr = p.vr || 0;
  particles.push(p);
}
function sparkBurst(x, y, n, color = '255,220,160', speed = 260, opt = {}) {
  const { dir = -Math.PI / 2, spread = Math.PI * 2, grav = 520 * k, life = 0.42, size = 3 * k, comp = 'lighter', drag = 2.2 } = opt;
  for (let i = 0; i < n; i++) {
    const a = dir + (Math.random() - 0.5) * spread;
    const sp = speed * rand(0.35, 1.15);
    addP({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: grav, drag, life: life * rand(0.6, 1.25), size: size * rand(0.6, 1.25), color, shape: 'spark', comp });
  }
}
function waterBurst(x, y, n, scale = 1) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + rand(-1.05, 1.05);
    const sp = rand(90, 330) * k * scale;
    addP({
      x: x + rand(-14, 14) * k * scale, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 1.15,
      g: 1050 * k, drag: 0.5, life: rand(0.4, 0.78), size: rand(2.5, 6.5) * k * scale,
      color: pick(['150,220,255', '210,240,255', '95,175,230']), shape: pick(['circle', 'circle', 'spark']), comp: 'lighter'
    });
  }
}
function inkSplash(x, y, n, scale = 1, pal = null) {
  const p = pal || phasePalette(boss.phase);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + rand(-1.25, 1.25);
    const sp = rand(70, 310) * k * scale;
    addP({
      x: x + rand(-10, 10) * k, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 980 * k, drag: 0.9,
      life: rand(0.36, 0.8), size: rand(2.5, 6.5) * k * scale, grow: rand(0.5, 1.4),
      color: pick(['46,14,72', '98,36,128', '30,8,52']), shape: 'blob', comp: 'source-over'
    });
  }
  for (let i = 0; i < Math.ceil(n * 0.45); i++) {
    const a = rand(-Math.PI, 0);
    const sp = rand(110, 390) * k * scale;
    addP({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 120 * k, drag: 2.6, life: rand(0.25, 0.55),
      size: rand(1.8, 3.6) * k, color: p.glow, shape: 'spark', comp: 'lighter'
    });
  }
}
function ringBurst(x, y, size, grow, color = '255,230,180', life = 0.36, squash = 0.42) {
  addP({ x, y, vx: 0, vy: 0, g: 0, drag: 0, life, size, grow, squash, color, shape: 'ring', comp: 'lighter' });
}
function dustPuff(x, y, dir = 0, strength = 1) {
  for (let i = 0; i < 4; i++) {
    addP({
      x: x + rand(-7, 7) * k, y: y - rand(0, 3) * k, vx: (dir * rand(20, 80) + rand(-26, 26)) * k * strength, vy: -rand(12, 58) * k * strength,
      g: 40 * k, drag: 3.2, life: rand(0.28, 0.5), size: rand(3, 7) * k * strength,
      color: '170,198,220', alpha: 0.32, shape: 'smoke', comp: 'source-over'
    });
  }
}
function addFloat(text, x, y, color = '#fff3d0', size = 16, opt = {}) {
  const f = {
    text, x, y, color, size, life: opt.life || 0.85, max: opt.life || 0.85,
    vy: opt.vy !== undefined ? opt.vy : -62 * k, drift: opt.drift !== undefined ? opt.drift : rand(-16, 16) * k,
    weight: opt.weight || 900
  };
  if (floats.length > 26) floats.shift();
  floats.push(f);
}
function splashFloat(text, x, y, color, size) {
  addFloat(text, clamp(x, 70, W - 70), clamp(y, 80, H - 50), color, size);
}
function updateEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    const d = Math.max(0, 1 - (p.drag || 0) * dt);
    p.vx *= d; p.vy *= d;
    p.vy += (p.g || 0) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.rot += p.vr * dt;
  }
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.life -= dt;
    if (f.life <= 0) { floats.splice(i, 1); continue; }
    f.y += f.vy * dt;
    f.x += f.drift * dt * Math.max(0, f.life / f.max);
    f.vy *= Math.max(0, 1 - 1.5 * dt);
  }
  for (let i = splats.length - 1; i >= 0; i--) {
    splats[i].life -= dt;
    if (splats[i].life <= 0) splats.splice(i, 1);
  }
}
function drawParticles() {
  for (const p of particles) {
    const a = clamp(p.life / p.max, 0, 1);
    const fade = Math.min(1, a * 1.7);
    ctx.save();
    if (p.comp) ctx.globalCompositeOperation = p.comp;
    if (p.shape === 'spark') {
      ctx.globalAlpha = fade * (p.alpha || 1);
      ctx.strokeStyle = `rgb(${p.color})`;
      ctx.lineWidth = Math.max(0.8, p.size * (0.35 + 0.65 * a));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    } else if (p.shape === 'ring') {
      const q = 1 - a;
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = `rgb(${p.color})`;
      ctx.lineWidth = Math.max(1, (p.size * 0.09) * a + 1);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size + q * p.grow, (p.size + q * p.grow) * (p.squash || 0.45), 0, 0, TAU);
      ctx.stroke();
    } else if (p.shape === 'blob') {
      ctx.globalAlpha = fade;
      ctx.fillStyle = `rgb(${p.color})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.6, p.size * (0.55 + 0.45 * a)), 0, TAU);
      ctx.fill();
    } else if (p.shape === 'smoke') {
      ctx.globalAlpha = a * (p.alpha || 0.3);
      ctx.fillStyle = `rgb(${p.color})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.6 + (1 - a) * 1.3), 0, TAU);
      ctx.fill();
    } else {
      ctx.globalAlpha = fade * (p.alpha || 1);
      ctx.fillStyle = `rgb(${p.color})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, p.size * (0.4 + 0.6 * a)), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
function drawFloats() {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const f of floats) {
    const age = 1 - f.life / f.max;
    const pop = age < 0.16 ? easeOutBack(age / 0.16) : 1;
    const alpha = clamp(f.life / (f.max * 0.32), 0, 1);
    const size = Math.max(9, f.size * pop);
    ctx.globalAlpha = alpha;
    ctx.font = `${f.weight} ${size}px Lato, "Segoe UI", Arial, sans-serif`;
    ctx.lineWidth = Math.max(3, size * 0.24);
    ctx.strokeStyle = 'rgba(5,7,16,.86)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

/* ------------------------------ FX: ink splats on deck ------------------------------ */
function addSplatAtWorld(x, r) {
  const lx = clamp((x - ship.x) / (shipScale * Math.cos(ship.rot)), -210, 286);
  if (splats.length >= 14) splats.shift();
  splats.push({ lx, r: r / shipScale, seed: rand(0, 10), life: 9, max: 9 });
}
function drawSplats() {
  if (!splats.length) return;
  const pal = phasePalette(boss.phase);
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.rot);
  ctx.scale(shipScale, shipScale);
  for (const sp of splats) {
    const a = clamp(sp.life / 2.4, 0, 1);
    ctx.save();
    ctx.translate(sp.lx, 2.5);
    ctx.scale(1, 0.34);
    // outer stain
    ctx.fillStyle = `rgba(20,7,40,${0.5 * a})`;
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const ang = (i / 14) * TAU;
      const rr = sp.r * (1 + 0.22 * Math.sin(ang * 3 + sp.seed) + 0.12 * Math.sin(ang * 5 - sp.seed * 2));
      const px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    // glossy inner pool
    const g = ctx.createRadialGradient(-sp.r * 0.2, -sp.r * 0.2, 1, 0, 0, sp.r);
    g.addColorStop(0, `rgba(110,42,146,${0.55 * a})`);
    g.addColorStop(0.6, `rgba(54,18,90,${0.42 * a})`);
    g.addColorStop(1, 'rgba(18,6,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, sp.r * 0.82, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(${pal.glow},${0.3 * a})`; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, sp.r * 0.78, 0.2, Math.PI * 0.95); ctx.stroke();
    ctx.fillStyle = `rgba(255,215,250,${0.4 * a})`;
    ctx.beginPath(); ctx.ellipse(-sp.r * 0.28, -sp.r * 0.24, sp.r * 0.2, sp.r * 0.1, -0.4, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/* ------------------------------ Player ------------------------------ */
function updatePlayer(dt) {
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.shootCd = Math.max(0, player.shootCd - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.hurt = Math.max(0, player.hurt - dt);
  player.shootFlash = Math.max(0, player.shootFlash - dt);
  player.shootPose = Math.max(0, player.shootPose - dt * 6.5);
  player.recoil = Math.max(0, player.recoil - dt * 9);
  player.glint = Math.max(0, player.glint - dt);

  const canAct = player.hurt <= 0.12 && !player.dead;
  const grounded = player.h <= 0.01;

  // horizontal movement in deck-local units
  const dir = (canAct ? (input.right ? 1 : 0) - (input.left ? 1 : 0) : 0);
  const maxSp = 255;
  if (dir !== 0) {
    const accel = (grounded ? 13.5 : 8.5) * (player.hurt > 0 ? 0.45 : 1);
    player.vx += (dir * maxSp - player.vx) * Math.min(1, dt * accel);
  } else {
    const damp = player.hurt > 0 ? 2.2 : (grounded ? 11 : 1.2);
    player.vx *= Math.exp(-damp * dt);
    if (Math.abs(player.vx) < 2) player.vx = 0;
  }
  player.lx += player.vx * dt;
  if (player.lx < -186) { player.lx = -186; if (player.vx < 0) player.vx = 0; }
  if (player.lx > 254) { player.lx = 254; if (player.vx > 0) player.vx = 0; }
  player.moving = Math.abs(player.vx) > 24 && grounded;
  if (player.moving) {
    player.walkT += dt * (Math.abs(player.vx) / 25);
    player.dustT -= dt;
    if (player.dustT <= 0) {
      player.dustT = rand(0.16, 0.26);
      const px = playerWorldX(), fy = playerFootY();
      dustPuff(px - Math.sign(player.vx) * 12 * k, fy, -Math.sign(player.vx), 0.8);
    }
  } else {
    player.dustT = 0;
  }

  // jump
  if (player.dead) {
    if (player.h > 0 || player.vy > 0) { player.vy -= 1180 * k * dt; player.h = Math.max(0, player.h + player.vy * dt); }
  } else if (canAct && input.jump && !jumpHeld && grounded) {
    player.vy = 540 * k;
    player.h = 0.01;
    player.wasAir = true;
    jumpHeld = true;
    Sound.play('jump');
    const px = playerWorldX(), fy = playerFootY();
    dustPuff(px, fy, 0, 1.15);
  }
  if (!input.jump) jumpHeld = false;

  if (player.h > 0 || player.vy > 0) {
    const g = 1180 * k * (input.jump && player.vy > 0 && !player.dead ? 0.86 : 1);
    player.vy -= g * dt;
    player.h += player.vy * dt;
    if (player.h <= 0) {
      const hard = -player.vy > 420 * k;
      player.h = 0; player.vy = 0;
      if (player.wasAir) {
        player.wasAir = false;
        Sound.play('land');
        dustPuff(playerWorldX(), playerFootY(), 0, hard ? 1.25 : 0.85);
      }
    }
  } else { player.h = 0; player.vy = 0; }

  // shooting
  if (canAct && input.shoot && player.shootCd <= 0) fireBullet();

  // sword slash
  if (canAct && input.sword && player.attackCd <= 0 && player.swing < 0) {
    player.swing = 0;
    player.swingBossHit = false;
    player.swingTipHit = false;
    player.swingId++;
    player.attackCd = SLASH_CD;
    Sound.play('swing');
  }
  if (player.swing >= 0) {
    player.swing += dt / SLASH_TIME;
    if (player.swing >= 1) {
      player.swing = -1;
    } else if (player.swing >= 0.1 && player.swing <= 0.72) {
      checkSwordHits();
    }
  }
}

function fireBullet() {
  player.shootCd = SHOT_CD;
  player.shootFlash = 0.09;
  player.shootPose = 1;
  player.recoil = 1;
  const px = playerWorldX(), fy = playerFootY();
  const bx = px + 56 * k, by = fy - 52 * k;
  const speed = 900 * k;
  let vx = speed, vy = 0;
  // Intercept the nearest incoming glob still in flight: a level shot leaves the
  // barrel above where globs descend, so without aim the "shoot the ink" hint lies.
  let target = null;
  for (const g of globs) {
    if (g.dead || g.x <= bx + 24 * k) continue;
    if (!target || g.x < target.x) target = g;
  }
  if (target) {
    const predict = tt => {
      const u = clamp((target.t + tt) / target.dur, 0, 1);
      return {
        x: lerp(target.sx, target.tx, u),
        y: lerp(target.sy, target.ty, u) - Math.sin(Math.PI * u) * target.arc
      };
    };
    let tt = 0.2;
    for (let i = 0; i < 5; i++) {
      const p = predict(tt);
      tt = Math.hypot(p.x - bx, p.y - by) / speed;
    }
    if (target.t + tt < target.dur - 0.02) {
      const p = predict(tt);
      const dx = p.x - bx, dy = p.y - by, len = Math.hypot(dx, dy) || 1;
      vx = dx / len * speed;
      vy = dy / len * speed;
    }
  }
  if (bullets.length > 14) bullets.shift();
  bullets.push({ x: bx, y: by, px: bx, py: by, vx, vy, life: 1.5 });
  sparkBurst(bx + 8 * k, by, 5, '255,214,140', 240 * k, { dir: 0, spread: 0.7, grav: 120 * k, life: 0.2, size: 2.4 * k });
  Sound.play('shoot');
  shake = Math.max(shake, 1.2 * k);
}

function checkSwordHits() {
  const px = playerWorldX(), fy = playerFootY();
  const slashX = px + 62 * k, slashY = fy - 64 * k;

  // 1) weak point — tentacle stuck in the deck
  const sl = boss.slam;
  if (boss.state === 'slam' && sl && sl.hit && boss.st >= sl.wind && boss.st <= sl.wind + sl.stuck + 0.1 && !player.swingTipHit) {
    if (Math.abs(sl.x - px) <= 128 * k) {
      player.swingTipHit = true;
      player.swingBossHit = true;
      const wy = deckYAtWorld(sl.x) - 22 * k;
      Sound.play('slashHit');
      Sound.play('hit');
      hitPause = Math.max(hitPause, 0.065);
      shake = Math.max(shake, 6.5 * k);
      screenFlash = { a: Math.max(screenFlash.a, 0.1), r: 255, g: 228, b: 170 };
      sparkBurst(sl.x, wy, 20, '255,226,150', 380 * k, { life: 0.5, size: 3.2 * k });
      ringBurst(sl.x, wy, 18 * k, 70 * k, '120,244,236', 0.34);
      damageBoss(WEAK_DMG, { kind: 'weak', weak: true, x: sl.x, y: wy - 46 * k, score: 130, label: 'CHÍ MẠNG!' });
      return;
    }
  }

  // 2) parry ink globs
  for (let i = globs.length - 1; i >= 0; i--) {
    const g = globs[i];
    if (g.dead) continue;
    if (Math.abs(g.x - slashX) < 88 * k && Math.abs(g.y - slashY) < 84 * k) {
      killGlob(g, true, slashX, slashY);
    }
  }

  // 3) boss body
  if (!player.swingBossHit && bossHittable()) {
    const pos = bossPos();
    const bossLeft = pos.x - 96 * bossScale;
    if (px + 106 * k >= bossLeft && px <= pos.x + 120 * bossScale) {
      player.swingBossHit = true;
      const hx = Math.max(px + 70 * k, bossLeft + 8 * k);
      const hy = pos.y + rand(2, 34) * bossScale;
      Sound.play('slashHit');
      hitPause = Math.max(hitPause, 0.032);
      shake = Math.max(shake, 4 * k);
      sparkBurst(hx, hy, 13, '255,230,180', 320 * k, { dir: 2.7, spread: 2.2, life: 0.4, size: 3 * k });
      ringBurst(hx, hy, 12 * k, 46 * k, '150,240,255', 0.28);
      damageBoss(SWORD_DMG, { kind: 'sword', x: hx, y: hy - 42 * k, score: 48 });
    }
  }
}

/* ------------------------------ Bullets & globs ------------------------------ */
function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.px = b.x; b.py = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x > W + 90 * k || b.x < -80 || b.y < -80 || b.y > H + 80) {
      bullets.splice(i, 1);
      continue;
    }
    // globs in flight
    let consumed = false;
    for (const g of globs) {
      if (g.dead) continue;
      if (Math.abs(g.x - b.x) < g.r + 9 * k && Math.abs(g.y - b.y) < g.r + 15 * k) {
        killGlob(g, false, b.x, b.y);
        bullets.splice(i, 1);
        consumed = true;
        break;
      }
    }
    if (consumed) continue;
    // boss body
    if (bossHittable() && b.x > playerWorldX() + 95 * k) {
      const pos = bossPos();
      const nx = (b.x - pos.x) / (114 * bossScale);
      const ny = (b.y - pos.y) / (106 * bossScale);
      if (nx * nx + ny * ny <= 1) {
        bullets.splice(i, 1);
        Sound.play('hit');
        hitPause = Math.max(hitPause, 0.012);
        shake = Math.max(shake, 1.5 * k);
        sparkBurst(b.x, b.y, 7, '255,226,150', 240 * k, { dir: Math.PI * 0.85, spread: 2.0, life: 0.3, size: 2.6 * k });
        ringBurst(b.x, b.y, 7 * k, 26 * k, '255,214,140', 0.22);
        damageBoss(BULLET_DMG, { kind: 'bullet', x: b.x + 10 * k, y: b.y - 26 * k, score: 14 });
      }
    }
  }
}

function killGlob(g, bySword, x, y) {
  if (g.dead) return;
  g.dead = true;
  const pal = phasePalette(boss.phase);
  const hx = x !== undefined ? x : g.x, hy = y !== undefined ? y : g.y;
  inkSplash(g.x, g.y, 12, 1.05, pal);
  sparkBurst(hx, hy, bySword ? 14 : 8, pal.glow, 330 * k, { life: 0.38, size: 2.8 * k });
  ringBurst(g.x, g.y, bySword ? 16 * k : 10 * k, bySword ? 62 * k : 38 * k, '130,244,236', 0.3);
  Sound.play('globPop');
  if (state !== 'playing') return;
  combo += 1; comboTimer = COMBO_TIME; maxCombo = Math.max(maxCombo, combo);
  const gain = Math.round((bySword ? 45 : 18) * comboMult());
  score += gain;
  if (bySword) {
    shake = Math.max(shake, 3.4 * k);
    addFloat('ĐỠ ĐÒN! +' + fmt(gain), g.x, g.y - 28 * k, '#93f7f1', fpx(17), { life: 1.05 });
  } else {
    addFloat('+' + fmt(gain), g.x, g.y - 24 * k, '#ffe6a8', fpx(13));
  }
  bumpComboPill();
}

function clearGlobsWithPoof() {
  for (const g of globs) {
    inkSplash(g.x, g.y, 6, 0.8);
    sparkBurst(g.x, g.y, 4, phasePalette(boss.phase).glow, 220 * k, { life: 0.3, size: 2.2 * k });
  }
  globs.length = 0;
}

function updateGlobs(dt) {
  for (let i = globs.length - 1; i >= 0; i--) {
    const g = globs[i];
    if (g.dead) { globs.splice(i, 1); continue; }
    g.px = g.x; g.py = g.y;
    g.t += dt;
    const u = clamp(g.t / g.dur, 0, 1);
    g.x = lerp(g.sx, g.tx, u);
    g.y = lerp(g.sy, g.ty, u) - Math.sin(Math.PI * u) * g.arc;
    g.rot += dt * 3.6;
    g.trailT -= dt;
    if (g.trailT <= 0) {
      g.trailT = 0.05;
      addP({
        x: g.x + rand(-g.r * 0.4, g.r * 0.4), y: g.y + rand(-g.r * 0.4, g.r * 0.4),
        vx: rand(-18, 18) * k, vy: rand(6, 40) * k, g: 120 * k, drag: 1.5, life: rand(0.25, 0.45),
        size: rand(1.6, 3.2) * k, color: phasePalette(boss.phase).glow, shape: 'spark', comp: 'lighter'
      });
    }
    if (u >= 1) {
      globs.splice(i, 1);
      resolveGlobLanding(g);
    }
  }
}

function resolveGlobLanding(g) {
  const x = g.tx, deckY = deckYAtWorld(x);
  const pal = phasePalette(boss.phase);
  inkSplash(x, deckY, 14, 1.15, pal);
  waterBurst(x, deckY, 5, 0.8);
  ringBurst(x, deckY, 14 * k, 56 * k, pal.glow, 0.32);
  addSplatAtWorld(x, rand(28, 40) * k);
  Sound.play('splash');
  shake = Math.max(shake, 3 * k);
  if (state !== 'playing') return;
  const dx = Math.abs(playerWorldX() - x);
  if (dx < 64 * k && player.h < 62 * k) {
    hurtPlayer(9, x, 'MỰC');
  } else if (dx < 120 * k) {
    addFloat('SUÝT TRÚNG!', x, deckY - 62 * k, '#bfe6ff', fpx(12), { life: 0.65 });
  }
}

/* ------------------------------ Boss AI ------------------------------ */
function bossHittable() {
  return state === 'playing' && boss.hp > 0 && boss.state !== 'dying' && boss.state !== 'roar' && boss.state !== 'intro';
}

function fillBossQueue() {
  const pools = {
    1: ['slam', 'spit', 'sweep', 'spit', 'slam', 'sweep'],
    2: ['sweep', 'spit', 'slam', 'sweep', 'spit', 'slam'],
    3: ['slam', 'sweep', 'spit', 'sweep', 'slam', 'spit']
  };
  const arr = (pools[boss.phase] || pools[1]).slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
  if (arr.length > 1 && arr[0] === boss.lastAttack) arr.push(arr.shift());
  boss.queue = arr;
}

function nextBossAttack() {
  if (!boss.queue.length) fillBossQueue();
  const atk = boss.queue.shift();
  if (!atk) return;
  boss.queueIdx++;
  startBossAttack(atk);
}

function toBossIdle(cd) {
  boss.state = 'idle';
  boss.st = 0;
  boss.slam = null; boss.sweep = null; boss.spit = null;
  const base = [1.25, 1.02, 0.8][boss.phase - 1];
  boss.cd = cd !== undefined ? cd : base + rand(-0.1, 0.24);
}

function startBossAttack(type) {
  boss.attackCount++;
  boss.lastAttack = type;
  if (type === 'slam') {
    const targetLx = clamp(player.lx + player.vx * 0.16 + rand(-12, 12), -172, 250);
    const sl = {
      x: ship.x + targetLx * shipScale * Math.cos(ship.rot), targetLx,
      wind: [0.9, 0.8, 0.72][boss.phase - 1],
      stuck: [1.62, 1.46, 1.3][boss.phase - 1],
      recover: 0.34, hit: false
    };
    boss.state = 'slam'; boss.st = 0; boss.slam = sl; boss.sweep = null; boss.spit = null;
    Sound.play('wave');
    if (!firstHints.slam) {
      firstHints.slam = true;
      showToast('TENTACLE GIÁNG XUỐNG!', 'Tránh vòng đỏ, rồi chém vào điểm sáng "SƠ HỞ!" khi nó cắm xuống', 'boss', 2500);
    }
  } else if (type === 'sweep') {
    const sw = {
      time: 0,
      wind: [0.88, 0.78, 0.68][boss.phase - 1],
      active: [0.56, 0.52, 0.48][boss.phase - 1],
      recover: 0.4,
      startX: deckMaxWorldX() + 46 * k, endX: deckMinWorldX() - 46 * k, hit: false
    };
    boss.state = 'sweep'; boss.st = 0; boss.sweep = sw; boss.slam = null; boss.spit = null;
    Sound.play('wave');
    if (!firstHints.sweep) {
      firstHints.sweep = true;
      showToast('QUÉT NGANG BOONG TÀU!', 'Nhảy qua xúc tu khi vệt đỏ cuốn qua boong', 'boss', 2400);
    }
  } else if (type === 'spit') {
    const phase = boss.phase;
    let count = 1;
    if (phase === 1) count = chance(0.3) ? 2 : 1;
    else if (phase === 2) count = chance(0.45) ? 3 : 2;
    else count = 3;
    const gap = phase === 1 ? 0.24 : 0.17;
    const times = Array.from({ length: count }, (_, i) => i * gap);
    boss.state = 'spit'; boss.st = 0; boss.slam = null; boss.sweep = null;
    boss.spit = { time: 0, wind: [0.66, 0.6, 0.54][phase - 1], count, times, fired: 0, recover: 0.34 };
    if (!firstHints.spit) {
      firstHints.spit = true;
      showToast('MỰC ĐỘC PHUN TRÀO!', 'Bắn hoặc chém để phá mực trước khi chúng rơi xuống boong', 'boss', 2500);
    }
  } else {
    toBossIdle(0.5);
  }
}

function fireGlob(sp, idx) {
  const pos = bossPos(), pal = phasePalette(boss.phase);
  const count = sp.count;
  const lead = clamp(player.lx + player.vx * 0.26, -168, 246);
  const targetLx = clamp(lead + (idx - (count - 1) / 2) * 58 + rand(-18, 18), -176, 250);
  const tx = ship.x + targetLx * shipScale * Math.cos(ship.rot);
  const ty = deckYAtWorld(tx) - 2 * k;
  const sx = pos.x - 4 * bossScale, sy = pos.y + 30 * bossScale;
  if (globs.length > 12) globs.shift();
  const dur = rand(0.95, 1.1) - (boss.phase - 1) * 0.06;
  globs.push({
    sx, sy, tx, ty, x: sx, y: sy, px: sx, py: sy, t: 0, dur,
    arc: rand(180, 235) * k + Math.abs(tx - sx) * 0.06,
    rot: rand(0, TAU), seed: rand(0, 10), r: 15 * k, trailT: 0, dead: false, targetLx
  });
  inkSplash(sx, sy, 4, 0.6, pal);
  Sound.play('globFire');
  shake = Math.max(shake, 1.4 * k);
}

function resolveSlamImpact(sl) {
  const x = sl.x, deckY = deckYAtWorld(x);
  shake = Math.max(shake, 10 * k);
  hitPause = Math.max(hitPause, 0.055);
  Sound.play('slam');
  screenFlash = { a: Math.max(screenFlash.a, 0.1), r: 255, g: 190, b: 170 };
  ringBurst(x, deckY, 24 * k, 90 * k, '255,214,155', 0.4);
  sparkBurst(x, deckY - 4 * k, 16, '255,204,136', 340 * k, { dir: -Math.PI / 2, spread: Math.PI * 1.3, grav: 900 * k, life: 0.5, size: 3.2 * k });
  waterBurst(x, deckY, 9, 1.0);
  inkSplash(x, deckY, 8, 0.9);
  addSplatAtWorld(x, rand(30, 42) * k);
  if (state === 'playing' && Math.abs(playerWorldX() - x) < 74 * k && player.h < 62 * k) {
    hurtPlayer(16, x, 'SLAM');
  }
}

function updateBoss(dt) {
  if (state !== 'playing') return;
  boss.x = bossHomeX;
  if (boss.state !== 'idle') boss.st += dt;
  switch (boss.state) {
    case 'idle':
      boss.cd -= dt;
      if (boss.cd <= 0) nextBossAttack();
      break;
    case 'roar':
      if (boss.st >= ROAR_TIME) {
        boss.state = 'idle'; boss.st = 0; boss.roarA = 0; boss.cd = 0.55; boss.queue = [];
      }
      break;
    case 'slam': {
      const sl = boss.slam;
      if (!sl) { toBossIdle(); break; }
      if (!sl.hit && boss.st >= sl.wind) {
        sl.hit = true;
        resolveSlamImpact(sl);
        if (state !== 'playing') return;
      }
      if (boss.slam && boss.st >= sl.wind + sl.stuck) toBossIdle();
      break;
    }
    case 'sweep': {
      const sw = boss.sweep;
      if (!sw) { toBossIdle(); break; }
      sw.time += dt;
      if (!sw.hit && sw.time >= sw.wind && sw.time <= sw.wind + sw.active) {
        const prog = (sw.time - sw.wind) / sw.active;
        const curX = lerp(sw.startX, sw.endX, smooth(clamp(prog, 0, 1)));
        if (Math.abs(playerWorldX() - curX) < 74 * k && player.h < 60 * k) {
          sw.hit = true;
          hurtPlayer(12, curX, 'QUÉT');
          if (state !== 'playing') return;
        }
      }
      if (boss.sweep && sw.time >= sw.wind + sw.active + sw.recover) toBossIdle();
      break;
    }
    case 'spit': {
      const sp = boss.spit;
      if (!sp) { toBossIdle(); break; }
      sp.time += dt;
      while (sp.fired < sp.times.length && sp.time >= sp.wind + sp.times[sp.fired]) {
        fireGlob(sp, sp.fired);
        sp.fired++;
      }
      if (boss.spit && sp.fired >= sp.times.length && sp.time >= sp.wind + sp.times[sp.times.length - 1] + sp.recover) toBossIdle();
      break;
    }
    default:
      break;
  }
}

function updateBossAmbient(dt) {
  boss.x = bossHomeX;
  boss.y = seaY - 32 * k;
  boss.hurt = Math.max(0, boss.hurt - dt * 4.4);

  // blinking
  if (boss.eyeBlink > 0) {
    boss.eyeBlink = Math.max(0, boss.eyeBlink - dt);
  } else {
    boss.nextBlink -= dt;
    if (boss.nextBlink <= 0) { boss.eyeBlink = 0.15; boss.nextBlink = rand(2.0, 5.0); }
  }

  // mouth opening
  let mouthTarget = 0.06 + 0.04 * Math.sin(t * 0.9);
  if (boss.state === 'spit' && boss.spit) mouthTarget = boss.spit.time < boss.spit.wind + boss.spit.times[boss.spit.times.length - 1] + 0.1 ? 1.0 : 0.25;
  else if (boss.state === 'roar') mouthTarget = 1.0;
  else if (boss.state === 'dying') mouthTarget = 0.4;
  else if (boss.state === 'slam') mouthTarget = 0.3;
  boss.mouth += (mouthTarget - boss.mouth) * Math.min(1, dt * (mouthTarget > boss.mouth ? 13 : 6));
  if (boss.mouth < 0) boss.mouth = 0;

  // roar intensity
  if (boss.state === 'roar') {
    const denom = (state === 'playing') ? (ROAR_TIME + 0.08) : 1.6;
    const stv = (state === 'playing') ? boss.st : 0.1;
    boss.roarA = Math.pow(clamp(1 - stv / denom, 0, 1), 0.55);
  } else {
    boss.roarA = Math.max(0, boss.roarA - dt * 2.6);
  }

  // forward lunge toward the ship (kept clear of the deck edge)
  let vxWant = 0;
  if (state === 'title') vxWant = Math.sin(t * 0.6) * 7 * k;
  else if (boss.state === 'slam') vxWant = boss.slam && boss.slam.hit ? -50 * k : -82 * k;
  else if (boss.state === 'sweep') vxWant = boss.sweep && boss.sweep.time > boss.sweep.wind ? -100 * k : -66 * k;
  else if (boss.state === 'spit') vxWant = -62 * k;
  else if (boss.state === 'roar') vxWant = -24 * k + Math.sin(t * 40) * 6 * k;
  else if (boss.state === 'dying') vxWant = 0;
  else vxWant = Math.sin(t * 0.7) * 10 * k;
  if (state !== 'playing' && state !== 'ending') vxWant = Math.sin(t * 0.6) * 7 * k;
  const maxLungeX = Math.max(ship.x + 254 * shipScale * Math.cos(ship.rot) + 36 * k + 96 * bossScale, bossHomeX - 140 * k);
  const desiredX = clamp(bossHomeX + vxWant, bossHomeX - 150 * k, bossHomeX + 40 * k);
  const lungeX = clamp(Math.min(desiredX, maxLungeX), bossHomeX - 150 * k, bossHomeX + 40 * k);
  const vxTarget = lungeX - bossHomeX;
  boss.vx += (vxTarget - boss.vx) * Math.min(1, dt * (boss.state === 'slam' || boss.state === 'sweep' ? 8.5 : 4.6));
  boss.vy += (Math.sin(t * 0.9 + 0.6) * 3.2 * k - boss.vy) * Math.min(1, dt * 3);
}

/* ------------------------------ Damage, phases & endings ------------------------------ */
function damageBoss(amount, opt = {}) {
  if (state !== 'playing' || !bossHittable()) return 0;
  const dealt = Math.min(boss.hp, amount);
  if (dealt <= 0) return 0;
  boss.hp = Math.max(0, boss.hp - amount);
  boss.hurt = 1;
  combo += 1;
  comboTimer = COMBO_TIME;
  maxCombo = Math.max(maxCombo, combo);
  const base = opt.score !== undefined ? opt.score : (opt.weak ? 130 : opt.kind === 'bullet' ? 14 : 48);
  const gain = Math.round(base * comboMult());
  score += gain;
  const pos = bossPos();
  const x = opt.x !== undefined ? opt.x : pos.x;
  const y = opt.y !== undefined ? opt.y : pos.y - 100 * bossScale;
  if (opt.weak) {
    addFloat(opt.label || 'CHÍ MẠNG!', x, y - 24 * k, '#ffe27a', fpx(19), { life: 1.05, vy: -56 * k });
    addFloat('+' + fmt(gain), x, y - 2 * k, '#fff3d0', fpx(15), { life: 0.95 });
  } else {
    addFloat('+' + fmt(gain), x, y, opt.kind === 'bullet' ? '#ffe4a8' : '#fff5dc', fpx(opt.kind === 'bullet' ? 13 : 16), { life: 0.72 });
  }
  bumpComboPill();
  if (boss.hp <= 0) {
    syncHUD();
    startDying();
    return dealt;
  }
  const p2 = boss.maxHp * 2 / 3, p3 = boss.maxHp / 3;
  if (boss.phase === 1 && boss.hp <= p2) enterPhase(2);
  else if (boss.phase === 2 && boss.hp <= p3) enterPhase(3);
  syncHUD();
  return dealt;
}

function enterPhase(np) {
  boss.phase = np;
  boss.state = 'roar'; boss.st = 0;
  boss.slam = null; boss.sweep = null; boss.spit = null; boss.queue = [];
  boss.mouth = 1; boss.roarA = 1; boss.hurt = 1;
  clearGlobsWithPoof();
  shake = Math.max(shake, 13 * k);
  hitPause = Math.max(hitPause, 0.08);
  screenFlash = { a: Math.max(screenFlash.a, 0.32), r: 255, g: 150, b: 120 };
  triggerLightning(true);
  Sound.play('roar');
  Sound.play('wave');
  const subs = {
    2: 'Nọc độc dâng trào — nó lùi sâu hơn, phun nhiều mực hơn và ra đòn nhanh hơn!',
    3: 'Bóng tối cuồng nộ — mọi đòn đánh đều dồn dập, đừng để mất nhịp!'
  };
  showToast('GIAI ĐOẠN ' + ['I', 'II', 'III'][np - 1], subs[np] || '', 'phase', 2700);
  addFloat('GIAI ĐOẠN ' + ['I', 'II', 'III'][np - 1] + '!', bossPos().x - 40 * bossScale, bossPos().y - 150 * bossScale, '#ffd98f', fpx(21), { life: 1.25, vy: -42 * k });
  syncHUD();
}

function startDying() {
  boss.hp = 0;
  boss.state = 'dying'; boss.dyingT = 0; boss.st = 0;
  boss.slam = null; boss.sweep = null; boss.spit = null; boss.queue = [];
  boss.mouth = 0.85; boss.roarA = 0.8; boss.hurt = 1;
  clearGlobsWithPoof();
  hitPause = Math.max(hitPause, 0.12);
  shake = Math.max(shake, 15 * k);
  screenFlash = { a: Math.max(screenFlash.a, 0.42), r: 255, g: 235, b: 210 };
  triggerLightning(true);
  Sound.play('roar');
  Sound.play('slam');
  showToast('THỦY QUÁI SUY VONG!', 'Bóng tối đang rút khỏi mặt biển', 'good', 2500);
  syncHUD();
}

function hurtPlayer(dmg, sourceX, label) {
  if (state !== 'playing' || player.invuln > 0 || player.dead || debugInvincible) return false;
  const px = playerWorldX();
  shipHP = Math.max(0, shipHP - dmg);
  ship.hit = 1;
  ship.rockV += (player.lx >= ((sourceX - ship.x) / (shipScale * Math.cos(ship.rot))) ? 1 : -1) * 0.5;
  player.invuln = 1.15;
  player.hurt = 0.3;
  player.swing = -1; player.swingBossHit = false; player.swingTipHit = false;
  player.vx = (px >= sourceX - 10 * k ? 1 : -1) * 235;
  if (player.h < 2) { player.vy = 235 * k; player.h = 0.5; player.wasAir = true; }
  combo = 0; comboTimer = 0;
  shake = Math.max(shake, 9 * k);
  hitPause = Math.max(hitPause, 0.05);
  screenFlash = { a: Math.max(screenFlash.a, 0.2), r: 255, g: 72, b: 84 };
  Sound.play('hurt');
  Sound.play('shipHit');
  const fy = playerFootY() - 38 * k;
  sparkBurst(px, fy, 14, '255,96,108', 330 * k, { life: 0.45, size: 3 * k });
  ringBurst(px, fy, 16 * k, 58 * k, '255,112,122', 0.3);
  addFloat('-' + dmg, px, fy - 48 * k, '#ff9aa2', fpx(18), { life: 0.9 });
  addFloat('TRÚNG ' + (label || 'ĐÒN') + '!', px, fy - 78 * k, '#ffb8bf', fpx(12), { life: 0.85, vy: -42 * k });
  const prevCrew = crew;
  crew = shipHP <= 0 ? 0 : shipHP > 66 ? 3 : shipHP > 33 ? 2 : 1;
  if (crew < prevCrew) {
    addFloat('THỦY THỦ NGÃ XUỐNG!', clamp(px, 110, W - 110), fy - 104 * k, '#ffd28a', fpx(14), { life: 1.2, vy: -40 * k });
    Sound.play('splash');
    sparkBurst(clamp(px, 20, W - 20), seaY, 12, '160,220,250', 260 * k, { dir: -Math.PI / 2, spread: 1.6, life: 0.55, size: 3 * k });
  }
  bumpComboPill();
  syncHUD();
  if (shipHP <= 0) startEnding(false);
  return true;
}

function startEnding(win) {
  if (state !== 'playing' && state !== 'ending') return;
  if (state === 'ending') return;
  setState('ending');
  ending = { win, t: 0, shown: false };
  hitPause = 0;
  hideToast();
  hintUntil = 0;
  dom.hint.classList.add('is-hidden');
  setHudVisible(false);
  showScreen(null);
  releaseAllPointers();
  clearInputs();
  player.swing = -1; player.swingBossHit = false; player.swingTipHit = false;
  player.swingId++;
  boss.slam = null; boss.sweep = null; boss.spit = null; boss.queue = [];
  if (win) {
    clearGlobsWithPoof();
    Sound.play('victory');
  } else {
    bullets.length = 0;
    clearGlobsWithPoof();
    player.dead = true;
    player.invuln = 0;
    player.hurt = 0.3;
    boss.state = 'roar'; boss.st = 0; boss.mouth = 1; boss.roarA = 1;
    Sound.play('defeat');
    Sound.play('roar');
    screenFlash = { a: Math.max(screenFlash.a, 0.22), r: 255, g: 62, b: 72 };
    shake = Math.max(shake, 12 * k);
    triggerLightning(true);
  }
}

function updateEnding(gdt, rdt) {
  if (!ending) return;
  ending.t += gdt;
  t += gdt;
  if (ending.win) {
    if (boss.state === 'dying' && boss.dyingT < 2.2) {
      boss.dyingT = Math.min(2.2, boss.dyingT + gdt);
      if (chance(0.55)) {
        addP({
          x: boss.x + rand(-105, 105) * bossScale, y: seaY + rand(-18, 22) * k,
          vx: rand(-24, 24) * k, vy: -rand(34, 96) * k, g: -26 * k, drag: 1.1,
          life: rand(0.5, 0.95), size: rand(2, 5) * k,
          color: pick(['150,232,255', '255,134,150', '130,100,225']), shape: 'spark', comp: 'lighter'
        });
      }
      if (chance(0.2)) waterBurst(boss.x + rand(-70, 70) * bossScale, seaY - 4 * k, 3, 0.9);
    }
    updateBullets(gdt);
    if (state === 'ending') {
      // bullets fired just before victory still fade out naturally
    }
  } else {
    sinkT = Math.min(1, sinkT + gdt * (0.24 + sinkT * 0.85));
    if (chance(0.25)) {
      const x = rand(ship.x - 150 * shipScale, ship.x + 300 * shipScale);
      waterBurst(x, seaY - 4 * k, 4, 0.9);
    }
  }
  updateShipBob(gdt);
  updateBossAmbient(gdt);
  updateGlobs(gdt);
  updateEffects(gdt);
  updateAtmosphere(rdt);
  if (ending && !ending.shown && ending.t >= (ending.win ? 1.45 : 2.0)) {
    ending.shown = true;
    showResult(ending.win);
  }
}

function showResult(win) {
  setState('result');
  hideToast();
  dom.hint.classList.add('is-hidden');
  setHudVisible(false);
  releaseAllPointers();
  clearInputs();
  resultBonus = 0;
  if (win) {
    resultBonus = Math.round(Math.max(0, shipHP) * 16 + crew * 260 + Math.max(0, 720 - gameTime) * 2);
    score += resultBonus;
  }
  newRecord = score > bestScore;
  if (newRecord) {
    bestScore = score;
    saveNumber('sod_best', bestScore);
  }
  refreshTitleBest();
  dom.resultCard.classList.toggle('lose', !win);
  dom.resultKicker.innerHTML = '<span class="eyebrow-line"></span>' + (win ? 'CHIẾN THẮNG' : 'THẤT BẠI') + '<span class="eyebrow-line"></span>';
  if (win) {
    dom.resultTitle.innerHTML = 'THỦY QUÁI<br><span>ĐÃ GỤC NGÃ</span>';
    dom.resultDesc.textContent = 'Mặt biển trở lại yên bình. Thưởng chiến thắng +' + fmt(resultBonus) + ' điểm nhờ giữ được con tàu, thủy thủ và chiến đấu nhanh.';
    addFloat('CHIẾN THẮNG!', W * 0.5, H * 0.34, '#ffe3a0', fpx(24), { life: 1.8, vy: -34 * k });
  } else {
    dom.resultTitle.innerHTML = 'CON TÀU<br><span>CHÌM TRONG BÓNG TỐI</span>';
    dom.resultDesc.textContent = 'Bóng tối đã nuốt chửng con tàu. Hãy trở lại, né những đòn hiểm và hạ gục Thủy Quái trước khi quá muộn.';
  }
  dom.statScore.textContent = fmt(score);
  dom.statRecord.textContent = newRecord ? 'KỶ LỤC MỚI!' : 'KỶ LỤC ' + fmt(bestScore);
  dom.statTime.textContent = formatTime(gameTime);
  dom.statShip.textContent = Math.max(0, Math.ceil(shipHP)) + '%';
  dom.statCrew.textContent = crew + '/3';
  dom.statCombo.textContent = fmt(maxCombo);
  showScreen('result');
  focusPrimary(dom.againBtn);
  Sound.play('ui');
}

/* ------------------------------ Run flow ------------------------------ */
function resetRun() {
  gameTime = 0; score = 0; displayScore = 0; combo = 0; comboTimer = 0; maxCombo = 0;
  shipHP = SHIP_HP_MAX; crew = 3;
  resultBonus = 0; newRecord = false; bestBefore = bestScore;
  firstHints = { slam: false, spit: false, sweep: false };
  hintUntil = 0; ending = null; sinkT = 0; hitPause = 0; shake = 0;
  flashVeil = 0.8;
  screenFlash = { a: 0, r: 190, g: 220, b: 255 };
  particles.length = 0; floats.length = 0; bullets.length = 0; globs.length = 0; splats.length = 0;
  ship.rock = 0; ship.rockV = 0; ship.hit = 0;
  jumpHeld = false;
  Object.assign(player, {
    lx: 30, vx: 0, vy: 0, h: 0, swing: -1, swingBossHit: false, swingTipHit: false, swingId: 0,
    attackCd: 0, shootCd: 0.22, invuln: 1.0, hurt: 0, recoil: 0, walkT: 0, moving: false,
    wasAir: false, dustT: 0, shootFlash: 0, shootPose: 0, dead: false, glint: 0
  });
  Object.assign(boss, {
    x: bossHomeX, y: seaY - 32 * k, vx: 0, vy: 0, hp: BOSS_HP_MAX, maxHp: BOSS_HP_MAX, phase: 1,
    state: 'idle', st: 0, cd: 1.25, slam: null, sweep: null, spit: null,
    queue: [], queueIdx: 0, mouth: 0, hurt: 0, dyingT: 0, attackCount: 0, lastAttack: '',
    eyeBlink: 0, nextBlink: rand(1.8, 3.2), roarA: 0, grip: 0, glowPulse: 0
  });
  lastTs = performance.now();
}

function startGame() {
  if (state === 'playing' || state === 'ending') return;
  soundReady = true;
  resetRun();
  setState('playing');
  showScreen(null);
  setHudVisible(true);
  hideToast();
  releaseAllPointers();
  clearInputs();
  dom.hint.classList.remove('is-hidden');
  hintUntil = gameTime + 8;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  updateShipBob(0);
  updateBossAmbient(0);
  syncHUD(true);
  Sound.play('start');
  Sound.startAmbience();
  showToast('THỦY QUÁI THỨC TỈNH!', 'Trụ vững trên boong tàu và hạ gục nó qua 3 giai đoạn', 'boss', 2500);
}

function pauseGame() {
  if (state !== 'playing') return;
  setState('paused');
  clearInputs();
  releaseAllPointers();
  hideToast();
  dom.hint.classList.add('is-hidden');
  hintUntil = 0;
  showScreen('pause');
  // Move focus into the dialog so Space / Enter resume instead of hitting the HUD pause button.
  focusPrimary(dom.resumeBtn);
  Sound.play('ui');
}

function resumeGame() {
  if (state !== 'paused') return;
  setState('playing');
  showScreen(null);
  lastTs = performance.now();
  Sound.play('ui');
}

function goTitle() {
  setState('title');
  showScreen('title');
  setHudVisible(false);
  hideToast();
  dom.hint.classList.add('is-hidden');
  hintUntil = 0;
  releaseAllPointers();
  clearInputs();
  ending = null; sinkT = 0; hitPause = 0; shake = 0;
  flashVeil = 0.55;
  screenFlash = { a: 0, r: 190, g: 220, b: 255 };
  particles.length = 0; floats.length = 0; bullets.length = 0; globs.length = 0; splats.length = 0;
  shipHP = SHIP_HP_MAX; crew = 3; score = 0; displayScore = 0; combo = 0; comboTimer = 0; maxCombo = 0; gameTime = 0;
  resultBonus = 0; newRecord = false;
  firstHints = { slam: false, spit: false, sweep: false };
  ship.rock = 0; ship.rockV = 0; ship.hit = 0;
  jumpHeld = false;
  Object.assign(player, {
    lx: 30, vx: 0, vy: 0, h: 0, swing: -1, swingBossHit: false, swingTipHit: false, swingId: 0,
    attackCd: 0, shootCd: 0, invuln: 0, hurt: 0, recoil: 0, walkT: 0, moving: false,
    wasAir: false, dustT: 0, shootFlash: 0, shootPose: 0, dead: false, glint: 0
  });
  Object.assign(boss, {
    x: bossHomeX, y: seaY - 32 * k, vx: 0, vy: 0, hp: BOSS_HP_MAX, maxHp: BOSS_HP_MAX, phase: 1,
    state: 'idle', st: 0, cd: 99, slam: null, sweep: null, spit: null, queue: [], queueIdx: 0,
    mouth: 0.06, hurt: 0, dyingT: 0, attackCount: 0, lastAttack: '', eyeBlink: 0, nextBlink: 2.4, roarA: 0, grip: 0, glowPulse: 0
  });
  updateShipBob(0);
  syncHUD(true);
  refreshTitleBest();
  lastTs = performance.now();
}

function updateShipBob(dt) {
  const target = Math.sin(t * 0.82) * 0.017 - sinkT * 0.092;
  ship.rockV += ((target - ship.rock) * 5.2 - ship.rockV * 2.35) * dt;
  ship.rock += ship.rockV * dt;
  ship.rot = clamp(ship.rock, -0.16, 0.16);
  ship.x = shipBaseX + Math.sin(t * 0.43) * 2.2 * k;
  ship.y = seaY - 40 * k + Math.sin(t * 1.06) * 3.4 * k + Math.sin(t * 0.57 + 1.2) * 1.5 * k + sinkT * 42 * k;
  ship.hit = Math.max(0, ship.hit - dt * 1.8);
}

function updateAtmosphere(dt) {
  if (lightning.timer > 0) {
    lightning.timer = Math.max(0, lightning.timer - dt);
  }
  lightning.next -= dt;
  if (lightning.next <= 0 && lightning.timer <= 0) triggerLightning(false);
  if (shake > 0) shake = Math.max(0, shake - dt * (20 * k + shake * 3.4));
  if (screenFlash.a > 0) screenFlash.a = Math.max(0, screenFlash.a - dt * (0.85 + screenFlash.a * 1.9));
  if (flashVeil > 0) flashVeil = Math.max(0, flashVeil - dt * 2.2);
  if (state === 'playing' && hintUntil > 0 && gameTime >= hintUntil) {
    hintUntil = 0;
    dom.hint.classList.add('is-hidden');
  }
}

function updatePlaying(gdt, rdt) {
  t += gdt;
  gameTime += gdt;
  updateShipBob(gdt);
  updatePlayer(gdt);
  if (state !== 'playing') {
    updateEffects(gdt); updateAtmosphere(rdt); syncHUD();
    return;
  }
  updateBoss(gdt);
  if (state !== 'playing') {
    updateEffects(gdt); updateAtmosphere(rdt); syncHUD();
    return;
  }
  updateBossAmbient(gdt);
  updateBullets(gdt);
  if (state !== 'playing') {
    updateEffects(gdt); updateAtmosphere(rdt); syncHUD();
    return;
  }
  updateGlobs(gdt);
  if (state === 'playing' && combo > 0) {
    comboTimer -= gdt;
    if (comboTimer <= 0) { combo = 0; comboTimer = 0; }
  }
  updateEffects(gdt);
  updateAtmosphere(rdt);
  syncHUD();
}

function updateAmbient(dt) {
  updateShipBob(dt);
  updateBossAmbient(dt);
  player.shootPose = Math.max(0, player.shootPose - dt * 6.5);
  player.recoil = Math.max(0, player.recoil - dt * 9);
  player.hurt = Math.max(0, player.hurt - dt);
  updateEffects(dt);
  updateAtmosphere(dt);
}

/* ------------------------------ World rendering ------------------------------ */
let soundReady = false;
function setState(next) {
  state = next;
  document.body.dataset.state = next;
}
function drawWorld() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#01040c';
  ctx.fillRect(0, 0, W, H);

  const sh = shake;
  const shx = sh > 0.05 ? (Math.random() * 2 - 1) * sh : 0;
  const shy = sh > 0.05 ? (Math.random() * 2 - 1) * sh : 0;
  ctx.save();
  ctx.translate(shx, shy);

  drawSky();
  drawDistant();
  drawSeaBase();
  drawShip();

  // deck-level markings live in ship space
  if (state === 'playing') {
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.rot);
    ctx.scale(shipScale, shipScale);
    drawSlamMarker(shipScale);
    drawSweepTelegraph(shipScale);
    ctx.restore();
  }

  drawSplats();
  drawCrew();
  drawHero();
  drawBoss();
  drawSlamTentacle();
  drawSweepTentacle();
  for (const g of globs) drawGlob(g);
  for (const b of bullets) drawBullet(b);
  drawForegroundSea();
  drawRain(0.42 + (boss.phase - 1) * 0.1 + (boss.state === 'roar' ? 0.2 : 0));
  drawParticles();
  drawFloats();
  ctx.restore();

  // impact flash & transition veil
  if (screenFlash.a > 0.004) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(${screenFlash.r},${screenFlash.g},${screenFlash.b},${clamp(screenFlash.a, 0, 0.82)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  if (flashVeil > 0.004) {
    ctx.fillStyle = `rgba(1,4,12,${clamp(flashVeil, 0, 1)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function frame(ts) {
  requestAnimationFrame(frame);
  if (state === 'paused') return;
  const now = ts || performance.now();
  let dt = (now - lastTs) / 1000;
  lastTs = now;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.05) dt = 0.05;
  if (hitPause > 0) hitPause = Math.max(0, hitPause - dt);
  const slow = hitPause > 0 ? 0.12 : 1;
  const gdt = dt * slow;
  if (state === 'playing') {
    updatePlaying(gdt, dt);
  } else if (state === 'ending') {
    updateEnding(gdt, dt);
  } else {
    t += dt;
    updateAmbient(dt);
  }
  drawWorld();
}

/* ------------------------------ Input ------------------------------ */
const KEY_ACTION = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'jump', KeyW: 'jump', ArrowUp: 'jump',
  KeyJ: 'sword', KeyZ: 'sword', KeyK: 'shoot', KeyX: 'shoot'
};

function releaseAllPointers() {
  for (const b of pointerBindings.values()) {
    b.btn.classList.remove('is-down');
    pad[b.key] = false;
  }
  pointerBindings.clear();
}

function bindHoldButton(btn, key) {
  if (!btn) return;
  const down = e => {
    e.preventDefault();
    e.stopPropagation();
    if (state !== 'playing') return;
    if (e.pointerId !== undefined) {
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const existing = pointerBindings.get(e.pointerId);
      if (existing) existing.btn.classList.remove('is-down');
      pointerBindings.set(e.pointerId, { btn, key });
    }
    pad[key] = true;
    btn.classList.add('is-down');
    syncInput();
  };
  const up = e => {
    const b = pointerBindings.get(e.pointerId);
    if (b) {
      pointerBindings.delete(e.pointerId);
      b.btn.classList.remove('is-down');
      pad[b.key] = false;
    }
    let still = false;
    for (const v of pointerBindings.values()) if (v.key === key) { still = true; break; }
    pad[key] = still;
    if (still) btn.classList.add('is-down');
    syncInput();
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
  btn.addEventListener('contextmenu', e => e.preventDefault());
}

function onKeyDown(e) {
  if (e.code === 'KeyM') {
    if (!e.repeat) toggleMute();
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (e.repeat) return;
    if (state === 'playing') { e.preventDefault(); pauseGame(); return; }
    if (state === 'paused') { e.preventDefault(); resumeGame(); return; }
  }
  const action = KEY_ACTION[e.code];
  const isConfirm = e.code === 'Space' || e.code === 'Enter';
  if (isConfirm && (state === 'title' || state === 'paused' || state === 'result')) {
    const onBtn = e.target && e.target.closest && e.target.closest('button');
    if (onBtn) return; // let the focused button handle it natively
    if (e.repeat) return;
    e.preventDefault();
    if (state === 'title' || state === 'result') startGame();
    else resumeGame();
    return;
  }
  if (!action) return;
  if (state === 'playing') {
    kb[action] = true;
    syncInput();
    e.preventDefault();
  }
}

function onKeyUp(e) {
  const action = KEY_ACTION[e.code];
  if (action && kb[action]) {
    kb[action] = false;
    syncInput();
    if (state === 'playing') e.preventDefault();
  }
}

function bindUi() {
  dom.startBtn.addEventListener('click', () => startGame());
  dom.pauseBtn.addEventListener('click', () => pauseGame());
  dom.resumeBtn.addEventListener('click', () => resumeGame());
  dom.restartBtn.addEventListener('click', () => startGame());
  dom.homeBtn.addEventListener('click', () => goTitle());
  dom.againBtn.addEventListener('click', () => startGame());
  dom.resultHomeBtn.addEventListener('click', () => goTitle());
  dom.muteBtn.addEventListener('click', () => toggleMute());

  bindHoldButton(dom.btnLeft, 'left');
  bindHoldButton(dom.btnRight, 'right');
  bindHoldButton(dom.btnJump, 'jump');
  bindHoldButton(dom.btnSword, 'sword');
  bindHoldButton(dom.btnShoot, 'shoot');

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { if (state === 'playing') pauseGame(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pauseGame();
  });
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 60));
  window.addEventListener('contextmenu', e => {
    if (e.target && e.target.closest && (e.target.closest('.controls') || e.target.id === 'game')) e.preventDefault();
  });
}

function initGame() {
  bestScore = Math.max(0, Math.round(loadNumber('sod_best', 0) || 0));
  bestBefore = bestScore;
  Sound.setMuted(loadNumber('sod_muted', 0) === 1);
  updateMuteButton();
  resize();
  bindUi();
  goTitle();
  lastTs = performance.now();
  requestAnimationFrame(frame);
}

/* ------------------------------ Debug / verification hooks ------------------------------ */
let debugInvincible = false;
window.__SOD__ = {
  start: startGame, pause: pauseGame, resume: resumeGame, title: goTitle,
  hitBoss(n = 20) { return state === 'playing' ? damageBoss(n, { kind: 'debug', score: 0, x: bossPos().x, y: bossPos().y - 90 * bossScale }) : 0; },
  hurt(n = 20, label = 'THỬ') { if (state !== 'playing') return false; player.invuln = 0; return hurtPlayer(n, playerWorldX() + 1, label); },
  phase(p) { if (state === 'playing' && p >= 1 && p <= 3) { boss.phase = Math.max(1, p - 1); boss.hp = boss.maxHp; enterPhase(p); } },
  attack(type) { if (state === 'playing') { boss.state = 'idle'; boss.cd = 0; boss.queue = [type]; } },
  win() { if (state === 'playing') { boss.hp = 0; boss.state = 'dying'; boss.dyingT = 2.2; startEnding(true); } },
  lose() { if (state === 'playing') { shipHP = 0; crew = 0; syncHUD(); startEnding(false); } },
  setInvincible(v) { debugInvincible = !!v; },
  snapshot() {
    return {
      state, shipHP, crew, score, combo, maxCombo, gameTime,
      bossHP: boss.hp, bossPhase: boss.phase, bossState: boss.state,
      bossX: boss.x + boss.vx, bossY: boss.y, playerLx: player.lx, playerH: player.h,
      playerX: playerWorldX(), swing: player.swing, invuln: player.invuln,
      globs: globs.length, bullets: bullets.length, particles: particles.length, splats: splats.length,
      toast: dom.toast.classList.contains('show') ? dom.toastTitle.textContent : '',
      hintVisible: !dom.hint.classList.contains('is-hidden'),
      overlay: {
        title: !dom.titleScreen.classList.contains('is-hidden'),
        pause: !dom.pauseScreen.classList.contains('is-hidden'),
        result: !dom.resultScreen.classList.contains('is-hidden')
      },
      statScore: dom.statScore.textContent, statRecord: dom.statRecord.textContent,
      statTime: dom.statTime.textContent, statShip: dom.statShip.textContent,
      statCrew: dom.statCrew.textContent, statCombo: dom.statCombo.textContent,
      resultTitle: dom.resultTitle.textContent, resultDesc: dom.resultDesc.textContent,
      resultLose: dom.resultCard.classList.contains('lose'),
      kicker: dom.resultKicker.textContent,
      bestScore, resultBonus, newRecord, muted: Sound.isMuted(),
      hudVisible: !dom.hud.classList.contains('is-hidden'),
      controlsVisible: !dom.controls.classList.contains('is-hidden'),
      hintText: dom.hint.textContent.replace(/\s+/g, ' ').trim(),
      bossSt: boss.st, slamHit: !!(boss.slam && boss.slam.hit),
      slamX: boss.slam ? boss.slam.x : null,
      sweepTime: boss.sweep ? boss.sweep.time : null,
      spitFired: boss.spit ? boss.spit.fired : null,
      attackCount: boss.attackCount, lastAttack: boss.lastAttack,
      endingWin: ending ? ending.win : null, endingT: ending ? ending.t : 0,
      playerDead: player.dead,
      activeElement: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : ''
    };
  }
};

initGame();
})();
