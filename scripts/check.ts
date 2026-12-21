// Rules self-check: npm run test  (bundles with esbuild, runs in node)
import './stub'
import assert from 'node:assert/strict'
import { scoreMove } from '../src/games/words'
import { cards } from '../src/games/cards'
import { ladders } from '../src/games/ladders'
import { blocks } from '../src/games/blocks'
import { sweets } from '../src/games/sweets'
import * as E from '../src/games/sweets-engine'

const dict = new Set(['CAT', 'CATS', 'AT', 'TA', 'ACT'])
const empty = Array(225).fill(null)
// first word must cover the centre: CAT across row 7 cols 6-8, C on 2L? (7,6)? no; centre 112 = 2W
const r = scoreMove(empty, [{ i: 111, l: 'C' }, { i: 112, l: 'A' }, { i: 113, l: 'T' }], dict)
assert.deepEqual(r.words, ['CAT']); assert.equal(r.total, (3 + 1 + 1) * 2)
assert.throws(() => scoreMove(empty, [{ i: 0, l: 'C' }, { i: 1, l: 'A' }, { i: 2, l: 'T' }], dict), /centre/)
assert.throws(() => scoreMove(empty, [{ i: 111, l: 'C' }, { i: 113, l: 'T' }], dict), /gaps|word/)
assert.throws(() => scoreMove(empty, [{ i: 111, l: 'X' }, { i: 112, l: 'Q' }], dict), /dictionary/)
const b2 = [...empty]; b2[111] = 'C'; b2[112] = 'A'; b2[113] = 'T'
const r2 = scoreMove(b2, [{ i: 114, l: 'S', blank: true }], dict) // blank S extends CAT -> CATS
assert.deepEqual(r2.words, ['CATS']); assert.equal(r2.total, 5)
assert.throws(() => scoreMove(b2, [{ i: 0, l: 'A' }, { i: 1, l: 'T' }], dict), /connect/)

// cards: deal, play a matching card, turn advances; wrong turn rejected
const ps = [{ id: 'a', name: 'A', color: '' }, { id: 'b', name: 'B', color: '' }, { id: 'c', name: 'C', color: '' }]
const gs = cards.init(ps)
assert.equal(gs.hands.a.length, 7); assert.equal(gs.deck.length, 108 - 21 - 1)
assert.throws(() => cards.act(gs, 'b', { type: 'play', id: gs.hands.b[0].id }), /turn/)
gs.hands.a.push({ id: 999, c: gs.color, v: '5' })
cards.act(gs, 'a', { type: 'play', id: 999 })
assert.equal(gs.turn, 1); assert.equal(gs.pile.at(-1).id, 999)
gs.hands.b.push({ id: 998, c: 'w', v: '+4' })
cards.act(gs, 'b', { type: 'play', id: 998, color: 'g' })
assert.equal(gs.color, 'g'); assert.equal(gs.hands.c.length, 11); assert.equal(gs.turn, 0) // c drew 4 & skipped
const v = cards.view!(gs, 'a'); assert.equal(Object.keys(v.hands).join(), 'a'); assert.equal(typeof v.deck, 'number')
cards.leave(gs, 'b'); assert.deepEqual(gs.ids, ['a', 'c'])

// ladders: leave down to one player ends the game
const lg = ladders.init(ps.slice(0, 2)); ladders.leave(lg, 'b'); assert.ok(lg.over); assert.equal(lg.result.winner, 'a')
// blocks: last one standing wins
const bg = blocks.init(ps)
blocks.act(bg, 'a', { type: 'board', cells: '', score: 0, lines: 3, dead: true })
assert.ok(!bg.over)
blocks.act(bg, 'b', { type: 'attack', n: 2 }); assert.equal(bg.p.c.garb, 2)
blocks.act(bg, 'b', { type: 'board', cells: '', score: 0, lines: 1, dead: true })
assert.ok(bg.over); assert.equal(bg.result.winner, 'c')

