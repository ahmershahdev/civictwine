import { test as base, expect } from '@playwright/test'
import { writeFileSync } from 'node:fs'
export { expect }
export const test = base.extend({
  page: async ({ page }, use, info) => {
    await use(page)
    if (process.env.WEB_COVERAGE === '1') {
      const coverage = await page.evaluate(
        () => (globalThis as typeof globalThis & { __coverage__?: unknown }).__coverage__,
      )
      expect(coverage).toBeDefined()
      writeFileSync(info.outputPath('coverage-final.json'), JSON.stringify(coverage))
    }
  },
})
