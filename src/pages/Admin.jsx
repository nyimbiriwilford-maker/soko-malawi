import { useEffect, useLayoutEffect, useMemo, useState, useRef, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fetchAdminProfilePrivate, fetchMyProfilePrivate } from '../lib/profilePrivacy'
import { isListingFeatured, isJobListing, BANNER_BG_DIRECTIONS, normalizeBannerHex, parseBannerStops, getBannerBackground } from '../utils/homeUtils'
import {
  adminTransitionVerification,
  ADMIN_ACTIONABLE_STATUSES,
  statusLabel,
  adminConfirmPayment,
  adminRejectPayment,
  getPaymentsForRequest,
  enrichAdminVerificationQueue,
  buildAdminPendingActions,
  getAdminVerificationNotifications,
  getVerificationAnomalies,
  adminScanAnomalies,
} from '../lib/verification'
import AdminVerificationDetail from '../components/AdminVerificationDetail'
import AdminVerificationSettings from '../components/AdminVerificationSettings'
import AdminVerifiedSellers from '../components/AdminVerifiedSellers'
import AdminVerificationHub from '../components/AdminVerificationHub'
import AdminVerificationAnomalies from '../components/AdminVerificationAnomalies'
import { uploadToR2, getR2Url, deleteFromR2, r2PathFromUrl } from '../lib/r2'
import MessageReports from '../components/admin/MessageReports'
import AdminSupport from '../components/admin/AdminSupport'
import { HeroBanner, mapBanner } from './Home'

// Module-level throttle for the lazy anomaly scan (≥5 min between runs, no pg_cron)
let _lastAnomalyScanAt = 0

const TABS = ['Dashboard', 'Featured', 'Listings', 'Users', 'Verifications', 'Verify Settings', 'Shop Reports', 'Safety', 'Broadcast', 'Banners', 'Anomalies', 'Support']

export default function Admin() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [tab, setTab] = useState(() => searchParams.get('tab') || 'Dashboard')
  const [listings, setListings] = useState([])
  const [featurePromos, setFeaturePromos] = useState([]) // Phase 5.1 analytics ledger
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [toast, setToast] = useState('')
  const [adminName, setAdminName] = useState('')
  const [freeFeaturedEnabled, setFreeFeaturedEnabled] = useState(true)
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [verifications, setVerifications] = useState([])
  const [verifyLoading, setVerifyLoading] = useState(false)
  const [paymentByRequest, setPaymentByRequest] = useState({}) // requestId -> latest payment
  const [paymentLoading, setPaymentLoading] = useState(null)
  const [selectedVerificationId, setSelectedVerificationId] = useState(() => searchParams.get('request') || null)
  const [verificationView, setVerificationView] = useState('requests') // requests | sellers
  const [adminUserId, setAdminUserId] = useState(null)
  const [adminNotifCount, setAdminNotifCount] = useState(0)
  const [shopReports, setShopReports] = useState([])
  const [reportFilter, setReportFilter] = useState('pending')
  const [reportActionLoading, setReportActionLoading] = useState(null)
  const [userReports, setUserReports] = useState([])
  const [userBlocks, setUserBlocks] = useState([])
  const [safetySubTab, setSafetySubTab] = useState('reports') // reports | blocks
  const [userReportFilter, setUserReportFilter] = useState('open')
  const [safetyActionLoading, setSafetyActionLoading] = useState(null)
  const [broadcastSubject, setBroadcastSubject] = useState('')
  const [broadcastMessage, setBroadcastMessage] = useState('')
  const [broadcasting, setBroadcasting] = useState(false)
  const [broadcastResult, setBroadcastResult] = useState(null)
  const [broadcastFilter, setBroadcastFilter] = useState({ role: 'all', city: '' })
  const [selectedUsers, setSelectedUsers] = useState([])
  const [banners, setBanners] = useState([])
  const [bannerLoading, setBannerLoading] = useState(false)
  const [bannerEditor, setBannerEditor] = useState(null)
  const [bannerSaving, setBannerSaving] = useState(false)
  const [bannerDeleteId, setBannerDeleteId] = useState(null)
  const [bannerDeletingId, setBannerDeletingId] = useState(null)
  const [bannerOrderSaving, setBannerOrderSaving] = useState(false)
  const [bannerAnalytics, setBannerAnalytics] = useState([])
  const [bannerAnalyticsLoading, setBannerAnalyticsLoading] = useState(false)
  const [anomalyCount, setAnomalyCount] = useState(0)
  const [openMsgReports, setOpenMsgReports] = useState(0)

  const loadMsgReportCount = useCallback(async () => {
    if (!adminUserId) return
    const { count, error } = await supabase
      .from('message_reports')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'open')
    if (!error) setOpenMsgReports(count || 0)
  }, [adminUserId])

  // Keep the badge current while the admin panel is open
  useEffect(() => {
    loadMsgReportCount()
    const timer = setInterval(loadMsgReportCount, 30000)
    return () => clearInterval(timer)
  }, [loadMsgReportCount, tab])

  useEffect(() => { init() }, [])

  // Deep-link: /admin?tab=Verifications&request=...
  useEffect(() => {
    const t = searchParams.get('tab')
    const req = searchParams.get('request')
    if (t && TABS.includes(t)) setTab(t)
    if (req) {
      setTab('Verifications')
      setVerificationView('requests')
      setSelectedVerificationId(req)
    }
  }, [searchParams])

  const verificationBadgeCount = useMemo(() => {
    const enriched = enrichAdminVerificationQueue(verifications, paymentByRequest, null)
    const pending = buildAdminPendingActions(enriched)
    return pending.urgent.length + adminNotifCount
  }, [verifications, paymentByRequest, adminNotifCount])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const n = await getAdminVerificationNotifications({ unreadOnly: true, limit: 50 })
        if (!cancelled) setAdminNotifCount((n || []).length)
      } catch {
        if (!cancelled) setAdminNotifCount(0)
      }
    })()
    return () => { cancelled = true }
  }, [verifications.length, tab])

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { navigate('/login'); return }

    let privateProfile
    try {
      privateProfile = await fetchMyProfilePrivate()
    } catch {
      navigate('/'); return
    }
    if (privateProfile?.role !== 'admin') { navigate('/'); return }

    const { data: safeProfile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle()

    setAdminName(safeProfile?.full_name || user.email)
    setAdminUserId(user.id)
    await Promise.all([
      loadListings(),
      loadUsers(),
      loadVerifications(),
      loadShopReports(),
      loadUserSafety(),
      loadSettings(),
      loadBanners(),
      loadBannerAnalytics(),
    ])
    setLoading(false)
  }

  async function loadSettings() {
    const { data } = await supabase.from('app_settings').select('value').eq('key', 'free_featured_enabled').maybeSingle()
    if (data) setFreeFeaturedEnabled(data.value === true)
  }

  async function toggleFreeFeatured() {
    setSettingsLoading(true)
    const next = !freeFeaturedEnabled
    const { error } = await supabase.from('app_settings')
      .update({ value: next, updated_at: new Date().toISOString() })
      .eq('key', 'free_featured_enabled')
    if (error) {
      showToast(`❌ Failed: ${error.message}`)
    } else {
      setFreeFeaturedEnabled(next)
      showToast(next ? '✅ Free featured listing enabled' : '🚫 Free featured listing disabled')
    }
    setSettingsLoading(false)
  }

  async function loadBanners() {
    setBannerLoading(true)
    const { data } = await supabase
      .from('home_banners')
      .select('*')
      .order('priority', { ascending: true })
    if (data) {
      const ids = [...new Set(data.map(b => b.listing_id).filter(Boolean))]
      let listingMap = {}
      if (ids.length) {
        const { data: ldata } = await supabase.from('listings').select('id,title,price,images,status').in('id', ids)
        ;(ldata || []).forEach(l => { listingMap[l.id] = l })
      }
      setBanners(data.map(b => ({ ...b, linked_listing: b.listing_id ? listingMap[b.listing_id] || null : null })))
    }
    setBannerLoading(false)
  }

  async function loadBannerAnalytics() {
    setBannerAnalyticsLoading(true)
    try {
      const { data } = await supabase.rpc('get_banner_performance')
      if (data) setBannerAnalytics(data)
    } catch {
      // analytics table may not exist yet
    }
    setBannerAnalyticsLoading(false)
  }

  async function saveBanner(b) {
    setBannerSaving(true)
    const isNew = !b.id
    const nextPriority = banners.reduce((max, row) => Math.max(max, Number(row.priority) || 0), 0) + 1
    const desktopUrl = b.desktop_image_url || b.image_url || ''
    const desktopKey = r2PathFromUrl(desktopUrl) || b.desktop_image_key || null
    const mobileUrl = b.mobile_image_url || null
    const mobileKey = mobileUrl ? (r2PathFromUrl(mobileUrl) || b.mobile_image_key || null) : null
    const payload = {
      title: b.title || '',
      description: b.description || '',
      image_url: desktopUrl,
      image_key: desktopKey,
      desktop_image_url: desktopUrl || null,
      desktop_image_key: desktopKey,
      mobile_image_url: mobileUrl,
      mobile_image_key: mobileKey,
      button_text: String(b.button_text ?? '').trim(),
      button_link: String(b.button_link || '').trim(),
      background_mode: BANNER_BG_MODES.includes(b.background_mode) ? b.background_mode : 'auto',
      background_color: b.background_color || '#FFFFFF',
      background_color_2: b.background_color_2 || b.background_color || '#FFFFFF',
      background_direction: BANNER_BG_DIRECTIONS.includes(b.background_direction) ? b.background_direction : 'to bottom',
      background_stops: Array.isArray(b.background_stops) && b.background_stops.length ? b.background_stops : null,
      text_color: b.text_color === 'light' ? 'light' : 'dark',
      ...(isNew ? { status: 'active', priority: nextPriority } : {}),
      ...(isNew && adminUserId ? { created_by: adminUserId } : {}),
    }
    const missingColumn = (err) => {
      const msg = err?.message || ''
      let m = msg.match(/Could not find the '([^']+)' column/)
      if (m) return m[1]
      m = msg.match(/column "([^"]+)" does not exist/)
      if (m) return m[1]
      m = msg.match(/column ([a-zA-Z0-9_]+) does not exist/)
      if (m) return m[1]
      return null
    }

    try {
      if (isNew) {
        const res = await supabase.from('home_banners').insert(payload).select('id').single()
        if (res.error) throw res.error
        if (!res.data) throw new Error('Banner was not created.')
      } else {
        const res = await supabase.from('home_banners').update(payload).eq('id', b.id).select('id')
        if (res.error) throw res.error
        if (!res.data?.length) throw new Error('Banner was not updated. Check admin permissions or whether the banner still exists.')
      }
      await loadBanners()
      loadBannerAnalytics()
      setBannerEditor(null)
      showToast(isNew ? 'Banner published' : 'Banner updated')
    } catch (err) {
      const col = missingColumn(err)
      const message = col
        ? `Database column "${col}" is missing from home_banners. Apply supabase/migrations/20261228_banner_colors.sql and supabase/migrations/20261228_banner_background_modes.sql, then reload the schema cache.`
        : (err?.message || String(err))
      console.error('saveBanner failed:', err)
      showToast(`Failed: ${message}`)
      throw new Error(message)
    } finally {
      setBannerSaving(false)
    }
  }

  async function deleteBanner(id) {
    const banner = banners.find(b => b.id === id)
    setBannerDeletingId(id)
    try {
      const { error } = await supabase.from('home_banners').delete().eq('id', id)
      if (error) throw error
      let remaining = banners.filter(b => b.id !== id)
      try {
        const { data: currentRows } = await supabase
          .from('home_banners')
          .select('image_url,desktop_image_url,mobile_image_url,image_key,desktop_image_key,mobile_image_key')
        if (Array.isArray(currentRows)) remaining = currentRows
      } catch (e) {
        console.error('Banner usage check failed, using loaded list:', e)
      }
      const removedKeys = new Set()
      const usedKeys = new Set()
      const collectKeys = (row, target) => {
        for (const field of ['image_url', 'desktop_image_url', 'mobile_image_url']) {
          if (!row?.[field]) continue
          const key = r2PathFromUrl(row[field])
          if (key) target.add(key)
        }
        for (const field of ['image_key', 'desktop_image_key', 'mobile_image_key']) {
          if (row?.[field]) target.add(row[field])
        }
      }
      collectKeys(banner, removedKeys)
      remaining.forEach(row => collectKeys(row, usedKeys))
      for (const key of removedKeys) {
        if (usedKeys.has(key)) continue
        try { await deleteFromR2(key) } catch (e) { console.error('deleteFromR2 failed:', e) }
      }
      setBannerDeleteId(null)
      await loadBanners()
      loadBannerAnalytics()
      showToast('Banner deleted')
    } catch (err) {
      console.error('deleteBanner failed:', err)
      showToast(`Failed: ${err?.message || err}`)
    } finally {
      setBannerDeletingId(null)
    }
  }

  async function moveBanner(id, direction) {
    if (bannerOrderSaving) return
    const ordered = [...banners].sort((a, b) => (Number(a.priority) || 0) - (Number(b.priority) || 0))
    const index = ordered.findIndex(b => b.id === id)
    const targetIndex = index + direction
    if (index < 0 || targetIndex < 0 || targetIndex >= ordered.length) return
    const reordered = [...ordered]
    ;[reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]]
    const originalPriority = new Map(ordered.map(b => [b.id, Number(b.priority) || 0]))
    const updates = reordered
      .map((b, i) => ({ id: b.id, priority: i + 1 }))
      .filter(u => originalPriority.get(u.id) !== u.priority)
    setBannerOrderSaving(true)
    try {
      const results = await Promise.all(updates.map(u => supabase.from('home_banners').update({ priority: u.priority }).eq('id', u.id)))
      const failed = results.find(r => r.error)
      if (failed) throw failed.error
      await loadBanners()
      loadBannerAnalytics()
      showToast('Banner order updated')
    } catch (err) {
      console.error('moveBanner failed:', err)
      showToast(`Failed: ${err?.message || err}`)
    } finally {
      setBannerOrderSaving(false)
    }
  }

  async function toggleBannerStatus(id, current) {
    const next = current === 'active' ? 'inactive' : 'active'
    try {
      const { error } = await supabase.from('home_banners').update({ status: next }).eq('id', id)
      if (error) throw error
      await loadBanners()
      loadBannerAnalytics()
      showToast(next === 'active' ? 'Banner activated' : 'Banner deactivated')
    } catch (err) {
      console.error('toggleBannerStatus failed:', err)
      showToast(`Failed: ${err?.message || err}`)
    }
  }

 async function loadListings() {
  const { data, error } = await supabase
    .from('listings')
    .select('id, title, price, city, category, images, status, featured, is_featured, featured_until, seller_id, created_at, promoted_until')
    .order('created_at', { ascending: false })
  if (error) console.error('Listings error:', error)

  // Phase 2.2: derive featured from featured_until > now()
  const list = (data || []).filter(l => !isJobListing(l)).map(l => ({ ...l, is_featured: isListingFeatured(l) }))
  const sellerIds = [...new Set(list.map(l => l.seller_id).filter(Boolean))]
  if (sellerIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url')
      .in('id', sellerIds)
    const profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p]))
    list.forEach(l => { l.profiles = profileMap[l.seller_id] || null })
  }

  // Featured promotions ledger (full) for analytics + per-card latest promo
  const { data: allPromos } = await supabase
    .from('listing_promotions')
    .select('id, listing_id, price_mwk, started_at, expires_at, status, tx_ref, created_at')
    .eq('promotion_type', 'featured')
    .order('created_at', { ascending: false })
    .limit(3000)

  const promos = allPromos || []
  setFeaturePromos(promos)

  const promoMap = {}
  promos.forEach(p => {
    // Most recent per listing (list ordered created_at desc)
    if (!promoMap[p.listing_id]) promoMap[p.listing_id] = p
  })
  list.forEach(l => {
    const p = promoMap[l.id]
    if (p) {
      l.promo_price = p.price_mwk
      l.promo_started_at = p.started_at
      l.promo_expires_at = p.expires_at
      l.promo_status = p.status
      if (p.started_at && p.expires_at) {
        const days = Math.round((new Date(p.expires_at) - new Date(p.started_at)) / 86400000)
        l.promo_duration_days = days
      }
    }
  })

  setListings(list)
}

async function loadVerifications() {
  let rows = []
  // Progressive selects — FK embed names differ by environment; never leave admin blank
  const attempts = [
    { sel: '*, profiles!seller_id(full_name, avatar_url, city)', order: 'created_at' },
    { sel: '*', order: 'created_at' },
    { sel: 'id, seller_id, status, payment_method, payment_ref, amount_due, amount_paid, currency, admin_note, additional_info_message, rejection_reason, submitted_at, reviewed_at, under_review_at, payment_confirmed_at, created_at, updated_at, meta, notes', order: 'created_at' },
  ]
  for (const a of attempts) {
    const { data, error } = await supabase
      .from('verification_requests')
      .select(a.sel)
      .order(a.order, { ascending: false })
      .limit(300)
    if (!error && data) {
      rows = data
      break
    }
  }

  const ids = [...new Set(rows.map((r) => r.seller_id).filter(Boolean))]
  if (ids.length) {
    const [{ data: safeProfiles }, privateMap] = await Promise.all([
      supabase.from('profiles').select('id, full_name, avatar_url, city').in('id', ids),
      fetchAdminProfilePrivate(ids).catch(() => ({})),
    ])
    const profileMap = Object.fromEntries((safeProfiles || []).map((p) => [p.id, p]))
    rows = rows.map((r) => {
      const base = r.profiles || profileMap[r.seller_id] || {}
      const details = privateMap[r.seller_id] || {}
      return {
        ...r,
        profiles: r.seller_id ? { id: r.seller_id, ...base, ...details } : null,
      }
    })
  }

  setVerifications(rows)

  // Load latest payment per request (prefer confirmed)
  const map = {}
  await Promise.all(
    rows.slice(0, 80).map(async (r) => {
      try {
        const pays = await getPaymentsForRequest(r.id, {
          paymentRef: r.payment_ref,
          sellerId: r.seller_id,
        })
        if (pays?.[0]) map[r.id] = pays[0]
      } catch { /* migration optional */ }
    })
  )
  // Also load awaiting_confirmation globally for admin queue
  try {
    const { data: openPays } = await supabase
      .from('verification_payments')
      .select('*')
      .in('payment_status', ['awaiting_confirmation', 'initiated', 'pending'])
      .order('created_at', { ascending: false })
      .limit(50)
    ;(openPays || []).forEach((p) => {
      if (p.request_id && !map[p.request_id]) map[p.request_id] = p
      else if (p.request_id) {
        // prefer awaiting_confirmation
        const cur = map[p.request_id]
        if (p.payment_status === 'awaiting_confirmation') map[p.request_id] = p
        else if (!cur) map[p.request_id] = p
      }
    })
  } catch { /* table may not exist yet */ }
  setPaymentByRequest(map)
}

