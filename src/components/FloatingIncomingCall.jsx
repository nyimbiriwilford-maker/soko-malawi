import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useCall } from '../context/CallContext'
import { T } from '../constants/tokens'
import { Phone, PhoneOff, Video } from 'lucide-react'

export default function FloatingIncomingCall() {
  const { incomingCall, callUiMode, incomingActionsRef } = useCall()
  const [remoteAvatar, setRemoteAvatar] = useState(null)
  const [connecting, setConnecting] = useState(false)

  const fromUser = incomingCall?.fromUser

  useEffect(() => {
    setConnecting(false)
  }, [incomingCall?.callId])

  useEffect(() => {
    if (!fromUser) { setRemoteAvatar(null); return }
    let cancelled = false
    supabase.from('profiles').select('avatar_url').eq('id', fromUser).maybeSingle()
      .then(({ data }) => { if (!cancelled) setRemoteAvatar(data?.avatar_url || null) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [fromUser])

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
    <div className="fic-overlay" role="alert" aria-live="assertive">
      <div className="fic-card">
        <div className="fic-avatar">
          {avatarSrc ? (
            <img src={avatarSrc} alt="" className="fic-avatar-img" />
          ) : (
            <div className="fic-avatar-placeholder">
              {(callerName || '?')[0].toUpperCase()}
            </div>
          )}
        </div>
        <div className="fic-name">{callerName}</div>
        <div className="fic-type">
          {isVideo ? <Video size={16} strokeWidth={2.5} /> : <Phone size={16} strokeWidth={2.5} />}
          {isVideo ? 'Incoming video call' : 'Incoming voice call'}
        </div>
        <div className="fic-actions">
          <button
            onClick={handleDecline}
            aria-label="Decline call"
            className="fic-btn fic-decline"
          >
            <span className="fic-circle"><PhoneOff size={22} strokeWidth={2.5} color="#fff" /></span>
            <span>Decline</span>
          </button>
          <button
            onClick={handleAnswer}
            disabled={connecting}
            aria-label={isVideo ? 'Answer video call' : 'Answer call'}
            className="fic-btn fic-answer"
          >
            <span className="fic-circle">
              {isVideo ? <Video size={22} strokeWidth={2.5} color="#fff" /> : <Phone size={22} strokeWidth={2.5} color="#fff" />}
            </span>
            <span>{connecting ? 'Wait…' : 'Answer'}</span>
          </button>
        </div>
      </div>
      <style>{`
        .fic-overlay {
          position: fixed;
          inset: 0;
          z-index: 10000;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #0B0E14;
          font-family: ${T.font};
          animation: floatFadeIn 0.25s ease-out;
        }
        .fic-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
          padding: 32px 24px;
          text-align: center;
        }
        .fic-avatar { width: 120px; height: 120px; border-radius: 50%; overflow: hidden; flex-shrink: 0; }
        .fic-avatar-img { width: 100%; height: 100%; object-fit: cover; }
        .fic-avatar-placeholder {
          width: 100%; height: 100%;
          border-radius: 50%;
          background: linear-gradient(135deg, ${T.green}, ${T.greenD});
          color: #fff;
          display: flex; align-items: center; justify-content: center;
          font-size: 48px; font-weight: 700;
        }
        .fic-name { font-size: 24px; font-weight: 800; color: #fff; }
        .fic-type { font-size: 15px; color: rgba(255,255,255,0.7); display: flex; align-items: center; gap: 8px; }
        .fic-actions { display: flex; gap: 40px; margin-top: 24px; }
        .fic-btn {
          display: flex; flex-direction: column; align-items: center; gap: 8px;
          background: none; border: none; padding: 0; cursor: pointer;
          color: #fff; font-family: inherit; font-size: 13px; font-weight: 600;
        }
        .fic-btn:disabled { opacity: 0.6; cursor: default; }
        .fic-circle { width: 64px; height: 64px; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
        .fic-decline .fic-circle { background: ${T.red}; }
        .fic-answer .fic-circle { background: ${T.green}; animation: callPulse 2s ease-in-out infinite; }
        @media (min-width: 768px) {
          .fic-overlay { align-items: flex-start; justify-content: flex-end; background: transparent; padding: 16px; pointer-events: none; }
          .fic-card { pointer-events: auto; width: 280px; box-sizing: border-box; padding: 20px; gap: 8px; background: ${T.white}; border-radius: 16px; box-shadow: ${T.shadowMd}; border: 1px solid ${T.gray200}; }
          .fic-name { color: ${T.gray900}; font-size: 15px; }
          .fic-type { color: ${T.gray600}; font-size: 13px; }
          .fic-avatar { width: 56px; height: 56px; }
          .fic-avatar-placeholder { font-size: 22px; }
          .fic-actions { gap: 32px; margin-top: 8px; }
          .fic-btn { color: ${T.gray900}; font-size: 12px; gap: 4px; }
          .fic-circle { width: 48px; height: 48px; }
        }
        @keyframes floatFadeIn {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes callPulse {
          0%, 100% { transform: scale(1); box-shadow: 0 4px 16px rgba(15,157,88,0.35); }
          50% { transform: scale(1.04); box-shadow: 0 4px 24px rgba(15,157,88,0.55); }
        }
      `}</style>
    </div>
  )
}
