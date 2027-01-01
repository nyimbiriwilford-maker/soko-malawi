import { BadgeCheck, Bookmark, MapPin } from 'lucide-react'
import { URGENCY_OPTIONS } from '../../constants/lookingFor'
import { fmtMWK, timeAgo } from '../../utils/lookingFor'
import { areasOf } from './areas'

export function Buyer({ req }) {
  const p = req.profiles || {}
  const name = p.full_name || 'Buyer'
  return (
    <div className="rq-buyer">
      <span className="rq-avatar">{p.avatar_url ? <img src={p.avatar_url} alt="" loading="lazy" /> : name[0].toUpperCase()}</span>
      <span className="rq-buyer-text">
        <span className="rq-name">
          {name}
          {p.is_verified === true && <BadgeCheck size={15} fill="#1d9bf0" stroke="#fff" aria-label="Verified" />}
        </span>
        <span className="rq-sub">{timeAgo(req.created_at)}</span>
      </span>
    </div>
  )
}

export function Tags({ req }) {
  const areas = areasOf(req)
  const urgency = URGENCY_OPTIONS.find((u) => u.value === req.urgency)
  return (
    <div className="rq-tags">
      <strong className="rq-budget">{req.budget ? fmtMWK(req.budget) : 'Negotiable'}</strong>
      {areas.length > 0 && (
        <span><MapPin size={13} />{areas[0]}{areas.length > 1 && ` +${areas.length - 1}`}</span>
      )}
      {req._distanceLabel && <span>{req._distanceLabel} away</span>}
      {urgency && req.urgency !== 'flexible' && <span className="rq-urgent">{urgency.label}</span>}
    </div>
  )
}

export function Actions({ req, isOwn, saved, onOffer, onSave, onFulfil }) {
  const offers = req.offer_count || 0
  return (
    <div className="rq-actions">
      {isOwn ? (
        <button type="button" className="lf-btn" onClick={() => onFulfil(req)}>Mark as fulfilled</button>
      ) : (
        <button type="button" className={`lf-btn${req.user_has_offered ? '' : ' lf-btn-primary'}`} onClick={() => onOffer(req)}>
          {req.user_has_offered ? 'Message again' : 'I have this'}
        </button>
      )}
      {isOwn && <span className="rq-sub">{offers} {offers === 1 ? 'offer' : 'offers'}</span>}
      <button type="button" className="lf-icon" aria-label={saved ? 'Remove from saved' : 'Save'} aria-pressed={saved} onClick={() => onSave(req.id)}>
        <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}
