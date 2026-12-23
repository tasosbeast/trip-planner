import { supabase } from '../../lib/supabase'

export type Member = { id: string; name: string; isOwner: boolean; /** Kept so old expenses still name them. */ left: boolean }
export type Invitation = { tripId: string; name: string; startDate: string; endDate: string; invitedBy: string; joined: boolean }

/** Everyone who is or was on the trip, the owner first. */
export async function listMembers(tripId: string): Promise<Member[]> {
  const { data, error } = await supabase
    .from('trip_members')
    .select('user_id, role, left_at, profiles(display_name)')
    .eq('trip_id', tripId)
    .order('joined_at')
  if (error) throw error
  return data
    .map((row) => ({ id: row.user_id, name: row.profiles.display_name, isOwner: row.role === 'owner', left: row.left_at !== null }))
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner))
}

/** When the open link stops working, or null when there is none. Only the owner gets an answer. */
export async function inviteExpiry(tripId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('trip_invites')
    .select('expires_at')
    .eq('trip_id', tripId)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()
  if (error) throw error
  return data?.expires_at ?? null
}

/** The secret goes after the #, which browsers never send to a server or to other sites. */
export async function createInviteLink(tripId: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_invite', { trip: tripId })
  if (error) throw error
  return `${window.location.origin}/join#${data}`
}

export async function revokeInvite(tripId: string): Promise<void> {
  const { error } = await supabase.rpc('revoke_invite', { trip: tripId })
  if (error) throw error
}

/** null when the link no longer works. */
export async function previewInvite(token: string): Promise<Invitation | null> {
  const { data, error } = await supabase.rpc('preview_invite', { token })
  if (error) throw error
  const row = data[0]
  return row
    ? { tripId: row.trip_id, name: row.name, startDate: row.start_date, endDate: row.end_date, invitedBy: row.invited_by, joined: row.joined }
    : null
}

export async function joinTrip(token: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_trip', { token })
  if (error) throw error
  return data
}

export async function leaveTrip(tripId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_trip', { trip: tripId })
  if (error) throw error
}

export async function removeMember(tripId: string, member: string): Promise<void> {
  const { error } = await supabase.rpc('remove_member', { trip: tripId, member })
  if (error) throw error
}
