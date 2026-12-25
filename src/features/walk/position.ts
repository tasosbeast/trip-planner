import type { Coords } from '../../lib/types'

/** Your position, how many metres it may be wrong by, and when it was known. */
export type Fix = { coords: Coords; accuracy: number; at: number }

/** Tells where you are until it is stopped. False when this browser cannot. */
export function watchPosition(signal: AbortSignal, onFix: (fix: Fix) => void, onProblem: (problem: 'blocked' | 'lost') => void): boolean {
  if (!('geolocation' in navigator)) return false
  let watch: number | null = null
  const clear = () => { if (watch !== null) navigator.geolocation.clearWatch(watch) }
  const look = () => {
    clear()
    watch = navigator.geolocation.watchPosition(
      ({ coords: { latitude: lat, longitude: lng, accuracy } }) => { if (!signal.aborted) onFix({ coords: { lat, lng }, accuracy, at: Date.now() }) },
      (error) => { if (!signal.aborted) onProblem(error.code === error.PERMISSION_DENIED ? 'blocked' : 'lost') },
      { enableHighAccuracy: true, maximumAge: 2_000, timeout: 30_000 },
    )
  }
  look()
  // Some phones stop telling the position for good once the screen was off.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look() }, { signal })
  signal.addEventListener('abort', clear)
  return true
}
