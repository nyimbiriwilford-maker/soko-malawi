import { supabase } from '../lib/supabase'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const OWNERS = [
  ['listings', 'seller_id'],
  ['services', 'provider_id'],
  ['shops', 'owner_id'],
  ['buyer_requests', 'user_id'],
]

/**
 * A chat may open if the two people already have messages, or it starts from a
 * real profile, or from a listing / service / shop / request one of them owns.
 */
export async function canOpenChat(myId, otherId, contextId) {
  if (!UUID.test(otherId || '') || otherId === myId) return false

  const { data: history, error } = await supabase.from('messages').select('id')
    .or(`and(from_user.eq.${myId},to_user.eq.${otherId}),and(from_user.eq.${otherId},to_user.eq.${myId})`)
    .limit(1)
  // Don't lock people out of their chats because of a network error
  if (error || history?.length) return true

  const { data: profile, error: profileError } = await supabase.from('profiles')
    .select('id').eq('id', otherId).maybeSingle()
  if (!profileError && !profile) return false

  if (!contextId) return true
  if (!UUID.test(contextId)) return false

  const results = await Promise.all(OWNERS.map(([table, column]) =>
    supabase.from(table).select(column).eq('id', contextId).maybeSingle()
  ))
  const index = results.findIndex(r => r.data)
  if (index === -1) return results.some(r => r.error)
  const owner = results[index].data[OWNERS[index][1]]
  return owner === otherId || owner === myId
}
