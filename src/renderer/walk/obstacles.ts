import { distanceToSegment, type Point } from '../plot/geometry'
import { wallRunFootprints, type DerivedEdges } from '../terrain/edges'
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
    if (terrace === undefined) continue
    const quads = wallRunFootprints(run, terrace)
    if (quads.length === 0) continue
    for (const q of quads) segments.push({ a: q[0], b: q[1] }, { a: q[3], b: q[2] })
    const first = quads[0]
    const last = quads[quads.length - 1]
    segments.push({ a: first[0], b: first[3] }, { a: last[1], b: last[2] })
  }
  return segments
}

/** True when a body circle of `radius` at p would overlap any obstacle. */
export function overlaps(p: Point, obstacles: Segment[], radius = WALK_RADIUS): boolean {
  return obstacles.some((s) => distanceToSegment(p, s.a, s.b) < radius - 1e-6)
}
