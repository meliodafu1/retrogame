import type { GameDef } from '../net'
import { blocks } from './blocks'
import { bubbles } from './bubbles'
import { cards } from './cards'
import { ladders } from './ladders'
import { words } from './words'
import { sweets } from './sweets'

export const GAMES: GameDef[] = [blocks, bubbles, cards, ladders, words, sweets]
