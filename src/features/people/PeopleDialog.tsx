import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { formatDay } from '../../lib/dates'
import type { TripSummary } from '../../lib/types'
import { createViewLink, hasViewLink, revokeViewLink } from '../view/api'
import { createInviteLink, inviteExpiry, leaveTrip, listMembers, removeMember, revokeInvite, type Member } from './api'
import { ShareLink } from './ShareLink'

type Props = { trip: TripSummary; userId: string; onLeft: () => void; onClose: () => void }

export function PeopleDialog({ trip, userId, onLeft, onClose }: Props) {
  const queryClient = useQueryClient()
  const isOwner = trip.ownerId === userId
  const members = useQuery({ queryKey: ['members', userId, trip.id], queryFn: () => listMembers(trip.id) })
  const inviteKey = ['invite', userId, trip.id]
  const expiry = useQuery({ queryKey: inviteKey, queryFn: () => inviteExpiry(trip.id), enabled: isOwner })
  const viewKey = ['view-link', userId, trip.id]
  const viewLinkOut = useQuery({ queryKey: viewKey, queryFn: () => hasViewLink(trip.id), enabled: isOwner })
  const [inviteLink, setInviteLink] = useState<string | null>(null)
  const [viewLink, setViewLink] = useState<string | null>(null)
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
  const reload = () => Promise.all([members.refetch(), queryClient.invalidateQueries({ queryKey: inviteKey }), queryClient.invalidateQueries({ queryKey: viewKey })])

  const remove = (member: Member) => run(async () => {
    await removeMember(trip.id, member.id)
    setRemoving(null)
    setInviteLink(null)
    setViewLink(null)
    await reload()
  })

  const error = failed && <p className="form-error" role="alert">That did not work. Check your connection, then try again.</p>
  if (removing || leaving) {
    return (
      <div className="fields">
        <h2>{removing ? `Remove ${removing.name}?` : `Leave “${trip.name}”?`}</h2>
        <p>
          {removing
            ? 'They can no longer open the trip. What they added stays, and the links to this trip are turned off.'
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
        <>
          <ShareLink
            title="Invite someone"
            note="Send them a link yourself. Anyone who has it can join for 14 days, and then sees and changes everything here, tickets and their files included."
            kind="invite"
            open={expiry.data && `A link is open until ${formatDay(expiry.data.slice(0, 10), { day: 'numeric', month: 'long' })}. A new one replaces it.`}
            link={inviteLink}
            onCreate={async () => {
              setInviteLink(await createInviteLink(trip.id))
              await reload()
            }}
            onTurnOff={async () => {
              await revokeInvite(trip.id)
              setInviteLink(null)
              await reload()
            }}
          />
          <ShareLink
            title="Let someone look"
            note="Anyone who has this link sees the days, stays and tickets with their times and addresses, without an account. They cannot change anything, and booking references, costs, notes, files and ideas are left out."
            kind="view"
            open={viewLinkOut.data && 'A link is open until you turn it off. A new one replaces it, and the old one stops working.'}
            link={viewLink}
            onCreate={async () => {
              setViewLink(await createViewLink(trip.id))
              await reload()
            }}
            onTurnOff={async () => {
              await revokeViewLink(trip.id)
              setViewLink(null)
              await reload()
            }}
          />
        </>
      )}
      {error}
      <div className="actions">
        {!isOwner && <button type="button" className="button quiet" onClick={() => setLeaving(true)}>Leave trip</button>}
        <button type="button" className="button quiet" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}
