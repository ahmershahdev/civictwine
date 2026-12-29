import { useState, useEffect, useRef } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import type { Message } from '../shared/model'
import { Flag, ArrowLeft, MessageCircle } from 'lucide-react'
import { api, Avatar, Loading, Empty, Form, Report, time, find, type View } from './common'
export function Neighbors({ v }: { v: View }) {
  const [filter, set] = useState('')
  const term = filter.trim().toLowerCase()
  const matches = v.board.people.filter((p) =>
    term.startsWith('@')
      ? p.username.startsWith(term.slice(1))
      : p.name.toLowerCase().includes(term) || p.username.includes(term),
  )
  return (
    <div className="stack">
      <input
        className="field"
        type="search"
        placeholder="Find by name or @username"
        aria-label="Find a neighbor"
        value={filter}
        onChange={(e) => set(e.target.value)}
      />
      {!matches.length && <Empty>No neighbors match this search.</Empty>}
      {matches.map((p) => (
        <div key={p.id} className="panel pad between flex-wrap">
          <div className="row">
            <Avatar person={p} />
            <div>
              <strong>{p.name}</strong>
              <small className="green">@{p.username}</small>
              <small className="capitalize">
                {p.role === 'volunteer' ? 'Verified volunteer' : p.role}
                {p.region ? ' · ' + p.region : ''}
              </small>
            </div>
          </div>
          {p.id !== v.home.me.id && (
            <div className="row">
              <button
                className="link"
                onClick={() =>
                  v.act({
                    type: 'relationship',
                    id: p.id,
                    kind: p.following ? 'clear' : 'follow',
                  })
                }
              >
                {p.following ? 'Unfollow' : 'Follow'}
              </button>
              <button className="secondary" onClick={() => v.chat(p.id)}>
                <MessageCircle size={18} />
                Message
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
export function Messages({ v }: { v: View }) {
  const peer = find(v.board, v.peer)
  const [report, set] = useState<number>()
  const end = useRef<HTMLDivElement>(null)
  const mine = v.home.me.id
  const history = useInfiniteQuery({
    queryKey: ['board', mine, v.g.id, 'messages', v.peer],
    enabled: !!peer,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      api<Message[]>(
        v.g.id + '/messages?peer=' + v.peer + (pageParam ? '&before=' + pageParam : ''),
      ),
    getNextPageParam: (page) => (page.length === 50 ? page[0].id : undefined),
    refetchInterval: 30000,
  })
  const messages = history.data?.pages.slice().reverse().flat() ?? []
  const unseen = messages.some((m) => !m.seen && m.recipient === mine)
  useEffect(() => {
    if (unseen) void v.act({ type: 'read', id: v.peer })
  }, [unseen, v.peer])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [v.peer, messages.at(-1)?.id])
  if (!peer) {
    const people = v.board.people.filter((p) => p.id !== mine)
    const latest = (id: number) =>
      v.board.messages.findLast((m) => m.sender === id || m.recipient === id)
    return (
      <div className="stack">
        {!people.length && <Empty>Conversations are available when other members join.</Empty>}
        {people
          .sort((a, b) => (latest(b.id)?.id ?? 0) - (latest(a.id)?.id ?? 0))
          .map((p) => {
            const m = latest(p.id)
            return (
              <button key={p.id} className="panel pad row" onClick={() => v.chat(p.id)}>
                <Avatar person={p} />
                <span className="grow">
                  <strong>{p.name}</strong>
                  <small className="truncate">{m?.body ?? 'Start a conversation'}</small>
                </span>
                {m && !m.seen && m.recipient === mine && <span className="count">New</span>}
              </button>
            )
          })}
      </div>
    )
  }
  return (
    <section className="panel pad stack" key={peer.id}>
      <div className="between">
        <button
          className="row"
          aria-label={peer.name + ' · Back to all conversations'}
          onClick={() => v.chat(0)}
        >
          <ArrowLeft />
          <Avatar person={peer} />
          {peer.name}
        </button>
        <button
          className="link error"
          onClick={() => v.act({ type: 'relationship', id: v.peer, kind: 'block' })}
        >
          Block
        </button>
      </div>
      {history.isLoading && <Loading>Loading messages…</Loading>}
      {history.isError && (
        <button className="link" onClick={() => history.refetch()}>
          Retry conversation
        </button>
      )}
      <div className="stack overflow-y-auto max-h-[45vh] p-1" role="log" aria-label="Messages">
        {history.hasNextPage && (
          <button
            className="link"
            disabled={history.isFetchingNextPage}
            onClick={() => history.fetchNextPage()}
          >
            {history.isFetchingNextPage ? (
              <Loading>Loading earlier messages…</Loading>
            ) : (
              'Load earlier messages'
            )}
          </button>
        )}
        {history.isSuccess && !messages.length && (
          <small>
            Say hello to {peer.name}. Only you two can read this chat unless a message is reported.
          </small>
        )}
        {messages.map((m) => (
          <div
            className={m.sender === mine ? 'self-end max-w-5/6' : 'self-start max-w-5/6'}
            key={m.id}
          >
            <p
              className={
                'p-3 rounded-2xl ' + (m.sender === mine ? 'bg-[var(--tint)]' : 'bg-[var(--soft)]')
              }
              dir="auto"
            >
              {m.body}
            </p>
            <div className="row">
              <small>{time(m.created)}</small>
              {m.sender !== mine && (
                <button className="icon" onClick={() => set(m.id)} aria-label="Report message">
                  <Flag size={16} />
                </button>
              )}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <Form
        key={peer.id}
        label="Send message"
        submit={(f) => v.run({ type: 'message', id: v.peer, body: f.body })}
      >
        <input
          name="body"
          maxLength={2000}
          required
          aria-label="Message"
          aria-describedby="chat-limit"
          placeholder="Write a message…"
        />
        <small id="chat-limit">Up to 3 messages per minute across all conversations.</small>
      </Form>
      {report && <Report v={v} id={report} kind="message" close={() => set(undefined)} />}
    </section>
  )
}
