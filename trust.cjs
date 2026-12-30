const fs = require('fs')
const files = { v: 'src/components/VouchSection.jsx', p: 'src/pages/PublicProfile.jsx' }
const raw = {}, s = {}
for (const k in files) { raw[k] = fs.readFileSync(files[k], 'utf8'); s[k] = raw[k].replace(/\r\n/g, '\n') }
if (s.p.includes('pp-tr-card')) { console.log('Already done'); process.exit() }
const at = (k, t) => {
  const i = s[k].indexOf(t)
  if (i < 0) { console.log('No change: could not find', t, 'in', files[k]); process.exit(1) }
  return i
}
const cut = (k, from, to, repl) => {
  const a = s[k].lastIndexOf('\n', at(k, from)) + 1
  const b = s[k].lastIndexOf('\n', at(k, to)) + 1
  s[k] = s[k].slice(0, a) + repl + s[k].slice(b)
}

cut('p', "<div hidden={tab !== 'trust'}>", "<div hidden={tab !== 'stats'}>", `          <div hidden={tab !== 'trust'}>
            <div className="pp-section">
              <section className="pp-tr-card">
                <h2>Can you trust this seller?</h2>
                <ul>
                  {[
                    [!!profile.is_verified,
                      profile.is_verified ? 'Identity verified' : 'Identity not verified yet',
                      profile.is_verified ? 'SokoMW has verified who this seller is.' : 'SokoMW has not confirmed who this seller is.'],
                    [dealCount > 0,
                      trustLoading ? 'Checking deals…' : dealCount > 0 ? dealCount + (dealCount === 1 ? ' completed deal' : ' completed deals') : 'No completed deals yet',
                      'Deals confirmed on SokoMW.'],
                  ].map(([ok, title, note]) => (
                    <li key={note} className={ok ? 'is-ok' : ''}>
                      <i aria-hidden="true">{ok ? '✓' : '–'}</i>
                      <div><strong>{title}</strong><span>{note}</span></div>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="pp-tr-card">
                <h2>What other members say</h2>
                <VouchSection targetUserId={id} viewerUserId={currentUserId} embedded />
              </section>
              <p className="pp-tr-safe"><strong>Stay safe:</strong> see the item before you pay.</p>
            </div>
          </div>
`)

cut('v', '{/* Personal connection signal', '{count === 0 ? (', `      {!isOwnProfile && !alreadyVouched && vouchChain?.degree === 2 && (
        <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#0B6B3E' }}>Someone you vouched for also vouches for this seller.</p>
      )}
`)
s.v = s.v
  .replace("' for this member'", "' for this seller'")
  .replace("'1 person vouches' : count + ' people vouch'} for this member", "'1 person vouches' : count + ' people vouch'} for this seller")
  .replace(": 'Vouch for this member'}", ": 'Vouch for this seller'}")
  .replace("'Withdraw your vouch'", "'Remove my vouch'")
  .replace("background: alreadyVouched ? '#fff' : '#0F9D58'", "background: alreadyVouched ? '#fff' : '#0B6B3E'")

const css = `.pp-tr-card{background:#fff;border:1px solid #E2E8E4;border-radius:16px;padding:16px;margin-bottom:12px}
.pp-tr-card h2{margin:0 0 12px;font-size:16px;color:#13201A}
.pp-tr-card ul{list-style:none;margin:0;padding:0;display:grid;gap:14px}
.pp-tr-card li{display:flex;gap:12px;align-items:flex-start}
.pp-tr-card li i{flex:0 0 28px;height:28px;border-radius:50%;display:grid;place-items:center;background:#EEF1EF;color:#54625A;font-style:normal;font-weight:700}
.pp-tr-card li.is-ok i{background:#0B6B3E;color:#fff}
.pp-tr-card li strong{display:block;font-size:14px;color:#13201A}
.pp-tr-card li span{display:block;font-size:13px;line-height:1.45;color:#54625A}
.pp-tr-safe{margin:0;padding:12px 16px;border-radius:14px;background:#FFF6DD;font-size:13px;color:#13201A}
`
const open = at('p', 'const PP_CSS = `') + 'const PP_CSS = `'.length
const close = s.p.indexOf('`', open)
s.p = s.p.slice(0, close) + css + s.p.slice(close)

for (const k in files) {
  fs.writeFileSync(files[k] + '.before-trust', raw[k])
  fs.writeFileSync(files[k], raw[k].includes('\r\n') ? s[k].replace(/\n/g, '\r\n') : s[k])
}
console.log('Done')
