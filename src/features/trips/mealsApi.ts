import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import type { Meal, SkippedMeal } from '../../lib/types'

async function listSkippedMeals(tripId: string): Promise<SkippedMeal[]> {
  const { data, error } = await supabase.from('skipped_meals').select('day_index, meal').eq('trip_id', tripId)
  if (error) throw error
  return data.map((row) => ({ dayIndex: row.day_index, meal: row.meal as Meal }))
}

async function saveSkipped(tripId: string, { dayIndex, meal }: SkippedMeal, skipped: boolean) {
  const row = { trip_id: tripId, day_index: dayIndex, meal }
  const { error } = skipped
    ? await supabase.from('skipped_meals').upsert(row, { ignoreDuplicates: true })
    : await supabase.from('skipped_meals').delete().match(row)
  if (error) throw error
}

/** Meals marked as not needed. Reminders are a help, so failing to load them never holds up the trip. */
export function useSkippedMeals(userId: string, tripId: string, enabled: boolean) {
  const queryClient = useQueryClient()
  const key = ['skipped-meals', userId, tripId]
  const query = useQuery({ queryKey: key, queryFn: () => listSkippedMeals(tripId), enabled })
  const { mutate, isError, reset } = useMutation({
    scope: { id: `meals-${tripId}` },
    networkMode: 'always',
    mutationFn: ({ change, skipped }: { change: SkippedMeal; skipped: boolean }) => saveSkipped(tripId, change, skipped),
    onMutate: async ({ change, skipped }) => {
      await queryClient.cancelQueries({ queryKey: key })
      queryClient.setQueryData<SkippedMeal[]>(key, (now = []) => {
        const others = now.filter((m) => m.dayIndex !== change.dayIndex || m.meal !== change.meal)
        return skipped ? [...others, change] : others
      })
      return change
    },
    onError: (_error, { change, skipped }) =>
      queryClient.setQueryData<SkippedMeal[]>(key, (now = []) => {
        const others = now.filter((m) => m.dayIndex !== change.dayIndex || m.meal !== change.meal)
        return skipped ? others : [...others, change]
      }),
  })
  const skipMeal = useCallback(
    (dayIndex: number, meal: Meal, skipped: boolean) => mutate({ change: { dayIndex, meal }, skipped }),
    [mutate],
  )
  return { skippedMeals: query.data, isLoading: query.isLoading, skipMeal, failed: isError, dismiss: reset }
}
