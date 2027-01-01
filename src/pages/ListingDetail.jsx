import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { AUTH_PROFILE_SELECT, PUBLIC_PROFILE_SELECT, fetchAuthorizedPhone } from '../lib/profilePrivacy'
import {
  MapPin, CheckCircle, AlertTriangle, ShieldCheck, MessageCircle, Phone, Mail, Heart, Star,
  Pencil, Trash2, ChevronRight, ChevronLeft, Package, Copy, Check, Play, Share2, BadgeCheck,
  Zap, Flag, X, Facebook, Twitter, ArrowUpRight, Store, Map as MapIcon, Eye, Clock,
} from 'lucide-react'
import { formatPrice } from '../lib/format'
import { attributeRows } from '../config/listingFields'
import SokoNav from '../components/SokoNav'
import Comments from '../components/Comments'
import { resolveVouchChain, getTrustScore, getConfirmedDealCount } from '../utils/vouchUtils'
import { isListingFeatured } from '../utils/homeUtils'
import { featureExistingListing } from '../lib/featureListing'
import { featuredPriceLabel } from '../constants/featuredPricing'
import './listingDetail.css'

const CONDITIONS = {
  new: 'Brand New', like_new: 'Like New', used_good: 'Used - Good',
  used_fair: 'Used - Fair', for_parts: 'For Parts',
}
const AVAILABILITY = {
  in_stock: { label: 'In stock', tone: 'ok' },
  made_to_order: { label: 'Made to order', tone: 'warn' },
  not_available: { label: 'Not available', tone: 'bad' },
}
// Facts worth showing under the price, most useful first
const HIGHLIGHTS = [
  'year', 'mileage', 'transmission', 'fuel', 'bedrooms', 'bathrooms', 'size', 'plot_size',
  'storage', 'ram', 'engine_cc', 'furnished', 'guests', 'quantity', 'age', 'experience',
  'brand', 'material', 'delivery',
]
const REPORT_REASONS = [
  ['scam_or_fraud', 'Scam or fraud'],
  ['counterfeit', 'Counterfeit or fake item'],
  ['prohibited', 'Prohibited or illegal item'],
  ['misleading', 'Misleading description or price'],
  ['inappropriate', 'Inappropriate content'],
  ['other', 'Other'],
]
const SHOP_FIELDS = 'id, name, slug, logo_url, cover_url, city, is_verified, rating, review_count, listing_count, owner_id, is_active'
const LIVE = ['published', 'active']

const flashEnd = (l) => l?.flash_sale_expires_at || l?.flash_sale_ends_at
const isFlashActive = (l) => !!(l?.flash_sale_price && flashEnd(l) && new Date(flashEnd(l)) > new Date())

function timeLeft(end) {
  const ms = new Date(end) - Date.now()
  if (ms <= 0) return null
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h ${m}m`
  return h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`
}

function timeAgo(date) {
  const mins = Math.floor((Date.now() - new Date(date)) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function onlineLabel(lastSeen) {
  const mins = Math.floor((Date.now() - new Date(lastSeen)) / 60000)
  if (mins < 5) return 'Online now'
  if (mins < 60) return `Active ${mins}m ago`
  const hrs = Math.floor(mins / 60)
  return hrs < 24 ? `Active ${hrs}h ago` : null
}

// "Area, District", skipping anything that repeats
function locationLine(l) {
  const seen = new Set()
  return [l.area, l.city, (l.district || '').replace(/\s*district$/i, '')]
    .map((s) => (s || '').trim())
    .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()))
    .join(', ')
}

// wa.me needs the country code: 0991… becomes 265991…
function waNumber(raw) {
  const d = (raw || '').replace(/\D/g, '')
  return d.startsWith('0') ? `265${d.slice(1)}` : d
}

// Attribute rows, with size joined to its unit and lists kept as tags
function buildSpecs(listing) {
  const a = listing.attributes || {}
  return attributeRows(listing)
    .filter((r) => !(r.key === 'size_unit' && a.size != null))
    .map((r) => {
      if (r.key === 'size' && a.size_unit) return { ...r, value: `${r.value} ${a.size_unit}` }
      return Array.isArray(a[r.key]) ? { ...r, tags: a[r.key] } : r
    })
}

function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="ld-overlay" onClick={onClose}>
      <div className="ld-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="ld-sheet-head">
          <h2>{title}</h2>
          <button className="ld-icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Section({ title, extra, children }) {
  return (
    <section className="ld-card">
      {title && <div className="ld-card-head"><h2>{title}</h2>{extra}</div>}
      {children}
    </section>
  )
}

