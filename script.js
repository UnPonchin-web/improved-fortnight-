const $ = (id) => document.getElementById(id);
const p1HpEl = $('p1-hp'), p2HpEl = $('p2-hp'), p1Tofu = $('p1-tofu'), p2Tofu = $('p2-tofu');
const p1ChargeEl = $('p1-charge'), p2ChargeEl = $('p2-charge');
const p1ActionBox = $('p1-action-box'), p2ActionBox = $('p2-action-box');
const p1RoleEl = $('p1-role'), p2RoleEl = $('p2-role');
const phaseText = $('phase-text'), subText = $('sub-text'), centerPrompt = $('center-prompt');
const pulseRing = $('pulse-ring'), impactFxEl = $('impact-fx'), arenaEl = $('arena');
const roomScoreBoard = $('room-score-board'), startBtn = $('start-btn');
const playModeSelect = $('play-mode'), roomPassInput = $('room-pass');
const connectBtn = $('connect-btn'), connStatus = $('conn-status'), myRateBadge = $('my-rate-badge');
const p1NameInput = $('p1-name-input'), p2NameInput = $('p2-name-input');
const p1NameDisplay = $('p1-name-display'), p2NameDisplay = $('p2-name-display');
const p1SkillDesc = $('p1-skill-desc'), p2SkillDesc = $('p2-skill-desc');
const p1ControlSelect = $('p1-control-mode'), p2ControlSelect = $('p2-control-mode');

let p1Name = localStorage.getItem('tofu_p1_name') || '1P豆腐';
let p2Name = localStorage.getItem('tofu_p2_name') || '2P豆腐';
let myRating = Number(localStorage.getItem('tofu_my_rate')) || 1500;
let p1MatchRate = null, p2MatchRate = null, p1RoomWins = 0, p2RoomWins = 0;
let p1ControlMode = 'classic', p2ControlMode = 'classic';
let bpm = 125, rhythmPattern = new Array(1, 1, 1, 1), patternIndex = 0;
let isPlaying = false, animId = null, lastFrameTime = 0, stepStartTime = 0, currentStepDuration = 480, isFeintStep = false;
let turnPhase = 'LEAD', attacker = 1, leadDir = null, chargeLevel = 0, reactDir = null;
let p1Hp = 100, p2Hp = 100, p1HoldingDir = null, p2HoldingDir = null, p1Charge = 0, p2Charge = 0;
let p1GuardSpeedBuff = false, p2GuardSpeedBuff = false, p1PassPowerBuff = false, p2PassPowerBuff = false;
let p1Rhythm = { lastTime: 0, prevInterval: 0, combo: 0, active: false };
let p2Rhythm = { lastTime: 0, prevInterval: 0, combo: 0, active: false };
let conn = null, myOnlineRole = 1;

const P1_KEYS = { KeyW: 'UP', KeyS: 'DOWN', KeyA: 'LEFT', KeyD: 'RIGHT' };
const P2_KEYS = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT' };
const SYMBOLS = { UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' };
const OPPOSITE = { UP: 'DOWN', DOWN: 'UP', LEFT: 'RIGHT', RIGHT: 'LEFT' };

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playTone(freq, type = 'sine', dur = 0.08) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = type; osc.frequency.value = freq;
  osc.connect(gain); gain.connect(audioCtx.destination);
  osc.start(); gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
  osc.stop(audioCtx.currentTime + dur);
}

function playHeavyImpactSound(level) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  if (level === 0) { playTone(160, 'sawtooth', 0.15); return; }
  const now = audioCtx.currentTime, dur = level === 2 ? 0.36 : 0.25;
  const sub = audioCtx.createOscillator(), gain = audioCtx.createGain();
  sub.type = level === 2 ? 'sawtooth' : 'triangle';
  sub.frequency.setValueAtTime(level === 2 ? 150 : 125, now);
  sub.frequency.exponentialRampToValueAtTime(level === 2 ? 28 : 42, now + dur);
  gain.gain.setValueAtTime(level === 2 ? 0.65 : 0.45, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  sub.connect(gain); gain.connect(audioCtx.destination);
  sub.start(now); sub.stop(now + dur);
}

function getRankTitle(r) {
  return r >= 1800 ? '【豆腐神】' : r >= 1650 ? '【豆腐師範】' : r >= 1550 ? '【黒帯豆腐】' : r >= 1450 ? '【一人前豆腐】' : r >= 1350 ? '【見習い豆腐】' : '【崩れ豆腐】';
}

