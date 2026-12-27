import { useRegisterSW } from 'virtual:pwa-register/react'
import { useLocation } from 'react-router'
import { useOnline } from '../lib/offline'
import { Toast } from './Toast'

/** Says when you are offline, and when a newer version of the app is ready. */
export function AppStatus() {
  const online = useOnline()
  // The example is only in this browser tab, so it needs no connection.
  const canChange = useLocation().pathname === '/example'
  const { needRefresh: [ready, setReady], updateServiceWorker } = useRegisterSW()
  return (
    <>
      <div role="status">{!online && <p className="offline-bar">{canChange ? 'Offline. Your changes here still work.' : 'Offline. You can read, but not edit.'}</p>}</div>
      {ready && (
        <Toast seconds={60} onClose={() => setReady(false)}>
          A new version is ready
          <button type="button" className="link" onClick={() => void updateServiceWorker(true)}>Reload</button>
        </Toast>
      )}
    </>
  )
}
