import { describe, expect, it } from 'vitest'
import { pointInPolygon, rectangle } from '../plot/geometry'
import { deriveEdges } from '../terrain/edges'
import { FLIGHT, fixtureDesign, patio } from './fixtures'
import { newItem } from '../objects/items'
import { newPlant } from '../objects/plant'
import { obstacleGrid, overlaps, walkObstacles } from './obstacles'

const segmentsOf = (d: ReturnType<typeof fixtureDesign>) => walkObstacles(d, deriveEdges(d))
const obstaclesOf = (d: ReturnType<typeof fixtureDesign>) => obstacleGrid(segmentsOf(d))

describe('walkObstacles', () => {
  it('includes the four boundary edges and nothing else on an empty plot', () => {
    expect(segmentsOf(fixtureDesign([]))).toHaveLength(4)
  })

  it('blocks the wall footprint on the patio side of the far edge', () => {
    const obs = obstaclesOf(fixtureDesign([patio()]))
    expect(overlaps({ x: 3, z: -1.1 }, obs)).toBe(true) // inside the wall
    expect(overlaps({ x: 3, z: -0.8 }, obs)).toBe(true) // 0.2 m from the front face
    expect(overlaps({ x: 3, z: -0.7 }, obs)).toBe(false) // lawn side, clear
    expect(overlaps({ x: 3, z: -1.5 }, obs)).toBe(false) // patio side, clear of the back face
  })

  it('leaves a gap where a flight cuts the wall', () => {
    expect(overlaps({ x: 0, z: -1.1 }, obstaclesOf(fixtureDesign([patio([FLIGHT])])))).toBe(false)
  })

  it('caps the wall ends beside the flight gap', () => {
    const obs = obstaclesOf(fixtureDesign([patio([FLIGHT])]))
    expect(overlaps({ x: 0.75, z: -1.1 }, obs)).toBe(true)
    expect(overlaps({ x: 0.3, z: -1.1 }, obs)).toBe(false)
  })

  it('keeps the walker off the boundary', () => {
    const obs = obstaclesOf(fixtureDesign([]))
    expect(overlaps({ x: 0, z: 3.8 }, obs)).toBe(true)
    expect(overlaps({ x: 0, z: 3.7 }, obs)).toBe(false)
  })

  it('needs no house obstacle: a point past the house wall is outside the plot', () => {
    expect(pointInPolygon({ x: 0, z: -4.1 }, rectangle(10, 8))).toBe('outside')
  })

  it('a bench adds its four footprint sides', () => {
    const d = {
      ...fixtureDesign([]),
      objects: [newItem('bench', 'i1', 1, { x: 0, z: 0 })]
    }
    const segs = segmentsOf(d)
    expect(segs).toHaveLength(8)
    const sides = segs.slice(4)
    const xs = sides.flatMap((s) => [s.a.x, s.b.x])
    const zs = sides.flatMap((s) => [s.a.z, s.b.z])
    expect(Math.max(...xs)).toBeCloseTo(0.75, 9)
    expect(Math.min(...zs)).toBeCloseTo(-0.3, 9)
    expect(Math.max(...zs)).toBeCloseTo(0.3, 9)
    const o = obstacleGrid(segs)
    expect(overlaps({ x: 0, z: 0.5 }, o)).toBe(true)
    expect(overlaps({ x: 0, z: 0.6 }, o)).toBe(false)
  })

  it('pergola contributes only its 4 post squares (16 segments)', () => {
    const d = { ...fixtureDesign([]), objects: [newItem('pergola', 'g1', 1, { x: 0, z: 0 })] }
    const segs = segmentsOf(d)
    expect(segs).toHaveLength(4 + 16)
    const o = obstacleGrid(segs)
    expect(overlaps({ x: 0, z: 0 }, o)).toBe(false) // under the beams
    expect(overlaps({ x: 1.44, z: 1.44 }, o)).toBe(true) // at a post
    expect(overlaps({ x: 1.44, z: 0 }, o)).toBe(false) // between two posts
  })

  it('parasol contributes its pole square only', () => {
    const d = { ...fixtureDesign([]), objects: [newItem('parasol', 'u1', 1, { x: 0, z: 0 })] }
    const segs = segmentsOf(d)
    expect(segs).toHaveLength(8)
    const xs = segs.slice(4).flatMap((s) => [s.a.x, s.b.x])
    expect(Math.max(...xs)).toBeCloseTo(0.15, 9)
    expect(Math.min(...xs)).toBeCloseTo(-0.15, 9)
    expect(overlaps({ x: 1, z: 0 }, obstacleGrid(segs))).toBe(false) // under the canopy
  })

  it('shed contributes its 4 sides', () => {
    const d = { ...fixtureDesign([]), objects: [newItem('shed', 's1', 1, { x: 0, z: 0 })] }
    const segs = segmentsOf(d)
    expect(segs).toHaveLength(8)
    const xs = segs.slice(4).flatMap((s) => [s.a.x, s.b.x])
    const zs = segs.slice(4).flatMap((s) => [s.a.z, s.b.z])
    expect(Math.max(...xs)).toBeCloseTo(1.2, 9)
    expect(Math.max(...zs)).toBeCloseTo(0.9, 9)
  })

  it('a 0.6 m plant adds a 12-gon of 0.7 x crown radius; a 0.59 m plant adds nothing', () => {
    const tall = {
      ...newPlant('p1', 1, { x: 0, z: 0 }),
      height: 0.6,
      spread: 1
    }
    const short = {
      ...newPlant('p2', 2, { x: 2, z: 0 }),
      height: 0.59,
      spread: 1
    }
    const segs = segmentsOf({ ...fixtureDesign([]), objects: [tall, short] })
    expect(segs).toHaveLength(4 + 12)
    for (const s of segs.slice(4)) expect(Math.hypot(s.a.x, s.a.z)).toBeCloseTo(0.35, 9)
  })

  it('grid near() finds the same collisions as a full scan', () => {
    let seed = 7
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296
      return seed / 4294967296
    }
    const objects = Array.from({ length: 200 }, (_, i) => ({
      ...newPlant('p' + i, i, { x: rnd() * 10 - 5, z: rnd() * 8 - 4 }),
      height: 1,
      spread: 0.3 + rnd()
    }))
    const segs = segmentsOf({ ...fixtureDesign([]), objects })
    const grid = obstacleGrid(segs)
    const single = obstacleGrid(segs, 1000)
    for (let i = 0; i < 500; i++) {
      const p = { x: rnd() * 10 - 5, z: rnd() * 8 - 4 }
      expect(overlaps(p, grid)).toBe(overlaps(p, single))
    }
  })

  it('near() returns each segment once', () => {
    const grid = obstacleGrid([{ a: { x: 0.5, z: 0.5 }, b: { x: 3.5, z: 0.5 } }])
    expect(grid.near({ x: 2, z: 0.5 }, 3)).toHaveLength(1)
  })
})
