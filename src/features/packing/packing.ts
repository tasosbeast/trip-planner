export type Thing = {
  id: string
  title: string
  /** Who brings it. null is nobody yet. */
  who: string | null
  packed: boolean
}
type Person = { id: string; name: string; left: boolean }
export type Group = { who: string | null; title: string; things: Thing[] }

export type Usual = { title: string; things: string[] }

const USUAL: Usual[] = [
  { title: 'Documents', things: ['Passport or ID', 'Tickets', 'Bank card', 'Travel insurance'] },
  { title: 'Clothes', things: ['Underwear', 'Socks', 'T-shirts', 'Trousers', 'Sleepwear', 'Comfortable shoes'] },
  { title: 'Health and care', things: ['Medicine', 'Toothbrush', 'Toothpaste', 'Deodorant', 'Plasters'] },
  { title: 'Devices', things: ['Phone charger', 'Plug adapter', 'Power bank', 'Headphones'] },
]
/** The coldest and warmest it gets, and whether it is likely to rain. */
export type Conditions = { min: number; max: number; rainy: boolean }

/** Offered whatever the weather, while it is not known. */
function forWeather(conditions: Conditions | null): string[] {
  if (!conditions) return ['Sunscreen', 'Rain jacket']
  const { min, max, rainy } = conditions
  return [
    ...(max >= 22 ? ['Sunscreen'] : []), ...(max >= 27 ? ['Sun hat'] : []),
    ...(rainy ? ['Rain jacket'] : []),
    ...(min < 10 ? ['Warm jacket'] : []), ...(min < 2 ? ['Hat and gloves'] : []),
  ]
}

const plain = (title: string) => title.trim().toLocaleLowerCase()

/** Yours first, then what nobody brings yet, then the others. Things of someone who left need a new person. */
export function groupThings(things: Thing[], people: Person[], me: string): Group[] {
  const here = people.filter((p) => !p.left)
  const owner = ({ who }: Thing) => (here.some((p) => p.id === who) ? who : null)
  return [
    { who: me, title: 'You' },
    { who: null, title: 'Nobody yet' },
    ...here.filter((p) => p.id !== me).map((p) => ({ who: p.id, title: p.name })),
  ]
    .map((group) => ({ ...group, things: things.filter((t) => owner(t) === group.who) }))
    .filter((group) => group.things.length > 0)
}

/** The usual things you do not bring yet. What suits the weather comes first. */
export const usualGroups = (things: Thing[], me: string, conditions: Conditions | null = null): Usual[] =>
  [{ title: conditions ? 'For the weather' : 'For sun and rain', things: forWeather(conditions) }, ...USUAL]
    .map((group) => ({ ...group, things: group.things.filter((title) => !things.some((t) => t.who === me && plain(t.title) === plain(title))) }))
    .filter((group) => group.things.length > 0)
