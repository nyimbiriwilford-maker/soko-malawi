import VouchSection from '../VouchSection'

const css = `
.pt { display: none; }
@media (max-width: 767px) {
  .pt { display: block; padding: 0 16px 16px; background: #fff; }
  .mp-page.me-phone .mp-topbar, .mp-page.me-phone .mp-shell { display: none !important; }
  .mp-page.me-phone { min-height: 0; padding-bottom: 0; background: #fff; }
}
.pt h2 { margin: 0 0 12px; font-size: 22px; color: #13201A; }
.pt-card { padding: 16px; border-radius: 14px; background: #F2F6F3; }
.pt-card strong { display: block; font-size: 16px; color: #13201A; }
.pt-card p { margin: 4px 0 0; font-size: 14px; color: #54625A; }
.pt .pt-card button { width: 100%; min-height: 44px; margin-top: 12px; border: 0; border-radius: 99px; background: #0B6B3E; color: #fff; font-family: inherit; font-weight: 700; cursor: pointer; }
.pt-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 12px 0; }
.pt-stats div { padding: 12px; border: 1px solid #E8ECE9; border-radius: 12px; text-align: center; }
.pt-stats b { display: block; font-size: 22px; color: #0B6B3E; }
.pt-stats span { font-size: 13px; color: #54625A; }
`

export default function PhoneTrust({ userId, verified, status, deals, vouches, onVerify }) {
  return (
    <section className="pt" aria-label="Trust and reputation">
      <style>{css}</style>
      <h2>Trust and reputation</h2>
      <div className="pt-card">
        <strong>{verified ? '✓ Verified seller' : 'Not verified yet'}</strong>
        <p>{status || (verified ? 'Buyers see your verified badge.' : 'Verification helps buyers trust you.')}</p>
        {(!verified || status) && <button type="button" onClick={onVerify}>{status ? 'View verification' : 'Get verified'}</button>}
      </div>
      <div className="pt-stats">
        <div><b>{deals}</b><span>Confirmed deals</span></div>
        <div><b>{vouches}</b><span>Vouches received</span></div>
      </div>
      <VouchSection targetUserId={userId} viewerUserId={userId} />
    </section>
  )
}
