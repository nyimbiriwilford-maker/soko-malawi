import { useEffect, useState, useRef } from 'react'
import { WifiOff, Wifi, X } from 'lucide-react'
import { useNetwork } from '../context/NetworkContext'
import NM from '../lib/NetworkManager'

// Small pop-up near the bottom. The page underneath stays usable.
export default function OfflinePage() {
  const { isOffline, reconnecting } = useNetwork()
  const [backOnline, setBackOnline] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const wasOffline = useRef(false)

  useEffect(() => {
    if (isOffline) {
      wasOffline.current = true
      setBackOnline(false)
      return
    }
    setDismissed(false)
    if (!wasOffline.current) return
    wasOffline.current = false
    setBackOnline(true)
    const t = setTimeout(() => setBackOnline(false), 3000)
    return () => clearTimeout(t)
  }, [isOffline])

  if (!backOnline && (!isOffline || dismissed)) return null

  return (
    <div className={`soko-net-toast${backOnline ? ' is-online' : ''}`} role="status">
      <style>{toastCss}</style>
      {backOnline ? <Wifi size={18} aria-hidden /> : <WifiOff size={18} aria-hidden />}
      <span>
        {backOnline ? 'You’re back online' : reconnecting ? 'Reconnecting…' : 'No internet connection'}
      </span>
      {!backOnline && (
        <>
          <button type="button" className="soko-net-retry" onClick={() => NM.forceCheck()}>Retry</button>
          <button type="button" aria-label="Dismiss" onClick={() => setDismissed(true)}><X size={16} aria-hidden /></button>
        </>
      )}
    </div>
  )
}

const toastCss = `
  .soko-net-toast {
    position: fixed; left: 50%; transform: translateX(-50%); z-index: 9998;
    bottom: calc(var(--bottom-nav-h, 60px) + env(safe-area-inset-bottom, 0px) + 14px);
    display: flex; align-items: center; gap: 10px; width: max-content; max-width: calc(100vw - 24px);
    min-height: 48px; padding: 6px 8px 6px 16px; box-sizing: border-box;
    background: #1f2937; color: #fff; border-radius: 12px; box-shadow: 0 8px 24px rgba(15,23,42,0.25);
    font-size: 14px; font-weight: 500;
  }
  .soko-net-toast.is-online { background: #0a7a44; padding-right: 16px; }
  .soko-net-toast button {
    display: grid; place-items: center; min-width: 36px; height: 36px; border: none;
    background: none; color: #d1d5db; border-radius: 8px; cursor: pointer; font-family: inherit;
  }
  .soko-net-toast button.soko-net-retry { color: #6ee7a8; font-weight: 700; padding: 0 8px; }
  @media (min-width: 769px) { .soko-net-toast { bottom: 24px; } }
`
