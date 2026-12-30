import pg from 'pg'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
if (existsSync('.env')) process.loadEnvFile()
const url = new URL(process.env.DATABASE_URL)
if (process.env.DEMO !== '1' || !['127.0.0.1', 'localhost'].includes(url.hostname))
  throw Error('Use local demo services for tests')
process.env.ORIGIN = 'http://localhost:4322'
function run(args) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (result.status !== 0) throw Error('Failed: ' + args.join(' '))
}
async function isolated(args) {
  const admin = new pg.Client({ connectionString: url.toString() })
  const name = 'civic_test_' + randomUUID().replaceAll('-', '')
  await admin.connect()
  try {
    await admin.query('CREATE DATABASE ' + name)
    process.env.DATABASE_URL = new URL('/' + name, url).toString()
    for (const file of ['migrate', 'seed']) run(['--import', 'tsx', 'server/' + file + '.ts'])
    run(args)
  } finally {
    try {
      await admin.query('DROP DATABASE IF EXISTS ' + name + ' WITH (FORCE)')
    } finally {
      await admin.end()
    }
  }
}
if (process.argv[2] === 'e2e') {
  const args = process.argv.slice(3)
  const test = ['node_modules/@playwright/test/cli.js', 'test', ...args]
  // Each engine needs its own fixtures and Redis rate-limit namespace.
  if (args.some((arg) => arg === '--project' || arg.startsWith('--project='))) await isolated(test)
  else
    for (const browser of ['chromium', 'firefox', 'webkit']) {
      const suite = [...test, '--project=' + browser]
      const output = '--output=test-results/' + browser
      if (args.length) await isolated([...suite, output])
      else {
        // Multi-account reviews need a clean queue and independent IP and submission budgets.
        const membership = '(membership|states)\\.spec\\.ts'
        await isolated([...suite, '--grep-invert', '@isolated|' + membership, output + '/general'])
        await isolated([...suite, '--grep', '@isolated', output + '/review'])
        await isolated([...suite, '--grep', membership, output + '/membership'])
      }
    }
} else {
  if (!existsSync('dist/index.html')) run(['node_modules/vite/bin/vite.js', 'build'])
  await isolated(['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)])
}
