const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('me-joined')) { console.log('Already applied. No change.'); process.exit() }

const anchor = '    .mp-page .me-view { order: 5; align-self: center; margin-top: 6px; }\n  }\n'
if (s.split(anchor).length !== 2) { console.log('Stopped, nothing changed. Run my-cover.cjs first.'); process.exit(1) }

const camera = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2313201A' stroke-width='2' stroke-linejoin='round'%3E%3Cpath d='M4 8h3l2-3h6l2 3h3v11H4z'/%3E%3Ccircle cx='12' cy='13' r='3.5'/%3E%3C/svg%3E")`

s = s.replace(anchor, () => anchor + `  /* me-joined: cover and profile form one header card */
  @media (min-width: 768px) {
    .mp-page > .me-cover { height: clamp(180px, 20vw, 250px); border-radius: 18px 18px 0 0; }
    .mp-page > .me-head { grid-column: 1 / -1; grid-row: 2; display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; grid-template-rows: auto auto; column-gap: 18px; row-gap: 2px; margin: 0; padding: 14px 24px 18px; border-radius: 0 0 18px 18px; box-shadow: 0 1px 3px rgba(16,32,24,.08); }
    .mp-page .me-photo { grid-column: 1; grid-row: 1 / span 2; position: relative; align-self: start; margin: -86px 0 0; padding: 0; font-size: 0; }
    .mp-page .me-circle { width: 156px; height: 156px; border: 5px solid #fff; font-size: 48px; }
    .mp-page .me-photo::after { content: ''; position: absolute; right: 6px; bottom: 8px; width: 40px; height: 40px; border: 3px solid #fff; border-radius: 50%; background: #E8ECE9 ` + camera + ` center / 20px no-repeat; }
    .mp-page .me-photo:disabled { opacity: .5; }
    .mp-page > .me-head h2 { grid-column: 2; grid-row: 1; align-self: end; font-size: 26px; font-weight: 700; text-align: left; }
    .mp-page > .me-head p { grid-column: 2; grid-row: 2; align-self: start; font-size: 14px; font-weight: 600; }
    .mp-page > .me-head p.me-ok { color: #0B6B3E; }
    .mp-page .me-view { grid-column: 3; grid-row: 1 / span 2; align-self: center; margin: 0; min-height: 44px; padding: 0 20px; border: 1px solid #CFD9D3; border-radius: 99px; }
    .mp-page .me-sell { grid-column: 4; grid-row: 1 / span 2; align-self: center; width: auto; margin: 0; padding: 0 24px; }
    .mp-page > .me-list { grid-row: 3; margin: 16px 0 0; padding: 8px 0; border-radius: 16px; position: sticky; top: 16px; }
    .mp-page > .pp, .mp-page > .pl, .mp-page > .ps, .mp-page > .pt, .mp-page > .pn, .mp-page > .pb, .mp-page > .pe, .mp-page > .pa { grid-row: 3; margin-top: 16px; }
  }
  @media (min-width: 768px) and (max-width: 999px) {
    .mp-page > .me-head { grid-template-columns: auto minmax(0, 1fr); }
    .mp-page .me-view { grid-column: 1; grid-row: 3; margin-top: 12px; }
    .mp-page .me-sell { grid-column: 2; grid-row: 3; justify-self: start; margin-top: 12px; }
  }
`)

fs.writeFileSync(file + '.before-joined', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
