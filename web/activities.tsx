import { useState } from 'react'
import { CalendarPlus, HandHeart, Flag, MapPin } from 'lucide-react'
import { attendance, canHost, type Task } from '../shared/model'
import { Avatar, date, Dialog, Empty, find, Form, Report, type View } from './common'
import { DateTile } from './feed'

export function Events({ v }: { v: View }) {
  const [create, set] = useState(false)
  return (
    <div className="stack">
      <div className="between">
        <small>
          Times shown in {Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' ')}
        </small>
        {canHost(v.g.role) && (
          <button className="primary" onClick={() => set(true)}>
            <CalendarPlus size={18} />
            Plan event
          </button>
        )}
      </div>
      {create && (
        <Dialog title="Plan an event" close={() => set(false)}>
          <Form
            label="Create event"
            submit={async (f) => {
              await v.run({
                type: 'event',
                title: f.title,
                place: f.place,
                capacity: +f.capacity,
                weeks: +f.weeks,
                starts: new Date(f.starts).toISOString(),
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              })
              set(false)
              v.tell('Added to the calendar.')
            }}
          >
            <label>
              Event name
              <input name="title" required maxLength={100} />
            </label>
            <label>
              Meeting place
              <input name="place" required maxLength={120} />
            </label>
            <label>
              Local start time
              <input name="starts" type="datetime-local" required />
            </label>
            <div className="row">
              <label>
                Capacity
                <input
                  name="capacity"
                  type="number"
                  min="1"
                  max="10000"
                  defaultValue={20}
                  required
                />
              </label>
              <label>
                Number of weeks
                <input name="weeks" type="number" min="1" max="12" defaultValue={1} required />
              </label>
            </div>
            <small>Repeats every seven days. Each date has its own waitlist.</small>
          </Form>
        </Dialog>
      )}
      {!v.board.events.length && (
        <Empty>No upcoming events. Organizers can add a date to the calendar.</Empty>
      )}
      {v.board.events.map((e) => (
        <article key={e.id} className="panel pad stack">
          <div className="row">
            <DateTile starts={e.starts} />
            <div>
              <h2 dir="auto">{e.title}</h2>
              <small>
                {date(e.starts, { weekday: 'long', hour: 'numeric', minute: '2-digit' })} · Hosted
                by {find(v.board, e.organizer)?.name}
              </small>
            </div>
          </div>
          <div className="row">
            <MapPin className="green" size={18} />
            <p>{e.place}</p>
          </div>
          <div className="between flex-wrap">
            <div>
              <strong>
                {Math.min(e.capacity, e.total)} of {e.capacity} going
              </strong>
              <small>
                {e.position
                  ? attendance(e) +
                    (e.position > e.capacity ? ' · #' + (e.position - e.capacity) : '')
                  : e.total >= e.capacity
                    ? 'Full · ' + (e.total - e.capacity) + ' waiting'
                    : 'Open to members'}
              </small>
            </div>
            <button
              className={e.position ? 'secondary' : 'primary'}
              onClick={async () => {
                if (!(await v.act({ type: 'rsvp', id: e.id, going: !e.position }))) return
                v.tell(e.position ? 'RSVP canceled.' : 'RSVP updated.')
              }}
            >
              {e.position ? 'Cancel RSVP' : attendance(e)}
            </button>
          </div>
        </article>
      ))}
    </div>
  )
}
function Request({ t, v }: { t: Task; v: View }) {
  const [report, set] = useState(false)
  const [withdrawing, confirmWithdrawal] = useState(false)
  const [sending, setSending] = useState(false)
  const mine = t.author === v.home.me.id
  const author = find(v.board, t.author)
  return (
    <article className="panel pad stack">
      <div className="between">
        <div className="row">
          <Avatar person={author} />
          <div>
            <strong>{author?.name}</strong>
            <small>{t.done ? 'Completed' : t.assignee ? 'Assigned' : 'Looking for help'}</small>
          </div>
        </div>
        {!mine && (
          <button className="icon" aria-label="Report request" onClick={() => set(true)}>
            <Flag size={18} />
          </button>
        )}
      </div>
      <div>
        <h2 dir="auto">{t.title}</h2>
        <p dir="auto" className="mt-2">
          {t.body}
        </p>
      </div>
      {!t.assignee && mine && !t.offers.length && <small>No offers yet.</small>}
      {!t.assignee &&
        mine &&
        t.offers.map((person) => (
          <div key={person} className="between">
            <strong>{find(v.board, person)?.name}</strong>
            <button className="primary" onClick={() => v.act({ type: 'assign', id: t.id, person })}>
              Accept offer
            </button>
          </div>
        ))}
      {!t.assignee &&
        !mine &&
        (t.offers.includes(v.home.me.id) ? (
          <div className="between flex-wrap offer-status">
            <strong className="green">Offer sent</strong>
            <button className="secondary" onClick={() => confirmWithdrawal(true)}>
              Withdraw offer
            </button>
          </div>
        ) : (
          <button
            className="secondary"
            disabled={sending}
            onClick={async () => {
              setSending(true)
              await v.act({ type: 'offer', id: t.id })
              setSending(false)
            }}
          >
            {sending ? 'Sending offer…' : 'Offer to help'}
          </button>
        ))}
      {withdrawing && (
        <Dialog title="Withdraw your offer?" close={() => confirmWithdrawal(false)}>
          <Form
            danger
            label="Confirm withdrawal"
            submit={async () => {
              await v.run({ type: 'withdrawOffer', id: t.id })
              confirmWithdrawal(false)
              v.tell('Offer withdrawn.')
            }}
          >
            <p>
              We’ll let the requester know you’re unavailable for{' '}
              <strong dir="auto">{t.title}</strong>.
            </p>
            <button
              type="button"
              className="secondary"
              data-initial-focus="true"
              onClick={() => confirmWithdrawal(false)}
            >
              Keep offer
            </button>
          </Form>
        </Dialog>
      )}
      {t.assignee && !t.done && (
        <p>Assigned to {find(v.board, t.assignee)?.name ?? 'a neighbor'}</p>
      )}
      {t.assignee === v.home.me.id && !t.done && (
        <button className="primary" onClick={() => v.act({ type: 'complete', id: t.id })}>
          Mark complete
        </button>
      )}
      {t.done && mine && !t.feedback && (
        <Form
          label="Share feedback"
          submit={(f) => v.run({ type: 'feedback', id: t.id, body: f.body })}
        >
          <label>
            Public feedback
            <input name="body" required maxLength={500} />
          </label>
        </Form>
      )}
      {t.feedback && <p>Feedback · {t.feedback}</p>}
      {report && <Report v={v} kind="request" id={t.id} close={() => set(false)} />}
    </article>
  )
}
export function Help({ v }: { v: View }) {
  const [open, set] = useState(false)
  return (
    <div className="stack">
      <button className="primary self-start" onClick={() => set(true)}>
        <HandHeart size={20} />
        Ask for help
      </button>
      {open && (
        <Dialog title="Ask your neighbors" close={() => set(false)}>
          <Form
            label="Post request"
            submit={async (f) => {
              await v.run({ type: 'request', title: f.title, body: f.body })
              set(false)
            }}
          >
            <label>
              What do you need?
              <input name="title" required maxLength={100} />
            </label>
            <label>
              Details
              <textarea name="body" required maxLength={2000} />
            </label>
            <small>
              Arrange a meeting privately. Leave addresses and phone numbers out of public requests.
            </small>
          </Form>
        </Dialog>
      )}
      {v.board.requests.map((t) => (
        <Request key={t.id} v={v} t={t} />
      ))}
      {!v.board.requests.length && (
        <Empty>No requests right now. Ask for help when you need a hand.</Empty>
      )}
    </div>
  )
}
