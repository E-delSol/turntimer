import { bindThemeToggle } from '../app.js';
import {
  PLAYER_COLORS,
  MIN_PLAYERS,
  MAX_PLAYERS,
  MIN_TURN_SECONDS,
  MAX_TURN_SECONDS,
  DEFAULT_TURN_SECONDS,
  createDefaultConfig,
  cloneConfig,
  createSession,
  clamp,
} from '../settings.js';
import { getConfig, saveConfig, saveSession } from '../storage.js';

const TIME_PRESETS = Object.freeze([15, 30, 45, 60, 90, 120]);
const WARNING_SECONDS = Object.freeze([10, 5]);
const SVG_NS = 'http://www.w3.org/2000/svg';

const elements = {
  gameName: document.getElementById('game-name'),
  playersList: document.getElementById('players-list'),
  playerCountBadge: document.getElementById('player-count-badge'),
  addPlayerBtn: document.getElementById('add-player-btn'),
  timePresets: document.getElementById('time-presets'),
  timeLabel: document.getElementById('selected-time-label'),
  customSeconds: document.getElementById('custom-seconds'),
  soundToggle: document.getElementById('sound-toggle'),
  warningChips: document.getElementById('warning-chips'),
  turnModeHint: document.getElementById('turn-mode-hint'),
  startGame: document.getElementById('start-game'),
};

const requestedConfigId = new URLSearchParams(window.location.search).get('config');
let config = loadInitialConfig(requestedConfigId);

if (requestedConfigId && getConfig(requestedConfigId)) {
  const backLink = document.getElementById('back-link');
  if (backLink) {
    backLink.href = './saved-games.html';
    backLink.setAttribute('aria-label', 'Volver a configuraciones guardadas');
  }
}

bindThemeToggle(document);
elements.gameName.value = config.name;
renderPlayers();
renderTimePresets();
renderWarnings();
renderSound();
renderTurnMode();

if (!TIME_PRESETS.includes(config.turnDurationSec)) {
  elements.customSeconds.value = String(config.turnDurationSec);
}

elements.gameName.addEventListener('input', () => {
  config.name = elements.gameName.value;
});

elements.addPlayerBtn.addEventListener('click', addPlayer);

elements.playersList.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;

  const index = Number(target.dataset.index);
  if (target.dataset.action === 'color') cycleColor(index);
  if (target.dataset.action === 'remove') removePlayer(index);
});

elements.playersList.addEventListener('input', (event) => {
  const input = event.target.closest('.player-name-input');
  if (!input) return;

  const index = Number(input.dataset.index);
  if (config.players[index]) config.players[index].name = input.value;
});

elements.timePresets.addEventListener('click', (event) => {
  const chip = event.target.closest('.chip');
  if (!chip) return;

  config.turnDurationSec = Number(chip.dataset.seconds);
  elements.customSeconds.value = '';
  updateTimeLabel();
});

elements.customSeconds.addEventListener('input', () => {
  const value = Number(elements.customSeconds.value);
  if (value >= MIN_TURN_SECONDS && value <= MAX_TURN_SECONDS) {
    config.turnDurationSec = Math.round(value);
    updateTimeLabel();
  }
});

elements.customSeconds.addEventListener('blur', () => {
  if (!elements.customSeconds.value) return;

  const value = Number(elements.customSeconds.value);
  const clamped = clamp(
    Math.round(value) || DEFAULT_TURN_SECONDS,
    MIN_TURN_SECONDS,
    MAX_TURN_SECONDS,
  );
  config.turnDurationSec = clamped;
  elements.customSeconds.value = String(clamped);
  updateTimeLabel();
});

elements.soundToggle.addEventListener('click', () => {
  config.soundEnabled = !config.soundEnabled;
  renderSound();
});

document.querySelectorAll('[data-mode]').forEach((button) => {
  button.addEventListener('click', () => {
    config.turnMode = button.dataset.mode === 'auto' ? 'auto' : 'manual';
    renderTurnMode();
  });
});

