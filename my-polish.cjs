const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('me-polish')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

// Shorter status wording, so it fits on one line
replace(
  "<em>{verifyAlert?.show ? verifyAlert.headline : profile.is_verified ? 'Verified' : 'Get verified'}</em>",
  `<em>{verifyAlert?.show
              ? [
                  [/action required/i, 'Documents needed'],
                  [/proof submitted/i, 'Checking your payment'],
                  [/payment pending/i, 'Payment needed'],
                  [/under review/i, 'Under review'],
                  [/finish your/i, 'Finish your application'],
                  [/not approved/i, 'Not approved'],
                ].find(([re]) => re.test(verifyAlert.headline))?.[1] || verifyAlert.headline
              : profile.is_verified ? 'Verified' : 'Get verified'}</em>`
)

// Arrow showing the row can be tapped
replace('</em>\n          </span>\n        </button>\n      </div>\n', '</em>\n          </span>\n          <b aria-hidden="true">›</b>\n        </button>\n      </div>\n')

replace('  .me-head, .me-list { display: none; }\n', `  .me-head, .me-list { display: none; }
  /* me-polish */
  @media (max-width: 767px) {
    .mp-page .me-head { gap: 4px; padding: 0 20px 20px; }
    .mp-page .me-view { font-size: 14px; }
    .mp-page .me-photo { gap: 10px; font-size: 14px; }
    .mp-page .me-circle { width: 112px; height: 112px; box-shadow: 0 0 0 1px #E2E8E4; }
    .mp-page .me-head h2 { font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
    .mp-page .me-head p { font-size: 13px; font-weight: 500; }
    .mp-page .me-sell { margin-top: 12px; font-weight: 700; }
    .mp-page .me-row { gap: 16px; padding: 12px 20px; -webkit-tap-highlight-color: transparent; }
    .mp-page .me-row:active { background: #F3F6F4; }
    .mp-page .me-row span { flex: 1; }
    .mp-page .me-row strong { font-weight: 600; line-height: 1.3; }
    .mp-page .me-row em, .mp-page .me-row.is-alert em { font-weight: 500; line-height: 1.35; }
    .mp-page .me-row b { font-size: 22px; font-weight: 400; color: #9AA69F; }
  }
`)

fs.writeFileSync(file + '.before-polish', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
