/* global console, process */
// Saves the online trips, accounts and ticket files in backups/, which git leaves out: npm run backup
// It only reads from the online project. Docker must be open, because it brings the database tools.
import { execSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

// Who is signed in where. Not needed to bring anything back, and best not lying around.
const LEAVE_OUT = ['sessions', 'refresh_tokens', 'mfa_amr_claims', 'one_time_tokens', 'flow_state', 'audit_log_entries']
const COUNTS = `select (select count(*) from public.trips) as trips, (select count(*) from public.items) as stops,
  (select count(*) from public.bookings) as bookings, (select count(*) from public.expenses) as expenses,
  (select count(*) from storage.objects where bucket_id = 'trip-files') as files`

const supabase = (command) => execSync(`npx supabase ${command}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 2 ** 28 })
const stop = (why) => {
  console.error(why)
  process.exit(1)
}

const now = new Date()
const stamp = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace('T', '_').replaceAll(':', '-')
const folder = `backups/${stamp}`

try {
  execSync('docker info', { stdio: 'ignore' })
} catch {
  stop('Nothing was saved. Open Docker Desktop, wait until it is running, then try again.')
}

try {
  mkdirSync(`${folder}/files`, { recursive: true })
  const answer = supabase(`db query --remote --read-only --output-format json "${COUNTS.replace(/\s+/g, ' ')}"`)
  const parsed = JSON.parse(answer.slice(answer.search(/[[{]/)))
  const counts = (Array.isArray(parsed) ? parsed : parsed.rows)[0]

  supabase(`db dump --remote --data-only --use-copy --exclude ${LEAVE_OUT.map((t) => `auth.${t}`).join(',')} --file ${folder}/data.sql`)
  if (!/^COPY "public"\."trips"/m.test(readFileSync(`${folder}/data.sql`, 'utf8'))) throw new Error('The trips are missing from the saved file.')

  if (Number(counts.files) > 0) supabase(`storage cp --experimental --remote --recursive --jobs 4 ss:///trip-files ${folder}/files`)
  const saved = readdirSync(`${folder}/files`, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length
  if (saved < Number(counts.files)) throw new Error(`Only ${saved} of ${counts.files} ticket files were saved.`)

  const summary = `${Object.entries(counts).map(([what, n]) => `${n} ${what}`).join(', ')}.`
  // Written last: a folder without it was cut short.
  writeFileSync(`${folder}/complete.txt`, `${summary}\nThis holds everyone's trips and accounts, so keep it private.\n`)
  console.log(`Saved in ${folder}: ${summary}`)
  console.log("It holds everyone's trips and accounts, so keep it private.")
} catch (error) {
  rmSync(folder, { recursive: true, force: true })
  stop(`Nothing was saved. ${String(error.stderr || error.message).trim()}`)
}
