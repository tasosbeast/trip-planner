import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { addDays, formatDay } from '../../lib/dates'
import type { TripSummary } from '../../lib/types'
import type { Holiday } from '../../services/holidays'
import { isWeekend, monthCells, type Leave } from './yearOps'

type Props = {
  year: number
  today: string
  trips: (TripSummary & { color: string })[]
  holidays: Map<string, Holiday>
  leave: Leave
  /** Missing while days can only be read. */
  onToggle?: ((date: string) => void) | undefined
}

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

export function YearCalendar({ year, today, trips, holidays, leave, onToggle }: Props) {
  const root = useRef<HTMLDivElement>(null)
  // One tab stop for the whole year. The arrow keys move between days.
  const [active, setActive] = useState(today.startsWith(`${year}-`) ? today : `${year}-01-01`)

  function move(event: KeyboardEvent) {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const next = addDays(active, step)
    if (!next.startsWith(`${year}-`)) return
    setActive(next)
    root.current?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)?.focus()
  }

  return (
    <div className="months" ref={root} onKeyDown={move}>
      {Array.from({ length: 12 }, (_, month) => {
        const name = formatDay(`${year}-${String(month + 1).padStart(2, '0')}-01`, { month: 'long' })
        return (
          <section key={name} className="month" aria-label={`${name} ${year}`}>
            <h2>{name}</h2>
            <div className="month-grid">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="weekday" aria-hidden="true">{d}</span>)}
              {monthCells(year, month).map((date, i) => {
                if (!date) return <span key={`before-${i}`} />
                const holiday = holidays.get(date)
                const here = trips.filter((t) => t.startDate <= date && t.endDate >= date)
                const portion = leave[date]
                const label = [
                  formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' }),
                  ...here.map((t) => t.name),
                  holiday && `${holiday.name}${holiday.everywhere ? '' : ', in some regions'}`,
                  portion === 'full' ? 'leave' : portion === 'half' ? 'half a day of leave' : null,
                ].filter(Boolean).join(', ')
                return (
                  <button
                    key={date}
                    type="button"
                    data-date={date}
                    className={[
                      'year-day', isWeekend(date) && 'is-weekend', holiday && (holiday.everywhere ? 'is-holiday' : 'is-regional'),
                      portion && `is-${portion}`, date === today && 'is-today',
                    ].filter(Boolean).join(' ')}
                    title={label}
                    aria-label={label}
                    aria-pressed={portion !== undefined}
                    aria-disabled={!onToggle}
                    tabIndex={date === active ? 0 : -1}
                    onFocus={() => setActive(date)}
                    onClick={() => onToggle?.(date)}
                  >
                    <span className="year-number">{Number(date.slice(8))}</span>
                    <span className="year-trips" aria-hidden="true">
                      {here.slice(0, 3).map((t) => (
                        <span
                          key={t.id}
                          className={[t.startDate === date && 'starts', t.endDate === date && 'ends'].filter(Boolean).join(' ')}
                          style={{ '--day': t.color } as CSSProperties}
                        />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
