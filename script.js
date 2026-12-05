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

const startBtn = document.getElementById('start-btn');
const stageBtns = document.querySelectorAll('.stage-btn');
const toggleCustomStageBtn = document.getElementById('toggle-custom-stage');
const customStagePanel = document.getElementById('custom-stage-panel');
const applyCustomStageBtn = document.getElementById('apply-custom-stage');

const playModeSelect = document.getElementById('play-mode');
const roomPassInput = document.getElementById('room-pass');
const connectBtn = document.getElementById('connect-btn');
const connStatus = document.getElementById('conn-status');

// ユーザーネーム関連要素
const p1NameInput = document.getElementById('p1-name-input');
const p2NameInput = document.getElementById('p2-name-input');
const p1NameDisplay = document.getElementById('p1-name-display');
const p2NameDisplay = document.getElementById('p2-name-display');

let p1Name = localStorage.getItem('tofu_p1_name') || '1P豆腐';
let p2Name = localStorage.getItem('tofu_p2_name') || '2P豆腐';

// ゲーム設定・状態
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

// ブラウザ標準 WebSocket 直接通信用
let ws = null;
let roomTopic = '';
const myClientId = 'tofu_' + Math.random().toString(36).substring(2, 10);
let myOnlineRole = 1;

const P1_KEYS = { KeyW: 'UP', KeyS: 'DOWN', KeyA: 'LEFT', KeyD: 'RIGHT' };
const P2_KEYS = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT' };
const SYMBOLS = { UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' };
const OPPOSITE = { UP: 'DOWN', DOWN: 'UP', LEFT: 'RIGHT', RIGHT: 'LEFT' };

// サウンド生成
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

// ユーザーネーム初期反映＆入力イベント
if (p1NameInput && p1NameDisplay) {
  p1NameInput.value = p1Name;
  p1NameDisplay.textContent = p1Name;
  p1NameInput.addEventListener('input', () => {
    p1Name = p1NameInput.value.trim() || '1P豆腐';
    p1NameDisplay.textContent = p1Name;
    localStorage.setItem('tofu_p1_name', p1Name);
    syncOnline({ type: 'NAME', player: 1, name: p1Name });
  });
}

if (p2NameInput && p2NameDisplay) {
  p2NameInput.value = p2Name;
  p2NameDisplay.textContent = p2Name;
  p2NameInput.addEventListener('input', () => {
    p2Name = p2NameInput.value.trim() || '2P豆腐';
    p2NameDisplay.textContent = p2Name;
    localStorage.setItem('tofu_p2_name', p2Name);
    syncOnline({ type: 'NAME', player: 2, name: p2Name });
  });
}

function getPlayerName(playerNum) {
  return playerNum === 1 ? p1Name : p2Name;
}
// アバターカスタム反映
document.querySelectorAll('.avatar-opt').forEach(sel => {
  sel.addEventListener('change', () => {
    const p = sel.dataset.player;
    const part = sel.dataset.part;
    const target = p === '1' ? p1Tofu : p2Tofu;
    target.dataset[part] = sel.value;
    syncOnline({ type: 'AVATAR', player: p, part, val: sel.value });
  });
});

// ステージ選択＆カスタム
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

// オンラインパスワード接続設定（ホスト1P完全同期方式）
playModeSelect.addEventListener('change', () => {
  const isOnline = playModeSelect.value === 'online';
  roomPassInput.disabled = !isOnline;
  connectBtn.disabled = !isOnline;
  connStatus.textContent = isOnline ? '合言葉を入力して接続' : 'ローカル待機中';
  const p2Group = document.getElementById('p2-dpad-group');
  if (p2Group) p2Group.style.display = isOnline ? 'none' : 'flex';
});

function encodeMqttStr(str) {
  const bytes = new TextEncoder().encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const res = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) { res.set(a, offset); offset += a.length; }
  return res;
}

