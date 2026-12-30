const fs = require('fs')
const file = 'src/components/profile/PhoneAccount.jsx'
const original = fs.readFileSync(file, 'utf8')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('sendPasswordLink')) { console.log('Already applied. No change.'); process.exit() }

// Cut from the start marker up to (not including) the end marker
function swap(start, end, next) {
  const a = s.indexOf(start)
  const b = s.indexOf(end, a)
  if (a < 0 || b < 0) { console.log('Stopped, nothing changed. Could not find: ' + start); process.exit(1) }
  s = s.slice(0, a) + next + s.slice(b)
}

swap('  const [editing, setEditing]', '  async function turnOnNotifications() {', `  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')

  async function sendPasswordLink() {
    if (sending || !window.confirm('Email a password change link to ' + email + '?')) return
    setSending(true)
    setMessage('Sending…')
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/reset-password',
    })
    setSending(false)
    setMessage(error ? error.message : 'Check your email and open the link in this same browser.')
  }

`)

swap("      {row('Change password'", '      <p role="status">{message}</p>', "      {row('Change password', 'We email you a link to confirm it is you', sendPasswordLink)}\n")

s = s.replace(/import \{ validateStrongPassword \} from '[^']+'\n/, '')
s = s.replace(/\.pa-pass[^\n]*\n/g, '')

fs.writeFileSync(file + '.before-email', original)
fs.writeFileSync(file, s)
console.log('Done')
