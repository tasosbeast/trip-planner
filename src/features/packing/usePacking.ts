import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { NOT_SAVED, whyNotSaved } from '../../lib/whyNotSaved'
import { addThing, changeThing, listPacking, removeThing } from './api'
import type { Thing } from './packing'

type Change = { apply: (things: Thing[]) => Thing[]; save: () => Promise<void> }

/** Shows each change at once, saves them in order, and takes back any that fail. */
export function usePacking(userId: string, tripId: string, enabled: boolean) {
  const queryClient = useQueryClient()
  const queryKey = ['packing', userId, tripId]
  const scope = `packing-${tripId}`
  const query = useQuery({ queryKey, queryFn: () => listPacking(tripId), enabled })
  /** Why the last change was not saved. */
  const [failed, setFailed] = useState<string | null>(null)
  /** What the database is known to hold, and the changes still on their way to it. */
  const saved = useRef<Thing[]>([])
  const waiting = useRef<Change[]>([])
  const { mutate } = useMutation({
    mutationKey: [scope],
    scope: { id: scope },
    networkMode: 'always',
    mutationFn: (change: Change) => change.save(),
    onSuccess: (_data, change) => {
      waiting.current = waiting.current.filter((c) => c !== change)
      saved.current = change.apply(saved.current)
      setFailed(null)
    },
    onError: (error, change) => {
      waiting.current = waiting.current.filter((c) => c !== change)
      queryClient.setQueryData<Thing[]>(queryKey, waiting.current.reduce((now, c) => c.apply(now), saved.current))
      setFailed(whyNotSaved(error, NOT_SAVED))
    },
    // Reload only once nothing is waiting, so an earlier answer does not hide a later change.
    onSettled: () => { if (waiting.current.length === 0) void queryClient.invalidateQueries({ queryKey }) },
  })

  /** In the list at once, so quick changes build on each other. */
  function run(change: Change) {
    // An answer already on its way does not know about this change.
    void queryClient.cancelQueries({ queryKey })
    queryClient.setQueryData<Thing[]>(queryKey, (now = []) => {
      if (waiting.current.length === 0) saved.current = now
      return change.apply(now)
    })
    waiting.current.push(change)
    mutate(change)
  }

  return {
    query,
    failed,
    dismiss: () => setFailed(null),
    add: (thing: Thing) => run({ apply: (now) => [...now, thing], save: () => addThing(tripId, thing) }),
    change: (id: string, patch: Partial<Pick<Thing, 'who' | 'packed'>>) =>
      run({ apply: (now) => now.map((t) => (t.id === id ? { ...t, ...patch } : t)), save: () => changeThing(id, patch) }),
    remove: (id: string) => run({ apply: (now) => now.filter((t) => t.id !== id), save: () => removeThing(id) }),
  }
}