function encodeRemLen(len) {
  const bytes = [];
  do {
    let b = len % 128;
    len = Math.floor(len / 128);
    if (len > 0) b |= 128;
    bytes.push(b);
  } while (len > 0);
  return new Uint8Array(bytes);
}

function sendMqttConnect(socket, clientId) {
  const proto = encodeMqttStr('MQTT');
  const header = new Uint8Array([4, 2, 0, 60]);
  const payload = encodeMqttStr(clientId);
  const body = concatBytes(proto, header, payload);
  socket.send(concatBytes(new Uint8Array([0x10]), encodeRemLen(body.length), body));
}

function sendMqttSubscribe(socket, topic) {
  const body = concatBytes(new Uint8Array([0, 1]), encodeMqttStr(topic), new Uint8Array([0]));
  socket.send(concatBytes(new Uint8Array([0x82]), encodeRemLen(body.length), body));
}

function sendMqttPublish(socket, topic, messageStr) {
  const body = concatBytes(encodeMqttStr(topic), new TextEncoder().encode(messageStr));
  socket.send(concatBytes(new Uint8Array([0x30]), encodeRemLen(body.length), body));
}

connectBtn.addEventListener('click', () => {
  const rawPass = roomPassInput.value.trim();
  if (!rawPass) { connStatus.textContent = '合言葉を入力してください！'; return; }
  if (ws) ws.close();

  roomTopic = 'tofu_rhythm_jp/' + encodeURIComponent(rawPass);
  connStatus.textContent = `サーバー接続中...`;

  ws = new WebSocket('wss://broker.emqx.io:8084/mqtt', 'mqtt');
  ws.binaryType = 'arraybuffer';

  ws.onopen = () => sendMqttConnect(ws, myClientId);

  ws.onmessage = (event) => {
    const data = new Uint8Array(event.data);
    const packetType = data[0] >> 4;

    if (packetType === 2) {
      sendMqttSubscribe(ws, roomTopic);
      myOnlineRole = 1;
      connStatus.textContent = `【1P待機中】合言葉「${rawPass}」で入室待ち...`;
      setTimeout(() => syncOnline({ type: 'HELLO' }), 200);
    } else if (packetType === 3) {
      const text = new TextDecoder().decode(data);
      const jsonStart = text.indexOf('{');
      if (jsonStart === -1) return;
      let msg;
      try { msg = JSON.parse(text.slice(jsonStart)); } catch (e) { return; }
      if (msg.sender === myClientId) return;

      if (msg.type === 'HELLO') {
        myOnlineRole = 1;
        connStatus.textContent = `マッチング成功！2Pが入室しました（あなたは1P）`;
        syncOnline({ type: 'WELCOME' });
        syncOnline({ type: 'NAME', player: 1, name: p1Name });
        syncOnline({ type: 'AVATAR', player: '1', part: 'skin', val: p1Tofu.dataset.skin });
        syncOnline({ type: 'AVATAR', player: '1', part: 'eyes', val: p1Tofu.dataset.eyes });
        syncOnline({ type: 'AVATAR', player: '1', part: 'acc', val: p1Tofu.dataset.acc });
      } else if (msg.type === 'WELCOME') {
        myOnlineRole = 2;
        connStatus.textContent = `マッチング成功！入室完了（あなたは2P）`;
        syncOnline({ type: 'NAME', player: 2, name: p2Name });
        syncOnline({ type: 'AVATAR', player: '2', part: 'skin', val: p2Tofu.dataset.skin });
        syncOnline({ type: 'AVATAR', player: '2', part: 'eyes', val: p2Tofu.dataset.eyes });
        syncOnline({ type: 'AVATAR', player: '2', part: 'acc', val: p2Tofu.dataset.acc });
      } else if (msg.type === 'START') {
        bpm = msg.bpm;
        rhythmPattern = msg.rhythmPattern;
        initBattleState();
      } else if (msg.type === 'INPUT') {
        handlePlayerInput(msg.player, msg.dir, msg.chargeLevel, true);
      } else if (msg.type === 'HOLD') {
        if (msg.player === 1) p1HoldingDir = msg.dir;
        else p2HoldingDir = msg.dir;
      } else if (msg.type === 'SYNC_STEP') {
        attacker = msg.attacker;
        updateRoleBadges();
        prepareNextStep(msg.nextPhase, true);
      } else if (msg.type === 'TURN_RESULT') {
        applySyncedTurnResult(msg);
      } else if (msg.type === 'AVATAR') {
        const target = msg.player === '1' ? p1Tofu : p2Tofu;
        target.dataset[msg.part] = msg.val;
      } else if (msg.type === 'NAME') {
        if (msg.player === 1) { p1Name = msg.name; if (p1NameDisplay) p1NameDisplay.textContent = p1Name; }
        else { p2Name = msg.name; if (p2NameDisplay) p2NameDisplay.textContent = p2Name; }
      }
    }
  };

  ws.onerror = () => { connStatus.textContent = `サーバー接続エラー：再試行してください`; };
});

