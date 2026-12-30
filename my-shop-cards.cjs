const fs = require('fs')
const file = 'src/pages/ShopPage.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('shop-cards')) { console.log('Already applied. No change.'); process.exit() }

const stop = why => { console.log('Stopped, nothing changed:', why); process.exit(1) }
if (!s.includes('shop-phone-fix')) stop('run my-shop-phone-1.cjs and my-shop-phone-fix.cjs first')
const swap = (find, put, times = 1) => {
  if (s.split(find).length !== times + 1) stop(find.trim().slice(0, 60))
  s = s.split(find).join(put)
}

swap(`            {shop.is_verified && <div className="sp-verified-pill">Verified Shop</div>}\n`, '')
swap("Lock, CalendarDays, Info } from 'lucide-react'",
  "Lock, CalendarDays, Info, Share2, MoreHorizontal, Pencil, Camera, Package } from 'lucide-react'")
swap('↗ <span className="sp-share-label">', '<Share2 size={18} /> <span className="sp-share-label">')
swap('aria-label="More options">⋯</button>', 'aria-label="More options"><MoreHorizontal size={20} /></button>')
swap('Edit<span className="owner-btn-label"> Shop</span>', '<Pencil size={15} /> Edit<span className="owner-btn-label"> Shop</span>')
swap('Share<span className="owner-btn-label"> Shop</span>', '<Share2 size={15} /> Share<span className="owner-btn-label"> Shop</span>')
swap('<button className="sp-logo-overlay-btn">📷 Change</button>',
  '<button className="sp-logo-overlay-btn" aria-label="Change logo"><Camera size={14} /><span className="sp-cam-label"> Change</span></button>')
swap("📷 {shop.cover_url ? 'Change Cover' : 'Add Cover'}",
  "<Camera size={16} /><span className=\"sp-cam-label\"> {shop.cover_url ? 'Change Cover' : 'Add Cover'}</span>")
swap('<div className="sp-img-ph">📦</div>', '<div className="sp-img-ph"><Package size={28} strokeWidth={1.5} /></div>', 2)
// Every heart showed as saved
swap('Heart: (filled = false) =>', 'Heart: ({ filled = false } = {}) =>')

swap('\n`\n\nconst Icon = {', `
  /* shop-cards: line icons and one card style on phones */
  .sp-link-btn, .sp-owner-btn, .sp-cover-overlay-btn, .sp-logo-overlay-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .sp-img-ph { color: #9AA69F; }
  @media (max-width: 900px) {
    .sp-root .sp-cam-label { display: none; }
    .sp-root .sp-logo-overlay-btn::before, .sp-root .sp-cover-overlay-btn::before { content: none; }
    .sp-root .sp-logo-overlay-btn, .sp-root .sp-cover-overlay-btn { color: #13201A; gap: 0; }
    .sp-root .sp-listing-card { border-radius: 14px; box-shadow: none; height: 100%; }
    .sp-root .sp-listing-body { padding: 10px; gap: 4px; }
    .sp-root .sp-listing-title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 2.6em; font-size: 13px; font-weight: 600; }
    .sp-root .sp-listing-price { font-size: 15px; font-weight: 800; }
    .sp-root .sp-listing-body .sp-listing-meta { display: flex; flex-wrap: nowrap; overflow: hidden; white-space: nowrap; font-size: 11.5px; }
    .sp-root .sp-similar-followers,
    .sp-root .sp-similar-rating + span,
    .sp-root .sp-similar-bottom > span[style] { display: none !important; }
    .sp-root .sp-similar-bottom { justify-content: flex-start; }
  }
\`

const Icon = {`)

fs.writeFileSync(file + '.before-shop-cards', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
