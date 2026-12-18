import { useEffect, useRef } from 'react'
import type { GameDef, GameProps } from '../net'
import { rng, sfx, who } from '../util'

const COLS = 11, R = 18, D = R * 2, RH = R * Math.sqrt(3), W = COLS * D + R, H = 640
const DEAD_Y = H - 110, ROWS = Math.ceil(DEAD_Y / RH) + 1
const PAL = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7']
const GUN = { x: W / 2, y: H - 50 }, SPEED = 1000, TIME = 180

function makeGame(seed: number, onChange: () => void) {
  const r = rng(seed)
  const s = {
    grid: [] as number[][], odd: false, cur: 0, next: 0, score: 0, misses: 0, done: false,
    shot: null as null | { x: number; y: number; vx: number; vy: number; c: number },
    fx: [] as { x: number; y: number; vx: number; vy: number; c: number; life: number }[],
    aim: -Math.PI / 2, t0: performance.now(),
  }
  const sh = (i: number) => (i + (s.odd ? 1 : 0)) % 2 === 1
  const pos = (i: number, c: number) => [c * D + R + (sh(i) ? R : 0), i * RH + R]
  const rowOf = () => Array.from({ length: COLS }, () => Math.floor(r() * PAL.length))
  for (let i = 0; i < ROWS; i++) s.grid.push(i < 6 ? rowOf() : Array(COLS).fill(-1))
  const nb = (i: number, c: number) =>
    (sh(i) ? [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]] : [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]])
      .map(([a, b]) => [i + a, c + b]).filter(([a, b]) => a >= 0 && a < ROWS && b >= 0 && b < COLS)
  const pick = () => {
    const have = [...new Set(s.grid.flat().filter(v => v >= 0))]
    const pool = have.length ? have : PAL.map((_, i) => i)
    return pool[Math.floor(r() * pool.length)]
  }
  s.cur = pick(); s.next = pick()
  const addRow = () => { s.grid.unshift(rowOf()); s.grid.pop(); s.odd = !s.odd }
  const burst = (i: number, c: number, fall: boolean) => {
    const [x, y] = pos(i, c)
    s.fx.push({ x, y, vx: (Math.random() - 0.5) * 240, vy: fall ? -60 : -200 - Math.random() * 120, c: s.grid[i][c], life: 1 })
  }

  const snap = (x: number, y: number, col: number) => {
    let best: number[] | null = null, bd = Infinity
    for (let i = 0; i < ROWS; i++) for (let c = 0; c < COLS; c++) {
      if (s.grid[i][c] >= 0) continue
      if (i > 0 && !nb(i, c).some(([a, b]) => s.grid[a][b] >= 0)) continue
      const [px, py] = pos(i, c), d = (px - x) ** 2 + (py - y) ** 2
      if (d < bd) { bd = d; best = [i, c] }
    }
    if (!best) return
    const [bi, bc] = best
    s.grid[bi][bc] = col
    const seen = new Set([bi + ',' + bc]), group = [[bi, bc]]
    for (let k = 0; k < group.length; k++) for (const [a, b] of nb(group[k][0], group[k][1])) {
      const key = a + ',' + b
      if (!seen.has(key) && s.grid[a][b] === col) { seen.add(key); group.push([a, b]) }
    }
    if (group.length >= 3) {
      for (const [a, b] of group) { burst(a, b, false); s.grid[a][b] = -1 }
      s.score += group.length * 10
      const keep = new Set<string>(), q: number[][] = []
      for (let c = 0; c < COLS; c++) if (s.grid[0][c] >= 0) { keep.add('0,' + c); q.push([0, c]) }
      for (let k = 0; k < q.length; k++) for (const [a, b] of nb(q[k][0], q[k][1])) {
        const key = a + ',' + b
        if (!keep.has(key) && s.grid[a][b] >= 0) { keep.add(key); q.push([a, b]) }
      }
      let dropped = 0
      for (let i = 0; i < ROWS; i++) for (let c = 0; c < COLS; c++)
        if (s.grid[i][c] >= 0 && !keep.has(i + ',' + c)) { burst(i, c, true); s.grid[i][c] = -1; dropped++ }
      s.score += dropped * 20
      sfx(600 + group.length * 40, 0.12, 'triangle')
      if (s.grid.every(row => row.every(v => v < 0))) { s.score += 500; for (let k = 0; k < 5; k++) addRow() }
    } else {
      sfx(220, 0.05)
      if (++s.misses >= 5) { s.misses = 0; addRow() }
    }
    if (s.grid.some((row, i) => row.some(v => v >= 0) && i * RH + D > DEAD_Y)) { s.done = true; sfx(110, 0.5, 'sawtooth') }
    s.cur = s.next; s.next = pick()
    onChange()
  }

  const shoot = () => {
    if (s.shot || s.done) return
    s.shot = { x: GUN.x, y: GUN.y, vx: Math.cos(s.aim) * SPEED, vy: Math.sin(s.aim) * SPEED, c: s.cur }
    sfx(440, 0.04, 'square', 0.02)
  }
  const update = (dt: number) => {
    if (!s.done && performance.now() - s.t0 > TIME * 1000) { s.done = true; s.shot = null; onChange() }
    const b = s.shot
    if (b) {
      const steps = Math.ceil((SPEED * dt) / 4)
      for (let k = 0; k < steps; k++) {
        b.x += (b.vx * dt) / steps; b.y += (b.vy * dt) / steps
        if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx) }
        if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx) }
        let hit = b.y <= R
        if (!hit) outer: for (let i = 0; i < ROWS; i++) for (let c = 0; c < COLS; c++) {
          if (s.grid[i][c] < 0) continue
          const [px, py] = pos(i, c)
          if ((px - b.x) ** 2 + (py - b.y) ** 2 < (D - 6) ** 2) { hit = true; break outer }
        }
        if (hit) { s.shot = null; snap(b.x, b.y, b.c); break }
      }
    }
    for (const f of s.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 1400 * dt; f.life -= dt }
    s.fx = s.fx.filter(f => f.life > 0 && f.y < H + R)
  }
  return { s, pos, shoot, update }
}

