import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'

const css = `
.ps { display: none; }
@media (max-width: 767px) {
  .ps { display: block; padding: 0 16px 16px; background: #fff; }
  .mp-page.me-phone .mp-topbar, .mp-page.me-phone .mp-shell { display: none !important; }
  .mp-page.me-phone { min-height: 0; padding-bottom: 0; background: #fff; }
}
.ps h2 { margin: 0 0 8px; font-size: 22px; color: #13201A; }
.ps button { font-family: inherit; cursor: pointer; }
.ps-item { display: flex; align-items: center; gap: 10px; padding: 12px 0; border-bottom: 1px solid #E8ECE9; }
.ps .ps-open { display: flex; flex: 1; min-width: 0; align-items: center; gap: 12px; padding: 0; border: 0; background: none; text-align: left; }
.ps-pic { flex: none; width: 64px; height: 64px; border-radius: 12px; object-fit: cover; background: #EEF2EF; }
.ps-open span { min-width: 0; }
.ps strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; color: #13201A; }
.ps em { font-style: normal; font-size: 14px; font-weight: 700; color: #0B6B3E; }
.ps em.sold { color: #B42318; }
.ps .ps-remove { min-height: 40px; padding: 0 12px; border: 1px solid #D5DDD8; border-radius: 10px; background: #fff; color: #13201A; font-size: 13px; font-weight: 600; }
.ps-note { padding: 32px 0; text-align: center; color: #54625A; }
`

export default function PhoneSaved({ userId, onCount }) {
  const navigate = useNavigate()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let stale = false
    async function load() {
      const saves = await supabase.from('listing_saves').select('listing_id')
        .eq('user_id', userId).order('created_at', { ascending: false })
      if (saves.error) throw saves.error
      const ids = saves.data.map(row => row.listing_id)
      let found = []
      if (ids.length) {
        const res = await supabase.from('listings').select('id, title, price, images, status').in('id', ids)
        if (res.error) throw res.error
        found = res.data
      }
      // Keep newest saved first, and keep items that are no longer visible so they can be removed
      if (!stale) setItems(ids.map(id => found.find(l => l.id === id) || { id, gone: true }))
    }
    load().catch(() => { if (!stale) { setError('Could not load saved listings. Try again.'); setItems([]) } })
    return () => { stale = true }
  }, [userId])

  async function remove(id) {
    const { data, error } = await supabase.from('listing_saves').delete()
      .eq('user_id', userId).eq('listing_id', id).select('id')
    if (error || !data?.length) { setError('Could not remove it. Try again.'); return }
    setError('')
    const next = items.filter(item => item.id !== id)
    setItems(next)
    onCount(next.length)
  }

  return (
    <section className="ps" aria-label="Saved listings">
      <style>{css}</style>
      <h2>Saved listings</h2>
      {error && <p className="ps-note" role="alert">{error}</p>}
      {!items && <p className="ps-note">Loading…</p>}
      {items && !items.length && !error && <p className="ps-note">Nothing saved yet.</p>}
      {items?.map(item => (
        <div className="ps-item" key={item.id}>
          <button type="button" className="ps-open" disabled={item.gone} onClick={() => navigate('/listing/' + item.id)}>
            {item.images?.[0] ? <img className="ps-pic" src={item.images[0]} alt="" loading="lazy" /> : <span className="ps-pic" />}
            <span>
              <strong>{item.gone ? 'No longer available' : item.title}</strong>
              {!item.gone && (item.status === 'sold'
                ? <em className="sold">Sold</em>
                : <em>{Number(item.price) ? 'MWK ' + Number(item.price).toLocaleString() : 'No price'}</em>)}
            </span>
          </button>
          <button type="button" className="ps-remove" onClick={() => remove(item.id)}>Remove</button>
        </div>
      ))}
    </section>
  )
}
