/**
 * Shared Looking For request card — used on Looking For page + Home section.
 */
import { Car, Smartphone, Shirt, House, Sprout, Wrench, LayoutGrid, Ellipsis, BadgeCheck } from 'lucide-react'
import { Icon } from './Icons'
import { URGENCY_OPTIONS, CAT_EMOJI } from '../../constants/lookingFor'
import { timeAgo, fmtMWK } from '../../utils/lookingFor'

const C = {
  green: '#0F9D58',
  greenL: '#e6f6ed',
  border: '#e8eaed',
  text: '#202124',
  textSub: '#5f6368',
  gray: '#80868b',
  amber: '#92400e',
  amberBg: '#fef3c7',
  blue: '#1A73E8',
}

const HOME_CATEGORY_VISUAL = {
  All:                { Icon: LayoutGrid, fg: '#1a7a4a', bg: '#e8f5ee' },
  Vehicles:           { Icon: Car,        fg: '#1d4ed8', bg: '#dbeafe' },
  Electronics:        { Icon: Smartphone, fg: '#7c3aed', bg: '#ede9fe' },
  Fashion:            { Icon: Shirt,      fg: '#be185d', bg: '#fce7f3' },
  Clothing:           { Icon: Shirt,      fg: '#be185d', bg: '#fce7f3' },
  Property:           { Icon: House,      fg: '#ea580c', bg: '#ffedd5' },
  Agriculture:        { Icon: Sprout,     fg: '#16a34a', bg: '#dcfce7' },
  Services:           { Icon: Wrench,     fg: '#475569', bg: '#f1f5f9' },
  Other:              { Icon: Ellipsis,   fg: '#64748b', bg: '#f8fafc' },
}

