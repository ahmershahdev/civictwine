import { randomUUID } from 'node:crypto'
import { beforeAll, afterAll, expect, test } from 'vitest'
import { pool, redis, origin, check } from '../server/db'
import { build } from '../server/app'
import { dispatch } from '../server/worker'
import type { Board, Home, Review } from '../shared/model'
import type { Command } from '../shared/commands'
let app: Awaited<ReturnType<typeof build>>
const sessions: string[] = []
const headers = { origin, 'x-civic': '1', 'content-type': 'application/json' }
async function call(
  user: number,
  path: string,
  payload?: object,
  status = 200,
  operation = randomUUID(),
) {
  const r = await app.inject({
    method: payload ? 'POST' : 'GET',
    url: '/api/' + path,
    headers: { ...headers, cookie: sessions[user] ?? '', 'idempotency-key': operation },
    payload,
  })
  expect(r.statusCode, r.statusCode === status ? '' : r.body.slice(0, 200)).toBe(status)
  return r
}
const act = (u: number, a: Command, status = 200, g = 1, op?: ReturnType<typeof randomUUID>) =>
  call(u, g + '/actions', a, status, op)
const board = async (u: number) => (await call(u, '1/board')).json<Board>()
beforeAll(async () => {
  check(
    new URL(process.env.DATABASE_URL!).pathname.startsWith('/civic_test_'),
    403,
    'Use npm test with the disposable database.',
  )
  app = await build()
  for (let i = 1; i <= 12; i++)
    sessions[i] = (await call(0, 'demo', { id: i })).headers['set-cookie']!.toString().split(';')[0]
})
afterAll(async () => {
  await app?.close()
  redis.disconnect()
  await pool.end()
})
test('authentication, CSRF, privacy, verification replay, session revocation', async () => {
  await call(0, 'home', undefined, 401)
  const basic = await app.inject({ method: 'POST', url: '/api/demo', payload: { id: 1 } })
  expect(basic.statusCode).toBe(403)
  const email = randomUUID() + '@example.org'
  await call(0, 'challenge', { mode: 'register', name: 'Test', email, password: 'short' }, 400)
  const password = randomUUID()
  const challenge = (
    await call(0, 'challenge', { mode: 'register', name: 'Test', email, password })
  ).json()
  const input = { challenge: challenge.challenge, code: challenge.localCode }
  const logged = await call(0, 'verify', input)
  sessions[13] = logged.headers['set-cookie']!.toString().split(';')[0]
  expect(sessions[13]).toMatch(/^civic=/)
  await call(0, 'verify', input, 400)
  const home = (await call(13, 'home')).json<Home>()
  expect(home.groups.some((g) => g.private)).toBe(false)
  await call(13, '1/board', undefined, 403)
  await act(13, { type: 'join' })
  await call(13, '1/board', undefined, 403)
  await act(3, { type: 'approve', id: home.me.id })
  expect((await board(13)).people[0]).not.toHaveProperty('email')
  await call(13, 'profile', { name: 'Test', region: 'West', visible: false })
  expect((await board(1)).people.find((p) => p.id === home.me.id)?.region).toBe('')
  const invite = (await act(3, { type: 'invite' }, 200, 6)).json()
  await call(13, 'redeem', invite)
  await call(1, 'redeem', invite, 400)
  await call(13, '6/board')
  await call(13, 'delete', { confirm: 'DELETE' })
  await call(13, 'home', undefined, 401)
  await call(3, 'delete', { confirm: 'DELETE' }, 409)
})
test('cross-community access and reporting boundaries', async () => {
  await act(1, { type: 'role', id: 2, role: 'manager' }, 403)
  await act(1, { type: 'ban', id: 2, reason: 'test', days: 1 }, 403)
  await act(1, { type: 'approve', id: 5 }, 403)
  await call(1, '1/review', undefined, 403)
  await call(1, '6/board', undefined, 403)
  const post = (await board(1)).posts[0]
  await act(1, { type: 'reply', id: post.id, body: 'Hi' }, 404, 2)
  await act(1, { type: 'remove', id: post.id }, 403)
  await act(1, { type: 'report', id: post.id, kind: 'post', reason: 'Spam' })
  const review = (await call(5, '1/review')).json<Review>()
  expect(review.reports[0].content).toBe(post.body)
  await act(5, { type: 'resolve', id: review.reports[0].id, remove: true })
  expect((await board(1)).posts.some((p) => p.id === post.id)).toBe(false)
  await act(5, { type: 'ban', id: 9, days: 0, reason: 'Spam' }, 403)
  await act(3, { type: 'ban', id: 9, days: 1, reason: 'Spam' })
  await call(9, '1/board', undefined, 403)
  await act(9, { type: 'appeal', reason: 'Review please' })
  await act(3, { type: 'restore', id: 9 })
  await board(9)
})
test('idempotent posting and stable pagination while new posts arrive', async () => {
  const op = randomUUID()
  const post = {
    type: 'post',
    category: 'General',
    body: 'Test post <script> & local text',
  } as const
  await Promise.all([act(1, post, 200, 1, op), act(1, post, 200, 1, op)])
  await act(1, { ...post, body: 'different' }, 409, 1, op)
  const snapshot = await board(1)
  expect(snapshot.posts.filter((p) => p.body === post.body)).toHaveLength(1)
  const id = snapshot.posts[0].id
  await act(2, { type: 'react', id, kind: 'like', active: true })
  await act(2, { type: 'react', id, kind: 'save', active: true })
  await act(2, { type: 'reply', id, body: 'Hello' })
  expect((await board(2)).posts[0]).toMatchObject({
    likes: 1,
    saved: true,
    replies: [{ body: 'Hello' }],
  })
  await act(1, { ...post, body: 'Later' })
  expect((await call(1, '1/feed?before=' + id)).json().map((p: { id: number }) => p.id)).toEqual(
    snapshot.posts.slice(1).map((p) => p.id),
  )
  await act(1, { ...post, image: 'data:text/html;base64,AAAA' }, 400)
})
test('chat is scoped, unread state and blocks work both ways', async () => {
  await act(1, { type: 'message', id: 2, body: '☀️ Hi!' })
  const message = (await board(2)).messages.at(-1)!
  expect(message.seen).toBe(false)
  expect((await board(5)).messages).toHaveLength(0)
  await act(5, { type: 'report', kind: 'message', id: message.id, reason: 'report' }, 403)
  await act(2, { type: 'read', id: 1 })
  expect((await board(1)).messages.at(-1)?.seen).toBe(true)
  await act(2, { type: 'relationship', kind: 'block', id: 1 })
  await act(1, { type: 'message', id: 2, body: 'Hi' }, 403)
  expect((await board(1)).people.some((p) => p.id === 2)).toBe(false)
  await act(2, { type: 'relationship', kind: 'clear', id: 1 })
  await dispatch()
})
test('rules, roles, permission changes, moderation, and profile exports', async () => {
  const result = await call(4, 'groups', {
    name: 'Walkers',
    rules: 'Be kind',
    region: 'West',
    private: false,
  })
  const g = result.json().id
  await act(4, { type: 'rules', body: 'Stay together' }, 200, g)
  await act(7, { type: 'join' }, 200, g)
  await act(4, { type: 'reject', id: 7 }, 200, g)
  await act(7, { type: 'join' }, 200, g)
  await act(4, { type: 'approve', id: 7 }, 200, g)
  await act(4, { type: 'role', id: 7, role: 'organizer' }, 200, g)
  expect((await call(7, g + '/board')).json<Board>().people.find((p) => p.id === 7)?.role).toBe(
    'organizer',
  )
  const post = (await board(1)).posts[0]
  await act(5, { type: 'remove', id: post.id })
  await act(1, { type: 'seen' })
  await call(1, 'device', { push: null })
  const profile = (await call(1, 'export')).json()
  expect(profile.profile[0].email).toContain('@example.invalid')
  expect(profile.profile[0]).not.toHaveProperty('password')
  await call(1, 'image/123', undefined, 404)
  await call(1, '1/image/123', undefined, 404)
  await act(
    1,
    {
      type: 'event',
      title: 'Denied',
      capacity: 1,
      place: 'Park',
      starts: new Date().toISOString(),
      weeks: 1,
    },
    403,
  )
  await act(
    2,
    {
      type: 'event',
      title: 'Past',
      capacity: 1,
      place: 'Park',
      starts: '2020-01-01T00:00:00.000Z',
      weeks: 1,
    },
    400,
  )
})
test('password verification, reset, sign-out and invalidated sessions', async () => {
  const email = randomUUID() + '@example.org'
  const password = randomUUID()
  async function login(mode: string, pw: string) {
    const res = (await call(0, 'challenge', { name: 'Test', mode, password: pw, email })).json()
    const auth = await call(0, 'verify', { challenge: res.challenge, code: res.localCode })
    return auth.headers['set-cookie']!.toString().split(';')[0]
  }
  sessions[14] = await login('register', password)
  sessions[15] = await login('login', password)
  await call(14, 'home')
  await call(15, 'home')
  sessions[16] = await login('reset', randomUUID())
  await call(14, 'home', undefined, 401)
  await call(15, 'home', undefined, 401)
  await call(16, 'logout', {})
  await call(16, 'home', undefined, 401)
})
test.each([5, 10])(
  '%i independent users race for three seats and a single assignment',
  async (n) => {
    const users = Array.from({ length: n }, (_, i) => i + 1)
    const title = 'Limited ' + n
    await act(2, {
      type: 'event',
      title,
      place: 'Park',
      capacity: 3,
      weeks: 2,
      starts: new Date(Date.now() + 86400000).toISOString(),
    })
    const events = (await board(1)).events.filter((e) => e.title === title)
    expect(events).toHaveLength(2)
    const id = events[0].id
    await Promise.all(users.map((u) => act(u, { type: 'rsvp', id, going: true })))
    const positions = async () =>
      Promise.all(
        users.map(async (u) => (await board(u)).events.find((e) => e.id === id)!.position),
      )
    const before = await positions()
    expect(before.filter((p) => p && p <= 3)).toHaveLength(3)
    expect(new Set(before).size).toBe(n)
    await act(users[before.indexOf(1)], { type: 'rsvp', id, going: false })
    expect((await positions())[before.indexOf(4)]).toBe(3)
    await act(12, { type: 'request', title, body: 'Move chairs' })
    const request = (await board(12)).requests[0].id
    await Promise.all(users.map((u) => act(u, { type: 'offer', id: request })))
    const results = await Promise.all(
      users.map((person) =>
        app.inject({
          url: '/api/1/actions',
          method: 'POST',
          headers: { ...headers, cookie: sessions[12], 'idempotency-key': randomUUID() },
          payload: { type: 'assign', id: request, person },
        }),
      ),
    )
    expect(results.filter((r) => r.statusCode === 200)).toHaveLength(1)
    expect(results.filter((r) => r.statusCode === 409)).toHaveLength(n - 1)
    const winner = (await board(12)).requests[0].assignee!
    await act(12, { type: 'complete', id: request }, 403)
    await act(winner, { type: 'complete', id: request })
    await act(12, { type: 'feedback', id: request, body: 'Thank you' })
    expect((await board(12)).requests.find((t) => t.id === request)?.feedback).toBe('Thank you')
  },
)
