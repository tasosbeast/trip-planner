import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'

const KEY = 'walkthrough'

/** Kept on the device. Where nothing can be kept, it is not shown by itself, so it never comes back every time. */
export function isNewHere() {
  try {
    return localStorage.getItem(KEY) === null
  } catch {
    return false
  }
}
function remember() {
  try {
    localStorage.setItem(KEY, 'seen')
  } catch { /* It stays under "More". */ }
}

type Step = { title: string; text: string; /** What it is about: the first one on the screen. */ at: string[] }

const steps = (hasStops: boolean, isTouch: boolean): Step[] => [
  { title: 'Add your places', text: 'Search by name, or paste a link from Google Maps. As you type, choose a day under “Add to”, or keep the place in Ideas. Stays and tickets are behind the plus.', at: ['.add-place'] },
  { title: 'Every day has its own line', text: `Stops go in the order you visit them. ${isTouch ? 'Hold a stop and drag it' : 'Drag a stop'} to change the order or the day.`, at: ['.day'] },
  { title: 'Let the app order your days', text: `“Plan my days” groups places that are close together. You see the new plan before it changes anything.${hasStops ? '' : ' It appears under the search when you add your first stop.'}`, at: ['.plan-tools button', '.add-place'] },
  { title: 'See it on the map', text: 'Its numbers and colours are those of the list. Choose a stop to see the way to it.', at: ['.bar-map', '.trip-map'] },
]

type Box = { top: number; left: number; width: number; height: number }
const GAP = 14
const EDGE = 12

function boxOf(at: string[], cardHeight: number): Box | null {
  const target = at.map((selector) => document.querySelector(selector)).find((e) => e && e.getClientRects().length > 0)
  if (!target) return null
  // Without room for the words above or below it, it goes to the top and is cut where they start.
  const isLong = target.closest('.plan-panel') !== null && (innerHeight - target.clientHeight) / 2 < cardHeight + GAP + 2 * EDGE
  target.scrollIntoView?.({ block: isLong ? 'start' : 'center' })
  const { top, right, bottom, left } = target.getBoundingClientRect()
  // The map lies behind the plan.
  const from = target.matches('.trip-map') ? document.querySelector('.plan-panel')?.getBoundingClientRect().right ?? 0 : 0
  const [x, y] = [Math.max(left - 8, from + EDGE, EDGE / 2), Math.max(top - 8, EDGE / 2)]
  const lowest = target.matches('.trip-map') ? innerHeight - EDGE : innerHeight - EDGE - (isLong ? cardHeight + GAP : 0)
  return { left: x, top: y, width: Math.min(right + 8, innerWidth - EDGE / 2) - x, height: Math.min(bottom + 8, lowest) - y }
}

/** Beside what it is about, or else below or above it, or in the middle of it. */
function cardPlace(box: Box | null, card: { width: number; height: number }): CSSProperties {
  const middle = { left: (innerWidth - card.width) / 2, top: (innerHeight - card.height) / 2 }
  if (!box) return middle
  const keep = (value: number, size: number, room: number) => Math.max(EDGE, Math.min(value, room - size - EDGE))
  // Next to the whole plan, so it covers nothing in it.
  const panel = document.querySelector('.plan-panel')?.getBoundingClientRect().right ?? 0
  const beside = Math.max(box.left + box.width, box.left < panel ? panel : 0) + GAP
  if (beside + card.width + EDGE <= innerWidth) return { left: beside, top: keep(box.top, card.height, innerHeight) }
  const left = keep(box.left + (box.width - card.width) / 2, card.width, innerWidth)
  const below = box.top + box.height + GAP
  if (below + card.height + EDGE <= innerHeight) return { left, top: below }
  if (box.top - GAP - card.height >= EDGE) return { left, top: box.top - GAP - card.height }
  return { left, top: keep(box.top + (box.height - card.height) / 2, card.height, innerHeight) }
}

/** Shows a new person around the plan, one part of the screen at a time. */
export function Walkthrough({ hasStops, onClose }: { hasStops: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [place, setPlace] = useState<{ box: Box | null; card: CSSProperties } | null>(null)
  const [all] = useState(() => steps(hasStops, matchMedia('(pointer: coarse)').matches))
  const step = all[index]
  const isLast = index === all.length - 1

  // Before anything is measured, since a closed dialog has no size.
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    remember()
    return () => element?.close()
  }, [])

  const measure = useCallback(() => {
    if (!step || !card.current?.offsetWidth) return
    const box = boxOf(step.at, card.current.offsetHeight)
    setPlace({ box, card: cardPlace(box, { width: card.current.offsetWidth, height: card.current.offsetHeight }) })
  }, [step])
  useLayoutEffect(() => {
    measure()
    // The card also changes size on its own, when its letters load or the phone turns.
    const sizes = new ResizeObserver(measure)
    if (card.current) sizes.observe(card.current)
    window.addEventListener('resize', measure)
    return () => {
      sizes.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [measure])

  function close() {
    document.querySelector('.plan-panel')?.scrollTo?.({ top: 0 })
    document.documentElement.scrollTop = 0
    onClose()
  }

  if (!step) return null
  return (
    <dialog ref={dialog} className="walkthrough" aria-label="A look around" onCancel={(e) => { e.preventDefault(); close() }}>
      {place?.box ? <div className="walkthrough-light" style={place.box} /> : <div className="walkthrough-dark" />}
      <div ref={card} className="walkthrough-card" style={{ ...place?.card, visibility: place ? undefined : 'hidden' }}>
        <div aria-live="polite">
          <h2>{step.title}</h2>
          <p>{step.text}</p>
        </div>
        <div className="walkthrough-actions">
          <span>{index + 1} of {all.length}</span>
          {!isLast && <button type="button" className="link" onClick={close}>Skip</button>}
          {index > 0 && <button type="button" className="button quiet" onClick={() => setIndex(index - 1)}>Back</button>}
          <button type="button" className="button primary" autoFocus onClick={() => (isLast ? close() : setIndex(index + 1))}>{isLast ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </dialog>
  )
}
