// DOM要素
const p1HpEl = document.getElementById('p1-hp');
const p2HpEl = document.getElementById('p2-hp');
const p1Tofu = document.getElementById('p1-tofu');
const p2Tofu = document.getElementById('p2-tofu');
const p1ChargeEl = document.getElementById('p1-charge');
const p2ChargeEl = document.getElementById('p2-charge');
const p1ActionBox = document.getElementById('p1-action-box');
const p2ActionBox = document.getElementById('p2-action-box');
const p1RoleEl = document.getElementById('p1-role');
const p2RoleEl = document.getElementById('p2-role');
const phaseText = document.getElementById('phase-text');
const subText = document.getElementById('sub-text');
const centerPrompt = document.getElementById('center-prompt');
const pulseRing = document.getElementById('pulse-ring');
const impactFxEl = document.getElementById('impact-fx');
const arenaEl = document.getElementById('arena');
const roomScoreBoard = document.getElementById('room-score-board');

const startBtn = document.getElementById('start-btn');
const stageBtns = document.querySelectorAll('.stage-btn');
const toggleCustomStageBtn = document.getElementById('toggle-custom-stage');
const customStagePanel = document.getElementById('custom-stage-panel');
const applyCustomStageBtn = document.getElementById('apply-custom-stage');

const playModeSelect = document.getElementById('play-mode');
const roomPassInput = document.getElementById('room-pass');
const connectBtn = document.getElementById('connect-btn');
const connStatus = document.getElementById('conn-status');
const myRateBadge = document.getElementById('my-rate-badge');

const p1NameInput = document.getElementById('p1-name-input');
const p2NameInput = document.getElementById('p2-name-input');
const p1NameDisplay = document.getElementById('p1-name-display');
const p2NameDisplay = document.getElementById('p2-name-display');
const p1SkillDesc = document.getElementById('p1-skill-desc');
const p2SkillDesc = document.getElementById('p2-skill-desc');
const p1ControlSelect = document.getElementById('p1-control-mode');
const p2ControlSelect = document.getElementById('p2-control-mode');

let p1Name = localStorage.getItem('tofu_p1_name') || '1P豆腐';
let p2Name = localStorage.getItem('tofu_p2_name') || '2P豆腐';
let myRating = Number(localStorage.getItem('tofu_my_rate')) || 1500;
let p1MatchRate = null;
let p2MatchRate = null;
let p1RoomWins = 0;
let p2RoomWins = 0;

let p1ControlMode = 'classic';
let p2ControlMode = 'classic';

let bpm = 125;
let rhythmPattern = new Array(1, 1, 1, 1);
let patternIndex = 0;

let isPlaying = false;
let animId = null;
let lastFrameTime = 0;
let stepStartTime = 0;
let currentStepDuration = 480;
let isFeintStep = false;

let turnPhase = 'LEAD';
let attacker = 1;
let leadDir = null;
let chargeLevel = 0;
let reactDir = null;

let p1Hp = 100;
let p2Hp = 100;

let p1HoldingDir = null;
let p2HoldingDir = null;
let p1Charge = 0;
let p2Charge = 0;

let p1GuardSpeedBuff = false;
let p2GuardSpeedBuff = false;
let p1PassPowerBuff = false;
let p2PassPowerBuff = false;

let p1Rhythm = { lastTime: 0, prevInterval: 0, combo: 0, active: false };
let p2Rhythm = { lastTime: 0, prevInterval: 0, combo: 0, active: false };

// ブラウザ標準 WebSocket 直接通信用
let ws = null;
let roomTopic = '';
let isOnlineMatched = false;
let myOnlineRole = 1;
const myClientId = 'tofu_' + Math.random().toString(36).substring(2, 10);

const P1_KEYS = { KeyW: 'UP', KeyS: 'DOWN', KeyA: 'LEFT', KeyD: 'RIGHT' };
const P2_KEYS = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT' };
const SYMBOLS = { UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' };
const OPPOSITE = { UP: 'DOWN', DOWN: 'UP', LEFT: 'RIGHT', RIGHT: 'LEFT' };

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playTone(freq, type = 'sine', dur = 0.08) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
  osc.stop(audioCtx.currentTime + dur);
}

function playHeavyImpactSound(level) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;

  if (level === 0) {
    playTone(160, 'sawtooth', 0.15);
    return;
  }

  const subOsc = audioCtx.createOscillator();
  const subGain = audioCtx.createGain();
  subOsc.type = level === 2 ? 'sawtooth' : 'triangle';
  subOsc.frequency.setValueAtTime(level === 2 ? 150 : 125, now);
  subOsc.frequency.exponentialRampToValueAtTime(level === 2 ? 28 : 42, now + (level === 2 ? 0.35 : 0.24));

  subGain.gain.setValueAtTime(level === 2 ? 0.65 : 0.45, now);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + (level === 2 ? 0.38 : 0.26));

  subOsc.connect(subGain);
  subGain.connect(audioCtx.destination);
  subOsc.start(now);
  subOsc.stop(now + (level === 2 ? 0.38 : 0.26));

  if (level === 2) {
    const bufferSize = Math.floor(audioCtx.sampleRate * 0.32);
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = audioCtx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(75, now + 0.32);

    const nGain = audioCtx.createGain();
    nGain.gain.setValueAtTime(0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(audioCtx.destination);
    noise.start(now);
  }
}
function getRankTitle(rate) {
  if (rate >= 1800) return '【豆腐神】';
  if (rate >= 1650) return '【豆腐師範】';
  if (rate >= 1550) return '【黒帯豆腐】';
  if (rate >= 1450) return '【一人前豆腐】';
  if (rate >= 1350) return '【見習い豆腐】';
  return '【崩れ豆腐】';
}

