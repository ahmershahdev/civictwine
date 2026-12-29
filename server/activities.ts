import { canHost, type Role } from '../shared/model'
import type { Command } from '../shared/commands'
import { check, type DB } from './db'
import { limit } from './limits'
import { authorize } from './read'

export async function notify(db: DB, group: number, person: number, body: string) {
  await db.query('insert into notices(community,person,body) values($1,$2,$3)', [
    group,
    person,
    body,
  ])
}
export async function neighbor(db: DB, group: number, user: number, other: number) {
  check(user !== other)
  await authorize(db, other, group)
  check(
    !(
      await db.query(
        "select 1 from relationships where kind='block' and ((actor=$1 and other=$2) or (actor=$2 and other=$1))",
        [user, other],
      )
    ).rowCount,
  )
}
export async function activities(
  db: DB,
  g: number,
  u: number,
  role: Role,
  a: Extract<
    Command,
    { type: 'event' | 'rsvp' | 'offer' | 'withdrawOffer' | 'assign' | 'complete' | 'feedback' }
  >,
) {
  if (a.type === 'event') {
    check(canHost(role))
    check(Date.parse(a.starts) > Date.now(), 400, 'Choose a future start time.')
    const zone = a.timeZone ?? 'UTC'
    if (zone !== 'UTC') {
      const valid = await db.query('select 1 from pg_timezone_names where name=$1', [zone])
      check(valid.rowCount, 400, 'Choose a valid time zone.')
    }
    await limit(u, 'event', a.title + ' ' + a.starts)
    // Repeat in the organizer's calendar so a daylight-saving change preserves local time.
    await db.query(
      `insert into events(community,organizer,title,place,starts,capacity)
 select $1,$2,$3,$4,case when n=0 then $5::timestamptz
 else (($5::timestamptz at time zone $8) + interval '7 days'*n) at time zone $8 end,
 $6 from generate_series(0,$7::int-1) n`,
      [g, u, a.title, a.place, a.starts, a.capacity, a.weeks, zone],
    )
    return
  }
  if (a.type === 'rsvp') {
    const event = (
      await db.query(
        'select capacity,organizer from events where community=$1 and id=$2 and starts>now() for update',
        [g, a.id],
      )
    ).rows[0]
    check(event, 409, 'This event is no longer open.')
    if (event.organizer !== u) await neighbor(db, g, u, event.organizer)
    // Queue position determines admission. Cancellation automatically promotes the next person.
    if (a.going) {
      const added = await db.query(
        'insert into rsvps(event,person) values($1,$2) on conflict do nothing',
        [a.id, u],
      )
      if (added.rowCount) {
        const n = (await db.query('select count(*)::int n from rsvps where event=$1', [a.id]))
          .rows[0].n
        await notify(
          db,
          g,
          u,
          n <= event.capacity ? 'Your RSVP is confirmed.' : 'You joined the waitlist.',
        )
      }
    } else {
      const queue = (
        await db.query('select person from rsvps where event=$1 order by position limit $2', [
          a.id,
          event.capacity + 1,
        ])
      ).rows.map((r) => r.person)
      await db.query('delete from rsvps where event=$1 and person=$2', [a.id, u])
      if (queue[event.capacity] && queue.slice(0, event.capacity).includes(u))
        await notify(db, g, queue[event.capacity], 'A spot opened up. Your RSVP is confirmed.')
    }
    return
  }
  const task = (
    await db.query(
      'select * from requests where not removed and community=$1 and id=$2 for update',
      [g, a.id],
    )
  ).rows[0]
  check(task, 404, 'Request unavailable.')
  if (a.type === 'offer') {
    await neighbor(db, g, u, task.author)
    check(!task.assignee, 409, 'This request is already taken.')
    if (
      (await db.query('insert into offers values($1,$2) on conflict do nothing', [a.id, u]))
        .rowCount
    ) {
      await limit(u, 'offer')
      await notify(db, g, task.author, 'Someone offered to help.')
    }
  } else if (a.type === 'withdrawOffer') {
    check(!task.assignee && !task.done, 409, 'This request has already been assigned.')
    const removed = await db.query('delete from offers where request=$1 and person=$2', [
      task.id,
      u,
    ])
    check(removed.rowCount, 409, 'You have no pending offer on this request.')
    await notify(db, g, task.author, 'A volunteer withdrew their offer to help.')
  } else if (a.type === 'assign') {
    check(task.author === u)
    await neighbor(db, g, u, a.person)
    check(
      !task.assignee &&
        (await db.query('select 1 from offers where request=$1 and person=$2', [a.id, a.person]))
          .rowCount,
      409,
      'Choose an available offer.',
    )
    await db.query('update requests set assignee=$1 where id=$2', [a.person, a.id])
    await notify(db, g, a.person, 'Your offer to help was accepted.')
  } else if (a.type === 'complete') {
    check(task.assignee === u && !task.done)
    await db.query('update requests set done=true where id=$1', [a.id])
    await notify(db, g, task.author, 'Your volunteer marked the request complete.')
  } else {
    check(task.author === u && task.done && !task.feedback)
    await db.query('update requests set feedback=$1 where id=$2', [a.body, a.id])
  }
}
