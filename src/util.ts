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

// Candy crush: a quick musical arpeggio that climbs a major scale with each chain step,
// with an extra sparkle on top for big clears (5+ candies).
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19]
export function crush(chain: number, size: number) {
  if (muted) return
  const t = ctx?.currentTime ?? 0, r = SCALE[Math.min(chain - 1, SCALE.length - 1)]
  ;[0, 4, 7].forEach((d, k) => tone(hz(r + d), 0.22, 'triangle', 0.045, t + k * 0.04))
  tone(hz(r + 24), 0.12, 'sine', 0.02, t + 0.12)
  if (size >= 5) [12, 16, 19, 24].forEach((d, k) => tone(hz(r + d), 0.18, 'sine', 0.025, t + 0.16 + k * 0.035))
}

// Level cleared / game over fanfare. Pauses the music while it plays.
let lastJingle = 0
export function jingle(won: boolean) {
  if (muted || Date.now() - lastJingle < 4000) return
  lastJingle = Date.now()
  const was = !!loop
  stopMusic()
  let t = 0
  try { t = (ctx ??= new AudioContext()).currentTime } catch { return }
  // [semitone, length in beats]: an original victory tune, or a droopy game-over tune
  const B = won ? 0.13 : 0.2
  const mel: [number, number][] = won
    ? [[0, 1], [4, 1], [7, 1], [12, 2], [7, 1], [12, 1], [16, 3], [14, 1], [12, 1], [14, 1], [16, 1], [19, 1], [24, 6]]
    : [[7, 2], [5, 1], [4, 2], [2, 1], [0, 2], [-1, 2], [-5, 3], [-12, 6]]
  const bass: [number, number][] = won
    ? [[-24, 4], [-19, 4], [-17, 4], [-24, 8]]
    : [[-17, 4], [-19, 4], [-22, 4], [-24, 6]]
  const play = (seq: [number, number][], type: OscillatorType, vol: number) => {
    let at = t + 0.05
    for (const [n, len] of seq) { tone(hz(n), len * B * 1.3, type, vol, at); at += len * B }
  }
  play(mel, won ? 'triangle' : 'square', won ? 0.06 : 0.025)
  play(bass, 'sine', 0.06)
  if (won) [0, 4, 7].forEach(d => tone(hz(24 + d), 1.2, 'sine', 0.025, t + 0.05 + 19 * B)) // final chord shimmer
  if (was) setTimeout(startMusic, 4200)
}
