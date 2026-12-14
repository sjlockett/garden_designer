import { describe, expect, it } from 'vitest'
import { deriveEdges } from '../terrain/edges'
import { FLIGHT, fixtureDesign, patio } from './fixtures'
import { moveWalker } from './move'
import { newItem } from '../objects/items'
import { obstacleGrid, walkObstacles } from './obstacles'
import type { Terrace } from '../terrain/types'

const obstaclesFor = (terraces: Terrace[]) => {
  const d = fixtureDesign(terraces)
  return obstacleGrid(walkObstacles(d, deriveEdges(d)))
}

describe('moveWalker', () => {
  it('moves freely with nothing in the way', () => {
    const p = moveWalker({ x: 0, z: 0 }, { x: 0.3, z: 0.4 }, obstaclesFor([]))
    expect(p.x).toBeCloseTo(0.3, 3)
    expect(p.z).toBeCloseTo(0.4, 3)
  })

  it('stops at the wall from the lawn side', () => {
    expect(moveWalker({ x: 3, z: 1 }, { x: 0, z: -3 }, obstaclesFor([patio()])).z).toBeCloseTo(-0.75, 3)
  })

  it('stops at the wall from the patio side', () => {
    expect(moveWalker({ x: 3, z: -2 }, { x: 0, z: 3 }, obstaclesFor([patio()])).z).toBeCloseTo(-1.45, 3)
  })

  it('slides along the wall', () => {
    const p = moveWalker({ x: 3, z: 1 }, { x: -1, z: -3 }, obstaclesFor([patio()]))
    expect(p.z).toBeCloseTo(-0.75, 3)
    expect(p.x).toBeCloseTo(2, 3)
  })

  it('passes through the flight gap', () => {
    const p = moveWalker({ x: 0, z: 1 }, { x: 0, z: -3 }, obstaclesFor([patio([FLIGHT])]))
    expect(p.z).toBeCloseTo(-2, 3)
    expect(p.x).toBeCloseTo(0, 3)
  })

  it('stops at the boundary', () => {
    expect(moveWalker({ x: 0, z: 0 }, { x: 0, z: 10 }, obstaclesFor([])).z).toBeCloseTo(3.75, 3)
  })

  it('settles in an inside corner', () => {
    const p = moveWalker({ x: 4, z: 3 }, { x: 5, z: 5 }, obstaclesFor([]))
    expect(p.x).toBeCloseTo(4.75, 3)
    expect(p.z).toBeCloseTo(3.75, 3)
  })

  it('does not tunnel on one huge move', () => {
    expect(moveWalker({ x: 3, z: 1 }, { x: 0, z: -20 }, obstaclesFor([patio()])).z).toBeCloseTo(-0.75, 3)
  })

  it('is stopped by a bench and slides along it', () => {
    const d = {
      ...fixtureDesign([]),
      objects: [newItem('bench', 'i1', 1, { x: 0, z: 0 })]
    }
    const o = obstacleGrid(walkObstacles(d, deriveEdges(d)))
    expect(moveWalker({ x: 0, z: 2 }, { x: 0, z: -3 }, o).z).toBeCloseTo(0.55, 3)
    const slid = moveWalker({ x: 0, z: 2 }, { x: 0.5, z: -3 }, o)
    expect(slid.z).toBeCloseTo(0.55, 3)
    expect(slid.x).toBeCloseTo(0.5, 1)
  })
})
