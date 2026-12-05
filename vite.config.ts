import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths: the app has no routes with sub-paths (only ?modul=…), so the build
  // works at any address, e.g. https://fermate.org/ (custom domain on GitHub Pages).
  base: './',
  test: {
    include: ['src/**/*.test.ts'],
  },
});
