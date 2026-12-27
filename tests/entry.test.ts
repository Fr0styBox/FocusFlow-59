import { act, screen } from '@testing-library/react';
import ReactDOM from 'react-dom/client';
import { expect, it, vi } from 'vitest';

it('mounts the actual application entry point without contacting a server', async () => {
  const container = document.createElement('div');
  container.id = 'root';
  document.body.appendChild(container);
  const create = vi.spyOn(ReactDOM, 'createRoot');
  try {
    await act(async () => { await import('../index'); });
    expect(screen.getByRole('timer')).toHaveTextContent('50:00');
    expect(screen.getByRole('status').querySelector('p')).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    act(() => create.mock.results[0]?.value.unmount());
    container.remove();
  }
});
