// Browser features that must fail silently where unsupported
// (vibration on iPhone, wake lock in older browsers, audio before a user gesture).

let vibrationEnabled = true
let soundEnabled = true

export function configureFeedback(opts: { vibration: boolean; sound: boolean }) {
  vibrationEnabled = opts.vibration
  soundEnabled = opts.sound
}

export function vibrate(pattern: number | number[] = 12) {
  if (!vibrationEnabled) return
  try {
    navigator.vibrate?.(pattern)
  } catch {
    /* unsupported */
  }
}

let audioCtx: AudioContext | null = null

/** Call from a user gesture (e.g. tapping Done) so the beep is allowed to play later. */
export function primeAudio() {
  if (!soundEnabled) return
  try {
    audioCtx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    if (audioCtx.state === 'suspended') void audioCtx.resume()
  } catch {
    /* unsupported */
  }
}

export function beep(times = 3) {
  if (!soundEnabled) return
  try {
    primeAudio()
    if (!audioCtx) return
    const ctx = audioCtx
    for (let i = 0; i < times; i++) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = i === times - 1 ? 1320 : 880
      const t = ctx.currentTime + i * 0.22
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.2)
    }
  } catch {
    /* unsupported */
  }
}

let wakeLock: WakeLockSentinel | null = null

export async function requestWakeLock() {
  try {
    if (!('wakeLock' in navigator)) return
    wakeLock = await navigator.wakeLock.request('screen')
  } catch {
    wakeLock = null
  }
}

export async function releaseWakeLock() {
  try {
    await wakeLock?.release()
  } catch {
    /* ignore */
  }
  wakeLock = null
}

/** Re-acquire the lock when the tab becomes visible again (locks drop on hide). */
export function keepWakeLockAlive() {
  const onVisible = () => {
    if (document.visibilityState === 'visible' && wakeLock === null) void requestWakeLock()
  }
  document.addEventListener('visibilitychange', onVisible)
  return () => document.removeEventListener('visibilitychange', onVisible)
}

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export function newId(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  }
}
