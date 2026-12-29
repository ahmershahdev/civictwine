import { Alert, Linking } from 'react-native'
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { destination, flush, store, load } from './src/client'
import type { Draft } from '../shared/model'
import App from './App'
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  SafeAreaProvider: jest.requireActual('react-native').View,
}))
jest.mock('expo-notifications', () => ({}))
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: async () => ({ granted: false }),
}))
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: async () => ({ granted: false }),
}))
jest.mock('expo-crypto', () => ({ randomUUID: () => 'test-id' }))
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}))
const draft: Draft = {
  user: 1,
  group: 1,
  body: 'Neighborhood walk',
  operation: 'id',
  category: 'General',
}
beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null)
})
test('only accepts group links to known native screens', () => {
  expect(destination('civictwine://groups/13/events')).toEqual({ group: 13, tab: 'Events' })
  for (const link of [
    'https://example.org/groups/13/events',
    'civictwine://groups/0/chat',
    'civictwine://groups/1/unknown',
    'civictwine://groups/1/chat?redirect=x',
    'civictwine://groups/9999999999/feed',
  ])
    expect(destination(link)).toBeNull()
})
test('loads the sign-in form without device permissions', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ profiles: [] }) })
  render(<App />)
  expect(await screen.findByLabelText('Email')).toBeTruthy()
  expect(screen.getByLabelText('Password')).toBeTruthy()
  await waitFor(() => expect(screen.getByText('Create account')).toBeEnabled())
  fireEvent.press(screen.getByText('Create account'))
  expect(await screen.findByLabelText('Display name')).toBeTruthy()
  await waitFor(() => expect(screen.getByText('Back to sign in')).toBeEnabled())
  fireEvent.press(screen.getByText('Back to sign in'))
  await waitFor(() => expect(screen.getByText('Forgot password?')).toBeEnabled())
  fireEvent.press(screen.getByText('Forgot password?'))
  expect(await screen.findByText('Reset password')).toBeTruthy()
}, 30000)
test('keeps pending posts after a rejection and scopes replay by account', async () => {
  const update = jest.fn()
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: 'denied' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) })
  await expect(flush(1, 'session', [draft], update)).rejects.toThrow('denied')
  expect(update).not.toHaveBeenCalled()
  await flush(1, 'session', [draft, { ...draft, user: 2 }], update)
  expect(global.fetch).toHaveBeenCalledTimes(2)
  expect(update).toHaveBeenCalledWith([])
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('drafts.v1.1', '[]')
})
test('bounds offline drafts and restores saved text', async () => {
  await expect(store(1, Array(6).fill(draft))).rejects.toThrow('full')
  await expect(store(1, [{ ...draft, body: '🌻'.repeat(500) }])).rejects.toThrow('full')
  jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(JSON.stringify([draft]))
  expect(await load(1)).toEqual([draft])
})
test('a returning member can browse, coordinate, chat and decline device permissions', async () => {
  jest.mocked(Linking.getInitialURL).mockResolvedValueOnce('exp://127.0.0.1:8092')
  const me = { name: 'Resident', id: 1, username: 'mintfox37' },
    friend = { name: 'Neighbor', id: 2, avatar: '/neighbor0.webp' }
  const home = {
    me,
    groups: [
      {
        id: 1,
        name: 'Maplewood',
        status: 'member',
        region: 'Portland',
        count: 2,
        rules: 'Be kind',
      },
      { id: 2, status: 'outside', region: 'East', name: 'Park', count: 3, rules: 'Members only' },
    ],
  }
  const board = {
    pending: [
      {
        id: 13,
        submission: { body: 'Share your phone number' },
        reason: 'Possible personal information request',
      },
    ],
    notices: [
      { id: 23, body: 'A reviewer published your post.', seen: false },
      { id: 22, body: 'A reviewer published your post.', seen: false },
      { id: 21, body: 'Old notice', seen: true },
    ],
    people: [me, friend],
    posts: [
      {
        id: 1,
        body: 'Market today',
        author: 2,
        category: 'General',
        art: '/market.webp',
        likes: 2,
        replies: [{ id: 1, author: 1, body: 'Thanks' }],
      },
    ],
    events: [
      {
        id: 1,
        title: 'Walk',
        starts: '2027-02-03T12:00:00Z',
        place: 'Park',
        capacity: 3,
        total: 0,
        position: null,
      },
    ],
    requests: [
      { id: 1, title: 'Help needed', author: 2, offers: [] as number[], body: 'Borrow a rake' },
    ],
    messages: [{ id: 1, sender: 2, recipient: 1, body: 'Hello' }],
  }
  jest
    .mocked(SecureStore.getItemAsync)
    .mockImplementation(async (k) => (k.includes('session') ? 'session' : null))
  const actions: string[] = []
  global.fetch = jest.fn().mockImplementation(async (url: string, init: RequestInit) => {
    if (init.body) {
      const { type } = JSON.parse(String(init.body))
      actions.push(type)
      if (type === 'offer') board.requests[0].offers = [1]
      if (type === 'withdrawOffer') board.requests[0].offers = []
    }
    return { ok: true, json: async () => (url.endsWith('home') ? home : { ...board }) }
  })
  render(<App />)
  expect(await screen.findByText('Market today')).toBeTruthy()
  async function press(label: string) {
    await waitFor(() => expect(screen.getByText(label)).toBeEnabled())
    fireEvent.press(screen.getByText(label))
  }
  expect(screen.queryByText('That group is unavailable.')).toBeNull()
  expect(screen.queryByText('Old notice')).toBeNull()
  expect(screen.getByText('Waiting for review')).toBeTruthy()
  expect(screen.getByText('A reviewer published your post.')).toBeTruthy()
  const confirm = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  await press('Withdraw')
  await waitFor(() => expect(screen.getByText('Withdraw')).toBeEnabled())
  expect(actions).not.toContain('withdraw')
  await act(async () => {
    await confirm.mock.calls[0][2]?.[1].onPress?.()
  })
  confirm.mockRestore()
  await waitFor(() => expect(actions).toContain('withdraw'))
  await press('Take photo')
  expect(await screen.findByText(/Camera access denied/)).toBeTruthy()
  await press('Events')
  await press('RSVP')
  await waitFor(() => expect(actions).toContain('rsvp'))
  await press('Help')
  await press('Offer to help')
  await waitFor(() => expect(actions).toContain('offer'))
  const withdraw = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  await press('Withdraw offer')
  await waitFor(() => expect(screen.getByText('Withdraw offer')).toBeEnabled())
  expect(actions).not.toContain('withdrawOffer')
  await act(async () => {
    await withdraw.mock.calls[0][2]?.[1].onPress?.()
  })
  withdraw.mockRestore()
  expect(await screen.findByText('Offer to help')).toBeTruthy()
  expect(actions).toContain('withdrawOffer')
  await press('Chat')
  await press('Neighbor')
  expect(await screen.findByText('Hello')).toBeTruthy()
  fireEvent.changeText(screen.getByLabelText('Your message'), 'Hello there')
  await press('Send')
  await waitFor(() => expect(actions).toContain('message'))
  await press('Groups')
  expect(screen.getByText('@mintfox37')).toBeTruthy()
  await press('Use approximate location')
  expect(await screen.findByText(/Location access denied/)).toBeTruthy()
  await press('Enable push notifications')
  expect(await screen.findByText(/Push delivery is not configured/)).toBeTruthy()
  await press('Request to join')
  await waitFor(() => expect(actions).toContain('join'))
})

