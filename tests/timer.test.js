import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PHASE,
  createTimerState,
  normalizeWarningThresholds,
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
} from '../js/timer.js';
import { createSession, createDefaultConfig } from '../js/settings.js';

const T0 = 1_000_000;
const DURATION = 45_000;

function runningTimer(now = T0) {
  return start(createTimerState({ durationMs: DURATION }), now);
}

test('initial state is idle with the full duration', () => {
  const state = createTimerState({ durationMs: DURATION });
  assert.equal(state.phase, PHASE.IDLE);
  assert.equal(remainingMs(state, T0), DURATION);
  assert.deepEqual(state.firedWarnings, []);
});

test('start switches to running and keeps the full duration', () => {
  const state = runningTimer(T0);
  assert.equal(state.phase, PHASE.RUNNING);
  assert.equal(remainingMs(state, T0), DURATION);
  assert.equal(remainingMs(state, T0 + 10_000), DURATION - 10_000);
});

test('pause preserves the remaining time and resume continues it', () => {
  let state = runningTimer(T0);
  state = pause(state, T0 + 12_000);
  assert.equal(state.phase, PHASE.PAUSED);
  assert.equal(remainingMs(state, T0 + 12_000), 33_000);

  // Time spent paused does not consume the turn.
  assert.equal(remainingMs(state, T0 + 50_000), 33_000);

  state = resume(state, T0 + 50_000);
  assert.equal(state.phase, PHASE.RUNNING);
  assert.equal(remainingMs(state, T0 + 50_000), 33_000);
  assert.equal(remainingMs(state, T0 + 53_000), 30_000);
});

test('reset returns to idle with the full duration', () => {
  let state = runningTimer(T0);
  state = pause(state, T0 + 20_000);
  state = reset(state);
  assert.equal(state.phase, PHASE.IDLE);
  assert.equal(remainingMs(state, T0 + 20_000), DURATION);
  assert.deepEqual(state.firedWarnings, []);
});

test('tick emits the 10s warning once', () => {
  let state = runningTimer(T0);
  let result = tick(state, T0 + 35_000); // remaining 10s
  assert.deepEqual(result.events, ['warn:10']);
  state = result.state;

  result = tick(state, T0 + 36_000); // remaining 9s
  assert.deepEqual(result.events, []);
});

test('tick emits the 5s warning and finish once', () => {
  let state = runningTimer(T0);
  state = tick(state, T0 + 35_000).state; // warn:10 fired
  let result = tick(state, T0 + 40_000); // remaining 5s
  assert.deepEqual(result.events, ['warn:5']);
  state = result.state;

  result = tick(state, T0 + 45_000); // remaining 0
  assert.deepEqual(result.events, ['finish']);
  assert.equal(result.state.phase, PHASE.FINISHED);
  state = result.state;

  result = tick(state, T0 + 46_000);
  assert.deepEqual(result.events, []);
  assert.equal(result.state.phase, PHASE.FINISHED);
});

test('a long pause in the background does not drift', () => {
  const state = runningTimer(T0);
  const result = tick(state, T0 + 30_000);
  assert.equal(remainingMs(result.state, T0 + 30_000), 15_000);
  assert.deepEqual(result.events, []);
});

test('a jump past both thresholds emits them in order', () => {
  const state = runningTimer(T0);
  const result = tick(state, T0 + 41_000); // remaining 4s
  assert.deepEqual(result.events, ['warn:10', 'warn:5']);
});

test('short turns do not warn at a threshold longer than the turn', () => {
  let state = start(createTimerState({ durationMs: 8_000 }), T0);
  let result = tick(state, T0 + 1_000); // remaining 7s
  assert.deepEqual(result.events, []);
  state = result.state;

  result = tick(state, T0 + 3_000); // remaining 5s
  assert.deepEqual(result.events, ['warn:5']);
});

test('nextTurn advances exactly one player and starts the next turn', () => {
  let state = runningTimer(T0);
  state = tick(state, T0 + 45_000).state; // finished
  const next = nextTurn(state, 4, T0 + 45_000);
  assert.equal(next.playerIndex, 1);
  assert.equal(next.phase, PHASE.RUNNING);
  assert.equal(remainingMs(next, T0 + 45_000), DURATION);
  assert.deepEqual(next.firedWarnings, []);
});

test('nextTurn wraps around the player list', () => {
  const state = { ...runningTimer(T0), playerIndex: 3, phase: PHASE.FINISHED };
  const next = nextTurn(state, 4, T0);
  assert.equal(next.playerIndex, 0);
});

