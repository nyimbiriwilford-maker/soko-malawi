import { supabase } from '../lib/supabase'

// The shop an owner is speaking for in a listing or shop chat, or null
export async function shopIdentity(ownerId, contextId) {
  if (!ownerId || !contextId || contextId === 'undefined') return null
  const { data: listing } = await supabase.from('listings').select('shop_id').eq('id', contextId).maybeSingle()
  const shopId = listing ? listing.shop_id : contextId
  if (!shopId) return null
  const { data: shop } = await supabase.from('shops').select('name, logo_url').eq('id', shopId).eq('owner_id', ownerId).maybeSingle()
  return shop || null
}

// A caller's shop picture, when they are calling under a shop name
export async function shopPicture(ownerId, name) {
  if (!ownerId || !name) return null
  const { data } = await supabase.from('shops').select('logo_url').eq('owner_id', ownerId).eq('name', name).limit(1)
  return data?.[0] ? { logo_url: data[0].logo_url } : null
}
