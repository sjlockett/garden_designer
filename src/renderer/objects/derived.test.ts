import { describe, expect, it } from 'vitest'
import { deriveEdges } from '../terrain/edges'
import type { Design } from '../terrain/types'
import { FLIGHT, fixtureDesign, patio } from '../walk/fixtures'
import { newPlant } from './plant'
import { objectsInTheWay } from './placement'
import { edgesFor, inTheWayFor } from './derived'

const design = () => ({ ...fixtureDesign([patio([FLIGHT])]), objects: [newPlant('p1', 1, { x: 2, z: -1.1 }), newPlant('p2', 2, { x: 2, z: 2 })] })

describe('edgesFor', () => {
  it('derives the edges of the terrain', () => {
    const d = design()
    expect(edgesFor(d)).toEqual(deriveEdges(d))
  })

  it('reuses the edges while the terrain fields are the same objects, whatever the objects do', () => {
    const d = design()
    const first = edgesFor(d)
    const withoutObjects: Design = { ...d, areas: [], ponds: [], lines: [], objects: [] }
    expect(edgesFor(withoutObjects)).toBe(first)
    expect(edgesFor({ ...d, groundType: 'gravel' })).toBe(first)
  })

  it('derives again when a terrain field changes', () => {
    const d = design()
    const first = edgesFor(d)
    expect(edgesFor({ ...d, terraces: [...d.terraces] })).not.toBe(first)
  })
})

describe('inTheWayFor', () => {
  it('matches objectsInTheWay', () => {
    const d = design()
    expect([...inTheWayFor(d)]).toEqual(objectsInTheWay(d, deriveEdges(d)))
    expect(inTheWayFor(d).has('p1')).toBe(true)
  })

  it('reuses the result until the terrain or the objects change', () => {
    const d = design()
    const first = inTheWayFor(d)
    expect(inTheWayFor({ ...d })).toBe(first)
    expect(inTheWayFor({ ...d, groundType: 'gravel' })).toBe(first)
    const moved = inTheWayFor({ ...d, objects: [...d.objects] })
    expect(moved).not.toBe(first)
    expect(inTheWayFor({ ...d, terraces: [...d.terraces] })).not.toBe(moved)
  })
})
