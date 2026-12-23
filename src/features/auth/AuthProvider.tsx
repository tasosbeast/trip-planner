import type { User } from '@supabase/supabase-js'
import { useIsRestoring, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { allowMaps, forgetEverything } from '../../lib/offline'
import { sessionKey, supabase } from '../../lib/supabase'
import { UserContext } from './session'

/** Who is signed in on this device, read without asking the server. */
function savedUser(): User | null {
  try {
    const saved = JSON.parse(localStorage.getItem(sessionKey) ?? 'null') as { user?: User } | null
    return typeof saved?.user?.id === 'string' ? saved.user : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const restoring = useIsRestoring()
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const lastId = useRef<string | null>(null)
  const unconfirmed = useRef(false)

  useEffect(() => {
    // Trips kept on the device come first, so that signing out also removes those.
    if (restoring) return
    const saved = savedUser()
    if (saved) {
      // Renewing an old sign-in can take half a minute without a connection.
      lastId.current = saved.id
      allowMaps()
      setUser(saved)
    }
    // Emits the saved session first, then every sign-in and sign-out.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Without a connection an old sign-in cannot be renewed, but you are still signed in.
      const kept = !session && event === 'INITIAL_SESSION' ? savedUser() : null
      const next = session?.user ?? kept
      // Nobody may see trips kept for the previous person on this device.
      if (lastId.current !== (next?.id ?? null) || !next) forgetEverything(queryClient)
      else if (session && unconfirmed.current) void queryClient.invalidateQueries()
      if (next) allowMaps()
      unconfirmed.current = kept !== null
      lastId.current = next?.id ?? null
      setUser(next)
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient, restoring])

  return <UserContext value={user}>{children}</UserContext>
}
