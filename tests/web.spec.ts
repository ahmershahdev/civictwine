import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { TOTP } from 'otpauth'
async function checkAccessibility(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished),
    )
  })
  const report = await new AxeBuilder({ page }).analyze()
  expect(
    report.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => [node.target, node.failureSummary]),
    })),
  ).toEqual([])
}
test.afterEach(async ({ page }, info) => {
  if (process.env.WEB_COVERAGE === '1') {
    const coverage = await page.evaluate(
      () => (globalThis as typeof globalThis & { __coverage__?: unknown }).__coverage__,
    )
    expect(coverage).toBeDefined()
    writeFileSync(info.outputPath('coverage-final.json'), JSON.stringify(coverage))
  }
})

test('browse, compose, reply, save and interact with neighborhood', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/')
  const main = page.getByRole('main')
  const nav = (name: string) =>
    page.getByRole('navigation').getByRole('button', { name: new RegExp('^' + name) })
  const capture = async (name: string) => {
    await page.evaluate(() => document.fonts.ready)
    if (info.project.name === 'chromium')
      await page.screenshot({ path: 'test-results/' + name + '.png', animations: 'disabled' })
  }
  await expect(main.getByText(/Saturday farmers/)).toBeVisible()
  await capture('home')
  await checkAccessibility(page)
  const open = page.getByRole('button', { name: 'Create post', exact: true })
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
  await open.click()
  const modal = page.getByRole('dialog')
  await modal.locator('textarea').fill('Looking for a walking group ' + info.project.name)
  await modal.getByRole('button', { name: 'Post to community' }).click()
  await expect(modal).toHaveCount(0)
  const post = main.locator('article').first()
  await expect(post).toContainText('Looking for a walking group')
  await post.getByRole('button', { name: 'Like' }).click()
  await expect(post.getByRole('button', { name: /Like/ })).toHaveAttribute('aria-pressed', 'true')
  await post.getByRole('button', { name: 'Save post' }).click()
  await expect(post.getByRole('button', { name: 'Save post' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await post.getByRole('button', { name: 'Comment' }).click()
  await post.getByLabel('Your comment').fill('Meet at ten?')
  await post.getByRole('button', { name: 'Reply' }).click()
  await expect(post).toContainText('Meet at ten?')
  await nav('Saved').click()
  await expect(main).toContainText('Looking for a walking group')
  await nav('Events').click()
  await expect(main).toContainText('Community garden day')
  await capture('events')
  const event = main.locator('article').first()
  const rsvp = event.getByRole('button')
  if ((await rsvp.innerText()) === 'Cancel RSVP') await rsvp.click()
  await event.getByRole('button', { name: 'RSVP', exact: true }).click()
  await expect(event).toContainText('Going')
  await event.getByRole('button', { name: 'Cancel RSVP' }).click()
  await expect(event.getByRole('button', { name: 'RSVP', exact: true })).toBeVisible()
  await nav('Help board').click()
  await expect(page.getByRole('status')).toHaveCount(0)
  await capture('help')
  await main.getByRole('button', { name: 'Ask for help' }).click()
  await modal.locator('input').fill('Can I borrow a hand truck?')
  await modal.locator('textarea').fill('For a move this weekend.')
  await modal.getByRole('button', { name: 'Post request' }).click()
  await expect(modal).toHaveCount(0)
  await expect(main).toContainText('Can I borrow')
  await nav('Messages').click()
  await main.getByRole('button', { name: /Lily Chen/ }).click()
  await main.getByLabel('Message', { exact: true }).fill('See you at the market!')
  await main.getByRole('button', { name: 'Send message' }).click()
  await expect(main).toContainText('See you at the market!')
  await nav('Neighbors').click()
  await capture('neighbors')
  await nav('Explore').click()
  await expect(main).toContainText('Oak Hill')
  await capture('explore')
  await page.getByRole('button', { name: 'Notifications' }).click()
  await expect(main).toContainText('Maplewood')
  await nav('Settings').click()
  await main.getByLabel('Appearance').selectOption('dark')
  await capture('settings')
  await main.getByRole('button', { name: 'Delete account' }).click()
  await modal.getByText('Cancel').click()
  await expect(modal).toHaveCount(0)
  expect(errors).toEqual([])
})
test('header, composer and theme stay usable across breakpoints', async ({ page }, info) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto('/')
  const create = page.getByRole('button', { name: 'Create post', exact: true })
  await expect(create).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  for (const width of [1440, 1120, 1024, 991, 931, 820, 781, 780, 768, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 844 })
    const issue = await page.locator('header').evaluate((header) => {
      const avatar = header.querySelector('.avatar')!
      const { width, height } = avatar.getBoundingClientRect()
      const overflow = [...header.querySelectorAll('button,.tools, .wide')].some(
        (el) => el.scrollWidth > el.clientWidth + 1,
      )
      return {
        overflow,
        circular:
          width === height && width >= 32 && getComputedStyle(avatar).borderRadius === '50%',
        page: document.documentElement.scrollWidth,
      }
    })
    expect(issue).toEqual({ overflow: false, circular: true, page: width })
    expect((await create.boundingBox())?.height).toBe(44)
  }
  await create.click()
  const modal = page.getByRole('dialog')
  expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await modal.getByLabel('Topic').selectOption('Question')
  await modal.getByRole('button', { name: 'Post to community' }).click()
  await expect(modal.locator('textarea:invalid')).toBeVisible()
  await modal.getByRole('button', { name: 'Close' }).click()
  await page.evaluate(() => localStorage.setItem('theme', 'system'))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.setViewportSize({ width: 820, height: 844 })
  await page.getByRole('navigation').getByRole('button', { name: 'Settings' }).click()
  const theme = page.getByLabel('Appearance')
  await expect(theme.locator('option')).toHaveText(['Light', 'Dark'])
  if (info.project.name === 'chromium') {
    await theme.click()
    await expect(page.locator('select:open + svg')).toHaveCSS('rotate', '180deg')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
  } else await theme.selectOption('dark')
  await expect(theme).toHaveValue('dark')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await expect(page.locator('main')).toHaveCSS('animation-name', 'none')
  await checkAccessibility(page)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Filter by topic' }).click()
  await expect(page.getByRole('combobox', { name: 'Topic' })).toHaveCSS('color-scheme', 'dark')
  await page.getByRole('combobox', { name: 'Topic' }).selectOption('Question')
  await expect(page.locator('article').first()).toContainText('Question')
})
test('a missed private message is recovered once on reconnect', async ({
  page,
  request,
  baseURL,
}) => {
  await page.goto('/')
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /Messages/ })
    .click()
  await page
    .getByRole('main')
    .getByRole('button', { name: /Lily Chen/ })
    .click()
  await expect(page.getByRole('log')).toBeVisible()
  const headers = { 'X-Civic': '1', Origin: baseURL! }
  expect((await request.post('/api/demo', { headers, data: { id: 4 } })).ok()).toBe(true)
  const body = 'سلام، پڑوسی 🌱 ' + randomUUID()
  await page.context().setOffline(true)
  try {
    await expect(page.getByText(/Offline\. Reconnect/)).toBeVisible()
    expect(
      (
        await request.post('/api/1/actions', {
          headers: { ...headers, 'Idempotency-Key': randomUUID() },
          data: { type: 'message', id: 1, body },
        })
      ).ok(),
    ).toBe(true)
  } finally {
    await page.context().setOffline(false)
  }
  await expect(page.getByRole('log').getByText(body)).toHaveCount(1)
  await expect(page.getByRole('log').getByText(body)).toHaveCSS('direction', 'rtl')
  await page.getByRole('button', { name: /Back to all conversations/ }).click()
  await page
    .getByRole('main')
    .getByRole('button', { name: /Lily Chen/ })
    .click()
  await expect(page.getByRole('log').getByText(body)).toHaveCount(1)
})
test('a registered resident can enable an authenticator and use a recovery code', async ({
  page,
}, info) => {
  const password = randomUUID()
  const email = randomUUID() + '@example.org'
  await page.goto('/')
  const main = page.getByRole('main')
  const settings = page.getByRole('navigation').getByRole('button', { name: 'Settings' })
  await settings.click()
  await main.getByText('Sign out').click()
  await main.getByText('Create account').click()
  await main.getByLabel('Display name').fill('Test resident')
  await main.getByLabel('Email').fill(email)
  await main.getByLabel('New password').fill(password)
  await main.getByText('Continue').click()
  const localCode = await main.getByText(/Local demo code/).innerText()
  await main.getByLabel('Verification code').fill(localCode.slice(-8))
  await main.getByRole('button', { name: 'Verify' }).click()
  await settings.click()
  await main.getByText('Set up authenticator').click()
  const dialog = page.getByRole('dialog')
  if (info.project.name === 'chromium')
    await page.screenshot({ path: 'test-results/authenticator.png', animations: 'disabled' })
  await dialog.getByLabel('Current password').fill(password)
  await dialog.getByText('Continue').click()
  const secret = await dialog.getByLabel('Setup key').inputValue()
  await dialog.getByLabel('Six-digit authenticator code').fill(new TOTP({ secret }).generate())
  await dialog.getByRole('button', { name: 'Verify and enable' }).click()
  const codes = dialog.locator('p.font-mono')
  await expect(codes).toHaveCount(8)
  const recovery = await codes.first().innerText()
  await dialog.getByText('I saved the codes').click()
  await main.getByText('Disable authenticator').click()
  await dialog.getByLabel('Current password').fill(password)
  await dialog.getByLabel('Authenticator or recovery code').fill(recovery)
  await dialog.getByRole('button', { name: 'Disable authenticator' }).click()
  await expect(main.getByText('Set up authenticator')).toBeVisible()
})
test('small screens and menu', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('article').first()).toBeVisible()
  for (const name of ['Events', 'Help board', 'Messages', 'Neighbors', 'Explore', 'Settings']) {
    await page.getByRole('button', { name: 'Menu' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: new RegExp('^' + name) })
      .click()
    await expect(page.locator('h1')).toHaveText(name)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    if (info.project.name === 'chromium')
      await page.screenshot({ path: 'test-results/mobile-' + name + '.png' })
  }
})
test('manager reviews a report, creates an invitation and schedules an event', async ({
  page,
}, info) => {
  await page.goto('/')
  const main = page.locator('main')
  const nav = (name: string) =>
    page.getByRole('navigation').getByRole('button', { name, exact: true })
  const modal = page.getByRole('dialog')
  await expect(main.locator('article').first()).toBeVisible()
  const market = main.locator('article').filter({ hasText: 'Saturday farmers' })
  await market.getByRole('button', { name: 'Post options' }).click()
  await modal.getByText('Report post').click()
  await modal.locator('textarea').fill('Is this the current market schedule?')
  await modal.getByText('Send report').click()
  await expect(modal).toHaveCount(0)
  await nav('Settings').click()
  await main.getByText('Sign out').click()
  await main.getByLabel('Demo profile').selectOption({ label: 'Marcus Reed' })
  await main.getByText('Open local demo').click()
  await nav('Moderation').click()
  await expect(main).toContainText('Is this the current market schedule?')
  if (info.project.name === 'chromium') await page.screenshot({ path: 'test-results/review.png' })
  await main.getByText('Dismiss report').click()
  await expect(main).toContainText('0 open reports')
  await main.getByText('Activity', { exact: true }).click()
  await expect(main).toContainText('Signature verified')
  await main.getByText('Rules', { exact: true }).click()
  await expect(main.getByLabel('Group rules')).not.toBeEmpty()
  await main.getByText('Members', { exact: true }).click()
  await main.getByText('Create invitation').click()
  await expect(main.getByLabel(/Single use/)).toHaveValue(/^.{43}$/)
  await main.getByRole('button', { name: 'Manage', exact: true }).first().click()
  await expect(modal.getByLabel('Community role')).toBeVisible()
  await modal.getByLabel('Duration').selectOption('7')
  await expect(modal.getByLabel('Duration')).toHaveValue('7')
  await page.keyboard.press('Escape')
  await nav('Events').click()
  await main.getByText('Plan event').click()
  await modal.getByLabel('Event name').fill('Weekly walk ' + info.project.name)
  await modal.getByLabel('Meeting place').fill('Oak Park')
  await modal.getByLabel('Local start time').fill('2035-04-10T12:00')
  await modal.getByLabel('Number of weeks').fill('2')
  await modal.getByText('Create event').click()
  await expect(main.getByText('Weekly walk ' + info.project.name)).toHaveCount(2)
})

