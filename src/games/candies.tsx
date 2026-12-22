// Candy sprites for Sugar Rush, cut from the user's own "Sweet Confection" art sheet (public/candies/).
// <Candy c={0..5} /> for a colour, c = -1 for the colour bomb (prism sugar-core).
// Main colour of each candy, used for the crush shards.
export const CANDY_COLOR = [
  '#e8283c', // ruby heart gem
  '#ffb300', // citrus twirl
  '#8fbf5a', // matcha shell
  '#3aa0e8', // blueberry pillow
  '#6b3fc4', // galaxy bonbon
  '#f47aa8', // berry blossom
]
const src = (c: number) => `/candies/${c < 0 ? 'bomb' : 'c' + c}.png`
export const Candy = ({ c }: { c: number }) => <img src={src(c)} alt="" draggable={false} />
