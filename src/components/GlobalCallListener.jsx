import { shopPicture } from '../utils/shopIdentity'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useCall } from '../context/CallContext'
import { limitVideo, VIDEO_CONSTRAINTS, ensureIceServers, setOutgoingVideo } from '../lib/webrtc'
import { chatPathFromCallIds } from '../utils/callNotifications'
import { isBlockedBetween } from '../lib/userBlocks'
import {
  InCallStage,
  IncomingCallPopup,
  VideoRequestPrompt,
  InCallControls,
} from './call/CallUI'
import { playEnded } from '../lib/callSounds'

function stopRingtone() {
  if (window._ringtoneAudio) {
    window._ringtoneAudio.pause()
    window._ringtoneAudio.currentTime = 0
    window._ringtoneAudio = null
  }
}

export default function GlobalCallListener() {
  const [incoming, setIncoming] = useState(null)
  const navigate = useNavigate()
  const location = useLocation()
  const {
    registerCallListener,
    dismissIncoming,
    setActiveCall,
    publishActiveCall,
    clearActiveCall,
    callUiMode,
    setCallUiMode,
    minimizeCall,
    expandCall,
    stopRing,
    playRing,
    subscribeToIceCandidatesEarly,
    sendSignal,
    sendIceCandidate,
    subscribeToIceCandidates,
    stopIceSubscription,
    cleanupIceCandidates,
    closeOutboundChannel,
    drainEarlyCandidates,
    claimCallStack,
    releaseCallStack,
    registerMediaControls,
    remoteMediaStreamRef,
    localMediaStreamRef,
    incomingActionsRef,
    setIncomingCall,
  } = useCall()

  const myUserIdRef   = useRef(null)
  const swPendingRef    = useRef(null)
  const callerNameRef   = useRef('')
  const pcRef         = useRef(null)
  const localStreamRef= useRef(null)
  const callIdRef     = useRef(null)
  const callerIdRef   = useRef(null)
  const offerRef      = useRef(null)
  const pendingICE    = useRef([])
  const timerRef      = useRef(null)
  const durationRef   = useRef(0)
  const localVideoRef = useRef(null)
  const remoteVideoRef    = useRef(null)
  const remoteStreamRef   = useRef(null)
  const incomingRef       = useRef(null)
  const callStateRef      = useRef('idle')
  /** User tapped Answer before the SDP offer arrived (push-only). */
  const answerWhenReadyRef = useRef(false)
  /** User committed to answer — from tap until the call is in-call or fully torn down. */
  const answerCommittedRef = useRef(false)
  const answeringRef = useRef(false)
  const offerRecoveryTimerRef = useRef(null)
  const offerGiveUpTimerRef = useRef(null)
  const callErrorTimerRef = useRef(null)
  const switchingRef = useRef(false)
  const askingVideoRef = useRef(false)
  const videoAskTimerRef = useRef(null)
  const videoRepliesRef = useRef(new Map())
  const [videoRequest, setVideoRequest] = useState(null)
  const switchTimeoutRef = useRef(null)
  const isVideoRef = useRef(false)
  const [callState, setCallState] = useState('idle') // 'ringing' | 'in-call' | 'connecting'
  const [duration, setDuration]   = useState(0)
  const [isMuted, setIsMuted]     = useState(false)
  const [isVideo, setIsVideo]         = useState(false)
  const [isCamOff, setIsCamOff]       = useState(false)
  const [remoteStream, setRemoteStream] = useState(null)
  const [connecting, setConnecting] = useState(false)
  const [callError, setCallError] = useState(null)
  const [switching, setSwitching] = useState(false)
  const [notice, setNotice] = useState(null)

  async function ignoreBlockedCaller(callerId, source) {
    if (!callerId) {
      console.error(`[GlobalCallListener] missing caller id in ${source}`)
      return true
    }

    let myUserId = myUserIdRef.current
    if (!myUserId) {
      try {
        const { data: { user }, error } = await supabase.auth.getUser()
        if (error) throw error
        myUserId = user?.id || null
        myUserIdRef.current = myUserId
      } catch (error) {
        console.error(`[GlobalCallListener] could not identify receiver in ${source}:`, error)
        return true
      }
    }
    if (!myUserId) return true

    try {
      return await isBlockedBetween(myUserId, callerId)
    } catch (error) {
      console.error(`[GlobalCallListener] could not check caller block in ${source}:`, error)
      return true
    }
  }

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) myUserIdRef.current = user.id
    })
  }, [])

  // A cancel can overtake its own ring or push, so remember which calls are over
  const cancelledCallsRef = useRef(new Set())

  /** Silence and clear a call that has not been answered. */
  function stopRinging() {
    clearTimeout(offerRecoveryTimerRef.current)
    clearTimeout(offerGiveUpTimerRef.current)
    stopRing()
    stopRingtone()
    dismissIncoming()
    swPendingRef.current = null
    answerWhenReadyRef.current = false
    answerCommittedRef.current = false
    answeringRef.current = false
    setConnecting(false)
    incomingRef.current = null
    setIncoming(null)
    callIdRef.current = null
    callerIdRef.current = null
    callStateRef.current = 'idle'
    sessionStorage.removeItem('__globalCallActive')
    sessionStorage.removeItem('__pendingCall')
    sessionStorage.removeItem('__pendingCallId')
    releaseCallStack?.('global')
  }

  // Backstop for a lost cancel: stop when the caller has removed the offer, or after 40s
  useEffect(() => {
    let watched = null
    const timer = setInterval(async () => {
      const pending = () => (
        callStateRef.current === 'idle' && !answerCommittedRef.current
          ? incomingRef.current || swPendingRef.current
          : null
      )
      const call = pending()
      if (!call?.callId) {
        watched = null
        return
      }
      if (watched?.id !== call.callId) watched = { id: call.callId, since: Date.now() }
      let over = Date.now() - watched.since > 40000
      if (!over) {
        const { data, error } = await supabase
          .from('call_offers')
          .select('call_id')
          .eq('call_id', call.callId)
          .maybeSingle()
        over = !error && !data
      }
      if (over && pending()?.callId === call.callId) {
        cancelledCallsRef.current.add(String(call.callId))
        stopRinging()
      }
    }, 2000)
    return () => clearInterval(timer)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Listen for push notification incoming call (when app is open)
  useEffect(() => {
    async function handleSwIncoming(e) {
      const { callId, fromUser, chatId, callType, callerName } = e.detail

      if (await ignoreBlockedCaller(fromUser, 'service worker push')) {
        stopRingtone()
        return
      }

      if (cancelledCallsRef.current.has(String(callId))) {
        stopRingtone()
        return
      }

      // Already connected, or the user has committed to answering this call —
      // never re-ring or re-surface the incoming UI for a duplicate SW event.
      if (callStateRef.current === 'in-call') return
      if (answerCommittedRef.current) return
      // First success wins: a duplicate push for a callId that is already being
      // readied (buffered) or already surfaced must not arm a second recovery /
      // play a second ringtone.
      const swKey = String(callId)
      if (String(swPendingRef.current?.callId) === swKey) return
      if (String(incomingRef.current?.callId) === swKey) return

      // Start buffering ICE early
      if (myUserIdRef.current) {
        subscribeToIceCandidatesEarly(callId, myUserIdRef.current)
      }

      // Don't show UI yet — store SW metadata and wait for the
      // realtime 'ring' signal which carries the actual offer.
      // The ring handler will merge chatId from here if needed.
      swPendingRef.current = { callId, fromUser, chatId, callType, callerName }
      // Stop the window._ringtoneAudio played by App.jsx SW handler — we'll use CallContext ring
      stopRingtone()
      playRing()
      // If the realtime ring (with the SDP offer) never arrives, recover the
      // offer from call_offers after a short delay, else give up after 30s.
      armOfferRecovery({ callId, fromUser, callType, chatId, callerName })
    }

    const listener = (event) => {
      handleSwIncoming(event).catch((error) => {
        console.error('[GlobalCallListener] service-worker call handler failed:', error)
      })
    }
    window.addEventListener('sw-incoming-call', listener)
    return () => window.removeEventListener('sw-incoming-call', listener)
  }, [])

  // Answer or decline tapped on the system notification
  const notificationRef = useRef({})
  notificationRef.current = {
    async answer(info) {
      const { callId, fromUser } = info
      if (!callId || !fromUser || callStateRef.current === 'in-call') return
      if (notificationRef.current.lastCallId === callId) return
      notificationRef.current.lastCallId = callId
      if (String(incomingRef.current?.callId) !== String(callId) || !incomingRef.current?.offer) {
        if (await ignoreBlockedCaller(fromUser, 'notification answer')) return
        answerCommittedRef.current = true
        const offer = await fetchCallOffer(callId)
        if (!offer) {
          answerCommittedRef.current = false
          stopRing()
          showCallError('This call has ended')
          return
        }
        const src = { ...info, offer }
        swPendingRef.current = null
        callerNameRef.current = info.callerName || fromUser
        incomingRef.current = src
        setIncoming(src)
      }
      incomingActionsRef.current?.answer?.()
    },
    decline({ callId, fromUser }) {
      if (callId && String(incomingRef.current?.callId) === String(callId)) {
        incomingActionsRef.current?.decline?.()
      } else if (callId && fromUser) {
        sendSignal(fromUser, 'decline', { callId })
      }
    },
  }

  useEffect(() => {
    const onAnswer = (e) => notificationRef.current.answer(e.detail || {})
    const onDecline = (e) => notificationRef.current.decline(e.detail || {})
    window.addEventListener('sw-answer-call', onAnswer)
    window.addEventListener('sw-decline-call', onDecline)

    // The app was closed: the notification opened it with these details
    const url = new URL(window.location.href)
    const callId = url.searchParams.get('answer')
    if (callId) {
      const info = {
        callId,
        fromUser: url.searchParams.get('from'),
        callType: url.searchParams.get('type') || 'voice',
        callerName: url.searchParams.get('name'),
      }
      ;['answer', 'from', 'type', 'name'].forEach((k) => url.searchParams.delete(k))
      window.history.replaceState(window.history.state, '', url)
      notificationRef.current.answer(info)
    }

    return () => {
      window.removeEventListener('sw-answer-call', onAnswer)
      window.removeEventListener('sw-decline-call', onDecline)
    }
  }, [])

  // Listen for realtime ring signal
  useEffect(() => {
    const unregister = registerCallListener(async (payload) => {
      // Caller cancelled before receiver answered
      if (payload._event === 'cancel' || payload._event === 'hangup' || payload._event === 'decline') {
        if (payload._event !== 'decline' && payload.callId) {
          cancelledCallsRef.current.add(String(payload.callId))
        }
        const isRinging   = callStateRef.current === 'idle' && incomingRef.current
        const isInCall    = callStateRef.current === 'in-call'
        // Not our call — let useWebRTC handle it
        if (!isRinging && !isInCall && !swPendingRef.current) return false
        const isPending   = swPendingRef.current?.callId === payload.callId
        const callIdMatch = !payload.callId ||
          payload.callId === callIdRef.current ||
          payload.callId === incomingRef.current?.callId ||
          isPending

        if (!callIdMatch) return false
        if (isRinging || isInCall) playEnded()

        if (isRinging || isPending || answerWhenReadyRef.current) stopRinging()
        if (isInCall) {
          cleanupCall()
        }
        return true
      }

      if (payload._event === 'video_request' || payload._event === 'video_response') {
        if (callStateRef.current !== 'in-call' || !pcRef.current) return false
        if (String(payload.callId) !== String(callIdRef.current)) return false
        if (payload._event === 'video_request') {
          const replied = videoRepliesRef.current.get(payload.requestId)
          if (replied === undefined) setVideoRequest({ callId: payload.callId, requestId: payload.requestId })
          else sendSignal(callerIdRef.current, 'video_response', { accepted: replied, callId: payload.callId })
        }
        else handleVideoResponse(payload.accepted)
        return true
      }

      if (payload._event === 'renegotiate') {
        if (callStateRef.current !== 'in-call' || !pcRef.current) return false
        if (String(payload.callId) !== String(callIdRef.current)) return false
        handleIncomingRenegotiate(payload.offer, payload.callId, payload.callType)
        return true
      }

      if (payload._event === 'renegotiate_answer') {
        if (callStateRef.current !== 'in-call' || !pcRef.current) return false
        if (String(payload.callId) !== String(callIdRef.current)) return false
        handleIncomingRenegotiateAnswer(payload.answer, payload.callId)
        return true
      }

      if (payload._event !== 'ring') return false

      if (await ignoreBlockedCaller(payload.fromUser, 'realtime ring')) {
        if (String(swPendingRef.current?.callId) === String(payload.callId)) {
          stopRing()
          stopRingtone()
          clearTimeout(offerRecoveryTimerRef.current)
          clearTimeout(offerGiveUpTimerRef.current)
          swPendingRef.current = null
          answerWhenReadyRef.current = false
          answerCommittedRef.current = false
          setConnecting(false)
          sessionStorage.removeItem('__globalCallActive')
          sessionStorage.removeItem('__pendingCall')
          sessionStorage.removeItem('__pendingCallId')
          releaseCallStack?.('global')
        }
        return true
      }

      // Cancelled while we were checking the caller
      if (cancelledCallsRef.current.has(String(payload.callId))) return true

      // ── Answered/active call is the single source of truth ──
      // Once the user has committed to answer (or the call is connected), a ring
      // must NEVER re-surface the incoming popup. If this ring happens to carry
      // the SDP offer the committed answer was waiting for, complete the answer
      // directly instead of ringing again.
      if (callStateRef.current === 'in-call') {
        swPendingRef.current = null
        return true
      }
      if (answerCommittedRef.current) {
        const swMetaForCommit = swPendingRef.current?.callId === payload.callId
          ? swPendingRef.current : null
        if (answerWhenReadyRef.current && payload.offer) {
          swPendingRef.current = null
          answerWhenReadyRef.current = false
          setConnecting(false)
          const commitIncoming = {
            fromUser: payload.fromUser,
            callType: payload.callType,
            offer: payload.offer,
            callId: payload.callId,
            callerName: payload.fromName || swMetaForCommit?.callerName || payload.fromUser,
            chatId: payload.chatId || swMetaForCommit?.chatId || null,
          }
          setTimeout(() => {
            answerWithOffer(commitIncoming).catch((e) => {
              console.error('[GlobalCallListener] delayed answer failed', e)
              cleanupCall()
              sessionStorage.setItem('__pendingCallId', commitIncoming.callId || '')
              sessionStorage.setItem('__pendingCall', JSON.stringify({
                fromUser: commitIncoming.fromUser,
                callType: commitIncoming.callType,
                offer: commitIncoming.offer,
                callId: commitIncoming.callId,
                callerName: commitIncoming.callerName,
                chatId: commitIncoming.chatId,
              }))
            })
          }, 0)
        } else {
          swPendingRef.current = null
        }
        return true
      }

      if (myUserIdRef.current) {
        subscribeToIceCandidatesEarly(payload.callId, myUserIdRef.current)
      } else {
        supabase.auth.getUser().then(({ data: { user } }) => {
          if (user) {
            myUserIdRef.current = user.id
            subscribeToIceCandidatesEarly(payload.callId, user.id)
          }
        })
      }

      // ── Exactly-once offer surfacing (first success wins) ──
      // The same ring can be delivered multiple times (SW push redundancy, relay
      // replay, double-fired startCall). The first ring that surfaced this
      // callId wins — later copies never re-surface the incoming UI or restart
      // the ringtone for a call that is already on screen.
      if (incomingRef.current && String(incomingRef.current.callId) === String(payload.callId)) {
        return true
      }

      const swMeta = swPendingRef.current?.callId === payload.callId
        ? swPendingRef.current : null
      swPendingRef.current = null

      sessionStorage.setItem('__globalCallActive', payload.callId)
      const resolvedName = payload.fromName || swMeta?.callerName || payload.fromUser
      callerNameRef.current = resolvedName
      // Prefer chatId from ring (caller builds correct callerId/listing path)
      const resolvedChatId = payload.chatId || swMeta?.chatId || null
      const nextIncoming = {
        fromUser: payload.fromUser,
        callType: payload.callType,
        offer: payload.offer,
        callId: payload.callId,
        callerName: resolvedName,
        chatId: resolvedChatId,
      }
      setIncoming(nextIncoming)
      incomingRef.current = nextIncoming
      setIncomingCall(payload)
      // Mark global stack busy so Chat does not also auto-answer from sessionStorage
      claimCallStack?.('global')

      // Persist offer so Chat restorePendingCall can succeed *after* user navigates
      // (cleared when answered in place or declined)
      if (payload.offer && payload.fromUser) {
        sessionStorage.setItem('__pendingCallId', payload.callId || '')
        sessionStorage.setItem('__pendingCall', JSON.stringify({
          fromUser: payload.fromUser,
          callType: payload.callType,
          offer: payload.offer,
          callId: payload.callId,
          callerName: resolvedName,
          chatId: resolvedChatId,
        }))
      }

      // Ring already playing from SW push — don't restart it
      if (!swMeta) playRing()

      return true
    })

    return unregister
  }, [])

  // Mount-time restore: if we remount while a call ring is buffered (refresh /
  // crash / HMR), reclaim the global stack instead of leaving __globalCallActive
  // orphaned. If the flag is set but there is no pending offer, the call can't
  // be resurrected (WebRTC state is gone) — clear the orphaned flag so it never
  // blocks future SW navigation.
  useEffect(() => {
    const activeCallId = sessionStorage.getItem('__globalCallActive')
    if (!activeCallId) return
    const raw = sessionStorage.getItem('__pendingCall')
    if (!raw) {
      sessionStorage.removeItem('__globalCallActive')
      return
    }
    let restored = null
    try {
      const pending = JSON.parse(raw)
      const reclaimable = pending.offer && pending.fromUser &&
        String(pending.callId) === String(activeCallId)
      if (!reclaimable) {
        sessionStorage.removeItem('__globalCallActive')
        return
      }
      restored = {
        fromUser: pending.fromUser,
        callType: pending.callType,
        offer: pending.offer,
        callId: pending.callId,
        callerName: pending.callerName,
        chatId: pending.chatId,
      }
      callerNameRef.current = pending.callerName || pending.fromUser
      // Claim + consume the pending offer synchronously so the chat stack's
      // restorePendingCall (which only bails on getCallStackOwner() === 'global')
      // cannot also claim this call.
      claimCallStack?.('global')
      sessionStorage.removeItem('__pendingCall')
      sessionStorage.removeItem('__pendingCallId')
    } catch {
      sessionStorage.removeItem('__globalCallActive')
      return
    }
    // Claim synchronously above; verify block status before restoring the incoming UI.
    ignoreBlockedCaller(restored.fromUser, 'pending-call restore').then((blocked) => {
      if (blocked) {
        sessionStorage.removeItem('__globalCallActive')
        releaseCallStack?.('global')
        return
      }
      const myUserId = myUserIdRef.current
      if (myUserId) subscribeToIceCandidatesEarly(restored.callId, myUserId)
      setTimeout(() => {
        incomingRef.current = restored
        setIncoming(restored)
        setIncomingCall?.(restored)
      }, 0)
    }).catch((error) => {
      console.error('[GlobalCallListener] could not restore pending call:', error)
      sessionStorage.removeItem('__globalCallActive')
      releaseCallStack?.('global')
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    incomingRef.current = incoming
  }, [incoming])

  useEffect(() => {
    if (!remoteStream) return
    const el = remoteVideoRef.current
    if (!el) return
    if (el.srcObject !== remoteStream) el.srcObject = remoteStream
    if (el.paused) el.play().catch((err) => { if (err.name !== 'AbortError') console.warn('[play]', err.name, err.message) })
  }, [remoteStream])

  useEffect(() => {
    if (callState !== 'in-call' || !isVideo) return
    requestAnimationFrame(() => {
      const el = localVideoRef.current
      const stream = localStreamRef.current
      if (!el || !stream) return
      if (el.srcObject !== stream) el.srcObject = stream
      if (el.paused) el.play().catch((err) => { if (err.name !== 'AbortError') console.warn('[play]', err.name, err.message) })
    })
  }, [callState, isVideo])

  // Tell the caller that this device is now ringing
  useEffect(() => {
    if (!incoming?.callId || !incoming?.fromUser) return
    sendSignal(incoming.fromUser, 'ringing', { callId: incoming.callId })
  }, [incoming?.callId, incoming?.fromUser]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    isVideoRef.current = isVideo
  }, [isVideo])

  // The video elements are new after minimising, so attach the streams again
  useEffect(() => {
    if (callState !== 'in-call' || callUiMode !== 'full') return
    requestAnimationFrame(() => {
      const pairs = [
        [remoteVideoRef.current, remoteStreamRef.current],
        [localVideoRef.current, localStreamRef.current],
      ]
      pairs.forEach(([el, stream]) => {
        if (!el || !stream) return
        if (el.srcObject !== stream) el.srcObject = stream
        if (el.paused) el.play().catch(() => {})
      })
    })
  }, [callState, callUiMode, isVideo])

  // Non-blocking camera-unavailable notice, auto-dismisses
  useEffect(() => {
    if (!notice) return undefined
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice])

  function handleDismiss() {
    stopRing()
    stopRingtone()
    setIncoming(null)
    dismissIncoming()
  }

  async function handleAnswer() {
    if (!incoming && !incomingRef.current) {
      console.error('[handleAnswer] ❌ No incoming call data')
      return
    }
    if (answeringRef.current) return

    const src = incoming || incomingRef.current
    const answerAttempt = {}
    answeringRef.current = answerAttempt

    answerCommittedRef.current = true

    try {
      if (!src?.offer) {
        answerWhenReadyRef.current = true
        setConnecting(true)
        stopRingtone()
        dismissIncoming()
        armOfferRecovery(src)
        return
      }

      await answerWithOffer(src)
    } catch (err) {
      // The in-app answer failed after claiming the stack — tear everything
      // down so __globalCallActive is cleared (unblocking SW navigation), then
      // re-queue the offer so the chat stack / a fresh notification tap can
      // still answer this call as a fallback.
      console.error('[handleAnswer] ❌ answerWithOffer failed:', err)
      cleanupCall()
      sessionStorage.setItem('__pendingCallId', src.callId || '')
      sessionStorage.setItem('__pendingCall', JSON.stringify({
        fromUser: src.fromUser,
        callType: src.callType,
        offer: src.offer,
        callId: src.callId,
        callerName: src.callerName,
        chatId: src.chatId,
      }))
    } finally {
      if (answeringRef.current === answerAttempt) answeringRef.current = false
    }
  }

  async function answerWithOffer(src) {
    if (!src?.offer || !src.fromUser || !src.callId) {
      console.error('[answerWithOffer] ❌ Missing required data:', {
        hasOffer: !!src?.offer,
        hasFromUser: !!src?.fromUser,
        hasCallId: !!src?.callId,
      })
      setConnecting(false)
      answerCommittedRef.current = false
      dismissIncoming()
      return
    }

    stopRing()
    stopRingtone()
    setConnecting(true)
    claimCallStack?.('global')

    const type     = src.callType || 'voice'
    const callId   = src.callId
    const callerId = src.fromUser
    const offer    = src.offer

    callIdRef.current   = callId
    callerIdRef.current = callerId
    offerRef.current = offer
    sessionStorage.setItem('__globalCallActive', callId)
    // Clear any stale pending without offer
    sessionStorage.removeItem('__pendingCall')
    sessionStorage.removeItem('__pendingCallId')

    const constraints = { audio: true, video: type === 'video' ? VIDEO_CONSTRAINTS : false }
    let gUMError = null
    let stream = await navigator.mediaDevices
      .getUserMedia(constraints)
      .catch((err) => {
        gUMError = err
        console.error('[answerWithOffer] ❌ getUserMedia failed:', err?.name, err?.message)
        return null
      })

    if (!stream && gUMError?.name === 'NotReadableError') {
      await new Promise((r) => setTimeout(r, 1000))
      stream = await navigator.mediaDevices
        .getUserMedia(constraints)
        .catch((err) => {
          gUMError = err
          console.error('[answerWithOffer] ❌ getUserMedia retry failed:', err?.name, err?.message)
          return null
        })
    }

    if (callIdRef.current !== callId) {
      stream?.getTracks().forEach((track) => track.stop())
      return
    }

    if (!stream && type === 'video') {
      stream = await navigator.mediaDevices
        .getUserMedia({ audio: true, video: false })
        .catch((err) => {
          gUMError = err
          console.error('[answerWithOffer] ❌ audio-only fallback failed:', err?.name, err?.message)
          return null
        })
      if (callIdRef.current !== callId) {
        stream?.getTracks().forEach((track) => track.stop())
        return
      }
      if (stream) setNotice('Camera unavailable — continuing with audio only')
    }

    if (!stream) {
      console.error('[answerWithOffer] ❌ No media stream — declining call')
      alert(gUMError?.name ? `Camera/microphone error: ${gUMError.name}` : 'Microphone/camera access denied')
      await handleDecline()
      return
    }

    localStreamRef.current = stream
    if (localMediaStreamRef) localMediaStreamRef.current = stream
    let myId = myUserIdRef.current
    // Answering straight from a notification can beat the sign-in lookup. Without an
    // id this phone sends no candidates and the call never connects.
    if (!myId) {
      const { data: { session } } = await supabase.auth.getSession()
      myId = session?.user?.id || null
      myUserIdRef.current = myId
      if (callIdRef.current !== callId) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
    }

    dismissIncoming()
    setConnecting(false)
    setIncoming(null)
    incomingRef.current = null
    callStateRef.current = 'in-call'
    setCallState('in-call')
    setCallUiMode?.('full')

    const earlyBuffer = drainEarlyCandidates(callId) || []

    const iceServers = await ensureIceServers()
    if (callIdRef.current !== callId) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }
    const pc = new RTCPeerConnection(iceServers)
    pcRef.current = pc
    limitVideo(pc)

    pc.ontrack = (e) => {
      remoteStreamRef.current = e.streams[0]
      if (remoteMediaStreamRef) remoteMediaStreamRef.current = e.streams[0]
      setRemoteStream(e.streams[0])
    }

    pc.onicecandidate = async (e) => {
      if (!e.candidate || !myId) return
      await sendIceCandidate(callId, myId, callerId, e.candidate.toJSON())
    }

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') {
        console.warn('[answerWithOffer] ❌ ICE failed')
        cleanupCall()
      }
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        console.warn('[answerWithOffer] ❌ Connection failed')
        cleanupCall()
      }
    }

    if (myId) {
      subscribeToIceCandidates(callId, myId, async (candidate) => {
        try {
          const cand = typeof candidate === 'string' ? JSON.parse(candidate) : candidate
          if (pcRef.current?.remoteDescription) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(cand))
          } else {
            pendingICE.current.push(cand)
          }
        } catch (_) {}
      }, 'global')
    }

    await pc.setRemoteDescription(new RTCSessionDescription(offer))

    stream.getTracks().forEach((t) => pc.addTrack(t, stream))

    for (const c of [...earlyBuffer, ...pendingICE.current]) {
      try {
        const cand = typeof c === 'string' ? JSON.parse(c) : c
        await pc.addIceCandidate(new RTCIceCandidate(cand))
      } catch (_) {}
    }
    pendingICE.current = []

    const answer = await pc.createAnswer()
    await pc.setLocalDescription(answer)

    await sendSignal(callerId, 'answer', {
      answer: pc.localDescription.toJSON(),
      callId,
    })

    const hasVideo = type === 'video' && stream.getVideoTracks().length > 0
    setIsVideo(hasVideo)
    isVideoRef.current = hasVideo

    durationRef.current = 0
    setDuration(0)
    clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      durationRef.current += 1
      setDuration(durationRef.current)
      publishActiveCall?.({
        source: 'global',
        status: 'in-call',
        callType: type,
        peerId: callerId,
        peerName: callerNameRef.current || 'Caller',
        duration: durationRef.current,
        isMuted: false,
        isCamOff: false,
        chatPath: chatPathFromCallIds(src.chatId, callerId),
      })
    }, 1000)
    setActiveCall?.({ callType: type, chatPath: 'global' })
    publishActiveCall?.({
      source: 'global',
      status: 'in-call',
      callType: type,
      peerId: callerId,
      peerName: callerNameRef.current || 'Caller',
      duration: 0,
      isMuted: false,
      isCamOff: false,
      chatPath: chatPathFromCallIds(src.chatId, callerId),
    })
    registerMediaControls?.({
      hangUp: handleHangUp,
      toggleMute: () => {
        localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !t.enabled })
        setIsMuted((m) => {
          const next = !m
          publishActiveCall?.({ isMuted: next })
          return next
        })
      },
      toggleCam: () => {
        localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !t.enabled })
        setIsCamOff((c) => {
          const next = !c
          publishActiveCall?.({ isCamOff: next })
          return next
        })
      },
      switchCamera: handleSwitchCamera,
      expand: expandCall,
      minimize: minimizeCall,
    })
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = remoteVideoRef.current
        const stream = remoteStreamRef.current
        if (!el || !stream) return
        el.classList?.add?.('call-remote-pip-source')
        if (el.srcObject !== stream) el.srcObject = stream
        if (el.paused) el.play().catch((err) => { if (err.name !== 'AbortError') console.warn('[play]', err.name, err.message) })
      })
    })
  }

  async function handleDecline() {
    stopRing()
    stopRingtone()
    answerWhenReadyRef.current = false
    setConnecting(false)
    const target = incomingRef.current?.fromUser || callerIdRef.current
    const callId = incomingRef.current?.callId || callIdRef.current
    dismissIncoming()
    if (target) {
      await sendSignal(target, 'decline', { callId })
    }
    cleanupCall()
  }

  async function handleHangUp() {
    const target = callerIdRef.current
    const callId = callIdRef.current
    if (!target || !callId) {
      console.error('[GlobalCallListener] handleHangUp: missing target or callId — cannot send hangup')
      cleanupCall()
      return
    }
    await sendSignal(target, 'hangup', { callId })
    cleanupCall()
  }

  /** Open chat with caller using corrected chatId (callerId/listing). */
  function openCallerChat(src) {
    const path = chatPathFromCallIds(src?.chatId, src?.fromUser)
    navigate(path)
  }
