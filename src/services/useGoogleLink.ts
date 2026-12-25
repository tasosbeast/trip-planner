import { useQuery } from '@tanstack/react-query'
import type { Coords } from '../lib/types'
import { readGooglePlace } from './googlePlace'

/** Opens a pasted Google Maps link. Without one it does nothing. */
export function useGoogleLink(link: string | null, near: Coords | null) {
  return useQuery({
    queryKey: ['places', 'google', link],
    queryFn: ({ signal }) => readGooglePlace(link ?? '', near, signal),
    enabled: link !== null,
    staleTime: Infinity,
    retry: false,
  })
}
