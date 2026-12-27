import { describe, expect, it } from 'vitest';
import { defaults } from '../services/settings';
import { localDate } from '../services/storageService';
import { initialTimer, transition, type Timer } from '../services/timerEngine';

const base = new Date(2026, 2, 3, 12).getTime();
const at = (delta: number) => base + delta;
const auto = { ...defaults, workMinutes: 1, breakMinutes: 2, autoStartWork: true, autoStartBreak: true };
const idle = initialTimer({ settings: auto, count: 3, date: localDate(base) });
const toggle = (t: Timer, delta: number) =>
  transition(t, { type: 'toggle', now: at(delta), phaseId: t.phaseId });
const tick = (t: Timer, delta: number) => transition(t, { type: 'tick', now: at(delta) });
const running = toggle(idle, 0);

describe('wall clock', () => {
  it('tracks elapsed time independently of heartbeat frequency, retaining subsecond pauses', () => {
    const late = tick(running, 41_123);
    expect(late.remainingMs).toBe(18_877);
    const paused = toggle(late, 41_999);
    expect(tick(paused, 500_000)).toMatchObject({ remainingMs: 18_001, endAt: null, status: 'PAUSED' });
    const resumed = toggle(paused, 500_000);
    expect(resumed.endAt).toBe(at(518_001));
    expect(tick(resumed, 518_000).remainingMs).toBe(1);
    expect(tick(resumed, 518_001)).toMatchObject({ mode: 'BREAK', remainingMs: 120_000 });
  });

  it('rebases a backwards clock without gaining time or freezing', () => {
    const adjusted = tick(tick(running, 5000), -120_000);
    expect(adjusted.remainingMs).toBe(55_000);
    expect(tick(adjusted, -119_000).remainingMs).toBe(54_000);
    expect(tick(adjusted, -65_000).count).toBe(4);
  });

  it('advances directly into a partly elapsed break and continues into work', () => {
    const rest = tick(running, 100_000);
    expect(rest).toMatchObject({ phaseId: 1, count: 4, remainingMs: 80_000, endAt: at(180_000) });
    expect(tick(rest, 100_000)).toEqual(rest);
    expect(tick(rest, 185_000)).toMatchObject({
      phaseId: 2, count: 4, completions: 2, mode: 'WORK', remainingMs: 55_000, endAt: at(240_000),
    });
  });

  it.each([180_000, 7_200_000])('waits at the next phase after a full unattended phase (%i ms)', delta => {
    const rest = tick(running, delta);
    expect(rest).toMatchObject({
      mode: 'BREAK', count: 4, completions: 1, remainingMs: 120_000, status: 'IDLE', endAt: null,
    });
    expect(tick(rest, delta + 1000)).toEqual(rest);
  });

  it('does not charge yesterday’s completion to today when waking after midnight', () => {
    const tomorrow = new Date(2026, 2, 4, 0).getTime();
    const wake = transition(running, { type: 'tick', now: tomorrow });
    expect(wake).toMatchObject({ count: 0, date: '2026-03-04', completions: 1 });
    const beforeMidnight = transition(idle, { type: 'toggle', now: tomorrow - 60_000, phaseId: 0 });
    expect(transition(beforeMidnight, { type: 'tick', now: tomorrow }).count).toBe(1);
  });

  it('ignores stale controls at the deadline, and a manual skip never credits work', () => {
    const skip = { type: 'skip', now: at(60_000), phaseId: 0 } as const;
    const rest = transition(running, skip);
    expect(rest).toEqual(tick(running, 60_000));
    expect(transition(rest, skip)).toEqual(rest);
    const manual = transition(running, { ...skip, now: at(59_999) });
    expect(tick(manual, 60_000)).toMatchObject({
      mode: 'BREAK', count: 3, remainingMs: 119_999, completions: 0,
    });
  });

  it('snapshots active durations but applies new settings to reset and idle breaks', () => {
    const rest = tick(running, 70_000);
    const change = { type: 'settings', now: at(70_000), settings: { ...auto, breakMinutes: 1 } } as const;
    const changed = transition(rest, change);
    expect(changed).toMatchObject({ durationMs: 120_000, remainingMs: 110_000 });
    const reset = transition(changed, { type: 'reset', phaseId: 1, now: at(71_000) });
    expect(reset).toMatchObject({ mode: 'BREAK', status: 'IDLE', remainingMs: 60_000, count: 4 });
    expect(transition(reset, { ...change, settings: defaults, now: at(72_000) }))
      .toMatchObject({ durationMs: 600_000, remainingMs: 600_000 });
  });
});

it('keeps a local completion when a storage event arrives at the deadline', () => {
  const result = transition(running, {
    type: 'sync', now: at(60_000),
    preferences: { settings: defaults, date: localDate(base), count: 9 },
  });
  expect(result).toMatchObject({ count: 10, completions: 1, mode: 'BREAK', remainingMs: 600_000 });
});
