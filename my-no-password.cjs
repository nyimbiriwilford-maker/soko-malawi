const fs = require('fs')
const file = 'src/components/profile/PhoneAccount.jsx'
let s = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const stop = (why) => { console.log('Stopped, nothing changed. ' + why); process.exit(1) }

if (!s.includes('hidden-online')) stop('The online switch is missing. Run: git restore ' + file)
if (!s.includes("row('Change password'")) { console.log('Already removed. No change.'); process.exit() }

function cut(start, end) {
  const a = s.indexOf(start)
  const b = s.indexOf(end, a)
  if (a < 0 || b < 0) stop('Run "git restore ' + file + '" first.')
  s = s.slice(0, a) + s.slice(b)
}

cut('  const [editing, setEditing]', '  const [online, setOnline]')
cut("      {row('Change password'", '      <button type="button" className="pa-out"')
s = s.replace(/import \{ validateStrongPassword \} from '[^']+'\n/, '')
s = s.replace(/(\.pa-pass|\.pa p )[^\n]*\n/g, '')

fs.writeFileSync(file, s)
console.log('Done')
