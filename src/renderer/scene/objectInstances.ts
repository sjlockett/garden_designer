import type { Plant } from '../objects/types'
import { CROWN_COLOUR, GRASS_COLOUR, PERENNIAL_COLOUR } from './objectInteraction'

export type Vec3 = { x: number; y: number; z: number }

/** `reeds` and `pads` carry their own colours, which `colour` tints. */
export type CrownShape = 'round' | 'cone' | 'reeds' | 'pads'

export type PlantInstance = {
  crown: { shape: CrownShape; position: Vec3; scale: Vec3; colour: string }
  stem: { position: Vec3; scale: Vec3 } | null
}

/**
 * Crown and stem placement for a plant standing on `baseY`, by form. Unit round crown has diameter 1; the unit cone has
 * base diameter 1 and height 1 with its wide end up; reeds and lily pads fill a unit box; the unit stem has height 1 and diameter 1.
 */
export function plantInstanceTransform(plant: Plant, baseY: number): PlantInstance {
  const { x, z } = plant.position
  const { height: h, spread } = plant
  const crownAt = (shape: CrownShape, from: number, to: number, colour: string): PlantInstance['crown'] => ({
    shape,
    position: { x, y: baseY + h * ((from + to) / 2), z },
    scale: { x: spread, y: h * (to - from), z: spread },
    colour
  })
  const stemTo = (top: number, minRadius: number): PlantInstance['stem'] => {
    const r = Math.min(0.3, Math.max(minRadius, spread * 0.06))
    return { position: { x, y: baseY + h * (top / 2), z }, scale: { x: r * 2, y: h * top, z: r * 2 } }
  }
  switch (plant.form) {
    case 'tree':
      return { crown: crownAt('round', 0.35, 1, CROWN_COLOUR), stem: stemTo(0.4, 0.05) }
    case 'perennial':
      return { crown: crownAt('round', 0, 1, PERENNIAL_COLOUR), stem: null }
    case 'grass':
      return { crown: crownAt('cone', 0, 1, GRASS_COLOUR), stem: null }
    case 'reeds':
      return { crown: crownAt('reeds', 0, 1, '#ffffff'), stem: null }
    case 'lily':
      return { crown: crownAt('pads', 0, 1, '#ffffff'), stem: null }
    case 'shrub':
      return { crown: crownAt('round', 0.25, 1, CROWN_COLOUR), stem: stemTo(0.5, 0.02) }
  }
}

/** Deterministic lightness offset in [-0.08, 0.08] derived from an id (FNV-1a hash). */
export function lightnessVariation(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const unit = (h >>> 0) / 4294967295
  return (unit * 2 - 1) * 0.08
}

/** Capacity for an instanced mesh: grows by doubling from 64 until it holds `count`. */
export function growCapacity(current: number, count: number): number {
  let cap = Math.max(current, 64)
  while (cap < count) cap *= 2
  return cap
}

/**
 * Which instances a mesh must rewrite. `inputsUnchanged` means only the drag override changed since the last write:
 * then just the newly and the previously overridden objects (by id, via `indexOf`) are rewritten, so a drag updates
 * only the dragged object. Otherwise everything is.
 */
export function instancesToRewrite(
  inputsUnchanged: boolean,
  indexOf: ReadonlyMap<string, number>,
  prevOverrideId: string | null,
  nextOverrideId: string | null
): 'all' | number[] {
  if (!inputsUnchanged) return 'all'
  const out = new Set<number>()
  for (const id of [prevOverrideId, nextOverrideId]) {
    const i = id === null ? undefined : indexOf.get(id)
    if (i !== undefined) out.add(i)
  }
  return [...out].sort((a, b) => a - b)
}
