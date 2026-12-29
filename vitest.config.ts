import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: [
        'server/**/*.ts',
        'shared/**/*.ts',
        'web/**/*.tsx',
        'mobile/App.tsx',
        'mobile/src/**/*.ts',
      ],
      exclude: ['mobile/node_modules/**', 'mobile/**/*.test.tsx'],
      reporter: ['text', 'json-summary', 'json', 'html'],
    },
  },
})
