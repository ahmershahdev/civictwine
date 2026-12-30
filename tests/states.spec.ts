import type { Page, Locator } from '@playwright/test'
import { test, expect } from './browser'
import type { Board, Home, Review, Role } from '../shared/model'

const created = '2024-01-01T12:00:00Z'

test('a failed workspace load offers a retry', async ({ page }) => {
  await page.route('**/api/config', (r) => r.fulfill({ json: { demo: false, profiles: [] } }))
  await page.route('**/api/home', (r) => r.fulfill({ status: 503, json: { error: 'Unavailable' } }))
  await page.goto('/')
  await expect(page.getByRole('heading')).toHaveText('Couldn’t connect')
  await expect(button(page, 'Try again')).toBeVisible()
})

test('an expired session can start password reset or return to sign-in', async ({ page }) => {
  await page.route('**/api/config', (r) => r.fulfill({ json: { demo: false, profiles: [] } }))
  await page.route('**/api/home', (r) => r.fulfill({ status: 401, json: { error: 'Expired' } }))
  await page.route('**/api/challenge', (r) => r.fulfill({ json: { challenge: 'test' } }))
  await page.goto('/')
  await button(page, 'Create account').click()
  await button(page, 'Sign in').click()
  await button(page, 'Forgot password?').click()
  await expect(page.getByRole('heading')).toHaveText('Reset your password')
  await button(page, 'Sign in').click()
  await expect(page.getByRole('heading')).toHaveText('Welcome back')
  await button(page, 'Forgot password?').click()
  await page.getByLabel('Email').fill('ari@example.invalid')
  await page.getByLabel('New password').fill('fictional test password')
  await button(page, 'Continue').click()
  await expect(page.getByLabel('Authenticator or recovery code')).toBeVisible()
  await expect(page.getByText(/Local demo code/)).toHaveCount(0)
  await button(page, 'Start over').click()
  await expect(page.getByLabel('Email')).toBeEmpty()
})

