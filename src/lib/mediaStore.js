import { useSyncExternalStore } from 'react'

// Remembers which received media this device has downloaded
const CACHE = 'soko-chat-media'
const state = new Map() // url -> { src, progress }
const listeners = new Set()
let version = 0

function set(url, value) {
  state.set(url, value)
  version += 1
  listeners.forEach(fn => fn())
}

export function useMediaVersion() {
  return useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => version)
}

export const mediaState = url => state.get(url)

export async function restoreMedia(url) {
  if (state.has(url)) return
  if (localStorage.getItem(`soko_dl_${url}`)) return set(url, { src: url })
  try {
    const hit = await (await caches.open(CACHE)).match(url)
    if (hit && !state.has(url)) set(url, { src: URL.createObjectURL(await hit.blob()) })
  } catch { /* cache unavailable */ }
}

export async function downloadMedia(url) {
  const now = state.get(url)
  if (now?.src || now?.progress != null) return
  set(url, { progress: 0 })
  try {
    const res = await fetch(url, { cache: 'no-cache' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const total = Number(res.headers.get('content-length')) || 0
    const reader = res.body.getReader()
    const parts = []
    let loaded = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value)
      loaded += value.length
      if (total) set(url, { progress: Math.min(99, Math.round((loaded / total) * 100)) })
    }
    const blob = new Blob(parts, { type: res.headers.get('content-type') || '' })
    try { await (await caches.open(CACHE)).put(url, new Response(blob)) } catch { /* storage full */ }
    set(url, { src: URL.createObjectURL(blob) })
  } catch (err) {
    if (!navigator.onLine) return set(url, { failed: true })
    // Storage blocks scripted downloads (CORS): let the browser load it directly
    console.warn('[media] direct load:', err.message)
    localStorage.setItem(`soko_dl_${url}`, '1')
    set(url, { src: url })
  }
}

export function formatSize(bytes) {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

// Tiny preview and details, saved with the message by the sender
export async function describeMedia(file, type) {
  const meta = { name: file.name, size: file.size }
  if (type !== 'image' && type !== 'video') return meta
  const url = URL.createObjectURL(file)
  try {
    const el = type === 'image' ? new Image() : document.createElement('video')
    await new Promise((resolve, reject) => {
      el.onerror = reject
      setTimeout(reject, 5000)
      if (type === 'image') el.onload = resolve
      else { el.muted = true; el.playsInline = true; el.preload = 'auto'; el.onloadeddata = resolve }
      el.src = url
    })
    const w = el.naturalWidth || el.videoWidth
    const h = el.naturalHeight || el.videoHeight
    if (el.duration) meta.duration = Math.round(el.duration)
    const scale = 32 / Math.max(w, h)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    canvas.getContext('2d').drawImage(el, 0, 0, canvas.width, canvas.height)
    Object.assign(meta, { w, h, thumb: canvas.toDataURL('image/jpeg', 0.6) })
  } catch { /* preview is optional */ }
  URL.revokeObjectURL(url)
  return meta
}
