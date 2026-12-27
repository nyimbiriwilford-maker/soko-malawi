import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Reply,
  Copy,
  Forward,
  Pencil,
  Timer,
  Trash2,
  Download,
  Maximize2,
  RotateCcw,
  Eye,
  ChevronLeft,
  CheckSquare,
  Flag,
  Pin,
  PinOff,
} from 'lucide-react'

const DANGER = { color: '#e5484d' }

export default function MessageActions({
  msg,
  mode,
  setMode,
  onClose,
  reactions,
  currentUser,
  quickReactions,
  onReact,
  onReply,
  onCopy,
  canForward,
  onForward,
  onOpenMedia,
  previewSrc,
  onEdit,
  onSelect,
  onReport,
  isReported,
  onPin,
  isPinned,
  onDeleteMe,
  onDeleteEveryone,
  onSetTimer,
  onRetry,
  text,
  hasText,
  canEdit,
  showTimer,
  isMine,
}) {
  const menuRef = useRef(null)
  const dragStart = useRef(null)
  const dragRef = useRef(0)
  const [pos, setPos] = useState({ left: 0, top: 0 })
  const [dragY, setDragY] = useState(0)

  useLayoutEffect(() => {
    const place = () => {
      const el = document.getElementById(`msg-bubble-${msg.id}`)
      const menu = menuRef.current
      const W = 240
      const H = menu?.offsetHeight || 320
      const vw = window.innerWidth
      const vh = window.innerHeight
      const gap = 12
      let left
      let top
      if (el) {
        const r = el.getBoundingClientRect()
        left = r.right + gap + W <= vw - 8 ? r.right + gap : r.left - gap - W
        top = r.top
      } else {
        left = vw - W - 16
        top = vh / 2 - H / 2
      }
      left = Math.max(8, Math.min(vw - W - 8, left))
      top = Math.max(8, Math.min(vh - H - 8, top))
      setPos({ left, top })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [msg.id, mode])

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const canDownload = !!msg.media_url && ['image', 'video', 'audio', 'file'].includes(msg.media_type)
  const mediaLabel = msg.media_type === 'image' ? 'Photo'
    : msg.media_type === 'video' ? 'Video'
      : msg.media_type === 'audio' ? 'Voice note'
        : msg.media_type === 'file' ? 'File'
          : msg.media_type === 'offer' ? 'Price offer'
            : msg.call_type ? 'Call' : 'Message'
  const preview = text || mediaLabel

  const handleDownload = () => {
    const url = msg.media_url
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = decodeURIComponent(url.split('?')[0].split('/').pop() || 'download')
    a.rel = 'noreferrer'
    document.body.appendChild(a)
    a.click()
    a.remove()
    onClose()
  }

  const startTouch = e => {
    if (e.touches.length !== 1) return
    if (menuRef.current && menuRef.current.scrollTop > 0) return
    dragStart.current = e.touches[0].clientY
    dragRef.current = 0
  }
  const moveTouch = e => {
    if (dragStart.current == null) return
    const dy = e.touches[0].clientY - dragStart.current
    if (dy <= 0) return
    dragRef.current = dy
    setDragY(dy)
  }
  const endTouch = () => {
    if (dragStart.current == null) return
    dragStart.current = null
    if (dragRef.current > 70) onClose()
    else {
      dragRef.current = 0
      setDragY(0)
    }
  }

  const active = emoji => (reactions?.[msg.id]?.[emoji] || []).includes(currentUser?.id)

  return (
    <div className="ma-overlay" onClick={onClose} role="presentation">
      <div
        ref={menuRef}
        className="ma-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Message actions"
        onClick={e => e.stopPropagation()}
        onTouchStart={startTouch}
        onTouchMove={moveTouch}
        onTouchEnd={endTouch}
        onTouchCancel={endTouch}
        style={{
          '--ma-x': `${pos.left}px`,
          '--ma-y': `${pos.top}px`,
          ...(dragY ? { transform: `translateY(${dragY}px)`, transition: 'none' } : null),
        }}
      >
        <style>{CSS}</style>
        <div className="ma-grab" aria-hidden="true" />
        <div className="ma-preview">
          {msg.media_type === 'image' && previewSrc && <img src={previewSrc} alt="" />}
          <span>{preview}</span>
        </div>

        <div className="ma-rx-row">
          {quickReactions.map(emoji => (
            <button
              key={emoji}
              type="button"
              className={`ma-rx-btn${active(emoji) ? ' is-active' : ''}`}
              aria-pressed={active(emoji)}
              onClick={() => onReact(msg, emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>

        {mode === 'main' && (
          <>
            <div className="ma-quick-row">
              <button type="button" className="ma-quick" onClick={onReply} aria-label="Reply">
                <Reply size={20} /><span>Reply</span>
              </button>
              {hasText && (
                <button type="button" className="ma-quick" onClick={onCopy} aria-label="Copy">
                  <Copy size={20} /><span>Copy</span>
                </button>
              )}
              {canForward && (
                <button type="button" className="ma-quick" onClick={onForward} aria-label="Forward">
                  <Forward size={20} /><span>Forward</span>
                </button>
              )}
            </div>

            <div className="ma-list">
              {msg.media_url && onOpenMedia && (
                <button type="button" className="ma-row" onClick={onOpenMedia}>
                  <Maximize2 size={16} /><span>Open media</span>
                </button>
              )}
              {canDownload && (
                <button type="button" className="ma-row" onClick={handleDownload}>
                  <Download size={16} /><span>Download</span>
                </button>
              )}
              {canEdit && (
                <button type="button" className="ma-row" onClick={onEdit}>
                  <Pencil size={16} /><span>Edit</span>
                </button>
              )}
              {showTimer && (
                <button type="button" className="ma-row" onClick={() => setMode('timer')}>
                  <Timer size={16} /><span>Auto-delete timer</span>
                </button>
              )}
              {msg._status === 'failed' && onRetry && (
                <button type="button" className="ma-row" onClick={onRetry}>
                  <RotateCcw size={16} /><span>Retry send</span>
                </button>
              )}
              {onPin && (
                <button type="button" className="ma-row" onClick={onPin}>
                  {isPinned ? <PinOff size={16} /> : <Pin size={16} />}
                  <span>{isPinned ? 'Unpin message' : 'Pin message'}</span>
                </button>
              )}
              {onReport && (
                <button type="button" className="ma-row" onClick={onReport} disabled={isReported} style={isReported ? { opacity: 0.5, cursor: 'default' } : undefined}>
                  <Flag size={16} /><span>{isReported ? 'Already reported' : 'Report message'}</span>
                </button>
              )}
              {onSelect && (
                <button type="button" className="ma-row" onClick={onSelect}>
                  <CheckSquare size={16} /><span>Select</span>
                </button>
              )}
              <div className="ma-divider" />
              <button type="button" className="ma-row is-danger" style={DANGER} onClick={() => setMode('delete')}>
                <Trash2 size={16} /><span>Delete</span>
              </button>
            </div>
          </>
        )}

        {mode === 'delete' && (
          <div className="ma-sub">
            <div className="ma-sub-title">Delete message</div>
            <p className="ma-sub-note">Choose who should no longer see this message.</p>
            <div className="ma-list">
              <button type="button" className="ma-row" onClick={onDeleteMe}>
                <Eye size={16} /><span>Delete for me</span>
              </button>
              {isMine && (
                <button type="button" className="ma-row is-danger" style={DANGER} onClick={onDeleteEveryone}>
                  <Trash2 size={16} /><span>Delete for everyone</span>
                </button>
              )}
            </div>
            <button type="button" className="ma-back" onClick={() => setMode('main')}>
              <ChevronLeft size={16} /> Back
            </button>
          </div>
        )}

        {mode === 'timer' && (
          <div className="ma-sub">
            <div className="ma-sub-title">Auto-delete</div>
            <p className="ma-sub-note">This message will disappear for both of you after the time you pick.</p>
            <div className="ma-list">
              {[
                { label: '1 hour', ms: 3600000 },
                { label: '24 hours', ms: 86400000 },
                { label: '7 days', ms: 604800000 },
                { label: 'Off', ms: null },
              ].map(opt => (
                <button key={opt.label} type="button" className="ma-row" onClick={() => onSetTimer(opt.ms)}>
                  <Timer size={16} /><span>{opt.label}</span>
                </button>
              ))}
            </div>
            <button type="button" className="ma-back" onClick={() => setMode('main')}>
              <ChevronLeft size={16} /> Back
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

const CSS = `
.ma-overlay{position:fixed;inset:0;z-index:1200}
.ma-menu{position:fixed;left:var(--ma-x);top:var(--ma-y);width:240px;max-height:calc(100dvh - 16px);overflow-y:auto;box-sizing:border-box;padding:10px;background:#fff;border:1px solid #e8ecea;border-radius:16px;box-shadow:0 16px 40px rgba(10,16,12,.18);color:#0f1410;animation:maIn .16s ease-out}
.ma-grab{display:none}
.ma-preview{display:none}
.ma-rx-row{display:flex;justify-content:space-between;gap:2px;padding:2px 0 8px}
.ma-rx-btn{width:34px;height:34px;border:0;border-radius:50%;background:transparent;font-size:19px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:background .12s,transform .12s}
.ma-rx-btn:hover{background:#eef2f0;transform:scale(1.08)}
.ma-rx-btn.is-active{background:#e7f4ec;box-shadow:inset 0 0 0 1.5px #17734a}
.ma-quick-row{display:flex;gap:6px;padding-bottom:8px}
.ma-quick{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;border:0;border-radius:12px;padding:8px 4px;background:#f5f7f6;color:#3f4a43;font:inherit;font-size:11px;font-weight:600;cursor:pointer}
.ma-quick:hover{background:#eef2f0;color:#17734a}
.ma-list{display:flex;flex-direction:column}
.ma-row{display:flex;align-items:center;gap:10px;width:100%;border:0;border-radius:10px;padding:9px 8px;background:transparent;color:#1c2620;font:inherit;font-size:13.5px;font-weight:500;text-align:left;cursor:pointer}
.ma-row:hover{background:#f3f6f4}
.ma-row.is-danger{color:#e5484d}
.ma-row.is-danger:hover{background:#fdeeee}
.ma-divider{height:1px;margin:4px 6px;background:#e8ecea}
.ma-sub{padding-top:2px}
.ma-sub-title{font-size:15px;font-weight:800;padding:0 8px 4px}
.ma-sub-note{font-size:12.5px;color:#6b7a70;line-height:1.45;margin:0 8px 10px}
.ma-back{display:flex;align-items:center;gap:4px;border:0;border-radius:10px;padding:8px;background:transparent;color:#4b5a51;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.ma-back:hover{background:#f3f6f4}
@keyframes maIn{from{opacity:0;transform:scale(.96) translateY(4px)}}
@media(max-width:899px){
  .ma-overlay{display:flex;align-items:flex-end;background:rgba(10,16,12,.45)}
  .ma-menu{position:relative;left:auto;top:auto;width:100%;max-height:80vh;border-radius:20px 20px 0 0;border-bottom:0;padding:8px 12px calc(12px + env(safe-area-inset-bottom,0px));animation:maUp .2s ease-out}
  .ma-grab{display:block;width:38px;height:4px;margin:2px auto 10px;border-radius:2px;background:#d7dfdb}
  .ma-preview{display:flex;align-items:center;gap:10px;margin:0 2px 10px;padding:8px 10px;border-radius:12px;background:#f5f7f6;color:#4b5a51;font-size:12.5px;line-height:1.4;min-width:0}
  .ma-preview img{width:40px;height:40px;flex-shrink:0;border-radius:8px;object-fit:cover}
  .ma-preview span{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  .ma-rx-btn{width:42px;height:42px;font-size:22px}
}
@keyframes maUp{from{opacity:0;transform:translateY(24px)}}
@media (prefers-reduced-motion: reduce){
  .ma-menu{animation:none}
  .ma-rx-btn{transition:none}
}
`
