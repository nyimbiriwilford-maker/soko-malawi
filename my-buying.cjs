const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('PhoneBuying')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

const component = `const css = \`
.pb { display: none; }
@media (max-width: 767px) {
  .pb { display: block; padding: 0 16px 16px; background: #fff; }
  .mp-page.me-phone .mp-topbar, .mp-page.me-phone .mp-shell { display: none !important; }
  .mp-page.me-phone { min-height: 0; padding-bottom: 0; background: #fff; }
}
.pb h2 { margin: 0 0 4px; font-size: 22px; color: #13201A; }
.pb button { display: flex; align-items: center; gap: 16px; width: 100%; min-height: 64px; padding: 10px 4px; border: 0; border-bottom: 1px solid #E8ECE9; background: none; color: #0B6B3E; font-family: inherit; text-align: left; cursor: pointer; }
.pb span { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 2px; }
.pb strong { font-size: 15px; font-weight: 600; color: #13201A; }
.pb em { font-style: normal; font-size: 13px; color: #54625A; }
.pb b { min-width: 22px; padding: 2px 6px; border-radius: 99px; background: #0B6B3E; color: #fff; font-size: 12px; text-align: center; }
\`

export default function PhoneBuying({ items, badge, Icon }) {
  return (
    <section className="pb" aria-label="Buying and discover">
      <style>{css}</style>
      <h2>Buying and discover</h2>
      {items.map(item => (
        <button type="button" key={item.id} onClick={item.onClick}>
          <Icon name={item.icon} size={22} />
          <span>
            <strong>{item.label}</strong>
            <em>{item.sub}</em>
          </span>
          {badge(item.badgeKey) && <b>{badge(item.badgeKey)}</b>}
        </button>
      ))}
    </section>
  )
}
`

const imp = "import VerificationModal from '../components/VerificationModal'\n"
replace(imp, imp + "import PhoneBuying from '../components/profile/PhoneBuying'\n")

replace("activeGroup === 'network') ? ' me-phone'", "activeGroup === 'network' || activeGroup === 'buying') ? ' me-phone'")

replace('<section className="me-head"', `{meOpen && activeGroup === 'buying' && (
        <PhoneBuying items={BUYING_ITEMS} badge={buyerBadge} Icon={MpIcon} />
      )}

      <section className="me-head"`)

fs.writeFileSync('src/components/profile/PhoneBuying.jsx', component)
fs.writeFileSync(file + '.before-buying', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
