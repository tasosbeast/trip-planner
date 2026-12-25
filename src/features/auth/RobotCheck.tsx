import { useEffect, useRef } from 'react'

type Turnstile = {
  render: (at: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}
declare global {
  interface Window { turnstile?: Turnstile }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let loading: Promise<Turnstile> | null = null

/** Loaded only where someone signs in, and again after it failed. */
function load(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      loading = null
      script.remove()
      reject(new Error('The robot check did not load'))
    }
    script.src = SCRIPT
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail())
    script.onerror = fail
    document.head.append(script)
  })
  return loading
}

type Props = {
  siteKey: string
  /** What proves it to the server. It works once, so give this a new `key` to get another. null when it ran out. */
  onProof: (proof: string | null) => void
  onFail: () => void
}

/** Cloudflare's check that this is not a robot. Most people see nothing, some are asked to tick a box. */
export function RobotCheck({ siteKey, onProof, onFail }: Props) {
  const place = useRef<HTMLDivElement>(null)
  const tell = useRef({ onProof, onFail })
  useEffect(() => { tell.current = { onProof, onFail } })

  useEffect(() => {
    let id: string | null = null
    let gone = false
    load().then((turnstile) => {
      if (gone || !place.current) return
      id = turnstile.render(place.current, {
        sitekey: siteKey, theme: 'dark', size: place.current.clientWidth < 300 ? 'compact' : 'flexible', appearance: 'interaction-only',
        callback: (proof: string) => tell.current.onProof(proof),
        'expired-callback': () => tell.current.onProof(null),
        'error-callback': () => { tell.current.onFail(); return true },
      })
    }).catch(() => { if (!gone) tell.current.onFail() })
    return () => {
      gone = true
      if (id !== null) window.turnstile?.remove(id)
    }
  }, [siteKey])

  return <div ref={place} className="robot-check" />
}
