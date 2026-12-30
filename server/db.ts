import { existsSync } from 'node:fs'
import pg from 'pg'
import { Redis } from 'ioredis'
import { createHash, createHmac, randomBytes } from 'node:crypto'
if (existsSync('.env')) process.loadEnvFile()
function required(name: string) {
  const v = process.env[name]
  if (!v) throw Error('Missing ' + name)
  return v
}
export const origin = required('ORIGIN')
export const demo = process.env.DEMO === '1'
export const secure = origin.startsWith('https://')
if ((demo && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) || (!secure && !demo))
  throw Error('Use HTTPS, or run the isolated localhost demo')
const key = required('AUDIT_SECRET')
if (key.length < 32) throw Error('Short audit key')
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export const sign = (s: string) => createHmac('sha256', key).update(s).digest('hex')
export const token = () => randomBytes(32).toString('base64url')
export const pool = new pg.Pool({
  connectionString: required('DATABASE_URL'),
  max: 6,
  idleTimeoutMillis: 120000,
  connectionTimeoutMillis: 4000,
  statement_timeout: 5000,
  idle_in_transaction_session_timeout: 8000,
})
// Idle connections emit errors outside the request that borrowed them.
pool.on('error', () => console.error(JSON.stringify({ event: 'postgres-connection-lost' })))
export const prefix = 'civic:' + digest(required('DATABASE_URL')).slice(0, 16) + ':'
export const redis = new Redis(required('REDIS_URL'), {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  connectTimeout: 3000,
})
export function reportRedisError() {
  console.error(JSON.stringify({ event: 'redis-connection-lost' }))
}
redis.on('error', reportRedisError)
export type DB = pg.PoolClient
export async function transaction<T>(fn: (db: DB) => Promise<T>, read = false) {
  const db = await pool.connect()
  try {
    await db.query(read ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN')
    const result = await fn(db)
    await db.query('COMMIT')
    return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}
export class Failure extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message)
  }
}
export function check(
  value: unknown,
  status = 403,
  message = 'You don’t have permission for this action.',
): asserts value {
  if (!value) throw new Failure(status, message)
}
export async function audit(
  db: DB,
  actor: number,
  community: number | null,
  action: string,
  request: string,
  target?: number,
) {
  const seal = sign(JSON.stringify([actor, community, action, request, target ?? null]))
  await db.query(
    'INSERT INTO audit(actor,community,action,request,target,seal) VALUES($1,$2,$3,$4,$5,$6)',
    [actor, community, action, request, target, seal],
  )
}
