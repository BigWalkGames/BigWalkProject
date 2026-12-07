import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts, which throws without Supabase env vars. Tests fake Supabase.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    restoreMocks: true,
    unstubGlobals: true,
    // CSS imports are empty in tests by default; themes.test.ts reads index.css's color tokens.
    css: { include: [/src\/index\.css/] },
  },
})
