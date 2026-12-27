import { useEffect, useState } from 'react'
import './ChatDialog.css'

const REASONS = ['Spam', 'Scam or fraud', 'Harassment', 'Fake profile']

export default function ChatDialog({ dialog, onClose }) {
  const [reason, setReason] = useState(REASONS[0])
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const { title, text, action, danger, pickReason, run } = dialog
  return (
    <div className="cd-overlay" onClick={onClose}>
      <div className="cd-box" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <h3>{title}</h3>
        {text && <p>{text}</p>}
        {pickReason && (
          <div className="cd-reasons">
            {REASONS.map(r => (
              <button type="button" key={r} aria-pressed={r === reason} onClick={() => setReason(r)}>{r}</button>
            ))}
          </div>
        )}
        <div className="cd-actions">
          {run && <button type="button" onClick={onClose}>Cancel</button>}
          <button type="button" autoFocus className={danger ? 'cd-danger' : 'cd-main'}
            onClick={() => { onClose(); run?.(reason) }}>{action || 'OK'}</button>
        </div>
      </div>
    </div>
  )
}
