import { useEffect, useRef, useState } from 'react'
import { LocateFixed, MapPin } from 'lucide-react'
import { Field } from './Fields'
import { supabase } from '../../lib/supabase'

const DISTRICTS = [
  'Balaka', 'Blantyre', 'Chikwawa', 'Chiradzulu', 'Chitipa', 'Dedza', 'Dowa', 'Karonga', 'Kasungu', 'Likoma',
  'Lilongwe', 'Machinga', 'Mangochi', 'Mchinji', 'Mulanje', 'Mwanza', 'Mzimba', 'Neno', 'Nkhata Bay', 'Nkhotakota',
  'Nsanje', 'Ntcheu', 'Ntchisi', 'Phalombe', 'Rumphi', 'Salima', 'Thyolo', 'Zomba',
].map((d) => `${d} District`)

function loadLeaflet() {
  if (window.L) return
  if (document.getElementById('leaflet-js')) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
  document.head.appendChild(link)
  const script = document.createElement('script')
  script.id = 'leaflet-js'
  script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
  script.async = true
  document.body.appendChild(script)
}

function PinMap({ lat, lng, onMove }) {
  const box = useRef(null)
  const map = useRef(null)
  const marker = useRef(null)
  const moveRef = useRef(onMove)
  const [ready, setReady] = useState(!!window.L)

  useEffect(() => { moveRef.current = onMove }, [onMove])

  useEffect(() => {
    if (ready) return
    loadLeaflet()
    const t = setInterval(() => { if (window.L) { clearInterval(t); setReady(true) } }, 150)
    return () => clearInterval(t)
  }, [ready])

  useEffect(() => {
    if (!ready) return
    const L = window.L
    const at = [lat || -13.9626, lng || 33.7741]
    if (!map.current) {
      map.current = L.map(box.current, { scrollWheelZoom: false }).setView(at, lat ? 15 : 11)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(map.current)
      map.current.on('click', (e) => moveRef.current(e.latlng.lat, e.latlng.lng))
    }
    if (lat && lng) {
      if (!marker.current) {
        const icon = L.divIcon({ className: '', html: '<div class="pl-pin"></div>', iconSize: [26, 26], iconAnchor: [13, 26] })
        marker.current = L.marker(at, { icon }).addTo(map.current)
      }
      marker.current.setLatLng(at)
      map.current.setView(at, map.current.getZoom())
    }
  }, [ready, lat, lng])

  useEffect(() => () => { map.current?.remove(); map.current = null; marker.current = null }, [])

  return <div ref={box} className="pl-map" />
}

const nameOf = (district) => district.replace(/ District$/, '')

export default function LocationPicker({ location, onChange, onDetect, error }) {
  const set = (patch) => onChange((l) => ({ ...l, ...patch }))
  const found = !!(location.district && location.area)
  const [editing, setEditing] = useState(false)
  const [areas, setAreas] = useState([])
  const open = editing || (!found && !location.detecting)

  useEffect(() => {
    let live = true
    const d = nameOf(location.district || '')
    if (!d) { setAreas([]); return }
    Promise.all([
      fetch('/mw-areas.json').then((r) => r.json()).catch(() => ({})),
      supabase.from('user_areas').select('name').eq('district', d),
    ]).then(([all, added]) => {
      if (live) setAreas([...new Set([...(all[d] || []), ...(added.data || []).map((a) => a.name)])].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })))
    })
    return () => { live = false }
  }, [location.district])

  return (
    <>
      <div className="pl-loc">
        <MapPin size={20} aria-hidden="true" />
        <div className="pl-loc-text" aria-live="polite">
          <strong>{location.detecting ? 'Finding your location…' : found ? `${location.area}, ${nameOf(location.district)}` : 'Set your location'}</strong>
          {!!location.accuracy && !location.detecting && (
            <small>Detected within about {location.accuracy} m{location.accuracy > 500 ? '. Please check it.' : ''}</small>
          )}
        </div>
        {found && <button type="button" className="pl-link" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Change'}</button>}
      </div>
      {error && <span className="pl-error" role="alert">{error}</span>}
      {open && (
        <div className="pl-grid2">
          <Field label="District" required>
            <select className="pl-input" value={location.district}
              onChange={(e) => { setEditing(true); set({ district: e.target.value, area: '', accuracy: null }) }}>
              <option value="">Choose district…</option>
              {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </Field>
          <Field label="Area" required>
            <input className="pl-input" list="pl-areas" maxLength={60} value={location.area} disabled={!location.district}
              placeholder="Search or type a new area" onFocus={() => setEditing(true)}
              onChange={(e) => set({ area: e.target.value, accuracy: null })} />
            <datalist id="pl-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
          </Field>
        </div>
      )}
      <PinMap lat={location.lat} lng={location.lng} onMove={(lat, lng) => set({ lat, lng, accuracy: null })} />
      <div className="pl-row">
        <span className="pl-hint">Area not listed? Just type it.</span>
        <button type="button" className="pl-link" onClick={() => { setEditing(false); onDetect() }} disabled={location.detecting}>
          <LocateFixed size={14} /> {location.detecting ? 'Locating…' : 'Detect again'}
        </button>
      </div>
    </>
  )
}
