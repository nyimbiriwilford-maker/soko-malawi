const fs = require('fs')
const file = 'src/components/profile/PhoneAccount.jsx'
const backup = file + '.before-email'
const stop = (why) => { console.log('Stopped, nothing changed. ' + why); process.exit(1) }

// Rebuild from the copy saved before the email change
if (!fs.existsSync(backup)) stop('The backup file is missing.')
let s = fs.readFileSync(backup, 'utf8').replace(/\r\n/g, '\n')
if (!s.includes('hidden-online')) stop('The backup has no online switch.')

function cut(start, end, next) {
  const a = s.indexOf(start)
  const b = s.indexOf(end, a)
  if (a < 0 || b < 0) stop('Could not find: ' + start)
  s = s.slice(0, a) + next + s.slice(b)
}

// Replace only the password code, and keep the online switch
cut('  const [editing, setEditing]', '  const [online, setOnline]', `  const [sending, setSending] = useState(false)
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
cut("      {row('Change password'", '      <p role="status">{message}</p>', "      {row('Change password', 'We email you a link to confirm it is you', sendPasswordLink)}\n")

s = s.replace(/import \{ validateStrongPassword \} from '[^']+'\n/, '')
s = s.replace(/\.pa-pass[^\n]*\n/g, '')

fs.writeFileSync(file, s)
console.log('Done')
