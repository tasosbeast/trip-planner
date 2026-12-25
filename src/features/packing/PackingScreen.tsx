import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { UserRound, X } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { useOnline } from '../../lib/offline'
import { Toast } from '../../ui/Toast'
import { Waiting } from '../../ui/Waiting'
import { useUser } from '../auth/session'
import { listMembers } from '../people/api'
import { dayNow } from '../today/steps'
import { getTrip } from '../trips/api'
import { listBookings } from '../trips/bookingsApi'
import { listItems } from '../trips/itemsApi'
import { TripBar } from '../trips/TripBar'
import { useLiveTrip } from '../trips/useLiveTrip'
import { useTripWeather } from '../weather/useTripWeather'
import { WeatherCredit } from '../weather/Weather'
import { conditions, conditionsText } from '../weather/words'
import { groupThings, usualThings, type Thing } from './packing'
import { usePacking } from './usePacking'

/** One and the same while loading, so nothing is worked out again. */
const NOTHING: never[] = []

/** The list answers a moment later. Until then the box would jump back, so it remembers what you pressed. */
function TickBox({ checked, disabled, onChange }: { checked: boolean; disabled: boolean; onChange: (value: boolean) => void }) {
  const [shown, setShown] = useState(checked)
  const [known, setKnown] = useState(checked)
  if (known !== checked) {
    setKnown(checked)
    setShown(checked)
  }
  return <input type="checkbox" checked={shown} disabled={disabled} onChange={(e) => { setShown(e.target.checked); onChange(e.target.checked) }} />
}

/** What to bring, who brings it, and what is packed. */
export function PackingScreen() {
  const { tripId = '' } = useParams()
  const user = useUser()
  const queryClient = useQueryClient()
  const online = useOnline()
  const trip = useQuery({ queryKey: ['trip', user.id, tripId], queryFn: () => getTrip(tripId) })
  const members = useQuery({ queryKey: ['members', user.id, tripId], queryFn: () => listMembers(tripId), enabled: !!trip.data })
  // To know whether you are on the trip now, for the bar, and what the weather is like where you go.
  const items = useQuery({ queryKey: ['items', user.id, tripId], queryFn: () => listItems(tripId), enabled: !!trip.data })
  const bookings = useQuery({ queryKey: ['bookings', user.id, tripId], queryFn: () => listBookings(tripId), enabled: !!trip.data })
  const weather = useTripWeather({
    startDate: trip.data?.startDate ?? '', endDate: trip.data?.endDate ?? '', items: items.data ?? NOTHING, bookings: bookings.data ?? NOTHING,
  })
  const { query: list, add, change, remove, failed, dismiss } = usePacking(user.id, tripId, !!trip.data)
  useLiveTrip(tripId, user.id, !!trip.data && online)
  const [removed, setRemoved] = useState<Thing | null>(null)
  const field = useRef<HTMLInputElement>(null)

  if (trip.data === null) {
    return <p className="page-message">This trip does not exist, or you are not on it. <Link to="/">Go to your trips</Link></p>
  }
  if (!trip.data || !list.data || (!members.data && members.isLoading)) {
    return trip.isError || list.isError ? (
      <p className="page-message" role="alert">
        The packing list could not load.{' '}
        <button type="button" className="link" onClick={() => void queryClient.refetchQueries({ predicate: ({ state }) => state.status === 'error' })}>Try again</button>
      </p>
    ) : <Waiting>Opening the packing list</Waiting>
  }

  // Without their names, which may not be saved on this device, the list itself is still of use.
  const people = members.data ?? [{ id: user.id, name: 'You', isOwner: false, left: false }]
  const here = people.filter((p) => !p.left)
  const things = list.data
  const packed = things.filter((t) => t.packed).length
  const groups = groupThings(things, people, user.id)
  const expected = conditions([...weather.values()])
  const usual = usualThings(things, user.id, expected)
  const isShared = here.length > 1
  const now = items.data && bookings.data ? dayNow({ ...trip.data, items: items.data, bookings: bookings.data }, new Date()) : null
  const bring = (title: string) => add({ id: crypto.randomUUID(), title, who: user.id, packed: false })

  function submit(event: FormEvent) {
    event.preventDefault()
    const title = field.current?.value.trim()
    if (!title || !field.current) return
    bring(title)
    field.current.value = ''
  }

  return (
    <main className="budget packing">
      <header className="trips-header">
        <div>
          <Link to={`/trips/${tripId}`} className="button quiet in-bar">Back to the plan</Link>
          <h1>Packing list</h1>
          <p>{trip.data.name}</p>
        </div>
      </header>

      <section className="budget-total" aria-label="Packed so far">
        <p role="status">
          {things.length === 0 ? 'Nothing on the list yet.' : packed === things.length ? 'All packed.' : `${packed} of ${things.length} packed`}
        </p>
        {things.length > 0 && <div className="budget-bar" aria-hidden="true"><span style={{ width: `${(packed / things.length) * 100}%` }} /></div>}
      </section>

      {online && (
        <>
          <form className="packing-add" onSubmit={submit}>
            <input ref={field} aria-label="What to bring" placeholder="What to bring" maxLength={100} autoComplete="off" enterKeyHint="done" />
            <button type="submit" className="button primary">Add</button>
          </form>
          {expected && <p className="packing-weather">{conditionsText(expected)}</p>}
          {usual.length > 0 && (
            <div className="packing-ideas" role="group" aria-label="Usual things">
              {usual.map((title) => <button key={title} type="button" className="button quiet" aria-label={`Add ${title}`} onClick={() => bring(title)}>{title}</button>)}
            </div>
          )}
        </>
      )}

      {groups.map(({ who, title, things: own }) => (
        <section key={who ?? 'nobody'} aria-label={isShared ? title : 'To bring'}>
          {isShared && <h2>{title}</h2>}
          <ul className="packing-rows">
            {own.map((thing) => (
              <li key={thing.id} className={thing.packed ? 'is-packed' : undefined}>
                <label>
                  <TickBox checked={thing.packed} disabled={!online} onChange={(value) => change(thing.id, { packed: value })} />
                  <span>{thing.title}</span>
                </label>
                {online && isShared && (
                  <span className="packing-who">
                    <UserRound size={18} aria-hidden />
                    <select aria-label={`Who brings ${thing.title}`} value={who ?? ''} onChange={(e) => change(thing.id, { who: e.target.value || null })}>
                      <option value="">Nobody yet</option>
                      {here.map((p) => <option key={p.id} value={p.id}>{p.id === user.id ? 'You' : p.name}</option>)}
                    </select>
                  </span>
                )}
                {online && (
                  <button type="button" aria-label={`Remove ${thing.title}`} onClick={() => { remove(thing.id); setRemoved(thing) }}><X size={18} aria-hidden /></button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {expected && online && <WeatherCredit />}
      {removed && (
        <Toast key={removed.id} onClose={() => setRemoved(null)}>
          Removed {removed.title}
          <button type="button" className="link" onClick={() => { add(removed); setRemoved(null) }}>Undo</button>
        </Toast>
      )}
      {failed && <Toast onClose={dismiss}>That change was not saved, so it was undone. Check your connection, then try again.</Toast>}
      <TripBar current="packing" tripId={tripId} day={now?.day} />
    </main>
  )
}
