import type { Point } from '../plot/geometry'
import { WALK_RADIUS, type ObstacleGrid, type Segment } from './obstacles'

/** Longest single sub-step: well under the body radius and the 0.2 m wall thickness, so nothing is tunnelled through. */
const MAX_STEP = 0.1
const SETTLE_PASSES = 4

function closestOnSegment(p: Point, s: Segment): Point {
  const dx = s.b.x - s.a.x
  const dz = s.b.z - s.a.z
  const lenSq = dx * dx + dz * dz
  const t = lenSq <= 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / lenSq))
  return { x: s.a.x + t * dx, z: s.a.z + t * dz }
}

/**
 * Move the body circle by `delta`, pushing it out of any obstacle it touches so it slides along
 * walls. The move is split into sub-steps of at most 0.1 m, and each sub-step settles a few times
 * so inside corners resolve.
 */
export function moveWalker(pos: Point, delta: Point, obstacles: ObstacleGrid, radius = WALK_RADIUS): Point {
  const steps = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.z) / MAX_STEP))
  let p = { ...pos }
  for (let i = 0; i < steps; i++) {
    p = { x: p.x + delta.x / steps, z: p.z + delta.z / steps }
    // Settling can push the body by up to its radius, so look that far past the sub-step as well.
    const nearby = obstacles.near(p, radius * 2 + MAX_STEP)
    // Resolve the closest contact first: pushing off a joint between two collinear wall segments
    // before the segment itself would shove the walker sideways along the wall.
    for (let pass = 0; pass < SETTLE_PASSES; pass++) {
      let nearest: { c: Point; d: number } | null = null
      for (const s of nearby) {
        const c = closestOnSegment(p, s)
        const d = Math.hypot(p.x - c.x, p.z - c.z)
        if (d < radius - 1e-9 && d > 1e-9 && (nearest === null || d < nearest.d)) nearest = { c, d }
      }
      if (nearest === null) break
      const { c, d } = nearest
      p = {
        x: c.x + ((p.x - c.x) / d) * radius,
        z: c.z + ((p.z - c.z) / d) * radius
      }
    }
  }
  return p
}
