import { HeldItem } from './held'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Select, Loading, api, Dialog, Form, time, type View } from './common'
import type { Review, Role } from '../shared/model'
export function Moderation({ v }: { v: View }) {
  const [mode, set] = useState('Reports'),
    [target, select] = useState<number>(),
    [invite, setInvite] = useState('')
  const { data, error } = useQuery({
    queryKey: ['review', v.home.me.id, v.g.id],
    queryFn: () => api<Review>(v.g.id + '/review'),
    refetchInterval: 15000,
  })
  if (error)
    return (
      <button className="secondary" onClick={v.refresh}>
        Retry loading reports
      </button>
    )
  if (!data) return <Loading preview>Loading reports…</Loading>
  const manager = v.g.role === 'manager'
  const member = data.members.find((m) => m.id === target)
  return (
    <div className="stack review-panel">
      <div className="panel pad">
        <h2 dir="auto">{v.g.name}</h2>
        <p className="mt-2">
          {manager
            ? 'As manager, you can assign roles, review reports and manage bans.'
            : 'As moderator, you can review reports, approve members and suspend access for up to 30 days.'}
        </p>
        <small>
          {data.stats.posts} posts · {data.stats.events} events · {data.stats.requests} requests
        </small>
        <small>
          {data.members.filter((m) => m.pending).length} membership requests ·{' '}
          {data.members.filter((m) => m.reason && m.appeal).length} appeals awaiting review
        </small>
      </div>
      <div className="row flex-wrap">
        {['Reports', 'Members', 'Activity', 'Rules'].map((t) => (
          <button
            className={mode === t ? 'primary' : 'secondary'}
            aria-pressed={mode === t}
            key={t}
            onClick={() => set(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {mode === 'Reports' && (
        <>
          <div>
            <h3>Automated checks</h3>
            <small>
              {data.held.length
                ? 'Review these private submissions before members can see them.'
                : 'No submissions waiting for your review.'}
            </small>
          </div>
          {data.held.map((item) => (
            <HeldItem
              key={item.id}
              item={item}
              v={v}
              author={data.members.find((m) => m.id === item.author)?.name || 'Group member'}
            />
          ))}
          <h3>
            {data.reports.length} open {data.reports.length === 1 ? 'report' : 'reports'}
          </h3>
          {data.reports.map((r) => (
            <section className="panel pad stack" key={r.id}>
              <strong>
                {r.kind} · {data.members.find((m) => m.id === r.target)?.name}
              </strong>
              <p dir="auto">{r.content}</p>
              <div>
                <small>Reason for report</small>
                <p dir="auto">{r.reason}</p>
              </div>
              {!r.submitted ? (
                <div className="row flex-wrap">
                  <button
                    className="secondary"
                    onClick={() => v.act({ type: 'resolve', id: r.id, remove: false })}
                  >
                    Dismiss report
                  </button>
                  <button
                    className="primary danger"
                    onClick={() => v.act({ type: 'resolve', id: r.id, remove: true })}
                  >
                    Remove content
                  </button>
                </div>
              ) : (
                <small>Another moderator must review this report.</small>
              )}
            </section>
          ))}
        </>
      )}
      {mode === 'Members' && (
        <>
          <button
            className="primary"
            onClick={async () => setInvite((await v.act({ type: 'invite' }))?.code ?? '')}
          >
            Create invitation
          </button>
          {invite && (
            <label>
              Single use · expires in 24 hours
              <input className="field" value={invite} readOnly onFocus={(e) => e.target.select()} />
            </label>
          )}
          {data.members.map((m) => (
            <div key={m.id} className="panel pad between flex-wrap">
              <div>
                <strong>{m.name}</strong>
                <small>@{m.username}</small>
                <small>
                  {m.pending
                    ? 'Requested membership'
                    : m.reason
                      ? 'Suspended · ' + m.reason
                      : m.role}
                </small>
                {m.reason && m.appeal && (
                  <p>
                    Appeal · <bdi>{m.appeal}</bdi>
                  </p>
                )}
              </div>
              {m.pending ? (
                <div className="row">
                  <button className="secondary" onClick={() => v.act({ type: 'reject', id: m.id })}>
                    Reject
                  </button>
                  <button className="primary" onClick={() => v.act({ type: 'approve', id: m.id })}>
                    Approve
                  </button>
                </div>
              ) : (
                m.id !== v.home.me.id &&
                m.role !== 'manager' &&
                (manager || m.role !== 'moderator') &&
                (m.permanent && !manager ? (
                  <small>Only a manager can lift this ban.</small>
                ) : m.reason ? (
                  <button
                    className="secondary"
                    onClick={() => v.act({ type: 'restore', id: m.id })}
                  >
                    Restore access
                  </button>
                ) : (
                  <button className="secondary" onClick={() => select(m.id)}>
                    Manage
                  </button>
                ))
              )}
            </div>
          ))}
        </>
      )}
      {mode === 'Activity' && (
        <section className="panel pad stack">
          <h3>Moderation history</h3>
          {!data.audit.length && <small>No moderation actions yet.</small>}
          {data.audit.map((a) => (
            <div key={a.id}>
              <strong>{a.action.replace('role:', 'Assigned role · ')}</strong>
              <p>
                By <bdi>{data.members.find((m) => m.id === a.actor)?.name ?? 'Former member'}</bdi>
                {a.target &&
                  ['publish', 'decline', 'withdraw'].includes(a.action) &&
                  ' · Submission #' + a.target}
                {a.target && !['resolve', 'publish', 'decline', 'withdraw'].includes(a.action) && (
                  <>
                    {' '}
                    · For{' '}
                    <bdi>
                      {data.members.find((m) => m.id === a.target)?.name ?? 'Former member'}
                    </bdi>
                  </>
                )}
              </p>
              <small>
                {time(a.created)} ·{' '}
                {a.verified ? 'Signature verified' : 'Signature could not be verified'}
              </small>
            </div>
          ))}
        </section>
      )}
      {mode === 'Rules' &&
        (manager ? (
          <Form
            label="Save rules"
            submit={async (f) => {
              await v.run({ type: 'rules', body: f.body })
              v.tell('Rules updated.')
            }}
          >
            <label>
              Group rules
              <textarea name="body" required maxLength={2000} defaultValue={v.g.rules} />
            </label>
          </Form>
        ) : (
          <p>{v.g.rules}</p>
        ))}
      {member && (
        <Dialog title={member.name} close={() => select(undefined)}>
          <div className="stack">
            {manager && (
              <Form
                label="Update role"
                submit={async (f) => {
                  await v.run({ type: 'role', id: member.id, role: f.role as Role })
                  select(undefined)
                }}
              >
                <label>
                  Community role
                  <Select name="role" defaultValue={member.role}>
                    {['resident', 'organizer', 'volunteer', 'moderator', 'manager'].map((role) => (
                      <option key={role}>{role}</option>
                    ))}
                  </Select>
                </label>
                <small>
                  Only assign verified roles after checking eligibility. Managers cannot be demoted
                  from this screen.
                </small>
              </Form>
            )}
            <Form
              label="Suspend membership"
              danger
              submit={async (f) => {
                await v.run({ type: 'ban', id: member.id, days: +f.days, reason: f.reason })
                select(undefined)
              }}
            >
              <label>
                Reason shown to this member
                <textarea required maxLength={500} name="reason" />
              </label>
              <label>
                Duration
                <Select name="days">
                  <option value="1">1 day</option>
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                  {manager && <option value="0">Permanent</option>}
                </Select>
              </label>
            </Form>
          </div>
        </Dialog>
      )}
    </div>
  )
}
