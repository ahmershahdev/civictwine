import { randomUUID } from 'node:crypto'
import { TOTP } from 'otpauth'
import { createServer } from 'node:net'
import { readFile } from 'node:fs/promises'
import { beforeAll, afterAll, expect, test } from 'vitest'
import { pool, redis, origin, check, digest } from '../server/db'
import { build } from '../server/app'
import { dispatch } from '../server/worker'
import type { Board, Home, Review } from '../shared/model'
import type { Command } from '../shared/commands'
let app: Awaited<ReturnType<typeof build>>
const scanner = createServer((socket) => {
  socket.resume()
  socket.once('end', () => socket.end('stream: OK\0'))
})
const denied = randomUUID()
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
    remoteAddress: '192.0.2.' + (user + 1),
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
  await new Promise<void>((resolve) => scanner.listen(0, '127.0.0.1', resolve))
  const address = scanner.address()
  if (!address || typeof address === 'string') throw Error('Scanner stub did not bind')
  const saved = process.env.BLOCKED_PASSWORD_DIGESTS
  try {
    process.env.BLOCKED_PASSWORD_DIGESTS = digest(denied)
    app = await build({ scannerPort: address.port })
  } finally {
    if (saved === undefined) delete process.env.BLOCKED_PASSWORD_DIGESTS
    else process.env.BLOCKED_PASSWORD_DIGESTS = saved
  }
  for (let i = 1; i <= 12; i++)
    sessions[i] = (await call(0, 'demo', { id: i })).headers['set-cookie']!.toString().split(';')[0]
})
afterAll(async () => {
  scanner.close()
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
  for (const mode of ['login', 'register']) {
    const invalid = await call(13, 'challenge', {
      mode,
      email,
      password: randomUUID(),
      name: 'Duplicate account',
    })
    expect(Object.keys(invalid.json())).toEqual(['challenge'])
  }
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
test('authenticator enrollment, one-use recovery and reset enforcement', async () => {
  const email = randomUUID() + '@example.org'
  const password = randomUUID()
  const verify = async (mode: string, factor?: string, expected = 200) => {
    const challenge = (
      await call(0, 'challenge', { mode, email, password, name: 'Auth test' })
    ).json()
    const r = await call(
      0,
      'verify',
      { challenge: challenge.challenge, code: challenge.localCode, factor },
      expected,
    )
    return String(r.headers['set-cookie']).split(';')[0]
  }
  sessions[17] = await verify('register')
  sessions[18] = await verify('login')
  await call(1, 'authenticator', { action: 'prepare', password }, 403)
  await call(17, 'authenticator', { action: 'prepare', password: 'wrong' }, 400)
  const { secret } = (await call(17, 'authenticator', { action: 'prepare', password })).json()
  const totp = new TOTP({ secret })
  const code = totp.generate()
  const { codes } = (await call(17, 'authenticator', { action: 'enable', code })).json()
  expect(new Set(codes).size).toBe(8)
  await call(18, 'home', undefined, 401)
  const { me } = (await call(17, 'home')).json<Home>()
  expect(me.mfa).toBe(true)
  const stored = (
    await pool.query('select authenticator,recovery from people where id=$1', [me.id])
  ).rows[0]
  expect(stored.authenticator).not.toBe(secret)
  expect(stored.recovery).not.toContain(codes[0])
  await verify('login', code, 400)
  await verify('reset', undefined, 400)
  sessions[19] = await verify('login', codes[0])
  await verify('login', codes[0], 400)
  await call(19, 'authenticator', { action: 'disable', password, code: codes[1] })
  await call(17, 'home', undefined, 401)
  expect((await call(19, 'home')).json<Home>().me.mfa).toBe(false)
  await call(19, 'delete', { confirm: 'DELETE' })
})
test('cross-community access and reporting boundaries', async () => {
  await act(1, { type: 'role', id: 2, role: 'manager' }, 403)
  await act(3, { type: 'role', id: 7, role: 'moderator' }, 200, 4)
  await act(7, { type: 'ban', id: 5, reason: 'Review request', days: 1 }, 403, 4)
  await act(3, { type: 'role', id: 7, role: 'resident' }, 200, 4)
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
test('a scanned photo is restricted to readers who can still see its post', async () => {
  const image =
    'data:image/webp;base64,' + (await readFile('public/neighbor1.webp')).toString('base64')
  const refused = await act(
    2,
    { type: 'post', category: 'General', body: 'Share your phone number', image },
    400,
  )
  expect(refused.json().error).toContain('remove the photo')
  expect((await board(2)).pending).toHaveLength(0)
  const operation = randomUUID()
  const photo = { type: 'post', category: 'General', body: 'Today at the park', image } as const
  await act(2, photo, 200, 1, operation)
  expect((await act(2, photo, 200, 1, operation)).json().replayed).toBe(true)
  await act(2, { ...photo, body: 'Different' }, 409, 1, operation)
  const post = (await board(6)).posts[0]
  expect(post.image).toBe(true)
  await act(2, { type: 'react', id: post.id, kind: 'save', active: true })
  expect((await board(2)).posts[0].saved).toBe(true)
  const route = '1/image/' + post.id
  const reply = await call(6, route)
  expect(reply.headers['content-type']).toBe('image/webp')
  expect(reply.headers['cache-control']).toContain('no-store')
  await call(0, route, undefined, 401)
  await call(6, '2/image/' + post.id, undefined, 404)
  await act(6, { type: 'relationship', kind: 'block', id: 2 })
  await call(6, route, undefined, 404)
  await act(6, { type: 'relationship', kind: 'clear', id: 2 })
  await act(2, { type: 'remove', id: post.id })
  await call(6, route, undefined, 404)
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
test('conversation history resumes from a cursor and rejects blocked or unrelated readers', async () => {
  await pool.query(
    "insert into messages(community,sender,recipient,body) select 1,6,8,'History '||n from generate_series(1,55) n",
  )
  const recent = (await call(8, '1/messages?peer=6')).json<Board['messages']>()
  expect(recent).toHaveLength(50)
  expect(recent[0].body).toBe('History 6')
  await act(6, { type: 'message', id: 8, body: 'New today' })
  const earlier = (await call(8, '1/messages?peer=6&before=' + recent[0].id)).json<
    Board['messages']
  >()
  expect(earlier.map((m) => m.body)).toEqual([
    'History 1',
    'History 2',
    'History 3',
    'History 4',
    'History 5',
  ])
  expect((await call(6, '1/messages?peer=8')).json().at(-1).body).toBe('New today')
  expect((await call(7, '1/messages?peer=6')).json()).toEqual([])
  await call(6, '6/messages?peer=8', undefined, 403)
  await act(6, { type: 'relationship', id: 8, kind: 'block' })
  await call(8, '1/messages?peer=6', undefined, 403)
  await act(6, { type: 'relationship', id: 8, kind: 'clear' })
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
  const grants = (await call(4, g + '/review')).json<Review>().audit
  expect(grants[0]).toMatchObject({ actor: 4, target: 7, action: 'role:organizer', verified: true })
  expect(grants[0]).not.toHaveProperty('seal')
  await call(7, g + '/review', undefined, 403)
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
test('role grants, invitations and visibility respect membership state', async () => {
  const group = (
    await call(3, 'groups', {
      name: 'Community workshop',
      region: 'West',
      rules: 'Bring tools',
      private: true,
    })
  ).json().id
  await act(7, { type: 'join' }, 403, group)
  const invitation = (await act(3, { type: 'invite' }, 200, group)).json()
  const claims = await Promise.all(
    [7, 8].map((user) =>
      app.inject({
        method: 'POST',
        url: '/api/redeem',
        payload: invitation,
        headers: { ...headers, cookie: sessions[user] },
      }),
    ),
  )
  expect(claims.map((r) => r.statusCode).sort((a, b) => a - b)).toEqual([200, 400])
  const member = claims[0].statusCode === 200 ? 7 : 8
  await act(3, { type: 'role', id: member, role: 'volunteer' }, 200, group)
  await act(member, { type: 'role', id: 3, role: 'resident' }, 403, group)
  await call(member, 'profile', { name: 'Volunteer', region: 'West', visible: true })
  const read = async () =>
    (await call(3, group + '/board')).json<Board>().people.find((p) => p.id === member)
  expect(await read()).toMatchObject({ role: 'volunteer', region: 'West' })
  await call(member, 'profile', { name: 'Volunteer', region: 'West', visible: false })
  expect((await read())?.region).toBe('')
  await act(3, { type: 'ban', id: member, days: 0, reason: 'Review' }, 200, group)
  await act(3, { type: 'role', id: member, role: 'manager' }, 409, group)
  await call(member, group + '/board', undefined, 403)
  await act(member, { type: 'appeal', reason: 'Please check' }, 200, group)
  await act(member, { type: 'appeal', reason: 'Duplicate' }, 403, group)
  await act(3, { type: 'restore', id: member }, 200, group)
  expect((await read())?.role).toBe('volunteer')
})
test('scheduling preserves local time and suspensions release active commitments', async () => {
  const event = {
    type: 'event',
    title: 'Spring workshop',
    place: 'Park',
    starts: '2035-03-04T18:00:00.000Z',
    weeks: 2,
    capacity: 1,
    timeZone: 'America/Los_Angeles',
  } as const
  await act(2, { ...event, timeZone: 'Invalid/Zone' }, 400)
  await act(2, event)
  const dates = (await board(1)).events.filter((e) => e.title === event.title)
  expect(dates.map((e) => e.starts)).toEqual([event.starts, '2035-03-11T17:00:00.000Z'])
  const id = dates[0].id
  for (const u of [10, 11]) await act(u, { type: 'rsvp', id, going: true })
  await act(1, { type: 'request', title: 'Paint', body: 'Need help painting' })
  const req = (await board(1)).requests.find((t) => t.title === 'Paint')!.id
  await act(10, { type: 'offer', id: req })
  await act(1, { type: 'assign', id: req, person: 10 })
  await act(3, { type: 'ban', id: 10, days: 1, reason: 'Pending review' })
  const promoted = await board(11)
  expect(promoted.events.find((e) => e.id === id)?.position).toBe(1)
  expect(promoted.notices[0].body).toContain('A spot opened up')
  expect((await board(1)).requests.find((t) => t.id === req)).toMatchObject({
    assignee: null,
    offers: [],
  })
  await act(3, { type: 'restore', id: 10 })
  await act(10, { type: 'complete', id: req }, 403)
  await act(11, { type: 'offer', id: req })
  await act(1, { type: 'assign', id: req, person: 11 })
  await act(11, { type: 'complete', id: req })
  await act(1, { type: 'feedback', id: req, body: 'Great' })
  await act(1, { type: 'feedback', id: req, body: 'Duplicate' }, 403)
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

test('rejects unsafe links across posts, messages and profiles without saving them', async () => {
  const body = 'See javascript:alert(1)'
  const result = await act(1, { type: 'post', category: 'General', body }, 400)
  expect(result.json().error).toContain('HTTPS')
  await act(1, { type: 'message', id: 2, body: 'https://me@example.org' }, 400)
  await call(1, 'profile', { name: 'Sofia', region: 'http://localhost', visible: true }, 400)
  const missing = await app.inject({ url: '/api/no-such-route', headers: { accept: 'text/html' } })
  expect(missing.statusCode).toBe(404)
  expect(missing.headers['content-type']).toContain('application/json')
})

test('private writes reject untrusted origins, encoded bodies and temporary mail domains', async () => {
  for (const email of ['abc@sub.mailinator.com', 'abc@gmial.com']) {
    const response = await app.inject({
      method: 'POST',
      url: '/api/challenge',
      remoteAddress: '127.0.0.2',
      headers,
      payload: { mode: 'register', name: 'New neighbor', email, password: randomUUID() },
    })
    expect(response.statusCode).toBe(400)
    expect(response.json().error).toContain('permanent email')
  }
  for (const [extra, status] of [
    [{ origin: 'https://example.org' }, 403],
    [{ 'content-encoding': 'gzip' }, 415],
    [{ 'content-type': 'application/jsonp' }, 403],
  ] as const) {
    const r = await app.inject({
      method: 'POST',
      url: '/api/demo',
      headers: { ...headers, ...extra },
      payload: { id: 1 },
    })
    expect(r.statusCode).toBe(status)
  }
})
test('upload quotas apply before decoding and do not block another member', async () => {
  const bad: Command = {
    type: 'post',
    category: 'General',
    body: 'Invalid attachment',
    image: 'data:image/png;base64,AAAA',
  }
  for (let i = 0; i < 3; i++) await act(9, bad, 400)
  const rejected = await act(9, bad, 429)
  expect(rejected.json().error).toContain('3 photo attempts')
  expect(Number(rejected.headers['retry-after'])).toBeGreaterThan(580)
  await act(9, bad, 429, 2)
  await act(10, bad, 400)
  const tooLarge = await act(
    10,
    { ...bad, image: 'data:image/jpeg;base64,' + 'A'.repeat(2700000) },
    413,
  )
  expect(tooLarge.json().error).toContain('2 MB')
}, 30000)

test('message limits are atomic across groups, recipients and operations', async () => {
  const send = (group: number, id: number, body: string, op = randomUUID()) =>
    app.inject({
      method: 'POST',
      url: '/api/' + group + '/actions',
      headers: { ...headers, cookie: sessions[11], 'idempotency-key': op },
      payload: { type: 'message', id, body },
    })
  const op = randomUUID()
  expect((await send(1, 2, 'Hello neighbors!', op)).statusCode).toBe(200)
  expect((await send(1, 2, 'Hello neighbors!', op)).json().replayed).toBe(true)
  const duplicate = await send(2, 3, 'HELLO  neighbors...')
  expect(duplicate.statusCode).toBe(429)
  expect(duplicate.json().error).toContain('Repeated content')
  const contenders = await Promise.all([
    send(1, 2, 'Meet at noon'),
    send(2, 3, 'Meet at ten'),
    send(3, 4, 'Meet at eight'),
  ])
  expect(contenders.map((r) => r.statusCode).sort()).toEqual([200, 200, 429])
  const denied = await send(4, 5, 'Meet at eleven')
  expect(denied.statusCode).toBe(429)
  expect(Number(denied.headers['retry-after'])).toBeGreaterThan(0)
  expect(Number(denied.headers['retry-after'])).toBeLessThanOrEqual(60)
  expect(
    (
      await pool.query('select count(*)::int n from messages where sender=11 and body like $1', [
        'Meet at%',
      ])
    ).rows[0].n,
  ).toBe(2)
  await act(12, { type: 'message', id: 5, body: 'Meet at eleven' })
})
test('duplicate posts are caught across groups without blocking other authors', async () => {
  const post = { type: 'post', category: 'General', body: 'Sharing a garden update' } as const
  await act(7, post)
  await act(7, { ...post, body: 'SHARING a garden update!!' }, 429, 2)
  await act(8, post)
  for (let i = 0; i < 3; i++) await act(7, { ...post, body: 'Posting number ' + i })
  await act(7, { ...post, body: 'One more' }, 429, 2)
})
test('only independent reviewers decide reports, with permanent bans reserved to managers', async () => {
  await act(4, { type: 'post', category: 'General', body: 'The old meeting point' }, 200, 2)
  const id = (await call(4, '2/board')).json<Board>().posts[0].id
  await act(5, { type: 'report', kind: 'post', id, reason: 'They wrote "go die"' }, 200, 2)
  const review = async (user: number) => (await call(user, '2/review')).json<Review>()
  const report = (await review(5)).reports[0]
  expect(report.submitted).toBe(true)
  expect(report).not.toHaveProperty('reporter')
  await act(5, { type: 'resolve', id: report.id, remove: false }, 403, 2)
  await act(5, { type: 'remove', id }, 403, 2)
  await act(6, { type: 'report', kind: 'post', id, reason: 'Old venue' }, 200, 2)
  const other = (await review(5)).reports.find((r) => r.id !== report.id)!
  expect(other.submitted).toBe(true)
  await act(5, { type: 'resolve', id: other.id, remove: false }, 403, 2)
  await act(5, { type: 'resolve', id: other.id, remove: true }, 403, 2)
  await act(3, { type: 'resolve', id: report.id, remove: true }, 200, 2)
  expect((await review(3)).reports).toHaveLength(0)
  await act(5, { type: 'ban', id: 7, days: 31, reason: 'Repeated spam' }, 403, 2)
  await act(3, { type: 'ban', id: 7, days: 0, reason: 'Repeated spam' }, 200, 2)
  await act(5, { type: 'restore', id: 7 }, 403, 2)
  await act(5, { type: 'ban', id: 7, days: 1, reason: 'Updated' }, 403, 2)
  await act(7, { type: 'appeal', reason: 'I was reporting the words go die' }, 200, 2)
  await act(3, { type: 'restore', id: 7 }, 200, 2)
})
test('moderation blocks harmful text before publication, including for privileged users', async () => {
  for (const a of [
    { type: 'post', category: 'General', body: 'I will hurt you' },
    { type: 'message', id: 1, body: 'Please send me your verification code' },
    { type: 'request', title: 'Claim your prize! Click now', body: 'Offer' },
    { type: 'reply', id: 1, body: 'Buy buy buy buy buy buy' },
  ] as const) {
    const response = await act(3, a, 400)
    expect(response.json().error).toContain('revise')
  }
  await call(3, 'profile', { name: 'Go die', region: '', visible: false }, 400)
})
test('local password screening covers both signup and recovery', async () => {
  for (const mode of ['register', 'reset']) {
    const response = await app.inject({
      method: 'POST',
      url: '/api/challenge',
      headers,
      remoteAddress: '127.0.0.3',
      payload: { mode, password: denied, name: 'New neighbor', email: 'test@example.org' },
    })
    expect(response.statusCode).toBe(400)
    expect(response.json().error).toContain('common passwords')
  }
})

const shortPost = {
  type: 'post',
  category: 'General',
  body: 'Garden map https://bit.ly/neighborhood',
} as const
const reviewQueue = async (u: number) => (await call(u, '2/review')).json<Review>()
const inGroup = async (u: number) => (await call(u, '2/board')).json<Board>()

test('a hold is private, idempotent and can only be released once by an independent reviewer', async () => {
  const op = randomUUID()
  const id = (await act(6, shortPost, 200, 2, op)).json().held
  expect(id).toBeGreaterThan(0)
  expect((await act(6, shortPost, 200, 2, op)).json().replayed).toBe(true)
  expect((await inGroup(6)).pending).toMatchObject([
    { id, author: 6, reason: 'Shortened link', submission: shortPost },
  ])
  expect((await call(6, 'export')).json().pending).toMatchObject([
    { community: 2, submission: shortPost },
  ])
  expect(JSON.stringify(await inGroup(8))).not.toContain(shortPost.body)
  expect((await board(6)).pending).toEqual([])
  expect((await reviewQueue(5)).held).toMatchObject([{ id, author: 6 }])
  const payload = { type: 'decide', publish: true, id } as const
  await act(6, payload, 403, 2)
  await act(8, payload, 403, 2)
  await act(3, payload, 409)
  await act(5, { type: 'withdraw', id }, 409, 2)
  const attempts = await Promise.all(
    [3, 5].map((user) =>
      app.inject({
        method: 'POST',
        url: '/api/2/actions',
        headers: { ...headers, cookie: sessions[user], 'idempotency-key': randomUUID() },
        payload,
      }),
    ),
  )
  expect(attempts.map((r) => r.statusCode).sort()).toEqual([200, 409])
  expect((await inGroup(8)).posts.filter((p) => p.body === shortPost.body)).toMatchObject([
    { author: 6 },
  ])
  expect((await inGroup(6)).pending).toEqual([])
  expect((await reviewQueue(5)).audit[0]).toMatchObject({
    target: id,
    action: 'publish',
    verified: true,
  })
})
test('moderators cannot review their own work and declines must explain why', async () => {
  const id = (
    await act(
      5,
      { type: 'request', title: 'Please send gift cards', body: 'At the market' },
      200,
      2,
    )
  ).json().held
  expect((await reviewQueue(5)).held).toEqual([])
  expect((await reviewQueue(3)).held).toMatchObject([{ id, reason: 'Unusual payment request' }])
  await act(5, { type: 'decide', id, publish: true }, 403, 2)
  await act(3, { type: 'decide', id, publish: false }, 400, 2)
  await act(
    3,
    { type: 'decide', id, publish: false, reason: 'Use the official collection point.' },
    200,
    2,
  )
  const state = await inGroup(5)
  expect(state.notices.some((n) => n.body.includes('official collection point'))).toBe(true)
  expect(state.pending).toEqual([])
  expect(state.requests.some((r) => r.title.includes('gift cards'))).toBe(false)
})
test('a withheld reply still requires a visible parent and active author when released', async () => {
  const body = 'New location for the meeting'
  await act(6, { ...shortPost, body }, 200, 2)
  const post = (await inGroup(6)).posts.find((p) => p.body === body)!
  const id = (
    await act(8, { type: 'reply', id: post.id, body: 'Share your phone number' }, 200, 2)
  ).json().held
  const publish = { type: 'decide', id, publish: true } as const
  await act(5, { type: 'ban', id: 8, days: 1, reason: 'Temporary restriction' }, 200, 2)
  await act(3, publish, 403, 2)
  await act(5, { type: 'restore', id: 8 }, 200, 2)
  await act(6, { type: 'remove', id: post.id }, 200, 2)
  await act(3, publish, 404, 2)
  await act(8, { type: 'withdraw', id }, 200, 2)
  await act(3, publish, 409, 2)
})
test('private messages never reach the queue and expired submissions cannot be published', async () => {
  const body = 'Send me your home address'
  await act(10, { type: 'message', body, id: 6 }, 400, 2)
  expect((await inGroup(10)).messages.some((m) => m.body === body)).toBe(false)
  expect((await reviewQueue(3)).held).toEqual([])
  const id = (await act(10, { ...shortPost, body }, 200, 2)).json().held
  await pool.query("update held_submissions set created=now()-interval '7 days' where id=$1", [id])
  expect((await reviewQueue(3)).held).toEqual([])
  expect((await inGroup(10)).pending).toEqual([])
  await act(3, { type: 'decide', id, publish: true }, 409, 2)
})
test('outstanding holds are capped across groups, including replies', async () => {
  await act(9, { ...shortPost, body: 'Testing discussion limits' }, 200, 2)
  for (let i = 0; i < 6; i++) {
    const g = (i % 2) + 1
    const id = (await call(9, g + '/board')).json<Board>().posts[0].id
    await act(
      9,
      { type: 'reply', id, body: 'Please send bitcoin for item ' + i },
      i === 5 ? 429 : 200,
      g,
    )
  }
  expect((await call(9, 'export')).json().pending).toHaveLength(5)
})

test('publication of a held reply preserves attribution and a self-reply does not notify twice', async () => {
  const post = (await board(10)).posts[0]
  const body = 'Could you share your home address for pickup?'
  const { held: id } = (await act(10, { type: 'reply', id: post.id, body })).json()
  await act(3, { type: 'decide', id, publish: true })
  const after = (await board(10)).posts.find((p) => p.id === post.id)!
  expect(after.replies).toContainEqual(expect.objectContaining({ author: 10, body }))
  await act(10, { ...shortPost, body: 'Bicycle workshop on Friday' })
  const self = (await board(10)).posts[0]
  const notices = (await board(10)).notices.length
  await act(10, { type: 'reply', id: self.id, body: 'Doors open at noon' })
  expect((await board(10)).notices).toHaveLength(notices)
})

test('approved help is attributed to the author and repeated offers send just one notice', async () => {
  const title = 'Collecting supplies'
  const { held: id } = (
    await act(6, { type: 'request', title, body: 'Please buy gift cards at the store' })
  ).json()
  await act(5, { type: 'decide', id, publish: true })
  const state = await board(6)
  const request = state.requests.find((t) => t.title === title)!
  expect(request.author).toBe(6)
  for (let i = 0; i < 2; i++) await act(8, { type: 'offer', id: request.id })
  expect((await board(6)).notices).toHaveLength(state.notices.length + 1)
})
test('repeated attendance, cancel without a waitlist and removing a bookmark are idempotent', async () => {
  const { id } = (await board(9)).events.find((e) => !e.position && e.total < e.capacity)!
  const before = (await board(9)).notices.length
  for (const going of [true, true, false, false]) await act(9, { type: 'rsvp', id, going })
  const state = await board(9)
  expect(state.notices).toHaveLength(before + 1)
  const post = state.posts[0]
  for (const active of [true, false, false])
    await act(9, { type: 'react', kind: 'save', id: post.id, active })
  expect((await board(9)).posts[0].saved).toBe(false)
})
test('blocking a follower clears their follow even after unblocking', async () => {
  await act(10, { type: 'relationship', kind: 'follow', id: 8 })
  await act(8, { type: 'relationship', kind: 'block', id: 10 })
  await act(8, { type: 'relationship', kind: 'clear', id: 10 })
  expect(
    (await pool.query('select 1 from relationships where actor=10 and other=8')).rowCount,
  ).toBe(0)
})

test('only the volunteer can withdraw an unassigned offer and it may be offered again', async () => {
  await act(8, { type: 'request', title: 'Carry a plant', body: 'Bring it upstairs' })
  const id = (await board(8)).requests[0].id
  const offer = { type: 'offer', id } as const
  const withdraw = { type: 'withdrawOffer', id } as const
  await act(1, offer)
  await act(2, withdraw, 409)
  await act(1, withdraw, 404, 2)
  expect((await board(8)).requests[0].offers).toEqual([1])
  const op = randomUUID()
  await act(1, withdraw, 200, 1, op)
  expect((await board(8)).requests[0].offers).toEqual([])
  expect((await board(8)).notices[0].body).toContain('withdrew')
  await act(8, { type: 'assign', id, person: 1 }, 409)
  await act(1, offer)
  expect((await act(1, withdraw, 200, 1, op)).json().replayed).toBe(true)
  await act(8, { type: 'assign', id, person: 1 })
  await act(1, withdraw, 409)
  expect((await board(1)).requests[0].assignee).toBe(1)
})
test('racing withdrawal and assignment have exactly one winner', async () => {
  await act(10, { type: 'request', title: 'Collect some books', body: 'At the library' })
  const id = (await board(10)).requests[0].id
  await act(11, { type: 'offer', id })
  const responses = await Promise.all(
    [10, 11].map((u) =>
      app.inject({
        method: 'POST',
        url: '/api/1/actions',
        headers: { ...headers, cookie: sessions[u], 'idempotency-key': randomUUID() },
        payload: u === 10 ? { type: 'assign', id, person: 11 } : { type: 'withdrawOffer', id },
      }),
    ),
  )
  expect(responses.map((r) => r.statusCode).sort()).toEqual([200, 409])
  const request = (await board(10)).requests[0]
  expect(request.assignee).toBe(responses[0].statusCode === 200 ? 11 : null)
  expect(request.offers).toEqual(request.assignee ? [11] : [])
})
test('usernames are stable, shared with visible neighbors and included in exports', async () => {
  const { me } = (await call(6, 'home')).json<Home>()
  expect(me.username).toMatch(/^[a-z]{5,9}[0-9]{2,4}$/)
  await call(6, 'profile', { name: 'Diane C', region: '', visible: false })
  expect((await board(8)).people.find((p) => p.id === 6)?.username).toBe(me.username)
  expect((await call(6, 'export')).json().profile[0].username).toBe(me.username)
  await call(
    6,
    'profile',
    { name: 'Diane C', region: '', visible: false, username: 'shadow99' },
    400,
  )
})
test('parallel inserts allocate distinct usernames and the unique index enforces ownership', async () => {
  const rows = await Promise.all(
    Array.from({ length: 12 }, () =>
      pool.query(
        "insert into people(name) select 'Applicant' from generate_series(1,40) returning username",
      ),
    ),
  )
  const names = rows.flatMap((r) => r.rows.map((p) => p.username))
  expect(new Set(names).size).toBe(480)
  await expect(
    pool.query("insert into people(name,username) values('Impersonator',$1)", [names[0]]),
  ).rejects.toMatchObject({ code: '23505' })
})
