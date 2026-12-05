let audioContext = null;

function getContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioContext) audioContext = new AudioContextClass();
  return audioContext;
}

export function unlockAudio() {
  const context = getContext();
  if (!context) return;
  if (context.state === 'suspended') {
    context.resume().catch(() => {
      /* Audio unlock is best-effort. */
    });
  }
}

export function playTone(
  frequency,
  durationMs,
  volume = 0.26,
  type = 'square',
  startOffsetSec = 0,
) {
  const context = getContext();
  if (!context) return;

  try {
    if (context.state === 'suspended') {
      context.resume().catch(() => {});
    }

    const start = context.currentTime + startOffsetSec;
    const end = start + durationMs / 1000;
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, end);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end);
  } catch {
    /* Audio must never break the timer. */
  }
}

export function playTimerEvent(event, enabled = true) {
  if (!enabled) return;

  if (event === 'finish') {
    playTone(659.25, 180, 0.3, 'square', 0);
    playTone(880, 270, 0.3, 'square', 0.19);
    return;
  }

  if (typeof event === 'string' && event.startsWith('warn:')) {
    const seconds = Number(event.slice('warn:'.length));
    if (!Number.isFinite(seconds)) return;
    const urgent = seconds <= 5;
    playTone(
      urgent ? 987.77 : 740,
      urgent ? 220 : 180,
      urgent ? 0.3 : 0.26,
      'square',
    );
  }
}

export function bindAudioUnlock(root = window) {
  const unlock = () => unlockAudio();
  root.addEventListener('pointerdown', unlock, { once: true });
  root.addEventListener('keydown', unlock, { once: true });
}
