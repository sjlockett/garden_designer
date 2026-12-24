import { describe, expect, it } from 'vitest'
import { deriveEdges } from '../terrain/edges'
import { areaConflicts } from '../areas/rules'
import { pondConflicts } from '../ponds/rules'
import { lineConflicts } from '../lines/rules'
import { pointInPolygon } from '../plot/geometry'
import { conflicts } from './placement'
import { moveWalker } from '../walk/move'
import { obstacleGrid, walkObstacles } from '../walk/obstacles'
import { walkStart } from '../walk/start'
import { POLE_SIZE } from './items'
import { stressDesign } from './stress'

describe('stressDesign', () => {
  const design = stressDesign()

  it('stress design has 2,000 plants of all four forms and 300 items with no conflicts', () => {
    const plants = design.objects.filter((o) => o.kind === 'plant')
    const items = design.objects.filter((o) => o.kind === 'item')
    expect(plants).toHaveLength(2000)
    expect(items).toHaveLength(300)
    for (const form of ['tree', 'shrub', 'perennial', 'grass']) expect(plants.filter((p) => p.form === form)).toHaveLength(500)
    for (const type of ['bench', 'table', 'chair', 'parasol']) expect(items.filter((i) => i.type === type)).toHaveLength(70)
    for (const type of ['shed', 'greenhouse', 'lounger']) expect(items.filter((i) => i.type === type)).toHaveLength(4)
    for (const type of ['summerhouse', 'pergola']) expect(items.filter((i) => i.type === type)).toHaveLength(4)
    expect(plants.every((p) => /^p\d+$/.test(p.id))).toBe(true)
    expect(items.every((i) => /^i\d+$/.test(i.id))).toBe(true)
    expect(new Set(design.objects.map((o) => o.id)).size).toBe(2300)
    const edges = deriveEdges(design)
    const bad = design.objects.filter((o) => conflicts(design, edges, o, o.id).length > 0)
    expect(bad).toEqual([])
  })

  it('keeps plants out of every item rectangle plus 0.15 m, except under a parasol canopy', () => {
    const items = design.objects.filter((o) => o.kind === 'item')
    const inside: string[] = []
    for (const p of design.objects) {
      if (p.kind !== 'plant') continue
      for (const i of items) {
        const [hw, hd] = i.type === 'parasol' ? [POLE_SIZE / 2, POLE_SIZE / 2] : [i.width / 2, i.depth / 2]
        if (Math.abs(p.position.x - i.position.x) < hw + 0.15 && Math.abs(p.position.z - i.position.z) < hd + 0.15) inside.push(`${p.id} in ${i.id}`)
      }
    }
    expect(inside).toEqual([])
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

  it('has 40 areas of all five types with no conflicts, and plants in the beds', () => {
    expect(design.areas).toHaveLength(40)
    for (const type of ['raised-bed', 'border', 'path', 'gravel', 'decking']) expect(design.areas.filter((a) => a.type === type)).toHaveLength(8)
    const edges = deriveEdges(design)
    expect(design.areas.filter((a) => areaConflicts(design, edges, a, a.id).length > 0)).toEqual([])
    const beds = design.areas.filter((a) => a.type === 'raised-bed')
    const planted = design.objects.filter((o) => o.kind === 'plant' && beds.some((b) => pointInPolygon(o.position, b.outline) === 'inside'))
    expect(planted.length).toBeGreaterThan(5)
  })

  it('has 6 lines of every type with no conflicts', () => {
    expect(design.lines.map((l) => l.type).sort()).toEqual(['fence', 'fence', 'hedge', 'hedge', 'wall', 'wall'])
    const edges = deriveEdges(design)
    expect(design.lines.filter((l) => lineConflicts(design, edges, l).length > 0)).toEqual([])
  })

  it('has 3 ponds with no conflicts', () => {
    expect(design.ponds).toHaveLength(3)
    const edges = deriveEdges(design)
    expect(design.ponds.filter((p) => pondConflicts(design, edges, p, p.id).length > 0)).toEqual([])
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
