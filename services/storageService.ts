import { defaults, sanitizeSettings, type Settings } from './settings';

export interface Preferences {
  settings: Settings;
  date: string;
  count: number;
}

export const storageKey = 'focusflow-59';

export function localDate(now: number) {
  const date = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function migrateStorage(raw: unknown, today: string): Preferences {
  function field(key: string): unknown {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Object.hasOwn(raw, key)) return;
    return (raw as Record<string, unknown>)[key];
  }
  if (field('schemaVersion') !== 1) {
    return { settings: defaults, date: today, count: 0 };
  }
  const count = field('count');
  return {
    settings: sanitizeSettings(field('settings')),
    date: today,
    count: field('date') === today &&
      typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 && count <= 1440 ? count : 0,
  };
}

export function loadPreferences(now: number): Preferences {
  const today = localDate(now);
  try {
    return migrateStorage(JSON.parse(localStorage.getItem(storageKey) ?? 'null'), today);
  } catch {
    return migrateStorage(null, today);
  }
}

export function savePreferences({ settings, date, count }: Preferences) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ schemaVersion: 1, settings, date, count }));
  } catch {
    // Keep the current in-memory session when storage is blocked or full.
  }
}
