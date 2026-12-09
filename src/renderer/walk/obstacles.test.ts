import { describe, expect, it } from 'vitest'
import { pointInPolygon, rectangle } from '../plot/geometry'
import { deriveEdges } from '../terrain/edges'
import { FLIGHT, fixtureDesign, patio } from './fixtures'
import { overlaps, walkObstacles } from './obstacles'

const obstaclesOf = (d: ReturnType<typeof fixtureDesign>) => walkObstacles(d, deriveEdges(d))

describe('walkObstacles', () => {
  it('includes the four boundary edges and nothing else on an empty plot', () => {
    expect(obstaclesOf(fixtureDesign([]))).toHaveLength(4)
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
})
