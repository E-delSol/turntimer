/**
 * Pure turn timer state machine.
 *
 * The timer never decrements a counter. Every value is derived from the last
 * timestamp, so background tab throttling and device sleep do not accumulate
 * drift. This module does not touch the DOM, localStorage or Date.now(): the
 * caller passes `now` explicitly.
 */

export const PHASE = Object.freeze({
  IDLE: 'idle',
  RUNNING: 'running',
  PAUSED: 'paused',
  FINISHED: 'finished',
});

export const WARNING_THRESHOLDS = Object.freeze([10, 5]);

const MS_PER_SECOND = 1000;

/** Keeps positive, unique thresholds in descending order (highest fires first). */
export function normalizeWarningThresholds(thresholds) {
  if (!Array.isArray(thresholds)) return [...WARNING_THRESHOLDS];

  const unique = new Set();
  for (const value of thresholds) {
    const seconds = Number(value);
    if (Number.isFinite(seconds) && seconds > 0) unique.add(seconds);
  }

  return [...unique].sort((a, b) => b - a);
}

export function createTimerState({
  durationMs,
  playerIndex = 0,
  turnMode = 'manual',
  warningThresholds = WARNING_THRESHOLDS,
}) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    throw new Error('durationMs must be a positive number');
  }

  return {
    phase: PHASE.IDLE,
    durationMs,
    playerIndex,
    turnMode,
    warningThresholds: normalizeWarningThresholds(warningThresholds),
    startedAtEpoch: null,
    pausedRemainingMs: durationMs,
    finishedAtEpoch: null,
    firedWarnings: [],
  };
}

export function remainingMs(state, now = Date.now()) {
  switch (state.phase) {
    case PHASE.RUNNING: {
      const elapsed = now - state.startedAtEpoch;
      return clamp(state.durationMs - elapsed, 0, state.durationMs);
    }
    case PHASE.PAUSED:
      return clamp(state.pausedRemainingMs, 0, state.durationMs);
    case PHASE.FINISHED:
      return 0;
    case PHASE.IDLE:
    default:
      return state.durationMs;
  }
}

export function start(state, now = Date.now()) {
  if (state.phase === PHASE.RUNNING || state.phase === PHASE.FINISHED) {
    return state;
  }

  const remaining = state.phase === PHASE.PAUSED ? state.pausedRemainingMs : state.durationMs;
  return {
    ...state,
    phase: PHASE.RUNNING,
    startedAtEpoch: now - (state.durationMs - remaining),
    pausedRemainingMs: null,
  };
}

export function pause(state, now = Date.now()) {
  if (state.phase !== PHASE.RUNNING) return state;

  return {
    ...state,
    phase: PHASE.PAUSED,
    startedAtEpoch: null,
    pausedRemainingMs: remainingMs(state, now),
  };
}

export function resume(state, now = Date.now()) {
  if (state.phase !== PHASE.PAUSED) return state;

  return {
    ...state,
    phase: PHASE.RUNNING,
    startedAtEpoch: now - (state.durationMs - state.pausedRemainingMs),
    pausedRemainingMs: null,
  };
}

export function reset(state) {
  return {
    ...state,
    phase: PHASE.IDLE,
    startedAtEpoch: null,
    pausedRemainingMs: state.durationMs,
    finishedAtEpoch: null,
    firedWarnings: [],
  };
}

/**
 * Advances a running timer and reports what happened since the previous tick.
 * Each warning is emitted once; `finish` is emitted once because the phase
 * becomes FINISHED.
 */
export function tick(state, now = Date.now()) {
  if (state.phase !== PHASE.RUNNING) {
    return { state, events: [] };
  }

  const remaining = remainingMs(state, now);
  const events = [];
  let next = state;

  for (const threshold of next.warningThresholds) {
    if (didCrossWarning(next, threshold, remaining)) {
      events.push(`warn:${threshold}`);
      next = { ...next, firedWarnings: [...next.firedWarnings, threshold] };
    }
  }

  if (remaining <= 0) {
    events.push('finish');
    next = { ...next, phase: PHASE.FINISHED, finishedAtEpoch: now };
  }

  return { state: next, events };
}

/** Advances exactly one player and starts the next turn immediately. */
export function nextTurn(state, playerCount, now = Date.now()) {
  if (!Number.isInteger(playerCount) || playerCount <= 0) {
    throw new Error('playerCount must be a positive integer');
  }

  return {
    ...state,
    phase: PHASE.RUNNING,
    playerIndex: (state.playerIndex + 1) % playerCount,
    startedAtEpoch: now,
    pausedRemainingMs: null,
    finishedAtEpoch: null,
    firedWarnings: [],
  };
}

/**
 * Rebuilds a timer from a persisted snapshot. If the turn expired while the
 * page was closed, it returns a FINISHED state without replaying warnings.
 */
export function restoreTimer(snapshot, now = Date.now()) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  if (!Number.isFinite(snapshot.durationMs) || snapshot.durationMs <= 0) return null;

  const state = {
    phase: snapshot.phase ?? PHASE.IDLE,
    durationMs: snapshot.durationMs,
    playerIndex: snapshot.playerIndex ?? 0,
    turnMode: snapshot.turnMode ?? 'manual',
    warningThresholds: normalizeWarningThresholds(snapshot.warningThresholds),
    startedAtEpoch: snapshot.startedAtEpoch ?? null,
    pausedRemainingMs: snapshot.pausedRemainingMs ?? snapshot.durationMs,
    finishedAtEpoch: snapshot.finishedAtEpoch ?? null,
    firedWarnings: Array.isArray(snapshot.firedWarnings) ? [...snapshot.firedWarnings] : [],
  };

  if (state.phase === PHASE.RUNNING) {
    const remaining = remainingMs(state, now);

    if (remaining <= 0) {
      return {
        ...state,
        phase: PHASE.FINISHED,
        finishedAtEpoch: now,
        firedWarnings: [...state.warningThresholds],
      };
    }

    const crossed = state.warningThresholds.filter(
      (threshold) =>
        state.durationMs > threshold * MS_PER_SECOND &&
        remaining <= threshold * MS_PER_SECOND,
    );
    state.firedWarnings = Array.from(new Set([...state.firedWarnings, ...crossed]));
  }

  return state;
}

export function formatMMSS(ms) {
  const totalSeconds = Math.ceil(Math.max(0, ms) / MS_PER_SECOND);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function secondsRemaining(ms) {
  return Math.ceil(Math.max(0, ms) / MS_PER_SECOND);
}

export function progressRatio(state, now = Date.now()) {
  if (state.durationMs <= 0) return 0;
  return remainingMs(state, now) / state.durationMs;
}

function didCrossWarning(state, thresholdSec, remaining) {
  const thresholdMs = thresholdSec * MS_PER_SECOND;
  if (state.durationMs <= thresholdMs) return false;
  if (state.firedWarnings.includes(thresholdSec)) return false;
  return remaining <= thresholdMs;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
