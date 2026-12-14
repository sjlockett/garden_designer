import { describe, expect, it } from 'vitest'
import { newPlant, plantBlocks } from './plant'

describe('plant', () => {
  it('plantBlocks from 0.6 m', () => {
    expect(plantBlocks({ ...newPlant('p1', 1, { x: 0, z: 0 }), height: 0.59 })).toBe(false)
    expect(plantBlocks({ ...newPlant('p1', 1, { x: 0, z: 0 }), height: 0.6 })).toBe(true)
  })
  it('newPlant uses the defaults and name', () => {
    expect(newPlant('p3', 3, { x: 1, z: 2 })).toEqual({
      id: 'p3', name: 'Plant 3', kind: 'plant', position: { x: 1, z: 2 }, height: 1, spread: 0.8
    })
  })
})
