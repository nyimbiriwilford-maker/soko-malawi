const fs = require('fs'), f = 'src/pages/Profile.jsx'
const raw = fs.readFileSync(f, 'utf8'), crlf = raw.includes('\r\n')
let s = raw.replace(/\r\n/g, '\n')
if (s.includes('className="me-head"')) { console.log('Already done'); process.exit() }
const at = (t, from = 0) => {
  const i = s.indexOf(t, from)
  if (i < 0) { console.log('No change: could not find', t); process.exit(1) }
  return i
}
const hero = s.lastIndexOf('\n', at('<section className="mp-hero-premium"')) + 1
s = s.slice(0, hero) + `      <section className="me-head" aria-label="My profile">
        <button type="button" className="me-view" onClick={() => navigate('/profile/' + user.id)}>View as buyer</button>
        <button type="button" className="me-photo" onClick={() => fileRef.current?.click()} disabled={uploadingAvatar}>
          <span className="me-circle">
            {profile.avatar_url
              ? <img src={profile.avatar_url} alt="" />
              : (profile.full_name || user.email || 'U')[0].toUpperCase()}
          </span>
          {uploadingAvatar ? 'Uploading…' : 'Edit photo'}
        </button>
        <h2>{profile.full_name || 'Add your name'}</h2>
        <p className={profile.is_verified ? 'me-ok' : 'me-no'}>{profile.is_verified ? '✓ Verified seller' : 'Not verified yet'}</p>
        <button type="button" className="me-sell" onClick={() => navigate('/post')}>+ Sell an item</button>
      </section>

` + s.slice(hero)

const css = `
  .me-head { display: none; }
  @media (max-width: 767px) {
    .mp-hero-premium { display: none !important; }
    .me-head { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 4px 24px 18px; background: #fff; border-bottom: 8px solid #E8ECE9; text-align: center; }
    .me-head button { font-family: inherit; cursor: pointer; }
    .me-view { align-self: flex-end; min-height: 44px; border: 0; background: none; color: #0B6B3E; font-weight: 600; }
    .me-photo { display: flex; flex-direction: column; align-items: center; gap: 8px; border: 0; background: none; color: #0B6B3E; font-weight: 600; }
    .me-circle { width: 128px; height: 128px; border-radius: 50%; overflow: hidden; display: grid; place-items: center; background: #DCEFE4; font-size: 40px; font-weight: 800; }
    .me-circle img { width: 100%; height: 100%; object-fit: cover; }
    .me-head h2 { margin: 6px 0 0; font-size: 22px; color: #13201A; overflow-wrap: anywhere; }
    .me-head p { margin: 0; font-size: 14px; font-weight: 600; }
    .me-ok { color: #0B6B3E; }
    .me-no { color: #54625A; }
    .me-sell { width: 100%; max-width: 360px; min-height: 48px; margin-top: 8px; border: 0; border-radius: 99px; background: #0B6B3E; color: #fff; font-size: 15px; font-weight: 800; }
  }
`
const open = at('const css = `') + 'const css = `'.length
const close = at('`', open)
s = s.slice(0, close) + css + s.slice(close)

fs.writeFileSync(f + '.before-header', raw)
fs.writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
