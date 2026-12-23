import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Leave, Portion } from './yearOps'

/** Leave in a year and the ones beside it, for trips over New Year. */
export async function listLeave(year: number): Promise<Leave> {
  const { data, error } = await supabase.from('leave_days').select('day, portion').gte('day', `${year - 1}-01-01`).lte('day', `${year + 1}-12-31`)
  if (error) throw error
  return Object.fromEntries(data.map((row) => [row.day, row.portion as Portion]))
}

export async function listAllowances(): Promise<Record<number, number>> {
  const { data, error } = await supabase.from('leave_allowances').select('year, days')
  if (error) throw error
  return Object.fromEntries(data.map((row) => [row.year, Number(row.days)]))
}

export async function saveAllowance(year: number, days: number | null): Promise<void> {
  const { error } = days === null
    ? await supabase.from('leave_allowances').delete().eq('year', year)
    : await supabase.from('leave_allowances').upsert({ year, days })
  if (error) throw error
}

export async function getCountry(userId: string): Promise<string | null> {
  const { data, error } = await supabase.from('profiles').select('country_code').eq('id', userId).single()
  if (error) throw error
  return data.country_code
}

export async function saveCountry(userId: string, code: string | null): Promise<void> {
  const { error } = await supabase.from('profiles').update({ country_code: code }).eq('id', userId)
  if (error) throw error
}

type Change = Record<string, Portion | null>

async function saveLeave(change: Change): Promise<void> {
  const rows = Object.entries(change).flatMap(([day, portion]) => (portion ? [{ day, portion }] : []))
  const cleared = Object.keys(change).filter((day) => !change[day])
  if (rows.length > 0) {
    const { error } = await supabase.from('leave_days').upsert(rows)
    if (error) throw error
  }
  if (cleared.length > 0) {
    const { error } = await supabase.from('leave_days').delete().in('day', cleared)
    if (error) throw error
  }
}

const applyLeave = (leave: Leave, change: Change): Leave =>
  Object.fromEntries(Object.entries({ ...leave, ...change }).flatMap(([day, portion]) => (portion ? [[day, portion]] : [])))

/** Marks days at once, and takes a change back when it cannot be saved. */
export function useLeaveEditor(key: readonly unknown[]) {
  const queryClient = useQueryClient()
  const { mutate, isError, reset } = useMutation({
    mutationKey: ['leave-change'],
    scope: { id: 'leave' },
    networkMode: 'always',
    mutationFn: saveLeave,
    onMutate: async (change: Change) => {
      await queryClient.cancelQueries({ queryKey: key })
      const now = queryClient.getQueryData<Leave>(key) ?? {}
      queryClient.setQueryData<Leave>(key, applyLeave(now, change))
      return Object.fromEntries(Object.keys(change).map((day) => [day, now[day] ?? null])) as Change
    },
    onError: (_error, _change, before) => {
      if (before) queryClient.setQueryData<Leave>(key, (now) => now && applyLeave(now, before))
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: ['leave-change'] }) === 1) void queryClient.invalidateQueries({ queryKey: ['leave'] })
    },
  })
  return { mark: mutate, failed: isError, dismiss: reset }
}
