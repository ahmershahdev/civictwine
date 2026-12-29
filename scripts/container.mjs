import { execFileSync } from 'node:child_process'

// Each setup process closes its own database pool before the server starts.
const setup = process.env.DEMO === '1' ? ['migrate', 'seed'] : ['migrate']
for (const task of setup) {
  execFileSync(process.execPath, ['--import', 'tsx', 'server/' + task + '.ts'], {
    stdio: 'inherit',
  })
}
await import('../server/start.ts')
