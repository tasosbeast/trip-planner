import {
  Bike, Bus, CarFront, CarTaxiFront, Footprints, Plane, Ship, TrainFront, TrainFrontTunnel, TramFront,
  type LucideIcon,
} from 'lucide-react'
import type { Coords, TravelMode } from '../../lib/types'

export const TRAVEL_LABELS: Record<TravelMode, string> = {
  walk: 'Walk', bike: 'Bike', metro: 'Metro', tram: 'Tram', bus: 'Bus',
  train: 'Train', car: 'Car', taxi: 'Taxi', ferry: 'Ferry', plane: 'Flight',
}

const ICONS: Record<TravelMode, LucideIcon> = {
  walk: Footprints, bike: Bike, metro: TrainFrontTunnel, tram: TramFront, bus: Bus,
  train: TrainFront, car: CarFront, taxi: CarTaxiFront, ferry: Ship, plane: Plane,
}

export function TravelIcon({ mode }: { mode: TravelMode }) {
  const Icon = ICONS[mode]
  return <Icon size={16} strokeWidth={2.25} aria-hidden="true" />
}

const GOOGLE_MODES: Record<TravelMode, string | null> = {
  walk: 'walking', bike: 'bicycling', metro: 'transit', tram: 'transit', bus: 'transit',
  train: 'transit', car: 'driving', taxi: 'driving', ferry: 'transit', plane: null,
}

export function directionsUrl(from: Coords | null, to: Coords, mode: TravelMode | null): string {
  const url = new URL('https://www.google.com/maps/dir/?api=1')
  const googleMode = mode && GOOGLE_MODES[mode]
  if (from) url.searchParams.set('origin', `${from.lat},${from.lng}`)
  url.searchParams.set('destination', `${to.lat},${to.lng}`)
  if (googleMode) url.searchParams.set('travelmode', googleMode)
  return url.href
}

/** The place on Google Maps, where its hours and reviews are. */
export const placeUrl = (name: string, address: string | null, coords: Coords | null = null) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: [name, address ?? (coords && `${coords.lat},${coords.lng}`)].filter(Boolean).join(', ') }).toString()}`
