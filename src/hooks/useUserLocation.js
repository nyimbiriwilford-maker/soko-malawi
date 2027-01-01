import { useState, useEffect } from 'react'
import { getPreciseCoords } from '../utils/lookingFor'

/**
 * Real browser geolocation — same options as SearchPage near-me.
 * Caches successful coords in sessionStorage; never invents a position.
 */
export function useUserLocation() {
  const [location, setLocation] = useState({ lat: null, lng: null, loading: true, error: null })

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem('userCoords')
      if (cached) {
        const { lat, lng } = JSON.parse(cached)
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          setLocation({ lat, lng, loading: false, error: null })
          // Still refresh quietly in the background so distance stays accurate
        }
      }
    } catch {}

    let cancelled = false
    getPreciseCoords().then((c) => {
      if (cancelled) return
      if (!c) {
        // Keep any cached position
        setLocation((prev) => ({ ...prev, loading: false, error: 'unavailable' }))
        return
      }
      const lat = c.latitude
      const lng = c.longitude
      try { sessionStorage.setItem('userCoords', JSON.stringify({ lat, lng })) } catch {}
      setLocation({ lat, lng, loading: false, error: null })
    })

    return () => { cancelled = true }
  }, [])

  return location
}