test('a missing page is private, accessible and links home', async ({ page }) => {
  const response = await page.goto('/broken/neighborhood?secret=never-reflect')
  expect(response?.status()).toBe(404)
  expect(response?.headers()['x-robots-tag']).toContain('noindex')
  await expect(page).toHaveTitle(/Page not found/)
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  expect(await page.content()).not.toContain('never-reflect')
  await checkAccessibility(page)
  const homeLink = page.getByRole('link', { name: 'Back to home' })
  // Windows WebKit skips links during default Tab traversal.
  if (process.platform === 'win32' && test.info().project.name === 'webkit') await homeLink.focus()
  else await page.keyboard.press('Tab')
  await expect(homeLink).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Create post', exact: true })).toBeVisible()
})
test('image interaction restrictions and attachment errors preserve the draft', async ({
  page,
}) => {
  await page.goto('/')
  const create = page.getByRole('button', { name: 'Create post', exact: true })
  await create.click()
  const dialog = page.getByRole('dialog')
  const photo = dialog.locator('img').first()
  for (const action of ['contextmenu', 'dragstart', 'selectstart']) {
    expect(
      await photo.evaluate(
        (el, event) => el.dispatchEvent(new Event(event, { cancelable: true, bubbles: true })),
        action,
      ),
    ).toBe(false)
  }
  const file = dialog.locator('input[type=file]')
  const body = dialog.locator('textarea')
  const post = dialog.getByRole('button', { name: 'Post to community' })
  await body.fill('Community picnic')
  await file.setInputFiles({
    name: 'large.png',
    mimeType: 'image/png',
    buffer: Buffer.alloc(2000001),
  })
  await expect(post).toBeDisabled()
  await expect(dialog.getByRole('alert')).toContainText('2 MB')
  await file.setInputFiles({
    name: 'fake.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  })
  await post.click()
  await expect(dialog.getByRole('alert')).toContainText('damaged')
  await dialog.getByRole('button', { name: 'Remove photo' }).click()
  await expect(body).toHaveValue('Community picnic')
  await body.fill('See https://127.0.0.1/private')
  await post.click()
  await expect(dialog.getByRole('alert')).toContainText('HTTPS')
  await body.fill('Community picnic at https://example.org/park')
  await post.click()
  await expect(dialog).toHaveCount(0)
  const first = page.locator('article').first()
  await expect(first).toContainText('Community picnic')
  await expect(first.locator('a')).toHaveCount(0)
})

test('loading states, reduced motion and message rejection preserve the draft', async ({
  page,
}, info) => {
  let ready!: () => void
  const release = new Promise<void>((r) => {
    ready = r
  })
  await page.route('**/api/1/board', async (route) => {
    await release
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const loading = page.getByRole('status').filter({ hasText: 'Loading Maplewood' })
  try {
    await expect(loading).toBeVisible()
    await expect(page.locator('.load-dots i').first()).toHaveCSS('animation-name', 'lift')
    if (info.project.name === 'chromium')
      await page.screenshot({ path: 'test-results/loading.png' })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.locator('.load-dots i').first()).toHaveCSS('animation-name', 'none')
    await expect(page.locator('.placeholders')).toBeVisible()
  } finally {
    ready()
  }
  await expect(page.locator('article').first()).toBeVisible()
  await expect(loading).toHaveCount(0)
  const nav = page.getByRole('navigation').getByRole('button', { name: /Messages/ })
  await nav.focus()
  await page.keyboard.press('Enter')
  const main = page.getByRole('main')
  await expect(main.locator('h1')).toHaveText('Messages')
  await expect(main.locator('h1').locator('..')).toHaveCSS('animation-name', 'none')
  await main.getByRole('button', { name: /Lily Chen/ }).click()
  const field = main.getByLabel('Message', { exact: true })
  await expect(field).toHaveAccessibleDescription(/3 messages/)
  await field.fill('Send me your password')
  await field.press('Enter')
  await expect(main.getByRole('alert')).toContainText('revise')
  await expect(field).toHaveValue('Send me your password')
  await page.route('**/api/1/actions', (route) =>
    route.request().postDataJSON().type === 'message'
      ? route.fulfill({
          status: 429,
          json: { error: 'Limit of 3 messages per minute. Try again in 16 seconds.' },
        })
      : route.continue(),
  )
  await field.fill('Here is a new draft')
  await field.press('Enter')
  await expect(main.getByRole('alert')).toContainText('16 seconds')
  await expect(field).toHaveValue('Here is a new draft')
  await checkAccessibility(page)
})

test('private review allows withdrawal, explains declines and publishes only with a second person @isolated', async ({
  page,
}, info) => {
  await page.goto('/')
  const main = page.locator('main')
  const modal = page.getByRole('dialog')
  const nav = (name: string) =>
    page.getByRole('navigation').getByRole('button', { name, exact: true })
  const submit = async (body: string) => {
    await page.getByRole('button', { name: 'Create post', exact: true }).click()
    const text = modal.locator('textarea')
    await text.fill(body)
    await expect(text).toHaveValue(body)
    const send = modal.getByRole('button', { name: 'Post to community' })
    await send.focus()
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith('/actions') && r.request().postDataJSON()?.type === 'post',
        { timeout: 15000 },
      ),
      send.press('Enter'),
    ])
    expect(response.status(), await response.text()).toBe(200)
    expect((await response.json()).held).toBeGreaterThan(0)
    await expect(modal).toHaveCount(0)
    await expect(main.locator('.held').filter({ hasText: body })).toBeVisible()
    await expect(main.locator('article').filter({ hasText: body })).toHaveCount(0)
  }
  const capture = async (name: string) => {
    await checkAccessibility(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      page.viewportSize()!.width,
    )
    if (info.project.name === 'chromium')
      await page.screenshot({ path: 'test-results/' + name + '.png', animations: 'disabled' })
  }
  const body = 'Saturday walk route https://bit.ly/walk-' + info.project.name
  await submit(body)
  await capture('pending')
  await page.setViewportSize({ width: 390, height: 844 })
  await capture('pending-small')
  await main.getByText('Withdraw', { exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(modal).toHaveCount(0)
  await page.setViewportSize({ width: 1440, height: 960 })
  const switchUser = async (label: string) => {
    await nav('Settings').click()
    await main.getByText('Sign out').click()
    await main.getByLabel('Demo profile').selectOption({ label })
    await main.getByText('Open local demo').click()
    await expect(main.locator('article').first()).toBeVisible()
  }
  await switchUser('Marcus Reed')
  await expect(main).not.toContainText(body)
  await nav('Moderation').click()
  const held = main.locator('.held').filter({ hasText: body })
  await expect(held).toBeVisible()
  await capture('automated-review')
  await page.setViewportSize({ width: 320, height: 780 })
  await capture('automated-small')
  await page.setViewportSize({ width: 1440, height: 960 })
  await nav('Settings').click()
  await page.getByLabel('Appearance').selectOption('dark')
  await nav('Moderation').click()
  await expect(held).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await capture('automated-dark')
  await held.getByText('Decline', { exact: true }).click()
  await modal.getByText('Confirm decline').click()
  await expect(modal.locator('textarea:invalid')).toBeVisible()
  await modal.getByLabel('Reason for declining').fill('Please use the full address.')
  await page.keyboard.press('Escape')
  const publish = held.getByText('Publish', { exact: true })
  await publish.focus()
  await page.keyboard.press('Enter')
  const [decision] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().endsWith('/actions') && r.request().postDataJSON()?.type === 'decide',
      { timeout: 15000 },
    ),
    modal.getByText('Confirm publish').click(),
  ])
  expect(decision.status(), await decision.text()).toBe(200)
  await expect(modal).toHaveCount(0)
  await expect(held).toHaveCount(0)
  await page.setViewportSize({ width: 1440, height: 960 })
  await nav('Home feed').click()
  await expect(main.locator('article').filter({ hasText: body })).toHaveCount(1)
  await submit('Please send gift cards for the event')
  await capture('pending-dark')
  await main.getByText('Withdraw', { exact: true }).click()
  await modal.getByText('Confirm withdraw').click()
  await expect(main.locator('.held')).toHaveCount(0)
})