function updateRatingDisplay() {
  if (myRateBadge) myRateBadge.textContent = `マイレート: ${getRankTitle(myRating)} R${myRating}`;
  const m1 = p1ControlMode === 'modern' ? '[M]' : '[C]', m2 = p2ControlMode === 'modern' ? '[M]' : '[C]';
  const mode = playModeSelect?.value || 'local';
  const isMatched = (conn && conn.open);
  if (mode === 'random' && isMatched && p1MatchRate !== null && p2MatchRate !== null) {
    if (p1NameDisplay) p1NameDisplay.textContent = `${getRankTitle(p1MatchRate)}${p1Name}${m1} (R${p1MatchRate})`;
    if (p2NameDisplay) p2NameDisplay.textContent = `${getRankTitle(p2MatchRate)}${p2Name}${m2} (R${p2MatchRate})`;
    roomScoreBoard?.classList.add('hidden');
  } else if (mode === 'online' && isMatched) {
    if (p1NameDisplay) p1NameDisplay.textContent = `${p1Name}${m1}`;
    if (p2NameDisplay) p2NameDisplay.textContent = `${p2Name}${m2}`;
    if (roomScoreBoard) { roomScoreBoard.classList.remove('hidden'); roomScoreBoard.textContent = `★ ${p1RoomWins}勝 - ${p2RoomWins}勝 ★`; }
  } else {
    if (p1NameDisplay) p1NameDisplay.textContent = `${p1Name}${m1}`;
    if (p2NameDisplay) p2NameDisplay.textContent = `${p2Name}${m2}`;
    roomScoreBoard?.classList.add('hidden');
  }
}
updateRatingDisplay();

const PART_SKILLS = {
  skin: { white: '標準', fried: '被ダメ-2', matcha: '防御時HP+4', sesame: '溜め速度+20%', chili: '全火力+3' },
  eyes: { normal: '標準', angry: '反撃+5', chill: 'ミス被ダメ-3', star: '全溜め+7' },
  acc:  { band: '防御で溜め加速', crown: '初期溜め50%', glasses: '半溜め+4', none: 'パス後火力+3' }
};
function updateSkillDescUI(p) {
  const tofu = p === 1 ? p1Tofu : p2Tofu, el = p === 1 ? p1SkillDesc : p2SkillDesc, m = p === 1 ? p1ControlMode : p2ControlMode;
  if (!tofu || !el) return;
  el.textContent = `${m === 'modern' ? '【モダン:リズム緩和/火力-1】' : '【クラシック:標準】'} ${PART_SKILLS.skin[tofu.dataset.skin] || '標準'} / ${PART_SKILLS.eyes[tofu.dataset.eyes] || '標準'} / ${PART_SKILLS.acc[tofu.dataset.acc] || '標準'}`;
}
updateSkillDescUI(1); updateSkillDescUI(2);
p1ControlSelect?.addEventListener('change', () => { p1ControlMode = p1ControlSelect.value; updateRatingDisplay(); updateSkillDescUI(1); syncOnline({ type: 'CTRL_MODE', player: 1, mode: p1ControlMode }); });
p2ControlSelect?.addEventListener('change', () => { p2ControlMode = p2ControlSelect.value; updateRatingDisplay(); updateSkillDescUI(2); syncOnline({ type: 'CTRL_MODE', player: 2, mode: p2ControlMode }); });

if (p1NameInput) {
  p1NameInput.value = p1Name;
  p1NameInput.addEventListener('input', () => { p1Name = p1NameInput.value.trim() || '1P豆腐'; localStorage.setItem('tofu_p1_name', p1Name); updateRatingDisplay(); if (myOnlineRole === 1) syncOnline({ type: 'PROFILE', player: 1, name: p1Name, rate: myRating }); });
}
if (p2NameInput) {
  p2NameInput.value = p2Name;
  p2NameInput.addEventListener('input', () => { p2Name = p2NameInput.value.trim() || '2P豆腐'; localStorage.setItem('tofu_p2_name', p2Name); updateRatingDisplay(); if (myOnlineRole === 2) syncOnline({ type: 'PROFILE', player: 2, name: p2Name, rate: myRating }); });
}
const getPlayerName = (p) => (p === 1 ? p1Name : p2Name);

document.querySelectorAll('.avatar-opt').forEach(sel => {
  sel.addEventListener('change', () => {
    const p = sel.dataset.player, part = sel.dataset.part, target = p === '1' ? p1Tofu : p2Tofu;
    if (target) target.dataset[part] = sel.value;
    updateSkillDescUI(Number(p));
    syncOnline({ type: 'AVATAR', player: p, part, val: sel.value });
  });
});

document.querySelectorAll('.stage-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.stage-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    bpm = Number(btn.dataset.bpm);
    rhythmPattern = btn.dataset.pattern.split(',').map(Number);
    if (isPlaying) startBattle();
  });
});
$('toggle-custom-stage')?.addEventListener('click', () => $('custom-stage-panel')?.classList.toggle('hidden'));
$('apply-custom-stage')?.addEventListener('click', () => {
  const nb = Number($('custom-bpm')?.value), parsed = ($('custom-pattern')?.value || '').split(',').map(s => Number(s.trim())).filter(n => !isNaN(n) && n >= 0);
  if (nb >= 60 && parsed.length > 0) { bpm = nb; rhythmPattern = parsed; document.querySelectorAll('.stage-btn').forEach(b => b.classList.remove('active')); if (isPlaying) startBattle(); }
});

