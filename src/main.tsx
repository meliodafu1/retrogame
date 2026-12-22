import { createRoot } from 'react-dom/client'
import App from './App'
import './style.css'
import { sfx, startMusic } from './util'

// Browsers only allow audio after a user gesture: start the music on the first one.
addEventListener('pointerdown', startMusic, { once: true })
addEventListener('click', e => (e.target as Element).closest?.('button') && sfx(780, 0.06, 'triangle', 0.04))

createRoot(document.getElementById('root')!).render(<App />)
