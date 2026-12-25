import { useEffect, useState } from 'react'
import { Share2, Trash2, X } from 'lucide-react'
import { URGENCY_OPTIONS, SORT_OPTIONS } from '../../constants/lookingFor'
import { MALAWI_DISTRICTS } from '../../constants/malawiDistricts'
import { Actions, Buyer, Tags } from './RequestItem'
import { areasOf } from './areas'

function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="lf-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="lf-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="lf-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="lf-icon" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function RequestSheet({ req, onClose, onDelete, isOwn, ...actions }) {
  const [photo, setPhoto] = useState(0)
  const [copied, setCopied] = useState(false)
  const photos = req.image_urls?.length ? req.image_urls : [req.image_url].filter(Boolean)

  async function share() {
    const url = `${window.location.origin}/looking-for?request=${req.id}`
    try {
      if (navigator.share) await navigator.share({ title: req.title, url })
      else { await navigator.clipboard.writeText(url); setCopied(true) }
    } catch { /* share cancelled */ }
  }

  return (
    <Sheet title="Request" onClose={onClose}>
      <Buyer req={req} />
      <h3 className="lf-detail-title">{req.title}</h3>
      <Tags req={req} />
      {req.description && <p className="lf-detail-desc">{req.description}</p>}
      {photos.length > 0 && <img className="lf-photo" src={photos[photo]} alt={req.title} />}
      {photos.length > 1 && (
        <div className="lf-thumbs">
          {photos.map((url, i) => (
            <button key={url} type="button" aria-pressed={i === photo} onClick={() => setPhoto(i)}>
              <img src={url} alt={`Photo ${i + 1}`} />
            </button>
          ))}
        </div>
      )}
      <dl className="lf-facts">
        <dt>Category</dt><dd>{req.category || 'Other'}</dd>
        <dt>Looking in</dt><dd>{areasOf(req).join(', ') || 'Anywhere'}</dd>
        {req.city && <><dt>Buyer stays</dt><dd>{req.city}</dd></>}
        {req.expires_at && <><dt>Open until</dt><dd>{new Date(req.expires_at).toLocaleDateString([], { day: 'numeric', month: 'short' })}</dd></>}
        <dt>Views</dt><dd>{req.view_count || 0}</dd>
      </dl>
      <Actions req={req} isOwn={isOwn} {...actions} />
      <div className="lf-sheet-links">
        <button type="button" onClick={share}><Share2 size={16} /> {copied ? 'Link copied' : 'Share'}</button>
        {isOwn && <button type="button" className="lf-danger" onClick={() => onDelete(req)}><Trash2 size={16} /> Delete</button>}
      </div>
    </Sheet>
  )
}

/** Shared by the phone filter sheet and the desktop side panel. */
export function FilterFields({ filters, onChange }) {
  const set = (key) => (e) => onChange({ ...filters, [key]: e.target.value })
  return (
    <>
      <label className="lf-field">District
        <select value={filters.district} onChange={set('district')}>
          <option value="All Districts">All districts</option>
          {MALAWI_DISTRICTS.map((d) => <option key={d}>{d}</option>)}
        </select>
      </label>
      <div className="lf-field">Budget (MWK)
        <div className="lf-range">
          <input type="number" min="0" inputMode="numeric" placeholder="Min" aria-label="Minimum budget" value={filters.min} onChange={set('min')} />
          <input type="number" min="0" inputMode="numeric" placeholder="Max" aria-label="Maximum budget" value={filters.max} onChange={set('max')} />
        </div>
      </div>
      <div className="lf-field">Urgency
        <div className="lf-chips">
          {[{ value: '', label: 'Any' }, ...URGENCY_OPTIONS].map((u) => (
            <button key={u.value} type="button" aria-pressed={filters.urgency === u.value} onClick={() => onChange({ ...filters, urgency: u.value })}>{u.label}</button>
          ))}
        </div>
      </div>
      <label className="lf-field">Sort by
        <select value={filters.sort} onChange={set('sort')}>
          {SORT_OPTIONS.map((s) => <option key={s.k} value={s.k}>{s.l}</option>)}
        </select>
      </label>
    </>
  )
}

export function FilterSheet({ filters, onChange, onClear, onClose }) {
  return (
    <Sheet title="Filter" onClose={onClose}>
      <FilterFields filters={filters} onChange={onChange} />
      <div className="lf-sheet-foot">
        <button type="button" className="lf-btn" onClick={onClear}>Clear</button>
        <button type="button" className="lf-btn lf-btn-primary" onClick={onClose}>Show results</button>
      </div>
    </Sheet>
  )
}
