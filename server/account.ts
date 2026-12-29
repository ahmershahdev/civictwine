import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { audit, check, pool, transaction, digest } from './db'
import { identify, session } from './session'
import { limit } from './limits'
import { line } from '../shared/commands'
export function account(app: FastifyInstance) {
  app.post('/api/groups', async (req) => {
    const u = await identify(req)
    const a = z
      .strictObject({ name: line(64), region: line(64), private: z.boolean(), rules: line(2000) })
      .parse(req.body)
    await limit(u, 'group', a.name)
    return transaction(async (db) => {
      const g = (
        await db.query(
          'insert into communities(name,region,private,rules) values($1,$2,$3,$4) returning id',
          [a.name, a.region, a.private, a.rules],
        )
      ).rows[0].id
      await db.query("insert into members(community,person,role) values($1,$2,'manager')", [g, u])
      await audit(db, u, g, 'create', req.id)
      return { id: g }
    })
  })
  app.post('/api/redeem', async (req) => {
    const u = await identify(req)
    const { code } = z.strictObject({ code: z.string().trim().length(43) }).parse(req.body)
    return transaction(async (db) => {
      const invite = (
        await db.query(
          'delete from invitations where hash=$1 and expires>now() returning community',
          [digest(code)],
        )
      ).rows[0]
      check(invite, 400, 'This invitation is invalid or expired.')
      await db.query(
        'insert into members(community,person) values($1,$2) on conflict(community,person) do update set pending=false',
        [invite.community, u],
      )
      await audit(db, u, invite.community, 'redeem', req.id)
      return { id: invite.community }
    })
  })
  app.post('/api/profile', async (req) => {
    const u = await identify(req)
    const data = z
      .strictObject({ name: line(60), region: line(64).or(z.literal('')), visible: z.boolean() })
      .parse(req.body)
    await pool.query('update people set name=$2,region=$3,visible=$4 where id=$1 and not deleted', [
      u,
      data.name,
      data.region,
      data.visible,
    ])
    return { ok: true }
  })
  app.post('/api/device', async (req) => {
    await identify(req)
    const { push } = z
      .strictObject({
        push: z
          .string()
          .regex(/^(Expo|Exponent)PushToken\[[\w-]{10,120}\]$/)
          .nullable(),
      })
      .parse(req.body)
    await pool.query('update sessions set push=$1 where hash=$2', [push, session(req)])
    return { ok: true }
  })
  app.get('/api/export', async (req) => {
    const u = await identify(req)
    return transaction(async (db) => {
      const result: Record<string, unknown> = {}
      const queries = {
        profile: 'select id,email,name,username,region,visible from people where id=$1',
        memberships: 'select community,role,pending from members where person=$1',
        posts: 'select id,community,body,created,category from posts where author=$1',
        replies: 'select post,body,created from replies where author=$1',
        messages: 'select community,body,created from messages where sender=$1',
        requests: 'select title,body,feedback from requests where author=$1',
        events: 'select title,starts,place from events where organizer=$1',
        offers: 'select request from offers where person=$1',
        rsvps: 'select event from rsvps where person=$1',
        reactions: 'select post,kind from reactions where person=$1',
        pending:
          "select community,submission,reason,created from held_submissions where author=$1 and created>now()-interval '7 days'",
        reports: 'select reason,kind,subject from reports where reporter=$1',
        relationships: 'select other,kind from relationships where actor=$1',
        notifications: 'select community,body,created,seen from notices where person=$1',
        assignments: 'select id,community,done from requests where assignee=$1',
      }
      for (const [name, sql] of Object.entries(queries))
        result[name] = (await db.query(sql, [u])).rows
      return result
    }, true)
  })
  app.post('/api/delete', async (req) => {
    const u = await identify(req)
    z.strictObject({ confirm: z.literal('DELETE') }).parse(req.body)
    await transaction(async (db) => {
      await db.query('select id from people where id=$1 for update', [u])
      // Concurrent departures must not let two managers each count the other as a successor.
      await db.query(
        'select id from communities where id in (select community from members where person=$1) order by id for update',
        [u],
      )
      check(
        !(
          await db.query(
            `select 1 from members m where person=$1 and role='manager' and not exists(select 1 from members n where n.community=m.community and n.person<>$1 and n.role='manager' and not n.pending and n.until_at is null)`,
            [u],
          )
        ).rowCount,
        409,
        'Appoint another group manager first.',
      )
      for (const sql of [
        'delete from sessions where person=$1',
        'delete from relationships where actor=$1 or other=$1',
        'delete from images using posts where post=id and author=$1',
        "update posts set removed=true,body='',art=null where author=$1",
        'delete from replies where author=$1',
        'delete from reactions where person=$1',
        'delete from messages where sender=$1 or recipient=$1',
        'delete from notices where person=$1',
        'delete from offers where person=$1',
        'delete from rsvps where person=$1 or event in (select id from events where organizer=$1)',
        'delete from events where organizer=$1',
        "update requests set removed=true,title='',body='',feedback=null where author=$1",
        'update requests set assignee=null where assignee=$1 and not done',
        'delete from reports where reporter=$1',
        'delete from members where person=$1',
        "update people set deleted=true,username=null,name='Deleted neighbor',email=null,password=null,authenticator=null,last_step=null,recovery='{}',region='',avatar=null,admin=false where id=$1",
      ])
        await db.query(sql, [u])
      await audit(db, u, null, 'delete', req.id)
    })
    return { ok: true }
  })
}
