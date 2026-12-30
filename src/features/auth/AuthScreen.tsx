import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { supabase } from '../../lib/supabase'
import { authMessage } from './authErrors'
import { continueWithGoogle, forgetReturn, hasGoogle, takeReturn } from './google'
import { GoogleButton } from './GoogleButton'
import { NightMap } from './NightMap'
import { RobotCheck } from './RobotCheck'

type Mode = 'sign-in' | 'create' | 'forgot'
const TITLES: Record<Mode, string> = { 'sign-in': 'Sign in', create: 'Create your account', forgot: 'Forgot your password?' }
const ACTIONS: Record<Mode, string> = { 'sign-in': 'Sign in', create: 'Create account', forgot: 'Email me a link' }

const GOOGLE_FAILED = 'You are not signed in with Google. Try again, or use your email.'

export function AuthScreen() {
  const { pathname, search, hash, state } = useLocation()
  const navigate = useNavigate()
  const accountDeleted = (state as { accountDeleted?: boolean } | null)?.accountDeleted === true
  const invited = pathname === '/join'
  // A link that works signs you in, so being here means that it did not.
  const linkFailed = pathname === '/new-password'
  const sendsEmails = import.meta.env.VITE_PASSWORD_EMAILS !== 'no'
  // Someone following an invite is most likely new here.
  const [mode, setMode] = useState<Mode>(invited ? 'create' : linkFailed ? 'forgot' : 'sign-in')
  // New people meet the example first. On a phone the form then waits behind its buttons.
  const [open, setOpen] = useState(pathname !== '/' || accountDeleted)
  const title = useRef<HTMLHeadingElement>(null)
  const pressed = useRef(false)
  const cameBack = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Without a key nothing is checked, as on your own computer.
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY
  const [proof, setProof] = useState<string | null>(null)
  const [checks, setChecks] = useState(0)
  const [checkFailed, setCheckFailed] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)

  useEffect(() => {
    // Google sent you back without signing you in, for example because you pressed Cancel there.
    if (pathname !== '/' || cameBack.current || !new URLSearchParams(hash.slice(1)).has('error')) return
    cameBack.current = true
    void navigate(takeReturn() ?? '/', { replace: true })
    setOpen(true)
    setError(GOOGLE_FAILED)
  }, [pathname, hash, navigate])

  useEffect(() => {
    // The button that was pressed is gone, so the reader goes on at the form.
    if (open && pressed.current) title.current?.focus()
  }, [open])

  function start(next: Mode) {
    pressed.current = true
    setOpen(true)
    show(next)
  }

  function show(next: Mode) {
    setMode(next)
    setError(null)
    setSentTo(null)
    // Signing in from here leads to your trips, not to choosing a new password.
    if (linkFailed) void navigate('/', { replace: true })
  }

  async function google() {
    setError(null)
    if (await continueWithGoogle(linkFailed ? '/' : pathname + search + hash)) {
      setOpen(true)
      setError(GOOGLE_FAILED)
    }
  }

  function checkAgain() {
    setProof(null)
    setCheckFailed(false)
    setChecks((n) => n + 1)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '')
    const email = text('email').trim()
    if (siteKey && !proof) {
      if (checkFailed) checkAgain()
      return setError(checkFailed
        ? 'The check that you are not a robot did not load. If something on this device blocks parts of pages, turn it off for this one. Then try again.'
        : 'Still checking that you are not a robot. Try again in a moment.')
    }
    const checked = proof ? { captchaToken: proof } : {}
    setBusy(true)
    setError(null)
    // Left behind by someone who came back from Google by themselves.
    forgetReturn()
    const { error } = mode === 'create'
      ? await supabase.auth.signUp({ email, password: text('password'), options: { ...checked, data: { display_name: text('name').trim() } } })
      : mode === 'forgot'
        ? await supabase.auth.resetPasswordForEmail(email, { ...checked, redirectTo: `${window.location.origin}/new-password` })
        : await supabase.auth.signInWithPassword({ email, password: text('password'), options: checked })
    setBusy(false)
    // Each proof works once.
    if (siteKey) checkAgain()
    if (error) setError(authMessage(error, mode === 'forgot' ? 'The email was not sent. Check your connection, then try again.' : undefined))
    else if (mode === 'forgot') setSentTo(email)
  }

  return (
    <main className="auth">
      <NightMap />
      <div className="auth-intro">
        <h1>{invited ? 'You are invited to a trip' : 'See the whole trip before you go'}</h1>
        <p>{invited ? 'Create an account or sign in to see it and join.' : 'Every day as a line on the map, planned together.'}</p>
        <Link to="/example" className={`button ${open ? 'quiet' : 'primary'}`}>Look at an example trip</Link>
        <p className="auth-badge">
          <a href="https://www.indieappcircle.com/apps/j57df36zbdajn0m1tm2128gs618mzwzn?utm_source=badge&utm_content=proof&ref=THQOwe" target="_blank" rel="noopener">
            <img src="https://www.indieappcircle.com/badge/j57df36zbdajn0m1tm2128gs618mzwzn.svg?theme=dark&variant=proof" alt="Tested by real indie developers on IndieAppCircle" width="240" height="54" />
          </a>
        </p>
        {!open && (
          <div className="auth-choice">
            {hasGoogle() && <GoogleButton onPress={() => void google()} />}
            <button type="button" className="button quiet" onClick={() => start('create')}>Create an account</button>
            <button type="button" className="button quiet" onClick={() => start('sign-in')}>Sign in</button>
          </div>
        )}
        {!invited && (
          <>
            <p className="auth-price">Free to use. No card needed.</p>
            <ul className="auth-uses">
              <li>See each day on a map, with the travel time between stops</li>
              <li>Keep tickets, stays, budget and packing list in one place</li>
              <li>Share the trip, and plan it with the people coming along</li>
            </ul>
          </>
        )}
      </div>
      <form className={`sheet fields ${open ? '' : 'is-waiting'}`} aria-labelledby="auth-title" onSubmit={submit} onFocus={() => setOpen(true)}>
        {accountDeleted && <p className="form-note" role="status">Your account is deleted.</p>}
        <h2 id="auth-title" ref={title} tabIndex={-1}>{TITLES[mode]}</h2>
        {mode === 'forgot' && !sendsEmails && (
          <p className="form-note">This app cannot send emails yet. {hasGoogle() ? 'If your email is a Google account, continue with Google and you are in. Otherwise ask' : 'Ask'} the person who told you about it, and they can send you a link to choose a new password.</p>
        )}
        {mode === 'forgot' && sendsEmails && !sentTo && (
          <p className="form-note">
            {linkFailed && 'That link has expired or was already used. '}
            Write the email of your account, and you get a link to choose a new password.
          </p>
        )}
        {hasGoogle() && !sentTo && <GoogleButton onPress={() => void google()} />}
        {hasGoogle() && mode !== 'forgot' && <p className="auth-or">or with your email</p>}
        {mode === 'create' && (
          <label>
            Your name
            <input name="name" autoComplete="name" required maxLength={60} pattern=".*\S.*" />
          </label>
        )}
        {/* Kept while switching, so an email is typed only once. */}
        <label hidden={sentTo !== null || (mode === 'forgot' && !sendsEmails)}>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        {mode !== 'forgot' && (
          <label>
            Password
            <input
              key={mode}
              name="password"
              type="password"
              autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
              required
              minLength={mode === 'create' ? 8 : undefined}
              aria-describedby={mode === 'create' ? 'password-hint' : undefined}
            />
          </label>
        )}
        {mode === 'create' && <small id="password-hint">At least 8 characters.{!sendsEmails && ' Keep it somewhere safe, because the app cannot email you a new one yet.'}</small>}
        {mode === 'sign-in' && <button type="button" className="link forgot" onClick={() => show('forgot')}>Forgot your password?</button>}
        <div role="status">
          {sentTo && (
            <p>If {sentTo} has an account, a link is on its way. It works once, for one hour. If you do not see it, look in your spam folder.</p>
          )}
        </div>
        {mode === 'create' && <small>Creating an account means your trips are kept online. <Link to="/privacy">What happens to your data</Link></small>}
        {siteKey && !sentTo && <RobotCheck key={checks} siteKey={siteKey} onProof={setProof} onFail={() => setCheckFailed(true)} />}
        {error && <p className="form-error" role="alert">{error}</p>}
        {!sentTo && (mode !== 'forgot' || sendsEmails) && <button className={`button ${open ? 'primary' : 'quiet'}`} disabled={busy}>{ACTIONS[mode]}</button>}
        {sentTo && <button type="button" className="button quiet" onClick={() => setSentTo(null)}>Send it again</button>}
        <button type="button" className="button quiet" onClick={() => show(mode === 'sign-in' ? 'create' : 'sign-in')}>
          {mode === 'sign-in' ? 'Create an account' : mode === 'create' ? 'I already have an account' : 'Back to sign in'}
        </button>
      </form>
    </main>
  )
}
