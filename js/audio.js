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

export function playTone(frequency, durationMs, volume = 0.18, type = 'sine') {
  const context = getContext();
  if (!context) return;

  try {
    if (context.state === 'suspended') {
      context.resume().catch(() => {});
    }

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + durationMs / 1000);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + durationMs / 1000);
  } catch {
    /* Audio must never break the timer. */
  }
}

export function playTimerEvent(event, enabled = true) {
  if (!enabled) return;

  if (event === 'finish') {
    playTone(523.25, 450);
    return;
  }

  if (typeof event === 'string' && event.startsWith('warn:')) {
    const seconds = Number(event.slice('warn:'.length));
    if (!Number.isFinite(seconds)) return;
    playTone(seconds <= 5 ? 880 : 660, 180);
  }
}

export function bindAudioUnlock(root = window) {
  const unlock = () => unlockAudio();
  root.addEventListener('pointerdown', unlock, { once: true });
  root.addEventListener('keydown', unlock, { once: true });
}
