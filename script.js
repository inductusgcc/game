// Prism Panic Protocol
// A lane-routing arcade strategy game built with vanilla JS + Canvas.

(() => {
  'use strict';

  const LANE_COUNT = 6;
  const BASE_ROUND_TIME = 40;
  const CANVAS_WIDTH = 880;
  const CANVAS_HEIGHT = 560;

  const state = {
    running: false,
    paused: false,
    score: 0,
    combo: 1,
    comboTimer: 0,
    bestScore: Number(localStorage.getItem('ppp_best_score') || 0),
    soundOn: localStorage.getItem('ppp_sound') !== 'off',
    round: 1,
    roundTime: BASE_ROUND_TIME,
    roundTimer: BASE_ROUND_TIME,
    health: 5,
    lane: Math.floor(LANE_COUNT / 2),
    spawnClock: 0,
    spawnRate: 1.15,
    hazardRate: 0.35,
    itemSpeed: 150,
    charge: 0,
    frenzy: false,
    frenzyTimer: 0,
    lastTime: 0,
    survivalClock: 0,
    particles: [],
    items: [],
    pointerX: null,
    theme: localStorage.getItem('ppp_theme') || 'neon',
  };

  // DOM references
  const mainMenu = document.getElementById('mainMenu');
  const gameScreen = document.getElementById('gameScreen');
  const howModal = document.getElementById('howModal');
  const gameOverModal = document.getElementById('gameOverModal');
  const bestScoreMenu = document.getElementById('bestScoreMenu');
  const bestScoreOver = document.getElementById('bestScoreOver');
  const finalScore = document.getElementById('finalScore');
  const overTitle = document.getElementById('overTitle');
  const scoreValue = document.getElementById('scoreValue');
  const comboValue = document.getElementById('comboValue');
  const healthValue = document.getElementById('healthValue');
  const timerBar = document.getElementById('timerBar');
  const chargeBar = document.getElementById('chargeBar');
  const soundBtn = document.getElementById('soundBtn');
  const themeBtn = document.getElementById('themeBtn');
  const themeLabel = document.getElementById('themeLabel');
  const pauseBtn = document.getElementById('pauseBtn');
  const popupLayer = document.getElementById('popupLayer');
  const canvasWrap = document.getElementById('canvasWrap');
  const touchControls = document.getElementById('touchControls');

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // Web Audio lightweight synth effects
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  function beep({ freq = 440, duration = 0.08, type = 'sine', gain = 0.05, slide = 0 }) {
    if (!state.soundOn) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.linearRampToValueAtTime(freq + slide, t + duration);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  const sounds = {
    click: () => beep({ freq: 510, duration: 0.05, type: 'triangle', gain: 0.03 }),
    score: () => beep({ freq: 720, duration: 0.08, type: 'triangle', gain: 0.05, slide: 120 }),
    combo: () => {
      beep({ freq: 860, duration: 0.09, type: 'square', gain: 0.06, slide: 260 });
      setTimeout(() => beep({ freq: 1080, duration: 0.06, type: 'triangle', gain: 0.04 }), 40);
    },
    warning: () => beep({ freq: 190, duration: 0.18, type: 'sawtooth', gain: 0.05, slide: -60 }),
    lose: () => beep({ freq: 140, duration: 0.45, type: 'sawtooth', gain: 0.08, slide: -90 }),
    win: () => {
      beep({ freq: 630, duration: 0.13, type: 'triangle', gain: 0.05, slide: 180 });
      setTimeout(() => beep({ freq: 860, duration: 0.14, type: 'triangle', gain: 0.06, slide: 190 }), 80);
    },
  };

  // UI
  function syncUI() {
    scoreValue.textContent = Math.floor(state.score);
    comboValue.textContent = `x${state.combo}` + (state.frenzy ? ' ⚡' : '');
    healthValue.textContent = state.health;
    timerBar.style.width = `${Math.max(0, (state.roundTimer / state.roundTime) * 100)}%`;
    chargeBar.style.width = `${Math.min(100, state.charge)}%`;
    bestScoreMenu.textContent = state.bestScore;
    bestScoreOver.textContent = state.bestScore;
    soundBtn.textContent = `Sound: ${state.soundOn ? 'On' : 'Off'}`;
    themeLabel.textContent = state.theme === 'light' ? 'Aurora' : 'Neon';
  }

  function showPopup(text, x, y, kind = 'good') {
    const p = document.createElement('div');
    p.className = `popup ${kind}`;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.textContent = text;
    popupLayer.appendChild(p);
    setTimeout(() => p.remove(), 820);
  }

  function setTheme(theme) {
    state.theme = theme;
    document.body.classList.toggle('light', theme === 'light');
    localStorage.setItem('ppp_theme', theme);
    syncUI();
  }

  function openMenu() {
    mainMenu.classList.remove('hidden');
    gameScreen.classList.add('hidden');
    gameOverModal.classList.add('hidden');
    howModal.classList.add('hidden');
    state.running = false;
    state.paused = false;
    syncUI();
  }

  function startGame() {
    sounds.click();
    mainMenu.classList.add('hidden');
    gameScreen.classList.remove('hidden');
    gameOverModal.classList.add('hidden');

    state.running = true;
    state.paused = false;
    state.score = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.round = 1;
    state.roundTime = BASE_ROUND_TIME;
    state.roundTimer = BASE_ROUND_TIME;
    state.health = 5;
    state.lane = Math.floor(LANE_COUNT / 2);
    state.spawnClock = 0;
    state.spawnRate = 1.15;
    state.hazardRate = 0.35;
    state.itemSpeed = 150;
    state.charge = 0;
    state.frenzy = false;
    state.frenzyTimer = 0;
    state.items.length = 0;
    state.particles.length = 0;
    state.lastTime = performance.now();
    state.survivalClock = 0;

    syncUI();
    requestAnimationFrame(loop);
  }

  function endGame(win = false) {
    state.running = false;
    state.paused = false;
    if (state.score > state.bestScore) {
      state.bestScore = Math.floor(state.score);
      localStorage.setItem('ppp_best_score', state.bestScore);
    }
    finalScore.textContent = Math.floor(state.score);
    bestScoreOver.textContent = state.bestScore;
    overTitle.textContent = win ? 'Protocol Complete!' : 'Reactor Breached';
    gameOverModal.classList.remove('hidden');
    win ? sounds.win() : sounds.lose();
    syncUI();
  }

  // Gameplay entities
  function laneX(lane) {
    const pad = 78;
    const width = CANVAS_WIDTH - pad * 2;
    return pad + (lane / (LANE_COUNT - 1)) * width;
  }

  function spawnItem() {
    const lane = Math.floor(Math.random() * LANE_COUNT);
    const roll = Math.random();
    let type = 'flux';
    if (roll < state.hazardRate) type = 'glitch';
    else if (roll > 0.94) type = 'catalyst';

    state.items.push({
      type,
      lane,
      x: laneX(lane),
      y: -30,
      radius: type === 'catalyst' ? 12 : 10,
      speed: state.itemSpeed * (0.86 + Math.random() * 0.3),
      pulsed: false,
    });
  }

  function pulseAction() {
    if (!state.running || state.paused) return;
    sounds.click();
    let hit = false;
    for (const item of state.items) {
      if (item.type !== 'glitch' || item.pulsed) continue;
      const inLane = Math.abs(item.lane - state.lane) < 0.1;
      const inZone = item.y > CANVAS_HEIGHT - 170 && item.y < CANVAS_HEIGHT - 90;
      if (inLane && inZone) {
        item.pulsed = true;
        hit = true;
        gainScore(90, item.x, item.y, true);
        burst(item.x, item.y, '#ff5eb6', 16);
        showPopup('PURGED', projectToScreen(item.x, item.y).x, projectToScreen(item.x, item.y).y, 'good');
      }
    }
    if (!hit) {
      state.combo = 1;
      state.comboTimer = 0;
      showPopup('MISS', canvas.clientWidth / 2, canvas.clientHeight - 100, 'warn');
      sounds.warning();
    }
  }

  function gainScore(base, x, y, comboEligible = true) {
    if (comboEligible) {
      state.comboTimer = 2.2;
      state.combo += 1;
      if (state.combo % 5 === 0) sounds.combo();
    }

    const bonusMultiplier = state.frenzy ? 1.7 : 1;
    const points = Math.round(base * Math.max(1, state.combo * 0.42) * bonusMultiplier);
    state.score += points;
    state.charge = Math.min(100, state.charge + 6 + state.combo * 0.25);
    sounds.score();

    const pos = projectToScreen(x, y);
    showPopup(`+${points}`, pos.x, pos.y, state.combo > 4 ? 'combo' : 'good');
  }

  function damage() {
    state.health -= 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.charge = Math.max(0, state.charge - 22);
    canvasWrap.classList.remove('shake');
    void canvasWrap.offsetWidth;
    canvasWrap.classList.add('shake');
    sounds.warning();
    showPopup('-1 Integrity', canvas.clientWidth / 2, canvas.clientHeight - 70, 'warn');
    if (state.health <= 0) endGame(false);
  }

  function burst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 140;
      state.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.6 + Math.random() * 0.5,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  function projectToScreen(x, y) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (x / CANVAS_WIDTH) * rect.width,
      y: (y / CANVAS_HEIGHT) * rect.height,
    };
  }

  function levelUpRound() {
    state.round += 1;
    state.roundTime = Math.max(24, BASE_ROUND_TIME - (state.round - 1) * 2);
    state.roundTimer = state.roundTime;
    state.spawnRate = Math.max(0.44, state.spawnRate * 0.89);
    state.itemSpeed *= 1.08;
    state.hazardRate = Math.min(0.62, state.hazardRate + 0.03);
    state.health = Math.min(7, state.health + 1);
    state.score += 300 + state.round * 42;
    showPopup(`Round ${state.round}!`, canvas.clientWidth / 2, 72, 'combo');
    sounds.win();
  }

  function drawScene(dt) {
    // Background field lines
    const t = performance.now() * 0.001;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    for (let i = 0; i < 32; i++) {
      const alpha = 0.06 + (i % 3) * 0.015;
      ctx.strokeStyle = `rgba(130,160,255,${alpha})`;
      ctx.beginPath();
      const wave = Math.sin(t * 0.8 + i * 0.6) * 14;
      ctx.moveTo(0, i * 22 + wave);
      ctx.lineTo(CANVAS_WIDTH, i * 22 + wave + 18);
      ctx.stroke();
    }

    // Lanes + pulse zone
    const catchY = CANVAS_HEIGHT - 110;
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      const x = laneX(lane);
      ctx.strokeStyle = 'rgba(220,230,255,0.12)';
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_HEIGHT);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = lane === state.lane ? 'rgba(77,243,255,0.15)' : 'rgba(255,255,255,0.03)';
      ctx.fillRect(x - 32, catchY - 14, 64, 26);
    }

    // Player router
    const px = laneX(state.lane);
    ctx.save();
    ctx.shadowBlur = 20;
    ctx.shadowColor = '#4df3ff';
    ctx.fillStyle = '#89f9ff';
    roundRect(ctx, px - 28, CANVAS_HEIGHT - 76, 56, 24, 9);
    ctx.fill();
    ctx.restore();

    // Items update/render
    for (let i = state.items.length - 1; i >= 0; i--) {
      const it = state.items[i];
      it.y += it.speed * dt;

      const inCatchZone = it.y >= catchY - 8;
      if (inCatchZone) {
        if (it.type === 'flux' && it.lane === state.lane) {
          gainScore(45, it.x, it.y, true);
          burst(it.x, it.y, '#5cf5ff', 11);
          state.items.splice(i, 1);
          continue;
        }

        if (it.type === 'catalyst' && it.lane === state.lane) {
          gainScore(140, it.x, it.y, true);
          state.roundTimer = Math.min(state.roundTime, state.roundTimer + 2.2);
          showPopup('+Time', projectToScreen(it.x, it.y).x, projectToScreen(it.x, it.y).y - 16, 'combo');
          burst(it.x, it.y, '#ffe56a', 16);
          state.items.splice(i, 1);
          continue;
        }

        if (it.type === 'glitch' && !it.pulsed) {
          if (it.y > CANVAS_HEIGHT - 70) {
            burst(it.x, it.y, '#ff4e9e', 16);
            state.items.splice(i, 1);
            damage();
            continue;
          }
        }
      }

      if (it.y > CANVAS_HEIGHT + 40) {
        state.items.splice(i, 1);
        continue;
      }

      // Draw item
      if (it.type === 'flux') {
        drawDiamond(it.x, it.y, it.radius, '#66f4ff');
      } else if (it.type === 'glitch') {
        drawGlitch(it.x, it.y, it.radius + 2, it.pulsed);
      } else {
        drawCircle(it.x, it.y, it.radius + 1, '#ffd95d');
      }
    }

    // particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 130 * dt;
      ctx.globalAlpha = Math.max(0, p.life);
      drawCircle(p.x, p.y, p.size, p.color);
      ctx.globalAlpha = 1;
    }

    // Pulse zone hint
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, 30, catchY - 30, CANVAS_WIDTH - 60, 48, 14);
    ctx.fill();

    if (state.paused) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 44px Manrope';
      ctx.fillText('Paused', CANVAS_WIDTH / 2 - 70, CANVAS_HEIGHT / 2);
    }
  }

  function roundRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawCircle(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDiamond(x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(performance.now() * 0.002);
    ctx.shadowBlur = 12;
    ctx.shadowColor = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawGlitch(x, y, r, pulsed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(performance.now() * 0.004);
    ctx.strokeStyle = pulsed ? '#63ffa7' : '#ff5eb6';
    ctx.lineWidth = 3;
    ctx.shadowBlur = 10;
    ctx.shadowColor = pulsed ? '#63ffa7' : '#ff5eb6';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 / 6) * i;
      const rr = i % 2 === 0 ? r : r * 0.45;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function loop(ts) {
    if (!state.running) return;

    const dt = Math.min(0.033, (ts - state.lastTime) / 1000);
    state.lastTime = ts;

    if (!state.paused) {
      state.spawnClock += dt;
      state.roundTimer -= dt;
      state.comboTimer -= dt;
      state.survivalClock += dt;

      if (state.comboTimer <= 0) state.combo = 1;

      if (state.charge >= 100 && !state.frenzy) {
        state.frenzy = true;
        state.frenzyTimer = 8;
        showPopup('FRENZY x1.7', canvas.clientWidth / 2, 110, 'combo');
        sounds.combo();
      }

      if (state.frenzy) {
        state.frenzyTimer -= dt;
        state.charge = Math.max(0, state.charge - 13 * dt);
        if (state.frenzyTimer <= 0 || state.charge <= 2) {
          state.frenzy = false;
          state.charge = Math.max(0, state.charge - 20);
        }
      }

      if (state.spawnClock >= state.spawnRate) {
        state.spawnClock = 0;
        spawnItem();
        if (Math.random() > 0.7) spawnItem();
      }

      if (state.survivalClock >= 1) {
        state.survivalClock = 0;
        state.score += 5 + state.round;
      }

      if (state.roundTimer <= 0) {
        levelUpRound();
      }
    }

    drawScene(dt);
    syncUI();
    requestAnimationFrame(loop);
  }

  function moveLane(delta) {
    if (!state.running || state.paused) return;
    state.lane = Math.max(0, Math.min(LANE_COUNT - 1, state.lane + delta));
  }

  // Input handlers
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') moveLane(-1);
    if (e.code === 'ArrowRight' || e.code === 'KeyD') moveLane(1);
    if (e.code === 'Space') {
      e.preventDefault();
      pulseAction();
    }
    if (e.code === 'Escape' && state.running) {
      state.paused = !state.paused;
      sounds.click();
    }
  });

  let touchStartX = 0;
  canvas.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].clientX;
  }, { passive: true });

  canvas.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 28) moveLane(dx > 0 ? 1 : -1);
    else pulseAction();
  }, { passive: true });

  touchControls.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-control]');
    if (!btn) return;
    const ctl = btn.getAttribute('data-control');
    if (ctl === 'left') moveLane(-1);
    if (ctl === 'right') moveLane(1);
    if (ctl === 'pulse') pulseAction();
  });

  // Buttons
  document.getElementById('playBtn').addEventListener('click', () => {
    audioCtx.resume();
    startGame();
  });
  document.getElementById('howBtn').addEventListener('click', () => {
    sounds.click();
    howModal.classList.remove('hidden');
  });
  document.getElementById('closeHowBtn').addEventListener('click', () => {
    sounds.click();
    howModal.classList.add('hidden');
  });
  document.getElementById('restartBtn').addEventListener('click', () => {
    audioCtx.resume();
    startGame();
  });
  document.getElementById('menuBtn').addEventListener('click', () => {
    sounds.click();
    openMenu();
  });
  soundBtn.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    localStorage.setItem('ppp_sound', state.soundOn ? 'on' : 'off');
    sounds.click();
    syncUI();
  });
  themeBtn.addEventListener('click', () => {
    sounds.click();
    setTheme(state.theme === 'light' ? 'neon' : 'light');
  });
  pauseBtn.addEventListener('click', () => {
    state.paused = !state.paused;
    sounds.click();
  });

  gameOverModal.addEventListener('click', (e) => {
    if (e.target === gameOverModal) gameOverModal.classList.add('hidden');
  });
  howModal.addEventListener('click', (e) => {
    if (e.target === howModal) howModal.classList.add('hidden');
  });

  setTheme(state.theme);
  syncUI();
  openMenu();
})();
