import { useEffect, useRef, type ReactNode } from 'react'

/** Closes by itself after 8 seconds. */
export function Toast({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    const timer = setTimeout(() => close.current(), 8000)
    return () => clearTimeout(timer)
  }, [])
  return <div className="toast" role="status">{children}</div>
}
