import { useEffect, useState } from 'react'
import type { GameDef, GameProps } from '../net'
import { dropTurn, sfx, shuffle, who } from '../util'

type Card = { id: number; c: string; v: string } // c: r y g b, or w for wild
const COLS = ['r', 'y', 'g', 'b']
const COLOR_NAME: Record<string, string> = { r: 'Red', y: 'Yellow', g: 'Green', b: 'Blue' }
const LABEL: Record<string, string> = { skip: '⊘', rev: '⇄', wild: '✦', '+2': '+2', '+4': '+4' }
const isNum = (k: Card) => /^\d$/.test(k.v)
const value = (k: Card) => (k.c === 'w' ? 50 : isNum(k) ? +k.v : 20)

function deck(): Card[] {
  const d: Card[] = []
  let id = 0
  for (const c of COLS) {
    d.push({ id: id++, c, v: '0' })
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2'])
      for (let k = 0; k < 2; k++) d.push({ id: id++, c, v })
  }
  for (let k = 0; k < 4; k++) { d.push({ id: id++, c: 'w', v: 'wild' }); d.push({ id: id++, c: 'w', v: '+4' }) }
  return shuffle(d)
}

const top = (gs: any): Card => gs.pile[gs.pile.length - 1]
const playable = (gs: any, k: Card) => k.c === 'w' || k.c === gs.color || k.v === top(gs).v
const step = (gs: any, n = 1) => { const L = gs.ids.length; gs.turn = (((gs.turn + gs.dir * n) % L) + L) % L }
function draw(gs: any, pid: string, n: number) {
  for (let i = 0; i < n; i++) {
    if (!gs.deck.length) { const t = gs.pile.pop(); gs.deck = shuffle(gs.pile); gs.pile = [t] }
    const k = gs.deck.pop()
    if (k) gs.hands[pid].push(k)
  }
}

function CardView({ k, onClick, state, small }: { k: Card; onClick?: () => void; state?: string; small?: boolean }) {
  const l = LABEL[k.v] ?? k.v
  return (
    <button className={`card c-${k.c} ${state ?? ''} ${small ? 'sm' : ''}`} onClick={onClick} tabIndex={onClick ? 0 : -1}>
      <span className="corner">{l}</span>
      <span className="oval">{l}</span>
      <span className="corner br">{l}</span>
    </button>
  )
}

