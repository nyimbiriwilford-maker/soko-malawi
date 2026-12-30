const fs = require('fs')
const file = 'src/components/profile/PhoneAccount.jsx'
const original = fs.readFileSync(file, 'utf8')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('changePassword')) { console.log('Already applied. No change.'); process.exit() }
if (!s.includes('Settings and privacy')) { console.log('Run my-settings.cjs first. Nothing changed.'); process.exit(1) }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

replace("import { useState } from 'react'\n", "import { useState } from 'react'\nimport { validateStrongPassword } from '../../utils/validation'\n")

replace("  async function turnOnNotifications() {", `  const [editing, setEditing] = useState(false)
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function changePassword() {
    const weak = validateStrongPassword(password)
    if (weak) return setMessage(weak)
    if (password !== again) return setMessage('The two passwords do not match.')
    setSaving(true)
    const { error } = await supabase.auth.updateUser({ password })
    setSaving(false)
    if (error) return setMessage(error.message)
    setPassword('')
    setAgain('')
    setEditing(false)
    setMessage('Password changed.')
  }

  async function turnOnNotifications() {`)

replace('      <button type="button" className="pa-out"', `      {row('Change password', 'Choose a new sign-in password', () => { setEditing(v => !v); setMessage('') })}
      {editing && (
        <div className="pa-pass">
          <input type="password" placeholder="New password" aria-label="New password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
          <input type="password" placeholder="Type it again" aria-label="Type the new password again" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} />
          <button type="button" onClick={changePassword} disabled={saving}>{saving ? 'Saving…' : 'Save password'}</button>
        </div>
      )}
      <p role="status">{message}</p>
      <button type="button" className="pa-out"`)

replace('.pa-full {', `.pa-pass input, .pa-pass button { display: block; box-sizing: border-box; width: 100%; min-height: 48px; margin-top: 10px; border-radius: 12px; font-family: inherit; font-size: 16px; }
.pa-pass input { padding: 0 14px; border: 1px solid #D5DDD8; background: #fff; color: #13201A; }
.pa-pass button { border: 0; background: #0B6B3E; color: #fff; font-weight: 700; cursor: pointer; }
.pa p { font-size: 14px; color: #13201A; }
.pa-full {`)

fs.writeFileSync(file + '.before-password', original)
fs.writeFileSync(file, s)
console.log('Done')
