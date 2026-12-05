import { PHASE, nextTurn, restoreTimer } from '../timer.js';
import { AUTO_ADVANCE_DELAY_MS, PLAYER_COLORS } from '../settings.js';
import { loadSession, saveSession, clearSession } from '../storage.js';
import { bindThemeToggle } from '../app.js';

const elements = {
  gameTitle: document.getElementById('game-title'),
  currentPlayerDot: document.getElementById('current-player-dot'),
  currentPlayerName: document.getElementById('current-player-name'),
  timeoutDigits: document.getElementById('timeout-digits'),
  soundBadge: document.getElementById('sound-badge'),
  autoHint: document.getElementById('auto-hint'),
  nextTurnBtn: document.getElementById('next-turn-btn'),
  endGameBtn: document.getElementById('end-game-btn'),
  liveRegion: document.getElementById('live-region'),
};

let session = loadSession();
let config = null;
let players = [];
let timer = null;
let autoTimeout = null;
let advanced = false;

if (!isUsableSession(session)) {
  window.location.replace('./index.html');
} else {
  init();
}

function init() {
  config = session.config;
  players = config.players;
  timer = restoreTimer(session.timer, Date.now());

  if (!timer || timer.phase !== PHASE.FINISHED) {
    window.location.replace('./timer.html');
    return;
  }

  if (
    !Number.isInteger(timer.playerIndex) ||
    timer.playerIndex < 0 ||
    timer.playerIndex >= players.length
  ) {
    timer = { ...timer, playerIndex: 0 };
    session.timer = timer;
  }

  bindThemeToggle(document);

  const player = players[timer.playerIndex] ?? players[0];
  elements.gameTitle.textContent = config.name?.trim() || 'Partida';
  elements.currentPlayerName.textContent = player.name;
  elements.currentPlayerDot.className = `player-dot player-dot--${colorName(player.color)}`;
  elements.timeoutDigits.textContent = '00:00';
  elements.soundBadge.hidden = !(
    config.soundEnabled && config.warnings?.atEnd !== false
  );

  elements.nextTurnBtn.addEventListener('click', advance);
  elements.endGameBtn.addEventListener('click', endGame);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  if (config.turnMode === 'auto') {
    elements.autoHint.hidden = false;
    autoTimeout = window.setTimeout(advance, AUTO_ADVANCE_DELAY_MS);
  }

  document.title = `TurnTimer — ¡Tiempo agotado! ${player.name}`;
  window.setTimeout(() => {
    elements.liveRegion.textContent = `Tiempo agotado. Turno de ${player.name} finalizado.`;
  }, 100);
}

function advance() {
  if (advanced) return;
  advanced = true;
  window.clearTimeout(autoTimeout);

  session.timer = nextTurn(timer, players.length, Date.now());
  saveSession(session);
  window.location.replace('./timer.html');
}

function endGame() {
  window.clearTimeout(autoTimeout);
  clearSession();
  window.location.replace('./index.html');
}

function handleVisibilityChange() {
  if (document.hidden) {
    window.clearTimeout(autoTimeout);
  } else if (config.turnMode === 'auto' && !advanced) {
    autoTimeout = window.setTimeout(advance, AUTO_ADVANCE_DELAY_MS);
  }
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

function colorName(color) {
  return PLAYER_COLORS.includes(color) ? color : 'cobalt';
}
