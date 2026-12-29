// End-to-end encryption for one-to-one message text.
// Each browser has its own ECDH key; the private key is non-extractable and never leaves it.
const PREFIX = 'e2e1:'
const LOCKED = '🔒 Message not available on this device'
const EC = { name: 'ECDH', namedCurve: 'P-256' }
const enc = new TextEncoder()
const b64 = buf => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s) }
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))

function idb(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('soko-e2e', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('keys')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('keys', mode)
      const req = run(tx.objectStore('keys'))
      tx.oncomplete = () => { db.close(); resolve(req.result) }
      tx.onerror = () => { db.close(); reject(tx.error) }
    }
  })
}

let client = null
const devices = new Map() // userId -> promise of this browser's device

export function ensureDevice(userId) {
  if (!devices.has(userId)) {
    const p = (async () => {
      let d = await idb('readonly', s => s.get(userId))
      if (!d) {
        const pair = await crypto.subtle.generateKey(EC, false, ['deriveKey'])
        const pub = b64(await crypto.subtle.exportKey('raw', pair.publicKey))
        d = { id: crypto.randomUUID(), privateKey: pair.privateKey, pub }
        await idb('readwrite', s => s.put(d, userId))
      }
      const { error } = await client.from('user_devices')
        .upsert({ user_id: userId, device_id: d.id, public_key: d.pub }, { onConflict: 'user_id,device_id', ignoreDuplicates: true })
      if (error) throw error
      return d
    })()
    p.catch(() => devices.delete(userId))
    devices.set(userId, p)
  }
  return devices.get(userId)
}

async function wrapKeyFor(privateKey, publicB64) {
  const pub = await crypto.subtle.importKey('raw', unb64(publicB64), EC, false, [])
  return crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
async function seal(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)
  return [b64(iv), b64(ct)]
}
const unseal = (key, [iv, ct]) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct))

async function encryptText(text, from, to) {
  const me = await ensureDevice(from)
  const { data, error } = await client.from('user_devices').select('user_id, device_id, public_key').in('user_id', [from, to])
  if (error) throw error // never fall back to plain text because of an error
  // Rollout: the other person has not opened the new version yet, so send as before.
  if (!data.some(d => d.user_id === to)) return text
  const raw = crypto.getRandomValues(new Uint8Array(32))
  const msgKey = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt'])
  const keys = {}
  for (const d of data) keys[d.device_id] = await seal(await wrapKeyFor(me.privateKey, d.public_key), raw)
  return PREFIX + JSON.stringify({ s: me.pub, m: await seal(msgKey, enc.encode(text)), k: keys })
}

async function decryptText(body, userId) {
  try {
    const me = await ensureDevice(userId)
    const e = JSON.parse(body.slice(PREFIX.length))
    const raw = await unseal(await wrapKeyFor(me.privateKey, e.s), e.k[me.id])
    const msgKey = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt'])
    return new TextDecoder().decode(await unseal(msgKey, e.m))
  } catch {
    return LOCKED
  }
}

async function currentUserId() {
  const { data } = await client.auth.getSession()
  return data.session?.user?.id
}

/** Decrypts every encrypted `body` in a row, list or nested result. */
export async function decryptRows(value) {
  if (Array.isArray(value)) return Promise.all(value.map(decryptRows))
  if (!value || typeof value !== 'object') return value
  const out = {}
  for (const [k, v] of Object.entries(value)) {
    out[k] = k === 'body' && typeof v === 'string' && v.startsWith(PREFIX)
      ? await decryptText(v, await currentUserId())
      : await decryptRows(v)
  }
  return out
}

const shouldEncrypt = body => typeof body === 'string' && body && !body.startsWith(PREFIX) && !body.includes('[[status_reply:')

async function e2eFetch(input, init = {}) {
  const url = new URL(typeof input === 'string' ? input : input.url ?? input.href)
  // Edits go through an RPC, so encrypt them here too or they are stored as plain text.
  if (url.pathname.endsWith('/rest/v1/rpc/edit_message') && init.body) {
    const args = JSON.parse(init.body)
    if (shouldEncrypt(args.p_body)) {
      const { data, error } = await client.from('messages').select('from_user, to_user').eq('id', args.p_message_id).single()
      if (error) throw error
      args.p_body = await encryptText(args.p_body, data.from_user, data.to_user)
      init = { ...init, body: JSON.stringify(args) }
    }
    return fetch(input, init)
  }
  if (!url.pathname.endsWith('/rest/v1/messages')) return fetch(input, init)
  const method = (init.method || 'GET').toUpperCase()

  if ((method === 'POST' || method === 'PATCH') && init.body) {
    const payload = JSON.parse(init.body)
    const rows = Array.isArray(payload) ? payload : [payload]
    for (const row of rows) {
      if (!shouldEncrypt(row.body)) continue
      let { from_user: from, to_user: to } = row
      if (method === 'PATCH') { // edits carry no sender or receiver, so look them up
        const id = url.searchParams.get('id')?.replace('eq.', '')
        const { data, error } = await client.from('messages').select('from_user, to_user').eq('id', id).single()
        if (error) throw error
        from = data.from_user
        to = data.to_user
      }
      if (from && to) row.body = await encryptText(row.body, from, to)
    }
    init = { ...init, body: JSON.stringify(payload) }
  }

  const res = await fetch(input, init)
  if (!res.ok || !res.headers.get('content-type')?.includes('json')) return res
  const text = await res.text()
  const body = text.includes(PREFIX) ? JSON.stringify(await decryptRows(JSON.parse(text))) : text
  const headers = new Headers(res.headers)
  headers.delete('content-length')
  return new Response(body || null, { status: res.status, statusText: res.statusText, headers })
}

export const e2eOptions = { global: { fetch: e2eFetch } }

export function initE2E(supabase) {
  client = supabase
  supabase.auth.onAuthStateChange((_event, session) => {
    const id = session?.user?.id
    // Deferred: calling Supabase inside this callback can deadlock.
    if (id) setTimeout(() => ensureDevice(id).catch(err => console.error('[e2e] setup failed', err)), 0)
  })
}
