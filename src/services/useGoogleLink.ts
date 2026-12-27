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

/** What to say about a pasted link. `instead` is what to do when its place has no position here. */
export function linkStatus({ data, isError, isFetching, isPaused }: ReturnType<typeof useGoogleLink>, instead: string): string {
  if (isPaused) return 'Opening a link needs a connection. You can type the name of the place.'
  if (isError) return 'That link could not be opened. Try again, or type the name of the place.'
  if (isFetching) return 'Opening the Google Maps link'
  if (data?.kind === 'directions') return 'That link is for directions. In Google Maps, open the place itself and share that.'
  if (data?.kind === 'unknown') return 'That link does not lead to one place. In Google Maps, open the place itself and share that.'
  if (data?.kind !== 'place') return ''
  return data.isUnsearched ? `Place search is not answering. ${instead}` : data.places.length === 0 ? `Not found on this map. ${instead}` : ''
}
