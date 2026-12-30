const fs = require('fs')
const P = 'src/pages/Profile.jsx'
const A = 'src/components/profile/PhoneAccount.jsx'
const E = 'src/components/profile/PhoneEdit.jsx'
const originals = Object.fromEntries([P, A, E].map(f => [f, fs.readFileSync(f, 'utf8')]))
const files = Object.fromEntries(Object.entries(originals).map(([f, t]) => [f, t.replace(/\r\n/g, '\n')]))

if (files[P].includes('PhoneSaved')) { console.log('Already applied. No change.'); process.exit() }

function replace(file, find, next) {
  if (files[file].split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find in ' + file + ': ' + find); process.exit(1) }
  files[file] = files[file].replace(find, () => next)
}

const component = `import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'

const css = \`
.ps { display: none; }
@media (max-width: 767px) {
  .ps { display: block; padding: 0 16px 16px; background: #fff; }
  .mp-page.me-phone .mp-topbar, .mp-page.me-phone .mp-shell { display: none !important; }
  .mp-page.me-phone { min-height: 0; padding-bottom: 0; background: #fff; }
}
.ps h2 { margin: 0 0 8px; font-size: 22px; color: #13201A; }
.ps button { font-family: inherit; cursor: pointer; }
.ps-item { display: flex; align-items: center; gap: 10px; padding: 12px 0; border-bottom: 1px solid #E8ECE9; }
.ps .ps-open { display: flex; flex: 1; min-width: 0; align-items: center; gap: 12px; padding: 0; border: 0; background: none; text-align: left; }
.ps-pic { flex: none; width: 64px; height: 64px; border-radius: 12px; object-fit: cover; background: #EEF2EF; }
.ps-open span { min-width: 0; }
.ps strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; color: #13201A; }
.ps em { font-style: normal; font-size: 14px; font-weight: 700; color: #0B6B3E; }
.ps em.sold { color: #B42318; }
.ps .ps-remove { min-height: 40px; padding: 0 12px; border: 1px solid #D5DDD8; border-radius: 10px; background: #fff; color: #13201A; font-size: 13px; font-weight: 600; }
.ps-note { padding: 32px 0; text-align: center; color: #54625A; }
\`

export default function PhoneSaved({ userId, onCount }) {
  const navigate = useNavigate()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let stale = false
    async function load() {
      const saves = await supabase.from('listing_saves').select('listing_id')
        .eq('user_id', userId).order('created_at', { ascending: false })
      if (saves.error) throw saves.error
      const ids = saves.data.map(row => row.listing_id)
      let found = []
      if (ids.length) {
        const res = await supabase.from('listings').select('id, title, price, images, status').in('id', ids)
        if (res.error) throw res.error
        found = res.data
      }
      // Keep newest saved first, and keep items that are no longer visible so they can be removed
      if (!stale) setItems(ids.map(id => found.find(l => l.id === id) || { id, gone: true }))
    }
    load().catch(() => { if (!stale) { setError('Could not load saved listings. Try again.'); setItems([]) } })
    return () => { stale = true }
  }, [userId])

  async function remove(id) {
    const { data, error } = await supabase.from('listing_saves').delete()
      .eq('user_id', userId).eq('listing_id', id).select('id')
    if (error || !data?.length) { setError('Could not remove it. Try again.'); return }
    setError('')
    const next = items.filter(item => item.id !== id)
    setItems(next)
    onCount(next.length)
  }

  return (
    <section className="ps" aria-label="Saved listings">
      <style>{css}</style>
      <h2>Saved listings</h2>
      {error && <p className="ps-note" role="alert">{error}</p>}
      {!items && <p className="ps-note">Loading…</p>}
      {items && !items.length && !error && <p className="ps-note">Nothing saved yet.</p>}
      {items?.map(item => (
        <div className="ps-item" key={item.id}>
          <button type="button" className="ps-open" disabled={item.gone} onClick={() => navigate('/listing/' + item.id)}>
            {item.images?.[0] ? <img className="ps-pic" src={item.images[0]} alt="" loading="lazy" /> : <span className="ps-pic" />}
            <span>
              <strong>{item.gone ? 'No longer available' : item.title}</strong>
              {!item.gone && (item.status === 'sold'
                ? <em className="sold">Sold</em>
                : <em>{Number(item.price) ? 'MWK ' + Number(item.price).toLocaleString() : 'No price'}</em>)}
            </span>
          </button>
          <button type="button" className="ps-remove" onClick={() => remove(item.id)}>Remove</button>
        </div>
      ))}
    </section>
  )
}
`

replace(P, "import VerificationModal from '../components/VerificationModal'\n",
  "import VerificationModal from '../components/VerificationModal'\nimport PhoneSaved from '../components/profile/PhoneSaved'\n")

const hook = '  const { attention: verifyAlert, refresh: refreshVerifyAlert } = useVerificationAttention(user?.id)\n'
replace(P, hook, hook + `  const [savedCount, setSavedCount] = useState(null)
  useEffect(() => {
    if (!user?.id) return
    supabase.from('listing_saves').select('id', { count: 'exact', head: true }).eq('user_id', user.id)
      .then(({ count }) => setSavedCount(count ?? 0))
  }, [user?.id])
`)

replace(P, "activeGroup === 'buying' || activeGroup === 'settings') ? ' me-phone'", "activeGroup === 'buying' || activeGroup === 'saved' || activeGroup === 'settings') ? ' me-phone'")

replace(P, '<section className="me-head"', `{meOpen && activeGroup === 'saved' && (
        <PhoneSaved userId={user.id} onCount={setSavedCount} />
      )}

      <section className="me-head"`)

// New row directly below My shop
const shop = "          ['store', 'My shop', shop ? shop.name : 'Create your shop', () => navigate(shopPath)],\n"
replace(P, shop, shop + "          ['heart', 'Saved listings', savedCount === null ? 'Items you saved' : savedCount + ' saved', () => openGroup('saved')],\n")

// Name editing moves into Settings and privacy
replace(P, "          ['user', 'Edit profile', 'Name, phone and city', () => openGroup('profile', { edit: true })],\n", '')
replace(P, '<PhoneAccount userId={user.id}', "<PhoneAccount onPersonal={() => openGroup('profile', { edit: true })} userId={user.id}")

replace(A, 'onSafety, onSignOut }', 'onSafety, onSignOut, onPersonal }')
replace(A, '      <h3>Privacy</h3>\n', "      <h3>Privacy</h3>\n      {row('Personal information', 'Your name, phone and city', onPersonal)}\n")

replace(E, '<section className="pe" aria-label="Edit profile">', '<section className="pe" aria-label="Personal information">')
replace(E, '<h2>Edit profile</h2>', '<h2>Personal information</h2>')

fs.writeFileSync('src/components/profile/PhoneSaved.jsx', component)
for (const f of [P, A, E]) {
  fs.writeFileSync(f + '.before-saved', originals[f])
  fs.writeFileSync(f, originals[f].includes('\r\n') ? files[f].replace(/\n/g, '\r\n') : files[f])
}
console.log('Done')