function ball(ctx: CanvasRenderingContext2D, x: number, y: number, c: number, rad = R - 1, alpha = 1) {
  const g = ctx.createRadialGradient(x - rad / 3, y - rad / 3, rad / 6, x, y, rad)
  g.addColorStop(0, '#ffffffcc'); g.addColorStop(0.25, PAL[c]); g.addColorStop(1, PAL[c] + 'aa')
  ctx.globalAlpha = alpha
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill()
  ctx.globalAlpha = 1
}

function draw(ctx: CanvasRenderingContext2D, g: ReturnType<typeof makeGame>) {
  const s = g.s
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(2,6,23,.55)'; ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(244,63,94,.4)'; ctx.setLineDash([6, 6])
  ctx.beginPath(); ctx.moveTo(0, DEAD_Y); ctx.lineTo(W, DEAD_Y); ctx.stroke(); ctx.setLineDash([])
  s.grid.forEach((row, i) => row.forEach((v, c) => { if (v >= 0) { const [x, y] = g.pos(i, c); ball(ctx, x, y, v) } }))
  if (!s.done) {
    let x = GUN.x, y = GUN.y, vx = Math.cos(s.aim), vy = Math.sin(s.aim)
    ctx.fillStyle = 'rgba(255,255,255,.55)'
    for (let k = 0; k < 40; k++) {
      x += vx * 14; y += vy * 14
      if (x < R) { x = 2 * R - x; vx = -vx }
      if (x > W - R) { x = 2 * (W - R) - x; vx = -vx }
      if (y < R) break
      ctx.beginPath(); ctx.arc(x, y, 2.5 * (1 - k / 45), 0, Math.PI * 2); ctx.fill()
    }
  }
  if (s.shot) ball(ctx, s.shot.x, s.shot.y, s.shot.c)
  for (const f of s.fx) ball(ctx, f.x, f.y, f.c, R - 2, Math.max(0, f.life))
  ctx.fillStyle = 'rgba(255,255,255,.08)'
  ctx.beginPath(); ctx.arc(GUN.x, GUN.y, R + 8, 0, Math.PI * 2); ctx.fill()
  if (!s.shot && !s.done) ball(ctx, GUN.x, GUN.y, s.cur)
  ball(ctx, GUN.x - 70, GUN.y + 10, s.next, R - 6)
  ctx.fillStyle = '#94a3b8'; ctx.font = '600 11px Outfit, sans-serif'; ctx.textAlign = 'center'
  ctx.fillText('NEXT', GUN.x - 70, GUN.y - 14)
  const left = Math.max(0, TIME - (performance.now() - s.t0) / 1000)
  ctx.textAlign = 'left'; ctx.fillStyle = '#f8fafc'; ctx.font = '700 22px Outfit, sans-serif'
  ctx.fillText(String(s.score), 14, H - 18)
  ctx.textAlign = 'right'; ctx.fillStyle = left < 20 ? '#f43f5e' : '#f8fafc'
  ctx.fillText(`${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, W - 14, H - 18)
  ctx.textAlign = 'start'
  if (s.done) {
    ctx.fillStyle = 'rgba(2,6,23,.7)'; ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#f8fafc'; ctx.font = '800 28px Outfit, sans-serif'; ctx.textAlign = 'center'
    ctx.fillText(left <= 0 ? "Time's up!" : 'Bubbles overflowed!', W / 2, H / 2 - 10)
    ctx.font = '500 15px Outfit, sans-serif'; ctx.fillStyle = '#94a3b8'
    ctx.fillText(`Final score ${s.score}. Waiting for the others…`, W / 2, H / 2 + 20)
    ctx.textAlign = 'start'
  }
}

function Bubbles({ room, me, gs, send }: GameProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef(send)
  live.current = send
  const playing = gs.ids.includes(me)

  useEffect(() => {
    if (!playing) return
    const g = makeGame(gs.seed, () => live.current({ type: 'score', score: g.s.score, done: g.s.done }))
    const cv = ref.current!, ctx = cv.getContext('2d')!
    const aimAt = (e: PointerEvent) => {
      const b = cv.getBoundingClientRect()
      const x = ((e.clientX - b.left) * W) / b.width, y = ((e.clientY - b.top) * H) / b.height
      let a = Math.atan2(y - GUN.y, x - GUN.x)
      if (a > -0.12) a = x < GUN.x ? -Math.PI + 0.12 : -0.12
      if (a < -Math.PI + 0.12) a = -Math.PI + 0.12
      g.s.aim = a
    }
    cv.onpointermove = aimAt
    cv.onpointerdown = aimAt
    cv.onpointerup = e => { aimAt(e); g.shoot() }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') g.s.aim = Math.max(-Math.PI + 0.12, g.s.aim - 0.05)
      else if (e.key === 'ArrowRight') g.s.aim = Math.min(-0.12, g.s.aim + 0.05)
      else if (e.key === ' ' || e.key === 'ArrowUp') g.shoot()
      else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    let raf = 0, last = performance.now()
    const frame = (t: number) => {
      g.update(Math.min(0.05, (t - last) / 1000))
      last = t
      draw(ctx, g)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); removeEventListener('keydown', onKey) }
  }, [playing])

  const ranking = [...gs.ids].sort((a: string, b: string) => gs.p[b].score - gs.p[a].score)
  return (
    <div className="bubbles">
      {playing && (
        <div className="bd-main">
          <canvas ref={ref} width={W} height={H} className="bp-canvas" />
          <p className="muted small center">Aim with the mouse or your finger and release to shoot (or ← → and Space). Match 3 or more to pop. Every 5 misses, a new row drops.</p>
        </div>
      )}
      <aside className="panel side">
        <h3>Live scores</h3>
        <ul className="plist">
          {ranking.map((id: string) => (
            <li key={id} className={id === me ? 'on' : ''}>
              <span className="dot" style={{ background: who(room, id).color }} />{who(room, id).name}
              {gs.p[id].done && <small className="muted">&nbsp;done</small>}<b>{gs.p[id].score}</b>
            </li>
          ))}
        </ul>
        <p className="muted small">Everyone plays the same starting board for 3 minutes. Highest score wins.</p>
      </aside>
    </div>
  )
}

function finish(gs: any) {
  if (!gs.ids.every((id: string) => gs.p[id].done)) return
  const pts = Object.fromEntries(gs.ids.map((id: string) => [id, gs.p[id].score]))
  const best = [...gs.ids].sort((a: string, b: string) => gs.p[b].score - gs.p[a].score)[0]
  gs.over = true
  gs.result = { winner: gs.ids.length > 1 ? best : undefined, pts }
}

export const bubbles: GameDef = {
  id: 'bubbles', name: 'Bubble Pop', emoji: '🫧', hue: 280, min: 1, max: 10,
  blurb: 'Aim, bounce and pop colour clusters. Everyone gets the same board: top score in 3 minutes wins.',
  init: ps => ({
    ids: ps.map(p => p.id), seed: Math.floor(Math.random() * 1e9), over: false,
    p: Object.fromEntries(ps.map(p => [p.id, { score: 0, done: false }])),
  }),
  act(gs, pid, a) {
    if (a.type !== 'score' || gs.p[pid].done) return
    gs.p[pid].score = Math.max(0, +a.score || 0)
    if (a.done) gs.p[pid].done = true
    finish(gs)
  },
  leave(gs, pid) {
    gs.ids = gs.ids.filter((id: string) => id !== pid)
    delete gs.p[pid]
    finish(gs)
  },
  Comp: Bubbles,
}
