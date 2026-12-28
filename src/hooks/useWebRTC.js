import { useEffect, useRef, useState } from 'react'
import { useCall } from '../context/CallContext'
import { ensureIceServers, setOutgoingVideo } from '../lib/webrtc'
import { supabase } from '../lib/supabase'
import { buildReceiverChatId } from '../utils/callNotifications'
import { isBlockedBetween } from '../lib/userBlocks'
import { playConnected, playEnded } from '../lib/callSounds'

function generateCallId(uid1, uid2) {
  return [uid1, uid2].sort().join('-') + '-' + Date.now()
}

/**
 * Acquire call media with a 1s NotReadableError retry (mirrors GlobalCallListener)
 * and an audio-only fallback when the camera is unavailable on video calls.
 * @returns {Promise<{ stream: MediaStream|null, audioOnly: boolean, lastError: Error|null }>}
 */
async function acquireCallMedia(type) {
  const video = type === 'video'
  let lastError = null
  let stream = await navigator.mediaDevices
    .getUserMedia({ audio: true, video })
    .catch((err) => {
      lastError = err
      console.error('[getUserMedia]', err?.name, err?.message)
      return null
    })

  if (!stream && lastError?.name === 'NotReadableError') {
    await new Promise((r) => setTimeout(r, 1000))
    stream = await navigator.mediaDevices
      .getUserMedia({ audio: true, video })
      .catch((err) => {
        lastError = err
        console.error('[getUserMedia retry]', err?.name, err?.message)
        return null
      })
  }

  if (!stream && video) {
    const audioOnly = await navigator.mediaDevices
      .getUserMedia({ audio: true, video: false })
      .catch((err) => {
        lastError = err
        console.error('[getUserMedia audio-only fallback]', err?.name, err?.message)
        return null
      })
    if (audioOnly) return { stream: audioOnly, audioOnly: true, lastError }
  }

  return { stream, audioOnly: false, lastError }
}

/** Best-effort camera track for the receiving side of a video switch. */
async function acquireSwitchVideoTrack() {
  try {
    const vid = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
    const track = vid.getVideoTracks()[0]
    if (!track) return null
    track.enabled = true
    return track
  } catch (err) {
    console.error('[switchToVideo] peer-requested camera error:', err?.name, err?.message)
    return null
  }
}

function sameCallId(a, b) {
  if (!a || !b) return true // tolerate missing ids from older clients
  return String(a) === String(b)
}

