import { defineConfig, type Plugin } from 'vite'
import { createInstrumenter } from 'istanbul-lib-instrument'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
function browserCoverage(): Plugin {
  return {
    name: 'civictwine-coverage',
    enforce: 'post',
    transform(code, id) {
      if (!id.includes('/web/') || !id.endsWith('.tsx')) return
      const instrument = createInstrumenter({
        esModules: true,
        compact: false,
        produceSourceMap: true,
        autoWrap: false,
        coverageGlobalScope: 'globalThis',
        coverageGlobalScopeFunc: false,
      })
      return { code: instrument.instrumentSync(code, id), map: null }
    },
  }
}
export default defineConfig({
  plugins: [react(), tailwind(), process.env.WEB_COVERAGE === '1' && browserCoverage()],
})
