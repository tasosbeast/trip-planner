import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import type { Usual } from './packing'

type Props = {
  groups: Usual[]
  /** Only at first, so nothing folds while you choose. */
  isOpen: boolean
  onAdd: (title: string) => void
}

/** What people usually bring, to add one by one or a whole group at once. */
export function UsualThings({ groups, isOpen, onAdd }: Props) {
  const [startsOpen] = useState(isOpen)
  return (
    <div className="packing-usual" role="group" aria-label="Usual things">
      {groups.map(({ title, things }) => (
        <div key={title} className="packing-group">
          <details open={startsOpen}>
            <summary><ChevronDown size={16} aria-hidden /> <span>{title}<small>{things.join(', ')}</small></span></summary>
            <div className="packing-ideas">
              {things.map((thing) => <button key={thing} type="button" className="button quiet" aria-label={`Add ${thing}`} onClick={() => onAdd(thing)}>{thing}</button>)}
            </div>
          </details>
          <button type="button" className="link" aria-label={`Add all: ${title}`} onClick={() => things.forEach(onAdd)}>Add all</button>
        </div>
      ))}
    </div>
  )
}
