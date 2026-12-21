import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameDef, GameProps } from '../net'
import { isMuted, setMuted, sfx, who } from '../util'
import {
  N, PRESETS, adj, findMove, fromCode, goals, levelFor, loadSave, move, newGame, progress, record, snap, stars, storeSave, toCode, top, xy,
  type Frame, type Game, type Level,
} from './sweets-engine'
import { CANDY_COLOR, Candy, CandyDefs } from './candies'

const WORDS = ['', '', '', 'Yummy!', 'Scrumptious!', 'Sugar Rush!'] // shown on long chain reactions
const at = (i: number) => ({ '--x': xy(i)[0], '--y': xy(i)[1] }) as React.CSSProperties
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const DIFFS = ['easy', 'medium', 'hard'] as const
const DIFF_TEXT: Record<string, string> = { easy: 'Score goal · 30 moves', medium: 'Jelly + collect · 25 moves', hard: 'Jelly + crates · 20 moves' }

// ---------- the board, shared by solo and multiplayer ----------
export function Board({ lv, seed, locked, onMove }: { lv: Level; seed: number; locked?: boolean; onMove?: (g: Game) => void }) {
  const g = useMemo(() => newGame(lv, seed), [])
  const [f, setF] = useState<Frame>(() => snap(g))
  const [sel, setSel] = useState(-1)
  const [hint, setHint] = useState<number[]>([])
  const [bursts, setBursts] = useState<{ key: number; i: number; c: number; s: string }[]>([]) // crushed candies, kept until their effect ends
  const [fx, setFx] = useState<{ key: number; text: string; x: number; y: number; word: string } | null>(null)
  const seq = useRef(0)
  const busy = useRef(false), start = useRef<{ i: number; x: number; y: number } | null>(null), ref = useRef<HTMLDivElement>(null)

  useEffect(() => { // idle for 5 seconds: show a hint
    setHint([])
    if (g.done || locked) return
    const t = setTimeout(() => setHint(findMove(g) ?? []), 5000)
    return () => clearTimeout(t)
  }, [f, locked])

  const play = async (a: number, b: number) => {
    if (busy.current || g.done || locked) return
    busy.current = true
    setSel(-1)
    const frames: Frame[] = []
    const ok = move(g, a, b, fr => frames.push(fr))
    let chain = 0, last = frames[0].score
    for (const fr of frames) {
      setF(fr)
      if (fr.pop.length) {
        chain++
        const ks = fr.pop.map(p => ({ key: ++seq.current, i: p.i, c: p.k.c, s: p.k.s as string }))
        setBursts(b => [...b, ...ks])
        setTimeout(() => setBursts(b => b.filter(x => !ks.includes(x))), 700)
        const avg = (k: number) => fr.pop.reduce((t, p) => t + xy(p.i)[k], 0) / fr.pop.length
        setFx({ key: ++seq.current, text: '+' + (fr.score - last).toLocaleString(), x: avg(0), y: avg(1), word: WORDS[Math.min(chain, WORDS.length - 1)] })
        last = fr.score
        if (fr.pop.length >= 9) ref.current?.animate( // big blast: shake the board
          [0, -7, 6, -4, 3, 0].map((d, k) => ({ transform: `translate(${d}px, ${k % 2 ? 3 : -3}px)` })), { duration: 380 })
        sfx(520 + 90 * chain, 0.1, 'triangle', 0.04)
        sfx(1200 + 120 * chain, 0.05, 'sine', 0.02)
      }
      await sleep(fr.pop.length ? 260 : 190)
    }
    if (!ok) sfx(160, 0.12, 'square', 0.03)
    else {
      if (g.done) sfx(g.won ? 880 : 200, 0.4, 'triangle')
      onMove?.(g)
    }
    busy.current = false
  }

  const cellAt = (e: React.PointerEvent) => {
    const b = ref.current!.getBoundingClientRect()
    const x = Math.floor(((e.clientX - b.left) / b.width) * N), y = Math.floor(((e.clientY - b.top) / b.height) * N)
    return x < 0 || x >= N || y < 0 || y >= N ? -1 : y * N + x
  }
  const down = (e: React.PointerEvent) => {
    const i = cellAt(e)
    if (i < 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { i, x: e.clientX, y: e.clientY }
  }
  const drag = (e: React.PointerEvent) => { // swipe a candy toward a neighbour
    const s = start.current
    if (!s) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y, cs = ref.current!.offsetWidth / N
    if (Math.max(Math.abs(dx), Math.abs(dy)) < cs * 0.4) return
    start.current = null
    const [x, y] = xy(s.i)
    const [tx, ty] = Math.abs(dx) > Math.abs(dy) ? [x + Math.sign(dx), y] : [x, y + Math.sign(dy)]
    if (tx >= 0 && tx < N && ty >= 0 && ty < N) play(s.i, ty * N + tx)
  }
  const up = (e: React.PointerEvent) => { // a fast flick may skip move events; otherwise it's a tap: one candy, then a neighbour
    drag(e)
    const s = start.current
    start.current = null
    if (!s) return
    if (sel >= 0 && adj(sel, s.i)) play(sel, s.i)
    else setSel(s.i === sel ? -1 : s.i)
  }

  return (
    <div className="sr">
      <CandyDefs />
      <div className="sr-hud">
        <div className="sr-stat"><small>Moves</small><b className={f.moves <= 3 ? 'low' : ''}>{f.moves}</b></div>
        <div className="sr-goals">
          {goals({ ...f, lv }).map((o, k) => (
            <div key={k} className={`sr-goal ${o.have >= o.need ? 'ok' : ''}`}>
              <span className={`sr-icon ${o.kind}`}>{o.kind === 'c' && <Candy c={o.c!} />}</span>
              <span>{o.kind === 's' ? `${o.need.toLocaleString()} pts` : o.have >= o.need ? '✓' : o.kind === 'c' ? `${o.have}/${o.need}` : o.need - o.have}</span>
            </div>
          ))}
        </div>
        <div className="sr-stat"><small>Score</small><b>{f.score.toLocaleString()}</b></div>
      </div>
      <div className="sr-board" ref={ref} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={() => (start.current = null)}>
        <div className="sr-tiles">
          {f.cells.map((_, i) => <div key={i} className={`${(xy(i)[0] + xy(i)[1]) % 2 ? 'dk' : ''} ${f.jelly[i] ? 'j' + f.jelly[i] : ''} ${f.crate[i] ? 'k' + f.crate[i] : ''}`} />)}
        </div>
        {f.cells.map((k, i) => k && (
          <div key={k.id} className={`sr-candy c${k.c} ${k.s} ${sel === i ? 'sel' : ''} ${hint.includes(i) ? 'hint' : ''}`}
            style={{ '--x': xy(i)[0], '--y': xy(i)[1], '--d': f.drop[k.id] ?? 0 } as React.CSSProperties}><Candy c={k.c} /></div>
        ))}
        {bursts.map(b => (
          <div key={b.key} className="sr-burst" style={{ ...at(b.i), '--cc': CANDY_COLOR[b.c] ?? '#ff4f9a' } as React.CSSProperties}>
            <Candy c={b.c} />
            {[0, 60, 120, 180, 240, 300].map(a => <i key={a} style={{ '--a': `${a + (b.key % 5) * 11}deg` } as React.CSSProperties} />)}
          </div>
        ))}
        {bursts.filter(b => b.s).map(b => <div key={'fx' + b.key} className={`sr-blast ${b.s}`} style={at(b.i)} />)}
        {fx && <div key={fx.key} className="sr-float" style={{ '--x': fx.x, '--y': fx.y } as React.CSSProperties}>{fx.text}</div>}
        {fx?.word && <div key={'w' + fx.key} className="sr-word">{fx.word}</div>}
      </div>
      <p className="muted small center">Swipe a candy, or tap two neighbours, to swap them. Line up 3 or more. Match 4 for a striped candy, an L or T for a wrapped one, and 5 for a colour bomb.</p>
    </div>
  )
}

const Stars = ({ n }: { n: number }) => <span className="sr-stars">{[1, 2, 3].map(k => <i key={k} className={k <= n ? 'on' : ''}>★</i>)}</span>

// ---------- solo: endless levels, one save per name ----------
export function Solo({ name, onExit, toast }: { name: string; onExit: () => void; toast: (t: string, err?: boolean) => void }) {
  const [save, setSave] = useState(() => loadSave(name))
  const [lvl, setLvl] = useState<number | null>(null)
  const [end, setEnd] = useState<{ won: boolean; stars: number; score: number; prog: number } | null>(null)
  const [tries, setTries] = useState(0)
  const [code, setCode] = useState('')
  const [muted, setM] = useState(isMuted())
  const open = (n: number) => { setEnd(null); setTries(t => t + 1); setLvl(n) }

  const onMove = (g: Game) => {
    if (!g.done || lvl === null) return
    const st = stars(g)
    if (g.won) { const s = record(save, lvl, st, g.score); storeSave(name, s); setSave(s) }
    setTimeout(() => setEnd({ won: g.won, stars: st, score: g.score, prog: progress(g) }), 500)
  }
  const load = () => {
    try {
      const s = fromCode(code)
      storeSave(name, s); setSave(s); setCode('')
      toast(`Save loaded: level ${top(s)} unlocked`)
    } catch (e: any) { toast(e.message, true) }
  }

  if (lvl !== null) return (
    <div className="game-screen candyland">
      <header className="topbar">
        <div className="tb-left">
          <button className="ghost sm" onClick={() => setLvl(null)}>← Levels</button>
          <span className="tb-title">🍬 Level {lvl}</span>
        </div>
        <div className="tb-right">
          <button className="ghost sm" onClick={() => open(lvl)}>Restart</button>
          <button className="ghost sm" onClick={() => { setMuted(!muted); setM(!muted) }}>{muted ? '🔇' : '🔊'}</button>
        </div>
      </header>
      <main className="game-area"><Board key={tries} lv={levelFor(lvl)} seed={lvl * 7919} onMove={onMove} /></main>
      {end && (
        <div className="overlay">
          <div className="panel modal pop">
            <div className="trophy">{end.won ? '🍭' : '😵'}</div>
            <h2>{end.won ? `Level ${lvl} complete!` : 'Out of moves'}</h2>
            {end.won ? <Stars n={end.stars} /> : <p className="muted">You got {Math.round(end.prog * 100)}% of the way there.</p>}
            <p className="muted">Score {end.score.toLocaleString()}</p>
            <div className="row center">
              {end.won
                ? <button className="primary" onClick={() => open(lvl + 1)}>Next level ▶</button>
                : <button className="primary" onClick={() => open(lvl)}>Retry</button>}
              <button className="ghost" onClick={() => setLvl(null)}>Levels</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )

  const total = save.s.split('').reduce((a, c) => a + +c, 0)
  const last = top(save)
  return (
    <main className="solo candyland">
      <section className="panel solo-head">
        <div className="row between wrap">
          <button className="ghost sm" onClick={onExit}>← Home</button>
          <span className="muted small">Playing as <b>{name}</b></span>
        </div>
        <h1>Sugar <span className="grad">Rush</span></h1>
        <p className="muted">Level {last} unlocked · {total} ★ collected</p>
        <button className="primary big" onClick={() => open(last)}>Play level {last} ▶</button>
      </section>
      <section className="panel">
        <h3>Levels</h3>
        <div className="sr-levels">
          {Array.from({ length: last + 5 }, (_, i) => i + 1).map(n => (
            <button key={n} className={`sr-lvl ${n === last ? 'cur' : ''}`} disabled={n > last} onClick={() => open(n)}>
              <b>{n > last ? '🔒' : n}</b>
              {n < last && <Stars n={+save.s[n - 1]} />}
            </button>
          ))}
        </div>
      </section>
      <section className="panel save-panel">
        <h3>Move your progress to another PC</h3>
        <p className="muted small">Progress is saved in this browser for the name <b>{name}</b>. Copy your save code here, then paste it on the other PC under the same or another name.</p>
        <button className="ghost" onClick={() => navigator.clipboard.writeText(toCode(save)).then(() => toast('Save code copied'))}>📋 Copy save code</button>
        <div className="row">
          <input value={code} placeholder="Paste a save code (SR-…)" onChange={e => setCode(e.target.value)} />
          <button className="secondary" disabled={!code.trim()} onClick={load}>Load</button>
        </div>
        <p className="muted small">Loading a code replaces this name's progress.</p>
      </section>
    </main>
  )
}

// ---------- multiplayer race ----------
function Options({ opts, set }: { opts: Record<string, any>; set?: (k: string, v: any) => void }) {
  const cur = DIFFS.includes(opts.diff) ? opts.diff : 'easy'
  return (
    <div className="sr-diff">
      <span className="label">Difficulty</span>
      <div className="row wrap">
        {DIFFS.map(d => (
          <button key={d} className={`ghost sm ${d === cur ? 'lit' : ''}`} disabled={!set && d !== cur} onClick={() => set?.('diff', d)}>
            <b>{d[0].toUpperCase() + d.slice(1)}</b> <small className="muted">{DIFF_TEXT[d]}</small>
          </button>
        ))}
      </div>
    </div>
  )
}

function Race({ room, me, gs, send }: GameProps) {
  const live = useRef(send)
  live.current = send
  const playing = gs.ids.includes(me)
  const report = (g: Game) => live.current({ type: 'prog', prog: progress(g), score: g.score, moves: g.moves, done: g.done, won: g.won })
  const ranking = [...gs.ids].sort((a: string, b: string) => gs.p[b].prog - gs.p[a].prog || gs.p[b].score - gs.p[a].score)
  return (
    <div className="bubbles candyland">
      {playing && (
        <div className="bd-main">
          <Board lv={PRESETS[gs.diff]} seed={gs.seed} locked={gs.over} onMove={report} />
          {gs.p[me].done && !gs.over && <p className="status">Out of moves. Waiting for the others…</p>}
        </div>
      )}
      <aside className="panel side">
        <h3>Race · {gs.diff[0].toUpperCase() + gs.diff.slice(1)}</h3>
        <ul className="plist">
          {ranking.map((id: string) => (
            <li key={id} className={`sr-racer ${id === me ? 'on' : ''}`}>
              <div className="row">
                <span className="dot" style={{ background: who(room, id).color }} />{who(room, id).name}
                <b>{Math.round(gs.p[id].prog * 100)}%</b>
              </div>
              <div className="sr-bar"><i style={{ width: `${gs.p[id].prog * 100}%`, background: who(room, id).color }} /></div>
              <small className="muted">{gs.p[id].done ? 'out of moves' : `${gs.p[id].moves} moves left`} · {gs.p[id].score.toLocaleString()} pts</small>
            </li>
          ))}
        </ul>
        <p className="muted small">Everyone gets the same board and goal. The first to finish the goal wins. If everyone runs out of moves, whoever got closest wins.</p>
      </aside>
    </div>
  )
}

function finish(gs: any) {
  const pts = Object.fromEntries(gs.ids.map((id: string) => [id, gs.p[id].score]))
  const champ = gs.ids.find((id: string) => gs.p[id].won)
  if (champ) { gs.over = true; gs.result = { winner: champ, pts }; return }
  if (!gs.ids.every((id: string) => gs.p[id].done)) return
  const best = [...gs.ids].sort((a: string, b: string) => gs.p[b].prog - gs.p[a].prog || gs.p[b].score - gs.p[a].score)[0]
  gs.over = true
  gs.result = { winner: gs.ids.length > 1 ? best : undefined, pts }
}

export const sweets: GameDef = {
  id: 'sweets', name: 'Sugar Rush', emoji: '🍬', hue: 330, min: 1, max: 10,
  blurb: 'Match-3 race. Same board for everyone, and the first to finish the goal wins.',
  init: (ps, opts) => {
    const diff = DIFFS.includes(opts?.diff) ? opts!.diff : 'easy'
    return {
      ids: ps.map(p => p.id), seed: Math.floor(Math.random() * 1e9), diff, over: false,
      p: Object.fromEntries(ps.map(p => [p.id, { prog: 0, score: 0, moves: PRESETS[diff].moves, done: false, won: false }])),
    }
  },
  act(gs, pid, a) {
    const p = gs.p[pid]
    if (a.type !== 'prog' || p.done) return
    p.prog = Math.min(1, Math.max(0, +a.prog || 0))
    p.score = Math.max(0, Math.floor(+a.score || 0))
    p.moves = Math.max(0, Math.floor(+a.moves || 0))
    p.won = !!a.won && p.prog >= 1
    p.done = p.won || !!a.done
    finish(gs)
  },
  leave(gs, pid) {
    gs.ids = gs.ids.filter((id: string) => id !== pid)
    delete gs.p[pid]
    if (gs.ids.length) finish(gs)
    else gs.over = true
  },
  Options,
  Comp: Race,
}
