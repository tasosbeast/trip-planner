import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { supabase } from '../../lib/supabase'

/** Reloads the trip when anyone changes it. The signal itself carries no details. */
export function useLiveTrip(tripId: string, userId: string, enabled: boolean) {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!enabled) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    // Several changes in a row lead to one reload.
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        for (const kind of ['trip', 'bookings', 'skipped-meals', 'members', 'money']) {
          void queryClient.invalidateQueries({ queryKey: [kind, userId, tripId] })
        }
        // Your own unsaved changes stay on screen. They reload the list themselves once saved.
        for (const kind of ['items', 'packing']) {
          if (queryClient.isMutating({ mutationKey: [`${kind}-${tripId}`] }) === 0) void queryClient.invalidateQueries({ queryKey: [kind, userId, tripId] })
        }
      }, 200)
    }
    const channel = supabase.channel(`trip:${tripId}`, { config: { private: true } }).on('broadcast', { event: 'changed' }, refresh)
    void supabase.realtime.setAuth().then(() => {
      if (stopped) return
      // Also after a lost connection, to catch up on what was missed.
      channel.subscribe((status) => { if (status === 'SUBSCRIBED') refresh() })
    })
    return () => {
      stopped = true
      clearTimeout(timer)
      void supabase.removeChannel(channel)
    }
  }, [queryClient, tripId, userId, enabled])
}
