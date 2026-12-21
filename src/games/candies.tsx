// Original candy artwork for Sugar Rush, drawn as SVG (no downloaded assets).
// Render <CandyDefs/> once on a page, then show a candy with <Candy c={0..5 or -1 for the bomb} />.
const GRAD = [ // light, mid, dark
  ['#ffc2c2', '#f43f5e', '#9f1239'], // strawberry wrapped sweet
  ['#fff7b0', '#facc15', '#b45309'], // lemon drop
  ['#d9ffc2', '#4ade80', '#15803d'], // mint gumdrop
  ['#c7e3ff', '#3b82f6', '#1e3a8a'], // blueberry jellybean
  ['#f3d1ff', '#c026d3', '#701a75'], // grape swirl
  ['#ffe0c2', '#fb923c', '#c2410c'], // orange heart gummy
]
const shine = <ellipse cx="38" cy="32" rx="13" ry="7" fill="#fff" opacity=".65" transform="rotate(-25 38 32)" />

export function CandyDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        {GRAD.map(([a, b, c], i) => (
          <radialGradient key={i} id={`sg${i}`} cx="38%" cy="30%" r="75%">
            <stop offset="0" stopColor={a} /><stop offset=".5" stopColor={b} /><stop offset="1" stopColor={c} />
          </radialGradient>
        ))}
        <symbol id="sc0" viewBox="0 0 100 100">
          <path d="M26 50 L5 33 Q1 50 5 67 Z M74 50 L95 33 Q99 50 95 67 Z" fill="url(#sg0)" stroke="#881337" strokeWidth="2.5" strokeLinejoin="round" />
          <ellipse cx="50" cy="50" rx="29" ry="26" fill="url(#sg0)" stroke="#881337" strokeWidth="2.5" />
          <path d="M33 62 Q50 72 67 62" stroke="#fff" strokeOpacity=".35" strokeWidth="4" fill="none" strokeLinecap="round" />{shine}
        </symbol>
        <symbol id="sc1" viewBox="0 0 100 100">
          <path d="M50 10 L86 30 L86 70 L50 90 L14 70 L14 30 Z" fill="url(#sg1)" stroke="#92400e" strokeWidth="3" strokeLinejoin="round" />
          <path d="M50 10 L86 30 L50 46 L14 30 Z" fill="#fff" opacity=".35" />
          <path d="M50 46 L50 90" stroke="#92400e" strokeOpacity=".25" strokeWidth="2" />{shine}
        </symbol>
        <symbol id="sc2" viewBox="0 0 100 100">
          <path d="M16 80 Q14 20 50 18 Q86 20 84 80 Q50 90 16 80 Z" fill="url(#sg2)" stroke="#14532d" strokeWidth="3" strokeLinejoin="round" />
          {[[30, 50], [44, 40], [60, 52], [68, 36], [38, 66], [56, 70], [72, 64], [26, 70]].map(([x, y]) => <circle key={x + '' + y} cx={x} cy={y} r="2.6" fill="#fff" opacity=".8" />)}
          {shine}
        </symbol>
        <symbol id="sc3" viewBox="0 0 100 100">
          <path d="M24 32 C36 12 76 12 85 36 C94 60 78 88 52 82 C38 79 40 66 28 64 C12 61 13 44 24 32 Z" fill="url(#sg3)" stroke="#1e3a8a" strokeWidth="3" />
          {shine}
        </symbol>
        <symbol id="sc4" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="36" fill="url(#sg4)" stroke="#581c87" strokeWidth="3" />
          <path d="M50 50 m0 -5 a5 5 0 1 1 -5 5 a10 10 0 1 1 10 10 a15 15 0 1 1 -15 -15 a20 20 0 1 1 20 20 a25 25 0 1 1 -25 -25" stroke="#fff" strokeOpacity=".75" strokeWidth="5" fill="none" strokeLinecap="round" />
          {shine}
        </symbol>
        <symbol id="sc5" viewBox="0 0 100 100">
          <path d="M50 86 C20 66 8 48 16 32 C24 16 44 18 50 34 C56 18 76 16 84 32 C92 48 80 66 50 86 Z" fill="url(#sg5)" stroke="#9a3412" strokeWidth="3" strokeLinejoin="round" />
          {shine}
        </symbol>
        <symbol id="scb" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="40" fill="#f5c58b" stroke="#92400e" strokeWidth="3" />
          <path d="M50 14 C64 14 70 20 78 22 C88 28 86 40 88 50 C88 64 84 70 78 78 C70 86 60 86 50 86 C38 86 28 84 22 78 C14 70 12 60 12 50 C12 40 16 30 22 22 C30 16 38 14 50 14 Z" fill="#ff5fa2" />
          <circle cx="50" cy="50" r="12" fill="#2a1240" stroke="#92400e" strokeWidth="3" />
          {[['#facc15', 30, 28, 20], ['#22d3ee', 62, 26, -30], ['#4ade80', 74, 46, 60], ['#fff', 70, 68, 10], ['#a855f7', 44, 74, -50], ['#3b82f6', 26, 62, 35], ['#fde047', 24, 44, -70], ['#fff', 46, 24, 80], ['#4ade80', 56, 76, 20], ['#22d3ee', 78, 58, -10]].map(([c, x, y, r]) =>
            <rect key={`${x}-${y}`} x={+x - 5} y={+y - 1.8} width="10" height="3.6" rx="1.8" fill={c as string} transform={`rotate(${r} ${x} ${y})`} />)}
          <ellipse cx="34" cy="30" rx="10" ry="5" fill="#fff" opacity=".45" transform="rotate(-30 34 30)" />
        </symbol>
      </defs>
    </svg>
  )
}

export const Candy = ({ c }: { c: number }) => <svg viewBox="0 0 100 100"><use href={`#sc${c < 0 ? 'b' : c}`} /></svg>
