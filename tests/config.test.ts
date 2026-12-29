import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  vi.resetModules()
})

test.each([
  ['1', 'http://demo.example.org:4310', 'Use HTTPS'],
  ['1', 'https://localhost:4310', 'Use HTTPS'],
  ['0', 'http://localhost:4310', 'Use HTTPS'],
  ['0', '', 'Missing ORIGIN'],
])('rejects invalid demo mode %s and origin %s', async (demo, origin, message) => {
  vi.stubEnv('DEMO', demo)
  vi.stubEnv('ORIGIN', origin)
  await expect(import('../server/db')).rejects.toThrow(message)
})

test('refuses short signing keys', async () => {
  vi.stubEnv('AUDIT_SECRET', 'test')
  await expect(import('../server/db')).rejects.toThrow('Short audit key')
})

test('HTTPS sessions use a host-only secure cookie and lost connections log no credentials', async () => {
  vi.stubEnv('DEMO', '0')
  vi.stubEnv('ORIGIN', 'https://example.invalid')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { cookie, name } = await import('../server/session')
  const { pool, redis } = await import('../server/db')
  try {
    expect(name).toBe('__Host-civic')
    expect(cookie).toEqual({ httpOnly: true, secure: true, sameSite: 'strict', path: '/' })
    pool.emit('error', new Error('private connection details'))
    redis.emit('error', new Error('private connection details'))
    expect(log.mock.calls).toEqual([
      [JSON.stringify({ event: 'postgres-connection-lost' })],
      [JSON.stringify({ event: 'redis-connection-lost' })],
    ])
  } finally {
    redis.disconnect()
    await pool.end()
  }
})
