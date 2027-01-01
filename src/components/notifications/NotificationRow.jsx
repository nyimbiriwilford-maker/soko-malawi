import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { describe, getStyle, shortTime } from './content'

const SWIPE_DELETE = 96

export default function NotificationRow({ group, profiles, image, actions, onOpen, onDelete }) {
  const [dx, setDx] = useState(0)
  const start = useRef(null)
  const swiped = useRef(false)

  const n = group.latest
  const unread = !n.read
  const profile = n.data?.shop_name
    ? { full_name: n.data.shop_name, avatar_url: n.data.shop_logo }
    : profiles[group.actorIds[0]]
  const { name, text, preview } = describe(group, profiles)
  const [Icon, color] = getStyle(n.type)

  const onTouchStart = (e) => {
    swiped.current = false
    start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  const onTouchMove = (e) => {
    if (!start.current) return
    const x = e.touches[0].clientX - start.current.x
    const y = e.touches[0].clientY - start.current.y
    if (x < -10 && Math.abs(x) > Math.abs(y)) {
      swiped.current = true
      setDx(x)
    }
  }
  const onTouchEnd = () => {
    start.current = null
    if (dx < -SWIPE_DELETE) onDelete()
    setDx(0)
  }

  return (
    <li className={`nt-item${unread ? ' is-unread' : ''}${n.type?.startsWith('deal_') ? ' is-deal' : ''}`}>
      {dx < 0 && <span className="nt-swipe-label" aria-hidden="true">Delete</span>}
      <div
        className="nt-row"
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <button type="button" className="nt-main" onClick={() => { if (!swiped.current) onOpen() }}>
          <span className="nt-avatar">
            {profile?.avatar_url
              ? <img src={profile.avatar_url} alt="" loading="lazy" />
              : profile?.full_name
                ? <b>{profile.full_name[0].toUpperCase()}</b>
                : <Icon size={20} color={color} />}
            {profile && (
              <span className="nt-badge" style={{ background: color }}>
                <Icon size={11} strokeWidth={2.5} />
              </span>
            )}
          </span>

          <span className="nt-body">
            <span className="nt-text">
              {name && <strong>{name} </strong>}
              {text}
            </span>
            {preview && <span className="nt-preview">{preview}</span>}
            <time className="nt-time" dateTime={n.created_at}>{shortTime(n.created_at)}</time>
          </span>

          {image && <img className="nt-thumb" src={image} alt="" loading="lazy" />}
          {unread && <span className="nt-dot" aria-label="Unread" />}
        </button>

        <button type="button" className="nt-delete" aria-label="Delete notification" onClick={onDelete}>
          <X size={15} />
        </button>

        {actions.length > 0 && (
          <div className="nt-actions">
            {actions.map((a) => (
              <button
                key={a.label}
                type="button"
                className={`nt-btn${a.primary ? ' nt-btn-primary' : ''}`}
                disabled={a.disabled}
                onClick={a.onClick}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  )
}
