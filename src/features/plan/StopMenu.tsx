import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

type Props = {
  label: string
  /** What the button shows. */
  sign?: ReactNode
  /** Otherwise it stays open, so a stop can move several places. */
  closes?: boolean
  children: ReactNode
}

/** The less common things to do with a stop or a day. */
export function StopMenu({ label, sign = 'More', closes = false, children }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const area = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    list.current?.scrollIntoView?.({ block: 'nearest' })
    const onPress = (event: PointerEvent) => {
      if (!area.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', onPress)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPress)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={area} className="stop-menu">
      <button ref={button} type="button" aria-label={label} title={sign === 'More' ? undefined : label} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        {sign}
      </button>
      {open && <div ref={list} id={id} role="group" aria-label={label} className="stop-menu-list" onClick={closes ? () => setOpen(false) : undefined}>{children}</div>}
    </div>
  )
}
