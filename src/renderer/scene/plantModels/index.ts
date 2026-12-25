import type { BufferGeometry } from 'three'
import type { SpeciesId } from '../../objects/types'
import type { Detail } from './builder'
import { birch, hosta, lavender, treeFern } from './models'

/** Each plant's model and the size it is made at, in metres; drawing scales it to the plant's own height and spread. */
export const MODELS: Record<SpeciesId, { make: (detail: Detail) => BufferGeometry; height: number; spread: number }> = {
  'silver-birch': { make: birch, height: 6, spread: 4 },
  'tree-fern': { make: treeFern, height: 2.1, spread: 3 },
  lavender: { make: lavender, height: 0.64, spread: 0.84 },
  hosta: { make: hosta, height: 0.62, spread: 0.9 }
}

const made = new Map<string, BufferGeometry>()

/** The model of a plant at a level of detail: made on first use and then shared, so never dispose of it. */
export function plantGeometry(species: SpeciesId, detail: Detail): BufferGeometry {
  const key = `${species}-${detail}`
  let g = made.get(key)
  if (g === undefined) {
    g = MODELS[species].make(detail)
    made.set(key, g)
  }
  return g
}

export const triangles = (g: BufferGeometry): number => g.getAttribute('position').count / 3
