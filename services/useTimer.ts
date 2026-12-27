import { useEffect, useReducer, useRef } from 'react';
import { TimerMode, TimerStatus } from '../types';
import { initialTimer, transition } from './timerEngine';
import { loadPreferences, savePreferences, storageKey } from './storageService';
import { disposeAudio, playNotificationSound } from './soundService';
import { notify } from './notificationService';

export function useTimer() {
  const [timer, dispatch] = useReducer(transition, null, () => initialTimer(loadPreferences(Date.now())));
  const { mode, status, count, date, settings, completions } = timer;
  const notified = useRef(0);

  useEffect(() => {
    const tick = () => dispatch({ type: 'tick', now: Date.now() });
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return;
      const now = Date.now();
      dispatch({ type: 'sync', preferences: loadPreferences(now), now });
    };
    // Keep checking the local date while idle or paused as well.
    const id = window.setInterval(tick, status === TimerStatus.RUNNING ? 250 : 1000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    window.addEventListener('focus', tick);
    window.addEventListener('storage', sync);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('pageshow', tick);
      window.removeEventListener('focus', tick);
      window.removeEventListener('storage', sync);
    };
  }, [status]);

  useEffect(() => {
    savePreferences({ settings, date, count });
  }, [settings, date, count]);

  useEffect(() => () => { void disposeAudio(); }, []);

  useEffect(() => {
    if (notified.current === completions) return;
    notified.current = completions;
    if (settings.soundEnabled) void playNotificationSound();
    if (settings.notifications) notify(mode === TimerMode.BREAK ? '专注结束，休息一下' : '休息结束，开始专注');
  }, [completions, mode, settings]);

  return { timer, dispatch };
}
