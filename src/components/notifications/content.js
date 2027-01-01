/** Pure helpers: what a notification says, where it goes, and how rows are bundled. */
import {
  Bell, MessageCircle, PhoneMissed, VideoOff, CircleDollarSign, Eye, MessageSquare,
  Heart, CheckCircle2, Handshake, Star, Package, X, AlertTriangle,
} from 'lucide-react'

const GREEN = '#0F9D58', BLUE = '#1A73E8', RED = '#ea4335', AMBER = '#c88a00', GREY = '#5f6368'

export function getStyle(type = '') {
  if (type === 'new_message') return [MessageCircle, BLUE]
  if (type === 'missed_call') return [PhoneMissed, RED]
  if (type === 'missed_video') return [VideoOff, RED]
  if (type === 'listing_liked') return [Heart, RED]
  if (type === 'listing_view') return [Eye, GREY]
  if (type === 'listing_comment') return [MessageSquare, BLUE]
  if (type === 'listing_sold') return [CheckCircle2, GREEN]
  if (type.endsWith('declined') || type === 'offer_expired') return [X, RED]
  if (type.startsWith('offer_') || type === 'listing_offer') return [CircleDollarSign, AMBER]
  if (type.startsWith('deal_')) return [Handshake, GREEN]
  if (type === 'new_vouch') return [Star, AMBER]
  if (type.startsWith('order_') || type === 'new_order') return [Package, BLUE]
  if (type === 'warning') return [AlertTriangle, RED]
  return [Bell, GREEN]
}

export function getActorId(n) {
  const d = n.data || {}
  if (n.type === 'listing_view' || n.type === 'listing_sold') return null
  if (n.type === 'deal_ready') return d.buyer_id || d.other_user_id || null
  if (n.type === 'deal_request' || n.type === 'deal_vouching') return d.seller_id || null
  if (n.type === 'deal_confirmed' || n.type === 'deal_declined') return d.buyer_id || null
  if (n.type?.startsWith('offer_')) return d.actor_id || d.other_user_id || d.sender_id || null
  return d.sender_id || d.caller_id || d.actor_id || d.voucher_id || d.viewer_id || d.user_id || null
}

export function getListingId(n) {
  const d = n.data || {}
  if (d.listing_id) return d.listing_id
  if (d.context_type === 'listing' || n.type === 'new_message') return d.context_id || null
  return null
}

function actorName(n, profile) {
  const d = n.data || {}
  return d.shop_name || profile?.full_name || d.sender_name || d.caller_name || d.actor_name ||
    d.buyer_name || d.seller_name || 'Someone'
}

