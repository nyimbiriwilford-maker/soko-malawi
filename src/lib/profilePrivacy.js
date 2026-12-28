import { supabase } from './supabase'

export const PUBLIC_PROFILE_SELECT = 'id, full_name, avatar_url, is_verified, account_type, city, avg_response_seconds, response_sample_count, fast_responder'

export const AUTH_PROFILE_SELECT = `${PUBLIC_PROFILE_SELECT}, cover_url, bio, last_seen, show_online, profile_view_count, seller_level_tier, seller_level_name, updated_at`

export async function fetchMyContact() {
  const { data, error } = await supabase.rpc('get_my_contact')
  if (error) throw error
  const row = Array.isArray(data) ? data[0] : data
  return { email: row?.email || null, phone: row?.phone || null }
}

export async function fetchMyProfilePrivate() {
  const { data, error } = await supabase.rpc('get_my_profile_private')
  if (error) throw error
  return data && typeof data === 'object' && !Array.isArray(data) ? data : {}
}

export async function fetchAuthorizedPhone(userId) {
  if (!userId) return null
  const { data, error } = await supabase.rpc('get_authorized_phone', { p_user_id: userId })
  if (error) return null
  return typeof data === 'string' && data.trim() ? data.trim() : null
}

export async function fetchOrderCounterpartPhone(orderId) {
  if (!orderId) return null
  const { data, error } = await supabase.rpc('get_order_counterpart_phone', { p_order_id: orderId })
  if (error) return null
  return typeof data === 'string' && data.trim() ? data.trim() : null
}

export async function fetchAdminProfilePrivate(userIds) {
  const ids = [...new Set((userIds || []).filter(Boolean))]
  if (!ids.length) return {}
  const { data, error } = await supabase.rpc('admin_profile_private', { p_ids: ids })
  if (error) throw error
  return Object.fromEntries((data || []).map(row => [row.id, row.details || {}]))
}
