/**
 * Reusable Looking For request composer modal.
 * Owns the draft, location detection, image uploads and Supabase save so both
 * Home and the Looking For page share one implementation.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { uploadToR2 } from '../../lib/r2'
import { T } from '../../constants/tokens'
import {
  CATEGORIES,
  URGENCY_OPTIONS,
  DURATION_OPTIONS,
  expiresAtFromDays,
} from '../../constants/lookingFor'
import { MALAWI_DISTRICTS } from '../../constants/malawiDistricts'
import { getDBCities, getGPSLocation } from '../../utils/lookingFor'
import { Icon } from './Icons'

const G = T.green

const EMPTY_FORM = {
  title: '',
  category: 'Electronics',
  budget: '',
  description: '',
  urgency: 'flexible',
  durationDays: 7,
  customDays: '',
}

function categoryForTitle(title) {
  const t = String(title || '').toLowerCase()
  if (!t.trim()) return ''
  if (/(phone|iphone|samsung|tecno|itel|infinix|laptop|computer|tv|television|electronic|charger|headphone|speaker)/.test(t)) return 'Electronics'
  if (/(house|rent|room|flat|apartment|plot|land|property|building)/.test(t)) return 'Property'
  if (/(car|vehicle|truck|van|motorbike|motorcycle|bike|bicycle|toyota|nissan|honda)/.test(t)) return 'Vehicles'
  if (/(maize|fertilizer|seed|farm|chicken|goat|cattle|agricultur)/.test(t)) return 'Agriculture'
  if (/(cloth|dress|shirt|shoe|sneaker|fashion|jacket|trouser)/.test(t)) return 'Fashion'
  if (/(sofa|furniture|chair|table|bed|wardrobe|mattress|cabinet)/.test(t)) return 'Products'
  return ''
}

// ── Extra icons ──────────────────────────────────────────────────────────────
const Ic = {
  camera: (s = 22, c = G) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3l2-3h8l2 3h3a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  ),
  image: (s = 16, c = G) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  ),
  clock: (s = 14, c = 'currentColor') => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  ),
  zap: (s = 14, c = 'currentColor') => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
    </svg>
  ),
  tag: (s = 14, c = 'currentColor') => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
      <circle cx="7.5" cy="7.5" r="1.2" fill={c} stroke="none" />
    </svg>
  ),
  wallet: (s = 14, c = 'currentColor') => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 7H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z" />
      <path d="M16 3H8v4h8V3z" />
      <circle cx="16" cy="13" r="1.2" fill={c} stroke="none" />
    </svg>
  ),
  map: (s = 14, c = 'currentColor') => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  ),
  send: (s = 16) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M22 2L11 13" />
      <path d="M22 2l-7 20-4-9-9-4 20-7z" />
    </svg>
  ),
  spark: (s = 18) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3l1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3z" />
    </svg>
  ),
  star: (s = 11) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.5L12 17.3 6.1 20.6l1.2-6.5L2.5 9.5l6.6-.9L12 2.5z" />
    </svg>
  ),
}

function FieldLabel({ children, optional }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 6,
      fontSize: 13, fontWeight: 700, color: T.gray700,
      marginBottom: 6,
    }}>
      {children}
      {optional && (
        <span style={{ fontWeight: 500, color: T.gray600, fontSize: 12 }}>
          optional
        </span>
      )}
    </div>
  )
}

function LocationPicker({
  label,
  hint,
  icon,
  value,
  multi = false,
  selected = [],
  onSelect,
  onRemove,
  search,
  onSearch,
  options = [],
  detecting,
  placeholder,
  error,
}) {
  const q = (search || '').trim().toLowerCase()
  const pool = [...new Set([...(options || []), ...MALAWI_DISTRICTS])]
  const filtered = pool
    .filter(c => !q || c.toLowerCase().includes(q))
    .filter(c => multi ? !selected.includes(c) : c.toLowerCase() !== String(value || '').toLowerCase())
    .slice(0, 8)
  const custom = (search || '').trim()
    && !pool.some(c => c.toLowerCase() === (search || '').trim().toLowerCase())
    && !(multi && selected.includes((search || '').trim()))
    ? (search || '').trim()
    : null

  return (
    <div style={{ marginBottom: 16 }}>
      <FieldLabel>{label}</FieldLabel>
      {hint && (
        <div style={{ fontSize: 12, color: T.gray600, fontWeight: 500, marginBottom: 8, lineHeight: 1.4 }}>
          {hint}
        </div>
      )}
      {detecting && (
        <div style={{ fontSize: 12, color: G, marginBottom: 6, fontWeight: 600 }}>
          Detecting your location…
        </div>
      )}
      {multi && selected.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {selected.map(city => (
            <div
              key={city}
              style={{
                background: `linear-gradient(135deg,${G},${T.greenD})`,
                color: '#fff', borderRadius: 999, padding: '6px 12px',
                fontSize: 12, fontWeight: 700,
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              {Ic.map(11, '#fff')}
              {city}
              <button
                type="button"
                onClick={() => onRemove?.(city)}
                aria-label={`Remove ${city}`}
                style={{
                  background: 'rgba(255,255,255,0.2)', border: 'none',
                  color: '#fff', cursor: 'pointer', width: 18, height: 18,
                  borderRadius: '50%', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', padding: 0,
                }}
              >
                {Icon.x(10)}
              </button>
            </div>
          ))}
        </div>
      )}
      {!multi && value && (
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8,
          background: T.greenL, border: `1.5px solid ${G}`, borderRadius: 999,
          padding: '6px 12px', fontSize: 12, fontWeight: 700, color: G,
        }}>
          {Ic.map(12, G)} {value}
          <button type="button" onClick={() => onSelect?.('')} aria-label="Clear location" style={{
            background: 'none', border: 'none', color: G, cursor: 'pointer', padding: 0,
            display: 'flex',
          }}>{Icon.x(11)}</button>
        </div>
      )}
      <div className={`rq-loc-box${error ? ' rq-has-error' : ''}`}>
        {Ic.map(14, T.gray600)}
        <input
          placeholder={placeholder}
          value={search}
          onChange={e => onSearch?.(e.target.value)}
          style={{
            flex: 1, border: 'none', outline: 'none', background: 'transparent',
            color: T.gray900, fontFamily: 'inherit', minWidth: 0, padding: 0,
          }}
        />
      </div>
      {((search || '').trim() && (filtered.length > 0 || custom)) && (
        <div style={{
          background: T.white, border: `1px solid ${T.gray200}`,
          borderRadius: 12, maxHeight: 176, overflowY: 'auto',
          marginTop: 6, boxShadow: T.shadowMd,
        }}>
          {custom && (
            <button
              type="button"
              onClick={() => { onSelect?.(custom); onSearch?.('') }}
              style={{
                width: '100%', textAlign: 'left', border: 'none',
                borderBottom: `1px solid ${T.gray50}`,
                background: T.greenL, padding: '12px 14px',
                fontSize: 15, fontWeight: 700, color: G, cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              Use “{custom}”
            </button>
          )}
          {filtered.map(city => (
            <button
              key={city}
              type="button"
              onClick={() => { onSelect?.(city); onSearch?.('') }}
              style={{
                width: '100%', textAlign: 'left', border: 'none',
                borderBottom: `1px solid ${T.gray50}`,
                background: T.white, padding: '11px 14px',
                fontSize: 15, cursor: 'pointer', color: T.gray900,
                fontWeight: 600, fontFamily: 'inherit',
                display: 'flex', alignItems: 'center', gap: 8,
              }}
            >
              {Ic.map(12, T.gray600)} {city}
            </button>
          ))}
        </div>
      )}
      {error && (
        <div style={{ fontSize: 12, color: T.red, marginTop: 6, fontWeight: 600, lineHeight: 1.35 }}>
          {error}
        </div>
      )}
    </div>
  )
}

export default function RequestComposerModal({
  open,
  onClose,
  onPosted,
  prefillTitle = '',
  prefillCategory = '',
  editingRequest = null,
  user = null,
  fallbackCity = '',
  onLocationDetected,
  trapBack = true,
}) {
  const navigate = useNavigate()
  const fileRef = useRef()
  const titleRef = useRef(null)
  const stayRef = useRef(null)
  const lookingRef = useRef(null)
  const openSessionRef = useRef(0)
  const pushedHistoryRef = useRef(false)
  const toastTimerRef = useRef(null)

  const [form, setForm] = useState(EMPTY_FORM)
  const [images, setImages] = useState([])
  const [coverIndex, setCoverIndex] = useState(0)
  const [selectedCities, setSelectedCities] = useState([])
  const [citySearch, setCitySearch] = useState('')
  const [homeLocation, setHomeLocation] = useState('')
  const [homeSearch, setHomeSearch] = useState('')
  const [gpsDetected, setGpsDetected] = useState(null)
  const [detectingCity, setDetectingCity] = useState(false)
  const [posting, setPosting] = useState(false)
  const [dbCities, setDbCities] = useState([])
  const [errors, setErrors] = useState({})
  const [toast, setToast] = useState(null)

  const isEditing = !!editingRequest?.id
  const durationMode = form.durationDays
  const isCustomDuration = durationMode === 'custom'
  const isNoExpiry = durationMode == null || durationMode === 'none'
  const durationDays = isCustomDuration
    ? (Number(form.customDays) || '')
    : (isNoExpiry ? null : (Number(durationMode) || 7))
  const canPost = !!form.title?.trim() && !!(homeLocation || '').trim() && selectedCities.length > 0 && !posting

  const isDirty = !!(form.title || '').trim()
    || !!(form.description || '').trim()
    || String(form.budget ?? '').trim() !== ''
    || !!(homeSearch || '').trim()
    || !!(citySearch || '').trim()
    || images.some(img => !img.existing)

  const isDirtyRef = useRef(isDirty)
  const postingRef = useRef(posting)
  const onCloseRef = useRef(onClose)
  isDirtyRef.current = isDirty
  postingRef.current = posting
  onCloseRef.current = onClose

  function showToast(msg, type = 'success') {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast({ msg, type })
    toastTimerRef.current = setTimeout(() => setToast(null), 3200)
  }

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
  }, [])

  function revokeBlobImages(list) {
    ;(list || []).forEach(img => {
      if (!img?.existing && typeof img?.preview === 'string' && img.preview.startsWith('blob:')) {
        URL.revokeObjectURL(img.preview)
      }
    })
  }

  function resetDraft() {
    setImages(prev => {
      revokeBlobImages(prev)
      return []
    })
    setForm(EMPTY_FORM)
    setCoverIndex(0)
    setSelectedCities([])
    setCitySearch('')
    setHomeSearch('')
    setGpsDetected(null)
    setHomeLocation('')
    setErrors({})
  }

  /* ── reset / prefill / location detection on open ── */
  useEffect(() => {
    if (!open) return undefined
    const session = ++openSessionRef.current
    let cancelled = false

    const editing = editingRequest || null
    const prefill = typeof prefillTitle === 'string' ? prefillTitle.trim() : ''
    const initialForm = editing
      ? {
          title: editing.title || '',
          category: editing.category || 'Electronics',
          budget: editing.budget ?? '',
          description: editing.description || '',
          urgency: editing.urgency || 'flexible',
          durationDays: editing.duration_days === null
            ? null
            : (editing.duration_days === 'custom' ? 'custom' : (editing.duration_days ?? 7)),
          customDays: editing.duration_days === 'custom' ? (editing.custom_days ?? '') : '',
        }
      : {
          ...EMPTY_FORM,
          title: prefill,
          category: (CATEGORIES.includes(prefillCategory) && prefillCategory !== 'All' ? prefillCategory : '')
            || categoryForTitle(prefill)
            || 'Electronics',
        }

    const existingUrls = editing
      ? (Array.isArray(editing.image_urls) && editing.image_urls.length
          ? editing.image_urls
          : (editing.image_url ? [editing.image_url] : []))
      : []

    setImages(prev => {
      revokeBlobImages(prev)
      return existingUrls.map(url => ({ url, preview: url, existing: true }))
    })
    setForm(initialForm)
    setCoverIndex(0)
    setSelectedCities(editing && Array.isArray(editing.cities) ? editing.cities.filter(Boolean) : [])
    setCitySearch('')
    setHomeLocation(editing?.city || '')
    setHomeSearch('')
    setGpsDetected(null)
    setDbCities([])
    setPosting(false)
    setErrors({})
    setDetectingCity(!editing)

    ;(async () => {
      try {
        const cities = await getDBCities(supabase)
        if (cancelled || session !== openSessionRef.current) return
        setDbCities(cities)
        if (editing) return

        const gps = await getGPSLocation()
        if (cancelled || session !== openSessionRef.current) return
        if (gps?.label) {
          setGpsDetected(gps)
          setHomeLocation(gps.label)
          onLocationDetected?.(gps)
          setSelectedCities(prev => (
            prev.length > 0 ? prev : [gps.district || gps.city || gps.label].filter(Boolean)
          ))
          const extras = [gps.district, gps.area].filter(Boolean)
          if (extras.length) {
            setDbCities(prev => [...new Set([...extras, ...prev])])
          }
        } else {
          const home = fallbackCity || user?.city || user?.district || ''
          if (home) {
            setHomeLocation(home)
            setSelectedCities(prev => (
              prev.length > 0 ? prev : [String(home).split(',')[0].trim()].filter(Boolean)
            ))
          }
        }
      } catch {
        /* DB city lookup / GPS are best-effort */
      } finally {
        if (!cancelled && session === openSessionRef.current) setDetectingCity(false)
      }
    })()

    return () => { cancelled = true }
    // Deliberately runs when the modal opens; prefill/edit props are read fresh then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  /* ── Escape, scroll lock, and mobile Back-button handling ── */
  useEffect(() => {
    if (!open) return undefined

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    if (trapBack) {
      try {
        window.history.pushState(
          { ...(window.history.state || {}), __sokoRequestComposer: true },
          '',
          window.location.href,
        )
        pushedHistoryRef.current = true
      } catch {
        pushedHistoryRef.current = false
      }
    }

    function onKeyDown(e) {
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (postingRef.current) return
      if (isDirtyRef.current && !window.confirm('Discard this request draft?')) return
      onCloseRef.current?.()
    }

    function onPopState() {
      if (!pushedHistoryRef.current) return
      pushedHistoryRef.current = false
      if (isDirtyRef.current && !window.confirm('Discard this request draft?')) {
        try {
          window.history.pushState(
            { ...(window.history.state || {}), __sokoRequestComposer: true },
            '',
            window.location.href,
          )
          pushedHistoryRef.current = true
        } catch { /* ignore */ }
        return
      }
      onCloseRef.current?.()
    }

    window.addEventListener('keydown', onKeyDown)
    if (trapBack) window.addEventListener('popstate', onPopState)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('popstate', onPopState)
      document.body.style.overflow = prevOverflow
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false
        try { window.history.back() } catch { /* ignore */ }
      }
    }
  }, [open, trapBack])

  function requestClose() {
    if (posting) return
    if (isDirty && !window.confirm('Discard this request draft?')) return
    onClose?.()
  }

  function handleFileChange(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return
    setImages(prev => {
      const room = Math.max(0, 5 - prev.length)
      const next = files.slice(0, room).map(file => ({
        file,
        preview: URL.createObjectURL(file),
        existing: false,
      }))
      return [...prev, ...next].slice(0, 5)
    })
  }

  function removeImage(i) {
    setImages(prev => {
      const target = prev[i]
      if (target && !target.existing && target.preview?.startsWith('blob:')) {
        URL.revokeObjectURL(target.preview)
      }
      return prev.filter((_, idx) => idx !== i)
    })
    setCoverIndex(prev => {
      if (prev === i) return 0
      if (prev > i) return prev - 1
      return prev
    })
  }

  async function redetectHomeGps() {
    setDetectingCity(true)
    const gps = await getGPSLocation()
    setDetectingCity(false)
    if (!gps?.label) {
      showToast('Could not detect GPS location. Type your area instead.', 'warning')
      return
    }
    setGpsDetected(gps)
    setHomeLocation(gps.label)
    setHomeSearch('')
    onLocationDetected?.(gps)
    showToast(`Detected: ${gps.label}`, 'success')
  }

  function clearError(key) {
    setErrors(prev => (prev[key] ? { ...prev, [key]: undefined } : prev))
  }

  function handleSubmitClick() {
    if (posting) return
    const next = {}
    if (!form.title?.trim()) next.title = 'Enter what you are looking for'
    if (!(homeLocation || '').trim()) next.stay = 'Tell sellers where you stay'
    if (!selectedCities.length) next.looking = 'Add at least one area where you are looking'
    setErrors(next)
    if (Object.keys(next).length > 0) {
      const order = ['title', 'stay', 'looking']
      const first = order.find(key => next[key])
      const target = first === 'title'
        ? titleRef.current
        : first === 'stay'
          ? stayRef.current
          : lookingRef.current
      requestAnimationFrame(() => {
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        const focusable = first === 'title' ? target : target?.querySelector?.('input')
        focusable?.focus?.({ preventScroll: true })
      })
      return
    }
    handlePost()
  }

  async function handlePost() {
    if (!user?.id) {
      navigate('/login')
      return
    }
    if (!form.title?.trim()) {
      showToast('Tell sellers what you are looking for', 'error')
      return
    }
    if (!(homeLocation || '').trim()) {
      showToast('Please set where you stay', 'error')
      return
    }
    if (!selectedCities.length) {
      showToast('Add at least one area where you are looking', 'error')
      return
    }

    setPosting(true)
    let image_urls = []
    if (images.length > 0) {
      for (const img of images) {
        try {
          if (img.url) {
            image_urls.push(img.url)
            continue
          }
          const ext = (img.file?.name?.split('.').pop() || 'jpg').toLowerCase()
          const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
          const url = await uploadToR2(img.file, 'buyer-requests/' + path)
          if (!url) {
            showToast('Image upload failed', 'error')
            setPosting(false)
            return
          }
          image_urls.push(url)
        } catch (e) {
          console.error('Upload exception:', e)
          showToast('Image upload error', 'error')
          setPosting(false)
          return
        }
      }
    }
    const image_url = image_urls[coverIndex] ?? image_urls[0] ?? null

    // Duration: number of days | custom | null = no auto-expiry
    let durationDaysValue = form.durationDays
    if (durationDaysValue === 'custom') {
      durationDaysValue = Number(form.customDays)
      if (!Number.isFinite(durationDaysValue) || durationDaysValue < 1) {
        showToast('Enter a custom duration of at least 1 day', 'error')
        setPosting(false)
        return
      }
      durationDaysValue = Math.min(365, Math.floor(durationDaysValue))
    } else if (durationDaysValue == null || durationDaysValue === 'none') {
      durationDaysValue = null
    } else {
      durationDaysValue = Number(durationDaysValue)
      if (!Number.isFinite(durationDaysValue) || durationDaysValue <= 0) durationDaysValue = 7
    }
    const expires_at = expiresAtFromDays(durationDaysValue)

    // city = where buyer stays; cities = areas where they are looking
    const stay = homeLocation.trim()
    const lookingAreas = selectedCities.map(c => String(c || '').trim()).filter(Boolean)

    const stayGps =
      gpsDetected &&
      Number.isFinite(gpsDetected.lat) &&
      Number.isFinite(gpsDetected.lng) &&
      (!homeLocation || !gpsDetected.label || homeLocation === gpsDetected.label ||
        homeLocation.toLowerCase().includes(String(gpsDetected.district || '').toLowerCase()))
        ? gpsDetected
        : null

    const payload = {
      user_id: user.id,
      title: form.title.trim(),
      category: form.category,
      budget: form.budget ? Number(form.budget) : null,
      city: stay,
      cities: lookingAreas,
      detected_city: gpsDetected?.label || fallbackCity || user?.city || null,
      lat: stayGps?.lat ?? null,
      lng: stayGps?.lng ?? null,
      description: (form.description || '').trim() || null,
      urgency: form.urgency,
      image_url,
      image_urls,
      status: 'open',
      offer_count: 0,
      view_count: 0,
      duration_days: durationDaysValue,
      expires_at,
    }

    let error = null
    if (isEditing) {
      ;({ error } = await supabase.from('buyer_requests').update(payload).eq('id', editingRequest.id))
      if (error && /expires_at|duration_days|lat|lng|column/i.test(error.message || '')) {
        const legacy = { ...payload }
        delete legacy.expires_at
        delete legacy.duration_days
        delete legacy.lat
        delete legacy.lng
        ;({ error } = await supabase.from('buyer_requests').update(legacy).eq('id', editingRequest.id))
      }
    } else {
      ;({ error } = await supabase.from('buyer_requests').insert(payload))
      // Older DBs without duration / lat-lng columns
      if (error && /expires_at|duration_days|lat|lng|column/i.test(error.message || '')) {
        const legacy = { ...payload }
        delete legacy.expires_at
        delete legacy.duration_days
        delete legacy.lat
        delete legacy.lng
        ;({ error } = await supabase.from('buyer_requests').insert(legacy))
        if (error && /expires_at|duration_days|column/i.test(error.message || '')) {
          const older = { ...legacy }
          delete older.expires_at
          delete older.duration_days
          ;({ error } = await supabase.from('buyer_requests').insert(older))
        }
      }
    }

    setPosting(false)
    if (error) {
      console.error('Post error:', error)
      showToast(`Failed: ${error.message}`, 'error')
      return
    }

    showToast(
      durationDaysValue == null
        ? 'Request posted · prefer not to say (no auto-expiry)'
        : `Request posted · visible ${durationDaysValue} day${durationDaysValue === 1 ? '' : 's'}`,
      'success',
    )
    const postedPayload = { ...payload, id: editingRequest?.id }
    resetDraft()
    onPosted?.(postedPayload)
    onClose?.()
  }

  return (
    <>
      <style>{`
        .rq-backdrop {
          position: fixed; inset: 0; z-index: 1600;
          background: rgba(15, 23, 42, 0.52);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          display: flex; align-items: flex-end; justify-content: center;
          animation: rqFadeIn 0.18s ease-out;
        }
        .rq-panel {
          width: 100%; max-width: 560px; max-height: 92dvh;
          background: #fff;
          border-radius: 14px 14px 0 0;
          box-shadow: 0 -12px 48px rgba(0, 0, 0, 0.22);
          display: flex; flex-direction: column; overflow: hidden;
          animation: rqSheetIn 0.32s cubic-bezier(0.32, 0.72, 0, 1);
          box-sizing: border-box;
        }
        .rq-body {
          flex: 1 1 auto; min-height: 0;
          overflow-y: auto; -webkit-overflow-scrolling: touch;
          overscroll-behavior: contain;
          padding: 14px 16px 12px;
        }
        .rq-head, .rq-foot { flex-shrink: 0; }
        .rq-foot {
          padding: 10px 16px calc(12px + env(safe-area-inset-bottom, 0px));
          border-top: 1px solid #f1f3f4;
          background: rgba(255, 255, 255, 0.97);
          backdrop-filter: blur(8px);
        }
        .rq-handle {
          display: flex; justify-content: center; padding: 8px 0 0;
        }
        .rq-field {
          width: 100%; height: 48px; font-size: 16px !important;
          border: 1.5px solid #e8eaed; border-radius: 10px;
          padding: 0 14px; background: #f8f9fa;
          font-family: inherit; color: #202124;
          box-sizing: border-box;
          transition: border-color 0.15s, box-shadow 0.15s;
        }
        .rq-field:focus {
          outline: none !important;
          border-color: #0F9D58 !important;
          box-shadow: 0 0 0 3px rgba(15, 157, 88, 0.18) !important;
        }
        .rq-field.rq-has-error { border-color: #ea4335 !important; }
        .rq-field.rq-has-error:focus { border-color: #0F9D58 !important; }
        .rq-select {
          padding: 0 34px 0 14px !important;
          appearance: none; -webkit-appearance: none; cursor: pointer;
        }
        .rq-textarea {
          height: auto !important; min-height: 92px;
          padding: 12px 14px !important;
          resize: none; line-height: 1.5;
        }
        .rq-custom-days {
          width: 96px !important; padding: 0 10px !important; font-weight: 700;
        }
        .rq-submit {
          width: 100%; height: 48px; padding: 0 16px;
          border: none; border-radius: 10px;
          background: #166534; color: #fff;
          font-size: 15px; font-weight: 800; font-family: inherit;
          cursor: pointer; display: flex; align-items: center; justify-content: center;
          box-shadow: none; transition: background-color 0.15s;
        }
        .rq-submit:hover:not(:disabled) { background: #14532d; }
        .rq-submit:disabled { cursor: default; opacity: 0.82; }
        .rq-loc-box {
          display: flex; align-items: center; gap: 8px;
          min-height: 48px; border: 1.5px solid #e8eaed; border-radius: 10px;
          padding: 0 12px; background: #f8f9fa; box-sizing: border-box;
          transition: border-color 0.15s, box-shadow 0.15s;
        }
        .rq-loc-box:focus-within {
          border-color: #0F9D58;
          box-shadow: 0 0 0 3px rgba(15, 157, 88, 0.18);
        }
        .rq-loc-box.rq-has-error { border-color: #ea4335; }
        .rq-loc-box.rq-has-error:focus-within { border-color: #0F9D58; }
        .rq-loc-box input { height: 46px; width: 100%; font-size: 16px !important; }
        @media (min-width: 640px) {
          .rq-backdrop { align-items: center; padding: 24px; }
          .rq-panel {
            border-radius: 14px;
            max-height: 85vh;
            box-shadow: 0 24px 70px rgba(0, 0, 0, 0.28);
            animation: rqPopIn 0.2s ease-out;
          }
          .rq-handle { display: none; }
          .rq-foot { padding-bottom: 14px; }
        }
        @keyframes rqFadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes rqSheetIn {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
        @keyframes rqPopIn {
          from { opacity: 0; transform: translateY(10px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>

      {open && (
        <div
          className="rq-backdrop"
          role="presentation"
          onMouseDown={e => { if (e.target === e.currentTarget) requestClose() }}
        >
          <div
            className="rq-panel"
            role="dialog"
            aria-modal="true"
            aria-label={isEditing ? 'Edit request' : 'Post a request'}
            style={{ fontFamily: T.font }}
          >
            {/* Handle (mobile only) */}
            <div className="rq-handle">
              <div style={{ width: 34, height: 4, borderRadius: 2, background: T.gray300 }} />
            </div>

            {/* Sticky header */}
            <div
              className="rq-head"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '10px 16px', borderBottom: `1px solid ${T.gray100}`,
                background: '#fff',
              }}
            >
              <div style={{
                fontFamily: T.fontDisplay, fontSize: 18, fontWeight: 700,
                color: T.gray900, minWidth: 0,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {isEditing ? 'Edit request' : 'Post a request'}
              </div>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close"
                style={{
                  background: T.gray100, border: 'none', borderRadius: '50%',
                  width: 34, height: 34, cursor: 'pointer', color: T.gray700,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {Icon.x(14)}
              </button>
            </div>

            {/* Scrollable form body */}
            <div className="rq-body">
              {/* ── Title ── */}
              <div style={{ marginBottom: 16 }}>
                <FieldLabel>Title</FieldLabel>
                <input
                  ref={titleRef}
                  className={`rq-field lf-input${errors.title ? ' rq-has-error' : ''}`}
                  placeholder="e.g. Second-hand Samsung A15, or driver in Blantyre"
                  value={form.title || ''}
                  onChange={e => {
                    setForm(f => ({ ...f, title: e.target.value }))
                    clearError('title')
                  }}
                />
                {errors.title && (
                  <div style={{ fontSize: 12, color: T.red, marginTop: 6, fontWeight: 600, lineHeight: 1.35 }}>
                    {errors.title}
                  </div>
                )}
              </div>

              {/* ── Category ── */}
              <div style={{ marginBottom: 16 }}>
                <FieldLabel>Category</FieldLabel>
                <div style={{ position: 'relative' }}>
                  <select
                    className="rq-field rq-select"
                    value={form.category || 'Electronics'}
                    onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  >
                    {CATEGORIES.filter(c => c !== 'All').map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <span style={{
                    position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                    pointerEvents: 'none', color: T.gray600,
                  }}>
                    {Icon.chevD(12)}
                  </span>
                </div>
              </div>

              {/* ── Budget ── */}
              <div style={{ marginBottom: 16 }}>
                <FieldLabel optional>Budget (MK)</FieldLabel>
                <input
                  className="rq-field"
                  type="number"
                  inputMode="numeric"
                  placeholder="150,000"
                  value={form.budget || ''}
                  onChange={e => setForm(f => ({ ...f, budget: e.target.value }))}
                />
              </div>

              {/* ── Where you stay ── */}
              <div ref={stayRef}>
                {(gpsDetected || detectingCity) && (
                  <div style={{
                    marginBottom: 12, padding: '10px 12px', borderRadius: 14,
                    background: detectingCity ? T.gray50 : T.greenL,
                    border: `1.5px solid ${detectingCity ? T.gray200 : G}`,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontSize: 12, fontWeight: 700, color: detectingCity ? T.gray600 : G,
                          marginBottom: 3,
                        }}>
                          {detectingCity ? 'Detecting GPS…' : 'Detected where you stay'}
                        </div>
                        {!detectingCity && gpsDetected && (
                          <>
                            <div style={{ fontSize: 14, fontWeight: 800, color: T.gray900 }}>
                              {homeLocation || gpsDetected.label}
                            </div>
                            {(gpsDetected.area || gpsDetected.district) && (
                              <div style={{ fontSize: 12, color: T.gray600, fontWeight: 500, marginTop: 3 }}>
                                {[
                                  gpsDetected.area && `Area: ${gpsDetected.area}`,
                                  gpsDetected.district && `District: ${gpsDetected.district}`,
                                ].filter(Boolean).join(' · ')}
                              </div>
                            )}
                            {homeLocation && homeLocation !== gpsDetected.label && (
                              <div style={{ fontSize: 12, color: T.amber, fontWeight: 600, marginTop: 4 }}>
                                Changed from GPS: {gpsDetected.label}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => { setHomeLocation(''); setHomeSearch('') }}
                          disabled={detectingCity}
                          style={{
                            border: `1.5px solid ${T.gray200}`, background: '#fff',
                            color: T.gray700, borderRadius: 10, padding: '7px 10px',
                            fontSize: 12, fontWeight: 700, cursor: detectingCity ? 'default' : 'pointer',
                            fontFamily: 'inherit', opacity: detectingCity ? 0.6 : 1,
                          }}
                        >
                          Change
                        </button>
                        <button
                          type="button"
                          onClick={redetectHomeGps}
                          disabled={detectingCity}
                          style={{
                            border: `1.5px solid ${G}`, background: '#fff',
                            color: G, borderRadius: 10, padding: '7px 10px',
                            fontSize: 12, fontWeight: 700, cursor: detectingCity ? 'default' : 'pointer',
                            fontFamily: 'inherit', opacity: detectingCity ? 0.6 : 1,
                          }}
                        >
                          {detectingCity ? '…' : 'Re-detect'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                <LocationPicker
                  label="Where you stay"
                  hint="GPS fills area & district — tap Change, or search a different place"
                  value={homeLocation}
                  onSelect={v => {
                    setHomeLocation(v)
                    if ((v || '').trim()) clearError('stay')
                  }}
                  search={homeSearch}
                  onSearch={setHomeSearch}
                  options={dbCities}
                  detecting={detectingCity && !gpsDetected}
                  placeholder="Type area or district to change stay location…"
                  error={errors.stay}
                />
              </div>

              {/* ── Where you're looking ── */}
              <div ref={lookingRef}>
                <LocationPicker
                  label="Where you're looking"
                  hint="Areas where you want the product or service — add one or more"
                  multi
                  selected={selectedCities}
                  onSelect={city => {
                    setSelectedCities(p => (p.includes(city) ? p : [...p, city]))
                    clearError('looking')
                  }}
                  onRemove={city => setSelectedCities(p => p.filter(c => c !== city))}
                  search={citySearch}
                  onSearch={setCitySearch}
                  options={dbCities}
                  placeholder="e.g. Blantyre, Limbe market, Mzuzu…"
                  error={errors.looking}
                />
              </div>

              {/* ── Details ── */}
              <div style={{ marginBottom: 16 }}>
                <FieldLabel optional>Details</FieldLabel>
                <textarea
                  className="rq-field rq-textarea"
                  placeholder="Brand, condition, specs, when you need it…"
                  value={form.description || ''}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  rows={3}
                  maxLength={300}
                />
                <div style={{ textAlign: 'right', fontSize: 11, color: T.gray600, fontWeight: 500, marginTop: 4 }}>
                  {(form.description || '').length}/300
                </div>
              </div>

              {/* ── Urgency ── */}
              <div style={{ marginBottom: 16 }}>
                <FieldLabel>How soon?</FieldLabel>
                <div style={{ display: 'flex', gap: 8 }}>
                  {URGENCY_OPTIONS.map(({ value, label, color, bg, border }) => {
                    const active = form.urgency === value
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setForm(f => ({ ...f, urgency: value }))}
                        style={{
                          flex: 1,
                          background: active ? bg : T.gray50,
                          border: `1.5px solid ${active ? border : T.gray200}`,
                          borderRadius: 12,
                          padding: '11px 6px',
                          fontSize: 12.5, fontWeight: 800,
                          cursor: 'pointer',
                          color: active ? color : T.gray600,
                          fontFamily: 'inherit',
                          transition: 'all 0.15s',
                        }}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* ── Photos ── */}
              <div style={{ marginBottom: 16 }}>
                <FieldLabel optional>Photos</FieldLabel>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {images.map((img, i) => (
                    <div
                      key={`${img.url || img.preview || i}-${i}`}
                      style={{
                        position: 'relative', width: 72, height: 72, borderRadius: 10,
                        overflow: 'hidden', flexShrink: 0,
                        border: coverIndex === i ? `2px solid ${G}` : `1.5px solid ${T.gray200}`,
                        boxShadow: coverIndex === i ? '0 3px 10px rgba(15,157,88,0.18)' : 'none',
                      }}
                    >
                      <img src={img.preview || img.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      {coverIndex === i ? (
                        <div style={{
                          position: 'absolute', bottom: 0, left: 0, right: 0,
                          background: 'rgba(15,157,88,0.92)', fontSize: 8, fontWeight: 800,
                          color: '#fff', textAlign: 'center', padding: '2px 0',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2,
                        }}>
                          {Ic.star(8)} COVER
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setCoverIndex(i)}
                          style={{
                            position: 'absolute', bottom: 0, left: 0, right: 0,
                            background: 'rgba(0,0,0,0.58)', border: 'none', color: '#fff',
                            fontSize: 8, fontWeight: 700, cursor: 'pointer', padding: '3px 0',
                          }}
                        >
                          Set cover
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImage(i)}
                        aria-label="Remove photo"
                        style={{
                          position: 'absolute', top: 3, right: 3,
                          background: 'rgba(0,0,0,0.65)', border: 'none', color: '#fff',
                          width: 20, height: 20, borderRadius: '50%', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}
                      >
                        {Icon.x(9)}
                      </button>
                    </div>
                  ))}
                  {images.length < 5 && (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      style={{
                        width: 72, height: 72, borderRadius: 10, flexShrink: 0,
                        border: `1.5px dashed ${T.gray300}`, background: T.gray50,
                        cursor: 'pointer', display: 'flex', flexDirection: 'column',
                        alignItems: 'center', justifyContent: 'center', gap: 3,
                        color: G, fontFamily: 'inherit', padding: 0,
                      }}
                    >
                      {Icon.plus(17)}
                      <span style={{ fontSize: 11, fontWeight: 700 }}>Add photo</span>
                    </button>
                  )}
                </div>
                <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handleFileChange} />
              </div>

              {/* ── Duration ── */}
              <div style={{ marginBottom: 4 }}>
                <FieldLabel>How long should this stay up?</FieldLabel>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {DURATION_OPTIONS.map(opt => {
                    const key = opt.days === null ? 'none' : String(opt.days)
                    const active = opt.days === null
                      ? isNoExpiry
                      : opt.days === 'custom'
                        ? isCustomDuration
                        : Number(durationMode) === opt.days
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setForm(f => ({
                          ...f,
                          durationDays: opt.days,
                          customDays: opt.days === 'custom' ? (f.customDays || '10') : f.customDays,
                        }))}
                        style={{
                          flex: '1 1 28%',
                          minWidth: 88,
                          border: `1.5px solid ${active ? G : T.gray200}`,
                          background: active ? T.greenL : T.gray50,
                          borderRadius: 12,
                          padding: '9px 8px',
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                          textAlign: 'center',
                          boxShadow: active ? '0 2px 10px rgba(15,157,88,0.18)' : 'none',
                          transition: 'all 0.15s',
                        }}
                      >
                        <div style={{ fontSize: 13, fontWeight: 800, color: active ? G : T.gray800 }}>
                          {opt.label}
                        </div>
                        <div style={{ fontSize: 11, fontWeight: 500, marginTop: 2, color: active ? G : T.gray600 }}>
                          {opt.hint}
                        </div>
                      </button>
                    )
                  })}
                </div>
                {isCustomDuration && (
                  <div style={{
                    marginTop: 10, display: 'flex', alignItems: 'center', gap: 10,
                    background: T.gray50, border: `1.5px solid ${T.gray200}`,
                    borderRadius: 12, padding: '6px 10px',
                  }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: T.gray700 }}>Days</span>
                    <input
                      className="rq-field rq-custom-days"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={365}
                      value={form.customDays || ''}
                      onChange={e => setForm(f => ({ ...f, customDays: e.target.value, durationDays: 'custom' }))}
                      placeholder="e.g. 10"
                    />
                    <span style={{ fontSize: 12, color: T.gray600, fontWeight: 500 }}>
                      1–365 days
                    </span>
                  </div>
                )}
                <div style={{ marginTop: 8, fontSize: 12, color: T.gray600, fontWeight: 500, lineHeight: 1.4 }}>
                  {isNoExpiry
                    ? 'Your request stays up until you mark it fulfilled'
                    : `Your request stays up for ${isCustomDuration ? (form.customDays || '…') : durationDays} day${(isCustomDuration ? Number(form.customDays) : durationDays) === 1 ? '' : 's'}`}
                </div>
              </div>
            </div>

            {/* Sticky footer submit */}
            <div className="rq-foot">
              <button
                type="button"
                className="rq-submit"
                onClick={handleSubmitClick}
                disabled={posting}
              >
                {posting ? (isEditing ? 'Saving…' : 'Posting…') : (isEditing ? 'Save changes' : 'Post request')}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: 'calc(92px + env(safe-area-inset-bottom, 0px))',
            left: '50%',
            transform: 'translateX(-50%)',
            background: toast.type === 'error' ? T.red : toast.type === 'warning' ? '#d97706' : T.greenD,
            color: '#fff',
            borderRadius: 12,
            padding: '12px 20px',
            fontWeight: 700,
            fontSize: 13,
            zIndex: 5000,
            boxShadow: '0 8px 28px rgba(0,0,0,0.28)',
            maxWidth: 'calc(100vw - 32px)',
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          {toast.msg}
        </div>
      )}
    </>
  )
}