function updateRatingDisplay() {
  if (myRateBadge) {
    myRateBadge.textContent = `マイレート: ${getRankTitle(myRating)} R${myRating}`;
  }
  const m1 = p1ControlMode === 'modern' ? '[M]' : '[C]';
  const m2 = p2ControlMode === 'modern' ? '[M]' : '[C]';
  const mode = playModeSelect.value;

  if (mode === 'random' && isOnlineMatched && p1MatchRate !== null && p2MatchRate !== null) {
    if (p1NameDisplay) p1NameDisplay.textContent = `${getRankTitle(p1MatchRate)}${p1Name}${m1} (R${p1MatchRate})`;
    if (p2NameDisplay) p2NameDisplay.textContent = `${getRankTitle(p2MatchRate)}${p2Name}${m2} (R${p2MatchRate})`;
    if (roomScoreBoard) roomScoreBoard.classList.add('hidden');
  } else if (mode === 'online' && isOnlineMatched) {
    if (p1NameDisplay) p1NameDisplay.textContent = `${p1Name}${m1}`;
    if (p2NameDisplay) p2NameDisplay.textContent = `${p2Name}${m2}`;
    if (roomScoreBoard) {
      roomScoreBoard.classList.remove('hidden');
      roomScoreBoard.textContent = `★ ${p1RoomWins}勝 - ${p2RoomWins}勝 ★`;
    }
  } else {
    if (p1NameDisplay) p1NameDisplay.textContent = `${p1Name}${m1}`;
    if (p2NameDisplay) p2NameDisplay.textContent = `${p2Name}${m2}`;
    if (roomScoreBoard) roomScoreBoard.classList.add('hidden');
  }
}
updateRatingDisplay();

const PART_SKILLS = {
  skin: { white: '標準', fried: '被ダメ-2', matcha: '防御時HP+4', sesame: '溜め速度+20%', chili: '全火力+3' },
  eyes: { normal: '標準', angry: '反撃+5', chill: 'ミス被ダメ-3', star: '全溜め+7' },
  acc:  { band: '防御で溜め加速', crown: '初期溜め50%', glasses: '半溜め+4', none: 'パス後火力+3' }
};

function updateSkillDescUI(playerNum) {
  const tofu = playerNum === 1 ? p1Tofu : p2Tofu;
  const descEl = playerNum === 1 ? p1SkillDesc : p2SkillDesc;
  const mode = playerNum === 1 ? p1ControlMode : p2ControlMode;
  if (!tofu || !descEl) return;
  const s1 = PART_SKILLS.skin[tofu.dataset.skin] || '標準';
  const s2 = PART_SKILLS.eyes[tofu.dataset.eyes] || '標準';
  const s3 = PART_SKILLS.acc[tofu.dataset.acc] || '標準';
  const modeTag = mode === 'modern' ? '【モダン:リズム超緩和/火力-1】' : '【クラシック:標準】';
  descEl.textContent = `${modeTag} ${s1} / ${s2} / ${s3}`;
}
updateSkillDescUI(1);
updateSkillDescUI(2);

if (p1ControlSelect) {
  p1ControlSelect.addEventListener('change', () => {
    p1ControlMode = p1ControlSelect.value;
    updateRatingDisplay();
    updateSkillDescUI(1);
    syncOnline({ type: 'CTRL_MODE', player: 1, mode: p1ControlMode });
  });
}

if (p2ControlSelect) {
  p2ControlSelect.addEventListener('change', () => {
    p2ControlMode = p2ControlSelect.value;
    updateRatingDisplay();
    updateSkillDescUI(2);
    syncOnline({ type: 'CTRL_MODE', player: 2, mode: p2ControlMode });
  });
}

if (p1NameInput) {
  p1NameInput.value = p1Name;
  p1NameInput.addEventListener('input', () => {
    p1Name = p1NameInput.value.trim() || '1P豆腐';
    localStorage.setItem('tofu_p1_name', p1Name);
    updateRatingDisplay();
    if (myOnlineRole === 1) syncOnline({ type: 'PROFILE', player: 1, name: p1Name, rate: myRating });
  });
}

if (p2NameInput) {
  p2NameInput.value = p2Name;
  p2NameInput.addEventListener('input', () => {
    p2Name = p2NameInput.value.trim() || '2P豆腐';
    localStorage.setItem('tofu_p2_name', p2Name);
    updateRatingDisplay();
    if (myOnlineRole === 2) syncOnline({ type: 'PROFILE', player: 2, name: p2Name, rate: myRating });
  });
}

function getPlayerName(playerNum) {
  return playerNum === 1 ? p1Name : p2Name;
}

document.querySelectorAll('.avatar-opt').forEach(sel => {
  sel.addEventListener('change', () => {
    const p = sel.dataset.player;
    const part = sel.dataset.part;
    const target = p === '1' ? p1Tofu : p2Tofu;
    target.dataset[part] = sel.value;
    updateSkillDescUI(Number(p));
    syncOnline({ type: 'AVATAR', player: p, part, val: sel.value });
  });
});

stageBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    stageBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    bpm = Number(btn.dataset.bpm);
    rhythmPattern = btn.dataset.pattern.split(',').map(Number);
    if (isPlaying) startBattle();
  });
});

toggleCustomStageBtn.addEventListener('click', () => {
  customStagePanel.classList.toggle('hidden');
});

