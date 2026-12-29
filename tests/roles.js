import http from 'k6/http'
import { check } from 'k6'
import exec from 'k6/execution'
import { Counter } from 'k6/metrics'

const base = 'http://benchmark-api:4310/api'
const headers = { 'Content-Type': 'application/json', 'X-Civic': '1', 'X-Client': 'native' }
const roles = ['resident', 'organizer', 'manager', 'volunteer', 'moderator']
const throttled = new Counter('throttled')
const completed = new Counter('completed_journeys')
const scenario = (vus, seconds, iterations = 1, fn = 'journey') => ({
  executor: 'per-vu-iterations',
  vus,
  iterations,
  exec: fn,
  startTime: seconds + 's',
  maxDuration: '20s',
  gracefulStop: '0s',
})
export const options = {
  scenarios: {
    five: scenario(5, 0),
    ten: scenario(10, 10),
    burst: scenario(10, 20, 30, 'burst'),
    recovery: scenario(10, 102),
  },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    iterations: ['count==325'],
    completed_journeys: ['count==25'],
    throttled: ['count>0'],
    ...Object.fromEntries(
      ['five', 'ten', 'burst', 'recovery'].map((name) => [
        'http_req_duration{scenario:' + name + '}',
        ['p(95)<1200'],
      ]),
    ),
  },
}

export function setup() {
  const profiles = http.get(base + '/config').json('profiles')
  if (profiles?.length !== 12) throw Error('Expected a fresh demo database')
  return profiles.slice(0, 10).map(({ id }) => {
    const token = http.post(base + '/demo', JSON.stringify({ id }), { headers }).json('token')
    if (!token) throw Error('Missing demo session')
    return { id, token }
  })
}

export function journey(sessions) {
  const index = exec.scenario.iterationInTest
  const { id, token } = sessions[index]
  const role = roles[index] ?? 'resident'
  const opts = { headers: { ...headers, Authorization: 'Bearer ' + token }, timeout: '5s' }
  const home = http.get(base + '/home', opts)
  check(home, {
    'correct identity and role': (r) =>
      r.status === 200 &&
      r.json('me.id') === id &&
      r.json('groups').find((g) => g.id === 1)?.role === role,
    'private group discovery scoped': (r) =>
      r.status === 200 && r.json('groups').some((g) => g.id === 6) === (role === 'manager'),
  })
  function scoped(path, allowed, key) {
    const status = allowed ? 200 : 403
    const r = http.get(base + path, { ...opts, responseCallback: http.expectedStatuses(status) })
    check(r, {
      [path + ' ' + status]: (res) =>
        res.status === status &&
        (allowed ? Array.isArray(res.json(key)) : Boolean(res.json('error')) && !res.json(key)),
    })
  }
  scoped('/1/review', role === 'manager' || role === 'moderator', 'members')
  scoped('/6/board', role === 'manager', 'people')
  const board = () => http.get(base + '/1/board', opts)
  const post = board().json('posts')[0]
  if (!check(post, { 'available post': (p) => Boolean(p?.id) })) return
  const body = JSON.stringify({ type: 'react', kind: 'save', id: post.id, active: !post.saved })
  const writeOpts = {
    ...opts,
    headers: { ...opts.headers, 'Idempotency-Key': globalThis.crypto.randomUUID() },
  }
  const save = () => http.post(base + '/1/actions', body, writeOpts)
  check(save(), { 'changed bookmark': (r) => r.status === 200 && r.json('ok') === true })
  check(save(), { 'recognized replay': (r) => r.status === 200 && r.json('replayed') === true })
  check(board(), {
    'verified own saved state': (r) =>
      r.status === 200 && r.json('posts').find((p) => p.id === post.id)?.saved === !post.saved,
  })
  completed.add(1)
}

// Only the burst may hit the shared address quota. Recovery must pass the entire journey.
export function burst() {
  const result = http.get(base + '/config', {
    timeout: '5s',
    responseCallback: http.expectedStatuses(200, 429),
  })
  throttled.add(result.status === 429 ? 1 : 0)
  check(result, {
    'served or explicitly limited': (r) =>
      r.status === 200
        ? Array.isArray(r.json('profiles'))
        : r.status === 429 && Boolean(r.json('error')),
  })
}
