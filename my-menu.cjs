const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('me-menu')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

replace("useLocation, useSearchParams } from 'react-router-dom'", "useLocation, useSearchParams, useNavigationType } from 'react-router-dom'")

const state = "  const [activeGroup, setActiveGroup] = useState('overview')\n"
replace(state, state + `  // me-menu: on phones, show the menu first and open one section at a time
  const [meOpen, setMeOpen] = useState(false)
  const navigationType = useNavigationType()
  useEffect(() => {
    if (navigationType === 'PUSH') setMeOpen(false)
  }, [location.key, navigationType])
  useEffect(() => {
    const onBack = (e) => { if (!e.state?.me) setMeOpen(false) }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])
`)

replace('    setActiveGroup(next)\n    setNavKey(key)\n', `    // so the phone's Back button returns to the menu
    if (!meOpen && !window.location.search && window.matchMedia('(max-width: 767px)').matches) {
      window.history.pushState({ ...window.history.state, me: true }, '')
    }
    setMeOpen(true)
    setActiveGroup(next)
    setNavKey(key)
`)

replace('<div className="mp-page">\n      <style>{css}</style>\n\n      {/* Branded', `<div className={\`mp-page\${meOpen ? ' me-open' : ''}\`}>
      <style>{css}</style>

      {/* Branded`)

replace('<section className="me-head"', `<button type="button" className="me-back" onClick={() => (window.history.state?.me ? window.history.back() : setMeOpen(false))}>‹ Profile</button>

      <section className="me-head"`)

replace('<b aria-hidden="true">›</b>\n        </button>\n      </div>\n', `<b aria-hidden="true">›</b>
        </button>
        {[
          ['shieldCheck', 'Trust and reputation', 'Vouches and deals', () => openGroup('trust')],
          ['users', 'Followers and following', followerCount + ' followers', () => openGroup('network')],
          ['shoppingBag', 'Buying and discover', 'Messages, requests, shops', () => openGroup('buying')],
          ['user', 'Edit profile', 'Name, phone and city', () => openGroup('profile', { edit: true })],
          ['settings', 'Account and security', 'Password and sign-in', () => openGroup('account')],
          ['shieldCheck', 'Safety centre', 'Help to stay safe', () => navigate('/safety')],
        ].map(([icon, title, sub, open]) => (
          <button type="button" className="me-row" key={title} onClick={open}>
            <MpIcon name={icon} size={22} />
            <span>
              <strong>{title}</strong>
              <em>{sub}</em>
            </span>
            <b aria-hidden="true">›</b>
          </button>
        ))}
        <button type="button" className="me-row" onClick={confirmSignOut}>
          <span><strong>Log out</strong></span>
        </button>
      </div>
`)

replace('  /* me-polish */\n', `  .me-back { display: none; }
  @media (max-width: 767px) {
    .mp-page:not(.me-open) .mp-topbar, .mp-page:not(.me-open) .mp-shell { display: none !important; }
    .mp-page:not(.me-open) .me-head { padding-top: 8px; }
    .mp-page.me-open .me-head, .mp-page.me-open .me-list { display: none !important; }
    .mp-page.me-open .me-back { display: block; min-height: 44px; padding: 0 20px; border: 0; background: none; color: #0B6B3E; font-family: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
  }
  /* me-polish */
`)

fs.writeFileSync(file + '.before-menu', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
