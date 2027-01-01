import { T } from '../constants/tokens'
import { MALAWI_DISTRICTS } from '../constants/malawiDistricts'
import { joinPlace } from './place'

// ── Geo helpers ──────────────────────────────────────────────

/** Match free-text from geocoder to a known Malawi district (case-insensitive). */
function matchMalawiDistrict(...candidates) {
  for (const raw of candidates) {
    if (!raw) continue
    const n = String(raw).trim().toLowerCase()
      .replace(/\s+district$/i, '')
      .replace(/\s+region$/i, '')
    const hit = MALAWI_DISTRICTS.find(d => d.toLowerCase() === n)
    if (hit) return hit
    // Partial: "Blantyre City" → Blantyre
    const partial = MALAWI_DISTRICTS.find(d =>
      n.includes(d.toLowerCase()) || d.toLowerCase().includes(n),
    )
    if (partial) return partial
  }
  return null
}

/**
 * Fast first fix from Wi-Fi/mobile network, refined by GPS if it arrives soon.
 * Resolves as soon as the fix is good enough, and never waits past 15 s.
 */
export function getPreciseCoords() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    let best = null, done = false, id = null, soft = null
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(soft); clearTimeout(hard)
      navigator.geolocation.clearWatch(id)
      resolve(best)
    }
    const take = ({ coords }) => {
      if (done) return
      if (!best || coords.accuracy < best.accuracy) best = coords
      if (best.accuracy <= 50) return finish()
      if (!soft) soft = setTimeout(finish, 4000)
    }
    // Long enough to cover the permission prompt
    const hard = setTimeout(finish, 15000)
    const fail = (err) => { if (err.code === 1) finish() }
    navigator.geolocation.getCurrentPosition(take, fail, { enableHighAccuracy: false, maximumAge: 60000, timeout: 10000 })
    id = navigator.geolocation.watchPosition(take, fail, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 })
  })
}

