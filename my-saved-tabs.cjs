const fs = require('fs')
const P = 'src/pages/Profile.jsx'
const S = 'src/components/profile/PhoneSaved.jsx'
const stop = (why) => { console.log('Stopped, nothing changed. ' + why); process.exit(1) }
const page = fs.readFileSync(P, 'utf8')
const old = fs.readFileSync(S, 'utf8')

if (old.includes('saved-tabs')) { console.log('Already applied. No change.'); process.exit() }

const row = /\['heart', 'Saved listings', savedCount === null \? 'Items you saved' : savedCount \+ ' saved',/
if (!row.test(page)) stop('Could not find the Saved row.')

const component = `import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'

// saved-tabs
const REQUESTS_KEY = 'soko_saved_requests' // the Looking for page keeps these on the device
const TABS = [['listings', 'Listings'], ['requests', 'Looking for'], ['shops', 'Shops'], ['services', 'Services']]
const EMPTY = { listings: 'No saved listings yet.', requests: 'No saved requests on this device.', shops: 'You are not following any shops.', services: 'Saving services is coming soon.' }

const css = \`
.ps { display: none; }
@media (max-width: 767px) {
  .ps { display: block; padding: 0 16px 16px; background: #fff; }
  .mp-page.me-phone .mp-topbar, .mp-page.me-phone .mp-shell { display: none !important; }
  .mp-page.me-phone { min-height: 0; padding-bottom: 0; background: #fff; }
}
.ps h2 { margin: 0 0 12px; font-size: 22px; color: #13201A; }
.ps button { font-family: inherit; cursor: pointer; }
.ps-tabs { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 6px; }
.ps-tabs button { flex: none; min-height: 40px; padding: 0 14px; border: 0; border-radius: 99px; background: #EEF2EF; color: #54625A; font-size: 13px; font-weight: 600; }
.ps-tabs button.on { background: #0B6B3E; color: #fff; }
.ps-item { display: flex; align-items: center; gap: 10px; padding: 12px 0; border-bottom: 1px solid #E8ECE9; }
.ps .ps-open { display: flex; flex: 1; min-width: 0; align-items: center; gap: 12px; padding: 0; border: 0; background: none; text-align: left; }
.ps-pic { flex: none; width: 56px; height: 56px; border-radius: 12px; object-fit: cover; background: #EEF2EF; }
.ps-open span { min-width: 0; }
.ps strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; color: #13201A; }
.ps em { font-style: normal; font-size: 13px; color: #54625A; }
.ps .ps-remove { min-height: 40px; padding: 0 12px; border: 1px solid #D5DDD8; border-radius: 10px; background: #fff; color: #13201A; font-size: 13px; font-weight: 600; }
.ps-note { padding: 32px 0; text-align: center; color: #54625A; }
\`

const money = (n) => (Number(n) ? 'MWK ' + Number(n).toLocaleString() : '')
const storedRequests = () => {
  try { return JSON.parse(localStorage.getItem(REQUESTS_KEY) || '[]') } catch { return [] }
}

async function loadRows(tab, userId) {
  if (tab === 'services') return []
  let ids
  if (tab === 'requests') ids = storedRequests()
  else {
    const [table, column] = tab === 'listings' ? ['listing_saves', 'listing_id'] : ['shop_followers', 'shop_id']
    const links = await supabase.from(table).select(column).eq('user_id', userId)
    if (links.error) throw links.error
    ids = links.data.map(row => row[column])
  }
  if (!ids.length) return []
  const [table, columns] = {
    listings: ['listings', 'id, title, price, images, status'],
    requests: ['buyer_requests', 'id, title, budget, status, image_url'],
    shops: ['shops', 'id, name, slug, logo_url, category'],
  }[tab]
  const res = await supabase.from(table).select(columns).in('id', ids)
  if (res.error) throw res.error
  return ids.map(id => {
    const item = res.data.find(row => String(row.id) === String(id))
    if (!item) return { id, title: 'No longer available' }
    if (tab === 'listings') return { id, title: item.title, image: item.images?.[0], sub: item.status === 'sold' ? 'Sold' : money(item.price), to: '/listing/' + id }
    if (tab === 'requests') return { id, title: item.title, image: item.image_url, sub: item.status === 'fulfilled' ? 'Fulfilled' : money(item.budget), to: '/looking-for' }
    return { id, title: item.name, image: item.logo_url, sub: item.category, to: '/shop/' + item.slug }
  })
}

export default function PhoneSaved({ userId }) {
  const navigate = useNavigate()
  const [tab, setTab] = useState('listings')
  const [data, setData] = useState({ tab: '', rows: [] })
  const [error, setError] = useState('')

  useEffect(() => {
    let stale = false
    setError('')
    loadRows(tab, userId)
      .then(rows => { if (!stale) setData({ tab, rows }) })
      .catch(() => { if (!stale) { setError('Could not load this list. Try again.'); setData({ tab, rows: [] }) } })
    return () => { stale = true }
  }, [tab, userId])

  async function remove(id) {
    if (tab === 'requests') {
      try { localStorage.setItem(REQUESTS_KEY, JSON.stringify(storedRequests().filter(x => x !== id))) } catch { return setError('Could not remove it. Try again.') }
    } else {
      const [table, column] = tab === 'listings' ? ['listing_saves', 'listing_id'] : ['shop_followers', 'shop_id']
      const res = await supabase.from(table).delete().eq('user_id', userId).eq(column, id).select(column)
      if (res.error || !res.data?.length) return setError('Could not remove it. Try again.')
    }
    setError('')
    setData(d => ({ ...d, rows: d.rows.filter(row => row.id !== id) }))
  }

  const loading = data.tab !== tab
  return (
    <section className="ps" aria-label="Saved">
      <style>{css}</style>
      <h2>Saved</h2>
      <div className="ps-tabs">
        {TABS.map(([key, label]) => (
          <button type="button" key={key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {error && <p className="ps-note" role="alert">{error}</p>}
      {loading && <p className="ps-note">Loading…</p>}
      {!loading && !data.rows.length && !error && <p className="ps-note">{EMPTY[tab]}</p>}
      {!loading && data.rows.map(row => (
        <div className="ps-item" key={row.id}>
          <button type="button" className="ps-open" disabled={!row.to} onClick={() => navigate(row.to)}>
            {row.image ? <img className="ps-pic" src={row.image} alt="" loading="lazy" /> : <span className="ps-pic" />}
            <span>
              <strong>{row.title}</strong>
              <em>{row.sub}</em>
            </span>
          </button>
          <button type="button" className="ps-remove" onClick={() => remove(row.id)}>{tab === 'shops' ? 'Unfollow' : 'Remove'}</button>
        </div>
      ))}
    </section>
  )
}
`

fs.writeFileSync(P + '.before-tabs', page)
fs.writeFileSync(S + '.before-tabs', old)
fs.writeFileSync(P, page.replace(row, () => "['heart', 'Saved', 'Listings, requests, shops, services',"))
fs.writeFileSync(S, component)
console.log('Done')
