import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { App } from '../App';
import { CircularProgress } from '../components/CircularProgress';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { defaults } from '../services/settings';
import { loadPreferences, localDate, savePreferences, storageKey } from '../services/storageService';
import * as sound from '../services/soundService';

const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));
const timer = () => screen.getByRole('timer');
const toggle = (name: string) => screen.getByRole('switch', { name });
const field = (name: RegExp) => screen.getByRole('spinbutton', { name });
const flush = async () => { await act(async () => {}); };
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const now = new Date(2026, 4, 12, 8).getTime();

async function mount() {
  const view = render(<StrictMode><App /></StrictMode>);
  await flush();
  return view;
}

it('continues both automatic phases under StrictMode, counting and notifying once per completion', async () => {
  vi.useFakeTimers({ now });
  const chime = vi.spyOn(sound, 'playNotificationSound').mockResolvedValue();
  const notice = Object.assign(vi.fn(function () {}), { permission: 'granted' });
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('Notification', notice);
  vi.stubEnv('VITE_GEMINI_PROXY_URL', '/api/motivation');
  vi.mocked(fetch).mockImplementation(async () => Response.json({ message: '寄语' }));
  savePreferences({
    date: localDate(now), count: 0,
    settings: { ...defaults, notifications: true, workMinutes: 1, breakMinutes: 1,
      autoStartBreak: true, autoStartWork: true },
  });
  const view = await mount();
  expect(fetch).toHaveBeenCalledOnce();
  click('开始');
  await advance(59_000);
  expect(timer()).toHaveTextContent('00:01');
  expect(document.title).toContain('00:01 · 专注进行中');
  await advance(1000);
  expect(timer()).toHaveTextContent('01:00');
  expect(timer()).toHaveAccessibleName('休息剩余时间');
  expect(screen.getByText('休息 · 进行中')).toHaveAttribute('aria-live', 'polite');
  expect(screen.queryByText('00:00')).not.toBeInTheDocument();
  expect(chime).toHaveBeenCalledOnce();
  expect(notice).toHaveBeenCalledExactlyOnceWith('FocusFlow-59', expect.objectContaining({ body: '专注结束，休息一下' }));
  expect(fetch).toHaveBeenCalledTimes(2);
  await advance(1000);
  expect(timer()).toHaveTextContent('00:59');
  await advance(60_000);
  expect(timer()).toHaveAccessibleName('专注剩余时间');
  expect(timer()).toHaveTextContent('00:59');
  expect(loadPreferences(Date.now()).count).toBe(1);
  expect(chime).toHaveBeenCalledTimes(2);
  expect(notice).toHaveBeenLastCalledWith('FocusFlow-59', expect.objectContaining({ body: '休息结束，开始专注' }));
  expect(fetch).toHaveBeenCalledTimes(3);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('reconciles throttled heartbeats and sleep immediately on each browser wake event', async () => {
  vi.useFakeTimers({ now });
  vi.stubGlobal('AudioContext', class { constructor() { throw new Error('blocked'); } });
  await mount();
  click('开始');
  vi.setSystemTime(now + 65_000);
  fireEvent(document, new Event('visibilitychange'));
  expect(timer()).toHaveTextContent('48:55');
  vi.setSystemTime(now + 2_999_001);
  fireEvent(window, new Event('pageshow'));
  expect(timer()).toHaveTextContent('00:01');
  vi.setSystemTime(now + 7_200_000);
  fireEvent(window, new Event('focus'));
  await flush();
  expect(timer()).toHaveTextContent('10:00');
  expect(button('开始')).toBeEnabled();
  expect(screen.getByText('1')).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
  vi.setSystemTime(new Date(2026, 4, 13));
  await advance(1000);
  expect(screen.getByText('0')).toBeVisible();
  expect(loadPreferences(Date.now()).date).toBe('2026-05-13');
});

it('preserves running and paused work, resets the current phase only and never rewards skips', async () => {
  vi.useFakeTimers({ now });
  const chime = vi.spyOn(sound, 'playNotificationSound');
  await mount();
  click('开始');
  await advance(2000);
  click('打开设置');
  fireEvent.change(field(/专注/), { target: { value: '25' } });
  click('保存设置');
  expect(timer()).toHaveTextContent('49:58');
  click('暂停');
  expect(document.title).toContain('已暂停');
  click('打开设置');
  fireEvent.change(field(/专注/), { target: { value: '30' } });
  click('保存设置');
  await advance(3000);
  expect(timer()).toHaveTextContent('49:58');
  click('继续');
  await advance(1000);
  expect(timer()).toHaveTextContent('49:57');
  click('重置当前阶段');
  expect(timer()).toHaveTextContent('30:00');
  click('跳过当前阶段');
  await flush();
  click('打开设置');
  fireEvent.change(field(/休息/), { target: { value: '15' } });
  click('保存设置');
  click('开始');
  await advance(1000);
  expect(timer()).toHaveTextContent('14:59');
  click('重置当前阶段');
  expect(timer()).toHaveTextContent('15:00');
  expect(timer()).toHaveAccessibleName('休息剩余时间');
  expect(loadPreferences(now).count).toBe(0);
  expect(chime).not.toHaveBeenCalled();
});

it('supports keyboard-only settings, draft cancellation, invalid inputs, clamping and refresh', async () => {
  const user = userEvent.setup();
  const view = await mount();
  const settings = button('打开设置');
  expect(screen.getByRole('main')).toBeVisible();
  expect(screen.getByRole('contentinfo')).toHaveTextContent('跳过不计次');
  expect(timer()).not.toHaveAttribute('aria-live');
  await user.tab();
  expect(settings).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(settings).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('form', { name: '偏好设置' })).toBeVisible();
  expect(field(/专注/)).toHaveFocus();
  await user.clear(field(/专注/));
  await user.keyboard('{Escape}');
  expect(settings).toHaveFocus();
  expect(timer()).toHaveTextContent('50:00');
  await user.click(settings);
  await user.clear(field(/专注/));
  await user.clear(field(/休息/));
  await user.type(field(/休息/), '2.5');
  await user.click(button('保存设置'));
  expect(screen.getByRole('alert')).toHaveTextContent('整数');
  expect(field(/专注/)).toHaveAttribute('aria-invalid', 'true');
  expect(field(/休息/)).toHaveAttribute('aria-invalid', 'true');
  await user.type(field(/专注/), '123');
  await user.clear(field(/休息/));
  await user.type(field(/休息/), '0');
  await user.tab();
  expect(toggle('播放提示音')).toHaveFocus();
  await user.keyboard(' ');
  expect(toggle('播放提示音')).not.toBeChecked();
  await user.click(button('保存设置'));
  expect(settings).toHaveFocus();
  expect(timer()).toHaveTextContent('120:00');
  click('开始');
  view.unmount();
  await mount();
  expect(button('开始')).toBeVisible();
  expect(timer()).toHaveTextContent('120:00');
  click('打开设置');
  expect(toggle('播放提示音')).not.toBeChecked();
  expect(field(/休息/)).toHaveValue(1);
  click('关闭设置');
  expect(button('打开设置')).toHaveFocus();
});

it('requests permission only when explicitly enabled and shows rejection without blocking the timer', async () => {
  const requestPermission = vi.fn().mockResolvedValue('denied');
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('Notification', { permission: 'default', requestPermission });
  await mount();
  click('打开设置');
  expect(requestPermission).not.toHaveBeenCalled();
  fireEvent.click(toggle('桌面通知'));
  expect(requestPermission).toHaveBeenCalledOnce();
  expect(await screen.findByText(/已拒绝/)).toBeVisible();
  click('取消');
  click('开始');
  expect(button('暂停')).toBeEnabled();
});

it('ignores an old response even if the transport ignores cancellation and finishes last', async () => {
  vi.stubEnv('VITE_GEMINI_PROXY_URL', '/api/motivation');
  let finish!: (value: Response) => void;
  vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(Response.json({ message: '休息寄语', author: '新作者' }));
  await mount();
  expect(screen.getByRole('status')).toHaveTextContent('正在准备');
  const firstSignal = vi.mocked(fetch).mock.calls[0]?.[1]?.signal;
  click('跳过当前阶段');
  expect(firstSignal?.aborted).toBe(true);
  expect(await screen.findByText('休息寄语')).toBeVisible();
  finish(Response.json({ message: '过期寄语' }));
  await flush();
  expect(screen.getByRole('status')).toHaveTextContent('休息寄语— 新作者');
  click('开始');
  click('重置当前阶段');
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('syncs stored preferences across tabs without resetting an active session', async () => {
  await mount();
  const snapshot = { settings: { ...defaults, workMinutes: 22 }, date: localDate(Date.now()), count: 4 };
  savePreferences(snapshot);
  fireEvent(window, new StorageEvent('storage', { key: 'other' }));
  expect(timer()).toHaveTextContent('50:00');
  fireEvent(window, new StorageEvent('storage', { key: storageKey }));
  expect(timer()).toHaveTextContent('22:00');
  expect(screen.getByText('4')).toBeVisible();
  click('开始');
  localStorage.clear();
  fireEvent(window, new StorageEvent('storage'));
  expect(timer()).toHaveTextContent('22:00');
  click('重置当前阶段');
  expect(timer()).toHaveTextContent('50:00');
});

it.each([[NaN, 100], [Infinity, 100], [-1, 100], [101, 0], [36, 64]])(
  'clamps %s percent without rendering invalid SVG', (progress, offset) => {
    const { container } = render(<CircularProgress progress={progress} />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('circle:last-child')).toHaveAttribute('stroke-dashoffset', String(offset));
  },
);

it('provides a reload link on unexpected render failures', () => {
  function Broken(): never { throw new Error('render failure'); }
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(<ErrorBoundary><Broken /></ErrorBoundary>);
  expect(screen.getByRole('alert')).toHaveTextContent('页面暂时无法显示');
  expect(screen.getByRole('link', { name: '重新加载' })).toHaveAttribute('href', '/');
});

it('respects muted completions and unlocks audio when re-enabled by a gesture', async () => {
  vi.useFakeTimers({ now });
  savePreferences({
    date: localDate(now), settings: { ...defaults, soundEnabled: false, workMinutes: 1 }, count: 1,
  });
  const chime = vi.spyOn(sound, 'playNotificationSound');
  const unlock = vi.spyOn(sound, 'unlockAudio');
  await mount();
  click('开始');
  await advance(60_000);
  expect(timer()).toHaveTextContent('10:00');
  expect(screen.getByText('2')).toBeVisible();
  expect(chime).not.toHaveBeenCalled();
  expect(unlock).not.toHaveBeenCalled();
  click('打开设置');
  fireEvent.click(toggle('播放提示音'));
  click('保存设置');
  expect(unlock).toHaveBeenCalledOnce();
  expect(chime).not.toHaveBeenCalled();
});

it('unlocks on save after another tab enabled sound, but never on sync or a muted save', async () => {
  const unlock = vi.spyOn(sound, 'unlockAudio');
  const snapshot = { date: localDate(Date.now()), count: 0, settings: defaults };
  savePreferences({ ...snapshot, settings: { ...defaults, soundEnabled: false } });
  await mount();
  savePreferences(snapshot);
  fireEvent(window, new StorageEvent('storage', { key: storageKey }));
  click('打开设置');
  expect(toggle('播放提示音')).toBeChecked();
  expect(unlock).not.toHaveBeenCalled();
  click('保存设置');
  expect(unlock).toHaveBeenCalledOnce();
  click('打开设置');
  fireEvent.click(toggle('播放提示音'));
  click('保存设置');
  expect(unlock).toHaveBeenCalledOnce();
});

it.each(['pointer', 'keyboard'])('guards a %s skip pressed before expiry and released after the new render', async input => {
  vi.useFakeTimers({ now });
  const chime = vi.spyOn(sound, 'playNotificationSound').mockResolvedValue();
  await mount();
  click('开始');
  vi.setSystemTime(now + 2_999_990);
  const skip = button('跳过当前阶段');
  if (input === 'pointer') fireEvent.pointerDown(skip);
  else fireEvent.keyDown(skip, { key: ' ' });
  vi.setSystemTime(now + 3_000_000);
  fireEvent(window, new Event('focus'));
  await flush();
  expect(timer()).toHaveAccessibleName('休息剩余时间');
  fireEvent.click(skip);
  expect(timer()).toHaveAccessibleName('休息剩余时间');
  expect(chime).toHaveBeenCalledOnce();
  expect(loadPreferences(Date.now()).count).toBe(1);
  fireEvent.click(skip);
  await flush();
  expect(timer()).toHaveAccessibleName('专注剩余时间');
});
