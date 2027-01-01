import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

const css = `
.pl { display: none; }
@media (max-width: 767px) {
  .pl { display: block; padding: 0 16px 16px; background: #fff; }
  .mp-page.me-listings .mp-topbar, .mp-page.me-listings .mp-shell { display: none !important; }
  .mp-page.me-listings { min-height: 0; padding-bottom: 0; background: #fff; }
}
.pl h2 { margin: 0 0 12px; font-size: 22px; color: #13201A; }
.pl button { font-family: inherit; cursor: pointer; }
.pl-tabs { display: flex; gap: 4px; padding: 4px; background: #EEF2EF; border-radius: 12px; }
.pl-tabs button { flex: 1; min-height: 40px; border: 0; border-radius: 9px; background: none; color: #54625A; font-weight: 600; }
.pl-tabs button.on { background: #fff; color: #0B6B3E; box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.pl-search { width: 100%; box-sizing: border-box; height: 44px; margin-top: 12px; padding: 0 14px; border: 1px solid #D5DDD8; border-radius: 12px; background: #fff; color: #13201A; font: inherit; font-size: 16px; }
.pl-folder { margin-top: 12px; border: 1px solid #E2E8E4; border-radius: 14px; overflow: hidden; }
.pl-head { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border: 0; background: #fff; text-align: left; }
.pl-head:hover { background: #F7F9F8; }
.pl-avatar { width: 44px; height: 44px; flex: none; display: flex; align-items: center; justify-content: center; border-radius: 50%; object-fit: cover; background: #E3F3EA; color: #0B6B3E; font-weight: 700; font-size: 17px; }
.pl-who { flex: 1; min-width: 0; }
.pl-who strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; color: #13201A; }
.pl-who span { font-size: 12.5px; color: #54625A; }
.pl-chev { flex: none; color: #54625A; transition: transform .2s; }
.pl-head[aria-expanded="true"] .pl-chev { transform: rotate(90deg); }
.pl-list { border-top: 1px solid #E2E8E4; padding: 0 14px; }
.pl-item { padding: 14px 0; }
.pl-item + .pl-item { border-top: 1px solid #EEF2EF; }
.pl-top { display: flex; align-items: center; gap: 12px; width: 100%; padding: 0; border: 0; background: none; text-align: left; }
.pl-top img, .pl-noimg { width: 64px; height: 64px; flex: none; border-radius: 10px; object-fit: cover; background: #EEF2EF; }
.pl-top div { min-width: 0; }
.pl-top strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14.5px; color: #13201A; }
.pl-top em { font-style: normal; font-weight: 700; font-size: 14px; color: #0B6B3E; }
.pl-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.pl-actions button { flex: 1; min-height: 40px; padding: 0 10px; white-space: nowrap; border: 1px solid #D5DDD8; border-radius: 10px; background: #fff; color: #13201A; font-size: 13px; font-weight: 600; }
.pl-actions button.del { color: #B42318; }
.pl-empty { padding: 40px 0; text-align: center; color: #54625A; }
`

export default function PhoneListings({ items, sold, onTab, onToggleSold, onDelete, onMove, me }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(() => new Set())
  const q = query.trim().toLowerCase()
  const found = items.filter(i => (i.title || '').toLowerCase().includes(q))

  const groups = new Map()
  for (const item of found) {
    const key = item.shop_id || 'personal'
    if (!groups.has(key)) {
      groups.set(key, item.shop_id
        ? { key, name: item.shop_name || 'Shop', avatar: item.shop_logo, kind: 'Shop', list: [] }
        : { key, name: me?.name || 'Personal', avatar: me?.avatar, kind: 'Personal', list: [] })
    }
    groups.get(key).list.push(item)
  }
  const ordered = [...groups.values()].sort((a, b) =>
    (a.key === 'personal' ? -1 : b.key === 'personal' ? 1 : a.name.localeCompare(b.name)))

  const toggle = key => setOpen(prev => {
    const next = new Set(prev)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  return (
    <section className="pl" aria-label="My listings">
      <style>{css}</style>
      <h2>{sold ? 'Sold items' : 'My listings'}</h2>
      <div className="pl-tabs">
        <button type="button" className={sold ? '' : 'on'} onClick={() => onTab(false)}>Active</button>
        <button type="button" className={sold ? 'on' : ''} onClick={() => onTab(true)}>Sold</button>
      </div>
      {items.length > 0 && (
        <input type="search" className="pl-search" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="Search your products" aria-label="Search your products" />
      )}
      {items.length > 0 && found.length === 0 && <p className="pl-empty">No product matches “{query}”.</p>}
      {items.length === 0 && <p className="pl-empty">{sold ? 'Nothing sold yet.' : 'You have no active listings.'}</p>}
      {ordered.map(group => {
        const expanded = q !== '' || open.has(group.key)
        return (
          <div className="pl-folder" key={group.key}>
            <button type="button" className="pl-head" aria-expanded={expanded} onClick={() => toggle(group.key)}>
              {group.avatar
                ? <img className="pl-avatar" src={group.avatar} alt="" />
                : <span className="pl-avatar">{group.name[0].toUpperCase()}</span>}
              <span className="pl-who">
                <strong>{group.name}</strong>
                <span>{group.kind} · {group.list.length} {group.list.length === 1 ? 'product' : 'products'}</span>
              </span>
              <svg className="pl-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
            </button>
            {expanded && (
              <div className="pl-list">
                {group.list.map(item => (
                  <article className="pl-item" key={item.id}>
                    <button type="button" className="pl-top" onClick={() => navigate('/listing/' + item.id)}>
                      {item.images?.[0] ? <img src={item.images[0]} alt="" loading="lazy" /> : <span className="pl-noimg" />}
                      <div>
                        <strong>{item.title}</strong>
                        <em>{Number(item.price) ? 'MWK ' + Number(item.price).toLocaleString() : 'No price'}</em>
                      </div>
                    </button>
                    <div className="pl-actions">
                      {!sold && <button type="button" onClick={() => navigate('/post/edit/' + item.id)}>Edit</button>}
                      <button type="button" onClick={() => window.confirm(sold ? 'Put this item back on sale?' : 'Mark this item as sold?') && onToggleSold(item)}>
                        {sold ? 'Sell again' : 'Mark sold'}
                      </button>
                      {!sold && onMove && !item.shop_id && <button type="button" onClick={() => onMove(item)}>To shop</button>}
                      <button type="button" className="del" onClick={() => onDelete(item.id)}>Delete</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