let liveWs = null, helloTimer = null, roomTag = '';
const myUid = 'u_' + Math.random().toString(36).slice(2, 10);

playModeSelect?.addEventListener('change', () => {
  const mode = playModeSelect.value;
  if (helloTimer) { clearInterval(helloTimer); helloTimer = null; }
  if (liveWs) { try { liveWs.close(); } catch (e) {} liveWs = null; }
  conn = null; p1MatchRate = null; p2MatchRate = null; p1RoomWins = 0; p2RoomWins = 0;
  updateRatingDisplay();
  if (roomPassInput) roomPassInput.disabled = (mode !== 'online');
  if (connectBtn) connectBtn.disabled = (mode === 'local');
  if (connStatus) connStatus.textContent = mode === 'local' ? 'ローカル待機中' : mode === 'online' ? '合言葉を入力して「接続 / 検索」' : '「接続 / 検索」でレート戦相手を探します';
  const p2Group = $('p2-dpad-group');
  if (p2Group) p2Group.style.display = (mode !== 'local') ? 'none' : 'flex';
});

connectBtn?.addEventListener('click', () => {
  const mode = playModeSelect.value;
  if (mode === 'local') return;

  let label = '';
  if (mode === 'online') {
    const pass = roomPassInput.value.trim();
    if (!pass) { connStatus.textContent = '※合言葉を入力してください'; return; }
    roomTag = 'tofu_rhythm_room_' + Array.from(new TextEncoder().encode(pass)).map(b => b.toString(16).padStart(2, '0')).join('');
    label = `ルーム「${pass}」`;
  } else {
    roomTag = 'tofu_rhythm_random_lobby_v1';
    label = 'ランダムマッチ';
  }

  if (helloTimer) { clearInterval(helloTimer); helloTimer = null; }
  if (liveWs) { try { liveWs.close(); } catch (e) {} liveWs = null; }
  conn = null; p1RoomWins = 0; p2RoomWins = 0;
  connStatus.textContent = `${label} 接続中...`;

  const wsUrls = [
    `wss://https://socketsbay.com`,
    `wss://ws.ifelse.io/`
  ];
  let urlIdx = 0;

  function openWs(url) {
    const ws = new WebSocket(url);
    let opened = false;

    const timer = setTimeout(() => {
      if (!opened) {
        try { ws.close(); } catch (e) {}
        urlIdx++;
        if (urlIdx < wsUrls.length) openWs(wsUrls[urlIdx]);
        else connStatus.textContent = '通信エラー：サーバーが混雑しています';
      }
    }, 3500);

    ws.onopen = () => {
      opened = true;
      clearTimeout(timer);
      liveWs = ws;
      myOnlineRole = 1;
      p1MatchRate = myRating;
      connStatus.textContent = mode === 'random'
        ? '対戦相手を検索中... (待機中)'
        : `${label} 待機中！相手の入室を待っています`;

      sendBroadcast({ type: 'HELLO', rate: myRating });
      helloTimer = setInterval(() => {
        if (!conn && liveWs && liveWs.readyState === WebSocket.OPEN) {
          sendBroadcast({ type: 'HELLO', rate: myRating });
        } else if (conn) {
          clearInterval(helloTimer);
        }
      }, 2000);
    };

    ws.onmessage = (ev) => {
      let msg = null;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (!msg || msg.room !== roomTag || msg.uid === myUid) return;

      if (msg.type === 'HELLO') {
        myOnlineRole = 1;
        conn = { open: true };
        if (helloTimer) clearInterval(helloTimer);
        p1MatchRate = myRating; p2MatchRate = msg.rate;
        connStatus.textContent = 'マッチング成立！(あなたは1P) BATTLE START!で開始';
        sendBroadcast({ type: 'WELCOME', name1: p1Name, rate1: myRating, ctrl1: p1ControlMode, skin1: p1Tofu.dataset.skin, eyes1: p1Tofu.dataset.eyes, acc1: p1Tofu.dataset.acc });
        updateRatingDisplay();
      } else if (msg.type === 'WELCOME') {
        myOnlineRole = 2;
        conn = { open: true };
        if (helloTimer) clearInterval(helloTimer);
        p1Name = msg.name1; p1MatchRate = msg.rate1; p2MatchRate = myRating; p1ControlMode = msg.ctrl1;
        if (p1ControlSelect) p1ControlSelect.value = msg.ctrl1;
        p1Tofu.dataset.skin = msg.skin1; p1Tofu.dataset.eyes = msg.eyes1; p1Tofu.dataset.acc = msg.acc1;
        updateSkillDescUI(1);
        connStatus.textContent = 'マッチング成立！(あなたは2P) 対戦準備OK！';
        sendBroadcast({ type: 'PROFILE', player: 2, name: p2Name, rate: myRating });
        sendBroadcast({ type: 'CTRL_MODE', player: 2, mode: p2ControlMode });
        sendBroadcast({ type: 'AVATAR', player: '2', part: 'skin', val: p2Tofu.dataset.skin });
        sendBroadcast({ type: 'AVATAR', player: '2', part: 'eyes', val: p2Tofu.dataset.eyes });
        sendBroadcast({ type: 'AVATAR', player: '2', part: 'acc', val: p2Tofu.dataset.acc });
        updateRatingDisplay();
      } else if (msg.type === 'START') { bpm = msg.bpm; rhythmPattern = msg.rhythmPattern; initBattleState(); }
      else if (msg.type === 'INPUT') { handlePlayerInput(msg.player, msg.dir, msg.chargeLevel, true); }
      else if (msg.type === 'HOLD') { if (msg.player === 1) p1HoldingDir = msg.dir; else p2HoldingDir = msg.dir; }
      else if (msg.type === 'AVATAR') { const t = msg.player === '1' ? p1Tofu : p2Tofu; if (t) t.dataset[msg.part] = msg.val; updateSkillDescUI(Number(msg.player)); }
      else if (msg.type === 'PROFILE') { if (msg.player === 1) { p1Name = msg.name; p1MatchRate = msg.rate; } else { p2Name = msg.name; p2MatchRate = msg.rate; } updateRatingDisplay(); }
      else if (msg.type === 'CTRL_MODE') { if (msg.player === 1) { p1ControlMode = msg.mode; if (p1ControlSelect) p1ControlSelect.value = msg.mode; } else { p2ControlMode = msg.mode; if (p2ControlSelect) p2ControlSelect.value = msg.mode; } updateRatingDisplay(); updateSkillDescUI(msg.player); }
    };

    ws.onerror = () => {
      if (!opened) {
        clearTimeout(timer);
        try { ws.close(); } catch (e) {}
        urlIdx++;
        if (urlIdx < wsUrls.length) openWs(wsUrls[urlIdx]);
        else connStatus.textContent = '通信エラー：再試行してください';
      }
    };
  }

  openWs(wsUrls[0]);
});

