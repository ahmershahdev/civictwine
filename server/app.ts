import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import assets from '@fastify/static'
import compress from '@fastify/compress'
import rate from '@fastify/rate-limit'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'
import { auth } from './auth'
import { identify } from './session'
import { factors } from './factors'
import { account } from './account'
import {
  prefix,
  digest,
  check,
  Failure,
  origin,
  secure,
  token,
  pool,
  redis,
  reportRedisError,
  transaction,
} from './db'
import { authorize, board, home, feed, review, visiblePeople } from './read'
import { execute } from './community'
import { neighbor } from './activities'
import type { Message } from '../shared/model'
import { missingPage } from './missing'
import { Limited, limit } from './limits'
import { screen } from './media'
import { linkError, moderationError } from '../shared/content'
import { command, id } from '../shared/commands'

const groupParam = z.object({ group: z.coerce.number().pipe(id) })
export async function build({ scannerPort }: { scannerPort?: number } = {}) {
  const app = Fastify({
    genReqId: () => randomUUID(),
    requestTimeout: 15000,
    connectionTimeout: 20000,
    bodyLimit: 16384,
  })
  await app.register(cookie)
  await app.register(compress, { globalDecompression: false })
  await app.register(rate, { max: 360, timeWindow: 60000, redis, nameSpace: prefix + 'ip:' })
  app.addHook('onRequest', async (req, reply) => {
    reply.headers({
      'x-request-id': req.id,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'permissions-policy': 'camera=(), microphone=(), geolocation=(self)',
      'x-frame-options': 'DENY',
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex, nofollow',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
    })
    if (secure) reply.header('strict-transport-security', 'max-age=31536000')
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      check(!req.headers['content-encoding'], 415, 'Send uncompressed JSON.')
      const browser = req.headers.origin === origin
      check(
        (browser ||
          (!req.headers.origin &&
            req.headers['x-client'] === 'native' &&
            !req.cookies.civic &&
            !req.cookies['__Host-civic'])) &&
          req.headers['x-civic'] === '1' &&
          req.headers['content-type']?.split(';')[0].trim().toLowerCase() === 'application/json',
        403,
        'Unsupported request origin.',
      )
    }
  })
  app.setErrorHandler((e: Error & { code?: string; statusCode?: number }, req, reply) => {
    const status = e instanceof z.ZodError ? 400 : e.code === '23505' ? 409 : (e.statusCode ?? 500)
    if (status >= 500)
      console.error(JSON.stringify({ request: req.id, status, code: e.code ?? e.name }))
    if (e instanceof Limited) reply.header('Retry-After', e.seconds)
    reply.code(status).send({
      error:
        e instanceof z.ZodError && e.issues.some((issue) => issue.message === linkError)
          ? linkError
          : e instanceof z.ZodError && e.issues.some((issue) => issue.message === moderationError)
            ? moderationError
            : e instanceof Failure
              ? e.message
              : status === 400
                ? 'Check your entries and try again.'
                : status === 409
                  ? 'This record already exists.'
                  : status === 429
                    ? 'Too many requests. Try again later.'
                    : status === 413
                      ? 'Upload is too large.'
                      : 'Service unavailable. Try again.',
      request: req.id,
    })
  })
  app.get('/health', async () => {
    await pool.query('select 1')
    await redis.ping()
    return { ok: true }
  })
  auth(app)
  factors(app)
  account(app)
  app.get('/api/home', async (req) => {
    const u = await identify(req)
    return transaction((db) => home(db, u), true)
  })
  for (const [route, read] of [
    ['board', board],
    ['review', review],
  ] as const) {
    app.get('/api/:group/' + route, async (req) => {
      const u = await identify(req)
      const { group } = groupParam.parse(req.params)
      return transaction(async (db) => await read(db, u, group), true)
    })
  }
  app.get('/api/:group/feed', async (req) => {
    const u = await identify(req)
    const { group } = groupParam.parse(req.params)
    const { before } = z.strictObject({ before: z.coerce.number().pipe(id) }).parse(req.query)
    return transaction(async (db) => {
      await authorize(db, u, group)
      return feed(
        db,
        u,
        group,
        (await visiblePeople(db, u, group)).map((p) => p.id),
        before,
      )
    }, true)
  })
  app.get('/api/:group/messages', async (req) => {
    const u = await identify(req)
    const { group } = groupParam.parse(req.params)
    const { peer, before } = z
      .strictObject({
        peer: z.coerce.number().pipe(id),
        before: z.coerce.number().pipe(id).optional(),
      })
      .parse(req.query)
    return transaction(async (db) => {
      await authorize(db, u, group)
      await neighbor(db, group, u, peer)
      const messages = await db.query<Message>(
        `select id,sender,recipient,body,created,seen from messages
         where community=$1 and ((sender=$2 and recipient=$3) or (recipient=$2 and sender=$3))
           and ($4::int is null or id<$4)
         order by id desc limit 50`,
        [group, u, peer, before],
      )
      return messages.rows.reverse()
    }, true)
  })
  app.post('/api/:group/actions', { bodyLimit: 2850000 }, async (req) => {
    const u = await identify(req)
    const { group } = groupParam.parse(req.params)
    const action = command.parse(req.body)
    const op = z.uuid().parse(req.headers['idempotency-key'])
    const key = prefix + 'write:' + u + ':' + group + ':' + Math.floor(Date.now() / 60000)
    const count = await redis.incr(key)
    if (count === 1) await redis.expire(key, 120)
    check(count <= 60, 429, 'Please wait a minute before posting again.')
    let image: Buffer | undefined
    if (action.type === 'post' && action.image) {
      await transaction((db) => authorize(db, u, group), true)
      const existing = await pool.query(
        'select fingerprint from receipts where person=$1 and operation=$2',
        [u, op],
      )
      if (existing.rowCount) {
        check(
          existing.rows[0].fingerprint === digest(JSON.stringify([group, action])),
          409,
          'This operation has already been used.',
        )
        return { replayed: true }
      }
      await limit(u, 'upload')
      image = await screen(action.image, scannerPort)
    }
    const result = await execute(u, group, action, op, req.id, image)
    await redis
      .publish(prefix + 'updates', String(group))
      .catch(() => console.error('Live update unavailable'))
    return result
  })
  app.get('/api/:group/image/:post', async (req, reply) => {
    const u = await identify(req)
    const { group, post } = groupParam
      .extend({ post: z.coerce.number().pipe(id) })
      .parse(req.params)
    const content = await transaction(async (db) => {
      await authorize(db, u, group)
      const ids = (await visiblePeople(db, u, group)).map((p) => p.id)
      return (
        await db.query(
          'select content from images join posts on id=post where community=$1 and post=$2 and not removed and author=any($3)',
          [group, post, ids],
        )
      ).rows[0]?.content
    }, true)
    check(content, 404, 'Image unavailable.')
    return reply
      .header('content-disposition', 'inline; filename="photo.webp"')
      .header('cross-origin-resource-policy', 'same-origin')
      .type('image/webp')
      .send(content)
  })
  const clients = new Map<number, Set<import('node:http').ServerResponse>>()
  const sub = redis.duplicate()
  sub.on('error', reportRedisError)
  await sub.subscribe(prefix + 'updates')
  sub.on('message', (_, channel) => {
    for (const c of clients.get(Number(channel)) ?? []) c.write('data: refresh\n\n')
  })
  app.get('/api/:group/updates', async (req, reply) => {
    const u = await identify(req)
    const { group } = groupParam.parse(req.params)
    await transaction((db) => authorize(db, u, group), true)
    const set = clients.get(group) ?? new Set()
    check(set.size < 100, 503, 'Live updates unavailable.')
    reply.hijack()
    const res = reply.raw
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'private, no-store',
      'x-accel-buffering': 'no',
    })
    res.write(': ready\n\n')
    set.add(res)
    clients.set(group, set)
    const end = setTimeout(() => res.end(), 55000)
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 10000)
    res.on('close', () => {
      clearTimeout(end)
      clearInterval(heartbeat)
      set.delete(res)
      if (!set.size) clients.delete(group)
    })
  })
  app.addHook('onClose', async () => {
    sub.disconnect()
  })
  if (existsSync('dist/index.html')) {
    const html = readFileSync('dist/index.html', 'utf8')
    const notFound = missingPage(html)
    function render(reply: import('fastify').FastifyReply, page: string) {
      const nonce = token()
      reply.header(
        'content-security-policy',
        `default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; script-src 'nonce-${nonce}'; img-src 'self' data: blob:`,
      )
      return reply
        .type('text/html; charset=utf-8')
        .send(page.replaceAll('<script ', '<script nonce="' + nonce + '" '))
    }
    app.get('/', async (_, reply) => render(reply, html))
    app.setNotFoundHandler((req, reply) => {
      reply.code(404)
      const path = req.url.split('?')[0]
      if (
        (req.method === 'GET' || req.method === 'HEAD') &&
        !/^\/(api|assets)(\/|$)/.test(path) &&
        req.headers.accept?.includes('text/html')
      ) {
        return render(reply, notFound)
      }
      return reply.send({ error: 'Not found.', request: req.id })
    })
    await app.register(assets, {
      root: resolve('dist'),
      index: false,
      serve: true,
      allowedPath: (path) => !path.endsWith('.html'),
      setHeaders(res, path) {
        if (path.includes('assets'))
          res.header('cache-control', 'public,max-age=31536000,immutable')
      },
    })
  }
  return app
}