async function handleSwitchCamera() {
    if (!localStreamRef.current || !pcRef.current) return
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      const videoDevices = devices.filter(d => d.kind === 'videoinput')
      if (videoDevices.length < 2) { alert('No second camera found.'); return }
      const currentTrack = localStreamRef.current.getVideoTracks()[0]
      const currentDeviceId = currentTrack?.getSettings()?.deviceId
      const currentIndex = videoDevices.findIndex(d => d.deviceId === currentDeviceId)
      const nextDevice = videoDevices[(currentIndex + 1) % videoDevices.length]
      currentTrack?.stop()
      localStreamRef.current.removeTrack(currentTrack)
      await new Promise(r => setTimeout(r, 200))
      const newStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...VIDEO_CONSTRAINTS, deviceId: { exact: nextDevice.deviceId } } })
      const newTrack = newStream.getVideoTracks()[0]
      if (!newTrack) return
      const sender = pcRef.current.getSenders().find(s => s.track?.kind === 'video')
      if (sender) await sender.replaceTrack(newTrack)
      localStreamRef.current.addTrack(newTrack)
      if (localVideoRef.current) { localVideoRef.current.srcObject = null; localVideoRef.current.srcObject = localStreamRef.current }
    } catch (e) {
      console.error('switchCamera error:', e?.name, e?.message)
      alert('Camera switch failed: ' + (e?.name ? `${e.name}: ` : '') + e?.message)
    }
  }

  function cleanupCall() {
    clearTimeout(offerRecoveryTimerRef.current)
    clearTimeout(offerGiveUpTimerRef.current)
    stopRing()
    clearInterval(timerRef.current)
    stopIceSubscription('global')
    if (callIdRef.current) cleanupIceCandidates(callIdRef.current)
    try { pcRef.current?.close() } catch (_) {}
    pcRef.current = null
    localStreamRef.current?.getTracks().forEach((t) => t.stop())
    localStreamRef.current = null
    const callerToClose = callerIdRef.current
    closeOutboundChannel?.(callerToClose)
    sessionStorage.removeItem('__globalCallActive')
    sessionStorage.removeItem('__pendingCall')
    sessionStorage.removeItem('__pendingCallId')
    callIdRef.current = null
    callerIdRef.current = null
    offerRef.current = null
    pendingICE.current = []
    incomingRef.current = null
    answerWhenReadyRef.current = false
    answerCommittedRef.current = false
    answeringRef.current = false
    setIncoming(null)
    callStateRef.current = 'idle'
    setCallState('idle')
    durationRef.current = 0
    setDuration(0)
    setIsMuted(false)
    setIsCamOff(false)
    setIsVideo(false)
    setRemoteStream(null)
    setConnecting(false)
    setActiveCall?.(null)
    clearActiveCall?.()
    releaseCallStack?.('global')
  }

  /** Switch the live call between audio and video without dropping it. */
  useEffect(() => {
    if (callState === 'in-call') return
    if (askingVideoRef.current) {
      clearTimeout(switchTimeoutRef.current)
      switchingRef.current = false
      setSwitching(false)
    }
    askingVideoRef.current = false
    setVideoRequest(null)
  }, [callState])

  /** Answer the other person's request to switch to video. */
  async function answerVideoRequest(accepted) {
    const request = videoRequest
    setVideoRequest(null)
    const target = callerIdRef.current
    if (!request || !target) return
    videoRepliesRef.current.set(request.requestId, accepted)
    await sendSignal(target, 'video_response', { accepted, callId: request.callId })
  }

  /** The other person accepted or declined our video request. */
  function handleVideoResponse(accepted) {
    if (!askingVideoRef.current) return
    askingVideoRef.current = false
    clearTimeout(switchTimeoutRef.current)
    switchingRef.current = false
    setSwitching(false)
    if (accepted) handleSwitchCallType(true)
    else setNotice('Video request declined')
  }

  async function handleSwitchCallType(approved) {
    if (callStateRef.current !== 'in-call') return
    if (switchingRef.current) return
    const pc = pcRef.current
    const callId = callIdRef.current
    const target = callerIdRef.current
    if (!pc || !callId || !target) return

    const goingVideo = !isVideoRef.current
    switchingRef.current = true
    setSwitching(true)

    // Going to video needs the other person's approval first
    if (goingVideo && approved !== true) {
      askingVideoRef.current = true
      setNotice('Waiting for them to accept video…')
      // A single message can get lost, so repeat it until they answer
      const requestId = `${callId}:${Date.now()}`
      const ask = () => {
        if (askingVideoRef.current && callIdRef.current === callId) sendSignal(target, 'video_request', { callId, requestId })
        else clearInterval(videoAskTimerRef.current)
      }
      clearInterval(videoAskTimerRef.current)
      videoAskTimerRef.current = setInterval(ask, 3000)
      ask()
      clearTimeout(switchTimeoutRef.current)
      switchTimeoutRef.current = setTimeout(() => {
        askingVideoRef.current = false
        switchingRef.current = false
        setSwitching(false)
        setNotice('No response to video request')
      }, 30000)
      return
    }

    try {
      if (goingVideo) {
        let videoTrack = null
        try {
          const vid = await navigator.mediaDevices.getUserMedia({ video: VIDEO_CONSTRAINTS, audio: false })
          videoTrack = vid.getVideoTracks()[0]
        } catch (err) {
          console.error('[switchToVideo] camera error:', err?.name, err?.message)
          setNotice('Camera unavailable — staying on audio')
          return
        }
        await setOutgoingVideo(pc, videoTrack, localStreamRef.current)
        localStreamRef.current?.addTrack(videoTrack)
        videoTrack.enabled = true
        setIsCamOff(false)
        setIsVideo(true)
        isVideoRef.current = true
        publishActiveCall?.({ callType: 'video', isCamOff: false })
      } else {
        // Switch to audio — stop + remove the local video track
        await setOutgoingVideo(pc, null)
        const ls = localStreamRef.current
        if (ls) {
          ls.getVideoTracks().forEach((t) => {
            try { ls.removeTrack(t) } catch { /* track may already be gone */ }
            t.stop()
          })
        }
        setIsVideo(false)
        isVideoRef.current = false
        publishActiveCall?.({ callType: 'voice' })
      }

      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      await sendSignal(target, 'renegotiate', {
        offer: pc.localDescription.toJSON(),
        callId,
        callType: goingVideo ? 'video' : 'voice',
      })

      clearTimeout(switchTimeoutRef.current)
      switchTimeoutRef.current = setTimeout(() => {
        switchingRef.current = false
        setSwitching(false)
      }, 6000)
    } catch (err) {
      console.error('[GlobalCallListener] switch call type error:', err)
      switchingRef.current = false
      setSwitching(false)
    }
  }

  /** Peer switched type — apply offer, mirror media locally, answer. */
  async function handleIncomingRenegotiate(offer, callId, callType) {
    const pc = pcRef.current
    if (!pc) return
    try {
      const hasVideo = callType ? callType === 'video' : /m=video/.test(offer?.sdp || '')
      await pc.setRemoteDescription(new RTCSessionDescription(offer))
      if (hasVideo) {
        // Peer wants video — best-effort enable our own camera too
        let track = null
        try {
          const vid = await navigator.mediaDevices.getUserMedia({ video: VIDEO_CONSTRAINTS, audio: false })
          track = vid.getVideoTracks()[0]
        } catch (err) {
          console.error('[switchToVideo] peer-requested camera error:', err?.name, err?.message)
        }
        if (track) await setOutgoingVideo(pc, track, localStreamRef.current)
        if (track) {
          localStreamRef.current?.addTrack(track)
          track.enabled = true
          setIsCamOff(false)
        }
        setIsVideo(true)
        isVideoRef.current = true
      } else {
        // Peer went audio-only — drop our local video as well
        await setOutgoingVideo(pc, null)
        const ls = localStreamRef.current
        if (ls) {
          ls.getVideoTracks().forEach((t) => {
            try { ls.removeTrack(t) } catch { /* track may already be gone */ }
            t.stop()
          })
        }
        setIsVideo(false)
        isVideoRef.current = false
      }
      publishActiveCall?.({ callType: hasVideo ? 'video' : 'voice' })

      if (callerIdRef.current) {
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        await sendSignal(callerIdRef.current, 'renegotiate_answer', {
          answer: pc.localDescription.toJSON(),
          callId,
        })
      }
    } catch (err) {
      console.error('[GlobalCallListener] renegotiate error:', err)
    }
  }

  /** Answer to our own renegotiation — finalize the type switch. */
  async function handleIncomingRenegotiateAnswer(answer) {
    const pc = pcRef.current
    if (!pc || pc.signalingState !== 'have-local-offer') return
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(answer))
    } catch (err) {
      console.error('[GlobalCallListener] renegotiate_answer error:', err)
    } finally {
      switchingRef.current = false
      setSwitching(false)
      clearTimeout(switchTimeoutRef.current)
    }
  }

  /** Fetch a persisted offer for a callId from the call_offers table. */
  async function fetchCallOffer(callId) {
    try {
      const { data, error } = await supabase
        .from('call_offers')
        .select('offer_json')
        .eq('call_id', callId)
        .maybeSingle()
      if (error) {
        console.error('[call_offers] fetch error:', error)
        return null
      }
      if (!data?.offer_json) return null
      try {
        return typeof data.offer_json === 'string' ? JSON.parse(data.offer_json) : data.offer_json
      } catch {
        return null
      }
    } catch (e) {
      console.error('[call_offers] fetch error:', e)
      return null
    }
  }

  function showCallError(message) {
    setCallError(message)
    clearTimeout(callErrorTimerRef.current)
    callErrorTimerRef.current = setTimeout(() => setCallError(null), 5000)
  }

  /**
   * Recover a call whose offer never arrived:
   * - 4s in: if still waiting, fetch the offer from call_offers; if found, show
   *   the incoming UI (and auto-answer if the user already tapped Answer).
   * - 30s in: if still no offer, decline the call and show "Call could not connect".
   */
  function armOfferRecovery(callInfo) {
    if (!callInfo?.callId) return
    const callId = callInfo.callId
    clearTimeout(offerRecoveryTimerRef.current)
    clearTimeout(offerGiveUpTimerRef.current)

    offerRecoveryTimerRef.current = setTimeout(async () => {
      const stillWaiting =
        swPendingRef.current?.callId === callId ||
        (answerWhenReadyRef.current && incomingRef.current?.callId === callId)
      if (!stillWaiting) return
      const offer = await fetchCallOffer(callId)
      if (!offer) return // give-up timer handles expiry

      const src = {
        fromUser: swPendingRef.current?.fromUser || incomingRef.current?.fromUser || callInfo.fromUser,
        callType: swPendingRef.current?.callType || incomingRef.current?.callType || callInfo.callType,
        chatId: swPendingRef.current?.chatId || incomingRef.current?.chatId || callInfo.chatId,
        callerName: swPendingRef.current?.callerName || incomingRef.current?.callerName || callInfo.callerName,
        callId,
        offer,
      }
      if (await ignoreBlockedCaller(src.fromUser, 'offer recovery')) {
        stopRing()
        stopRingtone()
        swPendingRef.current = null
        answerWhenReadyRef.current = false
        answerCommittedRef.current = false
        setConnecting(false)
        if (String(incomingRef.current?.callId) === String(callId)) {
          incomingRef.current = null
          setIncoming(null)
          dismissIncoming()
        }
        sessionStorage.removeItem('__globalCallActive')
        sessionStorage.removeItem('__pendingCall')
        sessionStorage.removeItem('__pendingCallId')
        releaseCallStack?.('global')
        return
      }
      const autoAnswer = answerWhenReadyRef.current
      swPendingRef.current = null
      answerWhenReadyRef.current = false
      setConnecting(false)
      incomingRef.current = src
      setIncoming(src)
      clearTimeout(offerGiveUpTimerRef.current)
      if (autoAnswer) {
        // User already tapped Answer — complete the call without re-showing the popup.
        answerWithOffer(src).catch((err) => {
          console.error('[GlobalCallListener] recovered-offer answer failed:', err)
          cleanupCall()
        })
      } else {
        setIncomingCall?.(src)
      }
    }, 4000)

    offerGiveUpTimerRef.current = setTimeout(() => {
      const stillWaiting =
        swPendingRef.current?.callId === callId ||
        (answerWhenReadyRef.current && incomingRef.current?.callId === callId)
      if (!stillWaiting) return
      console.warn('[GlobalCallListener] no offer after 30s — cannot connect', callId)
      // Ensure the decline can reach the caller even in the push-only case
      incomingRef.current = {
        ...(incomingRef.current || {}),
        fromUser: incomingRef.current?.fromUser || swPendingRef.current?.fromUser || callInfo.fromUser,
        callId: incomingRef.current?.callId || callId,
      }
      swPendingRef.current = null
      answerWhenReadyRef.current = false
      setConnecting(false)
      handleDecline()
      showCallError('Call could not connect')
    }, 30000)
  }

  // Auto-minimize when navigating away during a global in-call session
  useEffect(() => {
    if (callState !== 'in-call') return
    // Keep full UI only when user expanded; minimize on route change after first paint
    const t = setTimeout(() => {
      // no-op: user can navigate freely; MiniCallBar shows when mode is mini
    }, 0)
    return () => clearTimeout(t)
  }, [location.pathname, callState])

  // When app route changes during in-call, switch to mini so browsing continues
  useEffect(() => {
    if (callState === 'in-call' && callUiMode === 'full') {
      // If user navigates while full screen open, still allow — they see overlay.
      // Mini is set when they explicitly leave or visibility hides.
    }
  }, [location.pathname, callState, callUiMode])

  useEffect(() => {
    if (callState !== 'in-call') return undefined
    const onVis = () => {
      if (document.hidden) minimizeCall?.()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [callState, minimizeCall])

  // Caller's photo for the incoming and in-call screens
  const peerId = incoming?.fromUser || callerIdRef.current
  const peerShopName = incoming?.callerName || callerNameRef.current
  const [peerPhoto, setPeerPhoto] = useState({ id: null, url: null })
  useEffect(() => {
    if (!peerId) return
    let cancelled = false
    shopPicture(peerId, peerShopName).then(async shop => {
      const url = shop ? shop.logo_url
        : (await supabase.from('profiles').select('avatar_url').eq('id', peerId).maybeSingle()).data?.avatar_url
      if (!cancelled) setPeerPhoto({ id: peerId, url: url || null })
    })
    return () => { cancelled = true }
  }, [peerId, peerShopName])
  const peerAvatar = peerPhoto.id === peerId ? peerPhoto.url : null

  incomingActionsRef.current = { answer: handleAnswer, decline: handleDecline }
  function toggleMute() {
    localStreamRef.current?.getAudioTracks().forEach(t => { t.enabled = !t.enabled })
    setIsMuted(m => !m)
  }

  function fmt(s) {
    return `${String(Math.floor(s / 60)).padStart(2,'0')}:${String(s % 60).padStart(2,'0')}`
  }

  const callErrorToast = callError ? (
    <div style={{
      position: 'fixed',
      left: 0,
      right: 0,
      bottom: 140,
      zIndex: 9200,
      display: 'flex',
      justifyContent: 'center',
      padding: '0 20px',
      pointerEvents: 'none',
    }}>
      <div style={{
        background: 'rgba(239,68,68,0.16)',
        border: '1px solid rgba(239,68,68,0.5)',
        color: '#fecaca',
        borderRadius: 999,
        padding: '10px 18px',
        fontSize: 13,
        fontWeight: 650,
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        boxShadow: '0 8px 28px rgba(0,0,0,0.4)',
        textAlign: 'center',
        maxWidth: '100%',
      }}>
        {callError}
      </div>
    </div>
  ) : null

  const videoPrompt = videoRequest && callState === 'in-call' ? (
    <VideoRequestPrompt
      name={callerNameRef.current || 'Caller'}
      onAccept={() => answerVideoRequest(true)}
      onDecline={() => answerVideoRequest(false)}
    />
  ) : null

  if (callState === 'in-call' && callUiMode !== 'mini') {
    const displayName = callerNameRef.current || 'Caller'
    const initial = String(displayName)[0]?.toUpperCase() || '?'
    return (
      <>
        <InCallStage
          zIndex={9000}
          isVideo={isVideo}
          name={displayName}
          avatarUrl={peerAvatar}
          avatarInitial={initial}
          durationLabel={fmt(duration)}
          remoteVideoRef={remoteVideoRef}
          localVideoRef={localVideoRef}
          onMinimize={() => minimizeCall?.()}
          onFlip={handleSwitchCamera}
          controls={(
            <InCallControls
              isVideo={isVideo}
              isMuted={isMuted}
              isCamOff={isCamOff}
              onMute={() => {
                localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !t.enabled })
                setIsMuted((m) => {
                  publishActiveCall?.({ isMuted: !m })
                  return !m
                })
              }}
              onCam={() => {
                localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !t.enabled })
                setIsCamOff((c) => {
                  publishActiveCall?.({ isCamOff: !c })
                  return !c
                })
              }}
              onHangUp={handleHangUp}
              onSwitchType={handleSwitchCallType}
              switching={switching}
            />
          )}
        />
        {callErrorToast}
        {videoPrompt}
        {notice && (
          <div style={{
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 150,
            zIndex: 9500,
            display: 'flex',
            justifyContent: 'center',
            padding: '0 20px',
            pointerEvents: 'none',
          }}>
            <div style={{
              background: 'rgba(249, 171, 0, 0.16)',
              border: '1px solid rgba(249, 171, 0, 0.5)',
              color: '#ffe08a',
              borderRadius: 999,
              padding: '10px 18px',
              fontSize: 13,
              fontWeight: 650,
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              boxShadow: '0 8px 28px rgba(0,0,0,0.4)',
              textAlign: 'center',
              maxWidth: '100%',
            }}>
              {notice}
            </div>
          </div>
        )}
      </>
    )
  }

  // In-call but mini — media continues; MiniCallBar handles controls
  if (callState === 'in-call' && callUiMode === 'mini') {
    return <>{callErrorToast}{videoPrompt}</>
  }

  if (!incoming || callUiMode === 'hidden') return callErrorToast

  const name = incoming.callerName || 'Incoming call'
  const video = incoming.callType === 'video'

  return (
    <>
      <IncomingCallPopup
        name={name}
        avatarUrl={peerAvatar}
        isVideo={video}
        connecting={connecting}
        onAnswer={handleAnswer}
        onDecline={handleDecline}
      />
      {callErrorToast}
    </>
  )
}