async function loadShopReports() {
  const { data, error } = await supabase
    .from('shop_reports')
    .select('*, shops(name, slug, logo_url)')
    .order('created_at', { ascending: false })
  if (error) console.error('Shop reports error:', error)
  setShopReports(data || [])
}

async function loadUserSafety() {
  // User abuse reports
  try {
    const { data: reports, error } = await supabase
      .from('user_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    if (error) throw error

    const ids = new Set()
    ;(reports || []).forEach(r => {
      if (r.reporter_id) ids.add(r.reporter_id)
      if (r.reported_user_id) ids.add(r.reported_user_id)
    })
    let profileMap = {}
    if (ids.size > 0) {
      const idList = [...ids]
      const [{ data: profs }, privateMap] = await Promise.all([
        supabase.from('profiles').select('id, full_name, avatar_url, city').in('id', idList),
        fetchAdminProfilePrivate(idList).catch(() => ({})),
      ])
      profileMap = Object.fromEntries((profs || []).map(p => [p.id, { ...p, ...(privateMap[p.id] || {}) }]))
    }

    // Attach the reported listing (title/thumb) for listing reports
    const listingIds = [...new Set((reports || []).map(r => r.listing_id).filter(Boolean))]
    const listingMap = {}
    if (listingIds.length > 0) {
      try {
        const { data: listingRows } = await supabase
          .from('listings')
          .select('id, title, images, status, seller_id')
          .in('id', listingIds.slice(0, 200))
        for (const l of listingRows || []) listingMap[l.id] = l
      } catch (e) { console.warn('Report listings lookup failed:', e) }
    }

    setUserReports((reports || []).map(r => ({
      ...r,
      reporter: profileMap[r.reporter_id] || null,
      reported: profileMap[r.reported_user_id] || null,
      listing: r.listing_id ? (listingMap[r.listing_id] || null) : null,
    })))
  } catch (e) {
    console.error('User reports error:', e)
    setUserReports([])
  }

  // User blocks
  try {
    const { data: blocks, error } = await supabase
      .from('user_blocks')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    if (error) throw error

    const ids = new Set()
    ;(blocks || []).forEach(b => {
      if (b.blocker_id) ids.add(b.blocker_id)
      if (b.blocked_id) ids.add(b.blocked_id)
    })
    let profileMap = {}
    if (ids.size > 0) {
      const idList = [...ids]
      const [{ data: profs }, privateMap] = await Promise.all([
        supabase.from('profiles').select('id, full_name, avatar_url, city').in('id', idList),
        fetchAdminProfilePrivate(idList).catch(() => ({})),
      ])
      profileMap = Object.fromEntries((profs || []).map(p => [p.id, { ...p, ...(privateMap[p.id] || {}) }]))
    }
    setUserBlocks((blocks || []).map(b => ({
      ...b,
      blocker: profileMap[b.blocker_id] || null,
      blocked: profileMap[b.blocked_id] || null,
    })))
  } catch (e) {
    console.error('User blocks error:', e)
    setUserBlocks([])
  }
}

async function handleUserReportAction(id, status) {
  setSafetyActionLoading(id)
  try {
    const note = status === 'dismissed' ? (window.prompt('Admin note (optional):') || null) : null
    const patch = {
      status,
      resolved_at: new Date().toISOString(),
    }
    // admin_note may not exist on all schemas
    if (note) patch.admin_note = note
    let { error } = await supabase.from('user_reports').update(patch).eq('id', id)
    if (error && /admin_note/i.test(error.message || '')) {
      delete patch.admin_note
      ;({ error } = await supabase.from('user_reports').update(patch).eq('id', id))
    }
    if (error) throw error
    setUserReports(rs => rs.map(r => r.id === id ? { ...r, ...patch } : r))
    showToast(status === 'resolved' || status === 'reviewed' ? '✅ Report resolved' : '✕ Report dismissed')
  } catch (e) {
    showToast(`❌ ${e.message || 'Update failed'}`)
  } finally {
    setSafetyActionLoading(null)
  }
}

// Admin actions on the LISTING behind a report (Safety → User reports)
async function handleReportedListingAction(reportId, listingId, action) {
  if (!listingId) return
  if (action === 'delete' && !window.confirm('Delete this listing permanently?')) return
  setSafetyActionLoading(reportId)
  try {
    let patch = null
    if (action === 'deactivate') {
      const { error } = await supabase.from('listings').update({ status: 'inactive' }).eq('id', listingId)
      if (error) throw error
      patch = { status: 'inactive' }
      showToast('🚫 Listing deactivated')
    } else if (action === 'activate') {
      const { error } = await supabase.from('listings').update({ status: 'published' }).eq('id', listingId)
      if (error) throw error
      patch = { status: 'published' }
      showToast('✅ Listing reactivated')
    } else if (action === 'delete') {
      const { error } = await supabase.from('listings').delete().eq('id', listingId)
      if (error) throw error
      patch = { deleted: true }
      showToast('🗑️ Listing deleted')
    }
    if (patch) {
      setUserReports(rs => rs.map(r => r.id === reportId
        ? { ...r, listing: r.listing ? { ...r.listing, ...patch } : r.listing }
        : r))
    }
  } catch (e) {
    showToast(`❌ ${e.message || 'Action failed'}`)
  } finally {
    setSafetyActionLoading(null)
  }
}

async function adminUnblockUser(blockId, blockedId) {
  setSafetyActionLoading(blockId)
  try {
    // Prefer RPC if available for the blocker side; admin can delete the row
    const { error } = await supabase.from('user_blocks').delete().eq('id', blockId)
    if (error) throw error
    setUserBlocks(bs => bs.filter(b => b.id !== blockId))
    showToast('✅ Block removed')
  } catch (e) {
    showToast(`❌ ${e.message || 'Could not remove block'}`)
  } finally {
    setSafetyActionLoading(null)
  }
}

async function handleReportAction(id, status) {
  setReportActionLoading(id)
  const note = status === 'dismissed' ? (window.prompt('Note (optional):') || null) : null
  await supabase.from('shop_reports').update({
    status,
    admin_note: note,
    reviewed_at: new Date().toISOString(),
  }).eq('id', id)
  setShopReports(rs => rs.map(r => r.id === id ? { ...r, status, admin_note: note } : r))
  showToast(status === 'reviewed' ? '✅ Marked as reviewed' : '✕ Report dismissed')
  setReportActionLoading(null)
}

async function handleVerify(id, status, note = '') {
  setVerifyLoading(id)
  try {
    // Prefer helpers that notify seller (need-info / approve / reject)
    if (status === 'additional_info_required') {
      const { adminRequestMoreInfo } = await import('../lib/verification')
      await adminRequestMoreInfo(id, note || 'Please provide the requested documents.')
    } else if (status === 'approved') {
      const { adminApproveVerification } = await import('../lib/verification')
      await adminApproveVerification(id, note || null, { force: true })
    } else if (status === 'rejected') {
      const { adminRejectVerification } = await import('../lib/verification')
      await adminRejectVerification(id, note || 'Request rejected')
    } else {
      try {
        await adminTransitionVerification(id, status, note || null)
      } catch {
        await supabase.from('verification_requests').update({
          status,
          admin_note: note || null,
          additional_info_message: status === 'additional_info_required' ? (note || null) : undefined,
          rejection_reason: status === 'rejected' ? (note || null) : null,
          reviewed_at: new Date().toISOString(),
          under_review_at: status === 'under_review' ? new Date().toISOString() : undefined,
        }).eq('id', id)
      }
    }

    setVerifications(vs => vs.map(v => v.id === id
      ? {
          ...v,
          status,
          admin_note: note || v.admin_note,
          additional_info_message: status === 'additional_info_required' ? (note || v.additional_info_message) : v.additional_info_message,
          rejection_reason: status === 'rejected' ? (note || null) : v.rejection_reason,
        }
      : v
    ))
    showToast(
      status === 'approved' ? '✅ Seller verified!'
        : status === 'rejected' ? '❌ Request rejected'
          : status === 'additional_info_required' ? 'ℹ️ Additional info requested — seller notified'
            : `Status → ${statusLabel(status)}`
    )
  } catch (e) {
    showToast(e.message || 'Verification update failed')
  }
  setVerifyLoading(null)
}

function isVerificationActionable(status) {
  return ADMIN_ACTIONABLE_STATUSES.includes(status) || status === 'pending'
}

async function handleConfirmPayment(requestId) {
  const pay = paymentByRequest[requestId]
  if (!pay?.id) {
    showToast('No payment record found for this request')
    return
  }
  const note = window.prompt('Admin notes (optional):') || null
  setPaymentLoading(pay.id)
  try {
    const confirmed = await adminConfirmPayment(pay.id, note, true)
    setPaymentByRequest((m) => ({ ...m, [requestId]: confirmed }))
    await loadVerifications()
    showToast('✅ Payment confirmed — request advanced if applicable')
  } catch (e) {
    showToast(e.message || 'Could not confirm payment')
  }
  setPaymentLoading(null)
}

async function handleRejectPayment(requestId) {
  const pay = paymentByRequest[requestId]
  if (!pay?.id) {
    showToast('No payment record found')
    return
  }
  const note = window.prompt('Why reject this payment?') || 'Payment rejected'
  setPaymentLoading(pay.id)
  try {
    const rejected = await adminRejectPayment(pay.id, note)
    setPaymentByRequest((m) => ({ ...m, [requestId]: rejected }))
    showToast('Payment marked failed')
  } catch (e) {
    showToast(e.message || 'Could not reject payment')
  }
  setPaymentLoading(null)
}

function getBroadcastFiltered() {
  return users.filter(u => {
    const matchRole = broadcastFilter.role === 'all' || u.role === broadcastFilter.role
    const matchCity = !broadcastFilter.city || (u.city || '').toLowerCase().includes(broadcastFilter.city.toLowerCase())
    return matchRole && matchCity
  })
}

function toggleSelectUser(id) {
  setSelectedUsers(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
}

function toggleSelectAll() {
  const filtered = getBroadcastFiltered()
  const allSelected = filtered.every(u => selectedUsers.includes(u.id))
  if (allSelected) setSelectedUsers([])
  else setSelectedUsers(filtered.map(u => u.id))
}

async function handleBroadcast() {
  if (!broadcastSubject.trim() || !broadcastMessage.trim()) {
    showToast('Please fill in subject and message')
    return
  }
  if (selectedUsers.length === 0) {
    showToast('Select at least one user')
    return
  }
  if (!window.confirm(`Send this email to ${selectedUsers.length} selected user(s)?`)) return

  setBroadcasting(true)
  setBroadcastResult(null)

  try {
    const { data, error } = await supabase.functions.invoke('broadcast-email', {
      body: { subject: broadcastSubject.trim(), message: broadcastMessage.trim(), userIds: selectedUsers }
    })
    if (error) throw error
    setBroadcastResult({ success: true, sent: data?.sent || selectedUsers.length })
showToast(`✅ Email sent to ${data?.sent || selectedUsers.length} users`)
    setSelectedUsers([])
  } catch (err) {
    setBroadcastResult({ success: false, error: err.message })
    showToast('❌ Failed to send emails')
  } finally {
    setBroadcasting(false)
  }
}

async function loadUsers() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, avatar_url, city, account_type')
  if (error) console.error('Users error:', error)
  const ids = (data || []).map((u) => u.id)
  const privateMap = await fetchAdminProfilePrivate(ids).catch(() => ({}))
  setUsers((data || []).map((u) => ({ ...u, ...(privateMap[u.id] || {}) })))
}
  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login')
  }

  function showToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(''), 2500)
  }

  /**
   * Phase 1.3 — Admin feature control via RPC only.
   * Never writes is_featured / featured / promoted_until from the client.
   * Sellers cannot call these RPCs (is_admin() enforced server-side).
   */
  async function toggleFeatured(listing) {
    setToggling(listing.id)
    try {
      if (!listing.is_featured) {
        const daysInput = window.prompt('Feature this listing for how many days?', '14')
        const days = parseInt(daysInput, 10)
        if (!daysInput || !days || days <= 0) return

        const { error } = await supabase.rpc('admin_set_listing_featured', {
          p_listing_id: listing.id,
          p_duration_days: days,
        })
        if (error) throw error

        showToast(`Featured for ${days} days ⭐`)
        await loadListings()
      } else {
        const { error } = await supabase.rpc('admin_unset_listing_featured', {
          p_listing_id: listing.id,
        })
        if (error) throw error

        showToast('Removed from featured')
        await loadListings()
      }
    } catch (e) {
      showToast(`❌ ${e?.message || 'Feature update failed'}`)
    } finally {
      setToggling(null)
    }
  }

  async function toggleStatus(listing) {
    const next = listing.status === 'published' ? 'inactive' : 'published'
    await supabase.from('listings').update({ status: next }).eq('id', listing.id)
    setListings(ls => ls.map(l => l.id === listing.id ? { ...l, status: next } : l))
    showToast(`Listing ${next === 'published' ? 'activated ✓' : 'deactivated'}`)
  }

  async function deleteListing(id) {
    if (!window.confirm('Delete this listing permanently?')) return
    await supabase.from('listings').delete().eq('id', id)
    setListings(ls => ls.filter(l => l.id !== id))
    showToast('Listing deleted')
  }

  async function toggleAccess(u) {
    const next = !u.is_disabled
    const { data, error } = await supabase.rpc('admin_set_user_flags', {
      p_user_id: u.id,
      p_role: u.role || 'user',
      p_is_disabled: next,
    })
    if (error) {
      showToast(`❌ Failed: ${error.message}`)
      return
    }
    const updated = Array.isArray(data) ? data[0] : data
    const isDisabled = updated?.is_disabled ?? next
    setUsers(us => us.map(x => x.id === u.id ? { ...x, is_disabled: isDisabled } : x))
    showToast(isDisabled ? `🚫 ${u.full_name || 'User'} access disabled` : `✅ ${u.full_name || 'User'} access restored`)
  }

  async function toggleRole(u) {
    const next = u.role === 'admin' ? 'user' : 'admin'
    const { data, error } = await supabase.rpc('admin_set_user_flags', {
      p_user_id: u.id,
      p_role: next,
      p_is_disabled: !!u.is_disabled,
    })
    if (error) {
      showToast(`❌ Failed: ${error.message}`)
      return
    }
    const updated = Array.isArray(data) ? data[0] : data
    const role = updated?.role ?? next
    setUsers(us => us.map(x => x.id === u.id ? { ...x, role } : x))
    showToast(`${u.full_name || 'User'} is now ${role}`)
  }

  // Home publishes as `published`; some rows use `active`. Treat both as live.
  const isLiveStatus = (s) => s === 'published' || s === 'active'

  const stats = {
    total: listings.length,
    active: listings.filter(l => isLiveStatus(l.status)).length,
    featured: listings.filter(l => l.is_featured).length,
    inactive: listings.filter(l => l.status === 'inactive' || l.status === 'draft').length,
    users: users.length,
    admins: users.filter(u => u.role === 'admin').length,
  }

  const featuredListings = listings.filter(l => l.is_featured)
  const unfeaturedListings = listings.filter(l => !l.is_featured && isLiveStatus(l.status))

  // Phase 5.1 — featured listing analytics (from ledger + active windows)
  const featuredAnalytics = useMemo(() => {
    const now = Date.now()
    const in48h = now + 48 * 3600 * 1000
    const in7d = now + 7 * 24 * 3600 * 1000

    const paidSuccess = featurePromos.filter(
      p => (p.status === 'active' || p.status === 'expired') && Number(p.price_mwk || 0) > 0,
    )
    const revenue = paidSuccess.reduce((sum, p) => sum + Number(p.price_mwk || 0), 0)

    const freeAll = featurePromos.filter(
      p => Number(p.price_mwk || 0) === 0 && (p.status === 'active' || p.status === 'expired'),
    )
    const freeActive = featurePromos.filter(
      p => p.status === 'active' && Number(p.price_mwk || 0) === 0,
    )
    const paidActive = featurePromos.filter(
      p => p.status === 'active' && Number(p.price_mwk || 0) > 0,
    )

    // Failed activations: paid pending that failed/cancelled/expired without activating
    const failed = featurePromos.filter(
      p => Number(p.price_mwk || 0) > 0 && (p.status === 'failed' || p.status === 'cancelled'),
    )
    // Still pending paid (stuck / abandoned checkout)
    const pendingPaid = featurePromos.filter(
      p => p.status === 'pending' && Number(p.price_mwk || 0) > 0,
    )

    const activeCount = featuredListings.length
    const expiringSoon = featuredListings.filter(l => {
      const end = l.featured_until || l.promoted_until || l.promo_expires_at
      if (!end) return false
      const t = new Date(end).getTime()
      return t > now && t <= in48h
    })
    const expiringWeek = featuredListings.filter(l => {
      const end = l.featured_until || l.promoted_until || l.promo_expires_at
      if (!end) return false
      const t = new Date(end).getTime()
      return t > now && t <= in7d
    })

    return {
      revenue,
      paidActivations: paidSuccess.length,
      activeCount,
      expiringSoon: expiringSoon.length,
      expiringWeek: expiringWeek.length,
      freeActive: freeActive.length,
      paidActive: paidActive.length,
      freeAllTime: freeAll.length,
      failedActivations: failed.length,
      pendingPaid: pendingPaid.length,
      expiringList: expiringSoon
        .slice()
        .sort((a, b) => {
          const ta = new Date(a.featured_until || a.promoted_until || 0).getTime()
          const tb = new Date(b.featured_until || b.promoted_until || 0).getTime()
          return ta - tb
        })
        .slice(0, 8),
    }
  }, [featurePromos, featuredListings])

  const filteredListings = listings.filter(l => {
    const matchSearch = !search ||
      l.title?.toLowerCase().includes(search.toLowerCase()) ||
      l.city?.toLowerCase().includes(search.toLowerCase()) ||
      l.profiles?.full_name?.toLowerCase().includes(search.toLowerCase())
    let matchStatus = true
    if (statusFilter === 'active') matchStatus = isLiveStatus(l.status)
    else if (statusFilter === 'inactive') matchStatus = l.status === 'inactive' || l.status === 'draft'
    else if (statusFilter !== 'all') matchStatus = l.status === statusFilter
    return matchSearch && matchStatus
  })

  if (loading) return (
    <div style={S.loadWrap}>
      <div style={S.spinner} />
      <p style={{ color: '#888', marginTop: 12, fontSize: 13 }}>Loading admin panel…</p>
    </div>
  )

  const openUserReportCount = userReports.filter(r =>
    !r.status || r.status === 'open' || r.status === 'pending'
  ).length
  const TAB_ICONS = {
    Dashboard: '📊', Featured: '⭐', Listings: '📦', Users: '👥',
    Verifications: '✅', 'Verify Settings': '⚙️', 'Shop Reports': '🚩',
    Safety: '🛡️', Broadcast: '📣', Banners: '🖼️',
  }

  return (
    <div style={S.shell}>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg) } }
        @keyframes fadeUp { from { opacity:0; transform:translateY(8px) } to { opacity:1; transform:none } }
        * { box-sizing: border-box; }
        body { margin: 0; }
        .row-hover:hover { background: #f8faf9 !important; }
        .tab-btn:hover { background: #f0f5f2 !important; }
        .act-btn:hover { opacity: 0.75; }
        .nav-item:hover { background: rgba(255,255,255,0.08) !important; }
        .feat-card:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(0,0,0,0.1); }
        input:focus { border-color: #1a7a4a !important; outline: none; }
        select:focus { outline: none; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #d0dbd4; border-radius: 10px; }
      `}</style>

      {/* ── Toast ── */}
      {toast && <div style={S.toast}>{toast}</div>}

      {/* ── Sidebar ── */}
      <aside style={S.sidebar}>
        <div style={S.sidebarTop}>
          <div style={S.brand}>
            <div style={S.brandIcon}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                <polyline points="9 22 9 12 15 12 15 22" fill="none" stroke="#fff" strokeWidth="1.5"/>
              </svg>
            </div>
            <div>
              <div style={S.brandName}>SokoMW</div>
              <div style={S.brandBadge}>ADMIN PANEL</div>
            </div>
          </div>

          <nav style={{ marginTop: 32 }}>
            <div style={S.navLabel}>MAIN MENU</div>
            {TABS.filter(t => !['Banners'].includes(t)).map(t => (
              <button
                key={t}
                className="nav-item"
                onClick={() => setTab(t)}
                style={{
                  ...S.navItem,
                  ...(tab === t ? S.navItemActive : {}),
                }}
              >
                <span style={{ fontSize: 16 }}>{TAB_ICONS[t]}</span>
                {t}
                {t === 'Featured' && (
                  <span style={S.navPill}>{stats.featured}</span>
                )}
               {t === 'Users' && (
  <span style={S.navPill}>{stats.users}</span>
)}
{t === 'Verifications' && verificationBadgeCount > 0 && (
  <span style={{ ...S.navPill, background: '#dc2626' }}>
    {verificationBadgeCount}
  </span>
)}
{t === 'Shop Reports' && shopReports.filter(r => r.status === 'pending').length > 0 && (
  <span style={{ ...S.navPill, background: '#dc2626' }}>
    {shopReports.filter(r => r.status === 'pending').length}
  </span>
)}
{t === 'Safety' && (openUserReportCount + openMsgReports) > 0 && (
  <span style={{ ...S.navPill, background: '#dc2626' }}>
    {openUserReportCount + openMsgReports}
  </span>
)}
              </button>
            ))}
            <div style={{ ...S.navLabel, marginTop: 20 }}>MARKETING</div>
            <button
              className="nav-item"
              onClick={() => setTab('Banners')}
              style={{
                ...S.navItem,
                ...(tab === 'Banners' ? S.navItemActive : {}),
              }}
            >
              <span style={{ fontSize: 16 }}>{TAB_ICONS['Banners']}</span>
              Home Banners
              {banners.filter(b => b.status === 'active').length > 0 && (
                <span style={S.navPill}>{banners.filter(b => b.status === 'active').length}</span>
              )}
            </button>
          </nav>
        </div>

        <div style={S.sidebarBottom}>
          <div style={S.adminCard}>
            <div style={S.adminAvatar}>
              {(adminName[0] || 'A').toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={S.adminName}>{adminName}</div>
              <div style={S.adminRole}>Super Admin</div>
            </div>
          </div>
          <button style={S.logoutBtn} onClick={handleLogout}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            Sign out
          </button>
        </div>
      </aside>

      {/* ── Main ── */}
      <div style={S.main}>

        {/* Topbar */}
        {tab !== 'Banners' && (
        <div style={S.topbar}>
          <div>
            <div style={S.topbarTitle}>{tab}</div>
            <div style={S.topbarSub}>
              {tab === 'Dashboard' && 'Platform overview'}
              {tab === 'Featured' && 'Control homepage spotlight'}
              {tab === 'Listings' && `${filteredListings.length} listings`}
              {tab === 'Users' && `${stats.users} accounts`}
              {tab === 'Verifications' && 'Review seller applications'}
              {tab === 'Verify Settings' && 'Fees, docs, methods & analytics'}
            </div>
          </div>
          {(tab === 'Listings') && (
            <div style={S.searchBar}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
                stroke="#aaa" strokeWidth="2.5" strokeLinecap="round">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              <input
                style={S.searchInput}
                placeholder="Search listings…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <select
                style={S.filterSelect}
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
              >
                <option value="all">All</option>
                <option value="active">Active / Published</option>
                <option value="inactive">Inactive / Draft</option>
                <option value="sold">Sold</option>
                <option value="published">Published only</option>
              </select>
            </div>
        )}
        </div>
        )}

        {tab === 'Banners' && (
          <div style={{ flex: 1, height: '100dvh', overflowY: 'auto', padding: 24, animation: 'fadeUp 0.25s ease' }}>
            <div style={{ width: '100%', maxWidth: 1100, margin: '0 auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#0f1410', letterSpacing: '-0.3px' }}>Banners</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#9ca3af' }}>/ {banners.length} banners</div>
                </div>
                <button type="button"
                  onClick={() => setBannerEditor({})}
                  style={{
                    height: 40, background: '#1a7a4a', color: '#fff', border: 'none',
                    borderRadius: 10, padding: '0 16px', fontSize: 13, fontWeight: 700,
                    cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                    fontFamily: "'DM Sans', system-ui, sans-serif", whiteSpace: 'nowrap',
                  }}
                >
                  + New Banner
                </button>
              </div>
                <div style={S.tableCard}>
                  <div style={S.tableHeader}>
                    <div style={S.tableTitle}>Homepage Banners</div>
                  </div>
                  {bannerLoading ? (
                    <div style={{ padding: 40, textAlign: 'center', color: '#999', fontSize: 13 }}>Loading...</div>
                  ) : banners.length === 0 ? (
                    <div style={{ padding: 40, textAlign: 'center', color: '#aaa', fontSize: 13 }}>
                      No banners yet.
                      <div style={{ marginTop: 12 }}>
                        <button type="button" onClick={() => setBannerEditor({})}
                          style={{ padding: '8px 14px', borderRadius: 10, border: '1px solid #d0ddd5', background: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                        >Create banner</button>
                      </div>
                    </div>
                  ) : (
                    <table style={S.table}>
                      <thead>
                        <tr>
                          <th style={S.th}>Image</th>
                          <th style={S.th}>Order</th>
                          <th style={S.th}>Banner</th>
                          <th style={S.th}>Status</th>
                          <th style={S.th}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {banners.map((b, index) => (
                          <tr key={b.id} style={S.tr}>
                            <td style={S.td}>
                              {(b.desktop_image_url || b.image_url || b.mobile_image_url) ? (
                                <img src={b.desktop_image_url || b.image_url || b.mobile_image_url} alt="" style={{ width: 76, height: 46, objectFit: 'cover', borderRadius: 8 }} />
                              ) : (
                                <div style={{ width: 76, height: 46, background: '#f3f4f6', borderRadius: 8 }} />
                              )}
                            </td>
                            <td style={S.td}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{
                                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                  minWidth: 24, height: 24, padding: '0 6px', borderRadius: 7,
                                  background: '#f3f4f6', fontWeight: 800, fontSize: 12,
                                }}>{index + 1}</span>
                                <ActionBtn
                                  bg="#f3f4f6" color="#555"
                                  onClick={() => moveBanner(b.id, -1)}
                                  disabled={index === 0 || bannerOrderSaving}
                                  title="Move up"
                                >↑</ActionBtn>
                                <ActionBtn
                                  bg="#f3f4f6" color="#555"
                                  onClick={() => moveBanner(b.id, 1)}
                                  disabled={index === banners.length - 1 || bannerOrderSaving}
                                  title="Move down"
                                >↓</ActionBtn>
                              </div>
                            </td>
                            <td style={S.td}>
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#111', maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {b.title?.replace(/\n/g, ' ')}
                              </div>
                              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2, maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {b.description}
                              </div>
                              {isOldBanner(b) && (
                                <span style={{ marginTop: 5, display: 'inline-block', fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: '#fef3c7', color: '#92400e' }}>
                                  Old
                                </span>
                              )}
                            </td>
                            <td style={S.td}>
                              <StatusBadge status={bannerStatusLabel(b)} />
                            </td>
                            <td style={S.td}>
                              {bannerDeleteId === b.id ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: 12, fontWeight: 700, color: '#b91c1c' }}>Delete?</span>
                                  <button type="button"
                                    onClick={() => deleteBanner(b.id)}
                                    disabled={bannerDeletingId === b.id}
                                    style={{ padding: '5px 10px', borderRadius: 8, border: 'none', background: '#dc2626', color: '#fff', fontSize: 12, fontWeight: 700, cursor: bannerDeletingId === b.id ? 'default' : 'pointer' }}
                                  >{bannerDeletingId === b.id ? 'Deleting…' : 'Delete'}</button>
                                  <button type="button"
                                    onClick={() => setBannerDeleteId(null)}
                                    disabled={bannerDeletingId === b.id}
                                    style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #d0ddd5', background: '#fff', color: '#555', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                                  >Cancel</button>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                  <ActionBtn
                                    bg="#f3f4f6" color="#555"
                                    onClick={() => setBannerEditor(b)}
                                    title="Edit"
                                  >✏️</ActionBtn>
                                  <button type="button"
                                    onClick={() => toggleBannerStatus(b.id, b.status)}
                                    title={b.status === 'active' ? 'Turn off' : 'Turn on'}
                                    style={{
                                      height: 30, minWidth: 42, padding: '0 9px', borderRadius: 8, border: 'none', cursor: 'pointer',
                                      background: b.status === 'active' ? '#e6f4ec' : '#f3f4f6',
                                      color: b.status === 'active' ? '#1a7a4a' : '#6b7280',
                                      fontSize: 11, fontWeight: 800, fontFamily: 'inherit',
                                    }}
                                  >{b.status === 'active' ? 'ON' : 'OFF'}</button>
                                  <ActionBtn
                                    bg="#fee2e2" color="#dc2626"
                                    onClick={() => setBannerDeleteId(b.id)}
                                    title="Delete"
                                  >🗑️</ActionBtn>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div style={{ ...S.tableCard, marginTop: 24 }}>
                  <div style={S.tableHeader}>
                    <div style={S.tableTitle}>Banner Performance</div>
                  </div>
                  {bannerAnalyticsLoading ? (
                    <div style={{ padding: 40, textAlign: 'center', color: '#999', fontSize: 13 }}>Loading...</div>
                  ) : bannerAnalytics.length === 0 ? (
                    <div style={{ padding: 40, textAlign: 'center', color: '#aaa', fontSize: 13 }}>
                      No analytics data yet. Banner metrics appear after visitors view banners.
                    </div>
                  ) : (
                    <table style={S.table}>
                      <thead>
                        <tr>
                          <th style={S.th}>Banner</th>
                          <th style={{ ...S.th, textAlign: 'right' }}>Impressions</th>
                          <th style={{ ...S.th, textAlign: 'right' }}>Clicks</th>
                          <th style={{ ...S.th, textAlign: 'right' }}>CTR</th>
                          <th style={{ ...S.th, textAlign: 'right' }}>7d Impressions</th>
                          <th style={{ ...S.th, textAlign: 'right' }}>7d Clicks</th>
                          <th style={{ ...S.th, textAlign: 'right' }}>7d CTR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bannerAnalytics.map(a => (
                          <tr key={a.banner_id} style={S.tr}>
                            <td style={S.td}>
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#111' }}>{a.title?.replace(/\n/g, ' ')}</div>
                            </td>
                            <td style={{ ...S.td, textAlign: 'right', fontSize: 13, fontWeight: 700, color: '#111' }}>
                              {Number(a.total_impressions).toLocaleString()}
                            </td>
                            <td style={{ ...S.td, textAlign: 'right', fontSize: 13, fontWeight: 700, color: '#111' }}>
                              {Number(a.total_clicks).toLocaleString()}
                            </td>
                            <td style={{ ...S.td, textAlign: 'right' }}>
                              <span style={{
                                fontSize: 13, fontWeight: 700,
                                color: Number(a.ctr) > 3 ? '#1a7a4a' : Number(a.ctr) > 1 ? '#b45309' : '#6b7280',
                              }}>
                                {Number(a.ctr).toFixed(2)}%
                              </span>
                            </td>
                            <td style={{ ...S.td, textAlign: 'right', fontSize: 13, color: '#374151' }}>
                              {Number(a.last_7d_impressions).toLocaleString()}
                            </td>
                            <td style={{ ...S.td, textAlign: 'right', fontSize: 13, color: '#374151' }}>
                              {Number(a.last_7d_clicks).toLocaleString()}
                            </td>
                            <td style={{ ...S.td, textAlign: 'right' }}>
                              <span style={{
                                fontSize: 13, fontWeight: 600,
                                color: Number(a.last_7d_ctr) > 3 ? '#1a7a4a' : Number(a.last_7d_ctr) > 1 ? '#b45309' : '#6b7280',
                              }}>
                                {Number(a.last_7d_ctr).toFixed(2)}%
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

            {bannerEditor !== null && (
              <div style={{ marginTop: 16 }}>
                <BannerEditor
                  key={bannerEditor?.id || 'new'}
                  banner={bannerEditor}
                  onSave={saveBanner}
                  onCancel={() => setBannerEditor(null)}
                  saving={bannerSaving}
                />
              </div>
            )}
            </div>
          </div>
        )}

        {/* ══ TAB: DASHBOARD ══ */}
        {tab === 'Dashboard' && (
          <div style={S.content}>
            <div style={S.statsGrid}>
              {[
                { label: 'Total Listings', value: stats.total, color: '#1a7a4a', bg: '#e6f4ec', icon: '📦' },
                { label: 'Active Listings', value: stats.active, color: '#1d4ed8', bg: '#dbeafe', icon: '✅' },
                { label: 'Featured', value: stats.featured, color: '#b45309', bg: '#fef3c7', icon: '⭐' },
                { label: 'Feature revenue', value: `MWK ${Number(featuredAnalytics.revenue || 0).toLocaleString()}`, color: '#15803d', bg: '#dcfce7', icon: '💰' },
                { label: 'Expiring (48h)', value: featuredAnalytics.expiringSoon, color: '#c2410c', bg: '#ffedd5', icon: '⏳' },
                { label: 'Failed features', value: featuredAnalytics.failedActivations, color: '#dc2626', bg: '#fee2e2', icon: '❌' },
                { label: 'Total Users', value: stats.users, color: '#7c3aed', bg: '#ede9fe', icon: '👥' },
                { label: 'Inactive', value: stats.inactive, color: '#dc2626', bg: '#fee2e2', icon: '⛔' },
                { label: 'Admins', value: stats.admins, color: '#0f766e', bg: '#ccfbf1', icon: '🛡️' },
              ].map(s => (
                <div key={s.label} style={{ ...S.statCard, background: s.bg }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>{s.icon}</div>
                  <div style={{
                    ...S.statVal,
                    color: s.color,
                    fontSize: typeof s.value === 'string' && String(s.value).length > 10 ? 20 : 32,
                  }}>{s.value}</div>
                  <div style={{ ...S.statLabel, color: s.color + 'aa' }}>{s.label}</div>
                </div>
              ))}
            </div>

            {/* Recent listings */}
            <div style={S.tableCard}>
              <div style={S.tableHeader}>
                <div style={S.tableTitle}>Recent Listings</div>
                <button style={S.viewAllBtn} onClick={() => setTab('Listings')}>View all →</button>
              </div>
              <table style={S.table}>
                <thead>
                  <tr style={S.thead}>
                    <th style={S.th}>Listing</th>
                    <th style={S.th}>Price</th>
                    <th style={S.th}>City</th>
                    <th style={S.th}>Status</th>
                    <th style={S.th}>Featured</th>
                  </tr>
                </thead>
                <tbody>
                  {listings.slice(0, 8).map(l => (
                    <tr key={l.id} className="row-hover" style={S.tr}>
                      <td style={S.td}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={S.thumbBox}>
                            {l.images?.[0]
                              ? <img src={l.images[0]} alt="" style={S.thumbImg} />
                              : <span style={{ fontSize: 16 }}>📦</span>}
                          </div>
                          <div>
                            <div style={S.listingTitle}>{l.title}</div>
                            <div style={S.listingMeta}>{l.category}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ ...S.td, fontWeight: 700, color: '#1a7a4a', fontSize: 13 }}>
                        MWK {Number(l.price || 0).toLocaleString()}
                      </td>
                      <td style={S.td}><span style={S.cityBadge}>{l.city}</span></td>
                      <td style={S.td}><StatusBadge status={l.status} /></td>
                      <td style={S.td}>
                        {l.is_featured
                          ? <span style={{ ...S.badge, background: '#fef3c7', color: '#b45309' }}>⭐ Yes</span>
                          : <span style={{ color: '#ccc', fontSize: 13 }}>—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ══ TAB: FEATURED ══ */}
        {tab === 'Featured' && (
          <div style={S.content}>
            {/* Phase 5.1 — Featured analytics (same stat card language as Dashboard) */}
            <div style={S.statsGrid}>
              {[
                {
                  label: 'Feature revenue',
                  value: `MWK ${Number(featuredAnalytics.revenue || 0).toLocaleString()}`,
                  color: '#1a7a4a',
                  bg: '#e6f4ec',
                  icon: '💰',
                  sub: `${featuredAnalytics.paidActivations} paid activations`,
                },
                {
                  label: 'Active featured',
                  value: featuredAnalytics.activeCount,
                  color: '#b45309',
                  bg: '#fef3c7',
                  icon: '⭐',
                  sub: `${featuredAnalytics.paidActive} paid · ${featuredAnalytics.freeActive} free`,
                },
                {
                  label: 'Expiring soon',
                  value: featuredAnalytics.expiringSoon,
                  color: '#c2410c',
                  bg: '#ffedd5',
                  icon: '⏳',
                  sub: `${featuredAnalytics.expiringWeek} within 7 days`,
                },
                {
                  label: 'Free vs paid (active)',
                  value: `${featuredAnalytics.freeActive} / ${featuredAnalytics.paidActive}`,
                  color: '#7c3aed',
                  bg: '#ede9fe',
                  icon: '🆓',
                  sub: `${featuredAnalytics.freeAllTime} free all-time`,
                },
                {
                  label: 'Failed activations',
                  value: featuredAnalytics.failedActivations,
                  color: '#dc2626',
                  bg: '#fee2e2',
                  icon: '❌',
                  sub: `${featuredAnalytics.pendingPaid} paid still pending`,
                },
                {
                  label: 'Available to feature',
                  value: unfeaturedListings.length,
                  color: '#0f766e',
                  bg: '#ccfbf1',
                  icon: '➕',
                  sub: 'Live listings not featured',
                },
              ].map(s => (
                <div key={s.label} style={{ ...S.statCard, background: s.bg }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>{s.icon}</div>
                  <div style={{ ...S.statVal, color: s.color, fontSize: typeof s.value === 'string' && s.value.length > 8 ? 22 : 32 }}>
                    {s.value}
                  </div>
                  <div style={{ ...S.statLabel, color: s.color + 'aa' }}>{s.label}</div>
                  {s.sub && (
                    <div style={{ fontSize: 11, fontWeight: 600, color: s.color + '99', marginTop: 6 }}>
                      {s.sub}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {featuredAnalytics.expiringList.length > 0 && (
              <div style={{ ...S.tableCard, marginBottom: 20 }}>
                <div style={S.tableHeader}>
                  <div style={S.tableTitle}>Expiring within 48 hours</div>
                  <span style={{ fontSize: 12, color: '#9ca3af', fontWeight: 600 }}>
                    {featuredAnalytics.expiringSoon} listing{featuredAnalytics.expiringSoon === 1 ? '' : 's'}
                  </span>
                </div>
                <table style={S.table}>
                  <thead>
                    <tr style={S.thead}>
                      <th style={S.th}>Listing</th>
                      <th style={S.th}>Seller</th>
                      <th style={S.th}>Expires</th>
                      <th style={S.th}>Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {featuredAnalytics.expiringList.map(l => {
                      const end = l.featured_until || l.promoted_until || l.promo_expires_at
                      const isFree = !(Number(l.promo_price) > 0)
                      return (
                        <tr key={l.id} className="row-hover" style={S.tr}>
                          <td style={S.td}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div style={S.thumbBox}>
                                {l.images?.[0]
                                  ? <img src={l.images[0]} alt="" style={S.thumbImg} />
                                  : <span style={{ fontSize: 16 }}>⭐</span>}
                              </div>
                              <div style={S.listingTitle}>{l.title}</div>
                            </div>
                          </td>
                          <td style={S.td}>
                            <span style={S.listingMeta}>{l.profiles?.full_name || '—'}</span>
                          </td>
                          <td style={{ ...S.td, fontWeight: 700, color: '#c2410c', fontSize: 12 }}>
                            {end ? new Date(end).toLocaleString() : '—'}
                          </td>
                          <td style={S.td}>
                            <span style={{
                              ...S.badge,
                              background: isFree ? '#ede9fe' : '#e6f4ec',
                              color: isFree ? '#7c3aed' : '#1a7a4a',
                            }}>
                              {isFree ? 'Free' : `Paid · MWK ${Number(l.promo_price).toLocaleString()}`}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: '#fff', border: '1px solid #e8f0ec', borderRadius: 14,
              padding: '16px 20px', marginBottom: 20,
            }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#111' }}>Free First Featured Listing</div>
                <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>
                  {freeFeaturedEnabled
                    ? 'New sellers get their first featured listing for free.'
                    : 'The free first-feature perk is currently turned off for all sellers.'}
                </div>
              </div>
              <button
                onClick={toggleFreeFeatured}
                disabled={settingsLoading}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  background: freeFeaturedEnabled ? '#e6f4ec' : '#fee2e2',
                  color: freeFeaturedEnabled ? '#1a7a4a' : '#dc2626',
                  border: 'none', borderRadius: 10, padding: '10px 18px',
                  fontSize: 13, fontWeight: 700, cursor: settingsLoading ? 'not-allowed' : 'pointer',
                  fontFamily: "'DM Sans', system-ui, sans-serif",
                }}
              >
                {settingsLoading ? <div style={S.miniSpinner} /> : (freeFeaturedEnabled ? '✓ Enabled — Turn Off' : '✕ Disabled — Turn On')}
              </button>
            </div>

            <SectionLabel icon="⭐" text={`Currently Featured (${featuredListings.length})`} />
            {featuredListings.length === 0
              ? <EmptyBox text="No featured listings yet." />
              : <div style={S.featGrid}>
                  {featuredListings.map(l => (
                    <FeatCard key={l.id} listing={l} featured toggling={toggling === l.id}
                      onToggle={() => toggleFeatured(l)} onView={() => navigate('/listing/' + l.id)} />
                  ))}
                </div>
            }

            <div style={{ marginTop: 28 }} />
            <SectionLabel icon="➕" text={`Available to Feature (${unfeaturedListings.length})`} />
            {unfeaturedListings.length === 0
              ? <EmptyBox text="All live (published/active) listings are already featured." />
              : <div style={S.featGrid}>
                  {unfeaturedListings.map(l => (
                    <FeatCard key={l.id} listing={l} featured={false} toggling={toggling === l.id}
                      onToggle={() => toggleFeatured(l)} onView={() => navigate('/listing/' + l.id)} />
                  ))}
                </div>
            }
          </div>
        )}

        {/* ══ TAB: LISTINGS ══ */}
        {tab === 'Listings' && (
          <div style={S.content}>
            <div style={S.tableCard}>
              <table style={S.table}>
                <thead>
                  <tr style={S.thead}>
                    <th style={S.th}>Listing</th>
                    <th style={S.th}>Seller</th>
                    <th style={S.th}>Price</th>
                    <th style={S.th}>City</th>
                    <th style={S.th}>Status</th>
                    <th style={S.th}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredListings.map(l => (
                    <tr key={l.id} className="row-hover" style={S.tr}>
                      <td style={S.td}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={S.thumbBox}>
                            {l.images?.[0]
                              ? <img src={l.images[0]} alt="" style={S.thumbImg} />
                              : <span style={{ fontSize: 16 }}>📦</span>}
                          </div>
                          <div>
                            <div style={S.listingTitle}>{l.title}</div>
                            <div style={S.listingMeta}>{l.category}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ ...S.td, fontSize: 13, color: '#555' }}>
                        {l.profiles?.full_name || '—'}
                      </td>
                      <td style={{ ...S.td, fontWeight: 700, color: '#1a7a4a', fontSize: 13 }}>
                        MWK {Number(l.price || 0).toLocaleString()}
                      </td>
                      <td style={S.td}><span style={S.cityBadge}>{l.city}</span></td>
                      <td style={S.td}><StatusBadge status={l.status} /></td>
                      <td style={S.td}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <ActionBtn
                            title={l.is_featured ? 'Unfeature' : 'Feature'}
                            bg={l.is_featured ? '#fef3c7' : '#f3f4f6'}
                            color={l.is_featured ? '#b45309' : '#aaa'}
                            disabled={toggling === l.id}
                            onClick={() => toggleFeatured(l)}
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24"
                              fill={l.is_featured ? '#b45309' : 'none'}
                              stroke="currentColor" strokeWidth="2.2">
                              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                            </svg>
                          </ActionBtn>
                          <ActionBtn
                            title={l.status === 'published' ? 'Deactivate' : 'Activate'}
                            bg={l.status === 'published' ? '#e6f4ec' : '#fee2e2'}
                            color={l.status === 'published' ? '#1a7a4a' : '#dc2626'}
                            onClick={() => toggleStatus(l)}
                          >
                            {l.status === 'published'
                              ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
                              : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                            }
                          </ActionBtn>
                          <ActionBtn
                            title="Feature on banner"
                            bg="#e6f4ec" color="#1a7a4a"
                            onClick={() => {
                              setBannerEditor({
                                title: l.title || '',
                                description: l.category || '',
                                desktop_image_url: l.images?.[0] || '',
                                mobile_image_url: '',
                                button_link: `/listing/${l.id}`,
                                button_text: 'View product',
                              })
                              setTab('Banners')
                            }}
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                              <rect x="3" y="3" width="18" height="18" rx="2" />
                              <path d="M3 9h18" />
                            </svg>
                          </ActionBtn>
                          <ActionBtn
                            title="Delete"
                            bg="#fee2e2" color="#dc2626"
                            onClick={() => deleteListing(l.id)}
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                              <polyline points="3 6 5 6 21 6"/>
                              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                            </svg>
                          </ActionBtn>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredListings.length === 0 && (
                    <tr><td colSpan={6} style={{ padding: 32, textAlign: 'center', color: '#aaa', fontSize: 13 }}>
                      No listings match your search.
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}


        {/* ══ TAB: USERS ══ */}
        {tab === 'Verifications' && (
  <div style={S.content}>
    {/* Sub-nav: requests vs verified seller management */}
    <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
      <button
        type="button"
        onClick={() => setVerificationView('requests')}
        style={{
          padding: '8px 16px', borderRadius: 10, border: 'none', cursor: 'pointer',
          fontSize: 13, fontWeight: 800, fontFamily: 'inherit',
          background: verificationView === 'requests' ? '#1a7a4a' : '#fff',
          color: verificationView === 'requests' ? '#fff' : '#555',
          boxShadow: '0 1px 0 rgba(0,0,0,0.04)',
          borderWidth: 1, borderStyle: 'solid', borderColor: verificationView === 'requests' ? '#1a7a4a' : '#e8f0ec',
        }}
      >
        Requests & payments
        {verificationBadgeCount > 0 && (
          <span style={{
            marginLeft: 8,
            background: verificationView === 'requests' ? 'rgba(255,255,255,0.25)' : '#fee2e2',
            color: verificationView === 'requests' ? '#fff' : '#b91c1c',
            fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 999,
          }}>
            {verificationBadgeCount}
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={() => setVerificationView('sellers')}
        style={{
          padding: '8px 16px', borderRadius: 10, border: 'none', cursor: 'pointer',
          fontSize: 13, fontWeight: 800, fontFamily: 'inherit',
          background: verificationView === 'sellers' ? '#1a7a4a' : '#fff',
          color: verificationView === 'sellers' ? '#fff' : '#555',
          boxShadow: '0 1px 0 rgba(0,0,0,0.04)',
          borderWidth: 1, borderStyle: 'solid', borderColor: verificationView === 'sellers' ? '#1a7a4a' : '#e8f0ec',
        }}
      >
        Manage verified sellers
      </button>
    </div>

    {verificationView === 'sellers' && (
      <AdminVerifiedSellers
        adminName={adminName}
        onToast={showToast}
        onOpenRequest={(id) => {
          setVerificationView('requests')
          setSelectedVerificationId(id)
        }}
      />
    )}

    {verificationView === 'requests' && (
    <>
    <AdminVerificationHub
      verifications={verifications}
      paymentByRequest={paymentByRequest}
      selectedId={selectedVerificationId}
      adminName={adminName}
      verifyLoading={verifyLoading}
      paymentLoading={paymentLoading}
      onSelect={(id) => setSelectedVerificationId(id)}
      onRefresh={() => loadVerifications()}
      onOpenSettings={() => setTab('Verify Settings')}
      onOpenSellers={() => setVerificationView('sellers')}
      onConfirmPayment={(id) => handleConfirmPayment(id)}
      onRejectPayment={(id) => handleRejectPayment(id)}
      onQuickApprove={(id) => handleVerify(id, 'approved')}
      onQuickNeedInfo={(id) => {
        const note = window.prompt('What additional info do you need?') || ''
        if (!note) return
        handleVerify(id, 'additional_info_required', note)
      }}
      onQuickReject={(id) => {
        const note = window.prompt('Rejection reason:') || ''
        if (!note.trim()) {
          showToast('Rejection reason is required')
          return
        }
        handleVerify(id, 'rejected', note)
      }}
    />

    {selectedVerificationId && (
      <AdminVerificationDetail
        requestId={selectedVerificationId}
        adminName={adminName}
        adminId={adminUserId}
        onClose={() => {
          setSelectedVerificationId(null)
          if (searchParams.get('request')) {
            const next = new URLSearchParams(searchParams)
            next.delete('request')
            setSearchParams(next, { replace: true })
          }
        }}
        onUpdated={() => {
          loadVerifications()
        }}
      />
    )}
    </>
    )}
  </div>
)}

{tab === 'Verify Settings' && (
  <AdminVerificationSettings
    adminName={adminName}
    onToast={showToast}
  />
)}

{tab === 'Support' && <AdminSupport />}
{tab === 'Safety' && (
  <div style={S.content}>
    <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
      {[
        { key: 'reports', label: `User reports (${userReports.length})` },
        { key: 'blocks', label: `Blocks (${userBlocks.length})` },
        { key: 'messages', label: openMsgReports > 0 ? `🔴 Message reports (${openMsgReports} new)` : 'Message reports' },
      ].map(s => (
        <button
          key={s.key}
          type="button"
          onClick={() => setSafetySubTab(s.key)}
          style={{
            padding: '8px 16px',
            borderRadius: 20,
            border: 'none',
            cursor: 'pointer',
            fontSize: 12,
            fontWeight: 700,
            background: safetySubTab === s.key ? '#1a7a4a' : '#f0f5f2',
            color: safetySubTab === s.key ? '#fff' : '#555',
          }}
        >
          {s.label}
        </button>
      ))}
      <button
        type="button"
        onClick={() => loadUserSafety()}
        style={{
          marginLeft: 'auto',
          padding: '8px 14px',
          borderRadius: 10,
          border: '1px solid #d0dbd4',
          background: '#fff',
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
          color: '#1a7a4a',
        }}
      >
        Refresh
      </button>
    </div>

    {safetySubTab === 'messages' && <MessageReports onChange={loadMsgReportCount} />}

    {safetySubTab === 'reports' && (
      <div style={S.tableCard}>
        <div style={S.tableHeader}>
          <div style={S.tableTitle}>User reports</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {['all', 'open', 'resolved', 'dismissed'].map(f => (
              <button
                key={f}
                type="button"
                onClick={() => setUserReportFilter(f)}
                style={{
                  padding: '4px 12px',
                  borderRadius: 20,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 700,
                  background: userReportFilter === f ? '#1a7a4a' : '#f0f5f2',
                  color: userReportFilter === f ? '#fff' : '#555',
                }}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        {userReports
          .filter(r => {
            const st = r.status || 'open'
            if (userReportFilter === 'all') return true
            if (userReportFilter === 'open') return st === 'open' || st === 'pending'
            return st === userReportFilter
          })
          .map(r => (
            <div
              key={r.id}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 14,
                padding: '14px 20px',
                borderBottom: '1px solid #f0f5f2',
              }}
            >
              <div style={{ ...S.userAvatar, flexShrink: 0 }}>
                {r.reported?.avatar_url
                  ? <img src={r.reported.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { e.currentTarget.style.display = 'none' }} />
                  : (r.reported?.full_name || '?')[0].toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#111' }}>
                  {r.reported?.full_name || 'Unknown user'}
                  {r.reported_user_id && (
                    <span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 500, marginLeft: 8 }}>
                      {String(r.reported_user_id).slice(0, 8)}…
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11, color: '#dc2626', marginTop: 2, fontWeight: 700, textTransform: 'capitalize' }}>
                  🚩 {(r.reason || 'report').replace(/_/g, ' ')}
                </div>
                {/* Reported listing (when the report targets a product) */}
                {r.listing_id && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, padding: '6px 8px', background: '#f8faf9', borderRadius: 8, maxWidth: 420 }}>
                    {r.listing?.images?.[0]
                      ? <img src={r.listing.images[0]} alt="" style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }} />
                      : <span style={{ width: 32, height: 32, borderRadius: 6, background: '#e6f4ec', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, flexShrink: 0 }}>📦</span>}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#111', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r.listing ? r.listing.title : 'Listing unavailable'}
                        {!r.listing && <span style={{ fontSize: 10.5, color: '#9ca3af', fontWeight: 500 }}> (may have been deleted)</span>}
                      </div>
                      {r.listing && (
                        <div style={{ fontSize: 10.5, color: '#9ca3af', fontWeight: 600 }}>
                          Listing status: <span style={{ color: r.listing.status === 'active' || r.listing.status === 'published' ? '#1a7a4a' : '#b45309', textTransform: 'capitalize' }}>{r.listing.status}</span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/listing/${r.listing_id}`)}
                      style={{ fontSize: 11, fontWeight: 700, color: '#1a7a4a', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0 }}
                    >
                      View →
                    </button>
                  </div>
                )}
                {r.details && (
                  <div style={{ fontSize: 11.5, color: '#555', marginTop: 3, maxWidth: 520 }}>{r.details}</div>
                )}
                <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>
                  By {r.reporter?.full_name || 'someone'} · {new Date(r.created_at).toLocaleString()}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                <StatusBadge
                  status={
                    !r.status || r.status === 'open' || r.status === 'pending'
                      ? 'inactive'
                      : r.status === 'resolved' || r.status === 'reviewed'
                        ? 'active'
                        : 'sold'
                  }
                />
                {r.reported_user_id && (
                  <button
                    type="button"
                    onClick={() => navigate(`/profile/${r.reported_user_id}`)}
                    style={{ fontSize: 11, fontWeight: 700, color: '#1a7a4a', background: 'none', border: 'none', cursor: 'pointer' }}
                  >
                    View profile →
                  </button>
                )}
                {/* Listing actions for the admin — act directly on the reported product */}
                {r.listing && !r.listing.deleted && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    {(r.listing.status === 'active' || r.listing.status === 'published') ? (
                      <button
                        type="button"
                        disabled={safetyActionLoading === r.id}
                        onClick={() => handleReportedListingAction(r.id, r.listing_id, 'deactivate')}
                        style={{ padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, background: '#fef3c7', color: '#b45309' }}
                      >
                        {safetyActionLoading === r.id ? '…' : '🚫 Remove Listing'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={safetyActionLoading === r.id}
                        onClick={() => handleReportedListingAction(r.id, r.listing_id, 'activate')}
                        style={{ padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, background: '#e6f4ec', color: '#1a7a4a' }}
                      >
                        {safetyActionLoading === r.id ? '…' : '↩ Restore'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={safetyActionLoading === r.id}
                      onClick={() => handleReportedListingAction(r.id, r.listing_id, 'delete')}
                      style={{ padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, background: '#fee2e2', color: '#dc2626' }}
                    >
                      🗑 Delete
                    </button>
                  </div>
                )}
                {(!r.status || r.status === 'open' || r.status === 'pending') && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      disabled={safetyActionLoading === r.id}
                      onClick={() => handleUserReportAction(r.id, 'resolved')}
                      style={{ padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, background: '#e6f4ec', color: '#1a7a4a' }}
                    >
                      {safetyActionLoading === r.id ? '…' : '✓ Resolve'}
                    </button>
                    <button
                      type="button"
                      disabled={safetyActionLoading === r.id}
                      onClick={() => handleUserReportAction(r.id, 'dismissed')}
                      style={{ padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, background: '#fee2e2', color: '#dc2626' }}
                    >
                      ✕ Dismiss
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        {userReports.filter(r => {
          const st = r.status || 'open'
          if (userReportFilter === 'all') return true
          if (userReportFilter === 'open') return st === 'open' || st === 'pending'
          return st === userReportFilter
        }).length === 0 && (
          <div style={{ padding: 32, textAlign: 'center', color: '#aaa', fontSize: 13 }}>
            No user reports yet.
          </div>
        )}
      </div>
    )}

    {safetySubTab === 'blocks' && (
      <div style={S.tableCard}>
        <div style={S.tableHeader}>
          <div style={S.tableTitle}>User blocks</div>
        </div>
        {userBlocks.map(b => (
          <div
            key={b.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '14px 20px',
              borderBottom: '1px solid #f0f5f2',
            }}
          >
            <div style={{ ...S.userAvatar, flexShrink: 0 }}>
              {b.blocked?.avatar_url
                ? <img src={b.blocked.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { e.currentTarget.style.display = 'none' }} />
                : (b.blocked?.full_name || '?')[0].toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#111' }}>
                {b.blocked?.full_name || 'Blocked user'}
              </div>
              <div style={{ fontSize: 12, color: '#555', marginTop: 2 }}>
                Blocked by <strong>{b.blocker?.full_name || 'someone'}</strong>
              </div>
              {b.reason && (
                <div style={{ fontSize: 11.5, color: '#888', marginTop: 3 }}>{b.reason}</div>
              )}
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 3 }}>
                {b.created_at ? new Date(b.created_at).toLocaleString() : ''}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
              {b.blocked_id && (
                <button
                  type="button"
                  onClick={() => navigate(`/profile/${b.blocked_id}`)}
                  style={{ fontSize: 11, fontWeight: 700, color: '#1a7a4a', background: 'none', border: 'none', cursor: 'pointer' }}
                >
                  View profile →
                </button>
              )}
              <button
                type="button"
                disabled={safetyActionLoading === b.id}
                onClick={() => adminUnblockUser(b.id, b.blocked_id)}
                style={{ padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, background: '#e6f4ec', color: '#1a7a4a' }}
              >
                {safetyActionLoading === b.id ? '…' : 'Remove block'}
              </button>
            </div>
          </div>
        ))}
        {userBlocks.length === 0 && (
          <div style={{ padding: 32, textAlign: 'center', color: '#aaa', fontSize: 13 }}>
            No blocks recorded.
          </div>
        )}
      </div>
    )}
  </div>
)}

