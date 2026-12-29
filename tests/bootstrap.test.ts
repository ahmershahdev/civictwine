import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { expect, test, vi } from 'vitest'

test('empty installation, repeat migration, demo reseed and checksum refusal', async () => {
  const connection = new URL(process.env.DATABASE_URL!)
  expect(connection.pathname).toMatch(/^\/civic_test_[a-f0-9]+$/)
  const schema = 'bootstrap_' + randomUUID().replaceAll('-', '')
  const admin = new pg.Client({ connectionString: connection.toString() })
  await admin.connect()
  try {
    await admin.query('create schema ' + schema)
    await admin.query('set search_path to ' + schema)
    connection.searchParams.set('options', '-c search_path=' + schema)
    vi.stubEnv('DATABASE_URL', connection.toString())
    for (let i = 0; i < 2; i++) {
      vi.resetModules()
      await import('../server/migrate')
      vi.resetModules()
      await import('../server/seed')
      expect(
        (await admin.query('select count(*)::int n from people where fixture')).rows[0].n,
      ).toBe(12)
      expect((await admin.query('select count(*)::int n from held_submissions')).rows[0].n).toBe(0)
    }
    await admin.query("update migrations set checksum='outdated' where name='004_review.sql'")
    vi.resetModules()
    await expect(import('../server/migrate')).rejects.toThrow(
      'Applied migration changed: 004_review.sql',
    )
  } finally {
    vi.unstubAllEnvs()
    await admin.query('drop schema if exists ' + schema + ' cascade')
    await admin.end()
  }
})
