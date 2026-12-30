const fs = require('fs'), f = 'src/pages/PublicProfile.jsx'
const raw = fs.readFileSync(f, 'utf8'), crlf = raw.includes('\r\n')
let s = raw.replace(/\r\n/g, '\n')
if (s.includes('pp-layout')) { console.log('Already done'); process.exit() }
const at = (t) => {
  const i = s.indexOf(t)
  if (i < 0) { console.log('No change: could not find', t); process.exit(1) }
  return i
}
const line = (t) => s.lastIndexOf('\n', at(t)) + 1
const marks = ['{/* 1. Cover', '{/* 2. Actions', '{/* 3. Trust', '{/* 5. Statistics', '{/* Owner-only', '{/* 6. Seller Shop', '{/* 7. Active'].map(line)
const end = s.lastIndexOf('\n    </div>\n  )\n}', at('/* ── Styles')) + 1
const part = (a, b) => s.slice(a, b)
const [id, actions, trust, stats, owner, shop, list] = marks
const panel = (key, body) => `          <div hidden={tab !== '${key}'}>\n${body}          </div>\n`

const layout = `      <div className="pp-layout">
        <aside className="pp-side">
${part(id, trust)}${part(owner, list)}        </aside>
        <main className="pp-main">
          <div className="pp-tabs">
            {[['listings', 'Listings'], ['trust', 'Trust'], ['stats', 'Stats']].map(([key, name]) => (
              <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{name}</button>
            ))}
          </div>
${panel('listings', part(list, end))}${panel('trust', part(trust, stats))}${panel('stats', part(stats, owner))}        </main>
      </div>
`
s = s.slice(0, id) + layout + s.slice(end)

const state = 'const [coverFailed, setCoverFailed] = useState(false)'
at(state)
s = s.replace(state, state + "\n  const [tab, setTab] = useState('listings')")

const css = `
.pp-layout{display:grid;grid-template-columns:minmax(0,1fr)}
.pp-side,.pp-main{min-width:0}
.pp-tabs{display:flex;gap:8px;margin:0 14px 12px}
.pp-tabs button{min-height:44px;padding:0 18px;border-radius:99px;border:1px solid #E2E8E4;background:#fff;color:#54625A;font:600 14px inherit;font-family:inherit;cursor:pointer}
.pp-tabs button[aria-pressed="true"]{background:#0B6B3E;border-color:#0B6B3E;color:#fff}
.pp-btn-message{background:#0B6B3E;min-height:48px}
.pp-btn-call,.pp-btn-share{min-height:48px}
.pp-active-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-alc-foot{display:none}
.pp-alc-btn{min-height:44px}
@media (min-width:900px){
  .pp-page{max-width:1100px}
  .pp-layout{grid-template-columns:360px minmax(0,1fr);align-items:start}
  .pp-main{padding-top:12px}
  .pp-active-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
}
`
const open = at('const PP_CSS = `') + 'const PP_CSS = `'.length
const close = s.indexOf('`', open)
s = s.slice(0, close) + css + s.slice(close)

fs.writeFileSync(f + '.before-design', raw)
fs.writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
