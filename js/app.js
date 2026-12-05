const THEME_KEY = 'turntimer-theme';

export function initTheme() {
  try {
    if (localStorage.getItem(THEME_KEY) === 'dark') {
      document.documentElement.classList.add('dark');
    }
  } catch {
    /* Storage unavailable. Keep the light theme. */
  }
}

export function toggleTheme() {
  const isDark = document.documentElement.classList.toggle('dark');
  try {
    localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  } catch {
    /* Ignore storage errors. */
  }
  return isDark;
}

export function bindThemeToggle(root = document) {
  root.querySelectorAll('[data-theme-toggle]').forEach((button) => {
    button.addEventListener('click', toggleTheme);
  });
}

export function registerServiceWorker(path = './service-worker.js') {
  if (!('serviceWorker' in navigator)) return;
  if (!location.protocol.startsWith('http')) return;

  navigator.serviceWorker
    .register(path)
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      document.documentElement.classList.add('offline-ready');
      document.dispatchEvent(new CustomEvent('turntimer:offline-ready'));
    })
    .catch(() => {
      /* Offline support is optional if registration fails. */
    });
}

initTheme();
registerServiceWorker();
