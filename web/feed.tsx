import { HeldItem } from './held'
import { photoLimit, photoTypes } from '../shared/content'
import { useRef, useState } from 'react'
import {
  Bookmark,
  Heart,
  MessageCircle,
  Ellipsis,
  ImagePlus,
  HandHeart,
  CalendarDays,
  SlidersHorizontal,
  BadgeCheck,
  MapPin,
  ChevronRight,
  Send,
  Flag,
  UsersRound,
} from 'lucide-react'
import { categories, canReview, type Post } from '../shared/model'
import {
  Select,
  Avatar,
  Dialog,
  Empty,
  Form,
  Report,
  api,
  find,
  time,
  date,
  type View,
} from './common'

export function Composer({ v, close, photo }: { v: View; close: () => void; photo: boolean }) {
  const [image, setImage] = useState<string>(),
    [error, setError] = useState(''),
    [reading, setReading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const current = useRef<FileReader | null>(null)
  function attach(file?: File) {
    current.current?.abort()
    setReading(false)
    setImage(undefined)
    setError('')
    if (!file) return
    if (!file.size || !photoTypes.includes(file.type)) {
      setError('Choose a non-empty JPEG, PNG or WebP photo.')
      return
    }
    if (file.size > photoLimit) {
      setError('Choose a photo no larger than 2 MB.')
      return
    }
    const reader = new FileReader()
    current.current = reader
    setReading(true)
    reader.onload = () => setImage(String(reader.result))
    reader.onerror = () => setError('Could not read this photo. Choose another file.')
    reader.onloadend = () => setReading(false)
    reader.readAsDataURL(file)
  }
  return (
    <Dialog title="Create post" close={close}>
      <Form
        label="Post to community"
        disabled={reading || !!error}
        submit={async (f) => {
          const result = await v.run({
            type: 'post',
            category: f.category as (typeof categories)[number],
            body: f.body,
            image,
          })
          close()
          v.go('Home feed')
          if (!result.held && !result.replayed) v.tell('Posted to ' + v.g.name + '.')
        }}
      >
        <div className="row">
          <Avatar person={v.home.me} />
          <div>
            <strong>{v.home.me.name}</strong>
            <small>{v.g.name} members</small>
          </div>
        </div>
        <label>
          Post
          <textarea
            name="body"
            required
            maxLength={2000}
            data-initial-focus={!photo}
            placeholder="What’s happening nearby?"
          />
        </label>
        <label>
          Topic
          <Select name="category">
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </label>
        <label>
          Photo (optional)
          <input
            type="file"
            data-initial-focus={photo}
            ref={input}
            aria-describedby="photo-help"
            accept={photoTypes.join(',')}
            onChange={(e) => attach(e.currentTarget.files?.[0])}
          />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <small id="photo-help" role="status">
          {reading
            ? 'Reading photo…'
            : 'JPEG, PNG or WebP up to 2 MB. 3 upload attempts per 10 minutes.'}
        </small>
        {(error || image || reading) && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              input.current!.value = ''
              attach()
            }}
          >
            Remove photo
          </button>
        )}
      </Form>
    </Dialog>
  )
}
function Article({ p, v }: { p: Post; v: View }) {
  const person = find(v.board, p.author)
  const [thread, setThread] = useState(false),
    [menu, setMenu] = useState(false),
    [report, setReport] = useState<number>()
  const mine = v.home.me.id === p.author
  return (
    <article className="panel post">
      <div className="between">
        <button className="row text-left" onClick={() => setMenu(true)}>
          <Avatar person={person} />
          <span>
            <strong className="row gap-1">
              {person?.name}
              {person?.role === 'organizer' && (
                <BadgeCheck className="check" size={17} aria-label="Organizer" />
              )}
            </strong>
            <small>
              {time(p.created)} <span className="dot">·</span> {v.g.name}
            </small>
          </span>
        </button>
        <span className="row gap-1">
          <span className={'topic ' + (p.category === 'Announcement' ? 'gold' : '')}>
            {p.category}
          </span>
          <button className="icon" aria-label="Post options" onClick={() => setMenu(true)}>
            <Ellipsis />
          </button>
        </span>
      </div>
      <p dir="auto" className="copy">
        {p.body}
      </p>
      {(p.art || p.image) && (
        <img
          className="feature"
          src={p.art || '/api/' + v.g.id + '/image/' + p.id}
          alt={
            p.art ? 'Flowers and fresh produce at the outdoor market' : 'Photo from ' + person?.name
          }
        />
      )}
      <div className="row actions">
        <button
          aria-label={p.likes ? 'Like · ' + p.likes : 'Like'}
          aria-pressed={p.liked}
          onClick={() => v.act({ type: 'react', id: p.id, kind: 'like', active: !p.liked })}
        >
          <Heart fill={p.liked ? 'currentColor' : 'none'} />
          {p.likes || 'Like'}
        </button>
        <button
          aria-label={p.replies.length ? 'Comments · ' + p.replies.length : 'Comment'}
          aria-expanded={thread}
          onClick={() => setThread(!thread)}
        >
          <MessageCircle />
          {p.replies.length || 'Comment'}
        </button>
        {!mine && (
          <button onClick={() => v.chat(p.author)}>
            <Send />
            Message
          </button>
        )}
        <button
          className="ml-auto icon"
          aria-label="Save post"
          aria-pressed={p.saved}
          onClick={() => v.act({ type: 'react', id: p.id, kind: 'save', active: !p.saved })}
        >
          <Bookmark fill={p.saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      {thread && (
        <section className="stack pb-4">
          <h3>Comments</h3>
          {p.replies.map((r) => (
            <div className="row" key={r.id}>
              <Avatar small person={find(v.board, r.author)} />
              <div>
                <strong>{find(v.board, r.author)?.name}</strong>
                <p dir="auto">{r.body}</p>
              </div>
              {r.author !== v.home.me.id && (
                <button
                  className="icon ml-auto"
                  aria-label="Report reply"
                  onClick={() => setReport(r.id)}
                >
                  <Flag size={16} />
                </button>
              )}
            </div>
          ))}
          <Form label="Reply" submit={(f) => v.run({ type: 'reply', id: p.id, body: f.body })}>
            <input
              aria-label="Your comment"
              name="body"
              required
              placeholder="Write a comment…"
              maxLength={2000}
            />
          </Form>
        </section>
      )}
      {menu && (
        <Dialog title={person?.name ?? 'Post options'} close={() => setMenu(false)}>
          <div className="stack">
            {!mine && (
              <>
                <button className="secondary" onClick={() => v.chat(p.author)}>
                  Message
                </button>
                <button
                  className="secondary"
                  onClick={async () => {
                    await v.act({
                      type: 'relationship',
                      kind: person?.following ? 'clear' : 'follow',
                      id: p.author,
                    })
                    setMenu(false)
                  }}
                >
                  {person?.following ? 'Unfollow' : 'Follow'}
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    setMenu(false)
                    setReport(0)
                  }}
                >
                  Report post
                </button>
                <button
                  className="secondary"
                  onClick={() => v.act({ type: 'relationship', kind: 'block', id: p.author })}
                >
                  Block neighbor
                </button>
              </>
            )}
            {(mine || canReview(v.g.role)) && (
              <Form label="Remove post" danger submit={() => v.run({ type: 'remove', id: p.id })}>
                <p>Removing this post hides it from everyone in the group.</p>
              </Form>
            )}
          </div>
        </Dialog>
      )}
      {report !== undefined && (
        <Report
          v={v}
          id={report || p.id}
          kind={report ? 'reply' : 'post'}
          close={() => setReport(undefined)}
        />
      )}
    </article>
  )
}
export function Feed({ v, open }: { v: View; open: (photo: boolean) => void }) {
  const [lastPage, setLastPage] = useState(false)
  const [tab, setTab] = useState('All posts'),
    [filter, setFilter] = useState(false),
    [topic, setTopic] = useState(''),
    [older, setOlder] = useState<Post[]>([])
  const saved = v.page === 'Saved'
  const all = [
    ...v.board.posts,
    ...older.filter(
      (p) => find(v.board, p.author) && !v.board.posts.some((newer) => newer.id === p.id),
    ),
  ]
  const posts = all.filter(
    (p) =>
      (!saved || p.saved) &&
      (!topic || topic === p.category) &&
      (tab !== 'Following' || find(v.board, p.author)?.following) &&
      [p.body, p.category, find(v.board, p.author)?.name, '@' + find(v.board, p.author)?.username]
        .join(' ')
        .toLowerCase()
        .includes(v.query.toLowerCase()),
  )
  if (tab === 'Popular')
    posts.sort((a, b) => b.likes + b.replies.length - a.likes - a.replies.length)
  return (
    <div className="feed">
      {!saved && (
        <div className="panel compose">
          <div className="row">
            <Avatar person={v.home.me} />
            <button className="prompt" onClick={() => open(false)}>
              <span className="longprompt">What’s happening in {v.g.name}?</span>
              <span className="shortprompt">Share an update…</span>
            </button>
          </div>
          <div className="quick">
            <button onClick={() => open(true)}>
              <ImagePlus className="green" />
              Photo
            </button>
            <button onClick={() => v.go('Events')}>
              <CalendarDays className="purple" />
              Events
            </button>
            <button onClick={() => v.go('Help board')}>
              <HandHeart className="orange" />
              Ask for help
            </button>
          </div>
        </div>
      )}
      {!saved && v.board.pending.map((item) => <HeldItem v={v} item={item} key={item.id} />)}
      <div className="between tabs">
        <div className="row">
          {['All posts', 'Following', 'Popular'].map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <button
          aria-label="Filter by topic"
          aria-expanded={filter}
          onClick={() => setFilter(!filter)}
        >
          <SlidersHorizontal size={17} />
          <span className="wide">{topic || 'Filter'}</span>
        </button>
      </div>
      {filter && (
        <label>
          Topic
          <Select value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="">All topics</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </label>
      )}
      {!posts.length && (
        <Empty>
          {saved
            ? 'Save posts with the bookmark button to find them here.'
            : tab === 'Following'
              ? 'Follow a neighbor to see their posts here.'
              : 'No posts here yet. Try a different topic or share an update.'}
        </Empty>
      )}
      {posts.map((p) => (
        <Article p={p} key={p.id} v={v} />
      ))}
      {!lastPage && all.length > 0 && all.length % 20 === 0 && (
        <Form
          label="Load older posts"
          submit={async () => {
            const next = await api<Post[]>(v.g.id + '/feed?before=' + all.at(-1)!.id)
            setLastPage(next.length < 20)
            setOlder([...older, ...next])
          }}
        />
      )}
    </div>
  )
}
export function DateTile({ starts }: { starts: string }) {
  return (
    <span className="date">
      <span>{date(starts, { month: 'short' })}</span>
      {date(starts, { day: 'numeric' })}
    </span>
  )
}
export function Sidebar({ v }: { v: View }) {
  return (
    <aside className="stack right" aria-label="Neighborhood highlights">
      <section className="panel area">
        {v.g.art && <img src={v.g.art} alt="" className="landscape" />}
        <div className="pad">
          <div className="between">
            <h2>{v.g.name}</h2>
            <MapPin size={20} className="green" />
          </div>
          <small>{v.g.region}</small>
          <button className="row w-full mt-4" onClick={() => v.go('Neighbors')}>
            <span className="faces">
              {v.board.people.slice(1, 5).map((p) => (
                <Avatar small person={p} key={p.id} />
              ))}
            </span>
            <strong>
              {v.g.count} {v.g.count === 1 ? 'neighbor' : 'neighbors'}
            </strong>
            <ChevronRight className="ml-auto" size={18} />
          </button>
        </div>
      </section>
      <section className="panel pad">
        <div className="between">
          <h3>Upcoming events</h3>
          <button className="link" onClick={() => v.go('Events')}>
            View all
          </button>
        </div>
        {v.board.events.slice(0, 3).map((e) => (
          <button key={e.id} className="row sideitem" onClick={() => v.go('Events')}>
            <DateTile starts={e.starts} />
            <span>
              <strong>{e.title}</strong>
              <small>
                {date(e.starts, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}
              </small>
            </span>
          </button>
        ))}
        {!v.board.events.length && <small>No upcoming events.</small>}
      </section>
      <section className="panel pad">
        <div className="between">
          <h3>Neighbors need help</h3>
          <button className="link" onClick={() => v.go('Help board')}>
            View all
          </button>
        </div>
        {v.board.requests
          .filter((t) => !t.assignee)
          .slice(0, 2)
          .map((t) => (
            <button key={t.id} className="row sideitem" onClick={() => v.go('Help board')}>
              <Avatar small person={find(v.board, t.author)} />
              <span>
                <strong>{t.title}</strong>
                <small>{find(v.board, t.author)?.name}</small>
              </span>
            </button>
          ))}
        {!v.board.requests.some((t) => !t.assignee) && <small>No open requests.</small>}
      </section>
      <button className="link justify-center" onClick={() => v.go('Explore')}>
        <UsersRound size={18} />
        Explore communities
      </button>
    </aside>
  )
}
