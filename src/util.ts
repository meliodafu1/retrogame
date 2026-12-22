import type { Room } from './net'

export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(a: T[], r = Math.random): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const who = (room: Room, id: string) =>
  room.players.find(p => p.id === id) ?? { id, name: 'Left', color: '#64748b' }

// Remove a player from a turn-based game; ends it if fewer than 2 remain.
export function dropTurn(gs: any, pid: string) {
  const i = gs.ids.indexOf(pid)
  if (i < 0) return
  gs.ids.splice(i, 1)
  if (i < gs.turn) gs.turn--
  if (gs.turn >= gs.ids.length) gs.turn = 0
  if (gs.ids.length < 2) { gs.over = true; gs.result = { winner: gs.ids[0], pts: {} } }
}

let muted = localStorage.getItem('muted') === '1'
export const isMuted = () => muted
export const setMuted = (m: boolean) => { muted = m; localStorage.setItem('muted', m ? '1' : '0'); m ? stopMusic() : startMusic() }
let ctx: AudioContext | null = null
function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0) {
  try {
    ctx ??= new AudioContext()
    const t = Math.max(at, ctx.currentTime), o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + dur)
  } catch { /* audio not available */ }
}
export function sfx(freq = 440, dur = 0.08, type: OscillatorType = 'sine', vol = 0.05) {
  if (!muted) tone(freq, dur, type, vol)
}
const hz = (semi: number) => 523.25 * 2 ** (semi / 12) // semitones from C5

// Original looping tune, synthesized live (no audio files). 8 bars of eighth notes, '_' = rest.
const _ = null
const MEL = [
  7, _, 4, 7, 9, 7, 4, _, /**/ 5, _, 9, 12, 9, _, 5, _, /**/ 7, 11, 14, 11, 7, _, 2, _, /**/ 4, 7, 12, _, 11, 12, _, _,
  9, _, 12, 9, 7, _, 4, _, /**/ 5, 9, 12, 14, 12, _, 9, _, /**/ 7, _, 11, 14, 17, 14, 11, 7, /**/ 12, _, 7, _, 0, _, _, _,
]
const ROOTS = [-24, -19, -17, -24, -15, -19, -17, -24] // C F G C Am F G C
const STEP = 0.17
let loop: ReturnType<typeof setInterval> | undefined
export function startMusic() {
  if (muted || loop) return
  try { ctx ??= new AudioContext(); ctx.resume() } catch { return }
  let step = 0, next = ctx.currentTime + 0.05
  loop = setInterval(() => {
    const now = ctx!.currentTime
    if (next < now) next = now + 0.05 // tab was asleep: resync instead of bursting
    for (; next < now + 0.3; next += STEP, step++) {
      const i = step % MEL.length, m = MEL[i]
      if (m !== null) tone(hz(m), STEP * 1.6, 'triangle', 0.022, next)
      if (i % 2 === 0) tone(hz(ROOTS[i >> 3] + (i % 4 ? 7 : 0)), STEP * 1.8, 'sine', 0.05, next)
    }
  }, 100)
}
export function stopMusic() { clearInterval(loop); loop = undefined }

// Level cleared / game over fanfare. Pauses the music while it plays.
let lastJingle = 0
export function jingle(won: boolean) {
  if (muted || Date.now() - lastJingle < 2500) return
  lastJingle = Date.now()
  const was = !!loop
  stopMusic()
  let t = 0
  try { t = (ctx ??= new AudioContext()).currentTime } catch { return }
  const notes = won ? [0, 4, 7, 12, 7, 12, 16, 19, 24] : [7, 6, 5, 4, 0]
  const len = won ? 0.09 : 0.22
  notes.forEach((n, k) => {
    const last = k === notes.length - 1
    tone(hz(n), last ? 1.2 : len * 1.5, won ? 'triangle' : 'square', won ? 0.06 : 0.025, t + 0.05 + k * len)
    if (won && last) [4, 7].forEach(d => tone(hz(n - 12 + d), 1.2, 'sine', 0.04, t + 0.05 + k * len))
  })
  if (was) setTimeout(startMusic, 2800)
}