applyCustomStageBtn.addEventListener('click', () => {
  const newBpm = Number(document.getElementById('custom-bpm').value);
  const rawPat = document.getElementById('custom-pattern').value;
  const parsed = rawPat.split(',').map(s => Number(s.trim())).filter(n => !isNaN(n) && n >= 0);
  if (newBpm >= 60 && parsed.length > 0) {
    bpm = newBpm;
    rhythmPattern = parsed;
    stageBtns.forEach(b => b.classList.remove('active'));
    if (isPlaying) startBattle();
  }
});
playModeSelect.addEventListener('change', () => {
  const mode = playModeSelect.value;
  if (ws) { ws.close(); ws = null; }
  isOnlineMatched = false;
  p1MatchRate = null;
  p2MatchRate = null;
  p1RoomWins = 0;
  p2RoomWins = 0;
  updateRatingDisplay();

  if (mode === 'local') {
    roomPassInput.disabled = true;
    connectBtn.disabled = true;
    connStatus.textContent = 'ローカル待機中';
  } else if (mode === 'online') {
    roomPassInput.disabled = false;
    connectBtn.disabled = false;
    connStatus.textContent = '合言葉を入力して「接続 / 検索」';
  } else if (mode === 'random') {
    roomPassInput.disabled = true;
    connectBtn.disabled = false;
    connStatus.textContent = '「接続 / 検索」でレート戦相手を探します';
  }

  const p2Group = document.getElementById('p2-dpad-group');
  if (p2Group) p2Group.style.display = (mode !== 'local') ? 'none' : 'flex';
});

// ブラウザ標準 WebSocket 直接通信（公開ブローカーブロードキャストチャンネル）
connectBtn.addEventListener('click', () => {
  const mode = playModeSelect.value;
  if (mode === 'local') return;

  let label = '';
  if (mode === 'online') {
    const pass = roomPassInput.value.trim();
    if (!pass) {
      connStatus.textContent = '※合言葉を入力してください';
      return;
    }
    roomTopic = 'room-' + pass;
    label = `ルーム「${pass}」`;
  } else {
    roomTopic = 'random-global-lobby';
    label = 'ランダムマッチ';
  }

  if (ws) { ws.close(); ws = null; }
  isOnlineMatched = false;
  p1RoomWins = 0;
  p2RoomWins = 0;
  connStatus.textContent = `${label} サーバー接続中...`;

  ws = new WebSocket('wss://ws.ifelse.io');

  const fallbackTimer = setTimeout(() => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      if (ws) ws.close();
      ws = new WebSocket('wss://echo.websocket.org');
      setupWsEvents(mode, label);
    }
  }, 2500);

  ws.addEventListener('open', () => clearTimeout(fallbackTimer));
  setupWsEvents(mode, label);
});

function setupWsEvents(mode, label) {
  ws.onopen = () => {
    myOnlineRole = 1;
    p1MatchRate = myRating;
    connStatus.textContent = mode === 'random'
      ? `対戦相手を検索中... (待機中)`
      : `${label} 待機中！相手の入室を待っています`;
    syncOnline({ type: 'HELLO', rate: myRating });
  };

  ws.onmessage = (event) => {
    let msg = null;
    try { msg = JSON.parse(event.data); } catch (e) { return; }
    if (!msg || msg.room !== roomTopic || msg.sender === myClientId) return;

    if (msg.type === 'HELLO') {
      myOnlineRole = 1;
      isOnlineMatched = true;
      p1MatchRate = myRating;
      p2MatchRate = msg.rate;
      connStatus.textContent = `マッチング成立！(あなたは1P) BATTLE START!で開始`;

      const myName1 = p1NameInput ? p1NameInput.value.trim() || '1P豆腐' : p1Name;
      syncOnline({
        type: 'WELCOME',
        name1: myName1,
        rate1: myRating,
        ctrl1: p1ControlMode,
        skin1: p1Tofu.dataset.skin,
        eyes1: p1Tofu.dataset.eyes,
        acc1: p1Tofu.dataset.acc
      });
      updateRatingDisplay();
    } else if (msg.type === 'WELCOME') {
      myOnlineRole = 2;
      isOnlineMatched = true;
      p1Name = msg.name1;
      p1MatchRate = msg.rate1;
      p2MatchRate = myRating;
      p1ControlMode = msg.ctrl1;
      if (p1ControlSelect) p1ControlSelect.value = msg.ctrl1;
      p1Tofu.dataset.skin = msg.skin1;
      p1Tofu.dataset.eyes = msg.eyes1;
      p1Tofu.dataset.acc = msg.acc1;
      updateSkillDescUI(1);

      connStatus.textContent = `マッチング成立！(あなたは2P) 対戦準備OK！`;
      const myName2 = p2NameInput ? p2NameInput.value.trim() || '2P豆腐' : p2Name;
      syncOnline({ type: 'PROFILE', player: 2, name: myName2, rate: myRating });
      syncOnline({ type: 'CTRL_MODE', player: 2, mode: p2ControlMode });
      syncOnline({ type: 'AVATAR', player: '2', part: 'skin', val: p2Tofu.dataset.skin });
      syncOnline({ type: 'AVATAR', player: '2', part: 'eyes', val: p2Tofu.dataset.eyes });
      syncOnline({ type: 'AVATAR', player: '2', part: 'acc', val: p2Tofu.dataset.acc });
      updateRatingDisplay();
    } else if (msg.type === 'START') {
      bpm = msg.bpm;
      rhythmPattern = msg.rhythmPattern;
      initBattleState();
    } else if (msg.type === 'INPUT') {
      handlePlayerInput(msg.player, msg.dir, msg.chargeLevel, true);
    } else if (msg.type === 'HOLD') {
      if (msg.player === 1) p1HoldingDir = msg.dir;
      else p2HoldingDir = msg.dir;
    } else if (msg.type === 'AVATAR') {
      const target = msg.player === '1' ? p1Tofu : p2Tofu;
      target.dataset[msg.part] = msg.val;
      updateSkillDescUI(Number(msg.player));
    } else if (msg.type === 'PROFILE') {
      if (msg.player === 1) { p1Name = msg.name; p1MatchRate = msg.rate; }
      else { p2Name = msg.name; p2MatchRate = msg.rate; }
      updateRatingDisplay();
    } else if (msg.type === 'CTRL_MODE') {
      if (msg.player === 1) { p1ControlMode = msg.mode; if (p1ControlSelect) p1ControlSelect.value = msg.mode; }
      else { p2ControlMode = msg.mode; if (p2ControlSelect) p2ControlSelect.value = msg.mode; }
      updateRatingDisplay();
      updateSkillDescUI(msg.player);
    }
  };

  ws.onerror = () => {
    connStatus.textContent = `通信エラー：再試行してください`;
  };
}

