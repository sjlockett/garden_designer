import type { Point } from '../plot/geometry'
import type { Plant, PlantForm } from './types'

export const PLANT_FORMS: Record<PlantForm, { label: string; height: number; spread: number }> = {
  tree: { label: 'Tree', height: 5, spread: 3 },
  shrub: { label: 'Shrub', height: 1.2, spread: 1 },
  perennial: { label: 'Perennial', height: 0.6, spread: 0.5 },
  grass: { label: 'Grass', height: 0.8, spread: 0.6 },
  reeds: { label: 'Reeds', height: 1.2, spread: 0.5 },
  lily: { label: 'Water lily', height: 0.1, spread: 0.6 },
}
/** Plants that grow in ponds and nowhere else. */
export const isPondPlant = (form: PlantForm): boolean => form === 'reeds' || form === 'lily'
export const PLANT_LIMITS = { height: [0.05, 25], spread: [0.05, 20] }
/** Plants at least this tall block the walker. */
export const PLANT_BLOCK_HEIGHT = 0.6
/** The fraction of the crown radius that blocks the walker. */
export const PLANT_BLOCK_FRACTION = 0.7

export function newPlant(id: string, n: number, position: Point, form: PlantForm = 'shrub'): Plant {
  const { label, height, spread } = PLANT_FORMS[form]
  return { id, name: `${label} ${n}`, kind: 'plant', form, position, height, spread }
}

export const plantCrownRadius = (p: Plant): number => p.spread / 2

export const plantBlocks = (p: Plant): boolean => p.height >= PLANT_BLOCK_HEIGHT