/** CSS for .lf-card* — inject once via <style>{LOOKING_FOR_CARD_CSS}</style> */
export const LOOKING_FOR_CARD_CSS = `
  .lf-card {
    background: #fff;
    border: 1px solid ${C.border};
    border-radius: 16px;
    padding: 12px;
    cursor: pointer;
    display: flex;
    flex-direction: row;
    align-items: flex-start;
    gap: 12px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.04);
    transition: box-shadow 0.15s, transform 0.15s, border-color 0.15s;
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
  }
  .lf-card:active { transform: scale(0.98); background: #f8f9fa; }
  .lf-card-media {
    position: relative;
    width: 84px;
    height: 84px;
    flex-shrink: 0;
    border-radius: 12px;
    overflow: hidden;
    background: ${C.greenL};
  }
  .lf-card-img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .lf-card-media-empty {
    width: 100%; height: 100%;
    display: flex; align-items: center; justify-content: center;
    font-size: 36px;
    background: ${C.greenL};
  }
  .lf-card-urgent {
    position: absolute; top: 6px; left: 6px;
    font-size: 11px; font-weight: 700; line-height: 1.2;
    color: ${C.amber}; background: ${C.amberBg};
    border-radius: 999px; padding: 3px 8px;
    white-space: nowrap;
  }
  .lf-card-body {
    flex: 1 1 0; min-width: 0;
    display: flex; flex-direction: column; gap: 4px;
  }
  .lf-card-title {
    font-size: 15px; font-weight: 700; color: ${C.text}; margin: 0; line-height: 1.3;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
    overflow: hidden; word-break: break-word; max-width: 100%;
  }
  .lf-card-budget-row {
    display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap;
  }
  .lf-card-budget {
    font-size: 16px; font-weight: 800; color: ${C.green}; line-height: 1.2;
  }
  .lf-card-budget-label {
    font-size: 12px; font-weight: 500; color: ${C.gray}; line-height: 1.2;
  }
  .lf-card-meta {
    display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
    font-size: 12px; color: ${C.textSub}; line-height: 1.3; min-width: 0;
  }
  .lf-card-meta-pin { display: inline-flex; align-items: center; gap: 3px; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lf-card-chip-more {
    display: inline-flex; align-items: center;
    font-size: 11px; font-weight: 700; color: ${C.green};
    background: ${C.greenL}; border-radius: 999px; padding: 1px 7px;
  }
  .lf-card-meta-dot { color: ${C.gray}; }
  .lf-card-bottom {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    margin: 0; min-width: 0;
  }
  .lf-card-buyer {
    display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 0;
    font-size: 12px; color: ${C.textSub}; overflow: hidden;
  }
  .lf-card-buyer-name-wrap { display: inline-flex; align-items: center; gap: 3px; min-width: 0; flex: 0 1 auto; overflow: hidden; }
  .lf-card-buyer-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; font-weight: 600; }
  .lf-card-tick { display: inline-flex; flex-shrink: 0; }
  .lf-card-msg {
    display: inline-flex; align-items: center; gap: 3px; flex-shrink: 0;
    font-size: 12px; color: ${C.textSub};
  }
  .lf-card-btn {
    background: ${C.green}; color: #fff; border: none;
    font-size: 14px; font-weight: 700;
    height: 44px; border-radius: 12px; padding: 0 16px;
    cursor: pointer; font-family: inherit; white-space: nowrap;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    flex-shrink: 0;
  }
  .lf-card-btn.is-done {
    background: ${C.border}; color: ${C.textSub};
  }
  /* Phones: keep the CTA fully visible while the content column shrinks */
  @media (max-width: 767px) {
    .lf-card { width: 100%; }
    .lf-card-btn { padding: 0 12px; }
  }
  @media (max-width: 359px) {
    .lf-card-btn { padding: 0 10px; font-size: 13px; }
  }
  .lf-card-compact-head {
    display: flex; align-items: center; gap: 10px; min-width: 0;
  }
  .lf-card-compact-icon {
    width: 32px; height: 32px; border-radius: 10px;
    display: inline-flex; align-items: center; justify-content: center;
    flex-shrink: 0;
  }
  .lf-card-compact-head .lf-card-title { flex: 1; min-width: 0; }
  /* Tablet + laptop: vertical layout */
  @media (min-width: 768px) {
    .lf-card {
      flex-direction: column;
      align-items: stretch;
      gap: 0;
    }
    .lf-card-media {
      width: 100%;
      height: 132px;
      border-radius: 12px;
    }
    .lf-card-body { gap: 6px; }
    .lf-card-bottom {
      flex-direction: column;
      gap: 10px;
      margin: 0;
    }
    .lf-card-buyer {
      justify-content: space-between;
      flex: none;
      width: 100%;
    }
    .lf-card-btn { width: 100%; box-sizing: border-box; margin: 0; }
  }
  @media (min-width: 1100px) {
    .lf-card-media { height: 148px; }
    @media (hover: hover) and (pointer: fine) {
      .lf-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 24px rgba(15,157,88,0.12);
        border-color: #bbf7d0;
      }
    }
  }
`

