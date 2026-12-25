import { useQuery } from '@tanstack/react-query'
import { Link, Navigate } from 'react-router'
import { useUser } from '../auth/session'
import { readNumbers, type Numbers } from './api'

const STEPS: [string, string][] = [['joined', 'Joined'], ['trip', 'Made or joined a trip'], ['stops', 'Planned a trip with 5 stops or more'], ['back', 'Came back 12 hours later or more']]
const USES: [string, string][] = [['bookings', 'Stays and tickets'], ['budget', 'Budget'], ['packing', 'Packing list'], ['together', 'Travelling together'], ['feedback', 'Sent feedback']]

/** How people get on with the app, only for who runs it. */
export function NumbersScreen() {
  const user = useUser()
  const { data: numbers, isError, refetch } = useQuery({ queryKey: ['numbers', user.id], queryFn: readNumbers, refetchOnMount: 'always', gcTime: 0 })
  if (numbers === null) return <Navigate to="/" replace />
  const joined = numbers?.joined?.people ?? 0
  return (
    <main className="budget numbers">
      <header className="trips-header">
        <div>
          <Link to="/" className="button quiet">Your trips</Link>
          <h1>Numbers</h1>
          <p>Only you can see this page. It counts people without names, and leaves you out.</p>
        </div>
      </header>
      {isError && !numbers && (
        <p role="alert">The numbers could not load. <button type="button" className="link" onClick={() => void refetch()}>Try again</button></p>
      )}
      {numbers && joined === 0 && <p>Nobody else has an account yet.</p>}
      {numbers && joined > 0 && (
        <>
          <People title="How far they got" rows={STEPS} numbers={numbers} joined={joined} />
          <People title="What they use" rows={USES} numbers={numbers} joined={joined} />
        </>
      )}
    </main>
  )
}

function People({ title, rows, numbers, joined }: { title: string; rows: [string, string][]; numbers: Numbers; joined: number }) {
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      <ul className="breakdown">
        {rows.map(([step, label]) => {
          const { people, recent } = numbers[step] ?? { people: 0, recent: 0 }
          return (
            <li key={step}>
              <span>{label}</span>
              <span>
                <strong>{people}{step !== 'joined' && ` of ${joined}`}</strong>
                {recent > 0 && <small>{recent} {step === 'joined' ? 'this week' : 'joined this week'}</small>}
              </span>
              <div className="budget-bar" aria-hidden="true"><span style={{ width: `${(people / joined) * 100}%` }} /></div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
