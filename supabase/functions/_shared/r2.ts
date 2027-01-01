import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const MB = 1024 * 1024
const PRESIGN_EXPIRES_SECONDS = 300
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]+$/

const ALLOWED_ORIGINS = new Set([
  'https://sokomw.com',
  'https://www.sokomw.com',
  'https://soko-malawi.vercel.app',
  'http://localhost:5173',
])

const PREVIEW_ORIGIN_RE = /^https:\/\/soko-malawi-[a-z0-9-]+-nyimbiriwilford-8504s-projects\.vercel\.app$/
const CLOUD_SHELL_ORIGIN_RE = /^https:\/\/8080-cs-95bf7ce3-2f7a-4adf-ab98-e70ea24965d6\.cs-[a-z0-9-]+\.cloudshell\.dev$/

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') || ''
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
  if (ALLOWED_ORIGINS.has(origin) || PREVIEW_ORIGIN_RE.test(origin) || CLOUD_SHELL_ORIGIN_RE.test(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
  }
  return headers
}

export function jsonResponse(
  headers: Record<string, string>,
  status: number,
  body: Record<string, unknown>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  })
}

export async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json()
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new HttpError(400, 'Invalid request body')
    }
    return body as Record<string, unknown>
  } catch (err) {
    if (err instanceof HttpError) throw err
    throw new HttpError(400, 'Invalid request body')
  }
}

export async function requireUser(
  req: Request,
): Promise<{ user: { id: string }; isAdmin: boolean }> {
  const authHeader = req.headers.get('Authorization') || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) throw new HttpError(401, 'Authentication required')

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').trim()
  const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim()
  if (!supabaseUrl || !serviceRoleKey) {
    throw new HttpError(500, 'Server authentication is not configured')
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user?.id) throw new HttpError(401, 'Authentication required')

  let isAdmin = false
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', data.user.id)
    .maybeSingle()
  if (profileError) {
    console.error('r2 auth profile lookup failed:', profileError.message)
  } else {
    isAdmin = profile?.role === 'admin'
  }

  return { user: { id: data.user.id }, isAdmin }
}

const MIME_EXTENSIONS: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'image/gif': ['gif'],
  'video/mp4': ['mp4'],
  'video/quicktime': ['mov'],
  'video/webm': ['webm'],
  'video/x-m4v': ['m4v'],
  'video/3gpp': ['3gp'],
  'audio/webm': ['webm'],
  'audio/mpeg': ['mp3'],
  'audio/mp3': ['mp3'],
  'audio/mp4': ['m4a', 'mp4'],
  'audio/x-m4a': ['m4a'],
  'audio/wav': ['wav'],
  'audio/x-wav': ['wav'],
  'audio/ogg': ['ogg', 'oga'],
  'audio/aac': ['aac'],
  'application/pdf': ['pdf'],
  'application/msword': ['doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
  'application/vnd.ms-excel': ['xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
  'application/vnd.ms-powerpoint': ['ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['pptx'],
  'application/zip': ['zip'],
  'application/x-zip-compressed': ['zip'],
  'application/x-rar-compressed': ['rar'],
  'application/vnd.rar': ['rar'],
  'application/x-7z-compressed': ['7z'],
  'text/plain': ['txt'],
  'text/csv': ['csv'],
  'application/csv': ['csv'],
}

const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const VIDEO_MIMES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/3gpp']
const AUDIO_MIMES = [
  'audio/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/aac',
]
const DOC_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  'application/vnd.rar',
  'application/x-7z-compressed',
  'text/plain',
  'text/csv',
  'application/csv',
]

type LimitCategory = 'image' | 'video' | 'audio' | 'pdf' | 'document'

interface FolderPolicy {
  mimes: string[]
  limits: Partial<Record<LimitCategory, number>>
  adminOnly?: boolean
}

const FOLDER_POLICIES: Record<string, FolderPolicy> = {
  avatars: { mimes: IMAGE_MIMES, limits: { image: 10 * MB } },
  covers: { mimes: IMAGE_MIMES, limits: { image: 10 * MB } },
  banners: { mimes: IMAGE_MIMES, limits: { image: 10 * MB }, adminOnly: true },
  'listing-images': { mimes: IMAGE_MIMES, limits: { image: 15 * MB } },
  'listing-videos': { mimes: VIDEO_MIMES, limits: { video: 60 * MB } },
  'shop-images': { mimes: IMAGE_MIMES, limits: { image: 10 * MB } },
  'service-media': {
    mimes: [...IMAGE_MIMES, ...VIDEO_MIMES],
    limits: { image: 10 * MB, video: 10 * MB },
  },
  'buyer-requests': { mimes: IMAGE_MIMES, limits: { image: 10 * MB } },
  comments: {
    mimes: [...IMAGE_MIMES, ...VIDEO_MIMES],
    limits: { image: 10 * MB, video: 50 * MB },
  },
  'story-media': {
    mimes: [...IMAGE_MIMES, ...VIDEO_MIMES],
    limits: { image: 15 * MB, video: 80 * MB },
  },
  'status-comments': {
    mimes: [...IMAGE_MIMES, ...VIDEO_MIMES],
    limits: { image: 10 * MB, video: 50 * MB },
  },
  chat: {
    mimes: [...IMAGE_MIMES, ...VIDEO_MIMES, ...AUDIO_MIMES, ...DOC_MIMES],
    limits: {
      image: 15 * MB,
      video: 80 * MB,
      audio: 20 * MB,
      document: 20 * MB,
      pdf: 20 * MB,
    },
  },
}

function normalizeContentType(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw.split(';')[0].trim().toLowerCase()
}

function mimeCategory(mime: string): LimitCategory | null {
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  if (mime === 'application/pdf') return 'pdf'
  if (mime in MIME_EXTENSIONS) return 'document'
  return null
}

function parseSafePath(rawPath: unknown): string[] {
  if (typeof rawPath !== 'string') throw new HttpError(400, 'Invalid file path')
  const path = rawPath.trim()
  if (!path || path.length > 400) throw new HttpError(400, 'Invalid file path')
  if (path.startsWith('/') || path.includes('\\') || /[\x00-\x1f\x7f]/.test(path)) {
    throw new HttpError(400, 'Invalid file path')
  }
  const parts = path.split('/')
  if (parts.some((part) => !part || part === '.' || part === '..' || !SAFE_SEGMENT_RE.test(part))) {
    throw new HttpError(400, 'Invalid file path')
  }
  return parts
}

function fileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.')
  return dot >= 0 ? filename.slice(dot + 1).toLowerCase() : ''
}

