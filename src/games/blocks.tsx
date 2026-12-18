import { useEffect, useRef } from 'react'
import type { GameDef, GameProps } from '../net'
import { sfx, shuffle, who } from '../util'

const W = 10, H = 20, C = 28, SIDE = 120
const SHAPES = [[], [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], [[1, 1], [1, 1]], [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  [[0, 1, 1], [1, 1, 0], [0, 0, 0]], [[1, 1, 0], [0, 1, 1], [0, 0, 0]], [[1, 0, 0], [1, 1, 1], [0, 0, 0]], [[0, 0, 1], [1, 1, 1], [0, 0, 0]]]
const COLORS = ['', '#22d3ee', '#facc15', '#c084fc', '#4ade80', '#fb7185', '#60a5fa', '#fb923c', '#475569']
const rot = (m: number[][]) => m[0].map((_, i) => m.map(r => r[i]).reverse())
type Piece = { m: number[][]; x: number; y: number; t: number }

function makeGame(onLock: (lines: number) => void) {
  const s = {
    grid: Array(W * H).fill(0) as number[], cur: null as Piece | null, queue: [] as number[],
    hold: 0, canHold: true, score: 0, lines: 0, level: 0, dead: false, acc: 0, applied: 0, pending: 0,
  }
  const fits = (m: number[][], x: number, y: number) => m.every((row, r) => row.every((v, c) =>
    !v || (x + c >= 0 && x + c < W && y + r < H && (y + r < 0 || !s.grid[(y + r) * W + x + c]))))
  const spawn = (t?: number) => {
    while (s.queue.length < 7) s.queue.push(...shuffle([1, 2, 3, 4, 5, 6, 7]))
    t ??= s.queue.shift()!
    const m = SHAPES[t], p = { m, x: Math.floor((W - m.length) / 2), y: t === 1 ? -1 : 0, t }
    if (!fits(m, p.x, p.y)) { s.dead = true; s.cur = null; return }
    s.cur = p
  }
  const addGarbage = (n: number) => {
    const hole = Math.floor(Math.random() * W)
    for (let i = 0; i < n; i++) {
      if (s.grid.slice(0, W).some(Boolean)) s.dead = true
      s.grid.splice(0, W)
      s.grid.push(...Array.from({ length: W }, (_, c) => (c === hole ? 0 : 8)))
    }
  }
  const lock = () => {
    const p = s.cur!
    p.m.forEach((row, r) => row.forEach((v, c) => { if (v) { const y = p.y + r; if (y < 0) s.dead = true; else s.grid[y * W + p.x + c] = p.t } }))
    let n = 0
    for (let y = H - 1; y >= 0; y--) {
      if (s.grid.slice(y * W, y * W + W).every(Boolean)) { s.grid.splice(y * W, W); s.grid.unshift(...Array(W).fill(0)); n++; y++ }
    }
    s.score += [0, 100, 300, 500, 800][n] * (s.level + 1)
    s.lines += n
    s.level = Math.floor(s.lines / 10)
    if (s.pending > 0) { addGarbage(Math.min(s.pending, 10)); s.pending = 0 }
    s.cur = null
    if (!s.dead) { spawn(); s.canHold = true }
    onLock(n)
  }
  const move = (dx: number) => { const p = s.cur; if (p && fits(p.m, p.x + dx, p.y)) p.x += dx }
  const rotate = (dir: 1 | -1) => {
    const p = s.cur
    if (!p) return
    const m = dir > 0 ? rot(p.m) : rot(rot(rot(p.m)))
    for (const k of [0, -1, 1, -2, 2]) if (fits(m, p.x + k, p.y)) { p.m = m; p.x += k; sfx(500, 0.03, 'square', 0.02); return }
  }
  const soft = () => { const p = s.cur; if (!p) return; if (fits(p.m, p.x, p.y + 1)) { p.y++; s.score++ } else lock() }
  const hard = () => { const p = s.cur; if (!p) return; while (fits(p.m, p.x, p.y + 1)) { p.y++; s.score += 2 } lock() }
  const holdPiece = () => {
    if (!s.canHold || !s.cur) return
    const t = s.cur.t
    spawn(s.hold || undefined)
    s.hold = t; s.canHold = false
  }
  const ghostY = () => { const p = s.cur!; let y = p.y; while (fits(p.m, p.x, y + 1)) y++; return y }
  const tick = (dt: number) => {
    if (s.dead || !s.cur) return
    s.acc += dt
    const iv = Math.max(70, 800 - s.level * 70)
    while (s.acc >= iv && s.cur) {
      s.acc -= iv
      if (fits(s.cur.m, s.cur.x, s.cur.y + 1)) s.cur.y++
      else lock()
    }
  }
  spawn()
  return { s, move, rotate, soft, hard, holdPiece, ghostY, tick }
}

function cell(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, alpha = 1) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.beginPath(); ctx.roundRect(x + 1, y + 1, size - 2, size - 2, size / 6); ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,.28)'
  ctx.fillRect(x + 3, y + 3, size - 6, Math.max(2, size / 8))
  ctx.globalAlpha = 1
}
function mini(ctx: CanvasRenderingContext2D, t: number, x: number, y: number, size: number) {
  if (!t) return
  SHAPES[t].forEach((row, r) => row.forEach((v, c) => { if (v) cell(ctx, x + c * size, y + r * size, size, COLORS[t]) }))
}

