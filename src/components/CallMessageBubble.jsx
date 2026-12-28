/**
 * In-thread call history card. Tapping it asks before calling.
 */

import { useRef, useState } from 'react'
import { Phone, PhoneIncoming, PhoneMissed, PhoneOff, PhoneOutgoing, Video } from 'lucide-react'
import { formatTime } from '../hooks/useWebRTC'
import { useCall } from '../context/CallContext'
import { describeCall } from '../utils/callLog'
import { useChatCallApi } from './ChatCallHost'
import CallConfirmSheet from './CallConfirmSheet'
import './CallMessageBubble.css'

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
