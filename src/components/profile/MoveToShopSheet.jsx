import { useState } from 'react'

const css = `
.ms { position: fixed; inset: 0; z-index: 10000; display: flex; align-items: flex-end; justify-content: center; background: rgba(0,0,0,.45); }
.ms-box { display: flex; flex-direction: column; width: 100%; max-width: 440px; max-height: 85vh; padding: 18px 16px calc(16px + env(safe-area-inset-bottom, 0px)); border-radius: 20px 20px 0 0; background: #fff; color: #13201A; }
@media (min-width: 600px) { .ms { align-items: center; } .ms-box { border-radius: 18px; } }
.ms h3 { margin: 0 0 4px; font-size: 18px; }
.ms p { margin: 0 0 12px; font-size: 13.5px; color: #54625A; }
.ms-list { overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
.ms-shop { display: flex; align-items: center; gap: 12px; flex: none; width: 100%; padding: 10px 12px; border: 1px solid #D5DDD8; border-radius: 12px; background: #fff; font: inherit; text-align: left; cursor: pointer; color: #13201A; }
.ms-shop.on { border-color: #0B6B3E; background: #F0F8F4; box-shadow: inset 0 0 0 1px #0B6B3E; }
.ms-pic { width: 40px; height: 40px; flex: none; display: flex; align-items: center; justify-content: center; border-radius: 50%; object-fit: cover; background: #E3F3EA; color: #0B6B3E; font-weight: 700; }
.ms-shop strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14.5px; }
.ms .ms-warn { margin: 12px 0; padding: 10px 12px; border-radius: 10px; background: #FFF6E5; color: #7A4B00; }
.ms .ms-error { margin: 0 0 10px; color: #B42318; }
.ms-actions { display: flex; gap: 8px; }
.ms-actions button { flex: 1; min-height: 46px; border: 1px solid #D5DDD8; border-radius: 12px; background: #fff; font: inherit; font-weight: 700; cursor: pointer; color: #13201A; }
.ms-actions button.go { border-color: #0B6B3E; background: #0B6B3E; color: #fff; }
.ms-actions button:disabled { opacity: .5; cursor: default; }
`

export default function MoveToShopSheet({ listing, shops, onMove, onClose }) {
  const [picked, setPicked] = useState(shops.length === 1 ? shops[0].id : null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const target = shops.find(s => s.id === picked)

  async function move() {
    setBusy(true)
    setError('')
    const problem = await onMove(target)
    if (problem) {
      setError(problem)
      setBusy(false)
    }
  }

  return (
    <div className="ms" role="dialog" aria-modal="true" aria-label="Move to shop" onClick={() => !busy && onClose()}>
      <style>{css}</style>
      <div className="ms-box" onClick={e => e.stopPropagation()}>
        <h3>Move to shop</h3>
        <p>Choose a shop for "{listing.title}".</p>
        <div className="ms-list">
          {shops.map(s => {
            const pic = s.logo_url || s.cover_url
            return (
              <button type="button" key={s.id} className={picked === s.id ? 'ms-shop on' : 'ms-shop'} aria-pressed={picked === s.id} onClick={() => setPicked(s.id)}>
                {pic ? <img className="ms-pic" src={pic} alt="" /> : <span className="ms-pic">{(s.name || 'S')[0].toUpperCase()}</span>}
                <strong>{s.name}</strong>
              </button>
            )
          })}
        </div>
        <p className="ms-warn">This cannot be undone. The product leaves your personal profile.</p>
        {error && <p className="ms-error">{error}</p>}
        <div className="ms-actions">
          <button type="button" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="go" onClick={move} disabled={!target || busy}>{busy ? 'Moving...' : 'Move'}</button>
        </div>
      </div>
    </div>
  )
}
