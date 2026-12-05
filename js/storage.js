export const SCHEMA_VERSION = 1;

const KEYS = Object.freeze({
  configs: 'turntimer:v1:configs',
  settings: 'turntimer:v1:settings',
  session: 'turntimer:v1:session',
  theme: 'turntimer:theme',
});

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSession() {
  const session = readJson(KEYS.session, null);
  if (!session || session.schemaVersion !== SCHEMA_VERSION) return null;
  return session;
}

export function saveSession(session) {
  return writeJson(KEYS.session, { ...session, updatedAt: Date.now() });
}

export function clearSession() {
  try {
    localStorage.removeItem(KEYS.session);
  } catch {
    /* Ignore storage errors. */
  }
}

export function loadConfigs() {
  const configs = readJson(KEYS.configs, []);
  return Array.isArray(configs) ? configs : [];
}

export function saveConfig(config) {
  const configs = loadConfigs();
  const index = configs.findIndex((item) => item.id === config.id);
  const now = Date.now();
  const next = {
    ...config,
    schemaVersion: SCHEMA_VERSION,
    createdAt: config.createdAt ?? now,
    updatedAt: now,
  };

  if (index >= 0) {
    configs[index] = next;
  } else {
    configs.push(next);
  }

  writeJson(KEYS.configs, configs);
  return next;
}

export function deleteConfig(id) {
  const configs = loadConfigs().filter((config) => config.id !== id);
  writeJson(KEYS.configs, configs);
}

export function getConfig(id) {
  return loadConfigs().find((config) => config.id === id) ?? null;
}

export function loadSettings() {
  return readJson(KEYS.settings, {});
}

export function saveSettings(settings) {
  return writeJson(KEYS.settings, settings);
}

export function getStorageKeys() {
  return { ...KEYS };
}
