const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')

const fixes = [
  // Any Back now returns to the menu, even after a page refresh
  ['const onBack = (e) => { if (!e.state?.me) setMeOpen(false) }', 'const onBack = () => setMeOpen(false)'],
  // The on-screen button closes the section straight away
  ['onClick={() => (window.history.state?.me ? window.history.back() : setMeOpen(false))}>‹ Profile',
   'onClick={() => { setMeOpen(false); if (window.history.state?.me) window.history.back() }}>‹ Profile'],
]

if (original.includes(fixes[0][1])) { console.log('Already applied. No change.'); process.exit() }
let s = original
for (const [find, next] of fixes) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}
fs.writeFileSync(file, s)
console.log('Done')
