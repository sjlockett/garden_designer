import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three'
import type { Point } from '../plot/geometry'
import type { WallRun } from '../terrain/edges'
import { existingHeightAt } from '../terrain/height'
import type { Design } from '../terrain/types'

export const WALL_THICKNESS = 0.2

const toVector2 = (p: Point): Vector2 => new Vector2(p.x, -p.z)

/** The plot polygon with terrace holes, triangulated, at the existing ground height, facing up. */
export function buildGroundGeometry(design: Design): BufferGeometry {
  const contour = design.boundary.map(toVector2)
  const holes = design.terraces.map((t) => t.outline.map(toVector2))
  const triangles = ShapeUtils.triangulateShape(contour, holes)
  const all = [...contour, ...holes.flat()]

  const positions: number[] = []
  const vertex = (v: Vector2): [number, number, number] => {
    const x = v.x
    const z = -v.y
    return [x, existingHeightAt(design, { x, z }), z]
  }
  for (const [i, j, k] of triangles) {
    const a = vertex(all[i])
    let b = vertex(all[j])
    let c = vertex(all[k])
    // Plan-view cross product; negative means the face points down, so swap.
    const cross = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
    if (cross < 0) [b, c] = [c, b]
    positions.push(...a, ...b, ...c)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

/**
 * A 0.2 m thick wall strip along a run's samples, extending from the wall line
 * towards `higherDir` (the side the higher ground is on), bottom to top.
 */
export function buildWallGeometry(run: WallRun, higherDir: Point): BufferGeometry {
  const positions: number[] = []
  const quad = (a: number[], b: number[], c: number[], d: number[]): void => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  const { samples } = run
  const front = (s: (typeof samples)[number], y: number): number[] => [s.p.x, y, s.p.z]
  const back = (s: (typeof samples)[number], y: number): number[] => [
    s.p.x + higherDir.x * WALL_THICKNESS,
    y,
    s.p.z + higherDir.z * WALL_THICKNESS
  ]
  for (let i = 0; i + 1 < samples.length; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    quad(front(a, a.bottom), front(b, b.bottom), front(b, b.top), front(a, a.top))
    quad(back(a, a.bottom), back(b, b.bottom), back(b, b.top), back(a, a.top))
    quad(front(a, a.top), front(b, b.top), back(b, b.top), back(a, a.top))
  }
  if (samples.length > 0) {
    for (const s of [samples[0], samples[samples.length - 1]]) {
      quad(front(s, s.bottom), back(s, s.bottom), back(s, s.top), front(s, s.top))
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** A large square of land outside the plot, following the existing ground plane, 1 cm below it. */
export function buildOutsideGeometry(design: Design, half = 100): BufferGeometry {
  const corner = (x: number, z: number): number[] => [x, existingHeightAt(design, { x, z }) - 0.01, z]
  const [a, b, c, d] = [corner(-half, -half), corner(-half, half), corner(half, half), corner(half, -half)]
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3))
  geometry.computeVertexNormals()
  return geometry
}
