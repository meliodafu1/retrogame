import { useEffect, useState } from 'react'
import type { GameDef, GameProps } from '../net'
import { dropTurn, sfx, shuffle, who } from '../util'

const N = 15, CENTER = 112
const VALUES: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3, N: 1, O: 1,
  P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10, '?': 0,
}
const COUNTS = 'A9B2C2D4E12F2G3H2I9J1K1L4M2N6O8P2Q1R6S4T6U4V2W2X1Y2Z1?2'

// bonus squares, mirrored 8 ways
const PREM: Record<number, string> = {}
const mark = (list: number[][], t: string) => list.forEach(([r, c]) => {
  for (const [a, b] of [[r, c], [c, r]]) for (const [x, y] of [[a, b], [14 - a, b], [a, 14 - b], [14 - a, 14 - b]]) PREM[x * N + y] = t
})
mark([[0, 0], [0, 7]], '3W')
mark([[1, 1], [2, 2], [3, 3], [4, 4], [7, 7]], '2W')
mark([[1, 5], [5, 5]], '3L')
mark([[0, 3], [2, 6], [3, 7], [6, 6]], '2L')

let DICT: Set<string> | null = null, loading = false
function loadDict() {
  if (DICT || loading) return
  loading = true
  fetch('/words.txt').then(r => r.text())
    .then(t => { DICT = new Set(t.split(/\r?\n/).map(w => w.trim().toUpperCase()).filter(Boolean)) })
    .catch(() => { loading = false })
}

function newBag() {
  const b: string[] = []
  for (const m of COUNTS.matchAll(/([A-Z?])(\d+)/g)) for (let i = 0; i < +m[2]; i++) b.push(m[1])
  return shuffle(b)
}
const refill = (gs: any, pid: string) => { while (gs.racks[pid].length < 7 && gs.bag.length) gs.racks[pid].push(gs.bag.pop()) }
const rackSum = (r: string[]) => r.reduce((s, l) => s + VALUES[l], 0)

function finish(gs: any, out?: string) {
  let bonus = 0
  for (const id of gs.ids) { const s = rackSum(gs.racks[id]); gs.scores[id] -= s; bonus += s }
  if (out) gs.scores[out] += bonus
  const best = [...gs.ids].sort((a: string, b: string) => gs.scores[b] - gs.scores[a])[0]
  gs.over = true
  gs.result = { winner: best, pts: { ...gs.scores } }
}
function next(gs: any) {
  gs.turn = (gs.turn + 1) % gs.ids.length
  if (gs.passes >= gs.ids.length * 2) finish(gs)
}

type Tile = { i: number; l: string; blank?: boolean }

// Validates and scores a move. Exported so it can be checked on its own.
export function scoreMove(board: (string | null)[], tiles: Tile[], dict: Set<string>) {
  const neu = new Map<number, string>()
  for (const t of tiles) {
    const i = t.i | 0, L = String(t.l).toUpperCase()
    if (i < 0 || i >= N * N || board[i] || neu.has(i)) throw new Error('Invalid square')
    if (!/^[A-Z]$/.test(L)) throw new Error('Invalid letter')
    neu.set(i, t.blank ? L.toLowerCase() : L)
  }
  const at = (r: number, c: number) => (r < 0 || c < 0 || r >= N || c >= N ? null : neu.get(r * N + c) ?? board[r * N + c])
  const pos = [...neu.keys()]
  const rows = new Set(pos.map(i => Math.floor(i / N))), cols = new Set(pos.map(i => i % N))
  let dir: [number, number]
  if (pos.length > 1) {
    if (rows.size === 1) dir = [0, 1]
    else if (cols.size === 1) dir = [1, 0]
    else throw new Error('Tiles must be in one row or column')
  } else {
    const r = Math.floor(pos[0] / N), c = pos[0] % N
    dir = at(r, c - 1) || at(r, c + 1) ? [0, 1] : [1, 0]
  }
  const wordAt = (i: number, [dr, dc]: [number, number]) => {
    let r = Math.floor(i / N), c = i % N
    while (at(r - dr, c - dc)) { r -= dr; c -= dc }
    const cells: number[] = []
    while (at(r, c)) { cells.push(r * N + c); r += dr; c += dc }
    return cells
  }
  const main = wordAt(pos[0], dir)
  if (!pos.every(p => main.includes(p))) throw new Error('Tiles must be connected with no gaps')
  const words: number[][] = main.length > 1 ? [main] : []
  for (const p of pos) { const w = wordAt(p, [dir[1], dir[0]]); if (w.length > 1) words.push(w) }
  if (!words.length) throw new Error('Words need at least two letters')
  if (board.every(x => !x)) { if (!neu.has(CENTER)) throw new Error('The first word must cover the centre ★') }
  else if (!words.some(w => w.some(i => !neu.has(i)))) throw new Error('Your word must connect to tiles on the board')

  let total = 0
  const list: string[] = []
  for (const w of words) {
    let s = 0, wm = 1, txt = ''
    for (const i of w) {
      const ch = at(Math.floor(i / N), i % N)!
      txt += ch.toUpperCase()
      let v = ch === ch.toUpperCase() ? VALUES[ch] : 0
      if (neu.has(i)) {
        const p = PREM[i]
        if (p === '2L') v *= 2; else if (p === '3L') v *= 3; else if (p === '2W') wm *= 2; else if (p === '3W') wm *= 3
      }
      s += v
    }
    if (!dict.has(txt)) throw new Error(`"${txt}" is not in the dictionary`)
    total += s * wm
    list.push(txt)
  }
  if (neu.size === 7) total += 50
  return { total, words: list, placed: neu }
}

