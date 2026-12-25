import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { supabase } from '../../lib/supabase'
import { NightMap } from './NightMap'

/**
 * Opens a link made by scripts/new-password.mjs. The link works once, so it is used only on a press:
 * chat apps open links by themselves to show a preview.
 */
export function ResetScreen() {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const [failed, setFailed] = useState<'used' | 'connection' | null>(null)
  const [busy, setBusy] = useState(false)
  const token = hash.slice(1)

  async function open() {
    setBusy(true)
    setFailed(null)
    const { error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: token })
    if (!error) return void navigate('/new-password', { replace: true })
    setFailed(error.status && error.status < 500 ? 'used' : 'connection')
    setBusy(false)
  }

  const isUseless = !token || failed === 'used'
  return (
    <main className="auth">
      <NightMap />
      <div className="auth-intro">
        <h1>{isUseless ? 'This link does not work any more' : 'Choose a new password'}</h1>
        <p>{isUseless ? 'It works once, for one hour. Ask for a new one from the person who sent it to you.' : 'This link signs you in, so you can choose a new one.'}</p>
        {failed === 'connection' && <p className="form-error" role="alert">Could not reach your account. Check your connection, then try again.</p>}
        {!isUseless && <button type="button" className="button primary" disabled={busy} onClick={() => void open()}>Continue</button>}
      </div>
    </main>
  )
}