// sweets: build a board from rows of colour digits ('.' = crate), then check matches, specials, goals
const board = (rows: string[], lv = E.mk(1, 5, 99999)) => {
  const g = E.newGame(lv, 1)
  rows.join('').split('').forEach((ch, i) => {
    g.cells[i] = ch === '.' ? null : { id: 1000 + i, c: +ch, s: '' }
    g.crate[i] = ch === '.' ? 1 : 0
  })
  return g
}
const filler = ['01234012', '12340123', '23401234', '34012340', '40123401', '01234012', '12340123']
{ // fresh boards: no ready-made lines, always a move, same seed = same board
  const a = E.newGame(E.levelFor(57), 5), b = E.newGame(E.levelFor(57), 5)
  assert.equal(E.runs(a).length, 0); assert.ok(E.findMove(a)); assert.deepEqual(a.cells, b.cells)
  assert.deepEqual(E.levelFor(57), E.levelFor(57)); assert.ok(E.levelFor(5000).moves >= 10)
}
{ // illegal swap changes nothing and costs no move
  const g = board(['01234012', ...filler]), before = JSON.stringify(g.cells)
  assert.equal(E.move(g, 0, 1), false); assert.equal(JSON.stringify(g.cells), before); assert.equal(g.moves, g.lv.moves)
}
{ // plain 3-match: (2,1) swaps up into row 0 -> 0 0 0; jelly under it peels, one move spent
  const g = board(['00123412', '01034012', ...filler.slice(1)])
  g.jelly[0] = 1
  assert.equal(E.move(g, 2, 10), true)
  assert.equal(g.moves, g.lv.moves - 1); assert.ok(g.got[0] >= 3); assert.equal(g.jelly[0], 0)
  assert.equal(E.runs(g).length, 0) // cascades settled
}
const sp = (rows: string[], a: number, b: number) => {
  const g = board(rows)
  const made: string[] = []
  assert.ok(E.move(g, a, b, f => f.cells.forEach(k => k?.s && !made.includes(k.s) && made.push(k.s))))
  return made
}
assert.ok(sp(['00103412', '01034012', ...filler.slice(1)], 2, 10).some(s => s === 'h' || s === 'v'), '4 in a row -> striped')
assert.ok(sp(['00100412', '01034012', ...filler.slice(1)], 2, 10).includes('b'), '5 in a row -> colour bomb')
assert.ok(sp(['00104412', '01034012', '12040123', ...filler.slice(2)], 2, 3).includes('w'), 'L shape -> wrapped')
{ // colour bomb + candy clears that colour
  const g = board(['01234012', ...filler])
  g.cells[0] = { id: 1, c: -1, s: 'b' }
  const reds = g.cells.filter(k => k?.c === 1).length
  assert.ok(E.move(g, 0, 1)); assert.ok(g.got[1] >= reds)
}
{ // crates crack when a neighbour is cleared, and score/jelly goals report progress
  const lv = E.mk(1, 5, 0, '', 'bar')
  const g = E.newGame(lv, 3)
  assert.equal(E.goals(g)[0].kind, 'k'); assert.equal(E.progress(g), 0)
  for (let t = 0; t < 200 && !g.done; t++) { const m = E.findMove(g)!; E.move(g, m[0], m[1]) }
  assert.ok(E.progress(g) > 0)
}
{ // saves: per name, codes round-trip, junk is rejected
  let sv = E.loadSave('Maya'); assert.equal(E.top(sv), 1)
  sv = E.record(sv, 1, 2, 5000); sv = E.record(sv, 2, 3, 8000); sv = E.record(sv, 1, 1, 100)
  assert.deepEqual(sv, { s: '23', b: [5000, 8000] }); assert.equal(E.top(sv), 3)
  assert.deepEqual(E.record(sv, 9, 3, 1), sv) // can't skip ahead
  E.storeSave('Maya', sv)
  assert.deepEqual(E.loadSave('maya'), sv); assert.equal(E.top(E.loadSave('Leo')), 1)
  assert.deepEqual(E.fromCode(E.toCode(sv)), sv)
  assert.throws(() => E.fromCode('hello'), /save code/); assert.throws(() => E.fromCode('SR-' + btoa('{"s":"9"}')), /damaged/)
}
{ // race: first to finish wins at once; otherwise closest to the goal
  const rg = sweets.init(ps, { diff: 'hard' })
  assert.equal(rg.diff, 'hard'); assert.equal(sweets.init(ps, { diff: 'nope' }).diff, 'easy')
  sweets.act(rg, 'a', { type: 'prog', prog: 0.5, score: 900, moves: 3, done: false })
  sweets.act(rg, 'b', { type: 'prog', prog: 1, score: 400, moves: 2, done: true, won: true })
  assert.ok(rg.over); assert.equal(rg.result.winner, 'b')
  const r2 = sweets.init(ps.slice(0, 2), { diff: 'easy' })
  sweets.act(r2, 'a', { type: 'prog', prog: 0.7, score: 100, moves: 0, done: true })
  assert.ok(!r2.over)
  sweets.act(r2, 'b', { type: 'prog', prog: 0.4, score: 9000, moves: 0, done: true })
  assert.ok(r2.over); assert.equal(r2.result.winner, 'a')
}
console.log('all checks passed')
