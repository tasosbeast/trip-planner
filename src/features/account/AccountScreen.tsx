import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { useOnline } from '../../lib/offline'
import { supabase } from '../../lib/supabase'
import type { TripSummary } from '../../lib/types'
import { Dialog } from '../../ui/Dialog'
import { useUser } from '../auth/session'
import { listTrips } from '../trips/api'
import { DeleteAccount } from './DeleteAccount'

/** Who you are here, and the way out. */
export function AccountScreen() {
  const user = useUser()
  const online = useOnline()
  const [deleting, setDeleting] = useState(false)
  // Asked again on every visit, since friends may have joined a trip that would be deleted.
  const { data: trips, isError, refetch } = useQuery({
    queryKey: ['account-trips', user.id], queryFn: listTrips, enabled: online, staleTime: 0, refetchOnMount: 'always', gcTime: 0,
  })
  const own = trips?.filter((t) => t.ownerId === user.id)
  const name: unknown = user.user_metadata.display_name ?? user.user_metadata.full_name

  return (
    <main className="budget account">
      <header className="trips-header">
        <div>
          <Link to="/" className="button quiet">Your trips</Link>
          <h1>Your account</h1>
          <p>{typeof name === 'string' && name ? `${name}, ${user.email}` : user.email}</p>
        </div>
      </header>
      <div className="account-actions">
        <button type="button" className="button quiet" onClick={() => void supabase.auth.signOut({ scope: 'local' })}>Sign out</button>
        <Link to="/privacy" className="button quiet">Your data and privacy</Link>
      </div>
      <section>
        <h2>Delete your account</h2>
        <p>This deletes your account and everything in it, for good.</p>
        {!online && <p>You need a connection to do this.</p>}
        {online && isError && (
          <p role="alert">Your trips could not load. <button type="button" className="link" onClick={() => void refetch()}>Try again</button></p>
        )}
        {online && own && <WhatGoes own={own} />}
        {online && own && <button type="button" className="button quiet" onClick={() => setDeleting(true)}>Delete account</button>}
      </section>
      {deleting && (
        <Dialog label="Delete your account?" onClose={() => setDeleting(false)}>
          <DeleteAccount email={user.email ?? ''} trips={own?.length ?? 0} onCancel={() => setDeleting(false)} />
        </Dialog>
      )}
    </main>
  )
}

function WhatGoes({ own }: { own: TripSummary[] }) {
  return (
    <ul className="what-goes">
      {own.length > 0 && (
        <li>
          The trips you made, with their files:
          <ul>
            {own.map((t) => {
              const others = (t.people ?? 1) - 1
              return (
                <li key={t.id}>
                  <strong>{t.name}</strong>
                  {others > 0 && <span>{others === 1 ? 'The other person on it loses it too.' : `The ${others} other people on it lose it too.`}</span>}
                </li>
              )
            })}
          </ul>
        </li>
      )}
      <li>Your name, email, days off and feedback.</li>
      <li>Files you added to trips of others. The stops, bookings and notes you added there stay.</li>
      <li>Shared costs on trips of others stay, so what everyone owes is still right, but without your name.</li>
    </ul>
  )
}
