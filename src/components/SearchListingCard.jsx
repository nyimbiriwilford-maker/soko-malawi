// Listing card shared by Search and Home (Latest Listings)
import { useEffect, useState } from 'react'
import { isListingFeatured } from '../utils/homeUtils'

const sw = 1.75
const Icon = {
  heart:    (s=16, fill='none') => <svg width={s} height={s} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19.5 12.6 12 20l-7.5-7.4a4.6 4.6 0 0 1 6.5-6.5l1 1 1-1a4.6 4.6 0 0 1 6.5 6.5z"/></svg>,
  pin:      (s=13) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="2.5"/></svg>,
  package:  (s=18) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m16.5 9.4-9-5.2M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/></svg>,
}

function formatPrice(n) {
  if (!n && n !== 0) return ''
  return `MK ${n.toLocaleString()}`
}

function timeAgo(ts) {
  if (!ts) return ''
  const min = Math.floor((Date.now() - new Date(ts)) / 60000)
  const days = Math.floor(min / 1440)
  const say = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'} ago`
  if (min < 1) return 'Just now'
  if (min < 60) return say(min, 'min')
  if (days < 1) return say(Math.floor(min / 60), 'hour')
  if (days < 7) return say(days, 'day')
  if (days < 30) return say(Math.floor(days / 7), 'week')
  if (days < 365) return say(Math.floor(days / 30), 'month')
  return say(Math.floor(days / 365), 'year')
}

function cardPlace(l) {
  const area = (l.area || l.city || '').trim()
  const district = (l.district || '').trim()
  if (!area || !district) return area || district || 'Malawi'
  return area.toLowerCase().includes(district.toLowerCase()) ? area : `${area}, ${district}`
}

const CSS = `
.sp-pc, .sp-pc * { box-sizing:border-box; margin:0; padding:0; }
.sp-pc { width:100%; font-family:'Inter', 'DM Sans', system-ui, sans-serif; color:#202124; text-align:left; }
.sp-pc button { font-family:inherit; -webkit-tap-highlight-color:transparent; }
      .sp-pc { background:#fff; border:1px solid #e8eaed; border-radius:12px; overflow:hidden; cursor:pointer; min-width:0; transition:box-shadow .2s; }
      .sp-pc:hover { box-shadow:0 4px 12px rgba(0,0,0,0.1), 0 8px 28px rgba(0,0,0,0.06); }
      .sp-pc-img { position:relative; aspect-ratio:1/1; background:#f1f3f4; color:#bdc1c6; display:flex; align-items:center; justify-content:center; }
      .sp-pc-img img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
      .sp-pc-tag { position:absolute; top:8px; left:8px; background:#fff; color:#202124; border-radius:6px; padding:3px 8px; font-size:11px; font-weight:700; }
      .sp-pc-tag.sale { background:#ea4335; color:#fff; }
      .sp-pc-price.sale { color:#ea4335; white-space:normal; }
      .sp-pc-price em { display:inline-block; margin-left:6px; font-size:12px; font-style:normal; font-weight:700; }
      .sp-pc-price s { display:inline-block; margin-left:6px; font-size:11px; font-weight:500; color:#9aa0a6; }
      .sp-pc-heart { position:absolute; top:8px; right:8px; width:34px; height:34px; border-radius:50%; border:none; background:rgba(255,255,255,.94); color:#5f6368; display:flex; align-items:center; justify-content:center; cursor:pointer; }
      .sp-pc-meta svg { flex-shrink:0; }
      @media (max-width:600px) {
        .sp-pc-heart { width:28px; height:28px; top:6px; right:6px; }
        .sp-pc-heart svg { width:14px; height:14px; }
      }
      .sp-pc-price.sale { display:flex; flex-wrap:wrap; align-items:baseline; column-gap:6px; }
      .sp-pc-was { display:inline-flex; align-items:baseline; gap:5px; white-space:nowrap; }
      .sp-pc-was s, .sp-pc-was em { margin-left:0 !important; }
      .sp-pc-heart.on { color:#ea4335; }
      .sp-pc-time { position:absolute; left:8px; bottom:8px; background:rgba(0,0,0,.62); color:#fff; border-radius:6px; padding:3px 8px; font-size:11px; font-weight:600; }
      .sp-pc-body { padding:10px 12px 12px; }
      .sp-pc-price { font-size:clamp(13px, 3.8vw, 16px); font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .sp-pc-title { font-size:13.5px; color:#3c4043; margin:2px 0 6px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .sp-pc-meta { display:flex; align-items:center; gap:4px; font-size:12px; color:#80868b; }
      .sp-pc-meta span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-transform:capitalize; }
      .sp-pc-meta i { display:flex; flex-shrink:0; }
`

export default function SearchListingCard({ listing, onClick, liked, onToggleSave }) {
  const [imgErr, setImgErr] = useState(false)
  const km = listing._distanceKm
  const saleEnds = listing.flash_sale_expires_at || listing.flash_sale_ends_at
  const sale = Number(listing.flash_sale_price) > 0 && (!saleEnds || new Date(saleEnds) > new Date())

  // redraw the card the moment the flash sale ends
  const [, setExpired] = useState(0)
  useEffect(() => {
    if (!sale || !saleEnds) return
    const wait = Math.min(new Date(saleEnds) - Date.now() + 500, 2147483647)
    const timer = setTimeout(() => setExpired(n => n + 1), wait)
    return () => clearTimeout(timer)
  })
  const off = sale && listing.price > 0 ? Math.round((1 - listing.flash_sale_price / listing.price) * 100) : 0
  const distance = km == null ? '' : km < 1 ? `${Math.round(km * 1000)}m · ` : `${km.toFixed(1)}km · `

  return (
    <div className="sp-pc" onClick={onClick}>
      <style>{CSS}</style>
      <div className="sp-pc-img">
        {listing.images?.[0] && !imgErr
          ? <img src={listing.images[0]} alt={listing.title} loading="lazy" onError={() => setImgErr(true)} />
          : Icon.package(36)}
        {isListingFeatured(listing) && <span className="sp-pc-tag">Featured</span>}
        <button type="button" className={`sp-pc-heart${liked ? ' on' : ''}`} aria-label={liked ? 'Remove from saved' : 'Save listing'}
          onClick={e => { e.stopPropagation(); onToggleSave() }}>
          {Icon.heart(16, liked ? 'currentColor' : 'none')}
        </button>
        <span className="sp-pc-time">{timeAgo(listing.created_at)}</span>
      </div>
      <div className="sp-pc-body">
        <div className={`sp-pc-price${sale ? ' sale' : ''}`}>
          {formatPrice(sale ? listing.flash_sale_price : listing.price)}
          {off > 0 && <span className="sp-pc-was"><s>{formatPrice(listing.price)}</s><em>-{off}%</em></span>}
        </div>
        <div className="sp-pc-title">{listing.title}</div>
        <div className="sp-pc-meta">
          {Icon.pin(12)}<span>{distance}{cardPlace(listing)}</span>
        </div>
      </div>
    </div>
  )
}
