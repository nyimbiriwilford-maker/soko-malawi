/**
 * "Call this person?" popup, used by the chat header and the call history cards.
 */

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Phone, Video } from 'lucide-react'
import './CallMessageBubble.css'

/** Events from a portal still bubble to the message bubble in React, so stop them here. */
const stop = (e) => e.stopPropagation()

export default function CallConfirmSheet({ video, name, avatar, initial, disabled, busy, onCall, onClose }) {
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
