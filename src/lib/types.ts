import type { OpeningHours } from './hours'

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
  hours: OpeningHours | null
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
  /** How many people are on it, where known. */
  people?: number
}

export type BookingKind = 'stay' | 'flight' | 'train' | 'bus' | 'ferry' | 'car'

export type BookingFile = { id: string; path: string; name: string; size: number }

/** A stay or a ticket. It has real dates, so changing the plan never moves a flight. */
export type Booking = {
  id: string
  kind: BookingKind
  title: string
  /** YYYY-MM-DD, and HH:MM local to the place of departure or check-in. */
  startDate: string
  startTime: string | null
  /** Local to the place of arrival or check-out. */
  endDate: string
  endTime: string | null
  from: string | null
  to: string | null
  /** Where a journey starts and ends, to draw it on the map. */
  fromCoords: Coords | null
  toCoords: Coords | null
  /** How you get from the last stop to where the journey leaves. */
  transferMode: TravelMode | null
  address: string | null
  coords: Coords | null
  bookingRef: string | null
  /** Integer minor units of the trip currency. */
  cost: number | null
  link: string | null
  notes: string | null
  files: BookingFile[]
}

export type Meal = 'lunch' | 'dinner'
export type SkippedMeal = { dayIndex: number; meal: Meal }

export type Trip = TripSummary & { items: PlanItem[]; bookings: Booking[]; skippedMeals: SkippedMeal[] }