function sendBroadcast(data) {
  if (liveWs && liveWs.readyState === WebSocket.OPEN && roomTag) {
    liveWs.send(JSON.stringify({ ...data, room: roomTag, uid: myUid }));
  }
}

function syncOnline(data) {
  if (playModeSelect?.value !== 'local' && conn && conn.open) {
    sendBroadcast(data);
  }
}
startBtn?.addEventListener('click', startBattle);
function startBattle() { syncOnline({ type: 'START', bpm, rhythmPattern }); initBattleState(); }

function initBattleState() {
  cancelAnimationFrame(animId);
  p1Hp = 100; p2Hp = 100;
  p1Charge = p1Tofu?.dataset.acc === 'crown' ? 50 : 0;
  p2Charge = p2Tofu?.dataset.acc === 'crown' ? 50 : 0;
  p1HoldingDir = null; p2HoldingDir = null;
  p1GuardSpeedBuff = false; p2GuardSpeedBuff = false; p1PassPowerBuff = false; p2PassPowerBuff = false;
  p1Rhythm = { lastTime: 0, prevInterval: 0, combo: p1ControlMode === 'modern' ? 1 : 0, active: p1ControlMode === 'modern' };
  p2Rhythm = { lastTime: 0, prevInterval: 0, combo: p2ControlMode === 'modern' ? 1 : 0, active: p2ControlMode === 'modern' };
  attacker = 1; patternIndex = 0;
  updateHpUI(); updateChargeUI(); updateRoleBadges(); updateRatingDisplay();
  isPlaying = true; lastFrameTime = performance.now();
  prepareNextStep('LEAD'); loop();
}

function recordPlayerRhythm(playerNum) {
  const now = performance.now(), state = playerNum === 1 ? p1Rhythm : p2Rhythm;
  const tol = (playerNum === 1 ? p1ControlMode : p2ControlMode) === 'modern' ? 0.45 : 0.18;
  if (state.lastTime > 0) {
    const iv = now - state.lastTime;
    if (state.prevInterval > 0 && iv >= 120 && iv <= 3000) {
      if (Math.abs(iv - state.prevInterval) / state.prevInterval <= tol) { state.combo++; state.active = true; playTone(1046, 'sine', 0.04); }
      else { state.combo = 0; state.active = false; }
    }
    state.prevInterval = iv;
  }
  state.lastTime = now; updateChargeUI();
}

function updateHpUI() {
  if (p1HpEl) p1HpEl.style.width = Math.min(100, Math.max(0, p1Hp)) + '%';
  if (p2HpEl) p2HpEl.style.width = Math.min(100, Math.max(0, p2Hp)) + '%';
}

