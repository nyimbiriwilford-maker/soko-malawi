// Deal confirmation shown inside a listing chat, styled as a message.
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Handshake, Star } from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  MIN_DEAL_MESSAGES, sendDealFromNotification, confirmDealFromNotification,
  declineDealFromNotification, markNotificationHandled,
} from '../utils/dealNotificationFlow'

/** Latest deal between these two people about this listing. */
export function useChatDeal(listing, meId, otherId, refreshKey) {
  const [state, setState] = useState({ deal: null, ready: false })
  const listingId = listing?.id
  const isSeller = !!meId && listing?.seller_id === meId
  const sellerId = isSeller ? meId : listing?.seller_id
  const buyerId = isSeller ? otherId : meId
  const enabled = !!(listingId && meId && otherId && (isSeller || listing?.seller_id === otherId))

  const reload = useCallback(async () => {
    if (!enabled) return setState({ deal: null, ready: false })
    const { data, error } = await supabase.from('deal_confirmations').select('*')
      .eq('listing_id', listingId).eq('seller_id', sellerId).eq('buyer_id', buyerId)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (!error) setState({ deal: data, ready: true })
  }, [enabled, listingId, sellerId, buyerId])

  useEffect(() => { reload() }, [reload, refreshKey])

  // Pick up the other person's answer without reopening the chat
  useEffect(() => {
    if (!enabled) return
    const timer = setInterval(() => { if (!document.hidden) reload() }, 8000)
    return () => clearInterval(timer)
  }, [enabled, reload])

  return { ...state, enabled, reload, isSeller, sellerId, buyerId }
}

async function closeAlerts(userId, type, key, value) {
  const { data } = await supabase.from('notifications').select('id')
    .eq('user_id', userId).eq('type', type).eq(`data->>${key}`, value)
  for (const n of data || []) await markNotificationHandled(n.id)
}

const time = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

export default function ChatDealCard({ chatDeal, listing, me, messageCount }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const { deal, ready, enabled, isSeller, sellerId, buyerId, reload } = chatDeal
  if (!enabled || !ready || !me) return null

  const lapsed = deal?.status === 'pending' && deal.expires_at && new Date(deal.expires_at) < new Date()
  const status = !deal || deal.status === 'expired' || lapsed ? 'none' : deal.status
  if (status === 'none' && (!isSeller || messageCount < MIN_DEAL_MESSAGES)) return null
  if (!['none', 'pending', 'confirmed'].includes(status)) return null

  const mine = isSeller // the seller starts the deal, so it sits on their side

  async function run(name, action) {
    setBusy(name)
    setError('')
    try {
      const { error: failed } = (await action()) || {}
      if (failed) setError(failed.message)
    } catch (e) {
      setError(e.message || 'Something went wrong. Try again.')
    }
    await reload()
    setBusy('')
  }

  const myName = async () => {
    const { data } = await supabase.from('profiles').select('full_name').eq('id', me.id).maybeSingle()
    return data?.full_name || null
  }

  const send = () => run('send', async () => {
    if (lapsed) await supabase.from('deal_confirmations').update({ status: 'expired' }).eq('id', deal.id)
    const result = await sendDealFromNotification({
      sellerId, buyerId, listingId: listing.id, listingTitle: listing.title,
      listingPrice: listing.price, messageCount, sellerName: await myName(),
    })
    if (!result.error) await closeAlerts(me.id, 'deal_ready', 'listing_id', listing.id)
    return result
  })

  const answer = (yes) => run(yes ? 'yes' : 'no', async () => {
    const act = yes ? confirmDealFromNotification : declineDealFromNotification
    const result = await act({
      dealId: deal.id, buyerId: me.id, buyerName: await myName(),
      sellerId, listingId: listing.id, listingTitle: listing.title,
    })
    if (!result.error) await closeAlerts(me.id, 'deal_request', 'deal_id', deal.id)
    return result
  })

  const text =
    status === 'confirmed' ? 'Deal confirmed'
      : status === 'pending' ? (isSeller ? 'Waiting for buyer to confirm' : 'Did you buy this?')
        : 'Sold this item?'

  return (
    <div className={`cdc-row ${mine ? 'is-mine' : 'is-theirs'}`}>
      <div className="cdc" aria-live="polite">
        <div className="cdc-text">
          {status === 'confirmed'
            ? <Check size={16} strokeWidth={3} aria-hidden />
            : <Handshake size={16} aria-hidden />}
          <strong>{text}</strong>
        </div>
        <div className="cdc-sub">{listing.title}, MWK {Number(listing.price || 0).toLocaleString()}</div>
        <div className="cdc-foot">
          {status === 'none' && (
            <button type="button" className="cdc-primary" disabled={!!busy} onClick={send}>
              {busy ? 'Sending…' : 'Ask buyer to confirm'}
            </button>
          )}
          {status === 'pending' && !isSeller && (
            <>
              <button type="button" className="cdc-primary" disabled={!!busy} onClick={() => answer(true)}>
                {busy === 'yes' ? 'Confirming…' : 'Confirm'}
              </button>
              <button type="button" disabled={!!busy} onClick={() => answer(false)}>
                {busy === 'no' ? 'Declining…' : 'Decline'}
              </button>
            </>
          )}
          {status === 'confirmed' && !isSeller && (
            <button type="button" onClick={() => navigate(`/profile/${sellerId}?vouch=1`)}>
              <Star size={13} aria-hidden /> Vouch
            </button>
          )}
          {deal && status !== 'none' && <time>{time(deal.created_at)}</time>}
        </div>
        {error && <div className="cdc-error" role="alert">{error}</div>}
      </div>
      <style>{STYLES}</style>
    </div>
  )
}

const STYLES = `
.cdc-row{display:flex;margin:4px 0;padding:0 12px}
.cdc-row.is-mine{justify-content:flex-end}
.cdc{max-width:min(260px,85%);box-sizing:border-box;background:#fff;color:#14261d;border:1px solid #dbe7df;border-radius:18px 18px 18px 6px;padding:8px 12px;text-align:left}
.cdc-row.is-mine .cdc{border-radius:18px 18px 6px 18px}
.cdc-text{display:flex;align-items:center;gap:6px;font-size:14px}
.cdc-text svg{color:#15794a;flex-shrink:0}
.cdc-sub{font-size:12px;color:#5d6f64;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cdc-foot{display:flex;align-items:center;gap:6px;margin-top:6px}
.cdc-foot:empty{display:none}
.cdc button{display:flex;align-items:center;gap:4px;min-height:32px;padding:0 12px;border-radius:999px;border:1px solid #bfd6c8;background:#fff;color:#15794a;font-family:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
.cdc button.cdc-primary{background:#15794a;border-color:#15794a;color:#fff}
.cdc button:disabled{opacity:.6;cursor:default}
.cdc button:focus-visible{outline:2px solid #15794a;outline-offset:2px}
.cdc time{margin-left:auto;padding-left:8px;font-size:11px;color:#8a9a90}
.cdc-error{margin-top:4px;font-size:12px;color:#b42318}
`
