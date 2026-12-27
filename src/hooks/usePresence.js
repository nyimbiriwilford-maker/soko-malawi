import { useEffect } from 'react'
import { supabase } from '../lib/supabase'

const GLOBAL_CHANNEL = 'app_presence_global'
const ONLINE_WINDOW_MS = 120_000
const HEARTBEAT_MS = 30_000
// Don't flip offline on a single leave/sync — re-track (typing) causes brief leave/join
const OFFLINE_GRACE_MS = 3_000
// After a typing/recording broadcast, keep them online at least this long
const ACTIVITY_STICKY_MS = 6_000

export let globalChannel = null
let refCount = 0
let myPresenceUserId = null
let showOnlineEnabled = false
let preferenceRevision = 0

// otherUserId → Set of callback entries
const listeners = new Map()
// Grace timers for offline (avoid flicker when anyone re-tracks)
const offlineGraceTimers = new Map()
const confirmedLeaves = new Set()
// userId → timestamp until which we refuse to mark them offline
const stickyOnlineUntil = new Map()

let iAmTyping = false
let iAmRecording = false
let activityTarget = { peerId: null, contextId: null, source: null }
// Last presence payload signature we tracked (skip redundant track() to avoid leave/join)
let lastTrackSig = ''

function presenceMeta(state, uid) {
  const list = state?.[uid] || []
  if (!list.length) return null
  // One user key can hold multiple connections; an away tab must not hide an active one.
  const online = list.filter(p => p && !p.away)
  const candidates = online.length ? online : list
  // Prefer the newest payload that is actively typing/recording
  const active = [...candidates].reverse().find(p => p?.typing === true || p?.recording === true)
  if (active) return active
  return candidates[candidates.length - 1] || candidates[0]
}

function forEachListener(uid, fn) {
  const set = listeners.get(uid)
  if (!set) return
  set.forEach((cb) => {
    try { fn(cb) } catch { /* ignore */ }
  })
}

function clearOfflineGrace(uid) {
  const t = offlineGraceTimers.get(uid)
  if (t) {
    clearTimeout(t)
    offlineGraceTimers.delete(uid)
  }
}

function markStickyOnline(uid, ms = ACTIVITY_STICKY_MS) {
  if (!uid) return
  const until = Date.now() + ms
  const prev = stickyOnlineUntil.get(uid) || 0
  if (until > prev) stickyOnlineUntil.set(uid, until)
}

function isStickyOnline(uid) {
  const until = stickyOnlineUntil.get(uid)
  if (!until) return false
  if (Date.now() < until) return true
  stickyOnlineUntil.delete(uid)
  return false
}

function stillPresent(uid) {
  if (!globalChannel || !uid) return false
  try {
    const p = presenceMeta(globalChannel.presenceState() || {}, uid)
    return !!(p && !p.away)
  } catch {
    return false
  }
}

function scheduleOffline(uid, leftAt) {
  if (isStickyOnline(uid)) return
  if (stillPresent(uid)) {
    clearOfflineGrace(uid)
    return
  }
  // Keep the running timer, so new syncs cannot postpone offline
  if (offlineGraceTimers.has(uid)) return

  const timer = setTimeout(async () => {
    offlineGraceTimers.delete(uid)
    if (isStickyOnline(uid) || stillPresent(uid)) return

    let profile = null
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('show_online,last_seen')
        .eq('id', uid)
        .maybeSingle()
      if (error) throw error
      profile = data
    } catch (error) {
      console.error('[presence] could not verify online visibility:', error)
    }

    if (isStickyOnline(uid) || stillPresent(uid)) return
    confirmedLeaves.delete(uid)
    const canShowOnline = profile?.show_online === true
    const lastSeen = canShowOnline
      ? (profile.last_seen ? new Date(profile.last_seen) : leftAt || null)
      : null
    forEachListener(uid, (cb) => {
      cb.onOnline?.(false, lastSeen || undefined)
      cb.onTyping?.(false, null)
      cb.onRecording?.(false, null)
      cb.onLastSeen?.(lastSeen)
    })
  }, OFFLINE_GRACE_MS)
  offlineGraceTimers.set(uid, timer)
}

