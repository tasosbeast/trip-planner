import type { Leg } from './useLegs'

/** More side by side than this would leave the road altogether. */
export const MAX_LANES = 4

/** From pin to pin, along the roads where they are known. */
export const lineOf = ({ from, to, route }: Pick<Leg, 'from' | 'to' | 'route'>): [number, number][] =>
  [[from.lng, from.lat], ...(route?.line ?? []), [to.lng, to.lat]]

/**
 * Which lane each journey takes, so that none hides another on the same road.
 * Lanes are on the right of the way you go, so there and back never share one.
 */
export function lanes(legs: Pick<Leg, 'id' | 'from' | 'to' | 'route'>[]): Map<string, number> {
  const taken: Set<string>[] = []
  return new Map(legs.map((leg) => {
    const line = lineOf(leg)
    const steps = line.slice(1).map((point, i) => `${line[i]?.join()}>${point.join()}`)
    const free = Array.from({ length: MAX_LANES }, (_, lane) => lane).find((lane) => !steps.some((step) => taken[lane]?.has(step)))
    const lane = free ?? MAX_LANES - 1
    taken[lane] = new Set([...(taken[lane] ?? []), ...steps])
    return [leg.id, lane]
  }))
}
