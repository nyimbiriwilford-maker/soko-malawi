import { useEffect, useRef, useState } from 'react'
import { LocateFixed, MapPin } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Field } from './Fields'
import { supabase } from '../../lib/supabase'
import { coordsForPlace, findPlace } from '../../utils/lookingFor'
import { MALAWI_DISTRICTS } from '../../constants/malawiDistricts'
import { joinPlace, splitPlace } from '../../utils/place'

function PinMap({ lat, lng, district, onMove }) {
  const box = useRef(null)
  const map = useRef(null)
  const marker = useRef(null)
  const moveRef = useRef(onMove)

  useEffect(() => { moveRef.current = onMove }, [onMove])

  useEffect(() => {
    const centre = coordsForPlace(district)
    const at = lat ? [lat, lng] : [centre?.lat ?? -13.9626, centre?.lng ?? 33.7741]
    if (!map.current) {
      map.current = L.map(box.current, { scrollWheelZoom: false }).setView(at, lat ? 15 : 11)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(map.current)
      map.current.on('click', (e) => moveRef.current(e.latlng.lat, e.latlng.lng))
    }
    if (lat && lng) {
      if (!marker.current) {
        const icon = L.divIcon({ className: '', html: '<div class="pl-pin"></div>', iconSize: [26, 26], iconAnchor: [13, 26] })
        marker.current = L.marker(at, { icon, draggable: true }).addTo(map.current)
        marker.current.on('dragend', (e) => { const p = e.target.getLatLng(); moveRef.current(p.lat, p.lng) })
      }
      marker.current.setLatLng(at)
      map.current.setView(at, Math.max(map.current.getZoom(), 15))
    } else {
      marker.current?.remove()
      marker.current = null
      map.current.setView(at, 11)
    }
  }, [lat, lng, district])

  useEffect(() => () => { map.current?.remove(); map.current = null; marker.current = null }, [])

  return <div ref={box} className="pl-map" />
}

const nameOf = (place) => splitPlace(place).city

export default function LocationPicker({ location, onChange, onDetect, error }) {
  const set = (patch) => onChange((l) => ({ ...l, ...patch }))
  const found = !!(location.district && location.area)
  const [editing, setEditing] = useState(false)
  const [search, setSearch] = useState('')
  const { city, country } = splitPlace(location.district)
  const setPlace = (c, n) => { setEditing(true); setSearch(''); set({ district: joinPlace(c, n), accuracy: null, lat: null, lng: null, pinned: false }) }
  const find = async () => {
    setSearch('Searching…')
    const full = [location.area, city, country]
    const hit = await findPlace(full.filter(Boolean).join(', ')) || await findPlace(full.slice(1).join(', '))
    if (hit) set({ ...hit, accuracy: null, pinned: false })
    setSearch(hit ? 'Check the pin and drag it to the exact spot.' : 'Not found. Tap the map to place the pin.')
  }
  const [areas, setAreas] = useState([])
  const open = editing || (!found && !location.detecting)

  useEffect(() => {
    let live = true
    const d = location.district.replace(/ District$/, '')
    if (!d) { setAreas([]); return }
    Promise.all([
      fetch('/mw-areas.json').then((r) => r.json()).catch(() => ({})),
      supabase.from('user_areas').select('name').eq('district', d),
    ]).then(([all, added]) => {
      if (live) setAreas([...new Set([...(all[d === 'Mzuzu' ? 'Mzimba' : d] || []), ...(added.data || []).map((a) => a.name)])].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })))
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
          <Field label="City" required>
            <input className="pl-input" list="pl-cities" maxLength={60} value={city} placeholder="e.g. Mzuzu, Lusaka"
              onFocus={() => setEditing(true)} onChange={(e) => setPlace(e.target.value, country)} />
            <datalist id="pl-cities">{MALAWI_DISTRICTS.map((d) => <option key={d} value={d} />)}</datalist>
          </Field>
          <Field label="Area" required>
            <input className="pl-input" list="pl-areas" maxLength={60} value={location.area} disabled={!city}
              placeholder="Search or type a new area" onFocus={() => setEditing(true)}
              onChange={(e) => set({ area: e.target.value, accuracy: null, ...(location.pinned ? {} : { lat: null, lng: null }) })} />
            <datalist id="pl-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
          </Field>
          <Field label="Country" required>
            <input className="pl-input" maxLength={60} value={country} onFocus={() => setEditing(true)}
              onChange={(e) => setPlace(city, e.target.value)} />
          </Field>
          <button type="button" className="pl-link" onClick={find} disabled={!city}>Find on map</button>
          {search && <span className="pl-hint pl-wide" role="status">{search}</span>}
        </div>
      )}
      <PinMap lat={location.lat} lng={location.lng} district={nameOf(location.district || '')}
        onMove={(lat, lng) => set({ lat, lng, accuracy: null, pinned: true })} />
      <div className="pl-row">
        <span className="pl-hint">Wrong spot? Change the area, then tap the map or drag the pin.</span>
        <button type="button" className="pl-link" onClick={() => { setEditing(false); onDetect() }} disabled={location.detecting}>
          <LocateFixed size={14} /> {location.detecting ? 'Locating…' : 'Detect again'}
        </button>
      </div>
    </>
  )
}
