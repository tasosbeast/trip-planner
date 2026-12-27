import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { lazy, Suspense, useContext, useLayoutEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { AccountScreen } from './features/account/AccountScreen'
import { PrivacyScreen } from './features/account/PrivacyScreen'
import { AuthProvider } from './features/auth/AuthProvider'
import { AuthScreen } from './features/auth/AuthScreen'
import { takeReturn } from './features/auth/google'
import { NewPasswordScreen } from './features/auth/NewPasswordScreen'
import { ResetScreen } from './features/auth/ResetScreen'
import { UserContext } from './features/auth/session'
import { BudgetScreen } from './features/budget/BudgetScreen'
import { FeedbackScreen } from './features/feedback/FeedbackScreen'
import { NumbersScreen } from './features/feedback/NumbersScreen'
import { JoinScreen } from './features/people/JoinScreen'
import { PackingScreen } from './features/packing/PackingScreen'
import { TripsScreen } from './features/trips/TripsScreen'
import { YearScreen } from './features/year/YearScreen'
import { createQueryClient, persistOptions } from './lib/offline'
import { AppStatus } from './ui/AppStatus'

// The map library is large, so it loads only when a trip is opened.
const ExampleScreen = lazy(() => import('./features/plan/ExampleScreen').then((m) => ({ default: m.ExampleScreen })))
const ViewScreen = lazy(() => import('./features/view/ViewScreen').then((m) => ({ default: m.ViewScreen })))
const TripScreen = lazy(() => import('./features/trips/TripScreen').then((m) => ({ default: m.TripScreen })))

const queryClient = createQueryClient()

export function App() {
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <AuthProvider>
        <BrowserRouter>
          <AppStatus />
          <Suspense fallback={<p className="page-message" role="status">Opening the trip</p>}>
            <Screens />
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </PersistQueryClientProvider>
  )
}

function Screens() {
  const user = useContext(UserContext)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const arrived = Boolean(user) && pathname === '/'
  useLayoutEffect(() => {
    // Back from Google: go on where you were, such as at an invitation.
    const to = arrived ? takeReturn() : null
    if (to && to !== '/') void navigate(to, { replace: true })
  }, [arrived, navigate])
  return (
    <Routes>
      <Route path="/example" element={<ExampleScreen />} />
      <Route path="/view" element={<ViewScreen />} />
      <Route path="/privacy" element={<PrivacyScreen />} />
      <Route path="/reset" element={<ResetScreen />} />
      {user === undefined ? (
        <Route path="*" element={null} />
      ) : user === null ? (
        // Any address works signed out, so a trip link still opens after signing in.
        <Route path="*" element={<AuthScreen />} />
      ) : (
        <>
          <Route path="/" element={<TripsScreen />} />
          <Route path="/year/:year?" element={<YearScreen />} />
          <Route path="/new-password" element={<NewPasswordScreen />} />
          <Route path="/feedback" element={<FeedbackScreen />} />
          <Route path="/numbers" element={<NumbersScreen />} />
          <Route path="/account" element={<AccountScreen />} />
          <Route path="/join" element={<JoinScreen />} />
          <Route path="/trips/:tripId/budget" element={<BudgetScreen />} />
          <Route path="/trips/:tripId/packing" element={<PackingScreen />} />
          <Route path="/trips/:tripId/today" element={<TripScreen key="today" view="today" />} />
          <Route path="/trips/:tripId/ride/:placeId" element={<TripScreen key="ride" view="ride" />} />
          <Route path="/trips/:tripId/walk/:placeId" element={<TripScreen key="walk" view="walk" />} />
          <Route path="/trips/:tripId/calendar" element={<TripScreen key="calendar" view="calendar" />} />
          <Route path="/trips/:tripId" element={<TripScreen key="plan" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      )}
    </Routes>
  )
}
