/* global console, process */
// Shows what people wrote about the online app, newest first: npm run feedback
// It only reads.
import { rows, supabase } from './online.mjs'

const target = process.argv.includes('--local') ? '--local' : '--remote'
const QUERY = `select f.created_at, f.message, f.page, f.device, p.display_name, u.email from public.feedback f join public.profiles p on p.id = f.user_id join auth.users u on u.id = f.user_id order by f.created_at desc limit 200`
// Someone else wrote this, so nothing in it may steer the terminal.
// eslint-disable-next-line no-control-regex
const plain = (text) => String(text).replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')

try {
  const found = rows(supabase(`db query ${target} --read-only --output-format json "${QUERY}"`))
  console.log(found.length === 0 ? 'No feedback yet.' : `${found.length} so far, newest first.`)
  for (const f of found) {
    const when = new Date(f.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    console.log(`\n${when}  ${plain(f.display_name)} <${plain(f.email)}>\n${plain(f.message)}\n  Page ${plain(f.page)}, ${plain(f.device)}`)
  }
} catch (error) {
  console.error(`The feedback could not be read. ${String(error.stderr || error.message).trim()}`)
  process.exit(1)
}
