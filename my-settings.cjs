const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const panel = 'src/components/profile/PhoneAccount.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('Settings and privacy')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

// One row for active and sold items
replace("['package', 'My listings', activeListing.length + ' active',", "['package', 'My listings', activeListing.length + ' active · ' + soldListings.length + ' sold',")
replace("          ['checkCircle', 'Sold items', soldListings.length + ' sold', () => openGroup('sold')],\n", '')

// One row for all settings
replace("['settings', 'Account', 'Email and membership',", "['settings', 'Settings and privacy', 'Privacy, notifications, account',")
replace("          ['info', 'Safety centre', 'Help to stay safe', () => navigate('/safety')],\n", '')
replace('<PhoneAccount email={user.email}', "<PhoneAccount userId={user.id} onSafety={() => navigate('/safety')} email={user.email}")

const component = `import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { registerPushNotifications } from '../../lib/pushNotifications'
import ChatSettingsPanel from '../ChatSettingsPanel'
import BlockedUsersPanel from '../BlockedUsersPanel'
import { setShowOnlineForUser } from '../../hooks/usePresence'

const css = \`
.pa { display: none; }
@media (max-width: 767px) {
  .pa { display: block; padding: 0 16px 16px; background: #fff; }
  .mp-page.me-phone .mp-topbar, .mp-page.me-phone .mp-shell { display: none !important; }
  .mp-page.me-phone { min-height: 0; padding-bottom: 0; background: #fff; }
}
.pa h2 { margin: 0 0 8px; font-size: 22px; color: #13201A; }
.pa h3 { margin: 18px 0 0; font-size: 13px; color: #0B6B3E; }
.pa .pa-row { display: block; width: 100%; min-height: 60px; padding: 10px 0; border: 0; border-bottom: 1px solid #E8ECE9; background: none; font-family: inherit; text-align: left; cursor: pointer; }
.pa strong { display: block; font-size: 15px; font-weight: 600; color: #13201A; overflow-wrap: anywhere; }
.pa em { font-style: normal; font-size: 13px; color: #54625A; }
.pa .pa-out { width: 100%; min-height: 48px; margin-top: 24px; border: 1px solid #F0C9C5; border-radius: 99px; background: #fff; color: #B42318; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
.pa-full { position: fixed; inset: 0 0 calc(70px + env(safe-area-inset-bottom, 0px)); z-index: 60; overflow-y: auto; background: #fff; }
\`

const allowed = () => typeof Notification !== 'undefined' && Notification.permission === 'granted'

export default function PhoneAccount({ userId, email, since, type, onSafety, onSignOut }) {
  const [screen, setScreen] = useState('')
  const [notice, setNotice] = useState(allowed() ? 'Allowed on this device' : 'Tap to turn on')

  async function turnOnNotifications() {
    setNotice('Turning on…')
    const done = await registerPushNotifications(userId, supabase)
    setNotice(done ? 'Allowed on this device'
      : typeof Notification !== 'undefined' && Notification.permission === 'denied'
        ? 'Blocked. Allow them in your browser settings.'
        : 'Could not turn on here. Try the live site.')
  }

  const row = (title, sub, onClick) => (
    <button type="button" className="pa-row" onClick={onClick}>
      <strong>{title}</strong>
      <em>{sub}</em>
    </button>
  )

  return (
    <section className="pa" aria-label="Settings and privacy">
      <style>{css}</style>
      <h2>Settings and privacy</h2>
      <h3>Privacy</h3>
      {row('Online status and storage', 'Who sees you online, downloaded files', () => setScreen('chat'))}
      {row('Blocked users', 'See and unblock people', () => setScreen('blocked'))}
      <h3>Notifications</h3>
      {row('Calls and messages', notice, turnOnNotifications)}
      <h3>Help</h3>
      {row('Safety centre', 'Help to stay safe', onSafety)}
      <h3>Account</h3>
      <div className="pa-row">
        <strong>{email}</strong>
        <em>{type}{since ? ' · Member since ' + since : ''}</em>
      </div>
      <button type="button" className="pa-out" onClick={onSignOut}>Log out</button>
      {screen && (
        <div className="pa-full">
          {screen === 'chat'
            ? <ChatSettingsPanel currentUser={{ id: userId }} onBack={() => setScreen('')} onOnlineChanged={setShowOnlineForUser} />
            : <BlockedUsersPanel currentUser={{ id: userId }} onBack={() => setScreen('')} onUnblocked={async () => {}} />}
        </div>
      )}
    </section>
  )
}
`

fs.writeFileSync(panel + '.before-settings', fs.readFileSync(panel, 'utf8'))
fs.writeFileSync(file + '.before-settings', original)
fs.writeFileSync(panel, component)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
