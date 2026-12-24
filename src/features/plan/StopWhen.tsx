import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { timeOf } from '../../lib/hours'
import { formatMinutes } from '../../lib/travelTime'
import type { PlanItem } from '../../lib/types'
import type { ItemPatch } from './editor'
import { isTooSoon, offeredTime, type Earliest } from './timing'

const STAYS = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480]
/** Phones do not leave the field after choosing a time, so it is also saved after a pause. */
const PAUSE = 1200

type Props = {
  item: PlanItem
  earliest: Earliest | undefined
  onChange: (patch: ItemPatch) => void
  timeRef: RefObject<HTMLInputElement | null>
}

/** When you arrive and how long you stay, changed right on the stop. */
export function StopWhen({ item, earliest, onChange, timeRef }: Props) {
  const noteId = useId()
  const [time, setTime] = useState(item.time ?? '')
  const [shown, setShown] = useState(item.time)
  const [refused, setRefused] = useState(false)
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Someone else, or another button, changed it.
  if (shown !== item.time) {
    setShown(item.time)
    setTime(item.time ?? '')
    setRefused(false)
  }
  useEffect(() => () => clearTimeout(pause.current), [])

  const offered = earliest && offeredTime(earliest)
  const stays = item.visitMinutes === null || STAYS.includes(item.visitMinutes) ? STAYS : [...STAYS, item.visitMinutes].sort((a, b) => a - b)

  function save(next: string) {
    clearTimeout(pause.current)
    if ((next || null) === item.time) return setRefused(false)
    if (next && isTooSoon(next, earliest)) return setRefused(true)
    setRefused(false)
    onChange({ time: next || null })
  }

  return (
    <>
      <div className="stop-when">
        {(item.dayIndex !== null || item.time) && (
          <label>
            Arrive
            <input
              ref={timeRef}
              type="time"
              aria-label={`Arrive at ${item.title}`}
              aria-describedby={refused ? noteId : undefined}
              aria-invalid={refused}
              value={time}
              onChange={(e) => {
                const input = e.target
                setTime(input.value)
                setRefused(false)
                clearTimeout(pause.current)
                // Half a time reads as empty. That is not the same as clearing it.
                if (!input.validity.badInput) pause.current = setTimeout(() => save(input.value), PAUSE)
              }}
              onBlur={(e) => {
                if (e.target.validity.badInput) {
                  e.target.value = item.time ?? ''
                  setTime(item.time ?? '')
                } else save(e.target.value)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
        )}
        <label>
          Stay
          <select
            aria-label={`Stay at ${item.title}`}
            value={item.visitMinutes ?? ''}
            onChange={(e) => onChange({ visitMinutes: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">Not set</option>
            {stays.map((minutes) => <option key={minutes} value={minutes}>{formatMinutes(minutes)}</option>)}
          </select>
        </label>
      </div>
      {refused && earliest && (
        <p id={noteId} className="stop-refused" role="alert">
          {offered ? `Not saved. You can be here at ${timeOf(earliest.at)}: ${earliest.why}. ` : `Not saved. No time left on this day: ${earliest.why}.`}
          {offered && <button type="button" className="link" onClick={() => save(offered)}>Use {offered}</button>}
        </p>
      )}
    </>
  )
}