function updateChargeUI() {
  if (p1ChargeEl) p1ChargeEl.style.width = Math.min(100, p1Charge) + '%';
  if (p2ChargeEl) p2ChargeEl.style.width = Math.min(100, p2Charge) + '%';
  p1Tofu?.classList.toggle('charging-aura', p1Charge >= 50 && p1Charge < 100);
  p1Tofu?.classList.toggle('max-charged', p1Charge >= 100);
  p1Tofu?.classList.toggle('speed-buffed', p1GuardSpeedBuff || p1Rhythm.active);
  p2Tofu?.classList.toggle('charging-aura', p2Charge >= 50 && p2Charge < 100);
  p2Tofu?.classList.toggle('max-charged', p2Charge >= 100);
  p2Tofu?.classList.toggle('speed-buffed', p2GuardSpeedBuff || p2Rhythm.active);
}

function updateRoleBadges() {
  if (attacker === 1) {
    if (p1RoleEl) { p1RoleEl.textContent = '先出し (攻)'; p1RoleEl.className = 'role-badge attacker'; }
    if (p2RoleEl) { p2RoleEl.textContent = '後出し (守/反)'; p2RoleEl.className = 'role-badge defender'; }
  } else {
    if (p2RoleEl) { p2RoleEl.textContent = '先出し (攻)'; p2RoleEl.className = 'role-badge attacker'; }
    if (p1RoleEl) { p1RoleEl.textContent = '後出し (守/反)'; p1RoleEl.className = 'role-badge defender'; }
  }
}

function prepareNextStep(nextPhase) {
  turnPhase = nextPhase;
  const mult = rhythmPattern[patternIndex % rhythmPattern.length]; patternIndex++;
  const baseMs = 60000 / bpm;
  if (mult === 0) {
    isFeintStep = true; currentStepDuration = baseMs * 0.85;
    if (centerPrompt) centerPrompt.textContent = 'FEINT! (リズム刻みチャンス)';
    playTone(220, 'triangle', 0.06);
  } else {
    isFeintStep = false; currentStepDuration = baseMs * mult;
    if (turnPhase === 'LEAD') {
      leadDir = null; chargeLevel = 0; reactDir = null;
      if (p1ActionBox) { p1ActionBox.textContent = '?'; p1ActionBox.classList.remove('special-card'); }
      if (p2ActionBox) { p2ActionBox.textContent = '?'; p2ActionBox.classList.remove('special-card'); }
      p1Tofu?.classList.remove('dash-right', 'dash-left', 'guard-pose', 'hit-shake');
      p2Tofu?.classList.remove('dash-right', 'dash-left', 'guard-pose', 'hit-shake');
      if (phaseText) phaseText.textContent = `${getPlayerName(attacker)} の先出し！`;
      const rState = attacker === 1 ? p1Rhythm : p2Rhythm;
      if (subText) subText.textContent = rState.active ? `♪ マイリズム継続中 (x${rState.combo})！威力UPボーナス！` : '相手ターンでも一定テンポで押せば♪コンボ維持可能！';
      if (centerPrompt) centerPrompt.textContent = `${getPlayerName(attacker)} INPUT`;
      playTone(440, 'sine', 0.07);
    } else {
      const defNum = attacker === 1 ? 2 : 1;
      if (phaseText) phaseText.textContent = `${getPlayerName(defNum)} の後出し反応！`;
      if (chargeLevel === 2) { if (subText) subText.textContent = '★必殺技が来る！逆キーで返せ！'; if (centerPrompt) centerPrompt.textContent = 'SPECIAL INCOMING!!'; playTone(880, 'square', 0.08); }
      else if (chargeLevel === 1) { if (subText) subText.textContent = '+強化攻撃！同キー防御か逆キー反撃！'; if (centerPrompt) centerPrompt.textContent = 'CHARGE INCOMING!'; playTone(740, 'square', 0.08); }
      else { if (subText) subText.textContent = '逆キー＝反撃 ／ 同キー＝防御！'; if (centerPrompt) centerPrompt.textContent = 'REACT NOW!!'; playTone(660, 'square', 0.08); }
    }
  }
  stepStartTime = performance.now();
}

function handlePressInput(player, dir) {
  const isMyActive = (!isFeintStep && ((turnPhase === 'LEAD' && player === attacker && !leadDir) || (turnPhase === 'REACT' && player !== attacker && !reactDir)));
  if (!isMyActive) {
    recordPlayerRhythm(player);
    const rState = player === 1 ? p1Rhythm : p2Rhythm;
    if (rState.active && subText) subText.textContent = `${getPlayerName(player)} リズムキープ中！(♪x${rState.combo})`;
  }
  if (player === 1) p1HoldingDir = dir; else p2HoldingDir = dir;
  syncOnline({ type: 'HOLD', player, dir });
  if (!isFeintStep && turnPhase === 'REACT' && player !== attacker && !reactDir) handlePlayerInput(player, dir, 0, false);
}

