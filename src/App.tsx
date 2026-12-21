import { useEffect, useRef, useState } from 'react'
import { createRoom, joinRoom, type Handlers, type Player, type Room, type Session } from './net'
import { GAMES } from './games'
import { isMuted, setMuted, sfx, who } from './util'
import { Solo } from './games/sweets'

type Toast = { id: number; text: string; err?: boolean }

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [room, setRoom] = useState<Room | null>(null)
  const [solo, setSolo] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toast = (text: string, err = false) => {
    const id = Math.random()
    setToasts(t => [...t, { id, text, err }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3800)
  }
  const reset = () => { setSession(null); setRoom(null) }
  const handlers: Handlers = {
    onRoom: setRoom,
    onError: m => { toast(m, true); sfx(180, 0.15, 'square', 0.03) },
    onClose: m => { reset(); toast(m, true) },
  }

  const go = async (code: string | null, name: string) => {
    localStorage.setItem('name', name)
    try {
      const s = code ? await joinRoom(code, name, handlers) : await createRoom(name, handlers)
      setSession(s)
      history.replaceState(null, '', location.pathname)
    } catch (e: any) { toast(e.message, true) }
  }
  const leave = () => { session?.leave(); reset() }

  // join/leave toasts
  const prev = useRef<Player[]>([])
  useEffect(() => {
    const now = room?.players ?? []
    if (room && prev.current.length) {
      for (const p of now) if (!prev.current.some(o => o.id === p.id)) { toast(`${p.name} joined`); sfx(700, 0.1) }
      for (const p of prev.current) if (!now.some(o => o.id === p.id)) toast(`${p.name} left`)
    }
    prev.current = now
  }, [room?.players])

  useEffect(() => {
    if (!session) return
    const f = () => session.leave()
    addEventListener('pagehide', f)
    return () => removeEventListener('pagehide', f)
  }, [session])

  return (
    <>
      <div className="bg" />
      {solo ? <Solo key={solo} name={solo} onExit={() => setSolo(null)} toast={toast} />
        : !session || !room ? <Home go={go} solo={n => { localStorage.setItem('name', n); setSolo(n) }} />
        : room.playing && room.gs ? <GameScreen room={room} s={session} onLeave={leave} />
          : <Lobby room={room} s={session} onLeave={leave} toast={toast} />}
      <div className="toasts">{toasts.map(t => <div key={t.id} className={`toast ${t.err ? 'err' : ''}`}>{t.text}</div>)}</div>
    </>
  )
}

function Home({ go, solo }: { go: (code: string | null, name: string) => Promise<void>; solo: (name: string) => void }) {
  const [name, setName] = useState(localStorage.getItem('name') ?? '')
  const [code, setCode] = useState(new URLSearchParams(location.search).get('room') ?? '')
  const [busy, setBusy] = useState<'create' | 'join' | null>(null)
  const run = async (kind: 'create' | 'join') => {
    setBusy(kind)
    await go(kind === 'join' ? code : null, name.trim())
    setBusy(null)
  }
  const ok = name.trim().length > 0
  return (
    <main className="home">
      <section className="hero">
        <div className="badge">● LIVE MULTIPLAYER</div>
        <h1>Arcade <span className="grad">Night</span></h1>
        <p className="lead">Classic party games, playable in your browser with friends. Create a room, share the code, and the host picks the game.</p>
        <div className="game-strip">
          {GAMES.map(g => <div key={g.id} className="strip-item" style={{ '--h': g.hue } as React.CSSProperties}><span>{g.emoji}</span>{g.name}</div>)}
        </div>
      </section>
      <section className="panel card-form">
        <label className="label">Your name</label>
        <input value={name} maxLength={16} placeholder="e.g. Sam" onChange={e => setName(e.target.value)} autoFocus />
        <button className="primary big" disabled={!ok || !!busy} onClick={() => run('create')}>{busy === 'create' ? 'Creating…' : '✨ Create a room'}</button>
        <div className="or"><span>or join one</span></div>
        <div className="row">
          <input className="code-input" value={code} maxLength={5} placeholder="CODE" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
            onKeyDown={e => e.key === 'Enter' && ok && code.length === 5 && run('join')} />
          <button className="secondary" disabled={!ok || code.length !== 5 || !!busy} onClick={() => run('join')}>{busy === 'join' ? 'Joining…' : 'Join'}</button>
        </div>
        <div className="or"><span>or play alone</span></div>
        <button className="ghost big" disabled={!ok} onClick={() => solo(name.trim())}>🍬 Sugar Rush solo levels</button>
        <p className="muted small">No sign-up. Rooms and scores disappear when the host leaves. Solo progress is saved in this browser under your name.</p>
      </section>
    </main>
  )
}

