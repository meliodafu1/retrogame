// Sugar Rush: match-3 engine, levels and save codes. Pure logic, no React, so `npm test` can run it in node.
import { rng } from '../util'

export const N = 8, SZ = N * N
export type Sp = '' | 'h' | 'v' | 'w' | 'b' // h/v striped (clears row/column), w wrapped (3x3), b colour bomb
export type Candy = { id: number; c: number; s: Sp } // bombs have c = -1
export type Level = { n: number; moves: number; colors: number; target: number; collect: [number, number][]; jelly: number[]; crate: number[] }
export type Pop = { i: number; k: Candy }
export type Frame = { cells: (Candy | null)[]; jelly: number[]; crate: number[]; pop: Pop[]; drop: Record<number, number>; score: number; moves: number; got: number[] }
export type Game = {
  lv: Level; seed: number; nid: number; cells: (Candy | null)[]; jelly: number[]; crate: number[]
  drop: Record<number, number>; moves: number; score: number; got: number[]; won: boolean; done: boolean
}

// mulberry32 kept on the game object so a Game stays plain JSON (cloneable for tests and bots)
function rand(g: Game) {
  g.seed = (g.seed + 0x6d2b79f5) | 0
  let t = Math.imul(g.seed ^ (g.seed >>> 15), 1 | g.seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const xy = (i: number) => [i % N, Math.floor(i / N)]
export const adj = (a: number, b: number) => {
  const [ax, ay] = xy(a), [bx, by] = xy(b)
  return Math.abs(ax - bx) + Math.abs(ay - by) === 1
}
const nbrs = (i: number) => {
  const [x, y] = xy(i)
  return [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([a, b]) => a >= 0 && a < N && b >= 0 && b < N).map(([a, b]) => b * N + a)
}
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0)
const spawn = (g: Game): Candy => ({ id: g.nid++, c: Math.floor(rand(g) * g.lv.colors), s: '' })
const swapCells = (g: Game, a: number, b: number) => { [g.cells[a], g.cells[b]] = [g.cells[b], g.cells[a]] }
export const snap = (g: Game, pop: Pop[] = []): Frame => ({
  cells: g.cells.slice(), jelly: g.jelly.slice(), crate: g.crate.slice(), pop, drop: { ...g.drop }, score: g.score, moves: g.moves, got: g.got.slice(),
})

export function newGame(lv: Level, seed: number): Game {
  const g: Game = {
    lv, seed, nid: 1, cells: Array(SZ).fill(null), jelly: lv.jelly.slice(), crate: lv.crate.slice(),
    drop: {}, moves: lv.moves, score: 0, got: Array(6).fill(0), won: false, done: false,
  }
  fresh(g)
  return g
}

// fill every open cell with colours that make no line of 3, and make sure a move exists
function fresh(g: Game) {
  for (let tries = 0; ; tries++) {
    for (let i = 0; i < SZ; i++) {
      if (g.crate[i]) { g.cells[i] = null; continue }
      const [x, y] = xy(i), c = (j: number) => g.cells[j]?.c
      let k: Candy
      do k = spawn(g)
      while ((x > 1 && c(i - 1) === k.c && c(i - 2) === k.c) || (y > 1 && c(i - N) === k.c && c(i - 2 * N) === k.c))
      g.cells[i] = k
    }
    if (findMove(g) || tries > 50) return
  }
}

type Run = { cells: number[]; h: boolean }
export function runs(g: Game): Run[] {
  const out: Run[] = []
  const col = (i: number) => { const k = g.cells[i]; return k && k.s !== 'b' ? k.c : -1 }
  for (const h of [true, false]) for (let a = 0; a < N; a++) {
    let run: number[] = []
    for (let b = 0; b <= N; b++) {
      const i = b < N ? (h ? a * N + b : b * N + a) : -1
      if (i >= 0 && col(i) >= 0 && run.length && col(run[0]) === col(i)) run.push(i)
      else {
        if (run.length >= 3) out.push({ cells: run, h })
        run = i >= 0 && col(i) >= 0 ? [i] : []
      }
    }
  }
  return out
}

function groups(rs: Run[]) {
  const gs: { cells: Set<number>; runs: Run[] }[] = []
  for (const r of rs) {
    const m = { cells: new Set(r.cells), runs: [r] }
    for (const G of gs.filter(G => r.cells.some(i => G.cells.has(i)))) {
      G.cells.forEach(i => m.cells.add(i)); m.runs.push(...G.runs); gs.splice(gs.indexOf(G), 1)
    }
    gs.push(m)
  }
  return gs
}

// which special a match group makes, and where it appears
function special(G: { cells: Set<number>; runs: Run[] }, moved: number[]): [number, Sp] | null {
  const long = G.runs.reduce((a, b) => (b.cells.length > a.cells.length ? b : a))
  const hv = G.runs.some(r => r.h) && G.runs.some(r => !r.h)
  const s: Sp = long.cells.length >= 5 ? 'b' : hv ? 'w' : long.cells.length === 4 ? (long.h ? 'v' : 'h') : ''
  if (!s) return null
  const cross = hv ? [...G.cells].find(i => G.runs.filter(r => r.cells.includes(i)).length > 1) : undefined
  return [moved.find(i => G.cells.has(i)) ?? cross ?? long.cells[Math.floor(long.cells.length / 2)], s]
}

function area(g: Game, i: number, k: Candy): number[] {
  const [x, y] = xy(i), all = [...Array(SZ).keys()]
  if (k.s === 'h') return all.filter(j => xy(j)[1] === y)
  if (k.s === 'v') return all.filter(j => xy(j)[0] === x)
  if (k.s === 'w') return all.filter(j => Math.abs(xy(j)[0] - x) <= 1 && Math.abs(xy(j)[1] - y) <= 1)
  // a bomb set off by a blast takes out the most common colour
  const count = Array(6).fill(0)
  for (const c of g.cells) if (c && c.c >= 0) count[c.c]++
  const top = count.indexOf(Math.max(...count))
  return all.filter(j => g.cells[j]?.c === top)
}

// clear cells (chaining any specials hit), score them, peel jelly, crack crates
function blast(g: Game, start: number[], make: Map<number, Candy>, noTrig: Set<number>, mult: number): Pop[] {
  const q = [...start], seen = new Set<number>(), cracked = new Set<number>()
  while (q.length) {
    const i = q.pop()!
    if (seen.has(i)) continue
    seen.add(i)
    if (g.crate[i]) { cracked.add(i); continue }
    const k = g.cells[i]
    if (!k) continue
    for (const j of nbrs(i)) if (g.crate[j]) cracked.add(j)
    if (k.s && !noTrig.has(i)) q.push(...area(g, i, k))
  }
  const pops: Pop[] = []
  for (const i of seen) {
    const k = g.cells[i]
    if (!k) continue
    pops.push({ i, k })
    if (k.c >= 0) g.got[k.c]++
    g.score += (k.s ? 60 : 20) * mult
    if (g.jelly[i]) { g.jelly[i]--; g.score += 40 }
    g.cells[i] = make.get(i) ?? null
  }
  for (const j of cracked) { g.crate[j]--; g.score += 40 }
  return pops
}

// candies fall inside each column segment between crates; new ones drop in from the top of the segment
// ponytail: segments under a crate refill in place instead of sliding diagonally like the classic games
function gravity(g: Game) {
  g.drop = {}
  for (let x = 0; x < N; x++) {
    let y = N - 1
    while (y >= 0) {
      if (g.crate[y * N + x]) { y--; continue }
      let top = y
      while (top > 0 && !g.crate[(top - 1) * N + x]) top--
      const ks: Candy[] = []
      for (let r = y; r >= top; r--) { const k = g.cells[r * N + x]; if (k) ks.push(k) }
      const empty = y - top + 1 - ks.length
      for (let r = y, j = 0; r >= top; r--, j++) {
        if (j < ks.length) g.cells[r * N + x] = ks[j]
        else { const k = spawn(g); g.cells[r * N + x] = k; g.drop[k.id] = empty }
      }
      y = top - 1
    }
  }
}

// two specials swapped together (or a bomb with anything): returns the cells to blast
function combo(g: Game, p1: number, k1: Candy, p2: number, k2: Candy, noTrig: Set<number>): number[] {
  if (k1.s !== 'b' && k2.s === 'b') [p1, k1, p2, k2] = [p2, k2, p1, k1]
  noTrig.add(p1); noTrig.add(p2)
  const all = [...Array(SZ).keys()]
  if (k1.s === 'b') {
    if (k2.s === 'b') return all
    const hit = all.filter(i => g.cells[i] && g.cells[i]!.s !== 'b' && g.cells[i]!.c === k2.c)
    if (k2.s) { // every candy of that colour becomes the same kind of special and goes off
      for (const i of hit) g.cells[i] = { ...g.cells[i]!, s: k2.s === 'w' ? 'w' : rand(g) < 0.5 ? 'h' : 'v' }
      noTrig.delete(p2)
    }
    return [p1, ...hit]
  }
  const [x, y] = xy(p1), r = k1.s === 'w' && k2.s === 'w' ? 2 : k1.s === 'w' || k2.s === 'w' ? 1 : 0
  if (r === 2) return all.filter(j => Math.abs(xy(j)[0] - x) <= 2 && Math.abs(xy(j)[1] - y) <= 2)
  return all.filter(j => Math.abs(xy(j)[0] - x) <= r || Math.abs(xy(j)[1] - y) <= r)
}

export function findMove(g: Game): [number, number] | null {
  for (let i = 0; i < SZ; i++) for (const j of [i + 1, i + N]) {
    if (j >= SZ || (j === i + 1 && j % N === 0)) continue
    const a = g.cells[i], b = g.cells[j]
    if (!a || !b) continue
    if (a.s === 'b' || b.s === 'b' || (a.s && b.s)) return [i, j]
    swapCells(g, i, j)
    const ok = runs(g).length > 0
    swapCells(g, i, j)
    if (ok) return [i, j]
  }
  return null
}

function reshuffle(g: Game) {
  const idx = [...Array(SZ).keys()].filter(i => g.cells[i])
  for (let t = 0; t < 60; t++) {
    const ks = idx.map(i => g.cells[i]!)
    for (let a = ks.length - 1; a > 0; a--) { const b = Math.floor(rand(g) * (a + 1)); [ks[a], ks[b]] = [ks[b], ks[a]] }
    idx.forEach((i, n) => (g.cells[i] = ks[n]))
    if (!runs(g).length && findMove(g)) return
  }
  fresh(g)
}

// Make a move. `out` gets one frame per animation step. Returns false (board unchanged) for an illegal swap.
export function move(g: Game, a: number, b: number, out: (f: Frame) => void = () => {}): boolean {
  if (g.done || !adj(a, b) || !g.cells[a] || !g.cells[b]) return false
  g.drop = {}
  swapCells(g, a, b)
  out(snap(g))
  const ka = g.cells[b]!, kb = g.cells[a]!
  const noTrig = new Set<number>()
  let start: number[] | null = null
  if (ka.s === 'b' || kb.s === 'b' || (ka.s && kb.s)) start = combo(g, b, ka, a, kb, noTrig)
  else if (!runs(g).length) { swapCells(g, a, b); out(snap(g)); return false }
  g.moves--
  let mult = 1, moved = [a, b]
  if (start) { out(snap(g, blast(g, start, new Map(), noTrig, mult++))); gravity(g); out(snap(g)) }
  for (;;) {
    const gr = groups(runs(g))
    if (!gr.length) break
    const make = new Map<number, Candy>(), all: number[] = []
    for (const G of gr) {
      all.push(...G.cells)
      const sp = special(G, moved)
      if (sp) make.set(sp[0], { id: g.nid++, c: sp[1] === 'b' ? -1 : g.cells[sp[0]]!.c, s: sp[1] })
    }
    out(snap(g, blast(g, all, make, new Set(), mult++)))
    gravity(g)
    out(snap(g))
    moved = []
  }
  if (goals(g).every(o => o.have >= o.need)) {
    g.won = g.done = true
    g.score += g.moves * 250 // leftover moves turn into bonus points
  } else if (g.moves <= 0) g.done = true
  else if (!findMove(g)) { reshuffle(g); g.drop = {}; out(snap(g)) }
  out(snap(g))
  return true
}

export type Goal = { kind: 'c' | 'j' | 'k' | 's'; c?: number; have: number; need: number }
export function goals(s: { lv: Level; got: number[]; jelly: number[]; crate: number[]; score: number }): Goal[] {
  const out: Goal[] = []
  for (const [c, n] of s.lv.collect) out.push({ kind: 'c', c, have: Math.min(n, s.got[c]), need: n })
  const J = sum(s.lv.jelly), K = sum(s.lv.crate)
  if (J) out.push({ kind: 'j', have: J - sum(s.jelly), need: J })
  if (K) out.push({ kind: 'k', have: K - sum(s.crate), need: K })
  if (!out.length) out.push({ kind: 's', have: Math.min(s.score, s.lv.target), need: s.lv.target })
  return out
}
export const progress = (g: Game) => { const o = goals(g); return sum(o.map(x => x.have / x.need)) / o.length }
export const stars = (g: Game) => (g.won ? 1 + +(g.score >= g.lv.target * 1.5) + +(g.score >= g.lv.target * 2.2) : 0)

// ---------- levels ----------
const SHAPE: Record<string, (x: number, y: number) => boolean> = {
  mid: (x, y) => x > 1 && x < 6 && y > 1 && y < 6,
  ring: (x, y) => (x === 1 || x === 6 || y === 1 || y === 6) && x > 0 && x < 7 && y > 0 && y < 7,
  x: (x, y) => x === y || x === 7 - y,
  rows: (_, y) => y === 3 || y === 4,
  cols: x => x === 3 || x === 4,
  corners: (x, y) => (x < 2 || x > 5) && (y < 2 || y > 5),
  diamond: (x, y) => Math.abs(x - 3.5) + Math.abs(y - 3.5) <= 3,
  bottom: (_, y) => y >= 5,
  all: () => true,
  pillars: (x, y) => (x === 1 || x === 6) && (y === 3 || y === 4),
  bar: (x, y) => y === 4 && x > 1 && x < 6,
  dots: (x, y) => (x === 2 || x === 5) && (y === 2 || y === 5),
  box: (x, y) => (x === 2 || x === 5 || y === 2 || y === 5) && x > 1 && x < 6 && y > 1 && y < 6,
}
// 'mid' = one layer, 'mid2' = two layers
const mask = (name: string) => {
  const f = SHAPE[name.replace(/\d$/, '')], n = name.endsWith('2') ? 2 : 1
  return [...Array(SZ).keys()].map(i => (f && f(xy(i)[0], xy(i)[1]) ? n : 0))
}
// Median moves a casual player needed for each goal in bot tests (5 colours): [1 layer, 2 layers].
// A level's move limit is that estimate times a slack that shrinks as levels go up.
const JCOST: Record<string, number[]> = { mid: [9, 16], ring: [13, 19], x: [18, 36], rows: [14, 23], cols: [9, 15], corners: [22, 36], diamond: [9, 16], bottom: [17, 33], all: [27, 30] }
const KCOST: Record<string, number[]> = { pillars: [6, 7], bar: [3, 6], dots: [5, 6], corners: [17, 26], box: [5, 12] }
const cost = (t: Record<string, number[]>, name: string) => (name ? t[name.replace(/2$/, '')][+name.endsWith('2')] : 0)
function est(colors: number, score: number, jelly: string, crate: string, collect: [number, number][]) {
  const parts = [cost(JCOST, jelly), cost(KCOST, crate), ...collect.map(([, n]) => n / 2.5)].filter(Boolean) // ~2.5 of one colour per move
  if (!parts.length) parts.push(score / 830) // ~830 points per move
  return Math.max(...parts) * (parts.length > 1 ? 1.25 : 1) * ({ 4: 0.4, 5: 1, 6: 2.2 }[colors] ?? 1)
}
export function mk(n: number, colors: number, score: number, jelly = '', crate = '', collect: [number, number][] = [], moves?: number): Level {
  const k = mask(crate), j = mask(jelly).map((v, i) => (k[i] ? 0 : v)), e = est(colors, score, jelly, crate, collect)
  return {
    n, colors, collect, jelly: j, crate: k,
    moves: moves ?? Math.min(45, Math.max(10, Math.round(e * (1.2 + 0.8 * Math.max(0, 1 - n / 100))))),
    target: score || Math.max(500, Math.round((e * 580) / 50) * 50), // score goal, or the 1-star line for stars
  }
}

// [colours, score goal (0 = none), jelly shape, crate shape, collect [colour, count]...]
type Spec = [number, number, string?, string?, [number, number][]?]
const HAND: Spec[] = [
  [4, 3000], [4, 0, 'mid'], [4, 0, '', '', [[0, 25]]], [5, 6000], [5, 0, '', 'bar'],
  [5, 0, 'cols'], [5, 0, '', '', [[1, 20], [2, 20]]], [5, 0, 'diamond'], [5, 0, 'mid', 'dots'], [5, 9000],
  [5, 0, 'rows'], [5, 0, '', 'pillars2'], [5, 0, 'mid2'], [5, 0, 'ring', '', [[3, 25]]], [5, 0, '', 'box'],
  [5, 0, 'x'], [5, 0, 'cols2', 'bar'], [6, 8000], [5, 0, 'bottom'], [5, 0, 'diamond2', 'dots2'],
  [5, 0, '', '', [[0, 30], [4, 30]]], [5, 0, 'ring2'], [5, 0, 'corners'], [6, 0, '', 'pillars2'], [5, 0, 'x2', 'pillars'],
  [5, 0, 'all'], [6, 0, '', '', [[2, 35]]], [5, 0, 'bottom2', 'bar2'], [5, 0, 'corners2'], [6, 0, 'diamond', 'pillars'],
]

// level 31+ is built from its number, so a level is the same for everyone; difficulty stops growing at 150
function gen(n: number): Level {
  const r = rng(n * 7919 + 17), d = Math.min(n, 150) / 150
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  const kind = pick(['s', 'c', 'j', 'k', 'jk', 'cj', 'ck', 'j', 'k'])
  const colors = !kind.includes('j') && r() < 0.15 + d * 0.35 ? 6 : 5
  let jelly = kind.includes('j') ? pick(Object.keys(JCOST)) : ''
  if (jelly && JCOST[jelly][1] <= 25 && r() < d * 0.6) jelly += '2'
  const crate = kind.includes('k') ? pick(Object.keys(KCOST)) + (r() < d * 0.5 ? '2' : '') : ''
  const collect: [number, number][] = kind.includes('c') ? [[Math.floor(r() * colors), Math.round(20 + 20 * d)]] : []
  if (kind === 'c' && r() < d) collect.push([(collect[0][0] + 1) % colors, Math.round(20 + 15 * d)])
  return mk(n, colors, kind === 's' ? Math.round((6000 + 10000 * d) / 500) * 500 : 0, jelly, crate, collect)
}
export const levelFor = (n: number) => (n <= HAND.length ? mk(n, ...HAND[n - 1]) : gen(n))

// multiplayer races: fixed move limits
export const PRESETS: Record<string, Level> = {
  easy: mk(0, 5, 15000, '', '', [], 30),
  medium: mk(0, 5, 0, 'mid', '', [[0, 25], [3, 25]], 25),
  hard: mk(0, 5, 0, 'ring', 'pillars2', [], 20),
}

// ---------- saves: one per player name, as JSON in localStorage; a save code is that JSON in base64 ----------
export type Save = { s: string; b: number[] } // s[i] = stars on level i+1 ('1'-'3'); b[i] = best score
export const top = (sv: Save) => sv.s.length + 1 // highest unlocked level
const key = (name: string) => 'sweets:' + name.trim().toLowerCase()

export function clean(o: any): Save {
  if (!o || typeof o.s !== 'string' || !/^[123]*$/.test(o.s) || o.s.length > 100000 || !Array.isArray(o.b)) throw new Error('bad save')
  return { s: o.s, b: o.s.split('').map((_: string, i: number) => Math.max(0, Math.floor(+o.b[i] || 0))) }
}
export function loadSave(name: string): Save {
  try { return clean(JSON.parse(localStorage.getItem(key(name)) ?? '')) } catch { return { s: '', b: [] } }
}
export const storeSave = (name: string, sv: Save) => localStorage.setItem(key(name), JSON.stringify(sv))
export function record(sv: Save, n: number, st: number, score: number): Save {
  if (n > top(sv) || st < 1) return sv
  const s = sv.s.split(''), b = sv.b.slice()
  s[n - 1] = String(Math.max(st, +(s[n - 1] ?? 0)))
  b[n - 1] = Math.max(score, b[n - 1] ?? 0)
  return { s: s.join(''), b }
}
export const toCode = (sv: Save) => 'SR-' + btoa(JSON.stringify(sv))
export function fromCode(code: string): Save {
  const t = code.trim()
  if (!t.startsWith('SR-')) throw new Error("That doesn't look like a save code")
  try { return clean(JSON.parse(atob(t.slice(3)))) } catch { throw new Error('That save code is damaged or incomplete') }
}
