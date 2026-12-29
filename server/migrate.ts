import { readFile, readdir } from 'node:fs/promises'
import { pool, transaction, digest } from './db'
try {
  await transaction(async (db) => {
    await db.query('select pg_advisory_xact_lock(745923)')
    await db.query(
      'create table if not exists migrations(name text primary key, checksum text not null)',
    )
    for (const name of (await readdir('server/sql')).sort()) {
      const sql = await readFile('server/sql/' + name, 'utf8')
      const row = (await db.query('select checksum from migrations where name=$1', [name])).rows[0]
      if (row) {
        if (row.checksum !== digest(sql)) throw Error('Applied migration changed: ' + name)
        continue
      }
      await db.query(sql)
      await db.query('insert into migrations values($1,$2)', [name, digest(sql)])
    }
  })
} finally {
  await pool.end()
}
