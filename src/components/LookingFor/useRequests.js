import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'

export const COLUMNS = 'id,title,category,budget,description,urgency,status,cities,city,detected_city,lat,lng,image_url,image_urls,offer_count,view_count,created_at,expires_at,duration_days,user_id,profiles:user_id(full_name,avatar_url,is_verified)'

export function useOfferedRequests(userId) {
  const [offered, setOffered] = useState(() => new Set())

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    supabase.from('buyer_request_offers').select('request_id').eq('seller_id', userId)
      .then(({ data }) => {
        if (!cancelled) setOffered(new Set((data || []).map((o) => o.request_id)))
      })
    return () => { cancelled = true }
  }, [userId])

  return offered
}

export function useRequests(userId) {
  const [requests, setRequests] = useState([])
  const offered = useOfferedRequests(userId)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const viewed = useRef(new Set())

  const load = useCallback(async () => {
    const { data, error: failed } = await supabase.from('buyer_requests')
      .select(COLUMNS)
      .neq('status', 'fulfilled')
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .order('created_at', { ascending: false })
      .limit(200)
    setError(failed ? failed.message : '')
    if (!failed) setRequests(data || [])
    setLoading(false)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    const channel = supabase.channel('looking-for-feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'buyer_requests' }, load)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [load])

  const trackView = useCallback(async (req) => {
    if (!userId || req.user_id === userId || viewed.current.has(req.id)) return
    viewed.current.add(req.id)
    const { data } = await supabase.rpc('increment_buyer_request_view', { request_id: req.id })
    if (data === true) {
      setRequests((prev) => prev.map((r) => (r.id === req.id ? { ...r, view_count: (r.view_count || 0) + 1 } : r)))
    }
  }, [userId])

  /** Returns false if the database refused the change. */
  const fulfil = useCallback(async (id) => {
    const { error: failed } = await supabase.from('buyer_requests').update({ status: 'fulfilled' }).eq('id', id)
    if (!failed) setRequests((prev) => prev.filter((r) => r.id !== id))
    return !failed
  }, [])

  const remove = useCallback(async (id) => {
    const { error: failed } = await supabase.from('buyer_requests').delete().eq('id', id)
    if (!failed) setRequests((prev) => prev.filter((r) => r.id !== id))
    return !failed
  }, [])

  return { requests, offered, loading, error, load, trackView, fulfil, remove }
}
