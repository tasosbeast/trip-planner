import { useState, type FormEvent } from 'react'
import { Dialog } from '../../ui/Dialog'
import { sendFeedback } from './api'

export function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = String(new FormData(event.currentTarget).get('message') ?? '').trim()
    if (!message) return setError('Write what you want to say first.')
    setBusy(true)
    setError(null)
    try {
      await sendFeedback(message)
      setSent(true)
    } catch (error) {
      setError((error as { code?: string }).code === '42501'
        ? 'You have sent a lot today. Try again tomorrow.'
        : 'It was not sent. Check your connection, then try again.')
    }
    setBusy(false)
  }

  return (
    <Dialog label="Send feedback" onClose={onClose}>
      {sent ? (
        <div className="fields">
          <div role="status">
            <h2>Thank you</h2>
            <p className="form-note">Your feedback was sent.</p>
          </div>
          <div className="actions"><button type="button" className="button primary" onClick={onClose} autoFocus>Done</button></div>
        </div>
      ) : (
        <form className="fields" onSubmit={submit} noValidate>
          <div>
            <h2>Send feedback</h2>
            <p className="form-note">What did not work, what was unclear, or what do you miss?</p>
          </div>
          <label>Your feedback<textarea name="message" rows={5} maxLength={2000} autoFocus /></label>
          <small>Your name, email, the page you are on and your type of device are sent with it. Your trips are not.</small>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="actions">
            <button type="button" className="button quiet" onClick={onClose}>Cancel</button>
            <button className="button primary" disabled={busy}>Send</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
