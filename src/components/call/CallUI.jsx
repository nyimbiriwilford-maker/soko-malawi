/**
 * Shared modern call UI primitives (Lucide icons + glass controls).
 * Used by CallOverlay, GlobalCallListener, ChatCallHost.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Phone,
  PhoneOff,
  PhoneIncoming,
  PhoneCall,
  Video,
  VideoOff,
  Mic,
  MicOff,
  SwitchCamera,
  AlertTriangle,
  Loader2,
  Circle,
  Minimize2,
  MoreHorizontal,
} from 'lucide-react'
import { playTap, playEnded } from '../../lib/callSounds'

export const CALL_GREEN = '#0F9D58'
export const CALL_GREEN_SOFT = '#22a05e'
export const CALL_RED = '#ef4444'

export function CallIcon({ name, size = 22, color = 'currentColor', strokeWidth = 2.2 }) {
  const props = { size, strokeWidth, color, 'aria-hidden': true }
  switch (name) {
    case 'phone': return <Phone {...props} />
    case 'phoneOff': return <PhoneOff {...props} />
    case 'phoneIncoming': return <PhoneIncoming {...props} />
    case 'phoneCall': return <PhoneCall {...props} />
    case 'video': return <Video {...props} />
    case 'videoOff': return <VideoOff {...props} />
    case 'mic': return <Mic {...props} />
    case 'micOff': return <MicOff {...props} />
    case 'switchCamera': return <SwitchCamera {...props} />
    case 'alert': return <AlertTriangle {...props} />
    case 'loader': return <Loader2 {...props} className="call-spin" />
    case 'live': return <Circle {...props} fill={color} strokeWidth={0} size={size * 0.55} />
    default: return <Phone {...props} />
  }
}

export function CallAvatar({ url, initial, size = 96, pulse = false }) {
  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        margin: '0 auto',
        flexShrink: 0,
      }}
    >
      {pulse && (
        <>
          <span style={{ ...rippleStyle, animationDelay: '0s' }} />
          <span style={{ ...rippleStyle, animationDelay: '0.7s' }} />
        </>
      )}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          width: size,
          height: size,
          borderRadius: '50%',
          overflow: 'hidden',
          background: `linear-gradient(145deg, ${CALL_GREEN_SOFT}, ${CALL_GREEN})`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 18px 56px rgba(15,157,88,0.45), 0 0 0 2px rgba(255,255,255,0.12)',
        }}
      >
        {url ? (
          <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <span style={{ fontSize: size * 0.38, fontWeight: 800, color: '#fff', letterSpacing: '-0.04em' }}>
            {(initial || '?').slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>
    </div>
  )
}

/** Circular glass control button — premium polished style */
export function CallControlBtn({
  onClick,
  label,
  variant = 'glass', // glass | danger | success | dangerActive
  disabled = false,
  size = 56,
  children,
  ariaLabel,
  caption,
}) {
  const bg = {
    glass: 'rgba(255,255,255,0.14)',
    danger: CALL_RED,
    success: CALL_GREEN,
    dangerActive: 'rgba(239,68,68,0.92)',
    successPulse: CALL_GREEN,
  }[variant] || 'rgba(255,255,255,0.14)'

  const shadow = {
    glass: '0 8px 28px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.06) inset',
    danger: '0 10px 36px rgba(239,68,68,0.65), 0 0 0 1px rgba(255,255,255,0.1) inset',
    success: '0 10px 36px rgba(15,157,88,0.55), 0 0 0 1px rgba(255,255,255,0.1) inset',
    dangerActive: '0 8px 28px rgba(239,68,68,0.55), 0 0 0 1px rgba(255,255,255,0.08) inset',
    successPulse: '0 10px 36px rgba(15,157,88,0.55), 0 0 0 1px rgba(255,255,255,0.1) inset',
  }[variant]

  const button = (
    <button
      type="button"
      className="call-ctrl"
      onClick={(e) => {
        if (variant === 'danger') playEnded()
        else playTap()
        onClick?.(e)
      }}
      disabled={disabled}
      aria-label={ariaLabel || label || 'Call control'}
      title={label || ariaLabel}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        border: variant === 'glass' ? '1px solid rgba(255,255,255,0.16)' : 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: bg,
        color: '#fff',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        boxShadow: shadow,
        opacity: disabled ? 0.5 : 1,
        transition: 'transform 0.15s cubic-bezier(0.16, 1, 0.3, 1), background 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease',
        animation: variant === 'successPulse' ? 'callPulse 1.6s ease-in-out infinite' : undefined,
        flexShrink: 1,
        minWidth: 44,
        minHeight: 44,
      }}
    >
      {children}
    </button>
  )

  if (!caption) return button
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      {button}
      <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.85)' }}>{caption}</span>
    </div>
  )
}

