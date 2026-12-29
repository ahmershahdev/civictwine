import { submit, decide, reviewReason } from './moderation'
import { limit } from './limits'
import { audit, check, digest, token, transaction, type DB } from './db'
import { authorize, visiblePeople } from './read'
import { activities, neighbor, notify } from './activities'
import { canReview, type Role } from '../shared/model'
import type { Command } from '../shared/commands'

const conflict = 'This item has changed. Refresh and try again.'
async function manage(
  db: DB,
  g: number,
  u: number,
  role: Role,
  a: Extract<
    Command,
    { type: 'ban' | 'restore' | 'role' | 'approve' | 'reject' | 'resolve' | 'rules' | 'invite' }
  >,
) {
  check(canReview(role))
  if (a.type === 'invite') {
    const code = token()
    await db.query("insert into invitations values($1,$2,now()+interval '1 day')", [
      digest(code),
      g,
    ])
    return { code }
  }
  if (a.type === 'rules') {
    check(role === 'manager')
    await db.query('update communities set rules=$2 where id=$1', [g, a.body])
    return
  }
  if (a.type === 'resolve') {
    const report = (
      await db.query(
        'update reports set resolved=true where community=$1 and id=$2 and not resolved returning *',
        [g, a.id],
      )
    ).rows[0]
    check(report, 409, conflict)
    check(
      report.target !== u && report.reporter !== u,
      403,
      'Another reviewer must decide this report.',
    )
    check(
      !(
        await db.query(
          'select 1 from reports where community=$1 and kind=$2 and subject=$3 and reporter=$4 and not resolved',
          [g, report.kind, report.subject, u],
        )
      ).rowCount,
      403,
      'Another reviewer must decide this report.',
    )
    if (a.remove) {
      const removal = {
        post: 'update posts set removed=true where id=$1',
        reply: 'delete from replies where id=$1',
        request: "update requests set title='[Removed]',body='',removed=true where id=$1",
        message: "update messages set body='[Removed]' where id=$1",
      } as const
      await db.query(removal[report.kind as keyof typeof removal], [report.subject])
      const others = await db.query(
        'update reports set resolved=true where community=$1 and kind=$2 and subject=$3 and not resolved returning reporter',
        [g, report.kind, report.subject],
      )
      for (const { reporter } of others.rows)
        await notify(db, g, reporter, 'A moderator reviewed your report.')
    }
    await notify(db, g, report.reporter, 'A moderator reviewed your report.')
    return
  }
  const target = (
    await db.query(
      'select role,pending,until_at>now() suspended,not isfinite(until_at) permanent from members where community=$1 and person=$2 for update',
      [g, a.id],
    )
  ).rows[0]
  check(
    target &&
      a.id !== u &&
      target.role !== 'manager' &&
      (target.role !== 'moderator' || role === 'manager'),
  )
  const pair = [g, a.id]
  if (a.type === 'approve' || a.type === 'reject') {
    check(target.pending, 409, conflict)
    await db.query(
      a.type === 'approve'
        ? 'update members set pending=false where community=$1 and person=$2'
        : 'delete from members where community=$1 and person=$2',
      pair,
    )
    return
  }
  check(!target.pending)
  if (a.type === 'role') {
    check(role === 'manager')
    check(!target.suspended, 409, 'Restore membership before assigning a role.')
    await db.query('update members set role=$3 where community=$1 and person=$2', [...pair, a.role])
  } else if (a.type === 'ban') {
    check(role === 'manager' || (a.days > 0 && a.days <= 30 && !target.suspended))
    await db.query(
      `update members set reason=$3,appeal=null,until_at=case when $4::int=0 then 'infinity'::timestamptz else now()+$4::int*interval '1 day' end where community=$1 and person=$2`,
      [...pair, a.reason, a.days],
    )
    const promoted = await db.query(
      `with queue as (
        select event,person,capacity,row_number() over(partition by event order by position) n
        from rsvps join events on id=event where community=$1 and starts>now()
      ) select person from queue q where n=capacity+1 and exists (
        select 1 from queue r where r.event=q.event and r.person=$2 and r.n<=r.capacity
      )`,
      pair,
    )
    for (const row of promoted.rows)
      await notify(db, g, row.person, 'A spot opened up. Your RSVP is confirmed.')
    await db.query(
      'delete from rsvps using events where event=id and community=$1 and person=$2',
      pair,
    )
    await db.query(
      'delete from offers using requests where request=id and community=$1 and person=$2',
      pair,
    )
    const released = await db.query(
      'update requests set assignee=null where community=$1 and assignee=$2 and not done and not removed returning author',
      pair,
    )
    for (const row of released.rows)
      await notify(db, g, row.author, 'Your request is open for offers again.')
  } else {
    check(role === 'manager' || !target.permanent)
    check(target.suspended, 409, conflict)
    await db.query(
      'update members set until_at=null,reason=null,appeal=null where community=$1 and person=$2',
      pair,
    )
  }
}
async function apply(db: DB, u: number, g: number, a: Command, image?: Buffer) {
  const group = (await db.query('select private from communities where id=$1 for update', [g]))
    .rows[0]
  check(group)
  if (a.type === 'join') {
    check(!group.private)
    await db.query(
      'insert into members(community,person,pending) values($1,$2,true) on conflict do nothing',
      [g, u],
    )
    return
  }
  if (a.type === 'appeal') {
    check(
      (
        await db.query(
          'update members set appeal=$3 where community=$1 and person=$2 and until_at>now() and appeal is null',
          [g, u, a.reason],
        )
      ).rowCount,
    )
    return
  }
  const role = await authorize(db, u, g)
  switch (a.type) {
    case 'ban':
    case 'restore':
    case 'approve':
    case 'reject':
    case 'rules':
    case 'invite':
    case 'role':
    case 'resolve':
      return manage(db, g, u, role, a)
    case 'decide':
    case 'withdraw':
      return decide(db, g, u, role, a)
    case 'request':
    case 'post':
    case 'reply':
      return submit(db, g, u, a, image)
    case 'remove':
    case 'react': {
      const post = (
        await db.query('select author from posts where id=$1 and community=$2 and not removed', [
          a.id,
          g,
        ])
      ).rows[0]
      check(post, 404, 'Post unavailable.')
      if (a.type === 'remove') {
        check(post.author === u || canReview(role))
        if (post.author !== u)
          check(
            !(
              await db.query(
                "select 1 from reports where community=$1 and kind='post' and subject=$2 and reporter=$3 and not resolved",
                [g, a.id, u],
              )
            ).rowCount,
            403,
            'Another reviewer must decide this report.',
          )
        await db.query('update posts set removed=true where id=$1', [a.id])
        return
      }
      if (post.author !== u) await neighbor(db, g, u, post.author)
      await db.query(
        a.active
          ? 'insert into reactions values($1,$2,$3) on conflict do nothing'
          : 'delete from reactions where post=$1 and person=$2 and kind=$3',
        [a.id, u, a.kind],
      )
      return
    }
    case 'relationship':
      if (a.kind === 'clear')
        await db.query('delete from relationships where actor=$1 and other=$2', [u, a.id])
      else {
        await neighbor(db, g, u, a.id)
        await db.query(
          'insert into relationships values($1,$2,$3) on conflict(actor,other) do update set kind=excluded.kind',
          [u, a.id, a.kind],
        )
        if (a.kind === 'block')
          await db.query(
            "delete from relationships where actor=$1 and other=$2 and kind='follow'",
            [a.id, u],
          )
      }
      return
    case 'message':
      await neighbor(db, g, u, a.id)
      check(
        !reviewReason(a.body),
        400,
        'Please revise this message. Remove shortened links or requests for payment or personal details.',
      )
      await limit(u, 'message', a.body)
      await db.query('insert into messages(community,sender,recipient,body) values($1,$2,$3,$4)', [
        g,
        u,
        a.id,
        a.body,
      ])
      await notify(db, g, a.id, 'You have a new message.')
      return
    case 'read':
      await db.query(
        'update messages set seen=true where community=$1 and recipient=$2 and sender=$3',
        [g, u, a.id],
      )
      return
    case 'seen':
      await db.query('update notices set seen=true where community=$1 and person=$2', [g, u])
      return
    case 'report': {
      const sources = {
        post: 'select author from posts where community=$1 and id=$2 and not removed',
        reply:
          'select r.author from replies r join posts p on p.id=r.post where community=$1 and r.id=$2 and not p.removed',
        message:
          'select sender as author from messages where community=$1 and id=$2 and recipient=$3',
        request: 'select author from requests where community=$1 and id=$2 and not removed',
      }
      const target = (
        await db.query(sources[a.kind], a.kind === 'message' ? [g, a.id, u] : [g, a.id])
      ).rows[0]
      check(
        target &&
          target.author !== u &&
          (await visiblePeople(db, u, g)).some((p) => p.id === target.author),
      )
      await limit(u, 'report')
      await db.query(
        'insert into reports(community,reporter,kind,subject,target,reason) values($1,$2,$3,$4,$5,$6) on conflict do nothing',
        [g, u, a.kind, a.id, target.author, a.reason],
      )
      return
    }
    default:
      return activities(db, g, u, role, a)
  }
}
export async function execute(
  user: number,
  group: number,
  action: Command,
  operation: string,
  request: string,
  image?: Buffer,
) {
  return transaction(async (db) => {
    const fingerprint = digest(JSON.stringify([group, action]))
    const added = await db.query(
      'insert into receipts(person,operation,fingerprint) values($1,$2,$3) on conflict do nothing',
      [user, operation, fingerprint],
    )
    if (!added.rowCount) {
      check(
        (
          await db.query(
            'select 1 from receipts where person=$1 and operation=$2 and fingerprint=$3',
            [user, operation, fingerprint],
          )
        ).rowCount,
        409,
        conflict,
      )
      return { replayed: true }
    }
    const result = await apply(db, user, group, action, image)
    const description =
      result && 'held' in result
        ? 'hold:' + action.type
        : action.type === 'decide'
          ? action.publish
            ? 'publish'
            : 'decline'
          : action.type === 'role'
            ? 'role:' + action.role
            : action.type
    await audit(
      db,
      user,
      group,
      description,
      request,
      result && 'held' in result ? result.held : 'id' in action ? action.id : undefined,
    )
    return result ?? { ok: true }
  })
}