export interface UploadTarget {
  folder: string
  key: string
  contentType: string
  size: number
  maxBytes: number
}

export function buildUploadTarget(
  rawPath: unknown,
  rawContentType: unknown,
  rawSize: unknown,
  userId: string,
  isAdmin: boolean,
): UploadTarget {
  const parts = parseSafePath(rawPath)
  const [folder, ...rest] = parts
  if (!folder || !rest.length) throw new HttpError(400, 'Invalid file path')

  const policy = FOLDER_POLICIES[folder]
  if (!policy) throw new HttpError(403, 'Folder is not allowed')
  if (policy.adminOnly && !isAdmin) throw new HttpError(403, 'Folder is not allowed')

  if (rest[0] !== userId && UUID_RE.test(rest[0])) {
    throw new HttpError(403, 'Not allowed to write to another user path')
  }
  const relative = rest[0] === userId ? rest.slice(1) : rest
  if (!relative.length) throw new HttpError(400, 'Invalid file path')

  const key = `${folder}/${userId}/${relative.join('/')}`
  if (key.length > 512) throw new HttpError(400, 'Invalid file path')

  const contentType = normalizeContentType(rawContentType)
  if (!contentType || !policy.mimes.includes(contentType)) {
    throw new HttpError(415, 'File type is not allowed')
  }

  const filename = relative[relative.length - 1]
  const ext = fileExtension(filename)
  const allowedExts = MIME_EXTENSIONS[contentType] || []
  if (!ext || !allowedExts.includes(ext)) {
    throw new HttpError(415, 'File extension does not match file type')
  }

  const size = Number(rawSize)
  if (!Number.isInteger(size) || size <= 0) throw new HttpError(400, 'Invalid file size')
  const category = mimeCategory(contentType)
  const maxBytes = category ? policy.limits[category] : undefined
  if (!maxBytes) throw new HttpError(415, 'File type is not allowed')
  if (size > maxBytes) {
    throw new HttpError(413, `File too large. Max ${Math.floor(maxBytes / MB)} MB.`)
  }

  return { folder, key, contentType, size, maxBytes }
}

