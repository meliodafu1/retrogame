// Rules self-check: npm run test  (bundles with esbuild, runs in node)
import './stub'
import assert from 'node:assert/strict'
import { scoreMove } from '../src/games/words'
import { cards } from '../src/games/cards'
import { ladders } from '../src/games/ladders'
import { blocks } from '../src/games/blocks'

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
console.log('all checks passed')
