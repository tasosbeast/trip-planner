import { supabase } from '../../lib/supabase'

const AT_ONCE = 100

/** Takes the account and everything that is only yours. Trying again after a failure carries on where it stopped. */
export async function deleteAccount(): Promise<void> {
  const { data: paths, error } = await supabase.rpc('my_files')
  if (error) throw error
  // Files first: the storage service deletes them only for someone who still has an account.
  for (let i = 0; i < paths.length; i += AT_ONCE) {
    const { error: fileError } = await supabase.storage.from('trip-files').remove(paths.slice(i, i + AT_ONCE))
    if (fileError) throw fileError
  }
  const { error: accountError } = await supabase.rpc('delete_account')
  if (accountError) throw accountError
}