function handleReleaseInput(player, dir) {
  const cur = player === 1 ? p1Charge : p2Charge, was = player === 1 ? p1HoldingDir : p2HoldingDir;
  if (was === dir) {
    if (player === 1) { p1HoldingDir = null; p1Charge = 0; } else { p2HoldingDir = null; p2Charge = 0; }
    updateChargeUI(); syncOnline({ type: 'HOLD', player, dir: null });
    if (!isFeintStep && turnPhase === 'LEAD' && player === attacker && !leadDir) {
      handlePlayerInput(player, dir, cur >= 100 ? 2 : (cur >= 50 ? 1 : 0), false);
    }
  }
}

window.addEventListener('keydown', (e) => {
  if (!isPlaying || e.repeat) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  let p = null, dir = null;
  if (playModeSelect?.value !== 'local') { dir = P1_KEYS[e.code] || P2_KEYS[e.code]; p = myOnlineRole; }
  else { if (P1_KEYS[e.code]) { p = 1; dir = P1_KEYS[e.code]; } if (P2_KEYS[e.code]) { p = 2; dir = P2_KEYS[e.code]; } }
  if (p && dir) handlePressInput(p, dir);
});

window.addEventListener('keyup', (e) => {
  if (!isPlaying) return;
  let p = null, dir = null;
  if (playModeSelect?.value !== 'local') { dir = P1_KEYS[e.code] || P2_KEYS[e.code]; p = myOnlineRole; }
  else { if (P1_KEYS[e.code]) { p = 1; dir = P1_KEYS[e.code]; } if (P2_KEYS[e.code]) { p = 2; dir = P2_KEYS[e.code]; } }
  if (p && dir) handleReleaseInput(p, dir);
});
function handlePlayerInput(player, dir, level, isRemote) {
  if (turnPhase === 'LEAD' && player === attacker && !leadDir) {
    leadDir = dir; chargeLevel = level; recordPlayerRhythm(player);
    if (player === 1) p1GuardSpeedBuff = false; else p2GuardSpeedBuff = false;
    updateChargeUI();
    const box = player === 1 ? p1ActionBox : p2ActionBox;
    if (box) {
      box.textContent = (level === 2 ? '★' : level === 1 ? '+' : '') + SYMBOLS[dir];
      if (level >= 1) box.classList.add('special-card');
    }
    playTone(level === 2 ? 784 : level === 1 ? 640 : 520, level === 2 ? 'sawtooth' : 'sine', 0.1);
    if (!isRemote) syncOnline({ type: 'INPUT', player, dir, chargeLevel: level });
  } else if (turnPhase === 'REACT' && player !== attacker && !reactDir) {
    reactDir = dir; recordPlayerRhythm(player); updateChargeUI();
    const box = player === 1 ? p1ActionBox : p2ActionBox;
    if (box) box.textContent = SYMBOLS[dir];
    if (!isRemote) syncOnline({ type: 'INPUT', player, dir, chargeLevel: 0 });
  }
}

function loop() {
  if (!isPlaying) return;
  const now = performance.now(), dt = now - lastFrameTime; lastFrameTime = now;
  let s1 = 155 * (p1Tofu?.dataset.skin === 'sesame' ? 1.2 : 1) * (p1GuardSpeedBuff ? 1.45 : 1) * (p1Rhythm.active ? 1.15 : 1);
  let s2 = 155 * (p2Tofu?.dataset.skin === 'sesame' ? 1.2 : 1) * (p2GuardSpeedBuff ? 1.45 : 1) * (p2Rhythm.active ? 1.15 : 1);
  if (p1HoldingDir && p1Charge < 100) { const pr = p1Charge; p1Charge = Math.min(100, p1Charge + s1 * (dt / 1000)); if (pr < 50 && p1Charge >= 50) playTone(660, 'sine', 0.05); if (pr < 100 && p1Charge >= 100) playTone(980, 'sine', 0.08); updateChargeUI(); }
  if (p2HoldingDir && p2Charge < 100) { const pr = p2Charge; p2Charge = Math.min(100, p2Charge + s2 * (dt / 1000)); if (pr < 50 && p2Charge >= 50) playTone(660, 'sine', 0.05); if (pr < 100 && p2Charge >= 100) playTone(980, 'sine', 0.08); updateChargeUI(); }
  const elapsed = now - stepStartTime, size = 145 - (69 * Math.min(elapsed / currentStepDuration, 1));
  if (pulseRing) { pulseRing.style.width = size + 'px'; pulseRing.style.height = size + 'px'; }
  if (elapsed >= currentStepDuration) {
    if (isFeintStep) prepareNextStep(turnPhase);
    else if (turnPhase === 'LEAD') {
      if (!leadDir) {
        if ((attacker === 1 ? p1Tofu : p2Tofu)?.dataset.acc === 'none') { if (attacker === 1) p1PassPowerBuff = true; else p2PassPowerBuff = true; }
        attacker = attacker === 1 ? 2 : 1; updateRoleBadges(); playTone(300, 'triangle', 0.08); prepareNextStep('LEAD');
        if (centerPrompt) centerPrompt.textContent = 'PASS! TURN CHANGE';
      } else prepareNextStep('REACT');
    } else {
      if (leadDir) resolveTurn();
      if (p1Hp <= 0 || p2Hp <= 0) { finishBattle(); return; }
      prepareNextStep('LEAD');
    }
  }
  animId = requestAnimationFrame(loop);
}

