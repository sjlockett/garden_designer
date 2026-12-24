import { describe, expect, it } from 'vitest'
import { newArea } from '../areas/areas'
import { newItem } from '../objects/items'
import { conflictMessage, conflicts } from '../objects/placement'
import { newPlant } from '../objects/plant'
import type { GardenObject } from '../objects/types'
import { pointInPolygon, type Point } from '../plot/geometry'
import { deriveEdges } from '../terrain/edges'
import { existingHeightAt } from '../terrain/height'
import type { Design } from '../terrain/types'
import { box, FLIGHT, fixtureDesign, patio, terrace } from '../walk/fixtures'
import { moveWalker } from '../walk/move'
import { obstacleGrid, walkObstacles } from '../walk/obstacles'
import { walkStart } from '../walk/start'
import { lineThickness, newLine, patchedLine, withSegmentLength } from './lines'
import { lineSegments, lineShapesFor, segmentQuad } from './path'
import { lineConflictMessage, lineConflicts, linesInTheWay, linesOutside } from './rules'
import { levelSections, linePieces } from './sections'
import type { Line, LineType } from './types'

const P = (...xs: [number, number][]): Point[] => xs.map(([x, z]) => ({ x, z }))
const line = (type: LineType, points: Point[], closed = false) => newLine(type, 'l1', 1, points, closed)
const PLOT = box(-5, -4, 5, 4)
const quads = (l: Line, boundary = PLOT) => lineSegments(boundary, l).map((g) => segmentQuad(g, lineThickness(l)))
const withLines = (lines: Line[], extra: Partial<Design> = {}): Design => ({ ...fixtureDesign([]), lines, ...extra })

describe('new lines and their sizes', () => {
  it('have the agreed defaults', () => {
    expect(line('fence', [])).toMatchObject({ name: 'Fence 1', style: 'panel', height: 1.8 })
    expect(line('wall', [])).toMatchObject({ name: 'Garden wall 1', height: 1, thickness: 0.2 })
    expect(line('hedge', [])).toMatchObject({ name: 'Hedge 1', height: 1.2, width: 0.6 })
  })

  it('changing style swaps a default height but keeps a typed one', () => {
    const fence = line('fence', [])
    const picket = patchedLine(fence, { style: 'picket' })!
    expect(picket).toMatchObject({ style: 'picket', height: 0.9 })
    expect(patchedLine(picket, { style: 'panel' })).toMatchObject({ height: 1.8 })
    expect(patchedLine({ ...fence, height: 1.5 } as Line, { style: 'picket' })).toMatchObject({ height: 1.5 })
  })

  it('refuses sizes out of range or of another type', () => {
    for (const h of [0.2, 2.6, NaN]) expect(patchedLine(line('fence', []), { height: h })).toBeNull()
    expect(patchedLine(line('hedge', []), { height: 4 })).toMatchObject({ height: 4 })
    expect(patchedLine(line('wall', []), { thickness: 0.5 })).toBeNull()
    expect(patchedLine(line('hedge', []), { width: 2.1 })).toBeNull()
    expect(patchedLine(line('wall', []), { width: 1 })).toBeNull()
  })

  it('typing a length slides the points after it', () => {
    expect(withSegmentLength(line('fence', P([0, 0], [2, 0], [2, 3])), 0, 3)).toEqual(P([0, 0], [3, 0], [3, 3]))
    expect(withSegmentLength(line('fence', P([0, 0], [2, 0])), 0, 0)).toBeNull()
  })
})

