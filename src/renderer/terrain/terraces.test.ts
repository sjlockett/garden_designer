import { describe, expect, it } from 'vitest'
import { rectangle, type Point } from '../plot/geometry'
import { newTerrace, terraceError, terracesOutside } from './terraces'
import type { Design, Terrace } from './types'

const box = (x0: number, z0: number, x1: number, z1: number): Point[] => [
  { x: x0, z: z0 },
  { x: x1, z: z0 },
  { x: x1, z: z1 },
  { x: x0, z: z1 }
]

function terrace(id: string, outline: Point[]): Terrace {
  return { id, name: id, outline, height: -0.15, surface: 'paving', flights: [] }
}

function design(terraces: Terrace[] = []): Design {
  return {
    boundary: rectangle(10, 8),
    groundType: 'lawn',
    existing: { atHouse: -0.15, fall: 0 },
    terraces,
    house: { edgeIndex: 0, offset: 0, width: 10, depth: 8, height: 5.5, openings: [] },
    areas: [],
    ponds: [],
    lines: [],
    objects: []
  }
}

describe('terraceError', () => {
  it('accepts a terrace touching the boundary', () => {
    expect(terraceError(design(), box(-5, -4, 0, 0))).toBeNull()
  })

  it('rejects a terrace past the boundary', () => {
    expect(terraceError(design(), box(-6, -4, 0, 0))).toBe('outside-plot')
  })

  it('rejects overlap with an existing terrace', () => {
    const d = design([terrace('a', box(-5, -4, 0, 0))])
    expect(terraceError(d, box(-2, -2, 2, 2))).toBe('overlaps')
  })

  it('allows sharing an edge', () => {
    const d = design([terrace('a', box(-5, -4, 0, 0))])
    expect(terraceError(d, box(0, -4, 5, 0))).toBeNull()
  })

  it('rejects a bow-tie', () => {
    const bow = [
      { x: -1, z: -1 },
      { x: 1, z: 1 },
      { x: 1, z: -1 },
      { x: -1, z: 1 }
    ]
    expect(terraceError(design(), bow)).toBe('invalid-shape')
  })

  it('skips the terrace being edited', () => {
    const d = design([terrace('a', box(-5, -4, 0, 0))])
    expect(terraceError(d, box(-2, -2, 2, 2), 'a')).toBeNull()
  })
})

describe('terracesOutside', () => {
  it('returns terraces not within the boundary', () => {
    const patio = terrace('patio', box(-5, -4, 0, 0))
    expect(terracesOutside(rectangle(4, 4), [patio])).toEqual([patio])
    expect(terracesOutside(rectangle(10, 8), [patio])).toEqual([])
  })
})

describe('newTerrace', () => {
  it('names the first terrace on the house edge "Patio"', () => {
    const t = newTerrace(design(), box(-5, -4, 0, 0), 't1')
    expect(t).toEqual({
      id: 't1',
      name: 'Patio',
      outline: box(-5, -4, 0, 0),
      height: -0.15,
      surface: 'paving',
      flights: []
    })
  })

  it('names others "Terrace N"', () => {
    const d = design([{ ...terrace('a', box(-5, -4, 0, 0)), name: 'Terrace 1' }])
    expect(newTerrace(d, box(1, 1, 3, 3), 't2').name).toBe('Terrace 2')
  })

  it('uses the lowest free number after a delete', () => {
    const named = (id: string, name: string): Terrace => ({ ...terrace(id, box(-5, -4, 0, 0)), name })
    const d = design([named('a', 'Patio'), named('c', 'Terrace 2')])
    expect(newTerrace(d, box(1, 1, 3, 3), 't3').name).toBe('Terrace 1')
    const d2 = design([named('a', 'Patio'), named('b', 'Terrace 1')])
    expect(newTerrace(d2, box(1, 1, 3, 3), 't3').name).toBe('Terrace 2')
  })

  it('does not call a terrace away from the house edge "Patio"', () => {
    expect(newTerrace(design(), box(1, 1, 3, 3), 't1').name).toBe('Terrace 1')
  })
})