function syncOnline(data) {
  if (playModeSelect.value !== 'local' && ws && ws.readyState === WebSocket.OPEN && roomTopic) {
    ws.send(JSON.stringify({ ...data, room: roomTopic, sender: myClientId }));
  }
}
startBtn.addEventListener('click', startBattle);

function startBattle() {
  syncOnline({ type: 'START', bpm, rhythmPattern });
  initBattleState();
}

function initBattleState() {
  cancelAnimationFrame(animId);
  p1Hp = 100;
  p2Hp = 100;
  p1Charge = p1Tofu.dataset.acc === 'crown' ? 50 : 0;
  p2Charge = p2Tofu.dataset.acc === 'crown' ? 50 : 0;
  p1HoldingDir = null;
  p2HoldingDir = null;
  p1GuardSpeedBuff = false;
  p2GuardSpeedBuff = false;
  p1PassPowerBuff = false;
  p2PassPowerBuff = false;

  p1Rhythm = { lastTime: 0, prevInterval: 0, combo: p1ControlMode === 'modern' ? 1 : 0, active: p1ControlMode === 'modern' };
  p2Rhythm = { lastTime: 0, prevInterval: 0, combo: p2ControlMode === 'modern' ? 1 : 0, active: p2ControlMode === 'modern' };

  attacker = 1;
  patternIndex = 0;
  updateHpUI();
  updateChargeUI();
  updateRoleBadges();
  updateRatingDisplay();
  isPlaying = true;
  lastFrameTime = performance.now();
  prepareNextStep('LEAD');
  loop();
}

function recordPlayerRhythm(playerNum) {
  const now = performance.now();
  const state = playerNum === 1 ? p1Rhythm : p2Rhythm;
  const mode = playerNum === 1 ? p1ControlMode : p2ControlMode;
  const tolerance = mode === 'modern' ? 0.45 : 0.18;

  if (state.lastTime > 0) {
    const interval = now - state.lastTime;
    if (state.prevInterval > 0 && interval >= 120 && interval <= 3000) {
      const diffRatio = Math.abs(interval - state.prevInterval) / state.prevInterval;
      if (diffRatio <= tolerance) {
        state.combo++;
        state.active = true;
        playTone(1046, 'sine', 0.04);
      } else {
        state.combo = 0;
        state.active = false;
      }
    }
    state.prevInterval = interval;
  }
  state.lastTime = now;
  updateChargeUI();
}

function updateHpUI() {
  p1HpEl.style.width = Math.min(100, Math.max(0, p1Hp)) + '%';
  p2HpEl.style.width = Math.min(100, Math.max(0, p2Hp)) + '%';
}

function updateChargeUI() {
  if (p1ChargeEl) p1ChargeEl.style.width = Math.min(100, p1Charge) + '%';
  if (p2ChargeEl) p2ChargeEl.style.width = Math.min(100, p2Charge) + '%';
  p1Tofu.classList.toggle('charging-aura', p1Charge >= 50 && p1Charge < 100);
  p1Tofu.classList.toggle('max-charged', p1Charge >= 100);
  p1Tofu.classList.toggle('speed-buffed', p1GuardSpeedBuff || p1Rhythm.active);

  p2Tofu.classList.toggle('charging-aura', p2Charge >= 50 && p2Charge < 100);
  p2Tofu.classList.toggle('max-charged', p2Charge >= 100);
  p2Tofu.classList.toggle('speed-buffed', p2GuardSpeedBuff || p2Rhythm.active);
}

function updateRoleBadges() {
  if (attacker === 1) {
    p1RoleEl.textContent = '先出し (攻)';
    p1RoleEl.className = 'role-badge attacker';
    p2RoleEl.textContent = '後出し (守/反)';
    p2RoleEl.className = 'role-badge defender';
  } else {
    p2RoleEl.textContent = '先出し (攻)';
    p2RoleEl.className = 'role-badge attacker';
    p1RoleEl.textContent = '後出し (守/反)';
    p1RoleEl.className = 'role-badge defender';
  }
}

