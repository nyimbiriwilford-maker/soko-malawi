import React, { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'

function parseKeywordList(str) {
  if (!str) return []
  return String(str).split(/[,;\n]+/).map(k => k.trim()).filter(Boolean)
}

const CATEGORY_TREE = [
  { key: 'Electronics', label: 'Electronics', children: [
    { key: 'Phones & Tablets',    label: 'Phones & Tablets' },
    { key: 'Laptops & Computers', label: 'Laptops & Computers' },
    { key: 'TVs & Audio',         label: 'TVs & Audio' },
    { key: 'Cameras',             label: 'Cameras' },
    { key: 'Accessories',         label: 'Accessories' },
    { key: 'Other Electronics',   label: 'Other' },
  ]},
  { key: 'Furniture', label: 'Furniture', children: [
    { key: 'Sofas & Chairs',      label: 'Sofas & Chairs' },
    { key: 'Beds & Mattresses',   label: 'Beds & Mattresses' },
    { key: 'Tables & Desks',      label: 'Tables & Desks' },
    { key: 'Cabinets & Shelves',  label: 'Cabinets & Shelves' },
    { key: 'Office Furniture',    label: 'Office Furniture' },
    { key: 'Other Furniture',     label: 'Other' },
  ]},
  { key: 'Clothing', label: 'Fashion', children: [
    { key: "Men's Wear",          label: "Men's Wear" },
    { key: "Women's Wear",        label: "Women's Wear" },
    { key: "Kids' Wear",          label: "Kids' Wear" },
    { key: 'Shoes',                label: 'Shoes' },
    { key: 'Bags & Accessories',  label: 'Bags & Accessories' },
    { key: 'Traditional Wear',    label: 'Traditional Wear' },
  ]},
  { key: 'Vehicles', label: 'Vehicles', children: [
    { key: 'Cars',        label: 'Cars' },
    { key: 'Motorcycles', label: 'Motorcycles' },
    { key: 'Trucks & Vans', label: 'Trucks & Vans' },
    { key: 'Auto Parts',  label: 'Auto Parts' },
    { key: 'Bicycles',    label: 'Bicycles' },
    { key: 'Other Vehicles', label: 'Other' },
  ]},
  { key: 'Property', label: 'Property', children: [
    { key: 'Houses for Sale', label: 'Houses for Sale' },
    { key: 'Houses for Rent', label: 'Houses for Rent' },
    { key: 'Land & Plots',    label: 'Land & Plots' },
    { key: 'Commercial Property', label: 'Commercial Property' },
    { key: 'Apartments',      label: 'Apartments' },
    { key: 'Short Stays',     label: 'Short Stays' },
  ]},
  { key: 'Agriculture', label: 'Agriculture', children: [
    { key: 'Livestock',        label: 'Livestock' },
    { key: 'Farm Equipment',   label: 'Farm Equipment' },
    { key: 'Seeds & Fertilizer', label: 'Seeds & Fertilizer' },
    { key: 'Crops & Produce',  label: 'Crops & Produce' },
    { key: 'Poultry',          label: 'Poultry' },
    { key: 'Other Agriculture', label: 'Other' },
  ]},
  { key: 'Food', label: 'Food', children: [
    { key: 'Fresh Produce',   label: 'Fresh Produce' },
    { key: 'Packaged Foods',  label: 'Packaged Foods' },
    { key: 'Beverages',       label: 'Beverages' },
    { key: 'Baked Goods',     label: 'Baked Goods' },
    { key: 'Catering',        label: 'Catering' },
    { key: 'Other Food',      label: 'Other' },
  ]},
  { key: 'Services', label: 'Services', children: [
    { key: 'Home Services',           label: 'Home Services' },
    { key: 'Beauty & Wellness',       label: 'Beauty & Wellness' },
    { key: 'Repairs & Maintenance',   label: 'Repairs & Maintenance' },
    { key: 'Events & Rentals',        label: 'Events & Rentals' },
    { key: 'Professional Services',   label: 'Professional Services' },
    { key: 'Other Services',          label: 'Other' },
  ]},
  { key: 'Other', label: 'Other' },
]

const ALL_DISTRICTS = [
  'All Districts','Lilongwe','Blantyre','Mzuzu','Zomba','Kasungu',
  'Mangochi','Salima','Dedza','Ntchisi','Dowa','Karonga',
  'Nkhata Bay','Rumphi','Mzimba','Nkhotakota','Ntcheu',
  'Balaka','Machinga','Chiradzulu','Thyolo','Mulanje','Phalombe',
  'Chikwawa','Nsanje','Mwanza','Neno','Likoma',
]

export default function NotifyMeModal({ query, onClose, user }) {
  const [tab, setTab] = useState('create')
  const [email, setEmail] = useState(user?.email || '')
  const [keywordInput, setKeywordInput] = useState('')
  const [tags, setTags] = useState(() => parseKeywordList(query).slice(0, 8))
  const [maxPrice, setMaxPrice] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [category, setCategory] = useState('')
  const [district, setDistrict] = useState('')
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [notifyPush, setNotifyPush] = useState(true)
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [alerts, setAlerts] = useState([])
  const [loadingAlerts, setLoadingAlerts] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [togglingId, setTogglingId] = useState(null)
  const keywordRef = useRef(null)

  useEffect(() => {
    if (tab === 'manage') loadAlerts()
  }, [tab])

  useEffect(() => {
    if (user?.id || email.trim()) loadAlerts()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  function addTag(raw) {
    const next = String(raw || '').trim().replace(/^,+|,+$/g, '')
    if (!next) return
    setTags(prev => {
      const lower = next.toLowerCase()
      if (prev.some(t => t.toLowerCase() === lower)) return prev
      if (prev.length >= 12) return prev
      return [...prev, next]
    })
    setKeywordInput('')
    setError('')
  }

  function removeTag(tag) {
    setTags(prev => prev.filter(t => t !== tag))
  }

  function onKeywordKeyDown(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addTag(keywordInput)
    } else if (e.key === 'Backspace' && !keywordInput && tags.length) {
      setTags(prev => prev.slice(0, -1))
    }
  }

  async function loadAlerts() {
    setLoadingAlerts(true)
    try {
      let q = supabase.from('wanted_alerts').select('*').order('created_at', { ascending: false })
      if (user?.id) {
        q = q.eq('user_id', user.id)
      } else if (email.trim()) {
        q = q.eq('email', email.trim())
      } else {
        setAlerts([])
        setLoadingAlerts(false)
        return
      }
      const { data, error: err } = await q
      if (err) console.error(err)
      setAlerts(data || [])
    } catch (e) { console.error(e) }
    setLoadingAlerts(false)
  }

  async function handleSave() {
    const finalTags = [...tags]
    if (keywordInput.trim()) {
      finalTags.push(keywordInput.trim())
    }
    const keywords = [...new Set(finalTags.map(t => t.trim()).filter(Boolean))]
    if (!keywords.length) {
      setError('Add at least one keyword so we know what to watch for.')
      keywordRef.current?.focus()
      return
    }
    if (notifyEmail && !email.trim()) {
      setError('Add an email address or turn off email notifications.')
      return
    }
    if (!notifyEmail && !notifyPush) {
      setError('Pick at least one channel: Email or Push.')
      return
    }
    if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
      setError('Min budget cannot be higher than max budget.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const { error: err } = await supabase.from('wanted_alerts').insert({
        user_id: user?.id || null,
        keywords,
        active: true,
        notify_email: notifyEmail,
        notify_push: notifyPush,
        email: email.trim() || null,
        category: category || null,
        district: district || null,
        budget_max: maxPrice ? Number(maxPrice) : null,
      })
      if (err) {
        console.error(err)
        setError(err.message || 'Could not save alert. Try again.')
        setSaving(false)
        return
      }
      setTags(keywords)
      setKeywordInput('')
      setSubmitted(true)
    } catch (e) {
      console.error(e)
      setError('Something went wrong. Please try again.')
    }
    setSaving(false)
  }

  async function handleToggle(alert) {
    setTogglingId(alert.id)
    try {
      await supabase.from('wanted_alerts').update({ active: !alert.active }).eq('id', alert.id)
      setAlerts(prev => prev.map(a => a.id === alert.id ? { ...a, active: !a.active } : a))
    } catch (e) { console.error(e) }
    setTogglingId(null)
  }

  async function handleDelete(id) {
    setDeletingId(id)
    try {
      await supabase.from('wanted_alerts').delete().eq('id', id)
      setAlerts(prev => prev.filter(a => a.id !== id))
    } catch (e) { console.error(e) }
    setDeletingId(null)
  }

  useEffect(() => {
    const esc = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const canSave = (tags.length > 0 || keywordInput.trim()) && !saving
  const managing = tab === 'manage' && !submitted

  return (
    <div className="nm-overlay" role="dialog" aria-modal="true" aria-labelledby="nm-title" onClick={onClose}>
      <style>{CSS}</style>
      <div className="nm-sheet" onClick={e => e.stopPropagation()}>
        <header>
          <h2 id="nm-title">{submitted ? 'You’re all set' : managing ? 'My alerts' : 'Notify me'}</h2>
          <button type="button" className="nm-x" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="nm-body">
          {submitted ? (
            <p>We’ll tell you when <b>{tags.join(', ')}</b> is listed.</p>
          ) : managing ? (
            loadingAlerts ? <p>Loading…</p>
            : !alerts.length ? <p>You have no alerts yet.</p>
            : alerts.map(a => (
              <div key={a.id} className="nm-row">
                <div>
                  <b>{(Array.isArray(a.keywords) ? a.keywords : parseKeywordList(a.keywords)).join(', ') || a.category || 'Alert'}</b>
                  <small>{[a.active ? 'On' : 'Paused', a.district, a.budget_max && `up to MK ${Number(a.budget_max).toLocaleString()}`].filter(Boolean).join(', ')}</small>
                </div>
                <button type="button" className="nm-link" disabled={togglingId === a.id} onClick={() => handleToggle(a)}>{a.active ? 'Pause' : 'Resume'}</button>
                <button type="button" className="nm-link nm-red" disabled={deletingId === a.id} onClick={() => handleDelete(a.id)}>Delete</button>
              </div>
            ))
          ) : (
            <>
              <label htmlFor="nm-kw">What are you looking for?</label>
              <div className="nm-tags" onClick={() => keywordRef.current?.focus()}>
                {tags.map(t => (
                  <button type="button" key={t} onClick={() => removeTag(t)} aria-label={`Remove ${t}`}>{t} ✕</button>
                ))}
                <input id="nm-kw" ref={keywordRef} value={keywordInput} onChange={e => setKeywordInput(e.target.value)}
                  onKeyDown={onKeywordKeyDown} onBlur={() => keywordInput.trim() && addTag(keywordInput)}
                  placeholder={tags.length ? 'Add more' : 'iPhone 13, sofa, plot'} />
              </div>

              <div className="nm-two">
                <label>District
                  <select value={district} onChange={e => setDistrict(e.target.value)}>
                    {ALL_DISTRICTS.map(d => <option key={d} value={d === 'All Districts' ? '' : d}>{d}</option>)}
                  </select>
                </label>
                <label>Category
                  <select value={category} onChange={e => setCategory(e.target.value)}>
                    <option value="">Any category</option>
                    {CATEGORY_TREE.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                </label>
              </div>

              <label>Highest price (MK), optional
                <input type="number" inputMode="numeric" min="0" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} placeholder="Any price" />
              </label>

              <div className="nm-checks">
                <label><input type="checkbox" checked={notifyPush} onChange={() => setNotifyPush(v => !v)} /> Notify me in the app</label>
                <label><input type="checkbox" checked={notifyEmail} onChange={() => setNotifyEmail(v => !v)} /> Email me</label>
              </div>
              {notifyEmail && <input type="email" aria-label="Email address" value={email} onChange={e => setEmail(e.target.value)} placeholder="your@email.com" />}
              {error && <p className="nm-red" role="alert">{error}</p>}
            </>
          )}
        </div>

        <footer>
          {submitted ? (
            <button type="button" className="nm-main" onClick={onClose}>Done</button>
          ) : managing ? (
            <button type="button" className="nm-main" onClick={() => setTab('create')}>New alert</button>
          ) : (
            <>
              <button type="button" className="nm-main" disabled={!canSave} onClick={handleSave}>{saving ? 'Saving…' : 'Notify me'}</button>
              <button type="button" className="nm-link" onClick={() => { setTab('manage'); setError('') }}>My alerts{alerts.length ? ` (${alerts.length})` : ''}</button>
            </>
          )}
        </footer>
      </div>
    </div>
  )
}

const CSS = `
.nm-overlay { position:fixed; inset:0; z-index:10001; background:rgba(0,0,0,.5); display:flex; align-items:flex-end; justify-content:center; }
.nm-sheet, .nm-sheet * { box-sizing:border-box; margin:0; padding:0; font-family:inherit; }
.nm-sheet { width:100%; max-width:440px; max-height:92dvh; display:flex; flex-direction:column; background:#fff; color:#202124; border-radius:16px 16px 0 0; text-align:left; font-family:'Inter',system-ui,sans-serif; }
.nm-sheet header { display:flex; justify-content:space-between; align-items:center; padding:16px 20px 8px; }
.nm-sheet h2 { font-size:20px; }
.nm-sheet button { cursor:pointer; border:0; background:none; }
.nm-sheet button:disabled { opacity:.45; cursor:default; }
.nm-sheet :focus-visible { outline:2px solid #0F9D58; outline-offset:2px; }
.nm-x { width:36px; height:36px; font-size:16px; color:#5f6368; }
.nm-body { overflow-y:auto; padding:8px 20px; display:flex; flex-direction:column; gap:14px; font-size:14px; line-height:1.5; }
.nm-body label { display:flex; flex-direction:column; gap:6px; font-size:13px; font-weight:600; min-width:0; }
.nm-body input:not([type=checkbox]), .nm-body select, .nm-tags { width:100%; min-height:44px; border:1px solid #dadce0; border-radius:8px; padding:0 12px; font-size:16px; font-weight:400; background:#fff; color:#202124; }
.nm-sheet .nm-tags { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:-8px; padding:4px 10px; }
.nm-sheet .nm-tags button { background:#e8f5ee; color:#0a7a44; border-radius:6px; padding:4px 8px; font-size:13px; }
.nm-sheet .nm-tags input { flex:1; width:auto; min-width:120px; min-height:32px; border:0; padding:0; outline:0; }
.nm-two { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
.nm-body .nm-checks { display:flex; flex-wrap:wrap; gap:20px; }
.nm-body .nm-checks label { flex-direction:row; align-items:center; font-weight:400; font-size:14px; }
.nm-checks input { width:18px; height:18px; accent-color:#0F9D58; }
.nm-row { display:flex; align-items:center; gap:12px; padding-bottom:12px; border-bottom:1px solid #e8eaed; }
.nm-row div { flex:1; min-width:0; }
.nm-row small { display:block; color:#5f6368; }
.nm-sheet footer { display:flex; flex-direction:column; gap:4px; padding:12px 20px calc(12px + env(safe-area-inset-bottom,0px)); }
.nm-sheet .nm-main { height:48px; border-radius:8px; background:#0F9D58; color:#fff; font-size:15px; font-weight:700; }
.nm-sheet .nm-link { color:#0a7a44; font-weight:600; font-size:13px; min-height:36px; }
.nm-sheet .nm-red { color:#c5221f; }
@media (min-width:640px) { .nm-overlay { align-items:center; padding:24px; } .nm-sheet { border-radius:16px; } }
`