function notifyListeners(state) {
  listeners.forEach((set, uid) => {
    const p = presenceMeta(state, uid)
    if (p && !p.away) {
      const onlineAt = p.online_at ? new Date(p.online_at) : new Date()
      clearOfflineGrace(uid)
      set.forEach((cb) => {
        try { cb.onOnline?.(true, onlineAt) } catch { /* ignore */ }
        try { cb.onLastSeen?.(onlineAt) } catch { /* ignore */ }
      })
    } else if (p && p.away) {
      // Connected but tab hidden — not fully offline; clear typing only
      const onlineAt = p.online_at ? new Date(p.online_at) : new Date()
      if (isStickyOnline(uid)) {
        // Recent activity wins over away flag
        set.forEach((cb) => {
          try { cb.onOnline?.(true, onlineAt) } catch { /* ignore */ }
        })
        return
      }
      clearOfflineGrace(uid)
      set.forEach((cb) => {
        try { cb.onOnline?.(false, onlineAt) } catch { /* ignore */ }
        try { cb.onTyping?.(false, null) } catch { /* ignore */ }
        try { cb.onLastSeen?.(onlineAt) } catch { /* ignore */ }
      })
    } else {
      // Missing from snapshot — grace (re-track causes temporary gaps)
      scheduleOffline(uid, null)
    }
  })
}

let trackTimes = []
let trackTimer = null

function trackMe() {
  const uid = myPresenceUserId
  if (!showOnlineEnabled || !globalChannel || !uid) return
  const away = !!document.hidden && !iAmRecording
  if (String(away) === lastTrackSig) return
  const now = Date.now()
  trackTimes = trackTimes.filter(t => now - t < 31_000)
  clearTimeout(trackTimer)
  if (trackTimes.length >= 4) {
    trackTimer = setTimeout(trackMe, trackTimes[0] + 31_000 - now)
    return
  }
  trackTimes.push(now)
  lastTrackSig = String(away)
  try {
    globalChannel.track({ user_id: uid, away, online_at: new Date().toISOString() })
  } catch { /* ignore */ }
}

function broadcastActivity(event, active) {
  const uid = myPresenceUserId
  if (!showOnlineEnabled || !globalChannel || !uid) return
  const flag = event === 'typing' ? 'typing' : 'recording'
  try {
    const _bcast = globalChannel.send({
      type: 'broadcast',
      event,
      payload: {
        user_id: uid,
        [flag]: !!active,
        peer_id: active ? activityTarget.peerId : null,
        context_id: active ? (activityTarget.contextId || null) : null,
        source: active ? (activityTarget.source || null) : null,
      },
    })
    if (_bcast && typeof _bcast.catch === 'function') _bcast.catch(() => {})
  } catch { /* ignore */ }
}

async function touchLastSeen(userId) {
  if (!userId || !showOnlineEnabled) return
  try {
    const { error } = await supabase
      .from('profiles')
      .update({ last_seen: new Date().toISOString() })
      .eq('id', userId)
      .eq('show_online', true)
    if (error) throw error
  } catch (error) {
    console.error('[presence] could not update last seen:', error)
  }
}