{tab === 'Shop Reports' && (
  <div style={S.content}>
    <div style={S.tableCard}>
      <div style={S.tableHeader}>
        <div style={S.tableTitle}>Shop Reports</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {['all','pending','reviewed','dismissed'].map(f => (
            <button key={f} onClick={() => setReportFilter(f)} style={{
              padding: '4px 12px', borderRadius: 20, border: 'none', cursor: 'pointer',
              fontSize: 11, fontWeight: 700,
              background: reportFilter === f ? '#1a7a4a' : '#f0f5f2',
              color: reportFilter === f ? '#fff' : '#555',
            }}>{f}</button>
          ))}
        </div>
      </div>
      {shopReports
        .filter(r => reportFilter === 'all' || r.status === reportFilter)
        .map(r => (
        <div key={r.id} style={{
          display: 'flex', alignItems: 'center', gap: 14,
          padding: '14px 20px', borderBottom: '1px solid #f0f5f2',
        }}>
          {/* Shop avatar */}
          <div style={{ ...S.userAvatar, flexShrink: 0, borderRadius: 10 }}>
            {r.shops?.logo_url
              ? <img src={r.shops.logo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 10 }} />
              : (r.shops?.name || '?')[0].toUpperCase()
            }
          </div>
          {/* Info */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#111' }}>
              {r.shops?.name || 'Unknown shop'}
            </div>
            <div style={{ fontSize: 11, color: '#dc2626', marginTop: 2, fontWeight: 700, textTransform: 'capitalize' }}>
              🚩 {r.reason?.replace(/_/g, ' ')}
            </div>
            {r.details && (
              <div style={{ fontSize: 11.5, color: '#555', marginTop: 3, maxWidth: 480 }}>{r.details}</div>
            )}
            <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 3 }}>
              Reported: {new Date(r.created_at).toLocaleString()}
            </div>
            {r.admin_note && (
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>Note: {r.admin_note}</div>
            )}
          </div>
          {/* Status + actions */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
            <StatusBadge status={r.status === 'pending' ? 'inactive' : r.status === 'reviewed' ? 'active' : 'sold'} />
            {r.shops?.slug && (
              <button
                onClick={() => navigate('/shop/' + r.shops.slug)}
                style={{ fontSize: 11, fontWeight: 700, color: '#1a7a4a', background: 'none', border: 'none', cursor: 'pointer' }}
              >View shop →</button>
            )}
            {r.status === 'pending' && (
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  disabled={reportActionLoading === r.id}
                  onClick={() => handleReportAction(r.id, 'reviewed')}
                  style={{ padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, background: '#e6f4ec', color: '#1a7a4a' }}
                >
                  {reportActionLoading === r.id ? '…' : '✓ Mark Reviewed'}
                </button>
                <button
                  disabled={reportActionLoading === r.id}
                  onClick={() => handleReportAction(r.id, 'dismissed')}
                  style={{ padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, background: '#fee2e2', color: '#dc2626' }}
                >
                  ✕ Dismiss
                </button>
              </div>
            )}
          </div>
        </div>
      ))}
      {shopReports.filter(r => reportFilter === 'all' || r.status === reportFilter).length === 0 && (
        <div style={{ padding: 32, textAlign: 'center', color: '#aaa', fontSize: 13 }}>No reports.</div>
      )}
    </div>
  </div>
)}

