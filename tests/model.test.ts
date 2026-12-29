import { test, expect } from 'vitest'
import { canHost, canReview, attendance, type Role } from '../shared/model'
import { command } from '../shared/commands'
test.each<[Role | null, boolean, boolean]>([
  ['manager', true, true],
  ['moderator', true, true],
  ['organizer', true, false],
  ['resident', false, false],
  ['volunteer', false, false],
  [null, false, false],
])('role %s', (role, host, review) => {
  expect(canHost(role)).toBe(host)
  expect(canReview(role)).toBe(review)
})
test('RSVP positions and boundaries', () => {
  for (let capacity = 1; capacity <= 20; capacity++) {
    const event = {
      id: 1,
      title: 'Walk',
      place: 'Cafe',
      organizer: 1,
      starts: '',
      capacity,
      art: null,
      total: capacity,
      position: null,
    }
    expect(attendance(event)).toBe('Join waitlist')
    expect(attendance({ ...event, total: capacity - 1 })).toBe('RSVP')
    expect(attendance({ ...event, position: capacity })).toBe('Going')
    expect(attendance({ ...event, position: capacity + 1 })).toBe('Waitlisted')
  }
})
test('rejects invalid input above the reason limit for suspensions, reports and appeals', () => {
  const reason = Array.from({ length: 100 }, (_, i) => 'ref' + String(i).padStart(2, '0')).join('')
  for (const subject of [
    { type: 'ban', id: 1, days: 1 },
    { type: 'report', kind: 'post', id: 1 },
    { type: 'appeal' },
  ]) {
    expect(command.safeParse({ ...subject, reason }).success).toBe(true)
    expect(command.safeParse({ ...subject, reason: reason + '!' }).success).toBe(false)
  }
})
test.each([
  { type: 'role', id: 1, role: 'admin' },
  { type: 'message', id: -1, body: 'test' },
  { type: 'post', body: '  ', category: 'General' },
  { type: 'join', admin: true },
  { type: 'appeal', reason: 'x'.repeat(501) },
])('rejects invalid input', (input) => {
  expect(command.safeParse(input).success).toBe(false)
})
