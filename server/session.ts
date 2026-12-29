import type { FastifyRequest } from 'fastify'
import { secure, pool, check, digest } from './db'
export const name = secure ? '__Host-civic' : 'civic'
export const cookie = { httpOnly: true, secure, sameSite: 'strict' as const, path: '/' }
export const session = (req: FastifyRequest) =>
  digest(req.headers.authorization?.replace(/^Bearer /, '') ?? req.cookies[name] ?? '')
export async function identify(req: FastifyRequest) {
  const person = (
    await pool.query('select person from sessions where hash=$1 and expires>now()', [session(req)])
  ).rows[0]?.person
  check(person, 401, 'Sign in to continue.')
  return person as number
}
