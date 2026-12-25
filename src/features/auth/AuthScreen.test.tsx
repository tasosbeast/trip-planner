import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { AuthScreen } from './AuthScreen'

const signUp = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { auth: { signUp } } }))
afterEach(() => {
  vi.unstubAllEnvs()
  delete window.turnstile
})

it('promises no email while none can be sent', async () => {
  vi.stubEnv('VITE_PASSWORD_EMAILS', 'no')
  render(<MemoryRouter><AuthScreen /></MemoryRouter>)
  await userEvent.click(screen.getByRole('button', { name: 'Forgot your password?' }))
  expect(screen.getByText(/cannot send emails yet/)).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Email me a link' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Back to sign in' }))
  await userEvent.click(within(screen.getByRole('form')).getByRole('button', { name: 'Create an account' }))
  expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(/cannot email you a new one yet/)
})

it('proves with each try that this is not a robot', async () => {
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key')
  signUp.mockResolvedValue({ error: { code: 'captcha_failed' } })
  let pass: (proof: string) => void = () => {}
  const draw = vi.fn((_at: HTMLElement, options: Record<string, unknown>) => {
    pass = options.callback as typeof pass
    return 'widget'
  })
  window.turnstile = { render: draw, remove: vi.fn() }
  render(<MemoryRouter><AuthScreen /></MemoryRouter>)
  await userEvent.click(within(screen.getByRole('form')).getByRole('button', { name: 'Create an account' }))
  await userEvent.type(screen.getByLabelText('Your name'), 'Anna')
  await userEvent.type(screen.getByLabelText('Email'), 'anna@example.test')
  await userEvent.type(screen.getByLabelText('Password'), 'long enough')
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Still checking')
  expect(signUp).not.toHaveBeenCalled()

  act(() => pass('first'))
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(signUp).toHaveBeenCalledWith(expect.objectContaining({ options: { captchaToken: 'first', data: { display_name: 'Anna' } } }))
  expect(await screen.findByRole('alert')).toHaveTextContent('could not be checked')
  // The first one is spent, so there is a new check.
  await waitFor(() => expect(draw).toHaveBeenCalledTimes(2))
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(signUp).toHaveBeenCalledTimes(1)
})
