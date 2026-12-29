import { supabase } from '../lib/supabase'

export function randBetween(a, b) {
  return Math.floor(Math.random() * (b - a + 1)) + a
}

// ── In-session image cache ────────────────────────────────
// Remembers which image URLs have already finished loading in this tab.
// Cards reuse the exact URL (R2 public, immutable) so when the user scrolls
// back to an already-viewed item, the <img> renders instantly and skips the
// blur/fade "reveal" animation that otherwise replays and reads as a reload.
const loadedImageUrls = new Set()

export function imageUrlLoaded(url) {
  return !!(url && loadedImageUrls.has(url))
}

export function markImageUrlLoaded(url) {
  if (url) loadedImageUrls.add(url)
}

export function isFlashActive(listing) {
  if (!listing.flash_sale_price || !listing.flash_sale_expires_at) return false
  return new Date(listing.flash_sale_expires_at) > new Date()
}

/**
 * Phase 2.4 — featured badges / pins: featured_until > now() only.
 * Falls back to legacy booleans only when featured_until is not in the payload
 * (older select lists). Prefer selecting featured_until on all listing queries.
 */
export function isListingFeatured(listing) {
  if (!listing) return false
  if (Object.prototype.hasOwnProperty.call(listing, 'featured_until')) {
    if (listing.featured_until == null || listing.featured_until === '') return false
    return new Date(listing.featured_until).getTime() > Date.now()
  }
  return !!(listing.is_featured || listing.featured)
}

/**
 * Phase 3.2 — fair featured rotation (client-side, O(n log n), no extra network).
 *
 * Equal product exposure:
 * - Every active featured listing appears exactly once per cycle.
 * - Round-robins across sellers so one seller cannot monopolize consecutive slots.
 * - Within each seller, listing order rotates on a time bucket.
 * - Optional maxPerSeller only reorders priority; default Infinity includes all
 *   products in one fair pass (no product left out of the rotation).
 *
 * @param {Array} listings  Active featured rows
 * @param {{ intervalMs?: number, maxPerSeller?: number, now?: number }} [opts]
 * @returns {Array} New array, same objects reordered
 */
export function rotateFeaturedFairly(listings, opts = {}) {
  const {
    intervalMs = 30_000,
    // Default: include every product — fair for all featured listings
    maxPerSeller = Number.POSITIVE_INFINITY,
    now = Date.now(),
  } = opts

  if (!listings?.length) return []
  if (listings.length === 1) return listings.slice()

  const seed = Math.floor(now / intervalMs) >>> 0

  // Deterministic hash for stable order within a time bucket (no Math.random)
  const hashKey = (key) => {
    const s = String(key ?? '')
    let h = seed * 2654435761
    for (let i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 2246822519)
    }
    return h >>> 0
  }

  // Group by seller (fallback to listing id if missing seller)
  const bySeller = new Map()
  for (const l of listings) {
    const sid = l.seller_id || l.shop_id || l.id
    let arr = bySeller.get(sid)
    if (!arr) {
      arr = []
      bySeller.set(sid, arr)
    }
    arr.push(l)
  }

  // Within each seller, rotate which of their listings appear first
  for (const arr of bySeller.values()) {
    arr.sort((a, b) => hashKey(a.id) - hashKey(b.id))
  }

  // Rotate seller order each bucket
  const sellerIds = [...bySeller.keys()].sort(
    (a, b) => hashKey(`seller:${a}`) - hashKey(`seller:${b}`),
  )

  // Primary = up to maxPerSeller per seller; remainder after a full fair pass.
  // Infinity max → every listing in primary (true equal product inclusion).
  const primaryQueues = []
  const overflowQueues = []
  const cap = Number.isFinite(maxPerSeller) ? Math.max(1, Math.floor(maxPerSeller)) : Infinity
  for (const sid of sellerIds) {
    const items = bySeller.get(sid) || []
    if (!Number.isFinite(cap) || items.length <= cap) {
      primaryQueues.push(items.slice())
    } else {
      primaryQueues.push(items.slice(0, cap))
      overflowQueues.push(items.slice(cap))
    }
  }

  const roundRobin = (queues) => {
    const out = []
    const qs = queues.map(q => q.slice()).filter(q => q.length)
    let progressed = true
    let guard = 0
    while (progressed && guard < listings.length + 4) {
      progressed = false
      for (const q of qs) {
        if (q.length) {
          out.push(q.shift())
          progressed = true
        }
      }
      guard++
    }
    return out
  }

  const ordered = [...roundRobin(primaryQueues), ...roundRobin(overflowQueues)]

  // Safety: append any listing missing from rotation (should never happen)
  if (ordered.length < listings.length) {
    const seen = new Set(ordered.map(l => l.id))
    for (const l of listings) {
      if (l?.id != null && !seen.has(l.id)) ordered.push(l)
    }
  }
  return ordered
}

