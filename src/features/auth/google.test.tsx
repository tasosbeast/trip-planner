import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AuthScreen } from './AuthScreen'
import { takeReturn } from './google'

const auth = vi.hoisted(() => ({ signInWithOAuth: vi.fn(), signInWithPassword: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { auth } }))
beforeEach(() => vi.stubEnv('VITE_GOOGLE_SIGN_IN', 'yes'))
afterEach(() => {
  vi.unstubAllEnvs()
  sessionStorage.clear()
})

function Where() {
  const { pathname, hash } = useLocation()
  return <output>{pathname + hash}</output>
}
const open = (at: string) => render(<MemoryRouter initialEntries={[at]}><AuthScreen /><Where /></MemoryRouter>)
const google = () => screen.getByRole('button', { name: 'Continue with Google' })

it('offers Google only where it is turned on', () => {
  vi.stubEnv('VITE_GOOGLE_SIGN_IN', 'no')
  open('/join#secret')
  expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull()
})

it('comes back to the invitation, and never sends its secret part along', async () => {
  auth.signInWithOAuth.mockResolvedValue({ error: null })
  open('/join#secret')
  await userEvent.click(google())
  expect(JSON.stringify(auth.signInWithOAuth.mock.lastCall)).not.toContain('secret')
  expect(takeReturn()).toBe('/join#secret')
  expect(takeReturn()).toBeNull()
})

it('goes back to the invitation when you cancel at Google', async () => {
  sessionStorage.setItem('back-from-google', JSON.stringify({ to: '/join#secret', at: Date.now() }))
  open('/#error=access_denied')
  expect(await screen.findByRole('alert')).toHaveTextContent('You are not signed in with Google')
  expect(screen.getByText('/join#secret')).toBeInTheDocument()
})

it('does not go to old places, or away from the app', () => {
  sessionStorage.setItem('back-from-google', JSON.stringify({ to: '/join#old', at: Date.now() - 16 * 60_000 }))
  expect(takeReturn()).toBeNull()
  sessionStorage.setItem('back-from-google', JSON.stringify({ to: '//elsewhere.example', at: Date.now() }))
  expect(takeReturn()).toBeNull()
})

it('points to Google when a password no longer works', async () => {
  auth.signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } })
  open('/trips/1')
  await userEvent.type(screen.getByLabelText('Email'), 'anna@example.test')
  await userEvent.type(screen.getByLabelText('Password'), 'long enough')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('continue with Google')
})
