import { test, expect } from 'vitest'
import { safeText } from '../shared/content'
import { missingPage } from '../server/missing'
test('only accepts well-formed public HTTPS links as text', () => {
  for (const value of [
    'Community dinner at 6:00 pm',
    'Directions (https://maps.example.org/park?walk=1).',
    'Hello!',
    'طریقہ https://example.org/',
  ])
    expect(safeText(value), value).toBe(true)
  for (const value of [
    '//example.org',
    'www.example.org',
    'data:text/html,test',
    'java\nscript:run()',
    'FILE:///a',
    'http://example.org',
    'https:/missing',
    'https://bad..org',
    'https://a.com:443/test',
    'https://user@a.com',
    'https://a.com/%XY',
    'https://localhost',
    'https://[::1]',
    'https://example.local',
    'https://127.1',
    'https://xn--aaa.example',
    'https://a.com\u202e',
    'https://a.com\\host',
    'https://a.com https://localhost',
  ])
    expect(safeText(value), value).toBe(false)
})
test('missing documents have no app bootstrap', () => {
  const page = missingPage(
    '<title>Feed</title><meta name="description" content="feed"><script type="module" src="/app.js"></script><div id="root"></div>',
  )
  expect(page).toContain('Back to home')
  expect(page).not.toContain('app.js')
  expect(page).not.toContain('Feed')
})
