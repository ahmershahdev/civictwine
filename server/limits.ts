import { randomUUID } from 'node:crypto'
import { Failure, prefix, redis, sign } from './db'

const limits = {
  upload: [3, 600, '3 photo attempts per 10 minutes'],
  message: [3, 60, '3 messages per minute'],
  post: [4, 600, '4 posts per 10 minutes'],
  reply: [6, 60, '6 replies per minute'],
  report: [5, 600, '5 reports per 10 minutes'],
  offer: [6, 600, '6 new offers per 10 minutes'],
  request: [4, 600, '4 help requests per 10 minutes'],
  event: [4, 600, '4 event submissions per 10 minutes'],
  group: [3, 3600, '3 new groups per hour'],
} as const

export class Limited extends Failure {
  constructor(
    message: string,
    public seconds: number,
  ) {
    super(429, message + '. Try again in ' + seconds + (seconds === 1 ? ' second.' : ' seconds.'))
  }
}

// Use one clock and one atomic operation across all API instances. Negative waits
// identify duplicates, without spending another slot or extending the window.
const take = `
local t = redis.call('TIME')
local now = tonumber(t[1])*1000 + math.floor(tonumber(t[2])/1000)
local window = tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now-window)
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) then
  return tonumber(redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')[2]) + window - now
end
if ARGV[4] ~= '' then
  local wait = redis.call('PTTL', KEYS[2])
  if wait > 0 then return -wait end
  redis.call('SET', KEYS[2], '1', 'PX', 60000)
end
redis.call('ZADD', KEYS[1], now, ARGV[3])
redis.call('PEXPIRE', KEYS[1], window)
return 0
`
export async function limit(user: number, action: keyof typeof limits, text?: string) {
  const [max, seconds, description] = limits[action]
  const root = prefix + 'limits:{' + user + '}:'
  const normalized = text
    ?.normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\p{Z}\p{Cf}\s]/gu, '')
  const fingerprint = normalized ? sign(normalized) : text ? sign(text.trim()) : ''
  const wait = Number(
    await redis.eval(
      take,
      2,
      root + action,
      root + action + ':repeat:' + fingerprint,
      seconds * 1000,
      max,
      randomUUID(),
      fingerprint,
    ),
  )
  if (wait)
    throw new Limited(
      wait < 0 ? 'Repeated content blocked' : 'Limit of ' + description,
      Math.ceil(Math.abs(wait) / 1000),
    )
}
