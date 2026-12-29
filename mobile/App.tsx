import { encodedPhotoLimit } from '../shared/content'
import { useState, useEffect, useRef } from 'react'
import {
  AppState,
  Linking,
  TextInput,
  Image,
  ScrollView,
  View,
  Text,
  Pressable,
  StyleSheet,
  useColorScheme,
  Alert,
  Platform,
  RefreshControl,
  KeyboardAvoidingView,
} from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import * as SecureStore from 'expo-secure-store'
import * as Picker from 'expo-image-picker'
import * as Location from 'expo-location'
import * as Notifications from 'expo-notifications'
import * as Crypto from 'expo-crypto'
import { attendance, type Board, type Home, type Draft } from '../shared/model'
import type { Command } from '../shared/commands'
import {
  destination,
  base,
  key,
  request,
  Rejected,
  load,
  store,
  draftKey,
  flush,
} from './src/client'

const tabs = ['Feed', 'Events', 'Help', 'Chat', 'Groups'] as const
export default function App() {
  return (
    <SafeAreaProvider>
      <Neighborhood />
    </SafeAreaProvider>
  )
}
function Neighborhood() {
  const dark = useColorScheme() === 'dark'
  const color = dark ? '#f3f8f5' : '#172f26',
    surface = dark ? '#1c2b24' : 'white',
    accent = dark ? '#8ae3bc' : '#086447',
    muted = dark ? '#b8c8c2' : '#55675f'
  const card = [
    styles.card,
    { backgroundColor: surface, borderColor: dark ? '#34453e' : '#dfe6e2' },
  ]
  const [session, setSession] = useState<string>(),
    [home, setHome] = useState<Home>(),
    [board, setBoard] = useState<Board>()
  const [tab, setTab] = useState<(typeof tabs)[number]>('Feed'),
    [group, select] = useState(0),
    [peer, chat] = useState(0)
  const [status, setStatus] = useState('Starting…'),
    [pending, setPending] = useState(false),
    [text, write] = useState(''),
    [image, attach] = useState<string>()
  const [drafts, setDrafts] = useState<Draft[]>([]),
    [region, setRegion] = useState('')
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [challenge, setChallenge] = useState(''),
    [factor, setFactor] = useState(''),
    [code, setCode] = useState('')
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login')
  const [displayName, setDisplayName] = useState('')
  const [link, setLink] = useState<string>()
  const [demo, setDemo] = useState<number>()
  const busy = useRef(false)
  const current = home?.groups.find((g) => g.id === group && g.status === 'member')
  const unread = [...new Set(board?.notices?.filter((n) => !n.seen).map((n) => n.body))].slice(0, 3)
  const person = (id: number) => board?.people.find((p) => p.id === id)
  const clear = async () => {
    if (home) await SecureStore.deleteItemAsync(draftKey(home.me.id))
    await SecureStore.deleteItemAsync(key)
    setSession(undefined)
    setEmail('')
    setDisplayName('')
    setRegion('')
    setLink(undefined)
    setMode('login')
    setHome(undefined)
    setBoard(undefined)
    select(0)
    chat(0)
    setDrafts([])
    write('')
    attach(undefined)
    setTab('Feed')
  }
  async function run(task: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setStatus('')
    try {
      await task()
    } catch (error) {
      if (error instanceof Rejected && error.status === 401) await clear()
      setStatus(error instanceof Error ? error.message : 'Connection failed. Pull down to retry.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  async function refresh(s = session, g = group) {
    if (!s) return
    const data = await request<Home>('home', s)
    const active = data.groups.filter((x) => x.status === 'member')
    const next = active.find((x) => x.id === g)?.id ?? active[0]?.id ?? 0
    if (home?.me.id !== data.me.id) setDrafts(await load(data.me.id))
    setHome(data)
    if (next !== group) {
      setBoard(undefined)
      write('')
      attach(undefined)
      chat(0)
      select(next)
    }
    if (!next) {
      setTab('Groups')
      setBoard(undefined)
    } else setBoard(await request<Board>(next + '/board', s))
  }
  async function login(s: string) {
    await SecureStore.setItemAsync(key, s)
    setSession(s)
    setPassword('')
    setChallenge('')
    setCode('')
    setFactor('')
    await refresh(s)
  }
  useEffect(() => {
    void run(async () => {
      const saved = await SecureStore.getItemAsync(key)
      if (saved) await login(saved)
      else setDemo((await request<{ profiles: { id: number }[] }>('config')).profiles[0]?.id)
    })
  }, [])
  useEffect(() => {
    let active = true
    void Linking.getInitialURL()
      .then((url) => {
        if (active && url) setLink(url)
      })
      .catch(() => setStatus('Could not open link.'))
    const sub = Linking.addEventListener('url', (event) => setLink(event.url))
    return () => {
      active = false
      sub.remove()
    }
  }, [])
  useEffect(() => {
    if (!link || !home || pending) return
    if (!link.startsWith('civictwine:')) {
      setLink(undefined)
      return
    }
    const target = destination(link)
    setLink(undefined)
    if (!target || !home.groups.some((g) => g.id === target.group && g.status === 'member')) {
      setStatus('That group is unavailable.')
      return
    }
    void run(async () => {
      await refresh(session, target.group)
      setTab(target.tab)
    })
  }, [link, home, pending])
  useEffect(() => {
    if (!session) return
    const tick = () => {
      if (AppState.currentState === 'active' && !busy.current)
        void run(async () => {
          await refresh()
          if (drafts.length && home) {
            await flush(home.me.id, session, drafts, setDrafts)
            await refresh()
          }
        })
    }
    const timer = setInterval(tick, tab === 'Chat' ? 5000 : 30000)
    const listener = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick()
    })
    return () => {
      listener.remove()
      clearInterval(timer)
    }
  }, [session, group, tab, drafts, home?.me.id])
  async function act(cmd: Command, id = group) {
    await request(id + '/actions', session, cmd)
    await refresh()
  }
  async function post() {
    if (!session || !home || !text.trim()) return
    if (image) {
      await act({ type: 'post', category: 'General', body: text, image })
      write('')
      attach(undefined)
      return
    }
    const user = home.me.id
    const queue: Draft[] = [
      ...drafts,
      { user, group, operation: Crypto.randomUUID(), body: text.trim(), category: 'General' },
    ]
    await store(user, queue)
    setDrafts(queue)
    write('')
    await flush(user, session, queue, setDrafts)
    await refresh()
  }
  async function photo() {
    if (!(await Picker.requestCameraPermissionsAsync()).granted)
      throw Error('Camera access denied. You can still post text.')
    const result = await Picker.launchCameraAsync({
      base64: true,
      quality: 0.55,
      mediaTypes: ['images'],
    })
    if (result.canceled) return
    const bytes = result.assets[0].base64
    if (!bytes || bytes.length > encodedPhotoLimit)
      throw Error('Choose a photo no larger than 2 MB.')
    attach('data:image/jpeg;base64,' + bytes)
  }
  async function locate() {
    if (!(await Location.requestForegroundPermissionsAsync()).granted)
      throw Error('Location access denied. Enter a city instead.')
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low })
    const [address] = await Location.reverseGeocodeAsync({
      latitude: coords.latitude,
      longitude: coords.longitude,
    })
    setRegion(address?.city ?? address?.region ?? '')
  }
  async function enable() {
    const projectId = process.env.EXPO_PUBLIC_PROJECT_ID
    if (!projectId) throw Error('Push delivery is not configured for this build.')
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Updates',
        importance: Notifications.AndroidImportance.DEFAULT,
      })
    if (!(await Notifications.requestPermissionsAsync()).granted)
      throw Error('Notifications are disabled in device settings.')
    const push = (await Notifications.getExpoPushTokenAsync({ projectId })).data
    await request('device', session, { push })
    setStatus('Notifications enabled.')
  }
  const button = (label: string, fn: () => Promise<unknown> | void, primary = false) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      disabled={pending}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? '#096648' : dark ? '#263f33' : '#e8f4ed',
          opacity: pressed || pending ? 0.65 : 1,
        },
      ]}
      onPress={() =>
        run(async () => {
          await fn()
        })
      }
    >
      <Text style={{ fontWeight: '700', color: primary ? 'white' : accent }}>{label}</Text>
    </Pressable>
  )
  const field = (label: string, value: string, change: (s: string) => void, secure = false) => (
    <TextInput
      accessibilityLabel={label}
      style={[styles.field, { color, backgroundColor: surface }]}
      placeholder={label}
      placeholderTextColor={muted}
      autoCapitalize="none"
      value={value}
      onChangeText={change}
      secureTextEntry={secure}
      maxLength={secure ? 128 : 1000}
    />
  )
  const title = (s: string) => <Text style={[styles.title, { color }]}>{s}</Text>
  const copy = (s: string) => <Text style={{ color, fontSize: 16, lineHeight: 23 }}>{s}</Text>
  const note = (s: string) => <Text style={{ color: muted, lineHeight: 20 }}>{s}</Text>
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: dark ? '#101815' : '#f5f7f5' }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.row, { paddingHorizontal: 18, paddingVertical: 12 }]}>
          <Text style={{ color: accent, fontSize: 26, fontWeight: '800', letterSpacing: -1 }}>
            Civictwine
          </Text>
          {current && note(current.name)}
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 14 }}
          refreshControl={
            <RefreshControl refreshing={pending} onRefresh={() => run(() => refresh())} />
          }
        >
          {!!status && (
            <Text accessibilityRole="alert" style={{ color }}>
              {status}
            </Text>
          )}
          {!session ? (
            <View style={card}>
              <Image style={styles.hero} source={{ uri: base + '/maplewood.webp' }} />
              {title(
                challenge
                  ? 'Check your email'
                  : mode === 'register'
                    ? 'Join Civictwine'
                    : mode === 'reset'
                      ? 'Reset password'
                      : 'Welcome back',
              )}
              {challenge ? (
                <>
                  {field('Eight-digit code', code, setCode)}
                  {mode !== 'register' &&
                    field('Authenticator or recovery code if enabled', factor, setFactor, true)}
                  {button(
                    'Verify',
                    async () =>
                      login(
                        (
                          await request<{ token: string }>('verify', undefined, {
                            challenge,
                            code,
                            factor,
                          })
                        ).token,
                      ),
                    true,
                  )}
                  {button('Start over', () => setChallenge(''))}
                </>
              ) : (
                <>
                  {mode === 'register' && field('Display name', displayName, setDisplayName)}
                  {field('Email', email, setEmail)}
                  {field(
                    mode === 'login' ? 'Password' : 'New password (15+ characters)',
                    password,
                    setPassword,
                    true,
                  )}
                  {button(
                    'Continue',
                    async () => {
                      const data = await request<{ challenge: string; localCode?: string }>(
                        'challenge',
                        undefined,
                        {
                          mode,
                          email,
                          password,
                          name: mode === 'register' ? displayName : undefined,
                        },
                      )
                      setChallenge(data.challenge)
                      if (data.localCode) setCode(data.localCode)
                    },
                    true,
                  )}
                  {button(mode === 'register' ? 'Back to sign in' : 'Create account', () => {
                    setPassword('')
                    setMode(mode === 'register' ? 'login' : 'register')
                  })}
                  {mode !== 'register' &&
                    button(mode === 'reset' ? 'Sign in' : 'Forgot password?', () => {
                      setPassword('')
                      setMode(mode === 'reset' ? 'login' : 'reset')
                    })}
                  {demo &&
                    button('Open local demo', async () =>
                      login(
                        (await request<{ token: string }>('demo', undefined, { id: demo })).token,
                      ),
                    )}
                </>
              )}
            </View>
          ) : !home ? (
            button('Retry', () => refresh())
          ) : (
            <>
              {title(tab === 'Feed' ? 'Neighborhood feed' : tab)}
              {tab === 'Groups' && (
                <>
                  {note('@' + home.me.username)}
                  {field('Filter by city or region', region, setRegion)}
                  {button('Use approximate location', locate)}
                  {home.groups
                    .filter((g) => g.region.toLowerCase().includes(region.toLowerCase()))
                    .map((g) => (
                      <View key={g.id} style={card}>
                        {title(g.name)}
                        {note(g.region + ' · ' + g.count + ' members')}
                        {copy(g.rules)}
                        {g.status === 'member'
                          ? button('Open group', async () => {
                              await refresh(session, g.id)
                              setTab('Feed')
                            })
                          : g.status === 'outside'
                            ? button('Request to join', () => act({ type: 'join' }, g.id))
                            : note(g.status)}
                      </View>
                    ))}
                  {button('Enable push notifications', enable)}
                  {button('Sign out', () =>
                    Alert.alert('Sign out?', 'Local drafts will be removed.', [
                      { text: 'Cancel' },
                      {
                        text: 'Sign out',
                        onPress: () =>
                          run(async () => {
                            try {
                              await request('logout', session, {})
                            } finally {
                              await clear()
                            }
                          }),
                      },
                    ]),
                  )}
                </>
              )}
              {current && tab === 'Feed' && (
                <>
                  <View style={card}>
                    {field('What’s happening nearby?', text, write)}
                    {note('Photos up to 2 MB · 3 upload attempts per 10 minutes')}
                    {image && <Image source={{ uri: image }} style={styles.hero} />}
                    <View style={styles.row}>
                      {image
                        ? button('Remove photo', () => attach(undefined))
                        : button('Take photo', photo)}
                      {button('Post', post, true)}
                    </View>
                  </View>
                  {board?.pending?.map((item) => (
                    <View key={item.id} style={card}>
                      {copy('Waiting for review')}
                      {note(item.reason + ' · Private for up to 7 days')}
                      {item.submission.title && copy(item.submission.title)}
                      {copy(item.submission.body)}
                      {button('Withdraw', () =>
                        Alert.alert('Withdraw submission?', 'This removes your text from review.', [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Withdraw',
                            style: 'destructive',
                            onPress: () => run(() => act({ type: 'withdraw', id: item.id })),
                          },
                        ]),
                      )}
                    </View>
                  ))}
                  {unread.length > 0 && (
                    <View style={card}>
                      {note('Recent updates')}
                      {unread.map((body) => (
                        <View key={body}>{copy(body)}</View>
                      ))}
                    </View>
                  )}
                  {drafts
                    .filter((d) => d.group === group)
                    .map((d) => (
                      <View style={card} key={d.operation}>
                        {note('Pending · not yet confirmed')}
                        {copy(d.body)}
                        {button('Retry sync', async () => {
                          await flush(home.me.id, session, drafts, setDrafts)
                          await refresh()
                        })}
                        {button('Discard', async () => {
                          const next = drafts.filter((item) => item.operation !== d.operation)
                          await store(home.me.id, next)
                          setDrafts(next)
                        })}
                      </View>
                    ))}
                  {board?.posts.map((p) => (
                    <View key={p.id} style={card}>
                      <View style={styles.row}>
                        {person(p.author)?.avatar && (
                          <Image
                            style={styles.avatar}
                            source={{ uri: base + person(p.author)?.avatar }}
                          />
                        )}
                        {copy(person(p.author)?.name ?? 'Neighbor')}
                        {note(p.category)}
                      </View>
                      {copy(p.body)}
                      {(p.art || p.image) && (
                        <Image
                          accessibilityLabel="Neighborhood post photo"
                          style={styles.hero}
                          source={
                            p.art
                              ? { uri: base + p.art, cache: 'force-cache' }
                              : {
                                  uri: base + '/api/' + group + '/image/' + p.id,
                                  headers: { Authorization: 'Bearer ' + session },
                                  cache: 'reload',
                                }
                          }
                        />
                      )}
                      <View style={styles.row}>
                        {button((p.liked ? 'Unlike' : 'Like') + ' · ' + p.likes, () =>
                          act({ type: 'react', kind: 'like', active: !p.liked, id: p.id }),
                        )}
                        {button(p.saved ? 'Unsave' : 'Save', () =>
                          act({ type: 'react', kind: 'save', active: !p.saved, id: p.id }),
                        )}
                      </View>
                      {p.replies.map((r) => (
                        <Text key={r.id} style={{ color: muted }}>
                          {person(r.author)?.name} · {r.body}
                        </Text>
                      ))}
                    </View>
                  ))}
                </>
              )}
              {tab === 'Events' &&
                board?.events.map((e) => (
                  <View key={e.id} style={card}>
                    {title(e.title)}
                    {copy(new Date(e.starts).toLocaleString())}
                    {note(e.place + ' · ' + Math.min(e.total, e.capacity) + ' attending')}
                    {button(
                      e.position ? attendance(e) + ' · Cancel' : attendance(e),
                      () => act({ type: 'rsvp', id: e.id, going: !e.position }),
                      true,
                    )}
                  </View>
                ))}
              {tab === 'Help' &&
                board?.requests.map((t) => (
                  <View key={t.id} style={card}>
                    {title(t.title)}
                    {copy(t.body)}
                    {note(
                      t.done
                        ? 'Complete'
                        : t.assignee
                          ? 'Assigned'
                          : (person(t.author)?.name ?? ''),
                    )}
                    {!t.assignee &&
                      t.author !== home.me.id &&
                      (t.offers.includes(home.me.id) ? (
                        <View>
                          {note('Offer sent')}
                          {button('Withdraw offer', () =>
                            Alert.alert(
                              'Withdraw your offer?',
                              t.title + ' · The requester will be notified.',
                              [
                                { text: 'Keep offer', style: 'cancel' },
                                {
                                  text: 'Withdraw',
                                  style: 'destructive',
                                  onPress: () =>
                                    run(() => act({ type: 'withdrawOffer', id: t.id })),
                                },
                              ],
                            ),
                          )}
                        </View>
                      ) : (
                        button('Offer to help', () => act({ type: 'offer', id: t.id }), true)
                      ))}
                    {t.author === home.me.id &&
                      !t.assignee &&
                      t.offers.map((id) => (
                        <View key={id}>
                          {button('Accept ' + person(id)?.name, () =>
                            act({ type: 'assign', id: t.id, person: id }),
                          )}
                        </View>
                      ))}
                    {!t.done &&
                      t.assignee === home.me.id &&
                      button('Mark complete', () => act({ type: 'complete', id: t.id }))}
                  </View>
                ))}
              {tab === 'Chat' &&
                (!person(peer) ? (
                  board?.people
                    .filter((p) => p.id !== home.me.id)
                    .map((p) => (
                      <View key={p.id}>
                        {button(p.name, async () => {
                          write('')
                          chat(p.id)
                          await act({ type: 'read', id: p.id })
                        })}
                      </View>
                    ))
                ) : (
                  <>
                    {button('All neighbors', () => {
                      write('')
                      chat(0)
                    })}
                    {title(person(peer)!.name)}
                    {board?.messages
                      .filter((m) => m.sender === peer || m.recipient === peer)
                      .map((m) => (
                        <View key={m.id} style={card}>
                          {note(person(m.sender)?.name ?? '')}
                          {copy(m.body)}
                        </View>
                      ))}
                    {field('Your message', text, write)}
                    {note('3 messages per minute across all conversations')}
                    {button(
                      'Send',
                      async () => {
                        await act({ type: 'message', id: peer, body: text })
                        write('')
                      },
                      true,
                    )}
                  </>
                ))}
            </>
          )}
        </ScrollView>
        {home && (
          <View style={[styles.row, { padding: 8, backgroundColor: surface }]}>
            {tabs.map((t) => (
              <Pressable
                disabled={pending}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t }}
                style={styles.button}
                key={t}
                onPress={() => {
                  write('')
                  attach(undefined)
                  setTab(t)
                }}
              >
                <Text
                  style={{
                    fontWeight: tab === t ? '800' : '500',
                    color: tab === t ? accent : muted,
                  }}
                >
                  {t}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
const styles = StyleSheet.create({
  card: { padding: 16, gap: 12, borderRadius: 18, borderWidth: 1 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  button: {
    minHeight: 46,
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
  },
  field: {
    borderWidth: 1,
    borderColor: '#82958d',
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    minHeight: 48,
  },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.6 },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  hero: { width: '100%', aspectRatio: 2, borderRadius: 12 },
})
