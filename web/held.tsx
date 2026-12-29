import { useState } from 'react'
import { Clock3 } from 'lucide-react'
import type { Held } from '../shared/model'
import { Dialog, Form, time, type View } from './common'

const decisions = {
  Publish: 'Members will see the original submission under its author’s name.',
  Decline: 'Only the author will receive your explanation.',
  Withdraw: 'This removes the submission from review. Save a copy first if you want to revise it.',
}

export function HeldItem({ v, item, author }: { v: View; item: Held; author?: string }) {
  const [choice, setChoice] = useState<keyof typeof decisions>()
  const { submission, reason, created, id } = item
  const kind = submission.type === 'request' ? 'help request' : submission.type
  const content = (
    <div className="held-text" dir="auto">
      {submission.title && <strong>{submission.title}</strong>}
      <p>{submission.body}</p>
    </div>
  )
  return (
    <section className="panel pad stack held">
      <div className="row">
        <Clock3 aria-hidden className="green shrink-0" size={21} />
        <div>
          <strong>{author ? <bdi>{author}</bdi> : 'Waiting for review'}</strong>
          <small>
            {author ? 'Submitted' : 'Private'} {kind} · {time(created)}
          </small>
        </div>
      </div>
      {content}
      <div>
        <strong>{reason}</strong>
        <small>
          {author
            ? 'Check the context against your group rules before publishing.'
            : 'Only you and your group’s reviewers can see this. Undecided submissions expire after 7 days.'}
        </small>
      </div>
      <div className="row flex-wrap">
        {author ? (
          <>
            <button className="primary" onClick={() => setChoice('Publish')}>
              Publish
            </button>
            <button className="secondary" onClick={() => setChoice('Decline')}>
              Decline
            </button>
          </>
        ) : (
          <button className="secondary" onClick={() => setChoice('Withdraw')}>
            Withdraw
          </button>
        )}
      </div>
      {choice && (
        <Dialog title={choice + ' ' + kind + '?'} close={() => setChoice(undefined)}>
          <Form
            label={'Confirm ' + choice.toLowerCase()}
            danger={choice !== 'Publish'}
            submit={async (f) => {
              await v.run(
                choice === 'Withdraw'
                  ? { type: 'withdraw', id }
                  : { type: 'decide', id, publish: choice === 'Publish', reason: f.reason },
              )
              setChoice(undefined)
              v.tell(
                choice === 'Withdraw'
                  ? 'Submission withdrawn.'
                  : 'Decision saved. The author has been notified.',
              )
            }}
          >
            {content}
            <p>{decisions[choice]}</p>
            {choice === 'Decline' && (
              <label>
                Reason for declining
                <textarea required name="reason" maxLength={250} data-initial-focus="true" />
              </label>
            )}
          </Form>
        </Dialog>
      )}
    </section>
  )
}
