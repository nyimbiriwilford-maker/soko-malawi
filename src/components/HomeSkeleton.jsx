const css = `
.hsk-b { position: relative; overflow: hidden; border-radius: 12px; background: #e7ede9; }
.hsk-b::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,.75), transparent); animation: hskSheen 1.4s ease-in-out infinite; }
@keyframes hskSheen { to { transform: translateX(100%); } }
.soko-v3 .skeleton, .soko-v3 .skeleton-soft { background: linear-gradient(100deg, #e8eeea 35%, #f7faf8 50%, #e8eeea 65%); background-size: 200% 100%; animation: hskSoft 1.4s ease-in-out infinite; }
@keyframes hskSoft { from { background-position: 100% 0; } to { background-position: -100% 0; } }
.hsk-page { min-height: 100dvh; background: #f3f6f4; }
.hsk-top { background: linear-gradient(180deg, #fff 55%, #eef7f1); border-bottom: 1px solid #e1e9e4; border-radius: 0 0 24px 24px; }
.hsk-wrap { max-width: 1400px; margin: 0 auto; padding: 16px; display: flex; flex-direction: column; gap: 16px; }
.hsk-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.hsk-search { order: 3; width: 100%; height: 48px; border-radius: 14px; }
.hsk-head { flex-wrap: wrap; }
.hsk-chips { display: flex; gap: 10px; }
.hsk-chips .hsk-b { height: 42px; flex: 1; max-width: 140px; border-radius: 99px; }
.hsk-hero { width: 100%; aspect-ratio: 16 / 9; border-radius: 18px; }
.hsk-panel { padding: 14px; display: flex; align-items: center; gap: 12px; border: 1px solid #e4ebe6; border-radius: 18px; background: #fff; }
.hsk-lines { flex: 1; display: grid; gap: 8px; }
.hsk-line { height: 12px; border-radius: 6px; }
.hsk-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.hsk-card { overflow: hidden; border: 1px solid #e4ebe6; border-radius: 16px; background: #fff; }
.hsk-card > .hsk-b { border-radius: 0; aspect-ratio: 1; }
.hsk-card .hsk-lines { padding: 12px; }
@media (min-width: 768px) {
  .hsk-wrap { padding: 20px 24px; gap: 20px; }
  .hsk-head { flex-wrap: nowrap; }
  .hsk-search { order: 0; max-width: 560px; }
  .hsk-hero { aspect-ratio: 1216 / 320; }
  .hsk-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
}
@media (min-width: 1100px) { .hsk-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
@media (prefers-reduced-motion: reduce) { .hsk-b::after, .soko-v3 .skeleton, .soko-v3 .skeleton-soft { animation: none; } }
`

const Block = ({ w, h, r, className = '' }) => (
  <div className={`hsk-b ${className}`} style={{ width: w, height: h, borderRadius: r }} />
)
const Title = () => (
  <div className="hsk-row"><Block w={170} h={22} r={8} /><Block w={60} h={14} r={6} /></div>
)

export function HeroSkeleton() {
  return (
    <div style={{ padding: '12px 16px', maxWidth: 1400, margin: '0 auto' }} aria-hidden="true">
      <style>{css}</style>
      <Block className="hsk-hero" />
    </div>
  )
}

export default function HomeSkeleton() {
  return (
    <div className="hsk-page" role="status" aria-label="Loading home">
      <style>{css}</style>
      <div className="hsk-top">
        <div className="hsk-wrap">
          <div className="hsk-row hsk-head">
            <Block w={120} h={30} r={8} />
            <Block className="hsk-search" />
            <Block w={36} h={36} r={99} />
          </div>
          <div className="hsk-chips"><Block /><Block /><Block /></div>
          <Block className="hsk-hero" />
        </div>
      </div>
      <div className="hsk-wrap">
        <Title />
        <div className="hsk-panel">
          <Block w={56} h={56} r={99} />
          <div className="hsk-lines"><Block className="hsk-line" w="70%" /><Block className="hsk-line" w="45%" /></div>
        </div>
        <Title />
        <div className="hsk-grid">
          {[0, 1, 2, 3, 4].map(i => (
            <div className="hsk-card" key={i}>
              <Block />
              <div className="hsk-lines">
                <Block className="hsk-line" w="85%" />
                <Block className="hsk-line" w="45%" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
