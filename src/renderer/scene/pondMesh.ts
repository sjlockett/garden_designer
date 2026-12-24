import type { BufferGeometry } from 'three'
import { inwardNormal, type Point } from '../plot/geometry'
import type { PondShape } from '../ponds/shape'
import type { PondEdging } from '../ponds/types'
import { BAND_SHADES, Faces, type V3 } from './areaMesh'

/** The top of the edging lies this far above the ground: clear of terrace tops and flat areas. */
export const EDGING_LIFT = 0.03

/** How long each stone or board is along the edge; the liner is one strip. */
const PIECE: Record<PondEdging, number> = { stone: 0.45, decking: 0.14, liner: Infinity }

const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })

/** The edging: a strip along each side of the pond, mitred at the corners, in pieces of alternating shades. */
export function edgingGeometry({ pond, surround, groundAt }: PondShape): BufferGeometry {
  const faces = new Faces()
  const { outline } = pond
  const n = outline.length
  const top = (p: Point): V3 => [p.x, groundAt(p) + EDGING_LIFT, p.z]
  const foot = (p: Point): V3 => [p.x, groundAt(p), p.z]
  outline.forEach((a, i) => {
    const j = (i + 1) % n
    const b = outline[j]
    const inward = inwardNormal(outline, i)
    const count = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / PIECE[pond.edging]))
    for (let k = 0; k < count; k++) {
      const inner = [mix(a, b, k / count), mix(a, b, (k + 1) / count)]
      const outer = [mix(surround[i], surround[j], k / count), mix(surround[i], surround[j], (k + 1) / count)]
      const shade = BAND_SHADES[k % 2] * (k % 3 === 0 ? 0.95 : 1)
      faces.add([top(inner[0]), top(inner[1]), top(outer[1]), top(outer[0])], [0, 1, 0], shade)
      faces.add([foot(outer[0]), foot(outer[1]), top(outer[1]), top(outer[0])], [-inward.x, 0, -inward.z], shade)
    }
  })
  return faces.build()
}

/** The sides of the hole, from the top of the edging down to the floor, facing the water. */
export function basinGeometry({ pond, rings, groundAt }: PondShape): BufferGeometry {
  const faces = new Faces()
  const { outline } = pond
  const n = outline.length
  const loops: V3[][] = [outline.map((p): V3 => [p.x, groundAt(p) + EDGING_LIFT, p.z]), ...rings.map((r) => r.poly.map((p): V3 => [p.x, r.y, p.z]))]
  for (let l = 0; l + 1 < loops.length; l++) {
    // The shelf is lighter than the sides.
    const shelf = l === 1
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const inward = inwardNormal(outline, i)
      faces.add([loops[l][i], loops[l][j], loops[l + 1][j], loops[l + 1][i]], [inward.x, 0.5, inward.z], shelf ? 1 : 0.7)
    }
  }
  return faces.build()
}
