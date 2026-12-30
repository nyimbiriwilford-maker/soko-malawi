const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('me-selling')) { console.log('Already applied. No change.'); process.exit() }

const find = '<div className="me-list">\n'
if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find the profile list.'); process.exit(1) }

const rows = `        {/* me-selling */}
        {[
          ['package', 'My listings', activeListing.length + ' active', () => openGroup('selling')],
          ['checkCircle', 'Sold items', soldListings.length + ' sold', () => openGroup('sold')],
          ['store', 'My shop', shop ? shop.name : 'Create your shop', () => navigate(shopPath)],
        ].map(([icon, title, sub, open]) => (
          <button type="button" className="me-row" key={title} onClick={open}>
            <MpIcon name={icon} size={22} />
            <span>
              <strong>{title}</strong>
              <em>{sub}</em>
            </span>
            <b aria-hidden="true">›</b>
          </button>
        ))}
`
s = s.replace(find, () => find + rows)

fs.writeFileSync(file + '.before-selling', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