export function validateDeleteTarget(
  rawPath: unknown,
  userId: string,
  isAdmin: boolean,
): { folder: string; key: string } {
  const parts = parseSafePath(rawPath)
  const [folder, ...rest] = parts
  if (!folder || !rest.length) throw new HttpError(400, 'Invalid file path')

  const policy = FOLDER_POLICIES[folder]
  if (!policy) throw new HttpError(403, 'Folder is not allowed')
  if (policy.adminOnly && !isAdmin) throw new HttpError(403, 'Folder is not allowed')

  if (!isAdmin) {
    if (rest[0] !== userId) throw new HttpError(403, 'Not allowed to delete this file')
    if (rest.length < 2) throw new HttpError(400, 'Invalid file path')
  }

  return { folder, key: parts.join('/') }
}

function getR2Config() {
  const accountId = (Deno.env.get('R2_ACCOUNT_ID') || '').trim()
  const accessKeyId = (Deno.env.get('R2_ACCESS_KEY_ID') || '').trim()
  const secretAccessKey = (Deno.env.get('R2_SECRET_ACCESS_KEY') || '').trim()
  const bucket = (Deno.env.get('R2_BUCKET') || '').trim()
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new HttpError(500, 'R2 storage is not configured')
  }
  return { accountId, accessKeyId, secretAccessKey, bucket }
}

const textEncoder = new TextEncoder()

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function sha256Hex(message: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(message))
  return toHex(new Uint8Array(digest))
}

async function hmac(key: Uint8Array | string, message: string): Promise<Uint8Array> {
  const keyBytes = typeof key === 'string' ? textEncoder.encode(key) : key
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, textEncoder.encode(message))
  return new Uint8Array(sig)
}

async function hmacHex(key: Uint8Array | string, message: string): Promise<string> {
  return toHex(await hmac(key, message))
}

async function getSigningKey(secret: string, date: string): Promise<Uint8Array> {
  const kDate = await hmac(`AWS4${secret}`, date)
  const kRegion = await hmac(kDate, 'auto')
  const kService = await hmac(kRegion, 's3')
  return hmac(kService, 'aws4_request')
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => {
    return `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  })
}

function encodeKeyPath(key: string): string {
  return key.split('/').map(encodeRfc3986).join('/')
}

function amzDateParts() {
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '')
  return { amzDate, dateStamp: amzDate.slice(0, 8) }
}

export async function createPresignedPutUrl(
  key: string,
  contentType: string,
): Promise<{ uploadUrl: string; expiresIn: number }> {
  const cfg = getR2Config()
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`
  const canonicalUri = `/${encodeRfc3986(cfg.bucket)}/${encodeKeyPath(key)}`
  const { amzDate, dateStamp } = amzDateParts()
  const scope = `${dateStamp}/auto/s3/aws4_request`
  const signedHeaders = 'content-type;host'
  const payloadHash = 'UNSIGNED-PAYLOAD'

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${host}\n`

  const queryParams: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${cfg.accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(PRESIGN_EXPIRES_SECONDS),
    'X-Amz-SignedHeaders': signedHeaders,
  }
  const canonicalQuery = Object.keys(queryParams)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(queryParams[k])}`)
    .join('&')

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join('\n')

  const signingKey = await getSigningKey(cfg.secretAccessKey, dateStamp)
  const signature = await hmacHex(signingKey, stringToSign)
  const uploadUrl =
    `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`

  return { uploadUrl, expiresIn: PRESIGN_EXPIRES_SECONDS }
}

export async function deleteR2Object(key: string): Promise<void> {
  const cfg = getR2Config()
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`
  const canonicalUri = `/${encodeRfc3986(cfg.bucket)}/${encodeKeyPath(key)}`
  const { amzDate, dateStamp } = amzDateParts()
  const scope = `${dateStamp}/auto/s3/aws4_request`
  const payloadHash = 'UNSIGNED-PAYLOAD'
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date'
  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`

  const canonicalRequest = [
    'DELETE',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join('\n')

  const signingKey = await getSigningKey(cfg.secretAccessKey, dateStamp)
  const signature = await hmacHex(signingKey, stringToSign)
  const authorization =
    `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`

  const res = await fetch(`https://${host}${canonicalUri}`, {
    method: 'DELETE',
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
  })

  if (!res.ok) throw new HttpError(502, `R2 delete failed: ${res.status}`)
}
