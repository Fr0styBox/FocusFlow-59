import { expect, it, vi } from 'vitest';
import { defaults, parseMinutes, sanitizeSettings } from '../services/settings';
import { loadPreferences, localDate, savePreferences, storageKey } from '../services/storageService';

const now = new Date(2026, 0, 1, 0, 1).getTime();
const saved = { date: '2026-01-01', settings: { ...defaults, autoStartBreak: true }, count: 5 };
const empty = { date: saved.date, settings: defaults, count: 0 };

it('round trips v1 and rolls over at local midnight without losing settings', () => {
  savePreferences(saved);
  expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual({ ...saved, schemaVersion: 1 });
  expect(loadPreferences(now)).toEqual(saved);
  const midnight = new Date(2026, 0, 2).getTime();
  expect(localDate(midnight - 1)).toBe('2026-01-01');
  expect(loadPreferences(midnight)).toEqual({ ...saved, count: 0, date: '2026-01-02' });
});

it.each(['{', 'null', '5', '[]', '{}', '{"schemaVersion":2,"settings":{"workMinutes":1}}'])('discards broken or incompatible storage %s', raw => {
  localStorage.setItem(storageKey, raw);
  expect(loadPreferences(now)).toEqual(empty);
});

it.each([-1, 0.1, '123', null, 1e30])('rejects invalid counts %j', count => {
  localStorage.setItem(storageKey, JSON.stringify({ ...saved, schemaVersion: 1, count }));
  expect(loadPreferences(now)).toEqual({ ...saved, count: 0 });
});

it('only copies known typed fields, even in nested hostile JSON', () => {
  localStorage.setItem(storageKey, `{"schemaVersion":1,"__proto__":{"polluted":true},
    "settings":{"__proto__":{"autoStartWork":true},"constructor":{"prototype":{"polluted":true}},
    "prototype":{},"soundEnabled":0,"workMinutes":9999,"breakMinutes":-4,"notifications":true}}`);
  const result = loadPreferences(now);
  expect(result.settings).toEqual({ ...defaults, workMinutes: 120, breakMinutes: 1, notifications: true });
  expect(Object.getPrototypeOf(result.settings)).toBe(Object.prototype);
  expect({}).not.toHaveProperty('polluted');
  expect(Object.keys(result.settings)).toEqual(Object.keys(defaults));
});

it('does not accept inherited, nonfinite, fractional or string settings', () => {
  expect(sanitizeSettings(Object.create({ autoStartWork: true }))).toEqual(defaults);
  expect(sanitizeSettings({ workMinutes: NaN, breakMinutes: 3.2, autoStartBreak: 'yes' })).toEqual(defaults);
  expect(sanitizeSettings({ workMinutes: '2', breakMinutes: Infinity })).toEqual(defaults);
  expect(sanitizeSettings(null)).toEqual(defaults);
});

it('falls back when reads are forbidden and tolerates quota failures', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('SecurityError'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('QuotaExceededError'); });
  expect(loadPreferences(now)).toEqual(empty);
  expect(() => savePreferences(saved)).not.toThrow();
});

it.each(['', ' ', 'NaN', '1.5', '1e2', '3x', '9'.repeat(310)])('rejects invalid minutes %s', input => {
  expect(parseMinutes(input, 60)).toBeNull();
});

it('bounds both ends and accepts decimal digits', () => {
  expect(['-4', '0', '0012', '99'].map(value => parseMinutes(value, 60))).toEqual([1, 1, 12, 60]);
});