function Lobby({ room, s, onLeave, toast }: { room: Room; s: Session; onLeave: () => void; toast: (t: string) => void }) {
  const g = GAMES.find(x => x.id === room.game)!
  const link = `${location.origin}${location.pathname}?room=${room.code}`
  const copy = (t: string, what: string) => navigator.clipboard.writeText(t).then(() => toast(`${what} copied`))
  return (
    <main className="lobby">
      <section className="panel room-card">
        <div className="label">Room code</div>
        <div className="code">{room.code}</div>
        <div className="row">
          <button className="ghost sm" onClick={() => copy(room.code, 'Code')}>Copy code</button>
          <button className="ghost sm" onClick={() => copy(link, 'Invite link')}>Copy invite link</button>
        </div>
        <h3>Players <span className="muted">{room.players.length}/{room.max}</span></h3>
        <ul className="players">
          {room.players.map(p => (
            <li key={p.id}>
              <span className="avatar" style={{ background: p.color }}>{p.name[0]?.toUpperCase()}</span>
              <span className="pname">{p.name}</span>
              {p.id === room.host && <span className="tag">HOST</span>}
              {p.id === s.me && <span className="tag you">YOU</span>}
            </li>
          ))}
        </ul>
        {s.host && (
          <label className="setting">
            <span>Max players</span>
            <input type="range" min={2} max={10} value={room.max} onChange={e => s.send({ type: 'room:max', n: +e.target.value })} />
            <b>{room.max}</b>
          </label>
        )}
        <button className="ghost sm danger" onClick={onLeave}>{s.host ? 'Close room' : 'Leave room'}</button>
      </section>

      <section className="panel games-panel">
        <h2>{s.host ? 'Pick a game' : 'The host is picking a game…'}</h2>
        <div className="games">
          {GAMES.map(x => (
            <button key={x.id} className={`game-card ${x.id === room.game ? 'sel' : ''} ${s.host ? '' : 'readonly'}`}
              style={{ '--h': x.hue } as React.CSSProperties} onClick={() => s.host && s.send({ type: 'room:pick', game: x.id })}>
              <span className="emoji">{x.emoji}</span>
              <b>{x.name}</b>
              <small>{x.blurb}</small>
              <span className="pill">{x.min === x.max ? x.min : `${x.min}–${x.max}`} players</span>
            </button>
          ))}
        </div>
        {g.Options && <g.Options opts={room.opts} set={s.host ? (key, value) => s.send({ type: 'room:opt', key, value }) : undefined} />}
        {room.players.length > g.max && <p className="muted small">{g.name} seats {g.max}. The other players will watch as spectators.</p>}
        {s.host
          ? <button className="primary big" disabled={room.players.length < g.min} onClick={() => s.send({ type: 'room:start' })}>
              {room.players.length < g.min ? `Need ${g.min}+ players` : `Start ${g.name} ▶`}
            </button>
          : <p className="waiting">Waiting for the host to start <span className="dots" /></p>}
      </section>

      <Leaderboard room={room} s={s} />
    </main>
  )
}

function Leaderboard({ room, s }: { room: Room; s: Session }) {
  const rows = Object.entries(room.board).sort(([, a], [, b]) => b.wins - a.wins || b.pts - a.pts)
  return (
    <section className="panel board-panel">
      <div className="row between">
        <h3>🏆 Room leaderboard</h3>
        {s.host && rows.length > 0 && <button className="ghost sm" onClick={() => s.send({ type: 'room:reset' })}>Reset</button>}
      </div>
      {rows.length ? (
        <table className="lb-table">
          <thead><tr><th>#</th><th>Player</th><th>Wins</th><th>Points</th></tr></thead>
          <tbody>{rows.map(([id, r], i) => (
            <tr key={id}><td>{['🥇', '🥈', '🥉'][i] ?? i + 1}</td><td>{r.name}</td><td>{r.wins}</td><td>{r.pts}</td></tr>
          ))}</tbody>
        </table>
      ) : <p className="muted small">No games played yet. Scores last only while this room is open, and are wiped when the host leaves.</p>}
    </section>
  )
}

function GameScreen({ room, s, onLeave }: { room: Room; s: Session; onLeave: () => void }) {
  const g = GAMES.find(x => x.id === room.game)!
  const gs = room.gs
  const [muted, setM] = useState(isMuted())
  return (
    <div className="game-screen">
      <header className="topbar">
        <div className="tb-left">
          {s.host
            ? <button className="ghost sm" onClick={() => s.send({ type: 'room:lobby' })}>← Lobby</button>
            : <button className="ghost sm" onClick={onLeave}>Leave</button>}
          <span className="tb-title">{g.emoji} {g.name}</span>
        </div>
        <div className="tb-players">
          {room.players.map(p => <span key={p.id} className="chip"><span className="dot" style={{ background: p.color }} />{p.name}</span>)}
        </div>
        <div className="tb-right">
          <span className="code sm">{room.code}</span>
          <button className="ghost sm" onClick={() => { setMuted(!muted); setM(!muted) }}>{muted ? '🔇' : '🔊'}</button>
        </div>
      </header>
      {!gs.ids.includes(s.me) && <div className="banner">👀 You're spectating this round. You'll be in the next one if there's a seat.</div>}
      <main className="game-area"><g.Comp key={room.round} room={room} me={s.me} gs={gs} send={s.send} /></main>
      {gs.over && <GameOver room={room} s={s} />}
    </div>
  )
}

function GameOver({ room, s }: { room: Room; s: Session }) {
  const r = room.gs.result ?? {}
  const rows = Object.entries(r.pts ?? {}) as [string, number][]
  rows.sort((a, b) => b[1] - a[1])
  useEffect(() => { sfx(r.winner === s.me ? 880 : 330, 0.4, 'triangle') }, [])
  return (
    <div className="overlay">
      <div className="panel modal pop">
        <div className="trophy">{r.winner === s.me ? '🏆' : '🎮'}</div>
        <h2>{r.winner ? `${who(room, r.winner).name} wins!` : 'Game over'}</h2>
        {rows.length > 0 && (
          <ol className="results">
            {rows.map(([id, p]) => <li key={id}><span className="dot" style={{ background: who(room, id).color }} />{who(room, id).name}<b>{p}</b></li>)}
          </ol>
        )}
        {s.host
          ? <div className="row center">
              <button className="primary" onClick={() => s.send({ type: 'room:start' })}>Play again</button>
              <button className="ghost" onClick={() => s.send({ type: 'room:lobby' })}>Back to lobby</button>
            </div>
          : <p className="muted">Waiting for the host…</p>}
      </div>
    </div>
  )
}
