import { useDraggable, useDroppable } from '@dnd-kit/core'
import { Fragment, useEffect, useId, useRef, type CSSProperties, type RefObject } from 'react'
import { DayBookings } from '../bookings/BookingList'
import type { DayBooking } from '../bookings/bookingOps'
import { formatKm, gapHeight, legs } from '../../lib/geo'
import { formatMoney } from '../../lib/money'
import { formatMinutes, travelMinutes } from '../../lib/travelTime'
import type { Coords, PlanItem, Meal, TravelMode } from '../../lib/types'
import type { PlanEditor } from './editor'
import { MealPrompt } from './MealPrompt'
import type { MissingMeal } from './meals'
import { directionsUrl, TRAVEL_LABELS, TravelIcon } from './travel'

export type DropSpot = { day: number | null; beforeId: string | null }

/** What a day or a stop tells the drag handling about itself. */
export type DropData = {
  day: number | null
  stop?: { id: string; nextId: string | null; button: RefObject<HTMLButtonElement | null> }
}

export type Editing = {
  editor: PlanEditor
  /** Labels by day index. */
  days: string[]
  drop: DropSpot | null
  /** Stop to focus after a menu moved it to another day. */
  focusId: string | null
  onEdit: (id: string) => void
  onRemove: (id: string) => void
  onAddTo: (day: number | null) => void
  onMoveTo: (id: string, day: number | null) => void
  onFindMeal: (day: number, missing: MissingMeal) => void
  onSkipMeal: (day: number, meal: Meal) => void
}

type Props = {
  /** null is Ideas, which are not joined by a line. */
  day: number | null
  title: string
  items: PlanItem[]
  /** Stays and tickets on this date. */
  bookings?: DayBooking[]
  /** Meals with no place yet. */
  meals?: MissingMeal[]
  onOpenBooking?: (id: string) => void
  currency: string
  color?: string
  focused?: boolean
  onFocus?: () => void
  selectedId: string | null
  onSelect: (id: string) => void
  editing?: Editing | undefined
}

export function DayLine({ day, title, items, bookings = [], meals = [], onOpenBooking = () => {}, currency, color, focused, onFocus, selectedId, onSelect, editing }: Props) {
  const headingId = useId()
  const { setNodeRef } = useDroppable({ id: `day:${day ?? 'ideas'}`, data: { day } satisfies DropData, disabled: !editing })
  const distances = legs(items)
  const totalKm = distances.reduce<number>((sum, km) => sum + (km ?? 0), 0)
  const times = items.flatMap((item, i) => {
    const km = distances[i]
    return km == null ? [] : [item.travelMode && travelMinutes(km, item.travelMode)]
  })
  // A total that skipped a leg would look shorter than the day really is.
  const travel = times.every((t) => t !== null) ? times.reduce<number>((sum, t) => sum + (t ?? 0), 0) : 0
  const cost = items.reduce((sum, i) => sum + (i.plannedCost ?? 0), 0)
  const prompts = (beforeId: string | null) =>
    editing && day !== null
      ? meals.filter((m) => m.beforeId === beforeId).map((missing) => (
          <MealPrompt
            key={missing.meal}
            meal={missing.meal}
            dayTitle={title}
            onFind={() => editing.onFindMeal(day, missing)}
            onSkip={() => editing.onSkipMeal(day, missing.meal)}
          />
        ))
      : []
  const drop = editing?.drop?.day === day ? editing.drop : null

  return (
    <section
      ref={setNodeRef}
      className={`day${color ? '' : ' ideas'}${focused ? ' is-focused' : ''}${drop && !drop.beforeId ? ' drop-end' : ''}`}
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
      {color && travel > 0 && <p className="day-travel">About {formatMinutes(travel)} of travel</p>}
      <DayBookings entries={bookings} onOpen={onOpenBooking} />

      {items.length > 0 && (
        <ol className="stops">
          {items.map((item, index) => (
            <Fragment key={item.id}>
            {prompts(item.id).map((prompt) => (
              <li key={prompt.key} className={`meal-gap${index > 0 ? (item.travelMode === 'walk' ? ' on-line is-walk' : ' on-line') : ''}`}>{prompt}</li>
            ))}
            <Stop
              item={item}
              index={index}
              km={distances[index] ?? null}
              onLine={!!color}
              previous={items.slice(0, index).findLast((i) => i.coords)?.coords ?? null}
              next={items[index + 1] ?? null}
              afterNextId={items[index + 2]?.id ?? null}
              previousId={items[index - 1]?.id ?? null}
              currency={currency}
              selected={item.id === selectedId}
              onSelect={onSelect}
              editing={editing}
              isDropSpot={drop?.beforeId === item.id}
            />
            </Fragment>
          ))}
        </ol>
      )}
      {items.length === 0 && (
        <p className="empty">{color ? 'Nothing planned yet' : 'Places you like but have not given a day'}</p>
      )}
      {items.length > 0 && prompts(null)}
      {editing && (
        <button type="button" className="add-stop" aria-label={`Add a stop to ${title}`} onClick={() => editing.onAddTo(day)}>
          Add a stop
        </button>
      )}
    </section>
  )
}

