import { useEffect, useState } from 'react'
import { validateStrongPassword } from '../../utils/validation'
import { supabase } from '../../lib/supabase'
import { registerPushNotifications } from '../../lib/pushNotifications'
import ChatSettingsPanel from '../ChatSettingsPanel'
import BlockedUsersPanel from '../BlockedUsersPanel'
import { setShowOnlineForUser } from '../../hooks/usePresence'

const css = `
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
.pa-pass input, .pa-pass button { display: block; box-sizing: border-box; width: 100%; min-height: 48px; margin-top: 10px; border-radius: 12px; font-family: inherit; font-size: 16px; }
.pa-pass input { padding: 0 14px; border: 1px solid #D5DDD8; background: #fff; color: #13201A; }
.pa-pass button { border: 0; background: #0B6B3E; color: #fff; font-weight: 700; cursor: pointer; }
.pa p { font-size: 14px; color: #13201A; }
.pa .pa-switch { display: flex; align-items: center; gap: 12px; }
.pa-switch span { flex: 1; }
.pa-switch i { position: relative; flex: none; width: 46px; height: 28px; border-radius: 99px; background: #C9D2CD; }
.pa-switch i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: left .15s; }
.pa-switch[aria-checked="true"] i { background: #0B6B3E; }
.pa-switch[aria-checked="true"] i::after { left: 21px; }
.pa-full { position: fixed; inset: 0 0 calc(70px + env(safe-area-inset-bottom, 0px)); z-index: 60; overflow-y: auto; background: #fff; }
`

const allowed = () => typeof Notification !== 'undefined' && Notification.permission === 'granted'

export default function PhoneAccount({ userId, email, since, type, onSafety, onSignOut }) {
  const [screen, setScreen] = useState('')
  const [notice, setNotice] = useState(allowed() ? 'Allowed on this device' : 'Tap to turn on')

  const [editing, setEditing] = useState(false)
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

  const [online, setOnline] = useState(null) // hidden-online
  const [onlineError, setOnlineError] = useState('')

  useEffect(() => {
    supabase.from('profiles').select('show_online').eq('id', userId).single()
      .then(({ data }) => {
        if (typeof data?.show_online === 'boolean') setOnline(data.show_online)
        else setOnlineError('Could not load this setting.')
      })
  }, [userId])

  async function toggleOnline() {
    const next = !online
    setOnline(next)
    setOnlineError('')
    try {
      if (!next) await setShowOnlineForUser(userId, false)
      const { data, error } = await supabase.from('profiles').update({ show_online: next }).eq('id', userId).select('id')
      if (error || !data?.length) throw error || new Error('Not saved')
      if (next) await setShowOnlineForUser(userId, true)
    } catch {
      setOnline(!next)
      setShowOnlineForUser(userId, !next).catch(() => {})
      setOnlineError('Could not change this. Try again.')
    }
  }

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
      <button type="button" className="pa-row pa-switch" role="switch" aria-checked={online === false} disabled={online === null} onClick={toggleOnline}>
        <span>
          <strong>Hide my online status</strong>
          <em>{onlineError || 'Also hides when you were last seen'}</em>
        </span>
        <i />
      </button>
      {row('Downloaded files', 'Chat storage on this device', () => setScreen('chat'))}
      {row('Blocked users', 'See and unblock people', () => setScreen('blocked'))}
      <h3>Notifications</h3>
      {row('Calls and messages', notice, turnOnNotifications)}
      <h3>Appearance</h3>
      <div className="pa-row"><strong>Language</strong><em>English · More languages coming soon</em></div>
      <div className="pa-row"><strong>Theme</strong><em>Light · Dark mode coming soon</em></div>
      <h3>Help</h3>
      {row('Safety centre', 'Help to stay safe', onSafety)}
      <h3>Account</h3>
      <div className="pa-row">
        <strong>{email}</strong>
        <em>{type}{since ? ' · Member since ' + since : ''}</em>
      </div>
      {row('Change password', 'Choose a new sign-in password', () => { setEditing(v => !v); setMessage('') })}
      {editing && (
        <div className="pa-pass">
          <input type="password" placeholder="New password" aria-label="New password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
          <input type="password" placeholder="Type it again" aria-label="Type the new password again" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} />
          <button type="button" onClick={changePassword} disabled={saving}>{saving ? 'Saving…' : 'Save password'}</button>
        </div>
      )}
      <p role="status">{message}</p>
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
