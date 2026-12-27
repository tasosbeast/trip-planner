import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useOnline } from '../lib/offline'
import type { Coords } from '../lib/types'
import { searchPlaces } from './places'

function useDebounced(value: string, ms: number) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}

/** An answer normally comes well before this. */
const SLOW_MS = 2500

/** Searches once typing pauses. An empty text searches nothing. */
export function usePlaceSearch(typed: string, near: Coords | null) {
  const query = useDebounced(typed, 350)
  const area = near && `${near.lat.toFixed(1)},${near.lng.toFixed(1)}`
  const { data, isError, isFetching, isPlaceholderData } = useQuery({
    queryKey: ['places', query.toLowerCase(), area],
    queryFn: ({ signal }) => searchPlaces(query, near, signal),
    enabled: query.length >= 3 && typed.length >= 3,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    retry: false,
  })
  const active = typed.length >= 3
  /** The answer belongs to what is written now, and not to a moment ago. */
  const isCurrent = active && query === typed && !isFetching && !isPlaceholderData
  /** Without a connection the search never starts. */
  const isOffline = !useOnline() && active && !isCurrent
  const isWaiting = active && !isCurrent && !isOffline
  /** What was written when the answer began to take long. */
  const [slow, setSlow] = useState<string | null>(null)
  useEffect(() => {
    if (!isWaiting) return
    const timer = setTimeout(() => setSlow(typed), SLOW_MS)
    return () => clearTimeout(timer)
  }, [isWaiting, typed])
  return { places: active ? data : undefined, isError: active && isError, isOffline, isWaiting, isSlow: isWaiting && slow === typed, isCurrent }
}
