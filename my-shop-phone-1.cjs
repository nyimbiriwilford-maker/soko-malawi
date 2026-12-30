const fs = require('fs')
const file = 'src/pages/ShopPage.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('shop-phone-1')) { console.log('Already applied. No change.'); process.exit() }

const stop = why => { console.log('Stopped, nothing changed:', why); process.exit(1) }
const swap = (find, put) => {
  if (s.split(find).length !== 2) stop(find.trim().slice(0, 60))
  s = s.replace(find, () => put)
}

// Social links: one copy, shown in the sidebar and in About on phones
const from = s.indexOf('            {(shop.social_facebook || shop.whatsapp ||')
const card = s.indexOf('<div className="sp-side-title" style', from)
const to = s.lastIndexOf('          </div>\n\n          <div className="sp-side-card">', card)
if (from < 0 || card < 0 || to < from) stop('social links')
const social = s.slice(from, to)
s = s.slice(0, from) + '            {socialRow}\n' + s.slice(to)
swap('  return (\n    <div\n      ref={rootRef}',
  '  const socialRow = (\n    <>\n' + social + '    </>\n  )\n\n  return (\n    <div\n      ref={rootRef}')

// Made-up opening hours
swap('            <div className="sp-about-row"><Icon.Clock /> Open now · 08:00 AM – 06:00 PM</div>\n', '')

// About: add owner and social links
swap('{shop.address && <div className="sp-about-row"><Icon.Pin /> {shop.address}</div>}\n',
  `{shop.address && <div className="sp-about-row"><Icon.Pin /> {shop.address}</div>}
              <div className="sp-m-only">
                {owner?.full_name && <div className="sp-about-row">Owner: {owner.full_name}</div>}
                {socialRow}
              </div>
`)

// Policies also appear under About on phones
swap(`{tab === 'policies' && (
            <div className="sp-side-card" style={{ marginBottom: 0 }}>`,
  `{(tab === 'policies' || tab === 'about') && (
            <div className={\`sp-side-card\${tab === 'about' ? ' sp-m-only' : ''}\`} style={{ marginBottom: 0 }}>`)
swap("className={`sp-tab ${tab === t ? 'active' : ''}`}",
  "className={`sp-tab sp-tab-${t} ${tab === t ? 'active' : ''}`}")

// Feature a product moves from the sidebar to the product list
swap('              <div className="sp-listings-toolbar">',
  `              {isOwner && featureableListings.length > 0 && (
                <button type="button" className="sp-m-only sp-feature-mini" disabled={!!featuringId} onClick={() => setFeatureSheetOpen(true)}>
                  ★ Feature a product
                </button>
              )}
              <div className="sp-listings-toolbar">`)

swap('\n`\n\nconst Icon = {', `
  /* shop-phone-1: less clutter on phones */
  .sp-root .sp-m-only { display: none; }
  @media (max-width: 900px) {
    .sp-root .sp-m-only { display: block; }
    .sp-root .sp-side-card.sp-m-only { margin-top: 10px; }
    .sp-root .sp-stats,
    .sp-root .sp-sidebar,
    .sp-root .sp-tab-policies,
    .sp-root .sp-products-head,
    .sp-root .sp-followers-count,
    .sp-root .sp-listing-body .sp-listing-meta .dot,
    .sp-root .sp-listing-body .sp-listing-meta .dot + span,
    .sp-root .sp-list-price-row > span { display: none !important; }
    .sp-root .sp-shop-meta .meta-followers-inline { display: inline !important; }
    .sp-root .sp-shop-meta > span:first-child:not(.star) ~ .meta-followers-inline::before { content: '· '; }
    .sp-root .sp-tabs { margin-top: 12px; }
    .sp-root .sp-feature-mini { width: 100%; min-height: 40px; margin-bottom: 8px; border: 1px solid #F4B740; border-radius: 11px; background: #FFF8E6; color: #6B4A00; font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
  }
\`

const Icon = {`)

fs.writeFileSync(file + '.before-shop-phone-1', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
