import { Empty, time, type View } from './common'
import { Messages, Neighbors } from './social'
import { Explore, Settings } from './community'
import { Events, Help } from './activities'
import { Moderation } from './moderation'
export function Pages({ v }: { v: View }) {
  switch (v.page) {
    case 'Explore':
      return <Explore v={v} />
    case 'Events':
      return <Events v={v} />
    case 'Help board':
      return <Help v={v} />
    case 'Messages':
      return <Messages v={v} />
    case 'Neighbors':
      return <Neighbors v={v} />
    case 'Settings':
      return <Settings v={v} />
    case 'Moderation':
      return <Moderation v={v} />
    case 'Notifications':
      return (
        <div className="stack">
          {v.board.notices.some((n) => !n.seen) && (
            <button className="secondary" onClick={() => v.act({ type: 'seen' })}>
              Mark all as read
            </button>
          )}
          {!v.board.notices.length && <Empty>You’re all caught up.</Empty>}
          {v.board.notices.map((n) => (
            <div key={n.id} className="panel pad">
              <p>{n.body}</p>
              <small>
                {n.seen ? 'Read' : 'New'} · {time(n.created)}
              </small>
            </div>
          ))}
        </div>
      )
  }
}
