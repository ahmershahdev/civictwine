import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Bookmark, Check, ChevronDown, Compass, LogOut, MapPin, Settings } from 'lucide-react'
import { Avatar, type View } from './common'

function Dropdown({
  label,
  trigger,
  children,
  kind,
}: {
  label: string
  trigger: ReactNode
  children: ReactNode
  kind: 'account' | 'groups' | 'compact'
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const id = useId()
  function close() {
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div
      ref={root}
      className={'dropdown ' + kind}
      onKeyDown={(e) => {
        const keys = ['ArrowUp', 'ArrowDown', 'Home', 'End']
        if (!keys.includes(e.key)) return
        e.preventDefault()
        const items = Array.from(
          root.current!.querySelectorAll<HTMLButtonElement>('.choices button'),
        )
        const index = items.indexOf(document.activeElement as HTMLButtonElement)
        const next =
          e.key === 'Home'
            ? 0
            : e.key === 'End' || (e.key === 'ArrowUp' && index < 0)
              ? items.length - 1
              : (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
        setOpen(true)
        requestAnimationFrame(() => items[next]?.focus())
      }}
    >
      <button
        ref={triggerRef}
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        className={
          kind === 'account' ? 'row gap-1 profile' : kind === 'compact' ? 'link' : 'location'
        }
        onClick={() => setOpen(!open)}
      >
        {trigger}
        <ChevronDown className={'caret ' + (kind === 'account' ? 'wide' : 'ml-auto')} size={16} />
      </button>
      <div
        id={id}
        hidden={!open}
        className="choices"
        role="group"
        aria-label={label}
        onClick={(e) => {
          if ((e.target as Element).closest('button')) close()
        }}
      >
        {children}
      </div>
    </div>
  )
}

export function GroupSwitcher({ v, compact = false }: { v: View; compact?: boolean }) {
  const groups = v.home.groups.filter((g) => g.status === 'member')
  return (
    <Dropdown
      label={'Switch group, ' + v.g.name}
      kind={compact ? 'compact' : 'groups'}
      trigger={
        <>
          <MapPin size={compact ? 16 : 21} />
          <span dir="auto">{v.g.name}</span>
        </>
      }
    >
      {groups.length > 0 && <small>My groups</small>}
      {groups.map((g) => (
        <button
          key={g.id}
          aria-current={v.g.id === g.id ? 'true' : undefined}
          onClick={() => v.choose(g.id)}
        >
          <bdi>{g.name}</bdi>
          {g.id === v.g.id && <Check className="ml-auto" size={18} aria-hidden />}
        </button>
      ))}
      <button className="more" onClick={() => v.go('Explore')}>
        <Compass size={18} />
        Browse groups
      </button>
    </Dropdown>
  )
}

export function ProfileMenu({ v }: { v: View }) {
  const { me } = v.home
  return (
    <Dropdown label="Profile and settings" kind="account" trigger={<Avatar person={me} />}>
      <div className="identity">
        <strong dir="auto">{me.name}</strong>
        <small>@{me.username}</small>
      </div>
      <button onClick={() => v.go('Settings')}>
        <Settings size={18} />
        Profile and settings
      </button>
      {!!v.g.id && (
        <button onClick={() => v.go('Saved')}>
          <Bookmark size={18} />
          Saved posts
        </button>
      )}
      <button
        className="more"
        onClick={async () => {
          try {
            await v.logout()
          } catch {
            v.tell('Could not sign out. Check your connection and try again.')
          }
        }}
      >
        <LogOut size={18} />
        Sign out
      </button>
    </Dropdown>
  )
}