function prepareNextStep(nextPhase) {
  turnPhase = nextPhase;
  const mult = rhythmPattern[patternIndex % rhythmPattern.length];
  patternIndex++;
  const baseMs = 60000 / bpm;

  if (mult === 0) {
    isFeintStep = true;
    currentStepDuration = baseMs * 0.85;
    centerPrompt.textContent = 'FEINT! (リズム刻みチャンス)';
    playTone(220, 'triangle', 0.06);
  } else {
    isFeintStep = false;
    currentStepDuration = baseMs * mult;
    if (turnPhase === 'LEAD') {
      leadDir = null;
      chargeLevel = 0;
      reactDir = null;
      p1ActionBox.textContent = '?';
      p2ActionBox.textContent = '?';
      p1ActionBox.classList.remove('special-card');
      p2ActionBox.classList.remove('special-card');
      p1Tofu.classList.remove('dash-right', 'dash-left', 'guard-pose', 'hit-shake');
      p2Tofu.classList.remove('dash-right', 'dash-left', 'guard-pose', 'hit-shake');
      phaseText.textContent = `${getPlayerName(attacker)} の先出し！`;
      const rState = attacker === 1 ? p1Rhythm : p2Rhythm;
      subText.textContent = rState.active
        ? `♪ マイリズム継続中 (x${rState.combo})！威力UPボーナス！`
        : '相手ターンでも一定テンポで押せば♪コンボ維持可能！';
      centerPrompt.textContent = `${getPlayerName(attacker)} INPUT`;
      playTone(440, 'sine', 0.07);
    } else {
      const defNum = attacker === 1 ? 2 : 1;
      phaseText.textContent = `${getPlayerName(defNum)} の後出し反応！`;
      if (chargeLevel === 2) {
        subText.textContent = '★必殺技が来る！逆キーで返せ！';
        centerPrompt.textContent = 'SPECIAL INCOMING!!';
        playTone(880, 'square', 0.08);
      } else if (chargeLevel === 1) {
        subText.textContent = '+強化攻撃！同キー防御か逆キー反撃！';
        centerPrompt.textContent = 'CHARGE INCOMING!';
        playTone(740, 'square', 0.08);
      } else {
        subText.textContent = '逆キー＝反撃 ／ 同キー＝防御！';
        centerPrompt.textContent = 'REACT NOW!!';
        playTone(660, 'square', 0.08);
      }
    }
  }
  stepStartTime = performance.now();
}
window.addEventListener('keydown', (e) => {
  if (!isPlaying || e.repeat) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();

  let player = null, dir = null;
  if (playModeSelect.value !== 'local') {
    dir = P1_KEYS[e.code] || P2_KEYS[e.code];
    player = myOnlineRole;
  } else {
    if (P1_KEYS[e.code]) { player = 1; dir = P1_KEYS[e.code]; }
    if (P2_KEYS[e.code]) { player = 2; dir = P2_KEYS[e.code]; }
  }
  if (!player || !dir) return;

  const isMyActiveTurn = (!isFeintStep && ((turnPhase === 'LEAD' && player === attacker && !leadDir) || (turnPhase === 'REACT' && player !== attacker && !reactDir)));
  if (!isMyActiveTurn) {
    recordPlayerRhythm(player);
    const rState = player === 1 ? p1Rhythm : p2Rhythm;
    if (rState.active) {
      subText.textContent = `${getPlayerName(player)} リズムキープ中！(♪x${rState.combo})`;
    }
  }

  if (player === 1) p1HoldingDir = dir;
  else p2HoldingDir = dir;
  syncOnline({ type: 'HOLD', player, dir });

  if (!isFeintStep && turnPhase === 'REACT' && player !== attacker && !reactDir) {
    handlePlayerInput(player, dir, 0, false);
  }
});

window.addEventListener('keyup', (e) => {
  if (!isPlaying) return;
  let player = null, dir = null;
  if (playModeSelect.value !== 'local') {
    dir = P1_KEYS[e.code] || P2_KEYS[e.code];
    player = myOnlineRole;
  } else {
    if (P1_KEYS[e.code]) { player = 1; dir = P1_KEYS[e.code]; }
    if (P2_KEYS[e.code]) { player = 2; dir = P2_KEYS[e.code]; }
  }
  if (!player || !dir) return;

  const currentCharge = player === 1 ? p1Charge : p2Charge;
  const wasHolding = player === 1 ? p1HoldingDir : p2HoldingDir;

  if (wasHolding === dir) {
    if (player === 1) { p1HoldingDir = null; p1Charge = 0; }
    else { p2HoldingDir = null; p2Charge = 0; }
    updateChargeUI();
    syncOnline({ type: 'HOLD', player, dir: null });

    if (!isFeintStep && turnPhase === 'LEAD' && player === attacker && !leadDir) {
      let level = currentCharge >= 100 ? 2 : (currentCharge >= 50 ? 1 : 0);
      handlePlayerInput(player, dir, level, false);
    }
  }
});

function handlePlayerInput(player, dir, level, isFromRemote) {
  if (turnPhase === 'LEAD' && player === attacker && !leadDir) {
    leadDir = dir;
    chargeLevel = level;
    recordPlayerRhythm(player);

    if (player === 1) p1GuardSpeedBuff = false;
    else p2GuardSpeedBuff = false;
    updateChargeUI();

    const box = player === 1 ? p1ActionBox : p2ActionBox;
    if (level === 2) {
      box.textContent = '★' + SYMBOLS[dir];
      box.classList.add('special-card');
      playTone(784, 'sawtooth', 0.14);
    } else if (level === 1) {
      box.textContent = '+' + SYMBOLS[dir];
      box.classList.add('special-card');
      playTone(640, 'triangle', 0.1);
    } else {
      box.textContent = SYMBOLS[dir];
      playTone(520, 'sine', 0.05);
    }
    if (!isFromRemote) syncOnline({ type: 'INPUT', player, dir, chargeLevel: level });
  } else if (turnPhase === 'REACT' && player !== attacker && !reactDir) {
    reactDir = dir;
    recordPlayerRhythm(player);
    updateChargeUI();
    if (player === 1) p1ActionBox.textContent = SYMBOLS[dir];
    else p2ActionBox.textContent = SYMBOLS[dir];
    if (!isFromRemote) syncOnline({ type: 'INPUT', player, dir, chargeLevel: 0 });
  }
}