{tab === 'Broadcast' && (() => {
  const filtered = getBroadcastFiltered()
  const allSelected = filtered.length > 0 && filtered.every(u => selectedUsers.includes(u.id))
  const cities = [...new Set(users.map(u => u.city).filter(Boolean))].sort()

  return (
    <div style={S.content}>
      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>

        {/* ── Left: Compose ── */}
        <div style={{ ...S.tableCard, padding: 24, flex: '1 1 340px' }}>
          <div style={S.tableTitle}>📣 Compose Message</div>
          <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 4, marginBottom: 20 }}>
            {selectedUsers.length === 0
              ? 'No users selected yet'
              : <span style={{ color: '#1a7a4a', fontWeight: 700 }}>{selectedUsers.length} user(s) selected</span>}
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: '#555', display: 'block', marginBottom: 6 }}>Subject</label>
            <input
              style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid #e0e8e2', fontSize: 13, fontFamily: "'DM Sans', system-ui, sans-serif", outline: 'none', boxSizing: 'border-box', display: 'block' }}
              placeholder="e.g. Important update about SokoMW"
              value={broadcastSubject}
              onChange={e => setBroadcastSubject(e.target.value)}
            />
          </div>

          <div style={{ marginBottom: 20 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: '#555', display: 'block', marginBottom: 6 }}>Message</label>
            <textarea
              rows={8}
              style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid #e0e8e2', fontSize: 13, fontFamily: "'DM Sans', system-ui, sans-serif", outline: 'none', resize: 'vertical', boxSizing: 'border-box', lineHeight: 1.6, display: 'block' }}
              placeholder="Write your message here…"
              value={broadcastMessage}
              onChange={e => setBroadcastMessage(e.target.value)}
            />
          </div>

          {broadcastResult && (
            <div style={{
              padding: '10px 14px', borderRadius: 10, marginBottom: 14, fontSize: 13, fontWeight: 600,
              background: broadcastResult.success ? '#e6f4ec' : '#fee2e2',
              color: broadcastResult.success ? '#1a7a4a' : '#dc2626',
            }}>
              {broadcastResult.success ? `✅ Sent to ${broadcastResult.sent} users` : `❌ ${broadcastResult.error}`}
            </div>
          )}

          <button
            disabled={broadcasting || selectedUsers.length === 0}
            onClick={handleBroadcast}
            style={{
              background: broadcasting || selectedUsers.length === 0 ? '#9ca3af' : '#1a7a4a',
              color: '#fff', border: 'none', borderRadius: 10,
              padding: '12px 24px', fontSize: 14, fontWeight: 700,
              cursor: broadcasting || selectedUsers.length === 0 ? 'not-allowed' : 'pointer',
              fontFamily: "'DM Sans', system-ui, sans-serif",
              display: 'flex', alignItems: 'center', gap: 8, width: '100%', justifyContent: 'center',
            }}
          >
            {broadcasting ? <><div style={S.miniSpinner} /> Sending…</> : `📣 Send to ${selectedUsers.length || 0} User(s)`}
          </button>
        </div>

        {/* ── Right: User selector ── */}
        <div style={{ ...S.tableCard, flex: '1 1 340px', overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #e8f0ec', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              style={{ background: '#f4f7f5', border: '1px solid #e0e8e2', borderRadius: 8, padding: '7px 10px', fontSize: 12, fontFamily: "'DM Sans', system-ui, sans-serif", cursor: 'pointer' }}
              value={broadcastFilter.role}
              onChange={e => { setBroadcastFilter(f => ({ ...f, role: e.target.value })); setSelectedUsers([]) }}
            >
              <option value="all">All roles</option>
              <option value="user">Users only</option>
              <option value="admin">Admins only</option>
            </select>

            <select
              style={{ background: '#f4f7f5', border: '1px solid #e0e8e2', borderRadius: 8, padding: '7px 10px', fontSize: 12, fontFamily: "'DM Sans', system-ui, sans-serif", cursor: 'pointer' }}
              value={broadcastFilter.city}
              onChange={e => { setBroadcastFilter(f => ({ ...f, city: e.target.value })); setSelectedUsers([]) }}
            >
              <option value="">All cities</option>
              {cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>

            <span style={{ fontSize: 12, color: '#9ca3af', marginLeft: 'auto' }}>{filtered.length} user(s) found</span>
          </div>

          <div style={{ padding: '10px 20px', borderBottom: '1px solid #f0f5f2', display: 'flex', alignItems: 'center', gap: 10, background: '#f9fbfa' }}>
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleSelectAll}
              style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#1a7a4a' }}
            />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#555' }}>
              {allSelected ? 'Deselect all' : `Select all ${filtered.length}`}
            </span>
          </div>

          <div style={{ maxHeight: 420, overflowY: 'auto' }}>
            {filtered.length === 0 && (
              <div style={{ padding: 32, textAlign: 'center', color: '#aaa', fontSize: 13 }}>No users match filter.</div>
            )}
            {filtered.map(u => (
              <div
                key={u.id}
                onClick={() => toggleSelectUser(u.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '11px 20px', borderBottom: '1px solid #f0f5f2',
                  cursor: 'pointer',
                  background: selectedUsers.includes(u.id) ? '#f0faf4' : 'transparent',
                  transition: 'background 0.1s',
                }}
              >
                <input
                  type="checkbox"
                  checked={selectedUsers.includes(u.id)}
                  onChange={() => toggleSelectUser(u.id)}
                  onClick={e => e.stopPropagation()}
                  style={{ width: 15, height: 15, cursor: 'pointer', accentColor: '#1a7a4a', flexShrink: 0 }}
                />
                <div style={S.userAvatar}>
                  {u.avatar_url
                    ? <img src={u.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                    : (u.full_name || 'U')[0].toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#111', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                    {u.full_name || 'No name'}
                  </div>
                  <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 1 }}>
                    {u.city || 'No city'} · {u.role || 'user'}
                  </div>
                </div>
                {selectedUsers.includes(u.id) && <span style={{ fontSize: 11, fontWeight: 700, color: '#1a7a4a' }}>✓</span>}
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  )
})()}

{tab === 'Users' && (
          <div style={S.content}>
            <div style={S.tableCard}>
              <div style={S.tableHeader}>
                <div style={S.tableTitle}>All Users</div>
                <div style={{ ...S.badge, background: '#ede9fe', color: '#7c3aed' }}>
                  {stats.admins} admin{stats.admins !== 1 ? 's' : ''}
                </div>
              </div>
              {users.map(u => (
                <div key={u.id} className="row-hover" style={S.userRow}>
                  <div style={S.userAvatar}>
                    {u.avatar_url
                      ? <img src={u.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                      : (u.full_name || u.id || 'U')[0].toUpperCase()
                    }
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={S.userName}>{u.full_name || 'No name'}</div>
                      {u.is_disabled && (
                        <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 20, background: '#fee2e2', color: '#dc2626' }}>DISABLED</span>
                      )}
                    </div>
                    <div style={S.userMeta}>{u.city || 'No city'}</div>
                  </div>
                  <span style={{
                    ...S.badge,
                    background: u.role === 'admin' ? '#fef3c7' : '#f3f4f6',
                    color: u.role === 'admin' ? '#b45309' : '#888',
                  }}>
                    {u.role === 'admin' ? '⭐ Admin' : 'User'}
                  </span>
                  <button
                    style={{
                      ...S.roleBtn,
                      background: u.role === 'admin' ? '#fee2e2' : '#e6f4ec',
                      color: u.role === 'admin' ? '#dc2626' : '#1a7a4a',
                    }}
                    onClick={() => toggleRole(u)}
                  >
                    {u.role === 'admin' ? 'Remove admin' : 'Make admin'}
                  </button>
                  <button
                    style={{
                      ...S.roleBtn,
                      background: u.is_disabled ? '#fef3c7' : '#fee2e2',
                      color: u.is_disabled ? '#b45309' : '#dc2626',
                    }}
                    onClick={() => toggleAccess(u)}
                  >
                    {u.is_disabled ? '✓ Restore access' : '🚫 Disable access'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Sub-components ───────────────────────────────────────

function bannerStatusLabel(b) {
  if (b.status !== 'active') return 'Off'
  const now = Date.now()
  if (b.start_date && new Date(b.start_date).getTime() > now) return 'Scheduled'
  if (b.end_date && new Date(b.end_date).getTime() < now) return 'Expired'
  return 'Active'
}

function StatusBadge({ status }) {
  const map = {
    Active: { bg: '#e6f4ec', color: '#1a7a4a' },
    Scheduled: { bg: '#e0f2fe', color: '#0369a1' },
    Expired: { bg: '#fef3c7', color: '#b45309' },
    Off: { bg: '#fee2e2', color: '#dc2626' },
    active: { bg: '#e6f4ec', color: '#1a7a4a' },
    inactive: { bg: '#fee2e2', color: '#dc2626' },
    sold: { bg: '#ede9fe', color: '#7c3aed' },
  }
  const s = map[status] || { bg: '#f3f4f6', color: '#888' }
  return <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 20, background: s.bg, color: s.color }}>{status}</span>
}

function SectionLabel({ icon, text }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700, color: '#555', marginBottom: 14, textTransform: 'uppercase', letterSpacing: 0.6 }}>
      {icon} {text}
    </div>
  )
}

function EmptyBox({ text }) {
  return (
    <div style={{ background: '#fff', border: '1.5px dashed #dde8e2', borderRadius: 14, padding: 24, textAlign: 'center', fontSize: 13, color: '#aaa' }}>
      {text}
    </div>
  )
}

function timeRemaining(expiresAt) {
  if (!expiresAt) return null
  const diffMs = new Date(expiresAt).getTime() - Date.now()
  if (diffMs <= 0) return { label: 'Expired', urgent: true }

  const days = Math.floor(diffMs / 86400000)
  const hours = Math.floor((diffMs % 86400000) / 3600000)

  if (days >= 1) {
    return { label: `${days}d ${hours}h left`, urgent: days < 2 }
  }
  const mins = Math.floor((diffMs % 3600000) / 60000)
  if (hours >= 1) {
    return { label: `${hours}h ${mins}m left`, urgent: true }
  }
  return { label: `${mins}m left`, urgent: true }
}

function FeatCard({ listing, featured, toggling, onToggle, onView }) {
  const remaining = featured ? timeRemaining(listing.promoted_until || listing.promo_expires_at) : null
  return (
    <div className="feat-card" style={S.featCard}>
      <div style={{ position: 'relative', height: 120, background: '#f0f5f1', cursor: 'pointer' }} onClick={onView}>
        {listing.images?.[0]
          ? <img src={listing.images[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32 }}>📦</div>
        }
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.55), transparent)' }} />
        <div style={{ position: 'absolute', bottom: 8, left: 10, fontSize: 12, fontWeight: 800, color: '#f59e0b' }}>
          MWK {Number(listing.price || 0).toLocaleString()}
        </div>
        {featured && (
          <div style={{
            position: 'absolute', top: 8, right: 8,
            background: listing.promo_price ? 'rgba(180,83,9,0.92)' : 'rgba(26,122,74,0.9)',
            color: '#fff', fontSize: 10, fontWeight: 800, borderRadius: 20, padding: '3px 9px',
          }}>
            {listing.promo_price ? `MWK ${Number(listing.promo_price).toLocaleString()}` : 'FREE'}
          </div>
        )}
      </div>
      <div style={{ padding: '10px 12px' }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#111', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{listing.title}</div>
        <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>{listing.city} · {listing.category}</div>
        {featured && listing.promo_duration_days != null && (
          <div style={{ fontSize: 10.5, color: '#1a7a4a', marginTop: 4, fontWeight: 600 }}>
            {listing.promo_duration_days} day{listing.promo_duration_days !== 1 ? 's' : ''} featured
          </div>
        )}
        {featured && listing.promoted_until && (
          <div style={{ fontSize: 10.5, color: '#b45309', marginTop: 2, fontWeight: 600 }}>
            Expires {new Date(listing.promoted_until).toLocaleDateString()}
          </div>
        )}
        {remaining && (
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            fontSize: 10.5, fontWeight: 700, marginTop: 6,
            padding: '2px 8px', borderRadius: 20,
            background: remaining.urgent ? '#fee2e2' : '#e6f4ec',
            color: remaining.urgent ? '#dc2626' : '#1a7a4a',
          }}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            {remaining.label}
          </div>
        )}
      </div>
      <div style={{ padding: '0 12px 12px', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          style={{ ...S.starBtn, background: featured ? '#f59e0b' : '#e8e8e8' }}
          onClick={onToggle}
          disabled={toggling}
          title={featured ? 'Remove from featured' : 'Add to featured'}
        >
          {toggling
            ? <div style={S.miniSpinner} />
            : <svg width="14" height="14" viewBox="0 0 24 24"
                fill={featured ? '#fff' : 'none'}
                stroke={featured ? '#fff' : '#999'} strokeWidth="2.2">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              </svg>
          }
        </button>
      </div>
    </div>
  )
}

