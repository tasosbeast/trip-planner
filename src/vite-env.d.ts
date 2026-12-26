/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
  readonly VITE_PASSWORD_EMAILS?: string
  readonly VITE_TURNSTILE_SITE_KEY?: string
  readonly VITE_GOOGLE_SIGN_IN?: string
  readonly VITE_CONTACT_EMAIL?: string
}
