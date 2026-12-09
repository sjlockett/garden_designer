import { describe, expect, it } from 'vitest'
import { deriveEdges } from '../terrain/edges'
import { FLIGHT, fixtureDesign, patio } from './fixtures'
import { easeHeight, walkGroundAt } from './ground'

describe('walkGroundAt', () => {
  const d = fixtureDesign([patio([FLIGHT])])
  const edges = deriveEdges(d)

  it('follows the sloping lawn', () => {
    expect(walkGroundAt(d, edges, { x: 3, z: 2 })).toBeCloseTo(-0.6, 6)
  })

  it('is level on the patio', () => {
    expect(walkGroundAt(d, edges, { x: 3, z: -2 })).toBeCloseTo(-0.15, 6)
  })

  it('stands on the tread, not the lawn under it', () => {
    expect(walkGroundAt(d, edges, { x: 0, z: -0.85 })).toBeCloseTo(-0.2625, 6)
  })

  it('stands on the riser top in the wall cut', () => {
    expect(walkGroundAt(d, edges, { x: 0, z: -1.1 })).toBeCloseTo(-0.15, 6)
  })

  it('ignores treads beside the walker', () => {
    expect(walkGroundAt(d, edges, { x: 1, z: -0.85 })).toBeCloseTo(-0.38625, 6) // the lawn: −0.15 − 0.6 × 3.15 / 8
  })
})

describe('easeHeight', () => {
  it('closes 1 − 1/e of the gap in one time constant', () => {
    expect(easeHeight(0, 1, 0.1)).toBeCloseTo(1 - Math.exp(-1), 9)
  })

  it('arrives after a long time', () => {
    expect(easeHeight(0, 1, 10)).toBeCloseTo(1, 9)
  })

  it('stays put at the target', () => {
    expect(easeHeight(1, 1, 0.016)).toBe(1)
  })
})
