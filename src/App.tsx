import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useContext } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from './features/auth/AuthProvider'
import { AuthScreen } from './features/auth/AuthScreen'
import { UserContext } from './features/auth/session'
import { sampleTrip } from './features/plan/sampleTrip'
import { TripsScreen } from './features/trips/TripsScreen'

// The map library is large, so it loads only when a trip is opened.
const PlanScreen = lazy(() => import('./features/plan/PlanScreen').then((m) => ({ default: m.PlanScreen })))
const TripScreen = lazy(() => import('./features/trips/TripScreen').then((m) => ({ default: m.TripScreen })))

const queryClient = new QueryClient()

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<p className="page-message" role="status">Opening the trip</p>}>
            <Screens />
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}

function Screens() {
  const user = useContext(UserContext)
  return (
    <Routes>
      <Route path="/example" element={<PlanScreen trip={sampleTrip} actions={<Link to="/" className="button quiet">Leave the example</Link>} />} />
      {user === undefined ? (
        <Route path="*" element={null} />
      ) : user === null ? (
        // Any address works signed out, so a trip link still opens after signing in.
        <Route path="*" element={<AuthScreen />} />
      ) : (
        <>
          <Route path="/" element={<TripsScreen />} />
          <Route path="/trips/:tripId" element={<TripScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      )}
    </Routes>
  )
}
