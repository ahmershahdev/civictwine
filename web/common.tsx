import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
  type FormEvent,
} from 'react'
import { ChevronDown, X, LoaderCircle } from 'lucide-react'
import type { Board, Group, Home, Person } from '../shared/model'
import type { Command } from '../shared/commands'
export type Page =
  | 'Home feed'
  | 'Explore'
  | 'Events'
  | 'Help board'
  | 'Messages'
  | 'Saved'
  | 'Neighbors'
  | 'Moderation'
  | 'Settings'
  | 'Notifications'
export type ActionResult = { code?: string; held?: number; replayed?: boolean }
export type View = {
  home: Home
  g: Group
  board: Board
  page: Page
  query: string
  go: (page: Page) => void
  choose: (group: number) => void
  run: (cmd: Command, group?: number, operation?: string) => Promise<ActionResult>
  act: (cmd: Command, group?: number) => Promise<ActionResult | undefined>
  refresh: () => Promise<void>
  tell: (message: string) => void
  chat: (id: number) => void
  peer: number
  logout: () => Promise<void>
}
export class NetworkError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}
export async function api<T = unknown>(
  path: string,
  body?: unknown,
  operation = crypto.randomUUID() as string,
): Promise<T> {
  const response = await fetch(
    '/api/' + path,
    body === undefined
      ? { signal: AbortSignal.timeout(12000) }
      : {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Civic': '1',
            'Idempotency-Key': operation,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(20000),
        },
  )
  const result = await response.json()
  if (!response.ok) throw new NetworkError(result.error, response.status)
  return result
}
export const date = (s: string, options: Intl.DateTimeFormatOptions) =>
  new Date(s).toLocaleString(undefined, options)
export function time(s: string) {
  const minutes = Math.floor((Date.now() - Date.parse(s)) / 60000)
  return minutes < 1
    ? 'Just now'
    : minutes < 60
      ? minutes + ' min ago'
      : minutes < 1440
        ? Math.floor(minutes / 60) + ' hr ago'
        : date(s, { month: 'short', day: 'numeric' })
}
export const find = (board: Board, id: number) => board.people.find((x) => x.id === id)
export function Avatar({
  person,
  small = false,
}: {
  person?: Pick<Person, 'avatar' | 'name'>
  small?: boolean
}) {
  const cls = 'avatar ' + (small ? 'small' : '')
  return person?.avatar ? (
    <img src={person.avatar} alt="" className={cls} />
  ) : (
    <span aria-hidden className={cls}>
      {person?.name.slice(0, 1) ?? '?'}
    </span>
  )
}
export function Select(props: ComponentProps<'select'>) {
  return (
    <span className="picker">
      <select {...props} />
      <ChevronDown size={19} aria-hidden />
    </span>
  )
}
export function Brand() {
  return (
    <span className="brand">
      <img src="/mark.svg" alt="" />
      Civictwine
    </span>
  )
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    const previous = document.activeElement
    el.showModal()
    el.querySelector<HTMLElement>('[data-initial-focus="true"]')?.focus()
    return () => {
      el.close()
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="between mb-4">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Form({
  submit,
  label,
  children,
  disabled = false,
  danger = false,
}: {
  submit: (fields: Record<string, string>) => Promise<unknown>
  label: string
  children?: ReactNode
  disabled?: boolean
  danger?: boolean
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    if (busy || disabled) return
    setBusy(true)
    setError('')
    try {
      await submit(Object.fromEntries(new FormData(form)) as Record<string, string>)
      form.reset()
    } catch (e) {
      setError(
        e instanceof NetworkError
          ? e.message
          : 'Couldn’t save. Check your connection and try again.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="stack" onSubmit={send} onChange={() => setError('')}>
      {children}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button
        type="submit"
        className={'primary ' + (danger ? 'danger' : '')}
        disabled={busy || disabled}
      >
        {busy ? <LoaderCircle className="animate-spin" /> : null}
        {label}
      </button>
    </form>
  )
}
export function Loading({ children, preview = false }: { children: ReactNode; preview?: boolean }) {
  return (
    <div className="loading" role="status">
      <div className="load-label">
        <span aria-hidden="true" className="load-dots">
          <i />
          <i />
          <i />
        </span>
        {children}
      </div>
      {preview && (
        <div className="panel pad placeholders" aria-hidden="true">
          <div className="row">
            <i />
            <i />
          </div>
          <i />
          <i />
          <i />
        </div>
      )}
    </div>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="panel empty">{children}</p>
}
export function Report({
  v,
  id,
  kind,
  close,
}: {
  v: View
  id: number
  kind: 'post' | 'request' | 'reply' | 'message'
  close: () => void
}) {
  return (
    <Dialog title={'Report ' + kind} close={close}>
      <Form
        label="Send report"
        submit={async (f) => {
          await v.run({ type: 'report', id, kind, reason: f.reason })
          close()
          v.tell('Report sent to moderators.')
        }}
      >
        <label>
          What happened?
          <textarea name="reason" required maxLength={500} />
        </label>
        <small>Moderators can review this {kind} and your explanation.</small>
      </Form>
    </Dialog>
  )
}
