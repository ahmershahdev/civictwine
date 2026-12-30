import { build } from './app'
import { origin, pool, redis } from './db'
import { startWorker } from './worker'
// Open the bounded pool before the first burst of parallel board reads.
await Promise.all(Array.from({ length: pool.options.max }, () => pool.query('select 1'))).catch(
  () => console.error(JSON.stringify({ event: 'postgres-warmup-failed' })),
)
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
