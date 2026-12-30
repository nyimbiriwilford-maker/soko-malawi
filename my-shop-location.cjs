const fs = require('fs')
const file = 'src/pages/ShopPage.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('placeOf')) { console.log('Already applied. No change.'); process.exit() }

const stop = why => { console.log('Stopped, nothing changed:', why); process.exit(1) }
const swap = (find, put) => {
  if (s.split(find).length !== 2) stop(find.trim().slice(0, 60))
  s = s.replace(find, () => put)
}

// Same "Area, City" line as the listing page
swap('export default function ShopPage() {', `function placeOf(l) {
  const seen = new Set()
  return [l.area, l.city, (l.district || '').replace(/\\s*district$/i, '')]
    .map(v => (v || '').trim())
    .filter(v => v && !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase()))
    .join(', ')
}

export default function ShopPage() {`)

// Ask the database for area too
if (!s.includes("images, city, district, promo_badge")) stop('listing columns')
s = s.split("images, city, district, promo_badge").join("images, area, city, district, promo_badge")

// Grid cards
swap(`{(item.city || item.district) && (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                    <Icon.Pin /> {item.city || item.district}
                                  </span>
                                )}`,
  `{placeOf(item) && (
                                  <span className="sp-place" title={placeOf(item)}>
                                    <Icon.Pin /> <span>{placeOf(item)}</span>
                                  </span>
                                )}`)

// List view
swap(`{item.city && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><Icon.Pin /> {item.city}</span>}
                                {item.city && cond && <span className="dot" />}`,
  `{placeOf(item) && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><Icon.Pin /> {placeOf(item)}</span>}
                                {placeOf(item) && cond && <span className="dot" />}`)
swap('{(item.city || cond) && <span className="dot" />}', '{(placeOf(item) || cond) && <span className="dot" />}')

// Long place names end with ...
swap('\n`\n\nconst Icon = {', `
  .sp-root .sp-place { display: flex; align-items: center; gap: 3px; min-width: 0; max-width: 100%; }
  .sp-root .sp-place svg { flex-shrink: 0; }
  .sp-root .sp-place span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
\`

const Icon = {`)

fs.writeFileSync(file + '.before-shop-location', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
