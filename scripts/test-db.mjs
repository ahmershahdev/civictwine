import pg from 'pg'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
if (existsSync('.env')) process.loadEnvFile()
const url = new URL(process.env.DATABASE_URL)
if (process.env.DEMO !== '1' || !['127.0.0.1', 'localhost'].includes(url.hostname))
  throw Error('Use local demo services for tests')
const admin = new pg.Client({ connectionString: url.toString() })
const name = 'civic_test_' + randomUUID().replaceAll('-', '')
await admin.connect()
await admin.query('CREATE DATABASE ' + name)
url.pathname = '/' + name
process.env.DATABASE_URL = url.toString()
process.env.ORIGIN = 'http://localhost:4322'
function run(args) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (result.status !== 0) throw Error('Failed: ' + args.join(' '))
}
try {
  for (const file of ['migrate', 'seed']) run(['--import', 'tsx', 'server/' + file + '.ts'])
  const mode = process.argv[2]
  if (mode === 'e2e')
    run(['node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(3)])
  else run(['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)])
} finally {
  await admin.query('DROP DATABASE ' + name + ' WITH (FORCE)')
  await admin.end()
}
