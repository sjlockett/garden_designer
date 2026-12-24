import { describe, expect, it } from 'vitest'
import { newItem } from '../objects/items'
import { newPlant } from '../objects/plant'
import type { GardenObject } from '../objects/types'
import type { Point } from '../plot/geometry'
import { deriveEdges } from '../terrain/edges'
import type { Terrace } from '../terrain/types'
import { box, FLIGHT, fixtureDesign, patio } from '../walk/fixtures'
import { newArea } from './areas'
import { areaConflictMessage, areaConflicts, areasInTheWay, areasOutside } from './rules'
import type { Area, AreaType } from './types'

const area = (type: AreaType, outline: Point[], id = 'new') => newArea(type, id, 1, outline)
function check(a: Area, extra: { terraces?: Terrace[]; areas?: Area[]; objects?: GardenObject[] } = {}) {
  const design = { ...fixtureDesign(extra.terraces ?? []), areas: extra.areas ?? [], objects: extra.objects ?? [] }
  return areaConflicts(design, deriveEdges(design), a)
}

describe('areaConflicts', () => {
  it('needs a valid shape inside the plot', () => {
    expect(check(area('path', box(0, 0, 2, 2)))).toEqual([])
    expect(check(area('path', box(-5, -4, 5, 4)))).toEqual([])
    expect(check(area('path', [{ x: 0, z: 0 }, { x: 2, z: 2 }, { x: 2, z: 0 }, { x: 0, z: 2 }]))).toEqual(['invalid-shape'])
    expect(check(area('path', box(4, 0, 6, 2)))).toEqual(['outside-plot'])
  })

  it('must sit on one level', () => {
    const terraces = [patio()]
    expect(check(area('raised-bed', box(-2, -3, 2, -1)), { terraces })).toEqual([]) // up to the edge, over the wall
    expect(check(area('path', box(-2, -1, 2, 1)), { terraces })).toEqual([]) // from the edge onto the slope
    expect(check(area('path', box(-2, -2, 2, 1)), { terraces })).toEqual(['level'])
    const inner: Terrace = { ...patio(), outline: box(-1, 0, 1, 1) }
    expect(check(area('path', box(-3, -1, 3, 3)), { terraces: [inner] })).toEqual(['level'])
  })

  it('keeps off steps', () => {
    expect(check(area('path', box(-1, -1, 1, 1)), { terraces: [patio([FLIGHT])] })).toEqual(['flight'])
  })

  it('beds overlap nothing; paths, gravel and decking may overlap each other', () => {
    const at = (t: AreaType) => [area(t, box(1, 1, 3, 3), 'old')]
    for (const a of ['path', 'gravel', 'decking'] as const) {
      for (const b of ['path', 'gravel', 'decking'] as const) expect(check(area(a, box(0, 0, 2, 2)), { areas: at(b) })).toEqual([])
      for (const b of ['raised-bed', 'border'] as const) {
        expect(check(area(a, box(0, 0, 2, 2)), { areas: at(b) })).toEqual(['area'])
        expect(check(area(b, box(0, 0, 2, 2)), { areas: at(a) })).toEqual(['area'])
      }
    }
    expect(check(area('border', box(0, 0, 1, 2)), { areas: at('raised-bed') })).toEqual([]) // only touching
  })

  it('a raised bed keeps off furniture; other areas and plants are fine', () => {
    const objects = [newItem('bench', 'i1', 1, { x: 1, z: 1 }), newPlant('p1', 1, { x: 0.2, z: 0.2 }, 'shrub')]
    expect(check(area('raised-bed', box(0, 0, 2, 2)), { objects })).toEqual(['item'])
    for (const t of ['border', 'path', 'gravel', 'decking'] as const) expect(check(area(t, box(0, 0, 2, 2)), { objects })).toEqual([])
    expect(check(area('raised-bed', box(0, 0, 2, 2)), { objects: objects.slice(1) })).toEqual([])
  })

  it('ignores the area being changed', () => {
    const a = area('border', box(0, 0, 2, 2), 'a1')
    const design = { ...fixtureDesign([]), areas: [a] }
    expect(areaConflicts(design, deriveEdges(design), a, 'a1')).toEqual([])
  })
})

it('messages name what is in the way', () => {
  const bed = newArea('raised-bed', 'a1', 1, box(1, 1, 3, 3))
  const bench = newItem('bench', 'i1', 1, { x: 1, z: 1 })
  const design = { ...fixtureDesign([]), areas: [bed], objects: [bench] }
  expect(areaConflictMessage(design, area('path', box(0, 0, 2, 2)), 'area')).toBe('That area overlaps Raised bed 1.')
  expect(areaConflictMessage({ ...design, areas: [] }, area('raised-bed', box(0, 0, 2, 2)), 'item')).toBe('That raised bed would be under Bench 1.')
  expect(areaConflictMessage(design, bed, 'level')).toBe('That area crosses the edge of a terrace.')
})

it('finds areas in the way of terraces and steps, and areas outside a boundary', () => {
  const ok = area('path', box(2, 1, 3, 2), 'a1')
  const crossing = area('path', box(-4, -2, -3, 1), 'a2')
  const onSteps = area('gravel', box(-1, -1, 1, 1), 'a3')
  const design = { ...fixtureDesign([patio([FLIGHT])]), areas: [ok, crossing, onSteps] }
  expect(areasInTheWay(design, deriveEdges(design))).toEqual(['a2', 'a3'])
  expect(areasOutside(box(0, 0, 5, 4), design.areas).map((a) => a.id)).toEqual(['a2', 'a3'])
})