function calcSkillDamage(base, atk, def, ctx) {
  const aT = atk === 1 ? p1Tofu : p2Tofu, dT = def === 1 ? p1Tofu : p2Tofu;
  let d = base + ((atk === 1 ? p1ControlMode : p2ControlMode) === 'modern' ? -1 : 0) + ((atk === 1 ? p1Rhythm : p2Rhythm).active ? 3 : 0);
  if (aT?.dataset.skin === 'chili') d += 3;
  if (ctx === 'COUNTER' && aT?.dataset.eyes === 'angry') d += 5;
  if (ctx === 'NORMAL_HIT' && chargeLevel === 2 && aT?.dataset.eyes === 'star') d += 7;
  if (ctx === 'NORMAL_HIT' && chargeLevel === 1 && aT?.dataset.acc === 'glasses') d += 4;
  if (ctx === 'NORMAL_HIT') { if (atk === 1 && p1PassPowerBuff) { d += 3; p1PassPowerBuff = false; } if (atk === 2 && p2PassPowerBuff) { d += 3; p2PassPowerBuff = false; } }
  if (dT?.dataset.skin === 'fried') d -= 2;
  if (ctx === 'NORMAL_HIT' && dT?.dataset.eyes === 'chill') d -= 3;
  return Math.max(1, d);
}

function resolveTurn() {
  const def = attacker === 1 ? 2 : 1, dT = def === 1 ? p1Tofu : p2Tofu, dR = def === 1 ? p1Rhythm : p2Rhythm, aR = attacker === 1 ? p1Rhythm : p2Rhythm;
  if (!reactDir) {
    const dmg = calcSkillDamage(chargeLevel === 2 ? 35 : chargeLevel === 1 ? 23 : 16, attacker, def, 'NORMAL_HIT');
    dealDamage(def, dmg, chargeLevel); animateAttack(attacker, def, chargeLevel);
    if (centerPrompt) centerPrompt.textContent = aR.active ? `♪MY RHYTHM HIT! (-${dmg})` : (chargeLevel === 2 ? '★SPECIAL HIT!!' : chargeLevel === 1 ? '+CHARGE HIT!' : 'TOO SLOW! HIT!');
    return;
  }
  if (reactDir === OPPOSITE[leadDir]) {
    const dmg = calcSkillDamage(chargeLevel === 2 ? 32 : chargeLevel === 1 ? 25 : 20, def, attacker, 'COUNTER');
    dealDamage(attacker, dmg, chargeLevel); animateAttack(def, attacker, chargeLevel);
    if (dR.active) { if (def === 1) p1Charge = Math.min(100, p1Charge + 20); else p2Charge = Math.min(100, p2Charge + 20); updateChargeUI(); if (centerPrompt) centerPrompt.textContent = `♪RHYTHM COUNTER! (-${dmg})`; }
    else if (centerPrompt) centerPrompt.textContent = chargeLevel === 2 ? 'MAX COUNTER!!' : 'COUNTER!!';
    attacker = def; updateRoleBadges();
  } else if (reactDir === leadDir) {
    if (chargeLevel === 2) {
      const dmg = calcSkillDamage(18, attacker, def, 'GUARD_CRUSH');
      dealDamage(def, dmg, 2); animateAttack(attacker, def, 2);
      if (centerPrompt) centerPrompt.textContent = '★GUARD CRUSH!!';
    } else {
      p1Tofu?.classList.add('guard-pose'); p2Tofu?.classList.add('guard-pose');
      let msg = 'GUARD! TURN CHANGE';
      if (dR.active) { if (def === 1) p1Charge = Math.min(100, p1Charge + 20); else p2Charge = Math.min(100, p2Charge + 20); updateChargeUI(); msg = '♪MY RHYTHM GUARD (+20%)!'; }
      if (dT?.dataset.skin === 'matcha') { if (def === 1) p1Hp = Math.min(100, p1Hp + 4); else p2Hp = Math.min(100, p2Hp + 4); updateHpUI(); msg = 'GUARD & HEAL +4!'; }
      if (dT?.dataset.acc === 'band') { if (def === 1) p1GuardSpeedBuff = true; else p2GuardSpeedBuff = true; updateChargeUI(); msg = 'GUARD & SPEED UP!'; }
      if (centerPrompt) centerPrompt.textContent = msg;
      playTone(880, 'triangle', 0.1); attacker = def; updateRoleBadges();
    }
  } else {
    const dmg = calcSkillDamage(chargeLevel === 2 ? 35 : chargeLevel === 1 ? 22 : 15, attacker, def, 'NORMAL_HIT');
    dealDamage(def, dmg, chargeLevel); animateAttack(attacker, def, chargeLevel);
    if (centerPrompt) centerPrompt.textContent = chargeLevel === 2 ? '★SPECIAL HIT!!' : chargeLevel === 1 ? '+CHARGE HIT!' : 'MISS! HIT!';
  }
}

