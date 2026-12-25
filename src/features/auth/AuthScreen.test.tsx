import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { AuthScreen } from './AuthScreen'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
afterEach(() => vi.unstubAllEnvs())

it('promises no email while none can be sent', async () => {
  vi.stubEnv('VITE_PASSWORD_EMAILS', 'no')
  render(<MemoryRouter><AuthScreen /></MemoryRouter>)
  await userEvent.click(screen.getByRole('button', { name: 'Forgot your password?' }))
  expect(screen.getByText(/cannot send emails yet/)).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Email me a link' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Back to sign in' }))
  await userEvent.click(screen.getByRole('button', { name: 'Create an account' }))
  expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(/cannot email you a new one yet/)
})
