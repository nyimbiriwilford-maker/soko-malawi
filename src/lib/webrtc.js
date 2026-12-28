import { supabase } from './supabase'

const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }]

// Read by new RTCPeerConnection() at call time, so updating it here is enough
export const ICE_SERVERS = { iceServers: STUN }

async function loadTurnServers() {
  const { data, error } = await supabase.functions.invoke('smooth-service')
  if (error || !data?.iceServers) {
    console.warn('[TURN] not loaded:', error?.message)
    return
  }
  ICE_SERVERS.iceServers = [data.iceServers].flat()
  console.log('[TURN] ready')
}

supabase.auth.onAuthStateChange((_event, session) => {
  if (session) setTimeout(loadTurnServers, 0)
})

export function generateCallId(userId1, userId2) {
  return [userId1, userId2].sort().join('-') + '-' + Date.now()
}