function dealDamage(target, amt, lvl = 0) { if (target === 1) p1Hp -= amt; else p2Hp -= amt; updateHpUI(); playHeavyImpactSound(lvl); }
function animateAttack(atk, def, lvl = 0) {
  if (atk === 1) { p1Tofu?.classList.add('dash-right'); p2Tofu?.classList.add('hit-shake'); }
  else { p2Tofu?.classList.add('dash-left'); p1Tofu?.classList.add('hit-shake'); }
  if (!impactFxEl || !arenaEl) return;
  const posX = def === 1 ? '22%' : '78%'; impactFxEl.style.left = posX;
  impactFxEl.style.setProperty('--boom-scale', lvl === 2 ? 2.15 : lvl === 1 ? 1.45 : 0.95);
  impactFxEl.style.setProperty('--burst-bg', lvl === 2 ? 'radial-gradient(circle, #fff 15%, #ffbe0b 45%, #ff0055 95%)' : lvl === 1 ? 'radial-gradient(circle, #fff 20%, #ffbe0b 60%, #fb5607 100%)' : 'radial-gradient(circle, #fff 25%, #4cc9f0 70%, #3a86ff 100%)');
  impactFxEl.classList.remove('active'); void impactFxEl.offsetWidth; impactFxEl.classList.add('active');
  if (lvl >= 1) { arenaEl.classList.remove('arena-shake'); void arenaEl.offsetWidth; arenaEl.classList.add('arena-shake'); }
}

function finishBattle() {
  isPlaying = false; p1HoldingDir = null; p2HoldingDir = null;
  const p1Won = p1Hp > 0, winner = p1Won ? p1Name : p2Name, mode = playModeSelect?.value || 'local';
  const isMatched = (conn && conn.open);
  if (phaseText) phaseText.textContent = `${winner} WIN!!`;
  if (centerPrompt) centerPrompt.textContent = `${winner} VICTORY!`;
  if (mode === 'random' && isMatched && p1MatchRate !== null && p2MatchRate !== null) {
    const delta = Math.round(32 * ((p1Won ? 1 : 0) - 1 / (1 + Math.pow(10, (p2MatchRate - p1MatchRate) / 400))));
    p1MatchRate = Math.max(100, p1MatchRate + delta); p2MatchRate = Math.max(100, p2MatchRate - delta);
    myRating = myOnlineRole === 1 ? p1MatchRate : p2MatchRate; localStorage.setItem('tofu_my_rate', myRating);
    updateRatingDisplay();
    const myD = myOnlineRole === 1 ? delta : -delta;
    if (subText) subText.textContent = `レート戦結果: あなた (${myD >= 0 ? '+' : ''}${myD} ? R${myRating})`;
  } else if (mode === 'online' && isMatched) {
    if (p1Won) p1RoomWins++; else p2RoomWins++; updateRatingDisplay();
    if (subText) subText.textContent = `ルーム戦績: ${p1Name} ${p1RoomWins}勝 - ${p2RoomWins}勝 ${p2Name}（レート変動なし）`;
  } else if (subText) subText.textContent = '練習モード（レート変動なし） / BATTLE START! で再戦';
  playTone(523, 'sine', 0.12); setTimeout(() => playTone(659, 'sine', 0.12), 120); setTimeout(() => playTone(784, 'sine', 0.25), 240);
}

document.querySelectorAll('.dpad-btn').forEach(btn => {
  const p = Number(btn.dataset.player), dir = btn.dataset.dir;
  const press = (e) => { e?.preventDefault(); if (!isPlaying) return; btn.classList.add('pressed'); handlePressInput(playModeSelect?.value !== 'local' ? myOnlineRole : p, dir); };
  const release = (e) => { e?.preventDefault(); btn.classList.remove('pressed'); if (!isPlaying) return; handleReleaseInput(playModeSelect?.value !== 'local' ? myOnlineRole : p, dir); };
  btn.addEventListener('touchstart', press, { passive: false }); btn.addEventListener('touchend', release, { passive: false }); btn.addEventListener('touchcancel', release);
  btn.addEventListener('mousedown', press); btn.addEventListener('mouseup', release);
  btn.addEventListener('mouseleave', () => { if (btn.classList.contains('pressed')) release(); });
});
