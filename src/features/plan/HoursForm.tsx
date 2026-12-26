import { useEffect, useRef, useState, type FormEvent } from 'react'
import { formatDay, today } from '../../lib/dates'
import { isKnown, noHours, weekdayOf, WEEKDAYS, type OpeningHours, type Stretch } from '../../lib/hours'
import { useOnline } from '../../lib/offline'
import { readHours } from '../../lib/readHours'
import type { PlanItem } from '../../lib/types'
import { hoursFromPhoto } from '../../services/photoText'
import { hoursNearby } from '../../services/osmHours'
import { placeUrl } from './travel'
import { TimeInput } from '../../ui/TimeInput'

type Props = {
  item: PlanItem
  /** Every date of the trip. */
  dates: string[]
  onSave: (hours: OpeningHours | null) => void
  onCancel: () => void
}

type Note = { text: string; warning?: boolean }
const USUAL: Stretch = ['09:00', '17:00']

export function HoursForm({ item, dates, onSave, onCancel }: Props) {
  const online = useOnline()
  const [hours, setHours] = useState(item.hours ?? noHours())
  const [pasted, setPasted] = useState('')
  const [note, setNote] = useState<Note | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [looking, setLooking] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  /** Days to compare with the photo. */
  const [doubtful, setDoubtful] = useState<number[]>([])
  /** Counts photos, so a slow answer about an earlier one is dropped. */
  const latestPhoto = useRef(0)

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo) }, [photo])
  useEffect(() => () => { latestPhoto.current = -1 }, [])
  const visit = item.dayIndex === null ? null : dates[item.dayIndex] ?? null

  const change = (patch: Partial<OpeningHours>) => { setHours((now) => ({ ...now, ...patch })); setError(null) }
  const setDay = (index: number, day: Stretch[] | null) => {
    change({ week: hours.week.with(index, day) })
    setDoubtful((now) => now.filter((d) => d !== index))
  }
  /** Days the trip needs that a text or a photo did not have. */
  function missingFrom(week: OpeningHours['week']) {
    const needed = new Set(visit ? [weekdayOf(visit)] : dates.map(weekdayOf))
    return WEEKDAYS.filter((_, i) => week[i] === null && needed.has(i))
  }
  const setTime = (index: number, at: number, side: 0 | 1, time: string) =>
    setDay(index, (hours.week[index] ?? []).map((s, i) => (i === at ? (s.with(side, time) as Stretch) : s)))

  function paste(text: string) {
    setPasted(text)
    if (!text.trim()) return setNote(null)
    const read = readHours(text)
    if (!read) return setNote({ text: 'No opening hours found in this text. Paste them like “Mon-Fri 9:00-17:00, Sat closed”.', warning: true })
    change({ ...read.hours, closedOn: hours.closedOn })
    setDoubtful([])
    const missing = missingFrom(read.hours.week)
    setNote(
      read.seasonal ? { text: 'These hours change with the season. Check that the days below are for your dates.', warning: true }
      : missing.length > 0 ? { text: `The text does not mention ${missing.join(', ')}. Fill ${missing.length === 1 ? 'it' : 'them'} in below.`, warning: true }
      : { text: 'Filled in below. Check it before you confirm.' },
    )
  }

  async function readPhoto(file: File) {
    const turn = ++latestPhoto.current
    setPhoto(URL.createObjectURL(file))
    setReading(true)
    setPasted('')
    setNote({ text: 'Reading the photo. It stays on this device.' })
    try {
      const read = await hoursFromPhoto(file)
      if (turn !== latestPhoto.current) return
      if (!read) return setNote({ text: 'No opening hours could be read. Take the photo straight on and close up, or fill them in below.', warning: true })
      change({ ...read.hours, closedOn: hours.closedOn })
      setDoubtful(read.doubtful)
      const missing = missingFrom(read.hours.week)
      setNote({
        warning: true,
        text: [
          read.seasonal ? 'These hours change with the season, so check they are for your dates.' : 'Compare each day with the photo before you confirm.',
          read.doubtful.length > 0 && 'The marked ones were hard to read.',
          missing.length > 0 && `${missing.join(', ')} could not be read.`,
        ].filter(Boolean).join(' '),
      })
    } catch {
      if (turn === latestPhoto.current) setNote({ text: 'This photo could not be opened. Try a screenshot, or fill the hours in below.', warning: true })
    } finally {
      if (turn === latestPhoto.current) setReading(false)
    }
  }

  async function lookUp() {
    if (!item.coords) return
    setLooking(true)
    try {
      const found = await hoursNearby(item.title, item.coords)
      if (isKnown(found?.hours ?? null)) {
        change({ ...found?.hours, closedOn: hours.closedOn })
        setDoubtful([])
        setNote({ text: 'Found on OpenStreetMap. Volunteers write these, so check them before you confirm.' })
      } else setNote({ text: found?.hours?.note ?? 'OpenStreetMap does not have them. Copy them from Google Maps or the website, and paste them here.', warning: true })
    } catch {
      setNote({ text: 'OpenStreetMap is not answering. Try again later, or paste the hours here.', warning: true })
    } finally {
      setLooking(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!isKnown(hours)) return setError('Fill in at least one day.')
    const incomplete = WEEKDAYS.find((_, i) => hours.week[i]?.some((s) => !s[0] || !s[1]))
    if (incomplete) return setError(`Write when it opens and closes on ${incomplete}.`)
    onSave({ ...hours, lastEntry: hours.lastEntry || null, checkedOn: today() })
  }

  const example = hours.week.find((day) => day && day.length > 0)
  return (
    <form className="fields hours-form" onSubmit={submit} noValidate>
      <div>
        <h2>Opening hours</h2>
        <p className="form-note">{item.title}{visit && `, ${formatDay(visit, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}`}</p>
      </div>
      <div className="hours-sources">
        <a className="button quiet" href={placeUrl(item.title, item.address, item.coords)} target="_blank" rel="noreferrer">Google Maps</a>
        {item.link && <a className="button quiet" href={item.link} target="_blank" rel="noreferrer">Website</a>}
        {item.coords && <button type="button" className="button quiet" disabled={!online || looking} onClick={() => void lookUp()}>{looking ? 'Looking' : 'Find on OpenStreetMap'}</button>}
      </div>
      <label>
        Paste the hours, or a screenshot
        <textarea rows={2} value={pasted} maxLength={4000} placeholder="Mon-Fri 9:00-17:00, Sat closed" onChange={(e) => paste(e.target.value)}
          onPaste={(e) => {
            const image = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'))
            if (!image) return
            e.preventDefault()
            void readPhoto(image)
          }}
        />
      </label>
      <label className="button quiet file-button">
        {reading ? 'Reading the photo' : photo ? 'Choose another photo' : 'Read a photo or screenshot'}
        <input
          type="file"
          accept="image/*"
          disabled={!online || reading}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void readPhoto(file)
          }}
        />
      </label>
      {photo && <a className="hours-photo" href={photo} target="_blank" rel="noreferrer"><img src={photo} alt="Your photo of the opening hours" /></a>}
      <div role="status">{note && <p className={`form-note${note.warning ? ' is-warning' : ''}`}>{note.text}</p>}</div>

      <div className="hours-quick">
        <button type="button" className="link" onClick={() => change({ week: WEEKDAYS.map(() => [['00:00', '00:00']]), lastEntry: null })}>Always open</button>
        {example && <button type="button" className="link" onClick={() => change({ week: WEEKDAYS.map(() => example.map((s): Stretch => [...s])) })}>Same every day</button>}
        {isKnown(hours) && <button type="button" className="link" onClick={() => { change(noHours()); setNote(null); setPasted(''); setDoubtful([]) }}>Clear</button>}
      </div>

      <div className="hours-week">
        {WEEKDAYS.map((name, index) => {
          const day = hours.week[index] ?? null
          const isAllDay = day?.length === 1 && day[0]?.[0] === '00:00' && day[0][1] === '00:00'
          const state = day === null ? 'unknown' : day.length === 0 ? 'closed' : isAllDay ? 'all' : 'open'
          return (
            <div key={name} className={`hours-day${visit && weekdayOf(visit) === index ? ' is-visit' : ''}${doubtful.includes(index) ? ' is-doubtful' : ''}`} role="group" aria-label={name}>
              <span>{name}{doubtful.includes(index) && <small>Check this</small>}</span>
              <select
                aria-label={`${name}: open or closed`}
                value={state}
                onChange={({ target: { value } }) => setDay(index, value === 'unknown' ? null : value === 'closed' ? [] : value === 'all' ? [['00:00', '00:00']] : [example && example[0]![0] !== example[0]![1] ? [...example[0]!] : [...USUAL]])}
              >
                <option value="unknown">Not known</option>
                <option value="open">Open</option>
                <option value="all">Open all day</option>
                <option value="closed">Closed</option>
              </select>
              {state === 'open' && day?.map((stretch, at) => (
                <div key={at} className="hours-times">
                  <TimeInput aria-label={`${name} opens${at > 0 ? ' again' : ''}`} value={stretch[0]} onChange={(time) => setTime(index, at, 0, time)} />
                  <span>to</span>
                  <TimeInput aria-label={`${name} closes${day.length > 1 && at === 0 ? ' for a break' : ''}`} value={stretch[1]} onChange={(time) => setTime(index, at, 1, time)} />
                  {at === 0 && day.length === 1 && <button type="button" className="link" aria-label={`Break on ${name}`} onClick={() => setDay(index, [[stretch[0], '13:00'], ['15:00', stretch[1]]])}>Break</button>}
                  {at > 0 && <button type="button" className="link" aria-label={`No break on ${name}`} onClick={() => setDay(index, [[day[0]![0], day.at(-1)![1]]])}>No break</button>}
                </div>
              ))}
            </div>
          )
        })}
      </div>

      <div className="field-row">
        <label>Last entry, if it is earlier<TimeInput value={hours.lastEntry ?? ''} onChange={(time) => change({ lastEntry: time || null })} /></label>
        <label>
          Also closed on
          <select value="" onChange={(e) => change({ closedOn: [...hours.closedOn, e.target.value].sort() })}>
            <option value="" disabled>Choose a date</option>
            {dates.filter((d) => !hours.closedOn.includes(d)).map((d) => <option key={d} value={d}>{formatDay(d, { weekday: 'short', day: 'numeric', month: 'long' })}</option>)}
          </select>
        </label>
      </div>
      {hours.closedOn.length > 0 && (
        <ul className="hours-closed" aria-label="Closed dates">
          {hours.closedOn.map((d) => {
            const label = formatDay(d, { day: 'numeric', month: 'long' })
            return <li key={d}>{label} <button type="button" className="link" aria-label={`Remove ${label}`} onClick={() => change({ closedOn: hours.closedOn.filter((c) => c !== d) })}>Remove</button></li>
          })}
        </ul>
      )}
      {hours.note && <p className="form-note is-warning">{hours.note}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!online && <p className="form-note is-warning" role="status">You are offline. Keep this open, and save it when you are connected again.</p>}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        {item.hours && !isKnown(hours)
          ? <button type="button" className="button primary" disabled={!online} onClick={() => onSave(null)}>Remove hours</button>
          : <button className="button primary" disabled={!online}>Confirm hours</button>}
      </div>
    </form>
  )
}
