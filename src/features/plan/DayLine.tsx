import { useEffect, useId, useRef, type CSSProperties } from 'react'
import { formatKm, gapHeight, legs } from '../../lib/geo'
import { formatMoney } from '../../lib/money'
import type { PlanItem } from '../../lib/types'
import { TRAVEL_LABELS, TravelIcon } from './travel'

type Props = {
  title: string
  items: PlanItem[]
  currency: string
  /** Leave out for Ideas, which are not joined by a line. */
  color?: string
  focused?: boolean
  onFocus?: () => void
  selectedId: string | null
  onSelect: (id: string) => void
}

export function DayLine({ title, items, currency, color, focused, onFocus, selectedId, onSelect }: Props) {
  const headingId = useId()
  const distances = legs(items)
  const totalKm = distances.reduce<number>((sum, km) => sum + (km ?? 0), 0)
  const cost = items.reduce((sum, i) => sum + (i.plannedCost ?? 0), 0)

  return (
    <section
      className={`day${color ? '' : ' ideas'}${focused ? ' is-focused' : ''}`}
      style={color ? ({ '--day': color } as CSSProperties) : undefined}
      aria-labelledby={headingId}
    >
      <div className="day-heading">
        <h2 id={headingId}>
          {onFocus ? (
            <button type="button" aria-pressed={focused} onClick={onFocus}>{title}</button>
          ) : (
            title
          )}
        </h2>
        {color && totalKm > 0 && <span title="Straight-line distance">{formatKm(totalKm)}</span>}
        {color && cost > 0 && <span className="cost">{formatMoney(cost, currency)}</span>}
      </div>

      {items.length === 0 ? (
        <p className="empty">Nothing planned yet</p>
      ) : (
        <ol className="stops">
          {items.map((item, index) => {
            const km = distances[index] ?? null
            return (
              <li key={item.id}>
                {color && index > 0 && (
                  <div className={item.travelMode === 'walk' ? 'leg is-walk' : 'leg'} style={{ height: gapHeight(km) }}>
                    {item.travelMode && (
                      <>
                        <span className="leg-icon"><TravelIcon mode={item.travelMode} /></span>
                        <span className="leg-mode">{TRAVEL_LABELS[item.travelMode]}</span>
                      </>
                    )}
                    {km !== null && <span className="leg-km">{formatKm(km)}</span>}
                  </div>
                )}
                <Stop
                  item={item}
                  leavesOnFoot={items[index + 1]?.travelMode === 'walk'}
                  number={color ? index + 1 : null}
                  selected={item.id === selectedId}
                  onSelect={onSelect}
                />
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

type StopProps = {
  item: PlanItem
  leavesOnFoot: boolean
  number: number | null
  selected: boolean
  onSelect: (id: string) => void
}

function Stop({ item, leavesOnFoot, number, selected, onSelect }: StopProps) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])

  return (
    <button ref={ref} type="button" className={leavesOnFoot ? 'stop leaves-on-foot' : 'stop'} aria-pressed={selected} onClick={() => onSelect(item.id)}>
      <span className="station" aria-hidden="true">{number}</span>
      <span className="stop-text">
        <span className="stop-title">{item.title}</span>
        {item.notes && <span className="stop-notes">{item.notes}</span>}
      </span>
      {item.time && <time>{item.time}</time>}
    </button>
  )
}
