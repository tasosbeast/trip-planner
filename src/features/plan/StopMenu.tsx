import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

type Props = {
  label: string
  /** What the button shows. */
  sign?: ReactNode
  /** Otherwise it stays open, so a stop can move several places. */
  closes?: boolean
  className?: string
  children: ReactNode
}

/** Where something would be cut off on the left: the edge of the panel it scrolls in, or of the window. */
function leftEdge(element: HTMLElement): number {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowX !== 'visible') return Math.max(0, parent.getBoundingClientRect().left)
  }
  return 0
}

/** The less common things to do with a stop, a day or the trip. */
export function StopMenu({ label, sign = 'More', closes = false, className = '', children }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const area = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)

  // It opens towards the left. A button near the left edge has no room there.
  useLayoutEffect(() => {
    const menu = list.current
    if (open && menu && menu.getBoundingClientRect().left < leftEdge(menu)) menu.classList.add('is-rightward')
  }, [open])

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
    <div ref={area} className={`stop-menu ${className}`}>
      <button ref={button} type="button" aria-label={label} title={typeof sign === 'string' ? undefined : label} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        {sign}
      </button>
      {open && <div ref={list} id={id} role="group" aria-label={label} className="stop-menu-list" onClick={closes ? () => { button.current?.focus(); setOpen(false) } : undefined}>{children}</div>}
    </div>
  )
}
