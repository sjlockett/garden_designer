import { distanceToSegment, type Point } from '../plot/geometry'
import { WALL_THICKNESS, wallHigherDir, type DerivedEdges } from '../terrain/edges'
import type { Design } from '../terrain/types'

/** A line the walker's body circle may not overlap. */
export type Segment = { a: Point; b: Point }

/** The walker's body radius, in metres. */
export const WALK_RADIUS = 0.25

/**
 * Everything that stops the walker: each plot boundary edge, and the outline of each retaining
 * wall's footprint (front face on the wall line, back face 0.2 m towards the higher side, and the
 * two end caps). The house stands outside the plot, so the boundary already keeps the walker out.
 */
export function walkObstacles(design: Design, edges: DerivedEdges): Segment[] {
  const { boundary } = design
  const segments: Segment[] = boundary.map((a, i) => ({ a, b: boundary[(i + 1) % boundary.length] }))

  for (const run of edges.walls) {
    const terrace = design.terraces.find((t) => t.id === run.terraceId)
    if (terrace === undefined || run.samples.length === 0) continue
    const h = wallHigherDir(run, terrace)
    const front = run.samples.map((s) => s.p)
    const back = front.map((p) => ({ x: p.x + h.x * WALL_THICKNESS, z: p.z + h.z * WALL_THICKNESS }))
    for (let k = 1; k < front.length; k++) {
      segments.push({ a: front[k - 1], b: front[k] }, { a: back[k - 1], b: back[k] })
    }
    segments.push({ a: front[0], b: back[0] }, { a: front[front.length - 1], b: back[back.length - 1] })
  }
  return segments
}

/** True when a body circle of `radius` at p would overlap any obstacle. */
export function overlaps(p: Point, obstacles: Segment[], radius = WALK_RADIUS): boolean {
  return obstacles.some((s) => distanceToSegment(p, s.a, s.b) < radius - 1e-6)
}
