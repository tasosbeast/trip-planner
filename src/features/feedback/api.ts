import { supabase } from '../../lib/supabase'

/** The kind of page, without the trip it is about. */
export const pageKind = (pathname: string) => pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, '…').slice(0, 50)

export async function sendFeedback(message: string): Promise<void> {
  const device = `${window.innerWidth}x${window.innerHeight} ${navigator.userAgent}`.slice(0, 300)
  const { error } = await supabase.from('feedback').insert({ message, page: pageKind(window.location.pathname), device })
  if (error) throw error
}
