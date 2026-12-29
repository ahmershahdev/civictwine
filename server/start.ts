import { build } from './app'
import { origin, pool, redis } from './db'
import { startWorker } from './worker'
const app = await build()
await app.listen({
  port: Number(process.env.PORT ?? new URL(origin).port) || 4310,
  host: process.env.BIND ?? '127.0.0.1',
})
console.log('Civictwine running at ' + origin)
const stop = startWorker()
async function shutdown() {
  stop()
  await app.close()
  redis.disconnect()
  await pool.end()
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
