import { spawnSync } from 'node:child_process'
function run(args, cwd = '.', env = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  })
  if (result.status !== 0) throw Error('Failed: ' + args.join(' '))
}
run(['scripts/test-db.mjs', '--coverage'])
run(
  [
    'node_modules/jest/bin/jest.js',
    '--runInBand',
    '--coverage',
    '--collectCoverageFrom=App.tsx',
    '--collectCoverageFrom=src/client.ts',
  ],
  'mobile',
)
try {
  run(['node_modules/vite/bin/vite.js', 'build'], '.', { WEB_COVERAGE: '1' })
  run(['scripts/test-db.mjs', 'e2e'], '.', { WEB_COVERAGE: '1' })
} finally {
  run(['node_modules/vite/bin/vite.js', 'build'])
}
await import('./evidence.mjs')