function Words({ room, me, gs, send }: GameProps) {
  const server: string[] = gs.racks[me] ?? []
  const key = server.join('')
  const [rack, setRack] = useState<{ l: string; k: number }[]>([])
  const [placed, setPlaced] = useState<{ i: number; l: string; blank: boolean; k: number }[]>([])
  const [sel, setSel] = useState<number | null>(null)
  const [swap, setSwap] = useState<number[] | null>(null)
  useEffect(() => { setRack(server.map((l, k) => ({ l, k }))); setPlaced([]); setSel(null); setSwap(null) }, [key])
  useEffect(() => { if (gs.moves) sfx(740, 0.08, 'triangle') }, [gs.moves])

  const playing = gs.ids.includes(me), myTurn = gs.ids[gs.turn] === me
  const lastCells = new Set<number>(gs.last?.cells ?? [])

  const clickCell = (i: number) => {
    const p = placed.find(t => t.i === i)
    if (p) { setPlaced(placed.filter(t => t !== p)); setRack([...rack, { l: p.blank ? '?' : p.l, k: p.k }]); return }
    if (gs.board[i] || sel === null) return
    const t = rack.find(r => r.k === sel)
    if (!t) return
    let l = t.l, blank = false
    if (l === '?') {
      const x = prompt('Blank tile: which letter should it be?')?.trim().toUpperCase()
      if (!x || !/^[A-Z]$/.test(x)) return
      l = x; blank = true
    }
    setPlaced([...placed, { i, l, blank, k: t.k }])
    const rest = rack.filter(r => r.k !== sel)
    setRack(rest)
    setSel(rest[0]?.k ?? null)
    sfx(900, 0.03)
  }
  const recall = () => { setRack([...rack, ...placed.map(p => ({ l: p.blank ? '?' : p.l, k: p.k }))]); setPlaced([]) }
  const clickRack = (k: number) => {
    if (swap) setSwap(swap.includes(k) ? swap.filter(x => x !== k) : [...swap, k])
    else setSel(sel === k ? null : k)
  }

  const cells = []
  for (let i = 0; i < N * N; i++) {
    const b = gs.board[i], p = placed.find(t => t.i === i), prem = PREM[i]
    const ch = b ?? p?.l
    cells.push(
      <div key={i} onClick={() => myTurn && clickCell(i)}
        className={`wt-cell ${prem ? 'p' + prem : ''} ${i === CENTER ? 'star' : ''} ${p ? 'pending' : ''} ${b && lastCells.has(i) ? 'fresh' : ''} ${ch ? 'has' : ''}`}>
        {ch ? <span className="tile">{ch.toUpperCase()}<sub>{b ? (b === b.toUpperCase() ? VALUES[b] : '') : p!.blank ? '' : VALUES[p!.l]}</sub></span>
          : i === CENTER ? '★' : prem ?? ''}
      </div>,
    )
  }

  return (
    <div className="words">
      <div className="wt-board">{cells}</div>
      <aside className="panel side">
        <ul className="plist">
          {gs.ids.map((id: string, i: number) => (
            <li key={id} className={i === gs.turn ? 'on' : ''}>
              <span className="dot" style={{ background: who(room, id).color }} />{who(room, id).name}
              <small className="muted">&nbsp;{gs.rackCounts[id]} tiles</small><b>{gs.scores[id]}</b>
            </li>
          ))}
        </ul>
        <p className="muted small">🎒 {gs.bag} tiles left in the bag</p>
        {gs.last && <p className="log"><b style={{ color: who(room, gs.last.pid).color }}>{who(room, gs.last.pid).name}</b> {gs.last.words.length ? `played ${gs.last.words.join(', ')} for ${gs.last.pts}` : gs.last.text}</p>}
        {playing && <>
          <div className="status">{myTurn ? (swap ? 'Pick tiles to swap' : 'Your turn: pick a tile, then a square') : `${who(room, gs.ids[gs.turn]).name} is thinking…`}</div>
          <div className="rack">
            {rack.map(t => (
              <button key={t.k} className={`tile big ${sel === t.k && !swap ? 'sel' : ''} ${swap?.includes(t.k) ? 'swap' : ''}`} onClick={() => clickRack(t.k)}>
                {t.l === '?' ? '' : t.l}<sub>{VALUES[t.l] || ''}</sub>
              </button>
            ))}
          </div>
          {swap ? (
            <div className="row">
              <button className="primary" disabled={!swap.length} onClick={() => send({ type: 'swap', letters: rack.filter(t => swap.includes(t.k)).map(t => t.l) })}>Swap {swap.length}</button>
              <button className="ghost" onClick={() => setSwap(null)}>Cancel</button>
            </div>
          ) : (
            <div className="row wrap">
              <button className="primary" disabled={!myTurn || !placed.length} onClick={() => send({ type: 'play', tiles: placed.map(({ i, l, blank }) => ({ i, l, blank })) })}>Play word</button>
              <button className="ghost" disabled={!placed.length} onClick={recall}>Recall</button>
              <button className="ghost" onClick={() => setRack(shuffle([...rack]))}>Shuffle</button>
              <button className="ghost" disabled={!myTurn} onClick={() => { recall(); setSwap([]) }}>Swap</button>
              <button className="ghost" disabled={!myTurn} onClick={() => send({ type: 'pass' })}>Pass</button>
            </div>
          )}
        </>}
        <p className="muted small">2L/3L multiply a letter, 2W/3W multiply the word. Using all 7 tiles in one move earns +50.</p>
      </aside>
    </div>
  )
}

