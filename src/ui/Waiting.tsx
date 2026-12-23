import { useIsRestoring } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useOnline } from '../lib/offline'

/** Shown while something loads, or instead of it when it cannot load without a connection. */
export function Waiting({ children }: { children: ReactNode }) {
  const online = useOnline()
  const restoring = useIsRestoring()
  if (online || restoring) return <p className="page-message" role="status">{children}</p>
  return (
    <p className="page-message" role="status">
      This is not saved on this device yet. Open it once with a connection, and you can read it offline after that. <Link to="/">Go to your trips</Link>
    </p>
  )
}