test('composer entry points focus their respective inputs and keyboard dismissal works', async ({
  page,
}) => {
  const state = fixture()
  state.board.notices.push({ id: 1, body: 'Your request was approved.', created, seen: true })
  state.board.posts.push({
    id: 1,
    author: 1,
    category: 'General',
    body: 'First update',
    created,
    art: null,
    image: false,
    likes: 0,
    liked: false,
    saved: false,
    replies: [],
  })
  await open(page, state)
  const main = page.locator('main')
  const dialog = page.getByRole('dialog')
  await button(main, 'Photo').click()
  await expect(dialog.locator('input[type=file]')).toBeFocused()
  await page.keyboard.press('Escape')
  await main.locator('.prompt').click()
  await expect(dialog.locator('textarea')).toBeFocused()
  await page.keyboard.press('Escape')
  await button(main, 'Post options').evaluate((el) => {
    const icon = el.querySelector('svg')!
    icon.setAttribute('tabindex', '0')
    icon.focus()
    if (!(el instanceof HTMLButtonElement)) throw Error('Expected a post options button')
    el.click()
  })
  await expect(button(dialog, 'Remove post')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await button(page, 'Neighbors').click()
  await expect(main).toContainText('Bo')
  await expect(main.getByText('resident', { exact: true })).toHaveCount(3)
  await button(page, 'Notifications').click()
  await expect(main).toContainText('Read ·')
})
const button = (root: Page | Locator, name: string) =>
  root.getByRole('button', { name, exact: true })
function fixture(role: Role = 'resident') {
  const people = ['Ari', 'Bo', 'Cam'].map((name, index) => ({
    name,
    id: index + 1,
    username: name.toLowerCase(),
    avatar: null,
    following: false,
    region: '',
    role: index === 0 ? role : ('resident' as Role),
  }))
  const home: Home = {
    me: {
      ...people[0],
      email: 'ari@example.invalid',
      fixture: true,
      visible: false,
      admin: false,
      mfa: false,
    },
    blocked: [],
    groups: [
      {
        id: 1,
        name: 'Garden',
        count: 3,
        private: false,
        art: null,
        region: 'Portland',
        rules: 'Be kind.',
        status: 'member',
        role,
        reason: null,
        appeal: null,
      },
    ],
  }
  const board: Board = {
    people,
    events: [],
    requests: [],
    notices: [],
    messages: [],
    pending: [],
    posts: [],
  }
  const review: Review = {
    audit: [],
    reports: [],
    members: people.map((p) => ({
      ...p,
      reason: null,
      appeal: null,
      permanent: false,
      pending: false,
    })),
    held: [],
    stats: { posts: 0, requests: 0, events: 0 },
  }
  return { home, board, review }
}
async function open(page: Page, { home, board, review }: ReturnType<typeof fixture>) {
  await page.route('**/api/config', (r) => r.fulfill({ json: { demo: false, profiles: [] } }))
  await page.route('**/api/home', (r) => r.fulfill({ json: home }))
  await page.route('**/api/1/updates', (r) => r.fulfill({ status: 204 }))
  await page.route('**/api/1/board', (r) => r.fulfill({ json: board }))
  await page.route('**/api/1/review', (r) => r.fulfill({ json: review }))
  await page.goto('/')
  await expect(page.getByRole('main').getByText('All posts')).toBeVisible()
}

test('a moderator sees pending, permanent and former members and can recover from outages', async ({
  page,
}) => {
  const f = fixture('moderator')
  f.review.members[1].reason = 'Temporary pause'
  f.review.members[1].appeal = 'Please reconsider'
  f.review.members[2].permanent = true
  f.review.members[2].reason = 'Permanent suspension'
  f.review.members.push({ ...f.review.members[0], id: 4, name: 'Dev', role: 'moderator' })
  f.review.audit.push(
    { id: '1', actor: 9, target: 8, action: 'ban', created, verified: false },
    { id: '2', actor: 1, target: 43, action: 'decline', created, verified: true },
  )
  f.review.reports.push({
    id: 1,
    kind: 'post',
    reason: 'Duplicate',
    subject: 1,
    target: 2,
    content: 'Check this',
    submitted: true,
  })
  f.review.held.push({
    id: 43,
    author: 7,
    reason: 'Shortened link',
    created,
    submission: { type: 'request', title: 'Carry plants', body: 'Meet here' },
  })
  await open(page, f)
  const main = page.locator('main')
  await page.route('**/api/1/review', (r) => r.abort(), { times: 1 })
  await button(page, 'Moderation').click()
  await button(main, 'Retry loading reports').click()
  await expect(main).toContainText('Another moderator must review')
  await expect(main).toContainText('Group member')
  await expect(main).toContainText('Carry plants')
  await button(main, 'Members').click()
  await expect(main).toContainText('Only a manager can lift this ban')
  await expect(main).toContainText('Please reconsider')
  await expect(button(main, 'Manage')).toHaveCount(0)
  await page.route('**/api/1/actions', (r) => r.abort(), { times: 1 })
  await button(main, 'Create invitation').click()
  await expect(page.getByRole('status')).toContainText('Connection failed')
  await button(main, 'Activity').click()
  await expect(main).toContainText('Signature could not be verified')
  await expect(main).toContainText('Former member')
  await expect(main).toContainText('Submission #43')
  await button(main, 'Rules').click()
  await expect(main).toContainText('Be kind.')
  f.home.groups[0].role = 'resident'
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(button(page, 'Moderation')).toHaveCount(0)
  await expect(main).toContainText('Neighborhood feed')
})

test('read through a long conversation after a network interruption', async ({ page }) => {
  const f = fixture()
  await open(page, f)
  const main = page.locator('main')
  const messages = Array.from({ length: 50 }, (_, i) => ({
    id: i + 2,
    body: 'Note ' + (i + 2),
    seen: true,
    created,
    sender: 2,
    recipient: 1,
  }))
  let resume!: () => void
  const gate = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route('**/api/1/messages?*', async (r) => {
    const url = new URL(r.request().url())
    if (url.searchParams.get('peer') === '3') return r.fulfill({ json: [] })
    if (!url.searchParams.has('before')) return r.fulfill({ json: messages })
    expect(url.searchParams.get('before')).toBe('2')
    await gate
    await r.fulfill({ json: [{ ...messages[0], id: 1, body: 'First note' }] })
  })
  await page.route('**/api/1/messages?*', (r) => r.abort(), { times: 1 })
  await button(page, 'Messages').click()
  await main.getByRole('button', { name: /Bo/ }).click()
  await button(main, 'Retry conversation').click()
  await button(main, 'Load earlier messages').click()
  try {
    await expect(main).toContainText('Loading earlier messages')
  } finally {
    resume()
  }
  await expect(page.getByRole('log').locator('p').first()).toHaveText('First note')
  await button(main, 'Report message').first().click()
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Report message')
  await page.keyboard.press('Escape')
  await main.getByRole('button', { name: /Back to all/ }).click()
  await main.getByRole('button', { name: /Cam/ }).click()
  await expect(page.getByRole('log').locator('small')).toBeVisible()
})

test('waitlist, rejected RSVP and an assignment with a hidden volunteer', async ({ page }) => {
  const f = fixture()
  f.board.events = [null, 3].map((position, i) => ({
    id: i + 1,
    capacity: 2,
    total: 3,
    organizer: 2,
    art: null,
    starts: '2035-03-20T10:00:00Z',
    place: 'Park',
    title: 'Walk ' + i,
    position,
  }))
  f.board.requests.push({
    id: 1,
    title: 'Tools',
    author: 2,
    body: 'Borrow a rake',
    assignee: 12,
    done: false,
    feedback: null,
    offers: [],
  })
  await open(page, f)
  const main = page.locator('main')
  await button(page.getByRole('navigation'), 'Events').click()
  await expect(main).toContainText('Waitlisted · #1')
  await expect(main).toContainText('Full · 1 waiting')
  await page.route('**/api/1/actions', (r) =>
    r.fulfill({ status: 409, json: { error: 'Event closed.' } }),
  )
  await button(main, 'Join waitlist').click()
  await expect(page.getByRole('status')).toHaveText('Event closed.')
  await button(page, 'Help board').click()
  await expect(main).toContainText('Assigned to a neighbor')
  await button(main, 'Report request').click()
  await page.getByLabel('What happened?').fill('Already returned')
  await page.route('**/api/1/actions', (r) => r.abort(), { times: 1 })
  await button(main, 'Send report').click()
  await expect(page.getByRole('alert')).toContainText('Check your connection')
  await expect(page.getByLabel('What happened?')).toHaveValue('Already returned')
})

test('feed pagination, filtering and missing author information', async ({ page }) => {
  const f = fixture()
  f.board.posts = Array.from({ length: 20 }, (_, i) => ({
    id: 21 - i,
    author: i === 0 ? 8 : 2,
    category: i === 0 ? 'Question' : 'General',
    body: 'Update ' + (21 - i),
    likes: i,
    saved: false,
    liked: false,
    art: null,
    image: i === 1,
    created,
    replies: [],
  }))
  await page.route('**/api/1/image/20', (r) => r.fulfill({ path: 'public/market.webp' }))
  await page.route('**/api/1/feed?before=2', (r) =>
    r.fulfill({ json: [{ ...f.board.posts[2], id: 1, body: 'First post' }] }),
  )
  await open(page, f)
  const main = page.locator('main')
  await expect(main.getByAltText('Photo from Bo')).toBeVisible()
  await button(main, 'Post options').first().click()
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Post options')
  await page.keyboard.press('Escape')
  await button(main, 'Load older posts').click()
  await expect(main.getByRole('article')).toHaveCount(21)
  await expect(main).toContainText('First post')
  await button(main, 'Popular').click()
  await expect(main.getByRole('article').first()).toContainText('Update 2')
  await button(main, 'Filter by topic').click()
  await main.getByRole('combobox').selectOption('Question')
  await expect(main.getByRole('article')).toHaveCount(1)
  await button(main, 'Following').click()
  await expect(main).toContainText('Follow a neighbor')
  await button(page.getByRole('navigation'), 'Saved').click()
  await expect(main).toContainText('Save posts with the bookmark')
  await page.getByLabel('Search posts').fill('Update 21')
  await expect(main.getByRole('article')).toHaveCount(1)
  await button(page, 'Create post').click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('textarea').fill('Keep my draft')
  await dialog
    .locator('input[type=file]')
    .setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: Buffer.alloc(0) })
  await expect(button(dialog, 'Post to community')).toBeDisabled()
  await dialog.locator('form').evaluate((el) => (el as HTMLFormElement).requestSubmit())
  await expect(dialog.locator('textarea')).toHaveValue('Keep my draft')
})