/**
 * Phase — Featured promotion priority sort.
 * Separates listings into tiers (paid promo → free promo → admin-featured),
 * rotates fairly within each tier, then concatenates in priority order.
 *
 * Tiers (listing._promoTier):
 *   0 = paid promotion  (listing_promotions.price_mwk > 0)
 *   1 = free promotion  (listing_promotions.price_mwk = 0)
 *   2 = admin-featured  (no matching listing_promotions row)
 *
 * @param {Array}  listings  Active featured rows with _promoTier set
 * @param {Object} [opts]   Same options passed to rotateFeaturedFairly
 * @returns {Array}
 */
export function prioritizeFeatured(listings, opts = {}) {
  if (!listings?.length) return []
  const tiers = [[], [], []]
  for (const l of listings) {
    const t = l._promoTier ?? 2
    if (tiers[t]) tiers[t].push(l)
    else tiers[2].push(l)
  }
  const out = []
  for (const group of tiers) {
    if (group.length) out.push(...rotateFeaturedFairly(group, opts))
  }
  return out
}

export function flashTimeLeft(expiresAt) {
  const ms = new Date(expiresAt) - Date.now()
  if (ms <= 0) return null
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

export function timeAgo(date) {
  const diff = Date.now() - new Date(date)
  const mins = Math.floor(diff / 60000)
  if (mins < 60) return mins + 'm'
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return hrs + 'h'
  const days = Math.floor(hrs / 24)
  if (days < 7) return days + 'd'
  return new Date(date).toLocaleDateString()
}

// ── Haversine distance in km ───────────────────────────────
export function getDistanceKm(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lat2 == null) return 9999
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// ─────────────────────────────────────────────────────────
// VIEW TRACKING
// Logged-in  → Supabase user_interactions table
// Guest      → sessionStorage fallback
// Reset only when ALL products viewed AND oldest > 24h
// ─────────────────────────────────────────────────────────
const VIEW_TTL_MS = 24 * 60 * 60 * 1000

// ── Batched write queue (avoids hammering on scroll) ──────
let _viewQueue = new Set()
let _flushTimer = null

export function markAsViewed(listingId, userId) {
  const key = String(listingId)
  _viewQueue.add(key)
  if (_flushTimer) return
  _flushTimer = setTimeout(async () => {
    const ids = [..._viewQueue]
    _viewQueue = new Set()
    _flushTimer = null
    try {
      if (userId) {
        // DB — upsert so no duplicates
        await supabase.from('user_interactions').upsert(
          ids.map(id => ({
            user_id:    userId,
            listing_id: id,
            viewed_at:  new Date().toISOString(),
          })),
          { onConflict: 'user_id,listing_id' }
        )
      } else {
        // Guest — sessionStorage
        const map = _getGuestViewedMap()
        const now = Date.now()
        ids.forEach(id => { map[id] = now })
        sessionStorage.setItem('viewedProducts', JSON.stringify(map))
      }
    } catch {}
  }, 1000)
}

export async function getViewedIds(userId, allProductIds = []) {
  try {
    if (userId) {
      const { data } = await supabase
        .from('user_interactions')
        .select('listing_id, viewed_at')
        .eq('user_id', userId)

      const rows = data || []
      const viewedIds = new Set(rows.map(r => String(r.listing_id)))

      // Check if ALL products have been viewed
      const allViewed = allProductIds.length > 0 &&
        allProductIds.every(id => viewedIds.has(String(id)))

      if (allViewed) {
        // Find oldest view timestamp
        const oldest = rows.reduce((min, r) =>
          new Date(r.viewed_at) < new Date(min) ? r.viewed_at : min,
          rows[0].viewed_at
        )
        if (Date.now() - new Date(oldest).getTime() > VIEW_TTL_MS) {
          // All seen + 24h passed → wipe and start fresh
          await supabase
            .from('user_interactions')
            .delete()
            .eq('user_id', userId)
          return new Set()
        }
      }
      return viewedIds

    } else {
      // Guest path
      const map = _getGuestViewedMap()
      const viewedIds = new Set(Object.keys(map))
      const allViewed = allProductIds.length > 0 &&
        allProductIds.every(id => viewedIds.has(String(id)))

      if (allViewed) {
        const oldest = Math.min(...Object.values(map))
        if (Date.now() - oldest > VIEW_TTL_MS) {
          sessionStorage.removeItem('viewedProducts')
          return new Set()
        }
      }
      return viewedIds
    }
  } catch {
    return new Set()
  }
}

function _getGuestViewedMap() {
  try {
    return JSON.parse(sessionStorage.getItem('viewedProducts') || '{}')
  } catch { return {} }
}

// ─────────────────────────────────────────────────────────
// SEARCH TRACKING
// Logged-in  → Supabase user_searches table
// Guest      → sessionStorage fallback
// ─────────────────────────────────────────────────────────
export async function trackSearch(term, userId) {
  if (!term || term.trim().length < 2) return
  const clean = term.trim().toLowerCase()
  try {
    if (userId) {
      await supabase.from('user_searches').insert({
        user_id:     userId,
        term:        clean,
        searched_at: new Date().toISOString(),
      })
    } else {
      const history = _getGuestSearchHistory()
      const updated = [clean, ...history.filter(t => t !== clean)].slice(0, 10)
      sessionStorage.setItem('searchHistory', JSON.stringify(updated))
    }
  } catch {}
}

export async function getSearchHistory(userId) {
  try {
    if (userId) {
      const { data } = await supabase
        .from('user_searches')
        .select('term')
        .eq('user_id', userId)
        .order('searched_at', { ascending: false })
        .limit(10)
      return (data || []).map(r => r.term)
    } else {
      return _getGuestSearchHistory()
    }
  } catch {
    return []
  }
}

function _getGuestSearchHistory() {
  try {
    return JSON.parse(sessionStorage.getItem('searchHistory') || '[]')
  } catch { return [] }
}

// ─────────────────────────────────────────────────────────
// SMART SORT
// Combines: search relevance (40%) + unseen (35%) + distance (25%)
// Now async because getViewedIds and getSearchHistory may hit DB
// ─────────────────────────────────────────────────────────
export async function sortProductsSmart(products, userLat, userLng, userId) {
  const allProductIds = products.map(p => String(p.id))

  const [viewedIds, searchHistory] = await Promise.all([
    getViewedIds(userId, allProductIds),
    getSearchHistory(userId),
  ])

  const MAX_DIST = 500

  return [...products].sort((a, b) => {
    const aViewed = viewedIds.has(String(a.id)) ? 1 : 0
    const bViewed = viewedIds.has(String(b.id)) ? 1 : 0

    const aSearchScore = _searchRelevance(a, searchHistory)
    const bSearchScore = _searchRelevance(b, searchHistory)

    const aDist      = getDistanceKm(userLat, userLng, a.latitude, a.longitude)
    const bDist      = getDistanceKm(userLat, userLng, b.latitude, b.longitude)
    const aDistScore = 1 - Math.min(aDist, MAX_DIST) / MAX_DIST
    const bDistScore = 1 - Math.min(bDist, MAX_DIST) / MAX_DIST

    const aFinal = (aSearchScore * 0.40) + ((1 - aViewed) * 0.35) + (aDistScore * 0.25)
    const bFinal = (bSearchScore * 0.40) + ((1 - bViewed) * 0.35) + (bDistScore * 0.25)

    return bFinal - aFinal
  })
}

function _searchRelevance(listing, searchHistory) {
  if (!searchHistory.length) return 0
  const text = [
    listing.title,
    listing.description,
    listing.category,
    ...(listing.tags || []),
  ].join(' ').toLowerCase()

  let score = 0
  searchHistory.forEach((term, idx) => {
    const weight = 1 / (idx + 1)
    const words  = term.split(' ').filter(w => w.length > 2)
    const hits   = words.filter(w => text.includes(w)).length
    score += (hits / Math.max(words.length, 1)) * weight
  })
  return Math.min(score, 1)
}

export function isListingActive(listing) {
  if (!listing) return false
  return ['published', 'active'].includes(listing.status)
}

export function isJobListing(listing) {
  if (!listing) return false
  const v = String(listing.type || listing.listing_type || listing.category || listing.kind || '').toLowerCase().trim()
  return v === 'job' || v === 'jobs'
}


export function getBannerCta(linked, customLabel) {
  if (customLabel && String(customLabel).trim()) return String(customLabel).trim()
  if (!linked) return 'Explore Marketplace'
  if (typeof linked === 'string') {
    const t = linked.toLowerCase()
    if (t.includes('service')) return 'Book now'
    if (t.includes('shop')) return 'Visit shop'
    if (t.includes('request')) return 'View request'
    return 'View product'
  }
  const type = String(
    linked.type || linked.kind || linked.entityType || linked.entity_type ||
    linked.__typename || linked.category || ''
  ).toLowerCase()
  if (type.includes('service')) return 'Book now'
  if (type.includes('shop')) return 'Visit shop'
  if (type.includes('request')) return 'View request'
  if (linked.rate != null || linked.provider_id != null || linked.providerId != null) return 'Book now'
  if (linked.slug != null || linked.logo_url != null || linked.logoUrl != null) return 'Visit shop'
  if (linked.budget != null) return 'View request'
  return 'View product'
}

export const BANNER_BG_DIRECTIONS = [
  'to bottom', 'to top', 'to right', 'to left',
  'to bottom right', 'to bottom left', 'to top right', 'to top left',
]

export function normalizeBannerHex(value) {
  const raw = String(value || '').trim()
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toUpperCase()
  if (/^#[0-9a-f]{3}$/i.test(raw)) return '#' + raw.slice(1).split('').map(c => c + c).join('').toUpperCase()
  return ''
}

export function parseBannerStops(value) {
  let arr = value
  if (typeof value === 'string') {
    try { arr = JSON.parse(value) } catch { arr = [] }
  }
  if (!Array.isArray(arr)) return []
  const parsed = arr.map((entry) => {
    let color = ''
    let position = null
    if (typeof entry === 'string') {
      color = normalizeBannerHex(entry)
    } else if (entry && typeof entry === 'object') {
      color = normalizeBannerHex(entry.color ?? entry.hex ?? entry.value)
      const rawPosition = entry.position ?? entry.offset ?? entry.at
      const numeric = typeof rawPosition === 'string' ? Number.parseFloat(rawPosition) : Number(rawPosition)
      if (Number.isFinite(numeric)) position = Math.max(0, Math.min(100, numeric))
    }
    if (!color) return null
    return { color, position }
  }).filter(Boolean)
  if (!parsed.length) return []
  return parsed.map((stop, index) => ({
    color: stop.color,
    position: stop.position == null
      ? (parsed.length === 1 ? 0 : (index / (parsed.length - 1)) * 100)
      : stop.position,
  })).sort((a, b) => a.position - b.position)
}

function parseVerticalObjectPosition(value) {
  const parts = String(value || '').trim().split(/\s+/).filter(Boolean)
  const vertical = parts[1] || 'center'
  if (vertical === 'top') return 0
  if (vertical === 'bottom') return 1
  if (vertical === 'center') return 0.5
  if (vertical.endsWith('%')) {
    const pct = Number.parseFloat(vertical)
    if (Number.isFinite(pct)) return Math.max(0, Math.min(1, pct / 100))
  }
  return 0.5
}

function buildAutoBackgroundStyle(stops, geometry) {
  if (stops.length === 1) return stops[0].color
  if (stops.length < 2) return null
  const defaultStops = stops.map(s => `${s.color} ${s.position.toFixed(2)}%`).join(', ')
  const cardHeight = Number(geometry?.cardHeight)
  const mediaWidth = Number(geometry?.mediaWidth)
  const imageWidth = Number(geometry?.imageWidth)
  const imageHeight = Number(geometry?.imageHeight)
  if (!(cardHeight > 0 && mediaWidth > 0 && imageWidth > 0 && imageHeight > 0)) {
    return `linear-gradient(to bottom, ${defaultStops})`
  }
  const scale = Math.min(mediaWidth / imageWidth, cardHeight / imageHeight)
  const displayHeight = imageHeight * scale
  const verticalPosition = parseVerticalObjectPosition(geometry?.imagePosition)
  const displayTop = Math.max(0, (cardHeight - displayHeight) * verticalPosition)
  const topPct = (displayTop / cardHeight) * 100
  const heightPct = (displayHeight / cardHeight) * 100
  const mapped = stops.map(s => `${s.color} ${(topPct + (s.position / 100) * heightPct).toFixed(2)}%`)
  const first = stops[0].color
  const last = stops[stops.length - 1].color
  return `linear-gradient(to bottom, ${first} 0%, ${mapped.join(', ')}, ${last} 100%)`
}

export function getBannerBackground(row = {}, geometry = null) {
  const solid = normalizeBannerHex(row.background_color) || '#FFFFFF'
  const second = normalizeBannerHex(row.background_color_2) || solid
  const mode = ['auto', 'solid', 'gradient'].includes(row.background_mode) ? row.background_mode : 'auto'
  const direction = BANNER_BG_DIRECTIONS.includes(row.background_direction) ? row.background_direction : 'to bottom'
  const stops = parseBannerStops(row.background_stops)
  let style = solid
  if (mode === 'gradient') {
    style = `linear-gradient(${direction}, ${solid}, ${second})`
  } else if (mode === 'auto') {
    style = buildAutoBackgroundStyle(stops, geometry) || solid
  }
  return {
    style,
    solid,
    second,
    mode,
    direction,
    stops,
  }
}

export function parseBannerLink(raw) {
  const value = String(raw ?? '').trim()
  if (!value) return { type: 'internal', href: '/' }
  if (value.startsWith('/') && !value.startsWith('//')) return { type: 'internal', href: value }
  if (/^https:\/\//i.test(value)) return { type: 'external', href: value }
  return { type: 'invalid', href: '' }
}
