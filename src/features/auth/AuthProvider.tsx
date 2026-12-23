import type { User } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { UserContext } from './session'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const lastId = useRef<string | null>(null)

  useEffect(() => {
    // Emits the saved session first, then every sign-in and sign-out.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ?? null
      // Nobody may see trips cached for the previous person on this device.
      if (lastId.current && lastId.current !== next?.id) queryClient.clear()
      lastId.current = next?.id ?? null
      setUser(next)
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  return <UserContext value={user}>{children}</UserContext>
}
