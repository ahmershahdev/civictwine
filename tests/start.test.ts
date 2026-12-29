import { afterEach, expect, test, vi } from 'vitest'

const service = vi.hoisted(() => ({
  listen: vi.fn(),
  close: vi.fn(),
  stop: vi.fn(),
  disconnect: vi.fn(),
  end: vi.fn(),
}))

vi.mock('../server/app', () => ({ build: async () => service }))
vi.mock('../server/worker', () => ({ startWorker: () => service.stop }))
vi.mock('../server/db', () => ({
  get origin() {
    return process.env.ORIGIN
  },
  redis: { disconnect: service.disconnect },
  pool: { end: service.end },
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.resetModules()
})

test.each([
  ['http://localhost:4322', undefined, undefined, 4322, '127.0.0.1', 'SIGINT'],
  ['https://example.invalid', undefined, undefined, 4310, '127.0.0.1', 'SIGTERM'],
  ['http://localhost:4310', '4323', '0.0.0.0', 4323, '0.0.0.0', 'SIGTERM'],
] as const)(
  'binds %s and cleans up on shutdown',
  async (origin, port, bind, expectedPort, host, signal) => {
    vi.stubEnv('ORIGIN', origin)
    vi.stubEnv('PORT', port)
    vi.stubEnv('BIND', bind)
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const handlers = new Map<string, () => Promise<void>>()
    const once = process.once.bind(process)
    vi.spyOn(process, 'once').mockImplementation((event, listener) => {
      if (event !== 'SIGTERM' && event !== 'SIGINT') return once(event, listener)
      handlers.set(event, listener as () => Promise<void>)
      return process
    })
    await import('../server/start')
    expect(service.listen).toHaveBeenCalledWith({ port: expectedPort, host })
    expect(handlers.size).toBe(2)
    expect(service.stop).not.toHaveBeenCalled()
    await handlers.get(signal)!()
    expect(service.stop).toHaveBeenCalledBefore(service.close)
    expect(service.close).toHaveBeenCalledBefore(service.disconnect)
    expect(service.disconnect).toHaveBeenCalledBefore(service.end)
    expect(service.end).toHaveBeenCalledTimes(1)
  },
)