function buildChannel(userId) {
  myPresenceUserId = userId
  lastTrackSig = ''
  const ch = supabase.channel(GLOBAL_CHANNEL, {
    config: {
      presence: { key: userId },
      broadcast: { self: false },
    },
  })

  ch.on('presence', { event: 'sync' }, () => {
    notifyListeners(ch.presenceState())
  })

  ch.on('presence', { event: 'join' }, ({ key }) => {
    // Someone (re)joined — cancel offline grace and refresh
    if (key) {
      confirmedLeaves.delete(key)
      clearOfflineGrace(key)
    }
    notifyListeners(ch.presenceState())
  })

  ch.on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
    const leftAt = leftPresences?.[0]?.online_at
      ? new Date(leftPresences[0].online_at)
      : new Date()
    // IMPORTANT: re-track (typing heartbeat) fires leave then join.
    // Never hard-offline here — grace + still-present check.
    // If they already re-joined, presenceState still has them.
    if (stillPresent(key) || isStickyOnline(key)) {
      confirmedLeaves.delete(key)
      clearOfflineGrace(key)
      return
    }
    confirmedLeaves.add(key)
    scheduleOffline(key, leftAt)
  })

  ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
    if (!payload?.user_id || payload.user_id === myPresenceUserId) return
    const meta = {
      peerId: payload.peer_id || null,
      contextId: payload.context_id != null && payload.context_id !== ''
        ? String(payload.context_id)
        : null,
      source: payload.source || null,
    }
    // Typing always implies the sender is online
    clearOfflineGrace(payload.user_id)
    if (payload.typing) markStickyOnline(payload.user_id)
    forEachListener(payload.user_id, (cb) => {
      cb.onOnline?.(true, new Date())
      cb.onTyping?.(!!payload.typing, meta)
      if (payload.typing) cb.onRecording?.(false, null)
    })
  })

  ch.on('broadcast', { event: 'recording' }, ({ payload }) => {
    if (!payload?.user_id || payload.user_id === myPresenceUserId) return
    const meta = {
      peerId: payload.peer_id || null,
      contextId: payload.context_id != null && payload.context_id !== ''
        ? String(payload.context_id)
        : null,
      source: payload.source || null,
    }
    clearOfflineGrace(payload.user_id)
    if (payload.recording) markStickyOnline(payload.user_id)
    forEachListener(payload.user_id, (cb) => {
      cb.onOnline?.(true, new Date())
      cb.onRecording?.(!!payload.recording, meta)
      if (payload.recording) cb.onTyping?.(false, null)
    })
  })

  ch.subscribe(async (status) => {
    if ((status === 'CLOSED' || status === 'CHANNEL_ERROR') && ch === globalChannel) {
      setTimeout(() => {
        if (ch !== globalChannel || ch.state === 'joined') return
        globalChannel = null
        supabase.removeChannel(ch).finally(() => {
          if (refCount > 0 && !globalChannel) globalChannel = buildChannel(userId)
        })
      }, 10_000)
    }
    if (status === 'SUBSCRIBED') {
      if (!showOnlineEnabled || ch !== globalChannel) return
      iAmTyping = false
      iAmRecording = false
      activityTarget = { peerId: null, contextId: null, source: null }
      lastTrackSig = ''
      trackMe()
      await touchLastSeen(userId)
      notifyListeners(ch.presenceState())
    }
  })

  return ch
}

function setActivityTarget(target = {}) {
  const ctx = target.contextId
  activityTarget = {
    peerId: target.peerId || target.toUserId || null,
    contextId: ctx != null && ctx !== '' && ctx !== 'undefined' ? String(ctx) : null,
    source: target.source || null,
  }
}

/**
 * Typing is delivered primarily via broadcast (instant, no leave/join).
 * Presence track only updates when typing state flips on/off so peers
 * don't see the typer as offline on every keystroke.
 */
export function setTypingIndicator(isTyping, target) {
  if (!showOnlineEnabled) {
    iAmTyping = false
    activityTarget = { peerId: null, contextId: null, source: null }
    return
  }
  const wasTyping = iAmTyping
  const prevTarget = { ...activityTarget }

  if (isTyping) {
    iAmRecording = false
    if (target) setActivityTarget(target)
  }
  iAmTyping = !!isTyping
  if (!isTyping && !iAmRecording) {
    activityTarget = { peerId: null, contextId: null, source: null }
  }

  // Always broadcast — peer uses this for the typing dots
  broadcastActivity('typing', iAmTyping)
  if (isTyping && iAmRecording === false && wasTyping === false) {
    broadcastActivity('recording', false)
  }

  const targetChanged = isTyping && (
    prevTarget.peerId !== activityTarget.peerId
    || prevTarget.contextId !== activityTarget.contextId
    || prevTarget.source !== activityTarget.source
  )
  // Re-track only on edge (start/stop) or peer scope change — avoids offline flicker
  if (wasTyping !== iAmTyping || targetChanged || !isTyping) {
    trackMe()
  }
}

export function setRecordingIndicator(isRecording, target) {
  if (!showOnlineEnabled) {
    iAmRecording = false
    activityTarget = { peerId: null, contextId: null, source: null }
    return
  }
  const wasRecording = iAmRecording
  const prevTarget = { ...activityTarget }

  if (isRecording) {
    iAmTyping = false
    if (target) setActivityTarget(target)
  }
  iAmRecording = !!isRecording
  if (!isRecording && !iAmTyping) {
    activityTarget = { peerId: null, contextId: null, source: null }
  }

  broadcastActivity('recording', iAmRecording)
  if (isRecording) broadcastActivity('typing', false)

  const targetChanged = isRecording && (
    prevTarget.peerId !== activityTarget.peerId
    || prevTarget.contextId !== activityTarget.contextId
    || prevTarget.source !== activityTarget.source
  )
  if (wasRecording !== iAmRecording || targetChanged || !isRecording) {
    trackMe()
  }
}

