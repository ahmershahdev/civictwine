import { randomUUID } from 'node:crypto'
import { readdir } from 'node:fs/promises'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { build } from '../server/app'
import { limit, Limited } from '../server/limits'
import { pool, prefix, redis } from '../server/db'

let app: Awaited<ReturnType<typeof build>>
const headers = { 'x-client': 'native', 'x-civic': '1', 'content-type': 'application/json' }
beforeAll(async () => {
  app = await build()
  app.get('/failure/:kind', async (req) => {
    const { kind } = req.params as { kind: string }
    const error = new Error('private details')
    if (kind === 'unique') throw Object.assign(error, { code: '23505' })
    if (kind === 'quota') throw Object.assign(error, { statusCode: 429 })
    if (kind === 'database') throw Object.assign(error, { code: 'ECONNRESET' })
    throw error
  })
})
afterAll(async () => {
  await app.close()
  redis.disconnect()
  await pool.end()
})

test('native sign-in issues a bearer token and rejects ambient credentials', async () => {
  const config = (await app.inject('/api/config')).json()
  expect(config.demo).toBe(true)
  expect(config.profiles[0]).toMatchObject({ id: 1 })
  const login = (cookie: string) =>
    app.inject({
      method: 'POST',
      url: '/api/demo',
      headers: { ...headers, cookie },
      payload: { id: 1 },
    })
  for (const cookie of ['civic=old', '__Host-civic=old'])
    expect((await login(cookie)).statusCode).toBe(403)
  const session = await login('')
  expect(session.statusCode).toBe(200)
  expect(session.headers['set-cookie']).toBeUndefined()
  const authorization = 'Bearer ' + session.json().token
  const home = await app.inject({ url: '/api/home', headers: { authorization } })
  expect(home.json().me.id).toBe(1)
  const logout = await app.inject({
    method: 'POST',
    url: '/api/logout',
    headers: { ...headers, authorization },
    payload: {},
  })
  expect(logout.statusCode).toBe(200)
  expect((await app.inject({ url: '/api/home', headers: { authorization } })).statusCode).toBe(401)
})

test('client errors and service failures are redacted and correlated', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    for (const [kind, status] of [
      ['unique', 409],
      ['quota', 429],
      ['database', 500],
      ['internal', 500],
    ] as const) {
      const r = await app.inject('/failure/' + kind)
      expect(r.statusCode).toBe(status)
      expect(r.json().request).toEqual(r.headers['x-request-id'])
      expect(r.body).not.toContain('private details')
    }
    expect(log.mock.calls.map(([v]) => JSON.parse(v).code)).toEqual(['ECONNRESET', 'Error'])
    expect(JSON.stringify(log.mock.calls)).not.toContain('private details')
    const large = await app.inject({
      method: 'POST',
      url: '/api/demo',
      headers,
      payload: { text: 'x'.repeat(17000) },
    })
    expect(large.statusCode).toBe(413)
    expect(large.json().error).toBe('Upload is too large.')
  } finally {
    log.mockRestore()
  }
})

test('document requests get private HTML and only fingerprinted assets get immutable caching', async () => {
  const html = { accept: 'text/html' }
  const page = await app.inject({ url: '/', headers: html })
  const missing = await app.inject({ url: '/missing?q=1', headers: html })
  expect(page.statusCode).toBe(200)
  expect(missing.statusCode).toBe(404)
  expect(missing.body).toContain('Page not found')
  expect(missing.headers['content-security-policy']).not.toEqual(
    page.headers['content-security-policy'],
  )
  expect(missing.headers['cache-control']).toContain('no-store')
  expect((await app.inject({ url: '/missing', method: 'HEAD', headers: html })).body).toBe('')
  for (const url of ['/api/missing', '/assets/missing']) {
    expect((await app.inject({ url, headers: html })).json().error).toBe('Not found.')
  }
  expect((await app.inject('/missing')).json().error).toBe('Not found.')
  expect(
    (await app.inject({ url: '/missing', method: 'POST', headers, payload: {} })).statusCode,
  ).toBe(404)
  const file = (await readdir('dist/assets')).find((f) => f.endsWith('.js'))
  const asset = await app.inject('/assets/' + file)
  expect(asset.statusCode).toBe(200)
  expect(asset.headers['cache-control']).toContain('immutable')
  expect((await app.inject('/mark.svg')).headers['cache-control']).not.toContain('immutable')
})

test('live subscriptions share a group and reconnect after the final subscriber disconnects', async () => {
  const base = await app.listen({ host: '127.0.0.1', port: 0 })
  const token = (
    await app.inject({ method: 'POST', url: '/api/demo', headers, payload: { id: 3 } })
  ).json().token
  async function subscribe() {
    const response = await fetch(base + '/api/1/updates', {
      headers: { authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(8000),
    })
    expect(response.status).toBe(200)
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
    expect((await reader.read()).value).toContain(': ready')
    return reader
  }
  const a = await subscribe()
  const b = await subscribe()
  try {
    await redis.publish(prefix + 'updates', '1')
    for (const reader of [a, b]) expect((await reader.read()).value).toContain('data: refresh')
    await a.cancel()
    await redis.publish(prefix + 'updates', '1')
    expect((await b.read()).value).toContain('data: refresh')
  } finally {
    await Promise.allSettled([a.cancel(), b.cancel()])
  }
  await (await subscribe()).cancel()
})

test('repeated punctuation is limited without affecting another member', async () => {
  await limit(95001, 'message', '!!!')
  await expect(limit(95001, 'message', '!!!')).rejects.toBeInstanceOf(Limited)
  await expect(limit(95002, 'message', '!!!')).resolves.toBeUndefined()
  expect(new Limited('Wait', 1).message).toContain('1 second.')
})

test('an unknown sign-in has no local verification code', async () => {
  const r = await app.inject({
    url: '/api/challenge',
    method: 'POST',
    headers,
    payload: { mode: 'login', email: randomUUID() + '@example.org', password: randomUUID() },
  })
  expect(r.statusCode).toBe(200)
  expect(r.json().localCode).toBeUndefined()
})
