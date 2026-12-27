import { useCallback, useEffect, useState } from 'react'

const SAVED_KEY = 'soko_saved_requests'

function readSaved() {
  try { return new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')) } catch { return new Set() }
}

export function useSavedRequests() {
  const [saved, setSaved] = useState(readSaved)

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === SAVED_KEY) setSaved(readSaved())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const toggleSave = useCallback((id) => {
    setSaved((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      try { localStorage.setItem(SAVED_KEY, JSON.stringify([...next])) } catch { /* storage full or blocked */ }
      return next
    })
  }, [])

  return { saved, toggleSave }
}
