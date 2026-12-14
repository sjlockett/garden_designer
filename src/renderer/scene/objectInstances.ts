import { BENCH_BACK, BENCH_DEPTH, BENCH_SEAT } from '../objects/bench'
import type { Bench, Plant } from '../objects/types'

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

export type BoxPart = { position: Vec3; rotationY: number; scale: Vec3 }

export const BENCH_SLAT_COUNT = 4
export const BENCH_SLAT_THICKNESS = 0.04
export const BENCH_BACK_THICKNESS = 0.04
export const BENCH_LEG_SIZE = 0.06

/**
 * Unit-box transforms (world space) for one bench: slats, back rest and legs.
 * The seat top is at `seatY`; each leg runs from its `groundY` up to the underside of the slats.
 * Local x runs along the length, local z across the depth (back rest at -z); world = rotation.y of θ.
 */
export function benchPartTransforms(
  bench: Bench,
  seatY: number,
  legs: { p: { x: number; z: number }; groundY: number }[]
): { slats: BoxPart[]; back: BoxPart; legs: BoxPart[] } {
  const rotationY = (bench.rotation * Math.PI) / 180
  const cos = Math.cos(rotationY)
  const sin = Math.sin(rotationY)
  const toWorld = (lx: number, y: number, lz: number): Vec3 => ({
    x: bench.position.x + lx * cos + lz * sin,
    y,
    z: bench.position.z - lx * sin + lz * cos
  })
  const slatDepth = (BENCH_DEPTH - 0.1) / BENCH_SLAT_COUNT
  const slats = Array.from({ length: BENCH_SLAT_COUNT }, (_, i) => ({
    position: toWorld(0, seatY - BENCH_SLAT_THICKNESS / 2, -BENCH_DEPTH / 2 + 0.05 + slatDepth * (i + 0.5)),
    rotationY,
    scale: { x: bench.length, y: BENCH_SLAT_THICKNESS, z: slatDepth * 0.85 }
  }))
  const backHeight = BENCH_BACK - BENCH_SEAT
  const back: BoxPart = {
    position: toWorld(0, seatY + backHeight / 2, -BENCH_DEPTH / 2 + BENCH_BACK_THICKNESS / 2),
    rotationY,
    scale: { x: bench.length, y: backHeight, z: BENCH_BACK_THICKNESS }
  }
  const legParts = legs.map((l) => {
    const h = seatY - BENCH_SLAT_THICKNESS - l.groundY
    return {
      position: { x: l.p.x, y: l.groundY + h / 2, z: l.p.z },
      rotationY,
      scale: { x: BENCH_LEG_SIZE, y: h, z: BENCH_LEG_SIZE }
    }
  })
  return { slats, back, legs: legParts }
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
