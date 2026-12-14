import { describe, expect, it } from 'vitest'
import { deriveEdges } from '../terrain/edges'
import { conflicts } from './placement'
import { stressDesign } from './stress'

describe('stressDesign', () => {
  const design = stressDesign()

  it('has 2000 plants and 300 benches, all valid', () => {
    expect(design.objects.filter((o) => o.kind === 'plant')).toHaveLength(2000)
    expect(design.objects.filter((o) => o.kind === 'bench')).toHaveLength(300)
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

  it('is deterministic and leaves the walk start clear', () => {
    expect(stressDesign()).toEqual(design)
    const start = { x: 0, z: design.boundary[0].z + 0.5 }
    const zMin = Math.min(...design.boundary.map((p) => p.z))
    for (const o of design.objects) {
      expect(Math.hypot(o.position.x - 0, o.position.z - (zMin + 0.5))).toBeGreaterThan(3)
    }
    expect(start.x).toBe(0)
  })
})
