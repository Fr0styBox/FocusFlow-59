import { useCallback, useEffect, useRef, useState } from 'react';
import { TimerMode, TimerStatus } from './types';
import { useTimer } from './services/useTimer';
import { unlockAudio } from './services/soundService';
import { CircularProgress } from './components/CircularProgress';
import { AIStatus } from './components/AIStatus';
import { SettingsForm } from './components/SettingsForm';

function formatTime(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

const actions = { IDLE: '开始', PAUSED: '继续', RUNNING: '暂停' };
const states = { IDLE: '等待开始', PAUSED: '已暂停', RUNNING: '进行中' };

export function App() {
  const { timer, dispatch } = useTimer();
  const { settings, status, phaseId, durationMs, remainingMs, mode } = timer;
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const skipIntent = useRef<number | null>(null);
  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  const work = mode === TimerMode.WORK;
  const phase = work ? '专注' : '休息';
  const time = formatTime(remainingMs);
  const progress = durationMs > 0 ? 100 * (1 - remainingMs / durationMs) : 0;

  useEffect(() => {
    document.title = `${time} · ${phase}${states[status]} · FocusFlow-59`;
  }, [time, phase, status]);

  function control(type: 'toggle' | 'skip' | 'reset', targetPhase = phaseId) {
    if (settings.soundEnabled && type !== 'reset') void unlockAudio();
    dispatch({ type, phaseId: targetPhase, now: Date.now() });
  }

  // A heartbeat may finish the phase between pressing and releasing Skip.
  function beginSkip() {
    skipIntent.current = phaseId;
  }

  function cancelSkip() {
    skipIntent.current = null;
  }

  function skip() {
    control('skip', skipIntent.current ?? phaseId);
    cancelSkip();
  }

  return (
    <div className={work ? 'focus' : 'break'}>
      <div className="container">
        <header>
          <div>
            <h1>FocusFlow-59</h1>
            <p aria-live="polite" aria-atomic="true">{phase} · {states[status]}</p>
          </div>
          <div className="stats">今日专注<br /><strong>{timer.count}</strong> 次</div>
        </header>

        <main>
          <button type="button" className="settings" ref={trigger} aria-expanded={open}
            aria-label={open ? '关闭设置' : '打开设置'}
            onClick={() => open ? close() : setOpen(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : (
                <path d="M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0" />
              )}
            </svg>
          </button>

          {open && (
            <SettingsForm initial={settings} onCancel={close} onSave={next => {
              if (next.soundEnabled) void unlockAudio();
              dispatch({ type: 'settings', settings: next, now: Date.now() });
              close();
            }} />
          )}

          <div hidden={open}>
            <div className="dial">
              <CircularProgress progress={progress} />
              <div>
                <strong role="timer" aria-label={phase + '剩余时间'}>{time}</strong>
                <span>{status === TimerStatus.PAUSED ? '已暂停' : work ? 'FOCUS' : 'BREAK'}</span>
              </div>
            </div>
            <div className="controls">
              <button type="button" className="primary" onClick={() => control('toggle')}>
                {actions[status]}
              </button>
              <button type="button" aria-label="重置当前阶段" title="重置当前阶段"
                disabled={status === TimerStatus.IDLE} onClick={() => control('reset')}>
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M3 4v6h6M3 10a9 9 0 1 1 1 7" />
                </svg>
              </button>
              <button type="button" aria-label="跳过当前阶段" title="跳过当前阶段"
                onPointerDown={beginSkip} onPointerCancel={cancelSkip} onBlur={cancelSkip}
                onKeyDown={event => {
                  if (!event.repeat && (event.key === ' ' || event.key === 'Enter')) beginSkip();
                }}
                onClick={skip}>
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M5 5l11 7-11 7zM19 5v14" />
                </svg>
              </button>
            </div>
            <AIStatus key={phaseId} mode={mode} />
          </div>
        </main>
        <footer>跳过不计次 · 重置只影响当前阶段</footer>
      </div>
    </div>
  );
}
