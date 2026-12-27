import { defineConfig } from 'vitest/config';

// Vite handles react-jsx directly. Avoid inline React Refresh scripts under CSP.
export default defineConfig({
  server: { port: 3000, host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['*.tsx', 'types.ts', 'components/**/*.tsx', 'services/**/*.ts'],
      thresholds: { statements: 90, lines: 90, branches: 85 },
    },
  },
});
