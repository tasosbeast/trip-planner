import { supabase } from '../../lib/supabase'

/** The kind of page, without the trip it is about. */
export const pageKind = (pathname: string) => pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, '…').slice(0, 50)

export async function sendFeedback(message: string): Promise<void> {
  const device = `${window.innerWidth}x${window.innerHeight} ${navigator.userAgent}`.slice(0, 300)
  const { error } = await supabase.from('feedback').insert({ message, page: pageKind(window.location.pathname), device })
  if (error) throw error
}

export type Feedback = { id: string; message: string; page: string; device: string; sentAt: string; name: string; email: string; isNew: boolean }

/** How much is new, or null when this is not who runs the app. */
export async function countNewFeedback(): Promise<number | null> {
  const { data, error } = await supabase.rpc('new_feedback_count')
  if (error) throw error
  return data
}

/** Newest first, or null when this is not who runs the app. The database decides, not this page. */
export async function readFeedback(): Promise<Feedback[] | null> {
  const { data, error } = await supabase.rpc('read_feedback')
  if (error?.code === '42501') return null
  if (error) throw error
  return data.map(({ created_at, is_new, ...rest }) => ({ ...rest, sentAt: created_at, isNew: is_new }))
}

export async function markFeedbackSeen(upTo: string): Promise<void> {
  const { error } = await supabase.rpc('mark_feedback_seen', { up_to: upTo })
  if (error) throw error
}

/** For each step, how many people took it, and how many of those joined in the last seven days. */
export type Numbers = Record<string, { people: number; recent: number }>

/** null when this is not who runs the app. */
export async function readNumbers(): Promise<Numbers | null> {
  const { data, error } = await supabase.rpc('app_numbers')
  if (error?.code === '42501') return null
  if (error) throw error
  return Object.fromEntries(data.map(({ step, people, recent }) => [step, { people, recent }]))
}

const PAGES: [RegExp, string][] = [
  [/^\/$/, 'Your trips'], [/^\/year/, 'Year'], [/budget$/, 'Budget'], [/packing$/, 'Packing list'], [/today$/, 'Today'], [/calendar$/, 'Calendar'], [/^\/trips\//, 'Plan'],
]
export const pageName = (page: string) => PAGES.find(([path]) => path.test(page))?.[1] ?? page

const DEVICES: [RegExp, string][] = [
  [/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android.*Mobile/, 'Android phone'], [/Android/, 'Android tablet'], [/Windows/, 'Windows'], [/Mac OS X/, 'Mac'], [/Linux/, 'Linux'],
]
/** From what the browser says about itself, with the size of the window. */
export function deviceName(device: string): string {
  const name = DEVICES.find(([mark]) => mark.test(device))?.[1] ?? 'Unknown device'
  const size = /^(\d+)x(\d+) /.exec(device)
  return size ? `${name}, ${size[1]} by ${size[2]}` : name
}
