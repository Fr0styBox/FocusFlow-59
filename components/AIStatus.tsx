import { useEffect, useState } from 'react';
import type { AIResponse, TimerMode } from '../types';
import { fetchMotivation } from '../services/geminiService';

export function AIStatus({ mode }: { mode: TimerMode }) {
  const [data, setData] = useState<AIResponse | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // Let StrictMode clean up the first mount before making a request.
    void Promise.resolve().then(async () => {
      if (signal.aborted) return;
      const result = await fetchMotivation(mode, signal);
      if (!signal.aborted) setData(result);
    });
    return () => controller.abort();
  }, [mode]);

  return (
    <div className="quote" role="status" aria-live="polite">
      {data ? <p>{data.message}</p> : '正在准备寄语…'}
      {data?.author && <small>— {data.author}</small>}
    </div>
  );
}
