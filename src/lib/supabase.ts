import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) throw new Error('Copy .env.example to .env.local and fill in the Supabase values.')

/** Where the sign-in is kept on this device. This is the library's own default name. */
export const sessionKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`

export const supabase = createClient<Database>(url, key, { auth: { storageKey: sessionKey } })