export function CallStatusPill({ children, live = false }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 9,
        background: 'rgba(11,14,20,0.75)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: 999,
        padding: '9px 18px',
        boxShadow: '0 4px 16px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.04) inset',
      }}
    >
      {live && (
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: '#4ade80',
            boxShadow: '0 0 0 3px rgba(74,222,128,0.25), 0 1px 3px rgba(0,0,0,0.3)',
            animation: 'callBlink 1.4s ease infinite',
          }}
        />
      )}
      <span style={{
        fontSize: 14,
        color: 'rgba(255,255,255,0.97)',
        fontWeight: 750,
        fontVariantNumeric: 'tabular-nums',
        letterSpacing: '-0.01em',
      }}>
        {children}
      </span>
    </div>
  )
}

export function CallTypeBadge({ isVideo }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        background: 'rgba(255,255,255,0.1)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: 999,
        padding: '5px 12px',
        color: 'rgba(255,255,255,0.8)',
        fontSize: 12,
        fontWeight: 650,
      }}
    >
      <CallIcon name={isVideo ? 'video' : 'phone'} size={14} color="rgba(255,255,255,0.85)" />
      {isVideo ? 'Video' : 'Voice'}
    </div>
  )
}

/** Full-screen dim backdrop for ring / incoming — premium polished */
export function CallShell({ children, zIndex = 3000 }) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
        background: 'radial-gradient(ellipse 65% 45% at 50% 28%, #1a3328 0%, #0B0E14 58%, #060809 100%)',
        overflow: 'hidden',
      }}
    >
      {/* Premium ambient lighting */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background:
          'radial-gradient(circle at 22% 78%, rgba(15,157,88,0.18) 0%, transparent 38%),' +
          'radial-gradient(circle at 78% 22%, rgba(26,122,74,0.12) 0%, transparent 32%)',
      }} />
      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: 440, padding: '40px 28px', textAlign: 'center' }}>
        {children}
      </div>
      <style>{CALL_KEYFRAMES}</style>
    </div>
  )
}

export function CallTitle({ children }) {
  return (
    <h2 style={{
      margin: '22px 0 10px',
      fontSize: 28,
      fontWeight: 800,
      color: '#fff',
      letterSpacing: '-0.04em',
      lineHeight: 1.15,
    }}>
      {children}
    </h2>
  )
}

export function CallSubtitle({ children }) {
  return (
    <p style={{
      margin: '0 0 10px',
      fontSize: 15,
      color: 'rgba(255,255,255,0.6)',
      fontWeight: 600,
      lineHeight: 1.45,
    }}>
      {children}
    </p>
  )
}