function Table({ room, me, gs, send }: GameProps) {
  const [pick, setPick] = useState<number | null>(null)
  const hand: Card[] = gs.hands[me] ?? []
  const playing = gs.ids.includes(me)
  const myTurn = gs.ids[gs.turn] === me
  const t = top(gs)
  useEffect(() => { if (gs.moves) sfx(660, 0.06, 'triangle') }, [gs.moves])
  useEffect(() => { if (myTurn) sfx(880, 0.12) }, [myTurn])

  const drawnId = gs.drew && myTurn ? hand[hand.length - 1]?.id : null
  const canPlay = (k: Card) => myTurn && playable(gs, k) && (drawnId === null || k.id === drawnId)
  const play = (k: Card) => {
    if (!canPlay(k)) return
    if (k.c === 'w') setPick(k.id); else send({ type: 'play', id: k.id })
  }

  return (
    <div className="cards">
      <div className="opps">
        {gs.ids.filter((id: string) => id !== me).map((id: string) => (
          <div key={id} className={`opp ${gs.ids[gs.turn] === id ? 'on' : ''}`}>
            <div className="backs">{Array.from({ length: Math.min(gs.counts[id], 12) }, (_, i) => <span key={i} className="back" />)}</div>
            <div><span className="dot" style={{ background: who(room, id).color }} /> {who(room, id).name} <b>{gs.counts[id]}</b>{gs.counts[id] === 1 && ' 🔥'}</div>
          </div>
        ))}
      </div>

      <div className="table-mid">
        <button className="card back big-back" disabled={!myTurn || gs.drew} onClick={() => send({ type: 'draw' })}>
          <span>DRAW<br /><small>{gs.deck}</small></span>
        </button>
        <div className={`pile ring-${gs.color}`}><CardView key={t.id} k={t} state="land" /></div>
        <div className="table-info">
          <div className={`swatch s-${gs.color}`}>{COLOR_NAME[gs.color]}</div>
          <div className="dir">{gs.dir > 0 ? '↻' : '↺'}</div>
        </div>
      </div>

      {gs.msg && <p className="log center"><b style={{ color: who(room, gs.msg.pid).color }}>{who(room, gs.msg.pid).name}</b> {gs.msg.text}</p>}

      {playing && (
        <>
          <div className="status">{myTurn ? (gs.drew ? 'Play the card you drew, or pass' : 'Your turn') : `${who(room, gs.ids[gs.turn]).name} is playing…`}</div>
          <div className="hand">
            {hand.map(k => <CardView key={k.id} k={k} onClick={() => play(k)} state={canPlay(k) ? 'ok' : myTurn ? 'dim' : ''} />)}
          </div>
          <div className="row center">
            <button className={`ghost ${gs.called[me] ? 'lit' : ''}`} disabled={hand.length > 2} onClick={() => send({ type: 'call' })}>📣 Last card!</button>
            {myTurn && gs.drew && <button className="ghost" onClick={() => send({ type: 'pass' })}>Pass</button>}
          </div>
          <p className="muted small center">Press "Last card!" before you play your second-to-last card, or you'll draw 2 as a penalty.</p>
        </>
      )}

      {pick !== null && (
        <div className="overlay" onClick={() => setPick(null)}>
          <div className="panel modal pop" onClick={e => e.stopPropagation()}>
            <h3>Choose a colour</h3>
            <div className="swatches">
              {COLS.map(c => <button key={c} className={`swatch big s-${c}`} onClick={() => { send({ type: 'play', id: pick, color: c }); setPick(null) }}>{COLOR_NAME[c]}</button>)}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export const cards: GameDef = {
  id: 'cards', name: 'Wild Cards', emoji: '🃏', hue: 350, min: 2, max: 10,
  blurb: 'Match colours or numbers, play action cards, empty your hand first.',
  init(ps) {
    const d = deck(), ids = ps.map(p => p.id), hands: Record<string, Card[]> = {}
    for (const id of ids) hands[id] = d.splice(0, 7)
    const first = d.splice(d.findIndex(isNum), 1)[0]
    return { ids, hands, deck: d, pile: [first], color: first.c, turn: 0, dir: 1, drew: false, called: {}, msg: null, moves: 0, over: false }
  },
  act(gs, pid, a) {
    const hand: Card[] = gs.hands[pid]
    if (a.type === 'call') {
      if (hand.length > 2) throw new Error('You can only call with 2 or fewer cards')
      gs.called[pid] = true; gs.msg = { pid, text: 'called LAST CARD! 📣' }; return
    }
    if (gs.ids[gs.turn] !== pid) throw new Error('Not your turn')
    if (a.type === 'draw') {
      if (gs.drew) throw new Error('You already drew')
      draw(gs, pid, 1); gs.moves++
      const k = hand[hand.length - 1]
      if (k && playable(gs, k)) { gs.drew = true; gs.msg = { pid, text: 'drew a card' } }
      else { gs.msg = { pid, text: 'drew a card and passed' }; step(gs) }
      return
    }
    if (a.type === 'pass') {
      if (!gs.drew) throw new Error('Draw a card first')
      gs.drew = false; gs.moves++; gs.msg = { pid, text: 'passed' }; step(gs); return
    }
    if (a.type !== 'play') return
    const i = hand.findIndex(k => k.id === a.id)
    if (i < 0) throw new Error('That card is not in your hand')
    const k = hand[i]
    if (!playable(gs, k)) throw new Error("That card doesn't match")
    if (gs.drew && i !== hand.length - 1) throw new Error('You can only play the card you just drew')
    if (k.c === 'w' && !COLS.includes(a.color)) throw new Error('Pick a colour')

    hand.splice(i, 1)
    gs.pile.push(k)
    gs.color = k.c === 'w' ? a.color : k.c
    gs.drew = false; gs.moves++
    let text = `played ${k.c === 'w' ? '' : COLOR_NAME[k.c] + ' '}${k.v === 'wild' ? 'Wild' : LABEL[k.v] ?? k.v}${k.c === 'w' ? ` → ${COLOR_NAME[a.color]}` : ''}`
    if (!hand.length) {
      let sum = 0
      for (const id of gs.ids) if (id !== pid) sum += gs.hands[id].reduce((s: number, c: Card) => s + value(c), 0)
      gs.over = true; gs.result = { winner: pid, pts: { [pid]: sum } }; gs.msg = { pid, text }
      return
    }
    if (hand.length === 1 && !gs.called[pid]) { draw(gs, pid, 2); text += ', but forgot to call last card (+2)' }
    gs.called[pid] = false
    if (k.v === 'rev') { gs.dir *= -1; step(gs, gs.ids.length === 2 ? 2 : 1) }
    else if (k.v === 'skip') step(gs, 2)
    else if (k.v === '+2' || k.v === '+4') { step(gs); draw(gs, gs.ids[gs.turn], k.v === '+2' ? 2 : 4); step(gs) }
    else step(gs)
    gs.msg = { pid, text }
  },
  leave(gs, pid) {
    gs.deck.unshift(...(gs.hands[pid] ?? []))
    delete gs.hands[pid]
    if (gs.ids[gs.turn] === pid) gs.drew = false
    dropTurn(gs, pid)
  },
  view: (gs, pid) => ({
    ...gs,
    hands: { [pid]: gs.hands[pid] ?? [] },
    counts: Object.fromEntries(gs.ids.map((id: string) => [id, gs.hands[id].length])),
    deck: gs.deck.length,
    pile: gs.pile.slice(-1),
  }),
  Comp: Table,
}
