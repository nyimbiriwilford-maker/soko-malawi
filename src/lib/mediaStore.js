import { useSyncExternalStore } from 'react'

// Remembers which received media this device has downloaded
const CACHE = 'soko-chat-media'
const state = new Map() // url -> { src, progress }
const listeners = new Set()
const activeDownloads = new Map()
let version = 0
let mediaRevision = 0
let clearingMedia = false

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
  if (clearingMedia) return
  if (state.has(url)) return
  const revision = mediaRevision
  if (localStorage.getItem(`soko_dl_${url}`)) return set(url, { src: url })
  try {
    const hit = await (await caches.open(CACHE)).match(url)
    if (hit && !state.has(url) && revision === mediaRevision) {
      const blob = await hit.blob()
      if (revision === mediaRevision) set(url, { src: URL.createObjectURL(blob) })
    }
  } catch { /* cache unavailable */ }
}

export async function getDownloadedMediaSize() {
  if (typeof caches === 'undefined') throw new Error('Cache storage is unavailable')
  const cache = await caches.open(CACHE)
  const requests = await cache.keys()
  let total = 0
  for (const request of requests) {
    const response = await cache.match(request)
    if (response) total += (await response.blob()).size
  }
  return total
}

export async function clearDownloadedMedia() {
  if (clearingMedia) return
  clearingMedia = true
  mediaRevision += 1
  try {
    const downloads = [...activeDownloads.values()]
    downloads.forEach(download => download.controller.abort())
    await Promise.all(downloads.map(download => download.done))
    activeDownloads.clear()

    let clearError = null
    if (typeof caches !== 'undefined') {
      try {
        await caches.delete(CACHE)
      } catch (error) {
        clearError = error
      }
    }

    try {
      const downloadKeys = []
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index)
        if (key?.startsWith('soko_dl_')) downloadKeys.push(key)
      }
      downloadKeys.forEach(key => localStorage.removeItem(key))
    } catch (error) {
      clearError ||= error
    }

    state.forEach(value => {
      if (value.src?.startsWith('blob:')) URL.revokeObjectURL(value.src)
    })
    state.clear()
    version += 1
    listeners.forEach(fn => fn())
    if (clearError) throw clearError
  } finally {
    clearingMedia = false
  }
}

export async function downloadMedia(url) {
  if (clearingMedia) return
  const now = state.get(url)
  if (now?.src || now?.progress != null) return
  const revision = mediaRevision
  const controller = new AbortController()
  let finishDownload
  const activeDownload = {
    controller,
    done: new Promise(resolve => { finishDownload = resolve }),
  }
  activeDownloads.set(url, activeDownload)
  set(url, { progress: 0 })
  try {
    const res = await fetch(url, { cache: 'no-cache', signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const total = Number(res.headers.get('content-length')) || 0
    const reader = res.body.getReader()
    const parts = []
    let loaded = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (revision !== mediaRevision) return
      parts.push(value)
      loaded += value.length
      if (total) set(url, { progress: Math.min(99, Math.round((loaded / total) * 100)) })
    }
    const blob = new Blob(parts, { type: res.headers.get('content-type') || '' })
    try { await (await caches.open(CACHE)).put(url, new Response(blob)) } catch { /* storage full */ }
    if (revision !== mediaRevision) return
    set(url, { src: URL.createObjectURL(blob) })
  } catch (err) {
    if (revision !== mediaRevision) return
    if (!navigator.onLine) return set(url, { failed: true })
    // Storage blocks scripted downloads (CORS): let the browser load it directly
    console.warn('[media] direct load:', err.message)
    localStorage.setItem(`soko_dl_${url}`, '1')
    set(url, { src: url })
  } finally {
    if (activeDownloads.get(url) === activeDownload) activeDownloads.delete(url)
    finishDownload()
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
