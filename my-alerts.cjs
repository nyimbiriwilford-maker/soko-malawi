const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('useVerificationAttention')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

const imp = "import VerificationModal from '../components/VerificationModal'\n"
replace(imp, imp + "import useVerificationAttention from '../hooks/useVerificationAttention'\n")

const state = s.match(/^[ \t]*const \[showVerify,.*\n/m)
if (!state || !/const \[user,/.test(s.slice(0, state.index))) { console.log('Stopped, nothing changed. State lines not as expected.'); process.exit(1) }
replace(state[0], state[0] + '  const { attention: verifyAlert, refresh: refreshVerifyAlert } = useVerificationAttention(user?.id)\n')

replace('>+ Sell an item</button>\n      </section>\n', `>+ Sell an item</button>
      </section>

      <div className="me-list">
        <button
          type="button"
          className={\`me-row\${verifyAlert?.show ? ' is-alert' : ''}\`}
          onClick={() => (profile.is_verified && !verifyAlert?.show ? openGroup('trust') : setShowVerify(true))}
        >
          <MpIcon name="shieldCheck" size={22} />
          <span>
            <strong>Verification and payments</strong>
            <em>{verifyAlert?.show ? verifyAlert.headline : profile.is_verified ? 'Verified' : 'Get verified'}</em>
          </span>
        </button>
      </div>
`)

replace('            setShowVerify(false)\n            loadProfile(user.id)\n', '            setShowVerify(false)\n            loadProfile(user.id)\n            refreshVerifyAlert()\n')

replace('  .me-head { display: none; }\n', '  .me-head, .me-list { display: none; }\n')
replace('    .mp-hero-premium { display: none !important; }\n', `    .mp-hero-premium { display: none !important; }
    .me-list { display: block; background: #fff; border-bottom: 8px solid #E8ECE9; }
    .me-row { display: flex; align-items: center; gap: 18px; width: 100%; min-height: 64px; padding: 10px 24px; border: 0; background: none; color: #0B6B3E; font-family: inherit; text-align: left; cursor: pointer; }
    .me-row span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .me-row strong { font-size: 15px; color: #13201A; }
    .me-row em { font-size: 13px; font-style: normal; color: #54625A; }
    .me-row.is-alert, .me-row.is-alert em { color: #9A5B00; }
    .me-row.is-alert em { font-weight: 700; }
`)

// Close the verification pop-up also refreshes the row
replace('onClose={() => setShowVerify(false)}\n', 'onClose={() => { setShowVerify(false); refreshVerifyAlert() }}\n')

fs.writeFileSync(file + '.before-alerts', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