export function useWebRTC({
  userId,
  currentUser,
  onCallMessage,
  onCallBlocked,
  listingId,
  isServiceChat,
}) {
  const {
    sendSignal: ctxSendSignal,
    setActiveCall,
    sendIceCandidate,
    subscribeToIceCandidates,
    stopIceSubscription,
    cleanupIceCandidates,
    registerCallListener,
    dismissIncoming,
    playRing: ctxPlayRing,
    stopRing: ctxStopRing,
    closeOutboundChannel,
    drainEarlyCandidates,
    playRingback,
    stopRingback,
    claimCallStack,
    releaseCallStack,
    getCallStackOwner,
    clearActiveCall,
    publishActiveCall,
    setCallUiMode,
    remoteMediaStreamRef,
    localMediaStreamRef,
  } = useCall()

  const [callState, setCallState]       = useState('idle')
  const [callType, setCallType]         = useState(null)
  const [callDuration, setCallDuration] = useState(0)
  const [isMuted, setIsMuted]           = useState(false)
  const [isCamOff, setIsCamOff]         = useState(false)
  const [facingMode, setFacingMode]     = useState('user')
  const [remoteStream, setRemoteStream] = useState(null)
  const [mediaNotice, setMediaNotice]   = useState(null)
  const [switching, setSwitching]       = useState(false)
  const [peerRinging, setPeerRinging]   = useState(false)
  const peerRingingRef = useRef(false)

  const { pcRef, localStreamRef, callIdRef, callerIdRef, callTimerRef } = useCall()
  const remoteStreamRef   = useRef(null)
  const autoHangupRef     = useRef(null)
  const pendingCandidates = useRef([])
  const incomingOfferRef  = useRef(null)
  const callTypeRef       = useRef(null)
  const localVideoRef     = useRef(null)
  const remoteVideoRef    = useRef(null)
  const callStateRef      = useRef('idle')
  const callDurationRef   = useRef(0)
  /**
   * callIds whose incoming 'answer' has already been applied (first success wins).
   * Guards this device's peer connection against applying a duplicate answer that
   * the redundant delivery layer may re-send for the same callId.
   */
  const handledAnswerCallIdsRef = useRef(new Set())
  const switchingRef      = useRef(false)
  const switchPendingRef  = useRef(null)
  const askingVideoRef = useRef(false)
  const videoAskTimerRef = useRef(null)
  const videoRepliesRef = useRef(new Map())
  const [videoRequest, setVideoRequest] = useState(null)
  const switchTimeoutRef  = useRef(null)

  const userIdRef      = useRef(userId)
  const currentUserRef = useRef(currentUser)
  userIdRef.current      = userId
  currentUserRef.current = currentUser

  // Non-blocking camera-unavailable notice, auto-dismisses
  useEffect(() => {
    if (!mediaNotice) return undefined
    const t = setTimeout(() => setMediaNotice(null), 4000)
    return () => clearTimeout(t)
  }, [mediaNotice])

  function updateCallType(type) {
    setCallType(type)
    callTypeRef.current = type
  }

  // sendMessage in Chat.jsx already attaches the right ID for each chat type
  function contextListingFields() {
    return {}
  }

  // The call listener and the ring timeout outlive renders, so read the latest handler
  const onCallMessageRef = useRef(onCallMessage)
  useEffect(() => {
    if (onCallMessage) onCallMessageRef.current = onCallMessage
  }, [onCallMessage])

  // Only the caller writes the chat record: one row per call, with a known direction
  function logCall(status, extra = {}) {
    if (callerIdRef.current) return
    const type = callTypeRef.current
    const noun = type === 'video' ? 'video call' : 'voice call'
    const icon = type === 'video' ? '📹' : '📞'
    const text = {
      missed: `Missed ${noun}`,
      declined: `Declined ${noun}`,
      ended: `${noun[0].toUpperCase()}${noun.slice(1)} · ${formatTime(extra.call_duration || 0)}`,
    }[status]
    onCallMessageRef.current?.({
      call_type: type,
      call_status: status,
      body: `${icon} ${text}`,
      media_meta: { caller_id: currentUserRef.current?.id },
      ...contextListingFields(),
      ...extra,
    })
  }

  function startCallTimer() {
    clearInterval(callTimerRef.current)
    callDurationRef.current = 0
    setCallDuration(0)
    callTimerRef.current = setInterval(() => {
      callDurationRef.current += 1
      setCallDuration(callDurationRef.current)
    }, 1000)
  }

  function assignRemoteStream() {
    const el = remoteVideoRef.current
    if (!remoteStream || !el) return
    // Re-assigning srcObject every render flashes the video black — only attach when needed
    if (el.srcObject !== remoteStream) {
      el.srcObject = remoteStream
    }
    if (el.paused) {
      el.play().catch((err) => {
        if (err.name !== 'AbortError') console.warn('[play]', err.name, err.message)
      })
    }
  }

  function assignLocalStream() {
    const el = localVideoRef.current
    const stream = localStreamRef.current
    if (!stream || !el) return
    if (el.srcObject !== stream) {
      el.srcObject = stream
    }
    if (el.paused) {
      el.play().catch((err) => {
        if (err.name !== 'AbortError') console.warn('[play]', err.name, err.message)
      })
    }
  }

  async function buildPeerConnection(role) {
    const iceServers = await ensureIceServers()
    const pc = new RTCPeerConnection(iceServers)
    pcRef.current = pc

    pc.ontrack = (e) => {
      const s = e.streams[0]
      remoteStreamRef.current = s
      if (remoteMediaStreamRef) remoteMediaStreamRef.current = s
      setRemoteStream(s)
    }

    pc.onicecandidate = async (e) => {
      if (!e.candidate) return
      const myId = currentUserRef.current?.id
      const target = callerIdRef.current || userIdRef.current
      if (!callIdRef.current || !myId || !target) return
      await sendIceCandidate(callIdRef.current, myId, target, e.candidate.toJSON())
    }

    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState
      if (st === 'failed') {
        console.warn(`[${role}] ICE failed — ending call`)
        playEnded()
        endCallLocally()
      }
    }

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState
      if (st === 'failed') {
        playEnded()
        endCallLocally()
      }
    }

    return pc
  }

  // Changes whenever a call starts or ends, so a cancelled startCall stops where it is
  const attemptRef = useRef(0)

  async function startCall(type) {
    const target = userIdRef.current
    const cu = currentUserRef.current
    if (!target) {
      console.error('startCall: no userId')
      return
    }
    if (!cu?.id) {
      console.error('startCall: currentUser not ready')
      alert('Please wait — still signing in.')
      return
    }
    if (callStateRef.current !== 'idle') {
      console.warn('startCall: already in a call')
      return
    }

    let blocked
    try {
      blocked = await isBlockedBetween(cu.id, target)
    } catch (error) {
      console.error('[call] could not verify contact permission:', error)
      onCallBlocked?.('Could not check whether you can contact this user')
      return
    }
    if (blocked) {
      onCallBlocked?.("You can't contact this user")
      return
    }

    peerRingingRef.current = false
    setPeerRinging(false)
    claimCallStack?.('chat')
    updateCallType(type)
    callStateRef.current = 'calling'
    setCallState('calling')

    attemptRef.current += 1
    const attempt = attemptRef.current
    const cancelled = () => attempt !== attemptRef.current

    const { stream, audioOnly, lastError } = await acquireCallMedia(type)
    if (cancelled()) {
      stream?.getTracks().forEach((t) => t.stop())
      return
    }

    if (!stream) {
      alert(lastError?.name ? `Camera/microphone error: ${lastError.name}` : 'Microphone/camera access denied')
      endCallLocally()
      return
    }
    if (audioOnly) setMediaNotice('Camera unavailable — continuing with audio only')

    localStreamRef.current = stream
    if (localMediaStreamRef) localMediaStreamRef.current = stream
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream
      localVideoRef.current.play().catch((err) => {
        if (err.name !== 'AbortError') console.warn('[play]', err.name, err.message)
      })
    }

    const callId = generateCallId(cu.id, target)
    callIdRef.current = callId
    callerIdRef.current = null
    setCallUiMode?.('full')

    const pc = await buildPeerConnection('caller')
    if (cancelled()) {
      pc.close()
      return
    }
    stream.getTracks().forEach((t) => pc.addTrack(t, stream))
    subscribeToIceCandidates(callId, cu.id, async (candidate) => {
      try {
        const cand = typeof candidate === 'string' ? JSON.parse(candidate) : candidate
        if (pcRef.current?.remoteDescription) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(cand))
        } else {
          pendingCandidates.current.push(cand)
        }
      } catch (err) {
        console.error('[caller] addIceCandidate error:', err)
      }
    }, 'chat')

    if (cancelled()) return
    const offer = await pc.createOffer()
    if (cancelled()) return
    await pc.setLocalDescription(offer)

    const { data: myProf } = await supabase
      .from('profiles').select('full_name').eq('id', cu.id).maybeSingle()
    const fromName =
      myProf?.full_name ||
      cu.user_metadata?.name ||
      cu.user_metadata?.full_name ||
      cu.email ||
      cu.id

    // Receiver must open chat with *caller* (us), not with themselves
    const listingPart =
      listingId && listingId !== 'undefined' ? listingId : null
    const chatId = buildReceiverChatId(cu.id, listingPart)

    if (cancelled()) return
    const { error: offerError } = await supabase.from('call_offers').insert({
      call_id: callId,
      caller_id: cu.id,
      callee_id: target,
      offer_json: JSON.stringify(pc.localDescription.toJSON()),
    })
    if (offerError) {
      let blockedOnInsert = false
      if (offerError.code === '42501') {
        try {
          blockedOnInsert = await isBlockedBetween(cu.id, target)
        } catch (error) {
          console.error('[call] could not check rejected call offer:', error)
        }
      }
      if (blockedOnInsert) {
        onCallBlocked?.("You can't contact this user")
      } else {
        console.error('[call_offers] insert error:', offerError)
        onCallBlocked?.('Could not start the call')
      }
      endCallLocally()
      return
    }

    if (cancelled()) {
      const { error } = await supabase.from('call_offers').delete().eq('call_id', callId)
      if (error) console.error('[call_offers] delete error:', error)
      return
    }

    callStateRef.current = 'ringing'
    setCallState('ringing')

    // Auto-cancel after 30s if unanswered
    clearTimeout(autoHangupRef.current)
    autoHangupRef.current = setTimeout(async () => {
      if (callStateRef.current !== 'in-call' && callStateRef.current !== 'idle') {
        stopRingback()
        await ctxSendSignal(target, 'cancel', { callId: callIdRef.current })
        logCall('missed', { call_notify: 'missed_to_peer' })
        endCallLocally()
      }
    }, 30000)

    await ctxSendSignal(target, 'ring', {
      offer: pc.localDescription.toJSON(),
      callType: type,
      fromUser: cu.id,
      fromName,
      callId,
      chatId,
    })

    // Cancelled while the ring was still sending: the first cancel may have arrived before it
    if (cancelled()) {
      await ctxSendSignal(target, 'cancel', { callId })
      return
    }

    void (async () => {
      let pushError
      try {
        const result = await supabase.functions.invoke('send-call-push', {
          body: {
            targetUserId: target,
            callerName: fromName,
            callerAvatar: cu.user_metadata?.avatar_url || null,
            callType: type,
            callId,
            chatId,
          },
        })
        pushError = result.error
      } catch (error) {
        pushError = error
      }
      if (cancelled()) {
        await ctxSendSignal(target, 'cancel', { callId })
        return
      }
      if (!pushError || !sameCallId(callIdRef.current, callId)) return

      console.error('[push] invoke error:', pushError)
      try {
        if (await isBlockedBetween(cu.id, target)) {
          onCallBlocked?.("You can't contact this user")
          await ctxSendSignal(target, 'cancel', { callId })
          if (sameCallId(callIdRef.current, callId)) endCallLocally()
        }
      } catch (error) {
        console.error('[call] could not verify permission after push rejection:', error)
        onCallBlocked?.('Could not check whether you can contact this user')
        await ctxSendSignal(target, 'cancel', { callId })
        if (sameCallId(callIdRef.current, callId)) endCallLocally()
      }
    })().catch((error) => {
      console.error('[push] background error handling failed:', error)
    })
  }

  async function answerCall() {
    ctxStopRing()
    dismissIncoming()
    window._ringtoneAudio?.pause()
    window._ringtoneAudio = null

    const type = callTypeRef.current || 'voice'
    const callerId = callerIdRef.current
    if (!callerId) {
      console.error('[answerCall] callerIdRef is null — cannot answer')
      return
    }
    if (!incomingOfferRef.current) {
      console.error('[answerCall] no offer — cannot setRemoteDescription')
      alert('Call data incomplete. Wait for the call to connect, then try again.')
      return
    }

    claimCallStack?.('chat')

    const { stream, audioOnly, lastError } = await acquireCallMedia(type)

    if (!stream) {
      alert(lastError?.name ? `Camera/microphone error: ${lastError.name}` : 'Microphone/camera access denied')
      await declineCall()
      return
    }
    if (audioOnly) setMediaNotice('Camera unavailable — continuing with audio only')

    localStreamRef.current = stream
    if (localMediaStreamRef) localMediaStreamRef.current = stream
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream
      localVideoRef.current.play().catch((err) => {
        if (err.name !== 'AbortError') console.warn('[play]', err.name, err.message)
      })
    }

    const callId = callIdRef.current
    if (!callId) {
      console.error('[answerCall] no callId')
      return
    }

    setCallUiMode?.('full')
    const myId = currentUserRef.current?.id
    const pc = await buildPeerConnection('callee')

    await pc.setRemoteDescription(new RTCSessionDescription(incomingOfferRef.current))

    if (myId) {
      subscribeToIceCandidates(callId, myId, async (candidate) => {
        try {
          const cand = typeof candidate === 'string' ? JSON.parse(candidate) : candidate
          if (pcRef.current?.remoteDescription) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(cand))
          } else {
            pendingCandidates.current.push(cand)
          }
        } catch (err) {
          console.error('[callee] addIceCandidate error:', err)
        }
      }, 'chat')
    }

    if (myId) {
      const { data: existingCandidates, error } = await supabase
        .from('ice_candidates')
        .select('candidate')
        .eq('call_id', callId)
        .eq('to_user', myId)
      if (error) console.error('[callee] existing ICE candidates query failed:', error)
      for (const row of existingCandidates || []) {
        try {
          const candidate = typeof row.candidate === 'string' ? JSON.parse(row.candidate) : row.candidate
          await pc.addIceCandidate(new RTCIceCandidate(candidate))
        } catch (_) {}
      }
    }

    stream.getTracks().forEach((t) => pc.addTrack(t, stream))
    for (const c of pendingCandidates.current) {
      try { await pc.addIceCandidate(new RTCIceCandidate(c)) } catch (_) {}
    }
    pendingCandidates.current = []

    const answer = await pc.createAnswer()
    await pc.setLocalDescription(answer)

    await ctxSendSignal(callerId, 'answer', {
      answer: pc.localDescription.toJSON(),
      callId,
    })

    playConnected()
    callStateRef.current = 'in-call'
    setCallState('in-call')
    startCallTimer()
    setActiveCall?.({ callType: type, chatPath: window.location.pathname })

    // No chat row on answer — hangUp writes the final duration when the call ends
  }

  async function declineCall() {
    ctxStopRing()
    dismissIncoming()
    const target = callerIdRef.current || userIdRef.current
    const callId = callIdRef.current
    if (target) {
      await ctxSendSignal(target, 'decline', { callId })
    }
    endCallLocally()
  }

  async function hangUp() {
    playEnded()
    const dur = callDurationRef.current
    const target = callerIdRef.current || userIdRef.current
    const state = callStateRef.current
    const event = (state === 'calling' || state === 'ringing') ? 'cancel' : 'hangup'
    // No callId means nothing was sent yet, and an empty cancel could end someone else's ring
    if (target && callIdRef.current) {
      await ctxSendSignal(target, event, { callId: callIdRef.current })
    }

    // Caller hung up before answer → peer missed the call
    if (event === 'cancel') logCall('missed', { call_notify: 'missed_to_peer' })
    else logCall('ended', { call_duration: dur })
    endCallLocally()
  }

  // The caller owns the call_offers row — delete it when the call ends.
  // The callee (callerIdRef set) is blocked by RLS and skips this entirely.
  function deleteCallOfferIfCaller() {
    const callId = callIdRef.current
    if (!callId || callerIdRef.current) return
    supabase.from('call_offers').delete().eq('call_id', callId)
      .then(({ error }) => {
        if (error) console.error('[call_offers] delete error:', error)
      })
  }

  function endCallLocally() {
    attemptRef.current += 1
    ctxStopRing()
    stopRingback()
    window._ringtoneAudio?.pause()
    window._ringtoneAudio = null
    clearInterval(callTimerRef.current)
    clearTimeout(autoHangupRef.current)
    autoHangupRef.current = null
    stopIceSubscription('chat')
    if (callIdRef.current) cleanupIceCandidates(callIdRef.current)
    deleteCallOfferIfCaller()
    try { pcRef.current?.close() } catch (_) {}
    pcRef.current = null
    localStreamRef.current?.getTracks().forEach((t) => t.stop())
    localStreamRef.current = null
    remoteStreamRef.current = null
    setRemoteStream(null)
    pendingCandidates.current = []
    incomingOfferRef.current = null
    handledAnswerCallIdsRef.current.clear()
    const targetToClose = callerIdRef.current || userIdRef.current
    callIdRef.current = null
    callerIdRef.current = null
    callDurationRef.current = 0
    callStateRef.current = 'idle'
    setCallState('idle')
    setCallDuration(0)
    setIsMuted(false)
    setIsCamOff(false)
    setRemoteStream(null)
    if (remoteMediaStreamRef) remoteMediaStreamRef.current = null
    if (localMediaStreamRef) localMediaStreamRef.current = null
    setActiveCall?.(null)
    clearActiveCall?.()
    releaseCallStack?.('chat')
    setTimeout(() => {
      closeOutboundChannel?.(targetToClose)
    }, 1500)
  }

  function setupCallListener() {
    const unregister = registerCallListener(async (payload) => {
      const { _event } = payload
      const myCallId = callIdRef.current

      // Incoming ring while this chat is open — only if from current peer
      if (_event === 'ring') {
        const from = payload.fromUser
        if (from && userIdRef.current && from !== userIdRef.current) {
          // Different peer — let GlobalCallListener handle
          return false
        }
        const myId = currentUserRef.current?.id
        if (!from || !myId) {
          console.error('[call] cannot verify incoming caller block')
          return true
        }
        try {
          if (await isBlockedBetween(myId, from)) return true
        } catch (error) {
          console.error('[call] could not check incoming caller block:', error)
          return true
        }
        // Prefer GlobalCallListener for UI; do not swallow ring
        return false
      }

      // The other device has started ringing
      if (_event === 'ringing') {
        if (callStateRef.current !== 'ringing' || !sameCallId(payload.callId, myCallId)) return false
        if (!peerRingingRef.current) {
          peerRingingRef.current = true
          setPeerRinging(true)
          playRingback()
        }
        return true
      }

      if (_event === 'answer') {
        if (!pcRef.current) return false
        if (!sameCallId(payload.callId, myCallId)) return false
        // First success wins: the redundant delivery layer (retry re-broadcast,
        // relay replay, second answer stack) can hand us the same 'answer' twice
        // for the same call. Once one answer has been claimed/applied, every
        // later one is dropped HERE — before setRemoteDescription is even reached —
        // instead of relying on the signaling-state guard or the catch below.
        const answerCallKey = String(payload.callId)
        if (handledAnswerCallIdsRef.current.has(answerCallKey)) {
          console.warn('[answer] skipping duplicate answer for callId:', answerCallKey)
          return true
        }
        // Claim this callId for the answer handshake immediately so a sibling
        // event arriving while this one is in flight is treated as a duplicate.
        handledAnswerCallIdsRef.current.add(answerCallKey)

        pcRef.current
          .setRemoteDescription(new RTCSessionDescription(payload.answer))
          .then(async () => {
            const myId = currentUserRef.current?.id
            if (myId) {
              const { data: existingCandidates, error } = await supabase
                .from('ice_candidates')
                .select('candidate')
                .eq('call_id', answerCallKey)
                .eq('to_user', myId)
              if (error) console.error('[caller] existing ICE candidates query failed:', error)
              for (const row of existingCandidates || []) {
                try {
                  const candidate = typeof row.candidate === 'string' ? JSON.parse(row.candidate) : row.candidate
                  await pcRef.current?.addIceCandidate(new RTCIceCandidate(candidate))
                } catch (_) {}
              }
            }
            for (const c of pendingCandidates.current) {
              try { await pcRef.current?.addIceCandidate(new RTCIceCandidate(c)) } catch (_) {}
            }
            pendingCandidates.current = []
            deleteCallOfferIfCaller()
            ctxStopRing()
            stopRingback()
            clearTimeout(autoHangupRef.current)
            playConnected()
            callStateRef.current = 'in-call'
            setCallState('in-call')
            startCallTimer()
            setActiveCall?.({ callType: callTypeRef.current, chatPath: window.location.pathname })
          })
          .catch((err) => {
            // Defensive: a duplicate answer that slipped past the guards must
            // not surface as an error — the connection is already stable.
            if (pcRef.current?.signalingState === 'stable' && /wrong state/i.test(err?.message)) {
              console.warn('[answer] duplicate answer ignored — connection already stable')
              return
            }
            // Genuine failure: release the claim so a later (retry) answer can
            // still complete the handshake instead of failing the call outright.
            handledAnswerCallIdsRef.current.delete(answerCallKey)
            console.error('[answer] setRemoteDescription error:', err)
          })
        return true
      }

      if (_event === 'hangup' || _event === 'decline' || _event === 'cancel') {
        if (callStateRef.current === 'idle') return false
        if (!sameCallId(payload.callId, myCallId)) return false
        // The other side declined or hung up: record it here, on the caller
        if (_event === 'decline') logCall('declined')
        else if (_event === 'hangup' && callStateRef.current === 'in-call') {
          logCall('ended', { call_duration: callDurationRef.current })
        }
        stopRingback()
        ctxStopRing()
        playEnded()
        endCallLocally()
        return true
      }

      if (_event === 'video_request' || _event === 'video_response') {
        if (!pcRef.current || !sameCallId(payload.callId, myCallId)) return false
        if (_event === 'video_request') {
          const replied = videoRepliesRef.current.get(payload.requestId)
          if (replied === undefined) setVideoRequest({ callId: payload.callId, requestId: payload.requestId })
          else ctxSendSignal(callerIdRef.current || userIdRef.current, 'video_response', { accepted: replied, callId: payload.callId })
        }
        else handleVideoResponse(payload.accepted)
        return true
      }

      // Peer switched call type mid-call — apply the new offer, answer, and
      // mirror the media change locally so both ends end up on the same type.
      if (_event === 'renegotiate') {
        if (!pcRef.current) return false
        if (!sameCallId(payload.callId, myCallId)) return false
        const pc = pcRef.current
        const hasVideo = payload.callType
          ? payload.callType === 'video'
          : /m=video/.test(payload.offer?.sdp || '')
        pc.setRemoteDescription(new RTCSessionDescription(payload.offer))
          .then(async () => {
            if (hasVideo) {
              // Peer wants video — best-effort enable our own camera too
              const track = await acquireSwitchVideoTrack()
              if (track) await setOutgoingVideo(pc, track, localStreamRef.current)
              if (track) {
                localStreamRef.current?.addTrack(track)
                setIsCamOff(false)
              }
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
            }
            updateCallType(hasVideo ? 'video' : 'voice')
            const replyTarget = callerIdRef.current || userIdRef.current
            if (replyTarget) {
              const answer = await pc.createAnswer()
              await pc.setLocalDescription(answer)
              await ctxSendSignal(replyTarget, 'renegotiate_answer', {
                answer: pc.localDescription.toJSON(),
                callId: payload.callId,
              })
            }
          })
          .catch((err) => console.error('[renegotiate] setRemoteDescription error:', err))
        return true
      }

      // Answer to our own renegotiation — finalize the type switch.
      if (_event === 'renegotiate_answer') {
        if (!pcRef.current) return false
        if (!sameCallId(payload.callId, myCallId)) return false
        const pc = pcRef.current
        if (pc.signalingState !== 'have-local-offer') return false
        pc.setRemoteDescription(new RTCSessionDescription(payload.answer))
          .then(() => {
            const pending = switchPendingRef.current
            if (pending?.target) {
              updateCallType(pending.target)
              if (pending.target === 'video') setIsCamOff(false)
            }
            switchPendingRef.current = null
            clearTimeout(switchTimeoutRef.current)
            switchingRef.current = false
            setSwitching(false)
          })
          .catch((err) => {
            console.error('[renegotiate_answer] setRemoteDescription error:', err)
            switchPendingRef.current = null
            switchingRef.current = false
            setSwitching(false)
          })
        return true
      }

      return false
    })

    return () => {
      unregister()
    }
  }

  function toggleMute() {
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !t.enabled })
    setIsMuted((m) => !m)
  }

  function toggleCam() {
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !t.enabled })
    setIsCamOff((c) => !c)
  }

  async function switchCamera() {
    if (!localStreamRef.current || !pcRef.current) return
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      const videoDevices = devices.filter((d) => d.kind === 'videoinput')
      if (videoDevices.length < 2) {
        alert('No second camera found on this device.')
        return
      }

      const currentTrack = localStreamRef.current.getVideoTracks()[0]
      const currentDeviceId = currentTrack?.getSettings()?.deviceId
      const currentIndex = videoDevices.findIndex((d) => d.deviceId === currentDeviceId)
      const nextDevice = videoDevices[(currentIndex + 1) % videoDevices.length]

      currentTrack?.stop()
      localStreamRef.current.removeTrack(currentTrack)
      await new Promise((r) => setTimeout(r, 200))

      const newStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { deviceId: { exact: nextDevice.deviceId } },
      })
      const newTrack = newStream.getVideoTracks()[0]
      if (!newTrack) return

      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video')
      if (sender) await sender.replaceTrack(newTrack)
      localStreamRef.current.addTrack(newTrack)

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null
        localVideoRef.current.srcObject = localStreamRef.current
      }
      setFacingMode((f) => (f === 'user' ? 'environment' : 'user'))
    } catch (e) {
      console.error('switchCamera error:', e?.name, e?.message)
      alert('Camera switch failed: ' + (e?.name ? `${e.name}: ` : '') + e?.message)
    }
  }

  /**
   * Switch the live call between audio and video without dropping it.
   * - To audio: stop + remove the local video track, renegotiate audio-only.
   * - To video: acquire the camera, replace/add the video track, renegotiate
   *   video+audio. Camera failure shows a toast and stays on audio.
   * The peer answers via 'renegotiate' -> 'renegotiate_answer'; the switching
   * state clears when the answer arrives (or after a 6s safety timeout).
   */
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
    const target = callerIdRef.current || userIdRef.current
    if (!request || !target) return
    videoRepliesRef.current.set(request.requestId, accepted)
    await ctxSendSignal(target, 'video_response', { accepted, callId: request.callId })
  }

  /** The other person accepted or declined our video request. */
  function handleVideoResponse(accepted) {
    if (!askingVideoRef.current) return
    askingVideoRef.current = false
    clearTimeout(switchTimeoutRef.current)
    switchingRef.current = false
    setSwitching(false)
    if (accepted) switchCallType(true)
    else setMediaNotice('Video request declined')
  }

  async function switchCallType(approved) {
    if (callStateRef.current !== 'in-call') return
    if (switchingRef.current) return
    const pc = pcRef.current
    const callId = callIdRef.current
    const target = callerIdRef.current || userIdRef.current
    if (!pc || !callId || !target) return

    const goingVideo = callTypeRef.current !== 'video'
    switchingRef.current = true
    setSwitching(true)

    // Going to video needs the other person's approval first
    if (goingVideo && approved !== true) {
      askingVideoRef.current = true
      setMediaNotice('Waiting for them to accept video…')
      // A single message can get lost, so repeat it until they answer
      const requestId = `${callId}:${Date.now()}`
      const ask = () => {
        if (askingVideoRef.current && callIdRef.current === callId) ctxSendSignal(target, 'video_request', { callId, requestId })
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
        setMediaNotice('No response to video request')
      }, 30000)
      return
    }

    try {
      if (goingVideo) {
        let videoTrack = null
        try {
          const vid = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
          videoTrack = vid.getVideoTracks()[0]
        } catch (err) {
          console.error('[switchToVideo] camera error:', err?.name, err?.message)
          setMediaNotice('Camera unavailable — staying on audio')
          return
        }
        await setOutgoingVideo(pc, videoTrack, localStreamRef.current)
        localStreamRef.current?.addTrack(videoTrack)
        videoTrack.enabled = true
        setIsCamOff(false)
        updateCallType('video')
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current
        }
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
        updateCallType('voice')
      }

      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      await ctxSendSignal(target, 'renegotiate', {
        offer: pc.localDescription.toJSON(),
        callId,
        callType: callTypeRef.current,
      })

      switchPendingRef.current = { target: callTypeRef.current, callId }
      clearTimeout(switchTimeoutRef.current)
      switchTimeoutRef.current = setTimeout(() => {
        switchingRef.current = false
        setSwitching(false)
        switchPendingRef.current = null
      }, 6000)
    } catch (err) {
      console.error('[switchCallType] error:', err)
      switchingRef.current = false
      setSwitching(false)
      switchPendingRef.current = null
    }
  }

  async function restorePendingCall(fromUserId) {
    // GlobalCallListener owns the active/incoming media path
    if (getCallStackOwner?.() === 'global') return

    const raw = sessionStorage.getItem('__pendingCall')
    if (!raw) return
    try {
      const pending = JSON.parse(raw)

      // Must have a real SDP offer — never answer with null
      if (!pending.fromUser || !pending.offer) {
        console.warn('[restorePendingCall] missing offer or fromUser — waiting for ring')
        // Keep pending so a later ring / ChatCallHost can retry once offer is stored
        if (!pending.offer) return
        sessionStorage.removeItem('__pendingCall')
        sessionStorage.removeItem('__pendingCallId')
        return
      }

      // Only restore when this chat is with the caller
      if (fromUserId && pending.fromUser !== fromUserId) {
        return
      }

      const myId = currentUserRef.current?.id
      if (!myId) {
        console.error('[restorePendingCall] currentUser not ready')
        // Re-queue for next mount
        sessionStorage.setItem('__pendingCall', raw)
        return
      }
      try {
        if (await isBlockedBetween(myId, pending.fromUser)) {
          sessionStorage.removeItem('__pendingCall')
          sessionStorage.removeItem('__pendingCallId')
          return
        }
      } catch (error) {
        console.error('[restorePendingCall] could not check caller block:', error)
        sessionStorage.removeItem('__pendingCall')
        sessionStorage.removeItem('__pendingCallId')
        return
      }

      sessionStorage.removeItem('__pendingCall')
      sessionStorage.removeItem('__pendingCallId')

      callerIdRef.current = pending.fromUser
      incomingOfferRef.current = pending.offer
      callIdRef.current = pending.callId
      updateCallType(pending.callType)

      claimCallStack?.('chat')
      const earlyBuffer = drainEarlyCandidates(pending.callId) || []

      subscribeToIceCandidates(pending.callId, myId, async (candidate) => {
        try {
          const cand = typeof candidate === 'string' ? JSON.parse(candidate) : candidate
          if (pcRef.current?.remoteDescription) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(cand))
          } else {
            pendingCandidates.current.push(cand)
          }
        } catch (err) {
          console.error('[restore] addIceCandidate error:', err)
        }
      }, 'chat')

      for (const c of earlyBuffer) {
        try {
          pendingCandidates.current.push(typeof c === 'string' ? JSON.parse(c) : c)
        } catch (_) {}
      }

      await answerCall()
    } catch (e) {
      console.error('[restorePendingCall] error:', e)
    }
  }

  return {
    callState, callType, callDuration, isMuted, isCamOff, remoteStream,
    localVideoRef, remoteVideoRef, facingMode, mediaNotice, switching,
    startCall, answerCall, declineCall, hangUp, endCallLocally,
    toggleMute, toggleCam, switchCamera, switchCallType, videoRequest, answerVideoRequest, peerRinging, setupCallListener,
    assignRemoteStream, assignLocalStream, restorePendingCall,
  }
}

export function formatTime(s) {
  const n = Math.max(0, Math.floor(Number(s) || 0))
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
}
