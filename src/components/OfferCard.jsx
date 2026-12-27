import { OFFER_STATUS, offerStatusLabel, offerStatusText } from '../utils/offerMessage'
import './OfferCard.css'

function timeLeft(expiresAt) {
  if (!expiresAt) return null
  const ms = new Date(expiresAt).getTime() - Date.now()
  if (ms <= 0) return null
  if (ms < 3600000) return `${Math.ceil(ms / 60000)}m left`
  if (ms < 86400000) return `${Math.floor(ms / 3600000)}h left`
  return `${Math.floor(ms / 86400000)}d left`
}

/** Compact, message-like price offer. Display only: all actions come from Chat. */
export default function OfferCard({
  offer, status, isMine, viewerId, product, expiresAt, flow, canRespond, canManage,
  confirmingDecline, confirmingWithdraw, onOpenListing,
  onAccept, onAskDecline, onDecline, onCounter, onEdit, onAskWithdraw, onWithdraw, onCancel,
}) {
  const open = status === OFFER_STATUS.pending
  const left = open ? timeLeft(expiresAt) : null
  const urgent = left && new Date(expiresAt).getTime() - Date.now() < 3600000
  const title = product && (product.unavailable ? 'Listing unavailable' : product.title || 'Product')
  const isCounter = flow && flow.parentIndex > 0

  return (
    <div className={`ofc is-${status}${isMine ? ' is-mine' : ''}`}>
      {title && (
        <button
          type="button"
          className="ofc-product"
          disabled={product.unavailable}
          onClick={e => { e.stopPropagation(); onOpenListing() }}
        >
          {title}
        </button>
      )}

      <div className="ofc-main">
        <span className="ofc-amount">
          <small>{offer.currency || 'MWK'}</small> {Number(offer.amount || 0).toLocaleString()}
        </span>
        {!open && <span className="ofc-status">{offerStatusLabel(status)}</span>}
      </div>

      {offer.note && <div className="ofc-note">{offer.note}</div>}

      <div className={`ofc-sub${urgent ? ' is-urgent' : ''}`}>
        {open
          ? [isCounter ? 'Counter offer' : 'Offer', isMine ? 'waiting' : null, left].filter(Boolean).join(' · ')
          : offerStatusText({ ...offer, status }, viewerId, isMine)}
      </div>

      {canRespond && (
        <div className="ofc-actions">
          {confirmingDecline ? (
            <>
              <button type="button" className="is-danger" onClick={onDecline}>Confirm decline</button>
              <button type="button" onClick={onCancel}>Keep</button>
            </>
          ) : (
            <>
              <button type="button" className="is-primary" onClick={onAccept}>Accept</button>
              <button type="button" onClick={onCounter}>Counter</button>
              <button type="button" onClick={onAskDecline}>Decline</button>
            </>
          )}
        </div>
      )}

      {canManage && (
        <div className="ofc-actions">
          {confirmingWithdraw ? (
            <>
              <button type="button" className="is-danger" onClick={onWithdraw}>Confirm withdraw</button>
              <button type="button" onClick={onCancel}>Keep</button>
            </>
          ) : (
            <>
              <button type="button" onClick={onEdit}>Edit</button>
              <button type="button" onClick={onAskWithdraw}>Withdraw</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
