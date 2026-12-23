import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { PlanItem } from '../../lib/types'
import type { PlanEditor } from './editor'
import { addItem, moveItem, removeItem, updateItem } from './planOps'
import { PlanScreen } from './PlanScreen'
import { sampleTrip } from './sampleTrip'

/** A trip to play with. Changes stay in memory and are gone on reload. */
export function ExampleScreen() {
  const [items, setItems] = useState<PlanItem[]>(sampleTrip.items)
  const trip = useMemo(() => ({ ...sampleTrip, items }), [items])
  const editor = useMemo<PlanEditor>(() => ({
    add: (item) => setItems((now) => addItem(now, item)),
    update: (id, patch) => setItems((now) => updateItem(now, id, patch)),
    remove: (id) => setItems((now) => removeItem(now, id)),
    move: (id, day, beforeId) => setItems((now) => moveItem(now, id, day, beforeId)),
  }), [])
  return <PlanScreen trip={trip} editor={editor} actions={<Link to="/" className="button quiet">Leave the example</Link>} />
}
