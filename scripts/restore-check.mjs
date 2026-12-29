import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
const docker =
  process.env.DOCKER_CLI ??
  [
    '/usr/bin/docker',
    '/usr/local/bin/docker',
    '/opt/homebrew/bin/docker',
    join(process.env.ProgramFiles ?? '', 'Docker/Docker/resources/bin/docker.exe'),
    join(process.env.LOCALAPPDATA ?? '', 'Programs/DockerDesktop/resources/bin/docker.exe'),
  ].find((path) => isAbsolute(path) && existsSync(path))
if (!docker || !isAbsolute(docker)) throw Error('Set DOCKER_CLI to the absolute path of Docker.')
const name = 'restore_' + randomBytes(6).toString('hex')
const exec = (...args) =>
  execFileSync(docker, ['compose', 'exec', '-T', 'db', ...args], { encoding: 'utf8' })
const query =
  'select (select count(*) from people),(select count(*) from members),(select count(*) from posts),(select count(*) from rsvps),(select count(*) from audit),(select count(*) from held_submissions)'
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
  console.log(
    'Restored counts match (people, memberships, posts, RSVPs, audit, held submissions)',
    before,
  )
} finally {
  exec('dropdb', '-U', 'civic', name)
}
