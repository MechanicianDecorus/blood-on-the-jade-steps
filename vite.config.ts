import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// One config for the app (Vite) and the headless test runner (Vitest).
// Vitest runs in plain Node: core/data/pure-engine/pure-audio tests need no DOM.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  build: { target: 'es2022', sourcemap: true },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    reporters: ['default'],
  },
});