function loop() {
  if (!isPlaying) return;
  const now = performance.now();
  const dt = now - lastFrameTime;
  lastFrameTime = now;

  let p1Speed = 155;
  if (p1Tofu.dataset.skin === 'sesame') p1Speed *= 1.20;
  if (p1GuardSpeedBuff) p1Speed *= 1.45;
  if (p1Rhythm.active) p1Speed *= 1.15;

  let p2Speed = 155;
  if (p2Tofu.dataset.skin === 'sesame') p2Speed *= 1.20;
  if (p2GuardSpeedBuff) p2Speed *= 1.45;
  if (p2Rhythm.active) p2Speed *= 1.15;

  if (p1HoldingDir && p1Charge < 100) {
    const prev = p1Charge;
    p1Charge = Math.min(100, p1Charge + p1Speed * (dt / 1000));
    if (prev < 50 && p1Charge >= 50) playTone(660, 'sine', 0.05);
    if (prev < 100 && p1Charge >= 100) playTone(980, 'sine', 0.08);
    updateChargeUI();
  }
  if (p2HoldingDir && p2Charge < 100) {
    const prev = p2Charge;
    p2Charge = Math.min(100, p2Charge + p2Speed * (dt / 1000));
    if (prev < 50 && p2Charge >= 50) playTone(660, 'sine', 0.05);
    if (prev < 100 && p2Charge >= 100) playTone(980, 'sine', 0.08);
    updateChargeUI();
  }

  const elapsed = now - stepStartTime;
  const progress = Math.min(elapsed / currentStepDuration, 1);
  const size = 145 - (69 * progress);
  pulseRing.style.width = size + 'px';
  pulseRing.style.height = size + 'px';

  if (elapsed >= currentStepDuration) {
    if (isFeintStep) {
      prepareNextStep(turnPhase);
    } else if (turnPhase === 'LEAD') {
      if (!leadDir) {
        const passerTofu = attacker === 1 ? p1Tofu : p2Tofu;
        if (passerTofu.dataset.acc === 'none') {
          if (attacker === 1) p1PassPowerBuff = true;
          else p2PassPowerBuff = true;
        }
        attacker = attacker === 1 ? 2 : 1;
        updateRoleBadges();
        playTone(300, 'triangle', 0.08);
        prepareNextStep('LEAD');
        centerPrompt.textContent = 'PASS! TURN CHANGE';
      } else {
        prepareNextStep('REACT');
      }
    } else {
      if (leadDir) resolveTurn();
      if (p1Hp <= 0 || p2Hp <= 0) { finishBattle(); return; }
      prepareNextStep('LEAD');
    }
  }
  animId = requestAnimationFrame(loop);
}
function calcSkillDamage(baseDmg, atkPlayer, defPlayer, context) {
  const atkTofu = atkPlayer === 1 ? p1Tofu : p2Tofu;
  const defTofu = defPlayer === 1 ? p1Tofu : p2Tofu;
  const atkRhythm = atkPlayer === 1 ? p1Rhythm : p2Rhythm;
  const atkMode = atkPlayer === 1 ? p1ControlMode : p2ControlMode;
  let dmg = baseDmg;

  if (atkMode === 'modern') dmg -= 1;
  if (atkRhythm.active) dmg += 3;

  if (atkTofu.dataset.skin === 'chili') dmg += 3;
  if (context === 'COUNTER' && atkTofu.dataset.eyes === 'angry') dmg += 5;
  if (context === 'NORMAL_HIT' && chargeLevel === 2 && atkTofu.dataset.eyes === 'star') dmg += 7;
  if (context === 'NORMAL_HIT' && chargeLevel === 1 && atkTofu.dataset.acc === 'glasses') dmg += 4;
  if (context === 'NORMAL_HIT') {
    if (atkPlayer === 1 && p1PassPowerBuff) { dmg += 3; p1PassPowerBuff = false; }
    if (atkPlayer === 2 && p2PassPowerBuff) { dmg += 3; p2PassPowerBuff = false; }
  }

  if (defTofu.dataset.skin === 'fried') dmg -= 2;
  if (context === 'NORMAL_HIT' && defTofu.dataset.eyes === 'chill') dmg -= 3;

  return Math.max(1, dmg);
}

