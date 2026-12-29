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
.pl-tabs button.on { background: #fff; color: #0B6B3E; }
.pl-item { padding: 14px 0; border-bottom: 1px solid #E8ECE9; }
.pl-top { display: flex; align-items: center; gap: 12px; width: 100%; padding: 0; border: 0; background: none; text-align: left; }
.pl-top img, .pl-noimg { width: 72px; height: 72px; flex: none; border-radius: 12px; object-fit: cover; background: #EEF2EF; }
.pl-top div { min-width: 0; }
.pl-top strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; color: #13201A; }
.pl-top em { font-style: normal; font-weight: 700; font-size: 14px; color: #0B6B3E; }
.pl-actions { display: flex; gap: 8px; margin-top: 10px; }
.pl-actions button { flex: 1; min-height: 40px; border: 1px solid #D5DDD8; border-radius: 10px; background: #fff; color: #13201A; font-size: 13px; font-weight: 600; }
.pl-actions button.del { color: #B42318; }
.pl-empty { padding: 40px 0; text-align: center; color: #54625A; }
`

export default function PhoneListings({ items, sold, onTab, onToggleSold, onDelete }) {
  const navigate = useNavigate()
  return (
    <section className="pl" aria-label="My listings">
      <style>{css}</style>
      <h2>{sold ? 'Sold items' : 'My listings'}</h2>
      <div className="pl-tabs">
        <button type="button" className={sold ? '' : 'on'} onClick={() => onTab(false)}>Active</button>
        <button type="button" className={sold ? 'on' : ''} onClick={() => onTab(true)}>Sold</button>
      </div>
      {items.length === 0 && <p className="pl-empty">{sold ? 'Nothing sold yet.' : 'You have no active listings.'}</p>}
      {items.map(item => (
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
            <button type="button" className="del" onClick={() => onDelete(item.id)}>Delete</button>
          </div>
        </article>
      ))}
    </section>
  )
}
