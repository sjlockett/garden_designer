import { describe, expect, it } from 'vitest'
import type { BufferGeometry } from 'three'
import { polygonArea } from '../plot/geometry'
import { newPond } from '../ponds/ponds'
import { pondShape } from '../ponds/shape'
import { deriveEdges } from '../terrain/edges'
import { box, fixtureDesign } from '../walk/fixtures'
import { basinGeometry, edgingGeometry } from './pondMesh'
import { lilyGeometry, reedGeometry } from './pondPlants'
import { buildGroundGeometry } from './terrainMesh'

const design = fixtureDesign([])
const outline = box(0, 0, 3, 2)
const shape = pondShape(design, deriveEdges(design), newPond('o1', 1, outline))

/** Area seen from above, counting faces that face up. */
function planArea(g: BufferGeometry): number {
  const p = g.getAttribute('position')
  let sum = 0
  for (let i = 0; i < p.count; i += 3) {
    const [ax, az, bx, bz, cx, cz] = [0, 1, 2].flatMap((k) => [p.getX(i + k), p.getZ(i + k)])
    sum += Math.max(0, ((bz - az) * (cx - ax) - (bx - ax) * (cz - az)) / 2)
  }
  return sum
}

describe('pond geometry', () => {
  it('the ground is cut open inside the outline, and only there', () => {
    expect(planArea(buildGroundGeometry(design, [outline]))).toBeCloseTo(polygonArea(design.boundary) - 6, 4)
  })

  it('edging covers the ring round the pond, facing up', () => {
    expect(planArea(edgingGeometry(shape))).toBeCloseTo(3.6 * 2.6 - 6, 4)
  })

  it('the sides reach from the edging to the floor and face the water', () => {
    const g = basinGeometry(shape)
    g.computeBoundingBox()
    expect(g.boundingBox!.min.y).toBeCloseTo(shape.water + 0.05 - 0.6, 5)
    const p = g.getAttribute('position')
    const n = g.getAttribute('normal')
    for (let i = 0; i < p.count; i += 3) {
      const mid = [0, 1, 2].reduce((m, k) => ({ x: m.x + p.getX(i + k) / 3, z: m.z + p.getZ(i + k) / 3 }), { x: 0, z: 0 })
      const towards = n.getX(i) * (1.5 - mid.x) + n.getZ(i) * (1 - mid.z)
      expect(towards + n.getY(i)).toBeGreaterThan(0)
    }
  })

  it('reeds and lily pads fit in a unit box', () => {
    for (const g of [reedGeometry(), lilyGeometry()]) {
      g.computeBoundingBox()
      const { min, max } = g.boundingBox!
      for (const v of [min.x, min.y, min.z]) expect(v).toBeGreaterThanOrEqual(-0.5 - 1e-6)
      for (const v of [max.x, max.y, max.z]) expect(v).toBeLessThanOrEqual(0.5 + 1e-6)
    }
  })
})
