import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { dayColor } from '../../lib/dayColors'
import { formatDay } from '../../lib/dates'
import { goToDay } from './goToDay'

type Props = { dates: string[]; panel: RefObject<HTMLElement | null> }

/** All the days in one row, to get to any of them without scrolling past the others. */
export function DayStrip({ dates, panel }: Props) {
  const [current, setCurrent] = useState(0)
  const strip = useRef<HTMLElement>(null)
  /** The last days may not reach the top, so where a jump ended says which day it was for. */
  const jumped = useRef<{ top: number; index: number } | null>(null)

  useEffect(() => {
    const area = panel.current
    if (!area) return
    let frame = 0
    const look = () => {
      frame = 0
      if (jumped.current?.top === area.scrollTop) return setCurrent(jumped.current.index)
      jumped.current = null
      const line = (strip.current?.getBoundingClientRect().bottom ?? 0) + 48
      const passed = [...area.querySelectorAll('.day')].filter((d) => d.getBoundingClientRect().top <= line)
      setCurrent(Math.max(passed.length - 1, 0))
    }
    const onScroll = () => { frame ||= requestAnimationFrame(look) }
    area.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      area.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [panel])

  // Only the row itself moves here. scrollIntoView would also move the plan.
  useEffect(() => {
    const row = strip.current
    const chip = row?.children[current]
    if (!row || !(chip instanceof HTMLElement)) return
    row.scrollLeft = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2
  }, [current, dates.length])

  function jump(index: number) {
    if (!panel.current) return
    goToDay(panel.current, index)
    jumped.current = { top: panel.current.scrollTop, index }
    setCurrent(index)
  }

  return (
    <nav ref={strip} className="day-strip" aria-label="Days">
      {dates.map((date, index) => (
        <button
          key={date}
          type="button"
          style={{ '--day': dayColor(index) } as CSSProperties}
          aria-label={formatDay(date, { weekday: 'short', day: 'numeric', month: 'long' }).replace(',', '')}
          aria-current={index === current ? 'true' : undefined}
          onClick={() => jump(index)}
        >
          <small>{formatDay(date, { weekday: 'short' })}</small>{' '}
          {formatDay(date, { day: 'numeric' })}
        </button>
      ))}
      <button type="button" aria-current={current >= dates.length ? 'true' : undefined} onClick={() => jump(dates.length)}>Ideas</button>
    </nav>
  )
}