// Same levels as TrustBadge
const trustLevel = (n) => (n >= 30 ? 'Trusted' : n >= 15 ? 'Reliable' : n >= 5 ? 'Rising' : 'New')

// One verdict plus the facts behind it, to help a buyer decide
function SellerTrust({ trust, verified, rating, reviews }) {
  const { chain, score, deals } = trust
  const degree = chain?.degree
  const lowRated = reviews > 0 && rating < 3
  const signs = [verified, deals > 0, reviews > 0 && rating >= 4, !!degree].filter(Boolean).length
  const [tone, title, advice] = lowRated
    ? ['bad', 'Be careful', 'Buyers rated this seller low. Inspect well before paying.']
    : signs >= 3 || (verified && deals >= 3)
      ? ['ok', 'Strong record', 'Still check the item before you pay.']
      : signs > 0
        ? ['mid', 'Some history', 'Meet in person and check the item first.']
        : ['warn', 'No history yet', 'Do not pay before you have seen the item.']
  const Icon = tone === 'ok' || tone === 'mid' ? ShieldCheck : AlertTriangle
  const connection = degree === 1 ? 'You vouched for this seller'
    : degree === 2 ? `${chain.connector?.full_name || 'Someone you trust'} vouched for this seller`
      : null

  return (
    <div className="ld-trust">
      <div className={`ld-verdict ${tone}`}>
        <Icon size={22} />
        <div><b>{title}</b><span>{advice}</span></div>
      </div>
      <dl className="ld-stats">
        <div><dd>{deals}</dd><dt>Confirmed deal{deals === 1 ? '' : 's'}</dt></div>
        <div><dd>{trustLevel(score?.total_score ?? 0)}</dd><dt>Trust level</dt></div>
        <div><dd>{reviews > 0 ? rating.toFixed(1) : '—'}</dd><dt>{reviews > 0 ? `${reviews} review${reviews === 1 ? '' : 's'}` : 'No reviews'}</dt></div>
      </dl>
      <ul className="ld-checks">
        <li className={verified ? 'yes' : ''}>{verified ? <Check size={15} /> : <X size={15} />}{verified ? 'Identity verified' : 'Identity not verified'}</li>
        {connection && <li className="yes"><Check size={15} />{connection}</li>}
      </ul>
    </div>
  )
}

