import { useQuery } from '@tanstack/react-query'
import type { Coords } from '../lib/types'
import { readGooglePlace } from './googlePlace'

/** Opens a pasted Google Maps link. Without one it does nothing. */
export function useGoogleLink(link: string | null, near: Coords | null) {
  return useQuery({
    queryKey: ['places', 'google', link],
    queryFn: ({ signal }) => readGooglePlace(link ?? '', near, signal),
    enabled: link !== null,
    // Pasting it again asks again, if the search was not answering.
    staleTime: ({ state }) => (state.data?.kind === 'place' && state.data.isUnsearched ? 0 : Infinity),
    retry: false,
  })
}