export const words: GameDef = {
  id: 'words', name: 'Word Tiles', emoji: '🔤', hue: 40, min: 2, max: 4,
  blurb: 'Build crossing words on a bonus-square board. Checked against a 170k-word dictionary.',
  init(ps) {
    loadDict()
    const bag = newBag(), ids = ps.map(p => p.id), racks: Record<string, string[]> = {}
    for (const id of ids) racks[id] = bag.splice(-7)
    return { ids, board: Array(N * N).fill(null), bag, racks, scores: Object.fromEntries(ids.map(id => [id, 0])), turn: 0, passes: 0, moves: 0, last: null, over: false }
  },
  act(gs, pid, a) {
    if (gs.ids[gs.turn] !== pid) throw new Error('Not your turn')
    const rack: string[] = gs.racks[pid]
    if (a.type === 'play') {
      if (!DICT) { loadDict(); throw new Error('The dictionary is still loading. Try again in a second.') }
      const tiles: Tile[] = Array.isArray(a.tiles) ? a.tiles.slice(0, 7) : []
      if (!tiles.length) throw new Error('Place some tiles first')
      const left = [...rack]
      for (const t of tiles) {
        const k = left.indexOf(t.blank ? '?' : String(t.l).toUpperCase())
        if (k < 0) throw new Error("You don't have those tiles")
        left.splice(k, 1)
      }
      const { total, words: list, placed } = scoreMove(gs.board, tiles, DICT)
      for (const [i, ch] of placed) gs.board[i] = ch
      gs.racks[pid] = left
      refill(gs, pid)
      gs.scores[pid] += total
      gs.passes = 0; gs.moves++
      gs.last = { pid, words: list, pts: total, cells: [...placed.keys()] }
      if (!gs.racks[pid].length && !gs.bag.length) return finish(gs, pid)
      return next(gs)
    }
    if (a.type === 'swap') {
      const letters: string[] = Array.isArray(a.letters) ? a.letters : []
      if (!letters.length) throw new Error('Pick tiles to swap')
      if (gs.bag.length < letters.length) throw new Error('Not enough tiles left in the bag')
      for (const l of letters) {
        const k = rack.indexOf(l)
        if (k < 0) throw new Error("You don't have those tiles")
        rack.splice(k, 1)
      }
      refill(gs, pid)
      gs.bag.push(...letters); shuffle(gs.bag)
      gs.passes++; gs.moves++
      gs.last = { pid, words: [], text: `swapped ${letters.length} tile${letters.length > 1 ? 's' : ''}`, cells: [] }
      return next(gs)
    }
    if (a.type === 'pass') {
      gs.passes++; gs.moves++
      gs.last = { pid, words: [], text: 'passed', cells: [] }
      return next(gs)
    }
  },
  leave(gs, pid) {
    gs.bag.push(...(gs.racks[pid] ?? [])); shuffle(gs.bag)
    dropTurn(gs, pid)
    if (gs.over) gs.result.pts = { ...gs.scores }
  },
  view: (gs, pid) => ({
    ...gs,
    racks: { [pid]: gs.racks[pid] ?? [] },
    rackCounts: Object.fromEntries(gs.ids.map((id: string) => [id, gs.racks[id].length])),
    bag: gs.bag.length,
  }),
  Comp: Words,
}
