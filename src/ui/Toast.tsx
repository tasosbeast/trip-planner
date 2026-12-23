import { useEffect, useRef, type ReactNode } from 'react'

type Props = { onClose: () => void; seconds?: number; children: ReactNode }

/** Closes by itself. */
export function Toast({ onClose, seconds = 8, children }: Props) {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    const timer = setTimeout(() => close.current(), seconds * 1000)
    return () => clearTimeout(timer)
  }, [seconds])
  return <div className="toast" role="status">{children}</div>
}