function resolveTurn() {
  const defender = attacker === 1 ? 2 : 1;
  const defTofu = defender === 1 ? p1Tofu : p2Tofu;
  const defRhythm = defender === 1 ? p1Rhythm : p2Rhythm;
  const atkRhythm = attacker === 1 ? p1Rhythm : p2Rhythm;

  if (!reactDir) {
    const base = chargeLevel === 2 ? 35 : (chargeLevel === 1 ? 23 : 16);
    const dmg = calcSkillDamage(base, attacker, defender, 'NORMAL_HIT');
    dealDamage(defender, dmg, chargeLevel);
    animateAttack(attacker, defender, chargeLevel);
    centerPrompt.textContent = atkRhythm.active
      ? `♪MY RHYTHM HIT! (-${dmg})`
      : (chargeLevel === 2 ? '★SPECIAL HIT!!' : (chargeLevel === 1 ? '+CHARGE HIT!' : 'TOO SLOW! HIT!'));
    return;
  }

  if (reactDir === OPPOSITE[leadDir]) {
    const base = chargeLevel === 2 ? 32 : (chargeLevel === 1 ? 25 : 20);
    const dmg = calcSkillDamage(base, defender, attacker, 'COUNTER');
    dealDamage(attacker, dmg, chargeLevel);
    animateAttack(defender, attacker, chargeLevel);

    if (defRhythm.active) {
      if (defender === 1) p1Charge = Math.min(100, p1Charge + 20);
      else p2Charge = Math.min(100, p2Charge + 20);
      updateChargeUI();
      centerPrompt.textContent = `♪RHYTHM COUNTER! (-${dmg})`;
    } else {
      centerPrompt.textContent = chargeLevel === 2 ? 'MAX COUNTER!!' : 'COUNTER!!';
    }
    attacker = defender;
    updateRoleBadges();
  } else if (reactDir === leadDir) {
    if (chargeLevel === 2) {
      const dmg = calcSkillDamage(18, attacker, defender, 'GUARD_CRUSH');
      dealDamage(defender, dmg, 2);
      animateAttack(attacker, defender, 2);
      centerPrompt.textContent = '★GUARD CRUSH!!';
    } else {
      p1Tofu.classList.add('guard-pose');
      p2Tofu.classList.add('guard-pose');
      let msg = 'GUARD! TURN CHANGE';

      if (defRhythm.active) {
        if (defender === 1) p1Charge = Math.min(100, p1Charge + 20);
        else p2Charge = Math.min(100, p2Charge + 20);
        updateChargeUI();
        msg = '♪MY RHYTHM GUARD (+20%)!';
      }
      if (defTofu.dataset.skin === 'matcha') {
        if (defender === 1) p1Hp = Math.min(100, p1Hp + 4);
        else p2Hp = Math.min(100, p2Hp + 4);
        updateHpUI();
        msg = 'GUARD & HEAL +4!';
      }
      if (defTofu.dataset.acc === 'band') {
        if (defender === 1) p1GuardSpeedBuff = true;
        else p2GuardSpeedBuff = true;
        updateChargeUI();
        msg = 'GUARD & SPEED UP!';
      }

      centerPrompt.textContent = msg;
      playTone(880, 'triangle', 0.1);
      attacker = defender;
      updateRoleBadges();
    }
  } else {
    const base = chargeLevel === 2 ? 35 : (chargeLevel === 1 ? 22 : 15);
    const dmg = calcSkillDamage(base, attacker, defender, 'NORMAL_HIT');
    dealDamage(defender, dmg, chargeLevel);
    animateAttack(attacker, defender, chargeLevel);
    centerPrompt.textContent = chargeLevel === 2 ? '★SPECIAL HIT!!' : (chargeLevel === 1 ? '+CHARGE HIT!' : 'MISS! HIT!');
  }
}

function dealDamage(targetPlayer, amount, impactLevel = 0) {
  if (targetPlayer === 1) p1Hp -= amount;
  else p2Hp -= amount;
  updateHpUI();
  playHeavyImpactSound(impactLevel);
}

function triggerImpactEffect(targetPlayer, level) {
  if (!impactFxEl || !arenaEl) return;

  const posX = targetPlayer === 1 ? '22%' : '78%';
  impactFxEl.style.left = posX;
  impactFxEl.textContent = '';

  const scale = level === 2 ? 2.15 : (level === 1 ? 1.45 : 0.95);
  impactFxEl.style.setProperty('--boom-scale', scale);

  if (level === 2) {
    impactFxEl.style.setProperty('--burst-bg', 'radial-gradient(circle, #ffffff 15%, #ffbe0b 45%, #ff0055 95%)');
  } else if (level === 1) {
    impactFxEl.style.setProperty('--burst-bg', 'radial-gradient(circle, #ffffff 20%, #ffbe0b 60%, #fb5607 100%)');
  } else {
    impactFxEl.style.setProperty('--burst-bg', 'radial-gradient(circle, #ffffff 25%, #4cc9f0 70%, #3a86ff 100%)');
  }

  impactFxEl.classList.remove('active');
  void impactFxEl.offsetWidth;
  impactFxEl.classList.add('active');

  const shardCount = level === 2 ? 14 : (level === 1 ? 9 : 6);
  const maxDist = level === 2 ? 120 : (level === 1 ? 85 : 55);
  const colors = level === 2 ? ['#ff0055', '#ffbe0b', '#ffffff'] : (level === 1 ? ['#fb5607', '#ffbe0b', '#ffffff'] : ['#4cc9f0', '#ffffff']);

  for (let i = 0; i < shardCount; i++) {
    const shard = document.createElement('div');
    shard.className = 'burst-shard';
    shard.style.left = posX;
    const angle = (Math.PI * 2 * i) / shardCount + (Math.random() * 0.3);
    const dist = maxDist * (0.6 + Math.random() * 0.5);
    shard.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    shard.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    shard.style.background = colors[i % colors.length];
    shard.style.width = (level === 2 ? 13 : 9) + 'px';
    shard.style.height = (level === 2 ? 13 : 9) + 'px';
    arenaEl.appendChild(shard);
    setTimeout(() => shard.remove(), 430);
  }

  if (level >= 1) {
    arenaEl.classList.remove('arena-shake');
    void arenaEl.offsetWidth;
    arenaEl.classList.add('arena-shake');
  }
}