export async function setShowOnlineForUser(userId, enabled) {
  if (!userId || typeof enabled !== 'boolean') {
    throw new Error('Cannot change online visibility without a user and boolean value')
  }
  if (myPresenceUserId && myPresenceUserId !== userId) {
    throw new Error('Cannot change online visibility for a different active user')
  }

  preferenceRevision++
  myPresenceUserId = userId
  showOnlineEnabled = enabled
  if (enabled) {
    if (refCount > 0 && !globalChannel) globalChannel = buildChannel(userId)
    else if (globalChannel) {
      trackMe()
      touchLastSeen(userId)
    }
    return
  }

  iAmTyping = false
  iAmRecording = false
  activityTarget = { peerId: null, contextId: null, source: null }
  lastTrackSig = ''
  clearTimeout(trackTimer)
  const closing = globalChannel
  globalChannel = null
  if (closing) await supabase.removeChannel(closing)
}

/**
 * Match activity to a chat row / open thread.
 * Requires peerId === me when peerId is set.
 * Context must match when either side has a context id.
 */
export function activityTargetsChat(meta, { myId, otherId, contextId, source }) {
  if (!meta) return false

  // Addressed to me?
  if (meta.peerId) {
    if (!myId || String(meta.peerId) !== String(myId)) return false
  } else {
    // Unscoped activity — do not show on chat list rows
    return false
  }

  const metaCtx = meta.contextId != null && meta.contextId !== '' ? String(meta.contextId) : null
  const rowCtx = contextId != null && contextId !== '' && contextId !== 'undefined'
    ? String(contextId)
    : null

  // Both direct (no context) → match
  if (!metaCtx && !rowCtx) return true

  // One has context and the other doesn't → different chats
  if (!!metaCtx !== !!rowCtx) return false

  return metaCtx === rowCtx
}

