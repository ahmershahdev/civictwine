import assert from 'node:assert/strict'
import { env } from 'node:process'
import { setTimeout as wait } from 'node:timers/promises'
import { TOTP } from 'otpauth'

const { crypto, performance, fetch, AbortSignal, console } = globalThis
const base = 'http://benchmark-api:4310/api/'
const durations = []
const actions = new Set()
async function call(path, token, body, expected = 200, operation = crypto.randomUUID()) {
  const start = performance.now()
  const response = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body && {
        'Content-Type': 'application/json',
        'X-Civic': '1',
        'X-Client': 'native',
        'Idempotency-Key': operation,
      }),
    },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  const data = await response.json()
  durations.push(performance.now() - start)
  assert.ok(
    [expected].flat().includes(response.status),
    [path, body?.type, response.status, data.error].join(' '),
  )
  if (!response.ok) assert.ok(data.error)
  else if (body?.type) actions.add(body.type)
  return data
}

async function session(token) {
  assert.ok(token)
  const api = (path, body, status, key) => call(path, token, body, status, key)
  const {
    me: { id },
  } = await api('home')
  assert.ok(id)
  return { id, api }
}

async function login({ id }) {
  const user = await session((await call('demo', null, { id })).token)
  assert.equal(user.id, id)
  return user
}

async function round(team, number) {
  const [resident, organizer, manager, volunteer, moderator] = team
  const label = 'Garden ' + manager.id + ' round ' + number
  const { id: group } = await manager.api('groups', {
    name: label,
    region: 'Portland',
    private: false,
    rules: 'Respect neighbors.',
  })
  const act = (user, type, fields = {}, status, key) =>
    user.api(group + '/actions', { type, ...fields }, status, key)
  const board = (user) => user.api(group + '/board')
  const review = () => moderator.api(group + '/review')
  const all = (fn) => Promise.all(team.map((user, index) => fn(user, index)))
  await Promise.all([resident, organizer, moderator].map((u) => act(u, 'join')))
  await act(manager, 'reject', { id: resident.id })
  await resident.api(group + '/board', undefined, 403)
  await act(resident, 'join')
  const { code } = await act(manager, 'invite')
  await volunteer.api('redeem', { code })
  await resident.api('redeem', { code }, 400)
  await Promise.all(
    [resident, organizer, moderator].map((u) => act(manager, 'approve', { id: u.id })),
  )
  for (const [u, role] of [
    [organizer, 'organizer'],
    [volunteer, 'volunteer'],
    [moderator, 'moderator'],
  ])
    await act(manager, 'role', { id: u.id, role })
  await act(manager, 'rules', { body: 'Keep paths clear.' })
  await act(moderator, 'rules', { body: 'Invalid change' }, 403)
  await resident.api(group + '/review', undefined, 403)
  await all(async (u) => {
    const body = label + ' update ' + u.id
    const key = crypto.randomUUID()
    const post = () => act(u, 'post', { category: 'General', body }, 200, key)
    const replies = await Promise.all([post(), post()])
    assert.equal(replies.filter((r) => r.replayed).length, 1)
    await act(u, 'post', { category: 'General', body: body + ' changed' }, 409, key)
  })
  const posts = (await board(resident)).posts
  assert.equal(posts.length, 5)
  await all(async (u, i) => {
    const peer = team[(i + 1) % team.length]
    const id = posts.find((p) => p.author === peer.id).id
    await act(u, 'react', { kind: 'like', id, active: true })
    await act(u, 'react', { kind: 'save', id, active: true })
    await act(u, 'reply', { id, body: label + ' thanks ' + u.id })
    await act(u, 'relationship', { kind: 'follow', id: peer.id })
    await act(u, 'message', { id: peer.id, body: label + ' note ' + u.id })
  })
  await all(async (u, i) => {
    const previous = team[(i + 4) % team.length]
    const b = await board(u)
    assert.equal(b.posts.filter((p) => p.saved && p.liked).length, 1)
    assert.ok(b.posts.every((p) => p.likes === 1 && p.replies.length === 1))
    assert.equal(b.messages.length, 2)
    await act(u, 'read', { id: previous.id })
    const thread = await u.api(group + '/messages?peer=' + previous.id)
    assert.equal(thread.length, 1)
    assert.equal(thread[0].seen, true)
  })
  const held = await act(resident, 'reply', {
    id: posts[0].id,
    body: label + ' https://bit.ly/map',
  })
  await act(resident, 'withdraw', { id: held.held })
  const pending = await act(volunteer, 'request', {
    title: label,
    body: 'Directions https://bit.ly/route',
  })
  assert.ok((await review()).held.some((h) => h.id === pending.held))
  await act(moderator, 'decide', {
    id: pending.held,
    publish: false,
    reason: 'Use the full address.',
  })
  const subject = posts.find((p) => p.author === organizer.id)
  await act(resident, 'report', { kind: 'post', id: subject.id, reason: 'Duplicate update' })
  const [report] = (await review()).reports
  await act(moderator, 'resolve', { id: report.id, remove: true })
  await act(resident, 'remove', { id: posts.find((p) => p.author === resident.id).id })
  assert.equal((await board(manager)).posts.length, 3)

  await act(organizer, 'event', {
    title: label,
    place: 'Garden',
    starts: new Date(Date.now() + 86400000).toISOString(),
    capacity: 2,
    weeks: 2,
  })
  const { events } = await board(manager)
  assert.equal(events.length, 2)
  const id = events[0].id
  await all((u) => act(u, 'rsvp', { id, going: true }))
  const queue = await all(async (u) => (await board(u)).events[0].position)
  assert.deepEqual(
    [...queue].sort((a, b) => a - b),
    [1, 2, 3, 4, 5],
  )
  await act(team[queue.indexOf(1)], 'rsvp', { id, going: false })
  const promoted = await board(team[queue.indexOf(3)])
  assert.equal(promoted.events[0].position, 2)
  assert.ok(promoted.notices.some((n) => n.body.includes('spot opened')))

  await act(resident, 'request', { title: label, body: 'Help carry soil' })
  const task = (await board(resident)).requests[0].id
  await act(volunteer, 'offer', { id: task })
  await act(volunteer, 'withdrawOffer', { id: task })
  const candidates = [volunteer, organizer]
  await Promise.all(candidates.map((u) => act(u, 'offer', { id: task })))
  const decisions = await Promise.all(
    candidates.map((u) => act(resident, 'assign', { id: task, person: u.id }, [200, 409])),
  )
  assert.equal(decisions.filter((d) => d.ok).length, 1)
  const winner = candidates[decisions.findIndex((d) => d.ok)]
  assert.equal((await board(resident)).requests[0].assignee, winner.id)
  await act(winner, 'complete', { id: task })
  await act(resident, 'feedback', { id: task, body: 'Thank you!' })
  assert.equal((await board(winner)).requests[0].feedback, 'Thank you!')
  await act(resident, 'relationship', { kind: 'block', id: organizer.id })
  await act(organizer, 'message', { id: resident.id, body: 'Blocked' }, 403)
  await act(resident, 'relationship', { kind: 'clear', id: organizer.id })
  await act(moderator, 'ban', { id: resident.id, days: 1, reason: 'Review required' })
  await resident.api(group + '/board', undefined, 403)
  await act(resident, 'appeal', { reason: 'Please review.' })
  assert.ok((await review()).members.find((m) => m.id === resident.id).appeal)
  await act(moderator, 'restore', { id: resident.id })
  await all(async (u) => {
    await act(u, 'seen')
    assert.ok((await board(u)).notices.every((n) => n.seen))
    assert.equal((await u.api('export')).profile[0].id, u.id)
  })
  assert.ok((await review()).audit.every((a) => a.verified))
  console.log(label + ' passed')
  return group
}