test('restoreTimer recovers a running turn in progress', () => {
  const state = runningTimer(T0);
  const restored = restoreTimer(state, T0 + 20_000);
  assert.equal(restored.phase, PHASE.RUNNING);
  assert.equal(remainingMs(restored, T0 + 20_000), 25_000);
});

test('restoreTimer marks already crossed warnings as fired', () => {
  const state = runningTimer(T0);
  const restored = restoreTimer(state, T0 + 40_000); // remaining 5s
  assert.deepEqual([...restored.firedWarnings].sort((a, b) => a - b), [5, 10]);
  const result = tick(restored, T0 + 41_000); // remaining 4s
  assert.deepEqual(result.events, []);
});

test('restoreTimer finishes a turn that expired while away', () => {
  const state = runningTimer(T0);
  const restored = restoreTimer(state, T0 + 60_000);
  assert.equal(restored.phase, PHASE.FINISHED);
  assert.equal(remainingMs(restored, T0 + 60_000), 0);
  assert.deepEqual([...restored.firedWarnings].sort((a, b) => a - b), [5, 10]);
});

test('formatMMSS renders tabular minutes and seconds', () => {
  assert.equal(formatMMSS(45_000), '00:45');
  assert.equal(formatMMSS(0), '00:00');
  assert.equal(formatMMSS(59_000), '00:59');
  assert.equal(formatMMSS(60_000), '01:00');
  assert.equal(formatMMSS(900_000), '15:00');
  assert.equal(secondsRemaining(44_001), 45);
});

test('progressRatio reports the remaining fraction', () => {
  const state = runningTimer(T0);
  assert.equal(progressRatio(state, T0), 1);
  assert.equal(progressRatio(state, T0 + 22_500), 0.5);
  assert.equal(progressRatio(state, T0 + 45_000), 0);
});

test('normalizeWarningThresholds keeps positive unique values descending', () => {
  assert.deepEqual(normalizeWarningThresholds([5, 10, 5, -2, 0, '15']), [15, 10, 5]);
  assert.deepEqual(normalizeWarningThresholds([]), []);
  assert.deepEqual(normalizeWarningThresholds(null), [10, 5]);
});

test('custom thresholds fire in descending order', () => {
  let state = start(
    createTimerState({ durationMs: 30_000, warningThresholds: [20, 3] }),
    T0,
  );

  let result = tick(state, T0 + 10_000); // remaining 20s
  assert.deepEqual(result.events, ['warn:20']);
  state = result.state;

  result = tick(state, T0 + 27_000); // remaining 3s
  assert.deepEqual(result.events, ['warn:3']);
  assert.deepEqual(state.warningThresholds, [20, 3]);
});

test('an empty threshold list never warns but still finishes', () => {
  let state = start(
    createTimerState({ durationMs: 10_000, warningThresholds: [] }),
    T0,
  );

  let result = tick(state, T0 + 9_000);
  assert.deepEqual(result.events, []);
  state = result.state;

  result = tick(state, T0 + 10_000);
  assert.deepEqual(result.events, ['finish']);
  assert.equal(result.state.phase, PHASE.FINISHED);
});

test('restoreTimer keeps custom thresholds and marks crossed ones', () => {
  const state = start(
    createTimerState({ durationMs: 30_000, warningThresholds: [20, 3] }),
    T0,
  );
  const restored = restoreTimer(state, T0 + 28_000); // remaining 2s

  assert.deepEqual(restored.warningThresholds, [20, 3]);
  assert.deepEqual([...restored.firedWarnings].sort((a, b) => a - b), [3, 20]);
  assert.deepEqual(tick(restored, T0 + 29_000).events, []);
});

test('restoreTimer uses custom thresholds when the turn expired', () => {
  const state = start(
    createTimerState({ durationMs: 30_000, warningThresholds: [20, 3] }),
    T0,
  );
  const restored = restoreTimer(state, T0 + 40_000);

  assert.equal(restored.phase, PHASE.FINISHED);
  assert.deepEqual([...restored.firedWarnings].sort((a, b) => a - b), [3, 20]);
});

test('createSession forwards the configured thresholds and turn mode', () => {
  const config = {
    ...createDefaultConfig(),
    turnDurationSec: 30,
    turnMode: 'auto',
    warnings: { beforeEndSec: [15, 3], atEnd: false },
  };
  const session = createSession(config, T0);

  assert.deepEqual(session.timer.warningThresholds, [15, 3]);
  assert.equal(session.timer.turnMode, 'auto');
  assert.equal(session.timer.durationMs, 30_000);
  assert.equal(session.config.warnings.atEnd, false);
});
