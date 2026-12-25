import { useEffect, useRef, useState, type ReactNode } from 'react'

type Props = {
  title: string
  /** What someone with the link can do. */
  note: string
  /** The kind of link, as in "Invite link". */
  kind: 'invite' | 'view'
  /** Said when a link is out that can no longer be shown. */
  open: ReactNode
  /** Only right after it is made. */
  link: string | null
  onCreate: () => Promise<void>
  onTurnOff: () => Promise<void>
}

const onThisComputer = ['localhost', '127.0.0.1'].includes(window.location.hostname)

/** Makes a link to send, copies it and turns it off. */
export function ShareLink({ title, note, kind, open, link, onCreate, onTurnOff }: Props) {
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const section = useRef<HTMLElement>(null)
  // A new link makes this longer, which can leave its Copy button out of sight.
  useEffect(() => {
    if (link) section.current?.scrollIntoView?.({ block: 'nearest' })
  }, [link])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setFailed(false)
    setCopied(false)
    try {
      await action()
    } catch {
      setFailed(true)
    }
    setBusy(false)
  }
  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      // Copying can be blocked. The link is on screen to copy by hand.
      setCopied(false)
    }
  }

  return (
    <section ref={section} className="invite" aria-label={title}>
      <h3>{title}</h3>
      <p className="form-note">{note}</p>
      {link ? (
        <>
          <label>
            {kind === 'invite' ? 'Invite link' : 'View link'}
            <input readOnly value={link} onFocus={(e) => e.target.select()} />
          </label>
          <p className="form-note">Copy it now. It is not shown again.</p>
          {onThisComputer && (
            <p className="form-note is-warning">You are using the app on this computer only, so the link works only here.</p>
          )}
        </>
      ) : open && <p className="form-note">{open}</p>}
      {failed && <p className="form-error" role="alert">That did not work. Check your connection, then try again.</p>}
      <div className="actions">
        {(link || open) && <button type="button" className="button quiet" disabled={busy} onClick={() => void run(onTurnOff)}>Turn off link</button>}
        {link
          ? <button type="button" className="button primary" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy link'}</button>
          : <button type="button" className="button primary" disabled={busy} onClick={() => void run(onCreate)}>Create {kind} link</button>}
      </div>
    </section>
  )
}
