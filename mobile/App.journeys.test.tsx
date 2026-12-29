import { Alert, AppState, Linking, Platform, ScrollView } from 'react-native'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import * as Picker from 'expo-image-picker'
import * as Location from 'expo-location'
import * as Notifications from 'expo-notifications'
import App from './App'

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  SafeAreaProvider: jest.requireActual('react-native').View,
}))
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  default: () => 'dark',
  __esModule: true,
}))
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}))
jest.mock('expo-crypto', () => ({ randomUUID: () => 'new-post' }))
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: async () => ({ granted: true }),
  launchCameraAsync: jest.fn(),
}))
jest.mock('expo-location', () => ({
  Accuracy: { Low: 2 },
  requestForegroundPermissionsAsync: async () => ({ granted: true }),
  getCurrentPositionAsync: async () => ({ coords: { latitude: 1, longitude: 2 } }),
  reverseGeocodeAsync: jest.fn(),
}))
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  setNotificationChannelAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: async () => ({ data: 'synthetic-device' }),
}))

const originalOS = Platform.OS
const originalProjectId = process.env.EXPO_PUBLIC_PROJECT_ID
const draft = {
  user: 1,
  group: 1,
  body: 'Help with planting',
  category: 'General',
  operation: 'first',
}
const me = { name: 'Jo', username: 'mistbat81', id: 1 }
const home = {
  me,
  groups: [
    { name: 'Maplewood', id: 1, status: 'member', region: 'Portland', rules: 'Be kind', count: 2 },
    { name: 'Hill', id: 2, status: 'pending', region: 'East', rules: 'Read first', count: 1 },
  ],
}
const board = {
  people: [me, { name: 'Leo', id: 2 }],
  posts: [
    {
      id: 11,
      author: 3,
      category: 'General',
      body: 'Plant sale',
      image: true,
      liked: true,
      saved: true,
      likes: 1,
      replies: [],
    },
  ],
  notices: [],
  pending: [
    { id: 5, submission: { title: 'Held title', body: 'Pending review' }, reason: 'Review' },
  ],
  requests: [
    { id: 1, title: 'Carry bags', author: 1, offers: [2], body: 'From the store' },
    { id: 2, title: 'Water plants', author: 2, assignee: 1, offers: [1], body: 'Over the weekend' },
    { id: 3, title: 'Finished', author: 2, assignee: 1, done: true, offers: [1], body: 'Done' },
    { id: 4, title: 'Removed member', author: 4, offers: [], body: 'Removed' },
  ],
  events: [
    {
      id: 4,
      title: 'Gathering',
      starts: '2027-01-02T12:00:00Z',
      place: 'Park',
      position: 1,
      total: 1,
      capacity: 3,
    },
  ],
  messages: [
    { id: 61, recipient: 2, sender: 1, body: 'Outgoing' },
    { id: 62, recipient: 2, sender: 4, body: 'From a former member' },
  ],
}
const sent: { path: string; body: Record<string, unknown> }[] = []
const response = (data: unknown) => ({ ok: true, json: async () => data })
const fetchMock = jest.fn()
const session = (key: string) => (key.includes('session') ? 'session' : null)
beforeEach(() => {
  jest.clearAllMocks()
  sent.length = 0
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => session(key))
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null)
  global.fetch = fetchMock.mockImplementation(async (url: string, options: RequestInit) => {
    const path = url.split('/api/')[1]
    if (options.body) sent.push({ path, body: JSON.parse(String(options.body)) })
    if (path === 'home') return response(home)
    if (path === 'config') return response({ profiles: [{ id: 1 }] })
    if (path === 'demo') return response({ token: 'demo-token' })
    if (path === 'challenge') return response({ challenge: 'new' })
    return response(board)
  })
})
afterEach(() => {
  jest.restoreAllMocks()
  Platform.OS = originalOS
  if (originalProjectId === undefined) delete process.env.EXPO_PUBLIC_PROJECT_ID
  else process.env.EXPO_PUBLIC_PROJECT_ID = originalProjectId
})
async function press(label: string | RegExp) {
  await waitFor(() => expect(screen.getByText(label)).toBeEnabled())
  fireEvent.press(screen.getByText(label))
}
async function ready() {
  await waitFor(() => expect(screen.getByText('Post')).toBeEnabled())
}

