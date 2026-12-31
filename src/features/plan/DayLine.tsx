import { useDraggable, useDroppable } from '@dnd-kit/core'
import { CalendarPlus } from 'lucide-react'
import { Fragment, useEffect, useId, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { BookingIcon } from '../bookings/BookingIcon'
import { DayBookings } from '../bookings/BookingList'
import type { DayBooking } from '../bookings/bookingOps'
import { distanceKm, formatKm, gapHeight, legs as straightLegs } from '../../lib/geo'
import { formatDay } from '../../lib/dates'
import { dayText, isKnown, weekdayOf } from '../../lib/hours'
import { formatMoney } from '../../lib/money'
import { formatMinutes } from '../../lib/travelTime'
import { profileFor } from '../../services/routes'
import type { Coords, PlanItem, Meal, TravelMode } from '../../lib/types'
import type { DayWeather } from '../weather/useTripWeather'
import { WeatherLine } from '../weather/Weather'
import type { PlanEditor } from './editor'
import { MealPrompt } from './MealPrompt'
import { hasHours, type HoursProblem } from './hoursCheck'
import { JourneySteps } from './JourneySteps'
import type { MissingMeal } from './meals'
import { StopMenu } from './StopMenu'
import { StopWhen } from './StopWhen'
import type { Earliest, TooSoon } from './timing'
import type { Terminal } from './transfers'
import { directionsUrl, TRAVEL_LABELS, TravelIcon } from './travel'
import { legKm, legTime, type Leg } from './useLegs'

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
  /** The soonest you can be at a stop, when the ones before it say so. */
  earliest: Map<string, Earliest>
  onEdit: (id: string) => void
  /** Compare the ways to get to a stop. */
  onCompare: (id: string) => void
  onTravelBy: (leg: Leg, mode: TravelMode | null) => void
  onHours: (id: string) => void
  /** Makes a stay of a stop that is a place to sleep. */
  onStay?: ((item: PlanItem) => void) | undefined
  onRemove: (id: string) => void
  /** Puts an empty day at this place. Missing when the trip is as long as it can be. */
  onAddDay?: ((at: number) => void) | undefined
  onAddTo: (day: number | null) => void
  /** The day whose search is open, and that search. */
  adding: { day: number | null } | null
  adder: (title: string, onDone: (byKey: boolean) => void) => ReactNode
  onAdded: () => void
  onMoveTo: (id: string, day: number | null) => void
  onFindMeal: (day: number, missing: MissingMeal) => void
  onSkipMeal: (day: number, meal: Meal) => void
}

