import { useLayoutEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import ChatModal from './ChatModal'

export default function EditMessageDialog({ original = '', onSave, onClose }) {
  const [text, setText] = useState(original)
  const areaRef = useRef(null)
  const trimmed = text.trim()
  const changed = trimmed !== original.trim()
  const canSave = !!trimmed && changed
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

  useLayoutEffect(() => {
    const el = areaRef.current
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])

  useLayoutEffect(() => {
    const el = areaRef.current
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 3}px`
  }, [text])

  function handleKeyDown(e) {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return }
    // Phones keep Enter for new lines; keyboards save with Enter.
    if (e.key === 'Enter' && !e.shiftKey && !touch && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (canSave) onSave(trimmed)
    }
  }

  return (
    <ChatModal label="Edit message" onKeyDown={handleKeyDown} onDismiss={() => { if (!changed) onClose() }}>
      <div className="cm-head">
        <h2 className="cm-title">Edit message</h2>
        <button type="button" className="cm-icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
      </div>
      <div className="cm-quote">{original}</div>
      <textarea
        ref={areaRef}
        className="cm-edit-area"
        value={text}
        onChange={e => setText(e.target.value)}
        aria-label="Message text"
        rows={3}
      />
      <div className="cm-foot">
        <span className="cm-hint">{touch ? '' : 'Enter to save, Shift+Enter for a new line'}</span>
        <button type="button" className="cm-btn cm-btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="cm-btn cm-btn-main" disabled={!canSave} onClick={() => onSave(trimmed)}>
          <Check size={17} /> Save
        </button>
      </div>
    </ChatModal>
  )
}
