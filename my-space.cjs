const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const find = '.mp-page:not(.me-open) .me-head { padding-top: 8px; }'

if (original.includes('me-space')) { console.log('Already applied. No change.'); process.exit() }
if (original.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find the menu styles.'); process.exit(1) }

// The app already leaves room for the bottom bar, so the profile menu must not add it again
fs.writeFileSync(file, original.replace(find, find + `
    /* me-space */
    .mp-page:not(.me-open) { min-height: 0; padding-bottom: 0; background: #fff; }
    .mp-page:not(.me-open) .me-list { border-bottom: 0; }`))
console.log('Done')
