const PHASE = { FOCUS: 'focus', SHORT: 'short', LONG: 'long' };

const DEFAULTS = {
  focusMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  cyclesBeforeLong: 4,
  soundEnabled: true,
  vibrateEnabled: true
};

const STORAGE_KEY = 'pomodoro-data';
const RING_CIRCUMFERENCE = 2 * Math.PI * 90;

const $ = (id) => document.getElementById(id);

const els = {
  app: $('app'),
  phaseLabel: $('phaseLabel'),
  timeDisplay: $('timeDisplay'),
  sessionInfo: $('sessionInfo'),
  ringProgress: $('ringProgress'),
  btnMain: $('btnMain'),
  btnReset: $('btnReset'),
  btnSkip: $('btnSkip'),
  btnSettings: $('btnSettings'),
  todayCount: $('todayCount'),
  totalCount: $('totalCount'),
  settingsDialog: $('settingsDialog'),
  settingsForm: $('settingsForm'),
  btnCancelSettings: $('btnCancelSettings'),
  focusMin: $('focusMin'),
  shortBreakMin: $('shortBreakMin'),
  longBreakMin: $('longBreakMin'),
  cyclesBeforeLong: $('cyclesBeforeLong'),
  soundEnabled: $('soundEnabled'),
  vibrateEnabled: $('vibrateEnabled')
};

let settings = { ...DEFAULTS };
let stats = { today: 0, total: 0, todayDate: '' };
let phase = PHASE.FOCUS;
let completedPomodoros = 0;
let secondsLeft = 0;
let totalSeconds = 0;
let running = false;
let timerId = null;
let audioCtx = null;

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data.settings) settings = { ...DEFAULTS, ...data.settings };
    if (data.stats) stats = { ...stats, ...data.stats };
  } catch (_) {}
  resetTodayIfNewDay();
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings, stats }));
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function resetTodayIfNewDay() {
  const d = todayStr();
  if (stats.todayDate !== d) {
    stats.today = 0;
    stats.todayDate = d;
    saveData();
  }
}

function phaseDurationSec(p) {
  const map = {
    [PHASE.FOCUS]: settings.focusMin,
    [PHASE.SHORT]: settings.shortBreakMin,
    [PHASE.LONG]: settings.longBreakMin
  };
  return map[p] * 60;
}

function phaseLabelText(p) {
  return { [PHASE.FOCUS]: '专注时间', [PHASE.SHORT]: '短休息', [PHASE.LONG]: '长休息' }[p];
}

function applyBodyPhase() {
  document.body.classList.remove('phase-break', 'phase-long-break');
  if (phase === PHASE.SHORT) document.body.classList.add('phase-break');
  if (phase === PHASE.LONG) document.body.classList.add('phase-long-break');
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateRing() {
  const progress = totalSeconds > 0 ? (totalSeconds - secondsLeft) / totalSeconds : 0;
  els.ringProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress));
}

function updateUI() {
  els.timeDisplay.textContent = formatTime(secondsLeft);
  els.phaseLabel.textContent = phaseLabelText(phase);
  applyBodyPhase();

  if (phase === PHASE.FOCUS) {
    const n = completedPomodoros + 1;
    els.sessionInfo.textContent = `第 ${n} 个番茄`;
  } else {
    els.sessionInfo.textContent = phase === PHASE.LONG ? '好好放松一下' : '稍作休息';
  }

  els.todayCount.textContent = String(stats.today);
  els.totalCount.textContent = String(stats.total);
  els.btnMain.textContent = running ? '暂停' : (secondsLeft < totalSeconds ? '继续' : '开始');
  updateRing();
}

function setPhase(p, resetTimer = true) {
  phase = p;
  if (resetTimer) {
    totalSeconds = phaseDurationSec(p);
    secondsLeft = totalSeconds;
  }
  updateUI();
}

