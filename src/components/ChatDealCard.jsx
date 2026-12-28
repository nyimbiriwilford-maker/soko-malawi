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

const day = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const time = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

export default function ChatDealCard({ chatDeal, listing, me, otherProfile, messageCount }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const { deal, ready, enabled, isSeller, sellerId, buyerId, reload } = chatDeal
  if (!enabled || !ready || !me) return null

  const lapsed = deal?.status === 'pending' && deal.expires_at && new Date(deal.expires_at) < new Date()
  const status = !deal || deal.status === 'expired' || lapsed ? 'none' : deal.status
  if (status === 'none' && (!isSeller || messageCount < MIN_DEAL_MESSAGES)) return null
  if (!['none', 'pending', 'confirmed'].includes(status)) return null

  const otherName = otherProfile?.full_name || (isSeller ? 'the buyer' : 'the seller')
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

  const title =
    status === 'confirmed' ? 'Deal confirmed'
      : status === 'pending' ? (isSeller ? 'Waiting for the buyer' : 'Did you buy this?')
        : 'Did you make this sale?'
  const note =
    status === 'confirmed' ? `Both sides agreed on ${day(deal.buyer_confirmed_at || deal.created_at)}.`
      : status === 'pending'
        ? (isSeller ? `${otherName} has until ${day(deal.expires_at)} to confirm.` : 'Confirm only if the sale really happened.')
        : `Ask ${otherName} to confirm it. Confirmed deals build your trust score.`

  return (
    <div className={`cdc-row ${mine ? 'is-mine' : 'is-theirs'}`}>
      <article className={`cdc cdc-${status}`} aria-live="polite">
        <header>
          <span className="cdc-icon"><Handshake size={18} aria-hidden /></span>
          <strong>{title}</strong>
        </header>
        <div className="cdc-item">
          {listing.images?.[0] && <img src={listing.images[0]} alt="" />}
          <div>
            <span>{listing.title}</span>
            <b>MWK {Number(listing.price || 0).toLocaleString()}</b>
          </div>
        </div>
        <div className="cdc-tear" aria-hidden />
        {status !== 'none' && (
          <div className="cdc-parties">
            <span className="is-done"><i><Check size={11} strokeWidth={3} /></i>Seller</span>
            <em className={status === 'confirmed' ? 'is-done' : ''} />
            <span className={status === 'confirmed' ? 'is-done' : ''}>
              <i>{status === 'confirmed' && <Check size={11} strokeWidth={3} />}</i>Buyer
            </span>
          </div>
        )}
        <p>{note}</p>
        {status === 'none' && (
          <button type="button" className="cdc-primary" disabled={!!busy} onClick={send}>
            {busy ? 'Sending…' : 'Send confirmation request'}
          </button>
        )}
        {status === 'pending' && !isSeller && (
          <div className="cdc-actions">
            <button type="button" className="cdc-secondary" disabled={!!busy} onClick={() => answer(false)}>
              {busy === 'no' ? 'Declining…' : 'Decline'}
            </button>
            <button type="button" className="cdc-primary" disabled={!!busy} onClick={() => answer(true)}>
              {busy === 'yes' ? 'Confirming…' : 'Confirm deal'}
            </button>
          </div>
        )}
        {status === 'confirmed' && !isSeller && (
          <button type="button" className="cdc-secondary" onClick={() => navigate(`/profile/${sellerId}?vouch=1`)}>
            <Star size={15} aria-hidden /> Vouch for {otherName}
          </button>
        )}
        {error && <p className="cdc-error" role="alert">{error}</p>}
        {deal && status !== 'none' && <time>{time(deal.created_at)}</time>}
      </article>
      <style>{STYLES}</style>
    </div>
  )
}

const STYLES = `
.cdc-row{display:flex;margin:10px 0;padding:0 12px}
.cdc-row.is-mine{justify-content:flex-end}
.cdc{width:min(300px,100%);box-sizing:border-box;background:#fff;color:#14261d;border:1px solid #dbe7df;border-radius:18px 18px 18px 6px;padding:14px;text-align:left}
.cdc-row.is-mine .cdc{border-radius:18px 18px 6px 18px}
.cdc header{display:flex;align-items:center;gap:10px;font-size:14px}
.cdc-icon{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:#e7f4ec;color:#15794a;flex-shrink:0}
.cdc-confirmed .cdc-icon{background:#15794a;color:#fff}
.cdc-item{display:flex;gap:10px;align-items:center;margin-top:12px;min-width:0}
.cdc-item img{width:44px;height:44px;border-radius:10px;object-fit:cover}
.cdc-item div{display:grid;min-width:0}
.cdc-item span{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cdc-item b{font-size:16px;font-variant-numeric:tabular-nums}
.cdc-tear{position:relative;border-top:2px dashed #dbe7df;margin:12px -14px}
.cdc-tear::before,.cdc-tear::after{content:'';position:absolute;top:-8px;width:14px;height:14px;border-radius:50%;background:#f4f7f5}
.cdc-tear::before{left:-8px}.cdc-tear::after{right:-8px}
.cdc-parties{display:flex;align-items:center;gap:8px;font-size:12px;color:#6b7c72}
.cdc-parties span{display:flex;align-items:center;gap:6px}
.cdc-parties i{display:grid;place-items:center;width:18px;height:18px;box-sizing:border-box;border-radius:50%;border:2px solid #c4d4ca}
.cdc-parties span.is-done{color:#15794a;font-weight:600}
.cdc-parties .is-done i{background:#15794a;border-color:#15794a;color:#fff}
.cdc-parties em{flex:1;height:2px;background:#dbe7df}
.cdc-parties em.is-done{background:#15794a}
.cdc p{margin:10px 0 0;font-size:12.5px;line-height:1.45;color:#53665b}
.cdc button{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:40px;margin-top:10px;border-radius:12px;font:600 13px inherit;cursor:pointer}
.cdc button:disabled{opacity:.6;cursor:default}
.cdc button:focus-visible{outline:2px solid #15794a;outline-offset:2px}
.cdc-primary{background:#15794a;color:#fff;border:1px solid #15794a}
.cdc-secondary{background:#fff;color:#15794a;border:1px solid #bfd6c8}
.cdc-actions{display:flex;gap:8px}
.cdc p.cdc-error{color:#b42318}
.cdc time{display:block;text-align:right;margin-top:8px;font-size:11px;color:#8a9a90}
`