function ActionBtn({ children, bg, color, onClick, disabled, title }) {
  return (
    <button
      className="act-btn"
      title={title}
      disabled={disabled}
      onClick={onClick}
      style={{ width: 30, height: 30, borderRadius: 8, border: 'none', cursor: 'pointer', background: bg, color, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'opacity 0.15s' }}
    >
      {children}
    </button>
  )
}

const BANNER_BG_MODES = ['auto', 'solid', 'gradient']

function isValidBannerLink(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return false
  if (raw.startsWith('/') && !raw.startsWith('//')) return true
  if (/^https:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw)
      return parsed.protocol === 'https:' && !!parsed.hostname
    } catch {
      return false
    }
  }
  return false
}

function isOldBanner(b) {
  return !b?.desktop_image_url || !!b?.listing_id
}

function hexToRgb(hex) {
  const normalized = normalizeBannerHex(hex)
  if (!normalized) return null
  return [
    parseInt(normalized.slice(1, 3), 16),
    parseInt(normalized.slice(3, 5), 16),
    parseInt(normalized.slice(5, 7), 16),
  ]
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()
}

function relativeLuminance(hex) {
  const rgb = hexToRgb(hex)
  if (!rgb) return 0
  const linear = (v) => {
    const srgb = v / 255
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2])
}