function playDoneSound() {
  if (!settings.soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const ctx = audioCtx;
    if (ctx.state === 'suspended') ctx.resume();

    const playTone = (freq, start, dur) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.01, start + dur);
      osc.start(start);
      osc.stop(start + dur);
    };

    const t = ctx.currentTime;
    playTone(523.25, t, 0.15);
    playTone(659.25, t + 0.18, 0.2);
    playTone(783.99, t + 0.4, 0.35);
  } catch (_) {}
}

function vibrateDone() {
  if (!settings.vibrateEnabled || !navigator.vibrate) return;
  navigator.vibrate([120, 60, 120]);
}

function onPhaseComplete() {
  playDoneSound();
  vibrateDone();

  if (phase === PHASE.FOCUS) {
    completedPomodoros += 1;
    stats.today += 1;
    stats.total += 1;
    stats.todayDate = todayStr();
    saveData();

    const next =
      completedPomodoros % settings.cyclesBeforeLong === 0 ? PHASE.LONG : PHASE.SHORT;
    setPhase(next);
  } else {
    setPhase(PHASE.FOCUS);
  }

  running = false;
  updateUI();
}

function tick() {
  if (secondsLeft <= 0) {
    clearInterval(timerId);
    timerId = null;
    onPhaseComplete();
    return;
  }
  secondsLeft -= 1;
  updateUI();
}

function startTimer() {
  if (timerId) return;
  running = true;
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  timerId = setInterval(tick, 1000);
  updateUI();
}

function pauseTimer() {
  running = false;
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  updateUI();
}

function toggleTimer() {
  if (running) pauseTimer();
  else startTimer();
}

function resetCurrent() {
  pauseTimer();
  totalSeconds = phaseDurationSec(phase);
  secondsLeft = totalSeconds;
  updateUI();
}

function skipPhase() {
  pauseTimer();
  if (phase === PHASE.FOCUS) {
    const next =
      (completedPomodoros + 1) % settings.cyclesBeforeLong === 0 ? PHASE.LONG : PHASE.SHORT;
    setPhase(next);
  } else {
    setPhase(PHASE.FOCUS);
  }
}

function openSettings() {
  els.focusMin.value = settings.focusMin;
  els.shortBreakMin.value = settings.shortBreakMin;
  els.longBreakMin.value = settings.longBreakMin;
  els.cyclesBeforeLong.value = settings.cyclesBeforeLong;
  els.soundEnabled.checked = settings.soundEnabled;
  els.vibrateEnabled.checked = settings.vibrateEnabled;
  els.settingsDialog.showModal();
  els.btnSettings.setAttribute('aria-expanded', 'true');
}

function closeSettings() {
  els.settingsDialog.close();
  els.btnSettings.setAttribute('aria-expanded', 'false');
}

function saveSettings(e) {
  e.preventDefault();
  settings = {
    focusMin: Math.max(1, Math.min(120, +els.focusMin.value)),
    shortBreakMin: Math.max(1, Math.min(60, +els.shortBreakMin.value)),
    longBreakMin: Math.max(1, Math.min(60, +els.longBreakMin.value)),
    cyclesBeforeLong: Math.max(1, Math.min(10, +els.cyclesBeforeLong.value)),
    soundEnabled: els.soundEnabled.checked,
    vibrateEnabled: els.vibrateEnabled.checked
  };
  saveData();
  closeSettings();
  resetCurrent();
}

function initRing() {
  els.ringProgress.style.strokeDasharray = String(RING_CIRCUMFERENCE);
  els.ringProgress.style.strokeDashoffset = '0';
}

function bindEvents() {
  els.btnMain.addEventListener('click', toggleTimer);
  els.btnReset.addEventListener('click', resetCurrent);
  els.btnSkip.addEventListener('click', skipPhase);
  els.btnSettings.addEventListener('click', openSettings);
  els.btnCancelSettings.addEventListener('click', closeSettings);
  els.settingsForm.addEventListener('submit', saveSettings);
  els.settingsDialog.addEventListener('close', () => {
    els.btnSettings.setAttribute('aria-expanded', 'false');
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateUI();
  });
}

function init() {
  loadData();
  initRing();
  setPhase(PHASE.FOCUS);
  bindEvents();
}

init();
