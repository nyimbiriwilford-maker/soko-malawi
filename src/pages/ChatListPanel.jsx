import { createPortal } from 'react-dom'
import { describeCall } from '../utils/callLog'
import ChatDialog from '../components/ChatDialog'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Archive,
  CheckCheck,
  MoreVertical,
  Package,
  Search,
  Store,
  Trash2,
  Wrench,
  X,
} from 'lucide-react'
import { setShowOnlineForUser, watchUserOnline } from '../hooks/usePresence'
import { supabase } from '../lib/supabase'
import {
  isChatHiddenByState,
  loadChatStates,
  saveChatState,
  saveChatStates,
  updateChatStates,
} from '../lib/chatStates'
import ArchivedChatsPanel from '../components/ArchivedChatsPanel'
import BlockedUsersPanel from '../components/BlockedUsersPanel'
import ChatSettingsPanel from '../components/ChatSettingsPanel'
import ChatListMenu from '../components/ChatListMenu'
import {
  sourceFromMessage,
  contextIdFromMessage,
  conversationKey,
  buildChatPath, firstChatImage
} from '../utils/chatSources'
import SafeAvatar from '../components/SafeAvatar'
import { parseOfferMessage, formatOfferAmount, normalizeOfferQuote } from '../utils/offerMessage'
import { stripForwardMark } from '../utils/forwardMessage'

// Some reply-to-image sends appear to save the body as a bare message id
// with no `\x02[preview|||id]\x03body` wrapper at all — this matches that
// shape so the raw id doesn't leak into the UI.
const BARE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\]?$/i

function decodeReply(body) {
  if (!body) return { body, replyPreview: null, replyToId: null, isForwarded: false }
  const fwd = stripForwardMark(body)
  if (fwd.isForwarded) return { ...decodeReply(fwd.body), isForwarded: true }
  const match = body.match(/^\x02\[(.+?)\|\|\|([^\]]+)\]\x03(.*)$/s)
  if (match) return { body: match[3], replyPreview: normalizeOfferQuote(match[1]), replyToId: match[2] }
  const fallback = body.match(/^(.+?)\|\|\|([a-f0-9-]{36})\](.*)$/s)
  if (fallback) return { body: fallback[3], replyPreview: normalizeOfferQuote(fallback[1]), replyToId: fallback[2] }
  const statusMatch = String(body).match(/^\[\[status_reply:([a-f0-9-]+)\]\]\s*([\s\S]*)$/i)
  if (statusMatch) {
    const rest = statusMatch[2] || ''
    const parts = rest.split(/\n*— replied on your status\s*/i)
    const userText = (parts[0] || '').trim()
    const meta = (parts[1] || '').trim()
    const statusLine = meta.split('\n').find(l => /^Status:/i.test(l)) || ''
    const caption = statusLine.replace(/^Status:\s*/i, '').replace(/^[“"']|[”"']$/g, '').trim()
    const label = caption
      ? `Status: ${caption.slice(0, 40)}${caption.length > 40 ? '…' : ''}`
      : 'Status reply'
    return {
      body: userText ? `${label} · ${userText}` : label,
      replyPreview: label,
      replyToId: statusMatch[1],
    }
  }
  if (BARE_UUID_RE.test(body.trim())) {
    return { body: '', replyPreview: null, replyToId: body.trim().replace(/\]$/, '') }
  }
  return { body, replyPreview: null, replyToId: null }
}

function extractRequestTitle(body) {
  if (!body) return null
  const m = body.match(/request for ([^.!\n]+)/i)
  return m ? m[1].trim() : null
}

function isChatKeyForUser(chatKey, userId) {
  return chatKey === `dir:${userId}`
    || ['lst', 'svc', 'shp', 'req'].some(prefix => chatKey.startsWith(`${prefix}:${userId}:`))
}

function ContextItemIcon({ source }) {
  if (source === 'listing') return <Package size={21} strokeWidth={1.8} />
  if (source === 'service') return <Wrench size={21} strokeWidth={1.8} />
  if (source === 'request') return <Search size={21} strokeWidth={1.8} />
  if (source === 'shop') return <Store size={21} strokeWidth={1.8} />
  return null
}

function ConversationAvatar({ chat }) {
  const imageUrl = chat.item?.image || null
  const [failedImageUrl, setFailedImageUrl] = useState(null)
  const imageFailed = failedImageUrl === imageUrl

  if (!chat.item) {
    return (
      <SafeAvatar
        url={chat.avatarUrl}
        name={chat.displayName || 'U'}
        size={50}
        radius="50%"
        style={S.avatar}
      />
    )
  }

  return (
    <div style={S.contextAvatar}>
      {imageUrl && !imageFailed ? (
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedImageUrl(imageUrl)}
          style={S.contextItemImage}
        />
      ) : (
        <div style={S.contextItemPlaceholder} aria-hidden="true">
          <ContextItemIcon source={chat.item.source} />
        </div>
      )}
      <span style={S.personAvatarBadge}>
        <SafeAvatar
          url={chat.avatarUrl}
          name={chat.displayName || 'U'}
          size={22}
          radius="50%"
          style={S.personAvatar}
        />
      </span>
    </div>
  )
}

const REQUEST_TEXT_RE = /(?:i saw your|your) request for/i

const PILLS = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'products', label: 'Products' },
  { key: 'services', label: 'Services' },
  { key: 'looking-for', label: 'Looking For' },
  { key: 'buying', label: 'Buying' },
  { key: 'selling', label: 'Selling' },
]

