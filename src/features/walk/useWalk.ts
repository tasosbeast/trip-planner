import { useEffect, useState } from 'react'
import type { Coords } from '../../lib/types'
import { NOT_STARTED, startWalk, type Walk } from './startWalk'

/** The walk to a place, for as long as the screen is open. `again` starts it over. */
export function useWalk({ lat, lng }: Coords): Walk & { again: () => void } {
  const [walk, setWalk] = useState(NOT_STARTED)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => startWalk({ lat, lng }, setWalk), [lat, lng, attempt])
  return { ...walk, again: () => { setWalk(NOT_STARTED); setAttempt((n) => n + 1) } }
}

/** Keeps the screen from going dark, where the browser can. */
export function useScreenOn(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let isOver = false
    const hold = async () => {
      if (document.hidden) return
      try {
        const held = await navigator.wakeLock.request('screen')
        if (isOver) void held.release()
        else lock = held
      } catch {
        // Refused, such as with a low battery. The walk goes on.
      }
    }
    void hold()
    // The browser lets go whenever you look at something else.
    const again = () => void hold()
    document.addEventListener('visibilitychange', again)
    return () => {
      isOver = true
      document.removeEventListener('visibilitychange', again)
      void lock?.release()
    }
  }, [on])
}
