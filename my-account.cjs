const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('PhoneAccount')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

const component = `const css = \`
.pa { display: none; }
@media (max-width: 767px) {
  .pa { display: block; padding: 0 16px 16px; background: #fff; }
  .mp-page.me-phone .mp-topbar, .mp-page.me-phone .mp-shell { display: none !important; }
  .mp-page.me-phone { min-height: 0; padding-bottom: 0; background: #fff; }
}
.pa h2 { margin: 0 0 8px; font-size: 22px; color: #13201A; }
.pa dl { margin: 0 0 20px; }
.pa dl div { padding: 12px 0; border-bottom: 1px solid #E8ECE9; }
.pa dt { font-size: 13px; color: #54625A; }
.pa dd { margin: 4px 0 0; font-size: 15px; font-weight: 600; color: #13201A; overflow-wrap: anywhere; }
.pa button { width: 100%; min-height: 48px; border: 1px solid #F0C9C5; border-radius: 99px; background: #fff; color: #B42318; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
\`

export default function PhoneAccount({ email, since, type, onSignOut }) {
  return (
    <section className="pa" aria-label="Account">
      <style>{css}</style>
      <h2>Account</h2>
      <dl>
        <div><dt>Email</dt><dd>{email}</dd></div>
        <div><dt>Account type</dt><dd>{type}</dd></div>
        {since && <div><dt>Member since</dt><dd>{since}</dd></div>}
      </dl>
      <button type="button" onClick={onSignOut}>Log out</button>
    </section>
  )
}
`

const imp = "import VerificationModal from '../components/VerificationModal'\n"
replace(imp, imp + "import PhoneAccount from '../components/profile/PhoneAccount'\n")

replace("(activeGroup === 'settings' && navKey === 'profile')) ? ' me-phone'", "activeGroup === 'settings') ? ' me-phone'")

// The app has no password screen here, so the menu should not promise one
replace("['settings', 'Account and security', 'Password and sign-in',", "['settings', 'Account', 'Email and membership',")

replace('<section className="me-head"', `{meOpen && activeGroup === 'settings' && navKey === 'account' && (
        <PhoneAccount email={user.email} since={memberSince} type={accountType} onSignOut={confirmSignOut} />
      )}

      <section className="me-head"`)

fs.writeFileSync('src/components/profile/PhoneAccount.jsx', component)
fs.writeFileSync(file + '.before-account', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