elements.startGame.addEventListener('click', startGame);

function loadInitialConfig(id) {
  if (id) {
    const existing = getConfig(id);
    if (existing) return normalizeConfig(cloneConfig(existing));
  }

  const base = createDefaultConfig();
  return normalizeConfig({
    ...cloneConfig(base),
    id: generateId(),
    createdAt: null,
    updatedAt: null,
  });
}

function normalizeConfig(value) {
  const players = Array.isArray(value.players)
    ? value.players.slice(0, MAX_PLAYERS)
    : [];

  while (players.length < MIN_PLAYERS) {
    players.push({
      id: generateId(),
      name: `Jugador ${players.length + 1}`,
      color: PLAYER_COLORS[players.length % PLAYER_COLORS.length],
    });
  }

  return {
    ...value,
    name: typeof value.name === 'string' ? value.name : '',
    turnDurationSec: clamp(
      Number(value.turnDurationSec) || DEFAULT_TURN_SECONDS,
      MIN_TURN_SECONDS,
      MAX_TURN_SECONDS,
    ),
    players: players.map((player, index) => ({
      id: player.id || generateId(),
      name:
        typeof player.name === 'string' ? player.name : `Jugador ${index + 1}`,
      color: colorName(player.color),
    })),
    soundEnabled: value.soundEnabled !== false,
    warnings: {
      beforeEndSec: Array.isArray(value.warnings?.beforeEndSec)
        ? [...new Set(value.warnings.beforeEndSec.map(Number))]
            .filter((seconds) => Number.isFinite(seconds) && seconds > 0)
            .sort((a, b) => b - a)
        : [...WARNING_SECONDS],
      atEnd: value.warnings?.atEnd !== false,
    },
    turnMode: value.turnMode === 'auto' ? 'auto' : 'manual',
  };
}

function renderPlayers() {
  elements.playersList.replaceChildren(
    ...config.players.map((player, index) => buildPlayerRow(player, index)),
  );
  elements.playerCountBadge.textContent = String(config.players.length);
  elements.addPlayerBtn.disabled = config.players.length >= MAX_PLAYERS;
}

function buildPlayerRow(player, index) {
  const row = document.createElement('li');
  row.className = 'player-row';

  const order = document.createElement('span');
  order.className = 'player-order';
  order.textContent = String(index + 1);

  const dot = document.createElement('button');
  dot.type = 'button';
  dot.className = `color-dot color-dot--${colorName(player.color)}`;
  dot.dataset.action = 'color';
  dot.dataset.index = String(index);
  dot.setAttribute(
    'aria-label',
    `Cambiar color de ${player.name || `Jugador ${index + 1}`}`,
  );

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'player-name-input';
  input.value = player.name ?? '';
  input.dataset.index = String(index);
  input.autocomplete = 'off';
  input.setAttribute('aria-label', `Nombre del jugador ${index + 1}`);

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'remove-player';
  remove.dataset.action = 'remove';
  remove.dataset.index = String(index);
  remove.setAttribute('aria-label', `Eliminar jugador ${index + 1}`);
  remove.disabled = config.players.length <= MIN_PLAYERS;
  remove.append(createIcon('icon-close'));

  row.append(order, dot, input, remove);
  return row;
}

function addPlayer() {
  if (config.players.length >= MAX_PLAYERS) return;

  const index = config.players.length;
  config.players.push({
    id: generateId(),
    name: `Jugador ${index + 1}`,
    color: PLAYER_COLORS[index % PLAYER_COLORS.length],
  });
  renderPlayers();
}

function removePlayer(index) {
  if (config.players.length <= MIN_PLAYERS) return;

  config.players.splice(index, 1);
  renderPlayers();
}

