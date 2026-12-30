import { useEffect } from 'react'

const css = `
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
`

export default function PhoneEdit({ form, setForm, cities, saving, message, onSave, onOpen }) {
  // Start from the saved details each time the screen opens
  useEffect(() => { onOpen() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }))
  return (
    <section className="pe" aria-label="Personal information">
      <style>{css}</style>
      <h2>Personal information</h2>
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
