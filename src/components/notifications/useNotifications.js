import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { getActorId, getListingId } from './content'

const PAGE = 30
const UNDO_MS = 5000

function firstImage(images) {
  if (Array.isArray(images)) return images[0] || null
  if (typeof images !== 'string') return null
  try { return JSON.parse(images)[0] || null } catch { return images }
}

export function useNotifications(userId, unreadOnly) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [profiles, setProfiles] = useState({})
  const [images, setImages] = useState({})
  const [pending, setPending] = useState(null) // ids waiting to be deleted
  const pendingRef = useRef(null)

  const query = useCallback(() => {
    let q = supabase.from('notifications').select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(PAGE)
    if (unreadOnly) q = q.eq('read', false)
    return q
  }, [userId, unreadOnly])

  const refreshCount = useCallback(async () => {
    const { count } = await supabase.from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId).eq('read', false)
    setUnreadCount(count || 0)
  }, [userId])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    query().then(({ data }) => {
      if (cancelled) return
      setItems(data || [])
      setHasMore((data || []).length === PAGE)
      setLoading(false)
      refreshCount()
    })
    return () => { cancelled = true }
  }, [userId, query, refreshCount])

  const loadMore = useCallback(async () => {
    const last = items[items.length - 1]
    if (!last) return
    const { data } = await query().lt('created_at', last.created_at)
    setItems((prev) => [...prev, ...(data || [])])
    setHasMore((data || []).length === PAGE)
  }, [items, query])

  useEffect(() => {
    if (!userId) return
    const channel = supabase.channel('notifications-page')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        ({ eventType, new: row, old }) => {
          if (eventType === 'INSERT') setItems((prev) => [row, ...prev.filter((n) => n.id !== row.id)])
          if (eventType === 'UPDATE') setItems((prev) => prev.map((n) => (n.id === row.id ? row : n)))
          if (eventType === 'DELETE') setItems((prev) => prev.filter((n) => n.id !== old.id))
          refreshCount()
        })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [userId, refreshCount])

  // Photos for people and listings
  useEffect(() => {
    const userIds = [...new Set(items.map(getActorId).filter(Boolean))]
    const listingIds = [...new Set(items.map(getListingId).filter(Boolean))]
    if (userIds.length) {
      supabase.from('profiles').select('id, full_name, avatar_url').in('id', userIds)
        .then(({ data }) => setProfiles(Object.fromEntries((data || []).map((p) => [p.id, p]))))
    }
    if (listingIds.length) {
      supabase.from('listings').select('id, images').in('id', listingIds)
        .then(({ data }) => setImages(Object.fromEntries((data || []).map((l) => [l.id, firstImage(l.images)]))))
    }
  }, [items])

  const markRead = useCallback(async (ids) => {
    if (!ids.length) return
    setItems((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)))
    await supabase.from('notifications').update({ read: true }).in('id', ids)
  }, [refreshCount])

  const markAllRead = useCallback(async () => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
    await supabase.from('notifications').update({ read: true }).eq('user_id', userId).eq('read', false)
  }, [userId])

  const patchData = useCallback((id, patch) => {
    setItems((prev) => prev.map((n) =>
      n.id === id ? { ...n, read: true, data: { ...n.data, ...patch } } : n))
  }, [])

  const commitDelete = useCallback(async () => {
    const current = pendingRef.current
    if (!current) return
    pendingRef.current = null
    clearTimeout(current.timer)
    setItems((prev) => prev.filter((n) => !current.ids.includes(n.id)))
    setPending(null)
    await supabase.from('notifications').delete().in('id', current.ids)
  }, [refreshCount])

  const remove = useCallback((ids) => {
    commitDelete()
    pendingRef.current = { ids, timer: setTimeout(commitDelete, UNDO_MS) }
    setPending(ids)
  }, [commitDelete])

  const undo = useCallback(() => {
    clearTimeout(pendingRef.current?.timer)
    pendingRef.current = null
    setPending(null)
  }, [])

  // Leaving the page finishes a pending delete
  useEffect(() => () => { commitDelete() }, [commitDelete])

  const visible = pending ? items.filter((n) => !pending.includes(n.id)) : items

  return {
    items: visible, loading, hasMore, loadMore, unreadCount, profiles, images,
    markRead, markAllRead, patchData, remove, undo, canUndo: !!pending,
  }
}