function cycleColor(index) {
  const player = config.players[index];
  if (!player) return;

  const current = PLAYER_COLORS.indexOf(colorName(player.color));
  player.color = PLAYER_COLORS[(current + 1) % PLAYER_COLORS.length];
  renderPlayers();
}

function renderTimePresets() {
  elements.timePresets.replaceChildren(
    ...TIME_PRESETS.map((seconds) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.dataset.seconds = String(seconds);
      chip.textContent = `${seconds} s`;
      return chip;
    }),
  );
  updateTimeLabel();
}

function updateTimeLabel() {
  elements.timeLabel.textContent = `${config.turnDurationSec} s`;
  elements.timePresets.querySelectorAll('.chip').forEach((chip) => {
    chip.setAttribute(
      'aria-pressed',
      String(Number(chip.dataset.seconds) === config.turnDurationSec),
    );
  });
}

function renderWarnings() {
  const before = new Set(config.warnings.beforeEndSec);
  const options = [
    {
      label: '10 s antes',
      icon: 'icon-bell',
      pressed: before.has(10),
      toggle: () => toggleWarning(10),
    },
    {
      label: '5 s antes',
      icon: 'icon-bell',
      pressed: before.has(5),
      toggle: () => toggleWarning(5),
    },
    {
      label: 'Al finalizar',
      icon: 'icon-sound',
      pressed: Boolean(config.warnings.atEnd),
      toggle: toggleAtEnd,
    },
  ];

  elements.warningChips.replaceChildren(
    ...options.map((option) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip chip--pill';
      chip.setAttribute('aria-pressed', String(option.pressed));
      chip.append(createIcon(option.icon), document.createTextNode(option.label));
      chip.addEventListener('click', option.toggle);
      return chip;
    }),
  );
}

function toggleWarning(seconds) {
  const selected = new Set(config.warnings.beforeEndSec);
  if (selected.has(seconds)) selected.delete(seconds);
  else selected.add(seconds);

  config.warnings.beforeEndSec = [...selected].sort((a, b) => b - a);
  renderWarnings();
}

function toggleAtEnd() {
  config.warnings.atEnd = !config.warnings.atEnd;
  renderWarnings();
}

function renderSound() {
  elements.soundToggle.setAttribute(
    'aria-checked',
    String(Boolean(config.soundEnabled)),
  );
}

function renderTurnMode() {
  document.querySelectorAll('[data-mode]').forEach((button) => {
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.mode === config.turnMode),
    );
  });

  elements.turnModeHint.textContent =
    config.turnMode === 'auto'
      ? 'El siguiente turno empieza solo después de mostrar el aviso.'
      : 'Cada jugador pasa el turno con un toque.';
}

function startGame() {
  const players = config.players.map((player, index) => ({
    ...player,
    name: player.name?.trim() || `Jugador ${index + 1}`,
    color: colorName(player.color),
  }));

  const typedSeconds = Number(elements.customSeconds.value);
  const durationSource =
    elements.customSeconds.value && Number.isFinite(typedSeconds)
      ? typedSeconds
      : config.turnDurationSec;
  const duration = clamp(
    Math.round(durationSource) || DEFAULT_TURN_SECONDS,
    MIN_TURN_SECONDS,
    MAX_TURN_SECONDS,
  );

  const finalConfig = {
    ...config,
    name: config.name?.trim() || 'Partida',
    turnDurationSec: duration,
    players,
    warnings: {
      beforeEndSec: config.warnings.beforeEndSec
        .map(Number)
        .filter((seconds) => Number.isFinite(seconds) && seconds > 0)
        .sort((a, b) => b - a),
      atEnd: Boolean(config.warnings.atEnd),
    },
  };

  const saved = saveConfig(finalConfig);
  saveSession(createSession(saved));
  window.location.assign('./timer.html');
}

function createIcon(id, className = 'icon icon--sm') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');

  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}

function colorName(color) {
  return PLAYER_COLORS.includes(color) ? color : 'cobalt';
}

function generateId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
