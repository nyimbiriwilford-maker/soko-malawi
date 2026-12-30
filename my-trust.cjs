const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('PhoneTrust')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

const component = `import VouchSection from '../VouchSection'

const css = \`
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
\`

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
`

const imp = "import VerificationModal from '../components/VerificationModal'\n"
replace(imp, imp + "import PhoneTrust from '../components/profile/PhoneTrust'\n")

replace("? ' me-listings' : ''}`}>", "? ' me-listings' : ''}${meOpen && activeGroup === 'trust' ? ' me-phone' : ''}`}>")

replace('<section className="me-head"', `{meOpen && activeGroup === 'trust' && (
        <PhoneTrust
          userId={user?.id}
          verified={!!profile.is_verified}
          status={verifyAlert?.show ? verifyAlert.headline : null}
          deals={dealCount || 0}
          vouches={vouchCount}
          onVerify={() => setShowVerify(true)}
        />
      )}

      <section className="me-head"`)

// Read the vouch list from the hook the page already uses
const hook = /\n([ \t]*)\} = useVouchData\(user\?\.id, user\?\.id\)\n/
if (!hook.test(s)) { console.log('Stopped, nothing changed. Could not find the vouch data.'); process.exit(1) }
const end = s.search(hook)
const start = s.lastIndexOf('const {', end)
const block = s.slice(start, end)
const names = block.match(/vouchesIn(?:\s*:\s*(\w+))?/)
const vouchName = names ? (names[1] || 'vouchesIn') : null
if (!vouchName) s = s.slice(0, start) + block.replace('const {', 'const {\n    vouchesIn,') + s.slice(end)
replace('vouches={vouchCount}', 'vouches={' + (vouchName || 'vouchesIn') + '?.length || 0}')

fs.writeFileSync('src/components/profile/PhoneTrust.jsx', component)
fs.writeFileSync(file + '.before-trust', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
