const fs = require('fs')
const file = 'src/components/profile/PhoneAccount.jsx'
const original = fs.readFileSync(file, 'utf8')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('hidden-online')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

replace("import { useState } from 'react'", "import { useEffect, useState } from 'react'")

// Same steps as the switch in the chat list's 3-dot menu (hidden-online)
replace('  async function turnOnNotifications() {', `  const [online, setOnline] = useState(null) // hidden-online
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

  async function turnOnNotifications() {`)

replace("      {row('Online status and storage', 'Who sees you online, downloaded files', () => setScreen('chat'))}\n",
`      <button type="button" className="pa-row pa-switch" role="switch" aria-checked={online === false} disabled={online === null} onClick={toggleOnline}>
        <span>
          <strong>Hide my online status</strong>
          <em>{onlineError || 'Also hides when you were last seen'}</em>
        </span>
        <i />
      </button>
      {row('Downloaded files', 'Chat storage on this device', () => setScreen('chat'))}
`)

replace('      <h3>Help</h3>\n', `      <h3>Appearance</h3>
      <div className="pa-row"><strong>Language</strong><em>English · More languages coming soon</em></div>
      <div className="pa-row"><strong>Theme</strong><em>Light · Dark mode coming soon</em></div>
      <h3>Help</h3>
`)

replace('.pa-full {', `.pa .pa-switch { display: flex; align-items: center; gap: 12px; }
.pa-switch span { flex: 1; }
.pa-switch i { position: relative; flex: none; width: 46px; height: 28px; border-radius: 99px; background: #C9D2CD; }
.pa-switch i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: left .15s; }
.pa-switch[aria-checked="true"] i { background: #0B6B3E; }
.pa-switch[aria-checked="true"] i::after { left: 21px; }
.pa-full {`)

fs.writeFileSync(file + '.before-privacy', original)
fs.writeFileSync(file, s)
console.log('Done')