/** In-call bottom control bar — premium polished design */
export function InCallControls({
  isVideo,
  isMuted,
  isCamOff,
  onMute,
  onCam,
  onHangUp,
  onSwitchType,
  switching = false,
}) {
  // Responsive sizes — scale down on narrow phones so the bar never overflows.
  const btnSize = 'clamp(48px, 13vw, 60px)'
  const endBtnSize = 'clamp(54px, 15vw, 68px)'
  const iconSize = 'clamp(19px, 5vw, 23px)'
  const endIconSize = 'clamp(21px, 5.6vw, 26px)'
  const smallIconSize = 'clamp(18px, 4.8vw, 22px)'

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'clamp(18px, 6vw, 32px)',
        width: '100%',
        maxWidth: 520,
        padding: '0 clamp(10px, 3vw, 20px)',
        boxSizing: 'border-box',
        flexWrap: 'nowrap',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <CallControlBtn
          label="Mute"
          variant={isMuted ? 'dangerActive' : 'glass'}
          size={btnSize}
          onClick={onMute}
          ariaLabel={isMuted ? 'Unmute microphone' : 'Mute microphone'}
        >
          <CallIcon name={isMuted ? 'micOff' : 'mic'} size={iconSize} color="#fff" strokeWidth={2.2} />
        </CallControlBtn>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>Mute</span>
      </div>

      {isVideo && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <CallControlBtn
            label="Camera"
            variant={isCamOff ? 'dangerActive' : 'glass'}
            size={btnSize}
            onClick={onCam}
            ariaLabel={isCamOff ? 'Turn camera on' : 'Turn camera off'}
          >
            <CallIcon name={isCamOff ? 'videoOff' : 'video'} size={iconSize} color="#fff" strokeWidth={2.2} />
          </CallControlBtn>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>Camera</span>
        </div>
      )}

      {onSwitchType && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <CallControlBtn
            label={isVideo ? 'Voice' : 'Video'}
            variant="glass"
            size={btnSize}
            disabled={switching}
            onClick={onSwitchType}
            ariaLabel={switching ? 'Switching call type' : isVideo ? 'Switch to voice' : 'Ask to switch to video'}
          >
            <CallIcon name={switching ? 'loader' : isVideo ? 'phone' : 'video'} size={smallIconSize} color="#fff" strokeWidth={2.2} />
          </CallControlBtn>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>{isVideo ? 'Voice' : 'Video'}</span>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <CallControlBtn
          label="End"
          variant="danger"
          size={btnSize}
          onClick={onHangUp}
          ariaLabel="End call"
        >
          <CallIcon name="phoneOff" size={endIconSize} color="#fff" strokeWidth={2.5} />
        </CallControlBtn>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>End</span>
      </div>
    </div>
  )
}

