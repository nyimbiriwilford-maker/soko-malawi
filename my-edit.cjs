const fs = require('fs')
const file = 'src/pages/Profile.jsx'
const original = fs.readFileSync(file, 'utf8')
const crlf = original.includes('\r\n')
let s = original.replace(/\r\n/g, '\n')

if (s.includes('PhoneEdit')) { console.log('Already applied. No change.'); process.exit() }

function replace(find, next) {
  if (s.split(find).length !== 2) { console.log('Stopped, nothing changed. Could not find: ' + find); process.exit(1) }
  s = s.replace(find, () => next)
}

const component = `import { useEffect } from 'react'

const css = \`
.pe { display: none; }
@media (max-width: 767px) {
  .pe { display: block; padding: 0 16px 16px; background: #fff; }
  .mp-page.me-phone .mp-topbar, .mp-page.me-phone .mp-shell { display: none !important; }
  .mp-page.me-phone { min-height: 0; padding-bottom: 0; background: #fff; }
}
.pe h2 { margin: 0 0 16px; font-size: 22px; color: #13201A; }
.pe label { display: block; margin-bottom: 14px; font-size: 13px; font-weight: 600; color: #54625A; }
.pe input, .pe select { display: block; box-sizing: border-box; width: 100%; min-height: 48px; margin-top: 6px; padding: 0 14px; border: 1px solid #D5DDD8; border-radius: 12px; background: #fff; color: #13201A; font-family: inherit; font-size: 16px; }
.pe .pe-save { width: 100%; min-height: 48px; border: 0; border-radius: 99px; background: #0B6B3E; color: #fff; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
.pe .pe-save:disabled { opacity: .6; }
.pe p { text-align: center; color: #13201A; font-size: 14px; }
\`

export default function PhoneEdit({ form, setForm, cities, saving, message, onSave, onOpen }) {
  // Start from the saved details each time the screen opens
  useEffect(() => { onOpen() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }))
  return (
    <section className="pe" aria-label="Edit profile">
      <style>{css}</style>
      <h2>Edit profile</h2>
      <label>Name<input value={form.full_name} onChange={set('full_name')} autoComplete="name" /></label>
      <label>City
        <select value={form.city} onChange={set('city')}>
          <option value="">Select city</option>
          {cities.map(c => <option key={c} value={c}>{c}</option>)}
          {form.city && !cities.includes(form.city) && <option value={form.city}>{form.city}</option>}
        </select>
      </label>
      <label>Phone<input type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" /></label>
      <button type="button" className="pe-save" onClick={onSave} disabled={saving || !form.full_name.trim()}>
        {saving ? 'Saving…' : 'Save changes'}
      </button>
      <p role="status">{message}</p>
    </section>
  )
}
`

const imp = "import VerificationModal from '../components/VerificationModal'\n"
replace(imp, imp + "import PhoneEdit from '../components/profile/PhoneEdit'\n")

replace("activeGroup === 'buying') ? ' me-phone'", "activeGroup === 'buying' || (activeGroup === 'settings' && navKey === 'profile')) ? ' me-phone'")

replace('<section className="me-head"', `{meOpen && activeGroup === 'settings' && navKey === 'profile' && (
        <PhoneEdit
          form={form}
          setForm={setForm}
          cities={CITIES}
          saving={saving}
          message={saveMsg}
          onSave={saveProfile}
          onOpen={() => setForm({ full_name: profile.full_name || '', city: profile.city || '', phone: profile.phone || '' })}
        />
      )}

      <section className="me-head"`)

fs.writeFileSync('src/components/profile/PhoneEdit.jsx', component)
fs.writeFileSync(file + '.before-edit', original)
fs.writeFileSync(file, crlf ? s.replace(/\n/g, '\r\n') : s)
console.log('Done')
