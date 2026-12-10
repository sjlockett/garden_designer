import type { Point } from '../plot/geometry'
import type { Plant } from './types'

export const PLANT_DEFAULTS = { height: 1, spread: 0.8 }
export const PLANT_LIMITS = { height: [0.05, 25], spread: [0.05, 20] }
/** Plants at least this tall block the walker. */
export const PLANT_BLOCK_HEIGHT = 0.6
/** The fraction of the crown radius that blocks the walker. */
export const PLANT_BLOCK_FRACTION = 0.7

export function newPlant(id: string, n: number, position: Point): Plant {
  return { id, name: `Plant ${n}`, kind: 'plant', position, ...PLANT_DEFAULTS }
}

export const plantCrownRadius = (p: Plant): number => p.spread / 2

export const plantBlocks = (p: Plant): boolean => p.height >= PLANT_BLOCK_HEIGHT