/** Asks the user to accept or decline the other person's video request. */
export function VideoRequestPrompt({ name, onAccept, onDecline }) {
  const btn = {
    flex: 1, border: 'none', borderRadius: 999, padding: '12px 0',
    color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer',
  }
  return (
    <div
      role="alertdialog"
      aria-label="Video request"
      style={{
        position: 'fixed', left: '50%', top: '35%', transform: 'translateX(-50%)',
        width: 'min(320px, calc(100vw - 32px))', boxSizing: 'border-box',
        zIndex: 9600, padding: 18, borderRadius: 18, textAlign: 'center',
        background: 'rgba(10, 18, 14, 0.96)', border: '1px solid rgba(255,255,255,0.14)',
        boxShadow: '0 12px 40px rgba(0,0,0,0.5)', color: '#fff',
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>
        {name} wants to switch to video
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" onClick={onDecline} style={{ ...btn, background: 'rgba(255,255,255,0.14)' }}>Decline</button>
        <button type="button" onClick={onAccept} style={{ ...btn, background: CALL_GREEN }}>Accept</button>
      </div>
    </div>
  )
}

/** Screen shown to the caller until the other person answers. */
export function OutgoingCallStage({ isVideo, name, avatarUrl, avatarInitial, ringing, onCancel, onMinimize, zIndex = 3000 }) {
  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex, overflow: 'hidden', background: '#0B0E14',
        color: '#fff', fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
      }}
    >
      {avatarUrl && (
        <img src={avatarUrl} alt="" aria-hidden style={{
          position: 'absolute', inset: -40, width: 'calc(100% + 80px)', height: 'calc(100% + 80px)',
          objectFit: 'cover', filter: 'blur(40px)', opacity: 0.35,
        }} />
      )}
      <div style={{
        position: 'absolute', inset: 0,
        background: 'linear-gradient(to bottom, rgba(11,14,20,0.55), rgba(11,14,20,0.75) 55%, rgba(11,14,20,0.96))',
      }} />

      <div style={{
        position: 'relative', height: '100%', maxWidth: 440, margin: '0 auto', boxSizing: 'border-box',
        display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
        padding: 'max(20px, env(safe-area-inset-top, 20px)) 24px max(36px, env(safe-area-inset-bottom, 36px))',
      }}>
        <div style={{ width: '100%', display: 'flex', alignItems: 'center', minHeight: 44 }}>
          <div style={{ width: 44 }}>
            {onMinimize && (
              <CallControlBtn label="Minimise" variant="glass" size={44} onClick={onMinimize} ariaLabel="Minimize call and browse app">
                <Minimize2 size={20} color="#fff" strokeWidth={2.2} aria-hidden />
              </CallControlBtn>
            )}
          </div>
          <div style={{ flex: 1, fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.65)' }}>
            SokoMW {isVideo ? 'video' : 'voice'} call
          </div>
          <div style={{ width: 44 }} />
        </div>

        <div style={{ flex: 1, minHeight: 0, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <CallAvatar url={avatarUrl} initial={avatarInitial} size={128} pulse={ringing} />
          <div style={{ marginTop: 28, maxWidth: '100%', fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', overflowWrap: 'anywhere' }}>
            {name}
          </div>
          <div aria-live="polite" style={{ marginTop: 8, fontSize: 16, fontWeight: 500, color: ringing ? '#4ade80' : 'rgba(255,255,255,0.65)' }}>
            {ringing ? 'Ringing…' : 'Calling…'}
          </div>
        </div>

        <CallControlBtn caption="Cancel" label="Cancel" variant="danger" size={68} onClick={onCancel} ariaLabel="Cancel call">
          <CallIcon name="phoneOff" size={26} color="#fff" />
        </CallControlBtn>
      </div>
      <style>{CALL_KEYFRAMES}</style>
    </div>
  )
}

/** Incoming call: full screen on phones, a card in the corner on computers. */
export function IncomingCallPopup({ name, avatarUrl, isVideo, connecting, onAnswer, onDecline }) {
  const AnswerIcon = isVideo ? Video : Phone
  return (
    <div className="icp" role="alertdialog" aria-label={`Incoming call from ${name}`}>
      <div className="icp-card">
        {avatarUrl && <img className="icp-backdrop" src={avatarUrl} alt="" aria-hidden />}
        <div className="icp-person">
          <CallAvatar url={avatarUrl} initial={name?.[0]} size={112} pulse />
          <div className="icp-text">
            <div className="icp-name">{name}</div>
            <div className="icp-type">
              <AnswerIcon size={15} aria-hidden />
              {connecting ? 'Connecting…' : `Incoming ${isVideo ? 'video' : 'voice'} call`}
            </div>
          </div>
        </div>
        <div className="icp-actions">
          <button type="button" className="icp-btn icp-decline" onClick={() => { playEnded(); onDecline() }}>
            <span><PhoneOff size={26} aria-hidden /></span>
            Decline
          </button>
          <button type="button" className="icp-btn icp-answer" disabled={connecting} onClick={() => { playTap(); onAnswer() }}>
            <span>{connecting ? <Loader2 size={26} className="call-spin" aria-hidden /> : <AnswerIcon size={26} aria-hidden />}</span>
            Answer
          </button>
        </div>
      </div>
      <style>{CALL_KEYFRAMES + INCOMING_STYLES}</style>
    </div>
  )
}

const INCOMING_STYLES = `
  .icp { position: fixed; inset: 0; z-index: 10000; color: #fff; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
  .icp-card { position: relative; overflow: hidden; height: 100%; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: space-between; background: #0B0E14; padding: max(72px, env(safe-area-inset-top)) 24px max(48px, env(safe-area-inset-bottom)); }
  .icp-backdrop { position: absolute; inset: -40px; width: calc(100% + 80px); height: calc(100% + 80px); object-fit: cover; filter: blur(40px); opacity: 0.3; }
  .icp-person, .icp-actions { position: relative; }
  .icp-person { display: flex; flex-direction: column; align-items: center; gap: 24px; text-align: center; max-width: 100%; }
  .icp-name { font-size: 28px; font-weight: 700; overflow-wrap: anywhere; }
  .icp-type { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 8px; font-size: 15px; color: rgba(255,255,255,0.72); }
  .icp-actions { display: flex; justify-content: space-between; width: 100%; max-width: 280px; }
  .icp-btn { display: flex; flex-direction: column; align-items: center; gap: 10px; background: none; border: none; padding: 0; color: #fff; font: 600 13px system-ui, sans-serif; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  .icp-btn span { display: flex; align-items: center; justify-content: center; width: 70px; height: 70px; border-radius: 50%; transition: transform 0.12s ease; }
  .icp-btn:active span { transform: scale(0.92); }
  .icp-btn:disabled { cursor: default; }
  .icp-decline span { background: #EF4444; }
  .icp-answer span { background: ${CALL_GREEN}; }
  @media (min-width: 768px) {
    .icp { inset: 16px 16px auto auto; width: 360px; }
    .icp-card { height: auto; padding: 18px; gap: 18px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.12); box-shadow: 0 20px 60px rgba(0,0,0,0.45); }
    .icp-person { flex-direction: row; align-self: stretch; gap: 14px; text-align: left; }
    .icp-person > :first-child { zoom: 0.5; margin: 0; }
    .icp-text { min-width: 0; }
    .icp-name { font-size: 17px; }
    .icp-type { justify-content: flex-start; margin-top: 4px; font-size: 13px; }
    .icp-actions { max-width: none; gap: 12px; }
    .icp-btn { flex: 1; flex-direction: row; justify-content: center; gap: 8px; height: 44px; border-radius: 12px; font-size: 14px; }
    .icp-btn span { width: auto; height: auto; background: none; }
    .icp-btn span svg { width: 18px; height: 18px; }
    .icp-decline { background: #EF4444; }
    .icp-answer { background: ${CALL_GREEN}; }
  }
`

/** Keep object/callback refs stable across parent re-renders (duration ticks). */
function useStableMediaRef(videoRef) {
  const holder = useRef(videoRef)
  holder.current = videoRef
  return useCallback((el) => {
    const r = holder.current
    if (typeof r === 'function') r(el)
    else if (r && typeof r === 'object') r.current = el
  }, [])
}

/** Fullscreen in-call chrome (shared layout) */
export function InCallStage({
  isVideo,
  name,
  avatarUrl,
  avatarInitial,
  durationLabel,
  remoteVideoRef,
  localVideoRef,
  controls,
  onMinimize,
  onFlip,
  zIndex = 3000,
}) {
  // Stable callback refs — inline parent callbacks remount media every second
  const setRemoteVideo = useStableMediaRef(remoteVideoRef)
  const setLocalVideo = useStableMediaRef(localVideoRef)

  // Mirror the self preview unless the back camera is in use
  const [mirrorSelf, setMirrorSelf] = useState(true)
  const checkCamera = useCallback((e) => {
    const track = e.currentTarget.srcObject?.getVideoTracks?.()[0]
    setMirrorSelf(track?.getSettings?.().facingMode !== 'environment')
  }, [])

  // Voice calls never auto-hide; video calls auto-hide after 5s
  const [uiVisible, setUiVisible] = useState(true)
  const [moreOpen, setMoreOpen] = useState(false)
  const hideTimerRef = useRef(null)
  const containerRef = useRef(null)

  const showUI = useCallback(() => {
    setUiVisible(true)
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    if (isVideo) {
      hideTimerRef.current = setTimeout(() => setUiVisible(false), 5000)
    }
  }, [isVideo])

  useEffect(() => {
    showUI()
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    }
  }, [showUI])

  useEffect(() => {
    if (!uiVisible) setMoreOpen(false)
  }, [uiVisible])

  const handleInteraction = useCallback(() => {
    containerRef.current?.querySelectorAll('video').forEach((v) => { if (v.paused) v.play().catch(() => {}) })
    showUI()
  }, [showUI])

  return (
    <div
      ref={containerRef}
      onClick={handleInteraction}
      onTouchStart={handleInteraction}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex,
        fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
        background: '#0B0E14',
        overflow: 'hidden',
        cursor: 'pointer',
      }}
    >
      {/* Remote video — full priority */}
      <video
        ref={setRemoteVideo}
        autoPlay
        playsInline
        className="call-remote-pip-source"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          background: isVideo
            ? '#0B0E14'
            : 'radial-gradient(ellipse at center, #1a3328 0%, #0B0E14 70%)',
        }}
      />

      {/* Subtle gradients — premium scrim for readability, never obstruct face */}
      <div style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 220,
        background: 'linear-gradient(to top, rgba(11,14,20,0.96) 0%, rgba(11,14,20,0.7) 40%, rgba(11,14,20,0.2) 80%, transparent 100%)',
        pointerEvents: 'none',
        opacity: uiVisible ? 1 : 0,
        transition: 'opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
      }} />

      {/* Top info gradient — premium auto-hide */}
      <div style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 140,
        background: 'linear-gradient(to bottom, rgba(11,14,20,0.88) 0%, rgba(11,14,20,0.4) 60%, rgba(11,14,20,0.1) 85%, transparent 100%)',
        pointerEvents: 'none',
        opacity: uiVisible ? 1 : 0,
        transition: 'opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
      }} />

      {/* Self-view PiP — premium floating window */}
      {isVideo ? (
        <div className="call-self-view" style={{
          position: 'absolute',
          top: 'max(20px, env(safe-area-inset-top, 20px))',
          right: 16,
          width: 'clamp(90px, 20vw, 130px)',
          height: 'clamp(120px, 26.7vw, 173px)',
          borderRadius: 14,
          overflow: 'hidden',
          border: '2px solid rgba(255,255,255,0.18)',
          background: '#0B0E14',
          boxShadow: '0 14px 48px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.05) inset',
          zIndex: 5,
          opacity: uiVisible ? 1 : 0.3,
          transition: 'opacity 0.4s ease, transform 0.4s ease',
          transform: uiVisible ? 'scale(1)' : 'scale(0.92)',
        }}>
          <video
            ref={setLocalVideo}
            autoPlay
            playsInline
            muted
            onLoadedMetadata={checkCamera}
            onPlaying={checkCamera}
            onResize={checkCamera}
            style={{ width: '100%', height: '100%', objectFit: 'cover', transform: mirrorSelf ? 'scaleX(-1)' : 'none' }}
          />
        </div>
      ) : (
        <video ref={setLocalVideo} autoPlay playsInline muted style={{ display: 'none' }} />
      )}

      {/* Caller info — top center, premium subtle */}
      <div style={{
        position: 'absolute',
        top: 'max(20px, calc(env(safe-area-inset-top, 0px) + 20px))',
        left: 0,
        right: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 12,
        zIndex: 3,
        padding: '0 20px',
        opacity: uiVisible ? 1 : 0,
        transform: uiVisible ? 'translateY(0)' : 'translateY(-16px)',
        transition: 'opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1), transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
        pointerEvents: 'none',
      }}>
        {!isVideo && (
          <>
            <CallAvatar url={avatarUrl} initial={avatarInitial} size={96} pulse={false} />
            <div style={{
              fontSize: 24,
              fontWeight: 800,
              color: '#fff',
              textShadow: '0 3px 20px rgba(0,0,0,0.75)',
              letterSpacing: '-0.04em',
            }}>
              {name}
            </div>
          </>
        )}
        {isVideo ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            {name ? (
              <div style={{
                fontSize: 15,
                fontWeight: 700,
                color: '#fff',
                textShadow: '0 2px 14px rgba(0,0,0,0.85)',
              }}>
                {name}
              </div>
            ) : null}
            <div style={{
              fontSize: 12,
              fontWeight: 600,
              color: '#fff',
              textShadow: '0 2px 10px rgba(0,0,0,0.85)',
              fontVariantNumeric: 'tabular-nums',
            }}>
              {durationLabel}
            </div>
          </div>
        ) : (
          <CallStatusPill live>{durationLabel}</CallStatusPill>
        )}
      </div>

      {/* Secondary actions — top corner, away from the main buttons */}
      <div style={{
        position: 'absolute',
        top: 'max(20px, env(safe-area-inset-top, 20px))',
        left: 16,
        zIndex: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        opacity: uiVisible ? 1 : 0,
        transition: 'opacity 0.4s ease',
        pointerEvents: uiVisible ? 'auto' : 'none',
      }}>
        <CallControlBtn
          label="More"
          variant="glass"
          size={44}
          onClick={() => setMoreOpen((v) => !v)}
          ariaLabel="More options"
        >
          <MoreHorizontal size={20} color="#fff" strokeWidth={2.2} aria-hidden />
        </CallControlBtn>
        {moreOpen && onMinimize && (
          <CallControlBtn
            label="Minimise"
            variant="glass"
            size={44}
            onClick={() => {
              setMoreOpen(false)
              onMinimize()
            }}
            ariaLabel="Minimize call and browse app"
          >
            <Minimize2 size={20} color="#fff" strokeWidth={2.2} aria-hidden />
          </CallControlBtn>
        )}
        {moreOpen && isVideo && onFlip && (
          <div className="call-flip">
            <CallControlBtn
              label="Flip"
              variant="glass"
              size={44}
              onClick={() => {
                setMoreOpen(false)
                onFlip()
              }}
              ariaLabel="Switch camera"
            >
              <CallIcon name="switchCamera" size={20} color="#fff" strokeWidth={2.2} />
            </CallControlBtn>
          </div>
        )}
      </div>

      {/* Controls — premium bottom bar with safe area */}
      <div style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 10,
        paddingBottom: 'max(36px, calc(env(safe-area-inset-bottom, 0px) + 16px))',
        paddingTop: 24,
        display: 'flex',
        justifyContent: 'center',
        opacity: uiVisible ? 1 : 0,
        transform: uiVisible ? 'translateY(0)' : 'translateY(24px)',
        transition: 'opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1), transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
        pointerEvents: uiVisible ? 'auto' : 'none',
      }}>
        {controls}
      </div>
      <style>{CALL_KEYFRAMES}</style>
    </div>
  )
}

