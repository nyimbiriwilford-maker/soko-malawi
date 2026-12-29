import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import './chatModals.css'

/** Bottom sheet on phones, centred dialog on laptops. Stays above the on-screen keyboard. */
export default function ChatModal({ label, className = '', onDismiss, onKeyDown, children }) {
  const [viewport, setViewport] = useState(null)

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return undefined
    const update = () => setViewport({ top: vv.offsetTop, height: vv.height, bottom: 'auto' })
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])

  return createPortal(
    <div
      className="cm-scrim"
      style={viewport || undefined}
      role="presentation"
      onClick={e => e.stopPropagation()}
      onMouseDown={e => { if (e.target === e.currentTarget) onDismiss?.() }}
      onKeyDown={onKeyDown}
    >
      <div className={`cm-panel ${className}`} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>,
    document.body
  )
}
