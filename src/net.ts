import Peer, { type DataConnection } from 'peerjs'
import type { FC } from 'react'
import { GAMES } from './games'

export type Player = { id: string; name: string; color: string }
export type Score = { name: string; wins: number; pts: number }
export type Room = {
  code: string; host: string; players: Player[]; max: number
  game: string; playing: boolean; round: number; gs: any
  opts: Record<string, any> // per-game settings the host picks in the lobby (e.g. difficulty)
  board: Record<string, Score> // room leaderboard: lives in host memory only, gone when the host leaves
}
export type Action = { type: string; [k: string]: any }
export type GameProps = { room: Room; me: string; gs: any; send: (a: Action) => void }
export type GameDef = {
  id: string; name: string; emoji: string; blurb: string; min: number; max: number; hue: number
  init(ps: Player[], opts?: Record<string, any>): any // gs must carry ids[], over, result {winner?, pts}
  act(gs: any, pid: string, a: Action): void      // runs on host only; throw Error to reject a move
  leave(gs: any, pid: string): void
  view?(gs: any, pid: string): any                // hide secret info (hands, racks) per player
  Options?: FC<{ opts: Record<string, any>; set?: (k: string, v: any) => void }> // lobby settings; set only for the host
  Comp: FC<GameProps>
}
export type Handlers = { onRoom(r: Room): void; onError(msg: string): void; onClose(msg: string): void }
export type Session = { me: string; host: boolean; send(a: Action): void; leave(): void }

const PREFIX = 'arcade-night-room-'
export const COLORS = ['#f43f5e', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#14b8a6']
const STALE = 90_000 // ponytail: long because hidden tabs throttle timers; connection 'close' events catch most drops sooner
const byId = (id: string) => GAMES.find(g => g.id === id)!
const cleanName = (s: unknown) => String(s ?? '').trim().slice(0, 16) || 'Player'

export function createRoom(name: string, h: Handlers): Promise<Session> {
  return new Promise((resolve, reject) => {
    const code = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join('')
    const peer = new Peer(PREFIX + code)
    let opened = false
    peer.on('error', (e: any) => {
      if (opened) return
      peer.destroy()
      if (e.type === 'unavailable-id') createRoom(name, h).then(resolve, reject)
      else reject(new Error(`Couldn't reach the room server (${e.type})`))
    })
    peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect() })
    peer.on('open', me => {
      opened = true
      const room: Room = {
        code, host: me, players: [{ id: me, name: cleanName(name), color: COLORS[0] }],
        max: 6, game: GAMES[0].id, playing: false, round: 0, gs: null, board: {}, opts: {},
      }
      const conns = new Map<string, DataConnection>(), seen = new Map<string, number>()
      const view = (pid: string): Room => {
        const def = byId(room.game)
        return { ...room, gs: room.gs && def.view ? def.view(room.gs, pid) : room.gs }
      }
      let queued = false
      const flush = () => {
        queued = false
        h.onRoom(structuredClone(view(me)))
        for (const [pid, c] of conns) if (c.open) c.send({ t: 'room', room: view(pid) })
      }
      const push = () => { if (!queued) { queued = true; setTimeout(flush, 30) } }

      const score = () => {
        const r = room.gs.result ?? {}
        for (const p of room.players) {
          if (!room.gs.ids.includes(p.id)) continue
          const s = (room.board[p.id] ??= { name: p.name, wins: 0, pts: 0 })
          s.pts += Math.max(0, Math.round(r.pts?.[p.id] ?? 0))
          if (r.winner === p.id) s.wins++
        }
      }

      const handle = (pid: string, a: Action) => {
        try {
          if (!a || typeof a.type !== 'string') return
          if (a.type.startsWith('room:')) {
            if (pid !== me) return
            if (a.type === 'room:max') room.max = Math.min(10, Math.max(2, a.n | 0))
            if (a.type === 'room:pick' && !room.playing && GAMES.some(g => g.id === a.game)) room.game = a.game
            if (a.type === 'room:opt' && !room.playing && typeof a.key === 'string' && ['string', 'number', 'boolean'].includes(typeof a.value)) room.opts = { ...room.opts, [a.key]: a.value }
            if (a.type === 'room:start') {
              const g = byId(room.game)
              if (room.players.length < g.min) throw new Error(`${g.name} needs at least ${g.min} players`)
              room.gs = g.init(room.players.slice(0, g.max), room.opts)
              room.playing = true
              room.round++
            }
            if (a.type === 'room:lobby') { room.playing = false; room.gs = null }
            if (a.type === 'room:reset') room.board = {}
          } else if (room.playing && room.gs && !room.gs.over && room.gs.ids.includes(pid)) {
            byId(room.game).act(room.gs, pid, a)
            if (room.gs.over) score()
          }
        } catch (e: any) {
          if (pid === me) h.onError(e.message)
          else conns.get(pid)?.send({ t: 'err', msg: e.message })
        }
        push()
      }

      const drop = (pid: string) => {
        const c = conns.get(pid)
        if (!c) return
        conns.delete(pid); seen.delete(pid); c.close()
        room.players = room.players.filter(p => p.id !== pid)
        if (room.playing && room.gs && !room.gs.over && room.gs.ids.includes(pid)) {
          byId(room.game).leave(room.gs, pid)
          if (room.gs.over) score()
        }
        push()
      }

      peer.on('connection', c => {
        c.on('data', (m: any) => {
          seen.set(c.peer, Date.now())
          if (m?.t === 'hello' && !conns.has(c.peer)) {
            if (room.players.length >= room.max) { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); return }
            const used = room.players.map(p => p.color)
            room.players.push({ id: c.peer, name: cleanName(m.name), color: COLORS.find(x => !used.includes(x)) ?? COLORS[0] })
            conns.set(c.peer, c)
            push()
          } else if (m?.t === 'act' && conns.has(c.peer)) handle(c.peer, m.a)
        })
        c.on('close', () => drop(c.peer))
        c.on('error', () => drop(c.peer))
      })

      const iv = setInterval(() => {
        const now = Date.now()
        for (const [pid, c] of conns) {
          if (now - (seen.get(pid) ?? now) > STALE) drop(pid)
          else if (c.open) c.send({ t: 'ping' })
        }
      }, 3000)

      resolve({ me, host: true, send: a => handle(me, a), leave: () => { clearInterval(iv); peer.destroy() } })
      push()
    })
  })
}

