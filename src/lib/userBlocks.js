import { supabase } from './supabase'

export async function isBlockedBetween(userId, otherUserId) {
  const { data, error } = await supabase.rpc('is_blocked_between', {
    a: userId,
    b: otherUserId,
  })
  if (error) throw error
  return data === true
}

