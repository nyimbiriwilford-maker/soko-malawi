const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('PhoneNetwork')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

const component = `import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'

const css = \`
.pn { display: none; }
@media (max-width: 767px) {
  .pn { display: block; padding: 0 16px 16px; background: #fff; }
  .mp-page.me-phone .mp-topbar, .mp-page.me-phone .mp-shell { display: none !important; }
  .mp-page.me-phone { min-height: 0; padding-bottom: 0; background: #fff; }
}
.pn h2 { margin: 0 0 12px; font-size: 22px; color: #13201A; }
.pn button { font-family: inherit; cursor: pointer; }
.pn-tabs { display: flex; gap: 4px; padding: 4px; background: #EEF2EF; border-radius: 12px; }
.pn-tabs button { flex: 1; min-height: 40px; border: 0; border-radius: 9px; background: none; color: #54625A; font-weight: 600; }
.pn-tabs button.on { background: #fff; color: #0B6B3E; }
.pn-row { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid #E8ECE9; }
.pn-row .pn-who { display: flex; flex: 1; min-width: 0; align-items: center; gap: 12px; padding: 0; border: 0; background: none; text-align: left; }
.pn-pic { display: grid; place-items: center; flex: none; width: 48px; height: 48px; border-radius: 50%; object-fit: cover; background: #DCEFE4; color: #0B6B3E; font-weight: 800; }
.pn-who strong { display: block; font-size: 15px; color: #13201A; overflow-wrap: anywhere; }
.pn-who em { font-style: normal; font-size: 13px; color: #54625A; }
.pn-row .pn-remove { min-height: 40px; padding: 0 14px; border: 1px solid #D5DDD8; border-radius: 10px; background: #fff; font-size: 13px; font-weight: 600; color: #13201A; }
.pn-empty { padding: 40px 0; text-align: center; color: #54625A; }
\`

export default function PhoneNetwork({ userId, onChange }) {
  const navigate = useNavigate()
  const [following, setFollowing] = useState(false)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const mine = following ? 'follower_id' : 'seller_id'
  const other = following ? 'seller_id' : 'follower_id'

  useEffect(() => {
    let stale = false
    setRows(null)
    setError('')
    supabase.from('seller_follows')
      .select(\`id, \${other}, person:profiles!seller_follows_\${other}_fkey(full_name, avatar_url, city)\`)
      .eq(mine, userId)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (stale) return
        if (error) setError('Could not load this list. Try again.')
        setRows(data || [])
      })
    return () => { stale = true }
  }, [userId, mine, other])

  async function remove(row) {
    if (!window.confirm(following ? 'Unfollow this seller?' : 'Remove this follower?')) return
    const { data, error } = await supabase.from('seller_follows').delete().eq('id', row.id).select('id')
    if (error || !data?.length) { setError('That did not work. Try again.'); return }
    setRows(list => list.filter(r => r.id !== row.id))
    onChange()
  }

  return (
    <section className="pn" aria-label="Followers and following">
      <style>{css}</style>
      <h2>Followers and following</h2>
      <div className="pn-tabs">
        <button type="button" className={following ? '' : 'on'} onClick={() => setFollowing(false)}>Followers</button>
        <button type="button" className={following ? 'on' : ''} onClick={() => setFollowing(true)}>Following</button>
      </div>
      {error && <p className="pn-empty" role="alert">{error}</p>}
      {!rows && <p className="pn-empty">Loading…</p>}
      {rows && !rows.length && !error && <p className="pn-empty">{following ? 'You are not following anyone yet.' : 'No followers yet.'}</p>}
      {rows?.map(row => (
        <div className="pn-row" key={row.id}>
          <button type="button" className="pn-who" onClick={() => navigate('/profile/' + row[other])}>
            {row.person?.avatar_url
              ? <img className="pn-pic" src={row.person.avatar_url} alt="" />
              : <span className="pn-pic">{(row.person?.full_name || '?')[0].toUpperCase()}</span>}
            <span>
              <strong>{row.person?.full_name || 'SokoMW user'}</strong>
              <em>{row.person?.city}</em>
            </span>
          </button>
          <button type="button" className="pn-remove" onClick={() => remove(row)}>{following ? 'Unfollow' : 'Remove'}</button>
        </div>
      ))}
    </section>
  )
}
`

const imp = "import VerificationModal from '../components/VerificationModal'\n"
replace(imp, imp + "import PhoneNetwork from '../components/profile/PhoneNetwork'\n")

replace("activeGroup === 'trust' ? ' me-phone' : ''", "(activeGroup === 'trust' || activeGroup === 'network') ? ' me-phone' : ''")

replace('<section className="me-head"', `{meOpen && activeGroup === 'network' && (
        <PhoneNetwork userId={user.id} onChange={() => loadNetworkCounts(user.id)} />
      )}

      <section className="me-head"`)

fs.writeFileSync('src/components/profile/PhoneNetwork.jsx', component)
fs.writeFileSync(file + '.before-network', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
