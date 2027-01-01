import { shopPicture } from '../utils/shopIdentity'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useCall } from '../context/CallContext'
import { IncomingCallPopup } from './call/CallUI'

export default function FloatingIncomingCall() {
  const { incomingCall, callUiMode, incomingActionsRef } = useCall()
  const [remoteAvatar, setRemoteAvatar] = useState(null)
  const [connecting, setConnecting] = useState(false)

  const fromUser = incomingCall?.fromUser

  useEffect(() => {
    setConnecting(false)
  }, [incomingCall?.callId])

  const incomingName = incomingCall?.fromName || incomingCall?.callerName
  useEffect(() => {
    if (!fromUser) { setRemoteAvatar(null); return }
    let cancelled = false
    shopPicture(fromUser, incomingName).then(async shop => {
      const url = shop ? shop.logo_url
        : (await supabase.from('profiles').select('avatar_url').eq('id', fromUser).maybeSingle()).data?.avatar_url
      if (!cancelled) setRemoteAvatar(url || null)
    }).catch(() => {})
    return () => { cancelled = true }
  }, [fromUser, incomingName])

  if (!incomingCall || callUiMode !== 'hidden') return null

  const callerName = incomingCall.fromName || incomingCall.callerName || 'Unknown'
  const callType = incomingCall.callType || 'voice'
  const isVideo = callType === 'video'
  const avatarSrc = remoteAvatar

  function handleAnswer() {
    setConnecting(true)
    incomingActionsRef.current?.answer?.()
  }
  function handleDecline() {
    incomingActionsRef.current?.decline?.()
  }

  return (
    <IncomingCallPopup
      name={callerName}
      avatarUrl={avatarSrc}
      isVideo={isVideo}
      connecting={connecting}
      onAnswer={handleAnswer}
      onDecline={handleDecline}
    />
  )
}
