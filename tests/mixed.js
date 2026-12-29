/* global __ENV */
import http from 'k6/http'
import { check, sleep } from 'k6'
import exec from 'k6/execution'

const base = 'http://benchmark-api:4310/api'
const headers = { 'Content-Type': 'application/json', 'X-Civic': '1', 'X-Client': 'native' }
export const options = {
  scenarios: {
    five: { executor: 'constant-vus', vus: 5, duration: '1m', gracefulStop: '15s' },
    ten: {
      executor: 'constant-vus',
      vus: 10,
      startTime: '1m15s',
      duration: __ENV.SOAK === '1' ? '30m' : '5m',
    },
  },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    'http_req_duration{scenario:five}': ['p(95)<1200'],
    'http_req_duration{scenario:ten}': ['p(95)<1200'],
  },
}

export function setup() {
  const profiles = http.get(base + '/config').json('profiles')
  if (!profiles || profiles.length < 10) throw Error('Missing benchmark fixtures')
  return profiles.slice(0, 10).map(({ id }) => {
    const token = http.post(base + '/demo', JSON.stringify({ id }), { headers }).json('token')
    if (!token) throw Error('Missing demo token')
    return token
  })
}

export default function (tokens) {
  const index = (exec.vu.idInTest - 1) % tokens.length
  const options = {
    headers: { ...headers, Authorization: 'Bearer ' + tokens[index] },
    timeout: '5s',
  }
  const board = () => http.get(base + '/1/board', options)
  const before = board()
  if (check(before, { 'read feed': (r) => r.status === 200 && r.json('posts').length > 0 })) {
    const { id, saved } = before.json('posts')[0]
    const payload = JSON.stringify({ type: 'react', kind: 'save', id, active: !saved })
    const write = () => http.post(base + '/1/actions', payload, options)
    options.headers['Idempotency-Key'] = globalThis.crypto.randomUUID()
    const first = write()
    const retry = write()
    check(first, { 'saved change': (r) => r.status === 200 && r.json('ok') === true })
    check(retry, {
      'server recognized replay': (r) => r.status === 200 && r.json('replayed') === true,
    })
    const after = board()
    check(after, {
      'read own change': (r) =>
        r.status === 200 && r.json('posts').find((p) => p.id === id)?.saved === !saved,
    })
  }
  sleep(8)
}
