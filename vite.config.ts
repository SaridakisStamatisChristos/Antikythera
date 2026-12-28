import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative addresses, so the site works under any GitHub Pages path.
  base: './',
  build: { target: 'es2023', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'] },
});