async function getJson(url) {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 4000)
  try {
    const res = await fetch(url, { signal: ctl.signal })
    if (!res.ok) throw new Error(String(res.status))
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

/** Address parts from OpenStreetMap, with a backup service if it is slow or refuses. */
async function reverseGeocode(lat, lng) {
  try {
    const d = await getJson(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1&zoom=18&accept-language=en`)
    if (d.address) return d.address
  } catch { /* use backup */ }
  try {
    const d = await getJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`)
    return { city: d.city, suburb: d.locality, state: d.principalSubdivision, country: d.countryCode === 'MW' ? 'Malawi' : d.countryName }
  } catch {
    return {}
  }
}

async function locate() {
  const c = await getPreciseCoords()
  if (!c) return null
  const a = await reverseGeocode(c.latitude, c.longitude)
  const city = a.city || a.town || matchMalawiDistrict(a.state, a.county, a.state_district)
    || a.municipality || a.village || a.county || a.state || ''
  const district = joinPlace(city, a.country || 'Malawi') || null
  const area = String(a.neighbourhood || a.suburb || a.quarter || a.residential || a.village || a.hamlet || '')
    .replace(/^Area\s*(\d+)/i, 'Area $1')
  const label = [area !== city && area, district].filter(Boolean).join(', ') || null
  return {
    label, area: area && area !== city ? area : null, district, city: city || area || null,
    country: a.country || null, lat: c.latitude, lng: c.longitude,
    accuracy: Math.round(c.accuracy),
  }
}

let pending = null
let pendingAt = 0

/** Shared lookup: callers within a minute reuse it. Pass fresh to detect again. */
export function getGPSLocation(fresh = false) {
  if (!fresh && pending && Date.now() - pendingAt < 60000) return pending
  pendingAt = Date.now()
  const run = locate().then((result) => {
    // Do not keep a failed or unnamed result
    if (!result?.district && pending === run) pending = null
    return result
  })
  pending = run
  return run
}

/** @returns {Promise<string|null>} city / area label for simple callers */
export async function getGPSCity() {
  const loc = await getGPSLocation()
  return loc?.label || loc?.city || loc?.district || null
}

export async function getDBCities(sb) {
  const { data } = await sb
    .from('listings')
    .select('city')
    .not('city', 'is', null)
    .eq('status', 'active')
  return [...new Set((data || []).map(r => r.city?.trim()).filter(Boolean))].sort()
}

// ── Location relevance (Looking For feed) ─────────────────────

function normLoc(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+district$/i, '')
    .replace(/\s+region$/i, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Extract matchable place tokens from a GPS/profile location object or free string. */
export function viewerLocationTokens(viewerLoc) {
  if (!viewerLoc) return []
  if (typeof viewerLoc === 'string') {
    return viewerLoc.split(/[,/|]/).map(normLoc).filter(Boolean)
  }
  const parts = [
    viewerLoc.district,
    viewerLoc.area,
    viewerLoc.city,
    viewerLoc.label,
  ]
  const tokens = new Set()
  for (const p of parts) {
    if (!p) continue
    const n = normLoc(p)
    if (n) tokens.add(n)
    // also split "Area 25, Lilongwe" style
    String(p).split(/[,/|]/).forEach(bit => {
      const t = normLoc(bit)
      if (t) tokens.add(t)
    })
  }
  return [...tokens]
}

/**
 * How well a Looking For request matches where the *viewer* is.
 * Primary signal: buyer's "looking in" cities (where they want the product).
 * Secondary: buyer stay city (weaker).
 *
 * Example: request looking in [Lilongwe, Blantyre] → Blantyre viewer scores high.
 */
export function locationMatchScore(req, viewerLoc) {
  const tokens = viewerLocationTokens(viewerLoc)
  if (!tokens.length) return 0

  const looking = (req.cities?.length ? req.cities : []).filter(Boolean)
  const stay = req.city || req.detected_city || null

  let best = 0
  for (const place of looking) {
    const p = normLoc(place)
    if (!p) continue
    for (const t of tokens) {
      if (p === t) best = Math.max(best, 100)
      else if (p.includes(t) || t.includes(p)) best = Math.max(best, 85)
    }
  }

  if (stay) {
    const s = normLoc(stay)
    for (const t of tokens) {
      if (s === t) best = Math.max(best, 40)
      else if (s.includes(t) || t.includes(s)) best = Math.max(best, 30)
    }
  }

  return best
}

/**
 * Sort Looking For list: local matches first, then secondary sortBy.
 * Mutates a copy — does not mutate input.
 */
export function sortRequestsByViewerLocation(list, viewerLoc, sortBy = 'recent') {
  const scored = (list || []).map(r => ({
    r,
    loc: locationMatchScore(r, viewerLoc),
  }))

  const secondary = (a, b) => {
    if (sortBy === 'budget') return (b.budget || 0) - (a.budget || 0)
    if (sortBy === 'demand') return (b.offer_count || 0) - (a.offer_count || 0)
    if (sortBy === 'urgent') {
      const rank = { urgent: 0, this_week: 1, flexible: 2 }
      return (rank[a.urgency] ?? 3) - (rank[b.urgency] ?? 3)
    }
    // recent (default)
    return new Date(b.created_at || 0) - new Date(a.created_at || 0)
  }

  scored.sort((x, y) => {
    // Local looking-area matches always float to top
    if (y.loc !== x.loc) return y.loc - x.loc
    return secondary(x.r, y.r)
  })

  return scored.map(({ r, loc }) => ({ ...r, _locScore: loc }))
}

// ── Distance (seller → buyer) ─────────────────────────────────
/**
 * Approximate centre coordinates for Malawi districts & major towns.
 * Used for estimated distance when exact GPS was not saved on the request.
 */
export const MALAWI_PLACE_COORDS = {
  balaka: { lat: -14.9889, lng: 34.9556 },
  blantyre: { lat: -15.7861, lng: 35.0058 },
  chikwawa: { lat: -16.0333, lng: 34.8000 },
  chiradzulu: { lat: -15.7000, lng: 35.1833 },
  chitipa: { lat: -9.7019, lng: 33.2700 },
  dedza: { lat: -14.3779, lng: 34.3332 },
  dowa: { lat: -13.6531, lng: 33.9361 },
  karonga: { lat: -9.9333, lng: 33.9333 },
  kasungu: { lat: -13.0333, lng: 33.4833 },
  likoma: { lat: -12.0667, lng: 34.7333 },
  lilongwe: { lat: -13.9626, lng: 33.7741 },
  machinga: { lat: -15.1667, lng: 35.3000 },
  mangochi: { lat: -14.4781, lng: 35.2645 },
  mchinji: { lat: -13.7984, lng: 32.8802 },
  mulanje: { lat: -16.0316, lng: 35.5000 },
  mwanza: { lat: -15.6026, lng: 34.5241 },
  mzimba: { lat: -11.9000, lng: 33.6000 },
  mzuzu: { lat: -11.4587, lng: 34.0151 },
  neno: { lat: -15.4000, lng: 34.6500 },
  'nkhata bay': { lat: -11.6066, lng: 34.2907 },
  nkhotakota: { lat: -12.9274, lng: 34.2961 },
  nsanje: { lat: -16.9200, lng: 35.2600 },
  ntcheu: { lat: -14.8200, lng: 34.6400 },
  ntchisi: { lat: -13.3667, lng: 33.9167 },
  phalombe: { lat: -15.8000, lng: 35.6500 },
  rumphi: { lat: -11.0167, lng: 33.8667 },
  salima: { lat: -13.7804, lng: 34.4587 },
  thyolo: { lat: -16.0700, lng: 35.1400 },
  zomba: { lat: -15.3850, lng: 35.3188 },
  limbe: { lat: -15.8167, lng: 35.0500 },
  liwonde: { lat: -15.0667, lng: 35.2333 },
  nchalo: { lat: -16.2667, lng: 34.9167 },
  'monkey bay': { lat: -14.0833, lng: 34.9167 },
}

/** Haversine distance in km between two WGS84 points. */
export function haversineKm(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every(n => Number.isFinite(Number(n)))) return null
  const toRad = d => (Number(d) * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/** Resolve a free-text place to approximate coords (Malawi-aware). */
export function coordsForPlace(place) {
  if (!place) return null
  if (typeof place === 'object' && Number.isFinite(place.lat) && Number.isFinite(place.lng)) {
    return { lat: Number(place.lat), lng: Number(place.lng), approx: false }
  }
  const raw = String(place)
  // Try each comma-separated part ("Area 25, Lilongwe")
  const parts = raw.split(/[,/|]/).map(s => s.trim()).filter(Boolean)
  for (const part of [raw, ...parts]) {
    const n = normLoc(part)
    if (!n) continue
    if (MALAWI_PLACE_COORDS[n]) {
      return { ...MALAWI_PLACE_COORDS[n], approx: true, place: part }
    }
    const key = Object.keys(MALAWI_PLACE_COORDS).find(k => n.includes(k) || k.includes(n))
    if (key) return { ...MALAWI_PLACE_COORDS[key], approx: true, place: part }
  }
  return null
}

/**
 * Best estimate of buyer's physical location for distance:
 * 1) saved lat/lng on request
 * 2) stay city (where buyer stays)
 * 3) first looking-in city
 */
export function buyerCoords(req) {
  const lat = req?.lat != null ? Number(req.lat) : NaN
  const lng = req?.lng != null ? Number(req.lng) : NaN
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng, approx: false, place: req.city || req.detected_city || 'Buyer' }
  }
  const stay = coordsForPlace(req?.city || req?.detected_city)
  if (stay) return stay
  const looking = (req?.cities || []).find(Boolean)
  return coordsForPlace(looking)
}

/**
 * Estimated distance from seller (viewer GPS) to buyer.
 * @returns {{ km: number, label: string, approx: boolean, place: string } | null}
 */
export function estimateDistanceToBuyer(req, sellerLoc) {
  if (!sellerLoc) return null
  const sLat = Number(sellerLoc.lat)
  const sLng = Number(sellerLoc.lng)
  let from = Number.isFinite(sLat) && Number.isFinite(sLng)
    ? { lat: sLat, lng: sLng }
    : coordsForPlace(sellerLoc.district || sellerLoc.city || sellerLoc.label || sellerLoc)
  if (!from) return null

  const to = buyerCoords(req)
  if (!to) return null

  const km = haversineKm(from.lat, from.lng, to.lat, to.lng)
  if (km == null) return null

  const approx = !!(to.approx || from.approx || sellerLoc.approx)
  // A rough GPS fix (network location) is marked ≈ so it is not read as exact
  const rough = approx || Number(sellerLoc.accuracy) > 100
  const value = km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 2 : 1)} km`
  const label = `${rough ? '≈ ' : ''}${value}`

  return {
    km,
    label,
    approx,
    place: to.place || req.city || 'buyer',
  }
}

/** Annotate requests with _distanceKm / _distanceLabel for UI. */
export function withDistanceToBuyer(list, sellerLoc) {
  return (list || []).map(r => {
    const d = estimateDistanceToBuyer(r, sellerLoc)
    return {
      ...r,
      _distanceKm: d?.km ?? null,
      _distanceLabel: d?.label ?? null,
      _distanceApprox: d?.approx ?? false,
      _distancePlace: d?.place ?? null,
    }
  })
}

// ── Scoring ──────────────────────────────────────────────────
export function getDemandLevel(req) {
  const s = (req.offer_count || 0) * 3 + (req.view_count || 0) * 0.1 + (req.urgency === 'urgent' ? 10 : 0)
  if (s >= 20 || req.urgency === 'urgent') return { label: 'High Demand', color: T.red,   bg: '#fef2f2', dot: T.red }
  if (s >= 8)                              return { label: 'Active',      color: T.amber, bg: '#fffbeb', dot: T.amber }
  return                                          { label: 'New',         color: T.green, bg: T.greenL,  dot: T.green }
}

export function getMatchScore(req, myListings) {
  if (!myListings?.length) return null
  let best = 0
  for (const l of myListings) {
    let s = 0
    if (l.category === req.category) s += 40
    const rc = (req.cities || [req.city]).filter(Boolean).map(c => c?.toLowerCase())
    if (l.city && rc.includes(l.city.toLowerCase())) s += 35
    if (req.budget && l.price && l.price <= req.budget) s += 25
    if (s > best) best = s
  }
  return best > 0 ? best : null
}

// ── Formatters ───────────────────────────────────────────────
export function timeAgo(ts) {
  if (!ts) return ''
  const d = Date.now() - new Date(ts), h = Math.floor(d / 3600000), m = Math.floor(d / 60000)
  if (h >= 24) return `${Math.floor(h / 24)}d ago`
  if (h >= 1)  return `${h}h ago`
  if (m < 1)   return 'just now'
  return `${m}m ago`
}

export function fmtMWK(n) {
  if (!n && n !== 0) return ''
  if (n >= 1_000_000) return `MK ${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)     return `MK ${(n / 1_000).toFixed(0)}K`
  return `MK ${n.toLocaleString()}`
}
/** Coordinates for a typed "area, city, country" anywhere in the world. */
export async function findPlace(query) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`)
    const [hit] = await res.json()
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null
  } catch {
    return null
  }
}
