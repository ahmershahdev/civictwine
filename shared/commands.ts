import { z } from 'zod'
import { safeText, linkError, allowedContent, moderationError } from './content'
import { categories } from './model'
export const id = z.int().positive().max(2147483647)
const evidence = (max: number) => z.string().trim().min(1).max(max).refine(safeText, linkError)
export const line = (max: number) => evidence(max).refine(allowedContent, moderationError)
const body = line(2000),
  title = line(100),
  reason = line(500)
const action = <T extends string, S extends z.ZodRawShape>(type: T, fields: S) =>
  z.strictObject({ type: z.literal(type), ...fields })
export const command = z.discriminatedUnion('type', [
  action('post', {
    body,
    category: z.enum(categories),
    image: z.string().min(1).max(2800000).optional(),
  }),
  action('react', { id, kind: z.enum(['save', 'like']), active: z.boolean() }),
  action('reply', { id, body }),
  action('remove', { id }),
  action('message', { id, body }),
  action('read', { id }),
  action('seen', {}),
  action('relationship', { id, kind: z.enum(['follow', 'block', 'clear']) }),
  action('event', {
    title,
    place: line(120),
    starts: z.iso.datetime(),
    timeZone: line(64).optional(),
    capacity: z.int().min(1).max(10000),
    weeks: z.int().min(1).max(12),
  }),
  action('rsvp', { id, going: z.boolean() }),
  action('request', { title, body }),
  action('offer', { id }),
  action('withdrawOffer', { id }),
  action('assign', { id, person: id }),
  action('complete', { id }),
  action('feedback', { id, body: line(500) }),
  action('report', {
    id,
    kind: z.enum(['message', 'post', 'reply', 'request']),
    reason: evidence(500),
  }),
  action('withdraw', { id }),
  action('decide', { id, publish: z.boolean(), reason: line(250).optional() }).refine((a) =>
    a.publish ? a.reason === undefined : !!a.reason,
  ),
  action('resolve', { id, remove: z.boolean() }),
  action('role', {
    id,
    role: z.enum(['moderator', 'resident', 'organizer', 'volunteer', 'manager']),
  }),
  action('ban', { id, reason, days: z.int().min(0).max(365) }),
  action('appeal', { reason: evidence(500) }),
  action('restore', { id }),
  action('join', {}),
  action('invite', {}),
  action('approve', { id }),
  action('reject', { id }),
  action('rules', { body }),
])
export type Command = z.infer<typeof command>
