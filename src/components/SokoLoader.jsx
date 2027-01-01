const css = `
.sk-logo { width: 88px; height: 88px; animation: skPulse 1.8s ease-in-out infinite; }
.sk-name { font-family: system-ui,-apple-system,sans-serif; font-size: 28px; font-weight: 800; letter-spacing: -0.5px; line-height: 1; color: #1a7a4a; }
.sk-name span { color: #f59e0b; }
.sk-bar { width: 140px; height: 4px; overflow: hidden; border-radius: 99px; background: rgba(26,122,74,.12); }
.sk-bar i { display: block; width: 45%; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #1a7a4a, #f59e0b); animation: skSlide 1.2s ease-in-out infinite; }
.sk-text { margin: 0; font-size: 13px; font-weight: 500; color: #637068; }
@keyframes skPulse { 50% { transform: scale(1.07); } }
@keyframes skSlide { from { transform: translateX(-100%); } to { transform: translateX(225%); } }
@media (prefers-reduced-motion: reduce) { .sk-logo, .sk-bar i { animation: none; } }
`

export default function SokoLoader({ label = 'Loading' }) {
  const text = (label || '').replace(/[.…]+$/g, '').trim()

  return (
    <div className="app-loader soko-stage" role="status" aria-live="polite" aria-label={text || 'Loading'} style={{ gap: 18 }}>
      <style>{css}</style>
      <img className="sk-logo" src="/brand/mark.png" alt="" />
      <div className="sk-name">Soko<span>Mw</span></div>
      <div className="sk-bar" aria-hidden="true"><i /></div>
      {text && text !== 'Loading' && <p className="sk-text">{text}…</p>}
    </div>
  )
}
