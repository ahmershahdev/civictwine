import { useState } from 'react'
import { Authenticator } from './authenticator'
import { LockKeyhole, UsersRound } from 'lucide-react'
import { Select, api, Dialog, Form, type View } from './common'
export function Explore({ v }: { v: View }) {
  const [query, setQuery] = useState(''),
    [mode, set] = useState('')
  const close = () => set('')
  async function save(path: string, data: object) {
    const { id } = await api<{ id: number }>(path, data)
    await v.refresh()
    v.choose(id)
    close()
  }
  return (
    <div className="stack">
      <div className="row flex-wrap">
        <button className="primary" onClick={() => set('Create group')}>
          Create group
        </button>
        <button className="secondary" onClick={() => set('Use invitation')}>
          Use invitation
        </button>
      </div>
      <input
        className="field"
        aria-label="Find groups"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by group or region"
      />
      {v.home.groups
        .filter((g) => (g.name + ' ' + g.region).toLowerCase().includes(query.toLowerCase()))
        .map((g) => (
          <section className="panel pad stack" key={g.id}>
            <div className="row">
              {g.private ? <LockKeyhole /> : <UsersRound />}
              <div>
                <h2 dir="auto">{g.name}</h2>
                <small>
                  {g.region} · {g.count} members
                </small>
              </div>
            </div>
            <p dir="auto">{g.rules}</p>
            {g.status === 'member' ? (
              <button className="secondary" onClick={() => v.choose(g.id)}>
                Open group
              </button>
            ) : g.status === 'outside' ? (
              <button className="primary" onClick={() => v.act({ type: 'join' }, g.id)}>
                Request to join
              </button>
            ) : g.status === 'pending' ? (
              <strong>Awaiting approval</strong>
            ) : (
              <>
                <strong>Membership suspended · {g.reason}</strong>
                {g.appeal ? (
                  <p>Appeal pending</p>
                ) : (
                  <Form
                    label="Send appeal"
                    submit={(f) => v.run({ type: 'appeal', reason: f.reason }, g.id)}
                  >
                    <label>
                      Appeal
                      <textarea name="reason" required maxLength={500} />
                    </label>
                  </Form>
                )}
              </>
            )}
          </section>
        ))}
      {mode && (
        <Dialog title={mode} close={close}>
          {mode === 'Create group' ? (
            <Form
              label={mode}
              submit={(f) =>
                save('groups', {
                  name: f.name,
                  rules: f.rules,
                  region: f.region,
                  private: !!f.private,
                })
              }
            >
              <label>
                Group name
                <input name="name" required maxLength={64} />
              </label>
              <label>
                City or region
                <input name="region" required maxLength={64} />
              </label>
              <label>
                Group rules
                <textarea name="rules" required maxLength={2000} />
              </label>
              <label className="row">
                <input type="checkbox" name="private" />
                Private, invitation only
              </label>
            </Form>
          ) : (
            <Form label="Join group" submit={(f) => save('redeem', { code: f.code })}>
              <label>
                One-time invitation code
                <input name="code" autoComplete="off" required />
              </label>
            </Form>
          )}
        </Dialog>
      )}
    </div>
  )
}
export function Settings({ v }: { v: View }) {
  const { me, blocked } = v.home
  const [deleting, set] = useState(false)
  return (
    <div className="stack">
      <section className="panel pad stack">
        <h2>Profile & privacy</h2>
        <div>
          <strong className="green">@{me.username}</strong>
          <small>{me.email}</small>
        </div>
        <Form
          label="Save changes"
          submit={async (f) => {
            await api('profile', { name: f.name, region: f.region, visible: !!f.visible })
            await v.refresh()
            v.tell('Profile updated.')
          }}
        >
          <label>
            Display name
            <input name="name" required defaultValue={me.name} maxLength={60} />
          </label>
          <label>
            City or region
            <input name="region" defaultValue={me.region} maxLength={64} />
          </label>
          <label className="row">
            <input type="checkbox" name="visible" defaultChecked={me.visible} />
            Show region to fellow members
          </label>
        </Form>
        <label>
          Appearance
          <Select
            defaultValue={document.documentElement.dataset.theme}
            onChange={(e) => {
              const theme = e.currentTarget.value === 'dark' ? 'dark' : 'light'
              document.documentElement.dataset.theme = theme
              localStorage.setItem('theme', theme)
            }}
          >
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </Select>
        </label>
      </section>
      {!me.fixture && <Authenticator v={v} />}
      {!!blocked.length && (
        <section className="panel pad stack">
          <h2>Blocked neighbors</h2>
          {blocked.map((p) => (
            <div className="between" key={p.id}>
              {p.name}
              <button
                className="secondary"
                onClick={() => v.act({ type: 'relationship', id: p.id, kind: 'clear' })}
              >
                Unblock
              </button>
            </div>
          ))}
        </section>
      )}
      <section className="panel pad stack">
        <h2>Account</h2>
        <a href="/api/export" download="civictwine.json" className="link">
          Download my data
        </a>
        <button className="secondary" onClick={v.logout}>
          Sign out
        </button>
        <button className="link error" onClick={() => set(true)}>
          Delete account
        </button>
      </section>
      {deleting && (
        <Dialog title="Delete your account?" close={() => set(false)}>
          <Form
            label="Delete permanently"
            danger
            submit={async (f) => {
              await api('delete', { confirm: f.confirm })
              await v.logout()
            }}
          >
            <p>This removes your profile, posts and conversations. It can’t be undone.</p>
            <label>
              Type DELETE to confirm
              <input name="confirm" autoComplete="off" pattern="DELETE" required />
            </label>
          </Form>
          <button className="link" onClick={() => set(false)}>
            Cancel
          </button>
        </Dialog>
      )}
    </div>
  )
}