test('a reconnect reuses the original operation key and keeps later drafts until acknowledged', async () => {
  const update = jest.fn()
  const next = { ...draft, operation: 'next', body: 'Meet at the library' }
  global.fetch = jest
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ ok: true, json: async () => ({}) })
    .mockRejectedValueOnce(new Error('connection dropped'))
  await expect(flush(1, 'session', [draft, next], update)).rejects.toThrow('offline')
  expect(update).not.toHaveBeenCalled()
  await expect(flush(1, 'session', [draft, next], update)).rejects.toThrow('connection dropped')
  expect(update).toHaveBeenCalledTimes(1)
  expect(update).toHaveBeenCalledWith([next])
  const calls = jest.mocked(global.fetch).mock.calls
  expect(
    calls.map(([, init]) => (init?.headers as Record<string, string>)['Idempotency-Key']),
  ).toEqual(['id', 'id', 'next'])
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('drafts.v1.1', JSON.stringify([next]))
})

test('registration verifies the inbox code and saves the session before group membership', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null)
  const responses = [
    { profiles: [] },
    { challenge: 'example', localCode: '12345678' },
    { token: 'test-session' },
    { me: { id: 15, username: 'skyowl12' }, groups: [] },
  ]
  global.fetch = jest
    .fn()
    .mockImplementation(async () => ({ ok: true, json: async () => responses.shift() }))
  render(<App />)
  async function tap(label: string) {
    await waitFor(() => expect(screen.getByText(label)).toBeEnabled())
    fireEvent.press(screen.getByText(label))
  }
  await tap('Create account')
  fireEvent.changeText(screen.getByLabelText('Display name'), 'Sam Example')
  fireEvent.changeText(screen.getByLabelText('Email'), 'sam@example.invalid')
  fireEvent.changeText(
    screen.getByLabelText('New password (15+ characters)'),
    'synthetic test input',
  )
  await tap('Continue')
  expect(await screen.findByDisplayValue('12345678')).toBeTruthy()
  expect(screen.queryByLabelText(/Authenticator/)).toBeNull()
  await tap('Verify')
  expect(await screen.findByText('@skyowl12')).toBeTruthy()
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('civic.session.v1', 'test-session')
})
test('an expired saved session is cleared and returns to login', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('expired')
  global.fetch = jest
    .fn()
    .mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: 'Sign in again.' }) })
  render(<App />)
  expect(await screen.findByText('Sign in again.')).toBeTruthy()
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('civic.session.v1')
  expect(screen.getByText('Welcome back')).toBeTruthy()
})
