import { createTimerState } from './timer.js';

export const SCHEMA_VERSION = 1;

export const PLAYER_COLORS = Object.freeze([
  'cobalt',
  'emerald',
  'amber',
  'coral',
  'plum',
  'teal',
]);

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const MIN_TURN_SECONDS = 5;
export const MAX_TURN_SECONDS = 900;
export const DEFAULT_TURN_SECONDS = 45;

/** The auto mode shows the time-out state briefly before advancing. */
export const AUTO_ADVANCE_DELAY_MS = 1800;

const WARNING_PRESETS = Object.freeze([10, 5]);

export function createDefaultConfig() {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: 'demo-catan',
    name: 'Catan con amigos',
    turnDurationSec: DEFAULT_TURN_SECONDS,
    players: [
      { id: 'p1', name: 'Lucía', color: 'cobalt' },
      { id: 'p2', name: 'Mateo', color: 'emerald' },
      { id: 'p3', name: 'Sofía', color: 'amber' },
      { id: 'p4', name: 'Diego', color: 'coral' },
    ],
    soundEnabled: true,
    warnings: { beforeEndSec: [...WARNING_PRESETS], atEnd: true },
    turnMode: 'manual',
    createdAt: null,
    updatedAt: null,
  };
}

export function cloneConfig(config) {
  return {
    ...config,
    players: Array.isArray(config.players)
      ? config.players.map((player) => ({ ...player }))
      : [],
    warnings: {
      beforeEndSec: Array.isArray(config.warnings?.beforeEndSec)
        ? [...config.warnings.beforeEndSec]
        : [...WARNING_PRESETS],
      atEnd: config.warnings?.atEnd !== false,
    },
  };
}

export function durationMs(config) {
  return clamp(config.turnDurationSec, MIN_TURN_SECONDS, MAX_TURN_SECONDS) * 1000;
}

export function createSession(config, now = Date.now()) {
  return {
    schemaVersion: SCHEMA_VERSION,
    config: cloneConfig(config),
    timer: createTimerState({
      durationMs: durationMs(config),
      playerIndex: 0,
      turnMode: config.turnMode,
      warningThresholds: config.warnings?.beforeEndSec,
    }),
    updatedAt: now,
  };
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
