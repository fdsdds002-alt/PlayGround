/* Đại Dương Quái Thú – Bình Minh Về Bến
 * Một game hành động 2D thuần Canvas + WebAudio, không phụ thuộc ngoài.
 */
(() => {
  'use strict';

  // ───────────────────────────── DOM & UTILS ─────────────────────────────
  const $ = id => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const overlay = $('overlay');
  const cardBox = $('cardBox');
  const ui = {
    hpBar: $('hpBar'), shBar: $('shBar'), hpTxt: $('hpTxt'), shTxt: $('shTxt'),
    waveTxt: $('waveTxt'), waveSub: $('waveSub'), goldTxt: $('goldTxt'),
    bossBar: $('bossBar'), bossName: $('bossName'), bossPct: $('bossPct'), bossFill: $('bossFill'),
    banner: $('waveBanner'), bannerKicker: $('bannerKicker'), bannerTitle: $('bannerTitle'), bannerSub: $('bannerSub'),
    dashCd: $('dashCd'), volleyCd: $('volleyCd'), shieldCd: $('shieldCd'),
    sndBtn: $('sndBtn'), pauseBtn: $('pauseBtn'), fireBtn: $('fireBtn'),
    joyZone: $('joyZone'), joyBase: $('joyBase'), joyKnob: $('joyKnob'), joyHint: $('joyHint'),
    toast: $('toast')
  };

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const smoothstep = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const easeOut = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
  function vibrate(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (_) {}
  }

  const _rgbCache = new Map();
  function hexRgb(hex) {
    let v = _rgbCache.get(hex);
    if (!v) {
      const n = parseInt(hex.slice(1), 16);
      v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      _rgbCache.set(hex, v);
    }
    return v;
  }
  function mixColor(a, b, k, alpha = 1) {
    const A = hexRgb(a), B = hexRgb(b);
    const c = clamp(k, 0, 1);
    const r = Math.round(lerp(A[0], B[0], c));
    const g = Math.round(lerp(A[1], B[1], c));
    const bl = Math.round(lerp(A[2], B[2], c));
    return alpha >= 1 ? `rgb(${r},${g},${bl})` : `rgba(${r},${g},${bl},${alpha})`;
  }
  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  // ───────────────────────────── AUDIO ─────────────────────────────
  const Sound = {
    ac: null, master: null, enabled: true, noiseBuf: null,
    ensure() {
      try {
        if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume().catch(() => {}); return; }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ac = new AC();
        this.master = this.ac.createGain();
        this.master.gain.value = this.enabled ? 0.55 : 0;
        this.master.connect(this.ac.destination);
        const len = Math.floor(this.ac.sampleRate * 1.2);
        this.noiseBuf = this.ac.createBuffer(1, len, this.ac.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      } catch (_) { this.ac = null; }
    },
    setEnabled(on) {
      this.enabled = on;
      if (!on) { /* keep context alive so toggling back is instant */ }
      if (this.master && this.ac) {
        const t = this.ac.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setTargetAtTime(on ? 0.55 : 0, t, 0.03);
      }
    },
    tone(f1, f2, dur, type = 'sine', vol = 0.07, delay = 0) {
      if (!this.ac || !this.master) return;
      try {
        const t0 = this.ac.currentTime + delay;
        const o = this.ac.createOscillator(), g = this.ac.createGain();
        o.type = type; o.frequency.setValueAtTime(Math.max(1, f1), t0);
        if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.014, dur * 0.25));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(this.master);
        o.start(t0); o.stop(t0 + dur + 0.03);
      } catch (_) {}
    },
    noise(dur, vol = 0.12, freq = 800, q = 0.8, delay = 0, type = 'lowpass') {
      if (!this.ac || !this.master || !this.noiseBuf) return;
      try {
        const t0 = this.ac.currentTime + delay;
        const src = this.ac.createBufferSource(); src.buffer = this.noiseBuf;
        const f = this.ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
        const g = this.ac.createGain();
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f); f.connect(g); g.connect(this.master);
        src.start(t0); src.stop(t0 + dur + 0.02);
      } catch (_) {}
    },
    play(name) {
      if (!this.enabled) return;
      this.ensure();
      if (!this.ac) return;
      switch (name) {
        case 'cannon':
          this.tone(170, 62, 0.15, 'triangle', 0.12);
          this.noise(0.13, 0.16, 760, 0.7); break;
        case 'harpoon':
          this.tone(520, 230, 0.11, 'sawtooth', 0.05);
          this.noise(0.16, 0.1, 1700, 1.2, 0, 'bandpass'); break;
        case 'hit':
          this.tone(340, 170, 0.055, 'triangle', 0.055);
          this.noise(0.045, 0.06, 1500, 0.8, 0, 'bandpass'); break;
        case 'explode':
          this.noise(0.34, 0.24, 520, 0.6);
          this.tone(110, 38, 0.32, 'sine', 0.16); break;
        case 'hurt':
          this.tone(150, 62, 0.22, 'sawtooth', 0.12);
          this.noise(0.16, 0.13, 650, 0.7); break;
        case 'block':
          this.tone(620, 1020, 0.12, 'sine', 0.075);
          this.tone(1240, 1560, 0.1, 'triangle', 0.035, 0.03); break;
        case 'dash':
          this.noise(0.2, 0.11, 1500, 1.2, 0, 'bandpass');
          this.tone(260, 560, 0.16, 'sine', 0.06); break;
        case 'shield':
          this.tone(330, 660, 0.26, 'sine', 0.08);
          this.tone(495, 990, 0.3, 'triangle', 0.045, 0.05); break;
        case 'buy':
          this.tone(660, 660, 0.08, 'triangle', 0.07);
          this.tone(880, 880, 0.1, 'triangle', 0.07, 0.07);
          this.tone(1320, 1320, 0.13, 'sine', 0.045, 0.14); break;
        case 'deny':
          this.tone(140, 100, 0.14, 'square', 0.04); break;
        case 'start':
          [392, 523, 659, 784].forEach((f, i) => this.tone(f, f, 0.2, 'triangle', 0.065, i * 0.085)); break;
        case 'clear':
          [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.06, i * 0.09)); break;
        case 'chime':
          [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.5, 'sine', 0.055, i * 0.15)); break;
        case 'boss':
          this.tone(82, 44, 0.9, 'sawtooth', 0.12);
          this.tone(61, 36, 1.1, 'sine', 0.16, 0.05);
          this.noise(0.7, 0.12, 260, 0.6); break;
        case 'gameover':
          [330, 262, 196, 131].forEach((f, i) => this.tone(f, f * 0.94, 0.42, 'triangle', 0.08, i * 0.2)); break;
        case 'summon':
          this.tone(220, 110, 0.4, 'sawtooth', 0.07);
          this.noise(0.4, 0.08, 380, 0.8); break;
        default: break;
      }
    }
  };

  // ───────────────────────────── ICONS ─────────────────────────────
  const svgWrap = inner => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICONS = {
    compass: svgWrap('<circle cx="12" cy="12" r="8.5"/><path d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1 5.1-2.1z" fill="currentColor" stroke="none"/>'),
    skull: svgWrap('<path d="M12 3.2c-4.4 0-7.4 3-7.4 6.8 0 2.1 1 3.6 2.3 4.6v2.1c0 .9.7 1.6 1.6 1.6h1v1.7h5v-1.7h1c.9 0 1.6-.7 1.6-1.6v-2.1c1.3-1 2.3-2.5 2.3-4.6 0-3.8-3-6.8-7.4-6.8z"/><circle cx="9.2" cy="10.6" r="1.5" fill="currentColor" stroke="none"/><circle cx="14.8" cy="10.6" r="1.5" fill="currentColor" stroke="none"/><path d="M10.7 15.2h2.6"/>'),
    sunrise: svgWrap('<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 4.5v3M4.6 8l2 2M19.4 8l-2 2M2.5 13.5h2.2M19.3 13.5h2.2"/><path d="M8 21.2h8"/>'),
    cannon: svgWrap('<path d="M3.5 15.8l9.8-7.2 3.2 4.2-9 7.2z"/><path d="M15.2 10.5l4.7-3.4.9 1.3-4.2 4.2"/><circle cx="6.8" cy="17.2" r="2.4"/><path d="M18.8 3.6l.8 1.7 1.8.8-1.8.8-.8 1.7-.8-1.7-1.8-.8 1.8-.8.8-1.7z" fill="currentColor" stroke="none"/>'),
    bolt: svgWrap('<path d="M13 2.5L5.5 13h5l-1.2 8.5L18 10h-5.5l.5-7.5z"/>'),
    shield: svgWrap('<path d="M12 3l7 2.7v5.6c0 4.4-2.8 7.8-7 9.7-4.2-1.9-7-5.3-7-9.7V5.7L12 3z"/><path d="M9 12l2.2 2.2L15.2 10"/>'),
    heart: svgWrap('<path d="M12 20.2S4 15.4 4 9.5A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.5c0 5.9-8 10.7-8 10.7z"/><path d="M8.6 12h2.1l1-1.8 1.5 3.4 1.1-1.6h1.7"/>'),
    star: svgWrap('<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8L12 3z"/>')
  };

  // ───────────────────────────── DATA ─────────────────────────────
  const MAX_WAVE = 6;
  const STORAGE_KEY = 'dai-duong-quai-thu-v1';

  const WAVES = [
    { name: 'Đêm Chớm Bão', sub: 'Lũ cua đá kéo vào bờ', pool: ['crab', 'crab', 'crab', 'serpent'], total: 6, gap: 1.55, maxAlive: 2 },
    { name: 'Vực Sâu Thức Giấc', sub: 'Rắn biển trồi lên giữa mưa đêm', pool: ['crab', 'serpent', 'serpent', 'crab'], total: 8, gap: 1.32, maxAlive: 3, elite: 0.08 },
    { name: 'Kraken Cổ Đại', sub: 'Cơn ác mộng dưới đáy đại dương', pool: [], total: 1, gap: 1, maxAlive: 1, boss: true, bossHp: 620 },
    { name: 'Mưa Xoáy Ốc', sub: 'Bầy quái vật điên cuồng', pool: ['crab', 'serpent', 'serpent', 'crab'], total: 11, gap: 1.12, maxAlive: 4, elite: 0.16 },
    { name: 'Giông Tố Cuối Đêm', sub: 'Chân trời đã hửng sắc hồng', pool: ['crab', 'serpent', 'serpent'], total: 13, gap: 1.02, maxAlive: 4, elite: 0.24 },
    { name: 'Thủy Thần Kraken', sub: 'Đêm tàn — trận chiến cuối cùng', pool: [], total: 1, gap: 1, maxAlive: 1, boss: true, bossHp: 1500, adds: true, final: true }
  ];

  const WAVE_DAWN = [0, 0.10, 0.22, 0.36, 0.52, 0.70];

  const ENEMY = {
    crab: { name: 'Cua Đá', hp: 62, speed: 52, radius: 34, gold: 17, dmg: 9 },
    serpent: { name: 'Rắn Biển', hp: 52, speed: 96, radius: 34, gold: 21, dmg: 8 },
    kraken: { name: 'Kraken', hp: 620, speed: 78, radius: 62, gold: 110, dmg: 13 }
  };

  const SHOP_ITEMS = [
    { key: 'dmg', name: 'Đại Bác Thép', icon: 'cannon', desc: '+6 sát thương mỗi phát', max: 8, base: 35, step: 15 },
    { key: 'rate', name: 'Buồm Lửa', icon: 'bolt', desc: 'Nạp đạn nhanh hơn 9%', max: 8, base: 40, step: 18 },
    { key: 'armor', name: 'Giáp Rồng Biển', icon: 'shield', desc: '+18 giáp tối đa & hồi đầy', max: 6, base: 40, step: 14 },
    { key: 'repair', name: 'Sửa Chữa Khẩn Cấp', icon: 'heart', desc: '+45 HP và +30 giáp', max: 999, base: 32, step: 0 }
  ];

  // ───────────────────────────── PERSISTENCE ─────────────────────────────
  let best = { wave: 0, gold: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved && typeof saved === 'object') {
      best.wave = Number(saved.bestWave) || 0;
      best.gold = Number(saved.bestGold) || 0;
      Sound.enabled = saved.sound !== false;
    }
  } catch (_) {}
  function saveBest() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ bestWave: best.wave, bestGold: best.gold, sound: Sound.enabled })); } catch (_) {}
  }

  // ───────────────────────────── VIEW & WORLD STATE ─────────────────────────────
  let w = 0, h = 0, dpr = 1;
  let animTime = 0;
  let world = { horizon: 0, arenaTop: 0, arenaBottom: 0, frontWave: 0, foreWave: 0, shipScale: 1, mobScale: 1 };
  function computeWorld() {
    world.horizon = h * 0.54;
    world.arenaTop = Math.max(world.horizon + 54, h * 0.612);
    world.arenaBottom = Math.min(h * 0.855, h - 72);
    if (world.arenaBottom - world.arenaTop < 80) world.arenaBottom = world.arenaTop + 80;
    world.frontWave = Math.max(world.arenaBottom + 14, h * 0.885);
    world.foreWave = Math.max(world.frontWave + 18, h * 0.945);
    world.shipScale = clamp(Math.min(w, h) / 760, 0.74, 1.0);
    world.mobScale = clamp(Math.min(w, h) / 740, 0.8, 1.0);
  }

  const game = {
    mode: 'menu',            // menu | playing | clearing | shop | paused | ending | victory | gameover | dying
    wave: 1,
    gold: 0,
    elapsed: 0,
    kills: 0,
    waveKills: 0,
    toSpawn: 0,
    spawnTimer: 0,
    bossSpawned: false,
    waveCfg: WAVES[0],
    dawn: 0,
    targetDawn: 0,
    recoil: 0,
    shake: 0,
    hurtFlash: 0,
    lowHpPulse: 0,
    flash: 0,
    lightning: 0,
    lightningTimer: 6,
    boltSeed: 0,
    endingTimer: 0,
    clearTimer: 0,
    dyingTimer: 0,
    fullClear: false,
    bannerTimer: 0,
    shipSink: 0,
    hintUsed: false
  };

  const upgrades = { dmg: 0, rate: 0, armor: 0, repair: 0 };
  const BASE = { dmg: 22, fireRate: 0.28, maxShield: 60, speed: 238, dashCd: 2.2, volleyCd: 4.6, shieldCd: 7.5 };
  const ship = {
    x: 160, y: 420, baseY: 420,
    hp: 100, maxHp: 100, shield: 60, maxShield: 60,
    shieldRegenDelay: 0, invuln: 0,
    fireCd: 0, volleyCd: 0, shieldCd: 0, dashCd: 0, dashTimer: 0,
    dashDirX: 1, dashDirY: 0, shieldTimer: 0, muzzle: 0, tilt: 0,
    aimAngle: -0.03, sailPhase: 0, wakeTimer: 0, smokeTimer: 0, hitBlink: 0,
    facing: 1, moveMag: 0
  };
  const shipDamage = () => BASE.dmg + upgrades.dmg * 6;
  const shipFireRate = () => Math.max(0.115, BASE.fireRate * Math.pow(0.91, upgrades.rate));
  const shipMaxShield = () => BASE.maxShield + upgrades.armor * 18;

  let bullets = [], eBullets = [], monsters = [], particles = [], floatingTexts = [], trailGhosts = [], pickups = [];

  const keys = Object.create(null);
  let holdingFireKey = false, holdingFireTouch = false;

  // ───────────────────────────── BACKGROUND OBJECTS ─────────────────────────────
  const stars = Array.from({ length: 95 }, () => ({
    x: Math.random(), y: Math.random() * 0.9, r: 0.45 + Math.random() * 1.25, p: Math.random() * TAU, big: Math.random() < 0.09
  }));
  const rain = Array.from({ length: 70 }, () => ({
    x: Math.random(), y: Math.random(), l: 9 + Math.random() * 16, v: 0.7 + Math.random() * 0.6, o: 0.4 + Math.random() * 0.6
  }));
  const clouds = Array.from({ length: 8 }, (_, i) => ({
    x: Math.random(), y: 0.06 + Math.random() * 0.34, s: 0.55 + Math.random() * 0.8, v: 0.0035 + Math.random() * 0.006, layer: i % 3
  }));

  // ───────────────────────────── EFFECTS HELPERS ─────────────────────────────
  let toastTimer = 0;
  function showToast(msg) {
    ui.toast.textContent = msg;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1700);
  }

  let bannerTimer = 0;
  function showBanner(kicker, title, sub, boss = false) {
    ui.bannerKicker.textContent = kicker;
    ui.bannerTitle.textContent = title;
    ui.bannerSub.textContent = sub;
    ui.banner.classList.remove('show');
    void ui.banner.offsetWidth;
    ui.banner.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => ui.banner.classList.remove('show'), 2750);
  }

  function addParticle(p) {
    if (particles.length > 380) particles.splice(0, particles.length - 370);
    particles.push(Object.assign({
      x: 0, y: 0, vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: 3, color: '#fff',
      type: 'dot', gravity: 0, drag: 0, rot: 0, vr: 0, grow: 0, bounce: true
    }, p, { maxLife: p.life || 0.5 }));
  }

  function burst(x, y, count, opts = {}) {
    const colors = opts.colors || ['#fde68a', '#fb923c'];
    for (let i = 0; i < count; i++) {
      const a = opts.angle !== undefined ? opts.angle + rand(-(opts.spread ?? 0.6), opts.spread ?? 0.6) : rand(0, TAU);
      const sp = rand(opts.speedMin ?? 40, opts.speedMax ?? 180);
      const life = rand(opts.lifeMin ?? 0.3, opts.lifeMax ?? 0.7);
      addParticle({
        x: x + rand(-(opts.jitter ?? 4), opts.jitter ?? 4), y: y + rand(-(opts.jitter ?? 4), opts.jitter ?? 4),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, size: rand(opts.sizeMin ?? 1.8, opts.sizeMax ?? 4.5),
        color: pick(colors), type: opts.type || 'spark', gravity: opts.gravity ?? 140, drag: opts.drag ?? 1.4
      });
    }
  }

  function splash(x, y, count = 7, up = 120) {
    for (let i = 0; i < count; i++) {
      const a = rand(-Math.PI * 0.88, -Math.PI * 0.12);
      const sp = rand(up * 0.35, up);
      addParticle({
        x: x + rand(-10, 10), y, vx: Math.cos(a) * sp * 0.75, vy: Math.sin(a) * sp,
        life: rand(0.35, 0.7), size: rand(1.5, 3.6), color: pick(['rgba(196,232,255,0.9)', 'rgba(224,244,255,0.85)', 'rgba(125,211,252,0.8)']),
        type: 'foam', gravity: 300, drag: 0.5
      });
    }
  }

  function explode(x, y, scale = 1, colors = ['#fff3b0', '#fbbf24', '#fb923c', '#ef4444']) {
    addParticle({ x, y, type: 'ring', life: 0.38, size: 12 * scale, grow: 190 * scale, color: 'rgba(253, 224, 71, 0.8)' });
    burst(x, y, Math.round(16 * scale), { colors, speedMin: 60 * scale, speedMax: 270 * scale, lifeMin: 0.3, lifeMax: 0.75, sizeMin: 2.2, sizeMax: 5.5 * Math.min(1.5, scale), jitter: 8 * scale });
    for (let i = 0; i < Math.round(5 * scale); i++) {
      addParticle({
        x: x + rand(-14, 14) * scale, y: y + rand(-12, 12) * scale, vx: rand(-28, 28), vy: rand(-48, -12),
        life: rand(0.55, 1.0), size: rand(9, 17) * scale, color: 'rgba(20, 22, 34, 0.5)', type: 'smoke', drag: 1.2, grow: 16
      });
    }
    splash(x, y + 10, Math.round(6 * scale), 150 * scale);
  }

  function addText(x, y, txt, color = '#fde047', opts = {}) {
    if (floatingTexts.length > 38) floatingTexts.shift();
    const life = opts.life ?? 0.95;
    floatingTexts.push({
      x, y, txt, color, life, maxLife: life, size: opts.size ?? 15, weight: opts.weight ?? 800,
      vy: opts.vy ?? -38, stroke: opts.stroke ?? 'rgba(2, 8, 20, 0.78)'
    });
  }

  function shockwave(x, y, life, size, grow, color) {
    addParticle({ x, y, type: 'ring', life, size, grow, color });
  }

  // ───────────────────────────── INPUT: SOUND / PAUSE / KEYS ─────────────────────────────
  function refreshSoundBtn() {
    ui.sndBtn.classList.toggle('muted', !Sound.enabled);
    ui.sndBtn.setAttribute('aria-label', Sound.enabled ? 'Tắt âm thanh' : 'Bật âm thanh');
  }
  ui.sndBtn.addEventListener('click', () => {
    Sound.ensure();
    Sound.setEnabled(!Sound.enabled);
    refreshSoundBtn();
    saveBest();
    if (Sound.enabled) Sound.play('buy');
  });
  ui.pauseBtn.addEventListener('click', () => {
    if (game.mode === 'playing') pauseGame();
    else if (game.mode === 'paused') resumeGame();
  });

  function pauseGame() {
    if (game.mode !== 'playing') return;
    game.mode = 'paused';
    resetControls();
    showPauseOverlay();
  }
  function resumeGame() {
    if (game.mode !== 'paused') return;
    Sound.ensure();
    hideOverlay();
    game.mode = 'playing';
    last = performance.now();
  }

  function togglePause() {
    if (game.mode === 'playing') pauseGame();
    else if (game.mode === 'paused') resumeGame();
  }

  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    const playing = game.mode === 'playing';
    if (playing && (k === ' ' || k.startsWith('arrow'))) e.preventDefault();
    keys[k] = true;
    if (!playing) {
      if ((k === 'p' || k === 'escape') && game.mode === 'paused') { e.preventDefault(); resumeGame(); }
      return;
    }
    if (k === ' ') {
      holdingFireKey = true;
      if (!e.repeat) { Sound.ensure(); fireCannon(); }
    } else if (k === 'shift') {
      if (!e.repeat) triggerDash();
    } else if (k === 'q') {
      if (!e.repeat) triggerVolley();
    } else if (k === 'e') {
      if (!e.repeat) triggerShield();
    } else if (k === 'p' || k === 'escape') {
      if (!e.repeat) pauseGame();
    }
  });
  window.addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    keys[k] = false;
    if (k === ' ') holdingFireKey = false;
  });
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    holdingFireKey = false;
    holdingFireTouch = false;
    ui.fireBtn.classList.remove('firing');
    releaseJoystick();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.mode === 'playing') pauseGame();
  });

  // ───────────────────────────── INPUT: JOYSTICK ─────────────────────────────
  let joyId = null, joyOrigin = { x: 0, y: 0 }, joyVec = { x: 0, y: 0 }, sprintLock = false;
  const JOY_R = 44, JOY_DEAD = 0.14;
  const joyZone = ui.joyZone, joyBase = ui.joyBase, joyKnob = ui.joyKnob, joyHint = ui.joyHint;

  function paintJoystick(kx, ky) {
    joyKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
    joyBase.classList.toggle('sprint', sprintLock);
  }
  function releaseJoystick() {
    if (joyId !== null) {
      try { joyZone.releasePointerCapture(joyId); } catch (_) {}
    }
    joyId = null; joyVec.x = 0; joyVec.y = 0; sprintLock = false;
    joyBase.classList.remove('active', 'sprint');
  }
  function resetControls() {
    releaseJoystick();
    holdingFireKey = false; holdingFireTouch = false;
    ui.fireBtn.classList.remove('firing');
  }

  joyZone.addEventListener('pointerdown', e => {
    if (joyId !== null || game.mode !== 'playing') return;
    e.preventDefault();
    Sound.ensure();
    joyId = e.pointerId;
    try { joyZone.setPointerCapture(joyId); } catch (_) {}
    const half = 66;
    joyOrigin.x = clamp(e.clientX, half, Math.max(half, w - half));
    joyOrigin.y = clamp(e.clientY, half, Math.max(half, h - half));
    joyBase.style.left = joyOrigin.x + 'px';
    joyBase.style.top = joyOrigin.y + 'px';
    joyBase.classList.add('active');
    sprintLock = false; joyVec.x = 0; joyVec.y = 0;
    joyHint.classList.add('used');
    paintJoystick(0, 0);
  });

  joyZone.addEventListener('pointermove', e => {
    if (e.pointerId !== joyId) return;
    e.preventDefault();
    const dx = e.clientX - joyOrigin.x, dy = e.clientY - joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_R * 1.24) sprintLock = true;
    else if (dist < JOY_R * 0.82) sprintLock = false;
    const cl = dist > JOY_R ? JOY_R / dist : 1;
    paintJoystick(dx * cl, dy * cl);
    const mag = Math.min(1, dist / JOY_R);
    if (mag < JOY_DEAD) { joyVec.x = 0; joyVec.y = 0; return; }
    const scaled = (mag - JOY_DEAD) / (1 - JOY_DEAD);
    joyVec.x = (dx / (dist || 1)) * scaled;
    joyVec.y = (dy / (dist || 1)) * scaled;
  });
  const endJoy = e => {
    if (joyId === null || e.pointerId !== joyId) return;
    releaseJoystick();
  };
  joyZone.addEventListener('pointerup', endJoy);
  joyZone.addEventListener('pointercancel', endJoy);
  joyZone.addEventListener('lostpointercapture', () => { if (joyId !== null) releaseJoystick(); });

  // ───────────────────────────── INPUT: ACTION BUTTONS ─────────────────────────────
  const bindSkill = (btn, fn) => {
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      Sound.ensure();
      fn();
    });
    btn.addEventListener('click', e => {
      if (e.detail === 0) { Sound.ensure(); fn(); } // keyboard activation
    });
  };
  bindSkill($('dashBtn'), () => triggerDash());
  bindSkill($('volleyBtn'), () => triggerVolley());
  bindSkill($('shieldBtn'), () => triggerShield());

  ui.fireBtn.addEventListener('pointerdown', e => {
    e.preventDefault();
    Sound.ensure();
    try { ui.fireBtn.setPointerCapture(e.pointerId); } catch (_) {}
    holdingFireTouch = true;
    ui.fireBtn.classList.add('firing');
    fireCannon();
  });
  const stopFireTouch = () => { holdingFireTouch = false; ui.fireBtn.classList.remove('firing'); };
  ui.fireBtn.addEventListener('pointerup', stopFireTouch);
  ui.fireBtn.addEventListener('pointercancel', stopFireTouch);
  ui.fireBtn.addEventListener('lostpointercapture', stopFireTouch);
  ui.fireBtn.addEventListener('click', e => { if (e.detail === 0) { Sound.ensure(); fireCannon(); } });

  // ───────────────────────────── SHIP ACTIONS ─────────────────────────────
  const shipRenderY = () => ship.y + Math.sin(animTime * 2.1 + 0.6) * 3.4 * world.shipScale;

  function getInputVector() {
    let mx = joyVec.x, my = joyVec.y;
    if (keys['a'] || keys['arrowleft']) mx -= 1;
    if (keys['d'] || keys['arrowright']) mx += 1;
    if (keys['w'] || keys['arrowup']) my -= 1;
    if (keys['s'] || keys['arrowdown']) my += 1;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    return { x: mx, y: my, len: Math.min(1, len) };
  }

  function acquireAim() {
    const sx = ship.x + 46 * world.shipScale, sy = shipRenderY() - 7 * world.shipScale;
    let target = null, bestScore = Infinity;
    for (const m of monsters) {
      if (m.dead || m.x < sx + 14) continue;
      const dx = m.x - sx, dy = m.renderY - sy;
      const d = Math.hypot(dx, dy);
      const score = d + Math.abs(dy) * 0.55;
      if (score < bestScore) { bestScore = score; target = m; }
    }
    if (!target) return -0.04;
    return clamp(Math.atan2(target.renderY - sy, target.x - sx), -0.86, 0.86);
  }

  function fireCannon() {
    if (game.mode !== 'playing' || ship.fireCd > 0) return;
    ship.fireCd = shipFireRate();
    game.recoil = 9; ship.muzzle = 0.085;
    const ang = acquireAim();
    const sx = ship.x + 47 * world.shipScale, sy = shipRenderY() - 8 * world.shipScale;
    bullets.push({
      x: sx, y: sy, px: sx, py: sy, vx: Math.cos(ang) * 790, vy: Math.sin(ang) * 790,
      dmg: shipDamage(), r: 7, type: 'cannon', life: 1.55, trailT: 0
    });
    burst(sx + 6, sy, 4, { colors: ['#fff7cc', '#fde68a', '#fb923c'], speedMin: 40, speedMax: 170, angle: ang, spread: 0.45, lifeMin: 0.12, lifeMax: 0.28, sizeMin: 1.5, sizeMax: 3.2, gravity: 20, jitter: 2 });
    Sound.play('cannon');
    if (Math.random() < 0.25) splash(sx + 10, shipRenderY() + 14, 2, 70);
  }

  function triggerDash() {
    if (game.mode !== 'playing' || ship.dashCd > 0) return;
    ship.dashCd = BASE.dashCd;
    ship.dashTimer = 0.2;
    ship.invuln = Math.max(ship.invuln, 0.3);
    const inp = getInputVector();
    if (inp.len > 0.18) {
      const l = Math.hypot(inp.x, inp.y) || 1;
      ship.dashDirX = inp.x / l; ship.dashDirY = inp.y / l;
    } else {
      ship.dashDirX = 0.74; ship.dashDirY = -0.67;
    }
    trailGhosts = trailGhosts.filter(g => g.life > 0.05);
    burst(ship.x - 18, shipRenderY() + 12, 12, { colors: ['#bae6fd', '#7dd3fc', '#e0f2fe'], speedMin: 50, speedMax: 190, angle: Math.atan2(-ship.dashDirY, -ship.dashDirX), spread: 0.6, lifeMin: 0.25, lifeMax: 0.55, type: 'spark', gravity: 0, jitter: 8 });
    shockwave(ship.x, shipRenderY(), 0.28, 16, 150, 'rgba(125, 211, 252, 0.65)');
    addText(ship.x, ship.y - 64 * world.shipScale, 'LƯỚT!', '#7dd3fc', { size: 13, life: 0.6, vy: -24 });
    Sound.play('dash'); vibrate(12);
  }

  function triggerVolley() {
    if (game.mode !== 'playing' || ship.volleyCd > 0) return;
    ship.volleyCd = BASE.volleyCd;
    ship.muzzle = 0.11; game.recoil = 6;
    const ang = acquireAim();
    const sx = ship.x + 47 * world.shipScale, sy = shipRenderY() - 8 * world.shipScale;
    for (let i = -2; i <= 2; i++) {
      const a = ang + i * 0.135;
      const sp = 780 - Math.abs(i) * 18;
      bullets.push({
        x: sx, y: sy, px: sx, py: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        dmg: shipDamage() * 0.72, r: 6, type: 'harpoon', life: 1.45, trailT: 0
      });
    }
    burst(sx, sy, 10, { colors: ['#fef3c7', '#fbbf24', '#fb923c', '#7dd3fc'], speedMin: 60, speedMax: 230, angle: ang, spread: 0.55, lifeMin: 0.18, lifeMax: 0.42, type: 'spark', gravity: 10, jitter: 3 });
    Sound.play('harpoon'); vibrate(16);
    addText(ship.x, ship.y - 66 * world.shipScale, 'MƯA LAO!', '#fde68a', { size: 14, life: 0.65, vy: -26 });
  }

  function triggerShield() {
    if (game.mode !== 'playing' || ship.shieldCd > 0) return;
    ship.shieldCd = BASE.shieldCd;
    ship.shieldTimer = 3.2;
    ship.shield = Math.min(ship.maxShield, ship.shield + 22);
    shockwave(ship.x, shipRenderY() - 8, 0.45, 26, 180, 'rgba(125, 211, 252, 0.75)');
    burst(ship.x, shipRenderY() - 8, 14, { colors: ['#e0f2fe', '#7dd3fc', '#818cf8'], speedMin: 70, speedMax: 190, lifeMin: 0.3, lifeMax: 0.6, type: 'spark', gravity: -20, jitter: 14 });
    addText(ship.x, ship.y - 72 * world.shipScale, 'KHIÊN!', '#7dd3fc', { size: 15, life: 0.8, vy: -26 });
    Sound.play('shield'); vibrate(14);
  }

  function hurtShip(amount) {
    if (game.mode !== 'playing') return;
    if (ship.shieldTimer > 0) {
      addText(ship.x, shipRenderY() - 58, 'CHẶN!', '#7dd3fc', { size: 13, life: 0.55, vy: -30 });
      burst(ship.x, shipRenderY() - 10, 5, { colors: ['#bae6fd', '#38bdf8'], speedMin: 60, speedMax: 160, lifeMin: 0.18, lifeMax: 0.4, type: 'spark', gravity: 0, jitter: 10 });
      Sound.play('block');
      return;
    }
    if (ship.invuln > 0) return;
    let dmg = Math.max(1, Math.round(amount));
    const absorbed = Math.min(ship.shield, dmg);
    ship.shield -= absorbed;
    const hpLoss = dmg - absorbed;
    ship.hp = Math.max(0, ship.hp - hpLoss);
    ship.invuln = 0.5;
    ship.shieldRegenDelay = 5.2;
    ship.hitBlink = 0.5;
    game.hurtFlash = Math.max(game.hurtFlash, hpLoss > 0 ? 0.62 : 0.3);
    game.shake = Math.max(game.shake, hpLoss > 0 ? 11 : 5);
    addText(ship.x, shipRenderY() - 60, `-${dmg}${hpLoss === 0 ? ' GIÁP' : ''}`, hpLoss === 0 ? '#7dd3fc' : '#fecaca', { size: hpLoss > 0 ? 17 : 13, life: 0.9, vy: -32 });
    burst(ship.x, shipRenderY() - 8, hpLoss > 0 ? 10 : 6, { colors: hpLoss > 0 ? ['#fecaca', '#f87171', '#fca5a5'] : ['#bae6fd', '#60a5fa'], speedMin: 40, speedMax: 170, lifeMin: 0.25, lifeMax: 0.55, type: 'spark', gravity: 80, jitter: 12 });
    if (hpLoss > 0) { Sound.play('hurt'); vibrate(28); } else { Sound.play('hit'); vibrate(8); }
    if (ship.hp <= 0) startDying();
  }

  // ───────────────────────────── ENEMY SPAWNING & ATTACKS ─────────────────────────────
  let monsterId = 0;
  function laneY() {
    let bestY = 0, bestGap = -1;
    for (let t = 0; t < 12; t++) {
      const y = rand(world.arenaTop + 26, world.arenaBottom - 14);
      let gap = 9999;
      for (const m of monsters) gap = Math.min(gap, Math.abs(m.baseY - y));
      if (gap > bestGap) { bestGap = gap; bestY = y; }
      if (gap > 62) break;
    }
    return bestY;
  }

  function spawnMonster(type, opts = {}) {
    const def = ENEMY[type];
    const wave = game.wave;
    const hpScale = 1 + (wave - 1) * 0.19;
    const dmgScale = 1 + (wave - 1) * 0.085;
    const elite = type !== 'kraken' && !opts.minion && Math.random() < (opts.eliteChance ?? 0);
    const baseY = opts.y ?? laneY();
    const targetX = opts.targetX ?? (type === 'kraken'
      ? w * 0.765
      : clamp(w * (type === 'serpent' ? rand(0.66, 0.77) : rand(0.64, 0.75)), 0, w - 76));
    const m = {
      id: ++monsterId, type, elite, minion: !!opts.minion || type === 'kraken',
      x: opts.x ?? w + 78, baseY, renderY: baseY, targetX,
      hp: Math.round(def.hp * hpScale * (elite ? 1.65 : 1) * (opts.minion ? 0.8 : 1)),
      speed: def.speed * (elite ? 1.06 : 1) * (opts.minion ? 1.12 : 1),
      radius: def.radius * (elite ? 1.1 : 1),
      gold: Math.round(def.gold * (1 + (wave - 1) * 0.05) * (elite ? 1.65 : 1)),
      dmg: def.dmg * dmgScale * (elite ? 1.22 : 1),
      phase: rand(0, TAU), hitFlash: 0, lastHit: 0, atkTimer: opts.atkTimer ?? rand(1.5, 2.8),
      cast: 0, pattern: 0, ringOffset: rand(0, TAU), addsSpawned: 0, enragedShown: false, dead: false,
      isFinal: false
    };
    m.maxHp = m.hp;
    if (type === 'kraken') {
      const cfg = game.waveCfg;
      m.hp = m.maxHp = Math.round((cfg.bossHp || 620) * (opts.hpMul || 1));
      m.speed = 86; m.radius = 62; m.gold = cfg.final ? 160 : 110; m.dmg = (cfg.final ? 14 : 12) * dmgScale;
      m.isFinal = !!cfg.final; m.baseY = lerp(world.arenaTop, world.arenaBottom, 0.45);
      m.atkTimer = 2.0; m.minion = false;
    }
    monsters.push(m);
    if (!opts.silent) splash(Math.min(m.x, w - 8), baseY + 10, type === 'kraken' ? 18 : 8, type === 'kraken' ? 220 : 130);
    return m;
  }

  function fireEnemyShot(x, y, angle, speed, dmg, type) {
    const r = type === 'ink' ? 9.5 : type === 'claw' ? 7.5 : 7;
    eBullets.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, dmg, type, r,
      life: 7, spin: rand(0, TAU), wobble: rand(0, TAU)
    });
  }

  function enemyAttack(m) {
    const tx = ship.x, ty = shipRenderY() - 6;
    const ox = m.x - (m.type === 'kraken' ? 38 : 24), oy = m.renderY - (m.type === 'kraken' ? 14 : 4);
    const baseAng = Math.atan2(ty - oy, tx - ox);
    m.cast = 0.28;
    if (m.type === 'crab') {
      const sp = 205 + game.wave * 7;
      fireEnemyShot(ox, oy, baseAng, sp, m.dmg, 'claw');
      if (m.elite) {
        fireEnemyShot(ox, oy, baseAng - 0.1, sp, m.dmg * 0.8, 'claw');
        fireEnemyShot(ox, oy, baseAng + 0.1, sp, m.dmg * 0.8, 'claw');
      }
      m.atkTimer = rand(1.85, 2.55) - game.wave * 0.04;
    } else if (m.type === 'serpent') {
      const sp = 238 + game.wave * 6;
      for (let i = -1; i <= 1; i++) fireEnemyShot(ox, oy, baseAng + i * 0.15, sp, m.dmg, 'venom');
      m.atkTimer = Math.max(1.15, rand(1.65, 2.25) - game.wave * 0.04);
    } else {
      const p = m.pattern++ % 3;
      const enraged = m.isFinal && m.hp < m.maxHp * 0.5;
      const speedMul = enraged ? 1.18 : 1;
      if (p === 0) {
        const n = m.isFinal ? 14 : 10;
        m.ringOffset += 0.27;
        for (let i = 0; i < n; i++) {
          const a = m.ringOffset + i * TAU / n;
          fireEnemyShot(m.x - 8, m.renderY - 10, a, (m.isFinal ? 142 : 134) * speedMul, m.dmg, 'ink');
        }
        if (m.isFinal) {
          fireEnemyShot(ox, oy, baseAng, 230 * speedMul, m.dmg * 1.05, 'ink');
          fireEnemyShot(ox, oy, baseAng + 0.12, 230 * speedMul, m.dmg * 1.05, 'ink');
        }
        m.atkTimer = (m.isFinal ? 1.48 : 1.72) * (enraged ? 0.72 : 1) * rand(0.94, 1.06);
      } else if (p === 1) {
        const n = m.isFinal ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const off = (i - (n - 1) / 2) * (m.isFinal ? 0.17 : 0.2);
          fireEnemyShot(ox, oy, baseAng + off, (m.isFinal ? 250 : 228) * speedMul, m.dmg * 1.12, 'ink');
        }
        m.atkTimer = (m.isFinal ? 1.32 : 1.58) * (enraged ? 0.72 : 1) * rand(0.92, 1.08);
      } else {
        const n = 6;
        m.ringOffset -= 0.2;
        for (let i = 0; i < n; i++) {
          const a = m.ringOffset + i * TAU / n + 0.3;
          fireEnemyShot(m.x - 4, m.renderY - 6, a, 176 * speedMul, m.dmg * 0.9, 'ink');
        }
        if (m.isFinal) {
          fireEnemyShot(ox, oy, baseAng - 0.12, 260 * speedMul, m.dmg, 'venom');
          fireEnemyShot(ox, oy, baseAng + 0.12, 260 * speedMul, m.dmg, 'venom');
        }
        m.atkTimer = (m.isFinal ? 1.58 : 1.7) * (enraged ? 0.72 : 1) * rand(0.94, 1.06);
      }
      shockwave(m.x - 16, m.renderY - 6, 0.35, 42, 130, 'rgba(192, 132, 252, 0.5)');
    }
  }

  function damageMonster(m, dmg, bx, by) {
    if (m.dead) return;
    m.hp -= dmg; m.hitFlash = 0.09; m.lastHit = 0.45;
    const hy = m.renderY - (m.type === 'kraken' ? 70 : 34);
    addText(m.x + rand(-9, 9), hy, String(Math.round(dmg)), m.elite ? '#fde68a' : '#fff7d6', { size: m.type === 'kraken' ? 13 : 12, life: 0.52, vy: -26, weight: 800 });
    burst(bx, by, 3, { colors: ['#fff7cc', '#fde68a', '#fbbf24'], speedMin: 40, speedMax: 150, lifeMin: 0.14, lifeMax: 0.32, sizeMin: 1.2, sizeMax: 2.8, gravity: 60, jitter: 4 });
    if (m.hp <= 0) killMonster(m);
  }

  function killMonster(m) {
    if (m.dead) return;
    m.dead = true; m.hp = 0;
    game.gold += m.gold;
    game.kills++; game.waveKills++;
    addText(m.x, m.renderY - (m.type === 'kraken' ? 84 : 34), `+${m.gold} vàng`, '#fde047', { size: m.type === 'kraken' ? 20 : 15, life: 1.05, vy: -42 });
    const coins = m.type === 'kraken' ? 18 : 7;
    for (let i = 0; i < coins; i++) {
      addParticle({ x: m.x + rand(-16, 16), y: m.renderY - rand(0, 24), vx: rand(-110, 110), vy: rand(-230, -80), life: rand(0.45, 0.85), size: rand(2.6, 4.6), color: pick(['#fde047', '#fbbf24', '#fef3c7']), type: 'coin', gravity: 460, drag: 0.2 });
    }
    if (m.type === 'kraken') {
      explode(m.x, m.renderY, 2.7, ['#fff7cc', '#fbbf24', '#fb923c', '#ef4444', '#c084fc']);
      shockwave(m.x, m.renderY, 0.7, 40, 420, 'rgba(253, 224, 71, 0.8)');
      addParticle({ x: m.x, y: m.renderY, type: 'ring', life: 0.95, size: 70, grow: 520, color: 'rgba(192, 132, 252, 0.55)' });
      game.shake = 28; game.flash = 0.35;
      addText(m.x, m.renderY - 104, m.isFinal ? 'KRAKEN BỊ ĐÁNH BẠI!' : 'KRAKEN GỤC NGÃ!', '#fde68a', { size: 24, life: 1.5, vy: -18 });
      Sound.play('explode'); Sound.play('clear'); vibrate([30, 40, 60]);
    } else {
      explode(m.x, m.renderY, m.elite ? 1.15 : 0.8);
      game.shake = Math.max(game.shake, 6);
      Sound.play('explode'); vibrate(14);
    }
  }

  function checkBossSummons(m) {
    if (m.type !== 'kraken' || !m.isFinal || m.dead) return;
    const ratio = m.hp / m.maxHp;
    const thresholds = [0.68, 0.34];
    while (m.addsSpawned < thresholds.length && ratio <= thresholds[m.addsSpawned]) {
      const type = m.addsSpawned === 0 ? 'crab' : 'serpent';
      for (let i = 0; i < 2; i++) {
        const minion = spawnMonster(type, { minion: true, x: w + 54 + i * 44, y: laneY(), targetX: w * (0.62 + i * 0.08), atkTimer: 1.6 + i * 0.4 });
        minion.speed *= 1.1;
      }
      addText(m.x, m.renderY - 96, 'KRAKEN TRIỆU HỒI!', '#f0abfc', { size: 18, life: 1.35, vy: -20 });
      shockwave(m.x, m.renderY, 0.6, 40, 260, 'rgba(192, 132, 252, 0.7)');
      Sound.play('summon'); game.shake = Math.max(game.shake, 12);
      m.addsSpawned++;
    }
    if (!m.enragedShown && ratio <= 0.5) {
      m.enragedShown = true;
      addText(m.x, m.renderY - 96, 'KRAKEN NỔI GIẬN!', '#fda4af', { size: 19, life: 1.35, vy: -20 });
      shockwave(m.x, m.renderY, 0.7, 50, 320, 'rgba(251, 113, 133, 0.7)');
      Sound.play('boss'); game.shake = Math.max(game.shake, 16);
    }
  }

  // ───────────────────────────── GAME FLOW ─────────────────────────────
  function hideOverlay() {
    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
  }
  function showCard(html, cls = '') {
    cardBox.className = `card ${cls}`.trim();
    cardBox.innerHTML = html;
    cardBox.scrollTop = 0;
    overlay.classList.add('show');
    overlay.setAttribute('aria-hidden', 'false');
  }

  function beginWave(n) {
    game.wave = n;
    const cfg = WAVES[n - 1];
    game.waveCfg = cfg;
    game.waveKills = 0;
    game.toSpawn = cfg.total;
    game.bossSpawned = false;
    game.spawnTimer = cfg.boss ? 0.85 : 0.65;
    game.targetDawn = WAVE_DAWN[n - 1];
    eBullets = []; bullets = []; monsters = [];
    showBanner(`Đợt ${n} / ${MAX_WAVE}`, cfg.name, cfg.sub, !!cfg.boss);
  }

  function resetRun(keepUpgrades = false) {
    if (!keepUpgrades) {
      upgrades.dmg = 0; upgrades.rate = 0; upgrades.armor = 0; upgrades.repair = 0;
    }
    upgrades.repair = 0;
    game.gold = 0; game.elapsed = 0; game.kills = 0; game.waveKills = 0;
    game.wave = 1; game.dawn = 0; game.targetDawn = 0; game.fullClear = false;
    game.recoil = 0; game.shake = 0; game.hurtFlash = 0; game.lowHpPulse = 0; game.flash = 0;
    game.lightning = 0; game.lightningTimer = rand(6, 10); game.endingTimer = 0; game.clearTimer = 0;
    game.dyingTimer = 0; game.shipSink = 0; game.newBest = false;
    bullets = []; eBullets = []; monsters = []; particles = []; floatingTexts = []; trailGhosts = []; pickups = [];
    ship.maxHp = 100; ship.hp = 100; ship.maxShield = shipMaxShield(); ship.shield = ship.maxShield;
    ship.x = clamp(w * 0.22, 74, w * 0.38);
    ship.y = lerp(world.arenaTop, world.arenaBottom, 0.62);
    ship.shieldRegenDelay = 0; ship.invuln = 0; ship.fireCd = 0; ship.volleyCd = 0; ship.shieldCd = 0;
    ship.dashCd = 0; ship.dashTimer = 0; ship.shieldTimer = 0; ship.muzzle = 0; ship.tilt = 0;
    ship.wakeTimer = 0; ship.smokeTimer = 0; ship.hitBlink = 0; ship.dashDirX = 0.74; ship.dashDirY = -0.67;
    joyHint.classList.remove('used');
    resetControls();
    hideOverlay();
    document.body.classList.remove('ui-hidden');
    game.mode = 'playing';
    beginWave(1);
    last = performance.now();
  }

  function goMenu() {
    resetControls();
    bullets = []; eBullets = []; monsters = []; particles = []; floatingTexts = []; trailGhosts = []; pickups = [];
    game.mode = 'menu'; game.wave = 1; game.dawn = 0; game.gold = 0; game.fullClear = false;
    game.shake = 0; game.hurtFlash = 0; game.flash = 0; game.lightning = 0;
    ship.x = clamp(w * 0.26, 80, w * 0.4); ship.y = lerp(world.arenaTop, world.arenaBottom, 0.55);
    ship.tilt = 0; ship.shieldTimer = 0; ship.hp = 100; ship.shield = ship.maxShield;
    document.body.classList.add('ui-hidden');
    if (!ui.banner.classList.contains('show')) ui.banner.classList.remove('show');
    showMenuOverlay();
  }

  function bestLineHtml() {
    if (!best.wave) return '';
    return `<p class="best-line">✦ Kỷ lục: Đợt ${best.wave}/${MAX_WAVE} • ${best.gold} vàng ✦</p>`;
  }

  function showMenuOverlay() {
    showCard(`
      <div class="menu-copy">
        <p class="kicker">Hành trình vượt đại dương</p>
        <h1 class="display-title"><span class="t-top">Đại Dương</span><span class="t-gold">Quái Thú</span></h1>
        <p class="subtitle">Bình Minh Về Bến</p>
        <p class="lead">Mưa đêm đang nuốt chửng vùng biển. Lái con tàu gỗ vượt qua <b>6 đợt quái vật</b>, đánh bại hai con Kraken và đưa thủy thủ đoàn về bến cảng đúng lúc <b>bình minh</b>.</p>
      </div>
      <div class="menu-side">
        <div class="menu-features">
          <div class="feature">${ICONS.compass}<b>Lái &amp; Lướt</b><small>Joystick hoặc WASD, Shift để lướt tránh đòn</small></div>
          <div class="feature">${ICONS.skull}<b>6 Đợt Sóng</b><small>Cua đá, rắn biển và 2 trận Kraken khổng lồ</small></div>
          <div class="feature">${ICONS.sunrise}<b>Về Bến</b><small>Tích vàng nâng cấp, trở về khi trời hửng sáng</small></div>
        </div>
        <button class="btn btn-primary" id="startBtn" type="button" aria-label="Start">BẮT ĐẦU HÀNH TRÌNH</button>
        <div class="controls-note">
          <span><kbd>WASD</kbd> / kéo joystick để lái</span>
          <span><kbd>Space</kbd> / nút đỏ để bắn</span>
          <span><kbd>Shift</kbd> · <kbd>Q</kbd> · <kbd>E</kbd> kỹ năng</span>
        </div>
        ${bestLineHtml()}
      </div>
    `, 'menu-card');
    const btn = $('startBtn');
    btn.addEventListener('click', () => {
      Sound.ensure(); Sound.play('start');
      resetRun(false);
    });
    setTimeout(() => { if (game.mode === 'menu' && document.activeElement === document.body) { try { btn.focus({ preventScroll: true }); } catch (_) {} } }, 60);
  }

  function startDying() {
    if (game.mode !== 'playing') return;
    game.mode = 'dying'; game.dyingTimer = 1.15;
    resetControls();
    explode(ship.x, shipRenderY() - 8, 2.1, ['#fff7cc', '#fbbf24', '#fb923c', '#ef4444']);
    shockwave(ship.x, shipRenderY(), 0.65, 30, 300, 'rgba(251, 146, 60, 0.7)');
    game.shake = 26; game.flash = 0.3;
    eBullets = []; bullets = [];
    Sound.play('explode');
    setTimeout(() => { if (game.mode === 'dying' || game.mode === 'gameover') Sound.play('gameover'); }, 380);
    vibrate([40, 30, 80]);
  }

  function recordBest() {
    const improved = game.wave > best.wave || (game.wave === best.wave && game.gold > best.gold);
    if (improved) { best.wave = game.wave; best.gold = game.gold; saveBest(); }
    return improved;
  }

  function fullClear() { return game.wave >= MAX_WAVE && game.fullClear; }

  function startEnding(completed = false) {
    if (game.mode === 'ending' || game.mode === 'victory') return;
    game.fullClear = completed;
    game.mode = 'ending'; game.endingTimer = 0;
    resetControls();
    bullets = []; eBullets = []; monsters = []; pickups = [];
    game.shake = 0; game.hurtFlash = 0; game.flash = 0; game.lightning = 0;
    document.body.classList.add('ui-hidden');
    hideOverlay();
    ui.bossBar.classList.remove('show');
    Sound.play('chime');
  }

  function checkWaveClear() {
    if (game.mode !== 'playing' || game.toSpawn > 0 || monsters.length > 0) return;
    if (game.wave >= MAX_WAVE) { startEnding(true); return; }
    game.mode = 'clearing'; game.clearTimer = 1.05;
    resetControls();
    bullets = []; eBullets = [];
    Sound.play('clear');
    shockwave(ship.x, shipRenderY(), 0.55, 24, 240, 'rgba(253, 224, 71, 0.75)');
    burst(ship.x, shipRenderY() - 12, 22, { colors: ['#fde68a', '#fbbf24', '#fef3c7', '#7dd3fc'], speedMin: 50, speedMax: 230, lifeMin: 0.45, lifeMax: 0.9, type: 'spark', gravity: 70, jitter: 16 });
    addText(ship.x, ship.y - 88 * world.shipScale, `ĐỢT ${game.wave} HOÀN TẤT!`, '#fde68a', { size: 22, life: 1.15, vy: -22, weight: 900 });
  }

  function getItemCost(item) { return item.key === 'repair' ? item.base : item.base + item.step * upgrades[item.key]; }
  function itemState(item) {
    const lvl = upgrades[item.key];
    const maxed = item.key !== 'repair' && lvl >= item.max;
    const cost = getItemCost(item);
    return { lvl, maxed, cost, can: !maxed && game.gold >= cost };
  }

  function renderShop() {
    const nextN = Math.min(MAX_WAVE, game.wave + 1);
    const nextCfg = WAVES[nextN - 1];
    const itemsHtml = SHOP_ITEMS.map(item => {
      const s = itemState(item);
      const costHtml = s.maxed ? '<span class="cost">TỐI ĐA</span>' : `<span class="cost">${s.cost} vàng${s.can ? '' : '<small>thiếu vàng</small>'}</span>`;
      return `<button class="shop-item" type="button" data-up="${item.key}" ${s.can ? '' : 'disabled'}>
        <span class="ico">${ICONS[item.icon]}</span>
        <span class="info"><b>${item.name}${item.key === 'repair' ? '' : `<span class="lvl">Lv.${s.lvl}</span>`}</b><small>${item.desc}</small></span>
        ${costHtml}
      </button>`;
    }).join('');
    const early = game.wave >= 3;
    showCard(`
      <p class="kicker">Sau đợt ${game.wave} / ${MAX_WAVE}</p>
      <h2 class="title">Cửa Hàng Cảng Đêm</h2>
      <div class="shop-head">
        <p class="shop-note">Tích vàng để mua nâng cấp trước khi ra khơi. Nâng cấp được giữ lại khi bắt đầu hải trình mới.</p>
        <div class="purse">Ví vàng <b>${game.gold}</b></div>
      </div>
      <div class="shop-grid">${itemsHtml}</div>
      <button class="btn btn-primary" id="nextWaveBtn" type="button" style="margin-top:11px">Ra khơi — Đợt ${nextN}: ${nextCfg.name}</button>
      ${early ? `<button class="btn btn-secondary" id="sailHomeBtn" type="button" style="margin-top:8px">Về bến lúc bình minh — kết thúc sớm</button>` : ''}
    `, 'shop-card');
    cardBox.querySelectorAll('.shop-item').forEach(btn => {
      btn.addEventListener('click', () => buyItem(btn.dataset.up));
    });
    $('nextWaveBtn').addEventListener('click', () => {
      Sound.ensure(); Sound.play('start');
      hideOverlay();
      game.mode = 'playing';
      beginWave(game.wave + 1);
      resetControls();
      last = performance.now();
    });
    const sail = $('sailHomeBtn');
    if (sail) sail.addEventListener('click', () => { Sound.ensure(); hideOverlay(); startEnding(false); });
  }

  function buyItem(key) {
    const item = SHOP_ITEMS.find(i => i.key === key);
    if (!item) return;
    const s = itemState(item);
    if (!s.can) { Sound.play('deny'); return; }
    game.gold -= s.cost;
    if (key === 'dmg') upgrades.dmg++;
    else if (key === 'rate') upgrades.rate++;
    else if (key === 'armor') { upgrades.armor++; ship.maxShield = shipMaxShield(); ship.shield = ship.maxShield; }
    else if (key === 'repair') { upgrades.repair++; ship.hp = Math.min(ship.maxHp, ship.hp + 45); ship.shield = Math.min(ship.maxShield, ship.shield + 30); }
    Sound.play('buy');
    renderShop();
    updateHud();
  }

  function openShop() {
    game.mode = 'shop';
    resetControls();
    bullets = []; eBullets = [];
    ship.shieldTimer = 0; ship.dashTimer = 0;
    renderShop();
  }

  function showPauseOverlay() {
    showCard(`
      <p class="kicker">Tạm dừng</p>
      <h2 class="title">Neo Tàu Giữa Biển Đêm</h2>
      <p class="lead">Đợt <b>${game.wave}/${MAX_WAVE}</b> • Vàng: <b>${game.gold}</b> • Thời gian: <b>${fmtTime(game.elapsed)}</b></p>
      <div class="ornament">✦</div>
      <div class="btn-row" style="margin-top:16px">
        <button class="btn btn-primary" id="resumeBtn" type="button">TIẾP TỤC HÀNH TRÌNH</button>
        <button class="btn btn-secondary" id="pauseRestartBtn" type="button">Chơi lại từ đầu</button>
      </div>
      <p class="controls-note"><span><kbd>P</kbd> / <kbd>Esc</kbd> để tiếp tục</span></p>
    `);
    $('resumeBtn').addEventListener('click', resumeGame);
    $('pauseRestartBtn').addEventListener('click', () => { Sound.ensure(); resetRun(false); Sound.play('start'); });
    setTimeout(() => { const b = $('resumeBtn'); if (b && game.mode === 'paused') { try { b.focus({ preventScroll: true }); } catch (_) {} } }, 60);
  }

  function showVictoryOverlay() {
    const cleared = fullClear();
    const isNew = recordBest();
    const kicker = cleared ? 'Chiến thắng trọn vẹn' : 'Trở về an toàn';
    const lead = cleared
      ? 'Thủy thần Kraken chìm sâu vào lòng biển. Ánh nắng đầu ngày trải vàng trên mặt nước, thủy thủ đoàn reo hò khi con tàu cập bến an toàn.'
      : `Con tàu kịp quay về bến trước khi đêm bão nuốt chửng đại dương. Hành trình mới chỉ đi qua <b>${game.wave}/${MAX_WAVE}</b> đợt — Kraken vẫn còn ngoài khơi xa.`;
    showCard(`
      <p class="kicker">${kicker}</p>
      <h2 class="title">Bình Minh Về Bến</h2>
      <p class="lead">${lead}</p>
      <div class="results">
        <div class="result-box"><small>VÀNG</small><b class="gold">${game.gold}</b></div>
        <div class="result-box"><small>HP CÒN LẠI</small><b>${Math.ceil(ship.hp)}</b></div>
        <div class="result-box"><small>QUÁI ĐÃ HẠ</small><b>${game.kills}</b></div>
        <div class="result-box"><small>THỜI GIAN</small><b>${fmtTime(game.elapsed)}</b></div>
      </div>
      <div class="ornament">✦</div>
      <div class="btn-row" style="margin-top:14px">
        <button class="btn btn-primary" id="againKeepBtn" type="button">HẢI TRÌNH MỚI — GIỮ NÂNG CẤP</button>
        <button class="btn btn-secondary" id="againFreshBtn" type="button">Chơi lại từ đầu</button>
      </div>
      <p class="best-line">${isNew ? '✦ Kỷ lục mới được ghi danh! ✦' : (best.wave ? `Kỷ lục hiện tại: Đợt ${best.wave}/${MAX_WAVE} • ${best.gold} vàng` : '')}</p>
    `, 'result-card');
    $('againKeepBtn').addEventListener('click', () => { Sound.ensure(); Sound.play('start'); resetRun(true); });
    $('againFreshBtn').addEventListener('click', () => { Sound.ensure(); Sound.play('start'); resetRun(false); });
  }

  function showGameoverOverlay() {
    document.body.classList.add('ui-hidden');
    const isNew = recordBest();
    const tip = game.wave < 3
      ? 'Giữ nút đỏ để bắn liên tục và di chuyển ngang qua lại — đạn quái vật bắn theo hướng cũ, chỉ cần đổi vị trí là tránh được.'
      : 'Khi Kraken xả vòng mực, bật <b>KHIÊN</b> hoặc <b>LƯỚT</b> xuyên qua. Mua <b>Giáp Rồng Biển</b> và <b>Sửa Chữa</b> để trụ lâu hơn.';
    showCard(`
      <p class="kicker">Hải trình khép lại</p>
      <h2 class="title rose">Thuyền Đã Đắm</h2>
      <p class="lead">Sóng đêm đã nhấn chìm con tàu. Thủy thủ đoàn vẫn tin rằng lần ra khơi tiếp theo sẽ đưa họ về bến lúc bình minh.</p>
      <div class="results">
        <div class="result-box"><small>ĐỢT ĐẠT ĐƯỢC</small><b>${game.wave}/${MAX_WAVE}</b></div>
        <div class="result-box"><small>VÀNG</small><b class="gold">${game.gold}</b></div>
        <div class="result-box"><small>QUÁI ĐÃ HẠ</small><b>${game.kills}</b></div>
        <div class="result-box"><small>THỜI GIAN</small><b>${fmtTime(game.elapsed)}</b></div>
      </div>
      <div class="tip-box"><b>Mẹo:</b> ${tip}</div>
      <div class="btn-row" style="margin-top:12px">
        <button class="btn btn-primary" id="retryBtn" type="button">THỬ LẠI TỪ ĐẦU</button>
        <button class="btn btn-ghost" id="toMenuBtn" type="button">Về màn hình chính</button>
      </div>
      <p class="best-line">${isNew ? '✦ Kỷ lục mới: Đợt ' + best.wave + ' • ' + best.gold + ' vàng ✦' : (best.wave ? `Kỷ lục: Đợt ${best.wave}/${MAX_WAVE} • ${best.gold} vàng` : '')}</p>
    `, 'result-card');
    $('retryBtn').addEventListener('click', () => { Sound.ensure(); Sound.play('start'); resetRun(false); });
    $('toMenuBtn').addEventListener('click', () => { Sound.ensure(); goMenu(); });
  }

  // ───────────────────────────── GAMEPLAY UPDATE ─────────────────────────────
  function harborMetrics() {
    const dockX = w * 0.72;
    const dockY = lerp(world.arenaTop, world.arenaBottom, 0.19);
    return {
      dockX, dockY,
      targetX: Math.max(w * 0.56, dockX - 64 * world.shipScale),
      targetY: Math.min(world.arenaBottom - 10, dockY + 52 * world.shipScale)
    };
  }

  function updateEffects(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d; p.vy = p.vy * d + p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const f = floatingTexts[i];
      f.life -= dt; f.y += f.vy * dt; f.vy *= Math.max(0, 1 - dt * 1.6);
      if (f.life <= 0) floatingTexts.splice(i, 1);
    }
    for (let i = trailGhosts.length - 1; i >= 0; i--) {
      trailGhosts[i].life -= dt;
      if (trailGhosts[i].life <= 0) trailGhosts.splice(i, 1);
    }
  }

  function updateShipWake(dt, moving) {
    const s = world.shipScale;
    ship.wakeTimer -= dt * (moving ? 2.4 : 1);
    if (ship.wakeTimer <= 0) {
      ship.wakeTimer = 0.085;
      addParticle({
        x: ship.x - 54 * s + rand(-5, 5), y: shipRenderY() + 13 * s, vx: rand(-34, -12), vy: rand(-16, 5),
        life: rand(0.45, 0.85), size: rand(2.2, 5), color: pick(['rgba(206,236,255,0.55)', 'rgba(125,211,252,0.45)', 'rgba(255,255,255,0.4)']),
        type: 'foam', gravity: -6, drag: 1.0
      });
      if (ship.moveMag > 0.5 && Math.random() < 0.55) {
        addParticle({
          x: ship.x + 52 * s, y: shipRenderY() + 11 * s, vx: rand(8, 42), vy: rand(-48, -14),
          life: rand(0.3, 0.55), size: rand(1.6, 3.2), color: 'rgba(224,244,255,0.72)', type: 'foam', gravity: 210, drag: 0.3
        });
      }
    }
    if (ship.hp / ship.maxHp < 0.36 && ship.hp > 0) {
      ship.smokeTimer -= dt;
      if (ship.smokeTimer <= 0) {
        ship.smokeTimer = rand(0.08, 0.16);
        addParticle({
          x: ship.x + rand(-28, 16) * s, y: shipRenderY() - rand(22, 42) * s, vx: rand(-22, 6), vy: rand(-52, -24),
          life: rand(0.55, 0.95), size: rand(5, 10) * s, color: 'rgba(25, 30, 44, 0.55)', type: 'smoke', drag: 0.8, grow: 15
        });
        if (Math.random() < 0.5) addParticle({
          x: ship.x + rand(-24, 10) * s, y: shipRenderY() - rand(20, 36) * s, vx: rand(-12, 18), vy: rand(-62, -24),
          life: rand(0.3, 0.6), size: rand(1.5, 3), color: pick(['#fb923c', '#fbbf24', '#f87171']), type: 'spark', gravity: -30, drag: 0.6
        });
      }
    }
  }

  function updatePlaying(dt) {
    game.elapsed += dt;
    ship.fireCd = Math.max(0, ship.fireCd - dt);
    ship.volleyCd = Math.max(0, ship.volleyCd - dt);
    ship.shieldCd = Math.max(0, ship.shieldCd - dt);
    ship.dashCd = Math.max(0, ship.dashCd - dt);
    ship.muzzle = Math.max(0, ship.muzzle - dt);
    ship.invuln = Math.max(0, ship.invuln - dt);
    ship.hitBlink = Math.max(0, ship.hitBlink - dt);
    game.recoil = Math.max(0, game.recoil - dt * 58);

    if (ship.shieldTimer > 0) ship.shieldTimer = Math.max(0, ship.shieldTimer - dt);
    if (ship.shieldRegenDelay > 0) ship.shieldRegenDelay -= dt;
    else if (ship.shield < ship.maxShield) ship.shield = Math.min(ship.maxShield, ship.shield + 4.2 * dt);

    const inp = getInputVector();
    if (ship.dashTimer > 0) {
      ship.dashTimer -= dt;
      ship.x += ship.dashDirX * 640 * dt;
      ship.y += ship.dashDirY * 500 * dt;
      ship.moveMag = 1;
      trailGhosts.push({ x: ship.x, y: ship.y, life: 0.24, maxLife: 0.24, tilt: ship.tilt });
      if (trailGhosts.length > 28) trailGhosts.shift();
      if (Math.random() < 0.7) addParticle({
        x: ship.x - 26 * world.shipScale + rand(-8, 8), y: shipRenderY() + rand(-10, 14), vx: rand(-140, -40), vy: rand(-24, 24),
        life: rand(0.18, 0.4), size: rand(1.4, 3), color: pick(['#bae6fd', '#7dd3fc', '#e0f2fe']), type: 'spark', gravity: 0, drag: 2.2
      });
    } else {
      const sprint = joyId !== null && sprintLock ? 1.34 : 1;
      const spd = BASE.speed * sprint * (ship.shieldTimer > 0 ? 1.05 : 1);
      ship.x += inp.x * spd * dt;
      ship.y += inp.y * spd * dt;
      ship.moveMag = inp.len;
    }
    ship.x = clamp(ship.x, 64, w * 0.49);
    ship.y = clamp(ship.y, world.arenaTop, world.arenaBottom);
    const targetTilt = clamp(inp.y * 0.17 + Math.sin(animTime * 1.85) * 0.03, -0.22, 0.22) + (ship.dashTimer > 0 ? ship.dashDirY * 0.14 : 0);
    ship.tilt = lerp(ship.tilt, targetTilt, 1 - Math.exp(-dt * 8));
    updateShipWake(dt, ship.moveMag > 0.2);

    if (holdingFireKey || holdingFireTouch) fireCannon();

    // Spawn wave creatures
    const cfg = game.waveCfg;
    if (game.toSpawn > 0) {
      game.spawnTimer -= dt;
      if (game.spawnTimer <= 0) {
        if (cfg.boss) {
          if (!game.bossSpawned && monsters.length === 0) {
            game.bossSpawned = true; game.toSpawn--;
            const boss = spawnMonster('kraken');
            game.shake = Math.max(game.shake, 12);
            shockwave(boss.x - 40, boss.renderY + 20, 0.8, 40, 320, 'rgba(192, 132, 252, 0.65)');
            Sound.play('boss'); vibrate([25, 40, 35]);
          }
        } else if (monsters.length < cfg.maxAlive) {
          const type = pick(cfg.pool);
          spawnMonster(type, { eliteChance: cfg.elite || 0 });
          game.toSpawn--;
          game.spawnTimer = cfg.gap * rand(0.86, 1.14);
        }
      }
    }

    // Player projectiles
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.px = b.x; b.py = b.y;
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      b.trailT -= dt;
      if (b.trailT <= 0) {
        b.trailT = b.type === 'harpoon' ? 0.035 : 0.055;
        addParticle({
          x: b.x + rand(-2, 2), y: b.y + rand(-2, 2), vx: -b.vx * 0.05 + rand(-10, 10), vy: rand(-12, 12),
          life: rand(0.14, 0.28), size: b.type === 'harpoon' ? rand(2, 3.4) : rand(2.2, 3.8),
          color: b.type === 'harpoon' ? pick(['#7dd3fc', '#bae6fd', '#fde68a']) : pick(['#fbbf24', '#fb923c', '#fde68a']),
          type: 'spark', gravity: 0, drag: 1.6
        });
      }
      let hit = false;
      for (let j = monsters.length - 1; j >= 0; j--) {
        const m = monsters[j];
        if (m.dead) continue;
        const rr = m.radius + b.r * 0.45;
        const mx = (b.x + b.px) * 0.5, my = (b.y + b.py) * 0.5;
        if (Math.hypot(b.x - m.x, b.y - m.renderY) < rr || Math.hypot(mx - m.x, my - m.renderY) < rr) {
          damageMonster(m, b.dmg, b.x, b.y);
          hit = true;
          break;
        }
      }
      if (hit || b.life <= 0 || b.x > w + 50 || b.x < ship.x - 40 || b.y < -40 || b.y > h + 40) bullets.splice(i, 1);
    }
    if (monsters.some(m => m.dead)) {
      monsters = monsters.filter(m => !m.dead);
      checkWaveClear();
      if (game.mode !== 'playing') return;
    }

    // Monsters move & attack
    for (let i = monsters.length - 1; i >= 0; i--) {
      const m = monsters[i];
      if (m.dead) continue;
      m.hitFlash = Math.max(0, m.hitFlash - dt);
      m.lastHit = Math.max(0, m.lastHit - dt);
      m.cast = Math.max(0, m.cast - dt);
      if (m.x > m.targetX) m.x = Math.max(m.targetX, m.x - m.speed * dt);
      if (m.type !== 'kraken') {
        m.baseY += Math.sin(animTime * 0.75 + m.phase) * 9 * dt;
        m.baseY = clamp(m.baseY, world.arenaTop + 14, world.arenaBottom - 6);
      }
      const bobAmp = m.type === 'serpent' ? 20 : m.type === 'kraken' ? 7 : 6;
      m.renderY = clamp(m.baseY + Math.sin(animTime * 1.55 + m.phase) * bobAmp, world.arenaTop - 4, world.arenaBottom + 2);
      if (m.x < w - 3) {
        m.atkTimer -= dt;
        if (m.atkTimer <= 0) enemyAttack(m);
      }
      if (m.type === 'kraken') checkBossSummons(m);
    }

    // Enemy projectiles
    for (let i = eBullets.length - 1; i >= 0; i--) {
      const eb = eBullets[i];
      eb.x += eb.vx * dt; eb.y += eb.vy * dt; eb.life -= dt;
      if (Math.hypot(eb.x - ship.x, eb.y - shipRenderY()) < eb.r + 26) {
        const hitColors = eb.type === 'ink' ? ['#c084fc', '#a855f7', '#e9d5ff'] : eb.type === 'venom' ? ['#5eead4', '#2dd4bf', '#ccfbf1'] : ['#fb923c', '#f87171', '#fde68a'];
        burst(eb.x, eb.y, 6, { colors: hitColors, speedMin: 40, speedMax: 170, lifeMin: 0.2, lifeMax: 0.45, type: 'spark', gravity: 30, jitter: 4 });
        eBullets.splice(i, 1);
        hurtShip(eb.dmg);
        if (game.mode !== 'playing') return;
        continue;
      }
      if (eb.life <= 0 || eb.x < -40 || eb.x > w + 60 || eb.y < -50 || eb.y > h + 50) eBullets.splice(i, 1);
    }

    checkWaveClear();
  }

  function updateClearing(dt) {
    ship.tilt = lerp(ship.tilt, Math.sin(animTime * 1.9) * 0.03, 1 - Math.exp(-dt * 5));
    ship.moveMag = 0;
    updateShipWake(dt, false);
    const inpBefore = joyVec.x; joyVec.x = 0; joyVec.y = 0; // eslint-disable-line no-unused-vars
    game.clearTimer -= dt;
    if (game.clearTimer <= 0) openShop();
  }

  function updateEnding(dt) {
    game.endingTimer += dt;
    const hm = harborMetrics();
    const ease = 1 - Math.exp(-dt * 1.05);
    ship.x = lerp(ship.x, hm.targetX, ease);
    ship.y = lerp(ship.y, hm.targetY, ease);
    ship.tilt = lerp(ship.tilt, Math.sin(animTime * 1.6) * 0.022, 1 - Math.exp(-dt * 3));
    ship.moveMag = 0.6;
    updateShipWake(dt, true);
    if (Math.random() < dt * 7) {
      addParticle({
        x: rand(0, w), y: rand(world.horizon, world.arenaTop), vx: rand(-8, 8), vy: rand(-26, -8),
        life: rand(0.8, 1.5), size: rand(1.5, 3.2), color: 'rgba(255, 236, 179, 0.75)', type: 'spark', gravity: -12, drag: 0.4
      });
    }
    if (game.endingTimer >= 5.2) {
      game.mode = 'victory'; game.dawn = 1;
      showVictoryOverlay();
    }
  }

  function updateDying(dt) {
    game.dyingTimer -= dt;
    game.shipSink = Math.min(1, game.shipSink + dt * 0.95);
    ship.tilt += dt * 0.5;
    updateShipWake(dt, false);
    if (Math.random() < dt * 14) {
      addParticle({
        x: ship.x + rand(-36, 36), y: shipRenderY() - rand(0, 34), vx: rand(-30, 30), vy: rand(-70, -20),
        life: rand(0.5, 1.0), size: rand(6, 13), color: 'rgba(22, 26, 38, 0.55)', type: 'smoke', drag: 0.7, grow: 18
      });
    }
    if (game.dyingTimer <= 0) {
      game.mode = 'gameover';
      showGameoverOverlay();
    }
  }

  function updateEnvironment(dt) {
    if (game.mode === 'ending') {
      game.dawn = Math.min(1, game.dawn + dt * 0.22);
    } else if (game.mode === 'victory') {
      game.dawn = 1;
    } else if (game.mode === 'menu') {
      game.dawn = lerp(game.dawn, 0, 1 - Math.exp(-dt * 2));
    } else if (game.mode !== 'gameover' && game.mode !== 'dying') {
      const rate = game.mode === 'playing' ? 0.4 : 0.6;
      game.dawn += clamp(game.targetDawn - game.dawn, -dt * rate, dt * rate);
    }
    game.shake = Math.max(0, game.shake - dt * 42);
    game.hurtFlash = Math.max(0, game.hurtFlash - dt * 1.9);
    game.flash = Math.max(0, game.flash - dt * 2.3);
    game.lightning = Math.max(0, game.lightning - dt);
    game.lowHpPulse += dt;
    if ((game.mode === 'playing' || game.mode === 'clearing') && game.dawn < 0.4) {
      game.lightningTimer -= dt;
      if (game.lightningTimer <= 0) {
        game.lightningTimer = rand(8, 17);
        game.lightning = 0.26; game.boltSeed = Math.random() * 1000;
      }
    }
  }

  // ───────────────────────────── RENDER: SKY, SEA & HARBOR ─────────────────────────────
  function starPath(cx, cy, spikes, outer, inner, rot = -Math.PI / 2) {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = rot + i * Math.PI / spikes;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function waveY(x, baseY, amp, freq, speed, phase) {
    return baseY + Math.sin(x * freq + animTime * speed + phase) * amp + Math.cos(x * freq * 0.47 - animTime * speed * 0.63 + phase * 1.3) * (amp * 0.42);
  }

  function drawWaveLayer(baseY, amp, freq, speed, phase, color, foamAlpha = 0, foamWidth = 1.8) {
    const step = Math.max(9, w / 110);
    ctx.beginPath();
    ctx.moveTo(0, waveY(0, baseY, amp, freq, speed, phase));
    for (let x = step; x < w; x += step) ctx.lineTo(x, waveY(x, baseY, amp, freq, speed, phase));
    ctx.lineTo(w, waveY(w, baseY, amp, freq, speed, phase));
    ctx.lineTo(w, h + 6); ctx.lineTo(0, h + 6); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    if (foamAlpha > 0.01) {
      ctx.beginPath();
      ctx.moveTo(0, waveY(0, baseY, amp, freq, speed, phase));
      for (let x = step; x <= w; x += step) ctx.lineTo(x, waveY(x, baseY, amp, freq, speed, phase));
      ctx.strokeStyle = `rgba(226, 244, 255, ${foamAlpha})`; ctx.lineWidth = foamWidth; ctx.lineJoin = 'round'; ctx.stroke();
    }
  }

  function drawCloud(cx, cy, s, topColor, bottomColor, alpha) {
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(s, s); ctx.globalAlpha = alpha;
    ctx.fillStyle = bottomColor;
    ctx.beginPath();
    ctx.ellipse(0, 13, 92, 17, 0, 0, TAU);
    ctx.ellipse(-58, 8, 48, 16, 0, 0, TAU);
    ctx.ellipse(60, 9, 54, 16, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = topColor;
    ctx.beginPath();
    ctx.ellipse(-52, 2, 44, 23, 0, 0, TAU);
    ctx.ellipse(-12, -9, 42, 30, 0, 0, TAU);
    ctx.ellipse(32, -2, 46, 25, 0, 0, TAU);
    ctx.ellipse(70, 6, 34, 17, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawSky() {
    const d = clamp(game.dawn, 0, 1), H = world.horizon;
    const g = ctx.createLinearGradient(0, 0, 0, H + 4);
    g.addColorStop(0, mixColor('#020611', '#172967', d));
    g.addColorStop(0.38, mixColor('#05122a', '#5a3a8e', d));
    g.addColorStop(0.68, mixColor('#0a1f3d', '#c94e67', d));
    g.addColorStop(0.88, mixColor('#102e50', '#f28d2f', d));
    g.addColorStop(1, mixColor('#163b5c', '#fde3a0', d));
    ctx.fillStyle = g; ctx.fillRect(-12, -12, w + 24, H + 20);

    // Stars
    const starAlpha = clamp(1 - d * 1.6, 0, 1);
    if (starAlpha > 0.02) {
      for (const s of stars) {
        const a = (0.25 + 0.75 * Math.abs(Math.sin(animTime * 1.1 + s.p))) * starAlpha;
        const sx = s.x * w, sy = s.y * H * 0.94;
        ctx.fillStyle = `rgba(222, 238, 255, ${a.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, TAU); ctx.fill();
        if (s.big) {
          ctx.strokeStyle = `rgba(210, 232, 255, ${(a * 0.55).toFixed(3)})`; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(sx - 7, sy); ctx.lineTo(sx + 7, sy); ctx.moveTo(sx, sy - 7); ctx.lineTo(sx, sy + 7); ctx.stroke();
        }
      }
    }

    // Moon
    const moonAlpha = clamp(1 - d * 2.25, 0, 1);
    if (moonAlpha > 0.01) {
      const mx = w * 0.81, my = H * 0.26, mr = clamp(Math.min(w, h) * 0.05, 21, 42);
      ctx.save(); ctx.globalAlpha = moonAlpha;
      const halo = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 3.6);
      halo.addColorStop(0, 'rgba(175, 208, 255, 0.26)'); halo.addColorStop(1, 'rgba(120, 170, 255, 0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, mr * 3.6, 0, TAU); ctx.fill();
      const mg = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.15, mx, my, mr);
      mg.addColorStop(0, '#f6fbff'); mg.addColorStop(0.65, '#d7e8ff'); mg.addColorStop(1, '#a9c6ea');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(122, 154, 196, 0.28)';
      ctx.beginPath(); ctx.arc(mx - mr * 0.3, my - mr * 0.15, mr * 0.2, 0, TAU); ctx.arc(mx + mr * 0.28, my + mr * 0.24, mr * 0.26, 0, TAU); ctx.arc(mx + mr * 0.12, my - mr * 0.4, mr * 0.11, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // Sun
    if (d > 0.03) {
      const rise = smoothstep(0.18, 1, d);
      const sunX = w * 0.69;
      const sunY = H + 28 - rise * (h * 0.38 + 28);
      const seen = clamp((d - 0.03) / 0.25, 0, 1);
      const sr = clamp(Math.min(w, h) * (0.052 + 0.032 * d), 21, 74);
      const halo = ctx.createRadialGradient(sunX, sunY, sr * 0.3, sunX, sunY, sr * 5.2);
      halo.addColorStop(0, `rgba(255, 236, 160, ${0.58 * seen})`);
      halo.addColorStop(0.35, `rgba(255, 170, 85, ${0.26 * seen})`);
      halo.addColorStop(1, 'rgba(255, 140, 60, 0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sunX, sunY, sr * 5.2, 0, TAU); ctx.fill();
      const sg = ctx.createRadialGradient(sunX - sr * 0.25, sunY - sr * 0.3, sr * 0.15, sunX, sunY, sr);
      sg.addColorStop(0, '#fffce8'); sg.addColorStop(0.52, '#fde68a'); sg.addColorStop(0.86, '#fbbf24'); sg.addColorStop(1, '#f59e0b');
      ctx.fillStyle = sg; ctx.globalAlpha = seen; ctx.beginPath(); ctx.arc(sunX, sunY, sr, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    }

    // Clouds: darker at night, warm-rimmed at dawn
    const topCol = mixColor('#1c304e', '#ffc6a1', d);
    const botCol = mixColor('#08172c', '#7e4c7c', d);
    for (const c of clouds) {
      const span = w + 380;
      const cx = ((c.x * span + animTime * c.v * 60 * c.s) % span) - 190;
      const cy = c.y * H + Math.sin(animTime * 0.15 + c.x * 9) * 4;
      drawCloud(cx, cy, c.s * clamp(w / 1280, 0.72, 1.1), topCol, botCol, 0.42 + c.layer * 0.08 + d * 0.08);
    }

    // Birds at dawn
    const birdAlpha = smoothstep(0.36, 0.8, d);
    if (birdAlpha > 0.02) {
      ctx.save(); ctx.strokeStyle = `rgba(38, 28, 64, ${0.7 * birdAlpha})`; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const bx = ((animTime * (14 + i * 2.5) + i * 173) % (w + 100)) - 50;
        const by = H * 0.28 + (i % 3) * 23 + Math.sin(animTime * 0.8 + i * 1.7) * 9;
        const wing = Math.sin(animTime * 5.2 + i * 0.8) * (4.2 + i * 0.3);
        const bs = 5 + (i % 2) * 2;
        ctx.beginPath(); ctx.moveTo(bx - bs, by - wing); ctx.quadraticCurveTo(bx - bs * 0.35, by - 1.5, bx, by + 1.5); ctx.quadraticCurveTo(bx + bs * 0.35, by - 1.5, bx + bs, by - wing); ctx.stroke();
      }
      ctx.restore();
    }

    // Lightning bolt
    if (game.lightning > 0.01) {
      const la = clamp(game.lightning / 0.26, 0, 1);
      let bx = w * (0.18 + ((Math.sin(game.boltSeed) * 0.5 + 0.5)) * 0.5);
      let by = 0;
      ctx.save(); ctx.strokeStyle = `rgba(214, 236, 255, ${0.9 * la})`; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(160, 210, 255, 0.9)'; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.moveTo(bx, by);
      for (let i = 1; i <= 7; i++) {
        bx += Math.sin(game.boltSeed * (i + 1) * 3.7) * w * 0.045;
        by += (H * 0.96) / 7;
        ctx.lineTo(bx, by);
      }
      ctx.stroke(); ctx.restore();
    }
  }

  function drawIsland() {
    const H = world.horizon, d = game.dawn;
    const far = mixColor('#07172b', '#3a2d5a', d);
    ctx.fillStyle = far;
    ctx.beginPath();
    ctx.moveTo(-10, H + 2);
    ctx.lineTo(w * 0.045, H - 13);
    ctx.quadraticCurveTo(w * 0.12, H - 39, w * 0.2, H - 17);
    ctx.quadraticCurveTo(w * 0.27, H - 5, w * 0.33, H + 2);
    ctx.closePath(); ctx.fill();
    // second small rock
    ctx.beginPath(); ctx.moveTo(w * 0.3, H + 2); ctx.quadraticCurveTo(w * 0.35, H - 12, w * 0.4, H + 2); ctx.fill();

    const s = clamp(Math.min(w, h) / 760, 0.65, 1);
    const lx = w * 0.108, base = H - 15 * s, lh = 54 * s;
    ctx.fillStyle = mixColor('#0c2037', '#4c3864', d);
    ctx.beginPath(); ctx.moveTo(lx - 7 * s, base); ctx.lineTo(lx - 4.4 * s, base - lh); ctx.lineTo(lx + 4.4 * s, base - lh); ctx.lineTo(lx + 7 * s, base); ctx.closePath(); ctx.fill();
    // lighthouse stripes
    ctx.fillStyle = mixColor('#7f1d1d', '#b45309', d * 0.7);
    ctx.beginPath(); ctx.moveTo(lx - 5.8 * s, base - lh * 0.3); ctx.lineTo(lx - 5 * s, base - lh * 0.5); ctx.lineTo(lx + 5 * s, base - lh * 0.5); ctx.lineTo(lx + 5.8 * s, base - lh * 0.3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = mixColor('#152a44', '#563f6c', d);
    ctx.fillRect(lx - 6 * s, base - lh - 2 * s, 12 * s, 3.5 * s);
    ctx.beginPath(); ctx.moveTo(lx - 6 * s, base - lh - 2 * s); ctx.lineTo(lx, base - lh - 11 * s); ctx.lineTo(lx + 6 * s, base - lh - 2 * s); ctx.closePath(); ctx.fill();
    const lampY = base - lh + 5 * s;
    const glow = clamp(1 - d * 1.7, 0, 1);
    if (glow > 0.02) {
      // Rotating beam
      ctx.save(); ctx.translate(lx, lampY);
      const beamAng = Math.sin(animTime * 0.42) * 0.55;
      ctx.rotate(beamAng);
      const beam = ctx.createLinearGradient(0, 0, 280 * s, 0);
      beam.addColorStop(0, `rgba(255, 240, 170, ${0.24 * glow})`); beam.addColorStop(1, 'rgba(255, 240, 170, 0)');
      ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(280 * s, -32 * s); ctx.lineTo(280 * s, 32 * s); ctx.closePath(); ctx.fill();
      ctx.restore();
      const lg = ctx.createRadialGradient(lx, lampY, 0, lx, lampY, 20 * s);
      lg.addColorStop(0, `rgba(255, 244, 180, ${0.85 * glow})`); lg.addColorStop(1, 'rgba(255, 220, 120, 0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, lampY, 20 * s, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = mixColor('#fff3b0', '#ffe8a3', d); ctx.beginPath(); ctx.arc(lx, lampY, 2.8 * s, 0, TAU); ctx.fill();
  }

  function drawSeaBase() {
    const H = world.horizon, d = game.dawn;
    const sg = ctx.createLinearGradient(0, H, 0, h);
    sg.addColorStop(0, mixColor('#103451', '#f5ad68', d));
    sg.addColorStop(0.12, mixColor('#0a2744', '#c26c6f', d));
    sg.addColorStop(0.38, mixColor('#061c36', '#46528e', d));
    sg.addColorStop(0.72, mixColor('#041426', '#164b7d', d));
    sg.addColorStop(1, mixColor('#020b18', '#0b355b', d));
    ctx.fillStyle = sg; ctx.fillRect(-8, H, w + 16, h - H + 8);

    drawWaveLayer(h * 0.556, 4, 0.013, 0.62, 0.4, mixColor('#0d2d4c', '#d98562', d), 0.06 + d * 0.08, 1.4);
    drawWaveLayer(h * 0.588, 6, 0.0105, 0.82, 1.5, mixColor('#0a2745', '#8a5b84', d), 0.08 + d * 0.09, 1.6);
  }

  function drawSunPath() {
    const d = game.dawn;
    if (d < 0.1) return;
    const H = world.horizon, colX = w * 0.69;
    const length = world.frontWave - H - 14;
    ctx.save();
    for (let i = 0; i < 24; i++) {
      const k = i / 23;
      const y = H + 14 + k * length;
      const width = (10 + k * 104 * clamp(w / 1280, 0.45, 1)) * (0.7 + 0.3 * Math.sin(animTime * 2.2 + i * 1.9));
      const a = clamp(d, 0, 1) * (0.46 - k * 0.31) * (0.62 + 0.38 * Math.sin(animTime * 2.8 + i * 1.3));
      if (a <= 0.012) continue;
      ctx.fillStyle = `rgba(255, 228, 154, ${a.toFixed(3)})`;
      const wob = Math.sin(animTime * 1.4 + i * 0.8) * (5 + k * 15);
      ctx.fillRect(colX - width / 2 + wob, y, width, 2 + k * 2.2);
    }
    ctx.restore();
  }

  function drawHarbor() {
    const d = game.dawn;
    const alpha = smoothstep(0.16, 0.62, d);
    if (alpha <= 0.012) return;
    const { dockX, dockY } = harborMetrics();
    const span = w + 14 - dockX;
    const s = clamp(w / 1050, 0.6, 1);
    const vs = clamp(w / 760, 0.8, 1.1);
    ctx.save();
    ctx.globalAlpha = alpha;

    // Stilt houses behind the deck
    const drawHouse = (cx, baseY, hw, hh, roofCol, wallCol, seed) => {
      ctx.fillStyle = mixColor('#3b2818', wallCol, 0.4);
      ctx.fillRect(cx - hw / 2, baseY - hh, hw, hh);
      // warm window
      ctx.fillStyle = 'rgba(253, 230, 138, 0.92)';
      ctx.fillRect(cx - hw * 0.18, baseY - hh * 0.68, hw * 0.36, hh * 0.34);
      ctx.fillStyle = 'rgba(30, 16, 8, 0.55)';
      ctx.fillRect(cx - 1, baseY - hh * 0.68, 2, hh * 0.34); ctx.fillRect(cx - hw * 0.18, baseY - hh * 0.52, hw * 0.36, 1.6);
      const glow = ctx.createRadialGradient(cx, baseY - hh * 0.5, 2, cx, baseY - hh * 0.5, hw * 1.3);
      glow.addColorStop(0, 'rgba(253, 224, 138, 0.22)'); glow.addColorStop(1, 'rgba(253, 224, 138, 0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, baseY - hh * 0.5, hw * 1.3, 0, TAU); ctx.fill();
      // roof
      ctx.fillStyle = roofCol;
      ctx.beginPath(); ctx.moveTo(cx - hw * 0.64, baseY - hh + 2); ctx.lineTo(cx, baseY - hh - hh * 0.56); ctx.lineTo(cx + hw * 0.64, baseY - hh + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath(); ctx.moveTo(cx - hw * 0.64, baseY - hh + 2); ctx.lineTo(cx, baseY - hh - hh * 0.56); ctx.lineTo(cx + 2, baseY - hh + 2); ctx.closePath(); ctx.fill();
      // chimney
      ctx.fillStyle = mixColor('#2a1a12', '#58352d', 0.5);
      ctx.fillRect(cx + hw * 0.22, baseY - hh - hh * 0.32, hw * 0.11, hh * 0.32);
    };
    drawHouse(dockX + span * 0.36, dockY - 4, 44 * s + 8, 34 * s + 8, mixColor('#3a1d1a', '#8e3b2e', 0.5), mixColor('#2c211b', '#b77b4a', 0.45), 1);
    drawHouse(dockX + span * 0.74, dockY - 4, 52 * s + 8, 42 * s + 8, mixColor('#30191a', '#9a4130', 0.5), mixColor('#2a201c', '#c48a58', 0.45), 2);

    // Dock supports and beams
    ctx.fillStyle = mixColor('#2a1a13', '#3b2418', 0.5);
    for (const fr of [0.14, 0.4, 0.66, 0.92]) {
      const px = dockX + span * fr;
      ctx.fillRect(px - 2.2, dockY + 6, 4.4, 46 * s + 8);
      // cross brace
      ctx.strokeStyle = 'rgba(34, 20, 13, 0.8)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(px - 13 * s, dockY + 12); ctx.lineTo(px + 13 * s, dockY + 34 * s); ctx.stroke();
    }
    // Deck
    ctx.fillStyle = mixColor('#4a2d1b', '#6d4327', d);
    ctx.fillRect(dockX - 4, dockY, span + 18, 11);
    ctx.fillStyle = 'rgba(255, 213, 150, 0.35)'; ctx.fillRect(dockX - 4, dockY, span + 18, 2.2);
    ctx.fillStyle = 'rgba(20, 11, 8, 0.5)'; ctx.fillRect(dockX - 4, dockY + 8, span + 18, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    for (let i = 0; i < 12; i++) ctx.fillRect(dockX + i * span / 11, dockY + 1, 1.2, 7);

    // Railing
    ctx.strokeStyle = 'rgba(64, 37, 22, 0.85)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(dockX, dockY - 22 * s); ctx.lineTo(w + 6, dockY - 22 * s); ctx.stroke();
    for (const fr of [0.03, 0.3, 0.56, 0.84]) {
      const px = dockX + span * fr;
      ctx.beginPath(); ctx.moveTo(px, dockY - 24 * s); ctx.lineTo(px, dockY); ctx.stroke();
    }

    // Lantern posts + glow
    const posts = [0.12, 0.48, 0.82];
    ctx.strokeStyle = mixColor('#3d2618', '#5a3620', 0.5); ctx.lineWidth = 3.2 * s;
    posts.forEach((fr, i) => {
      const px = dockX + span * fr, topY = dockY - (44 + (i === 1 ? 6 : 0)) * s;
      ctx.beginPath(); ctx.moveTo(px, dockY); ctx.lineTo(px, topY); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px - 7 * s, topY); ctx.lineTo(px + 7 * s, topY); ctx.stroke();
      const flicker = 0.86 + 0.14 * Math.sin(animTime * 5.5 + i * 2.1);
      const lg = ctx.createRadialGradient(px, topY + 7 * s, 1, px, topY + 7 * s, 34 * s);
      lg.addColorStop(0, `rgba(255, 232, 150, ${0.6 * flicker})`); lg.addColorStop(1, 'rgba(255, 190, 90, 0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(px, topY + 7 * s, 34 * s, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(px, topY + 7 * s, 5 * s, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(px - 1.5 * s, topY + 5.6 * s, 1.6 * s, 0, TAU); ctx.fill();
    });

    // Festive bunting between lantern posts
    ctx.strokeStyle = 'rgba(40, 24, 16, 0.72)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(dockX + span * posts[0], dockY - 44 * s);
    ctx.quadraticCurveTo(dockX + span * 0.3, dockY - 26 * s, dockX + span * posts[1], dockY - 50 * s);
    ctx.quadraticCurveTo(dockX + span * 0.66, dockY - 28 * s, dockX + span * posts[2], dockY - 44 * s); ctx.stroke();
    const flagCols = ['#f87171', '#fbbf24', '#38bdf8', '#fb923c', '#fef3c7'];
    for (let seg = 0; seg < 2; seg++) {
      const x0 = dockX + span * posts[seg], y0 = dockY - (seg === 0 ? 44 : 50) * s;
      const x1 = dockX + span * posts[seg + 1], y1 = dockY - (seg === 0 ? 50 : 44) * s;
      const cxp = (x0 + x1) / 2, cyp = dockY - (seg === 0 ? 26 : 28) * s;
      for (let i = 1; i <= 6; i++) {
        const t = i / 7, mt = 1 - t;
        const fx = mt * mt * x0 + 2 * mt * t * cxp + t * t * x1;
        const fy = mt * mt * y0 + 2 * mt * t * cyp + t * t * y1;
        const sway = Math.sin(animTime * 3 + i + seg) * 1.5;
        ctx.fillStyle = flagCols[(i + seg * 2) % flagCols.length];
        ctx.beginPath(); ctx.moveTo(fx - 4.5 * s, fy); ctx.lineTo(fx + 4.5 * s, fy); ctx.lineTo(fx + sway, fy + 10 * s); ctx.closePath(); ctx.fill();
      }
    }

    // Villagers waving on the dock
    const ppl = [{ f: 0.25, c: '#fca5a5', hat: '#7f1d1d', ph: 0 }, { f: 0.63, c: '#93c5fd', hat: '#1e3a8a', ph: 1.5 }, { f: 0.94, c: '#fde68a', hat: '#78350f', ph: 3.1 }];
    ppl.forEach((p, i) => {
      const px = dockX + span * p.f, py = dockY - 1;
      const bh = 19 * vs, wave = Math.sin(animTime * 6.5 + p.ph) * 5.5 * vs;
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(px, py + 1, 9 * vs, 2.4 * vs, 0, 0, TAU); ctx.fill();
      // body
      ctx.fillStyle = p.c; ctx.beginPath(); ctx.moveTo(px - 6 * vs, py); ctx.lineTo(px - 4.4 * vs, py - bh); ctx.lineTo(px + 4.4 * vs, py - bh); ctx.lineTo(px + 6 * vs, py); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(px, py - bh, 6 * vs, bh);
      // waving arm (toward left, greeting the ship)
      ctx.strokeStyle = p.c; ctx.lineWidth = 3.2 * vs; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px - 4 * vs, py - bh + 3 * vs); ctx.lineTo(px - 10 * vs, py - bh - 4 * vs + wave); ctx.stroke();
      ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(px - 11 * vs, py - bh - 5 * vs + wave, 2.2 * vs, 0, TAU); ctx.fill();
      // head + hat
      ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(px, py - bh - 5 * vs, 4.6 * vs, 0, TAU); ctx.fill();
      ctx.fillStyle = p.hat; ctx.beginPath(); ctx.ellipse(px, py - bh - 8 * vs, 6.4 * vs, 2.3 * vs, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(px, py - bh - 10.2 * vs, 3.7 * vs, 2.8 * vs, 0, 0, TAU); ctx.fill();
    });

    // Sparkles in the air during the ending
    if (game.mode === 'ending' || game.mode === 'victory') {
      for (let i = 0; i < 9; i++) {
        const sx = dockX + ((i * 73 + animTime * 22) % (span + 10));
        const sy = dockY - 20 - ((i * 37 + animTime * 13) % 80);
        const a = 0.25 + 0.55 * Math.abs(Math.sin(animTime * 2 + i));
        ctx.fillStyle = `rgba(255, 240, 170, ${a.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(sx, sy, 1.5 + (i % 3) * 0.5, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  // ───────────────────────────── RENDER: SHIP ─────────────────────────────
  function roundRectPath(x, y, rw, rh, r) {
    const rr = Math.min(r, rw / 2, rh / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + rw - rr, y); ctx.quadraticCurveTo(x + rw, y, x + rw, y + rr);
    ctx.lineTo(x + rw, y + rh - rr); ctx.quadraticCurveTo(x + rw, y + rh, x + rw - rr, y + rh);
    ctx.lineTo(x + rr, y + rh); ctx.quadraticCurveTo(x, y + rh, x, y + rh - rr);
    ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function drawShieldBubble(cx, cy, s) {
    const r = 80 * s * (1 + Math.sin(animTime * 5.2) * 0.018);
    ctx.save();
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
    g.addColorStop(0, 'rgba(125, 211, 252, 0.03)');
    g.addColorStop(0.72, 'rgba(56, 189, 248, 0.09)');
    g.addColorStop(1, 'rgba(125, 211, 252, 0.3)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(147, 220, 255, 0.9)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)'; ctx.lineWidth = 3; ctx.setLineDash([26 * s, 24 * s]); ctx.lineDashOffset = -animTime * 64;
    ctx.beginPath(); ctx.arc(cx, cy, r - 8 * s, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 3; i++) {
      const a = animTime * 1.5 + i * TAU / 3;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 0.91, cy + Math.sin(a) * r * 0.91, 2.4 * s, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawShip() {
    const s = world.shipScale, d = game.dawn, x = ship.x, y = shipRenderY();

    // Dash ghosts
    for (const g of trailGhosts) {
      const k = clamp(g.life / g.maxLife, 0, 1);
      ctx.save(); ctx.translate(g.x, g.y); ctx.scale(s, s); ctx.globalAlpha = k * 0.22; ctx.fillStyle = '#7dd3fc';
      ctx.beginPath(); ctx.ellipse(0, 4, 66, 22, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(4, -110); ctx.quadraticCurveTo(58, -86, 52, -24); ctx.lineTo(4, -23); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    if (ship.shieldTimer > 0 && game.mode !== 'dying' && game.mode !== 'gameover') drawShieldBubble(x, y - 10 * s, s);

    const dying = game.mode === 'dying' || game.mode === 'gameover';
    const sink = dying ? game.shipSink * 30 : 0;
    const blink = (!dying && ship.hitBlink > 0 && Math.floor(ship.hitBlink * 24) % 2 === 0) ? 0.55 : 1;

    ctx.save();
    ctx.translate(x, y + sink);
    ctx.rotate(ship.tilt);
    ctx.scale(s, s);
    ctx.globalAlpha = blink * (dying ? clamp(1.12 - game.shipSink * 0.65, 0, 1) : 1);

    const sailTop = mixColor('#e8f0fb', '#fff8e6', d);
    const sailBot = mixColor('#93accb', '#f2c27a', d);
    const woodLight = mixColor('#70462d', '#94623b', d);
    const woodMid = mixColor('#4b2c1b', '#674026', d);
    const woodDark = mixColor('#2a1710', '#3c2115', d);
    const trim = mixColor('#d7a15e', '#ffd27a', d);

    // Shadow on the water
    ctx.fillStyle = 'rgba(0, 6, 18, 0.38)';
    ctx.beginPath(); ctx.ellipse(2, 24, 74, 10, 0, 0, TAU); ctx.fill();

    // Masts
    ctx.lineCap = 'round';
    ctx.strokeStyle = woodDark; ctx.lineWidth = 5.2;
    ctx.beginPath(); ctx.moveTo(4, -10); ctx.lineTo(4, -118); ctx.stroke();
    ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(42, -10); ctx.lineTo(42, -82); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 220, 160, 0.22)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(2.4, -22); ctx.lineTo(2.4, -114); ctx.stroke();

    // Jib sail (front)
    const b2 = Math.sin(animTime * 2.55 + 0.6) * 2.3 + ship.moveMag * 2.0;
    const jg = ctx.createLinearGradient(42, -74, 84, -22);
    jg.addColorStop(0, sailTop); jg.addColorStop(1, sailBot);
    ctx.fillStyle = jg;
    ctx.beginPath(); ctx.moveTo(44, -74); ctx.quadraticCurveTo(70 + b2 * 0.6, -55, 82 + b2, -22); ctx.quadraticCurveTo(62, -18, 44, -23); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(36, 24, 18, 0.42)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(40, 28, 20, 0.16)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(45, -52); ctx.quadraticCurveTo(62 + b2 * 0.4, -44, 72 + b2 * 0.8, -30); ctx.stroke();

    // Main sail
    const b = Math.sin(animTime * 2.2 + 0.2) * 3.8 + ship.moveMag * 3.0;
    const mg = ctx.createLinearGradient(8, -110, 58, -26);
    mg.addColorStop(0, sailTop); mg.addColorStop(0.55, mixColor('#c7d8ec', '#ffe4b5', d)); mg.addColorStop(1, sailBot);
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.moveTo(6, -108); ctx.quadraticCurveTo(56 + b * 0.6, -98, 61 + b, -33); ctx.quadraticCurveTo(38 + b * 0.35, -22, 6, -26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(36, 24, 18, 0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(40, 28, 20, 0.16)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(8, -86); ctx.quadraticCurveTo(34 + b * 0.4, -78, 55 + b * 0.7, -46); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -48); ctx.quadraticCurveTo(30 + b * 0.35, -44, 54 + b * 0.75, -36); ctx.stroke();
    // Emblem: crimson roundel + golden star
    ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.arc(28 + b * 0.22, -66, 12.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.7)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(28 + b * 0.22, -66, 12.5, 0, TAU); ctx.stroke();
    starPath(28 + b * 0.22, -66, 5, 8.2, 3.5); ctx.fillStyle = '#fde68a'; ctx.fill();

    // Pennant
    const flut = Math.sin(animTime * 6.2) * 4;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(4, -117); ctx.quadraticCurveTo(22, -120 + flut, 40, -111 - flut); ctx.lineTo(31, -103 - flut * 0.6); ctx.quadraticCurveTo(18, -105, 4, -103); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.85)'; ctx.beginPath(); ctx.arc(15, -110, 2.1, 0, TAU); ctx.fill();

    // Bowsprit
    ctx.strokeStyle = woodDark; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(62, -14); ctx.lineTo(96, -32); ctx.stroke();
    ctx.strokeStyle = trim; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(93, -31); ctx.lineTo(98, -33.5); ctx.stroke();

    // Hull
    const hg = ctx.createLinearGradient(0, -15, 0, 28);
    hg.addColorStop(0, woodLight); hg.addColorStop(0.45, woodMid); hg.addColorStop(1, woodDark);
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(-68, -13); ctx.lineTo(54, -13); ctx.quadraticCurveTo(74, -12, 90, -32);
    ctx.quadraticCurveTo(82, 2, 64, 19); ctx.quadraticCurveTo(46, 27, -16, 27);
    ctx.quadraticCurveTo(-52, 25, -68, -13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = woodDark; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    // Planks
    ctx.strokeStyle = 'rgba(26, 12, 7, 0.32)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-58, -2); ctx.quadraticCurveTo(-4, 2, 75, -12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-55, 9); ctx.quadraticCurveTo(0, 13, 69, 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-43, 19); ctx.quadraticCurveTo(4, 22, 56, 15); ctx.stroke();
    // Portholes
    [-12, 12, 36].forEach((px, i) => {
      const py = 1.5 + Math.abs(i - 1) * 1.4;
      const gl = ctx.createRadialGradient(px, py, 1, px, py, 19);
      gl.addColorStop(0, 'rgba(253, 224, 138, 0.3)'); gl.addColorStop(1, 'rgba(253, 224, 138, 0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(px, py, 19, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(px, py, 5.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = woodDark; ctx.lineWidth = 2.7; ctx.beginPath(); ctx.arc(px, py, 5.4, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(px - 1.5, py - 1.7, 1.5, 0, TAU); ctx.fill();
    });
    // Gold gunwale trim
    ctx.strokeStyle = trim; ctx.lineWidth = 2.7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-65, -13); ctx.lineTo(54, -13); ctx.quadraticCurveTo(74, -12, 90, -32); ctx.stroke();
    // Prow curl
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(88, -30); ctx.quadraticCurveTo(97, -38, 91, -43); ctx.quadraticCurveTo(86, -44, 86, -38); ctx.stroke();

    // Stern cabin
    const cg = ctx.createLinearGradient(0, -42, 0, -12);
    cg.addColorStop(0, woodLight); cg.addColorStop(1, woodMid);
    ctx.fillStyle = cg; roundRectPath(-66, -41, 38, 29, 5); ctx.fill();
    ctx.strokeStyle = woodDark; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = trim; ctx.fillRect(-66, -42, 38, 2.6);
    const winGlow = ctx.createRadialGradient(-47, -27, 1, -47, -27, 22);
    winGlow.addColorStop(0, 'rgba(253, 224, 138, 0.42)'); winGlow.addColorStop(1, 'rgba(253, 224, 138, 0)');
    ctx.fillStyle = winGlow; ctx.beginPath(); ctx.arc(-47, -27, 22, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(-47, -27, 5.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = woodDark; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-52.6, -27); ctx.lineTo(-41.4, -27); ctx.moveTo(-47, -32.6); ctx.lineTo(-47, -21.4); ctx.stroke();

    // Captain at the helm
    ctx.fillStyle = '#1d3557';
    ctx.beginPath(); ctx.moveTo(-30, -13); ctx.lineTo(-29, -34); ctx.quadraticCurveTo(-24, -40, -19, -34); ctx.lineTo(-17, -13); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(-30, -35); ctx.lineTo(-18, -35); ctx.lineTo(-16, -27); ctx.lineTo(-21, -31); ctx.lineTo(-25, -25); ctx.lineTo(-29, -30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(-24, -43, 5.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#121826';
    ctx.beginPath(); ctx.moveTo(-33, -45); ctx.quadraticCurveTo(-24, -53, -15, -45); ctx.lineTo(-12, -44); ctx.quadraticCurveTo(-24, -48, -35, -43); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.arc(-24, -47.5, 1.4, 0, TAU); ctx.fill();

    // Cannon (with recoil)
    ctx.save();
    ctx.translate(-game.recoil * 0.65, 0);
    ctx.fillStyle = woodDark; roundRectPath(43, -13, 24, 7, 2.5); ctx.fill();
    const barrel = ctx.createLinearGradient(0, -23, 0, -13);
    barrel.addColorStop(0, '#64748b'); barrel.addColorStop(0.45, '#334155'); barrel.addColorStop(1, '#111827');
    ctx.fillStyle = barrel; roundRectPath(41, -23, 29, 9.5, 4.2); ctx.fill();
    ctx.strokeStyle = '#0b1220'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(46, -21.7, 14, 1.8);
    ctx.fillStyle = '#fbbf24'; ctx.fillRect(63.5, -23.2, 3.3, 9.8);
    ctx.fillStyle = woodDark; ctx.beginPath(); ctx.arc(47, -6.5, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.arc(47, -6.5, 2.2, 0, TAU); ctx.fill();
    ctx.restore();

    // Stern lantern
    ctx.strokeStyle = woodDark; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(-64, -39); ctx.quadraticCurveTo(-74, -50, -77, -40); ctx.stroke();
    const lg = ctx.createRadialGradient(-77, -35, 1, -77, -35, 25);
    lg.addColorStop(0, 'rgba(255, 232, 150, 0.55)'); lg.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(-77, -35, 25, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe8a3'; ctx.beginPath(); ctx.arc(-77, -35, 4.6, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(-78.4, -36.4, 1.5, 0, TAU); ctx.fill();

    // Muzzle flash
    if (ship.muzzle > 0) {
      const mf = clamp(ship.muzzle / 0.085, 0, 1);
      ctx.save(); ctx.translate(70, -18);
      const fg = ctx.createRadialGradient(4, 0, 1, 4, 0, 34 * mf + 8);
      fg.addColorStop(0, 'rgba(255, 250, 220, 0.95)'); fg.addColorStop(0.4, 'rgba(253, 200, 90, 0.55)'); fg.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(4, 0, 34 * mf + 8, 0, TAU); ctx.fill();
      starPath(7, 0, 7, 20 * mf + 7, 4.5 * mf + 1.5, animTime * 20); ctx.fillStyle = '#fff7cc'; ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // ───────────────────────────── RENDER: MONSTERS ─────────────────────────────
  function drawMobHealthBar(m, topOffset, width) {
    if (m.type === 'kraken') return;
    const ratio = clamp(m.hp / m.maxHp, 0, 1);
    const bw = width * world.mobScale, bh = 5;
    const x = m.x - bw / 2, y = m.renderY - topOffset * world.mobScale;
    ctx.save();
    ctx.fillStyle = 'rgba(3, 8, 20, 0.72)'; roundRectPath(x - 1.5, y - 1.5, bw + 3, bh + 3, 3.2); ctx.fill();
    if (ratio > 0.004) {
      ctx.fillStyle = m.elite ? '#fbbf24' : '#f87171'; roundRectPath(x, y, Math.max(3, bw * ratio), bh, 2.5); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.24)'; ctx.lineWidth = 1; roundRectPath(x, y, bw, bh, 2.5); ctx.stroke();
    ctx.restore();
  }

  function drawCrab(m, ms) {
    const s = ms;
    ctx.save();
    ctx.translate(m.x, m.renderY + Math.sin(animTime * 2.8 + m.phase) * 2.4);
    ctx.scale(s, s);
    if (m.hitFlash > 0) ctx.filter = 'brightness(1.8) saturate(1.15)';
    if (m.elite) {
      ctx.strokeStyle = `rgba(251, 191, 36, ${(0.45 + 0.25 * Math.sin(animTime * 5 + m.phase)).toFixed(3)})`;
      ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(0, 2, 52, 41, 0, 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0, 5, 16, 0.28)'; ctx.beginPath(); ctx.ellipse(0, 22, 45, 9, 0, 0, TAU); ctx.fill();
    // Legs
    ctx.strokeStyle = '#5b1112'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const wob = Math.sin(animTime * 6 + m.phase + i * 1.3) * 3;
      ctx.beginPath(); ctx.moveTo(-14 + i * 15, 10); ctx.quadraticCurveTo(-22 + i * 15, 24, -15 + i * 15 + wob, 32); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12 + i * 13, 8); ctx.quadraticCurveTo(24 + i * 13, 21, 29 + i * 11, 29 + wob); ctx.stroke();
    }
    // Small rear claw
    ctx.save(); ctx.translate(-30, 15); ctx.rotate(0.25);
    ctx.fillStyle = '#b91c1c'; ctx.strokeStyle = '#6b0f0f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(-6, -5, 11, 6, -0.45, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-7, 4, 11, 6, 0.45, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
    // Big front claw
    const snap = Math.sin(animTime * 2.6 + m.phase) * 0.17;
    ctx.save(); ctx.translate(-45, -9); ctx.rotate(-0.2 + snap);
    ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(15, 9); ctx.lineTo(2, 4); ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(-8, -7, 15, 8, -0.45, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-10, 7, 15, 8, 0.45, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(-11, -8.5, 8, 3, -0.45, 0, TAU); ctx.fill();
    ctx.restore();
    // Shell spikes
    ctx.fillStyle = '#7f1d1d';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * 13 - 5, -19); ctx.lineTo(i * 13, -31); ctx.lineTo(i * 13 + 6, -18); ctx.closePath(); ctx.fill();
    }
    // Carapace
    const bg = ctx.createRadialGradient(-10, -11, 4, 0, 0, 42);
    bg.addColorStop(0, '#fb7185'); bg.addColorStop(0.45, '#dc2626'); bg.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(0, -1, 38, 24, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#6b0f0f'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.ellipse(-10, -11, 18, 7, -0.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(90,15,15,0.45)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-4, 2); ctx.quadraticCurveTo(2, -10, 14, -15); ctx.stroke();
    // Eye stalks
    ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-15, -17); ctx.lineTo(-21, -33); ctx.moveTo(-3, -19); ctx.lineTo(3, -37); ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.beginPath(); ctx.arc(-21, -34, 5, 0, TAU); ctx.arc(3, -38, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(-23, -34, 2.3, 0, TAU); ctx.arc(1, -38, 2.3, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-27, -38); ctx.lineTo(-17, -36); ctx.moveTo(9, -42); ctx.lineTo(-1, -39); ctx.stroke();
    if (m.elite) {
      ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-15, -25); ctx.lineTo(-18, -41); ctx.lineTo(-9, -34); ctx.lineTo(-2, -45); ctx.lineTo(5, -34); ctx.lineTo(13, -41); ctx.lineTo(12, -25); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    if (m.lastHit > 0 || m.hp < m.maxHp) drawMobHealthBar(m, 55, 58);
  }

  function drawSerpent(m, ms) {
    const s = ms;
    ctx.save();
    ctx.translate(m.x, m.renderY + 2);
    ctx.scale(s, s);
    if (m.hitFlash > 0) ctx.filter = 'brightness(1.85)';
    ctx.fillStyle = 'rgba(0, 6, 18, 0.28)'; ctx.beginPath(); ctx.ellipse(38, 14, 58, 8, 0, 0, TAU); ctx.fill();
    const pts = [];
    for (let i = 0; i <= 7; i++) {
      const u = i / 7;
      pts.push({ x: 4 + u * 84, y: Math.sin(animTime * 5.4 + u * 4.6 + m.phase) * 11 - u * 2 });
    }
    // Dorsal fin spikes
    ctx.fillStyle = '#fb7185';
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i], tilt = Math.cos(animTime * 5.4 + (i / 7) * 4.6 + m.phase) * 3;
      ctx.beginPath(); ctx.moveTo(p.x - 5, p.y - 8); ctx.lineTo(p.x + tilt, p.y - 23 - (i % 2) * 4); ctx.lineTo(p.x + 6, p.y - 8); ctx.closePath(); ctx.fill();
    }
    // Body
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const bodyPath = (off) => { ctx.beginPath(); pts.forEach((p, i) => { const yy = p.y + off; if (i) ctx.lineTo(p.x, yy); else ctx.moveTo(p.x, yy); }); };
    ctx.strokeStyle = '#0c4a4a'; ctx.lineWidth = 22; bodyPath(0); ctx.stroke();
    ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 17; bodyPath(-2); ctx.stroke();
    ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 9; bodyPath(-4); ctx.stroke();
    ctx.strokeStyle = 'rgba(204,251,241,0.55)'; ctx.lineWidth = 2.6; bodyPath(-7); ctx.stroke();
    ctx.strokeStyle = 'rgba(8,51,68,0.5)'; ctx.lineWidth = 3;
    for (let i = 1; i < 6; i++) {
      const p = pts[i]; ctx.beginPath(); ctx.moveTo(p.x - 2, p.y - 7); ctx.lineTo(p.x + 2, p.y + 7); ctx.stroke();
    }
    // Head crest
    ctx.fillStyle = '#fb7185'; ctx.strokeStyle = '#9f1239'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-1, -12); ctx.quadraticCurveTo(8, -33, 20, -32); ctx.quadraticCurveTo(14, -23, 14, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Lower jaw
    const jaw = Math.sin(animTime * 3.6 + m.phase) * 3 + 5;
    ctx.fillStyle = '#0e5c5c';
    ctx.beginPath(); ctx.moveTo(-12, 5); ctx.quadraticCurveTo(-27, 11 + jaw, -36, -1 + jaw * 0.5); ctx.quadraticCurveTo(-22, 3, -2, 0); ctx.closePath(); ctx.fill();
    // Upper head
    const hg = ctx.createLinearGradient(-30, -16, 8, 14);
    hg.addColorStop(0, '#5eead4'); hg.addColorStop(0.5, '#14b8a6'); hg.addColorStop(1, '#0f766e');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.moveTo(12, -12); ctx.quadraticCurveTo(-12, -24, -34, -8); ctx.quadraticCurveTo(-40, -2, -31, 2); ctx.quadraticCurveTo(-12, 10, 12, 9); ctx.quadraticCurveTo(20, 0, 12, -12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#0b4a48'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(204,251,241,0.38)'; ctx.beginPath(); ctx.ellipse(-14, -9, 13, 4.5, -0.15, 0, TAU); ctx.fill();
    // Teeth
    ctx.fillStyle = '#fefce8';
    for (let i = 0; i < 4; i++) {
      const tx = -30 + i * 7;
      ctx.beginPath(); ctx.moveTo(tx, 0); ctx.lineTo(tx + 2.2, 7); ctx.lineTo(tx + 4.6, 0); ctx.closePath(); ctx.fill();
    }
    // Eye
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.ellipse(-16, -9, 5.6, 4.6, -0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.ellipse(-18, -9, 1.7, 4.1, -0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(-19.4, -11.4, 1.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#0b4a48'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-26, -15); ctx.lineTo(-14, -14); ctx.stroke();
    ctx.fillStyle = '#0b4a48'; ctx.beginPath(); ctx.arc(-34, -4, 1.4, 0, TAU); ctx.fill();
    ctx.restore();
    if (m.lastHit > 0 || m.hp < m.maxHp) drawMobHealthBar(m, 48, 56);
  }

  function drawTentacle(ox, oy, baseAngle, len, width, phase, amp, outer, inner, suckers, suckerColor) {
    ctx.save();
    ctx.translate(ox, oy); ctx.rotate(baseAngle);
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const x = u * len;
      const y = Math.sin(u * 4.2 + phase) * len * amp * (0.22 + u * 0.78) + Math.sin(u * 7.5 + phase * 1.7) * len * 0.045;
      pts.push({ x, y, u });
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      ctx.strokeStyle = outer; ctx.lineWidth = Math.max(2, width * (1 - b.u * 0.86));
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const ww = Math.max(1.5, width * 0.58 * (1 - b.u * 0.84));
      ctx.strokeStyle = inner; ctx.lineWidth = ww;
      ctx.beginPath(); ctx.moveTo(a.x, a.y - ww * 0.16); ctx.lineTo(b.x, b.y - ww * 0.16); ctx.stroke();
    }
    if (suckers) {
      for (let i = 2; i < pts.length - 1; i += 2) {
        const p = pts[i];
        ctx.fillStyle = suckerColor;
        ctx.beginPath(); ctx.arc(p.x, p.y + width * 0.16 * (1 - p.u), Math.max(1.1, width * 0.105 * (1 - p.u * 0.72)), 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawKraken(m, ms) {
    const k = ms * 1.04;
    const enr = m.isFinal && m.hp < m.maxHp * 0.5;
    const cast = clamp(m.cast / 0.28, 0, 1);
    const outer = enr ? '#881337' : '#4c1d95';
    const inner = enr ? '#e11d48' : '#7c3aed';
    const sucker = enr ? 'rgba(253, 186, 116, 0.8)' : 'rgba(240, 171, 252, 0.8)';
    ctx.save();
    ctx.translate(m.x, m.renderY + Math.sin(animTime * 1.3 + m.phase) * 3);
    ctx.scale(k, k);
    if (m.hitFlash > 0) ctx.filter = 'brightness(1.65) saturate(1.1)';

    // Ominous aura / attack glow
    const auraR = 128 + cast * 26;
    const ag = ctx.createRadialGradient(0, -10, 20, 0, -10, auraR);
    ag.addColorStop(0, enr ? `rgba(244, 63, 94, ${0.18 + cast * 0.22})` : `rgba(168, 85, 247, ${0.15 + cast * 0.2})`);
    ag.addColorStop(1, 'rgba(120, 60, 220, 0)');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(0, -10, auraR, 0, TAU); ctx.fill();

    // Water rings
    ctx.strokeStyle = 'rgba(196, 228, 255, 0.28)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(6, 38, 88 + Math.sin(animTime * 2.1) * 4, 14, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(196, 228, 255, 0.14)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(6, 44, 112 + Math.sin(animTime * 1.7 + 1) * 5, 17, 0, 0, TAU); ctx.stroke();

    // Back tentacles
    const back = [
      [2.94, 142, 27, 0.1], [2.48, 122, 25, 1.7], [1.92, 96, 22, 3.0],
      [1.16, 100, 23, 4.3], [0.62, 124, 25, 5.5], [0.16, 136, 27, 6.6]
    ];
    back.forEach((t, i) => {
      const sway = Math.sin(animTime * 0.85 + i * 1.2) * 0.075;
      drawTentacle(0, 26, t[0] + sway, t[1] * (1 + Math.sin(animTime * 1.2 + i) * 0.055), t[2], animTime * 1.15 + t[3], 0.175, outer, inner, i % 2 === 0, sucker);
    });

    // Mantle bumps
    ctx.fillStyle = inner;
    ctx.beginPath(); ctx.arc(-22, -58, 17, 0, TAU); ctx.arc(2, -68, 20, 0, TAU); ctx.arc(27, -52, 16, 0, TAU); ctx.fill();

    // Mantle / head
    const bg = ctx.createRadialGradient(-18, -52, 6, 6, -22, 74);
    if (enr) { bg.addColorStop(0, '#fb7185'); bg.addColorStop(0.42, '#be123c'); bg.addColorStop(1, '#4c0519'); }
    else { bg.addColorStop(0, '#d8b4fe'); bg.addColorStop(0.36, '#8b5cf6'); bg.addColorStop(0.7, '#6d28d9'); bg.addColorStop(1, '#2e1065'); }
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.ellipse(6, -20, 60, 52, -0.06, 0, TAU); ctx.fill();
    ctx.strokeStyle = enr ? '#4c0519' : '#2e1065'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.ellipse(-8, -52, 26, 12, -0.35, 0, TAU); ctx.fill();
    // Barnacle spots
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    [[30, -42, 6], [38, -18, 4.2], [20, -63, 4], [40, -2, 3]].forEach(([sx, sy, sr]) => { ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill(); });
    ctx.fillStyle = 'rgba(253, 224, 71, 0.25)';
    [[-34, 16, 3.4], [-40, 22, 2.2], [22, 12, 3]].forEach(([sx, sy, sr]) => { ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill(); });

    // Eyes
    const lookX = clamp((ship.x - m.x) * 0.008, -2.8, -0.9);
    const lookY = clamp((shipRenderY() - m.renderY) * 0.01, -1.4, 1.9);
    const eyeGlow = (ex, ey, r) => {
      const eg = ctx.createRadialGradient(ex, ey, r * 0.3, ex, ey, r * 2.5);
      eg.addColorStop(0, `rgba(253, 224, 71, ${0.26 + cast * 0.25})`); eg.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(ex, ey, r * 2.5, 0, TAU); ctx.fill();
    };
    eyeGlow(-22, -26, 12); eyeGlow(8, -34, 10);
    const drawEye = (ex, ey, r) => {
      const eg = ctx.createRadialGradient(ex - r * 0.25, ey - r * 0.3, r * 0.1, ex, ey, r);
      eg.addColorStop(0, '#fffbe6'); eg.addColorStop(0.55, '#fde047'); eg.addColorStop(1, enr ? '#f43f5e' : '#f59e0b');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.ellipse(ex, ey, r, r * 0.94, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = enr ? '#7f1d1d' : '#3b0764'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = '#1e1b4b'; ctx.beginPath(); ctx.ellipse(ex + lookX, ey + lookY, r * 0.24, r * 0.62, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(ex - r * 0.3, ey - r * 0.32, r * 0.16, 0, TAU); ctx.fill();
    };
    drawEye(-22, -26, 11.5);
    drawEye(8, -34, 9.6);
    // Angry brows
    ctx.strokeStyle = enr ? '#4c0519' : '#2e1065'; ctx.lineWidth = 5.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-42, -41); ctx.lineTo(-11, -34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-3, -46); ctx.lineTo(21, -41); ctx.stroke();

    // Beak / toothed maw
    ctx.fillStyle = '#240817';
    ctx.beginPath(); ctx.moveTo(-45, 1); ctx.quadraticCurveTo(-23, 17, -2, 5); ctx.quadraticCurveTo(-23, 35, -45, 1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = enr ? '#7f1d1d' : '#3b0764'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    for (let i = 0; i < 5; i++) {
      const tx = -38 + i * 7.4;
      const ty = 4 + i * 1.9;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + 1.6, ty + 9 + (i % 2) * 2); ctx.lineTo(tx + 4.4, ty + 1.2); ctx.closePath(); ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(-43, 3); ctx.lineTo(-48, 15); ctx.lineTo(-35, 8); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-10, 8); ctx.lineTo(-4, 19); ctx.lineTo(-16, 11); ctx.closePath(); ctx.fill();

    // Crown for the final boss
    if (m.isFinal) {
      ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-25, -62); ctx.lineTo(-29, -84); ctx.lineTo(-13, -72); ctx.lineTo(0, -92); ctx.lineTo(13, -73); ctx.lineTo(29, -84); ctx.lineTo(26, -61); ctx.quadraticCurveTo(0, -68, -25, -62); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(1, -72, 4.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7dd3fc'; ctx.beginPath(); ctx.arc(-15, -72, 2.4, 0, TAU); ctx.arc(18, -72, 2.4, 0, TAU); ctx.fill();
    }

    // Front tentacles
    const front = [
      [-8, 24, 2.36, 130, 31, 0.8], [8, 27, 1.56, 108, 29, 2.4], [22, 22, 0.72, 130, 28, 4.2]
    ];
    front.forEach((t, i) => {
      const sway = Math.sin(animTime * 1.35 + i * 1.9) * 0.11;
      drawTentacle(t[0], t[1], t[2] + sway, t[3] * (1 + Math.sin(animTime * 1.6 + i) * 0.05), t[4], animTime * 1.4 + t[5], 0.2, outer, inner, true, sucker);
    });

    ctx.restore();
  }

  function drawMonsters() {
    const ms = world.mobScale;
    for (const m of monsters) {
      if (m.x > w + 100) continue;
      if (m.type === 'crab') drawCrab(m, ms);
      else if (m.type === 'serpent') drawSerpent(m, ms);
      else drawKraken(m, ms);
    }
  }

  // ───────────────────────────── RENDER: PROJECTILES, FX, HUD & LOOP ─────────────────────────────
  function drawRain() {
    const ra = clamp(1 - game.dawn * 1.55, 0, 1) * 0.26;
    if (ra <= 0.008) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = `rgba(188, 220, 255, ${(ra * (pass === 0 ? 0.65 : 1)).toFixed(3)})`;
      ctx.lineWidth = pass === 0 ? 1 : 1.45;
      ctx.beginPath();
      for (let i = pass; i < rain.length; i += 2) {
        const r = rain[i];
        const yy = (r.y + animTime * r.v * 0.5) % 1;
        const xx = ((r.x - animTime * r.v * 0.14) % 1 + 1) % 1;
        const px = xx * (w + 60) - 30, py = yy * (h + 30) - 15;
        ctx.moveTo(px, py); ctx.lineTo(px - r.l * 0.32, py + r.l * 1.5);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      const k = clamp(p.life / p.maxLife, 0, 1);
      if (p.type === 'smoke') {
        ctx.globalAlpha = k * 0.55;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1 - k) * p.grow, 0, TAU); ctx.fill();
      } else if (p.type === 'ring') {
        ctx.globalAlpha = k * 0.9;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, k * 3.6);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1 - k) * p.grow, 0, TAU); ctx.stroke();
      } else if (p.type === 'foam') {
        ctx.globalAlpha = k * 0.92;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.72 + k * 0.45), 0, TAU); ctx.fill();
      } else if (p.type === 'coin') {
        ctx.globalAlpha = Math.min(1, k * 2.1);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size, p.size * (0.45 + 0.55 * Math.abs(Math.sin(p.x * 0.09 + p.life * 9))), 0.3, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(146, 64, 14, 0.55)'; ctx.lineWidth = 1; ctx.stroke();
      } else if (p.type === 'spark') {
        ctx.globalAlpha = Math.min(1, k * 1.9);
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1.1, p.size * 0.72); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032); ctx.stroke();
      } else {
        ctx.globalAlpha = Math.min(1, k * 1.8);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * k), 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawEnemyBullets() {
    for (const eb of eBullets) {
      const r = eb.r;
      if (eb.type === 'ink') {
        ctx.save();
        ctx.strokeStyle = 'rgba(88, 28, 135, 0.42)'; ctx.lineWidth = r * 1.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(eb.x, eb.y); ctx.lineTo(eb.x - eb.vx * 0.045, eb.y - eb.vy * 0.045); ctx.stroke();
        ctx.fillStyle = 'rgba(192, 132, 252, 0.2)'; ctx.beginPath(); ctx.arc(eb.x, eb.y, r * 2.05, 0, TAU); ctx.fill();
        const g = ctx.createRadialGradient(eb.x - r * 0.3, eb.y - r * 0.35, r * 0.1, eb.x, eb.y, r);
        g.addColorStop(0, '#7e22ce'); g.addColorStop(0.65, '#4c1d95'); g.addColorStop(1, '#2e1065');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(eb.x, eb.y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(233, 213, 255, 0.9)'; ctx.lineWidth = 1.9; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(eb.x - r * 0.32, eb.y - r * 0.34, r * 0.26, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(216,180,254,0.55)'; ctx.beginPath(); ctx.arc(eb.x + r * 0.28, eb.y + r * 0.3, r * 0.17, 0, TAU); ctx.fill();
        ctx.restore();
      } else if (eb.type === 'venom') {
        const ang = Math.atan2(eb.vy, eb.vx);
        ctx.save(); ctx.translate(eb.x, eb.y); ctx.rotate(ang);
        ctx.fillStyle = 'rgba(45, 212, 191, 0.2)'; ctx.beginPath(); ctx.ellipse(-r * 0.3, 0, r * 2.3, r * 1.5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#0d9488';
        ctx.beginPath(); ctx.moveTo(r * 1.55, 0); ctx.quadraticCurveTo(r * 0.2, -r * 1.12, -r * 1.9, 0); ctx.quadraticCurveTo(r * 0.2, r * 1.12, r * 1.55, 0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#99f6e4'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = '#ccfbf1'; ctx.beginPath(); ctx.arc(r * 0.35, -r * 0.2, r * 0.3, 0, TAU); ctx.fill();
        ctx.restore();
      } else {
        ctx.save(); ctx.translate(eb.x, eb.y); ctx.rotate(eb.spin + animTime * 7.5);
        ctx.fillStyle = 'rgba(251, 146, 60, 0.2)'; ctx.beginPath(); ctx.arc(0, 0, r * 2.05, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fb923c';
        ctx.beginPath(); ctx.moveTo(r * 1.75, 0); ctx.quadraticCurveTo(-r * 0.25, -r * 1.3, -r * 1.3, 0); ctx.quadraticCurveTo(-r * 0.25, r * 1.3, r * 1.75, 0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffedd5'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = '#fff7ed'; ctx.beginPath(); ctx.arc(r * 0.35, 0, r * 0.28, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawPlayerBullets() {
    for (const b of bullets) {
      const ang = Math.atan2(b.vy, b.vx);
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
      if (b.type === 'harpoon') {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.5)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-38, 0); ctx.stroke();
        ctx.fillStyle = 'rgba(125, 211, 252, 0.24)'; ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.moveTo(-10, -3.4); ctx.lineTo(-19, -7); ctx.lineTo(-16, 0); ctx.lineTo(-19, 7); ctx.lineTo(-10, 3.4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.beginPath(); ctx.moveTo(-12, -3.6); ctx.lineTo(7, -3.6); ctx.lineTo(17, 0); ctx.lineTo(7, 3.6); ctx.lineTo(-12, 3.6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = '#fffbeb'; ctx.fillRect(-6, -1.3, 12, 2.2);
      } else {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-30, 0); ctx.stroke();
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)'; ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, TAU); ctx.fill();
        const g = ctx.createRadialGradient(-2.5, -2.8, 1, 0, 0, 8.2);
        g.addColorStop(0, '#64748b'); g.addColorStop(0.55, '#1f2937'); g.addColorStop(1, '#0b1220');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 8.2, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(-2.8, -3, 2.1, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawFloatingTexts() {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const f of floatingTexts) {
      const k = clamp(f.life / f.maxLife, 0, 1);
      ctx.globalAlpha = clamp(k * 1.7, 0, 1);
      ctx.font = `${f.weight} ${f.size}px "Segoe UI", system-ui, -apple-system, sans-serif`;
      const pop = f.life > f.maxLife - 0.1 ? 1 + (f.life - (f.maxLife - 0.1)) * 1.6 : 1;
      ctx.lineWidth = Math.max(3, f.size * 0.22);
      ctx.strokeStyle = f.stroke;
      ctx.strokeText(f.txt, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.txt, f.x, f.y);
      if (pop > 1.001) { /* scale pop intentionally omitted for crisp text */ }
    }
    ctx.restore();
  }

  function drawScreenFx() {
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.76);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.72, 'rgba(0,3,12,0.2)'); vg.addColorStop(1, 'rgba(0,3,12,0.62)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    if (game.lightning > 0.01) {
      const a = clamp(game.lightning / 0.26, 0, 1);
      ctx.fillStyle = `rgba(196, 226, 255, ${(a * 0.24).toFixed(3)})`; ctx.fillRect(0, 0, w, h);
    }
    if (game.hurtFlash > 0.01) {
      ctx.fillStyle = `rgba(220, 38, 38, ${(game.hurtFlash * 0.32).toFixed(3)})`; ctx.fillRect(0, 0, w, h);
    }
    if (game.mode === 'playing' && ship.hp > 0 && ship.hp / ship.maxHp < 0.3) {
      const inten = 1 - ship.hp / (ship.maxHp * 0.3);
      const a = (0.13 + 0.07 * Math.sin(game.lowHpPulse * 6.5)) * inten;
      const rg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
      rg.addColorStop(0, 'rgba(185, 28, 28, 0)'); rg.addColorStop(1, `rgba(185, 28, 28, ${Math.max(0, a).toFixed(3)})`);
      ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    }
    if (game.flash > 0.01) {
      ctx.fillStyle = `rgba(255, 244, 214, ${(game.flash * 0.55).toFixed(3)})`; ctx.fillRect(0, 0, w, h);
    }
  }

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sh = game.shake;
    const ox = sh > 0.2 ? (Math.random() * 2 - 1) * sh : 0;
    const oy = sh > 0.2 ? (Math.random() * 2 - 1) * sh * 0.7 : 0;
    const d = game.dawn;
    ctx.save();
    ctx.translate(ox, oy);
    drawSky();
    drawIsland();
    drawSeaBase();
    drawSunPath();
    drawHarbor();
    drawMonsters();
    drawShip();
    drawWaveLayer(world.frontWave, 9, 0.007, 1.22, 0.8, mixColor('#071e3a', '#1d5787', d), 0.18 + d * 0.16, 2.0);
    drawWaveLayer(world.foreWave, 11, 0.0058, 1.55, 2.1, mixColor('#031426', '#0c3d63', d), 0.11 + d * 0.13, 2.2);
    drawRain();
    drawParticles();
    drawEnemyBullets();
    drawPlayerBullets();
    drawFloatingTexts();
    ctx.restore();
    drawScreenFx();
  }

  // ───────────────────────────── HUD ─────────────────────────────
  function setCooldownUi(el, remain, total) {
    if (remain > 0.045) {
      const frac = clamp(remain / total, 0, 1);
      if (!el.classList.contains('on')) el.classList.add('on');
      el.style.background = `conic-gradient(rgba(2, 7, 18, 0.82) ${(frac * 360).toFixed(1)}deg, rgba(2, 7, 18, 0.2) 0deg)`;
      const txt = remain >= 1 ? remain.toFixed(1) : remain.toFixed(1);
      if (el.textContent !== txt) el.textContent = txt;
    } else if (el.classList.contains('on')) {
      el.classList.remove('on'); el.textContent = '';
    }
  }

  function updateHud() {
    const hpR = clamp(ship.hp / ship.maxHp, 0, 1), shR = clamp(ship.shield / ship.maxShield, 0, 1);
    ui.hpBar.style.width = (hpR * 100).toFixed(1) + '%';
    ui.shBar.style.width = (shR * 100).toFixed(1) + '%';
    const hpTxt = String(Math.max(0, Math.ceil(ship.hp))), shTxt = String(Math.max(0, Math.round(ship.shield)));
    if (ui.hpTxt.textContent !== hpTxt) ui.hpTxt.textContent = hpTxt;
    if (ui.shTxt.textContent !== shTxt) ui.shTxt.textContent = shTxt;
    const waveTxt = `${game.wave}/${MAX_WAVE}`;
    if (ui.waveTxt.textContent !== waveTxt) ui.waveTxt.textContent = waveTxt;
    const cfg = game.waveCfg || WAVES[0];
    const subTxt = cfg.boss ? 'BOSS' : `${Math.min(cfg.total, game.waveKills)}/${cfg.total}`;
    if (ui.waveSub.textContent !== subTxt) ui.waveSub.textContent = subTxt;
    const goldTxt = String(game.gold);
    if (ui.goldTxt.textContent !== goldTxt) ui.goldTxt.textContent = goldTxt;

    const boss = monsters.find(m => m.type === 'kraken' && !m.dead);
    const showBoss = !!boss && (game.mode === 'playing' || game.mode === 'clearing') && boss.x < w + 40;
    if (ui.bossBar.classList.contains('show') !== showBoss) {
      ui.bossBar.classList.toggle('show', showBoss);
      ui.bossBar.setAttribute('aria-hidden', showBoss ? 'false' : 'true');
    }
    if (showBoss) {
      const pct = clamp(boss.hp / boss.maxHp, 0, 1);
      const name = boss.isFinal ? 'THỦY THẦN KRAKEN' : 'KRAKEN CỔ ĐẠI';
      if (ui.bossName.textContent !== name) ui.bossName.textContent = name;
      const pt = `${Math.ceil(pct * 100)}%`;
      if (ui.bossPct.textContent !== pt) ui.bossPct.textContent = pt;
      ui.bossFill.style.width = (pct * 100).toFixed(1) + '%';
    }

    setCooldownUi(ui.dashCd, ship.dashCd, BASE.dashCd);
    setCooldownUi(ui.volleyCd, ship.volleyCd, BASE.volleyCd);
    setCooldownUi(ui.shieldCd, ship.shieldCd, BASE.shieldCd);
    const firing = holdingFireTouch || (holdingFireKey && game.mode === 'playing');
    if (ui.fireBtn.classList.contains('firing') !== firing) ui.fireBtn.classList.toggle('firing', firing);
  }

  // ───────────────────────────── MAIN LOOP & INIT ─────────────────────────────
  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    animTime += dt;
    updateEnvironment(dt);
    if (game.mode === 'playing') {
      updateEffects(dt);
      updatePlaying(dt);
    } else if (game.mode === 'clearing') {
      updateEffects(dt);
      updateClearing(dt);
    } else if (game.mode === 'ending') {
      updateEffects(dt);
      updateEnding(dt);
    } else if (game.mode === 'dying') {
      updateEffects(dt);
      updateDying(dt);
    }
    render();
    updateHud();
    requestAnimationFrame(frame);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(320, window.innerWidth);
    h = Math.max(320, window.innerHeight);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    computeWorld();
    if (game.mode === 'menu') {
      ship.x = clamp(w * 0.26, 80, w * 0.4);
      ship.y = lerp(world.arenaTop, world.arenaBottom, 0.55);
    } else {
      ship.x = clamp(ship.x || w * 0.22, 64, w * 0.49);
      ship.y = clamp(ship.y || lerp(world.arenaTop, world.arenaBottom, 0.62), world.arenaTop, world.arenaBottom);
    }
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 140));

  resize();
  refreshSoundBtn();
  ship.hp = 100; ship.maxHp = 100; ship.maxShield = shipMaxShield(); ship.shield = ship.maxShield;
  game.waveCfg = WAVES[0];
  ship.x = clamp(w * 0.26, 80, w * 0.4);
  ship.y = lerp(world.arenaTop, world.arenaBottom, 0.55);
  showMenuOverlay();
  document.body.classList.add('ui-hidden');
  last = performance.now();
  requestAnimationFrame(frame);
})();