const rippleStyle = {
  position: 'absolute',
  inset: -10,
  borderRadius: '50%',
  border: '2px solid rgba(15,157,88,0.45)',
  animation: 'callRipple 2s ease-out infinite',
  pointerEvents: 'none',
}

export const CALL_KEYFRAMES = `
  .call-remote-pip-source { object-fit: cover; }
  @media (orientation: landscape) {
    .call-remote-pip-source { object-fit: contain; }
  }
  @media (min-width: 768px) {
    .call-self-view { width: 200px !important; height: 130px !important; }
  }
  @media (hover: hover) and (pointer: fine) {
    .call-flip { display: none !important; }
  }
  @keyframes callRipple {
    0% { transform: scale(1); opacity: 0.7; }
    100% { transform: scale(1.9); opacity: 0; }
  }
  @keyframes callPulse {
    0%, 100% { transform: scale(1); box-shadow: 0 10px 36px rgba(15,157,88,0.55); }
    50% { transform: scale(1.06); box-shadow: 0 12px 44px rgba(15,157,88,0.8); }
  }
  @keyframes callBlink {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.35; }
  }
  @keyframes callSpin {
    to { transform: rotate(360deg); }
  }
  .call-spin { animation: callSpin 0.8s linear infinite; }
  .call-ctrl:hover:not(:disabled) {
    transform: scale(1.08);
  }
  .call-ctrl:active:not(:disabled) {
    transform: scale(0.94);
  }
  .call-btn:active { transform: scale(0.96); }

  @media (hover: hover) {
    .call-ctrl:hover:not(:disabled) {
      transform: scale(1.08);
      box-shadow: 0 12px 40px rgba(0,0,0,0.6);
    }
  }

  @media (max-width: 640px) {
    .call-ctrl {
      -webkit-tap-highlight-color: transparent;
    }
  }
`
