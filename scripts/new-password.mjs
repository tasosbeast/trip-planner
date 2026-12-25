/* global console, process, URL */
// Makes a link with which one person chooses a new password: npm run new-password -- their@email
// You never see the password. The secret key is read for this one request, and never shown or saved.
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { parse, supabase } from './online.mjs'

const APP = 'https://trip-planner.tasosbeast.workers.dev'
const local = process.argv.includes('--local')
const email = process.argv.slice(2).find((a) => a.includes('@'))
const stop = (why) => {
  console.error(why)
  process.exit(1)
}

function access() {
  if (local) {
    const status = parse(supabase('status --output json'))
    return { url: status.API_URL, key: status.SECRET_KEY ?? status.SERVICE_ROLE_KEY, app: 'http://localhost:5173' }
  }
  const url = /^VITE_SUPABASE_URL=["']?([^"'\s]+)/m.exec(readFileSync('.env.online', 'utf8'))?.[1]
  // Asks for the project the app uses, whatever this folder is linked to.
  const project = new URL(url).hostname.split('.')[0]
  if (!/^[a-z]{20}$/.test(project)) throw new Error('.env.online does not name a project.')
  const { keys } = parse(supabase(`projects api-keys --remote=${project} --reveal --output-format json`))
  return { url, key: keys.find((k) => k.type === 'secret')?.api_key, app: APP }
}

if (!email) stop('Write the email of the account after the command: npm run new-password -- their@email')
try {
  const { url, key, app } = access()
  if (!key) throw new Error('The project has no secret key.')
  const { data, error } = await createClient(url, key, { auth: { persistSession: false } }).auth.admin.generateLink({ type: 'recovery', email })
  if (error?.code === 'user_not_found') stop(`Nobody has an account with ${email}. Check how it is written.`)
  if (error) throw error
  console.log(`Send this to ${email}, and to nobody else. It works once, for one hour, and any earlier link stops working.\n\n${app}/reset#${data.properties.hashed_token}\n`)
  console.log('Whoever opens it gets into that account, so make sure that it was really them who asked.')
} catch (error) {
  // What the tool answers could hold a key, so only its error text is shown.
  stop(`No link was made. ${String(error.stderr || error.message).trim()}`)
}
