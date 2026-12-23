export type Coords = { lat: number; lng: number }

export type ItemType = 'sight' | 'food' | 'stay' | 'transport' | 'other'

export type TravelMode =
  | 'walk' | 'bike' | 'metro' | 'tram' | 'bus' | 'train' | 'car' | 'taxi' | 'ferry' | 'plane'

export type PlanItem = {
  id: string
  type: ItemType
  title: string
  /** Days from the trip start; null means it is still an idea. */
  dayIndex: number | null
  position: number
  /** Local time at the destination, HH:MM. */
  time: string | null
  /** How you get here from the previous stop. */
  travelMode: TravelMode | null
  coords: Coords | null
  address: string | null
  visitMinutes: number | null
  link: string | null
  bookingRef: string | null
  notes: string | null
  /** Integer minor units of the trip currency. */
  plannedCost: number | null
}

export type TripSummary = {
  id: string
  name: string
  /** YYYY-MM-DD */
  startDate: string
  endDate: string
  currency: string
  /** Integer minor units of the trip currency. */
  budget: number | null
  ownerId: string
}

export type Trip = TripSummary & { items: PlanItem[] }
