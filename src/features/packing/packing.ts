export type Thing = {
  id: string
  title: string
  /** Who brings it. null is nobody yet. */
  who: string | null
  packed: boolean
}
type Person = { id: string; name: string; left: boolean }
export type Group = { who: string | null; title: string; things: Thing[] }

const USUAL = ['Passport or ID', 'Phone charger', 'Clothes', 'Toothbrush', 'Medicine', 'Plug adapter', 'Sunscreen', 'Rain jacket']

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

/** The usual things you do not bring yet. */
export const usualThings = (things: Thing[], me: string) =>
  USUAL.filter((title) => !things.some((t) => t.who === me && plain(t.title) === plain(title)))
