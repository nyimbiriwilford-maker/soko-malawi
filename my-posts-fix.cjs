const fs = require('fs')
const P = 'src/pages/Profile.jsx'
const C = 'src/components/profile/PhonePosts.jsx'
const originals = Object.fromEntries([P, C].map(f => [f, fs.readFileSync(f, 'utf8')]))
const files = Object.fromEntries(Object.entries(originals).map(([f, t]) => [f, t.replace(/\r\n/g, '\n')]))

if (files[C].includes('myShops')) { console.log('Already applied. No change.'); process.exit() }

function replace(file, find, next) {
  if (files[file].split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find in ' + file + ': ' + find); process.exit(1) }
  files[file] = files[file].replace(find, () => next)
}

// The shop lookup failed silently on a missing column or a second shop. Ask for any columns and take the newest.
replace(P, `      .select('id, name, slug, is_verified, logo_url, city, created_at, updated_at')
      .eq('owner_id', uid)
      .maybeSingle()`, `      .select('*')
      .eq('owner_id', uid)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()`)

// Looking for: Active and Expired
replace(C, "  const [error, setError] = useState('')\n", "  const [error, setError] = useState('')\n  const [ended, setEnded] = useState(false)\n  const [myShops, setMyShops] = useState(null)\n")
replace(C, "select('id, title, budget, status, image_url')", "select('id, title, budget, status, image_url, expires_at')")
replace(C, "? { id: item.id, title: item.title, image: item.image_url, sub: [money(item.budget), item.status].filter(Boolean).join(' · '),",
  `? { id: item.id, title: item.title, image: item.image_url,
            ended: ['fulfilled', 'closed', 'expired'].includes(item.status) || (!!item.expires_at && new Date(item.expires_at) < new Date()),
            sub: [money(item.budget), item.status === 'fulfilled' ? 'Fulfilled' : item.expires_at ? (new Date(item.expires_at) < new Date() ? 'Expired ' : 'Open until ') + new Date(item.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''].filter(Boolean).join(' · '),`)

replace(C, "  const row = (item) => (", `  // Load your shops when the Shop tab opens, and say so if it fails
  useEffect(() => {
    if (tab !== 'shop') return
    let stale = false
    setError('')
    setMyShops(null)
    supabase.from('shops').select('*').eq('owner_id', userId).then(({ data, error }) => {
      if (stale) return
      if (error) setError('Could not load your shop: ' + error.message)
      setMyShops(data || [])
    })
    return () => { stale = true }
  }, [tab, userId])

  const shown = tab === 'requests' ? data.rows.filter(r => r.ended === ended) : data.rows

  const row = (item) => (`)

replace(C, "          {error && <p className=\"pp-note\" role=\"alert\">{error}</p>}\n          {data.tab !== tab", `          {tab === 'requests' && (
            <div className="pp-sub">
              <button type="button" className={ended ? '' : 'on'} onClick={() => setEnded(false)}>Active</button>
              <button type="button" className={ended ? 'on' : ''} onClick={() => setEnded(true)}>Expired</button>
            </div>
          )}
          {error && <p className="pp-note" role="alert">{error}</p>}
          {data.tab !== tab`)

replace(C, "{data.tab === tab && !data.rows.length && !error && <p className=\"pp-note\">{tab === 'requests' ? 'You have not posted a request.' : 'You have not added a service.'}</p>}",
  "{data.tab === tab && !shown.length && !error && <p className=\"pp-note\">{tab === 'requests' ? (ended ? 'No expired requests.' : 'No active requests.') : 'You have not added a service.'}</p>}")
replace(C, '{data.tab === tab && data.rows.map(row)}', '{data.tab === tab && shown.map(row)}')

const a = files[C].indexOf("          {shop\n")
const b = files[C].indexOf("        </div>\n      )}\n    </section>", a)
if (a < 0 || b < 0) { console.log('Stopped, nothing changed. Could not find the Shop tab.'); process.exit(1) }
files[C] = files[C].slice(0, a) + `          {error && <p className="pp-note" role="alert">{error}</p>}
          {!myShops && <p className="pp-note">Loading…</p>}
          {myShops?.map(s => row({ id: s.id, title: s.name, image: s.logo_url, sub: 'Open your shop', to: '/shop/' + (s.slug || s.id) }))}
          {myShops && !myShops.length && !error && <><p className="pp-note">No shop is linked to this account.</p>{add('Create your shop', shopPath)}</>}
` + files[C].slice(b)

replace(C, '.pp-note {', `.pp-sub { display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: #EEF2EF; }
.pp-sub button { flex: 1; min-height: 40px; border: 0; border-radius: 9px; background: none; color: #54625A; font-weight: 600; }
.pp-sub button.on { background: #fff; color: #0B6B3E; }
.pp-note {`)

for (const f of [P, C]) {
  fs.writeFileSync(f + '.before-fix', originals[f])
  fs.writeFileSync(f, originals[f].includes('\r\n') ? files[f].replace(/\n/g, '\r\n') : files[f])
}
console.log('Done')