test('members can manage existing commitments, bookmarks and posts in dark mode', async () => {
  jest.mocked(Linking.getInitialURL).mockResolvedValueOnce('civictwine://groups/1/help')
  render(<App />)
  await press('Accept Leo')
  await press('Mark complete')
  await press('Events')
  await press(/Cancel$/)
  await press('Chat')
  await press('Leo')
  expect(await screen.findByText('Outgoing')).toBeTruthy()
  await press('All neighbors')
  await press('Feed')
  await press(/Unlike/)
  await press('Unsave')
  await ready()
  expect(screen.getByText('Held title')).toBeTruthy()
  expect(sent.map((x) => x.body.type)).toEqual([
    'assign',
    'complete',
    'rsvp',
    'read',
    'react',
    'react',
  ])
  expect(sent.slice(-2).map((x) => x.body.active)).toEqual([false, false])
}, 30000)

test('camera cancellation and invalid captures leave the draft intact, a valid photo posts once', async () => {
  const capture = jest.mocked(Picker.launchCameraAsync)
  capture.mockResolvedValueOnce({ canceled: true, assets: null })
  for (const base64 of [null, 'A'.repeat(2700000), 'YQ==', 'Yg=='])
    capture.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///test.jpg', width: 1, height: 1, base64 }],
    })
  render(<App />)
  await ready()
  await press('Post')
  await ready()
  expect(sent).toHaveLength(0)
  fireEvent.changeText(screen.getByLabelText(/happening nearby/), 'Photo of flowers')
  await press('Take photo')
  for (let i = 0; i < 2; i++) {
    await press('Take photo')
    expect(await screen.findByText(/no larger than 2 MB/)).toBeTruthy()
  }
  await press('Take photo')
  await press('Remove photo')
  await press('Take photo')
  await press('Post')
  await ready()
  expect(sent).toEqual([
    {
      path: '1/actions',
      body: expect.objectContaining({
        body: 'Photo of flowers',
        image: 'data:image/jpeg;base64,Yg==',
      }),
    },
  ])
}, 30000)

test('a private or unavailable link stays in the current group, offline text can be retried or discarded', async () => {
  jest.mocked(Linking.getInitialURL).mockResolvedValueOnce('civictwine://groups/2/feed')
  render(<App />)
  expect(await screen.findByText('That group is unavailable.')).toBeTruthy()
  for (const label of ['Discard', 'Retry sync']) {
    await ready()
    fireEvent.changeText(screen.getByLabelText(/happening nearby/), 'Test ' + label)
    fetchMock.mockRejectedValueOnce(new Error('Offline'))
    await press('Post')
    await press(label)
    await ready()
    expect(screen.queryByText('Test ' + label)).toBeNull()
  }
  expect(sent.map((x) => x.body.body)).toEqual(['Test Retry sync'])
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('drafts.v1.1', '[]')
}, 30000)

test('Android notification consent and approximate location keep device coordinates out of requests', async () => {
  Platform.OS = 'android'
  process.env.EXPO_PUBLIC_PROJECT_ID = 'local-test'
  const ask = jest.mocked(Notifications.requestPermissionsAsync)
  ask.mockResolvedValueOnce({ granted: false } as Notifications.NotificationPermissionsStatus)
  ask.mockResolvedValueOnce({ granted: true } as Notifications.NotificationPermissionsStatus)
  const address: Location.LocationGeocodedAddress = {
    city: null,
    region: null,
    district: null,
    streetNumber: null,
    street: null,
    subregion: null,
    country: null,
    postalCode: null,
    name: null,
    isoCountryCode: null,
    timezone: null,
    formattedAddress: null,
  }
  const reverse = jest.mocked(Location.reverseGeocodeAsync)
  for (const value of [{ city: 'Portland' }, { region: 'West' }, null])
    reverse.mockResolvedValueOnce(value ? [{ ...address, ...value }] : [])
  render(<App />)
  await press('Groups')
  await press('Enable push notifications')
  expect(await screen.findByText(/disabled in device settings/)).toBeTruthy()
  expect(sent).toHaveLength(0)
  await press('Enable push notifications')
  expect(await screen.findByText('Notifications enabled.')).toBeTruthy()
  for (const region of ['Portland', 'West', '']) {
    await press('Use approximate location')
    await waitFor(() =>
      expect(screen.getByLabelText('Filter by city or region').props.value).toBe(region),
    )
  }
  expect(sent).toEqual([{ path: 'device', body: { push: 'synthetic-device' } }])
  await press('Open group')
  await ready()
}, 30000)

