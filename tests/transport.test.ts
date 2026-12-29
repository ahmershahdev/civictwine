import { randomUUID } from 'node:crypto'
import { beforeAll, afterAll, afterEach, expect, test, vi } from 'vitest'

const mail = vi.hoisted(() => ({ sendMail: vi.fn(), transport: vi.fn() }))
vi.mock('nodemailer', () => ({ createTransport: mail.transport }))
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return {
    ...actual,
    existsSync: (path: string) =>
      path !== '.env' && path !== 'dist/index.html' && actual.existsSync(path),
  }
})
let app: Awaited<ReturnType<typeof import('../server/app').build>>
beforeAll(async () => {
  vi.stubEnv('DEMO', '0')
  vi.stubEnv('ORIGIN', 'https://example.invalid')
  vi.stubEnv('BLOCKED_PASSWORD_DIGESTS', undefined)
  mail.transport.mockReturnValue({ sendMail: mail.sendMail })
  const { build } = await import('../server/app')
  app = await build()
})
afterEach(() => vi.clearAllMocks())
afterAll(async () => {
  await app.close()
  const { redis, pool } = await import('../server/db')
  redis.disconnect()
  await pool.end()
  vi.unstubAllEnvs()
})

test('HTTPS API-only mode disables demo entry and enforces strict transport', async () => {
  const config = await app.inject('/api/config')
  expect(config.json()).toEqual({ demo: false, profiles: [] })
  expect(config.headers['strict-transport-security']).toContain('max-age=31536000')
  expect((await app.inject('/')).statusCode).toBe(404)
  expect(
    (
      await app.inject({
        url: '/api/demo',
        method: 'POST',
        headers: { origin: 'https://example.invalid', 'x-civic': '1' },
        payload: { id: 1 },
      })
    ).statusCode,
  ).toBe(404)
})

function challenge() {
  return app.inject({
    method: 'POST',
    url: '/api/challenge',
    headers: { origin: 'https://example.invalid', 'x-civic': '1' },
    payload: {
      mode: 'register',
      name: 'Local tester',
      email: randomUUID() + '@example.org',
      password: randomUUID(),
    },
  })
}

test.each([
  ['smtps://sender:secret@mailer.invalid', 465, true],
  ['smtp://mailer.invalid', 587, false],
  ['smtp://mailer.invalid:465', 465, true],
  ['smtp://mailer.invalid:2525', 2525, false],
] as const)(
  'verification via %s never exposes the code to a browser',
  async (url, port, secure) => {
    vi.stubEnv('SMTP_URL', url)
    vi.stubEnv('MAIL_FROM', 'sender@example.invalid')
    const result = await challenge()
    expect(result.statusCode).toBe(200)
    expect(Object.keys(result.json())).toEqual(['challenge'])
    expect(mail.transport).toHaveBeenCalledWith(
      expect.objectContaining({
        port,
        secure,
        host: 'mailer.invalid',
        requireTLS: true,
        tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
        auth: url.includes('@') ? { user: 'sender', pass: 'secret' } : undefined,
      }),
    )
    expect(mail.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ text: expect.stringMatching(/code is \d{8}/) }),
    )
  },
)

test('refuses missing or invalid mail configuration without sending', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    for (const [url, from] of [
      [undefined, undefined],
      ['smtp://mailer.invalid', undefined],
      ['https://mailer.invalid', 'sender@example.invalid'],
    ]) {
      vi.stubEnv('SMTP_URL', url)
      vi.stubEnv('MAIL_FROM', from)
      expect((await challenge()).statusCode).toBe(503)
    }
    expect(mail.transport).not.toHaveBeenCalled()
  } finally {
    log.mockRestore()
  }
})

test('malformed password policy fails at initialization', async () => {
  vi.stubEnv('BLOCKED_PASSWORD_DIGESTS', 'invalid')
  const { auth } = await import('../server/auth')
  expect(() => auth(app)).toThrow('Invalid blocked password list')
})
