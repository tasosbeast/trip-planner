import {
  Bike, Bus, CarFront, CarTaxiFront, Footprints, Plane, Ship, TrainFront, TrainFrontTunnel, TramFront,
  type LucideIcon,
} from 'lucide-react'
import type { TravelMode } from '../../lib/types'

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
