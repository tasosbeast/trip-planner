import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

/** The less common things to do with a stop. It stays open, so a stop can move several places. */
export function StopMenu({ title, children }: { title: string; children: ReactNode }) {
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
      <button ref={button} type="button" aria-label={`More for ${title}`} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        More
      </button>
      {open && <div ref={list} id={id} role="group" aria-label={`More for ${title}`} className="stop-menu-list">{children}</div>}
    </div>
  )
}
