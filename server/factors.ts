import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { Secret, TOTP } from 'otpauth'
import { verify } from '@node-rs/argon2'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { audit, check, digest, redis, prefix, transaction, type DB } from './db'
import { identify, session } from './session'

const failure = 'Enter a fresh authenticator code or an unused recovery code.'
function key() {
  const secret = process.env.MFA_KEY
  check(secret && /^[a-f\d]{64}$/i.test(secret), 503, 'Authenticator setup unavailable.')
  return Buffer.from(secret, 'hex')
}
function seal(user: number, secret: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  cipher.setAAD(Buffer.from(String(user)))
  const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64')
}
function step(user: number, data: string, passcode: string) {
  const bytes = Buffer.from(data, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', key(), bytes.subarray(0, 12))
  decipher.setAAD(Buffer.from(String(user)))
  decipher.setAuthTag(bytes.subarray(12, 28))
  const secret = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString()
  const now = Date.now()
  const delta = new TOTP({ secret, period: 30, digits: 6 }).validate({
    token: passcode,
    timestamp: now,
    window: 1,
  })
  check(delta !== null, 400, failure)
  return Math.floor(now / 30000) + delta
}
type Factor = { authenticator: string | null; last_step: string | null; recovery: string[] }
export async function confirmFactor(db: DB, user: number, account: Factor, code?: string) {
  if (!account.authenticator) return
  check(code, 400, failure)
  if (/^[a-f\d]{24}$/i.test(code)) {
    const hash = digest(code.toLowerCase())
    check(account.recovery.includes(hash), 400, failure)
    await db.query('update people set recovery=array_remove(recovery,$2) where id=$1', [user, hash])
    return
  }
  const current = step(user, account.authenticator, code)
  check(current > Number(account.last_step), 400, failure)
  await db.query('update people set last_step=$2 where id=$1', [user, current])
}
const policy = { config: { rateLimit: { max: 8, timeWindow: 60000 } } }
export function factors(app: FastifyInstance) {
  app.post('/api/authenticator', policy, async (req) => {
    const u = await identify(req)
    const sid = session(req)
    const pending = prefix + 'setup:' + sid
    const input = z
      .discriminatedUnion('action', [
        z.strictObject({ action: z.literal('prepare'), password: z.string().min(1).max(128) }),
        z.strictObject({ action: z.literal('enable'), code: z.string().regex(/^\d{6}$/) }),
        z.strictObject({
          action: z.literal('disable'),
          password: z.string().min(1).max(128),
          code: z.string().trim().max(24),
        }),
      ])
      .parse(req.body)
    return transaction(async (db) => {
      const account = (
        await db.query(
          'select password,authenticator,last_step,recovery from people where id=$1 and not deleted and not fixture for update',
          [u],
        )
      ).rows[0]
      check(
        account &&
          (
            await db.query('select 1 from sessions where hash=$1 and person=$2 and expires>now()', [
              sid,
              u,
            ])
          ).rowCount,
      )
      if (input.action !== 'enable')
        check(await verify(account.password, input.password), 400, 'Check your password.')
      if (input.action === 'prepare') {
        check(!account.authenticator, 409, 'Authenticator already enabled.')
        const secret = new Secret({ size: 20 }).base32
        await redis.set(pending, seal(u, secret), 'EX', 300)
        return { secret }
      }
      let codes: string[] = []
      if (input.action === 'enable') {
        const encrypted = await redis.get(pending)
        check(encrypted && !account.authenticator, 400, 'Start setup again.')
        const counter = step(u, encrypted, input.code)
        codes = Array.from({ length: 8 }, () => randomBytes(12).toString('hex'))
        await db.query('update people set authenticator=$1,last_step=$2,recovery=$3 where id=$4', [
          encrypted,
          counter,
          codes.map(digest),
          u,
        ])
      } else {
        check(account.authenticator)
        await confirmFactor(db, u, account, input.code)
        await db.query(
          "update people set authenticator=null,last_step=null,recovery='{}' where id=$1",
          [u],
        )
      }
      await redis.del(pending)
      await db.query('delete from sessions where person=$1 and hash<>$2', [u, sid])
      await audit(db, u, null, 'authenticator-' + input.action, req.id)
      return { codes }
    })
  })
}
