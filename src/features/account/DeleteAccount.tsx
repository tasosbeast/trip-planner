import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { supabase } from '../../lib/supabase'
import { deleteAccount } from './api'

type Props = { email: string; trips: number; onCancel: () => void }

export function DeleteAccount({ email, trips, onCancel }: Props) {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const typed = String(new FormData(event.currentTarget).get('email') ?? '').trim()
    if (typed.toLowerCase() !== email.toLowerCase()) return setError(`Write ${email} to confirm.`)
    setBusy(true)
    setError(null)
    try {
      await deleteAccount()
    } catch {
      setError('Your account was not deleted, but some files may already be gone. Check your connection, then try again.')
      return setBusy(false)
    }
    await navigate('/', { replace: true, state: { accountDeleted: true } })
    // Also clears what this device kept.
    await supabase.auth.signOut({ scope: 'local' })
  }

  return (
    <form className="fields" onSubmit={submit} noValidate>
      <h2>Delete your account?</h2>
      <p>
        {trips === 0 ? 'Your account' : trips === 1 ? 'Your account and 1 trip' : `Your account and ${trips} trips`} will be deleted. This cannot be undone.
      </p>
      <label>
        Write your email to confirm
        <input name="email" type="email" autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button quiet" disabled={busy} onClick={onCancel}>Keep my account</button>
        <button className="button danger" disabled={busy}>{busy ? 'Deleting' : 'Delete for good'}</button>
      </div>
    </form>
  )
}
