import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { authMessage } from './authErrors'
import { NightMap } from './NightMap'
import { useUser } from './session'

/** Where the link in a password email leads. Opening it has already signed you in. */
export function NewPasswordScreen() {
  const user = useUser()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setError(authMessage(error))
    } else {
      // Whoever knew the old password should not stay signed in elsewhere.
      await supabase.auth.signOut({ scope: 'others' })
      setDone(true)
    }
    setBusy(false)
  }

  return (
    <main className="auth">
      <NightMap />
      <div className="auth-intro">
        <h1>{done ? 'Your password is changed' : 'Choose a new password'}</h1>
        <p>{done ? 'Other devices need to sign in again with the new one.' : `For ${user.email ?? 'your account'}`}</p>
        <Link to="/" className={`button ${done ? 'primary' : 'quiet'}`}>Go to your trips</Link>
      </div>
      {!done && (
        <form className="sheet fields" onSubmit={submit}>
          <h2>New password</h2>
          {/* Tells password managers which account this belongs to. */}
          <input type="email" autoComplete="username" value={user.email ?? ''} readOnly hidden />
          <label>
            New password
            <input name="password" type="password" autoComplete="new-password" required minLength={8} aria-describedby="password-hint" />
          </label>
          <small id="password-hint">At least 8 characters.</small>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary" disabled={busy}>Save password</button>
        </form>
      )}
    </main>
  )
}
