import { useEffect, useRef, type ReactNode } from 'react'

type Props = { label: string; onClose: () => void; children: ReactNode }

/** Native modal dialog: traps focus, closes on Escape and returns focus afterwards. */
export function Dialog({ label, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onCancel={(e) => { e.preventDefault(); onClose() }}>
      {children}
    </dialog>
  )
}
