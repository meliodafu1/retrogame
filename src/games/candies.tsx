// Original candy artwork for Sugar Rush, drawn as SVG (no downloaded assets).
// Render <CandyDefs/> once on a page, then show a candy with <Candy c={0..5 or -1 for the bomb} />.
// Each candy: dark outline, top-lit body gradient, a glow from inside (translucent jelly look), rim light, glossy highlight.
const COL = [ // light, mid, dark, outline
  ['#ffb3c1', '#ff2d55', '#a3002a', '#5c0018'], // strawberry wrapped sweet
  ['#fff59e', '#ffcc00', '#c77700', '#6b3d00'], // lemon drop
  ['#c8ffb0', '#2fd35a', '#0f7a2c', '#073d16'], // mint gumdrop
  ['#b8e4ff', '#1e90ff', '#0b3fa8', '#061f5c'], // blueberry jellybean
  ['#f5c2ff', '#c133ff', '#6a0dad', '#36025c'], // grape swirl
  ['#ffd9b0', '#ff8a1f', '#c24a00', '#5e2300'], // orange heart gummy
]
export const CANDY_COLOR = COL.map(c => c[1])
const SHAPE = [
  'M21 50 a29 26 0 1 0 58 0 a29 26 0 1 0 -58 0 Z',
  'M50 9 Q54 9 58 11 L84 26 Q88 29 88 34 L88 66 Q88 71 84 74 L58 89 Q50 93 42 89 L16 74 Q12 71 12 66 L12 34 Q12 29 16 26 L42 11 Q46 9 50 9 Z',
  'M14 78 Q12 20 50 16 Q88 20 86 78 Q50 92 14 78 Z',
  'M24 32 C36 12 76 12 85 36 C94 60 78 88 52 82 C38 79 40 66 28 64 C12 61 13 44 24 32 Z',
  'M14 50 a36 36 0 1 0 72 0 a36 36 0 1 0 -72 0 Z',
  'M50 87 C20 67 7 49 15 32 C23 15 44 17 50 33 C56 17 77 15 85 32 C93 49 80 67 50 87 Z',
]
// extra details drawn behind (b) or on top (t) of the body
const EXTRA: Record<number, { b?: JSX.Element; t?: JSX.Element }> = {
  0: {
    b: <path d="M26 50 L6 31 Q0 50 6 69 Z M74 50 L94 31 Q100 50 94 69 Z" fill="url(#sb0)" stroke="#5c0018" strokeWidth="4" strokeLinejoin="round" />,
    t: <path d="M10 40 L20 48 M10 60 L20 52 M90 40 L80 48 M90 60 L80 52" stroke="#fff" strokeOpacity=".45" strokeWidth="2.5" strokeLinecap="round" />,
  },
  1: { t: <path d="M50 50 L50 90 M50 50 L13 32 M50 50 L87 32" stroke="#fff" strokeOpacity=".25" strokeWidth="2.5" /> },
  2: { t: <>{[[30, 52], [44, 42], [60, 54], [70, 38], [38, 68], [56, 72], [73, 64], [24, 66], [50, 30]].map(([x, y]) => <circle key={x * 100 + y} cx={x} cy={y} r="2.8" fill="#fff" opacity=".85" />)}</> },
  4: { t: <g stroke="#fff" strokeOpacity=".55" strokeWidth="6" fill="none" strokeLinecap="round">{[0, 90, 180, 270].map(r => <path key={r} d="M50 50 C50 36 60 24 76 26" transform={`rotate(${r} 50 50)`} />)}</g> },
}

export function CandyDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <linearGradient id="shl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        {COL.map(([l, m, d], i) => (
          <g key={i}>
            <linearGradient id={`sb${i}`} x1="0" y1="0" x2=".3" y2="1">
              <stop offset="0" stopColor={l} /><stop offset=".35" stopColor={m} /><stop offset="1" stopColor={d} />
            </linearGradient>
            <radialGradient id={`sw${i}`} cx="50%" cy="78%" r="55%">
              <stop offset="0" stopColor={l} stopOpacity=".85" /><stop offset=".6" stopColor={m} stopOpacity=".25" /><stop offset="1" stopColor={m} stopOpacity="0" />
            </radialGradient>
          </g>
        ))}
        {SHAPE.map((d, i) => (
          <symbol key={i} id={`sc${i}`} viewBox="0 0 100 100">
            {EXTRA[i]?.b}
            <path d={d} fill={`url(#sb${i})`} stroke={COL[i][3]} strokeWidth="4" strokeLinejoin="round" />
            <path d={d} fill={`url(#sw${i})`} />
            <path d={d} fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="2" transform="translate(50 50) scale(.86) translate(-50 -50)" />
            {EXTRA[i]?.t}
            <ellipse cx="40" cy="30" rx="17" ry="8" fill="url(#shl)" transform="rotate(-20 40 30)" />
            <circle cx="68" cy="66" r="3" fill="#fff" opacity=".7" />
          </symbol>
        ))}
        <symbol id="scb" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="40" fill="#f5c58b" stroke="#6b3d00" strokeWidth="4" />
          <path d="M50 14 C64 14 70 20 78 22 C88 28 86 40 88 50 C88 64 84 70 78 78 C70 86 60 86 50 86 C38 86 28 84 22 78 C14 70 12 60 12 50 C12 40 16 30 22 22 C30 16 38 14 50 14 Z" fill="#ff4f9a" />
          <path d="M50 14 C64 14 70 20 78 22 C88 28 86 40 88 50" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="3" />
          <circle cx="50" cy="50" r="12" fill="#2a1240" stroke="#6b3d00" strokeWidth="3" />
          {[['#facc15', 30, 28, 20], ['#22d3ee', 62, 26, -30], ['#4ade80', 74, 46, 60], ['#fff', 70, 68, 10], ['#a855f7', 44, 74, -50], ['#3b82f6', 26, 62, 35], ['#fde047', 24, 44, -70], ['#fff', 46, 24, 80], ['#4ade80', 56, 76, 20], ['#22d3ee', 78, 58, -10]].map(([c, x, y, r]) =>
            <rect key={`${x}-${y}`} x={+x - 5} y={+y - 1.8} width="10" height="3.6" rx="1.8" fill={c as string} transform={`rotate(${r} ${x} ${y})`} />)}
          <ellipse cx="34" cy="28" rx="12" ry="5" fill="url(#shl)" transform="rotate(-30 34 28)" />
        </symbol>
      </defs>
    </svg>
  )
}

export const Candy = ({ c }: { c: number }) => <svg viewBox="0 0 100 100"><use href={`#sc${c < 0 ? 'b' : c}`} /></svg>
