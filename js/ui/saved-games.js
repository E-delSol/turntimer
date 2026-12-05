import { bindThemeToggle } from '../app.js';
import {
  PLAYER_COLORS,
  DEFAULT_TURN_SECONDS,
  cloneConfig,
  createSession,
} from '../settings.js';
import { deleteConfig, loadConfigs, saveConfig, saveSession } from '../storage.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const elements = {
  grid: document.getElementById('configs-grid'),
  emptyState: document.getElementById('empty-state'),
};

let configs = [];

bindThemeToggle(document);
render();

elements.grid.addEventListener('click', (event) => {
  const actionEl = event.target.closest('[data-action]');
  if (!actionEl) return;

  const card = actionEl.closest('.config-card');
  const config = configs.find((item) => item.id === card?.dataset.configId);
  if (!config) return;

  if (actionEl.dataset.action === 'start') startConfig(config);
  if (actionEl.dataset.action === 'duplicate') duplicateConfig(config);
  if (actionEl.dataset.action === 'delete') removeConfig(config);
});

function render() {
  configs = loadConfigs().sort(
    (a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0),
  );

  elements.emptyState.hidden = configs.length > 0;
  elements.grid.replaceChildren(...configs.map(buildCard));
}

function buildCard(config) {
  const players = Array.isArray(config.players) ? config.players : [];
  const name = config.name?.trim() || 'Partida';
  const seconds = Number(config.turnDurationSec) || DEFAULT_TURN_SECONDS;
  const color = colorName(players[0]?.color);

  const card = document.createElement('article');
  card.className = 'config-card card';
  card.dataset.configId = config.id;

  const header = document.createElement('header');
  header.className = 'config-card__header';

  const icon = document.createElement('span');
  icon.className = `config-card__icon config-card__icon--${color}`;
  icon.append(createIcon('icon-dice', 'icon icon--lg'));
  icon.setAttribute('aria-hidden', 'true');

  const info = document.createElement('div');
  info.className = 'stack stack--sm grow';

  const title = document.createElement('h2');
  title.className = 'config-card__title';
  title.textContent = name;

  const meta = document.createElement('p');
  meta.className = 'config-card__meta';
  meta.textContent = `${players.length} jugadores`;

  info.append(title, meta);

  const duration = document.createElement('span');
  duration.className = 'count-badge';
  duration.textContent = `${seconds} s`;

  header.append(icon, info, duration);

  const footer = document.createElement('footer');
  footer.className = 'config-card__footer';

  const start = document.createElement('button');
  start.type = 'button';
  start.className = 'btn btn--primary btn--sm';
  start.dataset.action = 'start';
  start.setAttribute('aria-label', `Iniciar ${name}`);
  start.append(createIcon('icon-play'), document.createTextNode('Iniciar'));

  const actions = document.createElement('div');
  actions.className = 'config-card__actions';

  const edit = document.createElement('a');
  edit.className = 'icon-btn';
  edit.href = `./setup.html?config=${encodeURIComponent(config.id)}`;
  edit.setAttribute('aria-label', `Editar ${name}`);
  edit.append(createIcon('icon-edit'));

  const duplicate = document.createElement('button');
  duplicate.type = 'button';
  duplicate.className = 'icon-btn';
  duplicate.dataset.action = 'duplicate';
  duplicate.setAttribute('aria-label', `Duplicar ${name}`);
  duplicate.append(createIcon('icon-copy'));

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'icon-btn icon-btn--danger';
  remove.dataset.action = 'delete';
  remove.setAttribute('aria-label', `Eliminar ${name}`);
  remove.append(createIcon('icon-delete'));

  actions.append(edit, duplicate, remove);
  footer.append(start, actions);
  card.append(header, footer);
  return card;
}

function startConfig(config) {
  saveSession(createSession(config));
  window.location.assign('./timer.html');
}

function duplicateConfig(config) {
  const name = config.name?.trim() || 'Partida';
  saveConfig({
    ...cloneConfig(config),
    id: generateId(),
    name: `${name} (copia)`,
    createdAt: null,
    updatedAt: null,
  });
  render();
}

function removeConfig(config) {
  const name = config.name?.trim() || 'Partida';
  if (!window.confirm(`¿Eliminar "${name}"?`)) return;

  deleteConfig(config.id);
  render();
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
