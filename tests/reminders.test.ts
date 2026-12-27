import { afterEach, describe, expect, it, vi } from 'vitest';
import { disposeAudio, playNotificationSound, unlockAudio } from '../services/soundService';
import { notify, permission, requestNotifications } from '../services/notificationService';

describe('audio', () => {
  afterEach(disposeAudio);

  it('resumes an interrupted WebKit context only when needed', async () => {
    const device = {
      state: 'running', close: vi.fn(),
      resume: vi.fn(async () => { device.state = 'running'; }),
    };
    const Audio = vi.fn(function () { return device; });
    vi.stubGlobal('webkitAudioContext', Audio);
    await unlockAudio();
    expect(device.resume).not.toHaveBeenCalled();
    device.state = 'interrupted';
    expect(await unlockAudio()).toBe(device);
    expect(device.resume).toHaveBeenCalledOnce();
    await unlockAudio();
    expect(device.resume).toHaveBeenCalledOnce();
    expect(Audio).toHaveBeenCalledOnce();
  });

  it('discards an interrupted context disposed before resume completes', async () => {
    const device = {
      state: 'interrupted', resume: vi.fn().mockResolvedValue(undefined), close: vi.fn(),
    };
    vi.stubGlobal('AudioContext', vi.fn(function () { return device; }));
    const pending = unlockAudio();
    expect(device.resume).toHaveBeenCalledOnce();
    await disposeAudio();
    expect(await pending).toBeUndefined();
    expect(device.close).toHaveBeenCalledOnce();
  });

  it('unlocks on a gesture, reuses the device and disconnects finished nodes', async () => {
    const tone = {
      frequency: { setValueAtTime: vi.fn() }, start: vi.fn(), stop: vi.fn(),
      connect: vi.fn(), disconnect: vi.fn(), onended: vi.fn(),
    };
    const gain = {
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(), disconnect: vi.fn(),
    };
    const device = {
      state: 'suspended', currentTime: 2, resume: vi.fn(() => { device.state = 'running'; }),
      close: vi.fn(), createOscillator: () => tone, createGain: () => gain,
    };
    const Audio = vi.fn(function () { return device; });
    vi.stubGlobal('webkitAudioContext', Audio);
    await unlockAudio();
    expect(device.resume).toHaveBeenCalledOnce();
    expect(tone.start).not.toHaveBeenCalled();
    await playNotificationSound();
    tone.onended();
    expect(tone.disconnect).toHaveBeenCalledOnce();
    expect(gain.disconnect).toHaveBeenCalledOnce();
    expect(tone.stop).toHaveBeenCalledWith(2.5);
    await playNotificationSound();
    expect(tone.start).toHaveBeenCalledTimes(2);
    expect(Audio).toHaveBeenCalledOnce();
    await disposeAudio();
    expect(device.close).toHaveBeenCalledOnce();
  });

  it('tolerates unsupported, blocked or broken audio devices', async () => {
    expect(await unlockAudio()).toBeUndefined();
    vi.stubGlobal('AudioContext', class {
      state = 'suspended';
      resume() { throw new Error('blocked'); }
      close() { throw new Error('closed'); }
    });
    await playNotificationSound();
    await disposeAudio();
    const disconnect = vi.fn();
    vi.stubGlobal('AudioContext', class {
      state = 'running';
      createOscillator() { return { disconnect }; }
      createGain() { throw new Error('device lost'); }
    });
    await playNotificationSound();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});

describe('notifications', () => {
  it('never asks when unsupported, insecure or denied', async () => {
    expect(permission()).toBe('unavailable');
    const api = Object.assign(vi.fn(), { permission: 'denied', requestPermission: vi.fn() });
    vi.stubGlobal('Notification', api);
    expect(await requestNotifications()).toBe('unavailable');
    vi.stubGlobal('isSecureContext', true);
    expect(await requestNotifications()).toBe('denied');
    notify('test');
    expect(api).not.toHaveBeenCalled();
    expect(api.requestPermission).not.toHaveBeenCalled();
  });

  it('supports both callback and promise permission requests, including rejection', async () => {
    vi.stubGlobal('isSecureContext', true);
    const requestPermission = vi.fn().mockImplementationOnce((cb) => cb('granted'))
      .mockResolvedValueOnce('denied').mockRejectedValueOnce(new Error('blocked'));
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });
    expect(await requestNotifications()).toBe('granted');
    expect(await requestNotifications()).toBe('denied');
    expect(await requestNotifications()).toBe('unavailable');
  });

  it('contains exceptions on construction and permission access', () => {
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('Notification', class {
      static permission = 'granted';
      constructor() { throw new Error('unsupported'); }
    });
    expect(() => notify('test')).not.toThrow();
    vi.stubGlobal('Notification', { get permission() { throw new Error('blocked'); } });
    expect(permission()).toBe('unavailable');
  });
});