function draw(ctx: CanvasRenderingContext2D, g: ReturnType<typeof makeGame>) {
  const s = g.s
  ctx.clearRect(0, 0, W * C + SIDE, H * C)
  ctx.fillStyle = 'rgba(2,6,23,.55)'
  ctx.fillRect(0, 0, W * C, H * C)
  ctx.strokeStyle = 'rgba(148,163,184,.07)'
  for (let x = 1; x < W; x++) { ctx.beginPath(); ctx.moveTo(x * C, 0); ctx.lineTo(x * C, H * C); ctx.stroke() }
  for (let y = 1; y < H; y++) { ctx.beginPath(); ctx.moveTo(0, y * C); ctx.lineTo(W * C, y * C); ctx.stroke() }
  s.grid.forEach((v, i) => { if (v) cell(ctx, (i % W) * C, Math.floor(i / W) * C, C, COLORS[v]) })
  const p = s.cur
  if (p) {
    const gy = g.ghostY()
    p.m.forEach((row, r) => row.forEach((v, c) => { if (v && gy + r >= 0) cell(ctx, (p.x + c) * C, (gy + r) * C, C, COLORS[p.t], 0.18) }))
    p.m.forEach((row, r) => row.forEach((v, c) => { if (v && p.y + r >= 0) cell(ctx, (p.x + c) * C, (p.y + r) * C, C, COLORS[p.t]) }))
  }
  if (s.pending) { ctx.fillStyle = '#f43f5e'; ctx.fillRect(0, H * C - Math.min(H, s.pending) * C, 4, Math.min(H, s.pending) * C) }

  const sx = W * C + 16
  ctx.fillStyle = '#94a3b8'; ctx.font = '600 12px Outfit, sans-serif'
  ctx.fillText('HOLD', sx, 18); mini(ctx, s.hold, sx, 28, 18)
  ctx.fillText('NEXT', sx, 112)
  s.queue.slice(0, 3).forEach((t, i) => mini(ctx, t, sx, 122 + i * 62, 18))
  const stat = (label: string, v: number, y: number) => {
    ctx.fillStyle = '#94a3b8'; ctx.font = '600 12px Outfit, sans-serif'; ctx.fillText(label, sx, y)
    ctx.fillStyle = '#f8fafc'; ctx.font = '700 22px Outfit, sans-serif'; ctx.fillText(String(v), sx, y + 24)
  }
  stat('SCORE', s.score, 340); stat('LINES', s.lines, 400); stat('LEVEL', s.level + 1, 460)
  if (s.dead) {
    ctx.fillStyle = 'rgba(2,6,23,.75)'; ctx.fillRect(0, 0, W * C, H * C)
    ctx.fillStyle = '#f8fafc'; ctx.font = '800 26px Outfit, sans-serif'; ctx.textAlign = 'center'
    ctx.fillText('Topped out!', (W * C) / 2, (H * C) / 2)
    ctx.font = '500 14px Outfit, sans-serif'; ctx.fillStyle = '#94a3b8'
    ctx.fillText('Watching the others…', (W * C) / 2, (H * C) / 2 + 26)
    ctx.textAlign = 'start'
  }
}

function Mini({ name, color, p }: { name: string; color: string; p: any }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!, s = 11
    ctx.clearRect(0, 0, W * s, H * s)
    ctx.fillStyle = 'rgba(2,6,23,.55)'; ctx.fillRect(0, 0, W * s, H * s)
    for (let i = 0; i < (p?.cells?.length ?? 0); i++) { const v = +p.cells[i]; if (v) cell(ctx, (i % W) * s, Math.floor(i / W) * s, s, COLORS[v]) }
  }, [p?.cells])
  return (
    <div className={`mini ${p?.dead ? 'dead' : ''}`}>
      <canvas ref={ref} width={W * 11} height={H * 11} />
      <div><span className="dot" style={{ background: color }} /> {name}</div>
      <small className="muted">{p?.score ?? 0} pts · {p?.lines ?? 0} lines{p?.dead ? ' · out' : ''}</small>
    </div>
  )
}