describe('footprints', () => {
  it('outer edges meet at a square corner', () => {
    const [a, b] = quads(line('wall', P([0, 0], [2, 0], [2, 2])))
    expect(Math.max(...a.map((p) => p.x))).toBeCloseTo(2.1, 9)
    expect(Math.min(...b.map((p) => p.z))).toBeCloseTo(-0.1, 9)
    expect(Math.min(...a.map((p) => p.x))).toBeCloseTo(0, 9)
  })

  it('a fence round the whole plot stays inside it, corners included, in either direction', () => {
    const skewed = P([-5, -4], [5, -4], [6, 3], [0, 5], [-5, 4])
    const ell = P([-4, -4], [4, -4], [4, 1], [1, 1], [1, 4], [-4, 4])
    for (const plot of [PLOT, skewed, [...skewed].reverse(), ell, [...ell].reverse()]) {
      const qs = quads(newLine('hedge', 'l1', 1, plot, true), plot)
      expect(qs).toHaveLength(plot.length)
      // A hair of rounding is allowed at the corners.
      const shrunk = qs.flat().map((p) => ({ x: p.x * (1 - 1e-6), z: p.z * (1 - 1e-6) }))
      for (const p of shrunk) expect(pointInPolygon(p, plot)).not.toBe('outside')
    }
  })

  it('a line off the boundary is centred on its points', () => {
    expect(quads(line('wall', P([0, 1], [2, 1])))[0].map((p) => p.z)).toEqual([0.9, 0.9, 1.1, 1.1])
  })
})

describe('sections', () => {
  const sectionsOf = (design: Design, l: Line) => {
    const edges = deriveEdges(design)
    return lineSegments(design.boundary, l).map((g) => levelSections(linePieces(design, edges, l, g)))
  }

  it('step down a slope in equal lengths of at most 1.8 m', () => {
    const design = fixtureDesign([])
    const [s] = sectionsOf(design, line('fence', P([0, -2], [0, 2])))
    expect(s).toHaveLength(3)
    s.forEach((x, i) => {
      expect(x.s1 - x.s0).toBeCloseTo(4 / 3, 6)
      expect(x.base).toBeCloseTo(existingHeightAt(design, { x: 0, z: -2 + (4 * i) / 3 }), 3)
      expect(x.foot).toBeCloseTo(existingHeightAt(design, { x: 0, z: -2 + (4 * (i + 1)) / 3 }), 3)
    })
  })

  it('split at a terrace edge, each side at its own level and with no gap', () => {
    const design = fixtureDesign([terrace('t', box(-5, -4, 5, -1), 0.5)])
    const [s] = sectionsOf(design, line('wall', P([0, -2], [0, 0])))
    expect(s.map((x) => [x.s0, x.s1].map((v) => Math.round(v * 1000) / 1000))).toEqual([[0, 1], [1, 2]])
    expect(s[0].base).toBeCloseTo(0.5, 6)
    expect(s[1].base).toBeCloseTo(existingHeightAt(design, { x: 0, z: -1 }), 3)
  })

  it('a wall along a terrace edge reaches down to the lower ground beside it', () => {
    const design = fixtureDesign([terrace('t', box(-5, -4, 5, -1), 0.5)])
    const [s] = sectionsOf(design, line('wall', P([-1, -1], [1, -1])))
    expect(s[0].base).toBeCloseTo(0.5, 6)
    expect(s[0].foot).toBeLessThan(-0.3)
  })

  it('a boundary fence keeps its height behind a raised bed; a hedge roots in it; both stand on a deck', () => {
    const at = (type: 'raised-bed' | 'decking', l: Line) => {
      const design = { ...fixtureDesign([]), existing: { atHouse: 0, fall: 0 }, areas: [newArea(type, 'a1', 1, box(3, -1, 5, 1))] }
      return Math.max(...sectionsOf(design, l)[0].map((x) => x.base))
    }
    const along = P([5, -3], [5, 3])
    expect(at('raised-bed', line('fence', along))).toBeCloseTo(0, 6)
    expect(at('raised-bed', line('hedge', along))).toBeCloseTo(0.35, 6)
    expect(at('decking', line('fence', along))).toBeCloseTo(0.1, 6)
  })
})

