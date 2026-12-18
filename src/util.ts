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
export const setMuted = (m: boolean) => { muted = m; localStorage.setItem('muted', m ? '1' : '0') }
let ctx: AudioContext | null = null
export function sfx(freq = 440, dur = 0.08, type: OscillatorType = 'sine', vol = 0.05) {
  if (muted) return
  try {
    ctx ??= new AudioContext()
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(vol, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + dur)
  } catch { /* audio not available */ }
}
