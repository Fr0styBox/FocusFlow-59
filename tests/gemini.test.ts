import { expect, it, vi } from 'vitest';
import { TimerMode } from '../types';
import { fetchMotivation, parseAIResponse, validEndpoint } from '../services/geminiService';

const endpoint = '/api/motivation';
function enable() {
  vi.stubEnv('VITE_GEMINI_PROXY_URL', endpoint);
  return vi.mocked(fetch);
}

it('accepts only a plain absolute path on the same origin', () => {
  expect(validEndpoint('/v1/quotes-daily/')).toBe(true);
  for (const invalid of [
    undefined, '', 'api', '//example.org', '/\\example.org', '/\t/example.org', '/%2fsite', '/../x',
    '/x@host', '/api?token=1', 'javascript:alert(1)', 'http://site.org', 'https://site.org',
    'https://x:y@site.org', 'https://localhost', 'https://127.0.0.1', 'https://[::1]', 'https://10.0.0.1',
  ]) expect(validEndpoint(invalid), String(invalid)).toBe(false);
});

it('never fetches offline, with an invalid URL or after cancellation', async () => {
  const controller = new AbortController();
  const local = await fetchMotivation(TimerMode.WORK, controller.signal);
  expect(local.message.length).toBeGreaterThan(0);
  vi.stubEnv('VITE_GEMINI_PROXY_URL', '//remote');
  await fetchMotivation(TimerMode.BREAK, controller.signal);
  enable();
  controller.abort();
  await fetchMotivation(TimerMode.WORK, controller.signal);
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  'bad', 'null', '[]', '{}', '{"message":false}', '{"message":{}}', '{"message":"  "}',
  '{"message":"x","author":42}', '{"message":"x","author":" "}',
  JSON.stringify({ message: 'a'.repeat(201) }), JSON.stringify({ message: 'a', author: 'b'.repeat(61) }),
])('discards malformed response %s', text => {
  expect(parseAIResponse(text)).toBeNull();
});

it('sends just the phase, rejects redirects and trims the response', async () => {
  enable().mockResolvedValue(Response.json({ message: ' hi ', author: ' Ada ', ignored: 42 }));
  const controller = new AbortController();
  expect(await fetchMotivation(TimerMode.BREAK, controller.signal)).toEqual({ message: 'hi', author: 'Ada' });
  expect(fetch).toHaveBeenCalledWith(endpoint, expect.objectContaining({
    mode: 'same-origin', method: 'POST', redirect: 'error', body: '{"mode":"BREAK"}',
    signal: expect.any(AbortSignal),
  }));
  expect(parseAIResponse('{"message":"hello"}')).toEqual({ message: 'hello' });
});

it('falls back to phase-specific messages on HTTP, JSON and network errors', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  enable().mockResolvedValueOnce(new Response('error', { status: 500 }))
    .mockResolvedValueOnce(new Response('invalid')).mockRejectedValueOnce(new Error('offline'));
  const { signal } = new AbortController();
  expect((await fetchMotivation(TimerMode.BREAK, signal)).message).toContain('休息');
  expect((await fetchMotivation(TimerMode.WORK, signal)).message).toContain('专注');
  expect((await fetchMotivation(TimerMode.WORK, signal)).message).toContain('专注');
});

it.each(['timeout', 'unmount'])('aborts pending fetch and clears timer on %s', async reason => {
  vi.useFakeTimers();
  const controller = new AbortController();
  const aborted = vi.fn();
  enable().mockImplementation((_url, options) => new Promise((_resolve, reject) => {
    options?.signal?.addEventListener('abort', () => {
      aborted();
      reject(new Error('cancelled'));
    });
  }));
  const request = fetchMotivation(TimerMode.BREAK, controller.signal);
  vi.advanceTimersByTime(5999);
  expect(aborted).not.toHaveBeenCalled();
  if (reason === 'timeout') vi.advanceTimersByTime(1);
  else controller.abort();
  expect((await request).message).toBeTruthy();
  expect(aborted).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
