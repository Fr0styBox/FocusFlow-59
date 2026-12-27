import { TimerMode, type AIResponse } from "../types";

const WORK_QUOTES = [
  "专注当下，成就未来。",
  "业精于勤，荒于嬉。",
  "知之者不如好之者，好之者不如乐之者。",
  "最困难的时候，就是距离成功最近的时候。",
  "与其临渊羡鱼，不如退而结网。",
  "种一棵树最好的时间是十年前，其次是现在。",
  "不要等待机会，而要创造机会。",
  "唯有坚持，才能看到希望。",
  "流水不争先，争的是滔滔不绝。",
  "凡是过往，皆为序章。专注此刻。",
  "效率是做好工作的灵魂。",
  "耐得住寂寞，才守得住繁华。"
];

const BREAK_QUOTES = [
  "休息是为了走更远的路。",
  "站起来活动一下，身体是革命的本钱！",
  "喝杯水，深呼吸，放松一下紧绷的神经。",
  "眺望远方，保护视力。",
  "简单的伸展运动能让你充满活力。",
  "给大脑充个电，为了更高效的下一个番茄钟。",
  "去窗边看看风景吧。",
  "颈椎累了吗？活动一下脖子吧。",
  "哪怕只是站立一分钟，也对身体有益。",
  "闭上眼睛，听一首喜欢的歌。"
];

function localQuote(mode: TimerMode): AIResponse {
  const list = mode === TimerMode.WORK ? WORK_QUOTES : BREAK_QUOTES;
  return { message: list[Math.floor(Math.random() * list.length)]! };
}

// Restrict the public build setting to plain same-origin path segments.
// In particular, reject authority, escapes, dot segments, query and fragment.
export function validEndpoint(path: unknown): path is string {
  return typeof path === 'string' && /^\/[\w-]+(?:\/[\w-]+)*\/?$/.test(path);
}

export function parseAIResponse(text: string): AIResponse | null {
  try {
    const raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !('message' in raw)) return null;
    if (typeof raw.message !== 'string') return null;
    const message = raw.message.trim();
    if (!message || message.length > 200) return null;
    if (!('author' in raw)) return { message };
    if (typeof raw.author !== 'string') return null;
    const author = raw.author.trim();
    return author && author.length <= 60 ? { message, author } : null;
  } catch {
    return null;
  }
}

export async function fetchMotivation(mode: TimerMode, signal: AbortSignal): Promise<AIResponse> {
  const endpoint: unknown = import.meta.env.VITE_GEMINI_PROXY_URL;
  if (!validEndpoint(endpoint) || signal.aborted) return localQuote(mode);

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort);
  const timeout = setTimeout(abort, 6000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      mode: 'same-origin',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
      signal: controller.signal,
    });
    if (response.ok) {
      const data = parseAIResponse(await response.text());
      if (data && !controller.signal.aborted) return data;
    }
  } catch {
    // Network, cancellation and parse failures all use the local library.
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
  return localQuote(mode);
}
