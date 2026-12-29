import { check, type DB } from './db'
import { limit } from './limits'
import { authorize } from './read'
import { neighbor, notify } from './activities'
import { command, type Command } from '../shared/commands'
import { canReview, type Role } from '../shared/model'

type Submission = Extract<Command, { type: 'post' | 'reply' | 'request' }>

export function reviewReason(value: string) {
  const text = value
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .toLowerCase()
  if (
    /https:\/\/(?:www\.)?(?:bit\.ly|tinyurl\.com|t\.co|is\.gd|shorturl\.at)(?:[/?#\s]|$)/.test(text)
  )
    return 'Shortened link'
  const words = text.replace(/[^\p{L}\p{N}]+/gu, ' ')
  if (
    /\b(?:pay|send|buy|transfer|deposit|wire)\b.{0,60}\b(?:gift cards?|bitcoin|crypto|upfront|in advance)\b/.test(
      words,
    )
  )
    return 'Unusual payment request'
  if (
    /\b(?:post|send|share|publish|leak)\b.{0,40}\b(?:home address|phone number|bank details|passport|social security number)\b/.test(
      words,
    )
  )
    return 'Possible personal information request'
  return null
}

async function parentAuthor(db: DB, group: number, author: number, post: number) {
  const parent = (
    await db.query('select author from posts where community=$1 and id=$2 and not removed', [
      group,
      post,
    ])
  ).rows[0]
  check(parent, 404, 'The original post is no longer available.')
  if (parent.author !== author) await neighbor(db, group, author, parent.author)
  return parent.author as number
}

async function publish(
  db: DB,
  g: number,
  u: number,
  a: Submission,
  parent?: number,
  image?: Buffer,
) {
  if (a.type === 'reply') {
    await db.query('insert into replies(post,author,body) values($1,$2,$3)', [a.id, u, a.body])
    if (parent && parent !== u) await notify(db, g, parent, 'A neighbor replied to your post.')
  } else if (a.type === 'request') {
    await db.query('insert into requests(community,author,title,body) values($1,$2,$3,$4)', [
      g,
      u,
      a.title,
      a.body,
    ])
  } else {
    const post = await db.query(
      'insert into posts(community,author,body,category) values($1,$2,$3,$4) returning id',
      [g, u, a.body, a.category],
    )
    if (image) await db.query('insert into images values($1,$2)', [post.rows[0].id, image])
  }
}

export async function submit(db: DB, g: number, u: number, a: Submission, image?: Buffer) {
  const parent = a.type === 'reply' ? await parentAuthor(db, g, u, a.id) : undefined
  const text = a.type === 'request' ? a.title + ' ' + a.body : a.body
  const reason = reviewReason(text)
  check(!reason || !image, 400, 'Revise the text or remove the photo to request a review.')
  if (reason) {
    // The same author can submit to several groups at once.
    await db.query('select pg_advisory_xact_lock(741, $1)', [u])
    const open = await db.query(
      "select count(*)::int n from held_submissions where author=$1 and created>now()-interval '7 days'",
      [u],
    )
    check(
      open.rows[0].n < 5,
      429,
      'You have five submissions awaiting review. Withdraw one or wait for a decision.',
    )
  }
  await limit(u, a.type, text)
  if (!reason) return publish(db, g, u, a, parent, image)
  const result = await db.query(
    'insert into held_submissions(community,author,submission,reason) values($1,$2,$3,$4) returning id',
    [g, u, a, reason],
  )
  await notify(db, g, u, 'Your ' + a.type + ' is private pending review. ' + reason + '.')
  return { held: result.rows[0].id as number }
}

export async function decide(
  db: DB,
  g: number,
  u: number,
  role: Role,
  a: Extract<Command, { type: 'decide' | 'withdraw' }>,
) {
  if (a.type === 'decide') check(canReview(role))
  const row = (
    await db.query(
      "delete from held_submissions where community=$1 and id=$2 and created>now()-interval '7 days' and ($3::int is null or author=$3) returning author,submission",
      [g, a.id, a.type === 'withdraw' ? u : null],
    )
  ).rows[0]
  check(row, 409, 'This submission is no longer waiting for review.')
  if (a.type === 'withdraw') return
  check(row.author !== u)
  if (a.publish) {
    await authorize(db, row.author, g)
    const item = command.parse(row.submission)
    check(item.type === 'reply' || item.type === 'post' || item.type === 'request', 400)
    const parent =
      item.type === 'reply' ? await parentAuthor(db, g, row.author, item.id) : undefined
    await publish(db, g, row.author, item, parent)
  }
  await notify(
    db,
    g,
    row.author,
    a.publish
      ? 'A reviewer published your ' + row.submission.type + '.'
      : 'Your ' + row.submission.type + ' was declined. ' + a.reason,
  )
}
