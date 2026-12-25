import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Bell, CheckCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { registerPushNotifications } from '../lib/pushNotifications'
import DealEducationModal from '../components/DealEducationModal'
import NotificationRow from '../components/notifications/NotificationRow'
import { useNotifications } from '../components/notifications/useNotifications'
import { bundle, getListingId, getTarget } from '../components/notifications/content'
import {
  MIN_DEAL_MESSAGES,
  sendDealFromNotification,
  confirmDealFromNotification,
  declineDealFromNotification,
  markNotificationHandled,
} from '../utils/dealNotificationFlow'
import '../styles/notifications.css'

async function getMyName(userId) {
  const { data } = await supabase.from('profiles').select('full_name').eq('id', userId).maybeSingle()
  return data?.full_name
}

export default function Notifications() {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [tab, setTab] = useState('all')
  const [busy, setBusy] = useState(null)
  const [message, setMessage] = useState('')
  const [dealModal, setDealModal] = useState(null)
  const [askPush, setAskPush] = useState(
    () => typeof Notification !== 'undefined' && Notification.permission === 'default'
  )

  const {
    items, loading, hasMore, loadMore, unreadCount, profiles, images,
    markRead, markAllRead, patchData, remove, undo, canUndo,
  } = useNotifications(user?.id, tab === 'unread')

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setUser(data.user)
      else navigate('/login')
    })
  }, [navigate])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 3500)
    return () => clearTimeout(timer)
  }, [message])

  const sections = useMemo(() => {
    const groups = bundle(tab === 'unread' ? items.filter((n) => !n.read) : items)
    return [
      ['New', groups.filter((g) => !g.latest.read)],
      ['Earlier', groups.filter((g) => g.latest.read)],
    ].filter(([, list]) => list.length)
  }, [items, tab])

  const go = useCallback((n) => {
    const target = getTarget(n)
    if (target) navigate(target[0], { state: target[1] })
  }, [navigate])

  const open = (group) => {
    markRead(group.items.filter((n) => !n.read).map((n) => n.id))
    go(group.latest)
  }

  // ── Deal actions ─────────────────────────────────────────────────────────
  const startDeal = async (n) => {
    const d = n.data || {}
    if (!d.listing_id || !d.buyer_id) return setMessage('Missing deal details')
    setBusy(n.id)
    const [{ data: listing }, { data: buyer }] = await Promise.all([
      supabase.from('listings').select('id, title, price, images, seller_id').eq('id', d.listing_id).maybeSingle(),
      supabase.from('profiles').select('id, full_name, avatar_url, is_verified').eq('id', d.buyer_id).maybeSingle(),
    ])
    setBusy(null)
    setDealModal({
      notif: n,
      listing: listing || { id: d.listing_id, title: d.listing_title, price: d.listing_price, images: [], seller_id: user.id },
      buyer: buyer || { id: d.buyer_id, full_name: d.buyer_name || 'Buyer' },
      sending: false,
      error: '',
    })
  }

  const sendDeal = async () => {
    const { notif, listing, buyer } = dealModal
    const d = notif.data || {}
    const fail = (e) => setDealModal((m) => m && { ...m, sending: false, error: e?.message || 'Failed to send' })
    setDealModal((m) => ({ ...m, sending: true, error: '' }))
    try {
      const { deal, error } = await sendDealFromNotification({
        sellerId: user.id,
        buyerId: d.buyer_id || buyer.id,
        listingId: listing.id,
        listingTitle: listing.title || d.listing_title,
        listingPrice: listing.price ?? d.listing_price,
        messageCount: d.message_count || MIN_DEAL_MESSAGES,
        sellerName: await getMyName(user.id),
      })
      if (error) return fail(error)
      const patch = { handled: true, deal_id: deal?.id, status: 'pending' }
      await markNotificationHandled(notif.id, patch)
      patchData(notif.id, patch)
      setDealModal(null)
      setMessage('Deal request sent to buyer')
    } catch (e) {
      fail(e)
    }
  }

  const answerDeal = async (n, accept) => {
    const d = n.data || {}
    if (!d.deal_id) return setMessage('Missing deal details')
    if (!accept && !window.confirm('Decline this deal confirmation?')) return
    setBusy(n.id)
    try {
      const run = accept ? confirmDealFromNotification : declineDealFromNotification
      const { deal, error } = await run({
        dealId: d.deal_id,
        buyerId: user.id,
        buyerName: await getMyName(user.id),
        listingTitle: d.listing_title,
        sellerId: d.seller_id,
        listingId: d.listing_id,
      })
      if (error) return setMessage(error.message || 'Something went wrong')
      const patch = { handled: true, status: accept ? deal?.status : 'declined' }
      await markNotificationHandled(n.id, patch)
      patchData(n.id, patch)
      setMessage(accept ? 'Deal confirmed' : 'Deal declined')
    } finally {
      setBusy(null)
    }
  }

  const actionsFor = (n) => {
    const d = n.data || {}
    const disabled = busy === n.id
    const vouch = (id) => () => { markRead([n.id]); navigate(`/profile/${id}?vouch=1`) }

    if (n.type === 'deal_ready' && !d.handled) {
      return [{ label: 'Confirm deal', primary: true, disabled, onClick: () => startDeal(n) }]
    }
    if (n.type === 'deal_request' && !d.handled) {
      return [
        { label: 'Confirm', primary: true, disabled, onClick: () => answerDeal(n, true) },
        { label: 'Decline', disabled, onClick: () => answerDeal(n, false) },
      ]
    }
    // The seller vouches for the buyer, the buyer vouches for the seller
    if (n.type === 'deal_confirmed' && d.buyer_id) return [{ label: 'Vouch', primary: true, onClick: vouch(d.buyer_id) }]
    if (n.type === 'deal_vouching' && d.seller_id) return [{ label: 'Vouch', primary: true, onClick: vouch(d.seller_id) }]
    if (n.type === 'missed_call' || n.type === 'missed_video') {
      const phone = d.caller_phone || d.phone
      return [{
        label: phone ? 'Call back' : 'Reply',
        primary: true,
        onClick: () => {
          markRead([n.id])
          if (phone) window.location.href = `tel:${phone}`
          else go(n)
        },
      }]
    }
    return []
  }

  const enablePush = async () => {
    setAskPush(false)
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') return setMessage('Push notifications not enabled')
    await registerPushNotifications(user.id, supabase)
    setMessage('Push notifications allowed')
  }

  return (
    <div className="nt-page">
      <header className="nt-header">
        <div className="nt-wrap">
          <div className="nt-top">
            <button type="button" className="nt-icon-btn" aria-label="Go back" onClick={() => navigate(-1)}>
              <ArrowLeft size={21} />
            </button>
            <h1>Notifications</h1>
            {unreadCount > 0 && (
              <button type="button" className="nt-link" onClick={markAllRead}>
                <CheckCheck size={17} /> Mark all read
              </button>
            )}
          </div>
          <div className="nt-tabs" role="tablist">
            {[['all', 'All'], ['unread', unreadCount ? `Unread (${unreadCount})` : 'Unread']].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="nt-wrap">
        {askPush && user && (
          <div className="nt-push">
            <span>Get alerts for messages and offers</span>
            <button type="button" className="nt-btn nt-btn-primary" onClick={enablePush}>Turn on</button>
            <button type="button" className="nt-link" onClick={() => setAskPush(false)}>Not now</button>
          </div>
        )}

        {loading ? (
          <div aria-busy="true">
            {[1, 2, 3, 4].map((i) => <div key={i} className="nt-skeleton" />)}
          </div>
        ) : sections.length === 0 ? (
          <div className="nt-empty">
            <Bell size={34} />
            <p>{tab === 'unread' ? 'You’re all caught up' : 'No notifications yet'}</p>
          </div>
        ) : (
          sections.map(([title, groups]) => (
            <section key={title}>
              <h2 className="nt-section">{title}</h2>
              <ul className="nt-list">
                {groups.map((group) => (
                  <NotificationRow
                    key={group.key}
                    group={group}
                    profiles={profiles}
                    image={images[getListingId(group.latest)]}
                    actions={actionsFor(group.latest)}
                    onOpen={() => open(group)}
                    onDelete={() => remove(group.items.map((n) => n.id))}
                  />
                ))}
              </ul>
            </section>
          ))
        )}

        {!loading && hasMore && (
          <button type="button" className="nt-more" onClick={loadMore}>Load older</button>
        )}
      </main>

      {(canUndo || message) && (
        <div className="nt-snack" role="status">
          <span>{canUndo ? 'Notification deleted' : message}</span>
          {canUndo && <button type="button" onClick={undo}>Undo</button>}
        </div>
      )}

      {dealModal && user && (
        <DealEducationModal
          currentUser={user}
          otherProfile={dealModal.buyer}
          listing={dealModal.listing}
          sending={dealModal.sending}
          error={dealModal.error}
          onSend={sendDeal}
          onClose={() => setDealModal(null)}
        />
      )}
    </div>
  )
}
