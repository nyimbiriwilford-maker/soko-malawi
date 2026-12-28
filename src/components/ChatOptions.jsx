import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Search, UserRound, Flag, Ban, Trash2 } from 'lucide-react'
import SafeAvatar from './SafeAvatar'

const ICON_PROPS = { size: 18, strokeWidth: 1.75 }
const REPORT_REASONS = [
  { id: 'spam', label: 'Spam or scam' },
  { id: 'harassment', label: 'Harassment' },
  { id: 'inappropriate', label: 'Inappropriate content' },
  { id: 'impersonation', label: 'Fake profile' },
  { id: 'other', label: 'Other' },
]

export default function ChatOptions({
  anchorRef,
  otherName,
  otherAvatar,
  otherInitial,
  busy,
  mode,
  setMode,
  onClose,
  onViewProfile,
  onSearch,
  onStartReport,
  reportReason,
  setReportReason,
  reportDetails,
  setReportDetails,
  onSubmitReport,
  onBlock,
  onDelete,
}) {
  const [pos, setPos] = useState({ top: 64, right: 16 })
  const dragStart = useRef(null)
  const dragRef = useRef(0)
  const [dragY, setDragY] = useState(0)

  useLayoutEffect(() => {
    const place = () => {
      if (window.innerWidth < 900) return
      const rect = anchorRef?.current?.getBoundingClientRect()
      if (!rect) return
      setPos({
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
    const onKey = e => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const startTouch = e => {
    if (window.innerWidth >= 900) return
    if (e.target?.closest?.('textarea, input')) return
    dragStart.current = e.touches[0].clientY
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
    const shouldClose = dragRef.current > 70
    dragStart.current = null
    dragRef.current = 0
    setDragY(0)
    if (shouldClose && !busy) onClose()
  }

  return (
    <>
      <style>{CSS}</style>
      <div
        className="co-scrim"
        onClick={() => { if (!busy) onClose() }}
        role="presentation"
      >
        <div
          className="co-menu"
          style={{
            '--co-top': `${pos.top}px`,
            '--co-right': `${pos.right}px`,
            ...(dragY ? { transform: `translateY(${dragY}px)`, transition: 'none' } : null),
          }}
          onClick={e => e.stopPropagation()}
          onTouchStart={startTouch}
          onTouchMove={moveTouch}
          onTouchEnd={endTouch}
          onTouchCancel={endTouch}
          role="dialog"
          aria-modal="true"
          aria-label="Chat options"
        >
          <div className="co-handle" aria-hidden="true" />

          {mode === 'main' && (
            <>
              <div className="co-person">
                <SafeAvatar url={otherAvatar} name={otherInitial || otherName || 'User'} size={44} />
                <span className="co-person-name">{otherName}</span>
              </div>
              <div className="co-list">
                <button type="button" className="co-row" onClick={onViewProfile}>
                  <UserRound {...ICON_PROPS} /><span>View profile</span>
                </button>
                <button type="button" className="co-row chat-menu-search" onClick={onSearch}>
                  <Search {...ICON_PROPS} /><span>Search messages</span>
                </button>
                <button type="button" className="co-row" onClick={onStartReport}>
                  <Flag {...ICON_PROPS} /><span>Report user</span>
                </button>
                <div className="co-divider" role="separator" />
                <button
                  type="button"
                  className="co-row is-danger"
                  disabled={busy}
                  onClick={() => setMode('block')}
                >
                  <Ban {...ICON_PROPS} /><span>Block user</span>
                </button>
                <button
                  type="button"
                  className="co-row is-danger"
                  onClick={() => setMode('delete')}
                >
                  <Trash2 {...ICON_PROPS} /><span>Delete chat</span>
                </button>
              </div>
            </>
          )}

          {mode === 'report' && (
            <div className="co-sub">
              <div className="co-sub-title">Report {otherName}</div>
              <p className="co-sub-text">Tell us why you’re reporting this person. Our team will review it.</p>
              <div className="co-reasons">
                {REPORT_REASONS.map(r => (
                  <button
                    key={r.id}
                    type="button"
                    className={`co-reason${reportReason === r.id ? ' is-on' : ''}`}
                    onClick={() => setReportReason(r.id)}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <textarea
                className="co-details"
                placeholder="Optional details…"
                value={reportDetails}
                onChange={e => setReportDetails(e.target.value)}
                rows={3}
              />
              <button
                type="button"
                className="co-primary"
                disabled={busy || !reportReason}
                onClick={onSubmitReport}
              >
                {busy ? 'Submitting…' : 'Submit report'}
              </button>
              <button
                type="button"
                className="co-link"
                disabled={busy}
                onClick={() => setMode('main')}
              >
                Back
              </button>
            </div>
          )}

          {mode === 'block' && (
            <div className="co-sub">
              <div className="co-sub-title">Block {otherName}?</div>
              <p className="co-sub-text">They won’t be able to message you or find your profile.</p>
              <button
                type="button"
                className="co-primary is-danger"
                disabled={busy}
                onClick={onBlock}
              >
                {busy ? 'Blocking…' : 'Yes, block user'}
              </button>
              <button
                type="button"
                className="co-link"
                disabled={busy}
                onClick={() => setMode('main')}
              >
                Cancel
              </button>
            </div>
          )}

          {mode === 'delete' && (
            <div className="co-sub">
              <div className="co-sub-title">Delete this chat?</div>
              <p className="co-sub-text">This removes the conversation from your chat list. You can still get new messages from this person later.</p>
              <button
                type="button"
                className="co-primary is-danger"
                disabled={busy}
                onClick={onDelete}
              >
                {busy ? 'Deleting…' : 'Yes, delete chat'}
              </button>
              <button
                type="button"
                className="co-link"
                disabled={busy}
                onClick={() => setMode('main')}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

const CSS = `
.co-scrim{position:fixed;inset:0;z-index:1400;background:rgba(10,16,12,.28)}
.co-menu{position:fixed;top:var(--co-top,64px);right:var(--co-right,16px);width:220px;max-width:calc(100vw - 16px);box-sizing:border-box;overflow:hidden;background:#fff;border:1px solid #e6ece8;border-radius:14px;box-shadow:0 8px 24px rgba(10,16,12,.10);color:#0f1410;font-family:inherit;animation:coIn .14s ease-out}
.co-handle,.co-person{display:none}
.co-list{padding:6px 0}
.co-row{display:flex;align-items:center;gap:12px;width:100%;height:46px;padding:0 16px;border:0;background:transparent;color:#1c2620;font:inherit;font-size:14.5px;font-weight:500;text-align:left;cursor:pointer}
.co-row:hover{background:#f5f7f6}
.co-row:active{background:#eef2f0}
.co-row:disabled{opacity:.5;cursor:default}
.co-row.is-danger{color:#e5484d}
.co-row.is-danger:hover{background:#fdf0f0}
.co-row svg{flex-shrink:0}
.co-divider{height:1px;margin:4px 12px;background:#e8ecea}
.co-sub{padding:12px 14px 10px}
.co-sub-title{font-size:14.5px;font-weight:700;margin-bottom:4px;color:#0f1410}
.co-sub-text{margin:0 0 12px;font-size:12.5px;line-height:1.45;color:#6b7a70}
.co-reasons{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.co-reason{border:1px solid #e0e7e3;background:#fff;color:#3f4a43;border-radius:999px;padding:6px 10px;font:inherit;font-size:12px;font-weight:500;cursor:pointer}
.co-reason.is-on{border-color:#17734a;background:#e7f4ec;color:#17734a}
.co-details{width:100%;box-sizing:border-box;border:1px solid #e0e7e3;border-radius:10px;padding:8px 10px;font:inherit;font-size:13px;resize:none;outline:none;margin-bottom:10px}
.co-details:focus{border-color:#17734a}
.co-primary{width:100%;height:42px;border:0;border-radius:10px;background:#17734a;color:#fff;font:inherit;font-size:14px;font-weight:650;cursor:pointer}
.co-primary.is-danger{background:#e5484d}
.co-primary:disabled{opacity:.55;cursor:default}
.co-link{display:block;width:100%;border:0;background:transparent;color:#3f4a43;padding:10px 0 2px;font:inherit;font-size:13.5px;font-weight:500;cursor:pointer;text-align:center}
.co-link:hover{color:#0f1410}
.co-link:disabled{opacity:.5;cursor:default}
@keyframes coIn{from{opacity:0;transform:translateY(-4px) scale(.98)}}
@keyframes coUp{from{opacity:0;transform:translateY(20px)}}
@media(max-width:899px){
  .co-scrim{display:flex;align-items:flex-end;background:rgba(10,16,12,.32)}
  .co-menu{top:auto;right:0;left:0;bottom:0;width:100%;max-width:none;max-height:85dvh;overflow-y:auto;border:0;border-radius:20px 20px 0 0;box-shadow:0 -4px 18px rgba(10,16,12,.08);padding:8px 0 calc(10px + env(safe-area-inset-bottom,0px));animation:coUp .18s ease-out}
  .co-handle{display:block;width:36px;height:4px;margin:2px auto 8px;border-radius:999px;background:#d7dfdb}
  .co-person{display:flex;align-items:center;gap:12px;padding:4px 16px 10px}
  .co-person-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px;font-weight:650;color:#0f1410}
  .co-sub{padding:2px 16px 8px}
}
@media(prefers-reduced-motion:reduce){
  .co-menu{animation:none !important}
}
`
