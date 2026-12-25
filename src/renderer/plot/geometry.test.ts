import { describe, expect, it } from 'vitest'
import {
  bounds,
  distanceToSegment,
  edgeFrame,
  edgeLengths,
  inwardNormal,
  isSimplePolygon,
  pointInPolygon,
  polygonArea,
  polygonsOverlap,
  polygonWithin,
  rectangle,
  setEdgeLength,
  snapPoint,
  type Point, isUprightRectangle } from './geometry'

const p = (x: number, z: number): Point => ({ x, z })

function expectLengths(actual: number[], expected: number[]) {
  expect(actual).toHaveLength(expected.length)
  actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 9))
}

// L-shape: 6 x 4 with a 3 x 2 notch removed → area 24 - 6 = 18
const L_SHAPE = [p(0, 0), p(6, 0), p(6, 2), p(3, 2), p(3, 4), p(0, 4)]

describe('rectangle', () => {
  it('is centred on the origin', () => {
    expect(rectangle(10, 8)).toEqual([p(-5, -4), p(5, -4), p(5, 4), p(-5, 4)])
  })
})

describe('edgeLengths', () => {
  it('measures every edge including the closing one', () => {
    expectLengths(edgeLengths(rectangle(10, 8)), [10, 8, 10, 8])
  })
})

describe('polygonArea', () => {
  it('computes rectangle area', () => {
    expect(polygonArea(rectangle(10, 8))).toBeCloseTo(80, 9)
  })

  it('computes L-shape area', () => {
    expect(polygonArea(L_SHAPE)).toBeCloseTo(18, 9)
  })

  it('is positive regardless of winding', () => {
    expect(polygonArea([...L_SHAPE].reverse())).toBeCloseTo(18, 9)
  })
})

describe('isSimplePolygon', () => {
  it('accepts a rectangle and an L-shape', () => {
    expect(isSimplePolygon(rectangle(10, 8))).toBe(true)
    expect(isSimplePolygon(L_SHAPE)).toBe(true)
  })

  it('rejects fewer than 3 points', () => {
    expect(isSimplePolygon([p(0, 0), p(1, 0)])).toBe(false)
  })

  it('rejects a bow-tie', () => {
    expect(isSimplePolygon([p(0, 0), p(4, 4), p(4, 0), p(0, 4)])).toBe(false)
  })

  it('rejects a duplicate point (zero-length edge)', () => {
    expect(isSimplePolygon([p(0, 0), p(4, 0), p(4, 0), p(0, 4)])).toBe(false)
  })

  it('rejects a vertex touching a non-adjacent edge', () => {
    // vertex (2,0) lies on the edge (0,0)→(4,0)
    expect(isSimplePolygon([p(0, 0), p(4, 0), p(4, 4), p(2, 0), p(0, 4)])).toBe(false)
  })
})

describe('setEdgeLength', () => {
  it('keeps a rectangle rectangular', () => {
    const result = setEdgeLength(rectangle(10, 8), 0, 12)!
    expectLengths(edgeLengths(result), [12, 8, 12, 8])
    expect(polygonArea(result)).toBeCloseTo(96, 9)
  })

  it('can shorten an edge', () => {
    const result = setEdgeLength(rectangle(10, 8), 1, 5)!
    expectLengths(edgeLengths(result), [10, 5, 10, 5])
  })

  it('works on the closing edge', () => {
    const result = setEdgeLength(rectangle(10, 8), 3, 6)!
    expectLengths(edgeLengths(result), [10, 6, 10, 6])
  })

  it('changes a triangle edge and keeps the next edge', () => {
    const tri = [p(0, 0), p(4, 0), p(0, 3)]
    const result = setEdgeLength(tri, 0, 8)!
    const lengths = edgeLengths(result)
    expect(lengths[0]).toBeCloseTo(8, 9)
    expect(lengths[1]).toBeCloseTo(5, 9)
  })

  it('does not modify the input', () => {
    const rect = rectangle(10, 8)
    setEdgeLength(rect, 0, 12)
    expect(rect).toEqual(rectangle(10, 8))
  })

  it('rejects zero or negative length', () => {
    expect(setEdgeLength(rectangle(10, 8), 0, 0)).toBeNull()
    expect(setEdgeLength(rectangle(10, 8), 0, -2)).toBeNull()
  })

  it('rejects a change that makes the polygon self-intersect', () => {
    // Arrow shape: shortening edge 0 to 1 m slides edge 1 to x = 1, where the
    // edge (2,1)→(0,4) now crosses it.
    const arrow = [p(0, 0), p(4, 0), p(4, 4), p(2, 1), p(0, 4)]
    expect(isSimplePolygon(arrow)).toBe(true)
    expect(setEdgeLength(arrow, 0, 1)).toBeNull()
  })

  it('rejects an out-of-range edge index', () => {
    expect(setEdgeLength(rectangle(10, 8), 4, 5)).toBeNull()
  })
})

