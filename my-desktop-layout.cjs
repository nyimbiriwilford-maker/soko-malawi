const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('me-desk')) { console.log('Already applied. No change.'); process.exit() }
if (s.includes('DesktopMenu')) { console.log('Stopped, nothing changed. Undo the old my-desktop.cjs first.'); process.exit(1) }

function replace(find, next, times = 1) {
  if (s.split(find).length !== times + 1) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.split(find).join(next)
}

// Computers open with the menu and My posts side by side; phones still open on the menu
const desk = "window.matchMedia('(min-width: 768px)').matches"
replace("useState('overview')", 'useState(() => (' + desk + " ? 'selling' : 'overview'))", 2)
replace('const [meOpen, setMeOpen] = useState(false)', 'const [meOpen, setMeOpen] = useState(() => ' + desk + ')')
replace("if (navigationType === 'PUSH') setMeOpen(false)", "if (navigationType === 'PUSH') setMeOpen(" + desk + ')')
replace('const onBack = () => setMeOpen(false)', 'const onBack = () => setMeOpen(' + desk + ')')

// Mark the menu row that is open
replace('className="me-row" key={title}', 'className="me-row" data-title={title} key={title}', 2)
replace('      <style>{css}</style>\n\n      {/* Branded', `      <style>{css}</style>
      <style>{\`@media (min-width: 768px) { .mp-page .me-row[data-title="\${{ selling: 'My posts', saved: 'Saved', trust: 'Trust and reputation', network: 'Followers and following', buying: 'Buying and discover', settings: 'Settings and privacy' }[activeGroup]}"] { background: #EAF4EE; box-shadow: inset 3px 0 #0B6B3E; } }\`}</style>

      {/* Branded`)

replace('  .me-head, .me-list { display: none; }\n', `  /* me-desk */
  @media (min-width: 768px) {
    .mp-page { display: grid; grid-template-columns: 320px minmax(0, 760px); grid-template-rows: auto 1fr; justify-content: center; align-content: start; column-gap: 20px; padding: 20px 16px; }
    .mp-page > .mp-topbar, .mp-page > .mp-hero-premium, .mp-page > .mp-shell, .mp-page > .me-back { display: none !important; }
    .mp-page > .me-head { grid-column: 1; grid-row: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 16px 20px; border-radius: 16px 16px 0 0; background: #fff; }
    .mp-page > .me-list { grid-column: 1; grid-row: 2; align-self: start; display: block; padding-bottom: 8px; border-radius: 0 0 16px 16px; background: #fff; }
    .mp-page > .pp, .mp-page > .pl, .mp-page > .ps, .mp-page > .pt, .mp-page > .pn, .mp-page > .pb, .mp-page > .pe, .mp-page > .pa { grid-column: 2; grid-row: 1 / span 2; align-self: start; display: block !important; min-width: 0; padding: 20px 24px; border-radius: 16px; background: #fff; }
    .mp-page > .pp { padding: 20px 8px; }
    .mp-page .pp .pl { display: block !important; padding: 0 16px; }
    .mp-page .pa-full { inset: 0 0 0 auto; width: 420px; box-shadow: -8px 0 24px rgba(0,0,0,.15); }
    .mp-page .me-view { align-self: flex-end; padding: 0; border: 0; background: none; color: #0B6B3E; font-family: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
    .mp-page .me-photo { display: flex; flex-direction: column; align-items: center; gap: 8px; border: 0; background: none; color: #0B6B3E; font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
    .mp-page .me-circle { display: grid; place-items: center; width: 96px; height: 96px; overflow: hidden; border-radius: 50%; background: #DCEFE4; font-size: 32px; font-weight: 800; }
    .mp-page .me-circle img { width: 100%; height: 100%; object-fit: cover; }
    .mp-page .me-head h2 { margin: 0; font-size: 18px; color: #13201A; text-align: center; overflow-wrap: anywhere; }
    .mp-page .me-head p { margin: 0; font-size: 13px; color: #54625A; }
    .mp-page .me-sell { width: 100%; min-height: 44px; margin-top: 8px; border: 0; border-radius: 99px; background: #0B6B3E; color: #fff; font-family: inherit; font-weight: 700; cursor: pointer; }
    .mp-page .me-row { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 56px; padding: 8px 20px; border: 0; background: none; color: #0B6B3E; font-family: inherit; text-align: left; cursor: pointer; }
    .mp-page .me-row:hover { background: #F5F8F6; }
    .mp-page .me-row span { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 2px; }
    .mp-page .me-row strong { font-size: 14px; font-weight: 600; color: #13201A; }
    .mp-page .me-row em { font-size: 12px; font-style: normal; color: #54625A; }
    .mp-page .me-row.is-alert, .mp-page .me-row.is-alert em { color: #9A5B00; }
    .mp-page .me-row b { font-size: 20px; font-weight: 400; color: #9AA69F; }
  }
`)

// Keep the right side filled if the window is widened from the phone size
replace("  const navigationType = useNavigationType()\n", `  const navigationType = useNavigationType()
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 768px)')
    const onWide = () => {
      if (!wide.matches) return setMeOpen(false)
      setActiveGroup(g => (g === 'overview' ? 'selling' : g))
      setNavKey(k => (k === 'overview' ? 'selling' : k))
      setMeOpen(true)
    }
    wide.addEventListener('change', onWide)
    return () => wide.removeEventListener('change', onWide)
  }, [])
`)

fs.writeFileSync(file + '.before-desktop-layout', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