export function joinRoom(code: string, name: string, h: Handlers): Promise<Session> {
  return new Promise((resolve, reject) => {
    const peer = new Peer()
    let joined = false, ended = false, last = Date.now(), iv = 0
    const end = (msg: string) => {
      if (ended) return
      ended = true
      clearInterval(iv); clearTimeout(timeout); peer.destroy()
      if (joined) h.onClose(msg); else reject(new Error(msg))
    }
    const timeout = setTimeout(() => end('Timed out. Check the code and try again.'), 15000)
    peer.on('error', (e: any) => {
      if (!joined) end(e.type === 'peer-unavailable' ? 'Room not found. Check the code.' : `Connection problem (${e.type})`)
    })
    peer.on('open', () => {
      const c = peer.connect(PREFIX + code.trim().toUpperCase(), { reliable: true, serialization: 'json' })
      c.on('open', () => c.send({ t: 'hello', name }))
      c.on('data', (m: any) => {
        last = Date.now()
        if (m.t === 'room') {
          if (!joined) {
            joined = true
            clearTimeout(timeout)
            resolve({
              me: peer.id, host: false,
              send: a => { if (c.open) c.send({ t: 'act', a }) },
              leave: () => { ended = true; clearInterval(iv); peer.destroy() },
            })
          }
          h.onRoom(m.room)
        } else if (m.t === 'ping') c.send({ t: 'pong' })
        else if (m.t === 'err') h.onError(m.msg)
        else if (m.t === 'full') end('That room is full.')
      })
      c.on('close', () => end('The host left, so the room is closed.'))
      iv = window.setInterval(() => { if (Date.now() - last > STALE) end('Lost connection to the host.') }, 5000)
    })
  })
}
