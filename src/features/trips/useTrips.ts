import { useQuery, useQueryClient } from '@tanstack/react-query'
import { forgetOtherTrips } from '../../lib/offline'
import { listTrips } from './api'

export function useTrips(userId: string) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: ['trips', userId],
    queryFn: async () => {
      const trips = await listTrips()
      forgetOtherTrips(queryClient, userId, trips.map((t) => t.id))
      return trips
    },
  })
}