function Gallery({ media, title, badges }) {
  const [index, setIndex] = useState(0)
  const [full, setFull] = useState(false)
  const track = useRef(null)
  const count = media.length

  const show = (i) => {
    const el = track.current
    if (!el) return
    el.scrollTo({ left: ((i + count) % count) * el.clientWidth, behavior: 'smooth' })
  }
  const onScroll = (e) => {
    const i = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth)
    if (i !== index) {
      e.currentTarget.querySelectorAll('video').forEach((v) => v.pause())
      setIndex(i)
    }
  }

  useEffect(() => {
    if (!full) return
    const key = (e) => {
      if (e.key === 'Escape') setFull(false)
      if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % count)
      if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + count) % count)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [full, count])

  const closeFull = () => {
    setFull(false)
    const el = track.current
    if (el) el.scrollTo({ left: index * el.clientWidth })
  }

  return (
    <div className="ld-gallery">
      <div className="ld-stage">
        {count === 0 ? (
          <div className="ld-nophoto"><Package size={56} strokeWidth={1.2} />No photos</div>
        ) : (
          <div className="ld-track" ref={track} onScroll={onScroll}>
            {media.map((m, i) => (
              <div className="ld-slide" key={m.url}>
                {m.type === 'video' ? (
                  <video src={`${m.url}#t=0.1`} controls playsInline preload="metadata" />
                ) : (
                  <button type="button" onClick={() => setFull(true)} aria-label="View photo full screen">
                    <img src={m.url} alt={`${title}, photo ${i + 1}`}
                      loading={i === 0 ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : 'auto'} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {badges && <div className="ld-badges">{badges}</div>}
        {count > 1 && (
          <>
            <button className="ld-arrow prev" onClick={() => show(index - 1)} aria-label="Previous"><ChevronLeft size={20} /></button>
            <button className="ld-arrow next" onClick={() => show(index + 1)} aria-label="Next"><ChevronRight size={20} /></button>
            <span className="ld-count">{index + 1} / {count}</span>
          </>
        )}
      </div>

      {count > 1 && (
        <div className="ld-thumbs">
          {media.map((m, i) => (
            <button key={m.url} className={i === index ? 'on' : ''} onClick={() => show(i)} aria-label={`Show ${i + 1}`}>
              {m.type === 'video'
                ? <span className="ld-thumb-video"><Play size={18} fill="#fff" /></span>
                : <img src={m.url} alt="" loading="lazy" />}
            </button>
          ))}
        </div>
      )}

      {full && (
        <div className="ld-lightbox" onClick={closeFull}>
          <button className="ld-icon-btn ld-lightbox-close" aria-label="Close"><X size={20} /></button>
          {media[index].type === 'video'
            ? <video src={media[index].url} controls autoPlay playsInline onClick={(e) => e.stopPropagation()} />
            : <img src={media[index].url} alt={title} onClick={(e) => e.stopPropagation()} />}
          {count > 1 && (
            <div className="ld-lightbox-nav" onClick={(e) => e.stopPropagation()}>
              <button className="ld-icon-btn" onClick={() => setIndex((index - 1 + count) % count)} aria-label="Previous"><ChevronLeft size={20} /></button>
              <span>{index + 1} / {count}</span>
              <button className="ld-icon-btn" onClick={() => setIndex((index + 1) % count)} aria-label="Next"><ChevronRight size={20} /></button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Similar({ listing }) {
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  useEffect(() => {
    supabase.from('listings')
      .select('id, title, price, price_type, images, city, district, area, subcategory')
      .eq('category', listing.category)
      .in('status', LIVE)
      .neq('id', listing.id)
      .order('created_at', { ascending: false })
      .limit(12)
      .then(({ data }) => {
        const same = (x) => (x.subcategory === listing.subcategory ? 0 : 1)
        setItems((data || []).sort((a, b) => same(a) - same(b)).slice(0, 8))
      })
  }, [listing.id, listing.category, listing.subcategory])

  if (!items.length) return null
  return (
    <section className="ld-similar">
      <h2>You may also like</h2>
      <div className="ld-similar-grid">
        {items.map((it) => (
          <button key={it.id} className="ld-item" onClick={() => { navigate(`/listing/${it.id}`); window.scrollTo(0, 0) }}>
            <span className="ld-item-img">
              {it.images?.[0] ? <img src={it.images[0]} alt="" loading="lazy" /> : <Package size={28} strokeWidth={1.4} />}
            </span>
            <b>{it.price_type === 'free' ? 'Free' : it.price ? formatPrice(it.price) : 'Ask for price'}</b>
            <span className="ld-item-title">{it.title}</span>
            <small>{locationLine(it)}</small>
          </button>
        ))}
      </div>
    </section>
  )
}

export default function ListingDetail() {
  const { id } = useParams()
  // A new listing id starts from a clean page
  return <ListingView key={id} id={id} />
}

function ListingView({ id }) {
  const navigate = useNavigate()
  const [listing, setListing] = useState(null)
  const [seller, setSeller] = useState(null)
  const [sellerPhone, setSellerPhone] = useState(null)
  const [ownerShop, setOwnerShop] = useState(null)
  const [currentUser, setCurrentUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [flashTime, setFlashTime] = useState('')
  const [showShare, setShowShare] = useState(false)
  const [copied, setCopied] = useState(false)
  const [trust, setTrust] = useState(null)
  const [saved, setSaved] = useState(false)
  const [featuring, setFeaturing] = useState(false)
  const [notice, setNotice] = useState(null)
  const [expanded, setExpanded] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [showReport, setShowReport] = useState(false)
  const [reportReason, setReportReason] = useState(null)
  const [reportDetails, setReportDetails] = useState('')
  const [reportSubmitting, setReportSubmitting] = useState(false)
  const [reportSent, setReportSent] = useState(false)
  const [alreadyReported, setAlreadyReported] = useState(() => {
    try { return sessionStorage.getItem('soko_reported_' + id) === '1' } catch { return false }
  })
  const [search, setSearch] = useState('')
  const viewNotifSent = useRef(false)
  const [barHidden, setBarHidden] = useState(false)

  // Action bar: out of the way while scrolling down, back on scrolling up or at the end
  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (Math.abs(y - last) < 8) return
      const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 80
      setBarHidden(y > last && y > 120 && !atEnd)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => { loadListing() }, [])

  useEffect(() => {
    if (!listing || !isFlashActive(listing)) return
    const tick = () => setFlashTime(timeLeft(flashEnd(listing)) || '')
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [listing])

  const say = (msg) => { setNotice(msg); setTimeout(() => setNotice(null), 4000) }

  async function recordView(listingId) {
    if (!listingId) return
    try {
      let sessionKey = null
      try {
        sessionKey = sessionStorage.getItem('soko_view_session')
        if (!sessionKey) {
          sessionKey = `s_${Math.random().toString(36).slice(2)}_${Date.now()}`
          sessionStorage.setItem('soko_view_session', sessionKey)
        }
      } catch { /* private mode */ }
      await supabase.rpc('record_listing_view', {
        p_listing_id: listingId,
        p_session_key: sessionKey,
      })
    } catch { /* migration optional */ }
  }

  async function submitReport() {
    if (!reportReason || reportSubmitting) return
    setReportSubmitting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { navigate('/login'); return }
      const { error } = await supabase.from('user_reports').insert({
        reporter_id: user.id,
        reported_user_id: listing.seller_id || null,
        listing_id: listing.id,
        reason: reportReason,
        details: reportDetails.trim() || null,
      })
      if (error) throw error
      setReportSent(true)
      setAlreadyReported(true)
      try { sessionStorage.setItem('soko_reported_' + listing.id, '1') } catch { /* private mode */ }
    } catch (e) {
      alert(e?.message || 'Could not submit your report. Please try again.')
    } finally {
      setReportSubmitting(false)
    }
  }

  async function loadListing() {
    const [{ data: { user } }, { data }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from('listings').select('*').eq('id', id).single(),
    ])
    setCurrentUser(user)
    setListing(data)
    setLoading(false) // show the listing now; seller details fill in after
    if (!data) return
    recordView(data.id)
    if (user) {
      supabase.from('listing_saves').select('listing_id').eq('user_id', user.id).eq('listing_id', data.id)
        .then(({ data: rows }) => setSaved(!!rows?.length))
    }
    if (!data.seller_id) return
    loadSeller(user, data)
    loadShop(data).then(setOwnerShop).catch((e) => console.warn('Shop owner lookup failed:', e))
    if (user && user.id !== data.seller_id) {
      Promise.all([
        resolveVouchChain(user.id, data.seller_id),
        getTrustScore(data.seller_id),
        getConfirmedDealCount(data.seller_id),
      ]).then(([chain, score, deals]) => setTrust({ chain, score, deals })).catch(() => {})
    }

    if (user && data && data.seller_id && user.id !== data.seller_id && !viewNotifSent.current) {
      viewNotifSent.current = true
      try {
        const { data: myProf } = await supabase
          .from('profiles').select('full_name').eq('id', user.id).single()
        const viewerName = myProf?.full_name || 'Someone'
        await supabase.from('notifications').insert({
          user_id: data.seller_id,
          type: 'listing_view',
          title: '👁️ Someone viewed your listing',
          body: `${viewerName} viewed "${data.title}"`,
          message: `${viewerName} viewed "${data.title}"`,
          data: {
            listing_id: data.id,
            listing_title: data.title,
            listing_image: (data.images || [])[0] || null,
            viewer_id: user.id,
            viewer_name: viewerName,
          },
          read: false,
        })
      } catch (e) { console.warn('View notification error:', e) }
    }
  }

  async function loadSeller(user, data) {
    if (user) fetchAuthorizedPhone(data.seller_id).then(setSellerPhone)
    const { data: profile } = await supabase
      .from('profiles')
      .select(user ? AUTH_PROFILE_SELECT : PUBLIC_PROFILE_SELECT)
      .eq('id', data.seller_id)
      .maybeSingle()
    if (profile) return setSeller(profile)
    const { data: usr } = await supabase.from('users').select('*').eq('id', data.seller_id).maybeSingle()
    setSeller(usr ? { full_name: usr.name || null, avatar_url: usr.avatar_url || null } : null)
  }

  // The listing's shop, otherwise the seller's newest active shop
  async function loadShop(data) {
    if (data.shop_id) {
      const { data: byId } = await supabase.from('shops').select(SHOP_FIELDS).eq('id', data.shop_id).maybeSingle()
      if (byId && byId.is_active !== false) return byId
    }
    const { data: byOwner } = await supabase.from('shops').select(SHOP_FIELDS)
      .eq('owner_id', data.seller_id).eq('is_active', true)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    return byOwner || null
  }

  async function handleFeature() {
    if (!currentUser || featuring) return
    setFeaturing(true)
    try {
      const result = await featureExistingListing({ listing, user: currentUser, profileName: seller?.full_name })
      if (result?.free) await loadListing()
    } catch (e) {
      say(e?.message || 'Could not feature listing')
    } finally {
      setFeaturing(false)
    }
  }

  async function deleteListing() {
    setDeleting(true)
    const { error } = await supabase.from('listings').delete().eq('id', id)
    if (error) {
      setDeleting(false)
      setShowDeleteConfirm(false)
      return say(error.message || 'Could not delete the listing.')
    }
    navigate('/')
  }

  async function toggleSave() {
    if (!currentUser) return navigate('/login')
    const was = saved
    setSaved(!was)
    const { data, error } = await supabase.rpc('toggle_listing_save', { p_listing_id: listing.id })
    if (error) { setSaved(was); say('Could not save. Try again.') }
    else if (typeof data === 'boolean') setSaved(data)
  }

  function chat() {
    navigate(`/chat/${listing.seller_id}/${listing.id}?src=listing`, { state: { source: 'listing' } })
  }

  function share() {
    if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
      navigator.share({ title: listing.title, text: `Check out this listing on SokoMW: ${listing.title}`, url: window.location.href })
        .catch((e) => { if (e?.name !== 'AbortError') setShowShare(true) })
    } else setShowShare(true)
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { say('Could not copy the link.') }
  }

  if (loading) return (
    <div className="ld-page ld-state" aria-busy="true"><div className="ld-spinner" /></div>
  )
  if (!listing) return (
    <div className="ld-page ld-state">
      <Package size={48} strokeWidth={1.3} />
      <h2>Listing not found</h2>
      <p>It may have been sold or removed.</p>
      <button className="ld-btn primary" onClick={() => navigate('/')}>Back to Home</button>
    </div>
  )

  const media = [
    ...(listing.images || []).map((url) => ({ url, type: 'image' })),
    ...(listing.videos || []).map((url) => ({ url, type: 'video' })),
  ]
  const isOwner = !!currentUser && currentUser.id === listing.seller_id
  const sold = listing.status === 'sold' || !!listing.sold_at
  const live = !sold && (!listing.status || LIVE.includes(listing.status))
  const featured = isListingFeatured(listing)

  const free = listing.price_type === 'free'
  const flash = !free && isFlashActive(listing)
  const basePrice = flash ? listing.flash_sale_price : listing.price
  const discount = flash && listing.price ? Math.round((1 - listing.flash_sale_price / listing.price) * 100) : 0
  const tiers = [...(listing.price_tiers || [])].sort((a, b) => a.min_qty - b.min_qty)
  const priceText = free ? 'Free' : basePrice ? formatPrice(basePrice) : 'Ask for price'
  const unit = listing.attributes?.price_unit

  const specs = buildSpecs(listing)
  const highlights = HIGHLIGHTS
    .map((k) => specs.find((s) => s.key === k))
    .filter((s) => s && !s.tags && String(s.value).length <= 18)
    .slice(0, 4)
  const rows = specs.filter((s) => !s.tags)
  const tagSpecs = specs.filter((s) => s.tags)
  const condition = CONDITIONS[listing.condition] || listing.condition
  const availability = AVAILABILITY[listing.availability_status]
  const today = new Date().toLocaleDateString('en-CA')
  const dates = (listing.availability_dates || []).filter((d) => d >= today).sort().slice(0, 14)
  const bookings = [['Per hour', listing.booking_hourly], ['Per day', listing.booking_daily], ['Per week', listing.booking_weekly]].filter(([, v]) => v)

  const lines = (text) => (text || '').split('\n').map((l) => l.trim()).filter(Boolean)
  const description = lines(listing.description)
  const long = description.length > 7 || (listing.description || '').length > 420

  const place = locationLine(listing)
  const lat = Number(listing.latitude)
  const lng = Number(listing.longitude)
  const hasCoords = listing.latitude != null && listing.longitude != null && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)
  const mapQuery = hasCoords ? `${lat},${lng}` : encodeURIComponent(`${place}, Malawi`)
  const mapSrc = `https://www.google.com/maps?q=${mapQuery}&z=${hasCoords ? 16 : 14}&output=embed&hl=en`
  const mapLink = `https://maps.google.com/?q=${mapQuery}`

  const methods = listing.contact_methods || []
  const phone = methods.includes('call') ? listing.call_number || listing.phone || sellerPhone : null
  const whatsapp = methods.includes('whatsapp') && listing.whatsapp_number
    ? `https://wa.me/${waNumber(listing.whatsapp_number)}?text=${encodeURIComponent(`Hi, I saw your listing "${listing.title}" on SokoMW ${window.location.href}`)}`
    : null
  const email = methods.includes('email') && listing.seller_email
    ? `mailto:${listing.seller_email}?subject=${encodeURIComponent('Re: ' + listing.title)}`
    : null

  const isShop = !!ownerShop?.slug
  const name = ownerShop?.name || listing.seller_name || seller?.full_name || 'Seller'
  const avatar = ownerShop?.logo_url || seller?.avatar_url
  const verified = !!(isShop ? ownerShop.is_verified : seller?.is_verified)
  const online = !isOwner && !isShop && seller?.show_online && seller?.last_seen ? onlineLabel(seller.last_seen) : null
  const openOwner = () => navigate(isShop ? `/shop/${ownerShop.slug}` : `/profile/${listing.seller_id}`)

  const shareText = encodeURIComponent(`${listing.title} — ${window.location.href}`)
  const shareUrl = encodeURIComponent(window.location.href)

  // One set of actions, used by the side card (desktop) and the bottom bar (phone, tablet)
  const actions = isOwner ? (
    <div className="ld-actions">
      <button className="ld-btn primary grow" onClick={() => navigate('/post/edit/' + listing.id)}><Pencil size={17} />Edit listing</button>
      {!featured && live && (
        <button className="ld-btn gold" disabled={featuring} onClick={handleFeature}>
          <Star size={17} /><span>{featuring ? 'Please wait…' : <>Feature<span className="ld-wide-only"> · {featuredPriceLabel()}</span></>}</span>
        </button>
      )}
      <button className="ld-btn danger icon" onClick={() => setShowDeleteConfirm(true)} aria-label="Delete listing"><Trash2 size={18} /><span>Delete<span className="ld-wide-only"> listing</span></span></button>
    </div>
  ) : sold ? (
    <div className="ld-actions">
      <button className="ld-btn primary grow" onClick={() => navigate('/?category=' + encodeURIComponent(listing.category))}>See similar items</button>
    </div>
  ) : (
    <div className="ld-actions">
      <button className="ld-btn primary grow" onClick={chat}><MessageCircle size={18} /><span>Chat<span className="ld-wide-only"> with seller</span></span></button>
      {whatsapp && <a className="ld-btn whatsapp icon" href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><MessageCircle size={18} /><span>WhatsApp</span></a>}
      {phone && <a className="ld-btn icon" href={`tel:${phone}`} aria-label="Call"><Phone size={18} /><span>Call</span></a>}
      {email && <a className="ld-btn icon" href={email} aria-label="Email"><Mail size={18} /><span>Email</span></a>}
    </div>
  )

  return (
    <div className="ld-page">
      <SokoNav navigate={navigate} user={currentUser} search={search} setSearch={setSearch} />

      <main className="ld-wrap">
        <div className="ld-top">
          <button className="ld-back" onClick={() => navigate(-1)}><ChevronLeft size={18} />Back</button>
          <nav className="ld-crumbs" aria-label="Breadcrumb">
            <button onClick={() => navigate('/')}>Marketplace</button>
            <ChevronRight size={13} />
            <button onClick={() => navigate('/?category=' + encodeURIComponent(listing.category))}>{listing.category}</button>
            {listing.subcategory && <><ChevronRight size={13} /><span>{listing.subcategory}</span></>}
          </nav>
          <div className="ld-top-actions">
            <button className="ld-icon-btn" onClick={share} aria-label="Share"><Share2 size={18} /></button>
            {!isOwner && (
              <button className={`ld-icon-btn${saved ? ' saved' : ''}`} onClick={toggleSave} aria-pressed={saved} aria-label="Save">
                <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>
        </div>

        {!live && (
          <div className="ld-banner">
            <AlertTriangle size={18} />
            {sold ? 'This item has been sold.'
              : listing.status === 'draft' ? 'Draft: only you can see this until you publish it.'
                : 'This listing is not currently available.'}
          </div>
        )}

        <div className="ld-grid">
          <div className="ld-a-gallery">
            <Gallery media={media} title={listing.title} badges={(featured || flash) && (
              <>
                {featured && <span className="ld-badge"><Star size={12} fill="currentColor" />Featured</span>}
                {flash && <span className="ld-badge red"><Zap size={12} fill="currentColor" />-{discount}%</span>}
              </>
            )} />
          </div>

          <aside className="ld-a-side">
            <section className="ld-card ld-summary">
              <div className="ld-price-row">
                <span className={`ld-price${flash ? ' flash' : ''}`}>{priceText}</span>
                {unit && !free && basePrice && <span className="ld-unit">{unit}</span>}
                {flash && <s>{formatPrice(listing.price)}</s>}
                {listing.price_type === 'negotiable' && !flash && <span className="ld-pill ok">Negotiable</span>}
              </div>
              {flash && flashTime && <div className="ld-flash"><Clock size={14} />Deal ends in <b>{flashTime}</b></div>}
              <h1>{listing.title}</h1>
              <div className="ld-meta">
                {place && <span><MapPin size={14} />{place}</span>}
                {listing.created_at && <span><Clock size={14} />{timeAgo(listing.created_at)}</span>}
                {listing.view_count > 0 && <span><Eye size={14} />{listing.view_count} view{listing.view_count === 1 ? '' : 's'}</span>}
              </div>
              {(condition || availability) && (
                <div className="ld-pills">
                  {condition && <span className="ld-pill">{condition}</span>}
                  {availability && <span className={`ld-pill ${availability.tone}`}>{availability.label}</span>}
                </div>
              )}
              {highlights.length > 1 && (
                <dl className="ld-highlights">
                  {highlights.map((h) => <div key={h.key}><dt>{h.label}</dt><dd>{h.value}</dd></div>)}
                </dl>
              )}
              <div className="ld-side-actions">{actions}</div>
            </section>

            <section className="ld-card ld-seller">
              <button className="ld-seller-row" onClick={openOwner}>
                <span className="ld-avatar">{avatar ? <img src={avatar} alt="" /> : name[0].toUpperCase()}</span>
                <span className="ld-seller-info">
                  <b>{name}{verified && <BadgeCheck size={16} aria-label="Verified" />}</b>
                  <small>
                    {isShop ? <><Store size={13} />Shop{ownerShop.listing_count != null && ` · ${ownerShop.listing_count} item${ownerShop.listing_count === 1 ? '' : 's'}`}</>
                      : verified ? 'Verified seller' : 'Private seller'}
                  </small>
                  {online && <small className="ld-online">{online}</small>}
                  {!isOwner && seller?.fast_responder && <small><Zap size={13} />Usually replies quickly</small>}
                </span>
                <ChevronRight size={18} />
              </button>
              {!isOwner && trust && (seller || ownerShop) && (
                <SellerTrust trust={trust} verified={verified}
                  rating={Number(ownerShop?.rating || 0)} reviews={ownerShop?.review_count || 0} />
              )}
            </section>
          </aside>

          <div className="ld-a-main">
            {(rows.length > 0 || tagSpecs.length > 0 || condition) && (
              <Section title="Details">
                <dl className="ld-specs">
                  {condition && <div><dt>Condition</dt><dd>{condition}</dd></div>}
                  {rows.map((r) => <div key={r.key}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}
                </dl>
                {tagSpecs.map((s) => (
                  <div className="ld-tagspec" key={s.key}>
                    <h3>{s.label}</h3>
                    <div className="ld-pills">{s.tags.map((t) => <span className="ld-pill" key={t}><Check size={13} />{t}</span>)}</div>
                  </div>
                ))}
              </Section>
            )}

            {(description.length > 0 || listing.key_features) && (
              <Section title="Description">
                <div className={`ld-desc${long && !expanded ? ' clamp' : ''}`}>
                  {description.map((l, i) => (/^[-•]/.test(l)
                    ? <p key={i} className="ld-bullet">{l.replace(/^[-•]\s*/, '')}</p>
                    : <p key={i}>{l}</p>))}
                  {lines(listing.key_features).map((l, i) => <p key={`k${i}`} className="ld-bullet">{l.replace(/^[-•]\s*/, '')}</p>)}
                </div>
                {long && <button className="ld-more" onClick={() => setExpanded((v) => !v)}>{expanded ? 'Show less' : 'Read more'}</button>}
                {listing.tags?.length > 0 && (
                  <div className="ld-pills">{listing.tags.map((t) => <span className="ld-pill" key={t}>#{t}</span>)}</div>
                )}
              </Section>
            )}

            {tiers.length > 0 && !free && (
              <Section title="Buy more, pay less">
                <table className="ld-table">
                  <thead><tr><th>Quantity</th><th>Price each</th><th>You save</th></tr></thead>
                  <tbody>
                    <tr><td>1</td><td>{formatPrice(listing.price)}</td><td>—</td></tr>
                    {tiers.map((t) => (
                      <tr key={t.min_qty}>
                        <td>{t.min_qty}+</td>
                        <td><b>{formatPrice(t.price)}</b></td>
                        <td>{listing.price > t.price ? `${Math.round((1 - t.price / listing.price) * 100)}%` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Section>
            )}

            {(bookings.length > 0 || dates.length > 0) && (
              <Section title={bookings.length ? 'Booking' : 'Available dates'}>
                {bookings.length > 0 && (
                  <div className="ld-rates">
                    {bookings.map(([label, value]) => <div key={label}><b>{formatPrice(value)}</b><small>{label}</small></div>)}
                  </div>
                )}
                {dates.length > 0 && (
                  <div className="ld-pills">
                    {dates.map((d) => <span className="ld-pill" key={d}>{new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>)}
                  </div>
                )}
                {listing.booking_deposit_required && <p className="ld-note"><ShieldCheck size={15} />A deposit is required to confirm a booking.</p>}
              </Section>
            )}

            {place && (
              <Section title="Location" extra={<a className="ld-link" href={mapLink} target="_blank" rel="noopener noreferrer">Open in Maps<ArrowUpRight size={14} /></a>}>
                <p className="ld-place"><MapPin size={16} />{place}</p>
                {listing.meetup_note && <p className="ld-muted">{listing.meetup_note}</p>}
                {/* The map only loads when asked for, to save data */}
                {showMap
                  ? <iframe className="ld-map" title="Listing location map" src={mapSrc} referrerPolicy="no-referrer-when-downgrade" />
                  : <button className="ld-map-btn" onClick={() => setShowMap(true)}><MapIcon size={20} />Show map</button>}
              </Section>
            )}

            {!isOwner && (
              <section className="ld-card ld-safety">
                <div className="ld-card-head"><h2><ShieldCheck size={17} />Stay safe</h2></div>
                <ul>
                  <li>Meet in a public place.</li>
                  <li>Check the item before you pay.</li>
                  <li>Never send money in advance to someone you don't trust.</li>
                </ul>
                <div className="ld-links">
                  <button onClick={() => navigate('/safety')}>Safety guide</button>
                  <button disabled={alreadyReported} onClick={() => { setShowReport(true); setReportSent(false); setReportReason(null); setReportDetails('') }}>
                    <Flag size={13} />{alreadyReported ? 'Reported' : 'Report listing'}
                  </button>
                </div>
              </section>
            )}

            <Section>
              <Comments listingId={listing.id} currentUser={currentUser} />
            </Section>

            <p className="ld-ref">
              Listing ID {listing.listing_id || `SMW-${String(listing.id).slice(0, 7).toUpperCase()}`}
              {listing.buyers_looking_for && <> · <button onClick={() => navigate('/looking-for')}>Matches buyer requests</button></>}
            </p>
          </div>
        </div>

        {!isOwner && <Similar listing={listing} />}
      </main>

      {/* Phone and tablet action bar */}
      <div className={`ld-bar${barHidden ? ' away' : ''}`}>
        {actions}
      </div>

      {notice && <div className="ld-toast" role="alert">{notice}</div>}

      {showShare && (
        <Sheet title="Share listing" onClose={() => setShowShare(false)}>
          <div className="ld-share">
            <button onClick={copyLink}>{copied ? <Check size={20} /> : <Copy size={20} />}{copied ? 'Copied' : 'Copy link'}</button>
            <a href={`https://wa.me/?text=${shareText}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} />WhatsApp</a>
            <a href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`} target="_blank" rel="noopener noreferrer"><Facebook size={20} />Facebook</a>
            <a href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(listing.title)}&url=${shareUrl}`} target="_blank" rel="noopener noreferrer"><Twitter size={20} />X</a>
          </div>
        </Sheet>
      )}

      {showReport && (
        <Sheet title={reportSent ? 'Report submitted' : 'Report this listing'} onClose={() => setShowReport(false)}>
          {reportSent ? (
            <div className="ld-done">
              <CheckCircle size={44} />
              <p>Thank you for helping keep SokoMW safe. Our team will review this listing.</p>
              <button className="ld-btn primary" onClick={() => setShowReport(false)}>Done</button>
            </div>
          ) : (
            <>
              <div className="ld-reasons">
                {REPORT_REASONS.map(([value, label]) => (
                  <button key={value} aria-pressed={reportReason === value} onClick={() => setReportReason(value)}>{label}</button>
                ))}
              </div>
              <textarea value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} placeholder="What happened? (optional)" maxLength={500} />
              <button className="ld-btn solid-red" disabled={!reportReason || reportSubmitting} onClick={submitReport}>
                {reportSubmitting ? 'Sending…' : 'Submit report'}
              </button>
            </>
          )}
        </Sheet>
      )}

      {showDeleteConfirm && (
        <Sheet title="Delete this listing?" onClose={() => setShowDeleteConfirm(false)}>
          <p className="ld-muted">This can't be undone. All photos and details will be removed.</p>
          <div className="ld-sheet-actions">
            <button className="ld-btn grow" onClick={() => setShowDeleteConfirm(false)}>Cancel</button>
            <button className="ld-btn solid-red grow" disabled={deleting} onClick={deleteListing}>{deleting ? 'Deleting…' : 'Yes, delete'}</button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
