import {
  PHASE,
  createTimerState,
  remainingMs,
  start,
  pause,
  resume,
  reset,
  tick,
  nextTurn,
  restoreTimer,
  formatMMSS,
  secondsRemaining,
  progressRatio,
} from '../timer.js';
import {
  PLAYER_COLORS,
  createDefaultConfig,
  createSession,
  durationMs,
} from '../settings.js';
import { loadSession, saveSession, clearSession } from '../storage.js';
import { bindAudioUnlock, playTimerEvent } from '../audio.js';
import { bindThemeToggle } from '../app.js';

const CIRCUMFERENCE = 2 * Math.PI * 124;
const TICK_INTERVAL_MS = 200;
const FINISH_SOUND_TAIL_MS = 550;

const elements = {
  gameTitle: document.getElementById('game-title'),
  currentPlayerDot: document.getElementById('current-player-dot'),
  currentPlayerName: document.getElementById('current-player-name'),
  playerQueue: document.getElementById('player-queue'),
  progressArc: document.getElementById('progress-arc'),
  timerDisplay: document.getElementById('timer-display'),
  secondsSub: document.getElementById('seconds-sub'),
  statePill: document.getElementById('state-pill'),
  pauseBtn: document.getElementById('pause-btn'),
  pauseIcon: document.getElementById('pause-icon'),
  pauseLabel: document.getElementById('pause-label'),
  resetBtn: document.getElementById('reset-btn'),
  tapZone: document.getElementById('tap-zone'),
  endGame: document.getElementById('end-game'),
  liveRegion: document.getElementById('live-region'),
};

let session = loadSession();
if (!isUsableSession(session)) {
  session = createSession(createDefaultConfig());
}

const config = session.config;
const players = config.players;

let timer = restoreTimer(session.timer, Date.now());
if (!timer) {
  timer = createTimerState({
    durationMs: durationMs(config),
    playerIndex: 0,
    turnMode: config.turnMode,
    warningThresholds: config.warnings?.beforeEndSec,
  });
}
session.timer = timer;

if (
  !Number.isInteger(timer.playerIndex) ||
  timer.playerIndex < 0 ||
  timer.playerIndex >= players.length
) {
  timer = { ...timer, playerIndex: 0 };
  session.timer = timer;
}

let finished = false;
let loopId = null;
let finishTimeout = null;
let renderedPlayerIndex = -1;
let announceTimeout = null;

bindThemeToggle(document);
bindAudioUnlock(window);

elements.gameTitle.textContent = config.name?.trim() || 'Partida';
renderPlayers();

elements.tapZone.addEventListener('click', advanceTurn);
elements.pauseBtn.addEventListener('click', togglePause);
elements.resetBtn.addEventListener('click', restartTurn);
elements.endGame.addEventListener('click', endGame);

document.addEventListener('visibilitychange', handleVisibilityChange);
window.addEventListener('pagehide', persist);

if (timer.phase === PHASE.FINISHED) {
  persist();
  goToTimeOut();
} else if (timer.phase === PHASE.IDLE) {
  timer = start(timer, Date.now());
  persist();
  startLoop();
  render();
} else {
  if (timer.phase === PHASE.RUNNING) startLoop();
  render();
}

function isUsableSession(value) {
  return Boolean(
    value &&
      value.config &&
      Array.isArray(value.config.players) &&
      value.config.players.length >= 2 &&
      Number.isFinite(value.config.turnDurationSec),
  );
}

function currentPlayer() {
  return players[timer.playerIndex] ?? players[0];
}

function advanceTurn() {
  if (finished) return;

  timer = nextTurn(timer, players.length, Date.now());
  session.timer = timer;
  persist();
  renderPlayers();
  render();
  startLoop();
  announce(`Turno de ${currentPlayer().name}`);
}

function togglePause() {
  if (finished) return;

  if (timer.phase === PHASE.PAUSED) {
    timer = resume(timer, Date.now());
    session.timer = timer;
    persist();
    startLoop();
    announce('Temporizador reanudado');
  } else if (timer.phase === PHASE.RUNNING) {
    timer = pause(timer, Date.now());
    session.timer = timer;
    persist();
    stopLoop();
    announce('Temporizador en pausa');
  } else if (timer.phase === PHASE.IDLE) {
    timer = start(timer, Date.now());
    session.timer = timer;
    persist();
    startLoop();
    announce('Temporizador iniciado');
  }

  render();
}

function restartTurn() {
  if (finished) return;

  timer = start(reset(timer), Date.now());
  session.timer = timer;
  persist();
  renderPlayers();
  render();
  startLoop();
  announce(`Turno de ${currentPlayer().name} reiniciado`);
}

function endGame() {
  stopLoop();
  window.clearTimeout(finishTimeout);
  clearSession();
  window.location.replace('./index.html');
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopLoop();
    persist();
    return;
  }

  update();
  if (!finished && timer.phase === PHASE.RUNNING) startLoop();
}

function startLoop() {
  stopLoop();
  if (finished) return;
  loopId = window.setInterval(update, TICK_INTERVAL_MS);
}

function stopLoop() {
  if (loopId !== null) {
    window.clearInterval(loopId);
    loopId = null;
  }
}

function update() {
  if (finished) return;

  const now = Date.now();
  const result = tick(timer, now);

  if (result.state !== timer) {
    timer = result.state;
    session.timer = timer;
    persist();
  }

  if (result.events.includes('finish')) {
    render(now);
    finishTurn();
    return;
  }

  for (const event of result.events) {
    if (event.startsWith('warn:')) {
      const seconds = Number(event.slice('warn:'.length));
      playTimerEvent(event, Boolean(config.soundEnabled));
      announce(`Quedan ${seconds} segundos`);
    }
  }

  render(now);
}

