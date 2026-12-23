import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { supabase } from '../../lib/supabase'
import { authMessage } from './authErrors'
import { NightMap } from './NightMap'

export function AuthScreen() {
  const invited = useLocation().pathname === '/join'
  // Someone following an invite is most likely new here.
  const [creating, setCreating] = useState(invited)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '')
    const credentials = { email: text('email').trim(), password: text('password') }
    setBusy(true)
    setError(null)
    const { error } = creating
      ? await supabase.auth.signUp({ ...credentials, options: { data: { display_name: text('name').trim() } } })
      : await supabase.auth.signInWithPassword(credentials)
    setBusy(false)
    if (error) setError(authMessage(error))
  }

  return (
    <main className="auth">
      <NightMap />
      <div className="auth-intro">
        <h1>{invited ? 'You are invited to a trip' : 'See the whole trip before you go'}</h1>
        <p>{invited ? 'Create an account or sign in to see it and join.' : 'Every day as a line on the map, planned together.'}</p>
        <Link to="/example" className="button quiet">Look at an example trip</Link>
      </div>
      <form className="sheet fields" onSubmit={submit}>
        <h2>{creating ? 'Create your account' : 'Sign in'}</h2>
        {creating && (
          <label>
            Your name
            <input name="name" autoComplete="name" required maxLength={60} pattern=".*\S.*" />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={creating ? 'new-password' : 'current-password'}
            required
            minLength={creating ? 8 : undefined}
            aria-describedby={creating ? 'password-hint' : undefined}
          />
        </label>
        {creating && <small id="password-hint">At least 8 characters. Keep it safe: it cannot be reset by email yet.</small>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>{creating ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="button quiet" onClick={() => { setCreating(!creating); setError(null) }}>
          {creating ? 'I already have an account' : 'Create an account'}
        </button>
      </form>
    </main>
  )
}
