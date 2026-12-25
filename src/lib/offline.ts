import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { onlineManager, QueryClient, type Query } from '@tanstack/react-query'
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client'
import { del, get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'

const STORE = 'trip-planner'
/** An empty cache whose presence lets map areas be saved. Also named in vite.config.ts. */
const MAPS_ALLOWED = 'maps-allowed'
/** Every key of these is [kind, user, trip]. */
const TRIP_KINDS = new Set<unknown>(['trip', 'items', 'bookings', 'skipped-meals', 'members', 'money', 'packing'])
const OTHER_KINDS = new Set<unknown>(['route', 'weather', 'trips', 'trip-overviews', 'leave', 'allowances', 'country', 'countries', 'holidays'])

// The library assumes a connection at first, even when the app is opened without one.
onlineManager.setOnline(navigator.onLine)

const listen = (changed: () => void) => onlineManager.subscribe(changed)
export const useOnline = () => useSyncExternalStore(listen, () => onlineManager.isOnline())

// What was read stays until you sign out, however long you are without a connection.
export const createQueryClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })

/** Only trips and your year are kept on the device: not searches, invitations or anything unsaved. */
export const isKept = ({ queryKey, state }: Pick<Query, 'queryKey' | 'state'>) =>
  state.data !== undefined && (TRIP_KINDS.has(queryKey[0]) || OTHER_KINDS.has(queryKey[0]))

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister: createAsyncStoragePersister({
    key: STORE,
    // Some private windows allow no storage. The app then works as usual, only not offline.
    storage: {
      getItem: (key) => get<string>(key).catch(() => undefined),
      setItem: (key, value: string) => set(key, value).catch(() => {}),
      removeItem: (key) => del(key).catch(() => {}),
    },
  }),
  maxAge: Infinity,
  // Change this when the shape of kept data changes, so old copies are dropped.
  buster: '2',
  dehydrateOptions: { shouldDehydrateQuery: isKept, shouldDehydrateMutation: () => false },
}

/** Drops trips you deleted, left or were removed from. */
export function forgetOtherTrips(queryClient: QueryClient, userId: string, tripIds: string[]) {
  const known = new Set<unknown>(tripIds)
  queryClient.removeQueries({
    predicate: ({ queryKey: [kind, user, trip] }) => TRIP_KINDS.has(kind) && user === userId && !known.has(trip),
  })
}

/** Leaves nothing about your trips on this device, the map areas you looked at included. */
export function forgetEverything(queryClient: QueryClient) {
  queryClient.clear()
  void del(STORE).catch(() => {})
  // A ride under way.
  try { sessionStorage.removeItem('ride') } catch { /* No storage, so nothing to forget. */ }
  if (!('caches' in window)) return
  // The mark goes first. Map areas still on their way are then no longer saved.
  void caches.delete(MAPS_ALLOWED)
    .then(() => Promise.all(['map-style', 'map-tiles'].map((name) => caches.delete(name))))
    .catch(() => {})
}

/** Lets the map areas you look at be saved, while you are signed in. */
export function allowMaps() {
  if ('caches' in window) void caches.open(MAPS_ALLOWED).catch(() => {})
}
