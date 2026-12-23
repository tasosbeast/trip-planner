import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type CSSProperties, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { dayColor } from '../../lib/dayColors'
import { formatDay, today } from '../../lib/dates'
import { useOnline } from '../../lib/offline'
import { loadCountries, loadHolidays } from '../../services/holidays'
import { Toast } from '../../ui/Toast'
import { Waiting } from '../../ui/Waiting'
import { useUser } from '../auth/session'
import { useTrips } from '../trips/useTrips'
import { getCountry, listAllowances, listLeave, saveAllowance, saveCountry, useLeaveEditor } from './api'
import { YearCalendar } from './YearCalendar'
import { allowanceFor, daysWithoutLeave, inYear, isWeekend, leaveInYear, leaveTotal, nextPortion, parseDays } from './yearOps'

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
const short = (date: string) => formatDay(date, { day: 'numeric', month: 'short' })

export function YearScreen() {
  const params = useParams()
  const now = today()
  const year = /^(19|20|21)\d{2}$/.test(params.year ?? '') ? Number(params.year) : Number(now.slice(0, 4))
  const user = useUser()
  const queryClient = useQueryClient()
  const leaveKey = ['leave', user.id, year]
  const trips = useTrips(user.id)
  const online = useOnline()
  const leave = useQuery({ queryKey: leaveKey, queryFn: () => listLeave(year) })
  const allowances = useQuery({ queryKey: ['allowances', user.id], queryFn: listAllowances })
  const country = useQuery({ queryKey: ['country', user.id], queryFn: () => getCountry(user.id) })
  const countries = useQuery({ queryKey: ['countries'], queryFn: ({ signal }) => loadCountries(signal), staleTime: Infinity })
  const editor = useLeaveEditor(leaveKey)
  const [saveFailed, setSaveFailed] = useState(false)

  const code = country.data ?? null
  const shown = (trips.data ?? []).filter((t) => inYear(t, year)).map((t, i) => ({ ...t, color: dayColor(i) }))
  // A trip over New Year needs the holidays of both years.
  const years = [...new Set([year, ...shown.flatMap((t) => [Number(t.startDate.slice(0, 4)), Number(t.endDate.slice(0, 4))])])]
  const holidayYears = useQueries({
    queries: years.map((y) => ({
      queryKey: ['holidays', code, y],
      queryFn: ({ signal }: { signal: AbortSignal }) => loadHolidays(code ?? '', y, signal),
      enabled: code !== null, staleTime: Infinity, retry: 1,
    })),
  })
  const holidays = new Map(holidayYears.flatMap((q) => q.data ?? []).map((h) => [h.date, h]))
  const holidaysDown = holidayYears.some((q) => q.isError)
  const holidaysReady = code !== null && holidayYears.every((q) => q.data)
  const offWork = new Set([...holidays.values()].filter((h) => h.everywhere).map((h) => h.date))

  if (trips.isLoadingError || leave.isLoadingError || allowances.isLoadingError || country.isLoadingError) {
    return (
      <p className="page-message" role="alert">
        Your year could not load.{' '}
        <button type="button" className="link" onClick={() => void queryClient.refetchQueries({ predicate: ({ state }) => state.status === 'error' })}>Try again</button>
      </p>
    )
  }
  if (!trips.data || !leave.data || !allowances.data || country.data === undefined) return <Waiting>Opening your year</Waiting>

  const marked = leave.data
  const used = leaveInYear(marked, year)
  const allowance = allowanceFor(allowances.data, year)
  const left = allowance && allowance.days - used
  const inThisYear = [...holidays.values()].filter((h) => h.date.startsWith(`${year}-`))

  async function save(action: () => Promise<void>, key: string) {
    setSaveFailed(false)
    try {
      await action()
    } catch {
      setSaveFailed(true)
    }
    await queryClient.invalidateQueries({ queryKey: [key] })
  }

  return (
    <main className="year">
      <header className="trips-header">
        <div>
          <Link to="/" className="button quiet">Your trips</Link>
          <h1>{year}</h1>
        </div>
        <nav className="year-nav" aria-label="Year">
          <Link to={`/year/${year - 1}`} className="button quiet">{year - 1}</Link>
          <Link to={`/year/${year + 1}`} className="button quiet">{year + 1}</Link>
        </nav>
      </header>

      <div className="year-top">
        <section aria-label="Leave">
          <p className="budget-spent">
            <strong>{left === null ? used : left < 0 ? -left : left}</strong>{' '}
            {left === null ? `${used === 1 ? 'day' : 'days'} of leave marked` : left < 0 ? <span className="is-over">leave days too many</span> : `leave ${left === 1 ? 'day' : 'days'} left`}
          </p>
          {allowance && <p>{used} of {allowance.days} used.</p>}
          <fieldset className="year-settings" disabled={!online}>
            <AllowanceForm
              key={`${year}-${allowance?.days ?? ''}`}
              value={allowance?.days ?? null}
              hint={allowance && allowance.from !== year ? `Same as ${allowance.from}` : null}
              onSave={(n) => void save(() => saveAllowance(year, n), 'allowances')}
            />
            <label>
              Public holidays of
              <select value={code ?? ''} onChange={(e) => void save(() => saveCountry(user.id, e.target.value || null), 'country')}>
                <option value="">Choose a country</option>
                {code && !countries.data?.some((c) => c.code === code) && <option value={code}>{code}</option>}
                {countries.data?.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </label>
          </fieldset>
          {online && (holidaysDown || countries.isError) && (
            <p className="form-note is-warning" role="status">
              Public holidays are not loading, so they are not counted.{' '}
              <button type="button" className="link" onClick={() => { void countries.refetch(); holidayYears.forEach((q) => { if (q.isError) void q.refetch() }) }}>Try again</button>
            </p>
          )}
          <p className="form-note">Only you see your leave.</p>
        </section>

        <section aria-labelledby="year-trips">
          <h2 id="year-trips">Trips</h2>
          {shown.length === 0 ? <p>No trips in {year} yet.</p> : (
            <ul className="money-rows year-list">
              {shown.map((trip) => {
                const missing = daysWithoutLeave(trip, offWork, marked)
                const need = missing.length - leaveTotal(missing, marked)
                return (
                  <li key={trip.id} style={{ '--day': trip.color } as CSSProperties}>
                    <span>
                      <Link to={`/trips/${trip.id}`}>{trip.name}</Link>
                      <small>
                        {short(trip.startDate)} to {short(trip.endDate)}
                        {need > 0 ? `, ${days(need)} without leave` : ', leave covered'}
                      </small>
                    </span>
                    {online && need > 0 && (
                      <button
                        type="button"
                        className="button quiet"
                        aria-label={`Mark leave for ${trip.name}`}
                        onClick={() => editor.mark(Object.fromEntries(missing.map((d) => [d, 'full' as const])))}
                      >
                        Mark leave
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {shown.length > 0 && !holidaysReady && !holidaysDown && code === null && (
            <p className="form-note">Choose your country, so public holidays do not count as leave.</p>
          )}
        </section>
      </div>

      <p className="year-legend">
        <span className="key-trip">Trip</span>
        <span className="key-full">Leave</span>
        <span className="key-half">Half day</span>
        <span className="key-holiday">Public holiday</span>
      </p>
      {online && <p className="form-note">Choose a day to mark leave, again for half a day, and once more to clear it.</p>}
      <YearCalendar
        key={year}
        year={year}
        today={now}
        trips={shown}
        holidays={holidays}
        leave={marked}
        onToggle={online ? (date) => editor.mark({ [date]: nextPortion(marked[date]) }) : undefined}
      />

      {inThisYear.length > 0 && (
        <section aria-labelledby="year-holidays">
          <h2 id="year-holidays">Public holidays</h2>
          <ul className="holiday-list">
            {inThisYear.map((h) => (
              <li key={h.date}>
                <time dateTime={h.date}>{formatDay(h.date, { weekday: 'short', day: 'numeric', month: 'short' })}</time>
                <span>
                  {h.name}
                  {(!h.everywhere || isWeekend(h.date)) && <small>{[!h.everywhere && 'Some regions, not counted', isWeekend(h.date) && 'On a weekend'].filter(Boolean).join(', ')}</small>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(editor.failed || saveFailed) && (
        <Toast onClose={() => { editor.dismiss(); setSaveFailed(false) }}>That change was not saved, so it was undone. Check your connection, then try again.</Toast>
      )}
    </main>
  )
}

function AllowanceForm({ value, hint, onSave }: { value: number | null; hint: string | null; onSave: (days: number | null) => void }) {
  const [text, setText] = useState(value === null ? '' : String(value))
  const [wrong, setWrong] = useState(false)
  function submit(event?: FormEvent) {
    event?.preventDefault()
    const typed = text.trim() ? parseDays(text) : null
    const bad = text.trim() !== '' && typed === null
    setWrong(bad)
    if (!bad && typed !== value) onSave(typed)
  }
  return (
    <form onSubmit={submit} noValidate>
      <label>
        Leave days a year
        <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => submit()} aria-invalid={wrong} />
      </label>
      {wrong ? <small className="form-error" role="alert">Write it like 25 or 22.5.</small> : hint && <small>{hint}</small>}
    </form>
  )
}
