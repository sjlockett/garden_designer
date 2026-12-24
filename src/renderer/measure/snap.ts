import type { TapePoint } from './tape'
import type { Target, Targets } from './targets'

/** How close to the pointer, in screen pixels, a corner or an edge must be to be caught. */
export const CORNER_PX = 12
export const EDGE_PX = 8
/** Closer to the camera than this counts as behind it. */
const NEAR = 1e-3

/**
 * Where a point is on the screen, before dividing by its distance: the pixel is (x / w, y / w), and w is negative behind
 * the camera. Any pixel origin will do if the pointer uses the same one.
 */
export type Project = (p: TapePoint) => { x: number; y: number; w: number }

const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const between = (a: TapePoint, b: TapePoint, t: number): TapePoint => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) })

/** The corner nearest the pointer on screen, else the nearest spot on an edge; null when nothing is close enough. */
export function snapToTarget({ corners, edges }: Targets, project: Project, pointer: { x: number; y: number }): TapePoint | null {
  let best: TapePoint | null = null
  let nearest = CORNER_PX
  for (const c of corners) {
    const s = project(c.at)
    if (s.w < NEAR) continue
    const d = Math.hypot(s.x / s.w - pointer.x, s.y / s.w - pointer.y)
    if (d < nearest) {
      nearest = d
      best = c.from
    }
  }
  if (best !== null) return best

  nearest = EDGE_PX
  for (const [a, b] of edges) {
    const hit = nearestOnEdge(a, b, project, pointer)
    if (hit !== null && hit.distance < nearest) {
      nearest = hit.distance
      best = between(a.from, b.from, hit.t)
    }
  }
  return best
}

/** The spot on a–b nearest the pointer on screen, as a fraction of the real edge. Parts behind the camera are cut off. */
function nearestOnEdge(a: Target, b: Target, project: Project, pointer: { x: number; y: number }): { t: number; distance: number } | null {
  const pa = project(a.at)
  const pb = project(b.at)
  if (pa.w < NEAR && pb.w < NEAR) return null
  // Before the division everything is linear along the edge, so it can be cut where w = NEAR.
  const cut = (NEAR - pa.w) / (pb.w - pa.w)
  const t0 = pa.w < NEAR ? cut : 0
  const t1 = pb.w < NEAR ? cut : 1
  const at = (t: number) => {
    const w = mix(pa.w, pb.w, t)
    return { x: mix(pa.x, pb.x, t) / w, y: mix(pa.y, pb.y, t) / w, w }
  }
  const s0 = at(t0)
  const s1 = at(t1)
  const dx = s1.x - s0.x
  const dy = s1.y - s0.y
  const len2 = dx * dx + dy * dy
  const s = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((pointer.x - s0.x) * dx + (pointer.y - s0.y) * dy) / len2))
  const distance = Math.hypot(s0.x + dx * s - pointer.x, s0.y + dy * s - pointer.y)
  // Equal steps on screen are not equal steps along an edge that runs away from the camera.
  const u = (s * s0.w) / (s * s0.w + (1 - s) * s1.w)
  return { t: mix(t0, t1, u), distance }
}