async function authenticate(account, mode, factor) {
  const { email, password, name } = account
  const { challenge, localCode } = await call('challenge', null, { email, password, name, mode })
  assert.ok(localCode)
  const { token } = await call('verify', null, { challenge, code: localCode, factor })
  return session(token)
}

async function rotate(steward) {
  const accounts = Array.from({ length: 5 }, (_, i) => ({
    name: 'Garden member ' + (i + 1),
    email: crypto.randomUUID() + '@example.invalid',
    password: crypto.randomUUID(),
  }))
  const each = (fn) => Promise.all(accounts.map((account, index) => fn(account, index)))
  const users = await each(async (a) => {
    const user = await authenticate(a, 'register')
    await user.api('profile', { name: a.name, region: 'Portland', visible: false })
    await user.api('device', { push: null })
    return user
  })
  const secrets = await each(
    async (a, i) =>
      (await users[i].api('authenticator', { action: 'prepare', password: a.password })).secret,
  )
  const groups = []
  for (let n = 0; n < 5; n++) {
    // Space five rounds across the ten-minute posting window and the MFA budgets.
    if (n) await wait(155000)
    const team = users.slice(n).concat(users.slice(0, n))
    const group = await round(team, n + 1)
    groups.push({ group, manager: team[2] })
    if (n === 1) {
      await each(async (a, i) => {
        const code = new TOTP({ secret: secrets[i] }).generate()
        const { codes } = await users[i].api('authenticator', { action: 'enable', code })
        assert.equal(codes.length, 8)
        a.recovery = codes
      })
    }
  }
  // Leave a fixture manager in each group so all temporary accounts can depart.
  for (const { group, manager } of groups) {
    const { code } = await manager.api(group + '/actions', { type: 'invite' })
    await steward.api('redeem', { code })
    await manager.api(group + '/actions', { type: 'role', id: steward.id, role: 'manager' })
  }
  await each(async (a, i) => {
    a.password = crypto.randomUUID()
    const reset = await authenticate(a, 'reset', a.recovery[0])
    assert.equal(reset.id, users[i].id)
    await users[i].api('home', undefined, 401)
    await reset.api('authenticator', {
      action: 'disable',
      password: a.password,
      code: a.recovery[1],
    })
    await reset.api('logout', {})
    const returning = await authenticate(a, 'login')
    assert.equal(returning.id, reset.id)
    await returning.api('delete', { confirm: 'DELETE' })
    await returning.api('home', undefined, 401)
  })
  await steward.api('logout', {})
  console.log('Five account lifecycles passed')
}

const { profiles, demo } = await call('config')
assert.equal(demo, true)
assert.equal(profiles.length, 12)
if (env.ROTATE === '1') await rotate(await login(profiles[2]))
else {
  const users = await Promise.all(profiles.slice(0, 10).map((profile) => login(profile)))
  for (let n = 1; n <= 3; n++) {
    if (n > 1) await wait(61000)
    const teams = [users.slice(0, 5)]
    if (n > 1) teams.push(users.slice(5))
    await Promise.all(teams.map((team) => round(team, n)))
  }
  await Promise.all(users.map((u) => u.api('logout', {})))
}
durations.sort((a, b) => a - b)
const p95 = durations[Math.ceil(durations.length * 0.95) - 1]
console.log({
  requests: durations.length,
  actions: actions.size,
  p95ms: p95,
  maxMs: durations.at(-1),
})
assert.equal(actions.size, 29)
assert.ok(p95 < 1200)
