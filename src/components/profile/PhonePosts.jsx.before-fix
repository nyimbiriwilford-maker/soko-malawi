import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import PhoneListings from './PhoneListings'

const TABS = [['listings', 'Listings'], ['requests', 'Looking for'], ['services', 'Services'], ['shop', 'Shop']]

const css = `
.pp { display: none; }
@media (max-width: 767px) {
  .pp { display: block; background: #fff; }
  .mp-page.me-listings .mp-topbar, .mp-page.me-listings .mp-shell { display: none !important; }
  .mp-page.me-listings { min-height: 0; padding-bottom: 0; background: #fff; }
}
.pp > h2 { margin: 0 0 12px; padding: 0 16px; font-size: 22px; color: #13201A; }
.pp button { font-family: inherit; cursor: pointer; }
.pp-tabs { display: flex; gap: 8px; overflow-x: auto; margin-bottom: 12px; padding: 0 16px 4px; }
.pp-tabs button { flex: none; min-height: 40px; padding: 0 14px; border: 0; border-radius: 99px; background: #EEF2EF; color: #54625A; font-size: 13px; font-weight: 600; }
.pp-tabs button.on { background: #0B6B3E; color: #fff; }
.pp .pl > h2 { display: none; }
.pp-body { padding: 0 16px 16px; }
.pp .pp-item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 0; border: 0; border-bottom: 1px solid #E8ECE9; background: none; text-align: left; }
.pp-pic { flex: none; width: 56px; height: 56px; border-radius: 12px; object-fit: cover; background: #EEF2EF; }
.pp-item span { min-width: 0; }
.pp strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; color: #13201A; }
.pp em { font-style: normal; font-size: 13px; color: #54625A; }
.pp .pp-add { width: 100%; min-height: 46px; margin-top: 16px; border: 0; border-radius: 99px; background: #0B6B3E; color: #fff; font-size: 14px; font-weight: 700; }
.pp-note { padding: 28px 0 0; text-align: center; color: #54625A; }
`

const money = (n) => (Number(n) ? 'MWK ' + Number(n).toLocaleString() : '')

export default function PhonePosts({ userId, shop, shopPath, ...listings }) {
  const navigate = useNavigate()
  const [tab, setTab] = useState('listings')
  const [data, setData] = useState({ tab: '', rows: [] })
  const [error, setError] = useState('')

  useEffect(() => {
    if (tab !== 'requests' && tab !== 'services') return
    let stale = false
    setError('')
    const query = tab === 'requests'
      ? supabase.from('buyer_requests').select('id, title, budget, status, image_url').eq('user_id', userId)
      : supabase.from('services').select('id, name, city, status, media_urls').eq('provider_id', userId)
    query.order('created_at', { ascending: false }).then(({ data, error }) => {
      if (stale) return
      if (error) setError('Could not load this list. Try again.')
      const rows = (data || []).map(item => tab === 'requests'
        ? { id: item.id, title: item.title, image: item.image_url, sub: [money(item.budget), item.status].filter(Boolean).join(' · '), to: '/looking-for?request=' + item.id }
        : { id: item.id, title: item.name, image: item.media_urls?.[0], sub: [item.city, item.status].filter(Boolean).join(' · '), to: '/services/' + item.id })
      setData({ tab, rows })
    })
    return () => { stale = true }
  }, [tab, userId])

  const row = (item) => (
    <button type="button" className="pp-item" key={item.id} onClick={() => navigate(item.to)}>
      {item.image ? <img className="pp-pic" src={item.image} alt="" loading="lazy" /> : <span className="pp-pic" />}
      <span>
        <strong>{item.title}</strong>
        <em>{item.sub}</em>
      </span>
    </button>
  )
  const add = (label, to) => <button type="button" className="pp-add" onClick={() => navigate(to)}>{label}</button>
  const list = tab === 'requests' || tab === 'services'

  return (
    <section className="pp" aria-label="My posts">
      <style>{css}</style>
      <h2>My posts</h2>
      <div className="pp-tabs">
        {TABS.map(([key, label]) => (
          <button type="button" key={key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {tab === 'listings' && <PhoneListings {...listings} />}
      {list && (
        <div className="pp-body">
          {error && <p className="pp-note" role="alert">{error}</p>}
          {data.tab !== tab && <p className="pp-note">Loading…</p>}
          {data.tab === tab && !data.rows.length && !error && <p className="pp-note">{tab === 'requests' ? 'You have not posted a request.' : 'You have not added a service.'}</p>}
          {data.tab === tab && data.rows.map(row)}
          {tab === 'requests' ? add('Open Looking for', '/looking-for') : add('Manage my services', '/services?tab=mine')}
        </div>
      )}
      {tab === 'shop' && (
        <div className="pp-body">
          {shop
            ? row({ id: shop.id, title: shop.name, image: shop.logo_url, sub: 'Open your shop', to: shopPath })
            : <><p className="pp-note">You do not have a shop yet.</p>{add('Create your shop', shopPath)}</>}
        </div>
      )}
    </section>
  )
}