type StopProps = {
  item: PlanItem
  index: number
  km: number | null
  onLine: boolean
  previous: Coords | null
  previousId: string | null
  next: PlanItem | null
  afterNextId: string | null
  currency: string
  selected: boolean
  onSelect: (id: string) => void
  editing?: Editing | undefined
  isDropSpot: boolean
}

function Stop({ item, index, km, onLine, previous, previousId, next, afterNextId, currency, selected, onSelect, editing, isDropSpot }: StopProps) {
  const button = useRef<HTMLButtonElement>(null)
  const entry = useRef<HTMLLIElement>(null)
  const drag = useDraggable({ id: item.id, disabled: !editing })
  const { setNodeRef: setDropRef } = useDroppable({
    id: `stop:${item.id}`,
    data: { day: item.dayIndex, stop: { id: item.id, nextId: next?.id ?? null, button } } satisfies DropData,
    disabled: !editing,
  })
  const shouldFocus = editing?.focusId === item.id

  useEffect(() => {
    if (selected) entry.current?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])
  useEffect(() => {
    if (shouldFocus) button.current?.focus()
  }, [shouldFocus])

  return (
    <li
      ref={(node) => { entry.current = node; setDropRef(node) }}
      className={`${isDropSpot ? 'drop-before' : ''}${drag.isDragging ? ' is-dragging' : ''}`}
    >
      {onLine && index > 0 && (
        <div className={item.travelMode === 'walk' ? 'leg is-walk' : 'leg'} style={{ height: gapHeight(km) }}>
          {item.travelMode && <span className="leg-icon"><TravelIcon mode={item.travelMode} /></span>}
          {editing ? (
            <select
              className="leg-pick"
              aria-label={`How you get to ${item.title}`}
              value={item.travelMode ?? ''}
              onChange={(e) => editing.editor.update(item.id, { travelMode: (e.target.value || null) as TravelMode | null })}
            >
              <option value="">Choose transport</option>
              {Object.entries(TRAVEL_LABELS).map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}
            </select>
          ) : (
            item.travelMode && <span className="leg-mode">{TRAVEL_LABELS[item.travelMode]}</span>
          )}
          {km !== null && item.travelMode && (
            <span className="leg-time" title="Estimated from the distance, including usual waiting time">
              about {formatMinutes(travelMinutes(km, item.travelMode))}
            </span>
          )}
          {km !== null && <span className="leg-km">{formatKm(km)}</span>}
        </div>
      )}
      <button
        ref={(node) => { button.current = node; drag.setNodeRef(node) }}
        {...drag.listeners}
        type="button"
        className={`stop${next?.travelMode === 'walk' ? ' leaves-on-foot' : ''}${editing ? ' is-draggable' : ''}`}
        aria-pressed={selected}
        onClick={() => onSelect(item.id)}
      >
        <span className="station" aria-hidden="true">{onLine ? index + 1 : null}</span>
        <span className="stop-text">
          <span className="stop-title">{item.title}</span>
          {item.notes && <span className="stop-notes">{item.notes}</span>}
        </span>
        {item.time && <time>{item.time}</time>}
      </button>

      {selected && (
        <div className={`stop-details${onLine && next ? ' on-line' : ''}${next?.travelMode === 'walk' ? ' leaves-on-foot' : ''}`}>
          {item.address && <p>{item.address}</p>}
          <p className="stop-facts">
            {item.visitMinutes !== null && <span>{item.visitMinutes} min</span>}
            {item.plannedCost !== null && <span>{formatMoney(item.plannedCost, currency)}</span>}
            {item.bookingRef && <span>Booking {item.bookingRef}</span>}
          </p>
          <div className="stop-actions">
            {item.link && <a href={item.link} target="_blank" rel="noreferrer">Website</a>}
            {item.coords && (
              <a href={directionsUrl(previous, item.coords, item.travelMode)} target="_blank" rel="noreferrer">Directions</a>
            )}
            {editing && (
              <>
                <button type="button" onClick={() => editing.onEdit(item.id)}>Edit</button>
                {previousId && (
                  <button type="button" onClick={() => editing.editor.move(item.id, item.dayIndex, previousId)}>Earlier</button>
                )}
                {next && (
                  <button type="button" onClick={() => editing.editor.move(item.id, item.dayIndex, afterNextId)}>Later</button>
                )}
                <select
                  aria-label={`Move ${item.title} to`}
                  value=""
                  onChange={(e) => editing.onMoveTo(item.id, e.target.value === 'ideas' ? null : Number(e.target.value))}
                >
                  <option value="" disabled>Move to</option>
                  {editing.days.map((label, i) => i !== item.dayIndex && <option key={label} value={i}>{label}</option>)}
                  {item.dayIndex !== null && <option value="ideas">Ideas</option>}
                </select>
                <button type="button" onClick={() => editing.onRemove(item.id)}>Remove</button>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  )
}
