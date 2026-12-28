/**
 * In-thread call history card. Tapping it asks before calling.
 */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Phone, PhoneIncoming, PhoneMissed, PhoneOff, PhoneOutgoing, Video } from 'lucide-react'
import { formatTime } from '../hooks/useWebRTC'
import { useCall } from '../context/CallContext'
import { describeCall } from '../utils/callLog'
import { useChatCallApi } from './ChatCallHost'
import './CallMessageBubble.css'

/** Events from a portal still bubble to the message bubble in React, so stop them here. */
const stop = (e) => e.stopPropagation()

function CallConfirmSheet({ video, name, avatar, initial, disabled, busy, onCall, onClose }) {
  const cancelRef = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    cancelRef.current?.focus()
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      opener?.focus?.({ preventScroll: true })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const TypeIcon = video ? Video : Phone
  const OtherIcon = video ? Phone : Video

  return createPortal(
    <div
      className="call-sheet-backdrop"
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}
      onPointerDown={stop}
      onPointerMove={stop}
      onPointerUp={stop}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}
      onKeyDown={stop}
    >
      <div className="call-sheet" role="dialog" aria-modal="true" aria-labelledby="call-sheet-title">
        <div className="call-sheet-grip" aria-hidden />
        <div className="call-sheet-avatar">
          {avatar ? <img src={avatar} alt="" /> : <span>{initial}</span>}
          <i aria-hidden><TypeIcon size={14} strokeWidth={2.4} /></i>
        </div>
        <h3 id="call-sheet-title">{video ? 'Video call' : 'Call'} {name}?</h3>
        <p>
          {busy
            ? 'You are already on a call.'
            : `This starts a ${video ? 'video' : 'voice'} call over the internet.`}
        </p>
        <div className="call-sheet-actions">
          <button ref={cancelRef} type="button" className="call-sheet-cancel" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="call-sheet-go" disabled={disabled} onClick={() => onCall(video ? 'video' : 'voice')}>
            <TypeIcon size={16} strokeWidth={2.3} aria-hidden />
            Call
          </button>
        </div>
        <button type="button" className="call-sheet-alt" disabled={disabled} onClick={() => onCall(video ? 'voice' : 'video')}>
          <OtherIcon size={14} strokeWidth={2.3} aria-hidden />
          {video ? 'Voice call instead' : 'Video call instead'}
        </button>
      </div>
    </div>,
    document.body,
  )
}

/**
 * @param {object} props
 * @param {object} props.msg
 * @param {boolean} props.isMine
 */
export default function CallMessageBubble({ msg, isMine }) {
  const api = useChatCallApi()
  const { activeCall } = useCall() || {}
  const [open, setOpen] = useState(false)
  const press = useRef(null)

  const myId = isMine ? msg.from_user : msg.to_user
  const call = describeCall(msg, myId)
  if (!call) return null

  const busy = Boolean((activeCall && activeCall.status !== 'idle') || (api?.callState && api.callState !== 'idle'))

  let Icon = call.video ? Video : Phone
  if (msg.call_status === 'declined') Icon = PhoneOff
  else if (!call.video) {
    if (call.tone === 'danger') Icon = PhoneMissed
    else if (call.outgoing === true) Icon = PhoneOutgoing
    else if (call.outgoing === false) Icon = PhoneIncoming
  }
  const ActionIcon = call.video ? Video : Phone

  let detail = call.detail
  if (detail === undefined) detail = call.duration ? formatTime(call.duration) : 'Connected'
  if (call.hint) detail = `${detail} · ${call.hint}`

  // Inside selection mode the tap belongs to the message bubble
  const show = (e) => {
    if (e.currentTarget.closest('.msg-row.is-selecting')) return
    e.stopPropagation()
    setOpen(true)
  }

  return (
    <>
      <div
        className={`call-card is-${call.tone}${isMine ? ' is-mine' : ''}`}
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-label={`${call.title}, ${detail}. Call ${api?.otherName || ''}`}
        onPointerDown={(e) => { press.current = { x: e.clientX, y: e.clientY, t: e.timeStamp } }}
        onClick={(e) => {
          const p = press.current
          press.current = null
          // A long-press or swipe on the card is not a tap
          if (p && (e.timeStamp - p.t > 400 || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10)) {
            e.stopPropagation()
            return
          }
          show(e)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          show(e)
        }}
      >
        <span className="call-card-icon">
          <Icon size={18} strokeWidth={2.2} aria-hidden />
        </span>
        <span className="call-card-text">
          <span className="call-card-title">{call.title}</span>
          <span className="call-card-detail">{detail}</span>
        </span>
        <span className="call-card-action" aria-hidden>
          <ActionIcon size={16} strokeWidth={2.3} />
        </span>
      </div>
      {open && (
        <CallConfirmSheet
          video={call.video}
          name={api?.otherName || 'this person'}
          avatar={api?.otherAvatar}
          initial={api?.otherInitial}
          busy={busy}
          disabled={busy || !api?.startCall}
          onClose={() => setOpen(false)}
          onCall={(type) => { setOpen(false); api.startCall(type) }}
        />
      )}
    </>
  )
}
