import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { formatDay } from '../../lib/dates'
import type { TripSummary } from '../../lib/types'
import { createInviteLink, inviteExpiry, leaveTrip, listMembers, removeMember, revokeInvite, type Member } from './api'

type Props = { trip: TripSummary; userId: string; onLeft: () => void; onClose: () => void }

const onThisComputer = ['localhost', '127.0.0.1'].includes(window.location.hostname)

export function PeopleDialog({ trip, userId, onLeft, onClose }: Props) {
  const queryClient = useQueryClient()
  const isOwner = trip.ownerId === userId
  const members = useQuery({ queryKey: ['members', userId, trip.id], queryFn: () => listMembers(trip.id) })
  const inviteKey = ['invite', userId, trip.id]
  const expiry = useQuery({ queryKey: inviteKey, queryFn: () => inviteExpiry(trip.id), enabled: isOwner })
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setFailed(false)
    try {
      await action()
    } catch {
      setFailed(true)
    }
    setBusy(false)
  }
  const reload = () => Promise.all([members.refetch(), queryClient.invalidateQueries({ queryKey: inviteKey })])

  const invite = () => run(async () => {
    setLink(await createInviteLink(trip.id))
    setCopied(false)
    await reload()
  })
  const turnOff = () => run(async () => {
    await revokeInvite(trip.id)
    setLink(null)
    await reload()
  })
  const remove = (member: Member) => run(async () => {
    await removeMember(trip.id, member.id)
    setRemoving(null)
    setLink(null)
    await reload()
  })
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

  const error = failed && <p className="form-error" role="alert">That did not work. Check your connection, then try again.</p>
  if (removing || leaving) {
    return (
      <div className="fields">
        <h2>{removing ? `Remove ${removing.name}?` : `Leave “${trip.name}”?`}</h2>
        <p>
          {removing
            ? 'They can no longer open the trip. What they added stays, and the invite link is turned off.'
            : 'You can no longer open the trip. What you added stays. To come back you need an invite link.'}
        </p>
        {error}
        <div className="actions">
          <button type="button" className="button quiet" autoFocus onClick={() => { setRemoving(null); setLeaving(false); setFailed(false) }}>Cancel</button>
          <button
            type="button"
            className="button danger"
            disabled={busy}
            onClick={() => void (removing ? remove(removing) : run(async () => { await leaveTrip(trip.id); onLeft() }))}
          >
            {removing ? 'Remove' : 'Leave trip'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="fields">
      <h2>People</h2>
      {members.isError && <p className="form-error" role="alert">The people on this trip could not load.</p>}
      <ul className="people">
        {members.data?.filter((m) => !m.left).map((member) => (
          <li key={member.id}>
            <span>
              {member.name}
              {(member.isOwner || member.id === userId) && (
                <small>{[member.id === userId && 'You', member.isOwner && 'Owner'].filter(Boolean).join(', ')}</small>
              )}
            </span>
            {isOwner && !member.isOwner && (
              <button type="button" className="link" aria-label={`Remove ${member.name}`} onClick={() => setRemoving(member)}>Remove</button>
            )}
          </li>
        ))}
      </ul>

      {isOwner && (
        <section className="invite" aria-label="Invite">
          <h3>Invite someone</h3>
          <p className="form-note">
            Send them a link yourself. Anyone who has it can join for 14 days, and then sees and changes everything here, tickets and their files included.
          </p>
          {link && (
            <>
              <label>
                Invite link
                <input readOnly value={link} onFocus={(e) => e.target.select()} />
              </label>
              <p className="form-note">Copy it now. It is not shown again.</p>
              {onThisComputer && (
                <p className="form-note is-warning">The app runs only on this computer for now, so the link works only here until it goes online.</p>
              )}
            </>
          )}
          {!link && expiry.data && (
            <p className="form-note">
              A link is open until {formatDay(expiry.data.slice(0, 10), { day: 'numeric', month: 'long' })}. A new one replaces it.
            </p>
          )}
          <div className="actions">
            {expiry.data && <button type="button" className="button quiet" disabled={busy} onClick={() => void turnOff()}>Turn off link</button>}
            {link
              ? <button type="button" className="button primary" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy link'}</button>
              : <button type="button" className="button primary" disabled={busy} onClick={() => void invite()}>Create invite link</button>}
          </div>
        </section>
      )}
      {error}
      <div className="actions">
        {!isOwner && <button type="button" className="button quiet" onClick={() => setLeaving(true)}>Leave trip</button>}
        <button type="button" className="button quiet" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}
