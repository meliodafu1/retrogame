import { useEffect, useState } from 'react'
import type { GameDef, GameProps } from '../net'
import { dropTurn, sfx, who } from '../util'

// start -> end. Up = ladder, down = serpent.
const JUMPS: Record<number, number> = {
  4: 25, 9: 31, 21: 42, 28: 76, 36: 57, 51: 67, 71: 91, 80: 99,
  17: 7, 47: 26, 54: 34, 62: 19, 64: 44, 87: 24, 93: 73, 98: 78,
}
const FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅']

// centre of square n (1..100) in a 0..100 viewBox, snaking up from bottom-left
const xy = (n: number) => {
  const i = n - 1, row = Math.floor(i / 10), col = row % 2 ? 9 - (i % 10) : i % 10
  return [col * 10 + 5, (9 - row) * 10 + 5]
}

function Ladder({ a, b }: { a: number; b: number }) {
  const [x1, y1] = xy(a), [x2, y2] = xy(b)
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = (-dy / L) * 1.7, ny = (dx / L) * 1.7
  const rungs = Math.floor(L / 3.5)
  return (
    <g className="ladder">
      <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} />
      <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} />
      {Array.from({ length: rungs }, (_, i) => {
        const t = (i + 0.5) / rungs, px = x1 + dx * t, py = y1 + dy * t
        return <line key={i} x1={px + nx} y1={py + ny} x2={px - nx} y2={py - ny} />
      })}
    </g>
  )
}

function Serpent({ a, b, hue }: { a: number; b: number; hue: number }) {
  const [x1, y1] = xy(a), [x2, y2] = xy(b)
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, w = 7
  const d = `M${x1} ${y1} C${x1 + dx * 0.33 + nx * w} ${y1 + dy * 0.33 + ny * w} ${x1 + dx * 0.66 - nx * w} ${y1 + dy * 0.66 - ny * w} ${x2} ${y2}`
  return (
    <g>
      <path d={d} fill="none" stroke={`hsl(${hue} 75% 42%)`} strokeWidth={3} strokeLinecap="round" />
      <path d={d} fill="none" stroke={`hsl(${hue} 85% 68%)`} strokeWidth={1.1} strokeDasharray="0.8 2.2" strokeLinecap="round" />
      <circle cx={x1} cy={y1} r={2.4} fill={`hsl(${hue} 75% 42%)`} />
      <circle cx={x1 - 0.8} cy={y1 - 0.6} r={0.5} fill="#fff" />
      <circle cx={x1 + 0.8} cy={y1 - 0.6} r={0.5} fill="#fff" />
    </g>
  )
}

const OFF = [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9], [9, 9]]

function Board({ room, me, gs, send }: GameProps) {
  const myTurn = gs.ids[gs.turn] === me
  const [rolling, setRolling] = useState(false)
  useEffect(() => {
    if (!gs.rolls) return
    sfx(520, 0.1, 'triangle')
    setRolling(true)
    const t = setTimeout(() => setRolling(false), 450)
    return () => clearTimeout(t)
  }, [gs.rolls])

  const cells = []
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) {
    const rb = 9 - r, n = rb * 10 + (rb % 2 ? 10 - c : c + 1)
    cells.push(<div key={n} className={`lb-cell ${(r + c) % 2 ? 'b' : 'a'}`}>{n === 100 ? '🏁' : n}</div>)
  }
  const waiting = gs.ids.filter((id: string) => !gs.pos[id])

  return (
    <div className="ladders">
      <div className="lb-wrap">
        <div className="lb-board">
          {cells}
          <svg viewBox="0 0 100 100" className="lb-svg">
            {Object.entries(JUMPS).map(([a, b], i) => +b > +a
              ? <Ladder key={a} a={+a} b={+b} />
              : <Serpent key={a} a={+a} b={+b} hue={[140, 280, 20, 190, 330, 90, 40, 250][i % 8]} />)}
          </svg>
          {gs.ids.map((id: string) => {
            const p = gs.pos[id]
            if (!p) return null
            const [x, y] = xy(p)
            const k = gs.ids.filter((o: string) => gs.pos[o] === p).indexOf(id)
            const [ox, oy] = OFF[k % OFF.length]
            return <div key={id} className="token" title={who(room, id).name}
              style={{ left: `${x}%`, top: `${y}%`, background: who(room, id).color, translate: `calc(-50% + ${ox}px) calc(-50% + ${oy}px)` }} />
          })}
        </div>
        {waiting.length > 0 && <div className="lb-start">Start: {waiting.map((id: string) =>
          <span key={id} className="token static" style={{ background: who(room, id).color }} />)}</div>}
      </div>

      <aside className="panel side">
        <div className={`dice ${rolling ? 'roll' : ''}`}>{FACES[gs.dice] || '🎲'}</div>
        {gs.ids.includes(me) && (
          <button className="primary big" disabled={!myTurn || rolling} onClick={() => send({ type: 'roll' })}>
            {myTurn ? 'Roll the dice' : `${who(room, gs.ids[gs.turn]).name}'s turn`}
          </button>
        )}
        {gs.msg && <p className="log"><b style={{ color: who(room, gs.msg.pid).color }}>{who(room, gs.msg.pid).name}</b> {gs.msg.text}</p>}
        <ul className="plist">
          {gs.ids.map((id: string, i: number) => (
            <li key={id} className={i === gs.turn ? 'on' : ''}>
              <span className="dot" style={{ background: who(room, id).color }} />
              {who(room, id).name}<b>{gs.pos[id] || 'start'}</b>
            </li>
          ))}
        </ul>
        <p className="muted small">Roll a 6 to go again. You need the exact roll to land on 100; anything extra bounces you back.</p>
      </aside>
    </div>
  )
}

export const ladders: GameDef = {
  id: 'ladders', name: 'Ladders & Serpents', emoji: '🐍', hue: 140, min: 2, max: 6,
  blurb: 'Roll, climb ladders, dodge serpents, race to 100.',
  init: ps => ({ ids: ps.map(p => p.id), pos: Object.fromEntries(ps.map(p => [p.id, 0])), turn: 0, dice: 0, rolls: 0, msg: null, over: false }),
  act(gs, pid, a) {
    if (a.type !== 'roll') return
    if (gs.ids[gs.turn] !== pid) throw new Error('Not your turn')
    const d = 1 + Math.floor(Math.random() * 6)
    let p = gs.pos[pid] + d
    if (p > 100) p = 200 - p
    let text = `rolled ${d}`
    const j = JUMPS[p]
    if (j) { text += j > p ? `, climbed a ladder to ${j} 🪜` : `, slid down a serpent to ${j} 🐍`; p = j }
    gs.pos[pid] = p; gs.dice = d; gs.rolls++
    gs.msg = { pid, text }
    if (p === 100) { gs.over = true; gs.result = { winner: pid, pts: { [pid]: 10 } }; return }
    if (d === 6) gs.msg.text += '. Roll again!'
    else gs.turn = (gs.turn + 1) % gs.ids.length
  },
  leave: dropTurn,
  Comp: Board,
}