type Props = {
  /** null is Ideas, which are not joined by a line. */
  day: number | null
  title: string
  /** YYYY-MM-DD, for a day. */
  date?: string
  /** What does not work with the opening hours, by stop. */
  problems?: Map<string, HoursProblem>
  /** Times you cannot make after the stops before them, by stop. */
  tooSoon?: Map<string, TooSoon> | undefined
  /** About when you get to stops without a time, by stop. */
  guesses?: Map<string, string>
  items: PlanItem[]
  legs?: Leg[]
  weather?: DayWeather | undefined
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

export function DayLine({ day, title, date, problems, tooSoon, guesses, items, legs = [], weather, bookings = [], meals = [], onOpenBooking = () => {}, currency, color, focused, onFocus, selectedId, onSelect, editing }: Props) {
  const headingId = useId()
  const { setNodeRef } = useDroppable({ id: `day:${day ?? 'ideas'}`, data: { day } satisfies DropData, disabled: !editing })
  const distances = straightLegs(items)
  const ways = items.map((item) => legs.find((l) => l.id === item.id) ?? null)
  const leaving = legs.find((l) => l.departure) ?? null
  const totalKm = legs.reduce((sum, way) => sum + legKm(way), 0)
  const times = legs.map((way) => way.mode && legTime(way, way.mode).minutes)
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
  // A stay on the line of the day is not also above it.
  const onLine = legs.flatMap((l) => [l.arrival, l.departure]).flatMap((t) => (t?.booking.kind === 'stay' ? [t.booking.id] : []))

  // Leaving the search with the keyboard goes back to the button that opened it.
  const goesBack = useRef(false)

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
        {color && cost > 0 && <span className="cost">{formatMoney(cost, currency)}</span>}
        {editing?.onAddDay && day !== null && (
          <StopMenu label={`Add a day next to ${title}`} sign={<CalendarPlus size={18} aria-hidden />} closes>
            <button type="button" onClick={() => editing.onAddDay?.(day)}>Add a day before</button>
            <button type="button" onClick={() => editing.onAddDay?.(day + 1)}>Add a day after</button>
          </StopMenu>
        )}
      </div>
      <WeatherLine weather={weather}>
        {color && totalKm > 0 && (
          <p className="day-travel">
            <span title={legs.every((way) => way.route) ? 'Along the roads' : 'Partly in a straight line'}>{formatKm(totalKm)}</span>
            {travel > 0 && <span>About {formatMinutes(travel)} of travel</span>}
          </p>
        )}
      </WeatherLine>
      <DayBookings entries={bookings.filter((b) => !onLine.includes(b.booking.id))} onOpen={onOpenBooking} />

      {items.length > 0 && (
        <ol className="stops">
          {items.map((item, index) => (
            <Fragment key={item.id}>
            {ways[index]?.arrival && <li><TerminalRow terminal={ways[index].arrival} label="Check out" onOpen={onOpenBooking} /></li>}
            {prompts(item.id).map((prompt) => (
              <li key={prompt.key} className={`meal-gap${index > 0 || ways[index] ? ((ways[index] ?? { mode: item.travelMode }).mode === 'walk' ? ' on-line is-walk' : ' on-line') : ''}`}>{prompt}</li>
            ))}
            <Stop
              item={item}
              date={date}
              problem={problems?.get(item.id)}
              soon={tooSoon?.get(item.id)}
              guess={guesses?.get(item.id)}
              index={index}
              straightKm={distances[index] ?? null}
              way={ways[index] ?? null}
              onLine={!!color}
              previous={ways[index]?.from ?? null}
              leavesBy={(ways[index + 1] ?? (items[index + 1] ? { mode: items[index + 1]?.travelMode } : leaving))?.mode}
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
          {leaving?.departure && (
            <li>
              <LegRow way={leaving} height={gapHeight(straight(leaving))} editing={editing} />
              <TerminalRow terminal={leaving.departure} label="Check in" onOpen={onOpenBooking} />
            </li>
          )}
        </ol>
      )}
      {items.length === 0 && (
        <p className="empty">{color ? 'Nothing planned yet' : 'Places you like but have not given a day'}</p>
      )}
      {items.length > 0 && prompts(null)}
      {editing?.adding && editing.adding.day === day ? editing.adder(title, (byKey) => {
        goesBack.current = byKey
        editing.onAdded()
      }) : editing && (
        <button ref={(button) => { if (button && goesBack.current) { goesBack.current = false; button.focus() } }} type="button" className="add-stop" aria-label={`Add a stop to ${title}`} onClick={() => editing.onAddTo(day)}>
          Add a stop
        </button>
      )}
    </section>
  )
}

type StopProps = {
  item: PlanItem
  date: string | undefined
  problem: HoursProblem | undefined
  soon: TooSoon | undefined
  guess: string | undefined
  index: number
  straightKm: number | null
  way: Leg | null
  onLine: boolean
  previous: Coords | null
  previousId: string | null
  next: PlanItem | null
  /** How you go on from here. undefined where the day ends. */
  leavesBy: TravelMode | null | undefined
  afterNextId: string | null
  currency: string
  selected: boolean
  onSelect: (id: string) => void
  editing?: Editing | undefined
  isDropSpot: boolean
}

function Stop({ item, date, problem, soon, guess, index, straightKm, way, onLine, previous, previousId, next, leavesBy, afterNextId, currency, selected, onSelect, editing, isDropSpot }: StopProps) {
  const button = useRef<HTMLButtonElement>(null)
  const entry = useRef<HTMLLIElement>(null)
  const timeField = useRef<HTMLInputElement>(null)
  const wantsTime = useRef(false)
  const drag = useDraggable({ id: item.id, disabled: !editing })
  const { setNodeRef: setDropRef } = useDroppable({
    id: `stop:${item.id}`,
    data: { day: item.dayIndex, stop: { id: item.id, nextId: next?.id ?? null, button } } satisfies DropData,
    disabled: !editing,
  })
  // While you cannot be there in time, a time that only suits the opening hours is no help.
  const fixes = [soon ? soon.time : problem?.time].filter((t) => t != null)
  const shouldFocus = editing?.focusId === item.id
  /** What is wrong, next to what would put it right once the stop is open. */
  const warnings = [soon?.text, problem?.text].filter((t) => t != null).map((text) => <span key={text} className="stop-warning">{text}</span>)
  const hasFixes = !!editing && (fixes.length > 0 || problem?.day != null)
  const website = item.link && <a href={item.link} target="_blank" rel="noreferrer">Website</a>

  useEffect(() => {
    if (selected) entry.current?.scrollIntoView?.({ block: 'nearest' })
    if (selected && wantsTime.current) timeField.current?.focus()
    wantsTime.current = false
  }, [selected])
  useEffect(() => {
    if (shouldFocus) button.current?.focus()
  }, [shouldFocus])

  return (
    <li
      ref={(node) => { entry.current = node; setDropRef(node) }}
      data-stop={item.id}
      className={`${isDropSpot ? 'drop-before' : ''}${drag.isDragging ? ' is-dragging' : ''}`}
    >
      {onLine && (index > 0 || way) && <LegRow item={item} way={way} height={gapHeight(straightKm ?? (way && straight(way)))} editing={editing} />}
      <button
        ref={(node) => { button.current = node; drag.setNodeRef(node) }}
        {...drag.listeners}
        type="button"
        className={`stop${leavesBy === 'walk' ? ' leaves-on-foot' : ''}${editing ? ' is-draggable' : ''}`}
        aria-pressed={selected}
        onClick={(e) => {
          // Pressing the time itself goes straight to changing it.
          const onTime = !!editing && (e.target as Element).closest('.stop-clock') !== null
          if (onTime && selected) return timeField.current?.focus()
          wantsTime.current = onTime
          onSelect(item.id)
        }}
      >
        <span className="station" aria-hidden="true">{onLine ? index + 1 : null}</span>
        <span className="stop-text">
          <span className="stop-title">{item.title}</span>
          {item.notes && <span className="stop-notes">{item.notes}</span>}
          {!(selected && hasFixes) && warnings}
        </span>
        {(item.time || guess || item.visitMinutes !== null) && (
          <span className="stop-clock">
            {item.time ? <time>{item.time}</time> : guess && <span className="stop-guess">about {guess}</span>}
            {item.visitMinutes !== null && <span className="stop-stay">{formatMinutes(item.visitMinutes)}</span>}
          </span>
        )}
      </button>

      {selected && (
        <div className={`stop-details${onLine && leavesBy !== undefined ? ' on-line' : ''}${leavesBy === 'walk' ? ' leaves-on-foot' : ''}`}>
          <div className="stop-card">
            {editing && <StopWhen item={item} earliest={editing.earliest.get(item.id)} timeRef={timeField} onChange={(patch) => editing.editor.update(item.id, patch)} />}
            {editing && hasFixes && (
              <div className="stop-fixes">
                <p>{warnings}</p>
                {fixes.map((time) => <button key={time} type="button" onClick={() => editing.editor.update(item.id, { time })}>Go at {time}</button>)}
                {problem?.day != null && <button type="button" onClick={() => editing.onMoveTo(item.id, problem.day)}>Move to {editing.days[problem.day]}</button>}
              </div>
            )}
            {editing?.onStay && item.type === 'stay' && (
              <div className="stop-fixes">
                <p>Sleeping here? A stay has a check in and a check out.</p>
                <button type="button" onClick={() => editing.onStay?.(item)}>Choose the nights</button>
              </div>
            )}
            {item.address && <p>{item.address}</p>}
            <p className="stop-facts">
              {item.plannedCost !== null && <span>{formatMoney(item.plannedCost, currency)}</span>}
              {item.bookingRef && <span>Booking {item.bookingRef}</span>}
            </p>
            {way?.route?.parts && <JourneySteps parts={way.route.parts} name={item.title} />}
            {hasHours(item) && (editing || item.hours) && <HoursText item={item} date={date} />}
            <div className="stop-actions">
              {item.coords && (
                <a href={directionsUrl(previous, item.coords, item.travelMode)} target="_blank" rel="noreferrer">Directions</a>
              )}
              {!editing && website}
              {editing && (
                <>
                  <button type="button" onClick={() => editing.onEdit(item.id)}>Edit</button>
                  <StopMenu label={`More for ${item.title}`}>
                    {hasHours(item) && <button type="button" onClick={() => editing.onHours(item.id)}>Opening hours</button>}
                    {website}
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
                      <option value="" disabled>Move to another day</option>
                      {editing.days.map((label, i) => i !== item.dayIndex && <option key={label} value={i}>{label}</option>)}
                      {item.dayIndex !== null && <option value="ideas">Ideas</option>}
                    </select>
                    <button type="button" className="is-remove" onClick={() => editing.onRemove(item.id)}>Remove</button>
                  </StopMenu>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  )
}

function HoursText({ item: { hours }, date }: { item: PlanItem; date: string | undefined }) {
  if (!hours || !isKnown(hours)) return <p>{hours?.note ?? 'Opening hours not known'}</p>
  const day = date === undefined ? null : hours.closedOn.includes(date) ? 'Closed' : dayText(hours.week[weekdayOf(date)])
  return (
    <p>
      {day && <span className="hours-today">{/^\d/.test(day) ? `Open ${day}` : day === 'Not known' ? 'Opening hours not known for this day' : day}. </span>}
      {hours.lastEntry && `Last entry ${hours.lastEntry}. `}
      {hours.checkedOn ? `Hours confirmed ${formatDay(hours.checkedOn, { day: 'numeric', month: 'long' })}.` : 'Hours from OpenStreetMap, not confirmed.'}
      {hours.note && ` ${hours.note}.`}
    </p>
  )
}

const straight = ({ from, to }: Leg) => distanceKm(from, to)

const COMPARE = 'compare'

/** To choose at a glance. Of trains and the like nobody knows here whether there are any, so those have no time. */
function roughTime({ from, to }: Leg, mode: TravelMode) {
  return profileFor(mode, from, to) ? `, ${legTime({ from, to, route: null }, mode).label}` : ''
}

/** The line to a stop, or to the airport, with how you travel along it. */
function LegRow({ item, way, height, editing }: { item?: PlanItem; way: Leg | null; height: number; editing: Editing | undefined }) {
  const mode = way ? way.mode : item?.travelMode ?? null
  const name = way?.toName ?? item?.title ?? ''
  const time = way && mode ? legTime(way, mode) : null
  const choose = (next: TravelMode | null) => {
    if (way) editing?.onTravelBy(way, next)
    else if (item) editing?.editor.update(item.id, { travelMode: next })
  }
  return (
    <div className={mode === 'walk' ? 'leg is-walk' : 'leg'} style={{ height }}>
      {mode && <span className="leg-icon"><TravelIcon mode={mode} /></span>}
      {editing ? (
        <select
          className="leg-pick"
          aria-label={`How you get to ${name}`}
          value={mode ?? ''}
          onChange={(e) => {
            if (e.target.value === COMPARE) return way && editing.onCompare(way.id)
            choose((e.target.value || null) as TravelMode | null)
          }}
        >
          <option value="">Choose transport</option>
          {Object.entries(TRAVEL_LABELS).map(([id, label]) => <option key={id} value={id}>{label}{id !== mode && way && roughTime(way, id as TravelMode)}</option>)}
          {way && <option value={COMPARE}>Compare all ways…</option>}
        </select>
      ) : (
        mode && <span className="leg-mode">{TRAVEL_LABELS[mode]}</span>
      )}
      {way && editing && (
        <button type="button" className="leg-time" title={time?.note} aria-label={`${time?.label ?? 'Compare'}: ways to get to ${name}`} onClick={() => editing.onCompare(way.id)}>
          {time?.label ?? 'Compare'}
        </button>
      )}
      {!editing && time && <span className="leg-time" title={time.note}>{time.label}</span>}
      {way && <span className="leg-km">{formatKm(legKm(way))}</span>}
    </div>
  )
}

function TerminalRow({ terminal, label, onOpen }: { terminal: Terminal; /** For a stay. */ label: string; onOpen: (id: string) => void }) {
  const isStay = terminal.booking.kind === 'stay'
  return (
    <button type="button" className="stop terminal" data-stay={isStay ? terminal.booking.id : undefined} onClick={() => onOpen(terminal.booking.id)}>
      <span className="station" aria-hidden="true"><BookingIcon kind={terminal.booking.kind} /></span>
      <span className="stop-text"><span className="terminal-name">{isStay && <><small>{label}</small> </>}{terminal.name}</span></span>
      {isStay && terminal.time && <span className="stop-clock"><time>{label === 'Check out' ? `by ${terminal.time}` : terminal.time}</time></span>}
    </button>
  )
}