/** Returns { name, text, preview }. `name` is shown in bold before `text`. */
export function describe(group, profiles) {
  const n = group.latest
  const d = n.data || {}
  const name = actorName(n, profiles[getActorId(n)])
  const item = d.listing_title ? `“${d.listing_title}”` : 'your listing'
  const money = d.amount ? `${d.currency || 'MWK'} ${Number(d.amount).toLocaleString()}` : ''
  const offer = money ? ` of ${money}` : ''

  const others = group.actorIds.length - 1
  const who = others > 0 ? `${name} and ${others} other${others > 1 ? 's' : ''}` : name
  const count = group.items.length

  switch (n.type) {
    case 'new_message':
      return { name, text: count > 1 ? `sent ${count} messages` : 'sent you a message', preview: n.body || d.preview }
    case 'listing_liked': return { name: who, text: `liked ${item}` }
    case 'listing_comment': return { name: who, text: `commented on ${item}`, preview: n.body }
    case 'listing_view':
      return { name: '', text: count > 1 ? `${count} new views on ${item}` : `Someone viewed ${item}` }
    case 'listing_sold': return { name: '', text: `${item} is marked as sold` }
    case 'listing_offer': return { name, text: `made an offer on ${item}` }
    case 'missed_call': return n.title?.includes('declined')
      ? { name: '', text: n.body || 'Call declined' }
      : { name, text: 'called you' }
    case 'missed_video': return { name, text: 'tried to video call you' }
    case 'offer_new': return { name, text: `offered ${money} for ${item}` }
    case 'offer_counter': return { name, text: `sent a counter offer${offer} for ${item}` }
    case 'offer_accepted': return { name, text: `accepted the offer${offer} for ${item}` }
    case 'offer_declined': return { name, text: `declined the offer${offer} for ${item}` }
    case 'offer_withdrawn': return { name, text: `withdrew the offer${offer} for ${item}` }
    case 'offer_edited': return { name, text: `changed their offer to ${money} for ${item}` }
    case 'offer_expired': return { name: '', text: `The offer${offer} for ${item} expired` }
    case 'offer_expiring': return { name: '', text: `The offer${offer} for ${item} expires soon` }
    case 'deal_ready': return { name: '', text: !d.handled
      ? `Did you sell ${item} to ${d.buyer_name || name}?`
      : d.status === 'skipped' ? `${item}: not sold` : `Waiting for ${d.buyer_name || name} to confirm` }
    case 'deal_request': return { name: '', text: !d.handled
      ? `Did you buy ${item} from ${name}?`
      : d.status === 'declined' ? 'You declined the deal'
        : d.status === 'confirmed' ? `Deal confirmed with ${name}` : `You answered ${name}’s deal request` }
    case 'deal_confirmed': return { name: '', text: `${name} confirmed: ${item} sold` }
    case 'deal_declined': return { name: '', text: `${name} declined the deal for ${item}` }
    case 'deal_vouching': return { name: '', text: `Vouch for ${d.seller_name || name}?` }
    case 'new_vouch': return { name, text: 'vouched for you' }
    default:
      return { name: '', text: n.title || 'Notification', preview: n.body || n.message }
  }
}

/** Returns [path, state] or null. */
export function getTarget(n) {
  const d = n.data || {}
  const type = n.type || ''
  const chat = (userId, state) =>
    userId ? [`/chat/${userId}${d.context_id ? `/${d.context_id}` : ''}`, state] : ['/chats']

  if (type === 'new_message') return chat(d.sender_id, { scrollToMessageId: d.message_id })
  if (type === 'missed_call' || type === 'missed_video') return chat(d.caller_id || d.sender_id, { scrollToMessageId: d.message_id })
  if (type.startsWith('offer_') && d.actor_id) return chat(d.actor_id, { source: 'listing', scrollToMessageId: d.message_id })
  if (type === 'deal_vouching' && d.seller_id) return [`/profile/${d.seller_id}?vouch=1`]
  if (type === 'new_vouch' && getActorId(n)) return [`/profile/${getActorId(n)}`]
  if (type.startsWith('verification')) return ['/profile?verify=1', { openVerify: true, requestId: d.request_id || null }]
  if (d.listing_id) return [`/listing/${d.listing_id}`]
  if (d.service_id) return [`/services/${d.service_id}`]
  return n.link ? [n.link] : null
}

const BUNDLED = new Set(['new_message', 'listing_liked', 'listing_view', 'listing_comment'])

/** Bundle repeats (same type, same subject, same read state) into one row. */
export function bundle(notifications) {
  const map = new Map()
  for (const n of notifications) {
    const d = n.data || {}
    const subject = n.type === 'new_message'
      ? d.sender_id && `${d.sender_id}:${d.context_id || ''}`
      : d.listing_id
    const key = BUNDLED.has(n.type) && subject ? `${n.type}:${subject}:${!!n.read}` : n.id
    let group = map.get(key)
    if (!group) {
      group = { key, latest: n, items: [], actorIds: [] }
      map.set(key, group)
    }
    group.items.push(n)
    const actor = getActorId(n)
    if (actor && !group.actorIds.includes(actor)) group.actorIds.push(actor)
  }
  return [...map.values()]
}

export function shortTime(date) {
  const mins = Math.floor((Date.now() - new Date(date)) / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  if (mins < 1440) return `${Math.floor(mins / 60)}h`
  if (mins < 10080) return `${Math.floor(mins / 1440)}d`
  return new Date(date).toLocaleDateString([], { day: 'numeric', month: 'short' })
}
