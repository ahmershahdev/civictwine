import { pool } from './db'
export async function dispatch() {
  const jobs =
    await pool.query(`update notices set attempts=attempts+1,retry=now()+interval '1 minute'
 where id in (select id from notices where retry<=now() and attempts<5 order by retry limit 20 for update skip locked)
 returning id,person,community,seen`)
  for (const job of jobs.rows) {
    const recipients = await pool.query(
      `select push from sessions s join members m on m.person=s.person
 where s.person=$1 and community=$2 and push is not null and expires>now() and not pending and (until_at is null or until_at<=now())`,
      [job.person, job.community],
    )
    if (!job.seen && recipients.rowCount && process.env.PUSH_ENABLED === '1') {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          recipients.rows.map((r) => ({
            to: r.push,
            title: 'Civictwine',
            body: 'New neighborhood activity',
          })),
        ),
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) continue
    }
    await pool.query('update notices set retry=null where id=$1', [job.id])
  }
}
export function startWorker() {
  let running = false
  const jobs = setInterval(async () => {
    if (running) return
    running = true
    try {
      await dispatch()
    } catch {
      console.error('Notification worker unavailable')
    } finally {
      running = false
    }
  }, 5000)
  const purge = setInterval(async () => {
    try {
      await pool.query(
        "delete from held_submissions where created<=now()-interval '7 days';delete from sessions where expires<now();delete from invitations where expires<now();delete from receipts where created<now()-interval '30 days';delete from notices where created<now()-interval '90 days'",
      )
    } catch {
      console.error('Retention job unavailable')
    }
  }, 3600000)
  return () => {
    clearInterval(jobs)
    clearInterval(purge)
  }
}