export default function LookingForRequestCard({
  req,
  user,
  saved = false,
  isNearYou = false,
  carousel = false,
  onOffer,
  onSave,
  onFulfill,
  onDelete,
  onViewDetails,
  compactCta = false,
  homeVariant = false,
}) {
  const isOwn = user?.id && req.user_id === user.id
  const urgOpt = (URGENCY_OPTIONS || []).find(u => u.value === req.urgency)
  const showUrgency = !!(urgOpt && req.urgency !== 'flexible')
  const budget = req.budget
    ? (homeVariant ? `MK ${Number(req.budget).toLocaleString()}` : fmtMWK(req.budget))
    : 'Negotiable'
  const lookingAreas = (req.cities?.length ? req.cities : []).filter(Boolean)
  const firstCity = lookingAreas.length ? lookingAreas[0] : (req.city || 'Remote')
  const moreCount = Math.max(0, lookingAreas.length - 1)
  const daysAgo = timeAgo(req.created_at)
  const profile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles
  const rawBuyerName = (profile?.full_name || '').trim().split(/\s+/)[0] || 'Buyer'
  const buyerName = rawBuyerName.charAt(0).toUpperCase() + rawBuyerName.slice(1).toLowerCase()
  const isVerified = profile?.is_verified === true
  const offersCount = req.offer_count || 0
  const catEmoji = (CAT_EMOJI && CAT_EMOJI[req.category]) || '📋'
  const hasPhoto = !!req.image_url
  const homeCompact = homeVariant && !hasPhoto
  const catVisual = HOME_CATEGORY_VISUAL[req.category] || HOME_CATEGORY_VISUAL.Other
  const CatIcon = catVisual.Icon
  const titleNode = (
    <h3 className="lf-card-title" title={req.title || ''}>
      {req.title || 'Untitled request'}
    </h3>
  )
  const offerClick = (e) => {
    e.stopPropagation(); e.preventDefault()
    if (onOffer) onOffer(req)
    else onViewDetails?.(req)
  }

  return (
    <article
      className={`lf-card${homeVariant ? ' lf-card--home' : ''}${homeCompact ? ' lf-card--compact' : ''}${isNearYou ? ' is-near' : ''}${carousel ? ' is-carousel' : ''}`}
      role="link"
      tabIndex={0}
      onClick={() => onViewDetails?.(req) }
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onViewDetails?.(req)
        }
      }}
    >
      {(hasPhoto || !homeVariant) && (
        <div className="lf-card-media">
          {hasPhoto
            ? <img src={req.image_url} alt="" className="lf-card-img" loading="lazy" />
            : <div className="lf-card-media-empty">{catEmoji}</div>}
          {showUrgency && <span className="lf-card-urgent">{urgOpt?.label || 'Urgent'}</span>}
        </div>
      )}

      <div className="lf-card-body">
        {homeCompact ? (
          <div className="lf-card-compact-head">
            <span
              className="lf-card-compact-icon"
              style={{ background: catVisual.bg, color: catVisual.fg }}
              aria-hidden="true"
            >
              <CatIcon size={16} strokeWidth={2.2} />
            </span>
            {titleNode}
          </div>
        ) : titleNode}

        <div className="lf-card-budget-row">
          <span className="lf-card-budget">{budget}</span>
          <span className="lf-card-budget-label">Budget</span>
        </div>

        <div className="lf-card-meta">
          <span className="lf-card-meta-pin">
            {Icon.pin(11, C.textSub)}
            {firstCity}
          </span>
          {moreCount > 0 && <span className="lf-card-chip-more">{homeVariant ? `+${moreCount} more` : `+${moreCount}`}</span>}
          <span className="lf-card-meta-dot">·</span>
          <span>{daysAgo}</span>
        </div>

        <div className="lf-card-bottom">
          <div className="lf-card-buyer">
            <span className="lf-card-buyer-name-wrap">
              <span className="lf-card-buyer-name">{buyerName}</span>
              {isVerified && (
                <span className="lf-card-tick">
                  <BadgeCheck size={18} fill="#1d9bf0" stroke="white" title="Verified" />
                </span>
              )}
            </span>
            {isOwn && (
              <span className="lf-card-msg">
                {Icon.message(12, C.textSub)}
                {offersCount}
              </span>
            )}
          </div>
          {homeVariant ? (
            isOwn ? null : (
              <button
                type="button"
                className={`lf-card-btn${req.user_has_offered ? ' is-done' : ''}`}
                onClick={offerClick}
              >
                {req.user_has_offered ? 'Offered' : 'I have this'}
              </button>
            )
          ) : isOwn && onFulfill ? (
            <button
              type="button"
              className="lf-card-btn is-done"
              onClick={e => { e.stopPropagation(); e.preventDefault(); onFulfill(req.id) }}
            >
              Done
            </button>
          ) : isOwn ? null : (
            <button
              type="button"
              className={`lf-card-btn${req.user_has_offered ? ' is-done' : ''}`}
              onClick={offerClick}
            >
              {req.user_has_offered ? 'Offered' : 'Make offer'}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
