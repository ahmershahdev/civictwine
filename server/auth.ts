import { randomInt, timingSafeEqual } from 'node:crypto'
import { hash, verify } from '@node-rs/argon2'
import { createTransport } from 'nodemailer'
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { confirmFactor } from './factors'
import { cookie, name, session } from './session'
import { line, id } from '../shared/commands'
import {
  prefix,
  check,
  demo,
  digest,
  pool,
  redis,
  type DB,
  sign,
  token,
  transaction,
  audit,
} from './db'

const options = { memoryCost: 19456, timeCost: 2, parallelism: 1 }
const fake = hash(token(), options)
async function grant(
  authorize: (db: DB) => Promise<number>,
  req: FastifyRequest,
  reply: FastifyReply,
) {
  const raw = token()
  await transaction(async (db) => {
    const user = await authorize(db)
    await db.query('delete from sessions where hash=$1', [session(req)])
    await db.query(
      "insert into sessions(hash,person,expires) values($1,$2,now()+interval '7 days')",
      [digest(raw), user],
    )
    await audit(db, user, null, 'login', req.id)
  })
  if (req.headers['x-client'] === 'native' && !req.headers.origin) return { token: raw }
  reply.setCookie(name, raw, { ...cookie, maxAge: 604800 })
  return { ok: true }
}
const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(1).max(128),
  name: line(60).optional(),
  mode: z.enum(['register', 'login', 'reset']),
})
const disposable = new Set([
  'mailinator.com',
  '10minutemail.com',
  'yopmail.com',
  'guerrillamail.com',
  'tempmail.com',
  ...(process.env.BLOCKED_DOMAINS ?? '')
    .toLowerCase()
    .split(',')
    .map((domain) => domain.trim())
    .filter(Boolean),
])
export function auth(app: FastifyInstance) {
  const blocked = new Set(
    (process.env.BLOCKED_PASSWORD_DIGESTS ?? '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  )
  for (const entry of blocked) {
    if (!/^[a-f0-9]{64}$/.test(entry)) throw Error('Invalid blocked password list')
  }
  app.get('/api/config', async () => ({
    demo,
    profiles: demo
      ? (
          await pool.query(
            'select id,name from people where fixture and not deleted order by id limit 12',
          )
        ).rows
      : [],
  }))
  if (demo)
    app.post('/api/demo', async (req, reply) => {
      const person = z.strictObject({ id }).parse(req.body)
      return grant(
        async (db) => {
          check(
            (
              await db.query(
                'select id from people where id=$1 and fixture and not deleted for update',
                [person.id],
              )
            ).rowCount,
          )
          return person.id
        },
        req,
        reply,
      )
    })
  app.post(
    '/api/challenge',
    { config: { rateLimit: { max: 12, timeWindow: 60000 } } },
    async (req) => {
      const { email, password, mode, name } = credentials.parse(req.body)
      const domain = email.split('@')[1]
      if (mode !== 'login') {
        check(
          password.length >= 15 &&
            new Set(password).size > 5 &&
            !blocked.has(digest(password)) &&
            !/password|123456789|qwerty|letmein/i.test(password),
          400,
          'Use at least 15 characters and avoid common passwords.',
        )
        check(
          !domain.split('.').some((_, i) => disposable.has(domain.split('.').slice(i).join('.'))) &&
            !['gmial.com', 'gamil.com', 'hotmial.com'].includes(domain),
          400,
          'Check the spelling or use a permanent email address.',
        )
      }
      check(mode !== 'register' || name, 400, 'Enter your name.')
      const rate = prefix + 'email:' + sign(email)
      const count = await redis.incr(rate)
      if (count === 1) await redis.expire(rate, 600)
      check(count <= 6, 429, 'Please wait before requesting another code.')
      const user = (
        await pool.query('select id,password from people where email=$1 and not fixture', [email])
      ).rows[0]
      const valid =
        mode === 'login'
          ? await verify(user?.password ?? (await fake), password)
          : mode === 'register'
            ? !user
            : !!user
      const challenge = token()
      const passwordHash = mode === 'login' ? undefined : await hash(password, options)
      if (valid) {
        const code = randomInt(10000000, 100000000).toString()
        await redis.set(
          prefix + 'auth:' + challenge,
          JSON.stringify({
            email,
            mode,
            name,
            passwordHash,
            proof: sign(challenge + code),
            user: user?.id,
            version: user ? digest(user.password) : undefined,
          }),
          'EX',
          600,
        )
        if (demo) return { challenge, localCode: code }
        check(process.env.SMTP_URL && process.env.MAIL_FROM, 503, 'Email unavailable.')
        const smtp = new URL(process.env.SMTP_URL)
        check(
          ['smtp:', 'smtps:'].includes(smtp.protocol) && smtp.hostname,
          503,
          'Email unavailable.',
        )
        const secure = smtp.protocol === 'smtps:' || smtp.port === '465'
        await createTransport({
          host: smtp.hostname,
          port: Number(smtp.port) || (secure ? 465 : 587),
          secure,
          requireTLS: true,
          tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
          auth: smtp.username
            ? { user: decodeURIComponent(smtp.username), pass: decodeURIComponent(smtp.password) }
            : undefined,
          connectionTimeout: 5000,
          greetingTimeout: 5000,
          socketTimeout: 10000,
        }).sendMail({
          to: email,
          from: process.env.MAIL_FROM,
          subject: 'Civictwine verification',
          text: 'Your single-use ' + mode + ' code is ' + code + '. It expires in ten minutes.',
        })
      }
      return { challenge }
    },
  )
  app.post(
    '/api/verify',
    { config: { rateLimit: { max: 15, timeWindow: 60000 } } },
    async (req, reply) => {
      const { challenge, code, factor } = z
        .strictObject({
          challenge: z.string().length(43),
          factor: z.string().trim().max(24).optional(),
          code: z.string().regex(/^\d{8}$/),
        })
        .parse(req.body)
      const raw = await redis.getdel(prefix + 'auth:' + challenge)
      const error = 'Code expired or incorrect. Request a new code.'
      check(raw, 400, error)
      const data = JSON.parse(raw)
      check(
        timingSafeEqual(Buffer.from(data.proof), Buffer.from(sign(challenge + code))),
        400,
        error,
      )
      return grant(
        async (db) => {
          if (data.mode === 'register')
            return (
              await db.query(
                'insert into people(name,email,password) values($1,$2,$3) returning id',
                [data.name, data.email, data.passwordHash],
              )
            ).rows[0].id
          const account = (
            await db.query(
              'select password,authenticator,last_step,recovery from people where email=$1 and id=$2 for update',
              [data.email, data.user],
            )
          ).rows[0]
          check(account && digest(account.password) === data.version, 400, error)
          await confirmFactor(db, data.user, account, factor)
          if (data.mode === 'reset') {
            await db.query('update people set password=$1 where id=$2', [
              data.passwordHash,
              data.user,
            ])
            await db.query('delete from sessions where person=$1', [data.user])
          }
          return data.user
        },
        req,
        reply,
      )
    },
  )
  app.post('/api/logout', async (req, reply) => {
    await pool.query('delete from sessions where hash=$1', [session(req)])
    reply.clearCookie(name, cookie)
    return { ok: true }
  })
}
