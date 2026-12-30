const fs = require('fs')
const file = 'src/pages/ShopPage.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('retryImg')) { console.log('Already applied. No change.'); process.exit() }

const stop = why => { console.log('Stopped, nothing changed:', why); process.exit(1) }
const swap = (find, put, times = 1) => {
  if (s.split(find).length !== times + 1) stop(find.trim().slice(0, 60))
  s = s.split(find).join(put)
}

// Gap between name and price
swap('overflow: hidden; min-height: 2.6em; font-size: 13px;', 'overflow: hidden; min-height: 0; font-size: 13px;')

// Retry a failed product photo once, then leave a plain grey tile
swap('<img src={cover} alt="" loading="lazy" />', '<img src={cover} alt="" loading="lazy" onError={retryImg} />', 2)
swap('<img src={cover} alt={item.title} loading="lazy" />', '<img src={cover} alt={item.title} loading="lazy" onError={retryImg} />')
swap('export default function ShopPage() {', `function retryImg(e) {
  const img = e.currentTarget
  if (img.dataset.retried) { img.style.display = 'none'; return }
  img.dataset.retried = '1'
  const src = img.src
  setTimeout(() => { img.src = src + (src.includes('?') ? '&' : '?') + 'retry=1' }, 1500)
}

export default function ShopPage() {`)

fs.writeFileSync(file + '.before-shop-cards-fix', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
