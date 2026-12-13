import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api/presence': 'http://127.0.0.1:8787' } },
  test: { include: ['src/**/*.test.{ts,tsx}'], env: { TZ: 'America/New_York' } },
});
