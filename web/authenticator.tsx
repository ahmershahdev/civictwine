import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { api, Dialog, Form, type View } from './common'

export function Authenticator({ v }: { v: View }) {
  const [open, setOpen] = useState(false)
  const [secret, setSecret] = useState('')
  const [codes, setCodes] = useState<string[]>([])
  const enabled = v.home.me.mfa
  const close = () => {
    setSecret('')
    setCodes([])
    setOpen(false)
  }
  const title = enabled ? 'Disable authenticator' : 'Set up authenticator'
  return (
    <section className="panel pad stack">
      <h2 className="row">
        <ShieldCheck className="green" />
        Two-step verification
      </h2>
      <p>
        {enabled
          ? 'An authenticator code is required for sign-in and password reset.'
          : 'Add an authenticator app to protect your account if someone gains access to your email.'}
      </p>
      <button className="secondary" onClick={() => setOpen(true)}>
        {title}
      </button>
      {open && (
        <Dialog title={codes.length ? 'Save your recovery codes' : title} close={close}>
          {codes.length ? (
            <div className="stack">
              <p>
                Keep these eight single-use codes in a safe place. You’ll need one if you lose your
                authenticator. You can’t view them again after closing.
              </p>
              <div className="panel pad">
                {codes.map((code) => (
                  <p className="font-mono text-sm" key={code}>
                    {code}
                  </p>
                ))}
              </div>
              <button className="primary" onClick={close}>
                I saved the codes
              </button>
            </div>
          ) : (
            <Form
              key={secret ? 'confirm' : 'start'}
              danger={enabled}
              label={enabled ? 'Disable authenticator' : secret ? 'Verify and enable' : 'Continue'}
              submit={async (f) => {
                if (enabled) {
                  await api('authenticator', {
                    action: 'disable',
                    password: f.password,
                    code: f.code,
                  })
                  close()
                  v.tell('Authenticator disabled.')
                } else if (!secret) {
                  const result = await api<{ secret: string }>('authenticator', {
                    action: 'prepare',
                    password: f.password,
                  })
                  setSecret(result.secret)
                  return
                } else {
                  const result = await api<{ codes: string[] }>('authenticator', {
                    action: 'enable',
                    code: f.code,
                  })
                  setSecret('')
                  setCodes(result.codes)
                }
                await v.refresh()
              }}
            >
              {!secret && (
                <label>
                  Current password
                  <input
                    type="password"
                    autoComplete="current-password"
                    name="password"
                    required
                    maxLength={128}
                  />
                </label>
              )}
              {secret && (
                <>
                  <p>
                    In your authenticator app, add a time-based account for Civictwine using this
                    setup key within five minutes.
                  </p>
                  <label>
                    Setup key
                    <input readOnly value={secret} onFocus={(e) => e.currentTarget.select()} />
                  </label>
                </>
              )}
              {(secret || enabled) && (
                <label>
                  {enabled ? 'Authenticator or recovery code' : 'Six-digit authenticator code'}
                  <input
                    required
                    name="code"
                    maxLength={enabled ? 24 : 6}
                    inputMode={enabled ? 'text' : 'numeric'}
                    autoComplete="one-time-code"
                  />
                </label>
              )}
              <small>Changing this setting signs you out on all other devices.</small>
            </Form>
          )}
        </Dialog>
      )}
    </section>
  )
}
