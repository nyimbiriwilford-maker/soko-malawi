/**
 * Shared Looking For request card — used on Looking For page + Home section.
 */
import { Car, Smartphone, Shirt, House, Sprout, Wrench, LayoutGrid, Ellipsis, BadgeCheck, Bookmark, Package, Handshake } from 'lucide-react'
import { Icon } from './Icons'
import { URGENCY_OPTIONS } from '../../constants/lookingFor'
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
  Products:           { Icon: Package,    fg: '#1a7a4a', bg: '#e8f5ee' },
  'Business Partners':{ Icon: Handshake,  fg: '#b45309', bg: '#fff7e0' },
  Other:              { Icon: Ellipsis,   fg: '#64748b', bg: '#f8fafc' },
}

/** CSS for .lf-card* — inject once via <style>{LOOKING_FOR_CARD_CSS}</style> */
export const LOOKING_FOR_CARD_CSS = `
  .lf-card {
    background: #fff;
    border: 1px solid #e8eaed;
    border-radius: 16px;
    padding: 12px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0;
    box-shadow: 0 1px 2px rgba(16,24,40,0.04), 0 4px 16px rgba(16,24,40,0.05);
    transition: box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
  }
  .lf-card:active { transform: translateY(0); }
  .lf-card--stacked { gap: 0; }
  .lf-card-top {
    display: flex;
    flex-direction: row;
    align-items: flex-start;
    gap: 16px;
    width: 100%;
    min-width: 0;
  }
  .lf-card-media {
    position: relative;
    width: 88px;
    height: 88px;
    flex: none;
    border-radius: 12px;
    overflow: hidden;
    background: ${C.greenL};
  }
  .lf-card-img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .lf-card-media-empty {
    width: 100%; height: 100%;
    display: flex; align-items: center; justify-content: center;
    padding-top: 18px; box-sizing: border-box;
    background: ${C.greenL};
    color: ${C.green};
  }
  .lf-card-urgent {
    position: absolute; top: 4px; left: 4px;
    font-size: 10px; font-weight: 700; line-height: 1.2;
    color: ${C.amber}; background: ${C.amberBg};
    border-radius: 999px; padding: 2px 6px;
    white-space: nowrap;
  }
  .lf-card-body {
    flex: 1 1 0; min-width: 0;
    display: flex; flex-direction: column; gap: 2px;
  }
  .lf-card-title {
    font-size: 15px; font-weight: 600; color: ${C.text}; margin: 0; line-height: 1.25;
    display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;
  }
  .lf-card-budget-row {
    display: flex; align-items: baseline; gap: 2px; flex-wrap: wrap; white-space: normal; min-width: 0;
  }
  .lf-card-budget {
    font-size: 17px; font-weight: 800; color: ${C.green}; line-height: 1.25; white-space: nowrap;
  }
  .lf-card-budget-label {
    font-size: 11px; font-weight: 600; color: ${C.gray}; line-height: 1.25; white-space: nowrap;
  }
  .lf-card-meta {
    display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
    font-size: 13px; color: ${C.textSub}; line-height: 1.25; min-width: 0;
  }
  .lf-card-meta-row { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; width: 100%; min-width: 0; max-width: 100%; }
  .lf-card-meta-pin { display: inline-flex; align-items: center; gap: 4px; min-width: 0; max-width: 100%; flex: 0 1 auto; white-space: normal; overflow-wrap: anywhere; }
  .lf-card-chip-more {
    display: inline-flex; align-items: center; flex: none;
    font-size: 11px; font-weight: 700; color: ${C.green};
    background: ${C.greenL}; border-radius: 999px; padding: 2px 8px;
  }
  .lf-card-meta-time { font-size: 13px; color: ${C.textSub}; line-height: 1.25; white-space: nowrap; }
  .lf-card-bottom {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    margin: 8px 0 0; padding-top: 8px; width: 100%; min-width: 0;
    border-top: 1px solid #eef0f2;
  }
  .lf-card-buyer {
    display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 0;
    font-size: 13px; color: ${C.textSub};
  }
  .lf-card-buyer-info { display: flex; align-items: center; min-width: 0; flex: 1 1 auto; }
  .lf-card-avatar {
    flex: none; display: grid; place-items: center;
    width: 24px; height: 24px; border-radius: 50%; overflow: hidden;
    background: ${C.greenL}; color: ${C.green};
    font-size: 11px; font-weight: 700;
  }
  .lf-card-avatar img { width: 100%; height: 100%; object-fit: cover; }
  .lf-card-buyer-name-wrap { display: flex; align-items: center; gap: 4px; min-width: 0; max-width: 100%; }
  .lf-card-buyer-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 0 1 auto; font-weight: 600; color: #3c4043; }
  .lf-card-tick { display: inline-flex; flex-shrink: 0; }
  .lf-card-msg {
    display: inline-flex; align-items: center; gap: 3px; flex-shrink: 0;
    font-size: 11px; line-height: 1.2; color: ${C.gray};
  }
  .lf-card-btn {
    background: ${C.green}; color: #fff; border: none;
    font-size: 13px; font-weight: 700;
    height: 32px; border-radius: 10px; padding: 0 12px;
    cursor: pointer; font-family: inherit; white-space: nowrap;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    flex: 0 0 auto;
    transition: background 0.15s;
  }
  .lf-card-btn:hover { background: #0a7a44; }
  .lf-card-save {
    display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
    width: 32px; height: 32px; padding: 0; border: 0; border-radius: 50%;
    background: transparent; color: ${C.textSub}; cursor: pointer;
    transition: background 0.15s, color 0.15s;
  }
  .lf-card-save:hover { background: #f1f3f4; color: ${C.text}; }
  .lf-card-save[aria-pressed="true"] { background: transparent; color: ${C.green}; }
  .lf-card-btn.is-done {
    background: #eef2f0; color: ${C.textSub};
  }
  .lf-card-btn.is-done:hover { background: #e3e9e6; }
  /* Phones: keep the CTA fully visible while the content column shrinks */
  @media (max-width: 767px) {
    .lf-card { width: 100%; }
  }
  @media (max-width: 380px) {
    .lf-card-media { width: 72px; height: 72px; }
    .lf-card-budget { font-size: 15px; }
  }
  @media (max-width: 359px) {
    .lf-card-btn { padding: 0 10px; }
  }
  @media (hover: hover) and (pointer: fine) {
    .lf-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(16,24,40,0.06), 0 12px 28px rgba(16,24,40,0.08);
      border-color: #dfe4e1;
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
  const hasPhoto = !!req.image_url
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
      className={`lf-card lf-card--stacked${homeVariant ? ' lf-card--home' : ''}${isNearYou ? ' is-near' : ''}${carousel ? ' is-carousel' : ''}`}
      role="link"
      tabIndex={0}
      onClick={() => onViewDetails?.(req) }
      onKeyDown={(e) => {
        // Let the buttons inside the card handle their own key presses
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onViewDetails?.(req)
        }
      }}
    >
      <div className="lf-card-top">
        <div className="lf-card-media">
          {hasPhoto
            ? <img src={req.image_url} alt="" className="lf-card-img" loading="lazy" />
            : (
              <div className="lf-card-media-empty" style={{ background: catVisual.bg, color: catVisual.fg }}>
                <CatIcon size={26} strokeWidth={1.8} aria-hidden="true" />
              </div>
            )}
          {showUrgency && <span className="lf-card-urgent">{urgOpt?.label || 'Urgent'}</span>}
        </div>

        <div className="lf-card-body">
          {titleNode}

          <div className="lf-card-budget-row">
            <span className="lf-card-budget">{budget}</span>
            <span className="lf-card-budget-label">Budget</span>
          </div>

          <div className="lf-card-meta">
            <div className="lf-card-meta-row">
              <span className="lf-card-meta-pin">
                {Icon.pin(13, C.textSub)}
                {firstCity}
              </span>
              {moreCount > 0 && <span className="lf-card-chip-more">{homeVariant ? `+${moreCount} more` : `+${moreCount}`}</span>}
            </div>
            <span className="lf-card-meta-time">{daysAgo}</span>
          </div>
        </div>
      </div>

      <div className="lf-card-bottom">
        <div className="lf-card-buyer">
          <span className="lf-card-avatar" aria-hidden="true">
            {profile?.avatar_url
              ? <img src={profile.avatar_url} alt="" loading="lazy" />
              : (buyerName.charAt(0) || 'B')}
          </span>
          <div className="lf-card-buyer-info">
            <span className="lf-card-buyer-name-wrap">
              <span className="lf-card-buyer-name" title={profile?.full_name?.trim() || buyerName}>{buyerName}</span>
              {isVerified && (
                <span className="lf-card-tick">
                  <BadgeCheck size={18} fill="#1d9bf0" stroke="white" title="Verified" />
                </span>
              )}
              {isOwn && (
                <span className="lf-card-msg">
                  {Icon.message(11, C.gray)}
                  {offersCount}
                </span>
              )}
            </span>
          </div>
        </div>
        {onSave && !isOwn && (
          <button
            type="button"
            className="lf-card-save"
            aria-label={saved ? 'Remove from saved' : 'Save request'}
            aria-pressed={saved}
            onClick={(e) => { e.stopPropagation(); onSave(req.id) }}
          >
            <Bookmark size={18} fill={saved ? 'currentColor' : 'none'} />
          </button>
        )}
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
    </article>
  )
}
