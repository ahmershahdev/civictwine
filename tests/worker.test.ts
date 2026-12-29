import { afterEach, expect, test, vi } from 'vitest'
import { dispatch, startWorker } from '../server/worker'

const { query } = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('../server/db', () => ({ pool: { query } }))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  query.mockReset()
})

test('push is generic, skips seen notices and leaves failed deliveries for retry', async () => {
  vi.stubEnv('PUSH_ENABLED', '1')
  const send = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true })
  vi.stubGlobal('fetch', send)
  const recipients = { rowCount: 1, rows: [{ push: 'local-test' }] }
  query
    .mockResolvedValueOnce({
      rows: [1, 2, 3].map((id) => ({ id, person: 5, community: 2, seen: id === 3 })),
    })
    .mockResolvedValueOnce(recipients)
    .mockResolvedValueOnce(recipients)
    .mockResolvedValueOnce({})
    .mockResolvedValueOnce(recipients)
    .mockResolvedValueOnce({})
  await dispatch()
  expect(send).toHaveBeenCalledTimes(2)
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual([
    { to: 'local-test', title: 'Civictwine', body: 'New neighborhood activity' },
  ])
  expect(
    query.mock.calls.filter(([sql]) => sql.includes('retry=null')).map(([, args]) => args[0]),
  ).toEqual([2, 3])
})

test('dispatch cannot overlap, transient failures recover and retention stops on shutdown', async () => {
  vi.useFakeTimers()
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  let release!: () => void
  query
    .mockImplementationOnce(
      () =>
        new Promise<{ rows: [] }>((resolve) => {
          release = () => resolve({ rows: [] })
        }),
    )
    .mockRejectedValueOnce(Error('unavailable'))
    .mockResolvedValue({ rows: [] })
  const stop = startWorker()
  try {
    await vi.advanceTimersByTimeAsync(15000)
    expect(query).toHaveBeenCalledTimes(1)
    release()
    await vi.advanceTimersByTimeAsync(15000)
    expect(report).toHaveBeenCalledWith('Notification worker unavailable')
    expect(query).toHaveBeenCalledTimes(4)
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('delete from held_submissions')) throw Error('offline')
      return { rows: [] }
    })
    await vi.advanceTimersByTimeAsync(3600000)
    expect(report).toHaveBeenCalledWith('Retention job unavailable')
  } finally {
    stop()
  }
  expect(vi.getTimerCount()).toBe(0)
})