function contrastRatio(hexA, hexB) {
  const a = relativeLuminance(hexA)
  const b = relativeLuminance(hexB)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function pickBannerTextColor(colors) {
  const valid = colors.map(normalizeBannerHex).filter(Boolean)
  if (!valid.length) return 'dark'
  const worstWhite = Math.min(...valid.map(c => contrastRatio(c, '#FFFFFF')))
  const worstDark = Math.min(...valid.map(c => contrastRatio(c, '#111827')))
  return worstDark >= worstWhite ? 'dark' : 'light'
}

function medianOf(values) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function srgbToLinearChannel(value) {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function linearToSrgbChannel(value) {
  const c = value <= 0.0031308 ? 12.92 * value : 1.055 * (Math.max(0, value) ** (1 / 2.4)) - 0.055
  return Math.max(0, Math.min(255, Math.round(c * 255)))
}

function rgbToOklab(r, g, b) {
  const lr = srgbToLinearChannel(r)
  const lg = srgbToLinearChannel(g)
  const lb = srgbToLinearChannel(b)
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb
  const lRoot = Math.cbrt(l)
  const mRoot = Math.cbrt(m)
  const sRoot = Math.cbrt(s)
  return {
    L: 0.2104542553 * lRoot + 0.793617785 * mRoot - 0.0040720468 * sRoot,
    a: 1.9779984951 * lRoot - 2.428592205 * mRoot + 0.4505937099 * sRoot,
    b: 0.0259040371 * lRoot + 0.7827717662 * mRoot - 0.808675766 * sRoot,
  }
}

function oklabToRgb(lab) {
  const lRoot = lab.L + 0.3963377774 * lab.a + 0.2158037573 * lab.b
  const mRoot = lab.L - 0.1055613458 * lab.a - 0.0638541728 * lab.b
  const sRoot = lab.L - 0.0894841775 * lab.a - 1.291485548 * lab.b
  const l = lRoot ** 3
  const m = mRoot ** 3
  const s = sRoot ** 3
  return {
    r: linearToSrgbChannel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: linearToSrgbChannel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: linearToSrgbChannel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  }
}

function oklabToHex(lab) {
  const rgb = oklabToRgb(lab)
  return rgbToHex(rgb.r, rgb.g, rgb.b)
}

function deltaOklab(a, b) {
  if (!a || !b) return 0
  return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b)
}

function lerpOklab(a, b, t) {
  return {
    L: a.L + (b.L - a.L) * t,
    a: a.a + (b.a - a.a) * t,
    b: a.b + (b.b - a.b) * t,
  }
}

function dominantBandLab(data, stripWidth, y0, y1) {
  const bins = new Map()
  const height = y1 - y0
  const xStep = Math.max(1, Math.floor(stripWidth / 96))
  const yStep = Math.max(1, Math.floor(height / 128))
  let opaqueCount = 0

  for (let y = y0; y < y1; y += yStep) {
    for (let x = 0; x < stripWidth; x += xStep) {
      const idx = (y * stripWidth + x) * 4
      if (data[idx + 3] < 128) continue
      const lab = rgbToOklab(data[idx], data[idx + 1], data[idx + 2])
      const key = `${Math.round(lab.L / 0.04)}|${Math.round(lab.a / 0.04)}|${Math.round(lab.b / 0.04)}`
      let bin = bins.get(key)
      if (!bin) {
        bin = { count: 0, sumL: 0, sumA: 0, sumB: 0 }
        bins.set(key, bin)
      }
      bin.count += 1
      bin.sumL += lab.L
      bin.sumA += lab.a
      bin.sumB += lab.b
      opaqueCount += 1
    }
  }

  if (!opaqueCount) return null

  const entries = [...bins.values()].map(bin => ({
    count: bin.count,
    sumL: bin.sumL,
    sumA: bin.sumA,
    sumB: bin.sumB,
    lab: {
      L: bin.sumL / bin.count,
      a: bin.sumA / bin.count,
      b: bin.sumB / bin.count,
    },
  })).sort((a, b) => b.count - a.count)

  const CLUSTER_RADIUS = 0.06
  const used = new Array(entries.length).fill(false)
  let bestCluster = null

  for (let i = 0; i < entries.length; i++) {
    if (used[i]) continue
    const seed = entries[i]
    let count = 0
    let sumL = 0
    let sumA = 0
    let sumB = 0
    const members = []
    for (let j = i; j < entries.length; j++) {
      if (used[j]) continue
      if (deltaOklab(entries[j].lab, seed.lab) <= CLUSTER_RADIUS) {
        members.push(j)
        count += entries[j].count
        sumL += entries[j].sumL
        sumA += entries[j].sumA
        sumB += entries[j].sumB
      }
    }
    for (const j of members) used[j] = true
    const cluster = {
      count,
      lab: {
        L: sumL / count,
        a: sumA / count,
        b: sumB / count,
      },
    }
    if (!bestCluster || cluster.count > bestCluster.count) bestCluster = cluster
  }

  return bestCluster
}

function bandCenterX(index, bandCount) {
  return (index + 0.5) / bandCount
}

function fitRobustTrend(points, channel, bandCount) {
  if (points.length < 3) {
    const level = medianOf(points.map(p => p.lab[channel]))
    return { slope: 0, intercept: level }
  }
  const slopes = []
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const dx = bandCenterX(points[j].index, bandCount) - bandCenterX(points[i].index, bandCount)
      if (Math.abs(dx) > 1e-6) {
        slopes.push((points[j].lab[channel] - points[i].lab[channel]) / dx)
      }
    }
  }
  const slope = slopes.length ? medianOf(slopes) : 0
  const intercept = medianOf(points.map(p => p.lab[channel] - slope * bandCenterX(p.index, bandCount)))
  return { slope, intercept }
}

function labAtStops(points, position) {
  if (!points.length) return null
  if (position <= points[0].position) return points[0].lab
  const last = points[points.length - 1]
  if (position >= last.position) return last.lab
  for (let i = 1; i < points.length; i++) {
    if (position <= points[i].position) {
      const prev = points[i - 1]
      const next = points[i]
      const span = next.position - prev.position
      return lerpOklab(prev.lab, next.lab, span > 0 ? (position - prev.position) / span : 0)
    }
  }
  return last.lab
}

// Keeps only the stops needed to stay within `tolerance` of every sampled band.
function simplifyStops(samples, tolerance) {
  if (samples.length <= 2) return samples
  const first = samples[0]
  const last = samples[samples.length - 1]
  let worst = 0
  let worstIndex = 0
  for (let i = 1; i < samples.length - 1; i++) {
    const t = (samples[i].position - first.position) / (last.position - first.position)
    const diff = deltaOklab(samples[i].lab, lerpOklab(first.lab, last.lab, t))
    if (diff > worst) { worst = diff; worstIndex = i }
  }
  if (worst <= tolerance) return [first, last]
  return [
    ...simplifyStops(samples.slice(0, worstIndex + 1), tolerance).slice(0, -1),
    ...simplifyStops(samples.slice(worstIndex), tolerance),
  ]
}

function analyzeBannerImage(image) {
  const width = image.naturalWidth || image.width
  const height = image.naturalHeight || image.height
  if (!width || !height) throw new Error('IMAGE_EMPTY')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE')
  ctx.drawImage(image, 0, 0, width, height)

  const bandCount = 24
  const stripWidth = Math.max(1, Math.min(width, Math.max(2, Math.ceil(width * 0.008))))
  const stripData = ctx.getImageData(0, 0, stripWidth, height).data
  const bands = Array.from({ length: bandCount }, (_, index) => {
    const y0 = Math.floor((index * height) / bandCount)
    const y1 = Math.max(y0 + 1, Math.floor(((index + 1) * height) / bandCount))
    return dominantBandLab(stripData, stripWidth, y0, Math.min(height, y1))
  })
  const validBands = bands
    .map((band, index) => (band ? { index, lab: band.lab } : null))
    .filter(Boolean)

  if (!validBands.length) {
    return {
      background_stops: null,
      color: '#FFFFFF',
      endColor: '#FFFFFF',
      textColor: 'dark',
      rating: 'Good',
      outlierCount: 0,
      seamDifference: 0,
      transparentEdge: true,
      suggestion: '',
    }
  }

  const mainLab = {
    L: medianOf(validBands.map(b => b.lab.L)),
    a: medianOf(validBands.map(b => b.lab.a)),
    b: medianOf(validBands.map(b => b.lab.b)),
  }
  const trend = {
    L: fitRobustTrend(validBands, 'L', bandCount),
    a: fitRobustTrend(validBands, 'a', bandCount),
    b: fitRobustTrend(validBands, 'b', bandCount),
  }
  const bandPosition = (index) => bandCenterX(index, bandCount) * 100
  const predictLab = (index) => {
    const x = bandCenterX(index, bandCount)
    return {
      L: trend.L.intercept + trend.L.slope * x,
      a: trend.a.intercept + trend.a.slope * x,
      b: trend.b.intercept + trend.b.slope * x,
    }
  }
  const outlierFlags = bands.map((band, index) => {
    if (!band) return false
    const distMain = deltaOklab(band.lab, mainLab)
    const distTrend = deltaOklab(band.lab, predictLab(index))
    return distTrend > 0.085 && distMain > 0.06
  })
  const outlierCount = outlierFlags.filter(Boolean).length
  const goodIndices = bands
    .map((band, index) => (band && !outlierFlags[index] ? index : -1))
    .filter(index => index >= 0)

  const filled = bands.map((band, index) => {
    if (band && !outlierFlags[index]) return { ...band.lab }
    let before = -1
    let after = -1
    for (let i = index - 1; i >= 0; i--) {
      if (bands[i] && !outlierFlags[i]) { before = i; break }
    }
    for (let i = index + 1; i < bandCount; i++) {
      if (bands[i] && !outlierFlags[i]) { after = i; break }
    }
    if (before >= 0 && after >= 0) {
      const t = (index - before) / (after - before)
      return lerpOklab(bands[before].lab, bands[after].lab, t)
    }
    if (before >= 0) return { ...bands[before].lab }
    if (after >= 0) return { ...bands[after].lab }
    return { ...mainLab }
  })

  const samples = filled.map((lab, index) => ({
    lab,
    position: bandPosition(index),
    color: oklabToHex(lab),
  }))
  const STOP_DROP_DELTA = 0.008
  const points = simplifyStops(samples, STOP_DROP_DELTA)

  const maxRange = Math.max(...points.map(p => deltaOklab(p.lab, points[0].lab)))
  if (maxRange < STOP_DROP_DELTA) {
    const solid = oklabToHex(mainLab)
    return {
      background_stops: null,
      color: solid,
      endColor: solid,
      textColor: pickBannerTextColor([solid]),
      rating: outlierCount <= 2 ? 'Good' : outlierCount <= 6 ? 'Fair' : 'Poor',
      outlierCount,
      seamDifference: 0,
      transparentEdge: false,
      suggestion: outlierCount > 6 ? 'Poor match. Use Solid background or a picture with a plainer left edge.' : '',
    }
  }

  const goodBands = validBands.filter(b => !outlierFlags[b.index])
  const seamDifference = goodBands.length
    ? goodBands.reduce((sum, b) => {
      const position = bandPosition(b.index)
      return sum + deltaOklab(b.lab, labAtStops(points, position))
    }, 0) / goodBands.length
    : 0
  let rating = 'Good'
  if (outlierCount > 2 || seamDifference > 0.03) rating = 'Fair'
  if (outlierCount > 6 || seamDifference > 0.07) rating = 'Poor'

  const stops = points.map(point => ({
    color: point.color,
    position: Number(point.position.toFixed(2)),
  }))
  const colors = stops.map(stop => stop.color)
  return {
    background_stops: stops,
    color: stops[0].color,
    endColor: stops[stops.length - 1].color,
    textColor: pickBannerTextColor(colors),
    rating,
    outlierCount,
    seamDifference,
    transparentEdge: false,
    suggestion: rating === 'Poor' ? 'Poor match. Use Solid background or a picture with a plainer left edge.' : '',
  }
}

function loadBannerImage(url, crossOrigin = false) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    if (crossOrigin) image.crossOrigin = 'anonymous'
    image.decoding = 'sync'
    image.onload = () => {
      const finish = async () => {
        try {
          if (typeof image.decode === 'function') {
            try { await image.decode() } catch {}
          }
          if (!image.naturalWidth || !image.naturalHeight) throw new Error('IMAGE_EMPTY')
          resolve(image)
        } catch (err) {
          reject(err)
        }
      }
      finish()
    }
    image.onerror = () => reject(new Error(crossOrigin ? 'CORS_BLOCKED' : 'IMAGE_LOAD_FAILED'))
    image.src = url
  })
}

