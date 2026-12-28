import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Archive, Ban, CheckCheck, ListChecks, Settings, ShieldCheck } from 'lucide-react'

const ICON_PROPS = { size: 18, strokeWidth: 1.75 }

export default function ChatListMenu({
  anchorRef,
  unreadCount,
  busy,
  onClose,
  onMarkAllRead,
  onSelectChats,
  onArchivedChats,
  onBlockedUsers,
  onChatSettings,
  onSafetyCentre,
}) {
  const [position, setPosition] = useState({ top: 64, right: 16 })
  const dragStart = useRef(null)
  const dragDistance = useRef(0)
  const [dragY, setDragY] = useState(0)

  useLayoutEffect(() => {
    const place = () => {
      if (window.innerWidth < 900) return
      const rect = anchorRef?.current?.getBoundingClientRect()
      if (!rect) return
      setPosition({
        top: Math.round(rect.bottom + 6),
        right: Math.max(8, Math.round(window.innerWidth - rect.right)),
      })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [anchorRef])

  useEffect(() => {
    const onKeyDown = event => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  function startTouch(event) {
    if (window.innerWidth >= 900 || event.target?.closest?.('button')) return
    dragStart.current = event.touches[0].clientY
  }

  function moveTouch(event) {
    if (dragStart.current == null) return
    const distance = event.touches[0].clientY - dragStart.current
    if (distance <= 0) return
    dragDistance.current = distance
    setDragY(distance)
  }

  function endTouch() {
    if (dragStart.current == null) return
    const shouldClose = dragDistance.current > 70
    dragStart.current = null
    dragDistance.current = 0
    setDragY(0)
    if (shouldClose) onClose()
  }

  return createPortal(
    <>
      <style>{CSS}</style>
      <div
        className="clm-scrim"
        onClick={onClose}
        role="presentation"
      >
        <div
          className="clm-menu"
          style={{
            '--clm-top': `${position.top}px`,
            '--clm-right': `${position.right}px`,
            ...(dragY ? { transform: `translateY(${dragY}px)`, transition: 'none' } : null),
          }}
          onClick={event => event.stopPropagation()}
          onTouchStart={startTouch}
          onTouchMove={moveTouch}
          onTouchEnd={endTouch}
          onTouchCancel={endTouch}
          role="menu"
          aria-label="Chat list options"
        >
          <div className="clm-handle" aria-hidden="true" />
          <div className="clm-list">
            <button
              type="button"
              className="clm-row"
              role="menuitem"
              disabled={busy || unreadCount === 0}
              onClick={onMarkAllRead}
            >
              <CheckCheck {...ICON_PROPS} />
              <span>{busy ? 'Marking as read…' : 'Mark all as read'}</span>
            </button>
            <button
              type="button"
              className="clm-row"
              role="menuitem"
              onClick={onSelectChats}
            >
              <ListChecks {...ICON_PROPS} />
              <span>Select chats</span>
            </button>
            <div className="clm-divider" role="separator" />
            <button
              type="button"
              className="clm-row"
              role="menuitem"
              onClick={onArchivedChats}
            >
              <Archive {...ICON_PROPS} />
              <span>Archived chats</span>
            </button>
            <button
              type="button"
              className="clm-row"
              role="menuitem"
              onClick={onBlockedUsers}
            >
              <Ban {...ICON_PROPS} />
              <span>Blocked users</span>
            </button>
            <div className="clm-divider" role="separator" />
            <button
              type="button"
              className="clm-row"
              role="menuitem"
              onClick={onChatSettings}
            >
              <Settings {...ICON_PROPS} />
              <span>Chat settings</span>
            </button>
            <div className="clm-divider" role="separator" />
            <button
              type="button"
              className="clm-row"
              role="menuitem"
              onClick={onSafetyCentre}
            >
              <ShieldCheck {...ICON_PROPS} />
              <span>Safety centre</span>
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body
  )
}

const CSS = `
.clm-scrim{position:fixed;inset:0;z-index:1400;background:rgba(10,16,12,.16);font-family:system-ui,-apple-system,sans-serif}
.clm-menu{position:fixed;top:var(--clm-top,64px);right:var(--clm-right,16px);width:220px;max-width:calc(100vw - 16px);box-sizing:border-box;overflow:hidden;background:#fff;border:1px solid #e6ece8;border-radius:14px;box-shadow:0 8px 24px rgba(10,16,12,.10);color:#0f1410;font-family:inherit;animation:clmIn .14s ease-out}
.clm-handle{display:none}
.clm-list{padding:6px 0}
.clm-row{display:flex;align-items:center;gap:12px;width:100%;height:46px;padding:0 16px;border:0;background:transparent;color:#1c2620;font:inherit;font-size:14.5px;font-weight:500;text-align:left;cursor:pointer}
.clm-row:hover{background:#f5f7f6}
.clm-row:active{background:#eef2f0}
.clm-row:disabled{opacity:.5;cursor:default}
.clm-row svg{flex-shrink:0;color:#17734a}
.clm-divider{height:1px;margin:4px 12px;background:#e8ecea}
@keyframes clmIn{from{opacity:0;transform:translateY(-4px) scale(.98)}}
@keyframes clmUp{from{opacity:0;transform:translateY(20px)}}
@media(max-width:899px){
  .clm-scrim{display:flex;align-items:flex-end;background:rgba(10,16,12,.32)}
  .clm-menu{top:auto;right:0;left:0;bottom:0;width:100%;max-width:none;max-height:85dvh;overflow-y:auto;border:0;border-radius:20px 20px 0 0;box-shadow:0 -4px 18px rgba(10,16,12,.08);padding:8px 0 calc(10px + env(safe-area-inset-bottom,0px));animation:clmUp .18s ease-out}
  .clm-handle{display:block;width:36px;height:4px;margin:2px auto 8px;border-radius:999px;background:#d7dfdb}
}
@media(prefers-reduced-motion:reduce){.clm-menu{animation:none !important}}
`
