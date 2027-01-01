import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Search, Send, X } from 'lucide-react'
import ChatModal from './ChatModal'
import { supabase } from '../lib/supabase'
import { isChatHiddenByState, loadChatStates } from '../lib/chatStates'
import SafeAvatar from './SafeAvatar'
import {
  conversationKey,
  sourceFromMessage,
  contextIdFromMessage,
  sourceMeta,
} from '../utils/chatSources'
import {
  forwardMessages,
  forwardPreviewLabel,
  FORWARD_TARGET_LIMIT,
} from '../utils/forwardMessage'

/**
 * Mirrors Chat.jsx's DM accept gate: the receiver of a first direct message
 * has to continue the chat before they can send into it.
 */
function dmAccepted(myId, otherId) {
  try {
    return localStorage.getItem(`soko_dm_accept_${myId}_${otherId}`) === '1'
  } catch {
    return false
  }
}

/**
 * "Forward to" picker.
 *
 * Lists the signed-in user's existing conversations (person × context, same
 * grouping as the chat list), lets them pick up to FORWARD_TARGET_LIMIT of
 * them, and copies the given messages into each one.
 */
export default function ForwardSheet({
  currentUserId,
  messages = [],
  plainBody = (m) => m?.body || '',
  currentKey = null,
  senderName = 'Someone',
  onClose,
  onSent,
}) {
  const [chats, setChats] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState([]) // conversation keys, in tap order
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const aliveRef = useRef(true)

  useEffect(() => () => { aliveRef.current = false }, [])

  useEffect(() => {
    if (!currentUserId) return
    let cancelled = false

    async function loadTargets() {
      const { data: rows, error: loadErr } = await supabase
        .from('messages')
        .select('id,from_user,to_user,created_at,chat_source,listing_id,service_id,shop_id,request_id')
        .or(`from_user.eq.${currentUserId},to_user.eq.${currentUserId}`)
        .order('created_at', { ascending: false })

      if (cancelled) return
      if (loadErr) { setError('Could not load your chats'); setLoading(false); return }

      let chatStates
      let blockedIds
      try {
        const [states, blocksResult] = await Promise.all([
          loadChatStates(currentUserId),
          supabase
            .from('user_blocks')
            .select('blocked_id')
            .eq('blocker_id', currentUserId),
        ])
        if (blocksResult.error) throw blocksResult.error
        chatStates = new Map(states.map(state => [state.chat_key, state]))
        blockedIds = new Set((blocksResult.data || []).map(block => block.blocked_id))
      } catch (stateError) {
        console.error('[forward] could not load chat visibility:', stateError)
        if (!cancelled) {
          setError('Could not load your chats')
          setLoading(false)
        }
        return
      }

      const convos = new Map()
      for (const row of rows || []) {
        const otherId = row.from_user === currentUserId ? row.to_user : row.from_user
        if (!otherId || otherId === currentUserId) continue
        const source = sourceFromMessage(row)
        const contextId = contextIdFromMessage(row)
        const key = conversationKey(otherId, source, contextId)
        const mine = row.from_user === currentUserId
        const existing = convos.get(key)
        if (!existing) {
          convos.set(key, {
            key,
            otherId,
            source,
            contextId,
            lastAt: row.created_at,
            iSent: mine,
            theySent: !mine,
          })
        } else {
          if (mine) existing.iSent = true
          else existing.theySent = true
        }
      }

      const list = [...convos.values()].filter(chat => (
        !blockedIds.has(chat.otherId)
        && !isChatHiddenByState(chatStates.get(chat.key), chat.lastAt)
      ))
      const ids = [...new Set(list.map(c => c.otherId))]
      const bySource = (src) => list.filter(c => c.source === src && c.contextId).map(c => c.contextId)
      const listingIds = bySource('listing')
      const serviceIds = bySource('service')
      const shopIds = bySource('shop')
      const requestIds = bySource('request')
      const maybe = (cond, q) => (cond.length ? q : Promise.resolve({ data: [] }))

      const [profiles, listings, services, shops, requests] = await Promise.all([
        ids.length
          ? supabase.from('profiles').select('id,full_name,avatar_url,is_verified').in('id', ids)
          : Promise.resolve({ data: [] }),
        maybe(listingIds, supabase.from('listings').select('id,title,shop_id').in('id', listingIds)),
        maybe(serviceIds, supabase.from('services').select('id,name').in('id', serviceIds)),
        maybe(shopIds, supabase.from('shops').select('id,name,logo_url,owner_id').in('id', shopIds)),
        maybe(requestIds, supabase.from('buyer_requests').select('id,title').in('id', requestIds)),
      ])

      if (cancelled) return

      const profileMap = Object.fromEntries((profiles.data || []).map(p => [p.id, p]))
      const titleMap = {
        listing: Object.fromEntries((listings.data || []).map(l => [l.id, l.title])),
        service: Object.fromEntries((services.data || []).map(s => [s.id, s.name])),
        shop: Object.fromEntries((shops.data || []).map(s => [s.id, s.name])),
        request: Object.fromEntries((requests.data || []).map(r => [r.id, r.title])),
      }

      const listingRows = listings.data || []
      const extraIds = listingRows.map(l => l.shop_id).filter(Boolean)
      const extra = extraIds.length
        ? await supabase.from('shops').select('id,name,logo_url,owner_id').in('id', extraIds)
        : { data: [] }
      if (cancelled) return
      const shopById = Object.fromEntries([...(shops.data || []), ...(extra.data || [])].map(s => [s.id, s]))
      const shopFor = c => {
        const shopId = c.source === 'shop' ? c.contextId
          : c.source === 'listing' ? listingRows.find(l => l.id === c.contextId)?.shop_id : null
        const shop = shopById[shopId]
        return shop?.owner_id === c.otherId ? shop : null
      }

      setChats(list.map(c => {
        const sellerShop = shopFor(c)
        const profile = profileMap[c.otherId] || {}
        const meta = sourceMeta(c.source)
        // Unaccepted incoming DMs stay gated: you have to open the chat and
        // press "Continue the chat" before anything can be sent there.
        const needsAccept = c.source === 'direct'
          && c.theySent
          && !c.iSent
          && !dmAccepted(currentUserId, c.otherId)
        return {
          ...c,
          needsAccept,
          displayName: sellerShop?.name || profile.full_name || 'User',
          avatarUrl: sellerShop ? sellerShop.logo_url || null : profile.avatar_url || null,
          isVerified: !!profile.is_verified,
          sourceLabel: meta.label,
          sourceColor: meta.color,
          sourceBg: meta.bg,
          contextTitle: c.contextId ? (titleMap[c.source]?.[c.contextId] || null) : null,
        }
      }))
      setLoading(false)
    }

    loadTargets()
    return () => { cancelled = true }
  }, [currentUserId])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return chats
    return chats.filter(c =>
      c.displayName.toLowerCase().includes(q)
      || (c.contextTitle || '').toLowerCase().includes(q)
      || c.sourceLabel.toLowerCase().includes(q)
    )
  }, [chats, query])

  const itemsLabel = messages.length > 1
    ? `${messages.length} messages`
    : forwardPreviewLabel(messages[0], plainBody(messages[0]))

  function toggle(key) {
    const chat = chats.find(c => c.key === key)
    if (chat?.needsAccept) return
    setSelected(prev => {
      if (prev.includes(key)) return prev.filter(k => k !== key)
      if (prev.length >= FORWARD_TARGET_LIMIT) return prev
      return [...prev, key]
    })
  }

  async function handleSend() {
    if (!selected.length || sending) return
    setSending(true)
    setError(null)
    const targets = selected
      .map(key => chats.find(c => c.key === key))
      .filter(Boolean)

    const result = await forwardMessages({
      fromUserId: currentUserId,
      senderName,
      messages,
      targets,
      plainBody,
    })

    if (!aliveRef.current) return
    setSending(false)
    if (!result.sent) {
      setError('Could not forward. Please try again.')
      return
    }
    onSent?.({ ...result, targets })
  }

  const chosen = selected.map(key => chats.find(chat => chat.key === key)).filter(Boolean)

  function handleKeyDown(e) {
    if (e.key === 'Escape') { e.stopPropagation(); onClose?.() }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); handleSend() }
  }

  return (
    <ChatModal label="Forward to" className="cm-forward" onDismiss={onClose} onKeyDown={handleKeyDown}>
      <div className="cm-head">
        <h2 className="cm-title">Forward to</h2>
        <button type="button" className="cm-icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
      </div>
      <div className="cm-quote">{itemsLabel}</div>

      <label className="cm-search">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          value={query}
          autoFocus={typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            // Enter picks the first match, so forwarding works without the mouse.
            if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || !query.trim()) return
            e.preventDefault()
            const first = filtered.find(chat => !chat.needsAccept && !selected.includes(chat.key))
            if (first) { toggle(first.key); setQuery('') }
          }}
          placeholder="Search people or items"
          aria-label="Search chats"
        />
      </label>

      {chosen.length > 0 && (
        <div className="cm-chips">
          {chosen.map(chat => (
            <button key={chat.key} type="button" className="cm-chip" onClick={() => toggle(chat.key)} aria-label={`Remove ${chat.displayName}`}>
              <SafeAvatar url={chat.avatarUrl} name={chat.displayName} size={26} />
              <span>{chat.displayName}</span>
              <X size={13} />
            </button>
          ))}
        </div>
      )}

      <div className="cm-list">
        {loading && [0, 1, 2, 3, 4].map(n => <div key={n} className="cm-skeleton" />)}
        {!loading && !filtered.length && (
          <div className="cm-empty">
            {chats.length ? 'No chats match that search.' : 'No other chats yet.'}
          </div>
        )}
        {!loading && filtered.map(chat => {
          const isSelected = selected.includes(chat.key)
          const atLimit = !isSelected && selected.length >= FORWARD_TARGET_LIMIT
          const detail = chat.needsAccept
            ? 'Continue this chat first'
            : [chat.sourceLabel, chat.contextTitle].filter(Boolean).join(': ')
          return (
            <button
              key={chat.key}
              type="button"
              className={`cm-row${isSelected ? ' is-on' : ''}`}
              onClick={() => toggle(chat.key)}
              disabled={atLimit || chat.needsAccept}
              aria-pressed={isSelected}
            >
              <SafeAvatar url={chat.avatarUrl} name={chat.displayName} size={44} />
              <span className="cm-row-text">
                <span className="cm-row-name">{chat.displayName}{chat.isVerified ? ' ✓' : ''}</span>
                <span className="cm-row-sub">{chat.key === currentKey ? `This chat. ${detail}` : detail}</span>
              </span>
              <span className="cm-check" aria-hidden="true">{isSelected && <Check size={13} strokeWidth={3.5} />}</span>
            </button>
          )
        })}
      </div>

      {error && <div className="cm-error" role="alert">{error}</div>}

      <div className="cm-foot">
        <span className="cm-hint">
          {selected.length ? `${selected.length} of ${FORWARD_TARGET_LIMIT} selected` : 'Choose who gets it'}
        </span>
        <button type="button" className="cm-btn cm-btn-main" disabled={!selected.length || sending} onClick={handleSend}>
          <Send size={16} /> {sending ? 'Forwarding…' : 'Forward'}
        </button>
      </div>
    </ChatModal>
  )
}