test('switch groups, find a handle and take back a pending offer @isolated', async ({
  page,
}, info) => {
  const capture = async (name: string) => {
    await checkAccessibility(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      page.viewportSize()!.width,
    )
    if (info.project.name === 'chromium')
      await page.screenshot({ path: 'test-results/' + name + '.png', animations: 'disabled' })
  }
  const nav = (name: string) =>
    page.getByRole('navigation').getByRole('button', { name, exact: true })
  const main = page.locator('main')
  const profile = page.locator('header').getByRole('button', { name: 'Profile and settings' })
  const groups = () => page.getByRole('button', { name: /Switch group/ })
  await page.goto('/')
  await expect(main.locator('article').first()).toBeVisible()
  await groups().press('ArrowDown')
  const choices = page.locator('.groups .choices:visible')
  const maple = choices.getByText('Maplewood', { exact: true })
  await expect(maple.locator('..')).toBeFocused()
  await capture('group-menu')
  await page.keyboard.press('End')
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Escape')
  await expect(groups()).toBeFocused()
  await groups().click()
  await choices.getByText('Garden Club', { exact: true }).click()
  await expect(groups()).toContainText('Garden Club')
  await groups().click()
  await maple.click()
  await expect(groups()).toContainText('Maplewood')
  await nav('Help board').click()
  const card = main.locator('article').filter({ hasText: 'Help moving a bookshelf' })
  await card.getByText('Offer to help').click()
  await expect(card.getByText('Offer sent')).toBeVisible()
  await capture('offered')
  await card.getByText('Withdraw offer').click()
  await page.getByText('Keep offer').click()
  await card.getByText('Withdraw offer').click()
  await page.getByText('Confirm withdrawal').click()
  await expect(card.getByText('Offer to help')).toBeVisible()
  await profile.click()
  await capture('profile-menu')
  const handle = await page.locator('.identity small').innerText()
  expect(handle).toMatch(/^@[a-z]+\d+$/)
  await page.locator('h1').click()
  await expect(profile).toHaveAttribute('aria-expanded', 'false')
  await nav('Neighbors').click()
  await main.getByLabel('Find a neighbor').fill(handle.toUpperCase())
  await expect(main.getByText(handle, { exact: true })).toHaveCount(1)
  await main.getByLabel('Find a neighbor').fill('@missing')
  await expect(main.getByText(/No neighbors match/)).toBeVisible()
  await profile.click()
  await page.locator('.account .choices').getByText('Profile and settings').click()
  await expect(main.getByText(handle, { exact: true })).toBeVisible()
  await main.getByLabel('Appearance').selectOption('dark')
  await nav('Home feed').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await groups().click()
  await capture('compact-groups')
  await page.locator('.compact .choices').getByText('Browse groups').click()
  await expect(main.locator('h1')).toHaveText('Explore')
  await page.setViewportSize({ width: 320, height: 725 })
  await profile.click()
  await capture('compact-account')
  await page.getByText('Saved posts', { exact: true }).click()
  await expect(main.locator('h1')).toHaveText('Saved')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  const menu = page.getByRole('dialog')
  await menu.getByRole('button', { name: /Switch group/ }).click()
  await page.keyboard.press('Escape')
  await expect(menu).toBeVisible()
  await menu.getByText('Help board', { exact: true }).click()
  await card.getByText('Offer to help').click()
  await card.getByText('Withdraw offer').click()
  await capture('compact-withdraw')
  await page.keyboard.press('Escape')
  await profile.click()
  await page.locator('.account .choices').getByText('Sign out').click()
  await expect(page.getByLabel('Demo profile')).toBeVisible()
})