describe('snapPoint', () => {
  it('rounds to the nearest step', () => {
    const s = snapPoint(p(0.26, -0.24), 0.5)
    expect(s.x).toBeCloseTo(0.5, 9)
    expect(s.z).toBeCloseTo(0, 9)
  })

  it('handles 10 cm steps without float noise', () => {
    expect(snapPoint(p(1.234, 2.36), 0.1)).toEqual(p(1.2, 2.4))
  })

  it('leaves the point unchanged for step <= 0', () => {
    expect(snapPoint(p(1.234, 2.36), 0)).toEqual(p(1.234, 2.36))
  })
})

describe('distanceToSegment', () => {
  it('measures to the nearest point of the segment, clamped to its ends', () => {
    expect(distanceToSegment(p(1, 2), p(0, 0), p(4, 0))).toBeCloseTo(2)
    expect(distanceToSegment(p(7, 4), p(0, 0), p(4, 0))).toBeCloseTo(5)
    expect(distanceToSegment(p(3, 4), p(0, 0), p(0, 0))).toBeCloseTo(5)
  })
})

describe('bounds', () => {
  it('returns the extents', () => {
    expect(bounds(L_SHAPE)).toEqual({ minX: 0, maxX: 6, minZ: 0, maxZ: 4 })
  })
})

describe('containment, overlap and edge frames', () => {
  const sq = rectangle(10, 8) // (-5,-4) (5,-4) (5,4) (-5,4)
  const cw = [...sq].reverse()

  it('pointInPolygon', () => {
    expect(pointInPolygon({ x: 0, z: 0 }, sq)).toBe('inside')
    expect(pointInPolygon({ x: 5, z: 0 }, sq)).toBe('on-edge')
    expect(pointInPolygon({ x: 6, z: 0 }, sq)).toBe('outside')
  })

  it('inwardNormal works for both windings', () => {
    const n = inwardNormal(sq, 0) // edge 0 lies on z = -4
    expect(n.x).toBeCloseTo(0)
    expect(n.z).toBeCloseTo(1)
    const i = cw.findIndex((pt, k) => pt.z === -4 && cw[(k + 1) % 4].z === -4)
    expect(inwardNormal(cw, i).z).toBeCloseTo(1)
  })

  it('edgeFrame gives start, end, direction, length and inward normal', () => {
    const f = edgeFrame(sq, 0)
    expect(f.start).toEqual(sq[0])
    expect(f.end).toEqual(sq[1])
    expect(f.dir.x).toBeCloseTo(1)
    expect(f.dir.z).toBeCloseTo(0)
    expect(f.length).toBeCloseTo(10)
    expect(f.inward.z).toBeCloseTo(1)
  })

  it('polygonWithin allows touching the boundary', () => {
    expect(polygonWithin([p(-5, -4), p(0, -4), p(0, 0), p(-5, 0)], sq)).toBe(true)
    expect(polygonWithin([p(4, 0), p(6, 0), p(6, 1), p(4, 1)], sq)).toBe(false)
  })

  it('polygonWithin rejects an L-plot notch spanned by a terrace', () => {
    const L = [p(0, 0), p(10, 0), p(10, 4), p(4, 4), p(4, 10), p(0, 10)]
    expect(polygonWithin([p(2, 2), p(8, 2), p(8, 8), p(2, 8)], L)).toBe(false)
  })

  it('polygonsOverlap: shared edge is not overlap, identical/contained/crossing are', () => {
    const a = [p(0, 0), p(2, 0), p(2, 2), p(0, 2)]
    const right = [p(2, 0), p(4, 0), p(4, 2), p(2, 2)]
    expect(polygonsOverlap(a, right)).toBe(false)
    expect(polygonsOverlap(a, a)).toBe(true)
    expect(polygonsOverlap(a, [p(0.5, 0.5), p(1, 0.5), p(1, 1)])).toBe(true)
    expect(polygonsOverlap(a, [p(1, -1), p(3, -1), p(3, 1), p(1, 1)])).toBe(true)
  })
})

it('isUprightRectangle knows a plain rectangle, wherever it is, from any other shape', () => {
  const moved = rectangle(4, 6).map((p) => ({ x: p.x + 3, z: p.z - 1 }))
  expect(isUprightRectangle(moved)).toBe(true)
  const [a, b, c, d] = moved
  expect(isUprightRectangle([a, b, { x: c.x + 0.5, z: c.z }, d])).toBe(false)
  expect(isUprightRectangle([a, b, c, { x: 2, z: c.z }, d])).toBe(false)
})
