import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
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
  return { places: active ? data : undefined, isError: active && isError, isFetching, isCurrent }
}
