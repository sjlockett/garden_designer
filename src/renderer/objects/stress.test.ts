import { describe, expect, it } from 'vitest'
import { deriveEdges } from '../terrain/edges'
import { conflicts } from './placement'
import { moveWalker } from '../walk/move'
import { obstacleGrid, walkObstacles } from '../walk/obstacles'
import { walkStart } from '../walk/start'
import { stressDesign } from './stress'

describe('stressDesign', () => {
  const design = stressDesign()

  it('has 2000 plants and 300 benches, all valid', () => {
    expect(design.objects.filter((o) => o.kind === 'plant')).toHaveLength(2000)
    expect(design.objects.filter((o) => o.kind === 'item' && o.type === 'bench')).toHaveLength(300)
    expect(new Set(design.objects.map((o) => o.id)).size).toBe(2300)
    const edges = deriveEdges(design)
    const bad = design.objects.filter((o) => conflicts(design, edges, o, o.id).length > 0)
    expect(bad).toEqual([])
  })

  it('uses a 40 x 30 m plot and plants within the height and spread ranges', () => {
    const xs = design.boundary.map((p) => p.x)
    const zs = design.boundary.map((p) => p.z)
    expect(Math.max(...xs) - Math.min(...xs)).toBe(40)
    expect(Math.max(...zs) - Math.min(...zs)).toBe(30)
    for (const o of design.objects) {
      if (o.kind !== 'plant') continue
      expect(o.height).toBeGreaterThanOrEqual(0.3)
      expect(o.height).toBeLessThanOrEqual(3)
      expect(o.spread).toBeGreaterThanOrEqual(0.3)
      expect(o.spread).toBeLessThanOrEqual(2)
    }
  })

  it('is deterministic', () => {
    expect(stressDesign()).toEqual(design)
  })

  it('leaves a clear lane ahead of the walk start', () => {
    const grid = obstacleGrid(walkObstacles(design, deriveEdges(design)))
    const { position, facing } = walkStart(design, grid)
    const to = moveWalker(position, { x: facing.x * 2, z: facing.z * 2 }, grid)
    expect(Math.hypot(to.x - position.x, to.z - position.z)).toBeGreaterThanOrEqual(1.9)
    // The start is just outside the back door, not a fallback spot elsewhere in the garden.
    expect(Math.abs(position.x)).toBeLessThan(1)
    expect(position.z).toBeLessThan(-13)
  })
})