async function detectBannerBackgroundFromFile(file) {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadBannerImage(url, false)
    return analyzeBannerImage(image)
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function detectBannerBackgroundFromUrl(url) {
  let image
  try {
    image = await loadBannerImage(url, true)
  } catch (err) {
    if (err?.message === 'NO_VISIBLE_PIXELS') throw err
    throw new Error('CORS_BLOCKED')
  }
  try {
    return analyzeBannerImage(image)
  } catch (err) {
    if (err?.name === 'SecurityError' || err?.message === 'CORS_BLOCKED') throw new Error('CORS_BLOCKED')
    throw err
  }
}

function BannerPreviewFrame({ mode, maxHeight = 280, children }) {
  const hostRef = useRef(null)
  const innerRef = useRef(null)
  const [hostWidth, setHostWidth] = useState(0)
  const [innerHeight, setInnerHeight] = useState(mode === 'desktop' ? 320 : 0)

  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return undefined
    const update = () => setHostWidth(host.clientWidth)
    update()
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(update)
      observer.observe(host)
      return () => observer.disconnect()
    }
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  useLayoutEffect(() => {
    const inner = innerRef.current
    if (!inner) return undefined
    if (mode === 'desktop') {
      setInnerHeight(320)
      return undefined
    }
    const update = () => setInnerHeight(inner.scrollHeight)
    update()
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(update)
      observer.observe(inner)
      return () => observer.disconnect()
    }
    return undefined
  }, [mode])

  const frameWidth = mode === 'desktop' ? 1216 : 360
  const frameHeight = mode === 'desktop' ? 320 : innerHeight
  const maxScale = frameHeight > 0 ? maxHeight / frameHeight : 1
  const scale = hostWidth > 0 ? Math.min(1, hostWidth / frameWidth, maxScale) : Math.min(1, maxScale)
  const offsetLeft = Math.max(0, (hostWidth - frameWidth * scale) / 2)

  return (
    <div ref={hostRef} style={{ width: '100%', overflow: 'hidden', maxHeight }}>
      <div style={{ width: hostWidth || '100%', height: frameHeight ? frameHeight * scale : undefined, overflow: 'hidden', margin: '0 auto' }}>
        <div
          ref={innerRef}
          style={{
            width: frameWidth,
            height: mode === 'desktop' ? 320 : 'auto',
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            marginLeft: offsetLeft,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  )
}

function BannerEditor({ banner, onSave, onCancel, saving }) {
  const initialSolid = normalizeBannerHex(banner?.background_color) || '#FFFFFF'
  const initialSecond = normalizeBannerHex(banner?.background_color_2) || initialSolid
  const initialStops = parseBannerStops(banner?.background_stops)
  const initialDesktopImage = banner?.desktop_image_url || banner?.image_url || ''
  const initialBackgroundMode = BANNER_BG_MODES.includes(banner?.background_mode) ? banner.background_mode : 'auto'
  // Only detect on open when nothing has been saved yet, so manual text colour survives edits.
  const shouldAutoDetectInitial = !!banner?.id && !!initialDesktopImage && initialBackgroundMode === 'auto'
    && !initialStops.length && initialSolid === '#FFFFFF'
  const [form, setForm] = useState({
    title: banner?.title || '',
    description: banner?.description || '',
    desktop_image_url: initialDesktopImage,
    mobile_image_url: banner?.mobile_image_url || '',
    button_link: banner?.button_link || '/search',
    button_text: banner?.button_text || banner?.cta_label || 'Explore Marketplace',
    background_color: initialSolid,
    background_color_2: initialSecond,
    background_direction: BANNER_BG_DIRECTIONS.includes(banner?.background_direction) ? banner.background_direction : 'to bottom',
    background_mode: initialBackgroundMode,
    background_stops: initialStops.length ? initialStops : null,
    text_color: banner?.text_color === 'light' ? 'light' : 'dark',
  })
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(null)
  const [mobileUploading, setMobileUploading] = useState(false)
  const [mobileUploadProgress, setMobileUploadProgress] = useState(null)
  const [uploadError, setUploadError] = useState('')
  const [mobileUploadError, setMobileUploadError] = useState('')
  const [formError, setFormError] = useState('')
  const [imageSizes, setImageSizes] = useState({})
  const [colorPickMode, setColorPickMode] = useState(false)
  const [colorPickError, setColorPickError] = useState('')
  const [autoDetectLoading, setAutoDetectLoading] = useState(shouldAutoDetectInitial)
  const [autoDetectError, setAutoDetectError] = useState('')
  const [autoDetectInfo, setAutoDetectInfo] = useState(null)
  const [previewView, setPreviewView] = useState('desktop')
  const fileRef = useRef(null)
  const mobileFileRef = useRef(null)
  const lastDesktopFileRef = useRef(null)
  const lastDesktopUploadUrlRef = useRef(null)
  const detectSeqRef = useRef(0)

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const applyAutoBackground = (detected) => {
    setForm(f => ({
      ...f,
      background_mode: 'auto',
      background_color: detected.color,
      background_color_2: detected.endColor,
      background_direction: 'to bottom',
      background_stops: detected.background_stops,
      text_color: detected.textColor,
    }))
    setAutoDetectInfo({
      rating: detected.rating || 'Fair',
      outlierCount: detected.outlierCount ?? 0,
      seamDifference: Number(detected.seamDifference) || 0,
      transparentEdge: !!detected.transparentEdge,
      suggestion: detected.suggestion || '',
    })
    setColorPickError('')
    setAutoDetectError('')
    setFormError('')
  }

  const runAutoDetect = async (imageUrl, localFile = null) => {
    const seq = ++detectSeqRef.current
    setAutoDetectLoading(true)
    setAutoDetectError('')
    setAutoDetectInfo(null)
    setColorPickError('')
    try {
      const detected = localFile
        ? await detectBannerBackgroundFromFile(localFile)
        : await detectBannerBackgroundFromUrl(imageUrl)
      if (seq !== detectSeqRef.current) return false
      applyAutoBackground(detected)
      return true
    } catch (err) {
      if (seq !== detectSeqRef.current) return false
      console.error('Auto background detection failed:', err)
      const isCors = err?.message === 'CORS_BLOCKED' || err?.name === 'SecurityError'
      const isNoPixels = err?.message === 'NO_VISIBLE_PIXELS'
      const message = isCors
        ? 'This existing picture blocks canvas access (CORS), so its colours cannot be read. Re-upload the desktop picture to auto-match the background.'
        : isNoPixels
          ? 'No visible pixels found in this picture. Re-upload an opaque PNG, JPG or WebP picture to auto-match the background.'
          : 'Could not read colours from this picture. Re-upload the desktop picture to auto-match the background.'
      setAutoDetectError(message)
      return false
    } finally {
      if (seq === detectSeqRef.current) setAutoDetectLoading(false)
    }
  }

  useEffect(() => {
    if (!shouldAutoDetectInitial) return
    runAutoDetect(initialDesktopImage)
  }, [])

  const cancelAutoDetect = () => {
    detectSeqRef.current += 1
    setAutoDetectLoading(false)
    setAutoDetectError('')
    setAutoDetectInfo(null)
  }

  const setBackgroundColor = (rawValue) => {
    const raw = String(rawValue || '').toUpperCase()
    cancelAutoDetect()
    setForm(f => {
      const nextMode = f.background_mode === 'auto' ? 'solid' : f.background_mode
      const c1 = normalizeBannerHex(raw)
      const c2 = nextMode === 'gradient' ? (normalizeBannerHex(f.background_color_2) || c1) : c1
      const colors = nextMode === 'gradient' ? [c1, c2].filter(Boolean) : (c1 ? [c1] : [])
      return {
        ...f,
        background_mode: nextMode,
        background_color: raw,
        background_color_2: c2 || (nextMode === 'gradient' ? f.background_color_2 : raw),
        background_stops: nextMode === 'auto' ? f.background_stops : null,
        text_color: colors.length ? pickBannerTextColor(colors) : f.text_color,
      }
    })
    setFormError('')
    setColorPickError('')
    setColorPickMode(false)
  }

  const setSecondBackgroundColor = (rawValue) => {
    const raw = String(rawValue || '').toUpperCase()
    cancelAutoDetect()
    setForm(f => {
      const c1 = normalizeBannerHex(f.background_color) || '#FFFFFF'
      const c2 = normalizeBannerHex(raw) || c1
      return {
        ...f,
        background_mode: 'gradient',
        background_color_2: raw,
        background_stops: null,
        text_color: pickBannerTextColor([c1, c2]),
      }
    })
    setFormError('')
    setColorPickError('')
  }

  const selectBackgroundMode = (nextMode) => {
    if (!BANNER_BG_MODES.includes(nextMode)) return
    if (nextMode === 'auto') {
      setForm(f => ({ ...f, background_mode: 'auto', background_stops: null }))
      if (form.desktop_image_url) {
        const localFile = lastDesktopFileRef.current && lastDesktopUploadUrlRef.current === form.desktop_image_url
          ? lastDesktopFileRef.current
          : null
        runAutoDetect(form.desktop_image_url, localFile)
      } else {
        setAutoDetectLoading(false)
        setAutoDetectError('')
        setColorPickError('Upload a desktop picture to auto-match the background.')
      }
      return
    }
    cancelAutoDetect()
    setForm(f => {
      const c1 = normalizeBannerHex(f.background_color) || '#FFFFFF'
      const c2 = normalizeBannerHex(f.background_color_2) || c1
      if (nextMode === 'solid') {
        return {
          ...f,
          background_mode: 'solid',
          background_color: c1,
          background_color_2: c1,
          background_stops: null,
          text_color: pickBannerTextColor([c1]),
        }
      }
      return {
        ...f,
        background_mode: 'gradient',
        background_color: c1,
        background_color_2: c2,
        background_stops: null,
        text_color: pickBannerTextColor([c1, c2]),
      }
    })
    setColorPickError('')
    setColorPickMode(false)
  }

  const compressImage = (file) => new Promise((resolve, reject) => {
    const ALLOWED = ['image/jpeg', 'image/png', 'image/webp']
    if (!ALLOWED.includes(file.type)) {
      reject(new Error('Only JPEG, PNG or WebP images are allowed.'))
      return
    }
    if (file.size > 12 * 1024 * 1024) {
      reject(new Error(`File too large (${(file.size / 1024 / 1024).toFixed(1)}MB). Max 12MB.`))
      return
    }

    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      let w = img.width
      let h = img.height
      if (w > 1600) {
        const ratio = 1600 / w
        w = 1600
        h = Math.round(h * ratio)
      }

      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, w, h)

      canvas.toBlob(blob => {
        if (!blob) { reject(new Error('Compression failed')); return }
        resolve(blob)
      }, 'image/webp', 0.92)
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Failed to load image')) }
    img.src = url
  })

  const handleFilePick = async (e, targetField, setUploadingFn, setUploadErrorFn, setProgressFn) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadErrorFn('')
    setUploadingFn(true)
    setProgressFn({ phase: 'compressing', percent: 0 })
    try {
      const compressed = await compressImage(file)
      const name = `banner_${Date.now()}_${Math.random().toString(36).slice(2)}.webp`
      const named = compressed instanceof File
        ? compressed
        : new File([compressed], name, { type: 'image/webp' })
      const path = `banners/${Date.now()}-${Math.random().toString(36).slice(2)}.webp`
      setProgressFn({ phase: 'uploading', percent: 0 })
      const url = await uploadToR2(named, path, pct => setProgressFn({ phase: 'uploading', percent: pct }), { compress: false })
      if (!url) throw new Error('Upload failed')
      set(targetField, url)
      if (targetField === 'desktop_image_url') {
        lastDesktopFileRef.current = named
        lastDesktopUploadUrlRef.current = url
        await runAutoDetect(url, named)
      }
    } catch (err) {
      console.error('handleFilePick failed:', err)
      setUploadErrorFn(err?.message || String(err))
    }
    setUploadingFn(false)
    setProgressFn(null)
    if (e.target) e.target.value = ''
  }

  const handleRedetect = async () => {
    if (!form.desktop_image_url) {
      setColorPickError('Upload a desktop picture first.')
      return
    }
    const localFile = lastDesktopFileRef.current && lastDesktopUploadUrlRef.current === form.desktop_image_url
      ? lastDesktopFileRef.current
      : null
    await runAutoDetect(form.desktop_image_url, localFile)
  }

  const linkValid = isValidBannerLink(form.button_link)
  const currentBgMode = BANNER_BG_MODES.includes(form.background_mode) ? form.background_mode : 'auto'
  const canPublish = !!form.desktop_image_url.trim()
    && linkValid
    && !uploading
    && !mobileUploading
    && !saving
    && !(currentBgMode === 'auto' && (autoDetectLoading || autoDetectError))

  const handleSave = async () => {
    setFormError('')
    if (!form.desktop_image_url.trim()) { setFormError('Upload a desktop picture to continue.'); return }
    if (!linkValid) { setFormError('Link must start with / (internal path) or be a full https:// URL.'); return }
    const bgMode = BANNER_BG_MODES.includes(form.background_mode) ? form.background_mode : 'auto'
    if (bgMode === 'auto' && autoDetectLoading) { setFormError('Auto background is still being detected. Please wait.'); return }
    if (bgMode === 'auto' && autoDetectError) { setFormError(autoDetectError); return }
    const bg = normalizeBannerHex(form.background_color)
    if (!bg) { setFormError('Background colour must be a valid hex colour, e.g. #0F9D58.'); return }
    let bg2 = bg
    if (bgMode === 'gradient') {
      bg2 = normalizeBannerHex(form.background_color_2)
      if (!bg2) { setFormError('Second gradient colour must be a valid hex colour, e.g. #FFFFFF.'); return }
    }
    const stops = bgMode === 'auto' ? parseBannerStops(form.background_stops) : []
    const desktopKey = r2PathFromUrl(form.desktop_image_url) || null
    const mobileKey = form.mobile_image_url ? (r2PathFromUrl(form.mobile_image_url) || null) : null
    try {
      await onSave({
        id: banner?.id,
        title: form.title || '',
        description: form.description || '',
        image_url: form.desktop_image_url,
        image_key: desktopKey,
        desktop_image_url: form.desktop_image_url,
        desktop_image_key: desktopKey,
        mobile_image_url: form.mobile_image_url || null,
        mobile_image_key: mobileKey,
        button_text: String(form.button_text || '').trim(),
        button_link: String(form.button_link || '').trim(),
        background_mode: bgMode,
        background_color: bg,
        background_color_2: bg2,
        background_direction: BANNER_BG_DIRECTIONS.includes(form.background_direction) ? form.background_direction : 'to bottom',
        background_stops: bgMode === 'auto' && stops.length >= 2 ? stops : null,
        text_color: form.text_color === 'light' ? 'light' : 'dark',
      })
    } catch (err) {
      setFormError(err?.message || 'Failed to save banner.')
    }
  }

  const previewBackground = getBannerBackground({
    background_mode: form.background_mode,
    background_color: form.background_color,
    background_color_2: form.background_color_2,
    background_direction: form.background_direction,
    background_stops: form.background_stops,
  })
  const previewMode = previewBackground.mode
  const previewSolid = previewBackground.solid
  const previewSecond = previewBackground.second
  const previewDirection = previewBackground.direction
  const previewStops = previewBackground.stops
  const contrastStops = previewMode === 'gradient'
    ? [previewSolid, previewSecond]
    : previewMode === 'auto' && previewStops.length >= 2
      ? previewStops.map(stop => stop.color)
      : [previewSolid]
  const selectedTextColor = (form.text_color || 'dark') === 'light' ? '#FFFFFF' : '#111827'
  const selectedTextContrast = contrastStops.length
    ? Math.min(...contrastStops.filter(Boolean).map(c => contrastRatio(c, selectedTextColor)))
    : 0
  const lowTextContrast = Number.isFinite(selectedTextContrast) && selectedTextContrast < 4.5
  const previewSlide = useMemo(() => mapBanner({
    id: banner?.id || 'preview',
    title: form.title,
    description: form.description,
    image_url: form.desktop_image_url,
    desktop_image_url: form.desktop_image_url,
    mobile_image_url: form.mobile_image_url,
    button_text: form.button_text,
    button_link: form.button_link,
    background_mode: previewMode,
    background_color: form.background_color,
    background_color_2: form.background_color_2,
    background_direction: form.background_direction,
    background_stops: form.background_stops,
    text_color: form.text_color,
    status: 'active',
    priority: 1,
  }), [banner?.id, form.title, form.description, form.desktop_image_url, form.mobile_image_url, form.button_text, form.button_link, previewMode, form.background_color, form.background_color_2, form.background_direction, form.background_stops, form.text_color])
  const previewSlides = useMemo(() => [previewSlide], [previewSlide])

  const samplePreviewColor = async (event, fit, objectPosition) => {
    if (!colorPickMode) return
    const imgEl = event.currentTarget
    const rect = imgEl.getBoundingClientRect()
    const nw = imgEl.naturalWidth
    const nh = imgEl.naturalHeight
    setColorPickError('')
    if (!nw || !nh || rect.width <= 0 || rect.height <= 0) {
      setColorPickError('Image is still loading. Try again in a moment.')
      return
    }
    const localX = event.clientX - rect.left
    const localY = event.clientY - rect.top
    const scale = fit === 'cover'
      ? Math.max(rect.width / nw, rect.height / nh)
      : Math.min(rect.width / nw, rect.height / nh)
    const drawW = nw * scale
    const drawH = nh * scale
    const [hPos = 'center', vPos = 'center'] = String(objectPosition || 'center center').split(' ')
    const offsetX = hPos === 'right' ? rect.width - drawW : hPos === 'left' ? 0 : (rect.width - drawW) / 2
    const offsetY = vPos === 'bottom' ? rect.height - drawH : vPos === 'top' ? 0 : (rect.height - drawH) / 2
    const imageX = localX - offsetX
    const imageY = localY - offsetY
    if (imageX < 0 || imageY < 0 || imageX > drawW || imageY > drawH) {
      setColorPickError('Click on the visible part of the picture to pick a colour.')
      return
    }
    const px = Math.max(0, Math.min(nw - 1, Math.floor(imageX / scale)))
    const py = Math.max(0, Math.min(nh - 1, Math.floor(imageY / scale)))
    try {
      const canvas = document.createElement('canvas')
      canvas.width = nw
      canvas.height = nh
      const ctx = canvas.getContext('2d')
      let source = imgEl
      try {
        const corsImage = await new Promise((resolve, reject) => {
          const image = new Image()
          image.crossOrigin = 'anonymous'
          image.onload = () => resolve(image)
          image.onerror = () => reject(new Error('CORS image load failed'))
          image.src = imgEl.currentSrc || imgEl.src
        })
        source = corsImage
      } catch {
        source = imgEl
      }
      ctx.drawImage(source, 0, 0, nw, nh)
      const [r, g, b, a] = ctx.getImageData(px, py, 1, 1).data
      if (a < 128) {
        setColorPickError('That pixel is transparent. Click an opaque part of the picture.')
        return
      }
      const hex = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase()
      cancelAutoDetect()
      setForm(f => {
        const nextMode = f.background_mode === 'auto' ? 'solid' : f.background_mode
        if (nextMode === 'gradient') {
          const c2 = normalizeBannerHex(f.background_color_2) || hex
          return {
            ...f,
            background_mode: 'gradient',
            background_color: hex,
            background_color_2: c2,
            background_stops: null,
            text_color: pickBannerTextColor([hex, c2]),
          }
        }
        return {
          ...f,
          background_mode: 'solid',
          background_color: hex,
          background_color_2: hex,
          background_stops: null,
          text_color: pickBannerTextColor([hex]),
        }
      })
      setFormError('')
      setColorPickMode(false)
    } catch (err) {
      console.error('samplePreviewColor failed:', err)
      setColorPickError('Could not read this image pixel. Enter the hex colour manually or re-upload the picture.')
    }
  }

  const handlePreviewImageClick = (e) => {
    samplePreviewColor(e, previewView === 'desktop' ? 'contain' : 'cover', previewView === 'desktop' ? 'right center' : 'center center')
  }

  const pictureWarning = (field) => {
    const size = imageSizes[field]
    if (!size || size.url !== form[field]) return ''
    const { w, h } = size
    if (field === 'mobile_image_url') {
      if (Math.abs(w / h - 16 / 9) > 0.09) return `${w} × ${h} is not 16:9, so phones will crop it.`
      if (w < 1080) return `${w} × ${h} may look blurry. Use at least 1280 × 720.`
      return ''
    }
    return h < 600 ? `${w} × ${h} may look blurry. Use a picture at least 640px high.` : ''
  }

  const renderUploadBox = ({ label, hint, field, inputRef, isUploading, progress, error, setError, setUploadingFn, setProgressFn }) => (
    <div style={{ minWidth: 0, background: '#f9fbfa', border: '1px solid #e8f0ec', borderRadius: 12, padding: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: '#6b7280', letterSpacing: 0.4, overflowWrap: 'anywhere' }}>{label}</div>
        {hint && <span style={{ fontSize: 10, color: '#9ca3af', whiteSpace: 'nowrap' }}>{hint}</span>}
      </div>
      <div style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: 9, overflow: 'hidden', background: '#eef2f0', border: '1px solid #e8f0ec', marginBottom: 8 }}>
        {form[field] ? (
          <img src={form[field]} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
            onLoad={e => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget
              setImageSizes(prev => ({ ...prev, [field]: { url: form[field], w, h } }))
            }} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#9ca3af' }}>
            No picture
          </div>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden
        onChange={e => handleFilePick(e, field, setUploadingFn, setError, setProgressFn)} />
      <button type="button" onClick={() => inputRef.current?.click()} disabled={isUploading}
        style={{
          width: '100%', height: 40, padding: '0 12px', borderRadius: 9, border: '1px solid #d0ddd5',
          background: isUploading ? '#f0f0f0' : '#fff', color: '#374151',
          fontSize: 12, fontWeight: 700, cursor: isUploading ? 'default' : 'pointer', fontFamily: 'inherit',
        }}
      >{isUploading ? 'Uploading…' : form[field] ? 'Replace' : 'Choose picture'}</button>
      {isUploading && (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 11, color: '#666' }}>
            {progress?.phase === 'compressing' ? 'Compressing picture…' : `Uploading… ${progress?.percent ?? 0}%`}
          </div>
          <div style={{ height: 5, background: '#e8f0ec', borderRadius: 999, overflow: 'hidden', marginTop: 4 }}>
            <div style={{
              height: '100%',
              width: progress?.phase === 'compressing' ? '100%' : `${progress?.percent ?? 0}%`,
              background: progress?.phase === 'compressing' ? '#9ca3af' : '#1a7a4a',
              transition: 'width 0.2s ease',
            }} />
          </div>
        </div>
      )}
      {error && <div style={{ marginTop: 6, fontSize: 11, color: '#dc2626', overflowWrap: 'anywhere' }}>⚠️ {error}</div>}
      {pictureWarning(field) && <div style={{ marginTop: 6, fontSize: 11, color: '#9a3412', overflowWrap: 'anywhere' }}>⚠️ {pictureWarning(field)}</div>}
    </div>
  )

  return (
    <div className="banner-editor-shell">
      <style>{`
        .banner-editor-shell { width: 100%; min-width: 0; }
        .banner-editor-cards { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: start; }
        .banner-editor-card { min-width: 0; overflow: hidden; }
        .banner-action-bar {
          position: sticky; bottom: 12px; z-index: 20;
          display: flex; align-items: center; justify-content: flex-end; gap: 10px;
          margin-top: 16px; padding: 12px 16px;
          background: #fff; border: 1px solid #e8f0ec; border-radius: 14px;
          box-shadow: 0 8px 24px rgba(15,23,42,0.08);
        }
        @media (max-width: 899px) {
          .banner-editor-cards { grid-template-columns: 1fr; }
        }
      `}</style>

      <div className="banner-editor-card" style={{ background: '#fff', borderRadius: 16, border: '1px solid #e8f0ec', padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#0f1410' }}>Live preview</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {[['desktop', 'Desktop'], ['mobile', 'Mobile']].map(([val, lbl]) => (
              <button key={val} type="button" onClick={() => setPreviewView(val)}
                style={{
                  height: 40, padding: '0 14px', borderRadius: 9, border: '1px solid #d0ddd5',
                  background: previewView === val ? '#1a7a4a' : '#fff',
                  color: previewView === val ? '#fff' : '#555',
                  fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                }}>
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <div style={{ borderRadius: 12, background: '#f4f7f5', padding: 12, overflow: 'hidden' }}>
          <BannerPreviewFrame mode={previewView} maxHeight={280}>
            <HeroBanner
              navigate={() => {}}
              slides={previewSlides}
              previewMode={previewView}
              pickMode={colorPickMode}
              onPreviewImageClick={colorPickMode ? handlePreviewImageClick : null}
            />
          </BannerPreviewFrame>
        </div>
      </div>

      <div className="banner-editor-cards" style={{ marginTop: 16 }}>
        <section className="banner-editor-card" style={{ background: '#fff', borderRadius: 16, border: '1px solid #e8f0ec', padding: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#0f1410', marginBottom: 16 }}>Content</div>

          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#888', marginBottom: 4 }}>TITLE</div>
            <input type="text" value={form.title} onChange={e => set('title', e.target.value)}
              placeholder="Buy. Sell. Discover. Everything Malawi."
              style={i} />
            <div style={{ fontSize: 11, marginTop: 4, color: form.title.length > 48 ? '#b45309' : '#888' }}>{form.title.length}/60</div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#888', marginBottom: 4 }}>DESCRIPTION</div>
            <textarea value={form.description} onChange={e => set('description', e.target.value)}
              placeholder="Supporting text for the banner"
              rows={3} style={{ ...i, height: 'auto', minHeight: 82, padding: '10px 12px', lineHeight: 1.4, resize: 'vertical' }} />
            <div style={{ fontSize: 11, marginTop: 4, color: form.description.length > 96 ? '#b45309' : '#888' }}>{form.description.length}/120</div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#888', marginBottom: 4 }}>BUTTON LABEL</div>
            <input type="text" maxLength={32} value={form.button_text}
              onChange={e => { set('button_text', e.target.value); setFormError('') }}
              placeholder="Explore Marketplace" style={i} />
            <div style={{ fontSize: 11, marginTop: 4, color: (form.button_text || '').length > 26 ? '#b45309' : '#888' }}>
              {(form.button_text || '').length}/32
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#888', marginBottom: 4 }}>LINK</div>
            <input type="text" value={form.button_link} onChange={e => { set('button_link', e.target.value); setFormError('') }}
              placeholder="/search or https://example.com" style={i} />
            <div style={{ fontSize: 11, marginTop: 4, color: form.button_link.trim() && !linkValid ? '#dc2626' : '#888', overflowWrap: 'anywhere' }}>
              Internal path starts with /. External links must start with https:// and open in a new tab.
            </div>
          </div>
        </section>

        <section className="banner-editor-card" style={{ background: '#fff', borderRadius: 16, border: '1px solid #e8f0ec', padding: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#0f1410', marginBottom: 16 }}>Pictures and colours</div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, marginBottom: 16 }}>
            {renderUploadBox({
              label: 'DESKTOP PICTURE',
              field: 'desktop_image_url',
              inputRef: fileRef,
              isUploading: uploading,
              progress: uploadProgress,
              error: uploadError,
              setError: setUploadError,
              setUploadingFn: setUploading,
              setProgressFn: setUploadProgress,
            })}
            {renderUploadBox({
              label: 'MOBILE PICTURE',
              hint: 'optional',
              field: 'mobile_image_url',
              inputRef: mobileFileRef,
              isUploading: mobileUploading,
              progress: mobileUploadProgress,
              error: mobileUploadError,
              setError: setMobileUploadError,
              setUploadingFn: setMobileUploading,
              setProgressFn: setMobileUploadProgress,
            })}
          </div>

          <div style={{ marginBottom: 16, minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#888', marginBottom: 6 }}>BACKGROUND</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              {[['auto', 'Auto'], ['solid', 'Solid'], ['gradient', 'Gradient']].map(([val, lbl]) => (
                <button key={val} type="button" onClick={() => selectBackgroundMode(val)}
                  style={{
                    height: 40, padding: '0 12px', borderRadius: 9, border: '1px solid #d0ddd5',
                    background: previewMode === val ? '#1a7a4a' : '#fff',
                    color: previewMode === val ? '#fff' : '#555',
                    fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                    whiteSpace: 'nowrap', flexShrink: 0,
                  }}>
                  {lbl}
                </button>
              ))}
              <input type="color" aria-label="Background colour picker"
                value={previewSolid}
                onChange={e => setBackgroundColor(e.target.value)}
                style={{ width: 40, height: 40, padding: 2, borderRadius: 9, border: '1px solid #d0ddd5', background: '#fff', cursor: 'pointer', flexShrink: 0 }} />
              <input type="text" value={form.background_color}
                onChange={e => setBackgroundColor(e.target.value)}
                placeholder="#0F9D58" maxLength={7} style={{ ...i, flex: '1 1 96px', width: 'auto', minWidth: 84 }} />
              <button type="button" title="Pick colour from preview image"
                onClick={() => { setColorPickMode(v => !v); setColorPickError('') }}
                style={{
                  height: 40, padding: '0 12px', borderRadius: 9,
                  border: colorPickMode ? '1px solid #1a7a4a' : '1px solid #d0ddd5',
                  background: colorPickMode ? '#e8f5ee' : '#fff',
                  color: colorPickMode ? '#1a7a4a' : '#555',
                  fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                  whiteSpace: 'nowrap', flexShrink: 0,
                }}>
                {colorPickMode ? 'Picking…' : 'Pick'}
              </button>
              <button type="button" onClick={handleRedetect} disabled={autoDetectLoading || !form.desktop_image_url}
                style={{
                  height: 40, padding: '0 12px', borderRadius: 9, border: '1px solid #d0ddd5',
                  background: '#fff', color: form.desktop_image_url ? '#1a7a4a' : '#aaa',
                  fontSize: 12, fontWeight: 700, cursor: autoDetectLoading || !form.desktop_image_url ? 'default' : 'pointer',
                  fontFamily: 'inherit', whiteSpace: 'nowrap', flexShrink: 0,
                }}>
                {autoDetectLoading ? 'Detecting…' : 'Re-detect'}
              </button>
            </div>

            {previewMode === 'gradient' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#888', whiteSpace: 'nowrap' }}>END COLOUR</span>
                <input type="color" aria-label="Second background colour picker"
                  value={previewSecond}
                  onChange={e => setSecondBackgroundColor(e.target.value)}
                  style={{ width: 40, height: 40, padding: 2, borderRadius: 9, border: '1px solid #d0ddd5', background: '#fff', cursor: 'pointer', flexShrink: 0 }} />
                <input type="text" value={form.background_color_2}
                  onChange={e => setSecondBackgroundColor(e.target.value)}
                  placeholder="#FFFFFF" maxLength={7} style={{ ...i, flex: '1 1 96px', width: 'auto', minWidth: 84 }} />
                <select value={previewDirection} onChange={e => set('background_direction', e.target.value)}
                  style={{ ...i, flex: '1 1 120px', width: 'auto', minWidth: 110 }}>
                  {BANNER_BG_DIRECTIONS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            )}

            {previewMode === 'auto' && (
              <div style={{ marginTop: 8 }}>
                {autoDetectLoading ? (
                  <div style={{ fontSize: 11, color: '#1a7a4a' }}>
                    Detecting background colour from the desktop picture…
                  </div>
                ) : autoDetectError ? (
                  <div style={{ fontSize: 12, color: '#dc2626', overflowWrap: 'anywhere' }}>⚠️ {autoDetectError}</div>
                ) : (
                  <>
                    <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 6 }}>
                      {!form.desktop_image_url
                        ? 'Upload a desktop picture to auto-match the background.'
                        : autoDetectInfo?.transparentEdge
                          ? 'Transparent left edge, so any solid colour blends. White is used until you choose Solid.'
                          : previewStops.length >= 2
                            ? `Auto-detected ${previewStops.length}-stop vertical gradient from the desktop picture.`
                            : 'Auto-detected solid colour from the desktop picture.'}
                    </div>
                    {autoDetectInfo && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: previewStops.length >= 2 ? 6 : 0 }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 8px', borderRadius: 999,
                          fontSize: 11, fontWeight: 800,
                          background: autoDetectInfo.rating === 'Good' ? '#e8f5ee' : autoDetectInfo.rating === 'Fair' ? '#fff7ed' : '#fef2f2',
                          color: autoDetectInfo.rating === 'Good' ? '#1a7a4a' : autoDetectInfo.rating === 'Fair' ? '#9a3412' : '#b91c1c',
                        }}>
                          Match: {autoDetectInfo.rating}
                        </span>
                        <span style={{ fontSize: 11, color: '#6b7280' }}>
                          {autoDetectInfo.outlierCount} outlier band{autoDetectInfo.outlierCount === 1 ? '' : 's'} · seam ΔE {autoDetectInfo.seamDifference.toFixed(3)}
                        </span>
                      </div>
                    )}
                    {autoDetectInfo?.transparentEdge && autoDetectInfo.suggestion && (
                      <div style={{ padding: '8px 10px', borderRadius: 9, background: '#fff7ed', border: '1px solid #fed7aa', color: '#9a3412', fontSize: 11, fontWeight: 600, lineHeight: 1.4, overflowWrap: 'anywhere' }}>
                        ⚠️ {autoDetectInfo.suggestion}
                      </div>
                    )}
                    {!autoDetectInfo?.transparentEdge && autoDetectInfo?.rating === 'Poor' && autoDetectInfo.suggestion && (
                      <div style={{ padding: '8px 10px', borderRadius: 9, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: 11, fontWeight: 600, lineHeight: 1.4, overflowWrap: 'anywhere' }}>
                        ⚠️ {autoDetectInfo.suggestion}
                      </div>
                    )}
                    {previewStops.length >= 2 && (
                      <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
                        {previewStops.map((stop, idx) => (
                          <span key={idx} title={`${stop.color} at ${stop.position}%`} style={{ flex: 1, height: 16, borderRadius: 4, background: stop.color, border: '1px solid #e5e7eb' }} />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
            {colorPickMode && (
              <div style={{ fontSize: 11, color: '#1a7a4a', marginTop: 8 }}>
                Click a pixel on the preview picture to use its colour.
              </div>
            )}
            {colorPickError && (
              <div style={{ fontSize: 12, color: '#dc2626', marginTop: 8, overflowWrap: 'anywhere' }}>⚠️ {colorPickError}</div>
            )}
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#888', marginBottom: 6 }}>TEXT COLOUR</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[['dark', 'Dark text'], ['light', 'White text']].map(([val, lbl]) => (
                <button key={val} type="button" onClick={() => set('text_color', val)}
                  style={{
                    height: 40, padding: '0 12px', borderRadius: 9, border: '1px solid #d0ddd5',
                    background: (form.text_color || 'dark') === val ? '#1a7a4a' : '#fff',
                    color: (form.text_color || 'dark') === val ? '#fff' : '#555',
                    fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                  }}>
                  {lbl}
                </button>
              ))}
            </div>
            {lowTextContrast && (
              <div style={{
                marginTop: 8, padding: '8px 10px', borderRadius: 9,
                background: '#fff7ed', border: '1px solid #fed7aa', color: '#9a3412',
                fontSize: 11, fontWeight: 600, lineHeight: 1.4, overflowWrap: 'anywhere',
              }}>
                ⚠️ Low contrast ({selectedTextContrast.toFixed(2)}:1). The selected text colour is below the 4.5:1 WCAG AA target on this background.
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="banner-action-bar" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          {formError && (
            <div style={{ padding: '8px 10px', borderRadius: 9, background: '#fef2f2', color: '#b91c1c', fontSize: 12, fontWeight: 600, overflowWrap: 'anywhere' }}>
              ⚠️ {formError}
            </div>
          )}
          {!linkValid && !formError && (
            <div style={{ fontSize: 12, color: '#b45309' }}>
              Enter a valid link to publish.
            </div>
          )}
          {!form.desktop_image_url.trim() && !formError && (
            <div style={{ fontSize: 12, color: '#b45309' }}>
              Upload a desktop picture to publish.
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
          <button type="button" onClick={onCancel}
            style={{
              height: 40, padding: '0 18px', borderRadius: 9, border: '1px solid #d0ddd5',
              background: '#fff', color: '#374151', fontSize: 13, fontWeight: 700,
              cursor: 'pointer', fontFamily: 'inherit',
            }}
          >Cancel</button>
          <button type="button" onClick={handleSave} disabled={!canPublish}
            style={{
              height: 40, padding: '0 20px', borderRadius: 9, border: 'none',
              background: canPublish ? '#1a7a4a' : '#c7d3cc', color: '#fff',
              fontSize: 13, fontWeight: 700, cursor: canPublish ? 'pointer' : 'not-allowed', fontFamily: 'inherit',
            }}
          >{saving ? 'Publishing...' : 'Publish'}</button>
        </div>
      </div>
    </div>
  )
}

const i = {
  width: '100%', height: 40, padding: '0 12px', borderRadius: 10, border: '1px solid #d0ddd5',
  fontSize: 14, fontFamily: 'inherit', boxSizing: 'border-box', outline: 'none',
}

// ── Styles ───────────────────────────────────────────────
const S = {
  shell:       { display: 'flex', minHeight: '100vh', background: '#f4f7f5', fontFamily: "'DM Sans', system-ui, sans-serif" },
  loadWrap:    { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100dvh', background: '#f4f7f5' },
  spinner:     { width: 30, height: 30, border: '3px solid #e0ebe3', borderTopColor: '#1a7a4a', borderRadius: '50%', animation: 'spin 0.8s linear infinite' },
  miniSpinner: { width: 13, height: 13, border: '2px solid rgba(255,255,255,0.35)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' },

  // Sidebar
  sidebar:       { width: 240, background: '#0f1f16', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '100vh', flexShrink: 0, position: 'sticky', top: 0 },
  sidebarTop:    { padding: '24px 16px 16px' },
  sidebarBottom: { padding: '16px' },
  brand:         { display: 'flex', alignItems: 'center', gap: 12 },
  brandIcon:     { width: 38, height: 38, background: '#1a7a4a', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  brandName:     { fontSize: 15, fontWeight: 800, color: '#fff', letterSpacing: '-0.3px' },
  brandBadge:    { fontSize: 9, fontWeight: 700, color: '#5de89e', letterSpacing: 1, marginTop: 1 },
  navLabel:      { fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.25)', letterSpacing: 1.2, marginBottom: 6, paddingLeft: 12 },
  navItem:       { display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '10px 12px', borderRadius: 10, border: 'none', background: 'none', color: 'rgba(255,255,255,0.55)', fontSize: 14, fontWeight: 500, cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s', fontFamily: "'DM Sans', system-ui, sans-serif", marginBottom: 2 },
  navItemActive: { background: 'rgba(255,255,255,0.1)', color: '#fff', fontWeight: 700 },
  navPill:       { marginLeft: 'auto', background: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20 },
  adminCard:     { display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: '10px 12px', marginBottom: 10 },
  adminAvatar:   { width: 34, height: 34, borderRadius: '50%', background: '#1a7a4a', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 13, fontWeight: 700, flexShrink: 0 },
  adminName:     { fontSize: 12, fontWeight: 700, color: '#fff', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' },
  adminRole:     { fontSize: 10, color: 'rgba(255,255,255,0.35)', marginTop: 1 },
  logoutBtn:     { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', background: 'rgba(220,38,38,0.12)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 10, padding: '9px', color: '#f87171', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: "'DM Sans', system-ui, sans-serif", transition: 'background 0.15s' },

  // Main
  main:     { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' },
  topbar:   { background: '#fff', borderBottom: '1px solid #e8f0ec', padding: '16px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'sticky', top: 0, zIndex: 50 },
  topbarTitle: { fontSize: 18, fontWeight: 800, color: '#0f1410' },
  topbarSub:   { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  searchBar:   { display: 'flex', alignItems: 'center', gap: 8, background: '#f4f7f5', border: '1px solid #e0e8e2', borderRadius: 10, padding: '8px 12px' },
  searchInput: { border: 'none', background: 'none', outline: 'none', fontSize: 13, color: '#111', width: 180, fontFamily: "'DM Sans', system-ui, sans-serif" },
  filterSelect: { border: 'none', background: 'none', fontSize: 12, color: '#555', cursor: 'pointer', fontFamily: "'DM Sans', system-ui, sans-serif" },
  content:  { padding: 24, animation: 'fadeUp 0.25s ease', overflowY: 'auto' },

  // Stats
  statsGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 24 },
  statCard:  { borderRadius: 14, padding: '20px', animation: 'fadeUp 0.3s ease both' },
  statVal:   { fontSize: 32, fontWeight: 900, lineHeight: 1 },
  statLabel: { fontSize: 12, fontWeight: 600, marginTop: 4, textTransform: 'uppercase', letterSpacing: 0.5 },

  // Table
  tableCard:   { background: '#fff', borderRadius: 16, border: '1px solid #e8f0ec', overflow: 'hidden' },
  tableHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid #e8f0ec' },
  tableTitle:  { fontSize: 14, fontWeight: 800, color: '#111' },
  viewAllBtn:  { background: '#e6f4ec', color: '#1a7a4a', border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: "'DM Sans', system-ui, sans-serif" },
  table:       { width: '100%', borderCollapse: 'collapse' },
  thead:       { background: '#f9fbfa' },
  th:          { padding: '10px 16px', fontSize: 11, fontWeight: 700, color: '#9ca3af', textAlign: 'left', textTransform: 'uppercase', letterSpacing: 0.6, borderBottom: '1px solid #e8f0ec' },
  tr:          { transition: 'background 0.1s' },
  td:          { padding: '12px 16px', fontSize: 13, color: '#111', borderBottom: '1px solid #f0f5f2', verticalAlign: 'middle' },
  thumbBox:    { width: 38, height: 38, borderRadius: 8, background: '#f0f5f1', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 },
  thumbImg:    { width: '100%', height: '100%', objectFit: 'cover' },
  listingTitle: { fontSize: 13, fontWeight: 700, color: '#111' },
  listingMeta:  { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  cityBadge:   { background: '#f3f4f6', color: '#555', fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 20 },
  badge:       { display: 'inline-flex', alignItems: 'center', fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 20 },

  // Users
  userRow:    { display: 'flex', alignItems: 'center', gap: 14, padding: '13px 20px', borderBottom: '1px solid #f0f5f2', transition: 'background 0.1s' },
  userAvatar: { width: 40, height: 40, borderRadius: '50%', background: '#e6f4ec', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1a7a4a', fontSize: 15, fontWeight: 800, flexShrink: 0, overflow: 'hidden' },
  userName:   { fontSize: 13, fontWeight: 700, color: '#111' },
  userMeta:   { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  roleBtn:    { fontSize: 12, fontWeight: 700, padding: '6px 12px', borderRadius: 9, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: "'DM Sans', system-ui, sans-serif" },

  // Featured
  featGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 14 },
  featCard: { background: '#fff', borderRadius: 14, overflow: 'hidden', border: '1px solid #e8f0ec', transition: 'transform 0.18s, box-shadow 0.18s' },
  starBtn:  { width: 30, height: 30, borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s' },

  // Toast
  toast: { position: 'fixed', bottom: 28, left: '50%', transform: 'translateX(-50%)', background: '#0f1f16', color: '#5de89e', fontSize: 13, fontWeight: 700, padding: '11px 22px', borderRadius: 30, zIndex: 9999, boxShadow: '0 4px 20px rgba(0,0,0,0.25)', animation: 'fadeUp 0.25s ease', whiteSpace: 'nowrap', pointerEvents: 'none' },
}