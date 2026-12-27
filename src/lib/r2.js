// src/lib/r2.js
import { supabase } from './supabase'

const PUBLIC_URL = import.meta.env.VITE_R2_PUBLIC_URL

async function callStorageFunction(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    let message = `${name} failed`
    try {
      if (error.context && typeof error.context.clone === 'function') {
        const payload = await error.context.clone().json()
        if (payload?.error) message = payload.error
      }
    } catch { /* ignore */ }
    throw new Error(message)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

// Compress an image before upload
async function compressImage(file, maxWidth = 1200, quality = 0.78) {
  if (!file.type.startsWith('image/')) return file
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const baseName = (typeof file.name === 'string' && file.name) ? file.name : 'upload'
      const scale = Math.min(1, maxWidth / img.width)
      const canvas = document.createElement('canvas')
      canvas.width  = Math.round(img.width  * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(
        (blob) => resolve(new File([blob], baseName.replace(/\.\w+$/, '.webp'), { type: 'image/webp' })),
        'image/webp',
        quality
      )
    }
    img.src = url
  })
}

// Upload a file to R2.
// opts.compress (default true): run the generic image compression pipeline.
// Pass { compress: false } when the caller has already compressed/resized the
// image itself (e.g. the banner editor) so it is not recompressed.
export async function uploadToR2(file, path, onProgress = null, { compress = true, onSize = null } = {}) {
  if (compress && file.type.startsWith('image/')) {
    file = await compressImage(file)
    path = path.replace(/\.\w+$/, '.webp')
  }

  onSize?.(file.size) // size the receiver will actually download

  const { uploadUrl, key, contentType } = await callStorageFunction('r2-upload', {
    path,
    contentType: file.type,
    size: file.size,
  })

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', uploadUrl)
    xhr.setRequestHeader('Content-Type', contentType || file.type)
    // Filenames embed a unique timestamp/uuid (never overwritten) → immutable public
    // content. Long max-age makes the browser reuse already-fetched images instead
    // of re-downloading/re-decoding them whenever the DOM re-renders or the user scrolls back.
    xhr.setRequestHeader('Cache-Control', 'public, max-age=31536000, immutable')
    xhr.upload.onprogress = e => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(getR2Url(key))
      else reject(new Error(`R2 upload failed: ${xhr.status}`))
    }
    xhr.onerror = () => reject(new Error('R2 upload failed: network error'))
    xhr.send(file)
  })
}

// Delete a file from R2
export async function deleteFromR2(path) {
  await callStorageFunction('r2-delete', { path })
}

// Get public URL for a file
export function getR2Url(path) {
  return `${PUBLIC_URL}/${path}`
}

// Extract the object key from a full public R2 URL
// (e.g. "https://cdn.example.com/banners/banner-images/x.webp" → "banners/banner-images/x.webp").
// Returns null for URLs that are not from this R2 bucket.
export function r2PathFromUrl(url) {
  if (typeof url !== 'string' || !url.startsWith(PUBLIC_URL)) return null
  const key = url.slice(PUBLIC_URL.length).replace(/^\/+/, '')
  return key || null
}
