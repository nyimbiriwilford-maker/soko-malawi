const fs = require('fs')
const file = 'src/pages/ShopPage.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('shop-phone-fix')) { console.log('Already applied. No change.'); process.exit() }

const anchor = '\n`\n\nconst Icon = {'
if (s.split(anchor).length !== 2) { console.log('Stopped, nothing changed.'); process.exit(1) }

s = s.replace(anchor, () => `
  /* shop-phone-fix: photo buttons and owner buttons on phones */
  @media (max-width: 900px) {
    .sp-root .sp-logo-overlay { inset: auto -8px -8px auto; width: 30px; height: 30px; border: 2px solid #fff; border-radius: 50%; background: #E8ECE9 !important; display: grid; place-items: center; }
    .sp-root .sp-logo-overlay-btn { padding: 0; border: 0; background: none; box-shadow: none; font-size: 0; }
    .sp-root .sp-logo-overlay-btn::before { content: '📷'; font-size: 13px; }
    .sp-root .sp-cover-overlay { top: 10px; right: 10px; bottom: auto; left: auto; }
    .sp-root .sp-cover-overlay-btn { display: flex; align-items: center; justify-content: center; gap: 0; width: 38px; height: 38px; min-height: 0; padding: 0; border-radius: 50%; font-size: 0; }
    .sp-root .sp-cover-overlay-btn::before { content: '📷'; font-size: 16px; }
    .sp-root .sp-owner-bar { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr); gap: 6px; }
    .sp-root .sp-owner-btn { min-width: 0; min-height: 44px; padding: 0 4px; justify-content: center; white-space: nowrap; font-size: 12.5px; }
    .sp-root .sp-owner-btn.primary { grid-column: auto; }
    .sp-root .sp-owner-btn svg { flex-shrink: 0; width: 14px; height: 14px; }
    .sp-root .sp-owner-btn:not(.primary) .owner-btn-label { display: none; }
  }
` + anchor)

fs.writeFileSync(file + '.before-shop-phone-fix', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