test('retrying a lost connection restores the session and sign out clears local data', async () => {
  fetchMock.mockRejectedValueOnce('offline')
  render(<App />)
  await press('Retry')
  await press('Groups')
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  await press('Sign out')
  await waitFor(() => expect(screen.getByText('Sign out')).toBeEnabled())
  await act(async () => {
    await alert.mock.calls[0][2]?.[1].onPress?.()
  })
  expect(await screen.findByText('Welcome back')).toBeTruthy()
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('drafts.v1.1')
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('civic.session.v1')
})

test('sign-in can restart verification or enter the local demo', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null)
  render(<App />)
  await press('Forgot password?')
  await press('Sign in')
  await press('Continue')
  expect(await screen.findByLabelText('Authenticator or recovery code if enabled')).toBeTruthy()
  await press('Start over')
  await press('Open local demo')
  await ready()
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('civic.session.v1', 'demo-token')
})

test('resuming the app refreshes before replaying an account draft', async () => {
  const initial = AppState.currentState
  const listener = jest.spyOn(AppState, 'addEventListener')
  jest
    .mocked(SecureStore.getItemAsync)
    .mockImplementation(async (key) => session(key) ?? JSON.stringify([draft]))
  try {
    render(<App />)
    await ready()
    const onChange = listener.mock.calls.filter(([event]) => event === 'change').at(-1)![1]
    Object.assign(AppState, { currentState: 'active' })
    await act(async () => {
      onChange('background')
      onChange('active')
    })
    await waitFor(() => expect(screen.queryByText('Retry sync')).toBeNull())
    expect(sent[0].body.body).toBe(draft.body)
    const afterReplay = listener.mock.calls.filter(([event]) => event === 'change').at(-1)![1]
    Object.assign(AppState, { currentState: 'background' })
    const before = fetchMock.mock.calls.length
    await act(async () => {
      afterReplay('active')
    })
    expect(fetchMock.mock.calls.length).toBe(before)
    Object.assign(AppState, { currentState: 'active' })
    await act(async () => {
      afterReplay('active')
    })
    await ready()
    expect(sent).toHaveLength(1)
  } finally {
    Object.assign(AppState, { currentState: initial })
  }
})

test('pull to refresh before sign-in stays local and ignores overlapping gestures', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null)
  render(<App />)
  await waitFor(() => expect(screen.getByText('Continue')).toBeEnabled())
  const control = screen.UNSAFE_getByType(ScrollView).props.refreshControl
  await act(async () => {
    await Promise.all([control.props.onRefresh(), control.props.onRefresh()])
  })
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('iOS permission refusal skips Android channel setup', async () => {
  Platform.OS = 'ios'
  process.env.EXPO_PUBLIC_PROJECT_ID = 'local-test'
  jest
    .mocked(Notifications.requestPermissionsAsync)
    .mockResolvedValueOnce({ granted: false } as Notifications.NotificationPermissionsStatus)
  render(<App />)
  await press('Groups')
  await press('Enable push notifications')
  expect(await screen.findByText(/disabled in device settings/)).toBeTruthy()
  expect(Notifications.setNotificationChannelAsync).not.toHaveBeenCalled()
})

test('insecure remote API origins are refused before sending credentials', async () => {
  const prior = process.env.EXPO_PUBLIC_API_URL
  try {
    process.env.EXPO_PUBLIC_API_URL = 'http://example.invalid'
    await jest.isolateModulesAsync(async () => {
      const { request } = jest.requireActual<typeof import('./src/client')>('./src/client')
      await expect(request('home', 'local-token')).rejects.toThrow('HTTPS')
    })
    expect(fetchMock).not.toHaveBeenCalled()
  } finally {
    if (prior === undefined) delete process.env.EXPO_PUBLIC_API_URL
    else process.env.EXPO_PUBLIC_API_URL = prior
  }
})
