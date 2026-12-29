import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, writeFileSync } from 'node:fs'
if (!existsSync('.env')) {
  const key = () => randomBytes(32).toString('hex')
  const password = key()
  writeFileSync(
    '.env',
    [
      'ORIGIN=http://localhost:4310',
      'DEMO=1',
      'POSTGRES_PASSWORD=' + password,
      'DATABASE_URL=postgres://civic:' + password + '@127.0.0.1:5419/civic',
      'REDIS_URL=redis://127.0.0.1:6389',
      'AUDIT_SECRET=' + key(),
      'MFA_KEY=' + key(),
      'CLAM_HOST=127.0.0.1',
      '',
    ].join('\n'),
    { flag: 'wx', mode: 0o600 },
  )
} else {
  process.loadEnvFile()
  if (process.env.DEMO === '1' && !process.env.MFA_KEY)
    appendFileSync('.env', '\nMFA_KEY=' + randomBytes(32).toString('hex') + '\n')
}
