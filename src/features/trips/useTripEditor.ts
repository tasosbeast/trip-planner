import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import type { PlanItem } from '../../lib/types'
import type { PlanEditor } from '../plan/editor'
import { addItem, arrangeItems, moveItem, removeItem, updateItem } from '../plan/planOps'
import { arrangeStops, deleteItem, insertItem, moveItemTo, saveItem } from './itemsApi'

type Change = {
  apply: (items: PlanItem[]) => PlanItem[]
  save: () => Promise<void>
}

/** Shows each change at once, saves them in order, and takes back any that fail, even offline. */
export function useTripEditor(tripId: string, queryKey: readonly unknown[]) {
  const queryClient = useQueryClient()
  const [failed, setFailed] = useState(false)
  const scope = `items-${tripId}`
  /** What the database is known to hold, and the changes still on their way to it. */
  const saved = useRef<PlanItem[]>([])
  const waiting = useRef<Change[]>([])
  const { mutate } = useMutation({
    mutationKey: [scope],
    scope: { id: scope },
    // Fail straight away when offline instead of looking saved.
    networkMode: 'always',
    mutationFn: (change: Change) => change.save(),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<PlanItem[]>(queryKey, (now) => {
        if (!now) return now
        if (waiting.current.length === 0) saved.current = now
        waiting.current.push(change)
        return change.apply(now)
      })
    },
    onSuccess: (_data, change) => {
      waiting.current = waiting.current.filter((c) => c !== change)
      saved.current = change.apply(saved.current)
      setFailed(false)
    },
    onError: (_error, change) => {
      waiting.current = waiting.current.filter((c) => c !== change)
      queryClient.setQueryData<PlanItem[]>(queryKey, waiting.current.reduce((now, c) => c.apply(now), saved.current))
      setFailed(true)
    },
    // Reload only once nothing is waiting, so an earlier answer does not hide a later edit.
    onSettled: () => {
      if (waiting.current.length === 0) void queryClient.invalidateQueries({ queryKey })
    },
  })

  const editor = useMemo<Omit<PlanEditor, 'skipMeal'>>(() => ({
    add: (item) => mutate({ apply: (i) => addItem(i, item), save: () => insertItem(tripId, item) }),
    update: (id, patch) => mutate({ apply: (i) => updateItem(i, id, patch), save: () => saveItem(id, patch) }),
    remove: (id) => mutate({ apply: (i) => removeItem(i, id), save: () => deleteItem(id) }),
    arrange: (places) => mutate({ apply: (i) => arrangeItems(i, places), save: () => arrangeStops(tripId, places) }),
    move: (id, day, beforeId) => {
      const now = queryClient.getQueryData<PlanItem[]>(queryKey)
      // The list may not show changes made a moment ago, such as a removal that is being undone.
      const isCurrent = queryClient.isMutating({ mutationKey: [scope] }) === 0
      if (isCurrent && now?.some((i) => i.id === id) && moveItem(now, id, day, beforeId) === now) return
      mutate({ apply: (i) => moveItem(i, id, day, beforeId), save: () => moveItemTo(id, day, beforeId) })
    },
  }), [mutate, queryClient, queryKey, scope, tripId])

  return { editor, failed, dismiss: () => setFailed(false) }
}
