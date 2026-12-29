import http from 'k6/http'
import { check, sleep } from 'k6'
import exec from 'k6/execution'

const target = 'http://api:4310'
const phases = [
  ['smoke', 1, 5],
  ['baseline', 5, 10],
  ['load', 10, 10],
  ['ramp', 15, 15],
  ['spike', 25, 6],
  ['steady', 5, 60],
]
const scenarios = {}
let start = 0
for (const [name, vus, seconds] of phases) {
  const common = { startTime: start + 's', gracefulStop: '3s' }
  scenarios[name] =
    name === 'ramp'
      ? {
          ...common,
          executor: 'ramping-vus',
          startVUs: 1,
          stages: [{ duration: seconds + 's', target: vus }],
        }
      : { ...common, executor: 'constant-vus', vus, duration: seconds + 's' }
  start += seconds + 4
}
export const options = {
  scenarios,
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
    ...Object.fromEntries(
      phases.map(([name]) => ['http_req_duration{scenario:' + name + '}', ['p(95)<1200']]),
    ),
  },
}
export function setup() {
  const profiles = http.get(target + '/api/config').json('profiles')
  if (!profiles || profiles.length < 10) throw Error('Seeded localhost demo required')
  return profiles.slice(0, 10).map((p) =>
    http
      .post(target + '/api/demo', JSON.stringify({ id: p.id }), {
        headers: { 'Content-Type': 'application/json', 'X-Civic': '1', 'X-Client': 'native' },
      })
      .json('token'),
  )
}
export default function (tokens) {
  const token = tokens[(exec.vu.idInTest - 1) % tokens.length]
  const result = http.get(target + '/api/1/board', {
    headers: { Authorization: 'Bearer ' + token },
    timeout: '5s',
  })
  check(result, {
    'read authorized group': (r) => r.status === 200 && Array.isArray(r.json('posts')),
  })
  sleep(3)
}
