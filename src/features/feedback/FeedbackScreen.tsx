import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Link, Navigate } from 'react-router'
import { useUser } from '../auth/session'
import { deviceName, markFeedbackSeen, pageName, readFeedback } from './api'

const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** What people wrote, only for who runs the app. */
export function FeedbackScreen() {
  const user = useUser()
  const queryClient = useQueryClient()
  // Asked once a visit, so what is new stays marked while you read.
  const { data: list, isError, refetch } = useQuery({
    queryKey: ['feedback', user.id], queryFn: readFeedback, staleTime: Infinity, refetchOnMount: 'always', gcTime: 0,
  })
  const newest = list?.[0]

  useEffect(() => {
    if (!newest?.isNew) return
    // When this fails they only stay new.
    void markFeedbackSeen(newest.sentAt).then(() => queryClient.invalidateQueries({ queryKey: ['new-feedback'] }), () => {})
  }, [newest, queryClient])

  if (list === null) return <Navigate to="/" replace />
  return (
    <main className="budget feedback">
      <header className="trips-header">
        <div>
          <Link to="/" className="button quiet">Your trips</Link>
          <h1>Feedback</h1>
          <p>Only you can see this page.</p>
        </div>
      </header>
      {isError && !list && (
        <p role="alert">The feedback could not load. <button type="button" className="link" onClick={() => void refetch()}>Try again</button></p>
      )}
      {list?.length === 0 && <p>Nobody has written anything yet.</p>}
      {list && list.length > 0 && (
        <ul className="feedback-list">
          {list.map((f) => (
            <li key={f.id}>
              <h2>{f.name} <small>{when.format(new Date(f.sentAt))}</small>{f.isNew && <small className="is-new">New</small>}</h2>
              <p className="feedback-words">{f.message}</p>
              <p className="feedback-from">
                <a href={`mailto:${encodeURIComponent(f.email).replace('%40', '@')}`}>{f.email}</a>
                <span>On {pageName(f.page)}</span>
                <span>{deviceName(f.device)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
