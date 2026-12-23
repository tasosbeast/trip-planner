import type { User } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

/** undefined while the saved session is being read. */
export const UserContext = createContext<User | null | undefined>(undefined)

export function useUser(): User {
  const user = useContext(UserContext)
  if (!user) throw new Error('useUser needs a signed-in screen')
  return user
}
