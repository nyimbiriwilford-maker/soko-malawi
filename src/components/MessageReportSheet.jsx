import { useState } from 'react'
import { X } from 'lucide-react'

const REASONS = ['Scam', 'Abuse', 'Spam', 'Other']

export default function MessageReportSheet({ onClose, onSubmit }) {
  const [reason, setReason] = useState(REASONS[0])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await onSubmit(reason, note.trim())
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mrs-scrim" onClick={() => { if (!busy) onClose() }} role="presentation">
      <form
        className="mrs-sheet"
        onClick={e => e.stopPropagation()}
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-label="Report message"
      >
        <style>{CSS}</style>
        <div className="mrs-head">
          <span>Report message</span>
          <button type="button" className="mrs-close" onClick={onClose} disabled={busy} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <p className="mrs-sub">Tell us what’s wrong with this message.</p>
        <div className="mrs-reasons" role="radiogroup" aria-label="Report reason">
          {REASONS.map(r => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={reason === r}
              className={`mrs-reason${reason === r ? ' is-on' : ''}`}
              onClick={() => setReason(r)}
              disabled={busy}
            >
              {r}
            </button>
          ))}
        </div>
        <textarea
          className="mrs-note"
          placeholder="Add a note (optional)"
          value={note}
          onChange={e => setNote(e.target.value)}
          rows={3}
          maxLength={500}
          disabled={busy}
        />
        <div className="mrs-actions">
          <button type="button" className="mrs-cancel" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="mrs-submit" disabled={busy}>
            {busy ? 'Submitting…' : 'Submit report'}
          </button>
        </div>
      </form>
    </div>
  )
}

const CSS = `
.mrs-scrim{position:fixed;inset:0;z-index:1300;display:flex;align-items:flex-end;justify-content:center;background:rgba(10,16,12,.45)}
.mrs-sheet{width:100%;max-width:440px;box-sizing:border-box;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));background:#fff;border-radius:20px 20px 0 0;color:#0f1410;font-family:inherit}
.mrs-head{display:flex;align-items:center;justify-content:space-between;font-size:16px;font-weight:800}
.mrs-close{width:32px;height:32px;border:0;border-radius:50%;background:#f1f4f2;color:#3f4a43;display:flex;align-items:center;justify-content:center;cursor:pointer}
.mrs-sub{margin:4px 0 12px;font-size:12.5px;color:#6b7a70}
.mrs-reasons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px}
.mrs-reason{border:1.5px solid #e0e7e3;border-radius:12px;padding:10px;background:#fff;color:#1c2620;font:inherit;font-size:13px;font-weight:650;cursor:pointer}
.mrs-reason.is-on{border-color:#17734a;background:#e7f4ec;color:#17734a}
.mrs-note{width:100%;box-sizing:border-box;border:1.5px solid #e0e7e3;border-radius:12px;padding:10px;font:inherit;font-size:13px;resize:none;outline:none;margin-bottom:12px}
.mrs-note:focus{border-color:#17734a}
.mrs-actions{display:flex;gap:8px}
.mrs-cancel,.mrs-submit{flex:1;border:0;border-radius:12px;padding:11px;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer}
.mrs-cancel{background:#f1f4f2;color:#3f4a43}
.mrs-submit{background:#17734a;color:#fff}
.mrs-cancel:disabled,.mrs-submit:disabled,.mrs-reason:disabled{opacity:.55;cursor:default}
@media(min-width:900px){.mrs-scrim{align-items:center}.mrs-sheet{border-radius:18px}}
`
