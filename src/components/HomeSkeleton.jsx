const css = `
.hsk-b, .soko-v3 .skeleton, .soko-v3 .skeleton-soft {
  background: linear-gradient(100deg, #e8eeea 35%, #f7faf8 50%, #e8eeea 65%) fixed;
  background-size: 200% 100%; animation: hskSheen 1.5s ease-in-out infinite;
}
@keyframes hskSheen { from { background-position: 100% 0; } to { background-position: -100% 0; } }
.hsk-page { max-width: 1400px; min-height: 100dvh; margin: 0 auto; padding: 16px; display: flex; flex-direction: column; gap: 16px; }
.hsk-b { border-radius: 12px; }
.hsk-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.hsk-chips { display: flex; gap: 10px; }
.hsk-chips .hsk-b { height: 44px; flex: 1; max-width: 140px; border-radius: 99px; }
.hsk-hero { width: 100%; aspect-ratio: 16 / 9; border-radius: 18px; }
.hsk-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.hsk-card { overflow: hidden; border: 1px solid #e8ece9; border-radius: 16px; background: #fff; }
.hsk-card > .hsk-b { border-radius: 0; aspect-ratio: 1; }
.hsk-card div { padding: 10px; display: grid; gap: 8px; }
.hsk-line { height: 12px; }
@media (min-width: 768px) {
  .hsk-page { padding: 24px; gap: 24px; }
  .hsk-hero { aspect-ratio: 1216 / 320; }
  .hsk-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
}
@media (min-width: 1100px) { .hsk-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
@media (prefers-reduced-motion: reduce) { .hsk-b, .soko-v3 .skeleton, .soko-v3 .skeleton-soft { animation: none; } }
`

export function HeroSkeleton() {
  return (
    <div style={{ padding: '12px 16px', maxWidth: 1400, margin: '0 auto' }} aria-hidden="true">
      <style>{css}</style>
      <div className="hsk-b hsk-hero" />
    </div>
  )
}

export default function HomeSkeleton() {
  return (
    <div className="hsk-page" role="status" aria-label="Loading home">
      <style>{css}</style>
      <div className="hsk-row">
        <div className="hsk-b" style={{ width: 130, height: 30 }} />
        <div className="hsk-b" style={{ width: 36, height: 36, borderRadius: 99 }} />
      </div>
      <div className="hsk-b" style={{ height: 48 }} />
      <div className="hsk-chips"><div className="hsk-b" /><div className="hsk-b" /><div className="hsk-b" /></div>
      <div className="hsk-b hsk-hero" />
      <div className="hsk-b" style={{ width: 180, height: 22 }} />
      <div className="hsk-grid">
        {[0, 1, 2, 3, 4].map(i => (
          <div className="hsk-card" key={i}>
            <div className="hsk-b" />
            <div>
              <span className="hsk-b hsk-line" style={{ width: '85%' }} />
              <span className="hsk-b hsk-line" style={{ width: '45%' }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