function animateAttack(atkPlayer, defPlayer, impactLevel = 0) {
  if (atkPlayer === 1) { p1Tofu.classList.add('dash-right'); p2Tofu.classList.add('hit-shake'); }
  else { p2Tofu.classList.add('dash-left'); p1Tofu.classList.add('hit-shake'); }
  triggerImpactEffect(defPlayer, impactLevel);
}

function finishBattle() {
  isPlaying = false;
  p1HoldingDir = null;
  p2HoldingDir = null;
  const p1Won = p1Hp > 0;
  const winner = p1Won ? p1Name : p2Name;
  phaseText.textContent = `${winner} WIN!!`;
  centerPrompt.textContent = `${winner} VICTORY!`;

  const mode = playModeSelect.value;

  if (mode === 'random' && isOnlineMatched && p1MatchRate !== null && p2MatchRate !== null) {
    const expected1 = 1 / (1 + Math.pow(10, (p2MatchRate - p1MatchRate) / 400));
    const delta = Math.round(32 * ((p1Won ? 1 : 0) - expected1));

    p1MatchRate = Math.max(100, p1MatchRate + delta);
    p2MatchRate = Math.max(100, p2MatchRate - delta);

    myRating = myOnlineRole === 1 ? p1MatchRate : p2MatchRate;
    localStorage.setItem('tofu_my_rate', myRating);

    updateRatingDisplay();
    const myDelta = myOnlineRole === 1 ? delta : -delta;
    const sign = myDelta >= 0 ? '+' : '';
    subText.textContent = `レート戦結果: あなた (${sign}${myDelta} ? R${myRating})`;
  } else if (mode === 'online' && isOnlineMatched) {
    if (p1Won) p1RoomWins++;
    else p2RoomWins++;
    updateRatingDisplay();
    subText.textContent = `ルーム戦績: ${p1Name} ${p1RoomWins}勝 - ${p2RoomWins}勝 ${p2Name}（レート変動なし）`;
  } else {
    subText.textContent = '練習モード（レート変動なし） / BATTLE START! で再戦';
  }

  playTone(523, 'sine', 0.12);
  setTimeout(() => playTone(659, 'sine', 0.12), 120);
  setTimeout(() => playTone(784, 'sine', 0.25), 240);
}

function pressVirtualButton(player, dir) {
  if (!isPlaying) return;
  const targetPlayer = (playModeSelect.value !== 'local') ? myOnlineRole : player;

  const isMyActiveTurn = (!isFeintStep && ((turnPhase === 'LEAD' && targetPlayer === attacker && !leadDir) || (turnPhase === 'REACT' && targetPlayer !== attacker && !reactDir)));
  if (!isMyActiveTurn) {
    recordPlayerRhythm(targetPlayer);
    const rState = targetPlayer === 1 ? p1Rhythm : p2Rhythm;
    if (rState.active) {
      subText.textContent = `${getPlayerName(targetPlayer)} リズムキープ中！(♪x${rState.combo})`;
    }
  }

  if (targetPlayer === 1) p1HoldingDir = dir;
  else p2HoldingDir = dir;
  syncOnline({ type: 'HOLD', player: targetPlayer, dir });
  if (!isFeintStep && turnPhase === 'REACT' && targetPlayer !== attacker && !reactDir) {
    handlePlayerInput(targetPlayer, dir, 0, false);
  }
}

function releaseVirtualButton(player, dir) {
  if (!isPlaying) return;
  const targetPlayer = (playModeSelect.value !== 'local') ? myOnlineRole : player;
  const currentCharge = targetPlayer === 1 ? p1Charge : p2Charge;
  const wasHolding = targetPlayer === 1 ? p1HoldingDir : p2HoldingDir;

  if (wasHolding === dir) {
    if (targetPlayer === 1) { p1HoldingDir = null; p1Charge = 0; }
    else { p2HoldingDir = null; p2Charge = 0; }
    updateChargeUI();
    syncOnline({ type: 'HOLD', player: targetPlayer, dir: null });

    if (!isFeintStep && turnPhase === 'LEAD' && targetPlayer === attacker && !leadDir) {
      let level = currentCharge >= 100 ? 2 : (currentCharge >= 50 ? 1 : 0);
      handlePlayerInput(targetPlayer, dir, level, false);
    }
  }
}

document.querySelectorAll('.dpad-btn').forEach(btn => {
  const player = Number(btn.dataset.player);
  const dir = btn.dataset.dir;
  btn.addEventListener('touchstart', (e) => { e.preventDefault(); btn.classList.add('pressed'); pressVirtualButton(player, dir); }, { passive: false });
  btn.addEventListener('touchend', (e) => { e.preventDefault(); btn.classList.remove('pressed'); releaseVirtualButton(player, dir); }, { passive: false });
  btn.addEventListener('touchcancel', (e) => {
    e.preventDefault();
    btn.classList.remove('pressed');
    releaseVirtualButton(player, dir);
  });

  btn.addEventListener('mousedown', () => {
    btn.classList.add('pressed');
    pressVirtualButton(player, dir);
  });

  btn.addEventListener('mouseup', () => {
    btn.classList.remove('pressed');
    releaseVirtualButton(player, dir);
  });

  btn.addEventListener('mouseleave', () => {
    if (btn.classList.contains('pressed')) {
      btn.classList.remove('pressed');
      releaseVirtualButton(player, dir);
    }
  });
});
