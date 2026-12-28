import { supabase } from './supabase'

const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }]
const TURN_CACHE_MS = 12 * 60 * 60 * 1000
// Without the relay servers many mobile networks cannot connect, so allow a slow link time
const ICE_SERVERS_WAIT_MS = 6000

// Read by new RTCPeerConnection() at call time, so updating it here is enough
export const ICE_SERVERS = { iceServers: STUN }

let turnCacheExpiresAt = 0
let pendingTurnRequest = null
let cacheGeneration = 0

function filterIceServers(servers) {
  return (Array.isArray(servers) ? servers.flat(Infinity) : [servers])
    .filter((server) => server && typeof server === 'object')
    .flatMap((server) => {
      const urls = Array.isArray(server.urls) ? server.urls : [server.urls]
      const safeUrls = urls.filter((url) => typeof url === 'string' && !url.includes(':53'))
      if (!safeUrls.length) return []
      return [{ ...server, urls: Array.isArray(server.urls) ? safeUrls : safeUrls[0] }]
    })
}

function requestTurnServers() {
  if (Date.now() < turnCacheExpiresAt) return Promise.resolve()
  if (pendingTurnRequest) return pendingTurnRequest

  const generation = cacheGeneration
  const request = Promise.resolve().then(async () => {
    try {
      const { data, error } = await supabase.functions.invoke('smooth-service')
      if (error) throw error
      if (generation !== cacheGeneration) return

      const turnServers = filterIceServers(data?.iceServers)
      if (turnServers.length) {
        ICE_SERVERS.iceServers = [...STUN, ...turnServers]
        console.log('[TURN] ready')
      } else {
        ICE_SERVERS.iceServers = STUN
        console.warn('[TURN] no usable servers returned')
      }
      turnCacheExpiresAt = Date.now() + TURN_CACHE_MS
    } catch (error) {
      console.warn('[TURN] not loaded:', error?.message || error)
    } finally {
      if (pendingTurnRequest === request) pendingTurnRequest = null
    }
  })

  pendingTurnRequest = request
  return request
}

// Sized for a phone screen, to save the caller's data bundle and relay allowance
export const VIDEO_CONSTRAINTS = {
  width: { ideal: 640 },
  height: { ideal: 360 },
  frameRate: { ideal: 24, max: 24 },
}
const VIDEO_MAX_BITRATE = 500_000

async function capVideoSenders(pc) {
  for (const sender of pc.getSenders()) {
    if (sender.track && sender.track.kind !== 'video') continue
    const params = sender.getParameters()
    if (!params.encodings?.length || params.encodings[0].maxBitrate === VIDEO_MAX_BITRATE) continue
    params.encodings[0].maxBitrate = VIDEO_MAX_BITRATE
    try {
      await sender.setParameters(params)
    } catch (error) {
      console.warn('[video] could not limit bitrate:', error?.message || error)
    }
  }
}

/** Keep outgoing video within the limit, including after a switch from voice. */
export function limitVideo(pc) {
  pc.addEventListener('icecandidate', (e) => { if (e.candidate) console.log('[call] candidate', e.candidate.type) })
  pc.addEventListener('iceconnectionstatechange', () => console.log('[call] ice', pc.iceConnectionState))
  pc.addEventListener('signalingstatechange', () => console.log('[call] signaling', pc.signalingState))
  const apply = () => { if (pc.signalingState === 'stable') void capVideoSenders(pc) }
  pc.addEventListener('signalingstatechange', apply)
  pc.addEventListener('connectionstatechange', apply)
}

export async function ensureIceServers() {
  if (Date.now() >= turnCacheExpiresAt) {
    const request = requestTurnServers()
    let timeoutId
    await Promise.race([
      request,
      new Promise((resolve) => {
        timeoutId = setTimeout(resolve, ICE_SERVERS_WAIT_MS)
      }),
    ])
    clearTimeout(timeoutId)
  }
  return ICE_SERVERS
}

supabase.auth.onAuthStateChange((_event, session) => {
  if (_event === 'SIGNED_OUT') {
    cacheGeneration += 1
    turnCacheExpiresAt = 0
    pendingTurnRequest = null
    ICE_SERVERS.iceServers = STUN
  } else if (session) {
    setTimeout(() => { void requestTurnServers() }, 0)
  }
})

export function generateCallId(userId1, userId2) {
  return [userId1, userId2].sort().join('-') + '-' + Date.now()
}
/**
 * Turn outgoing video on (track) or off (null). Reuses the video channel once it
 * has sent, so repeated switching does not keep adding new ones.
 */
export async function setOutgoingVideo(pc, track, stream) {
  const used = pc.getTransceivers().find(
    (t) => t.receiver.track.kind === 'video' && t.direction.startsWith('send'),
  )
  if (used) await used.sender.replaceTrack(track)
  else if (track) pc.addTrack(track, stream)
}
