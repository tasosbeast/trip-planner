import type { ToCheck } from './hoursCheck'

type Props = {
  checks: ToCheck[]
  dayLabels: string[]
  onOpen: (id: string) => void
  onClose: () => void
}

/** Everything to look up before you go. */
export function HoursList({ checks, dayLabels, onOpen, onClose }: Props) {
  return (
    <div className="fields">
      <div>
        <h2>Opening hours</h2>
        <p className="form-note">{checks.length === 0 ? 'All the stops on your days are confirmed.' : 'Press a place to look up its hours and save them. The plan then warns you when a visit does not fit.'}</p>
      </div>
      <ul className="hours-list">
        {checks.map(({ item, why }) => (
          <li key={item.id}>
            <button type="button" className="food-pick" onClick={() => onOpen(item.id)}>
              <span>{item.title}</span>
              <small>{dayLabels[item.dayIndex ?? -1]}</small>
              <small>{why}</small>
              <span className="hours-do">{why.startsWith('Not known') ? 'Add hours' : 'Confirm'}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="actions"><button type="button" className="button quiet" onClick={onClose}>Close</button></div>
    </div>
  )
}
