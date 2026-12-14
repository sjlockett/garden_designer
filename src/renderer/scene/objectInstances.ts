import type { Plant } from '../objects/types'

export type Vec3 = { x: number; y: number; z: number }

/** Crown and stem placement for a plant standing on `baseY`. Unit crown has diameter 1, unit stem has height 1 and diameter 1. */
export function plantInstanceTransform(
  plant: Plant,
  baseY: number
): { crown: { position: Vec3; scale: Vec3 }; stem: { position: Vec3; scale: Vec3 } } {
  const { x, z } = plant.position
  const stemRadius = Math.min(0.3, Math.max(0.02, plant.spread * 0.06))
  return {
    crown: {
      position: { x, y: baseY + plant.height * 0.625, z },
      scale: { x: plant.spread, y: plant.height * 0.75, z: plant.spread }
    },
    stem: {
      position: { x, y: baseY + plant.height * 0.25, z },
      scale: { x: stemRadius * 2, y: plant.height * 0.5, z: stemRadius * 2 }
    }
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
