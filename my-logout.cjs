const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')

const fixes = [
  [/(onClick=\{confirmSignOut\}>\r?\n[ \t]*)<span><strong>Log out<\/strong><\/span>/, '$1<MpIcon name="logOut" size={22} />\n          <span><strong>Log out</strong></span>'],
  [/\['shieldCheck', 'Safety centre'/, "['info', 'Safety centre'"],
]

let s = original
for (const [find, next] of fixes) {
  if (!find.test(s)) { console.log('Stopped, nothing changed. Already applied, or the menu has changed.'); process.exit(1) }
  s = s.replace(find, next)
}
fs.writeFileSync(file, s)
console.log('Done')