describe('rules', () => {
  const check = (l: Line, extra: Partial<Design> = {}) => {
    const d = withLines([], extra)
    return lineConflicts(d, deriveEdges(d), l)
  }

  it('need a valid shape inside the plot, and may run along the boundary', () => {
    expect(check(line('fence', PLOT, true))).toEqual([])
    expect(check(line('fence', P([0, 0])))).toEqual(['invalid-shape'])
    expect(check(line('fence', P([0, 0], [0, 0])))).toEqual(['invalid-shape'])
    expect(check(line('fence', P([0, 0], [2, 2], [2, 0], [0, 2]), true))).toEqual(['invalid-shape'])
    expect(check(line('fence', P([0, 0], [6, 0])))).toEqual(['outside-plot'])
  })

  it('may cross terrace edges, areas and other lines, but not steps', () => {
    const areas = [newArea('raised-bed', 'a1', 1, box(1, 1, 3, 3))]
    expect(check(line('wall', P([2, -3], [2, 3])), { terraces: [patio([FLIGHT])], areas, lines: [line('hedge', P([0, 2], [4, 2]))] })).toEqual([])
    expect(check(line('wall', P([0, -3], [0, 3])), { terraces: [patio([FLIGHT])] })).toEqual(['flight'])
  })

  it('keep off furniture and plant centres, and those keep off lines', () => {
    const l = line('hedge', P([0, 0], [3, 0]))
    const bench = newItem('bench', 'i1', 1, { x: 1, z: 0.4 })
    const near = newPlant('p1', 1, { x: 2, z: 0.2 }, 'shrub')
    const clear = newPlant('p2', 2, { x: 2, z: 0.5 }, 'shrub')
    expect(check(l, { objects: [bench] })).toEqual(['object'])
    expect(check(l, { objects: [near] })).toEqual(['object'])
    expect(check(l, { objects: [clear] })).toEqual([])
    expect(lineConflictMessage(withLines([], { objects: [bench] }), l, 'object')).toBe('That line would go through Bench 1.')
    const found = (o: GardenObject) => {
      const d = withLines([l])
      return conflicts(d, deriveEdges(d), o)
    }
    expect(found(bench)).toEqual(['line'])
    expect(found(near)).toEqual(['line'])
    expect(found(clear)).toEqual([])
    expect(conflictMessage('line')).toBe('That spot is on a fence, wall or hedge.')
  })

  it('finds lines on steps, and lines outside a boundary', () => {
    const on = { ...line('fence', P([0, -3], [0, 3])), id: 'l1' }
    const off = { ...line('fence', P([3, -3], [3, 3])), id: 'l2' }
    const d = withLines([on, off], { terraces: [patio([FLIGHT])] })
    expect(linesInTheWay(d, deriveEdges(d))).toEqual(['l1'])
    expect(linesOutside(box(-5, -4, 2, 4), d.lines).map((l) => l.id)).toEqual(['l2'])
  })

  it('works out shapes once per list', () => {
    const d = withLines([line('fence', P([0, 0], [1, 0]))])
    expect(lineShapesFor(d)).toBe(lineShapesFor({ ...d }))
    expect(lineShapesFor({ ...d, boundary: [...d.boundary] })).toHaveLength(1)
  })
})

describe('walking', () => {
  const walk = (l: Line, from: Point, by: Point) => {
    const d = withLines([l])
    return moveWalker(from, by, obstacleGrid(walkObstacles(d, deriveEdges(d))))
  }
  const across = P([-3, 0], [3, 0])

  it('fences and walls block; hedges block from 0.6 m high, over 70% of their width', () => {
    const z = (l: Line) => walk(l, { x: 0, z: -1.5 }, { x: 0, z: 3 }).z
    expect(z(line('fence', across))).toBeCloseTo(-0.3, 3)
    expect(z({ ...line('wall', across), height: 0.3 } as Line)).toBeCloseTo(-0.35, 3)
    expect(z(line('hedge', across))).toBeCloseTo(-0.21 - 0.25, 3)
    expect(z({ ...line('hedge', across), height: 0.5 } as Line)).toBeCloseTo(1.5, 6)
  })

  it('a corner cannot be slipped through', () => {
    for (const to of [{ x: 3, z: 3 }, { x: 3, z: 2.9 }, { x: 2.9, z: 3 }]) {
      const p = walk(line('fence', P([-3, 1], [1, 1], [1, -3])), { x: 0, z: 0 }, to)
      expect(p.x).toBeLessThan(1)
      expect(p.z).toBeLessThan(1)
    }
  })

  it('starts clear of a fence at the back door', () => {
    const d = withLines([line('hedge', P([-1, -3.4], [1, -3.4]))])
    const { position } = walkStart(d, obstacleGrid(walkObstacles(d, deriveEdges(d))))
    expect(Math.abs(position.z + 3.4) > 0.4 || Math.abs(position.x) > 1).toBe(true)
  })
})