export function useGlobalPresence(userId) {
  useEffect(() => {
    if (!userId) return

    let cancelled = false
    const currentPreferenceRevision = preferenceRevision
    refCount++
    if (myPresenceUserId !== userId) showOnlineEnabled = false
    myPresenceUserId = userId

    const checker = setInterval(() => {
      if (showOnlineEnabled && globalChannel) notifyListeners(globalChannel.presenceState())
    }, 3_000)

    const heartbeat = setInterval(() => {
      if (showOnlineEnabled && !document.hidden) touchLastSeen(userId)
    }, HEARTBEAT_MS)

    function onVisibility() {
      if (!showOnlineEnabled) return
      if (document.hidden) {
        if (!iAmRecording) {
          iAmTyping = false
          broadcastActivity('typing', false)
          if (!iAmRecording) {
            activityTarget = { peerId: null, contextId: null, source: null }
          }
        }
        lastTrackSig = ''
        trackMe()
        touchLastSeen(userId)
      } else {
        lastTrackSig = ''
        trackMe()
        touchLastSeen(userId)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    function onUnload() {
      if (!showOnlineEnabled) return
      try {
        iAmTyping = false
        iAmRecording = false
        const body = JSON.stringify({
          id: userId,
          last_seen: new Date().toISOString(),
        })
        navigator.sendBeacon?.(
          `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/profiles?id=eq.${userId}&show_online=eq.true`,
          new Blob([body], { type: 'application/json' }),
        )
      } catch { /* ignore */ }
    }
    window.addEventListener('pagehide', onUnload)

    async function loadOnlinePreference() {
      const { data, error } = await supabase
        .from('profiles')
        .select('show_online')
        .eq('id', userId)
        .maybeSingle()
      if (cancelled || currentPreferenceRevision !== preferenceRevision) return
      if (error) {
        console.error('[presence] could not load online visibility; presence disabled:', error)
        return
      }
      if (typeof data?.show_online !== 'boolean') {
        console.error('[presence] online visibility is unavailable; presence disabled')
        return
      }
      if (!data.show_online) {
        const { error: clearError } = await supabase
          .from('profiles')
          .update({ last_seen: null })
          .eq('id', userId)
          .eq('show_online', false)
        if (clearError) {
          console.error('[presence] could not clear hidden last seen:', clearError)
        }
        return
      }

      showOnlineEnabled = true
      if (!globalChannel) {
        globalChannel = buildChannel(userId)
      } else {
        trackMe()
        touchLastSeen(userId)
      }
    }

    loadOnlinePreference().catch(error => {
      console.error('[presence] could not initialize presence:', error)
    })

    return () => {
      cancelled = true
      clearInterval(heartbeat)
      clearInterval(checker)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onUnload)
      if (showOnlineEnabled) touchLastSeen(userId)
      refCount--
      if (refCount <= 0) {
        if (showOnlineEnabled) {
          broadcastActivity('typing', false)
          broadcastActivity('recording', false)
        }
        offlineGraceTimers.forEach(t => clearTimeout(t))
        offlineGraceTimers.clear()
        confirmedLeaves.clear()
        stickyOnlineUntil.clear()
        clearTimeout(trackTimer)
        const closing = globalChannel
        globalChannel = null
        if (closing) supabase.removeChannel(closing)
        myPresenceUserId = null
        showOnlineEnabled = false
        iAmTyping = false
        iAmRecording = false
        activityTarget = { peerId: null, contextId: null, source: null }
        lastTrackSig = ''
        refCount = 0
      }
    }
  }, [userId])
}

export function watchUserOnline(otherUserId, onOnline, onTyping, onRecording, onLastSeen) {
  if (!otherUserId) return () => {}

  let canShowOnline = null
  let visibilityRequest = null
  const entry = {
    onOnline: (online, onlineAt) => {
      if (online && canShowOnline !== true) loadVisibility()
      onOnline?.(canShowOnline === true && online, canShowOnline === true ? onlineAt : null)
    },
    onTyping: (typing, meta) => {
      if (typing && canShowOnline !== true) loadVisibility()
      onTyping?.(canShowOnline === true && typing, canShowOnline === true ? meta : null)
    },
    onRecording: (recording, meta) => {
      if (recording && canShowOnline !== true) loadVisibility()
      onRecording?.(canShowOnline === true && recording, canShowOnline === true ? meta : null)
    },
    onLastSeen: date => onLastSeen?.(canShowOnline === true ? date : null),
  }
  let set = listeners.get(otherUserId)
  if (!set) {
    set = new Set()
    listeners.set(otherUserId, set)
  }
  set.add(entry)

  function loadVisibility() {
    if (visibilityRequest) return visibilityRequest
    visibilityRequest = supabase
      .from('profiles')
      .select('last_seen,show_online')
      .eq('id', otherUserId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) throw error
        canShowOnline = data?.show_online === true
        if (!canShowOnline) {
          entry.onOnline(false, null)
          entry.onTyping(false, null)
          entry.onRecording(false, null)
          entry.onLastSeen(null)
          return
        }

        const state = globalChannel?.presenceState() || {}
        const presence = presenceMeta(state, otherUserId)
        const onlineAt = presence?.online_at ? new Date(presence.online_at) : null
        entry.onOnline(!!(presence && !presence.away), onlineAt)
        if (onlineAt) {
          entry.onLastSeen(onlineAt)
        } else if (data?.last_seen) {
          entry.onLastSeen(new Date(data.last_seen))
        }
      })
      .catch(error => {
        console.error('[presence] could not load user online visibility:', error)
        canShowOnline = false
        entry.onOnline(false, null)
        entry.onTyping(false, null)
        entry.onRecording(false, null)
        entry.onLastSeen(null)
      })
      .finally(() => { visibilityRequest = null })
    return visibilityRequest
  }

  loadVisibility()

  return () => {
    const s = listeners.get(otherUserId)
    if (!s) return
    s.delete(entry)
    if (s.size === 0) {
      listeners.delete(otherUserId)
      clearOfflineGrace(otherUserId)
      confirmedLeaves.delete(otherUserId)
      stickyOnlineUntil.delete(otherUserId)
    }
  }
}

export function formatLastSeen(date) {
  if (!date) return 'last seen recently'
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return 'last seen recently'
  const diff = Date.now() - d.getTime()
  if (diff < 0) return 'last seen just now'
  if (diff < 20_000) return 'last seen just now'
  if (diff < 60_000) return 'last seen a few seconds ago'
  if (diff < 3600_000) {
    const m = Math.floor(diff / 60_000)
    return m === 1 ? 'last seen 1 minute ago' : `last seen ${m} minutes ago`
  }
  if (diff < 86400_000) {
    const h = Math.floor(diff / 3600_000)
    return h === 1 ? 'last seen 1 hour ago' : `last seen ${h} hours ago`
  }
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate()
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (sameDay(d, yesterday)) return `last seen yesterday at ${time}`
  if (diff < 7 * 86400_000) {
    const day = d.toLocaleDateString([], { weekday: 'long' })
    return `last seen ${day} at ${time}`
  }
  const dateStr = d.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: diff > 365 * 86400_000 ? 'numeric' : undefined,
  })
  return `last seen ${dateStr} at ${time}`
}