function finishTurn() {
  if (finished) return;

  finished = true;
  stopLoop();
  session.timer = timer;
  persist();

  const playFinishSound =
    Boolean(config.soundEnabled) && config.warnings?.atEnd !== false;
  if (playFinishSound) playTimerEvent('finish', true);

  announce('Tiempo agotado');
  finishTimeout = window.setTimeout(
    goToTimeOut,
    playFinishSound ? FINISH_SOUND_TAIL_MS : 0,
  );
}

function goToTimeOut() {
  window.location.replace('./time-out.html');
}

function render(now = Date.now()) {
  const remaining = remainingMs(timer, now);
  const seconds = secondsRemaining(remaining);
  const ratio = progressRatio(timer, now);
  const paused = timer.phase === PHASE.PAUSED;
  const running = timer.phase === PHASE.RUNNING;
  const thresholds = timer.warningThresholds ?? [];
  const dangerAt = thresholds.length ? Math.min(...thresholds) : 5;
  const warningAt = thresholds.length ? Math.max(...thresholds) : 10;
  const danger = running && seconds <= dangerAt && seconds > 0;
  const warning = running && !danger && seconds <= warningAt && seconds > 0;

  elements.timerDisplay.textContent = formatMMSS(remaining);
  elements.timerDisplay.setAttribute('datetime', `PT${seconds}S`);
  elements.secondsSub.textContent = paused
    ? `${seconds} s en pausa`
    : `${seconds} s restantes`;

  elements.progressArc.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - ratio));
  elements.progressArc.classList.toggle('is-paused', paused);
  elements.progressArc.classList.toggle('is-warning', warning);
  elements.progressArc.classList.toggle('is-danger', danger);

  elements.timerDisplay.classList.toggle('is-warning', warning);
  elements.timerDisplay.classList.toggle('is-danger', danger);
  elements.timerDisplay.classList.toggle('pulse-urgent', danger);

  elements.statePill.classList.remove('state-pill--warning', 'state-pill--danger');
  if (paused) {
    elements.statePill.hidden = false;
    elements.statePill.textContent = 'EN PAUSA';
  } else if (danger) {
    elements.statePill.hidden = false;
    elements.statePill.textContent = `ÚLTIMOS ${dangerAt} S`;
    elements.statePill.classList.add('state-pill--danger');
  } else if (warning) {
    elements.statePill.hidden = false;
    elements.statePill.textContent = `ÚLTIMOS ${warningAt} S`;
    elements.statePill.classList.add('state-pill--warning');
  } else {
    elements.statePill.hidden = true;
  }

  if (paused) {
    elements.pauseIcon.setAttribute('href', '#icon-play');
    elements.pauseLabel.textContent = 'REANUDAR';
    elements.pauseBtn.setAttribute('aria-label', 'Reanudar temporizador');
  } else {
    elements.pauseIcon.setAttribute('href', '#icon-pause');
    elements.pauseLabel.textContent = 'PAUSAR';
    elements.pauseBtn.setAttribute('aria-label', 'Pausar temporizador');
  }

  if (renderedPlayerIndex !== timer.playerIndex) {
    renderPlayers();
  }
}

function renderPlayers() {
  const player = currentPlayer();
  const playerColor = colorName(player.color);

  elements.currentPlayerName.textContent = player.name;
  elements.currentPlayerDot.className = `player-dot player-dot--${playerColor}`;
  elements.tapZone.style.setProperty(
    '--current-player-color',
    `var(--color-player-${playerColor})`,
  );

  elements.playerQueue.replaceChildren(
    ...players.map((item, index) => {
      const turnOffset =
        (index - timer.playerIndex + players.length) % players.length;
      const itemColor = colorName(item.color);

      const wrapper = document.createElement('span');
      wrapper.className = 'queue-item';
      wrapper.style.setProperty(
        '--player-color',
        `var(--color-player-${itemColor})`,
      );
      wrapper.setAttribute('role', 'listitem');
      if (turnOffset === 0) {
        wrapper.classList.add('is-current');
        wrapper.setAttribute('aria-current', 'true');
      }

      const dot = document.createElement('span');
      dot.className = `player-dot player-dot--${itemColor}`;
      dot.setAttribute('aria-hidden', 'true');

      const name = document.createElement('span');
      name.className = 'queue-item__name';
      name.textContent = item.name;

      const meta = document.createElement('span');
      meta.className = 'queue-item__meta';
      meta.textContent =
        turnOffset === 0
          ? 'Ahora'
          : turnOffset === 1
            ? 'Siguiente'
            : `${turnOffset + 1}.º`;

      wrapper.append(dot, name, meta);
      return wrapper;
    }),
  );

  renderedPlayerIndex = timer.playerIndex;
  elements.tapZone.setAttribute(
    'aria-label',
    `Pasar al siguiente turno. Turno de ${player.name}.`,
  );
}

function colorName(color) {
  return PLAYER_COLORS.includes(color) ? color : 'cobalt';
}

function persist() {
  session.timer = timer;
  saveSession(session);
}

function announce(message) {
  window.clearTimeout(announceTimeout);
  elements.liveRegion.textContent = '';
  announceTimeout = window.setTimeout(() => {
    elements.liveRegion.textContent = message;
  }, 30);
}
