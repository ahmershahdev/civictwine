import { createRoot } from 'react-dom/client'
import { useState, useEffect } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import {
  Home as House,
  Compass,
  CalendarDays,
  HandHeart,
  MessageCircle,
  Bookmark,
  Bell,
  Search,
  Settings,
  Plus,
  ChevronDown,
  MapPin,
  Menu,
  UsersRound,
  ShieldCheck,
  Sprout,
  Footprints,
  BookOpen,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react'
import { canReview, type Home, type Board, type Group } from '../shared/model'
import {
  Select,
  api,
  Avatar,
  Brand,
  Dialog,
  Form,
  NetworkError,
  Loading,
  type ActionResult,
  type Page,
  type View,
} from './common'
import { Feed, Composer, Sidebar } from './feed'
import { Pages } from './pages'
import './style.css'
const cache = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true } },
})
type Config = { demo: boolean; profiles: { id: number; name: string }[] }
function Login({ config, ready }: { config: Config; ready: () => void }) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login')
  const [pending, setPending] = useState<{ challenge: string; localCode?: string }>()
  return (
    <main className="auth panel">
      <img src="/maplewood.webp" className="landscape" alt="" />
      <div className="pad stack">
        <Brand />
        {pending ? (
          <>
            <h1>Check your email</h1>
            <p>If your details match, use the single-use code within 10 minutes.</p>
            {pending.localCode && <strong>Local demo code · {pending.localCode}</strong>}
            <Form
              label="Verify"
              submit={async (f) => {
                await api('verify', {
                  challenge: pending.challenge,
                  code: f.code,
                  factor: f.factor,
                })
                ready()
              }}
            >
              <label>
                Verification code
                <input
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  pattern="[0-9]{8}"
                />
              </label>
              {mode !== 'register' && (
                <label>
                  Authenticator or recovery code
                  <input name="factor" maxLength={24} autoComplete="off" />
                  <small>Leave blank if you haven’t set up an authenticator.</small>
                </label>
              )}
            </Form>
            <button className="link" onClick={() => setPending(undefined)}>
              Start over
            </button>
          </>
        ) : (
          <>
            <h1>
              {mode === 'login'
                ? 'Welcome back'
                : mode === 'reset'
                  ? 'Reset your password'
                  : 'Meet your neighbors'}
            </h1>
            <Form
              key={mode}
              label="Continue"
              submit={async (f) => setPending(await api('challenge', { ...f, mode }))}
            >
              {mode === 'register' && (
                <label>
                  Display name
                  <input name="name" required maxLength={60} />
                </label>
              )}
              <label>
                Email
                <input name="email" type="email" autoComplete="email" required />
              </label>
              <label>
                {mode === 'login' ? 'Password' : 'New password (15+ characters)'}
                <input
                  name="password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={mode === 'login' ? 1 : 15}
                />
              </label>
            </Form>
            <div className="between">
              <button
                className="link"
                onClick={() => setMode(mode === 'register' ? 'login' : 'register')}
              >
                {mode === 'register' ? 'Sign in' : 'Create account'}
              </button>
              <button
                className="link"
                onClick={() => setMode(mode === 'reset' ? 'login' : 'reset')}
              >
                {mode === 'reset' ? 'Sign in' : 'Forgot password?'}
              </button>
            </div>
            {config.demo && (
              <Form
                label="Open local demo"
                submit={async (f) => {
                  await api('demo', { id: Number(f.id) })
                  ready()
                }}
              >
                <label>
                  Demo profile
                  <Select name="id">
                    {config.profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </label>
              </Form>
            )}
          </>
        )}
      </div>
    </main>
  )
}
const empty: Board = {
  pending: [],
  posts: [],
  requests: [],
  messages: [],
  people: [],
  events: [],
  notices: [],
}
function Workspace({ home, logout }: { home: Home; logout: () => Promise<void> }) {
  const groups = home.groups.filter((g) => g.status === 'member')
  const [selected, select] = useState(groups[0]?.id)
  const g =
    groups.find((g) => g.id === selected) ??
    groups[0] ??
    ({ id: 0, name: 'Choose a group', role: null } as Group)
  const [current, setPage] = useState<Page>('Home feed'),
    [query, search] = useState(''),
    [peer, setPeer] = useState(0)
  const permitted = current === 'Moderation' && !canReview(g.role) ? 'Home feed' : current
  const page = g.id || permitted === 'Settings' ? permitted : 'Explore'
  const [popup, show] = useState(''),
    [toast, tell] = useState(''),
    [offline, setOffline] = useState(!navigator.onLine)
  const key = ['board', home.me.id, g.id]
  const result = useQuery({
    queryKey: key,
    queryFn: () => api<Board>(g.id + '/board'),
    enabled: !!g.id,
    refetchInterval: 30000,
  })
  const board = result.data ?? empty
  useEffect(() => {
    function sync() {
      setOffline(!navigator.onLine)
      if (navigator.onLine) void cache.invalidateQueries()
    }
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    const events = g.id ? new EventSource('/api/' + g.id + '/updates') : null
    let timer: ReturnType<typeof setTimeout>
    if (events) {
      events.onopen = () =>
        void cache.invalidateQueries({ queryKey: key }, { cancelRefetch: false })
      events.onmessage = () => {
        clearTimeout(timer)
        timer = setTimeout(
          () => void cache.invalidateQueries({ queryKey: key }, { cancelRefetch: false }),
          250,
        )
      }
    }
    return () => {
      clearTimeout(timer)
      events?.close()
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [g.id])
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => tell(''), 3500)
      return () => clearTimeout(t)
    }
  }, [toast])
  useEffect(() => {
    document.title = page + ' · Civictwine'
  }, [page])
  const go = (p: Page) => {
    search('')
    show('')
    setPage(p)
    window.scrollTo(0, 0)
  }
  const choose = (id: number) => {
    select(id)
    setPeer(0)
    go('Home feed')
  }
  const refresh = async () => {
    await cache.invalidateQueries()
  }
  const v: View = {
    g,
    home,
    board,
    go,
    page,
    query,
    peer,
    chat: (id) => {
      go('Messages')
      setPeer(id)
    },
    logout,
    choose,
    tell,
    refresh,
    act: async (cmd, group) => {
      try {
        return await v.run(cmd, group)
      } catch (error) {
        tell(error instanceof NetworkError ? error.message : 'Connection failed. Try again.')
        return undefined
      }
    },
    run: async (cmd, group = g.id, operation) => {
      const result = await api<ActionResult>(group + '/actions', cmd, operation)
      if (
        [
          'react',
          'reply',
          'rsvp',
          'read',
          'message',
          'post',
          'seen',
          'event',
          'request',
          'complete',
          'assign',
          'offer',
          'feedback',
          'remove',
        ].includes(cmd.type)
      ) {
        await cache.invalidateQueries({ queryKey: key })
      } else await refresh()
      if (result.held) tell('Sent for review. Track it in your home feed.')
      return result
    },
  }
  const unread = board.messages.filter((m) => m.recipient === home.me.id && !m.seen).length
  const nav = (
    <nav aria-label="Main navigation">
      <button className="location" onClick={() => go('Explore')}>
        <MapPin size={21} />
        <span>{g.name}</span>
        <ChevronDown className="ml-auto" size={18} />
      </button>
      {(
        [
          ['Home feed', House],
          ['Explore', Compass],
          ['Events', CalendarDays],
          ['Help board', HandHeart],
          ['Messages', MessageCircle],
          ['Saved', Bookmark],
          ['Neighbors', UsersRound],
          ['Moderation', ShieldCheck],
        ] as const
      ).map(([p, I]) =>
        (p !== 'Moderation' || canReview(g.role)) && (g.id || p === 'Explore') ? (
          <button
            key={p}
            aria-current={page === p ? 'page' : undefined}
            className="navitem"
            onClick={() => go(p)}
          >
            <I />
            {p}
            {p === 'Messages' && unread > 0 && <span className="count ml-auto">{unread}</span>}
          </button>
        ) : null,
      )}
      <div className="divide">
        <div className="between">
          <h3>My groups</h3>
          <button className="icon" onClick={() => go('Explore')} aria-label="Find a group">
            <Plus size={19} />
          </button>
        </div>
        {groups.slice(1, 6).map((group, i) => {
          const Icon = [Sprout, Footprints, BookOpen, UsersRound][Math.min(i, 3)]
          return (
            <button className="navitem group" key={group.id} onClick={() => choose(group.id)}>
              <span className={'glyph c' + i}>
                <Icon size={18} />
              </span>
              {group.name}
            </button>
          )
        })}
        <button className="link mt-2" onClick={() => go('Explore')}>
          Browse groups
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="divide">
        <button
          className="navitem"
          onClick={() => go('Settings')}
          aria-current={page === 'Settings' ? 'page' : undefined}
        >
          <Settings />
          Settings
        </button>
      </div>
    </nav>
  )
  const close = () => show('')
  return (
    <>
      <header>
        <div className="bar shell">
          <button className="mobile icon" aria-label="Menu" onClick={() => show('menu')}>
            <Menu />
          </button>
          <button aria-label="Civictwine home" onClick={() => go('Home feed')}>
            <Brand />
          </button>
          <div className="row search">
            <Search size={21} />
            <input
              type="search"
              value={query}
              placeholder="Search posts"
              aria-label="Search posts"
              onChange={(e) => {
                setPage('Home feed')
                search(e.target.value)
              }}
            />
          </div>
          <div className="row tools">
            {!!g.id && (
              <button className="primary" aria-label="Create post" onClick={() => show('create')}>
                <Plus size={21} />
                <span className="wide">Create post</span>
              </button>
            )}
            <button
              className="icon relative"
              aria-label="Notifications"
              onClick={() => go('Notifications')}
            >
              <Bell />
              {board.notices.some((n) => !n.seen) && <span className="unread" />}
            </button>
            <button
              className="row gap-1 profile"
              aria-label="Profile and settings"
              onClick={() => go('Settings')}
            >
              <Avatar person={home.me} />
              <ChevronDown className="wide" size={16} />
            </button>
          </div>
        </div>
      </header>
      <div className="layout shell">
        <aside className="left" aria-label="Group navigation">
          {nav}
        </aside>
        <main id="main" key={page + g.id}>
          {offline && (
            <div role="status" className="panel pad mb-4">
              Offline. Reconnect before sending changes.
            </div>
          )}
          {page !== 'Home feed' && (
            <button className="mobile link mb-3" onClick={() => go('Home feed')}>
              <ArrowLeft size={16} />
              Home
            </button>
          )}
          {query && (
            <button className="mobile link mb-2" onClick={() => search('')}>
              Clear search · {query}
            </button>
          )}
          <div className="between mb-5" aria-live="polite">
            <h1>{page === 'Home feed' ? 'Neighborhood feed' : page}</h1>
            {!!g.id && page === 'Home feed' && (
              <button className="mobile link" onClick={() => go('Explore')}>
                <MapPin size={16} />
                {g.name}
              </button>
            )}
          </div>
          {result.isLoading ? (
            <Loading preview>Loading {g.name}…</Loading>
          ) : result.error && page !== 'Explore' && page !== 'Settings' ? (
            <button className="secondary" onClick={refresh}>
              Reload neighborhood
            </button>
          ) : page === 'Home feed' || page === 'Saved' ? (
            <Feed key={g.id + page} v={v} open={(p) => show(p ? 'photo' : 'create')} />
          ) : (
            <Pages key={g.id + page} v={v} />
          )}
        </main>
        {!!g.id && result.data && <Sidebar v={v} />}
      </div>
      {popup === 'menu' && (
        <Dialog title="Menu" close={close}>
          <form
            className="mb-4"
            onSubmit={(e) => {
              e.preventDefault()
              close()
              setPage('Home feed')
            }}
          >
            <label>
              Search posts
              <input
                type="search"
                name="query"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <button type="submit" className="link">
              Search
            </button>
          </form>
          {nav}
        </Dialog>
      )}
      {(popup === 'create' || popup === 'photo') && (
        <Composer v={v} close={close} photo={popup === 'photo'} />
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </>
  )
}
function App() {
  const [signed, setSigned] = useState(!localStorage.getItem('signedOut'))
  const config = useQuery({ queryKey: ['config'], queryFn: () => api<Config>('config') })
  const home = useQuery({
    queryKey: ['home'],
    enabled: signed && !!config.data,
    refetchInterval: 45000,
    queryFn: async () => {
      try {
        return await api<Home>('home')
      } catch (e) {
        if (!(e instanceof NetworkError && e.status === 401)) throw e
        const id = config.data?.profiles[0]?.id
        if (id && !sessionStorage.getItem('visited')) {
          sessionStorage.setItem('visited', 'yes')
          await api('demo', { id })
          return api<Home>('home')
        }
        return null
      }
    },
  })
  if (config.isError || (home.isError && !home.data))
    return (
      <main className="auth pad panel">
        <h1>Couldn’t connect</h1>
        <button className="link" onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    )
  if (!config.data || (signed && home.isPending))
    return (
      <main className="splash">
        <Brand />
        <Loading>Loading your neighborhood…</Loading>
      </main>
    )
  if (!signed || !home.data)
    return (
      <Login
        config={config.data}
        ready={() => {
          localStorage.removeItem('signedOut')
          setSigned(true)
          void home.refetch()
        }}
      />
    )
  return (
    <Workspace
      key={home.data.me.id}
      home={home.data}
      logout={async () => {
        await api('logout', {})
        localStorage.setItem('signedOut', '1')
        setSigned(false)
        cache.clear()
      }}
    />
  )
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={cache}>
    <App />
  </QueryClientProvider>,
)
