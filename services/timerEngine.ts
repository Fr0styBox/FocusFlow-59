import { TimerMode, TimerStatus } from '../types';
import { sanitizeSettings, type Settings } from './settings';
import { localDate, type Preferences } from './storageService';

export interface Timer extends Preferences {
  mode: TimerMode;
  status: TimerStatus;
  durationMs: number;
  remainingMs: number;
  endAt: number | null;
  phaseId: number;
  completions: number;
}

export type Action = { now: number } & (
  | { type: 'tick' }
  | { type: 'toggle' | 'skip' | 'reset'; phaseId: number }
  | { type: 'settings'; settings: Settings }
  | { type: 'sync'; preferences: Preferences }
);

function idle(mode: TimerMode, settings: Settings) {
  const durationMs = (mode === TimerMode.WORK ? settings.workMinutes : settings.breakMinutes) * 60_000;
  return { mode, durationMs, remainingMs: durationMs, status: TimerStatus.IDLE, endAt: null };
}

export function initialTimer(preferences: Preferences): Timer {
  return { ...preferences, ...idle(TimerMode.WORK, preferences.settings), phaseId: 0, completions: 0 };
}

function start(timer: Timer, now: number): Timer {
  return { ...timer, status: TimerStatus.RUNNING, endAt: now + timer.remainingMs };
}

function advance(timer: Timer, now: number, completedAt: number | null): Timer {
  const { settings } = timer;
  const wasWork = timer.mode === TimerMode.WORK;
  const mode = wasWork ? TimerMode.BREAK : TimerMode.WORK;
  const auto = wasWork ? settings.autoStartBreak : settings.autoStartWork;
  const next = {
    ...timer, ...idle(mode, settings), phaseId: timer.phaseId + 1,
  };
  if (completedAt !== null) {
    next.completions++;
    if (wasWork && localDate(completedAt) === timer.date) next.count++;
  }

  // A late heartbeat may consume part of the next phase. Never credit a
  // second, entirely unattended phase or emit a burst of reminders.
  const elapsed = now - (completedAt ?? now);
  if (!auto || elapsed >= next.durationMs) return next;
  return start({ ...next, remainingMs: next.durationMs - elapsed }, now);
}

function reconcile(timer: Timer, now: number): Timer {
  const date = localDate(now);
  if (timer.date !== date) timer = { ...timer, date, count: 0 };
  if (timer.endAt === null) return timer;
  if (now >= timer.endAt) return advance(timer, now, timer.endAt);

  // Rebase the deadline on clock rollback without increasing the time left.
  const remainingMs = Math.min(timer.remainingMs, timer.endAt - now);
  return { ...timer, remainingMs, endAt: now + remainingMs };
}

export function transition(previous: Timer, action: Action): Timer {
  const { now } = action;
  // Apply other tabs' daily count first so a simultaneous local completion
  // increments it instead of being overwritten by the storage event.
  const timer = reconcile(action.type === 'sync' ? { ...previous, ...action.preferences } : previous, now);
  // A click from the old render must not skip or reset a newly started phase.
  if ('phaseId' in action && action.phaseId !== timer.phaseId) return timer;

  switch (action.type) {
    case 'tick':
      return timer;
    case 'toggle':
      return timer.endAt === null ? start(timer, now)
        : { ...timer, status: TimerStatus.PAUSED, endAt: null };
    case 'reset':
      return { ...timer, ...idle(timer.mode, timer.settings) };
    case 'skip':
      return advance(timer, now, null);
    case 'sync':
    case 'settings': {
      const updated = action.type === 'settings'
        ? { ...timer, settings: sanitizeSettings(action.settings) }
        : timer;
      return timer.status === TimerStatus.IDLE
        ? { ...updated, ...idle(timer.mode, updated.settings) } : updated;
    }
  }
}