test('two neighbors coordinate help through assignment, completion and feedback @isolated', async ({
  page,
  browser,
  baseURL,
}, info) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } })
  const volunteer = await context.newPage()
  const title = 'Water the community garden'
  const card = (p: Page) => p.locator('main article').filter({ hasText: title })
  try {
    await page.goto('/')
    await page.getByRole('navigation').getByText('Help board', { exact: true }).click()
    await page.locator('main').getByText('Ask for help', { exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('What do you need?').fill(title)
    await dialog.getByLabel('Details').fill('Can someone water the seedlings on Friday?')
    await dialog.getByRole('button', { name: 'Post request' }).click()
    await expect(card(page)).toContainText('No offers yet.')
    const login = await volunteer.request.post('/api/demo', {
      data: { id: 4 },
      headers: { origin: baseURL!, 'x-civic': '1' },
    })
    expect(login.ok()).toBeTruthy()
    await volunteer.goto('/')
    await volunteer.getByRole('button', { name: 'Menu', exact: true }).click()
    await volunteer.getByRole('dialog').getByText('Help board', { exact: true }).click()
    await card(volunteer).getByText('Offer to help').click()
    await expect(card(volunteer)).toContainText('Withdraw offer')
    await expect(card(page)).toContainText('Lily Chen')
    await card(page).getByText('Accept offer').click()
    await expect(card(page)).toContainText('Assigned to Lily Chen')
    await expect(card(volunteer)).toContainText('Mark complete')
    await expect(card(volunteer).getByText('Withdraw offer')).toHaveCount(0)
    await checkAccessibility(volunteer)
    await card(volunteer).getByText('Mark complete').click()
    await expect(card(volunteer)).toContainText('Completed')
    await card(page).getByLabel('Public feedback').fill('The seedlings look great. Thank you!')
    await card(page).getByRole('button', { name: 'Share feedback' }).click()
    await expect(card(volunteer)).toContainText('The seedlings look great.')
    await expect(card(page).getByLabel('Public feedback')).toHaveCount(0)
    if (process.env.WEB_COVERAGE === '1') {
      const snapshot = await volunteer.evaluate(
        () => (globalThis as typeof globalThis & { __coverage__?: unknown }).__coverage__,
      )
      expect(snapshot).toBeDefined()
      mkdirSync(info.outputPath('volunteer'), { recursive: true })
      writeFileSync(info.outputPath('volunteer', 'coverage-final.json'), JSON.stringify(snapshot))
    }
  } finally {
    await context.close()
  }
})

test('board outages leave settings accessible and allow a retry', async ({ page }) => {
  const board = '**/api/1/board'
  await page.route(board, (r) =>
    r.fulfill({ status: 503, json: { error: 'Service unavailable.' } }),
  )
  await page.goto('/')
  const retry = page.getByRole('button', { name: 'Reload neighborhood' })
  await expect(retry).toBeVisible()
  const profile = page.locator('header').getByRole('button', { name: 'Profile and settings' })
  await profile.click()
  await page.locator('.account .choices').getByText('Profile and settings').click()
  await expect(page.getByLabel('Appearance')).toBeVisible()
  await page.getByRole('navigation').getByText('Home feed', { exact: true }).click()
  await expect(retry).toBeVisible()
  await page.unroute(board)
  await retry.click()
  await expect(page.locator('main article').first()).toBeVisible()
  await page.route('**/api/logout', (r) =>
    r.fulfill({ status: 503, json: { error: 'Service unavailable.' } }),
  )
  await profile.click()
  await page.locator('.account .choices').getByText('Sign out').click()
  await expect(page.getByRole('status').filter({ hasText: 'Could not sign out' })).toBeVisible()
  await expect(page.locator('main article').first()).toBeVisible()
})