function Blocks({ room, me, gs, send }: GameProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const game = useRef<ReturnType<typeof makeGame> | null>(null)
  const live = useRef({ gs, send })
  live.current = { gs, send }
  const playing = gs.ids.includes(me)
  const garb = gs.p[me]?.garb ?? 0

  useEffect(() => {
    const g = game.current
    if (g) { g.s.pending += garb - g.s.applied; g.s.applied = garb }
  }, [garb])

  useEffect(() => {
    if (!playing) return
    const report = () => {
      const s = g.s
      live.current.send({ type: 'board', cells: s.grid.join(''), score: s.score, lines: s.lines, dead: s.dead })
    }
    const g = makeGame(n => {
      if (n) {
        sfx(300 + n * 150, 0.15, 'triangle')
        const atk = [0, 0, 1, 2, 4][n]
        if (atk) live.current.send({ type: 'attack', n: atk })
      } else sfx(160, 0.04, 'square', 0.02)
      report()
    })
    game.current = g
    const ctx = ref.current!.getContext('2d')!
    let raf = 0, last = performance.now(), wasDead = false
    const frame = (t: number) => {
      if (!live.current.gs.over) g.tick(t - last)
      last = t
      if (g.s.dead && !wasDead) { wasDead = true; report(); sfx(110, 0.5, 'sawtooth') }
      draw(ctx, g)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const keys: Record<string, () => void> = {
      ArrowLeft: () => g.move(-1), ArrowRight: () => g.move(1), ArrowDown: g.soft, ArrowUp: () => g.rotate(1),
      x: () => g.rotate(1), z: () => g.rotate(-1), ' ': g.hard, c: g.holdPiece, Shift: g.holdPiece,
    }
    const onKey = (e: KeyboardEvent) => {
      const f = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key]
      if (!f) return
      e.preventDefault()
      if (!live.current.gs.over && !g.s.dead) f()
    }
    addEventListener('keydown', onKey)
    return () => { cancelAnimationFrame(raf); removeEventListener('keydown', onKey) }
  }, [playing])

  const tap = (f: (g: ReturnType<typeof makeGame>) => void) => (e: React.PointerEvent) => {
    e.preventDefault()
    const g = game.current
    if (g && !g.s.dead && !gs.over) f(g)
  }
  const others = gs.ids.filter((id: string) => id !== me)

  return (
    <div className="blocks">
      {playing && (
        <div className="bd-main">
          <canvas ref={ref} width={W * C + SIDE} height={H * C} className="bd-canvas" />
          <div className="touch">
            <button onPointerDown={tap(g => g.move(-1))}>◀</button>
            <button onPointerDown={tap(g => g.rotate(1))}>⟳</button>
            <button onPointerDown={tap(g => g.move(1))}>▶</button>
            <button onPointerDown={tap(g => g.soft())}>▼</button>
            <button onPointerDown={tap(g => g.hard())}>⤓</button>
            <button onPointerDown={tap(g => g.holdPiece())}>Hold</button>
          </div>
          <p className="muted small center">← → move · ↑/X rotate · Z rotate back · ↓ soft drop · Space hard drop · C hold</p>
        </div>
      )}
      {others.length > 0 && (
        <div className="minis">
          {others.map((id: string) => <Mini key={id} name={who(room, id).name} color={who(room, id).color} p={gs.p[id]} />)}
        </div>
      )}
      {playing && others.length > 0 && <p className="muted small">Clear 2+ lines at once to send junk rows to a rival. The last one standing wins.</p>}
    </div>
  )
}

function check(gs: any) {
  const alive = gs.ids.filter((id: string) => !gs.p[id].dead)
  const multi = gs.ids.length > 1
  if (multi ? alive.length > 1 : alive.length > 0) return
  const pts = Object.fromEntries(gs.ids.map((id: string) => [id, gs.p[id].lines]))
  const best = [...gs.ids].sort((a: string, b: string) => gs.p[b].score - gs.p[a].score)[0]
  gs.over = true
  gs.result = { winner: multi ? alive[0] ?? best : undefined, pts }
}

export const blocks: GameDef = {
  id: 'blocks', name: 'Block Drop', emoji: '🧱', hue: 190, min: 1, max: 10,
  blurb: 'Stack falling blocks, clear lines and bury your rivals in junk rows.',
  init: ps => ({
    ids: ps.map(p => p.id), over: false,
    p: Object.fromEntries(ps.map(p => [p.id, { cells: '', score: 0, lines: 0, dead: false, garb: 0 }])),
  }),
  act(gs, pid, a) {
    const p = gs.p[pid]
    if (!p || p.dead) return
    if (a.type === 'board') {
      p.cells = String(a.cells ?? '').slice(0, W * H)
      p.score = +a.score || 0
      p.lines = +a.lines || 0
      if (a.dead) p.dead = true
      check(gs)
    } else if (a.type === 'attack') {
      const opp = gs.ids.filter((id: string) => id !== pid && !gs.p[id].dead)
      if (opp.length) gs.p[opp[Math.floor(Math.random() * opp.length)]].garb += Math.min(4, Math.max(0, a.n | 0))
    }
  },
  leave(gs, pid) {
    gs.ids = gs.ids.filter((id: string) => id !== pid)
    delete gs.p[pid]
    check(gs)
  },
  Comp: Blocks,
}
