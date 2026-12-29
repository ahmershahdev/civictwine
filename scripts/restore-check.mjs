import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
const name = 'restore_' + randomBytes(6).toString('hex')
const exec = (...args) =>
  execFileSync('docker', ['compose', 'exec', '-T', 'db', ...args], { encoding: 'utf8' })
const query =
  'select (select count(*) from people),(select count(*) from members),(select count(*) from posts),(select count(*) from rsvps),(select count(*) from audit)'
const counts = (db) => exec('psql', '-U', 'civic', '-d', db, '-tA', '-c', query).trim()
exec('createdb', '-U', 'civic', name)
try {
  const before = counts('civic')
  exec(
    'sh',
    '-ec',
    'pg_dump -U civic -Fc civic | pg_restore --exit-on-error -U civic -d "$1"',
    'restore',
    name,
  )
  if (counts(name) !== before) throw Error('Record counts differ. Rerun without concurrent writes.')
  console.log('Restored counts match (people, memberships, posts, RSVPs, audit)', before)
} finally {
  exec('dropdb', '-U', 'civic', name)
}
