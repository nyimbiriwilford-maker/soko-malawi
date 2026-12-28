/**
 * All call sounds. One shared audio context and one ringtone at a time.
 */
let ctx = null
let ringFile = null
let stopRingFn = null
let stopRingbackFn = null

function audioCtx() {
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

// Phones only allow sound after a touch, so unlock audio on each tap
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => { audioCtx() }, { capture: true, passive: true })
}

function tone(freq, delay, length, volume) {
  const ac = audioCtx()
  if (!ac) return null
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.connect(gain)
  gain.connect(ac.destination)
  osc.frequency.value = freq
  const start = ac.currentTime + delay
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(volume, start + 0.01)
  gain.gain.linearRampToValueAtTime(0, start + length)
  osc.start(start)
  osc.stop(start + length)
  return osc
}

/** Repeat some tones until the returned function is called. */
function repeat(tones, everyMs) {
  let playing = []
  const run = () => { playing = tones.map((t) => tone(...t)).filter(Boolean) }
  run()
  const timer = setInterval(run, everyMs)
  return () => {
    clearInterval(timer)
    playing.forEach((osc) => { try { osc.stop() } catch { /* already stopped */ } })
  }
}

/** Incoming call. Calling this again while ringing does nothing. */
export function startRingtone() {
  if (stopRingFn) return
  if (!ringFile) {
    ringFile = new Audio('/ringtone.mp3')
    ringFile.loop = true
  }
  let stopped = false
  let stopBackup = null
  const vibrate = () => { try { navigator.vibrate?.([500, 200, 500]) } catch { /* unsupported */ } }
  vibrate()
  const buzz = setInterval(vibrate, 2000)

  stopRingFn = () => {
    stopped = true
    ringFile.pause()
    stopBackup?.()
    clearInterval(buzz)
    try { navigator.vibrate?.(0) } catch { /* unsupported */ }
  }

  ringFile.currentTime = 0
  ringFile.play()?.catch(() => {
    if (!stopped) stopBackup = repeat([[520, 0, 0.16, 0.22], [520, 0.18, 0.16, 0.22]], 2000)
  })
}

function closeCallNotifications() {
  navigator.serviceWorker?.getRegistration()
    .then((reg) => reg?.getNotifications({ tag: 'incoming-call' }))
    .then((list) => list?.forEach((n) => n.close()))
    .catch(() => {})
}

export function stopRingtone() {
  if (stopRingFn) closeCallNotifications()
  stopRingFn?.()
  stopRingFn = null
}

/** What the caller hears while the other phone rings. */
export function startRingback() {
  if (stopRingbackFn) return
  stopRingbackFn = repeat([[440, 0, 1.2, 0.1], [480, 0, 1.2, 0.1]], 4000)
}

export function stopRingback() {
  stopRingbackFn?.()
  stopRingbackFn = null
}

export function playTap() {
  tone(660, 0, 0.06, 0.08)
}

export function playConnected() {
  tone(520, 0, 0.1, 0.15)
  tone(700, 0.12, 0.12, 0.15)
}

export function playEnded() {
  tone(480, 0, 0.12, 0.18)
  tone(360, 0.15, 0.12, 0.18)
  tone(300, 0.3, 0.14, 0.18)
}
