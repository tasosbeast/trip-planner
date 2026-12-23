import { BedDouble } from 'lucide-react'
import type { BookingKind, TravelMode } from '../../lib/types'
import { TravelIcon } from '../plan/travel'

const MODES: Record<Exclude<BookingKind, 'stay'>, TravelMode> = {
  flight: 'plane', train: 'train', bus: 'bus', ferry: 'ferry', car: 'car',
}

export function BookingIcon({ kind }: { kind: BookingKind }) {
  if (kind === 'stay') return <BedDouble size={16} strokeWidth={2.25} aria-hidden="true" />
  return <TravelIcon mode={MODES[kind]} />
}
