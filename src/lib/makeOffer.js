import { supabase } from './supabase'
import { fmtMWK } from '../utils/lookingFor'

export async function makeOffer(req, { user, navigate }) {
  if (!user) { navigate('/login'); return }
  if (!req || req.user_id === user.id) return

  const looking = (req.cities?.length ? req.cities.join(', ') : '') || req.city || ''
  const msg = `Hi, I can help with your request: "${req.title}"${req.budget ? `\nBudget: ${fmtMWK(req.budget)}` : ''}${req.city ? `\nBuyer stays: ${req.city}` : ''}${looking ? `\nLooking in: ${looking}` : ''}\n\nI have exactly what you need. Let's discuss!`

  navigate(`/chat/${req.user_id}/${req.id}?src=request`, {
    state: {
      source: 'request',
      isRequest: true,
      prefillMessage: msg,
      requestTitle: req.title,
    },
  })
}

/** Counts an offer once the seller has actually sent a message about the request. */
export async function recordOffer(requestId, sellerId) {
  const { error } = await supabase.from('buyer_request_offers')
    .insert({ request_id: requestId, seller_id: sellerId })
  // A duplicate (23505) means this seller was already counted
  if (!error) await supabase.rpc('increment_offer_count', { request_id: requestId })
}
