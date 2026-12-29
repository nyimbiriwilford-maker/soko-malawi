import { useEffect, useRef, useState } from 'react'
import { LocateFixed } from 'lucide-react'
import { Field } from './Fields'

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

export default function LocationPicker({ location, onChange, onDetect, error }) {
  const set = (patch) => onChange((l) => ({ ...l, ...patch }))
  return (
    <>
      <div className="pl-grid2">
        <Field label="District" required error={error}>
          <select className="pl-input" value={location.district} onChange={(e) => set({ district: e.target.value })}>
            <option value="">Choose district…</option>
            {location.district && !DISTRICTS.includes(location.district) && <option>{location.district}</option>}
            {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="City or town" required>
          <input className="pl-input" value={location.city} placeholder="e.g. Lilongwe" onChange={(e) => set({ city: e.target.value })} />
        </Field>
        <Field label="Area" wide>
          <input className="pl-input" value={location.area} placeholder="e.g. Area 25" onChange={(e) => set({ area: e.target.value })} />
        </Field>
      </div>
      <PinMap lat={location.lat} lng={location.lng} onMove={(lat, lng) => set({ lat, lng })} />
      <div className="pl-row">
        <span className="pl-hint">Tap the map to move the pin.</span>
        <button type="button" className="pl-link" onClick={onDetect} disabled={location.detecting}>
          <LocateFixed size={14} /> {location.detecting ? 'Locating…' : 'Use my location'}
        </button>
      </div>
    </>
  )
}
