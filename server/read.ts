import { check, sign, type DB } from './db'
import { canReview, type Board, type Home, type Review, type Role } from '../shared/model'

export async function home(db: DB, user: number): Promise<Home> {
  const {
    rows: [me],
  } = await db.query(
    'select id,name,username,avatar,region,visible,email,admin,fixture,authenticator is not null as mfa from people where id=$1 and not deleted',
    [user],
  )
  check(me, 401, 'Sign in again.')
  const groups = (
    await db.query(
      `select c.*,m.role,
 case when m.person is null then 'outside' when m.pending then 'pending'
 when m.until_at>now() then 'banned' else 'member' end status,
 case when m.until_at>now() then m.reason end reason, m.appeal,
 (select count(*)::int from members where community=c.id and not pending and (until_at is null or until_at<=now())) as count
 from communities c left join members m on m.community=c.id and m.person=$1
 where m.person is not null or not c.private order by c.id`,
      [user],
    )
  ).rows
  const blocked = (
    await db.query(
      "select id,name from relationships join people on id=other where actor=$1 and kind='block'",
      [user],
    )
  ).rows
  return { me, groups, blocked }
}
export async function authorize(db: DB, user: number, group: number): Promise<Role> {
  const member = (
    await db.query(
      'select role from members where community=$1 and person=$2 and not pending and (until_at is null or until_at<=now())',
      [group, user],
    )
  ).rows[0]
  check(member, 403, 'Active membership required.')
  return member.role
}
export async function visiblePeople(db: DB, user: number, group: number): Promise<Board['people']> {
  return (
    await db.query<Board['people'][number]>(
      `select p.id,p.name,p.username,p.avatar,case when visible then region else '' end region,m.role,
 exists(select 1 from relationships where actor=$1 and other=p.id and kind='follow') following
 from people p join members m on p.id=m.person where community=$2 and not pending and (until_at is null or until_at<=now())
 and not exists(select 1 from relationships where kind='block' and ((actor=$1 and other=p.id) or (actor=p.id and other=$1)))
 order by p.id`,
      [user, group],
    )
  ).rows
}
export async function feed(db: DB, user: number, group: number, ids: number[], before?: number) {
  return (
    await db.query(
      `select p.id,author,body,created,category,art,i.post is not null image,
 (select count(*)::int from reactions where post=p.id and kind='like' and person=any($3)) likes,
 exists(select 1 from reactions where post=p.id and person=$1 and kind='like') liked,
 exists(select 1 from reactions where post=p.id and person=$1 and kind='save') saved,
 coalesce((select json_agg(json_build_object('id',id,'author',author,'body',body) order by id)
 from replies where post=p.id and author=any($3)),'[]') replies
 from posts p left join images i on i.post=p.id where community=$2 and not removed and author=any($3) and ($4::int is null or id<$4)
 order by p.id desc limit 20`,
      [user, group, ids, before],
    )
  ).rows
}
export async function board(db: DB, user: number, group: number): Promise<Board> {
  await authorize(db, user, group)
  const people = await visiblePeople(db, user, group)
  const ids = people.map((p) => p.id)
  const posts = await feed(db, user, group, ids)
  const events = (
    await db.query(
      `select e.*, queue.total, queue.position
 from (
   select id,title,place,starts,capacity,organizer,art from events
   where community=$2 and starts>now() and organizer=any($3)
   order by starts,id limit 100
 ) e
 cross join lateral (
   select count(*)::int total,(max(n) filter(where person=$1))::int position
   from (select person,row_number() over(order by position) n from rsvps where event=e.id) ranked
 ) queue
 order by e.starts,e.id`,
      [user, group, ids],
    )
  ).rows
  const requests = (
    await db.query(
      `select id,title,body,author,assignee,done,feedback,
 array(select person from offers where request=q.id and person=any($3) and (q.author=$1 or person=$1)) offers
 from requests q where not removed and community=$2 and author=any($3) order by done,id desc limit 100`,
      [user, group, ids],
    )
  ).rows
  const messages = (
    await db.query(
      `select * from (select id,sender,recipient,body,created,seen from messages
 where community=$2 and (recipient=$1 or sender=$1) and sender=any($3) and recipient=any($3)
 order by id desc limit 200) recent order by id`,
      [user, group, ids],
    )
  ).rows
  const notices = (
    await db.query(
      'select id,body,created,seen from notices where person=$1 and community=$2 order by id desc limit 50',
      [user, group],
    )
  ).rows
  const pending = (
    await db.query(
      "select id,author,reason,created,submission from held_submissions where community=$1 and author=$2 and created>now()-interval '7 days' order by id",
      [group, user],
    )
  ).rows
  return { people, posts, events, requests, messages, notices, pending } as Board
}
export async function review(db: DB, user: number, group: number): Promise<Review> {
  check(canReview(await authorize(db, user, group)))
  const held = (
    await db.query(
      "select id,author,reason,created,submission from held_submissions where community=$1 and author<>$2 and created>now()-interval '7 days' order by id limit 50",
      [group, user],
    )
  ).rows
  const members = (
    await db.query(
      `select id,name,username,role,pending,coalesce(not isfinite(until_at),false) permanent,case when until_at>now() then reason end reason,appeal
 from members join people on id=person where community=$1 order by pending desc,id`,
      [group],
    )
  ).rows
  const reports = (
    await db.query(
      `select id,kind,subject,target,reason,exists (select 1 from reports mine where mine.community=r.community and mine.kind=r.kind and mine.subject=r.subject and mine.reporter=$2 and not mine.resolved) submitted,case kind
 when 'post' then (select body from posts where id=subject)
 when 'reply' then (select body from replies where id=subject)
 when 'message' then (select body from messages where id=subject)
 when 'request' then (select title||' '||body from requests where id=subject) end content
 from reports r where community=$1 and target<>$2 and not resolved order by id`,
      [group, user],
    )
  ).rows
  const audit = (
    await db.query(
      "select id,actor,action,request,target,created,seal from audit where community=$1 and (action=any($2) or action like 'role:%') order by id desc limit 40",
      [
        group,
        [
          'ban',
          'restore',
          'remove',
          'approve',
          'role',
          'resolve',
          'rules',
          'reject',
          'publish',
          'decline',
          'withdraw',
        ],
      ],
    )
  ).rows
  const stats = (
    await db.query(
      'select (select count(*)::int from posts where community=$1 and not removed) posts,(select count(*)::int from events where community=$1) events,(select count(*)::int from requests where community=$1 and not removed) requests',
      [group],
    )
  ).rows[0]
  const history = audit.map(({ id, actor, action, request, target, created, seal }) => ({
    id,
    actor,
    action,
    target,
    created,
    verified: seal === sign(JSON.stringify([actor, group, action, request, target])),
  }))
  return { held, members, reports, audit: history, stats }
}
