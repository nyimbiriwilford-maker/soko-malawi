const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('me-cover')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

replace('<section className="me-head"', `<section className="me-cover" aria-label="Cover photo">
        {profile.cover_url && <img src={profile.cover_url} alt="" />}
        <div>
          <button type="button" onClick={() => coverRef.current?.click()} disabled={uploadingCover}>
            {uploadingCover ? 'Uploading…' : profile.cover_url ? 'Change cover' : 'Add cover photo'}
          </button>
          {profile.cover_url && (
            <button type="button" onClick={() => window.confirm('Remove your cover photo?') && removeCover()}>Remove</button>
          )}
        </div>
      </section>

      <section className="me-head"`)

// Cover goes across the top; the menu and section move down one row
replace('grid-template-rows: auto 1fr;', 'grid-template-rows: auto auto 1fr;')
replace('.mp-page > .me-head { grid-column: 1; grid-row: 1;', '.mp-page > .me-head { grid-column: 1; grid-row: 2;')
replace('.mp-page > .me-list { grid-column: 1; grid-row: 2;', '.mp-page > .me-list { grid-column: 1; grid-row: 3;')
replace('.mp-page > .pa { grid-column: 2; grid-row: 1 / span 2;', '.mp-page > .pa { grid-column: 2; grid-row: 2 / span 2; margin-top: 16px;')

replace('  /* me-desk */\n', `  .me-cover { display: none; }
  @media (min-width: 768px) {
    .mp-page > .me-cover { grid-column: 1 / -1; grid-row: 1; display: block; position: relative; height: clamp(180px, 22vw, 260px); overflow: hidden; border-radius: 16px; background: linear-gradient(120deg, #0B6B3E, #1C9A5F 60%, #F4B740); }
    .mp-page .me-cover img { width: 100%; height: 100%; object-fit: cover; }
    .mp-page .me-cover div { position: absolute; right: 14px; bottom: 14px; display: flex; gap: 8px; }
    .mp-page .me-cover button { min-height: 38px; padding: 0 14px; border: 0; border-radius: 10px; background: rgba(255,255,255,.94); color: #13201A; font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.18); }
    /* The profile photo overlaps the cover */
    .mp-page > .me-head { position: relative; z-index: 2; margin: -56px 12px 0; padding-top: 0; border-radius: 16px 16px 0 0; }
    .mp-page > .me-list { margin: 0 12px; }
    .mp-page .me-photo { margin-top: -4px; }
    .mp-page .me-circle { width: 112px; height: 112px; border: 4px solid #fff; box-shadow: 0 2px 10px rgba(0,0,0,.14); }
    .mp-page .me-view { order: 5; align-self: center; margin-top: 6px; }
  }
  /* me-desk */
`)

// Later rules win, so place the overlap styles after the first desktop block
const a = s.indexOf('  .me-cover { display: none; }\n')
const b = s.indexOf('  /* me-desk */\n', a)
const block = s.slice(a, b)
s = s.slice(0, a) + s.slice(b)
const c = s.indexOf('.mp-page .me-row b { font-size: 20px;')
const d = s.indexOf('\n  }\n', c) + 5
if (c < 0 || d < 5) { console.log('Stopped, nothing changed. Could not find the desktop styles.'); process.exit(1) }
s = s.slice(0, d) + block + s.slice(d)

fs.writeFileSync(file + '.before-cover', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
