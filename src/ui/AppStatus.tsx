import { useRegisterSW } from 'virtual:pwa-register/react'
import { useOnline } from '../lib/offline'
import { Toast } from './Toast'

/** Says when you are offline, and when a newer version of the app is ready. */
export function AppStatus() {
  const online = useOnline()
  const { needRefresh: [ready, setReady], updateServiceWorker } = useRegisterSW()
  return (
    <>
      <div role="status">{!online && <p className="offline-bar">Offline. You can read, but not edit.</p>}</div>
      {ready && (
        <Toast seconds={60} onClose={() => setReady(false)}>
          A new version is ready
          <button type="button" className="link" onClick={() => void updateServiceWorker(true)}>Reload</button>
        </Toast>
      )}
    </>
  )
}
