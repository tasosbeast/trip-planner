import { supabase } from '../../lib/supabase'

/** Google's page takes over this tab, so where you were waits here until you are back. */
const KEY = 'back-from-google'
const LONGEST = 15 * 60_000

export const hasGoogle = () => import.meta.env.VITE_GOOGLE_SIGN_IN === 'yes'

/** Goes to Google, and afterwards back to `to`, such as an invitation. */
export async function continueWithGoogle(to: string) {
  sessionStorage.setItem(KEY, JSON.stringify({ to, at: Date.now() }))
  // Always the same address to come back to. An invitation's secret part would be lost on the way.
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: 'select_account' } },
  })
  if (error) forgetReturn()
  return error
}

export const forgetReturn = () => sessionStorage.removeItem(KEY)

/** Where to go on after Google. It works once. */
export function takeReturn(): string | null {
  try {
    const { to, at } = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as { to?: unknown; at?: unknown }
    forgetReturn()
    // Only a page of this app.
    return typeof to === 'string' && /^\/(?!\/)/.test(to) && typeof at === 'number' && Date.now() - at < LONGEST ? to : null
  } catch {
    return null
  }
}
