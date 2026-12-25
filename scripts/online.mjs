import { execSync } from 'node:child_process'

/** Runs the Supabase tool in this folder's project. */
export const supabase = (command) => execSync(`npx supabase ${command}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 2 ** 28 })
/** The tool may write a note before its answer. */
export const parse = (answer) => JSON.parse(answer.slice(answer.search(/[[{]/)))
export function rows(answer) {
  const parsed = parse(answer)
  return Array.isArray(parsed) ? parsed : parsed.rows
}
