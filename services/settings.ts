export const defaults = {
  workMinutes: 50,
  breakMinutes: 10,
  soundEnabled: true,
  notifications: false,
  autoStartWork: false,
  autoStartBreak: false,
};

export type Settings = typeof defaults;
export const limits = { workMinutes: 120, breakMinutes: 60 };

export function parseMinutes(input: string, max: number): number | null {
  if (!/^-?\d+$/.test(input)) return null;
  const value = Number(input);
  return Number.isFinite(value) ? Math.min(max, Math.max(1, value)) : null;
}

export function sanitizeSettings(raw: unknown): Settings {
  function read(key: keyof Settings): unknown {
    if (!raw || typeof raw !== 'object' || !Object.hasOwn(raw, key)) return undefined;
    return (raw as Record<string, unknown>)[key];
  }

  function minutes(key: keyof typeof limits) {
    const value = read(key);
    return typeof value === 'number' && Number.isInteger(value)
      ? Math.min(limits[key], Math.max(1, value))
      : defaults[key];
  }

  function flag(key: Exclude<keyof Settings, keyof typeof limits>) {
    const value = read(key);
    return typeof value === 'boolean' ? value : defaults[key];
  }

  return {
    workMinutes: minutes('workMinutes'),
    breakMinutes: minutes('breakMinutes'),
    soundEnabled: flag('soundEnabled'),
    notifications: flag('notifications'),
    autoStartWork: flag('autoStartWork'),
    autoStartBreak: flag('autoStartBreak'),
  };
}