function syncOnline(data) {
  if (playModeSelect.value === 'online' && ws && ws.readyState === WebSocket.OPEN && roomTopic) {
    data.sender = myClientId;
    sendMqttPublish(ws, roomTopic, JSON.stringify(data));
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
  p1Charge = 0;
  p2Charge = 0;
  p1HoldingDir = null;
  p2HoldingDir = null;
  attacker = 1;
  patternIndex = 0;
  updateHpUI();
  updateChargeUI();
  updateRoleBadges();
  isPlaying = true;
  lastFrameTime = performance.now();
  prepareNextStep('LEAD', false);
  loop();
}

function updateHpUI() {
  p1HpEl.style.width = Math.max(0, p1Hp) + '%';
  p2HpEl.style.width = Math.max(0, p2Hp) + '%';
}

function updateChargeUI() {
  if (p1ChargeEl) p1ChargeEl.style.width = Math.min(100, p1Charge) + '%';
  if (p2ChargeEl) p2ChargeEl.style.width = Math.min(100, p2Charge) + '%';
  p1Tofu.classList.toggle('charging-aura', p1HoldingDir !== null && p1Charge < 100);
  p1Tofu.classList.toggle('max-charged', p1Charge >= 100);
  p2Tofu.classList.toggle('charging-aura', p2HoldingDir !== null && p2Charge < 100);
  p2Tofu.classList.toggle('max-charged', p2Charge >= 100);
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
function prepareNextStep(nextPhase, isFromHost) {
  turnPhase = nextPhase;
  const mult = rhythmPattern[patternIndex % rhythmPattern.length];
  patternIndex++;
  const baseMs = 60000 / bpm;

  if (mult === 0) {
    isFeintStep = true;
    currentStepDuration = baseMs * 0.85;
    centerPrompt.textContent = 'FEINT! (溜めチャンス)';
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
      subText.textContent = '短押し＝通常 ／ 半溜め＝+強化 ／ 全溜め＝★必殺！';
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

  if (!isFromHost && playModeSelect.value === 'online' && myOnlineRole === 1) {
    syncOnline({ type: 'SYNC_STEP', nextPhase: turnPhase, attacker });
  }
}

window.addEventListener('keydown', (e) => {
  if (!isPlaying || e.repeat) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();

  let player = null, dir = null;
  if (playModeSelect.value === 'online') {
    dir = P1_KEYS[e.code] || P2_KEYS[e.code];
    player = myOnlineRole;
  } else {
    if (P1_KEYS[e.code]) { player = 1; dir = P1_KEYS[e.code]; }
    if (P2_KEYS[e.code]) { player = 2; dir = P2_KEYS[e.code]; }
  }
  if (!player || !dir) return;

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
  if (playModeSelect.value === 'online') {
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

  const chargeSpeed = 155 * (dt / 1000);
  if (p1HoldingDir && p1Charge < 100) {
    const prev = p1Charge;
    p1Charge = Math.min(100, p1Charge + chargeSpeed);
    if (prev < 50 && p1Charge >= 50) playTone(660, 'sine', 0.05);
    if (prev < 100 && p1Charge >= 100) playTone(980, 'sine', 0.08);
    updateChargeUI();
  }
  if (p2HoldingDir && p2Charge < 100) {
    const prev = p2Charge;
    p2Charge = Math.min(100, p2Charge + chargeSpeed);
    if (prev < 50 && p2Charge >= 50) playTone(660, 'sine', 0.05);
    if (prev < 100 && p2Charge >= 100) playTone(980, 'sine', 0.08);
    updateChargeUI();
  }

  const elapsed = now - stepStartTime;
  const progress = Math.min(elapsed / currentStepDuration, 1);
  const size = 160 - (78 * progress);
  pulseRing.style.width = size + 'px';
  pulseRing.style.height = size + 'px';

  // 2Pも輪っかが止まらないよう自律進行し、HP確定計算だけ1P(ホスト)が行う
  const isHostOrLocal = (playModeSelect.value === 'local') || (myOnlineRole === 1);

  if (elapsed >= currentStepDuration) {
    if (isFeintStep) {
      prepareNextStep(turnPhase, !isHostOrLocal);
    } else if (turnPhase === 'LEAD') {
      if (!leadDir) {
        if (isHostOrLocal) {
          attacker = attacker === 1 ? 2 : 1;
          updateRoleBadges();
          playTone(300, 'triangle', 0.08);
          prepareNextStep('LEAD', false);
          centerPrompt.textContent = 'PASS! TURN CHANGE';
        } else {
          // 2P側も止まらずに次のステップへ進み、1Pからの同期データで補正される
          prepareNextStep('LEAD', true);
        }
      } else {
        prepareNextStep('REACT', !isHostOrLocal);
      }
    } else {
      if (isHostOrLocal) {
        if (leadDir) resolveTurn();
        if (p1Hp <= 0 || p2Hp <= 0) { finishBattle(); return; }
        prepareNextStep('LEAD', false);
      } else {
        // 2P側も輪っかを止めずに次のLEADへ進む（HP・勝敗はTURN_RESULT受信で即座に上書き）
        prepareNextStep('LEAD', true);
      }
    }
  }
  animId = requestAnimationFrame(loop);
}
function resolveTurn() {
  const defender = attacker === 1 ? 2 : 1;
  let promptMsg = '';
  let actionType = 'NONE';

  if (!reactDir) {
    const dmg = chargeLevel === 2 ? 35 : (chargeLevel === 1 ? 23 : 16);
    dealDamage(defender, dmg);
    animateAttack(attacker, defender);
    actionType = attacker === 1 ? 'P1_ATK' : 'P2_ATK';
    promptMsg = chargeLevel === 2 ? '★SPECIAL HIT!!' : (chargeLevel === 1 ? '+CHARGE HIT!' : 'TOO SLOW! HIT!');
  } else if (reactDir === OPPOSITE[leadDir]) {
    const counterDmg = chargeLevel === 2 ? 32 : (chargeLevel === 1 ? 25 : 20);
    dealDamage(attacker, counterDmg);
    animateAttack(defender, attacker);
    actionType = defender === 1 ? 'P1_ATK' : 'P2_ATK';
    promptMsg = chargeLevel === 2 ? 'MAX COUNTER!!' : 'COUNTER!!';
    attacker = defender;
    updateRoleBadges();
  } else if (reactDir === leadDir) {
    if (chargeLevel === 2) {
      dealDamage(defender, 18);
      animateAttack(attacker, defender);
      actionType = attacker === 1 ? 'P1_ATK' : 'P2_ATK';
      promptMsg = '★GUARD CRUSH!!';
    } else {
      p1Tofu.classList.add('guard-pose');
      p2Tofu.classList.add('guard-pose');
      actionType = 'GUARD';
      promptMsg = 'GUARD! TURN CHANGE';
      playTone(880, 'triangle', 0.1);
      attacker = defender;
      updateRoleBadges();
    }
  } else {
    const dmg = chargeLevel === 2 ? 35 : (chargeLevel === 1 ? 22 : 15);
    dealDamage(defender, dmg);
    animateAttack(attacker, defender);
    actionType = attacker === 1 ? 'P1_ATK' : 'P2_ATK';
    promptMsg = chargeLevel === 2 ? '★SPECIAL HIT!!' : (chargeLevel === 1 ? '+CHARGE HIT!' : 'MISS! HIT!');
  }

  centerPrompt.textContent = promptMsg;

  syncOnline({
    type: 'TURN_RESULT',
    p1Hp,
    p2Hp,
    attacker,
    actionType,
    promptMsg
  });
}

function applySyncedTurnResult(msg) {
  p1Hp = msg.p1Hp;
  p2Hp = msg.p2Hp;
  attacker = msg.attacker;
  updateHpUI();
  updateRoleBadges();
  centerPrompt.textContent = msg.promptMsg;

  if (msg.actionType === 'P1_ATK') {
    animateAttack(1, 2);
    playTone(160, 'sawtooth', 0.15);
  } else if (msg.actionType === 'P2_ATK') {
    animateAttack(2, 1);
    playTone(160, 'sawtooth', 0.15);
  } else if (msg.actionType === 'GUARD') {
    p1Tofu.classList.add('guard-pose');
    p2Tofu.classList.add('guard-pose');
    playTone(880, 'triangle', 0.1);
  }

  if (p1Hp <= 0 || p2Hp <= 0) {
    finishBattle();
  }
}

function dealDamage(targetPlayer, amount) {
  if (targetPlayer === 1) p1Hp -= amount;
  else p2Hp -= amount;
  updateHpUI();
  playTone(160, 'sawtooth', 0.15);
}

function animateAttack(atkPlayer, defPlayer) {
  if (atkPlayer === 1) { p1Tofu.classList.add('dash-right'); p2Tofu.classList.add('hit-shake'); }
  else { p2Tofu.classList.add('dash-left'); p1Tofu.classList.add('hit-shake'); }
}

function finishBattle() {
  isPlaying = false;
  p1HoldingDir = null;
  p2HoldingDir = null;
  const winner = p1Hp > 0 ? p1Name : p2Name;
  phaseText.textContent = `${winner} WIN!!`;
  subText.textContent = 'BATTLE START! で再戦';
  centerPrompt.textContent = `${winner} VICTORY!`;
  playTone(523, 'sine', 0.12);
  setTimeout(() => playTone(659, 'sine', 0.12), 120);
  setTimeout(() => playTone(784, 'sine', 0.25), 240);
}

function pressVirtualButton(player, dir) {
  if (!isPlaying) return;
  const targetPlayer = (playModeSelect.value === 'online') ? myOnlineRole : player;
  if (targetPlayer === 1) p1HoldingDir = dir;
  else p2HoldingDir = dir;
  syncOnline({ type: 'HOLD', player: targetPlayer, dir });
  if (!isFeintStep && turnPhase === 'REACT' && targetPlayer !== attacker && !reactDir) {
    handlePlayerInput(targetPlayer, dir, 0, false);
  }
}

function releaseVirtualButton(player, dir) {
  if (!isPlaying) return;
  const targetPlayer = (playModeSelect.value === 'online') ? myOnlineRole : player;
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

  btn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    btn.classList.add('pressed');
    pressVirtualButton(player, dir);
  }, { passive: false });

  btn.addEventListener('touchend', (e) => {
    e.preventDefault();
    btn.classList.remove('pressed');
    releaseVirtualButton(player, dir);
  }, { passive: false });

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