export default function ChatListPanel() {
  const [dialog, setDialog] = useState(null)
  const notify = (title, text) => setDialog({ title, text })
  const navigate = useNavigate()
  const location = useLocation()

  const [chats, setChats] = useState([])
  const [chatStates, setChatStates] = useState([])
  const [blockedUserIds, setBlockedUserIds] = useState(new Set())
  const [onlineByUser, setOnlineByUser] = useState({})
  const [loading, setLoading] = useState(true)
  const [chatLoadError, setChatLoadError] = useState('')
  const [currentUser, setCurrentUser] = useState(null)
  // 'all' | 'unread' | 'buying' | 'selling'
  const [activeFilter, setActiveFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [rowMenuChat, setRowMenuChat] = useState(null)
  const [rowBusy, setRowBusy] = useState(false)
  const [deleteChat, setDeleteChat] = useState(null)
  const [deleteSelectedOpen, setDeleteSelectedOpen] = useState(false)
  const [listMenuOpen, setListMenuOpen] = useState(false)
  const [activeScreen, setActiveScreen] = useState('list')
  const [markingAllRead, setMarkingAllRead] = useState(false)
  const [selectMode, setSelectMode] = useState(false)
  const [selectedChatKeys, setSelectedChatKeys] = useState(new Set())
  const [selectionBusy, setSelectionBusy] = useState(false)
  const [unarchivingKey, setUnarchivingKey] = useState(null)
  const menuButtonRef = useRef(null)
  const longPressRef = useRef(null)
  const suppressClickRef = useRef(null)
  const unreadCount = chats.reduce((total, chat) => total + (chat.unread || 0), 0)
  const selectedChats = chats.filter(chat => selectedChatKeys.has(chat.key))
  const chatStatesByKey = useMemo(
    () => new Map(chatStates.map(state => [state.chat_key, state])),
    [chatStates],
  )

  const presenceUserIds = useMemo(
    () => [...new Set(chats.map(chat => chat.otherId).filter(Boolean))],
    [chats],
  )

  useEffect(() => {
    const unsubscribe = presenceUserIds.map(otherId => watchUserOnline(
      otherId,
      isOnline => setOnlineByUser(previous => (
        previous[otherId] === isOnline ? previous : { ...previous, [otherId]: isOnline }
      )),
    ))
    return () => unsubscribe.forEach(stopWatching => stopWatching())
  }, [presenceUserIds])

  useEffect(() => { loadChats() }, [])

  // Refetch on route changes (e.g. navigating into/out of a chat).
  useEffect(() => { loadChats() }, [location.pathname])

  useEffect(() => {
    if (!selectMode) return
    function onKeyDown(event) {
      if (event.key !== 'Escape') return
      if (deleteSelectedOpen) {
        setDeleteSelectedOpen(false)
        return
      }
      exitSelectMode()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [selectMode, deleteSelectedOpen])

  // Keep database chat state and messages in sync with the thread view.
  useEffect(() => {
    if (!currentUser?.id) return
    function onChatUpdate() {
      loadChats()
    }
    window.addEventListener('soko:chat-states-updated', onChatUpdate)
    window.addEventListener('soko:messages-updated', onChatUpdate)
    return () => {
      window.removeEventListener('soko:chat-states-updated', onChatUpdate)
      window.removeEventListener('soko:messages-updated', onChatUpdate)
    }
  }, [currentUser?.id])

  // Keep the list in sync with new conversations and message activity.
  useEffect(() => {
    if (!currentUser?.id) return
    const channel = supabase
      .channel(`chatlist_${currentUser.id}_${Date.now()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
        const msg = payload.new
        if (msg.from_user === currentUser.id || msg.to_user === currentUser.id) {
          loadChats()
        }
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [currentUser?.id])

  // Long-press (touch or held mouse) opens the row options sheet.
  function startLongPress(e, chat) {
    if (selectMode) return
    cancelLongPress()
    const point = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]) || e
    if (!point) return
    const lp = { key: chat.key, chat, x: point.clientX, y: point.clientY }
    lp.timer = setTimeout(() => {
      longPressRef.current = null
      suppressClickRef.current = chat.key
      setRowMenuChat(chat)
    }, 480)
    longPressRef.current = lp
  }

  function moveLongPress(e) {
    const lp = longPressRef.current
    if (!lp) return
    const point = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]) || e
    if (!point) return
    if (Math.abs(point.clientX - lp.x) > 10 || Math.abs(point.clientY - lp.y) > 10) cancelLongPress()
  }

  function cancelLongPress() {
    const lp = longPressRef.current
    if (!lp) return
    clearTimeout(lp.timer)
    longPressRef.current = null
  }

  function closeRowMenu() {
    setRowMenuChat(null)
    suppressClickRef.current = null
  }

  function exitSelectMode() {
    setSelectMode(false)
    setSelectedChatKeys(new Set())
  }

  function enterSelectMode() {
    setListMenuOpen(false)
    setSelectedChatKeys(new Set())
    setSelectMode(true)
  }

  function toggleSelectedChat(chatKey) {
    setSelectedChatKeys(previous => {
      const next = new Set(previous)
      if (next.has(chatKey)) next.delete(chatKey)
      else next.add(chatKey)
      return next
    })
  }

  async function loadChats() {
    setChatLoadError('')
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError) {
      console.error('[chat-list] could not verify current user:', authError)
      setChatLoadError('Could not verify your account. Please try again.')
      setLoading(false)
      return
    }
    if (!user) {
      setCurrentUser(null)
      setChats([])
      setLoading(false)
      return
    }
    setCurrentUser(user)

    let states
    let blocks
    try {
      const [loadedStates, blocksResult] = await Promise.all([
        loadChatStates(user.id),
        supabase
          .from('user_blocks')
          .select('blocked_id')
          .eq('blocker_id', user.id),
      ])
      if (blocksResult.error) throw blocksResult.error
      states = loadedStates
      blocks = blocksResult.data || []
      setChatStates(states)
      setBlockedUserIds(new Set(blocks.map(block => block.blocked_id)))
    } catch (stateError) {
      console.error('[chat-list] could not load chat visibility:', stateError)
      setChatLoadError('Could not load chat visibility. Please try again.')
      setLoading(false)
      return
    }

    const { data: messages, error: messagesError } = await supabase
      .from('messages')
      .select('*')
      .or(`from_user.eq.${user.id},to_user.eq.${user.id}`)
      .order('created_at', { ascending: false })

    if (messagesError) {
      console.error('[chat-list] could not load messages:', messagesError)
      setChatLoadError('Could not load chats. Please try again.')
      setLoading(false)
      return
    }
    if (!messages || messages.length === 0) {
      setChats([])
      setLoading(false)
      return
    }

    // One row per (person × context). Context = service_id / listing_id /
    // request_id / shop_id, depending on the conversation source.
    const convos = new Map()

    for (const msg of messages) {
      const otherId = msg.from_user === user.id ? msg.to_user : msg.from_user
      const source = sourceFromMessage(msg)
      const contextId = contextIdFromMessage(msg)
      const isCallLog = !!msg.call_type
      const key = conversationKey(otherId, source, contextId)

      if (!convos.has(key)) {
        convos.set(key, {
          key,
          otherId,
          source,
          contextId,
          isService: source === 'service',
          isRequestCtx: source === 'request',
          isShop: source === 'shop',
          isDirect: source === 'direct',
          lastMsg: msg,
          lastTextMsg: isCallLog ? null : msg,
        })
      } else {
        const c = convos.get(key)
        if (!c.lastTextMsg && !isCallLog) c.lastTextMsg = msg
      }
    }

    const conversations = [...convos.values()].map(c => ({
      ...c,
      lastActivityAt: c.lastMsg?.created_at,
    }))

    const otherIds = [...new Set(conversations.map(c => c.otherId))]
    const serviceIds = conversations.filter(c => c.source === 'service' && c.contextId).map(c => c.contextId)
    const listingIds = conversations.filter(c => c.source === 'listing' && c.contextId).map(c => c.contextId)
    const shopIds = conversations.filter(c => c.source === 'shop' && c.contextId).map(c => c.contextId)
    const requestIds = conversations.filter(c => c.source === 'request' && c.contextId).map(c => c.contextId)

    const [
      { data: profiles },
      { data: services },
      { data: listings },
      shopsRes,
      requestsRes,
    ] = await Promise.all([
      supabase.from('profiles').select('id,full_name,avatar_url,city,is_verified').in('id', otherIds),
      serviceIds.length > 0
        ? supabase.from('services').select('id,name,category,rate,city,media_urls,provider_id').in('id', serviceIds)
        : Promise.resolve({ data: [] }),
      listingIds.length > 0
        ? supabase.from('listings').select('id,title,images,price,seller_id,shop_id').in('id', listingIds)
        : Promise.resolve({ data: [] }),
      shopIds.length > 0
        ? supabase.from('shops').select('id,name,slug,logo_url,category,city,district,owner_id').in('id', shopIds)
        : Promise.resolve({ data: [] }),
      requestIds.length > 0
        ? supabase.from('buyer_requests').select('id,title,budget,city,status,image_url,image_urls').in('id', requestIds)
        : Promise.resolve({ data: [] }),
    ])

    const profilesMap = Object.fromEntries((profiles || []).map(p => [p.id, p]))
    const servicesMap = Object.fromEntries((services || []).map(s => [s.id, s]))
    const listingsMap = Object.fromEntries((listings || []).map(l => [l.id, l]))
    const shopsMap = Object.fromEntries((shopsRes?.data || []).map(s => [s.id, s]))
    const requestsMap = Object.fromEntries((requestsRes?.data || []).map(r => [r.id, r]))

    const listingShopIds = [...new Set((listings || []).map(l => l.shop_id).filter(Boolean))]
    const { data: listingShops } = listingShopIds.length
      ? await supabase.from('shops').select('id,name,logo_url').in('id', listingShopIds)
      : { data: [] }
    const listingShopsMap = Object.fromEntries((listingShops || []).map(s => [s.id, s]))

    // One pass over unread rows, grouped exactly like the chat rows
    const unreadByKey = new Map()
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase
        .from('messages')
        .select('from_user,chat_source,service_id,shop_id,request_id,listing_id')
        .eq('to_user', user.id)
        .eq('read', false)
        .order('created_at', { ascending: true })
        .range(offset, offset + 999)
      if (error) console.error('[chat-list] could not count unread messages:', error)
      for (const m of data || []) {
        const key = conversationKey(m.from_user, sourceFromMessage(m), contextIdFromMessage(m))
        unreadByKey.set(key, (unreadByKey.get(key) || 0) + 1)
      }
      if (!data || data.length < 1000) break
    }

    const enriched = conversations.map(c => {
      const profile = profilesMap[c.otherId] || {}
      let displayName = profile.full_name || 'User'
      let avatarUrl = profile.avatar_url || null

      // Call rows have no text, so titles are read from the last written message
      const decoded = decodeReply(c.lastTextMsg?.body || '')
      const isRequest = c.source === 'request'
        || (!c.isService && REQUEST_TEXT_RE.test(decoded.body || ''))
      const requestEntity = c.source === 'request' ? requestsMap[c.contextId] : null
      const requestTitle = requestEntity?.title
        || (isRequest ? extractRequestTitle(decoded.body) : null)

      const service = c.source === 'service' ? servicesMap[c.contextId] : null
      const listing = c.source === 'listing' ? listingsMap[c.contextId] : null
      const shop = c.source === 'shop' ? shopsMap[c.contextId] : null
      const sellerShop = listing?.seller_id === c.otherId ? listingShopsMap[listing.shop_id]
        : shop?.owner_id === c.otherId ? shop : null
      if (sellerShop) {
        displayName = sellerShop.name || displayName
        avatarUrl = sellerShop.logo_url || null
      }
      let item = null
      if (listing) item = { source: 'listing', title: listing.title || 'Listing', image: firstChatImage(listing.images) }
      else if (service) item = { source: 'service', title: service.name || 'Service', image: firstChatImage(service.media_urls) }
      else if (requestEntity) item = {
        source: 'request',
        title: requestEntity.title || 'Looking For request',
        image: firstChatImage(requestEntity.image_urls) || firstChatImage(requestEntity.image_url),
      }
      else if (shop) item = { source: 'shop', title: shop.name || 'Shop', image: firstChatImage(shop.logo_url) }

      const ownerId =
        c.source === 'service' ? service?.provider_id
        : c.source === 'listing' ? listing?.seller_id
        : c.source === 'shop' ? shop?.owner_id
        : null
      const ownershipKnown = !!ownerId

      return {
        ...c,
        displayName,
        avatarUrl,
        shopSeller: !!sellerShop,
        requestTitle,
        item,
        service,
        listing,
        shop,
        request: requestEntity,
        unread: unreadByKey.get(c.key) || 0,
        isSelling: ownershipKnown && ownerId === user.id,
        isBuying: ownershipKnown && ownerId !== user.id,
      }
    })

    enriched.sort((a, b) => {
      const ta = new Date(a.lastActivityAt || a.lastMsg?.created_at || 0)
      const tb = new Date(b.lastActivityAt || b.lastMsg?.created_at || 0)
      return tb - ta
    })
    setChats(enriched)
    setLoading(false)
  }

  async function markAllChatsRead() {
    if (markingAllRead || unreadCount === 0) return
    if (!currentUser?.id) {
      notify('Could not mark chats as read', 'Please sign in again and try again.')
      return
    }

    setMarkingAllRead(true)
    setListMenuOpen(false)
    try {
      const { error } = await supabase
        .from('messages')
        .update({ read: true })
        .eq('to_user', currentUser.id)
        .eq('read', false)
      if (error) throw error

      setChats(previous => previous.map(chat => ({ ...chat, unread: 0 })))
      window.dispatchEvent(new Event('soko:messages-updated'))
    } catch (error) {
      console.error('[chat-list] could not mark messages as read:', error)
      notify('Could not mark chats as read', 'Please try again.')
    } finally {
      setMarkingAllRead(false)
    }
  }

  async function markSelectedChatsRead() {
    const selectedKeys = new Set(selectedChats.map(chat => chat.key))
    const senderIds = [...new Set(selectedChats.map(chat => chat.otherId).filter(Boolean))]
    if (!selectedKeys.size || !senderIds.length || !currentUser?.id) return

    const unreadMessages = []
    let offset = 0
    while (true) {
      const { data, error } = await supabase
        .from('messages')
        .select('id,from_user,chat_source,service_id,shop_id,request_id,listing_id,created_at')
        .eq('to_user', currentUser.id)
        .eq('read', false)
        .in('from_user', senderIds)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(offset, offset + 999)
      if (error) throw error
      unreadMessages.push(...(data || []))
      if (!data || data.length < 1000) break
      offset += data.length
    }

    const messageIds = (unreadMessages || [])
      .filter(message => selectedKeys.has(conversationKey(
        message.from_user,
        sourceFromMessage(message),
        contextIdFromMessage(message),
      )))
      .map(message => message.id)

    for (let index = 0; index < messageIds.length; index += 250) {
      const { error } = await supabase
        .from('messages')
        .update({ read: true })
        .eq('to_user', currentUser.id)
        .eq('read', false)
        .in('id', messageIds.slice(index, index + 250))
      if (error) throw error
    }

    setChats(previous => previous.map(chat => (
      selectedKeys.has(chat.key) ? { ...chat, unread: 0 } : chat
    )))
    window.dispatchEvent(new Event('soko:messages-updated'))
  }

  async function runSelectedAction(action) {
    if (selectionBusy || selectedChats.length === 0) return
    if (!currentUser?.id) {
      notify('Could not update chats', 'Please sign in again and try again.')
      return
    }
    setSelectionBusy(true)
    const keys = selectedChats.map(chat => chat.key)
    try {
      if (action === 'read') {
        await markSelectedChatsRead()
      } else {
        const timestamp = new Date().toISOString()
        await saveChatStates(
          currentUser.id,
          keys,
          action === 'archive'
            ? { archived_at: timestamp, deleted_at: null }
            : { archived_at: null, deleted_at: timestamp },
        )
        await loadChats()
      }
      exitSelectMode()
    } catch (error) {
      console.error(`[chat-list] could not ${action} selected chats:`, error)
      notify(
        `Could not ${action === 'read' ? 'mark chats as read' : `${action} chats`}`,
        'Please try again.',
      )
    } finally {
      setSelectionBusy(false)
    }
  }

  async function confirmDeleteSelected() {
    setDeleteSelectedOpen(false)
    await runSelectedAction('delete')
  }

  async function restoreHiddenChats(otherId) {
    if (!currentUser?.id) throw new Error('No authenticated user while restoring chats')
    const states = await loadChatStates(currentUser.id)
    const chatKeys = new Set(chats
      .filter(chat => chat.otherId === otherId)
      .map(chat => chat.key))
    states.forEach(state => {
      if (isChatKeyForUser(state.chat_key, otherId)) chatKeys.add(state.chat_key)
    })
    await updateChatStates(currentUser.id, [...chatKeys], { deleted_at: null })
    await loadChats()
  }

  // Filtering + search
  const filtered = useMemo(() => {
    let list = chats.filter(c => (
      !blockedUserIds.has(c.otherId)
      && !isChatHiddenByState(chatStatesByKey.get(c.key), c.lastActivityAt)
    ))

    if (activeFilter === 'unread') list = list.filter(c => c.unread > 0)
    else if (activeFilter === 'products') list = list.filter(c => ['listing', 'shop'].includes(c.item?.source))
    else if (activeFilter === 'services') list = list.filter(c => c.item?.source === 'service')
    else if (activeFilter === 'looking-for') list = list.filter(c => c.item?.source === 'request')
    else if (activeFilter === 'buying') list = list.filter(c => c.isBuying)
    else if (activeFilter === 'selling') list = list.filter(c => c.isSelling)

    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter(c => {
        const nameMatch = (c.displayName || '').toLowerCase().includes(q)
        const contextMatch = (
          c.service?.name || c.listing?.title || c.shop?.name || c.requestTitle || ''
        ).toLowerCase().includes(q)
        const msgBody = (decodeReply(c.lastMsg?.body || '').body || '').toLowerCase()
        return nameMatch || contextMatch || msgBody.includes(q)
      })
    }
    return list
  }, [chats, activeFilter, search, blockedUserIds, chatStatesByKey])

  const archivedChats = useMemo(() => {
    const chatsByKey = new Map(chats.map(chat => [chat.key, chat]))
    return chatStates.flatMap(state => {
      if (!state.archived_at) return []
      const chat = chatsByKey.get(state.chat_key)
      if (!chat || blockedUserIds.has(chat.otherId)) return []
      if (!isChatHiddenByState({ archived_at: state.archived_at }, chat.lastActivityAt)) return []
      return [{ ...chat, archivedAt: state.archived_at }]
    })
  }, [chatStates, chats, blockedUserIds])

  function renderLastMsg(chat) {
    const msg = chat.lastMsg
    if (!msg) return 'No messages yet'

    const isMine = msg.from_user === currentUser?.id
    const decoded = decodeReply(msg.body || '')
    const prefix = (isMine ? 'You: ' : '') + (decoded.isForwarded ? '↪ ' : '')
    const caption = (decoded.body || '').trim()

    if (msg.media_type === 'offer') {
      const parsed = parseOfferMessage(msg.body)
      return prefix + (parsed.ok ? `Price offer · ${formatOfferAmount(parsed.offer)}` : 'Price offer')
    }

    if (msg.call_type) {
      const call = describeCall(msg, currentUser?.id)
      if (!call) return msg.call_type === 'video' ? 'Video call' : 'Voice call'
      if (call.tone === 'ok') {
        const dur = call.duration
        const durStr = dur >= 60 ? `${Math.floor(dur / 60)}m ${dur % 60}s` : dur ? `${dur}s` : ''
        return call.title + (durStr ? ` · ${durStr}` : '')
      }
      return call.hint ? `${call.title} · ${call.detail}` : call.title
    }

    if (msg.media_type === 'image' || (msg.media_url && msg.media_type === 'image')) {
      return prefix + (caption || 'Photo')
    }
    if (msg.media_type === 'video') return prefix + (caption || 'Video')
    if (msg.media_type === 'audio') return prefix + 'Voice note'
    if (msg.media_url && msg.media_type && msg.media_type !== 'text') {
      return prefix + (caption || 'Attachment')
    }

    let body = caption
    if (!body && decoded.replyToId) body = 'Photo'
    if (!body) body = 'Message'
    body = body.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').trim() || 'Message'
    return prefix + body
  }

  function timeLabel(date) {
    const d = new Date(date)
    const now = new Date()
    const diff = now - d
    if (diff < 60000) return 'now'
    if (diff < 3600000) return Math.floor(diff / 60000) + 'm'
    if (diff < 86400000) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    if (diff < 604800000) return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]
    return d.toLocaleDateString([], { day: 'numeric', month: 'short' })
  }

  function renderChatRow(chat) {
    const src = chat.source || 'direct'
    const chatPath = buildChatPath(chat.otherId, { source: src, contextId: chat.contextId })
    const chatState = { source: src }
    const activityAt = chat.lastActivityAt || chat.lastMsg?.created_at
    const isOnline = !!onlineByUser[chat.otherId] && !chat.shopSeller
    const isSelected = selectedChatKeys.has(chat.key)

    return (
      <div
        key={chat.key}
        className="chat-row"
        style={{ ...S.chatRow, ...(isSelected ? S.chatRowSelected : {}) }}
        onClick={() => {
          if (suppressClickRef.current === chat.key) {
            suppressClickRef.current = null
            return
          }
          if (selectMode) {
            toggleSelectedChat(chat.key)
            return
          }
          navigate(chatPath, { state: chatState })
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (selectMode) return
          cancelLongPress()
          setRowMenuChat(chat)
        }}
        onTouchStart={(e) => startLongPress(e, chat)}
        onTouchMove={moveLongPress}
        onTouchEnd={cancelLongPress}
        onTouchCancel={cancelLongPress}
        onMouseDown={(e) => startLongPress(e, chat)}
        onMouseMove={moveLongPress}
        onMouseUp={cancelLongPress}
        onMouseLeave={cancelLongPress}
      >
        {selectMode && (
          <input
            type="checkbox"
            checked={isSelected}
            aria-label={`Select chat with ${chat.displayName}${chat.item?.title ? ` about ${chat.item.title}` : ''}`}
            style={S.selectCheckbox}
            onClick={event => event.stopPropagation()}
            onChange={() => toggleSelectedChat(chat.key)}
          />
        )}
        <ConversationAvatar chat={chat} />
        <div style={S.chatInfo}>
          <div style={S.chatTop}>
            <span style={S.chatName}>{chat.displayName}</span>
            <span style={S.chatMeta}>
              <span style={S.chatTime}>{timeLabel(activityAt)}</span>
            </span>
          </div>
          {chat.item?.title && (
            <div style={S.itemRow}>
              <div style={S.itemTitle} title={chat.item.title}>{chat.item.title}</div>
              {isOnline && <span style={S.onlineStatus}>Online</span>}
            </div>
          )}
          <div style={S.chatBottom}>
            <div style={S.lastMsg}>
              {renderLastMsg(chat)}
            </div>
            {isOnline && !chat.item?.title && <span style={S.onlineStatus}>Online</span>}
            {chat.unread > 0 && (
              <span style={S.unreadBadge}>{chat.unread > 9 ? '9+' : chat.unread}</span>
            )}
          </div>
        </div>
      </div>
    )
  }

  async function rowBlock(chat) {
    if (!chat?.otherId || rowBusy) return
    setRowBusy(true)
    try {
      const { error } = await supabase.rpc('block_user', {
        p_blocked_id: chat.otherId,
        p_reason: 'Blocked from chat list',
      })
      if (error) throw error
      setBlockedUserIds(previous => new Set([...previous, chat.otherId]))
      setRowMenuChat(null)
      await loadChats()
    } catch (e) {
      notify('Could not block user', e?.message)
    } finally {
      setRowBusy(false)
    }
  }

  async function rowReport(chat, reason) {
    if (!chat?.otherId || rowBusy) return
    setRowBusy(true)
    try {
      const { error } = await supabase.rpc('report_user', {
        p_reported_user_id: chat.otherId,
        p_reason: reason.trim(),
        p_details: 'Reported from chat list',
        p_listing_id: chat.source === 'listing' ? chat.contextId : null,
      })
      if (error) throw error
      notify('Report sent', 'Thank you.')
      setRowMenuChat(null)
    } catch (e) {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        await supabase.from('user_reports').insert({
          reporter_id: user.id,
          reported_user_id: chat.otherId,
          reason: reason.trim(),
          details: 'Reported from chat list',
        })
        notify('Report sent', 'Thank you.')
        setRowMenuChat(null)
      } catch (e2) {
        notify('Could not send report', e?.message)
      }
    } finally {
      setRowBusy(false)
    }
  }

  function rowDelete(chat) {
    if (!chat?.key || !currentUser?.id) return
    closeRowMenu()
    setDeleteChat(chat)
  }

  async function rowArchive(chat) {
    if (!chat?.key || !currentUser?.id || rowBusy) return
    closeRowMenu()
    setRowBusy(true)
    try {
      await saveChatState(currentUser.id, chat.key, {
        archived_at: new Date().toISOString(),
        deleted_at: null,
      })
      await loadChats()
    } catch (error) {
      console.error('[chat-list] could not archive chat:', error)
      notify('Could not archive chat', 'Please try again.')
    } finally {
      setRowBusy(false)
    }
  }

  async function unarchiveChat(chat) {
    if (!chat?.key || !currentUser?.id || unarchivingKey) return
    setUnarchivingKey(chat.key)
    try {
      await updateChatStates(currentUser.id, [chat.key], { archived_at: null })
      await loadChats()
    } catch (error) {
      console.error('[chat-list] could not unarchive chat:', error)
      notify('Could not unarchive chat', 'Please try again.')
    } finally {
      setUnarchivingKey(null)
    }
  }

  async function confirmDelete() {
    const chat = deleteChat
    if (!chat?.key || !currentUser?.id || rowBusy) return
    setRowBusy(true)
    try {
      await saveChatState(currentUser.id, chat.key, {
        archived_at: null,
        deleted_at: new Date().toISOString(),
      })
      setDeleteChat(null)
      await loadChats()
    } catch (error) {
      console.error('[chat-list] could not delete chat:', error)
      notify('Could not delete chat', 'Please try again.')
    } finally {
      setRowBusy(false)
    }
  }

  const emptyText = search.trim()
    ? 'No chats found'
    : activeFilter === 'unread'
      ? 'No unread chats'
      : activeFilter === 'products'
        ? 'No product chats yet'
        : activeFilter === 'services'
          ? 'No service chats yet'
          : activeFilter === 'looking-for'
            ? 'No Looking For chats yet'
      : activeFilter === 'buying'
        ? 'No buying chats'
        : activeFilter === 'selling'
          ? 'No selling chats'
          : 'No chats yet'

  if (activeScreen === 'blocked-users') {
    return (
      <BlockedUsersPanel
        currentUser={currentUser}
        onBack={() => setActiveScreen('list')}
        onUnblocked={restoreHiddenChats}
      />
    )
  }

  if (activeScreen === 'archived-chats') {
    return (
      <ArchivedChatsPanel
        chats={archivedChats}
        loading={loading}
        error={chatLoadError}
        unarchivingKey={unarchivingKey}
        onBack={() => setActiveScreen('list')}
        onRetry={loadChats}
        onUnarchive={unarchiveChat}
      />
    )
  }

  if (activeScreen === 'chat-settings') {
    return (
      <ChatSettingsPanel
        currentUser={currentUser}
        onBack={() => setActiveScreen('list')}
        onOnlineChanged={setShowOnlineForUser}
      />
    )
  }

  return (
    <div className="chat-list-panel" style={S.panel}>
      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }

        .chat-row {
          -webkit-touch-callout: none;
          -webkit-user-select: none;
          user-select: none;
          touch-action: pan-y;
        }
        .chat-list-panel .selection-action:disabled {
          opacity: .42;
          cursor: default;
        }

        .chat-list-panel .soko-pillrow {
          display: flex !important;
          flex-wrap: nowrap !important;
          overflow-x: auto !important;
          min-width: 0 !important;
          width: 100% !important;
          box-sizing: border-box !important;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .chat-list-panel .soko-pillrow::-webkit-scrollbar { display: none; }
        .chat-list-panel .soko-pillrow button {
          flex: 0 0 auto !important;
          white-space: nowrap !important;
        }

        @media (min-width: 900px) {
          .soko-mobile-bottomnav { display: none !important; }
        }
      `}</style>

      {selectMode ? (
        <div style={S.selectionHeader}>
          <button
            type="button"
            style={S.selectionClose}
            aria-label="Exit chat selection"
            title="Exit selection"
            onClick={exitSelectMode}
          >
            <X size={20} strokeWidth={1.75} />
          </button>
          <div style={S.selectionCount} aria-live="polite">
            {selectedChats.length} selected
          </div>
          <div style={S.selectionActions}>
            <button
              type="button"
              className="selection-action"
              style={S.selectionAction}
              aria-label="Mark selected chats as read"
              title="Mark read"
              disabled={!selectedChats.length || selectionBusy}
              onClick={() => runSelectedAction('read')}
            >
              <CheckCheck size={18} strokeWidth={1.75} />
              <span style={S.srOnly}>Mark read</span>
            </button>
            <button
              type="button"
              className="selection-action"
              style={S.selectionAction}
              aria-label="Archive selected chats"
              title="Archive"
              disabled={!selectedChats.length || selectionBusy}
              onClick={() => runSelectedAction('archive')}
            >
              <Archive size={18} strokeWidth={1.75} />
              <span style={S.srOnly}>Archive</span>
            </button>
            <button
              type="button"
              className="selection-action"
              style={{ ...S.selectionAction, ...S.selectionDeleteAction }}
              aria-label="Delete selected chats"
              title="Delete"
              disabled={!selectedChats.length || selectionBusy}
              onClick={() => setDeleteSelectedOpen(true)}
            >
              <Trash2 size={18} strokeWidth={1.75} />
              <span style={S.srOnly}>Delete</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="chat-brand-row" style={S.brandRow}>
          <h1 style={S.title}>Chats</h1>
          <button
            ref={menuButtonRef}
            type="button"
            style={S.menuBtn}
            aria-label="More options"
            aria-haspopup="menu"
            aria-expanded={listMenuOpen}
            onClick={() => setListMenuOpen(open => !open)}
          >
            <MoreVertical size={18} strokeWidth={1.75} />
          </button>
        </div>
      )}

      {listMenuOpen && !selectMode && (
        <ChatListMenu
          anchorRef={menuButtonRef}
          unreadCount={unreadCount}
          busy={markingAllRead}
          onClose={() => setListMenuOpen(false)}
          onMarkAllRead={markAllChatsRead}
          onSelectChats={enterSelectMode}
          onArchivedChats={() => {
            setListMenuOpen(false)
            setActiveScreen('archived-chats')
          }}
          onBlockedUsers={() => {
            setListMenuOpen(false)
            setActiveScreen('blocked-users')
          }}
          onChatSettings={() => {
            setListMenuOpen(false)
            setActiveScreen('chat-settings')
          }}
          onSafetyCentre={() => {
            setListMenuOpen(false)
            navigate('/safety')
          }}
        />
      )}

      <div style={S.searchWrap}>
        <input
          style={S.searchInput}
          placeholder="Search chats"
          value={search}
          onChange={e => setSearch(e.target.value)}
          aria-label="Search chats"
        />
      </div>

      <div
        className="soko-pillrow"
        style={S.pillRow}
        onWheel={event => {
          if (event.currentTarget.scrollWidth <= event.currentTarget.clientWidth) return
          const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY)
            ? event.deltaX
            : event.deltaY
          if (!delta) return
          event.preventDefault()
          event.currentTarget.scrollLeft += delta
        }}
      >
        {PILLS.map(p => (
          <button
            key={p.key}
            type="button"
            style={{
              ...S.pill,
              ...(activeFilter === p.key ? S.pillActive : {}),
            }}
            onClick={event => {
              setActiveFilter(p.key)
              const row = event.currentTarget.parentElement
              if (!row) return
              const rowRect = row.getBoundingClientRect()
              const buttonRect = event.currentTarget.getBoundingClientRect()
              const visibleLeft = rowRect.left + row.clientLeft
              const visibleRight = visibleLeft + row.clientWidth
              if (buttonRect.left < visibleLeft) {
                row.scrollBy({ left: buttonRect.left - visibleLeft, behavior: 'smooth' })
              } else if (buttonRect.right > visibleRight) {
                row.scrollBy({ left: buttonRect.right - visibleRight, behavior: 'smooth' })
              }
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {loading && (
        <div>
          {[1, 2, 3, 4].map(i => (
            <div key={i} style={S.skeletonRow}>
              <div style={S.skeletonAvatar} />
              <div style={{ flex: 1 }}>
                <div style={{ ...S.skeletonLine, width: '55%', marginBottom: '8px' }} />
                <div style={{ ...S.skeletonLine, width: '80%' }} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="chat-list-scroll" style={S.list}>
        {!loading && chatLoadError && (
          <div style={S.empty} role="alert">
            {chatLoadError}
            <button type="button" style={S.retryLoad} onClick={loadChats}>Try again</button>
          </div>
        )}
        {!loading && !chatLoadError && filtered.length === 0 && (
          <div style={S.empty}>{emptyText}</div>
        )}
        {!chatLoadError && filtered.map(chat => renderChatRow(chat))}
      </div>

      {/* Per-row options: Open chat / Report / Block / Delete */}
      {rowMenuChat && createPortal(
        <div
          style={S.rowMenuOverlay}
          onClick={() => !rowBusy && closeRowMenu()}
          role="presentation"
        >
          <div style={S.rowMenuSheet} onClick={e => e.stopPropagation()}>
            <div style={S.rowMenuName}>{rowMenuChat.displayName}</div>
            <button
              type="button"
              style={S.rowMenuItem}
              disabled={rowBusy}
              onClick={() => {
                const chat = rowMenuChat
                closeRowMenu()
                navigate(buildChatPath(chat.otherId, {
                  source: chat.source || 'direct',
                  contextId: chat.contextId,
                }), { state: { source: chat.source || 'direct' } })
              }}
            >
              Open chat
            </button>
            <button
              type="button"
              style={S.rowMenuItem}
              disabled={rowBusy}
              onClick={() => {
                const chat = rowMenuChat
                closeRowMenu()
                setDialog({
                  title: `Report ${chat.displayName}`,
                  text: 'Why are you reporting this user?',
                  pickReason: true,
                  action: 'Send report',
                  run: r => rowReport(chat, r),
                })
              }}
            >
              Report
            </button>
            <button
              type="button"
              style={{ ...S.rowMenuItem, ...S.rowMenuDanger }}
              disabled={rowBusy}
              onClick={() => {
                const chat = rowMenuChat
                closeRowMenu()
                setDialog({
                  title: `Block ${chat.displayName}?`,
                  text: 'This chat will also be removed from your list.',
                  action: 'Block',
                  danger: true,
                  run: () => rowBlock(chat),
                })
              }}
            >
              Block
            </button>
            <button
              type="button"
              style={S.rowMenuItem}
              disabled={rowBusy}
              onClick={() => rowArchive(rowMenuChat)}
            >
              Archive
            </button>
            <button
              type="button"
              style={{ ...S.rowMenuItem, ...S.rowMenuDanger }}
              disabled={rowBusy}
              onClick={() => rowDelete(rowMenuChat)}
            >
              Delete chat
            </button>
            <button
              type="button"
              style={S.rowMenuCancel}
              disabled={rowBusy}
              onClick={closeRowMenu}
            >
              Cancel
            </button>
          </div>
        </div>,
        document.body
      )}

      {deleteChat && (
        <div
          style={S.deleteOverlay}
          onClick={() => setDeleteChat(null)}
          role="presentation"
        >
          <div
            style={S.deleteBox}
            role="dialog"
            aria-modal="true"
            aria-label={`Delete chat with ${deleteChat.displayName}?`}
            onClick={e => e.stopPropagation()}
          >
            <div style={S.deleteTitle}>Delete chat with {deleteChat.displayName}?</div>
            <div style={S.deleteActions}>
              <button
                type="button"
                style={S.deleteCancel}
                onClick={() => setDeleteChat(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                style={S.deleteConfirm}
                disabled={rowBusy}
                onClick={confirmDelete}
              >
                {rowBusy ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteSelectedOpen && (
        <div
          style={S.deleteOverlay}
          onClick={() => !selectionBusy && setDeleteSelectedOpen(false)}
          role="presentation"
        >
          <div
            style={S.deleteBox}
            role="dialog"
            aria-modal="true"
            aria-label={`Delete ${selectedChats.length} selected chats?`}
            onClick={event => event.stopPropagation()}
          >
            <div style={S.deleteTitle}>
              Delete {selectedChats.length} selected chats?
            </div>
            <p style={S.deleteNotice}>
              This only removes these chats from your list. It does not delete
              messages for other participants.
            </p>
            <div style={S.deleteActions}>
              <button
                type="button"
                style={S.deleteCancel}
                disabled={selectionBusy}
                onClick={() => setDeleteSelectedOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                style={S.deleteConfirm}
                disabled={selectionBusy}
                onClick={confirmDeleteSelected}
              >
                {selectionBusy ? 'Deleting…' : 'Delete chats'}
              </button>
            </div>
          </div>
        </div>
      )}

      {dialog && createPortal(
        <ChatDialog dialog={dialog} onClose={() => setDialog(null)} />,
        document.body
      )}
    </div>
  )
}

const S = {
  panel: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    minHeight: 0,
    background: '#fff',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  },

  brandRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 16px 12px',
    flexShrink: 0,
  },
  selectionHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    minHeight: 60,
    padding: '10px 12px',
    marginBottom: 12,
    flexShrink: 0,
    boxSizing: 'border-box',
    borderBottom: '1px solid #edf0ee',
  },
  selectionClose: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 38,
    height: 38,
    flexShrink: 0,
    border: 0,
    borderRadius: 11,
    background: 'transparent',
    color: '#27332b',
    cursor: 'pointer',
  },
  selectionCount: {
    flex: 1,
    minWidth: 0,
    color: '#17211a',
    fontSize: 16,
    fontWeight: 700,
    whiteSpace: 'nowrap',
  },
  selectionActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  selectionAction: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 38,
    height: 38,
    border: 0,
    borderRadius: 11,
    background: 'transparent',
    color: '#17734a',
    cursor: 'pointer',
  },
  selectionDeleteAction: {
    color: '#c83b3b',
  },
  srOnly: {
    position: 'absolute',
    width: 1,
    height: 1,
    padding: 0,
    margin: -1,
    overflow: 'hidden',
    clip: 'rect(0,0,0,0)',
    whiteSpace: 'nowrap',
    border: 0,
  },
  title: {
    margin: 0,
    fontSize: 24,
    fontWeight: 800,
    lineHeight: 1.2,
    letterSpacing: '-0.02em',
    color: '#0f1410',
  },
  menuBtn: {
    background: 'transparent',
    border: 'none',
    width: 32,
    height: 32,
    padding: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },

  searchWrap: {
    display: 'flex',
    alignItems: 'center',
    height: 40,
    boxSizing: 'border-box',
    background: '#f1f5f3',
    borderRadius: 12,
    margin: '0 16px 12px',
    padding: '0 14px',
    flexShrink: 0,
  },
  searchInput: {
    width: '100%',
    height: '100%',
    border: 'none',
    background: 'transparent',
    padding: 0,
    outline: 'none',
    fontSize: 14,
    color: '#0f1410',
    fontFamily: 'inherit',
  },

  pillRow: {
    display: 'flex',
    flexWrap: 'nowrap',
    alignItems: 'center',
    gap: 8,
    padding: '0 16px 12px',
    overflowX: 'auto',
    minWidth: 0,
    width: '100%',
    boxSizing: 'border-box',
    WebkitOverflowScrolling: 'touch',
    scrollbarWidth: 'none',
    msOverflowStyle: 'none',
    flexShrink: 0,
  },
  pill: {
    height: 30,
    padding: '0 14px',
    borderRadius: 999,
    border: '1px solid #e2e9e4',
    background: '#fff',
    color: '#27332b',
    fontSize: 13,
    fontWeight: 700,
    lineHeight: 1,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    display: 'inline-flex',
    flex: '0 0 auto',
    alignItems: 'center',
    justifyContent: 'center',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
  },
  pillActive: {
    background: '#0f9d58',
    color: '#fff',
    borderColor: '#0f9d58',
  },

  list: {
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    overflowX: 'hidden',
    touchAction: 'pan-y',
  },

  chatRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    height: 76,
    boxSizing: 'border-box',
    padding: '0 16px',
    margin: 0,
    border: 'none',
    borderBottom: 'none',
    borderRadius: 0,
    background: '#fff',
    cursor: 'pointer',
  },
  chatRowSelected: {
    background: '#f1f8f3',
  },
  selectCheckbox: {
    width: 18,
    height: 18,
    flexShrink: 0,
    margin: 0,
    accentColor: '#16834b',
    cursor: 'pointer',
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: '50%',
    background: '#0f9d58',
    boxShadow: 'none',
    border: 'none',
  },
  contextAvatar: {
    position: 'relative',
    width: 50,
    height: 50,
    flexShrink: 0,
    overflow: 'visible',
  },
  contextItemImage: {
    display: 'block',
    width: 50,
    height: 50,
    objectFit: 'cover',
    borderRadius: 12,
  },
  contextItemPlaceholder: {
    display: 'flex',
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    border: '1px solid #dce8df',
    borderRadius: 12,
    background: '#f0f6f1',
    color: '#1a7a4a',
    boxSizing: 'border-box',
  },
  personAvatarBadge: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 26,
    height: 26,
    padding: 2,
    borderRadius: '50%',
    background: '#fff',
    boxShadow: '0 1px 4px rgba(0,0,0,.16)',
    boxSizing: 'border-box',
  },
  personAvatar: {
    width: 22,
    height: 22,
    boxShadow: 'none',
  },
  chatInfo: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: 4,
  },
  chatTop: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  chatMeta: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    flexShrink: 0,
    lineHeight: 1,
    position: 'relative',
  },
  chatName: {
    fontSize: 14,
    fontWeight: 700,
    color: '#0f1410',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    minWidth: 0,
  },
  itemTitle: {
    minWidth: 0,
    overflow: 'hidden',
    color: '#68766d',
    fontSize: 11,
    fontWeight: 600,
    lineHeight: '14px',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  chatTime: {
    fontSize: 11,
    color: '#8a958d',
  },
  itemRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  onlineStatus: {
    flexShrink: 0,
    marginLeft: 'auto',
    color: '#16a34a',
    fontSize: 12,
    fontWeight: 500,
    lineHeight: '14px',
  },
  chatBottom: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  lastMsg: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    color: '#7a857e',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  unreadBadge: {
    flexShrink: 0,
    background: '#0f9d58',
    color: '#fff',
    borderRadius: 999,
    minWidth: 19,
    height: 19,
    padding: '0 6px',
    boxSizing: 'border-box',
    fontSize: 10,
    fontWeight: 800,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },

  skeletonRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    height: 76,
    padding: '0 16px',
    background: '#fff',
  },
  skeletonAvatar: {
    width: 50,
    height: 50,
    borderRadius: '50%',
    background: 'linear-gradient(90deg,#e8f0eb 25%,#f4f8f5 50%,#e8f0eb 75%)',
    flexShrink: 0,
    animation: 'pulse 1.5s infinite',
  },
  skeletonLine: {
    height: 11,
    borderRadius: 6,
    background: 'linear-gradient(90deg,#e8f0eb 25%,#f4f8f5 50%,#e8f0eb 75%)',
    animation: 'pulse 1.5s infinite',
  },

  empty: {
    padding: '48px 16px',
    textAlign: 'center',
    fontSize: 14,
    color: '#8a958d',
  },
  retryLoad: {
    display: 'block',
    margin: '12px auto 0',
    padding: '8px 12px',
    border: '1px solid #dce5df',
    borderRadius: 10,
    background: '#fff',
    color: '#176b43',
    fontSize: 13,
    fontWeight: 650,
    cursor: 'pointer',
  },

  rowMenuOverlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(8,12,10,0.45)',
    zIndex: 1400,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rowMenuSheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85dvh',
    overflowY: 'auto',
    boxSizing: 'border-box',
    background: '#fff',
    borderRadius: '24px 24px 0 0',
    padding: '20px 16px calc(16px + env(safe-area-inset-bottom, 0px))',
    boxShadow: '0 -8px 40px rgba(0,0,0,0.18)',
  },
  rowMenuName: {
    fontSize: 16,
    fontWeight: 800,
    color: '#0f1410',
    marginBottom: 12,
  },
  rowMenuItem: {
    width: '100%',
    display: 'block',
    textAlign: 'left',
    border: 'none',
    background: '#fff',
    borderRadius: 12,
    padding: '13px 12px',
    fontSize: 14,
    fontWeight: 600,
    color: '#0f1410',
    cursor: 'pointer',
    marginBottom: 2,
    fontFamily: 'inherit',
  },
  rowMenuDanger: {
    color: '#dc2626',
  },
  rowMenuCancel: {
    width: '100%',
    height: 44,
    border: 'none',
    background: '#f1f5f3',
    borderRadius: 12,
    padding: '0 14px',
    fontSize: 14,
    fontWeight: 700,
    color: '#27332b',
    cursor: 'pointer',
    marginTop: 8,
    fontFamily: 'inherit',
  },

  deleteOverlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 1000,
    background: 'rgba(8,12,10,0.45)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    boxSizing: 'border-box',
  },
  deleteBox: {
    width: '100%',
    maxWidth: 340,
    boxSizing: 'border-box',
    background: '#fff',
    borderRadius: 20,
    padding: '22px 20px 18px',
    textAlign: 'center',
    boxShadow: '0 12px 40px rgba(0,0,0,0.2)',
  },
  deleteTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: '#0f1410',
    marginBottom: 18,
  },
  deleteNotice: {
    margin: '-8px 0 18px',
    color: '#66736b',
    fontSize: 13,
    lineHeight: 1.5,
  },
  deleteActions: {
    display: 'flex',
    gap: 10,
  },
  deleteCancel: {
    flex: 1,
    height: 44,
    border: 'none',
    borderRadius: 12,
    background: '#f1f5f3',
    color: '#27332b',
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  deleteConfirm: {
    flex: 1,
    height: 44,
    border: 'none',
    borderRadius: 12,
    background: '#dc2626',
    color: '#fff',
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
}
