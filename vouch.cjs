const fs = require('fs')
const files = { v: 'src/components/VouchSection.jsx', p: 'src/pages/PublicProfile.jsx' }
const raw = {}, s = {}
for (const k in files) { raw[k] = fs.readFileSync(files[k], 'utf8'); s[k] = raw[k].replace(/\r\n/g, '\n') }
if (s.p.includes('pp-vouched')) { console.log('Already done'); process.exit() }
const at = (k, t) => {
  const i = s[k].indexOf(t)
  if (i < 0) { console.log('No change: could not find', t, 'in', files[k]); process.exit(1) }
  return i
}
const put = (k, find, repl) => { at(k, find); s[k] = s[k].replace(find, () => repl) }

// 1. Short vouch list: who, and when
const list = `      {count === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: '#54625A' }}>No vouches yet.</p>
      ) : (
        <div style={{ border: '1px solid #E2E8E4', borderRadius: 14, padding: '12px 14px', display: 'grid', gap: 12 }}>
          <strong style={{ fontSize: 15 }}>{count === 1 ? '1 person vouches' : count + ' people vouch'} for this member</strong>
          {visibleVouches.map((v) => (
            <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Avatar profile={v.profiles} size={36} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{v.profiles?.full_name || 'Community member'}</div>
                <div style={{ fontSize: 12, color: '#54625A' }}>
                  Vouched {new Date(v.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                </div>
              </div>
            </div>
          ))}
          {count > 3 && (
            <button type="button" onClick={() => setExpanded((x) => !x)}
              style={{ minHeight: 44, border: 0, background: 'none', color: '#0B6B3E', fontWeight: 700, cursor: 'pointer' }}>
              {expanded ? 'Show fewer' : 'See all ' + count}
            </button>
          )}
        </div>
      )}
      <p style={{ margin: 0, fontSize: 12, color: '#54625A' }}>A vouch is a member's personal word, not a guarantee by SokoMW.</p>
`
const a = s.v.lastIndexOf('\n', at('v', '{/* Social proof')) + 1
const b = s.v.lastIndexOf('\n', at('v', '{/* Vouch CTA')) + 1
s.v = s.v.slice(0, a) + list + s.v.slice(b)
// Lets someone who already vouched withdraw it
put('v', '{canVouch ? (', '{canVouch || alreadyVouched ? (')

// 2. One line under the seller's name
put('p', 'dealCount, loading: trustLoading }', 'dealCount, vouchesIn, loading: trustLoading }')
put('p', '<div className="pp-meta-col">', `{vouchesIn?.length > 0 && (
            <button type="button" className="pp-vouched" onClick={() => setTab('trust')}>
              🤝 Vouched for by {vouchesIn.length === 1 ? '1 person' : vouchesIn.length + ' people'} ›
            </button>
          )}
          <div className="pp-meta-col">`)
// The unexplained score number goes
s.p = s.p.replace(/\{!trustLoading && trustScoreTotal != null && \(\s*<div className="pp-trust-score-pill">[\s\S]*?<\/div>\s*\)\}/, '')
const open = at('p', 'const PP_CSS = `') + 'const PP_CSS = `'.length
const close = s.p.indexOf('`', open)
s.p = s.p.slice(0, close) + '.pp-vouched{min-height:44px;border:0;background:none;color:#0B6B3E;font:600 13px inherit;font-family:inherit;cursor:pointer}\n' + s.p.slice(close)

for (const k in files) {
  fs.writeFileSync(files[k] + '.before-vouch', raw[k])
  fs.writeFileSync(files[k], raw[k].includes('\r\n') ? s[k].replace(/\n/g, '\r\n') : s[k])
}
console.log('Done')
